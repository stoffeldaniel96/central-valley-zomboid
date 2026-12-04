// Pure temporal and scalar operators. No world state, implicit randomness,
// scheduler, or clock. Time and quantities are exact BigInt at the API.
const min=(a,b)=>a<b?a:b,max=(a,b)=>a>b?a:b;
const abs=x=>x<0n?-x:x;
const token=(x,k)=>{if(typeof x!=="string"||!(/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/).test(x)||["constructor","prototype","__proto__"].includes(x))throw Error("Invalid "+k);return x};
const integer=(x,k)=>{if(typeof x!=="bigint")throw Error("Invalid "+k);return x};
const decimal=(x,k)=>{if(typeof x!=="string"||!(/^(0|-?[1-9][0-9]{0,63})$/).test(x))throw Error("Invalid "+k);return BigInt(x)};
const record=(x,keys,k)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(p=>!keys.includes(p)))throw Error("Invalid "+k);return x};
const tick=x=>{if(typeof x!=="bigint"||x<0n)throw Error("Invalid tick");return x};
function bounds(lo,hi){integer(lo,"lower bound");integer(hi,"upper bound");if(lo>=hi)throw Error("Invalid bounds")}
function clampQuantity(value,lo,hi){bounds(lo,hi);return max(lo,min(hi,integer(value,"quantity")))}
function linearValue(value,elapsed,rate,lo,hi){
 bounds(lo,hi);integer(value,"quantity");integer(rate,"rate");tick(elapsed);
 if(value<lo||value>hi)throw Error("Quantity outside bounds");
 // Avoid constructing a potentially huge product once the trajectory saturates.
 if(rate>0n&&elapsed>=(hi-value+rate-1n)/rate)return hi;
 if(rate<0n&&elapsed>=(value-lo-rate-1n)/(-rate))return lo;
 return value+elapsed*rate;
}
function boundedAdd(value,delta,lo,hi){
 bounds(lo,hi);integer(value,"quantity");integer(delta,"delta");if(value<lo||value>hi)throw Error("Quantity outside bounds");
 return clampQuantity(value+delta,lo,hi);
}
function discrepancy(value,expected){return abs(integer(value,"quantity")-integer(expected,"expected quantity"))}
// A signed fraction of remaining headroom, in integer millionths.
// Negative intensity approaches the lower bound; positive approaches upper.
function reinforce(value,intensity,lo,hi){
 bounds(lo,hi);integer(value,"quantity");integer(intensity,"intensity");
 if(value<lo||value>hi||abs(intensity)>1000000n)throw Error("Invalid reinforcement");
 return intensity>=0n?value+(hi-value)*intensity/1000000n:value+(value-lo)*intensity/1000000n;
}
// Dyadic relaxation: exact halves at half-life boundaries, linear
// interpolation between them, truncation of distance toward baseline.
// Evaluate from the original anchor, never re-anchor on a read.
// This is NOT an exact continuous exponential.
function relaxed(value,elapsed,baseline,halfLife){
 const d=value-baseline,mag=abs(d);if(mag===0n)return baseline;
 const periods=elapsed/halfLife,rem=elapsed%halfLife;
 // Only shift while a nonzero integer distance can survive.
 if(periods>=BigInt(mag.toString(2).length))return baseline;
 const remaining=(mag*(2n*halfLife-rem))/(2n*halfLife*(1n<<periods));
 return baseline+(d<0n?-remaining:remaining);
}
function compileTemporal(raw){
 record(raw,["version","id","unit","timeUnit","min","max","kind","rate","baseline","halfLife"],"temporal operator");
 if(raw.version!==1)throw Error("Unsupported temporal operator version");
 const id=token(raw.id,"operator id"),unit=token(raw.unit,"quantity unit"),timeUnit=token(raw.timeUnit,"time unit"),lo=decimal(raw.min,"minimum"),hi=decimal(raw.max,"maximum");bounds(lo,hi);
 let rate,baseline,halfLife,definition;
 const kind=raw.kind,common={version:1,id,unit,timeUnit,min:String(lo),max:String(hi),kind};
 if(kind==="linear"){
  if(raw.baseline!==undefined||raw.halfLife!==undefined)throw Error("Unexpected relaxation parameters");
  rate=decimal(raw.rate,"rate");definition={...common,rate:String(rate)};
 }else if(kind==="relax"){
  if(raw.rate!==undefined)throw Error("Unexpected linear rate");
  baseline=decimal(raw.baseline,"baseline");halfLife=decimal(raw.halfLife,"half life");
  if(baseline<lo||baseline>hi||halfLife<=0n)throw Error("Invalid relaxation parameters");
  definition={...common,baseline:String(baseline),halfLife:String(halfLife)};
 }else throw Error("Unknown temporal operator");
 function anchor(a){
  record(a,["value","at"],"trajectory anchor");integer(a.value,"anchor value");tick(a.at);
  if(a.value<lo||a.value>hi)throw Error("Anchor outside bounds");return a;
 }
 function at(a,time){anchor(a);tick(time);if(time<a.at)throw Error("Observation before anchor");return kind==="linear"?linearValue(a.value,time-a.at,rate,lo,hi):relaxed(a.value,time-a.at,baseline,halfLife)}
 function terminal(a){
  if(kind==="linear"){
   if(rate===0n)return a.at;
   const d=rate>0n?hi-a.value:a.value-lo,r=abs(rate);
   return a.at+(d+r-1n)/r;
  }
  const d=abs(a.value-baseline);return a.at+(d===0n?0n:BigInt(d.toString(2).length)*halfLife);
 }
 // Earliest integer time satisfying inclusive/strict comparison. Monotonic
 // trajectories permit bounded binary search without ticking or materializing.
 function firstCrossing(a,{threshold,relation="gte",from=a.at,through}={}){
  anchor(a);integer(threshold,"threshold");tick(from);if(from<a.at)throw Error("Search before anchor");
  if(through!==undefined&&(tick(through)<from))throw Error("Invalid search interval");
  if(!["gte","gt","lte","lt"].includes(relation))throw Error("Invalid threshold relation");
  const meets=v=>relation==="gte"?v>=threshold:relation==="gt"?v>threshold:relation==="lte"?v<=threshold:v<threshold;
  if(meets(at(a,from)))return from;
  let end=terminal(a);if(through!==undefined)end=min(end,through);
  if(end<=from||!meets(at(a,end)))return null;
  let start=from+1n;while(start<end){const mid=start+(end-start)/2n;if(meets(at(a,mid)))end=mid;else start=mid+1n}
  return start;
 }
 // First future tick at which the comparison changes, or null if stable.
 function nextTransition(a,{threshold,relation="gte",from=a.at,through}={}){
  anchor(a);integer(threshold,"threshold");tick(from);if(from<a.at)throw Error("Search before anchor");
  if(through!==undefined&&tick(through)<from)throw Error("Invalid search interval");
  const inverse={gte:"lt",gt:"lte",lte:"gt",lt:"gte"};
  if(!Object.hasOwn(inverse,relation))throw Error("Invalid threshold relation");
  const v=at(a,from),met=relation==="gte"?v>=threshold:relation==="gt"?v>threshold:relation==="lte"?v<=threshold:v<threshold;
  if(through===from)return null;
  return firstCrossing(a,{threshold,relation:met?inverse[relation]:relation,from:from+1n,through});
 }
 function impulse(a,time,delta){const before=at(a,time),value=boundedAdd(before,delta,lo,hi);return value===before?{...a}:{value,at:time}}
 function reinforcement(a,time,intensity){const before=at(a,time),value=reinforce(before,intensity,lo,hi);return value===before?{...a}:{value,at:time}}
 return {definition:()=>({...definition}),at,firstCrossing,nextTransition,impulse,reinforcement};
}
// Keyed deterministic variation: FNV-1a over explicit JSON-array-framed
// UTF-16 code units, then a 64-bit avalanche. Not cryptographic or an
// empirical distribution; no hidden PRNG state and no query-order effects.
function keyedVariation({seed,world,model,version,subject,channel,occurrence=null,magnitude}){
 for(const [k,v] of Object.entries({seed,world,model,subject,channel}))if(typeof v!=="string"||!v.length||v.length>256)throw Error("Invalid variation "+k);
 if(!Number.isSafeInteger(version)||version<1||occurrence!==null&&(typeof occurrence!=="string"||!occurrence.length||occurrence.length>256)||typeof magnitude!=="bigint"||magnitude<0n||magnitude>1000000000000n)throw Error("Invalid variation scope or magnitude");
 const key=JSON.stringify(["HE-variation-v1",seed,world,model,version,subject,channel,occurrence]);
 let h=14695981039346656037n;for(let i=0;i<key.length;i++)h=BigInt.asUintN(64,(h^BigInt(key.charCodeAt(i)))*1099511628211n);
 h=BigInt.asUintN(64,(h^(h>>30n))*0xbf58476d1ce4e5b9n);h=BigInt.asUintN(64,(h^(h>>27n))*0x94d049bb133111ebn);h^=h>>31n;
 return h%(2n*magnitude+1n)-magnitude;
}
export {clampQuantity,linearValue,boundedAdd,discrepancy,reinforce,compileTemporal,keyedVariation};
