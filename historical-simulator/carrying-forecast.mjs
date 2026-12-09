// Reference carrying forecast, not authoritative inventory or title state.
// Units are explicit disjoint condition/location classes in the actor's
// projected inventory. Conversions conserve quantity, not market value.
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const nat=x=>typeof x==="bigint"&&x>=0n;
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid carrying forecast contract");return x};
const bounded=(x,n)=>{if(!Array.isArray(x)||x.length>n)throw Error("Carrying forecast budget exceeded");return x};
function normalizeCarryingForecast(raw,{horizon,balances,evidence}){
 plain(raw,["version","transitions","pools","exposures"]);
 if(raw.version!==1)throw Error("Invalid carrying forecast version");
 const known=new Set(evidence),ids=new Set(),sources=new Set(),units=new Set();
 function identity(r){if(!token(r.id)||ids.has(r.id))throw Error("Duplicate or invalid carrying identity");ids.add(r.id)}
 function holding(unit){if(!balances.has(unit))throw Error("Unknown carrying holding");units.add(unit);return unit}
 function anchors(xs){const a=bounded(xs,64);if(new Set(a).size!==a.length||a.some(n=>!Number.isSafeInteger(n)||n<1||!known.has(n)))throw Error("Missing carrying causal evidence");return [...a].sort(cmp)}
 const transitions=bounded(raw.transitions,32).map(r=>{
  plain(r,["id","delay","from","to","numerator","denominator","evidence"]);identity(r);
  if(!nat(r.delay)||r.delay===0n||r.delay>horizon||r.from===r.to||!nat(r.numerator)||!nat(r.denominator)||r.denominator===0n||r.numerator>r.denominator)throw Error("Invalid carrying transition");
  const from=holding(r.from),to=holding(r.to),key=from+"@"+r.delay;
  if(sources.has(key))throw Error("Competing carrying transition sources");sources.add(key);
  return {id:r.id,delay:r.delay,from,to,numerator:r.numerator,denominator:r.denominator,evidence:anchors(r.evidence)};
 }).sort((a,b)=>cmp(a.delay,b.delay)||cmp(a.id,b.id));
 function terms(xs){const seen=new Set();return bounded(xs,32).map(r=>{
  plain(r,["unit","perUnit"]);
  if(seen.has(r.unit)||!nat(r.perUnit)||r.perUnit===0n)throw Error("Invalid carrying capacity term");seen.add(r.unit);
  return {unit:holding(r.unit),perUnit:r.perUnit};
 }).sort((a,b)=>cmp(a.unit,b.unit))}
 const pools=bounded(raw.pools,16).map(p=>{
  plain(p,["id","fixed","occupancy","capacity","evidence"]);identity(p);
  if(!nat(p.fixed))throw Error("Invalid fixed carrying capacity");
  const occupancy=terms(p.occupancy),capacity=terms(p.capacity);
  if(!occupancy.length)throw Error("Empty carrying occupancy");
  return {id:p.id,fixed:p.fixed,occupancy,capacity,evidence:anchors(p.evidence)};
 }).sort((a,b)=>cmp(a.id,b.id));
 // A recurring exposure is a scenario-authored compulsory attempt, not
 // an optional use. The trigger quantity is read at each due occurrence.
 // Priorities must be distinct at coincident deadlines: no lexical
 // identifier ordering of competing mandatory expenditures.
 const exposures=[],dueKeys=new Set();
 for(const r of bounded(raw.exposures??[],16)){
  plain(r,["id","firstDelay","every","count","priority","trigger","costs","paid","unpaid","evidence"]);identity(r);
  if(!nat(r.firstDelay)||r.firstDelay>horizon||!nat(r.every)||r.every===0n||!Number.isSafeInteger(r.count)||r.count<1||r.count>32||!Number.isSafeInteger(r.priority)||r.priority<0||r.priority>10000)throw Error("Invalid recurring carrying exposure schedule");
  const t=plain(r.trigger,["unit","minimum"]);
  if(!nat(t.minimum)||t.minimum===0n)throw Error("Invalid carrying exposure trigger");
  const trigger={unit:holding(t.unit),minimum:t.minimum};
  const seen=new Set(),costs=bounded(r.costs,16).map(c=>{
   plain(c,["unit","fixed","perUnit"]);
   if(seen.has(c.unit)||!nat(c.fixed)||!nat(c.perUnit)||c.fixed+c.perUnit===0n)throw Error("Invalid carrying exposure cost");
   seen.add(c.unit);return {unit:holding(c.unit),fixed:c.fixed,perUnit:c.perUnit};
  }).sort((a,b)=>cmp(a.unit,b.unit));
  if(!costs.length)throw Error("Empty carrying exposure costs");
  function conversions(rows){
   const seen=new Set();
   return bounded(rows,16).map(c=>{
    plain(c,["from","to","numerator","denominator"]);
    if(c.from===c.to||seen.has(c.from)||!nat(c.numerator)||!nat(c.denominator)||c.denominator===0n||c.numerator>c.denominator)throw Error("Invalid carrying exposure conversion");
    seen.add(c.from);return {from:holding(c.from),to:holding(c.to),numerator:c.numerator,denominator:c.denominator};
   }).sort((a,b)=>cmp(a.from,b.from));
  }
  const paid=conversions(r.paid??[]),unpaid=conversions(r.unpaid??[]),evidence=anchors(r.evidence);
  for(let i=0;i<r.count;i++){
   const delay=r.firstDelay+BigInt(i)*r.every;if(delay>horizon)break;
   const key=delay+"@"+r.priority;if(dueKeys.has(key))throw Error("Ambiguous carrying exposure priority");dueKeys.add(key);
   if(exposures.length>=64)throw Error("Carrying exposure occurrence budget exceeded");
   exposures.push({id:r.id,occurrence:i,delay,priority:r.priority,trigger,costs,paid,unpaid,evidence});
  }
 }
 exposures.sort((a,b)=>cmp(a.delay,b.delay)||cmp(a.priority,b.priority));
 return {version:1,transitions,pools,exposures,units:[...units].sort(cmp)};
}
// All same-tick conversions read opening balances and apply net deltas.
// No same-phase cascade or duplication. Integer division rounds down;
// scenario/LOD chooses the lot granularity and transition schedule.
function applyCarryingTransitions(policy,delay,opening){
 const balances=new Map(opening),actions=[];
 for(const r of policy.transitions.filter(r=>r.delay===delay)){
  const quantity=opening.get(r.from)*r.numerator/r.denominator;
  balances.set(r.from,balances.get(r.from)-quantity);
  balances.set(r.to,balances.get(r.to)+quantity);
  actions.push({id:r.id,kind:"condition-transition",delay,from:r.from,to:r.to,quantity,evidence:r.evidence});
 }
 return {balances,actions};
}
// Each exposure uses the balances left by prior explicit priorities.
// Payment is atomic across resource classes; insufficient funding spends
// nothing. No automatic borrowing, arrears or payment refund is inferred.
// Conditional conversions read the post-payment opening of that exposure.
function applyCarryingExposures(policy,delay,opening){
 let balances=new Map(opening);const actions=[];
 for(const r of policy.exposures.filter(r=>r.delay===delay)){
  const quantity=balances.get(r.trigger.unit);
  const action={id:r.id,kind:"carrying-exposure",delay,occurrence:r.occurrence,priority:r.priority,triggerQuantity:quantity,evidence:r.evidence};
  if(quantity<r.trigger.minimum){actions.push({...action,status:"not-exposed",due:[],paid:[],conversions:[]});continue}
  const due=r.costs.map(c=>({unit:c.unit,quantity:c.fixed+c.perUnit*quantity}));
  const funded=due.every(c=>balances.get(c.unit)>=c.quantity);
  if(funded)for(const c of due)balances.set(c.unit,balances.get(c.unit)-c.quantity);
  const source=new Map(balances),conversions=[];
  for(const c of (funded?r.paid:r.unpaid)){
   const quantity=source.get(c.from)*c.numerator/c.denominator;
   balances.set(c.from,balances.get(c.from)-quantity);balances.set(c.to,balances.get(c.to)+quantity);
   conversions.push({from:c.from,to:c.to,quantity});
  }
  actions.push({...action,status:funded?"paid":"unpaid",due,paid:funded?due:[],conversions});
 }
 return {balances,actions};
}
function measureCarryingCapacity(policy,balances){
 const sum=terms=>terms.reduce((n,r)=>n+balances.get(r.unit)*r.perUnit,0n);
 return policy.pools.map(p=>{
  const occupied=sum(p.occupancy),capacity=p.fixed+sum(p.capacity);
  return {id:p.id,occupied,capacity,excess:occupied>capacity?occupied-capacity:0n,evidence:p.evidence};
 });
}
export {normalizeCarryingForecast,applyCarryingTransitions,applyCarryingExposures,measureCarryingCapacity};
