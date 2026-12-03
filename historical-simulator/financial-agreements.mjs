// Both parties independently evaluate the same proposed agreement through
// their own observations and generic motivation policy. Forecasts are not assent.
import {compileMotivation} from "./motivation-template.mjs";
import {compileInstrumental} from "./instrumental-opportunities.mjs";
function evaluateAgreementParty(p){
 if(typeof p?.actor!=="bigint"||p.actor<0n)throw Error("Invalid agreement actor");
 const model=compileMotivation(p.motivation);
 const x=p.instrumental===undefined?model.evaluate({subject:p.subject,current:p.current,after:p.after}):compileInstrumental(p.instrumental.graph,p.instrumental.limits).evaluate({owner:p.instrumental.root,model,subject:p.subject});
 return {actor:p.actor,eligible:x.eligible,score:x.score,...(x.path?{path:x.path,complete:x.complete}:{reasons:x.reasons})};
}
function evaluateBilateral({debtor,creditor}){
 if(typeof debtor?.actor!=="bigint"||typeof creditor?.actor!=="bigint"||debtor.actor<0n||creditor.actor<0n||debtor.actor===creditor.actor)throw Error("Invalid bilateral actors");
 const a=evaluateAgreementParty(debtor),b=evaluateAgreementParty(creditor);
 return {debtor:a,creditor:b,mutuallyPreferred:a.eligible&&b.eligible};
}
export {evaluateBilateral,evaluateAgreementParty};
