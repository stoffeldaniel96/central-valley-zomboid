// Bounded local replacement market. Opening slots are not universal labor
// demand. Actual terminated contracts expose vacancies to their own employer;
// a jobseeker must physically encounter that employer, not read a global list.
import {chooseCognitiveOperation,replayCognitiveChoice} from "./cognitive-cycle.mjs";
import {serviceOccurrenceActive} from "./service-contracts.mjs";
import {encodeCheckpoint} from "./checkpoint-codec.mjs";
const profile="reference.labor-market",op="he.cognition.hiring-assent",inquiry="employment.job-inquiry.v1",noOffer="employment.job-no-offer.v1",assessment="employment.hiring-appraisal.v1",acceptance="employment.hiring-acceptance.v1",agreement="economy.service-agreement.v1",termination="economy.service-termination.v1";
const clone=structuredClone,cmp=(a,b)=>a<b?-1:a>b?1:0,eid=x=>Number.isSafeInteger(x)&&x>0,links=xs=>[...new Set(xs)].sort(cmp);
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort(cmp).map(k=>[k,canonical(x[k])])):x;
const same=(a,b)=>encodeCheckpoint(canonical(a))===encodeCheckpoint(canonical(b));
const eligible=p=>p?.template==="human"&&["susceptible","resistant","incubating"].includes(p.state);
const exact=(p,a)=>p?.template==="human"&&p.count===1n&&p.ranges?.length===1&&p.ranges[0].start===a&&p.ranges[0].end===a+1n;
const U=1000000n;
function installLaborMarket(scheduler,{ledger,commitments,openingContracts,workers,employers,duration,seed=true,onHire,rule="employment.labor-market",priority=16,every=4n}){
 const w=scheduler.world,byEmployer=new Map(employers.map(e=>[e.id,e])),workerSet=new Set(workers),rows=new Map(openingContracts.map(c=>[c.id,clone(c)])),vacant=new Map(),replaced=new Set(),hires=[],inquiries=new Map(),unsuccessful=new Map(),appraisals=new Map(),acceptances=new Map();let cursor=0;
 if(!openingContracts.length||!workers.length||typeof onHire!=="function"||typeof duration!=="bigint"||every<=0n||workers.length>128)throw Error("Invalid local labor market profile");
 const config={version:2,profile,rule,priority,every,retry:"occupied-local-pair-until-next-period",duration,openingContracts:clone(openingContracts),workers:clone(workers),employers:clone(employers),policy:"unemployed-local-inquiry-independent-assent"};
 function event(id){if(!eid(id)||id>w.eventCount)throw Error("Invalid labor market witness");return w.events(id-1,1)[0]}
 function pair(e,a,b,region){return e?.kind==="interaction"&&e.observation&&e.batches===1n&&e.region===region&&e.participants?.length===2&&e.participants.some(p=>exact(p,a))&&e.participants.some(p=>exact(p,b))}
 // Historical own contract state, based only on agreements and delivered
 // notices in the projection, not another person's private economic history.
 function workerContext(actor,before,at){
  const own=[...rows.values()].filter(r=>r.actor===actor&&r.id<before);
  const active=own.some(r=>{const c=ledger.serviceContract(r.id),t=vacant.get(r.id);return at<c.until&&(!t||t.event>=before)});
  const causes=links(own.flatMap(r=>[r.id,...(vacant.get(r.id)?.event<before?[vacant.get(r.id).event]:[])]));
  return {active,causes};
 }
 function vacancy(id,before){const r=rows.get(id),v=vacant.get(id);if(!r||!v||v.event>=before||hires.some(x=>x.replaces===id&&x.id<before))return null;return {row:r,notice:v,employer:byEmployer.get(r.employer)}}
 function inquiryPlan(actor,id,at,before,arrival=null){
  const v=vacancy(id,before),own=workerContext(actor,before,at);
  if(!v||!workerSet.has(actor)||actor===v.row.actor||own.active||at+v.employer.lead>=duration||own.causes.length>=120||[...rows.values()].filter(r=>r.actor===actor&&r.id<before).length>=64||[...rows.keys()].filter(n=>n<before).length>=4096)return null;
  // Only the employer knows the vacancy; this encounter exposes the actual
  // terms and the jobseeker's own assertion of availability to both.
  if(arrival!==null&&(!arrivalMatches(actor,v.employer,arrival,before)||event(arrival).at!==at))return null;
  return {version:1,actor,employer:v.employer.actor,policy:v.row.employer,vacancy:id,notice:v.notice.event,rate:v.employer.rate,firstDue:at+v.employer.lead,until:duration,...(arrival===null?{}:{arrival}),causes:links([v.notice.event,...own.causes,...(arrival===null?[]:[arrival])])};
 }
 function appraisalPlan(actor,request,disposition,before){
  const r=inquiries.get(request);
  if(!r||request>=before||!["accept","decline"].includes(disposition)||actor!==r.actor&&actor!==r.employer)return null;
  return {version:1,actor,request,role:actor===r.actor?"worker":"employer",disposition,rate:r.rate,causes:[request]};
 }
 function sync(){
  const page=w.mechanismEvents(cursor,[termination,inquiry,noOffer,assessment,acceptance,agreement]);
  for(const e of page.events){
   if(e.interactionId===termination){
    const t=e.evidence?.termination,id=e.evidence?.request?.contract;
    if(rows.has(id)){if(vacant.has(id)||t?.event!==e.id||t.worker!==rows.get(id).actor)throw Error("Invalid replacement vacancy notice");vacant.set(id,clone(t));}
   }else if(e.interactionId===inquiry){
    const r=e.evidence?.jobInquiry,p=inquiryPlan(r?.actor,r?.vacancy,e.at,e.id,r?.arrival??null);
    if(!p||!same(r,p)||!pair(e,p.actor,p.employer,byEmployer.get(p.policy).region)||!same(e.causes,p.causes))throw Error("Invalid local job inquiry");
    inquiries.set(e.id,clone(r));
   }else if(e.interactionId===noOffer){
    const r=e.evidence?.jobNoOffer,p=byEmployer.get(r?.employer),own=r&&workerContext(r.actor,e.id,e.at);
    if(!p||!workerSet.has(r.actor)||own.active||!pair(e,r.actor,p.actor,p.region)||!same(r,{version:1,actor:r.actor,employer:p.id,arrival:r.arrival,causes:links([r.arrival,...own.causes])})||!same(e.causes,r.causes)||!arrivalMatches(r.actor,p,r.arrival,e.id)||[...vacant.keys()].some(id=>vacancy(id,e.id)?.row.employer===p.id&&inquiryPlan(r.actor,id,e.at,e.id)))throw Error("Invalid local unsuccessful job inquiry");
    unsuccessful.set(e.id,clone(r));
   }else if(e.activityId===assessment){
    const r=e.evidence?.hiringAppraisal,p=appraisalPlan(r?.actor,r?.request,r?.disposition,e.id),key=r?.request+":"+r?.actor;
    if(!p||appraisals.has(key)||event(r.request).at!==e.at||e.region!==byEmployer.get(inquiries.get(r.request).policy).region||!e.assessment||!exact(e,r.actor)||!same(r,p)||!same(e.causes,p.causes))throw Error("Invalid hiring appraisal");
    appraisals.set(key,{event:e.id,...clone(r)});
   }else if(e.interactionId===acceptance){
    const r=e.evidence?.hiringAcceptance,i=inquiries.get(r?.request),a=appraisals.get(r?.request+":"+i?.actor),b=appraisals.get(r?.request+":"+i?.employer);
    if(!i||a?.disposition!=="accept"||b?.disposition!=="accept"||event(r.request).at!==e.at||event(a.event).at!==e.at||event(b.event).at!==e.at||!pair(e,i.actor,i.employer,byEmployer.get(i.policy).region)||!same(r,{version:1,request:r.request,worker:i.actor,employer:i.employer,vacancy:i.vacancy,workerAssent:a.event,employerAssent:b.event})||!same(e.causes,links([r.request,a.event,b.event]))||[...acceptances.values()].some(x=>x.request===r.request))throw Error("Invalid bilateral hiring acceptance");
    acceptances.set(e.id,clone(r));
   }else if(e.interactionId===agreement&&acceptances.has(e.evidence?.basis)){
    const a=acceptances.get(e.evidence.basis),i=inquiries.get(a.request),c=e.evidence.contract;
    if(!vacancy(a.vacancy,e.id)||replaced.has(a.vacancy)||c.worker!==a.worker||c.debtor!==a.employer||c.policy!==i.policy||c.rate!==i.rate||c.until!==duration||c.openedAt!==e.at||i.firstDue!==c.openedAt+byEmployer.get(i.policy).lead||!e.causes.includes(e.evidence.basis)||workerContext(c.worker,e.id,e.at).active)throw Error("Invalid replacement agreement");
    const row={actor:c.worker,employer:i.policy,id:e.id,replaces:a.vacancy};
    rows.set(row.id,row);hires.push(row);replaced.add(a.vacancy);
   }
  }
  cursor=page.next;
 }
 const operations=[{id:op,version:1,configuration:config,execute({actor,input,expectedRevision}){
  const r=appraisalPlan(actor,input.request,input.disposition,w.eventCount+1),p=w.locate(actor);
  if(!r||w.revision!==expectedRevision||appraisals.has(input.request+":"+actor))throw Error("Invalid hiring appraisal boundary");
  const e=w.recordAssessment({expectedRevision,region:p.region,template:"human",state:p.state,ranges:[{start:actor,end:actor+1n}],activityId:assessment,reason:"Individual independently appraises offered employment terms",causes:r.causes,evidence:{hiringAppraisal:r}});sync();return {status:r.disposition,effect:e.id};
 },verify({actor,input,result}){const e=event(result.effect),r=appraisalPlan(actor,input.request,input.disposition,e.id);return !!r&&exact(e,actor)&&e.assessment&&e.activityId===assessment&&same(e.evidence.hiringAppraisal,r)&&same(e.causes,r.causes)&&result.status===r.disposition}}];
 function choose(actor,request,affordable){
  const offers=["accept","decline"].map(disposition=>({id:disposition,operation:op,input:{request,disposition},view:{disposition,affordable},causes:[request]}));
  return chooseCognitiveOperation({world:w,actor,profile,operations,discover:()=>offers,appraise:({alternatives})=>({initial:{usefulness:0n},metrics:{usefulness:{quantity:"usefulness",unit:"ratio",scale:U}},resources:[],motivation:{version:1,id:"employment.hiring",forces:[{id:"useful",metric:"usefulness",unit:"ratio",channel:"employment",lower:1,scale:1}],activation:[{force:"useful",above:0}],tradeoff:{channelWeights:{employment:1}}},limits:{horizonTicks:1,discountTicks:1,maxDepth:1,maxNodes:16},candidates:alternatives.map(a=>({id:a.id,costs:{},delta:{usefulness:a.view.disposition==="accept"?(a.view.affordable?750000n:200000n):450000n}}))}),expectedRevision:w.revision});
 }
 function present(actor,employer){const a=w.locate(actor),b=w.locate(employer.actor);return eligible(a)&&eligible(b)&&a.region===employer.region&&b.region===employer.region}
 function colocated(actor,employer){return present(actor,employer)&&!commitments?.owner(actor)&&!commitments?.owner(employer.actor)}
 function encounter(id,actors,region,reason,causes,evidence){
  return w.commitInteraction({expectedRevision:w.revision,region,interactionId:id,batches:1n,observation:true,roles:[...actors].sort(cmp).map((a,i)=>({id:"party."+i,template:"human",state:w.locate(a).state,count:1n,ranges:[{start:a,end:a+1n}]})),reason,causes,evidence});
 }
 function consider({actor,employer,expectedRevision,arrival=null}){
  if(w.revision!==expectedRevision||!workerSet.has(actor)||!byEmployer.has(employer))throw Error("Invalid local job search boundary");
  sync();const e=byEmployer.get(employer);
  if(!colocated(actor,e)||workerContext(actor,w.eventCount+1,w.time).active)return null;
  // The applicant approaches an actual employer. The employer reveals
  // one own open position, never the global vacancy catalog.
  const slot=[...vacant.keys()].sort(cmp).find(id=>{const v=vacancy(id,w.eventCount+1);return v?.row.employer===employer&&v.row.actor!==actor});
  if(slot===undefined)return null;
  const p=inquiryPlan(actor,slot,w.time,w.eventCount+1,arrival);
  if(!p)return null;
  // Do not repeatedly approach the same employer on the same day.
  if([...inquiries.entries()].some(([id,i])=>i.actor===actor&&i.policy===employer&&event(id).at/24n===w.time/24n)||[...unsuccessful.entries()].some(([id,i])=>i.actor===actor&&i.employer===employer&&event(id).at+24n>w.time))return null;
  const i=encounter(inquiry,[actor,e.actor],e.region,"Local jobseeker asks employer about an available position",p.causes,{jobInquiry:p});sync();
  const a=choose(actor,i.id,true),b=choose(e.actor,i.id,ledger.account("cash."+e.actor).balance>=e.rate);
  if(a.result?.status!=="accept"||b.result?.status!=="accept")return {inquiry:i.id,contract:null};
  const r={version:1,request:i.id,worker:actor,employer:e.actor,vacancy:slot,workerAssent:a.result.effect,employerAssent:b.result.effect};
  const joined=encounter(acceptance,[actor,e.actor],e.region,"Both parties communicate acceptance of offered employment",links([i.id,r.workerAssent,r.employerAssent]),{hiringAcceptance:r});sync();
  const c=ledger.agreeService({policy:employer,debtor:e.actor,worker:actor,duration:duration-w.time,debtorAssent:true,workerAssent:true},{expectedRevision:w.revision,basis:joined.id});
  sync();const row=rows.get(c.eventId);if(!row)throw Error("Missing committed replacement employment");
  onHire(clone(row));return {inquiry:i.id,contract:c.eventId};
 }
 function arrivalMatches(actor,employer,id,before){
  if(!eid(id)||id>=before)return false;
  const e=event(id),start=e.evidence?.destinationTravel?.start;
  if(e.kind!=="transfer"||e.movementId!=="activity.destination-travel.v1"||!exact(e,actor)||e.to!==employer.region||!eid(start)||start>=id)return false;
  const j=event(start).evidence?.destinationTravel?.context?.journey;
  return j?.destination?.site==="workplace."+employer.id&&j.activity?.jobSearch?.actor===actor&&j.activity.jobSearch.employer===employer.id;
 }
 function recent(actor,employer,at){
  return [...inquiries.entries()].some(([id,i])=>i.actor===actor&&i.policy===employer&&event(id).at+24n>at)||[...unsuccessful.entries()].some(([id,i])=>i.actor===actor&&i.employer===employer&&event(id).at+24n>at);
 }
 // Actor-local forecast; intentionally never reads vacancies, employer
 // cash, presence, production, or another worker's employment.
 function searchContext(actor,employer){
  sync();const p=byEmployer.get(employer);
  if(!p||!workerSet.has(actor)||recent(actor,employer,w.time)||w.time+p.lead>=duration)return null;
  const own=workerContext(actor,w.eventCount+1,w.time);
  if(own.active||!own.causes.length||own.causes.length>=120)return null;
  return {version:1,actor,employer,causes:own.causes};
 }
 function arrivalInquiry({actor,search,arrival,expectedRevision}){
  if(w.revision!==expectedRevision||search?.actor!==actor||!byEmployer.has(search.employer))throw Error("Invalid job search arrival");
  sync();const p=byEmployer.get(search.employer);
  if(!arrivalMatches(actor,p,arrival,w.eventCount+1)||event(arrival).at!==w.time)throw Error("Job search requires actual current arrival");
  if(!colocated(actor,p)||!searchContext(actor,p.id))return null;
  const result=consider({actor,employer:p.id,expectedRevision:w.revision,arrival});
  if(result)return result;
  // If a genuine eligible opening exists but the reference cannot admit
  // it, do not claim an employer said there was no offer.
  if([...vacant.keys()].some(id=>vacancy(id,w.eventCount+1)?.row.employer===p.id&&inquiryPlan(actor,id,w.time,w.eventCount+1)))return null;
  const own=workerContext(actor,w.eventCount+1,w.time),r={version:1,actor,employer:p.id,arrival,causes:links([arrival,...own.causes])};
  const e=encounter(noOffer,[actor,p.actor],p.region,"Actual local employment inquiry yields no eligible offer",r.causes,{jobNoOffer:r});sync();
  return {inquiry:e.id,contract:null};
 }
 function replacements(){sync();return clone(hires)}
 function status(actor){sync();if(!workerSet.has(actor))throw Error("Unknown jobseeker");const own=[...rows.values()].filter(r=>r.actor===actor);return {actor,employed:workerContext(actor,w.eventCount+1,w.time).active,contracts:own.map(r=>({contract:r.id,employer:r.employer,active:serviceOccurrenceActive(ledger.serviceContract(r.id),w.time)}))}}
 function vacancies(employer){sync();if(!byEmployer.has(employer))throw Error("Unknown employer");return [...vacant.keys()].flatMap(id=>{const v=vacancy(id,w.eventCount+1);return v?.row.employer===employer?[{contract:id,notice:v.notice.event,rate:v.employer.rate}]:[]})}
 function verifyHistory(){sync();const selected=new Set();for(const e of w.mechanismEvents(0,["shared.cognitive-choice.v1"]).events)if(e.evidence?.cognitiveChoice?.profile===profile){const r=replayCognitiveChoice(w,e.id,operations);if(r.result?.effect)selected.add(r.result.effect)}if([...appraisals.values()].some(a=>!selected.has(a.event)))throw Error("Hiring appraisal lacks independent cognitive choice");return hires.length}
 // Fixed period boundaries can coincide forever with a recurring rest or
 // other commitment. Retry only a real co-present unresolved opportunity
 // between those boundaries; never override the existing activity.
 const task=(base,offset=0n)=>({key:"market",at:base+offset,priority,payload:{base,offset}});
 scheduler.register({id:rule,saveState:()=>config,loadState:v=>{if(!same(v,config))throw Error("Incompatible labor market profile")},execute:({time,activation,schedule})=>{
  const {base,offset}=activation.payload??{};
  if(typeof base!=="bigint"||base<1n||(base-1n)%every!==0n||typeof offset!=="bigint"||offset<0n||offset>=every||time!==base+offset||activation.key!=="market"||activation.priority!==priority||!same(activation.payload,task(base,offset).payload))throw Error("Invalid labor market activation");
  sync();
  if([...vacant.keys()].some(id=>vacancy(id,w.eventCount+1)))for(const actor of workers){
   if(workerContext(actor,w.eventCount+1,time).active)continue;
   for(const e of employers){const r=consider({actor,employer:e.id,expectedRevision:w.revision});if(r?.contract)break;}
  }
  // Re-evaluate after all hires: another applicant may already have
  // consumed the vacancy, in which case there is no pending local chance.
  const retry=offset+1n<every&&workers.some(actor=>!workerContext(actor,w.eventCount+1,time).active&&employers.some(e=>
   present(actor,e)&&!colocated(actor,e)&&![...inquiries.entries()].some(([id,i])=>i.actor===actor&&i.policy===e.id&&event(id).at/24n===time/24n)&&[...vacant.keys()].some(id=>vacancy(id,w.eventCount+1)?.row.employer===e.id&&inquiryPlan(actor,id,time+1n,w.eventCount+1))));
  const next=retry?task(base,offset+1n):task(base+every);
  if(next.at<duration)schedule(rule,next);
 }});
 if(seed)scheduler.schedule(rule,task(1n));
 return {consider,searchContext,arrivalInquiry,status,vacancies,replacements,verifyHistory};
}
export {installLaborMarket};
