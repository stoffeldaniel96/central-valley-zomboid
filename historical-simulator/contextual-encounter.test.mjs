import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {ContextualSpatialEncounterSampler,encounterPeer,installSpatialEncounters} from "./spatial-encounter.mjs";
const U=1000000n,N=1000000000000n;
const role=(id,template="human",group)=>({id,template,state:"living",activity:id,mode:"walking",...(group===undefined?{}:{group})});
function world(n=10n,animal=0n){
 const templates=[{id:"human",states:["living"]},{id:"animal",states:["living"]}],populations=[{template:"human",state:"living",count:n},...(animal?[{template:"animal",state:"living",count:animal}]:[])];
 const w=new MacroWorld({id:"contextual",templates,populations});
 w.partition("world",[{id:"a",populations},{id:"b",populations:[]}]);return w;
}
const site=(roles,extra={})=>({region:"a",roles,ratePerTick:U,maxPairs:N,minimumOverlap:1n,areaSquareMeters:1n,saturationDensity:U,...extra});
const sample=(w,s,t=1n)=>{w.advanceLifecycle(t);return s.sample({expectedRevision:w.revision})};
const group=(w,id,start,end)=>w.defineGroup({id,members:[{start,end}]});
test("different populations match in one compressed event with exact reciprocal ranks",()=>{
 const w=world(N,N),s=new ContextualSpatialEncounterSampler({world:w,...site([role("handler"),role("animal","animal")])});
 const r=sample(w,s);assert.equal(r.pairs,N);const e=w.events(0,1)[0];assert.equal(e.participants[0].ranges.length,1);assert.equal(e.participants[1].ranges.length,1);
 const peer=encounterPeer(w,{eventId:r.eventId,actor:0n});assert.equal(peer.other,N);assert.equal(peer.role.id,"handler");assert.equal(peer.otherRole.template,"animal");assert.equal(encounterPeer(w,{eventId:r.eventId,actor:N}).other,0n);assert.equal(w.total,2n*N);
});
test("overlapping role populations reach maximum feasible cardinality without self-pairing",()=>{
 const w=world();group(w,"a-role",0n,8n);group(w,"b-role",2n,10n);
 const s=new ContextualSpatialEncounterSampler({world:w,...site([role("customer","human","a-role"),role("worker","human","b-role")])});
 const r=sample(w,s);assert.equal(r.pairs,5n);assert.deepEqual(r.roleEligible,[8n,8n]);
 for(let i=0n;i<10n;i++){const p=encounterPeer(w,{eventId:r.eventId,actor:i});assert.ok(p.other!==i);assert.equal(encounterPeer(w,{eventId:r.eventId,actor:p.other}).other,i)}
});
test("density, duration, activity, mode and spatial overlap scale modeled opportunities",()=>{
 const run=(extra,t=1n)=>{const w=world(100n),s=new ContextualSpatialEncounterSampler({world:w,...site([role("buyer"),{...role("seller"),mode:"vehicle"}],extra)});return {w,r:sample(w,s,t)}};
 assert.equal(run({areaSquareMeters:200n}).r.pairs,25n);
 assert.equal(run({areaSquareMeters:200n},2n).r.pairs,50n);
 assert.equal(run({spatialOverlap:500000n,activityCompatibility:500000n,modeCompatibility:500000n}).r.pairs,6n);
 assert.equal(run({modeCompatibility:0n}).r.status,"no-encounter");
 const {w,r}=run({maxPairs:3n});assert.equal(r.pairs,3n);const context=w.events(0,1)[0].evidence.spatialEncounter.context;
 assert.equal(context.roles[1].mode,"vehicle");assert.equal(context.densityFactor,U);assert.equal(context.elapsed,1n);
});
test("role departure and physical departure exclude returning identities across bounded replay",()=>{
 const w=world();w.defineGroup({id:"a-role",kind:"assignment",members:[{start:0n,end:5n}]});w.defineGroup({id:"other-role",kind:"assignment",members:[]});
 const s=new ContextualSpatialEncounterSampler({world:w,...site([role("worker","human","a-role"),role("visitor")])});
 const change=(fromGroup,toGroup)=>w.commitGroupChange({expectedRevision:w.revision,region:"a",template:"human",states:["living"],ranges:[{start:0n,end:1n}],kind:"assignment",fromGroup,toGroup,reason:"Test role change"});
 change("a-role","other-role");change("other-role","a-role");
 for(const [from,to] of [["a","b"],["b","a"]])w.transferRanges({expectedRevision:w.revision,from,to,template:"human",state:"living",ranges:[{start:1n,end:2n}],reason:"Test movement"});
 w.advanceLifecycle(1n);
 assert.equal(s.sample({expectedRevision:w.revision,eventBudget:1}).status,"work-budget");
 const restored=new ContextualSpatialEncounterSampler({world:w,...site([role("worker","human","a-role"),role("visitor")])}).restore(s.checkpoint());
 let r;do{r=restored.sample({expectedRevision:w.revision,eventBudget:1})}while(r.status==="work-budget");
 assert.deepEqual(r.roleEligible,[3n,9n]);assert.equal(r.pairs,3n);const e=w.events(r.eventId-1,1)[0];
 assert.ok(e.participants[0].ranges.every(x=>x.start>=2n));assert.equal(encounterPeer(w,{eventId:r.eventId,actor:1n}),null);
});
test("contextual sites integrate with scheduler dispatch and checkpoint continuation",()=>{
 const dispatched=[];
 const setup=(w,seed=true)=>{const scheduler=new ActivationScheduler({world:w});installSpatialEncounters(scheduler,{sites:[{id:"site",every:1n,...site([role("first"),role("second")])}],eventBudget:1,seed,agency:{configuration:()=>({version:1}),dispatch({world,eventId}){dispatched.push(encounterPeer(world,{eventId,actor:0n}))}}});return scheduler};
 const w=world(),s=setup(w);s.advance(1n);assert.equal(dispatched.length,1);assert.ok(["first","second"].includes(dispatched[0].role.id));assert.ok(dispatched[0].role.id!==dispatched[0].otherRole.id);
 const copy=MacroWorld.fromCheckpoint(w.checkpoint()),restored=setup(copy,false);restored.restoreCheckpoint(s.checkpoint());
 s.advance(4n);while(!restored.advance(4n,{budget:1}).complete){}
 assert.deepEqual(w.checkpoint(),copy.checkpoint());assert.deepEqual(s.checkpoint(),restored.checkpoint());
});
test("invalid role and incompatible checkpoint configurations fail closed",()=>{
 const w=world(),roles=[role("a"),role("b")],s=new ContextualSpatialEncounterSampler({world:w,...site(roles)});
 assert.throws(()=>new ContextualSpatialEncounterSampler({world:w,...site([role("a"),role("a")])}),/Duplicate/);
 assert.throws(()=>new ContextualSpatialEncounterSampler({world:w,...site(roles,{spatialOverlap:U+1n})}),/Invalid/);
 assert.throws(()=>new ContextualSpatialEncounterSampler({world:w,...site(roles,{modeCompatibility:0n})}).restore(s.checkpoint()),/checkpoint/);
});
test("scarce role is the limit even when the other role includes every identity",()=>{
 const w=world(100n);group(w,"scarce",15n,18n);
 const s=new ContextualSpatialEncounterSampler({world:w,...site([role("any"),role("specialist","human","scarce")])});
 const r=sample(w,s);assert.equal(r.pairs,3n);
 for(let i=15n;i<18n;i++){const p=encounterPeer(w,{eventId:r.eventId,actor:i});assert.equal(p.role.id,"specialist");assert.ok(p.other<15n||p.other>=18n)}
});
