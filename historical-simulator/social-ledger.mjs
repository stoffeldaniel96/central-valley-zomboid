// Sparse interpersonal evidence, distinct from inferred friendship,
// trust, beliefs or complete social networks. Only committed contacts
// and explicitly scoped observations can modify this state.
import {stratifiedRanges,selectExact} from "./selection.mjs";
const size=rs=>rs.reduce((n,r)=>n+r.end-r.start,0n);
const has=(rs,id)=>rs.some(r=>r.start<=id&&id<r.end);
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid social contract")};
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,63}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const int=(n,min,max)=>{if(!Number.isSafeInteger(n)||n<min||n>max)throw Error("Invalid social bound");return n};
const pair=(a,b)=>JSON.stringify([String(a<b?a:b),String(a<b?b:a)]);
function normalizeSocial(raw,{places,representatives,authority}){
 plain(raw,["version","policies","maxReportsPerPerson"]);if(raw.version!==1||!Array.isArray(raw.policies)||!raw.policies.length||raw.policies.length>32)throw Error("Invalid social policy");
 const ids=new Set();
 const policies=raw.policies.map(p=>{
  plain(p,["id","purpose","contactsPerTick","shareReports","repeatEvery","roleScope"]);
  if(!token(p.id)||ids.has(p.id)||!places.some(s=>s.purpose===p.purpose)||typeof p.shareReports!=="boolean"||p.shareReports&&!representatives)throw Error("Invalid social contact binding");ids.add(p.id);
  let roleScope;
  if(p.roleScope!==undefined){
   plain(p.roleScope,["organization","role"]);
   const r=authority?.roles.find(r=>r.organization===p.roleScope.organization&&r.id===p.roleScope.role);
   if(!r||r.facilities.some(id=>places.find(s=>s.id===id)?.purpose!==p.purpose))throw Error("Invalid social role scope");
   roleScope={organization:r.organization,role:r.id};
  }
  return {id:p.id,purpose:p.purpose,...(roleScope?{roleScope}:{}),contactsPerTick:int(p.contactsPerTick,1,16),shareReports:p.shareReports,...(p.repeatEvery===undefined?{}:{repeatEvery:int(p.repeatEvery,2,1000)})};
 }).sort((a,b)=>a.id.localeCompare(b.id));
 return {version:1,maxReportsPerPerson:int(raw.maxReportsPerPerson,1,64),policies};
}
class SocialLedger{
 #ties=new Map();#reports=new Map();#config;
 constructor(config){this.#config=config}
 #put(id,report){
  const records=this.#reports.get(id)??new Map(),old=records.get(report.topic);
  if(old&&old.sourceEvent>=report.sourceEvent)return false;
  if(!old&&records.size>=this.#config.maxReportsPerPerson)return false;
  records.set(report.topic,structuredClone(report));this.#reports.set(id,records);return true;
 }
 // The source is the actor's own committed action, not a global feed.
 observeOwnAction(w,result){
  const a=w.events(result.activityEvent-1,1)[0],c=w.events(result.conditionEvent-1,1)[0],e=c?.evidence;
  if(a?.activityId!=="organization.authorized-action"||!e?.customerAcceptance||e.authority.actor!==a.evidence.actor||!c.causes.includes(a.id))throw Error("Invalid direct social observation");
  const actor=a.evidence.actor;
  this.#put(actor,{topic:e.relationship,organization:e.customer,value:c.after,sourceEvent:c.id,heardEvent:a.id,at:c.at,from:null,hops:0});
 }
 #offers(a,b){
  const out=[];
  for(const [from,to] of [[a,b],[b,a]])for(const r of this.#reports.get(from)?.values()??[]){
   const dest=this.#reports.get(to),old=dest?.get(r.topic);
   if(old?.sourceEvent>=r.sourceEvent||!old&&(dest?.size??0)>=this.#config.maxReportsPerPerson)continue;
   out.push({from,to,report:r});
  }
  return out.sort((a,b)=>b.report.sourceEvent-a.report.sourceEvent||a.report.topic.localeCompare(b.report.topic)||(a.from<b.from?-1:a.from>b.from?1:0));
 }
 // The caller provides exact currently eligible staff ranges. A single
 // generated contact is committed as an actual two-person interaction.
 // An existing tie can recur; no pairwise inference from a group event.
 resolve(w,c,p,policy,eligible){
  let rest=eligible,committed=[];
  for(let k=0;k<policy.contactsPerTick&&size(rest)>=2n;k++){
   const known=policy.shareReports?[...this.#reports.keys()].filter(id=>has(rest,id)).sort((a,b)=>a<b?-1:a>b?1:0):[];
   const seed=JSON.stringify([c.city,p.id,String(w.time),policy.id,k]);
   const repeat=policy.repeatEvery&&w.time%BigInt(policy.repeatEvery)===0n?[...this.#ties.values()].find(t=>has(rest,t.a)&&has(rest,t.b)):null;
   const first=repeat?repeat.a:known.length?known[0]:stratifiedRanges(rest,1n,{seed:seed+":a"})[0].start;
   const available=selectExact(rest,[{start:first,end:first+1n}]).rest;
   const second=repeat?repeat.b:stratifiedRanges(available,1n,{seed:seed+":b"})[0].start;
   const a=w.locate(first),b=w.locate(second),key=pair(first,second),old=this.#ties.get(key),offer=policy.shareReports?this.#offers(first,second)[0]:null;
   const message=offer?{from:offer.from,to:offer.to,topic:offer.report.topic,organization:offer.report.organization,value:offer.report.value,sourceEvent:offer.report.sourceEvent,priorHeardEvent:offer.report.heardEvent,hops:offer.report.hops+1}:null;
   const roles=[a,b].map((e,i)=>({id:i?"peer-b":"peer-a",template:"human",state:e.state,count:1n,ranges:[{start:e.ordinal,end:e.ordinal+1n}]}));
   const causes=[...new Set([...(old?[old.lastEvent]:[]),...(message?[message.sourceEvent,message.priorHeardEvent]:[])])];
   const event=w.commitInteraction({expectedRevision:w.revision,region:p.id,interactionId:"social.contact",batches:1n,roles,observation:true,reason:"Resolved interpersonal contact",causes,evidence:{city:c.city,place:p.id,policy:policy.id,selection:repeat?"prior-contact":"available-cohort",classification:"resolved pair contact; no inferred friendship or conversation wording",...(message?{report:message}:{})}});
   this.#ties.set(key,{a:first<second?first:second,b:first<second?second:first,firstEvent:old?.firstEvent??event.id,lastEvent:event.id,contacts:(old?.contacts??0)+1});
   if(message)this.#put(message.to,{topic:message.topic,organization:message.organization,value:message.value,sourceEvent:message.sourceEvent,heardEvent:event.id,at:event.at,from:message.from,hops:message.hops});
   committed.push(event.id);rest=selectExact(available,[{start:second,end:second+1n}]).rest;
  }
  return committed;
 }
 report(id,topic){const r=this.#reports.get(id)?.get(topic);return r?structuredClone(r):null}
 person(id){return {contacts:[...this.#ties.values()].filter(t=>t.a===id||t.b===id).map(t=>({other:t.a===id?t.b:t.a,firstEvent:t.firstEvent,lastEvent:t.lastEvent,contacts:t.contacts})),reports:[...(this.#reports.get(id)?.values()??[])].map(r=>structuredClone(r))}}
 stats(){return {ties:this.#ties.size,reportHolders:this.#reports.size,reports:[...this.#reports.values()].reduce((n,r)=>n+r.size,0),contacts:[...this.#ties.values()].reduce((n,t)=>n+t.contacts,0)}}
 checkpoint(){return {version:1,ties:structuredClone([...this.#ties.values()]),reports:[...this.#reports].map(([id,rs])=>({id,records:structuredClone([...rs.values()])}))}}
 restore(s,{world}){
  plain(s,["version","ties","reports"]);if(s.version!==1||!Array.isArray(s.ties)||!Array.isArray(s.reports))throw Error("Invalid social checkpoint");
  const next=new Map(),reports=new Map(),event=id=>{if(!Number.isSafeInteger(id)||id<1||id>world.eventCount)throw Error("Invalid social event reference");return world.events(id-1,1)[0]},human=id=>{if(typeof id!=="bigint"||id<0n||world.locate(id).template!=="human")throw Error("Invalid social identity")};
  const participant=(e,id)=>e.participants?.some(p=>has(p.ranges,id));
  for(const t of s.ties){plain(t,["a","b","firstEvent","lastEvent","contacts"]);human(t.a);human(t.b);const first=event(t.firstEvent),last=event(t.lastEvent),key=pair(t.a,t.b);
   if(t.a>=t.b||next.has(key)||first.id>last.id||!Number.isSafeInteger(t.contacts)||t.contacts<1||t.contacts>last.id-first.id+1||[first,last].some(e=>e.interactionId!=="social.contact"||!participant(e,t.a)||!participant(e,t.b)))throw Error("Invalid social tie evidence");next.set(key,{...t})}
  for(const row of s.reports){plain(row,["id","records"]);human(row.id);if(reports.has(row.id)||!Array.isArray(row.records)||row.records.length>this.#config.maxReportsPerPerson)throw Error("Invalid social reports");const rs=new Map();
   for(const r of row.records){plain(r,["topic","organization","value","sourceEvent","heardEvent","at","from","hops"]);const source=event(r.sourceEvent),heard=event(r.heardEvent);
    if(rs.has(r.topic)||!source.evidence?.customerAcceptance||source.evidence.relationship!==r.topic||source.evidence.customer!==r.organization||source.after!==r.value||typeof r.at!=="bigint"||r.at!== (r.from===null?source.at:heard.at)||!Number.isSafeInteger(r.hops)||r.hops<0)throw Error("Invalid report source");
    if(r.from===null){if(r.hops!==0||source.evidence.authority.actor!==row.id||!source.causes.includes(heard.id)||heard.activityId!=="organization.authorized-action")throw Error("Invalid direct report")}
    else{human(r.from);const m=heard.evidence?.report;if(r.hops<1||heard.interactionId!=="social.contact"||!participant(heard,row.id)||m?.to!==row.id||m.from!==r.from||m.sourceEvent!==source.id||m.hops!==r.hops)throw Error("Invalid received report")}
    rs.set(r.topic,{...r});
   }reports.set(row.id,rs);
  }
  this.#ties=next;this.#reports=reports;return this;
 }
}
export {normalizeSocial,SocialLedger};
