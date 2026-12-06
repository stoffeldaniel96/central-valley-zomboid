import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {CitizenHistory} from "./citizen-history.mjs";
import {commitSemanticUtterance,commitSubjectiveRecord} from "./subjective-history.mjs";
const U=1000000n;
test("direct and indexed citizen history keep thoughts, rationale and recollections actor-scoped",()=>{
 const w=new MacroWorld({id:"subjective-citizen-history",count:3n,initialState:"susceptible"});
 const thought=commitSubjectiveRecord(w,{expectedRevision:w.revision,actor:0n,kind:"thought",frame:{meaning:"private-doubt",other:1n,stance:"evaluation"},confidence:U});
 const speech=commitSemanticUtterance(w,{expectedRevision:w.revision,actor:0n,recipient:1n,frame:{meaning:"public-reason",other:1n,stance:"rationale"},received:null,source:thought.id});
 const enc=commitSubjectiveRecord(w,{expectedRevision:w.revision,actor:0n,kind:"memory-encoding",source:speech.id,confidence:U});
 const recall=commitSubjectiveRecord(w,{expectedRevision:w.revision,actor:0n,kind:"recall",source:enc.id,frame:{meaning:"different-reason",other:1n,stance:"rationale"},confidence:500000n});
 const h=new CitizenHistory({world:w}),cp=w.checkpoint();
 for(const actor of [0n,1n,2n]){
  const direct=h.page({actor}),indexed=h.indexedPage({actor});assert.deepEqual(direct.rows,indexed.rows);
  const facts=direct.rows.flatMap(r=>r.facts);
  for(const kind of ["semantic-thought","semantic-utterance","semantic-memory-encoding","semantic-recall"])assert.equal(facts.some(f=>f.kind===kind),actor===0n);
  assert.equal(facts.some(f=>f.kind==="semantic-reception"),false);
 }
 const q={actor:0n,eventId:recall.id,hypotheses:[{id:"possible",frame:{meaning:"reconsidered",other:1n,stance:"evaluation"},sourceEvents:[thought.id],assumptions:["Prior doubt remained salient"]}]};
 assert.equal(h.elaborateThought(q).candidates[0].status,"conditional-not-recorded");
 assert.deepEqual(w.checkpoint(),cp);
});
