import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MacroWorld } from "./macro-world.mjs";
import { HistoricalRun, ScenarioRegistry } from "./scenario.mjs";
import { makeScenarioRegistry } from "./scenario.fixture.mjs";
import { AsyncHistoryPageService } from "./async-history-page-service.mjs";
import { CheckpointPublicationService } from "./checkpoint-publication-service.mjs";
import { NodeHistoryPageStore } from "./history-page-store.node.mjs";
import { writeCheckpointGenerationFromParts, restoreCheckpointGenerationPaged } from "./checkpoint-segments.node.mjs";

test("native paged run restores exact provider continuation under changed budgets and cache policy",async()=>{
  const root=await mkdtemp(join(tmpdir(),"he-h8-restore-"));
  try{
    const provider=makeScenarioRegistry().get("supply"),registry=new ScenarioRegistry();
    registry.register({id:provider.id,version:provider.version,bind:provider.bind,
      initialize:()=>MacroWorld.fromCheckpoint(provider.initialize().checkpoint(),{historyPageRows:1,historyCachePages:1}),
      historicalSites:[{id:"farm-record",region:"farm",medium:"paper",portable:true}],
      historicalHooks:[{id:"stock",kind:"record",facet:"resource",site:"farm-record"},{id:"participant",kind:"logical",facet:"participant"}]});
    const start=()=>HistoricalRun.start({registry,scenario:"supply",stages:[{id:"first",at:4},{id:"second",at:8},{id:"final",at:12,playable:true}]});
    const legacy=start(),live=start();
    while(!legacy.status().complete)legacy.advance();
    const until=(run,stages,policy)=>{
      for(let i=0;i<10000;i++){if(run.status().completed>=stages)return;run.slice(policy(i))}
      throw Error("Run did not converge");
    };
    until(live,1,i=>({workBudget:i%3,reconcileBatch:2,planBatch:1}));
    assert.equal(live.world.time,4n);assert.equal(live.historyReadiness().indexedThrough,0);
    const first=live.checkpoint(),store=new NodeHistoryPageStore(root,{chunkBytes:1024});
    const pages=new AsyncHistoryPageService({scheduler:live.scheduler,store});
    for(const journal of ["events","changes"]){
      while(live.world.historyStorageStats()[journal].archivablePages){
        assert.equal(pages.prepare({journal,workBudget:1}).preparedThisSlice,true);
        assert.equal((await pages.transfer()).status,"verified");
        assert.equal(pages.finish({workBudget:1}).result.status,"archived");
      }
    }
    assert.deepEqual(live.checkpoint(),first);
    let attempts=0;
    const saves=new CheckpointPublicationService({scheduler:live.scheduler,captureParts:()=>live.checkpointParts(),
      publishParts:(parts,{expectedGeneration})=>{
        if(++attempts===1)throw Error("injected publication failure");
        return writeCheckpointGenerationFromParts(join(root,"run"),parts,{expectedGeneration,pageRows:1,chunkBytes:1024});
      }});
    saves.request({key:"first",expectedGeneration:0});
    assert.equal(saves.capture({workBudget:1}).capturedThisSlice,true);
    assert.equal((await saves.publish()).status,"failed");
    until(live,2,i=>({workBudget:1+i%4,reconcileBatch:3,historyBudget:2}));
    assert.equal((await saves.publish()).status,"retry-required");
    const published=await saves.publish({retry:true});assert.equal(published.status,"published",published.error);
    const loaded=await restoreCheckpointGenerationPaged(join(root,"run"),{registry,expectedLatestGeneration:1,historyCachePages:1});
    const restored=loaded.restored;
    assert.deepEqual(restored.checkpoint(),first);
    restored.world.configureHistoryCache("events",{cacheCodeUnits:0});restored.world.configureHistoryCache("changes",{cacheCodeUnits:0});
    restored.world.clearHistoryCache();
    const n=loaded.store.stats().gets;
    assert.equal(restored.world.events(0,1)[0].id,1);
    assert.ok(loaded.store.stats().gets>n);
    assert.equal(restored.world.historyCacheResidency().events.pages,0);
    restored.configureHistoryResidency({maxResidue:0});
    until(live,3,i=>({workBudget:3+i%5,reconcileBatch:7,historyBudget:2}));
    until(restored,3,i=>({workBudget:i%5,reconcileBatch:1+i%4,planBatch:2,historyBudget:1}));
    assert.deepEqual(live.checkpoint(),legacy.checkpoint());
    assert.deepEqual(restored.checkpoint(),legacy.checkpoint());
    const expected=legacy.history.available({site:"farm-record"}).residue,scan=restored.beginHistoryScan({mode:"available",site:"farm-record"}),rows=[];
    for(let i=0;i<10000;i++){
      const r=scan.step({workBudget:1,maxResults:2});rows.push(...r.residue);
      if(r.complete)break;
      assert.notEqual(r.blockedReason,"scan-failed",r.error);
    }
    assert.equal(scan.status().complete,true);
    assert.deepEqual(rows,expected);
    assert.equal(restored.historyResidency().residue,0);
    restored.configureHistoryResidency({maxResidue:Infinity});
    assert.deepEqual(restored.history.discover({region:"farm"}),legacy.history.discover({region:"farm"}));
  }finally{await rm(root,{recursive:true,force:true})}
});
