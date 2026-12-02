// Bounded reference provider for individual-driven role appointments.
// Multiple people may independently approve the same candidate; the
// administrative change is atomic and records exact participants.
import {normalizeMotivation,compileMotivation} from "./motivation-template.mjs";
import {authoritySnapshot,commitRoleChange} from "./organizational-authority.mjs";
import {stratifiedRanges,selectExact} from "./selection.mjs";
const size=rs=>rs.reduce((n,r)=>n+r.end-r.start,0n);
const min=(a,b)=>a<b?a:b;
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid membership opportunity contract")};
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,63}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const states=new Set(["susceptible","resistant","incubating"]);
function normalizeMembershipPolicies(raw,{authority,temporal}){
 plain(raw,["version","policies"]);if(raw.version!==1||!authority||!Array.isArray(raw.policies)||!raw.policies.length||raw.policies.length>32)throw Error("Invalid membership policies");
 const seen=new Set(),scopes=new Set();
 function model(m){
  plain(m,["motivation","measurements"]);const motivation=normalizeMotivation(m.motivation),measurements={};plain(m.measurements,[...new Set(motivation.forces.map(f=>f.metric))]);
  for(const f of motivation.forces){const b=m.measurements[f.metric];if(f.unit!=="ratio"||!(["vacancy","roleCommitment","effort"].includes(b)||typeof b==="string"&&b.startsWith("temporal:")&&temporal?.fields.some(x=>x.id===b.slice(9))))throw Error("Invalid membership measurement binding");measurements[f.metric]=b}
  return {motivation,measurements};
 }
 return {version:1,policies:raw.policies.map(p=>{
  plain(p,["id","organization","role","targetHolders","sampleLimit","effort","approver","candidate"]);
  const grant=authority.roles.find(r=>r.organization===p.organization&&r.id===p.role),scope=JSON.stringify([p.organization,p.role]);
  if(!token(p.id)||seen.has(p.id)||scopes.has(scope)||!grant?.delegation?.appoint||!Number.isSafeInteger(p.targetHolders)||p.targetHolders<1||p.targetHolders>grant.delegation.maxHolders||!Number.isSafeInteger(p.sampleLimit)||p.sampleLimit<1||p.sampleLimit>16||typeof p.effort!=="number"||!Number.isFinite(p.effort)||p.effort<0||p.effort>1)throw Error("Invalid membership policy scope");
  seen.add(p.id);scopes.add(scope);
  return {id:p.id,organization:p.organization,role:p.role,targetHolders:p.targetHolders,sampleLimit:p.sampleLimit,effort:p.effort,approver:model(p.approver),candidate:model(p.candidate)};
 }).sort((a,b)=>a.id.localeCompare(b.id))};
}
function compileMembershipPolicies(c){return (c.coordination?.membership?.policies??[]).map(p=>({policy:p,approver:compileMotivation(p.approver.motivation),candidate:compileMotivation(p.candidate.motivation)}))}
function resolveMembershipOpportunities(w,c,compiled,{assignmentGroup,ledger}){
 if(!compiled.length)return [];
 const roles=authoritySnapshot(w,c,assignmentGroup),results=[],reserved=new Set();
 for(const {policy:p,approver,candidate} of compiled)for(const role of roles.filter(a=>a.organization===p.organization&&a.role===p.role)){
  const vacancy=p.targetHolders-role.holders.length,available=role.holders.filter(h=>h.available&&!reserved.has(h.id)),quorum=role.delegation.minApprovers??1;
  if(vacancy<=0||available.length<quorum)continue;
  const place=c.places.find(s=>s.id===role.facility);
  const eligible=w.groupRanges(assignmentGroup(c,place,"staff"),{region:place.id,template:"human"}).filter(r=>states.has(r.state));
  // Subtract every current holder present in the pool, as well as anyone
  // used in another membership action this pass. No per-person scan.
  const exclusions=[...new Set([...role.holders.map(h=>h.id),...reserved])].filter(id=>eligible.some(r=>r.start<=id&&id<r.end)).map(id=>({start:id,end:id+1n}));
  const pool=selectExact(eligible,exclusions).rest,sample=stratifiedRanges(pool,min(size(pool),BigInt(p.sampleLimit)),{seed:JSON.stringify([c.city,p.id,place.id,String(w.time)])});
  const project=(id,model,bindings,kind)=>{
   const entity=w.locate(id),current={},after={};
   for(const [metric,b] of Object.entries(bindings)){
    let before,value,evidence;
    if(b==="vacancy"){before=vacancy/p.targetHolders;value=(vacancy-1)/p.targetHolders;evidence="current authorized roster deficit; one hypothetical appointment"}
    else if(b==="roleCommitment"){before=kind==="candidate"?0:1;value=1;evidence="projected acceptance of scoped responsibility; not compensation or private preference"}
    else if(b==="effort"){before=0;value=p.effort;evidence="configured incremental participation cost"}
    else{before=ledger.measure(b.slice(9),[{start:id,end:id+1n}],w.time).value;value=before;evidence="individual temporal measurement; no assumed relief"}
    current[metric]={unit:"ratio",value:before,evidence};after[metric]={unit:"ratio",value,evidence};
   }
   return model.evaluate({subject:{template:"human",state:entity.state,tags:["scope:role-membership","role:"+p.role,"participant:"+kind]},current,after});
  };
  const approving=available.map(h=>({id:h.id,projection:project(h.id,approver,p.approver.measurements,"approver")})).filter(x=>x.projection.eligible).sort((a,b)=>b.projection.score-a.projection.score||(a.id<b.id?-1:1)).slice(0,quorum);
  if(approving.length<quorum)continue;
  const candidates=[];for(const r of sample)for(let id=r.start;id<r.end;id++){const projection=project(id,candidate,p.candidate.measurements,"candidate");if(projection.eligible)candidates.push({id,projection})}
  candidates.sort((a,b)=>b.projection.score-a.projection.score||(a.id<b.id?-1:1));const selected=candidates[0];if(!selected)continue;
  const actor=approving[0].id,subject=selected.id,approvers=approving.map(x=>x.id);
  results.push(commitRoleChange(w,c,{actor,subject,organization:p.organization,role:p.role,facility:place.id,action:"appoint",approvers},assignmentGroup,{expectedRevision:w.revision,decision:{policy:p.id,approvers:approving,candidate:selected,classification:"independently evaluated affirmative role opportunities; no inferred dialogue or private belief"}}));
  for(const id of [...approvers,subject])reserved.add(id);
 }
 return results;
}
export {normalizeMembershipPolicies,compileMembershipPolicies,resolveMembershipOpportunities};
