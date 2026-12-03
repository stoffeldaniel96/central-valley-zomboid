// Inventory credit is a proposed physical purchase plus a liability.
// The shared decision engine may select it, but cannot commit the terms.
import {evaluateAgreementParty} from "./financial-agreements.mjs";
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const nat=x=>typeof x==="bigint"&&x>=0n;
function previewCreditChoice({world,ledger,position,proposal,id,creditorPreference}){
 if(!token(id)||typeof creditorPreference!=="function"||position?.revision!==world.revision||position.at!==world.time||position.actor!==proposal?.buyer||position.unit!==proposal.unit||!nat(position.through)||position.through<world.time)throw Error("Invalid credit choice boundary");
 const p=ledger.previewCreditProcurement(proposal,{expectedRevision:position.revision});
 if(!p.feasible)return null;
 const t=p.terms;
 if(t.buyer!==position.actor||t.unit!==position.unit||!nat(t.principal)||t.principal===0n||!nat(t.quantity)||t.quantity===0n||!nat(t.dueAt)||t.dueAt<=world.time)throw Error("Invalid credit choice terms");
 const preference=creditorPreference(structuredClone(t),structuredClone(p.credit));
 if(world.revision!==position.revision)throw Error("Creditor preference mutated world");
 if(preference?.actor!==t.seller)throw Error("Wrong credit preference actor");
 const assessment=evaluateAgreementParty(preference);
 if(!assessment.eligible)return null;
 const bucket=t.dueAt<=position.through?"due":"deferred";
 return {choice:{id,kind:"credit",spend:0n,proposal:structuredClone(proposal),terms:structuredClone(t)},action:{id,ticks:1,requires:[],minimum:{cash:0n},delta:{cash:0n,stock:t.quantity,[bucket]:t.principal}},creditorAssessment:assessment};
}
function executeCreditChoice({world,ledger,choice,expectedRevision,buyerAssent,creditorAssent}){
 if(expectedRevision!==world.revision||choice?.kind!=="credit"||choice.spend!==0n||!choice.proposal||!choice.terms)throw Error("Stale or invalid credit choice");
 if(typeof buyerAssent!=="boolean"||typeof creditorAssent!=="boolean")throw Error("Explicit bilateral credit assent required");
 if(!buyerAssent||!creditorAssent)return {outcome:"declined"};
 const p=ledger.previewCreditProcurement(choice.proposal,{expectedRevision});
 if(!p.feasible)return {outcome:"infeasible",issues:p.issues};
 for(const k of ["procurement","quantity","buyer","seller","unit","delay","principal","dueAt"])if(p.terms[k]!==choice.terms[k])throw Error("Credit terms changed");
 return ledger.creditProcure({...choice.proposal,buyerAssent,creditorAssent},{expectedRevision});
}
export {previewCreditChoice,executeCreditChoice};
