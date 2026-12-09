// Reference carrying forecast, not authoritative inventory or title state.
// Units are explicit disjoint condition/location classes in the actor's
// projected inventory. Conversions conserve quantity, not market value.
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const nat=x=>typeof x==="bigint"&&x>=0n;
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid carrying forecast contract");return x};
const bounded=(x,n)=>{if(!Array.isArray(x)||x.length>n)throw Error("Carrying forecast budget exceeded");return x};
function normalizeCarryingForecast(raw,{horizon,balances,evidence}){
 plain(raw,["version","transitions","pools"]);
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
 return {version:1,transitions,pools,units:[...units].sort(cmp)};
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
function measureCarryingCapacity(policy,balances){
 const sum=terms=>terms.reduce((n,r)=>n+balances.get(r.unit)*r.perUnit,0n);
 return policy.pools.map(p=>{
  const occupied=sum(p.occupancy),capacity=p.fixed+sum(p.capacity);
  return {id:p.id,occupied,capacity,excess:occupied>capacity?occupied-capacity:0n,evidence:p.evidence};
 });
}
export {normalizeCarryingForecast,applyCarryingTransitions,measureCarryingCapacity};
