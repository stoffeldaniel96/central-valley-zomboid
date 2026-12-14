import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolveCorpus} from "./shared-corpus.mjs";
import {createAgencyTown} from "./town-agency.mjs";
import {townSummary} from "./heterogeneous-town.mjs";
import {ActivityEffort,normalizeEffort} from "./activity-effort.mjs";
const corpus=resolveCorpus(JSON.parse(readFileSync(new URL("./corpus/cogr-source.v1.json",import.meta.url))));
const actor=0n,home="home-000",market="market",owner="activity.effort-recovery:0",options={initial:0n};
const town=(dailyLife=options,checkpoint=null)=>createAgencyTown({corpus,dailyLife,checkpoint,controls:{households:4,days:4},informationValuation:{inspection:650000n}});
const effort=t=>t.ledger.effortState(actor);
const rests=t=>t.world.entityHistory(actor).filter(e=>e.activityId==="activity.effort-rest.v1");
const pending=t=>t.scheduler.pendingExplicit("activity.effort-recovery").find(x=>x.key==="finish:0");
function move(t,to){return t.world.transferEntity({ordinal:actor,to,expectedRevision:t.world.revision,reason:"External displacement"});}
function condition(t,value){return t.world.setCondition({region:market,id:"public-rest-open",value,reason:"Public resting area availability changes"});}
function pair(a,b,at){a.scheduler.advance(at);for(let n=0;n<50000;n++){if(b.scheduler.advance(at,{budget:1}).complete){assert.deepEqual(b.checkpoint(),a.checkpoint());return}}assert.fail("Town did not settle");}
function exhausted(){const a=town();a.scheduler.advance(1n);assert.equal(effort(a).busy.kind,"rest");a.scheduler.advance(2n);move(a,market);a.scheduler.advance(2n);assert.equal(effort(a).available,0n);assert.equal(a.commitments.owner(actor),null);return a;}
function startAway(a){a.scheduler.advance(5n);const b=effort(a).busy;assert.equal(b?.kind,"rest");assert.equal(b.region,market);assert.equal(b.due,8n);return rests(a).at(-1);}

test("an exhausted displaced resident independently selects a slower local rest and recovers less than at home",()=>{
 const a=exhausted(),b=town(options,a.checkpoint());pair(a,b,5n);
 const start=startAway(a);assert.equal(start.at,5n);assert.equal(a.commitments.owner(actor),owner);
 const d=a.world.events(start.evidence.request.decision-1,1)[0].evidence.cognitiveChoice,o=d.offers.find(x=>x.id===d.decision.selected);
 assert.equal(d.selectedOperation,"he.activity.rest-intent");assert.equal(o.input.context.region,market);assert.equal(o.input.context.recovery,2n);assert.equal(o.input.duration,4n);
 const c=town(options,a.checkpoint());pair(a,b,7n);assert.equal(effort(a).available,0n);
 pair(a,b,8n);c.scheduler.advance(8n);assert.deepEqual(c.checkpoint(),a.checkpoint());
 assert.equal(effort(a).available,2n);assert.equal(effort(a).busy,null);assert.equal(a.commitments.owner(actor),null);assert.equal(a.world.locate(actor).region,market);
 assert.equal(rests(a).filter(e=>e.evidence.change.kind==="rest-finish").length,1);
 assert.ok(Object.values(townSummary(a).checks).every(Boolean));
});

test("a locally unavailable resting area is not offered until its actual reopening",()=>{
 const a=exhausted();condition(a,false);const b=town(options,a.checkpoint());pair(a,b,5n);
 assert.equal(effort(a).available,0n);assert.equal(effort(a).busy,null);assert.equal(pending(a),undefined);
 const opened=condition(a,true);condition(b,true);pair(a,b,9n);
 assert.equal(effort(a).busy.region,market);assert.ok(rests(a).at(-1).causes.includes(opened.id));
 pair(a,b,12n);assert.equal(effort(a).available,2n);
});

test("closure and reopening during public rest cancels recovery at the current boundary",()=>{
 const a=exhausted(),start=startAway(a);a.scheduler.advance(6n);const closed=condition(a,false),opened=condition(a,true);
 const b=town(options,a.checkpoint());pair(a,b,6n);
 const interrupted=rests(a).at(-1);assert.equal(interrupted.evidence.change.kind,"rest-interrupt");assert.equal(interrupted.at,6n);
 assert.ok(interrupted.causes.includes(start.id));assert.ok(interrupted.causes.includes(opened.id)||interrupted.causes.includes(closed.id));
 assert.equal(effort(a).available,0n);assert.equal(effort(a).busy,null);assert.equal(a.commitments.owner(actor),null);assert.equal(pending(a),undefined);
 pair(a,b,8n);assert.equal(effort(a).available,0n);
 pair(a,b,9n);assert.equal(effort(a).busy.region,market);pair(a,b,12n);assert.equal(effort(a).available,2n);
});

test("site-bound effort authority rejects unknown locations and cannot finish away rest at home timing",()=>{
 const p={actor,capacity:12n,initial:0n,restDuration:2n,restRecovery:5n,scheduled:{leg:1n,shift:2n},restSites:[{region:home,duration:2n,recovery:5n,condition:null},{region:market,duration:3n,recovery:2n,condition:"public-rest-open"}]};
 const e=new ActivityEffort(normalizeEffort([p])),request=(phase,start=null)=>({actor,phase,start,assent:true});
 assert.throws(()=>e.rest(request("start"),"unknown",1n),/No configured local rest site/);
 e.apply(e.rest(request("start"),market,1n),1);
 assert.throws(()=>e.rest(request("finish",1),market,3n),/Invalid rest completion/);
 const finish=e.rest(request("finish",1),market,4n);assert.equal(finish.after,2n);e.apply(finish,2);
 assert.throws(()=>e.rest(request("finish",1),market,4n),/Invalid rest completion/);
 assert.throws(()=>normalizeEffort([{...p,restSites:[...p.restSites,p.restSites[0]]}]),/Invalid rest site/);
});

test("home and away rest terms are checkpoint-pinned rather than caller-selected credits",()=>{
 const a=exhausted();startAway(a);const cp=a.checkpoint();
 // Replaying the existing rest admission rejects changed terms before
 // the scheduler has loaded its saved profile.
 assert.throws(()=>town({...options,awayRestRecovery:5n},cp),/Invalid ranked rest projection/);
 assert.throws(()=>a.ledger.rest({actor,phase:"finish",start:effort(a).busy.event,assent:true},{expectedRevision:a.world.revision}),/Invalid rest completion/);
 assert.equal(effort(a).available,0n);
});
