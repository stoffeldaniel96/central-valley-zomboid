// Declarative projections for local scheduled obligations and discretionary
// attendance. Membership + an available window establishes the opportunity;
// the configured pressure is a batch-level approximation, not private affect.
import {normalizeMotivation,compileMotivation} from "./motivation-template.mjs";
const bindings={windowCommitment:"ratio",journeyBurden:"ratio",riskExposure:"ratio"};
const plain=(x,allowed)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!allowed.includes(k)))throw Error("Invalid coordination template")};
const finite=(v,min,max)=>{if(typeof v!=="number"||!Number.isFinite(v)||v<min||v>max)throw Error("Invalid coordination value");return v};
function normalizeCoordination(raw,{version,places,commerce}){
 plain(raw,["version","acquisitionWeight","policies"]);if(raw.version!==1||version!==2||commerce?.version!==2||!Array.isArray(raw.policies)||!raw.policies.length||raw.policies.length>32)throw Error("Invalid coordination version or policies");
 const seen=new Set(),policies=raw.policies.map(p=>{
  plain(p,["purpose","role","weight","siteCost","siteRisk","motivation","measurements"]);
  const key=p.purpose+":"+p.role;
  if(seen.has(key)||!["staff","visitor"].includes(p.role)||!places.some(s=>s.purpose===p.purpose&&(p.role==="staff"||s.visitorStart!==null&&s.purpose!==commerce.destinationPurpose)))throw Error("Invalid or duplicate coordination role");
  seen.add(key);const motivation=normalizeMotivation(p.motivation),measurements={};plain(p.measurements,[...new Set(motivation.forces.map(f=>f.metric))]);
  for(const f of motivation.forces){const name=p.measurements[f.metric];if(!Object.hasOwn(bindings,name)||bindings[name]!==f.unit)throw Error("Invalid coordination measurement binding");measurements[f.metric]=name}
  return {purpose:p.purpose,role:p.role,weight:finite(p.weight,.000001,1000000),siteCost:finite(p.siteCost,0,1),siteRisk:finite(p.siteRisk,0,1),motivation,measurements};
 });
 for(const p of places){if(!seen.has(p.purpose+":staff")||p.visitorStart!==null&&p.purpose!==commerce.destinationPurpose&&!seen.has(p.purpose+":visitor"))throw Error("Missing scheduled role coordination policy")}
 return {version:1,acquisitionWeight:finite(raw.acquisitionWeight,.000001,1000000),policies:policies.sort((a,b)=>(a.purpose+":"+a.role).localeCompare(b.purpose+":"+b.role))};
}
function compileCoordination(raw){
 const models=new Map(raw.policies.map(p=>[p.purpose+":"+p.role,{policy:p,model:compileMotivation(p.motivation)}]));
 return (place,role)=>{
  const m=models.get(place.purpose+":"+role);if(!m)throw Error("Missing coordination role");
  const p=m.policy,measurement=values=>Object.fromEntries(Object.entries(p.measurements).map(([metric,binding])=>[metric,{unit:bindings[binding],value:values[binding],evidence:"scheduled opportunity projection"}]));
  return {weight:p.weight,project:()=>m.model.evaluate({subject:{template:"human",state:"eligible",tags:["phase:active","scope:scheduled-participation","role:"+role]},current:measurement({windowCommitment:0,journeyBurden:0,riskExposure:0}),after:measurement({windowCommitment:1,journeyBurden:p.siteCost,riskExposure:p.siteRisk})})};
 };
}
export {normalizeCoordination,compileCoordination};
