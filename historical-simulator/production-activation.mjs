// Explicit actor-authorized production cycles. Title and custody mutations
// occur only in EconomicLedger. No worker population enumeration.
const token=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x;
const pos=x=>typeof x==="bigint"&&x>0n;
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const same=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v);
const eligible=new Set(["susceptible","resistant","incubating"]);
const blocked=new Set(["Invalid physical production timing","Unsatisfied production condition","Missing production capability membership","Production dependency changed during work","Insufficient physical production inputs","Insufficient physical custody","Insufficient extraction stock","Insufficient available effort","Effort activity already committed"]);
function installPhysicalProduction(scheduler,{ledger,cycles,decision,id="reference.physical-production",priority=1,seed=true,commitments=null,trace=null}){
 const w=scheduler.world;
 if(trace!==null&&typeof trace!=="function")throw Error("Invalid production trace");
 if(!ledger?.boundTo(w)||!token(id)||!Number.isSafeInteger(priority)||typeof seed!=="boolean"||!Array.isArray(cycles)||!cycles.length||cycles.length>4096||typeof decision?.configuration!=="function"||typeof decision?.decide!=="function")throw Error("Invalid physical production schedule");
 if(commitments!==null&&["owner","canAcquire","acquire","release"].some(k=>typeof commitments[k]!=="function"))throw Error("Invalid production commitment binding");
 const recipes=new Map((ledger.configuration.production??[]).map(r=>[r.id,r])),specs=new Map();
 for(const c of cycles){
  if(!c||Object.keys(c).some(k=>!["recipe","firstAt","every"].includes(k)))throw Error("Invalid production cycle");
  const recipe=recipes.get(c.recipe);
  if(!recipe||specs.has(c.recipe)||typeof c.firstAt!=="bigint"||c.firstAt<0n||seed&&c.firstAt<w.time||!pos(c.every)||c.every<=recipe.duration)throw Error("Invalid production cycle timing");
  const person=w.locate(recipe.actor);if(person.template!=="human")throw Error("Invalid production actor");
  w.summary(recipe.region);if(recipe.group!==undefined)w.groupMembers(recipe.group);
  if(recipe.requires.some(q=>!w.condition(q.region,q.id)))throw Error("Unknown production condition");
  if(recipe.sources?.some(q=>w.resource(q.region,q.id)?.unit!==q.unit))throw Error("Unknown or incompatible extraction stock");
  specs.set(c.recipe,{...c,actor:recipe.actor,region:recipe.region,duration:recipe.duration});
 }
 const config={version:1,cycles:[...specs.values()].sort((a,b)=>cmp(a.recipe,b.recipe)),recipes:[...recipes.values()].sort((a,b)=>cmp(a.id,b.id)),decision:structuredClone(decision.configuration()),priority,...(commitments?{commitments:true}:{})};
 const task=(s,at,phase,start=null)=>({key:phase+":"+s.recipe,at,priority,payload:{recipe:s.recipe,phase,start}});
 function feasible(request,onBlocked){
  try{return ledger.previewProduction(request)}catch(e){if(blocked.has(e.message)){onBlocked(e.message);return null}throw e}
 }
 scheduler.register({id,saveState:()=>structuredClone(config),loadState:s=>{if(!same(s,config))throw Error("Incompatible physical production checkpoint")},execute({world,time,activation,schedule}){
  const {recipe,phase,start}=activation.payload,s=specs.get(recipe);
  if(world!==w||!s||!["start","finish"].includes(phase)||activation.key!==phase+":"+recipe)throw Error("Invalid production activation");
  const beginning=phase==="start"?time:time-s.duration;
  if(beginning<s.firstAt||(beginning-s.firstAt)%s.every!==0n||phase==="start"&&start!==null||phase==="finish"&&(!Number.isSafeInteger(start)||start<1||start>w.eventCount))throw Error("Invalid production activation timing");
  if(phase==="start")schedule(id,task(s,time+s.every,"start"));
  const owner=id+":"+recipe,release=()=>commitments?.release(s.actor,owner);
  const emit=(stage,data)=>{if(trace)trace(structuredClone({kind:"production",at:time,actor:s.actor,recipe,phase,stage,...data}))};
  if(commitments&&(phase==="start"?commitments.owner(s.actor)!==null||!commitments.canAcquire(s.actor,owner,s.duration+1n):commitments.owner(s.actor)!==owner)){emit("blocked",{reason:"activity-commitment"});return}
  const p=w.locate(s.actor);
  if(p.template!=="human"||!eligible.has(p.state)||p.region!==s.region){if(phase==="finish")release();return}
  const request={actor:s.actor,recipe,phase,start,assent:true},preview=feasible(request,reason=>emit("blocked",{reason}));
  if(!preview){if(phase==="finish")release();return}
  const revision=w.revision;
  if(phase==="start"){
   const choice=decision.decide({actor:s.actor,recipe,at:time,preview:structuredClone(preview)});
   if(w.revision!==revision)throw Error("Production decision mutated world");
   emit("choice",{choice});
   if(recipes.get(recipe).valuation){
    if(!choice||typeof choice.assent!=="boolean"||Object.keys(choice).some(k=>!["assent","valuation"].includes(k))||choice.assent&&choice.valuation?.eligible!==true)throw Error("Explicit valued production decision required");
    if(!choice.assent)return;
    request.valuation=choice.valuation;
   }else{
    if(typeof choice!=="boolean")throw Error("Explicit production decision required");
    if(!choice)return;
   }
   if(commitments&&!commitments.acquire(s.actor,owner,s.duration+1n))return;
  }
  let result;
  try{result=ledger.producePhysical(request,{expectedRevision:revision})}catch(e){release();throw e}
  if(phase==="start")schedule(id,task(s,result.due,"finish",result.eventId));
  else release();
 }});
 if(seed)for(const s of specs.values())scheduler.schedule(id,task(s,s.firstAt,"start"));
 return {configuration:()=>structuredClone(config)};
}
export {installPhysicalProduction};
