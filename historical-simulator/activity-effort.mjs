import {compileSubjectiveValuation} from "./subjective-valuation.mjs";
// Nonlethal activity capacity for explicitly modeled individuals.
// Work consumes effort at commitment; only completed rest restores it.
const tick=x=>typeof x==="bigint"&&x>=0n;
const pos=x=>tick(x)&&x>0n;
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const min=(a,b)=>a<b?a:b;
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid effort configuration or request")};
const restActivity="activity.effort-rest.v1";
function normalizeEffort(raw,recipes=[]){
 if(!Array.isArray(raw)||!raw.length||raw.length>4096)throw Error("Invalid effort configuration");
 const seen=new Set(),profiles=raw.map(p=>{
  plain(p,["actor","capacity","initial","restDuration","restRecovery","valuation","metric"]);
  if(!tick(p.actor)||seen.has(p.actor)||!pos(p.capacity)||!tick(p.initial)||p.initial>p.capacity||!pos(p.restDuration)||!pos(p.restRecovery)||p.restRecovery>p.capacity)throw Error("Invalid effort profile");
  const valuation=p.valuation===undefined?null:compileSubjectiveValuation(p.valuation).definition;
  if(valuation&&(valuation.temporal?.version!==2||typeof p.metric!=="string"||!valuation.motivation.forces.some(f=>f.metric===p.metric))||!valuation&&p.metric!==undefined)throw Error("Invalid effort valuation policy");
  seen.add(p.actor);return {...p,...(valuation?{valuation}:{})};
 }).sort((a,b)=>cmp(a.actor,b.actor));
 const byActor=new Map(profiles.map(p=>[p.actor,p]));
 for(const r of recipes){const p=byActor.get(r.actor);if(p?(!pos(r.effort)||r.effort>p.capacity):r.effort!==undefined)throw Error("Invalid recipe effort binding")}
 return profiles;
}
class ActivityEffort{
 #profiles;#states=new Map();
 constructor(profiles){this.#profiles=new Map(profiles.map(p=>[p.actor,p]))}
 has(actor){return this.#profiles.has(actor)}
 #get(actor){const p=this.#profiles.get(actor);if(!p)throw Error("Unknown effort actor");return this.#states.get(actor)??{available:p.initial,lastEvent:null,busy:null}}
 state(actor,at){
  if(!tick(at))throw Error("Invalid effort time");
  const p=this.#profiles.get(actor),s=this.#get(actor);
  return structuredClone({actor,capacity:p.capacity,available:s.available,lastEvent:s.lastEvent,busy:s.busy&&at<=s.busy.due?s.busy:null});
 }
 work(actor,recipe,at){
  if(!tick(at)||recipe?.actor!==actor||!pos(recipe.effort)||!pos(recipe.duration)||typeof recipe.id!=="string"||!recipe.id.length)throw Error("Invalid effort work");
  const s=this.#get(actor);
  if(s.busy&&at<=s.busy.due)throw Error("Effort activity already committed");
  if(s.available<recipe.effort)throw Error("Insufficient available effort");
  return {version:1,actor,kind:"work",recipe:recipe.id,before:s.available,after:s.available-recipe.effort,due:at+recipe.duration,prior:s.lastEvent};
 }
 // Instant effort is debited once. Occupation of attention or other
 // channels remains with ActivityCommitments, not a second work timer.
 spend(actor,amount,at){
  if(!tick(at)||!pos(amount))throw Error("Invalid instant effort");
  const s=this.#get(actor);
  if(s.busy&&at<=s.busy.due)throw Error("Effort activity already committed");
  if(s.available<amount)throw Error("Insufficient available effort");
  return {version:1,actor,kind:"spend",before:s.available,after:s.available-amount,prior:s.lastEvent};
 }
 rest(request,region,at){
  plain(request,["actor","phase","start","assent","valuation"]);
  const {actor,phase,start,assent}=request,p=this.#profiles.get(actor),s=this.#get(actor),b=s.busy;
  if(phase==="finish"&&request.valuation!==undefined)throw Error("Unexpected rest valuation proof");
  if(!tick(at)||typeof region!=="string"||!region.length||assent!==true||!["start","finish"].includes(phase))throw Error("Invalid rest request");
  if(phase==="start"){
   if(start!==null||b&&at<=b.due)throw Error("Effort activity already committed");
   if(s.available===p.capacity)throw Error("No effort recovery needed");
   return {version:1,actor,kind:"rest-start",region,before:s.available,after:s.available,due:at+p.restDuration,prior:s.lastEvent,start:null};
  }
  if(!b||b.kind!=="rest"||b.event!==start||b.region!==region||at!==b.due)throw Error("Invalid rest completion");
  return {version:1,actor,kind:"rest-finish",region,before:s.available,after:min(p.capacity,s.available+p.restRecovery),due:b.due,prior:s.lastEvent,start};
 }
 apply(change,event){
  const c=change;this.#get(c.actor);
  const busy=c.kind==="work"?{kind:"work",event,due:c.due}:c.kind==="rest-start"?{kind:"rest",event,due:c.due,region:c.region}:null;
  this.#states.set(c.actor,{available:c.after,lastEvent:event,busy});
 }
}
export {normalizeEffort,ActivityEffort,restActivity};
