// A negotiated extension is a present contractual choice, not debt relief.
// The creditor sees only the proposed terms and its own supplied measurements.
import {evaluateAgreementParty} from "./financial-agreements.mjs";
const validId=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x);
const nonnegative=x=>typeof x==="bigint"&&x>=0n;
function previewExtensionChoice({world,ledger,position,proposal,id,creditorPreference}){
 if(!validId(id)||typeof creditorPreference!=="function"||position?.revision!==world.revision||position.at!==world.time||proposal?.debtor!==position.actor||!nonnegative(position.through)||position.through<world.time)throw Error("Invalid extension choice boundary");
 const preview=ledger.previewObligationExtension(proposal,{expectedRevision:world.revision}),t=preview.terms;
 if(t.unit!==position.unit||t.debtor!==position.actor||t.principal<=0n||t.priorDueAt>position.through||t.dueAt<=position.through||t.principal>position.recognizedThrough)throw Error("Extension must shift a known liability beyond the horizon");
 const p=creditorPreference(structuredClone(t));
 if(world.revision!==position.revision)throw Error("Creditor preference mutated world");
 if(p?.actor!==t.creditor)throw Error("Wrong creditor preference actor");
 const assessment=evaluateAgreementParty(p);
 if(!assessment.eligible)return null;
 const choice={id,kind:"extend",spend:0n,proposal:structuredClone(proposal),terms:structuredClone(t)};
 // This moves a claim between time buckets; total principal is unchanged.
 return {choice,action:{id,ticks:1,requires:[],minimum:{cash:0n,due:t.principal},delta:{cash:0n,due:-t.principal,deferred:t.principal}},creditorAssessment:assessment};
}
function executeExtensionChoice({world,ledger,choice,expectedRevision,debtorAssent,creditorAssent}){
 if(expectedRevision!==world.revision||choice?.kind!=="extend"||choice.spend!==0n||!choice.proposal||!choice.terms)throw Error("Stale or invalid extension choice");
 if(typeof debtorAssent!=="boolean"||typeof creditorAssent!=="boolean")throw Error("Explicit bilateral assent required");
 if(!debtorAssent||!creditorAssent)return {outcome:"declined"};
 const current=ledger.previewObligationExtension(choice.proposal,{expectedRevision}).terms;
 for(const k of ["id","debtor","creditor","unit","principal","originalDueAt","priorDueAt","dueAt","amendments","prior"])if(current[k]!==choice.terms[k])throw Error("Extension terms changed");
 const result=ledger.extendObligation({...choice.proposal,debtorAssent,creditorAssent},{expectedRevision});
 return {outcome:"extended",...result};
}
export {previewExtensionChoice,executeExtensionChoice};
