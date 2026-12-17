// Bounded instrumental projections over exact hypothetical quantities.
// No world mutation, historical facts, or automatically executed future actions.
import {normalizeAnticipation,advanceAnticipation} from "./commitment-anticipation.mjs";
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid instrumental projection contract")};
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const finite=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
function normalizeInstrumental(raw){
 plain(raw,["horizonTicks","discountTicks","maxDepth","maxNodes"]);
 if(!finite(raw.horizonTicks,1,1000000)||!finite(raw.discountTicks,1,1000000)||!finite(raw.maxDepth,1,8)||!finite(raw.maxNodes,1,8192))throw Error("Invalid instrumental search bounds");
 return {...raw};
}
function compileInstrumental(raw,options){
 const limits=normalizeInstrumental(options);
 plain(raw,["initial","metrics","actions","roots","calendar"]);
 const initial=raw.initial;
 if(!initial||typeof initial!=="object"||Array.isArray(initial)||!Object.keys(initial).length||Object.keys(initial).length>128||Object.entries(initial).some(([k,v])=>!token(k)||typeof v!=="bigint"||v<0n))throw Error("Invalid instrumental opening quantities");
 const quantities=new Set(Object.keys(initial)),keys=x=>Object.keys(x??{});
 if(!raw.metrics||typeof raw.metrics!=="object"||Array.isArray(raw.metrics)||!keys(raw.metrics).length||keys(raw.metrics).length>32)throw Error("Invalid instrumental metrics");
 const metrics=Object.entries(raw.metrics).sort(([a],[b])=>cmp(a,b)).map(([id,m])=>{
  plain(m,["quantity","unit","scale","cap"]);if(!token(id)||!quantities.has(m.quantity)||m.unit!=="ratio"||typeof m.scale!=="bigint"||m.scale<=0n||m.cap!==undefined&&typeof m.cap!=="boolean")throw Error("Invalid instrumental metric binding");
  return {id,...m};
 });
 if(!Array.isArray(raw.actions)||!raw.actions.length||raw.actions.length>128)throw Error("Invalid instrumental actions");
 const ids=new Set(),actions=raw.actions.map(a=>{
  plain(a,["id","ticks","requires","minimum","delta","successBps","exclusiveGroup"]);
  if(!token(a.id)||ids.has(a.id)||!finite(a.ticks,1,limits.horizonTicks)||!Array.isArray(a.requires)||a.requires.length>32||new Set(a.requires).size!==a.requires.length||a.requires.some(x=>!token(x)||x===a.id)||a.exclusiveGroup!==undefined&&!token(a.exclusiveGroup))throw Error("Invalid instrumental action");
  ids.add(a.id);
  for(const [name,x] of [["minimum",a.minimum],["delta",a.delta]]){
   if(!x||typeof x!=="object"||Array.isArray(x)||Object.entries(x).some(([k,v])=>!quantities.has(k)||typeof v!=="bigint"||name==="minimum"&&v<0n))throw Error("Invalid instrumental quantity effect");
  }
  const successBps=a.successBps??10000;if(!finite(successBps,0,10000))throw Error("Invalid instrumental success probability");
  return {id:a.id,ticks:a.ticks,requires:[...a.requires].sort(cmp),minimum:{...a.minimum},delta:{...a.delta},successBps,...(a.exclusiveGroup===undefined?{}:{exclusiveGroup:a.exclusiveGroup})};
 }).sort((a,b)=>cmp(a.id,b.id));
 for(const a of actions)if(a.requires.some(x=>!ids.has(x)))throw Error("Unknown instrumental prerequisite");
 const byId=new Map(actions.map(a=>[a.id,a])),visiting=new Set(),visited=new Set();
 function visit(id){if(visiting.has(id))throw Error("Cyclic instrumental prerequisites");if(visited.has(id))return;visiting.add(id);for(const x of byId.get(id).requires)visit(x);visiting.delete(id);visited.add(id)}
 for(const a of actions)visit(a.id);
 if(!raw.roots||typeof raw.roots!=="object"||Array.isArray(raw.roots)||!keys(raw.roots).length||keys(raw.roots).length>64||Object.entries(raw.roots).some(([k,v])=>typeof k!=="string"||!k||k.length>200||!ids.has(v))||new Set(Object.values(raw.roots)).size!==keys(raw.roots).length)throw Error("Invalid instrumental root binding");
 const calendar=raw.calendar===undefined?null:normalizeAnticipation(raw.calendar,raw,limits);
 const roots={...raw.roots},rootIds=new Set(Object.values(roots));
 const measurements=state=>Object.fromEntries(metrics.map(m=>{
  const n=state[m.quantity],scaled=(m.cap===false?n:n>m.scale?m.scale:n)*1000000n/m.scale;
  if(scaled>1000000000000n)throw Error("Instrumental metric exceeds bounded precision");
  return [m.id,{unit:m.unit,value:Number(scaled)/1000000,evidence:"bounded hypothetical quantity projection"}];
 }));
 function advance(state,a,done){
  if(a.exclusiveGroup!==undefined&&[...done].some(id=>byId.get(id).exclusiveGroup===a.exclusiveGroup)||a.requires.some(x=>!done.has(x))||Object.entries(a.minimum).some(([k,v])=>state[k]<v))return null;
  const after={...state};for(const [k,v] of Object.entries(a.delta)){after[k]+=v;if(after[k]<0n)return null}
  return after;
 }
 function evaluate({owner,model,subject,explain=false}){
  const root=byId.get(roots[owner]);if(!root)return {eligible:false,score:0,path:[],reason:"unbound-root",nodes:0,complete:true};
  const current=measurements(initial),active=model.evaluate({subject,current,after:current}).active;
  if(!active)return {eligible:false,score:0,path:[],reason:"no-active-motivation",nodes:0,complete:true};
  let best=null,nodes=0,complete=true;
  const ignore=new Set(["no active motivation","no demonstrated improvement"]);
  const discount=t=>limits.discountTicks/(limits.discountTicks+t);
  function explore(state,a,done,path,ticks,score,survival,position){
   if(nodes>=limits.maxNodes){complete=false;return}
   if(ticks+a.ticks>limits.horizonTicks||a.successBps===0)return;
   const after=advance(state,a,done);if(!after)return;
   const nextPosition=advanceAnticipation(calendar,after,a,ticks,position);
   nodes++;
   const step=model.evaluate({subject,current:measurements(state),after:measurements(after)});
   // Negative or zero intermediate relief is legitimate if the configured
   // policy permits its tradeoff. Unknown facts and hard pressure limits
   // remain binding at every intermediate boundary.
   if(step.reasons.some(x=>!ignore.has(x))||!Number.isFinite(step.score))return;
   const elapsed=ticks+a.ticks,reach=survival*a.successBps/10000,value=score+step.score*discount(elapsed)*reach,next=[...path,{id:a.id,elapsed,score:step.score,discount:discount(elapsed),successBps:a.successBps,reachProbability:reach,...(explain?{reasoning:{forces:step.comparison.forces,channelScores:step.comparison.channelScores,policyWeights:model.definition.tradeoff.channelWeights??null,weightedScore:step.score*discount(elapsed)*reach}}:{})}],used=new Set([...done,a.id]);
   const key=next.map(x=>x.id).join("|");
   if(value>1e-12&&(!best||value>best.score+1e-12||Math.abs(value-best.score)<=1e-12&&(elapsed<best.elapsed||elapsed===best.elapsed&&key<best.key)))best={score:value,path:next,elapsed,key,after};
   if(next.length>=limits.maxDepth)return;
   for(const b of actions){if(!used.has(b.id)&&!rootIds.has(b.id))explore(after,b,used,next,elapsed,value,reach,nextPosition);if(!complete)break}
  }
  explore({...initial},root,new Set(),[],0,0,1,calendar?.version===2?{location:calendar.origin,resolved:new Set()}:null);
  // Do not rank a partially searched root against fully searched roots.
  if(!complete)return {eligible:false,score:0,path:[],reason:"search-budget",nodes,complete};
  return best?{eligible:true,score:best.score,path:best.path,elapsed:best.elapsed,after:best.after,nodes,complete}:{eligible:false,score:0,path:[],reason:"no-demonstrated-delayed-improvement",nodes,complete};
 }
 return {evaluate,roots:structuredClone(roots)};
}
export {normalizeInstrumental,compileInstrumental};
