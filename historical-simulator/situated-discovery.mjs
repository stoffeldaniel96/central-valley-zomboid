// Sparse, journal-derived identity recognition of visible local sites.
// A discovery is not a current availability belief or permission to use it.
import {inspectSituatedAffordance} from "./situated-affordances.mjs";
import {physicalAction,restCapability} from "./situated-recognition.mjs";
import {ActorSemanticKnowledge} from "./actor-semantic-knowledge.mjs";
import {encodeCheckpoint} from "./checkpoint-codec.mjs";
const mechanism="shared.situated-discovery.v1",cmp=(a,b)=>a<b?-1:a>b?1:0;
const nat=x=>typeof x==="bigint"&&x>=0n;
const token=x=>typeof x==="string"&&x.length>0&&x.length<=200;
const links=xs=>[...new Set(xs.filter(Number.isSafeInteger))].sort(cmp);
const same=(a,b)=>encodeCheckpoint(a)===encodeCheckpoint(b);
class SituatedDiscovery{
 #world;#knowledge;#historyKnowledge;#profile;#sites=new Map();#seen=new Map();#cursor=0;
 constructor({world,corpus,knowledge,id,sites,requirements}){
  if(!knowledge?.boundTo(world)||!knowledge.compatible(corpus)||!token(id)||!Array.isArray(sites)||!sites.length||sites.length>4096||!requirements)throw Error("Invalid situated discovery profile");
  this.#world=world;this.#knowledge=knowledge;
  const k=knowledge.configuration();
  this.#historyKnowledge=new ActorSemanticKnowledge({world,corpus,id:k.id,capabilities:k.capabilities,cohorts:k.cohorts});
  const normalize=xs=>{if(!Array.isArray(xs)||xs.some(x=>!token(x))||new Set(xs).size!==xs.length)throw Error("Invalid discovery recognition requirements");return [...xs].sort(cmp)};
  const required={knowledge:normalize(requirements.knowledge??[]),capabilities:normalize(requirements.capabilities??[])};
  if(required.knowledge.some(x=>!corpus.recognizes(x))||required.capabilities.some(x=>!k.capabilities.includes(x)))throw Error("Unknown discovery recognition identity");
  for(const s of sites){
   if(!s||Object.keys(s).length!==4||!token(s.id)||!token(s.region)||!token(s.kind)||typeof s.visible!=="boolean"||this.#sites.has(s.id))throw Error("Invalid situated discovery site");
   world.summary(s.region);this.#sites.set(s.id,structuredClone(s));
  }
  this.#profile={version:1,id,knowledgeProfile:k.id,source:k.source,requirements:required,sites:[...this.#sites.values()].sort((a,b)=>cmp(a.id,b.id))};
 }
 boundTo(w){return w===this.#world}
 configuration(){return structuredClone(this.#profile)}
 #recognition(actor,history=false,n=null){
  const k=history?this.#historyKnowledge:this.#knowledge;
  while(!k.sync({budget:2048,...(history?{through:n-1}:{})}).complete){}
  return (history?k.evidenceBefore(actor,n,this.#profile.requirements):k.evidence(actor,this.#profile.requirements)).rows;
 }
 sync({budget=2048}={}){
  if(!Number.isSafeInteger(budget)||budget<1||budget>100000)throw Error("Invalid situated discovery budget");
  const w=this.#world,events=w.events(this.#cursor,budget);
  for(const e of events){
   if(e.id!==this.#cursor+1)throw Error("Situated discovery event gap");
   if(e.activityId===mechanism&&e.evidence?.situatedDiscovery?.profile===this.#profile.id){
    const d=e.evidence.situatedDiscovery,s=this.#sites.get(d.site),actor=d.actor,seen=this.#seen.get(actor)??new Map();
    if(d.version!==1||!nat(actor)||actor>=w.total||!s?.visible||d.region!==s.region||d.kind!==s.kind||e.region!==s.region||e.kind!=="activity"||!e.assessment||e.template!=="human"||e.count!==1n||e.ranges?.length!==1||e.ranges[0].start!==actor||e.ranges[0].end!==actor+1n||!["susceptible","resistant","incubating"].includes(e.state)||seen.has(d.site))throw Error("Invalid situated discovery history");
    const rows=this.#recognition(actor,true,e.id);
    if(!rows.every(r=>r.known)||!same(rows,d.recognition)||!same(e.causes,links(rows.map(r=>r.sourceEvent))))throw Error("Invalid situated discovery recognition");
    seen.set(d.site,e.id);this.#seen.set(actor,seen);
   }
   this.#cursor=e.id;
  }
  return {cursor:this.#cursor,complete:this.#cursor===w.eventCount,work:events.length};
 }
 #ready(){while(!this.sync().complete){}}
 known(actor,site){
  if(!nat(actor)||actor>=this.#world.total||!this.#sites.has(site))throw Error("Invalid situated discovery query");
  this.#ready();const n=this.#seen.get(actor)?.get(site);return n===undefined?null:{profile:this.#profile.id,site,event:n};
 }
 // Enumerate only retained actor-owned encounters, not configured unseen sites.
 planningSources(actor){
  if(!nat(actor)||actor>=this.#world.total)throw Error("Invalid situated discovery query");
  this.#ready();
  return [...(this.#seen.get(actor)?.entries()??[])].map(([site,eventId])=>{
   const e=this.#world.events(eventId-1,1)[0],s=this.#sites.get(site);
   return {eventId,values:{profile:this.#profile.id,site,region:s.region,kind:s.kind,observedAt:e.at}};
  }).sort((a,b)=>cmp(a.values.site,b.values.site));
 }
 preview({actor,site,expectedRevision=this.#world.revision}){
  const w=this.#world,s=this.#sites.get(site);
  if(w.revision!==expectedRevision)throw Error("Stale situated discovery");
  if(!s||!nat(actor)||actor>=w.total)throw Error("Invalid situated discovery query");
  if(this.known(actor,site)||!inspectSituatedAffordance(w,{actor,region:s.region,visible:s.visible,expectedRevision}).available)return null;
  const recognition=this.#recognition(actor);
  return recognition.every(r=>r.known)?{version:1,profile:this.#profile.id,actor,site,region:s.region,kind:s.kind,recognition}:null;
 }
 observe({actor,site,expectedRevision}){
  const w=this.#world,d=this.preview({actor,site,expectedRevision});
  if(!d)throw Error("Situated discovery requires a new recognized local encounter");
  const p=w.locate(actor);
  const e=w.recordAssessment({expectedRevision,region:d.region,activityId:mechanism,template:p.template,state:p.state,ranges:[{start:actor,end:actor+1n}],reason:"Resident recognizes a visible local affordance",causes:links(d.recognition.map(r=>r.sourceEvent)),evidence:{situatedDiscovery:d}});
  this.#ready();return e;
 }
}
function installSituatedDiscovery(scheduler,{discovery,actors,priority=2,id="activity.situated-discovery"}){
 const w=scheduler.world;
 if(!discovery.boundTo(w)||!Array.isArray(actors)||actors.length>4096||actors.some(a=>!nat(a)||a>=w.total)||new Set(actors).size!==actors.length||!Number.isSafeInteger(priority))throw Error("Invalid situated discovery provider");
 const config={version:1,profile:discovery.configuration(),actors:[...actors].sort(cmp),priority};
 const sites=config.profile.sites;
 const key=(actor,site)=>actor+":"+site;
 scheduler.register({id,saveState:()=>structuredClone(config),loadState:s=>{if(!same(s,config))throw Error("Incompatible situated discovery checkpoint")},plan({time}){
  return config.actors.flatMap(actor=>sites.flatMap(s=>discovery.preview({actor,site:s.id})?[{key:key(actor,s.id),at:time,priority,payload:{actor,site:s.id}}]:[]));
 },execute({time,activation}){
  const {actor,site}=activation.payload;
  if(!config.actors.includes(actor)||activation.key!==key(actor,site)||activation.priority!==priority||activation.at!==time||!discovery.preview({actor,site}))throw Error("Invalid situated discovery activation");
  discovery.observe({actor,site,expectedRevision:w.revision});
 }});
}
export {SituatedDiscovery,installSituatedDiscovery,mechanism as situatedDiscoveryActivity};
