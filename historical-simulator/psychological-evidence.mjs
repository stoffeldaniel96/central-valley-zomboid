// Actor-scoped evidence for the reference appraisal contract. Objective
// exposure and modeled appraisal are separate committed records; neither
// proves what a person consciously thought or later remembered.
import {compilePsychology} from "./psychology-reference.mjs";
import {projectOccurrence} from "./history-model.mjs";
const involved=(event,actor)=>projectOccurrence(event).roles.some(r=>r.ranges.some(x=>x.start<=actor&&actor<x.end));
const equal=(a,b)=>a===b||!!a&&!!b&&typeof a==="object"&&typeof b==="object"&&Array.isArray(a)===Array.isArray(b)&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&equal(a[k],b[k]));
function projectPsychologicalAppraisal(world,event,actor,{verify=false}={}){
 const a=event.evidence?.psychologicalAppraisal;if(a?.version!==1||a.result?.actor!==actor)return null;
 const input=a.inputs,scope=input?.scope,sourceId=Number(input?.occurrence),feedback=event.evidence.temporalFeedback;
 if(!involved(event,actor)||scope?.actor!==actor||scope.world!==world.id||!Number.isSafeInteger(sourceId)||sourceId<1||sourceId>=event.id||String(sourceId)!==input.occurrence||!event.causes.includes(sourceId)||a.result.occurrence!==input.occurrence||a.result.model!==a.profile?.id||a.result.version!==1||feedback?.version!==1||feedback.actor!==actor||!equal(feedback.values,a.result.impulses))throw Error("Invalid committed appraisal evidence");
 const source=world.events(sourceId-1,1)[0];
 if(source?.id!==sourceId||!involved(source,actor))throw Error("Invalid appraisal exposure source");
 if(verify&&!equal(compilePsychology(a.profile).appraise(input),a.result))throw Error("Recorded psychological appraisal replay mismatch");
 return {kind:"psychological-appraisal",classification:verify?"verified-reference-appraisal-replay":"committed-model-appraisal",model:a.result.model,version:1,eventId:event.id,sourceEvent:sourceId,actor,at:event.at,inputs:structuredClone(input),result:structuredClone(a.result),limitations:["Reference parameters are not empirically calibrated","Model appraisal is not a verbatim thought, reported belief, diagnosis or autobiographical memory"]};
}
export {projectPsychologicalAppraisal};
