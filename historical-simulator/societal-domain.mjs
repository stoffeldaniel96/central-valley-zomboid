// Declarative societal offer templates compile into the common encounter
// scheduler, ranker, and authority-owned effects. No parallel agency loop.
import {installEncounterExchange} from "./encounter-exchange.mjs";
const U=1000000n,cmp=(a,b)=>a<b?-1:a>b?1:0;
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,95}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid societal domain template")};
const ratio=x=>typeof x==="bigint"&&x>=0n&&x<=U;
function projection(p){
 plain(p,["need","relief","burdens","minimum"]);
 if(!token(p.need)||!ratio(p.relief))throw Error("Invalid societal projection");
 const map=(raw,allowEmpty)=>{if(raw===undefined)return undefined;if(!raw||typeof raw!=="object"||Array.isArray(raw)||(!allowEmpty&&!Object.keys(raw).length)||Object.keys(raw).length>32||Object.entries(raw).some(([k,v])=>!token(k)||!ratio(v)))throw Error("Invalid societal projection ratio");return Object.fromEntries(Object.entries(raw).sort(([a],[b])=>cmp(a,b)))};
 const burdens=map(p.burdens,true),minimum=map(p.minimum,false);
 if(burdens&&Object.hasOwn(burdens,p.need))throw Error("Societal burden conflicts with relief");
 return {need:p.need,relief:p.relief,...(burdens?{burdens}:{}),...(minimum?{minimum}:{})};
}
function compileSocietalDomains({domains,operators}){
 if(!Array.isArray(domains)||!domains.length||domains.length>32||!Array.isArray(operators)||!operators.length||operators.length>32)throw Error("Invalid societal domains");
 const registered=new Map(),used=new Set(),ids=new Set(),domainIds=new Set(),templates=[],offerDomains=Object.create(null);
 for(const op of operators){
  if(!token(op?.id)||registered.has(op.id)||typeof op.normalizePayload!=="function"||typeof op.configuration!=="function"||typeof op.capability!=="function"||typeof op.fulfill!=="function")throw Error("Invalid societal operator");
  registered.set(op.id,op);
 }
 for(const d of domains){
  plain(d,["version","id","offers"]);
  if(d.version!==1||!token(d.id)||domainIds.has(d.id)||!Array.isArray(d.offers)||!d.offers.length||templates.length+d.offers.length>32)throw Error("Invalid societal domain");
  domainIds.add(d.id);
  for(const o of d.offers){
   plain(o,["id","operator","request","response","payload","rolePairs"]);
   const id=d.id+"."+o.id,op=registered.get(o.operator);
   if(!token(o.id)||!token(id)||ids.has(id)||!op)throw Error("Invalid societal offer");
   const a=projection(o.request),b=projection(o.response);
   if(a.minimum!==undefined)throw Error("Requester minimum belongs to opportunity admission");
   const payload=op.normalizePayload(structuredClone(o.payload));
   if(!payload||typeof payload!=="object"||Array.isArray(payload))throw Error("Invalid normalized societal payload");
   ids.add(id);used.add(op.id);offerDomains[id]=d.id;
   templates.push({id,provider:op.id,need:a.need,expectedRelief:a.relief,responseNeed:b.need,responseRelief:b.relief,payload:structuredClone(payload),...(a.burdens?{requestBurdens:a.burdens}:{}),...(b.burdens?{responseBurdens:b.burdens}:{}),...(b.minimum?{responseMinimum:b.minimum}:{}),...(o.rolePairs===undefined?{}:{rolePairs:structuredClone(o.rolePairs)})});
  }
 }
 return {domainIds:[...domainIds].sort(cmp),offerDomains:Object.fromEntries(Object.entries(offerDomains).sort(([a],[b])=>cmp(a,b))),templates:templates.sort((a,b)=>cmp(a.id,b.id)),providers:[...used].sort(cmp).map(id=>registered.get(id))};
}
function installSocietalDomains(scheduler,{domains,operators,...options}){
 const {templates,providers}=compileSocietalDomains({domains,operators});
 return installEncounterExchange(scheduler,{...options,templates,providers});
}
export {compileSocietalDomains,installSocietalDomains};
