import {normalizeAssociations} from "./associations.mjs";
import {normalizeMembershipPolicies} from "./membership-opportunities.mjs";
import {normalizeSocial} from "./social-ledger.mjs";
import {normalizeRepresentativePolicies} from "./representative-opportunities.mjs";
import {normalizeAuthority} from "./organizational-authority.mjs";
import {normalizeOrganizations} from "./organizations.mjs";
import {normalizeInstitutions} from "./institutional-capacity.mjs";
import {normalizeObligations} from "./obligation-cycles.mjs";
// Declarative projections for local scheduled obligations and discretionary
// attendance. Membership + an available window establishes the opportunity;
// the configured pressure is a batch-level approximation, not private affect.
import {normalizeMotivation,compileMotivation} from "./motivation-template.mjs";
import {normalizeTemporal} from "./temporal-measurements.mjs";
const bindings={windowCommitment:"ratio",journeyBurden:"ratio",riskExposure:"ratio"};
const plain=(x,allowed)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!allowed.includes(k)))throw Error("Invalid coordination template")};
const finite=(v,min,max)=>{if(typeof v!=="number"||!Number.isFinite(v)||v<min||v>max)throw Error("Invalid coordination value");return v};
function normalizeCoordination(raw,{version,places,commerce}){
 plain(raw,["version","acquisitionWeight","policies","temporal","differentiation","obligations","institutions","organizations","authority","representatives","social","membership","associations"]);if(raw.version!==1||version!==2||commerce?.version!==2||!Array.isArray(raw.policies)||!raw.policies.length||raw.policies.length>32)throw Error("Invalid coordination version or policies");
 const associations=raw.associations===undefined?null:normalizeAssociations(raw.associations);
 const obligations=raw.obligations===undefined?null:normalizeObligations(raw.obligations,places);
 const organizations=raw.organizations===undefined?null:normalizeOrganizations(raw.organizations,{places,commerce});
 const authority=raw.authority===undefined?null:normalizeAuthority(raw.authority,{organizations,places});
 const institutions=raw.institutions===undefined?null:normalizeInstitutions(raw.institutions,{places,obligations,commerce});
 const temporal=raw.temporal===undefined?null:normalizeTemporal(raw.temporal),fields=new Set(temporal?.fields.map(f=>f.id)??[]);
 const membership=raw.membership===undefined?null:normalizeMembershipPolicies(raw.membership,{authority,temporal});
 const representatives=raw.representatives===undefined?null:normalizeRepresentativePolicies(raw.representatives,{authority,organizations,temporal,commerce,places});
 const social=raw.social===undefined?null:normalizeSocial(raw.social,{places,representatives,authority});
 if(representatives?.policies.some(p=>p.requiresReport)&&!social)throw Error("Report-dependent representative policies require social provider");
 // This adapter currently receives committed local attendance and visitor
 // encounter events. Reject other bindings rather than silently ignore them.
 if(temporal)for(const f of temporal.fields)for(const b of f.feedback){
  const attendance=b.kind==="activity"&&places.some(p=>b.mechanism==="local."+p.purpose+".attendance")&&b.rolePrefix==="actor";
  const encounter=b.kind==="interaction"&&places.some(p=>p.visitorStart!==null&&p.purpose!==commerce.destinationPurpose&&b.mechanism==="local."+p.purpose+".encounter")&&["participant:visitor.","participant:staff."].includes(b.rolePrefix);
  const assessment=b.kind==="activity"&&b.rolePrefix==="assessed"&&obligations?.policies.some(p=>["fulfilled","missed","cancelled"].some(status=>b.mechanism==="obligation."+p.id+"."+status));
  if(!attendance&&!encounter&&!assessment)throw Error("Unsupported local temporal feedback binding");
 }
 let differentiation;
 if(raw.differentiation!==undefined){
  const d=raw.differentiation;plain(d,["version","maxGroupsPerOffer"]);
  if(!temporal||d.version!==1||!Number.isSafeInteger(d.maxGroupsPerOffer)||d.maxGroupsPerOffer<1||d.maxGroupsPerOffer>256)throw Error("Invalid temporal differentiation policy");
  differentiation={version:1,maxGroupsPerOffer:d.maxGroupsPerOffer};
 }
 const seen=new Set(),policies=raw.policies.map(p=>{
  plain(p,["purpose","role","weight","siteCost","siteRisk","motivation","measurements","temporalProjection"]);
  const key=p.purpose+":"+p.role;
  if(seen.has(key)||!["staff","visitor"].includes(p.role)||!places.some(s=>s.purpose===p.purpose&&(p.role==="staff"||s.visitorStart!==null&&s.purpose!==commerce.destinationPurpose)))throw Error("Invalid or duplicate coordination role");
  seen.add(key);const motivation=normalizeMotivation(p.motivation),measurements={};plain(p.measurements,[...new Set(motivation.forces.map(f=>f.metric))]);
  const used=new Set();
  for(const f of motivation.forces){const name=p.measurements[f.metric],field=typeof name==="string"&&name.startsWith("temporal:")?name.slice(9):null;if(field!==null){if(!fields.has(field)||f.unit!=="ratio")throw Error("Invalid temporal measurement binding");used.add(field)}else if(!Object.hasOwn(bindings,name)||bindings[name]!==f.unit)throw Error("Invalid coordination measurement binding");measurements[f.metric]=name}
  const projection=p.temporalProjection??{};plain(projection,[...used]);for(const field of used)if(!Number.isSafeInteger(projection[field])||Math.abs(projection[field])>1000000)throw Error("Invalid temporal projection delta");
  return {purpose:p.purpose,role:p.role,weight:finite(p.weight,.000001,1000000),siteCost:finite(p.siteCost,0,1),siteRisk:finite(p.siteRisk,0,1),motivation,measurements,...(used.size?{temporalProjection:{...projection}}:{})};
 });
 for(const p of places){if(!seen.has(p.purpose+":staff")||p.visitorStart!==null&&p.purpose!==commerce.destinationPurpose&&!seen.has(p.purpose+":visitor"))throw Error("Missing scheduled role coordination policy")}
 return {version:1,...(temporal?{temporal}:{}),...(differentiation?{differentiation}:{}),...(obligations?{obligations}:{}),...(institutions?{institutions}:{}),...(organizations?{organizations}:{}),...(authority?{authority}:{}),...(representatives?{representatives}:{}),...(social?{social}:{}),...(membership?{membership}:{}),...(associations?{associations}:{}),acquisitionWeight:finite(raw.acquisitionWeight,.000001,1000000),policies:policies.sort((a,b)=>(a.purpose+":"+a.role).localeCompare(b.purpose+":"+b.role))};
}
function compileCoordination(raw){
 const models=new Map(raw.policies.map(p=>[p.purpose+":"+p.role,{policy:p,model:compileMotivation(p.motivation)}]));
 return (place,role,{ledger,time}={})=>{
  const m=models.get(place.purpose+":"+role);if(!m)throw Error("Missing coordination role");
  const p=m.policy;
  return {weight:p.weight,fields:Object.keys(p.temporalProjection??{}).sort(),project:({ranges,values}={})=>{
   const current={windowCommitment:0,journeyBurden:0,riskExposure:0},after={windowCommitment:1,journeyBurden:p.siteCost,riskExposure:p.siteRisk},temporal={};
   for(const [field,delta] of Object.entries(p.temporalProjection??{})){
    if(!ledger||!ranges)throw Error("Missing temporal opportunity context");
    const projected=values?{count:ranges.reduce((n,r)=>n+r.end-r.start,0n),current:values[field],after:Math.max(0,Math.min(1000000,Math.round(values[field]*1000000)+delta))/1000000}:ledger.project(field,ranges,time,delta);temporal[field]=projected;current["temporal:"+field]=projected.current;after["temporal:"+field]=projected.after;
   }
   const measurement=values=>Object.fromEntries(Object.entries(p.measurements).map(([metric,binding])=>[metric,{unit:bindings[binding]??"ratio",value:values[binding],evidence:binding.startsWith("temporal:")?(values?"exact temporal cohort; hypothetical relief":"available cohort temporal mean; hypothetical relief"):"scheduled opportunity projection"}]));
   return {...m.model.evaluate({subject:{template:"human",state:"eligible",tags:["phase:active","scope:scheduled-participation","role:"+role]},current:measurement(current),after:measurement(after)}),...(Object.keys(temporal).length?{temporal}: {})};
  }};
 };
}
export {normalizeCoordination,compileCoordination};
