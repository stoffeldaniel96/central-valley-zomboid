// A reusable scheduled rest policy; decision provider is explicit and
// independent from authoritative effort accounting in EconomicLedger.
import {restTerms} from "./activity-effort.mjs";
import {inspectSituatedAffordance} from "./situated-affordances.mjs";
const eligible=new Set(["susceptible","resistant","incubating"]);
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const same=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v);
function installEffortRecovery(scheduler,{ledger,commitments,decision=null,competition=null,homes=null,first=1n,every=1n,priority=-2,id="activity.effort-recovery",seed=true,immediateInterruptions=false,recognition=null,discovery=null,reports=null}){
 const w=scheduler.world;
 if(reports!==null&&(!competition||!reports.boundTo?.(w)||typeof reports.familiarity!=="function"||typeof reports.policy!=="function"))throw Error("Invalid rest report binding");
 if(discovery!==null&&(!competition||!discovery.boundTo?.(w)||typeof discovery.known!=="function"))throw Error("Invalid rest discovery binding");
 if(recognition!==null&&(!competition||!recognition.boundTo?.(w)||typeof recognition.assess!=="function"||typeof recognition.configuration!=="function"))throw Error("Invalid rest recognition binding");
 if(typeof immediateInterruptions!=="boolean"||immediateInterruptions&&(!competition||typeof ledger?.restInterruption!=="function"))throw Error("Invalid immediate rest interruption policy");
 if(!ledger?.boundTo(w)||!commitments||(competition===null?typeof decision?.configuration!=="function"||typeof decision?.decide!=="function":decision!==null||!Array.isArray(homes)||!Number.isSafeInteger(priority+1))||typeof first!=="bigint"||first<0n||seed&&first<w.time||typeof every!=="bigint"||every<=0n||!Number.isSafeInteger(priority)||typeof seed!=="boolean")throw Error("Invalid effort recovery schedule");
 const profiles=new Map((ledger.configuration.effort??[]).map(p=>[p.actor,p]));
 if(!profiles.size)throw Error("Missing effort recovery profiles");
 for(const p of profiles.values())for(const s of p.restSites??[])if(s.discovery?.report&&(!reports||!same(s.discovery.report,reports.policy())))throw Error("Incompatible rest report policy");
 const locations=new Map();
 if(competition){
  for(const {actor,region} of homes){
   if(!profiles.get(actor)?.scheduled||locations.has(actor)||typeof region!=="string"||!region.length)throw Error("Invalid competitive rest binding");
   w.summary(region);locations.set(actor,region);
  }
  if(locations.size!==profiles.size)throw Error("Missing competitive rest location");
 }
 const config={version:1,...(immediateInterruptions?{immediateInterruptions:true}:{}),...(recognition?{recognition:recognition.configuration()}:{}),...(discovery?{discovery:discovery.configuration()}:{}),...(reports?{reports:reports.policy()}:{}),profiles:[...profiles.values()].sort((a,b)=>cmp(a.actor,b.actor)),first,every,priority,decision:competition?{version:1,homes:[...locations]}:structuredClone(decision.configuration())};
 const localSite=(actor,region)=>{const p=profiles.get(actor);if(!p)return null;const site=p.restSites?restTerms(p,region):region===locations.get(actor)?restTerms(p,region):null;return site&&inspectSituatedAffordance(w,{actor,region,requirements:site.condition?[{region,id:site.condition,value:true}]:[]}).available?site:null};
 const task=(actor,at,phase,start=null)=>({key:phase+":"+actor,at,priority:competition&&phase==="finish"?priority+1:priority,payload:{actor,phase,start}});
 if(competition)competition.registerSource(id,(task,actor)=>{
  const p=profiles.get(actor),person=w.locate(actor);
  if(!p||task.key!=="start:"+actor||task.payload?.actor!==actor||task.payload.phase!=="start"||task.payload.start!==null||
     task.at<first||(task.at-first)%every!==0n||!localSite(actor,person.region)||person.template!=="human"||!eligible.has(person.state))return null;
  const s=ledger.effortState(actor);
  if(s.busy||s.available===s.capacity)return null;
  const gap=s.capacity-s.available,site=localSite(actor,person.region),recognized=recognition?.assess({actor,expectedRevision:w.revision});
  if(recognition&&!recognized)return null;
  const remembered=site.discovery?discovery?.known(actor,site.discovery.site):null;
  if(remembered&&remembered.profile!==site.discovery.profile)return null;
  const reported=!remembered&&site.discovery?.report?reports.familiarity(actor,{profile:site.discovery.profile,site:site.discovery.site,region:site.region,kind:"rest"}):null;
  if(site.discovery&&!remembered&&!reported)return null;
  return {owner:id+":"+actor,actor,duration:site.duration+1n,weight:1,
   context:{kind:"rest",region:person.region,prior:s.lastEvent,recovery:gap<site.recovery?gap:site.recovery,...(recognized?{recognition:recognized}:{}),...(remembered?{discovery:remembered}:{}),...(reported?{siteReport:reported}:{})}};
 },priority);
 scheduler.register({id,saveState:()=>structuredClone(config),loadState:s=>{if(!same(s,config))throw Error("Incompatible effort recovery checkpoint")},execute({time,activation,schedule}){
  const {actor,phase,start}=activation.payload,p=profiles.get(actor),owner=id+":"+actor;
  if(!p||!["start","finish"].includes(phase)||activation.key!==phase+":"+actor||phase==="start"&&(start!==null||time<first||(time-first)%every!==0n)||phase==="finish"&&(!Number.isSafeInteger(start)||start<1))throw Error("Invalid rest activation");
  const person=w.locate(actor),state=ledger.effortState(actor);
  if(phase==="start"){
   schedule(id,task(actor,time+every,"start"));
   const site=competition?localSite(actor,person.region):restTerms(p,person.region);
   if(!site||person.template!=="human"||!eligible.has(person.state)||state.busy||state.available===state.capacity||commitments.owner(actor)!==null||!commitments.canAcquire(actor,owner,site.duration+1n))return;
   if(competition){
    if(!competition.authorize(activation,actor,owner))return;
    const witness=competition.witness(actor,owner);
    if(!witness||!commitments.acquire(actor,owner,site.duration+1n))throw Error("Invalid competitive rest admission");
    try{
     const x=ledger.rest({actor,phase,start,assent:true,decision:witness},{expectedRevision:w.revision});
     schedule(id,task(actor,x.due,"finish",x.eventId));
    }catch(e){commitments.release(actor,owner);throw e}
    return;
   }
   const revision=w.revision,choice=decision.decide({actor,at:time,state:structuredClone(state),profile:structuredClone(p)});
   if(w.revision!==revision)throw Error("Invalid rest decision");
   const request={actor,phase,start,assent:true};
   let assent;
   if(p.valuation){
    if(!choice||typeof choice.assent!=="boolean"||Object.keys(choice).some(k=>!["assent","valuation"].includes(k))||choice.assent&&choice.valuation?.eligible!==true)throw Error("Invalid valued rest decision");
    assent=choice.assent;if(assent)request.valuation=choice.valuation;
   }else{if(typeof choice!=="boolean")throw Error("Invalid rest decision");assent=choice}
   if(!assent||!commitments.acquire(actor,owner,site.duration+1n))return;
   try{const x=ledger.rest(request,{expectedRevision:revision});schedule(id,task(actor,x.due,"finish",x.eventId))}catch(e){commitments.release(actor,owner);throw e}
  }else{
   if(competition&&(commitments.owner(actor)!==owner||state.busy?.kind!=="rest"||state.busy.event!==start||state.busy.due!==time))throw Error("Invalid competitive rest completion");
   if(commitments.owner(actor)!==owner)return;
   try{
    if(person.template==="human"&&eligible.has(person.state)&&state.busy?.kind==="rest"&&state.busy.event===start&&state.busy.due===time){
     // A later return is not continuous recovery. Scheduled profiles use
     // the same ledger authority to record interruption without a credit.
     const interrupted=p.scheduled&&ledger.restInterruption(actor,start)!==null;
     if(interrupted||state.busy.region===person.region)ledger.rest({actor,phase:interrupted?"interrupt":phase,start,assent:true},{expectedRevision:w.revision});
    }
   }finally{commitments.release(actor,owner)}
  }
 }});
 // Derive pending work from the existing completion task and effort
 // ledger, not a second active-rest table. The snapshot planner is pure
 // with respect to world history; only execution can cancel and commit.
 if(immediateInterruptions){
  const guard=id+".interruption",guardPriority=1;
  const interruption=({actor,start},due,time)=>{
   const p=profiles.get(actor),person=w.locate(actor);
   if(!p?.scheduled||time>=due||person.template!=="human"||!eligible.has(person.state)||commitments.owner(actor)!==id+":"+actor)return null;
   const b=ledger.effortState(actor).busy;
   if(b?.kind!=="rest"||b.event!==start||b.due!==due)throw Error("Invalid pending rest interruption");
   return ledger.restInterruption(actor,start);
  };
  scheduler.register({id:guard,saveState:()=>({version:1,owner:id,priority:guardPriority}),loadState:s=>{
   if(!same(s,{version:1,owner:id,priority:guardPriority}))throw Error("Incompatible rest interruption profile");
  },plan({time}){
   return scheduler.pendingExplicit(id).filter(t=>t.payload?.phase==="finish").flatMap(t=>{
    const cause=interruption(t.payload,t.at,time);
    return cause===null?[]:[{key:t.key,at:time,priority:guardPriority,payload:{actor:t.payload.actor,start:t.payload.start,due:t.at,cause}}];
   });
  },execute({time,activation}){
   const {actor,start,due,cause}=activation.payload;
   const pending=scheduler.pendingExplicit(id).find(t=>t.key==="finish:"+actor);
   if(activation.key!=="finish:"+actor||activation.priority!==guardPriority||pending?.at!==due||
      pending.payload?.phase!=="finish"||pending.payload.actor!==actor||pending.payload.start!==start||
      interruption(pending.payload,due,time)!==cause||cause===null)throw Error("Invalid pending rest interruption");
   ledger.rest({actor,phase:"interrupt",start,assent:true},{expectedRevision:w.revision});
   if(!scheduler.cancel(id,pending.key)||!commitments.release(actor,id+":"+actor))throw Error("Missing interrupted rest commitment");
  }});
 }
 if(seed)for(const actor of profiles.keys())scheduler.schedule(id,task(actor,first,"start"));
 return {configuration:()=>structuredClone(config)};
}
export {installEffortRecovery};
