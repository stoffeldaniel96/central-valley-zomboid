// Read-only transport-neutral inspector query. HTTP cursors encode exact
// ordinal strings and validate scope before they reach the index.
import {summarizeCitizen} from "./citizen-history.mjs";
const integer=(x,k,min=0,max=Number.MAX_SAFE_INTEGER)=>{
 if(typeof x==="string"&&/^\d+$/.test(x))x=Number(x);
 if(!Number.isSafeInteger(x)||x<min||x>max)throw Error("Invalid "+k);return x;
};
const ordinal=x=>{
 if(typeof x==="bigint"&&x>=0n)return x;
 if(typeof x==="string"&&/^(0|[1-9]\d*)$/.test(x))return BigInt(x);
 if(Number.isSafeInteger(x)&&x>=0)return BigInt(x);
 throw Error("Invalid citizen ordinal");
};
function inspectCitizenHistory(history,{generation,branch,time,revision},q={}){
 const actor=ordinal(q.id),limit=integer(q.limit??30,"history limit",1,100),scan=integer(q.scan??2048,"candidate budget",1,10000),indexBudget=integer(q.indexBudget??2048,"index budget",1,10000);
 if(q.generation!==undefined&&integer(q.generation,"generation")!==generation||q.revision!==undefined&&integer(q.revision,"revision")!==revision)throw Error("Stale citizen history observation");
 const profile=history.profile(actor);
 if(profile.branch!==branch||profile.at!==time)throw Error("Citizen history snapshot mismatch");
 let cursor,through;
 if(q.cursor!==undefined){
  if(typeof q.cursor!=="string"||q.cursor.length>2048)throw Error("Invalid citizen history cursor");
  let c;try{c=JSON.parse(q.cursor)}catch{throw Error("Invalid citizen history cursor")}
  if(c?.generation!==generation||c.branch!==branch||c.world!==profile.world||c.actor!==String(actor))throw Error("Citizen history cursor scope mismatch");
  through=integer(c.through,"history cutoff");cursor={world:c.world,branch:c.branch,actor,through,after:integer(c.after,"history cursor")};
  if(q.through!==undefined&&integer(q.through,"history cutoff")!==through)throw Error("Citizen history cursor cutoff mismatch");
 }else if(q.through!==undefined)through=integer(q.through,"history cutoff");
 const page=history.indexedPage({actor,cursor,through,limit,scan,indexBudget});
 const continuation=page.complete?null:JSON.stringify({...page.cursor,actor:String(actor),generation});
 return {generation,branch,time,revision,profile,context:history.context(actor),page:{...page,cursor:continuation},index:history.indexStats(),summary:page.complete&&page.after===0?summarizeCitizen([page]):null};
}
// Explicit bounded explanation query; no user-supplied hypothesis via GET.
function inspectDecisionExplanation(history,{generation,branch,time,revision},q={}){
 if(q.generation!==undefined&&integer(q.generation,"generation")!==generation||q.revision!==undefined&&integer(q.revision,"revision")!==revision)throw Error("Stale decision explanation observation");
 const actor=ordinal(q.id),profile=history.profile(actor);
 if(profile.branch!==branch||profile.at!==time)throw Error("Decision explanation snapshot mismatch");
 const eventId=integer(q.eventId,"event",1,profile.through),causalBudget=integer(q.causalBudget??32,"causal budget",0,256),workBudget=integer(q.workBudget??8192,"explanation work budget",0,65536);
 return {generation,branch,time,revision,explanation:history.explainDecision({actor,eventId,causalBudget,workBudget})};
}
export {inspectCitizenHistory,inspectDecisionExplanation};
