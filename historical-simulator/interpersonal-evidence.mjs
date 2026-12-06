// Engine attribution replay; never a claim that the person consciously
// experienced, remembered or stated the model's interpretation.
import {interpretExpression,referenceInterpersonalPolicy} from "./interpersonal-model.mjs";
const U=1000000n;
const nat=x=>typeof x==="bigint"&&x>=0n;
const equal=(a,b)=>{
 if(a===b)return true;if(!a||!b||typeof a!=="object"||typeof b!=="object"||Array.isArray(a)!==Array.isArray(b))return false;
 const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&equal(a[k],b[k]));
};
function replayInterpersonalInterpretation(contact,evidence){
 const policy=referenceInterpersonalPolicy().id;
 if(contact?.version!==1||!nat(contact.sender)||!nat(contact.recipient)||contact.sender===contact.recipient||!["offer-support","set-boundary"].includes(contact.intention)||evidence?.version!==1||evidence.policy!==policy||typeof evidence.aware!=="boolean")throw Error("Invalid interpersonal interpretation replay");
 if(!evidence.aware){
  if(contact.received!==null||evidence.prior!==null)throw Error("Unaware contact cannot have a modeled reception");
  return {classification:"recorded-no-modeled-reception",policy,result:null,sourceVerification:"not-applicable"};
 }
 const p=evidence.prior,r=contact.received;
 if(!p||p.actor!==contact.recipient||p.other!==contact.sender||p.field!=="trustOffset"||p.unit!=="offset-micro-ratio"||typeof p.signedValue!=="bigint"||p.signedValue< -U||p.signedValue>U||p.value!==p.signedValue+U||!r?.appraisal)throw Error("Invalid recipient interpretation input");
 const result=interpretExpression({intention:contact.intention,trust:p.signedValue,disposition:r.appraisal.disposition,aware:true,intensity:r.appraisal.intensity});
 if(!equal(result,r))throw Error("Recorded recipient interpretation mismatch");
 return {classification:"verified-interpretation-model-replay",policy,result,sourceVerification:"recorded-input-only"};
}
function verifyInterpretationSource(prior,{actor,other,at,model,relationship,causes}){
 const trust=relationship?.values.trust??0n,anchor=relationship?.anchors.trust??{value:0n,at:0n,event:null};
 if(prior?.actor!==actor||prior.other!==other||prior.model!==model||prior.at!==at||prior.signedValue!==trust||prior.value!==trust+U||!equal(prior.anchor,{...anchor,value:anchor.value+U})||(anchor.event!==null&&!causes.includes(anchor.event)))throw Error("Recipient relationship source mismatch");
 return "verified-pre-contact-projection";
}
export {replayInterpersonalInterpretation,verifyInterpretationSource};
