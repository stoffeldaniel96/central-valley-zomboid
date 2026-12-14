import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {inspectConditions,inspectSituatedAffordance,conditionDiscontinuities} from "./situated-affordances.mjs";
const requirement={region:"market",id:"public-rest-open",value:true};
function fixture(){
 const w=new MacroWorld({id:"situated-reference",count:2n,initialState:"susceptible"});
 w.partition("world",[{id:"home",count:1n},{id:"market",count:1n}]);
 w.defineCondition({region:"market",id:"public-rest-open",value:true});
 w.defineCondition({region:"market",id:"access",value:false});
 return w;
}
const set=(w,id,value)=>w.setCondition({region:"market",id,value,reason:"External local change"});
const inspect=(w,actor,extra={})=>inspectSituatedAffordance(w,{actor,region:"market",requirements:[requirement],...extra});
test("situated availability does not read or expose condition state to a remote or invisible subject",()=>{
 const w=fixture(),before=w.checkpoint();
 const remote=inspect(w,0n),invisible=inspect(w,1n,{visible:false});
 for(const r of [remote,invisible])assert.deepEqual(r,{local:false,available:false,checks:[],causes:[]});
 const view=inspect(w,1n);assert.equal(view.local,true);assert.equal(view.available,true);
 assert.equal(view.checks[0].actual.value,true);assert.deepEqual(w.checkpoint(),before);
 const closed=set(w,"public-rest-open",false);
 assert.deepEqual(inspect(w,1n).causes,[closed.id]);
 assert.equal(inspect(w,1n).available,false);
 assert.equal(inspect(w,1n,{requirements:[]}).available,true);
 assert.throws(()=>inspect(w,1n,{expectedRevision:before.revision}),/Stale situated affordance/);
});
test("multiple situated requirements are conjunctive, distinguish false from missing, and preserve historical evidence",()=>{
 const w=fixture(),access={region:"market",id:"access",value:false},requirements=[requirement,access];
 assert.equal(inspectConditions(w,requirements).available,true);
 const open=set(w,"access",true);
 assert.equal(inspectConditions(w,requirements).available,false);
 const historical=inspectConditions(w,requirements,open.id);
 assert.equal(historical.available,true);assert.equal(historical.checks[1].actual.value,false);
 assert.deepEqual(historical.causes,[]);
 assert.equal(inspectConditions(w,[{...access,id:"missing"}]).available,false);
 assert.throws(()=>inspectConditions(w,[access,access]),/Duplicate situated requirement/);
 assert.throws(()=>inspectConditions(w,[{...access,value:"false"}]),/Invalid situated requirement/);
});
test("condition continuity identifies actual changes through reopening without crediting future events",()=>{
 const w=fixture(),a=set(w,"access",true);
 const opening=w.recordAssessment({expectedRevision:w.revision,region:"market",template:"human",state:"susceptible",ranges:[{start:1n,end:2n}],activityId:"reference.local-rest",reason:"Local activity starts",causes:[a.id]});
 const closed=set(w,"public-rest-open",false),reopened=set(w,"public-rest-open",true);
 assert.deepEqual(conditionDiscontinuities(w,[requirement],opening.id,closed.id),[]);
 assert.deepEqual(conditionDiscontinuities(w,[requirement],opening.id,reopened.id),[closed.id]);
 assert.deepEqual(conditionDiscontinuities(w,[requirement],opening.id,w.eventCount+1),[reopened.id]);
 const b=MacroWorld.fromCheckpoint(w.checkpoint());
 assert.deepEqual(conditionDiscontinuities(b,[requirement],opening.id,b.eventCount+1),[reopened.id]);
 assert.throws(()=>conditionDiscontinuities(w,[{...requirement,value:false}],opening.id,w.eventCount+1),/Invalid situated opening/);
});
