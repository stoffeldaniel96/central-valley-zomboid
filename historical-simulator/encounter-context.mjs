// Directed perception and communication reference. Coarse contact is
// objective model evidence, not proof that either participant noticed it.
import {encounterPeer} from "./spatial-encounter.mjs";
const U=1000000n,cmp=(a,b)=>a<b?-1:a>b?1:0,ratio=x=>typeof x==="bigint"&&x>=0n&&x<=U;
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,95}$/.test(x);
const actorId=x=>typeof x==="bigint"&&x>=0n;
const unique=xs=>new Set(xs).size===xs.length;
function profile(p){
 if(!p||!ratio(p.attention)||!ratio(p.visibility)||!Array.isArray(p.send)||!Array.isArray(p.receive)||[p.send,p.receive].some(xs=>xs.length>32||!xs.every(token)||!unique(xs)))throw Error("Invalid encounter perception profile");
 return {attention:p.attention,visibility:p.visibility,send:[...p.send].sort(cmp),receive:[...p.receive].sort(cmp)};
}
function binding(b){
 if(b===undefined||b===null)return null;
 if(!token(b.region)||!token(b.id))throw Error("Invalid encounter environmental binding");
 return {region:b.region,id:b.id};
}
function condition(world,b){
 if(b===null)return null;
 const c=world.condition(b.region,b.id);
 return c??{...b,value:null,lastEvent:null};
}
const open=c=>c===null||c.value===true;
// Pure, replayable reference operators. Sight and signal reception are
// separate; a heard message can precede visual awareness of its sender.
function replayEncounterContext(input){
 const {site,actor,other}=input;
 const awarenessScore=open(input.sight)?site.visibility*other.visibility*actor.attention/(U*U):0n;
 const aware=awarenessScore>0n&&awarenessScore>=site.awarenessThreshold;
 const channel=(sender,receiver)=>{
  const candidates=site.channels.map((c,i)=>{
   const compatible=sender.send.includes(c.id)&&receiver.receive.includes(c.id);
   const available=open(input.channels[i]);
   const score=compatible&&available?c.strength*receiver.attention/U:0n;
   return {id:c.id,compatible,available,score,receivable:score>0n&&score>=site.receptionThreshold};
  });
  const selected=candidates.filter(c=>c.receivable).sort((a,b)=>cmp(b.score,a.score)||cmp(a.id,b.id))[0]??null;
  return {candidates,received:selected!==null,channel:selected?.id??null,strength:selected?.score??0n};
 };
 return {aware,awarenessScore,outbound:channel(actor,other),inbound:channel(other,actor)};
}
function createEncounterContext(world,{id="reference.encounter-context.v1",actors,sites,fallback=null,persistent=null,cohorts=[]}){
 if(!world||!token(id)||!Array.isArray(actors)||actors.length>4096||!Array.isArray(sites)||!sites.length||sites.length>100000)throw Error("Invalid encounter context configuration");
 if(persistent!==null&&(!persistent.boundTo?.(world)||typeof persistent.prepare!=="function"||typeof persistent.read!=="function"||typeof persistent.configuration!=="function"))throw Error("Invalid persistent perception binding");
 const people=new Map(),locations=new Map(),roles=new Map();
 if(!Array.isArray(cohorts)||cohorts.length>64)throw Error("Invalid perception cohorts");
 for(const c of cohorts){if(!token(c?.role)||!token(c.group)||roles.has(c.role))throw Error("Invalid perception cohort");world.groupMembers(c.group);roles.set(c.role,{role:c.role,group:c.group,...profile(c)})}
 function resolve(actor,role){const c=roles.get(role?.id);return people.get(actor)??(c&&c.group===role?.group&&world.groupMembershipBefore(c.group,actor).member?profile(c):null)}
 for(const a of actors){
  if(!actorId(a.actor)||a.actor>=world.total||people.has(a.actor))throw Error("Invalid encounter perception actor");
  people.set(a.actor,profile(a));
 }
 const unknown=fallback===null?{attention:0n,visibility:0n,send:[],receive:[]}:profile(fallback);
 for(const s of sites){
  if(!token(s.region)||locations.has(s.region)||!ratio(s.visibility)||!ratio(s.awarenessThreshold)||!ratio(s.receptionThreshold)||!Array.isArray(s.channels)||s.channels.length>32||!unique(s.channels.map(c=>c.id)))throw Error("Invalid encounter context site");
  const channels=s.channels.map(c=>{
   if(!token(c.id)||!ratio(c.strength))throw Error("Invalid encounter channel");
   return {id:c.id,strength:c.strength,condition:binding(c.condition)};
  }).sort((a,b)=>cmp(a.id,b.id));
  locations.set(s.region,{region:s.region,visibility:s.visibility,awarenessThreshold:s.awarenessThreshold,receptionThreshold:s.receptionThreshold,sight:binding(s.sight),channels});
 }
 const config={version:1,id,actors:[...people].sort(([a],[b])=>cmp(a,b)).map(([actor,p])=>({actor,...p})),sites:[...locations.values()].sort((a,b)=>cmp(a.region,b.region)),fallback:unknown,...(roles.size?{cohorts:[...roles.values()].sort((a,b)=>cmp(a.role,b.role))}:{}),...(persistent?{persistent:persistent.configuration()}: {})};
 return {boundTo:w=>w===world,configuration:()=>structuredClone(config),...(persistent?{prepare:()=>persistent.prepare()}:{}),observe({eventId,actor,expectedRevision}){
  if(world.revision!==expectedRevision)throw Error("Stale encounter context revision");
  const contact=encounterPeer(world,{eventId,actor});
  if(!contact||contact.at!==world.time)throw Error("Encounter context requires contemporaneous contact");
  const a=world.locate(actor),b=world.locate(contact.other);
  if(a.region!==contact.region||b.region!==contact.region)throw Error("Encounter context requires current co-location");
  const site=locations.get(contact.region)??{region:contact.region,visibility:0n,awarenessThreshold:U,receptionThreshold:U,sight:null,channels:[]};
  const own=persistent?.read({actor,keys:["attention","visibility"],expectedRevision}),peer=persistent?.read({actor:contact.other,keys:["attention","visibility"],expectedRevision});
  const input={site,actor:{...(resolve(actor,contact.role)??unknown),...own?.values},other:{...(resolve(contact.other,contact.otherRole)??unknown),...peer?.values},sight:condition(world,site.sight),channels:site.channels.map(c=>condition(world,c.condition))};
  const causes=[...new Set([...([input.sight,...input.channels].map(c=>c?.lastEvent)),...(own?.causes??[]),...(peer?.causes??[])].filter(Number.isSafeInteger))].sort(cmp);
  return structuredClone({version:1,model:id,classification:"modeled-perception-and-channel-attribution",eventId,actor,other:contact.other,at:world.time,revision:expectedRevision,input,result:replayEncounterContext(input),...(persistent?{persistent:{actor:own.observations,other:peer.observations}}:{}),causes});
 }};
}
export {createEncounterContext,replayEncounterContext};
