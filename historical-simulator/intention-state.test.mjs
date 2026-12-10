import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {IntentionState} from "./intention-state.mjs";
const fixture=()=>{const w=new MacroWorld({id:"intention-test",count:3n,initialState:"susceptible"});return {w,s:new IntentionState(w)}};
const form=(s,id="meet",extra={})=>s.change({actor:0n,id,action:"form",reason:"recognized-need",motivation:"social",goal:{kind:"contact",target:"conversation",counterpart:1n},expiresAt:10n,...extra});
const change=(s,action,extra={})=>s.change({actor:0n,id:"meet",action,reason:"reference-decision",...extra});
function action(w,actor=0n){const p=w.locate(actor);return w.recordParticipation({expectedRevision:w.revision,region:p.region,activityId:"reference.contact-attempt",template:p.template,state:p.state,ranges:[{start:actor,end:actor+1n}],reason:"Actor attempts contact"}).id}
test("intention survives failed attempt, defers, resumes and recognizes successful outcome",()=>{
 const {w,s}=fixture();const f=form(s);assert.equal(f.intention.status,"formed");assert.equal(s.active(1n).length,0);
 change(s,"review",{reviewAt:0n,disposition:"pursuing"});const first=action(w);
 change(s,"attempt",{actionEvent:first,outcome:"failed",evidence:[first]});
 assert.equal(s.get(0n,"meet").attempts,1);assert.equal(s.get(0n,"meet").status,"formed");
 change(s,"review",{reviewAt:4n,disposition:"deferred"});assert.equal(s.due(0n).length,0);
 assert.throws(()=>change(s,"review",{reviewAt:0n,disposition:"pursuing"}),/Invalid intention review/);
 w.advanceLifecycle(4n);assert.equal(s.due(0n).length,1);
 change(s,"review",{reviewAt:4n,disposition:"pursuing"});const second=action(w);
 change(s,"attempt",{actionEvent:second,outcome:"succeeded",evidence:[second]});
 const done=change(s,"fulfill",{actionEvent:second,evidence:[second]});
 assert.equal(done.intention.status,"fulfilled");assert.equal(done.intention.attempts,2);assert.equal(s.active(0n).length,0);
 assert.deepEqual(new IntentionState(MacroWorld.fromCheckpoint(w.checkpoint())).get(0n,"meet"),done.intention);
 assert.throws(()=>change(s,"abandon"),/Invalid intention predecessor/);
 assert.equal(w.total,3n);
});
test("intentions are subjective records not reservations; expiry and active budget are explicit",()=>{
 const {w}=fixture(),s=new IntentionState(w,{maxActivePerActor:1});
 form(s);assert.throws(()=>form(s,"other"),/Intention budget exceeded/);
 assert.throws(()=>change(s,"expire"),/Premature/);
 w.advanceLifecycle(10n);assert.equal(s.due(0n).length,1);
 assert.throws(()=>change(s,"review",{reviewAt:10n,disposition:"pursuing"}),/Intention expired/);
 change(s,"expire");form(s,"other",{expiresAt:20n});assert.equal(s.active(0n).length,1);
 assert.equal(s.get(0n,"meet").status,"expired");
 assert.ok(w.events().every(e=>e.assessment&&e.activityId==="agency.intention.v1"));
 const read=s.active(0n);read[0].goal.target="modified";assert.equal(s.active(0n)[0].goal.target,"conversation");
});
test("stale, foreign, past and assessment-only evidence cannot authorize an attempt",()=>{
 const {w,s}=fixture();const past=action(w);form(s);change(s,"review",{reviewAt:0n,disposition:"pursuing"});
 const foreign=action(w,1n),revision=w.revision;
 for(const event of [past,foreign,s.get(0n,"meet").lastEvent])assert.throws(()=>change(s,"attempt",{actionEvent:event,outcome:"failed",evidence:[event]}),/recent actor action/);
 assert.equal(w.revision,revision);
 assert.throws(()=>s.change({actor:0n,id:"meet",action:"abandon",reason:"reference"},{expectedRevision:revision-1}),/Stale/);
 assert.throws(()=>change(s,"abandon",{unexpected:true}),/Invalid intention transition/);
 const real=action(w);assert.throws(()=>change(s,"attempt",{actionEvent:real,outcome:"failed",evidence:[]}),/Invalid intention attempt/);
 change(s,"attempt",{actionEvent:real,outcome:"failed",evidence:[real]});
 assert.throws(()=>change(s,"fulfill",{actionEvent:real,evidence:[real]}),/recent actor action/);
});
