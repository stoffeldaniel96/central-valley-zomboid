// An organization supplies structure and permissions, never agency.
// A delegated role is backed by actual human identity ranges. Initial
// holders are deterministic synthetic appointments from existing staff.
import {stratifiedRanges,selectExact} from "./selection.mjs";
import {operator,facilityAccessible,changeOrganizationCondition,acceptanceId,relationId} from "./organizations.mjs";
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,63}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid authority contract")};
const size=rs=>rs.reduce((n,r)=>n+r.end-r.start,0n);
const has=(rs,id)=>rs.some(r=>r.start<=id&&id<r.end);
const groupId=(c,r,site)=>"authority."+c.city+"."+r.organization+"."+r.id+"."+site;
// Mutable role-site groups are independent membership families. A person
// may hold multiple distinct roles without violating family exclusivity.
const groupKind=(c,r,site)=>r.delegation?"delegated-authority:"+groupId(c,r,site):"delegated-authority";
const activeStates=new Set(["susceptible","resistant","incubating"]);
function normalizeAuthority(raw,{organizations,places}){
 plain(raw,["version","roles"]);if(raw.version!==1||!organizations||!Array.isArray(raw.roles)||!raw.roles.length||raw.roles.length>64)throw Error("Invalid authority roles");
 const seen=new Set();
 const roles=raw.roles.map(r=>{
  plain(r,["id","organization","facilities","holdersPerFacility","permissions","delegation"]);
  const o=organizations.organizations.find(o=>o.id===r.organization),key=JSON.stringify([r.organization,r.id]);
  if(!token(r.id)||!o||seen.has(key)||!Array.isArray(r.facilities)||!r.facilities.length||new Set(r.facilities).size!==r.facilities.length||r.facilities.some(id=>!o.facilities.includes(id)||!places.some(p=>p.id===id))||!Number.isSafeInteger(r.holdersPerFacility)||r.holdersPerFacility<1||r.holdersPerFacility>16||!Array.isArray(r.permissions)||!r.permissions.length||new Set(r.permissions).size!==r.permissions.length||r.permissions.some(x=>!["facility-access:own-site","supply-acceptance:customer"].includes(x)))throw Error("Invalid delegated role binding");
  if(r.permissions.includes("supply-acceptance:customer")&&!organizations.supplies.some(x=>x.customer===o.id))throw Error("No customer supply relationship in authority scope");
  let delegation;
  if(r.delegation!==undefined){
   const d=r.delegation;plain(d,["maxHolders","appoint","revoke","resign","minApprovers"]);
   if(!Number.isSafeInteger(d.maxHolders)||d.maxHolders<r.holdersPerFacility||d.maxHolders>16||[d.appoint,d.revoke,d.resign].some(x=>typeof x!=="boolean")||!d.appoint&&!d.revoke&&!d.resign)throw Error("Invalid role delegation policy");
   if(d.minApprovers!==undefined&&(!Number.isSafeInteger(d.minApprovers)||d.minApprovers<1||d.minApprovers>d.maxHolders))throw Error("Invalid role approval quorum");
   delegation={maxHolders:d.maxHolders,appoint:d.appoint,revoke:d.revoke,resign:d.resign,...(d.minApprovers===undefined?{}:{minApprovers:d.minApprovers})};
  }
  seen.add(key);return {id:r.id,organization:r.organization,...(delegation?{delegation}:{}),facilities:[...r.facilities].sort(),holdersPerFacility:r.holdersPerFacility,permissions:[...r.permissions].sort()};
 });
 return {version:1,roles:roles.sort((a,b)=>(a.organization+":"+a.id).localeCompare(b.organization+":"+b.id))};
}
function initializeAuthority(w,c,assignmentGroup){
 for(const role of c.coordination?.authority?.roles??[])for(const site of role.facilities){
  const p=c.places.find(x=>x.id===site),staff=w.groupMembers(assignmentGroup(c,p,"staff")),n=size(staff),take=n<BigInt(role.holdersPerFacility)?n:BigInt(role.holdersPerFacility);
  const members=take?selectExact(staff,stratifiedRanges(staff,take,{seed:groupId(c,role,site)})).selected:[];
  w.defineGroup({id:groupId(c,role,site),kind:groupKind(c,role,site),members});
 }
}
function authoritySnapshot(w,c,assignmentGroup){
 if(!c?.coordination?.authority)return null;
 return c.coordination.authority.roles.flatMap(role=>role.facilities.map(site=>{
  const p=c.places.find(p=>p.id===site),staff=w.groupMembers(assignmentGroup(c,p,"staff"));
  const holders=[];
  for(const r of w.groupMembers(groupId(c,role,site)))for(let id=r.start;id<r.end;id++){
   const e=w.locate(id),assigned=has(staff,id),available=assigned&&activeStates.has(e.state)&&e.region===site&&facilityAccessible(w,c,p)&&!w.condition(site,"alert").value;
   holders.push({id,assigned,available,state:e.state,region:e.region});
  }
  return {organization:role.organization,role:role.id,facility:site,permissions:role.permissions,...(role.delegation?{delegation:role.delegation,lastMembershipEvent:w.groupLastEvent(groupId(c,role,site))}:{}),holders};
 }));
}
// Check authority against the world at execution time, not the time when
// an opportunity was proposed. No fallback appointment on death/absence.
function authorizeAction(w,c,request,assignmentGroup){
 plain(request,["actor","organization","role","kind","id","active"]);
 const {actor,organization,role,kind,id,active}=request;
 if(typeof actor!=="bigint"||actor<0n||typeof active!=="boolean")throw Error("Invalid individual organizational action");
 const e=w.locate(actor),grant=c.coordination?.authority?.roles.find(r=>r.id===role&&r.organization===organization),site=c.places.find(p=>p.id===e.region);
 if(!grant||e.template!=="human"||!activeStates.has(e.state)||!site||!grant.facilities.includes(site.id)||!has(w.groupMembers(groupId(c,grant,site.id)),actor)||!has(w.groupMembers(assignmentGroup(c,site,"staff")),actor)||!facilityAccessible(w,c,site)||w.condition(site.id,"alert").value)throw Error("Actor lacks currently available delegated authority");
 if(kind==="facility"){
  if(!grant.permissions.includes("facility-access:own-site")||id!==site.id||operator(c,site)?.id!==organization)throw Error("Action outside delegated facility scope");
 }else if(kind==="supply"){
  const link=c.coordination.organizations.supplies.find(r=>r.id===id);
  if(!grant.permissions.includes("supply-acceptance:customer")||link?.customer!==organization)throw Error("Action outside delegated supply scope");
 }else throw Error("Unknown delegated action");
 const region=kind==="facility"?id:c.city,link=kind==="supply"?c.coordination.organizations.supplies.find(r=>r.id===id):null,condition=kind==="facility"?"organization.facility-access":link.initiallyAccepted!==undefined?acceptanceId(id):relationId(id);
 if(w.condition(region,condition).value===active)throw Error("Organizational action would not change condition");
 return {actor,organization,role,facility:site.id,group:groupId(c,grant,site.id),kind,id,active,permission:kind==="facility"?"facility-access:own-site":"supply-acceptance:customer",entity:e};
}
function commitAuthorizedAction(w,c,request,assignmentGroup,{expectedRevision,decision,causes=[]}={}){
 if(expectedRevision!==w.revision)throw Error("Stale delegated action");
 const {entity,...proof}=authorizeAction(w,c,request,assignmentGroup);
 // Commit the exact acting person before the dependent condition change.
 // The preflight above validates every target and all action parameters.
 const membershipEvent=w.groupLastEvent(proof.group),links=[...new Set([...causes,...(membershipEvent===null?[]:[membershipEvent])])];
 const activity=w.recordParticipation({expectedRevision:w.revision,region:entity.region,activityId:"organization.authorized-action",template:"human",state:entity.state,ranges:[{start:proof.actor,end:proof.actor+1n}],reason:"Individual acts under delegated organizational authority",causes:links,evidence:{...proof,...(decision?{decision}:{}),classification:"authorized individual action; not inferred private motivation"}});
 const result=changeOrganizationCondition(w,c,request,{authority:proof,causes:[activity.id]});
 return {activityEvent:activity.id,conditionEvent:result.id,authority:proof};
}
// Explicit role membership change requested by an actual person. A peer
// holder may appoint or revoke only within the same role/site grant, if
// configured. Resignation is a self-directed action, not a peer decision.
function commitRoleChange(w,c,request,assignmentGroup,{expectedRevision,decision}={}){
 if(expectedRevision!==w.revision)throw Error("Stale role change");
 plain(request,["actor","subject","organization","role","facility","action","approvers"]);
 const {actor,subject,organization,role,facility,action}=request;
 if(typeof actor!=="bigint"||typeof subject!=="bigint"||actor<0n||subject<0n||!["appoint","revoke","resign"].includes(action))throw Error("Invalid role change request");
 const grant=c.coordination?.authority?.roles.find(r=>r.organization===organization&&r.id===role),p=c.places.find(p=>p.id===facility);
 if(!grant?.delegation?.[action]||!p||!grant.facilities.includes(facility))throw Error("Action outside role delegation scope");
 const group=groupId(c,grant,facility),kind=groupKind(c,grant,facility),members=w.groupMembers(group),staff=w.groupMembers(assignmentGroup(c,p,"staff"));
 const available=id=>{const e=w.locate(id);return e.template==="human"&&activeStates.has(e.state)&&e.region===facility&&has(staff,id)};
 if(!has(members,actor)||!available(actor)||!facilityAccessible(w,c,p)||w.condition(facility,"alert").value)throw Error("Actor lacks currently available delegated authority");
 if(action==="resign"?actor!==subject:actor===subject)throw Error("Invalid peer or self role action");
 if(!available(subject))throw Error("Subject lacks current role eligibility");
 const enrolled=has(members,subject);
 if(action==="appoint"?enrolled||size(members)>=BigInt(grant.delegation.maxHolders):!enrolled)throw Error("Role membership or capacity constraint");
 const approvers=request.approvers??(action==="resign"?[]:[actor]),quorum=grant.delegation.minApprovers??1;
 if(!Array.isArray(approvers)||new Set(approvers).size!==approvers.length||approvers.length>16||approvers.some(id=>typeof id!=="bigint"||id===subject||!has(members,id)||!available(id))|| (action==="resign"?approvers.length!==0:approvers.length<quorum||!approvers.includes(actor)))throw Error("Insufficient distinct available role approvers");
 const ranges=[{start:subject,end:subject+1n}],previous=w.groupLastEvent(group);
 const event=w.commitGroupChange({expectedRevision:w.revision,region:facility,template:"human",states:[...activeStates],ranges,kind,fromGroup:action==="appoint"?null:group,toGroup:action==="appoint"?group:null,reason:"Individual "+action+" delegated role membership",causes:previous===null?[]:[previous],instructor:action==="resign"?null:{group,states:[...activeStates],ranges:approvers.map(id=>({start:id,end:id+1n}))},evidence:{actor,subject,organization,role,facility,action,group,approvers,quorum:action==="resign"?0:quorum,...(decision?{decision}:{}),classification:"individual-authorized administrative membership change; no inferred consent, skill or private motivation"}});
 return {eventId:event.id,actor,subject,organization,role,facility,action,group};
}
export {normalizeAuthority,initializeAuthority,authoritySnapshot,authorizeAction,commitAuthorizedAction,commitRoleChange};
