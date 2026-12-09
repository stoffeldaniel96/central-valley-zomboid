// A reusable scheduled rest policy; decision provider is explicit and
// independent from authoritative effort accounting in EconomicLedger.
const eligible=new Set(["susceptible","resistant","incubating"]);
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const same=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v);
function installEffortRecovery(scheduler,{ledger,commitments,decision,first=1n,every=1n,priority=-2,id="activity.effort-recovery",seed=true}){
 const w=scheduler.world;
 if(!ledger?.boundTo(w)||!commitments||typeof decision?.configuration!=="function"||typeof decision?.decide!=="function"||typeof first!=="bigint"||first<0n||seed&&first<w.time||typeof every!=="bigint"||every<=0n||!Number.isSafeInteger(priority)||typeof seed!=="boolean")throw Error("Invalid effort recovery schedule");
 const profiles=new Map((ledger.configuration.effort??[]).map(p=>[p.actor,p]));
 if(!profiles.size)throw Error("Missing effort recovery profiles");
 const config={version:1,profiles:[...profiles.values()].sort((a,b)=>cmp(a.actor,b.actor)),first,every,priority,decision:structuredClone(decision.configuration())};
 const task=(actor,at,phase,start=null)=>({key:phase+":"+actor,at,priority,payload:{actor,phase,start}});
 scheduler.register({id,saveState:()=>structuredClone(config),loadState:s=>{if(!same(s,config))throw Error("Incompatible effort recovery checkpoint")},execute({time,activation,schedule}){
  const {actor,phase,start}=activation.payload,p=profiles.get(actor),owner=id+":"+actor;
  if(!p||!["start","finish"].includes(phase)||activation.key!==phase+":"+actor||phase==="start"&&(start!==null||time<first||(time-first)%every!==0n)||phase==="finish"&&(!Number.isSafeInteger(start)||start<1))throw Error("Invalid rest activation");
  const person=w.locate(actor),state=ledger.effortState(actor);
  if(phase==="start"){
   schedule(id,task(actor,time+every,"start"));
   if(person.template!=="human"||!eligible.has(person.state)||state.busy||state.available===state.capacity||commitments.owner(actor)!==null||!commitments.canAcquire(actor,owner,p.restDuration+1n))return;
   const revision=w.revision,choice=decision.decide({actor,at:time,state:structuredClone(state),profile:structuredClone(p)});
   if(w.revision!==revision)throw Error("Invalid rest decision");
   const request={actor,phase,start,assent:true};
   let assent;
   if(p.valuation){
    if(!choice||typeof choice.assent!=="boolean"||Object.keys(choice).some(k=>!["assent","valuation"].includes(k))||choice.assent&&choice.valuation?.eligible!==true)throw Error("Invalid valued rest decision");
    assent=choice.assent;if(assent)request.valuation=choice.valuation;
   }else{if(typeof choice!=="boolean")throw Error("Invalid rest decision");assent=choice}
   if(!assent||!commitments.acquire(actor,owner,p.restDuration+1n))return;
   try{const x=ledger.rest(request,{expectedRevision:revision});schedule(id,task(actor,x.due,"finish",x.eventId))}catch(e){commitments.release(actor,owner);throw e}
  }else{
   if(commitments.owner(actor)!==owner)return;
   try{
    if(person.template==="human"&&eligible.has(person.state)&&state.busy?.kind==="rest"&&state.busy.event===start&&state.busy.region===person.region&&state.busy.due===time)ledger.rest({actor,phase,start,assent:true},{expectedRevision:w.revision});
   }finally{commitments.release(actor,owner)}
  }
 }});
 if(seed)for(const actor of profiles.keys())scheduler.schedule(id,task(actor,first,"start"));
 return {configuration:()=>structuredClone(config)};
}
export {installEffortRecovery};
