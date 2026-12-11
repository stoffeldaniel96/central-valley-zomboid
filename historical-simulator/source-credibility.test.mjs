import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {SourceCredibility,installSourceCredibility,projectCredibilityTrust} from "./source-credibility.mjs";
const binding="test.credibility.stock",domain="test.stock",bindings=[{id:binding,version:1,domain,configuration:{version:1},compare(w,{actor,report,check}){
 if(report.activityId!=="test.report"||check.activityId!=="test.check")throw Error("Wrong comparison authority");
 const r=report.evidence.report,c=check.evidence.check;
 if(r.site!==c.site||report.at!==check.at)return null;
 return {source:r.source,origin:r.origin,agrees:r.available===c.available};
}}];
const fixture=({world=new MacroWorld({id:"credibility-test",count:4n,initialState:"susceptible"}),...policy}={})=>({world,credibility:new SourceCredibility({world,bindings,...policy})});
const cur=f=>({expectedRevision:f.world.revision}),sync=f=>{while(!f.credibility.sync({budget:1}).complete){}};
function write(f,actor,activityId,evidence){return f.world.recordParticipation({...cur(f),region:"world",activityId,template:"human",state:"susceptible",ranges:[{start:actor,end:actor+1n}],reason:"Test source comparison",evidence})}
function pair(f,{actor=0n,source=1n,available=true,observed=true,origin=null,site="a",checkSite=site}={}){
 const r=write(f,actor,"test.report",{report:{source,origin:origin??f.world.eventCount+1,site,available}}),c=write(f,actor,"test.check",{check:{site:checkSite,available:observed}});return {r,c};
}
function learn(f,{r,c},actor=0n){sync(f);return f.credibility.learn({actor,binding,report:r.id,check:c.id,...cur(f)})}
function inspect(f,actor=0n,source=1n){sync(f);return f.credibility.inspect({actor,source,domain,...cur(f)})}
function evaluate(f,actor=0n,source=1n){sync(f);return f.credibility.evaluate({actor,source,domain,...cur(f)})}
test("credibility learns directed source-specific scores from independent agreement and disagreement",()=>{
 const f=fixture();assert.equal(inspect(f).score,700000n);const a=pair(f),first=learn(f,a).event;
 assert.equal(inspect(f).score,760000n);assert.deepEqual(first.causes,[a.r.id,a.c.id]);
 const b=pair(f,{observed:false}),second=learn(f,b).event;assert.equal(inspect(f).score,494000n);assert.deepEqual(second.causes,[first.id,b.r.id,b.c.id]);
 assert.equal(inspect(f,1n,0n).score,700000n);assert.equal(inspect(f,0n,2n).score,700000n);assert.equal(inspect(f).samples,2);
});
test("repeated and out-of-order origins cannot accumulate independent credibility evidence",()=>{
 const f=fixture(),a=pair(f),b=pair(f);assert.equal(learn(f,b).status,"learned");
 assert.equal(learn(f,b).status,"correlated-or-superseded");assert.equal(learn(f,a).status,"correlated-or-superseded");
 const relay=pair(f,{origin:b.r.id});assert.equal(learn(f,relay).status,"correlated-or-superseded");assert.equal(inspect(f).samples,1);
});
test("incomparable, foreign, invalid and stale comparison boundaries do not alter credibility",()=>{
 const f=fixture(),a=pair(f,{checkSite:"b"}),b=pair(f,{actor:2n});sync(f);const before=f.world.checkpoint();
 assert.equal(learn(f,a).status,"incomparable");assert.throws(()=>learn(f,b),/actor-owned/);
 assert.throws(()=>f.credibility.learn({actor:0n,binding,report:a.r.id,check:a.c.id,expectedRevision:f.world.revision+1}),/Stale/);
 assert.throws(()=>inspect(f,0n,0n),/Invalid credibility source/);assert.deepEqual(f.world.checkpoint(),before);
});
test("evaluation pins actor, source, domain, time and prior learning witness",()=>{
 const f=fixture(),prior=evaluate(f),profile=f.credibility.configuration().id;
 const read=(e,actor=0n,source=1n,at=f.world.time)=>projectCredibilityTrust(f.world,{eventId:e.id,profile,actor,source,domain,at});
 assert.equal(read(prior).score,700000n);assert.deepEqual(prior.causes,[]);
 const a=learn(f,pair(f)).event,r=evaluate(f);assert.equal(read(r).score,760000n);assert.deepEqual(r.causes,[a.id]);
 assert.throws(()=>read(r,2n),/actor-owned/);assert.throws(()=>read(r,0n,2n),/actor-owned/);f.world.advanceLifecycle(1n);assert.throws(()=>read(r),/actor-owned/);
 assert.equal(read(r,0n,1n,0n).score,760000n);
});
test("historical credibility replay is exact and policy change invalidates learned history",()=>{
 const f=fixture();learn(f,pair(f));learn(f,pair(f,{observed:false}));evaluate(f);const copy=fixture({world:MacroWorld.fromCheckpoint(f.world.checkpoint())});
 assert.deepEqual(inspect(copy),inspect(f));assert.deepEqual(copy.credibility.stats(),f.credibility.stats());assert.deepEqual(copy.world.checkpoint(),f.world.checkpoint());
 const changed=fixture({world:MacroWorld.fromCheckpoint(f.world.checkpoint()),agreementGain:0n});assert.throws(()=>sync(changed),/learning history/);
});
test("scheduler pins comparison definitions and numerical learning policy",()=>{
 const f=fixture(),s=new ActivationScheduler({world:f.world});installSourceCredibility(s,{bindings});const cp=s.checkpoint();
 const same=new ActivationScheduler({world:MacroWorld.fromCheckpoint(f.world.checkpoint())});installSourceCredibility(same,{bindings});same.restoreCheckpoint(cp);assert.deepEqual(same.checkpoint(),cp);
 const changed=new ActivationScheduler({world:MacroWorld.fromCheckpoint(f.world.checkpoint())});installSourceCredibility(changed,{bindings,prior:500000n});assert.throws(()=>changed.restoreCheckpoint(cp),/Incompatible credibility profile/);
});
