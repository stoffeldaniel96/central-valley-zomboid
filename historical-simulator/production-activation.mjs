// Explicit actor-authorized production cycles. Title and custody mutations
// occur only in EconomicLedger. No worker population enumeration.
const token=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x;
const pos=x=>typeof x==="bigint"&&x>0n;
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const same=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v);
const eligible=new Set(["susceptible","resistant","incubating"]);
const blocked=new Set(["Invalid physical production timing","Unsatisfied production condition","Missing production capability membership","Production dependency changed during work","Insufficient physical production inputs","Insufficient physical custody"]);
function installPhysicalProduction(scheduler,{ledger,cycles,decision,id="reference.physical-production",priority=1,seed=true}){
 const w=scheduler.world;
 if(!ledger?.boundTo(w)||!token(id)||!Number.isSafeInteger(priority)||typeof seed!=="boolean"||!Array.isArray(cycles)||!cycles.length||cycles.length>4096||typeof decision?.configuration!=="function"||typeof decision?.decide!=="function")throw Error("Invalid physical production schedule");
 const recipes=new Map((ledger.configuration.production??[]).map(r=>[r.id,r])),specs=new Map();
 for(const c of cycles){
  if(!c||Object.keys(c).some(k=>!["recipe","firstAt","every"].includes(k)))throw Error("Invalid production cycle");
  const recipe=recipes.get(c.recipe);
  if(!recipe||specs.has(c.recipe)||typeof c.firstAt!=="bigint"||c.firstAt<0n||seed&&c.firstAt<w.time||!pos(c.every)||c.every<=recipe.duration)throw Error("Invalid production cycle timing");
  const person=w.locate(recipe.actor);if(person.template!=="human")throw Error("Invalid production actor");
  w.summary(recipe.region);if(recipe.group!==undefined)w.groupMembers(recipe.group);
  if(recipe.requires.some(q=>!w.condition(q.region,q.id)))throw Error("Unknown production condition");
  specs.set(c.recipe,{...c,actor:recipe.actor,region:recipe.region,duration:recipe.duration});
 }
 const config={version:1,cycles:[...specs.values()].sort((a,b)=>cmp(a.recipe,b.recipe)),recipes:[...recipes.values()].sort((a,b)=>cmp(a.id,b.id)),decision:structuredClone(decision.configuration()),priority};
 const task=(s,at,phase,start=null)=>({key:phase+":"+s.recipe,at,priority,payload:{recipe:s.recipe,phase,start}});
 function feasible(request){
  try{return ledger.previewProduction(request)}catch(e){if(blocked.has(e.message))return null;throw e}
 }
 scheduler.register({id,saveState:()=>structuredClone(config),loadState:s=>{if(!same(s,config))throw Error("Incompatible physical production checkpoint")},execute({world,time,activation,schedule}){
  const {recipe,phase,start}=activation.payload,s=specs.get(recipe);
  if(world!==w||!s||!["start","finish"].includes(phase)||activation.key!==phase+":"+recipe)throw Error("Invalid production activation");
  const beginning=phase==="start"?time:time-s.duration;
  if(beginning<s.firstAt||(beginning-s.firstAt)%s.every!==0n||phase==="start"&&start!==null||phase==="finish"&&(!Number.isSafeInteger(start)||start<1||start>w.eventCount))throw Error("Invalid production activation timing");
  if(phase==="start")schedule(id,task(s,time+s.every,"start"));
  const p=w.locate(s.actor);
  if(p.template!=="human"||!eligible.has(p.state)||p.region!==s.region)return;
  const request={actor:s.actor,recipe,phase,start,assent:true},preview=feasible(request);
  if(!preview)return;
  const revision=w.revision;
  if(phase==="start"){
   const assent=decision.decide({actor:s.actor,recipe,at:time,preview:structuredClone(preview)});
   if(w.revision!==revision)throw Error("Production decision mutated world");
   if(typeof assent!=="boolean")throw Error("Explicit production decision required");
   if(!assent)return;
  }
  const result=ledger.producePhysical(request,{expectedRevision:revision});
  if(phase==="start")schedule(id,task(s,result.due,"finish",result.eventId));
 }});
 if(seed)for(const s of specs.values())scheduler.schedule(id,task(s,s.firstAt,"start"));
 return {configuration:()=>structuredClone(config)};
}
export {installPhysicalProduction};
