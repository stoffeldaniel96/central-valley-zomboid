// Recognition is a read-only projection of existing actor knowledge,
// not another learned-state authority or a new shared action identity.
const physicalAction="cogr.common-person/concept/physical-action";
const restCapability="he.activity.recognize-rest";
const valid=x=>typeof x==="string"&&x.length>0;
function createSituatedRecognition({world,knowledge,requirements,id}){
 if(!knowledge?.boundTo(world)||!valid(id)||!requirements||Object.keys(requirements).some(k=>!["knowledge","capabilities"].includes(k)))throw Error("Invalid situated recognition profile");
 const config=knowledge.configuration();
 const normalize=(xs)=>{if(!Array.isArray(xs)||xs.some(x=>!valid(x))||new Set(xs).size!==xs.length)throw Error("Invalid recognition requirements");return [...xs].sort()};
 const required={knowledge:normalize(requirements.knowledge??[]),capabilities:normalize(requirements.capabilities??[])};
 if(!required.knowledge.length&&!required.capabilities.length)throw Error("Missing recognition requirements");
 // Validate identities even when the first actual resident is unavailable.
 if(required.capabilities.some(x=>!config.capabilities.includes(x)))throw Error("Unknown situated capability");
 const profile={version:1,id,knowledgeProfile:config.id,source:config.source,requirements:required};
 function assess({actor,expectedRevision=world.revision}){
  if(world.revision!==expectedRevision)throw Error("Stale situated recognition");
  while(!knowledge.sync({budget:2048}).complete){}
  const rows=knowledge.evidence(actor,required).rows;
  if(world.revision!==expectedRevision)throw Error("Situated recognition mutated world");
  if(!rows.every(r=>r.known))return null;
  return {profile:id,knowledgeProfile:config.id,rows};
 }
 return Object.freeze({configuration:()=>structuredClone(profile),boundTo:w=>world===w,assess});
}
export {createSituatedRecognition,physicalAction,restCapability};
