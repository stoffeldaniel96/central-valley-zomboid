// HE-side realization contract, not a COGR wire protocol or cognitive runtime.
// Host facts, participation evidence, unresolved material and opaque
// agent-local continuity are deliberately separate. No global truth is
// injected into a Coggent's memory by this module.
import {projectOccurrence} from "./history-model.mjs";
import {localGroups,homeGroup,assignmentGroup} from "./local-activity.mjs";
import {HouseholdIndex} from "./households.mjs";
const PROFILE="he.cognitive-continuity.v1";
const COGR_REVISION="758d81cb04f83ab2a4e3b4f80a04679d453d2673";
const LIVING=new Set(["susceptible","resistant","incubating","ill"]);
const contains=(rs,id)=>rs.some(r=>r.start<=id&&id<r.end);
const int=(v,label,min,max)=>{if(!Number.isSafeInteger(v)||v<min||v>max)throw Error("Invalid "+label);return v};
const exact=(v,label)=>{if(typeof v==="bigint"&&v>=0n)return v;if(typeof v==="string"&&/^(0|[1-9][0-9]*)$/.test(v))return BigInt(v);if(Number.isSafeInteger(v)&&v>=0)return BigInt(v);throw Error("Invalid "+label)};
const text=(v,label,max=256)=>{if(typeof v!=="string"||!v.trim()||v.length>max)throw Error("Invalid "+label);return v};
const only=(obj,keys,label)=>{if(!obj||typeof obj!=="object"||Array.isArray(obj)||Object.keys(obj).some(k=>!keys.includes(k)))throw Error("Invalid "+label);return obj};
const identity=(w,id)=>({namespace:w.id,ordinal:String(id),key:JSON.stringify([w.id,String(id)])});
const settled=run=>{const next=run.scheduler.next();if(next&&next.at<=run.world.time)throw Error("Realization requires a settled simulation boundary")};
function bindContinuity(world){world.bindDetailProfile("human",PROFILE)}
// Keep these source contracts independent of transport or COGR internal IDs.
// A seed is input to future deterministic elaboration, not a fabricated trait.
function realizationSeed(w,id){return {algorithm:"he.seed-coordinate.v1",namespace:w.id,ordinal:String(id),purpose:"cognitive-initialization",value:JSON.stringify(["he.seed-coordinate.v1",w.id,String(id),"cognitive-initialization"])}}
function ownEvidence(event,id){
 const o=projectOccurrence(event),roles=o.roles.filter(r=>contains(r.ranges,id));
 if(!roles.length)return null;
 // Only own participation and self effects. Other role participants,
 // global stock totals, hidden disease facts, diagnostic causes, reasons,
 // and authoritative evidence are intentionally NOT exported as memories.
 // Even these records are candidates for perceptual interpretation,
 // not assertions that the participant consciously perceived them.
 if(o.assessment||o.kind==="detail"||o.kind==="transition"||o.kind==="interaction"&&!o.observation)return null;
 const keys=new Set(roles.map(r=>r.key));
 const effects=o.effects.filter(e=>keys.has(e.role)&&e.kind==="transfer").map(e=>({kind:"own-transfer",from:e.from,to:e.to}));
 return {eventId:o.eventId,at:String(o.at),kind:o.kind,mechanism:o.mechanism,roles:roles.map(r=>({key:r.key,region:r.region})),effects,epistemicStatus:"participation-evidence-only"};
}
function readParticipation(run,id,{before,limit=32,scanLimit=2048}={}){
 settled(run);const w=run.world,n=exact(id,"identity");w.locate(n);
 let cursor=before===undefined?w.eventCount:int(before,"history cursor",0,w.eventCount);
 const high=cursor,cap=int(limit,"history limit",1,100),scan=int(scanLimit,"history scan bound",1,8192);
 const records=[];let scanned=0;
 while(cursor&&records.length<cap&&scanned<scan){
  const start=Math.max(0,cursor-Math.min(128,scan-scanned)),events=w.events(start,cursor-start);
  for(let i=events.length-1;i>=0&&records.length<cap;i--){cursor--;scanned++;const row=ownEvidence(events[i],n);if(row)records.push(row)}
 }
 return {order:"newest-first",before:high,nextBefore:cursor,complete:cursor===0,scanned,records};
}
function groupIds(data){return ["geography.food-workers","geography.service-workers",...(data.regions.some(r=>r.model&&r.demographics)?["geography.adults","geography.minors"]:[]),...(data.localActivity??[]).flatMap(localGroups)]}
function buildRealization(run,data,id,{before,limit,scanLimit,households}={}){
 settled(run);const w=run.world,n=exact(id,"identity"),entity=w.locate(n);
 if(entity.template!=="human")throw Error("Unsupported realization template");
 const memberships=groupIds(data).filter(g=>contains(w.groupMembers(g),n));
 const local=(data.localActivity??[]).map(c=>({city:c.city,home:c.homes.find(h=>memberships.includes(homeGroup(c,h)))??null,assignments:c.places.flatMap(p=>["staff","visitor"].filter(role=>memberships.includes(assignmentGroup(c,p,role))).map(role=>({place:p.id,purpose:p.purpose,role})))})).find(x=>x.home||x.assignments.length)??null;
 const hh=local?.home?(households??new HouseholdIndex(w,data)).locate(n):null;
 // Host-only physical household context. Co-residents' current locations,
 // lifecycle states, and beliefs are not needed to initialize this mind.
 const household=hh?{id:hh.id,kind:hh.kind,home:hh.home,source:hh.source,...(hh.kind==="household"?{members:hh.members.map(m=>({identity:identity(w,m.ordinal),ageClass:m.age}))}:hh.kind==="group-quarters"?{groupQuartersPopulation:String(hh.groupQuartersPopulation)}:{})}:null;
 const current=w.detail(n,PROFILE),continuity=current.fields.continuity??null;
 const homeRegion=local?.home?data.regions.find(r=>r.id===local.home):null;
 return {format:"he-realization-context",version:1,designBasis:{repository:"stoffeldaniel96/COGR",revision:COGR_REVISION,contract:"HE-side; COGR importer not implemented"},
  identity:identity(w,n),snapshot:{branch:run.branch,time:String(w.time),revision:w.revision,eventCount:w.eventCount,detailVersion:current.version},
  eligibility:{living:LIVING.has(entity.state),template:entity.template},
  hostFacts:{location:entity.region,lifecycle:entity.state,reserves:Object.fromEntries(Object.entries(entity.reserves??{}).map(([k,v])=>[k,String(v)])),ageClass:memberships.includes("geography.adults")?"adult":memberships.includes("geography.minors")?"minor":null,groups:memberships,local,household,provenance:{dataset:data.id,referenceDate:data.referenceDate,homeSource:homeRegion?.populationSource??null,householdSource:household?.source??null,localAssignmentSource:local?((data.localActivity??[]).find(c=>c.city===local.city)?.source??null):null}},
  initialization:{seed:realizationSeed(w,n),unresolvedScope:"not established by HE; a retained cognitive artifact may already resolve some domains",unresolved:["personal-name","exact-age","birthplace","residential-address","five-factor-dispositions","affective-state","semantic-memory","episodic-memory","procedural-memory","relationships-beyond-established-membership","beliefs","concerns","intentions"],constraints:["Do not contradict established host facts","Household membership does not establish kinship","Occupation assignment is not proof of competence","Participation does not establish conscious perception","Hidden lifecycle state is host-only"]},
  evidence:readParticipation(run,n,{before,limit,scanLimit}),
  cognitiveContinuity:{status:continuity?"retained":"unrealized",version:current.version,lastEvent:current.lastEvent,artifact:continuity}};
}
// Opaque JSON envelope: limit bytes/code units, depth, node count and keys.
// HE is storage authority for the artifact, NOT authority for its semantics.
// Only a trusted future adapter can validate the internal COGR representation.
function validatePayload(payload){
 let nodes=0,units=0;
 const walk=(v,depth)=>{
  if(++nodes>8192||depth>24)throw Error("Cognitive continuity payload exceeds structural bounds");
  if(v===null||typeof v==="boolean")return v;
  if(typeof v==="number"){if(!Number.isFinite(v))throw Error("Invalid continuity number");return v}
  if(typeof v==="string"){units+=v.length;if(units>131072)throw Error("Cognitive continuity payload too large");return v}
  if(Array.isArray(v))return v.map(x=>walk(x,depth+1));
  if(!v||typeof v!=="object"||![Object.prototype,null].includes(Object.getPrototypeOf(v)))throw Error("Invalid continuity JSON");
  return Object.fromEntries(Object.entries(v).map(([k,x])=>{units+=k.length;if(units>131072||["__proto__","constructor","prototype"].includes(k))throw Error("Invalid continuity key");return [k,walk(x,depth+1)]}));
 };
 const normalized=walk(payload,0);if(JSON.stringify(normalized).length>262144)throw Error("Cognitive continuity payload too large");return normalized;
}
function retainContinuity(run,request){
 settled(run);const w=run.world;
 only(request,["identity","snapshot","artifact"],"continuity request");
 const key=only(request.identity,["namespace","ordinal","key"],"identity"),n=exact(key.ordinal,"identity"),entity=w.locate(n);
 if(key.namespace!==w.id||key.key!==identity(w,n).key||entity.template!=="human"||!LIVING.has(entity.state))throw Error("Continuity identity mismatch or not living");
 const s=only(request.snapshot,["branch","time","revision","eventCount","detailVersion"],"snapshot"),current=w.detail(n,PROFILE);
 if(s.branch!==run.branch||s.time!==String(w.time)||s.revision!==w.revision||s.eventCount!==w.eventCount||s.detailVersion!==current.version)throw Error("Stale or foreign realization snapshot");
 const a=only(request.artifact,["format","version","producer","payload"],"continuity artifact");
 const artifact={format:text(a.format,"artifact format"),version:int(a.version,"artifact version",1,1000000),producer:text(a.producer,"producer"),payload:validatePayload(a.payload)};
 // Only this reserved sparse field may be written; no world facts, action
 // outcomes, membership, health or ownership are accepted through it.
 const event=w.commitDetail({ordinal:n,profile:PROFILE,expectedRevision:w.revision,expectedVersion:current.version,fields:{continuity:artifact},reason:"Retain adapter-provided cognitive continuity"});
 return {identity:identity(w,n),snapshot:{branch:run.branch,time:String(w.time),revision:w.revision,eventCount:w.eventCount,detailVersion:current.version+1},eventId:event.id};
}
export {PROFILE,bindContinuity,buildRealization,readParticipation,retainContinuity};
