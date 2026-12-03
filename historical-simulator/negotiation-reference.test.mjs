import test from "node:test";
import assert from "node:assert/strict";
import {createReferenceEconomy,referenceSummary,runReferenceEconomy} from "./reference-economy.mjs";
const options={financial:true,recovery:true,adaptive:true,temporal:true,allocation:true,negotiation:true};
test("authoritative extension preview is consent-free and side-effect-free",()=>{
 const a=createReferenceEconomy({financial:true,recovery:true,temporal:true});a.scheduler.advance(17n);
 const id="recurring:"+a.expenses[1]+":1",o=a.ledger.obligation(id);
 assert.equal(o.remaining,2n);
 const rev=a.world.revision,proposal={id,debtor:1n,creditor:2n,dueAt:17n+72n};
 const before=a.world.checkpoint(),p=a.ledger.previewObligationExtension(proposal,{expectedRevision:rev});
 assert.equal(p.terms.principal,o.remaining);assert.deepEqual(a.world.checkpoint(),before);
 assert.throws(()=>a.ledger.extendObligation({...proposal,debtorAssent:true,creditorAssent:false},{expectedRevision:rev}),/assent/);
});
test("negotiation reference preserves all seven conservation checks and deterministic continuation",()=>{
 for(const disruption of [false,true])assert.ok(Object.values(runReferenceEconomy({...options,disruption}).final.checks).every(Boolean));
 const a=createReferenceEconomy(options);a.scheduler.advance(171n);const b=createReferenceEconomy({checkpoint:a.checkpoint()});a.scheduler.advance(672n);while(!b.scheduler.advance(672n,{budget:7}).complete){}
 assert.deepEqual(a.checkpoint(),b.checkpoint());assert.deepEqual(referenceSummary(a),referenceSummary(b));
});
