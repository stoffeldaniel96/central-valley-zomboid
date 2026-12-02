// Organization identity and relationships are distinct from geographic
// containers. The reference adapter derives workforce affiliations from
// exact existing assignment groups, not a second population ledger.
import {acquisitionSpec,isDestination,isSupplier} from "./acquisition-template.mjs";
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,63}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid organization contract")};
const size=rs=>rs.reduce((n,r)=>n+r.end-r.start,0n);
const accessId="organization.facility-access",relationId=id=>"organization.supply."+id,acceptanceId=id=>"organization.acceptance."+id;
function normalizeOrganizations(raw,{places,commerce}){
 plain(raw,["version","organizations","supplies"]);
 if(raw.version!==1||!Array.isArray(raw.organizations)||!raw.organizations.length||raw.organizations.length>64||!Array.isArray(raw.supplies)||raw.supplies.length>256)throw Error("Invalid organization configuration");
 const ids=new Set(),assigned=new Set();
 const organizations=raw.organizations.map(o=>{
  plain(o,["id","name","purposes","facilities"]);
  if(!token(o.id)||ids.has(o.id)||typeof o.name!=="string"||!o.name.trim()||o.name.length>128||!Array.isArray(o.purposes)||!Array.isArray(o.facilities)||new Set(o.purposes).size!==o.purposes.length||new Set(o.facilities).size!==o.facilities.length||o.purposes.some(p=>!places.some(s=>s.purpose===p))||o.facilities.some(id=>!places.some(s=>s.id===id)))throw Error("Invalid organization identity or facility selector");
  ids.add(o.id);
  const facilities=places.filter(p=>o.purposes.includes(p.purpose)||o.facilities.includes(p.id)).map(p=>p.id).sort();
  if(facilities.some(p=>assigned.has(p)))throw Error("Facility assigned to multiple operators");
  for(const p of facilities)assigned.add(p);
  return {id:o.id,name:o.name,purposes:[],facilities};
 }).sort((a,b)=>a.id.localeCompare(b.id));
 const byId=new Map(organizations.map(o=>[o.id,o])),relations=new Set(),pairs=new Set();
 const supplies=raw.supplies.map(r=>{
  plain(r,["id","supplier","customer","resource","initiallyActive","initiallyAccepted"]);
  const a=byId.get(r.supplier),b=byId.get(r.customer),pair=JSON.stringify([r.supplier,r.customer,r.resource]);
  if(!token(r.id)||relations.has(r.id)||pairs.has(pair)||!a||!b||a===b||r.resource!==commerce.stock||typeof r.initiallyActive!=="boolean"||r.initiallyAccepted!==undefined&&typeof r.initiallyAccepted!=="boolean"||!a.facilities.some(id=>places.some(p=>p.id===id&&p.purpose===commerce.supplierPurpose))||!b.facilities.some(id=>places.some(p=>p.id===id&&p.purpose===commerce.destinationPurpose)))throw Error("Invalid organization supply relationship");
  relations.add(r.id);pairs.add(pair);return {...r};
 }).sort((a,b)=>a.id.localeCompare(b.id));
 // This adapter requires explicit operators for participating acquisition sites.
 if(places.some(p=>[commerce.supplierPurpose,commerce.destinationPurpose].includes(p.purpose)&&!assigned.has(p.id)))throw Error("Missing acquisition facility operator");
 return {version:1,organizations,supplies};
}
function operator(c,site){return c.coordination?.organizations?.organizations.find(o=>o.facilities.includes(site.id))??null}
function initializeOrganizations(w,c){
 const config=c.coordination?.organizations;if(!config)return;
 for(const o of config.organizations)for(const id of o.facilities)w.defineCondition({region:id,id:accessId,value:true});
 for(const r of config.supplies){w.defineCondition({region:c.city,id:relationId(r.id),value:r.initiallyActive});if(r.initiallyAccepted!==undefined)w.defineCondition({region:c.city,id:acceptanceId(r.id),value:r.initiallyAccepted})}
}
function facilityAccessible(w,c,p){return !operator(c,p)||w.condition(p.id,accessId).value}
function supplyPermission(w,c,source,destination){
 const config=c.coordination?.organizations;if(!config)return {allowed:true,causes:[]};
 const a=operator(c,source),b=operator(c,destination),q=acquisitionSpec(c),r=config.supplies.find(r=>r.supplier===a?.id&&r.customer===b?.id&&r.resource===q.stock);
 if(!r)return {allowed:false,causes:[]};
 const condition=w.condition(c.city,relationId(r.id)),accepted=r.initiallyAccepted===undefined?null:w.condition(c.city,acceptanceId(r.id)),access=[w.condition(source.id,accessId),w.condition(destination.id,accessId)];
 return {allowed:condition.value&&(!accepted||accepted.value)&&access.every(x=>x.value),causes:[condition,...(accepted?[accepted]:[]),...access].map(x=>x.lastEvent).filter(x=>x!==null),relationship:{id:r.id,supplier:a.id,customer:b.id,resource:r.resource}};
}
function changeOrganizationCondition(w,c,{kind,id,active},{authority,causes=[]}={}){
 const config=c.coordination?.organizations;if(!config||typeof active!=="boolean")throw Error("Invalid organization intervention");
 let region,condition,proof;
 if(kind==="facility"){const site=c.places.find(p=>p.id===id),o=site&&operator(c,site);if(!o)throw Error("Unknown operated facility");region=id;condition=accessId;proof={organization:o.id,place:id}}
 else if(kind==="supply"){const r=config.supplies.find(r=>r.id===id);if(!r)throw Error("Unknown supply relationship");region=c.city;condition=authority&&r.initiallyAccepted!==undefined?acceptanceId(id):relationId(id);proof={...(condition===acceptanceId(id)?{customerAcceptance:true}:{}),relationship:r.id,supplier:r.supplier,customer:r.customer,resource:r.resource}}
 else throw Error("Unknown organization intervention kind");
 if(w.condition(region,condition).value!==active)return w.setCondition({region,id:condition,value:active,reason:authority?"Authorized individual organizational action":"Explicit organizational access intervention",causes,evidence:{...proof,source:authority?"delegated-individual":"scenario-signal",organizationCondition:kind,...(authority?{authority}:{})}});
 return null;
}
function organizationSnapshot(w,c,assignmentGroup){
 const config=c.coordination?.organizations;if(!config)return null;
 const organizations=config.organizations.map(o=>{
  const facilities=o.facilities.map(id=>{
   const p=c.places.find(p=>p.id===id),group=assignmentGroup(c,p,"staff"),rs=w.groupRanges(group,{template:"human"}),access=w.condition(id,accessId);
   return {id,purpose:p.purpose,assigned:size(w.groupMembers(group)),livingAssigned:size(rs.filter(r=>["susceptible","resistant","incubating","ill"].includes(r.state))),present:size(rs.filter(r=>r.region===id)),accessible:access.value,accessEvent:access.lastEvent,stocks:["food","service-material","spent-service"].map(key=>w.resource(id,key)).filter(Boolean)};
  });
  return {id:o.id,identity:c.city+":"+o.id,name:o.name,facilities,assigned:facilities.reduce((n,p)=>n+p.assigned,0n),livingAssigned:facilities.reduce((n,p)=>n+p.livingAssigned,0n),accessibleFacilities:facilities.filter(p=>p.accessible).length};
 });
 return {organizations,supplies:config.supplies.map(r=>({...r,active:w.condition(c.city,relationId(r.id)).value,lastEvent:w.condition(c.city,relationId(r.id)).lastEvent,...(r.initiallyAccepted!==undefined?{accepted:w.condition(c.city,acceptanceId(r.id)).value,acceptanceEvent:w.condition(c.city,acceptanceId(r.id)).lastEvent}:{})}))};
}
export {acceptanceId,relationId,normalizeOrganizations,operator,initializeOrganizations,facilityAccessible,supplyPermission,changeOrganizationCondition,organizationSnapshot};
