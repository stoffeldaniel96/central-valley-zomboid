// Versioned contract clause vocabulary, independent of game/host.
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid service clause")};
const token=x=>typeof x==="string"&&/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,199}$/.test(x);
const positive=x=>{if(typeof x==="string"&&/^[1-9]\d*$/.test(x)||Number.isSafeInteger(x)&&x>0)x=BigInt(x);if(typeof x!=="bigint"||x<=0n)throw Error("Invalid service clause quantity");return x};
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const registry=new Map([
 ["service.occurrence.v1",{required:true,normalize(p){
  plain(p,["kind","mechanism","role"]);
  if(!["activity","interaction","resource-flow"].includes(p.kind)||!token(p.mechanism)||/^(economy|obligation)\./.test(p.mechanism)||p.kind==="interaction"&&!token(p.role)||p.kind!=="interaction"&&p.role!==undefined)throw Error("Invalid qualifying service clause");
  return {kind:p.kind,mechanism:p.mechanism,...(p.role===undefined?{}:{role:p.role})};
 }}],
 ["service.compensation.v1",{required:true,normalize(p,units){
  plain(p,["unit","rate"]);if(!units.has(p.unit))throw Error("Unknown compensation unit");return {unit:p.unit,rate:positive(p.rate)};
 }}],
 ["service.term.v1",{required:true,normalize(p){plain(p,["maxTicks"]);return {maxTicks:positive(p.maxTicks)}}}],
 ["service.output-minimum.v1",{normalize(p){
  plain(p,["resource","unit","minimum"]);if(!token(p.resource)||!token(p.unit))throw Error("Invalid output clause binding");
  return {resource:p.resource,unit:p.unit,minimum:positive(p.minimum)};
 },qualifies(p,e,c){return e.kind==="resource-flow"&&e.resources.some(x=>x.region===c.region&&x.id===p.resource&&x.unit===p.unit&&x.after-x.before>=p.minimum)}}],
 ["service.credit-limit.v1",{normalize(p){plain(p,["maximum"]);return {maximum:positive(p.maximum)}},qualifies(p,e,c){return BigInt(c.credited)<p.maximum}}]
]);
function normalizeServiceClauses(raw,units){
 if(!Array.isArray(raw)||raw.length<3||raw.length>registry.size)throw Error("Invalid service clauses");
 const seen=new Set(),clauses=raw.map(c=>{
  plain(c,["type","parameters"]);const handler=registry.get(c.type);
  if(!handler||seen.has(c.type))throw Error("Unknown or duplicate service clause");seen.add(c.type);
  return {type:c.type,parameters:handler.normalize(c.parameters,units)};
 }).sort((a,b)=>cmp(a.type,b.type));
 for(const [type,h] of registry)if(h.required&&!seen.has(type))throw Error("Missing required service clause");
 if(seen.has("service.output-minimum.v1")&&clauseTerms(clauses).kind!=="resource-flow")throw Error("Output clause requires production occurrence");
 return clauses;
}
function clauseTerms(clauses){
 const byType=new Map(clauses.map(c=>[c.type,c.parameters]));
 return {...byType.get("service.occurrence.v1"),...byType.get("service.compensation.v1"),...byType.get("service.term.v1")};
}
function serviceClauseViolation(clauses,event,contract){
 for(const c of clauses){const h=registry.get(c.type);if(!h)throw Error("Unknown persisted service clause");if(h.qualifies&&!h.qualifies(c.parameters,event,contract))return c.type}return null;
}
function checkServiceClauses(clauses,event,contract){const violation=serviceClauseViolation(clauses,event,contract);if(violation)throw Error("Service occurrence violates clause "+violation)}
export {normalizeServiceClauses,clauseTerms,checkServiceClauses,serviceClauseViolation};
