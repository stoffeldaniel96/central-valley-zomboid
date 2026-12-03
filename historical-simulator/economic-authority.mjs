// Explicit scope-specific grants backed by authoritative world groups.
// Organizations own claims and incur debts; only people exercise grants.
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid economic authority contract")};
const token=x=>typeof x==="string"&&x.trim()===x&&x.length>0&&x.length<=200;
const cmp=(a,b)=>a<b?-1:a>b?1:0;
function normalizeEconomicAuthority(raw,accounts){
 if(!Array.isArray(raw)||!raw.length||raw.length>256)throw Error("Invalid economic authority grants");
 const orgs=new Set(accounts.filter(a=>a.owner.kind==="organization").map(a=>a.owner.id)),ids=new Set();
 return raw.map(x=>{
  plain(x,["id","organization","region","group","staffGroup","permissions","requires"]);
  if(!token(x.id)||ids.has(x.id)||!orgs.has(x.organization)||!token(x.region)||!token(x.group)||!token(x.staffGroup)||x.group===x.staffGroup||!Array.isArray(x.permissions)||!x.permissions.length||new Set(x.permissions).size!==x.permissions.length||x.permissions.some(p=>!["service-agreement","repayment","sale","distribution","collection","procurement"].includes(p))||!Array.isArray(x.requires)||x.requires.length>32)throw Error("Invalid economic authority grant");
  ids.add(x.id);const seen=new Set(),requires=x.requires.map(c=>{plain(c,["region","id","value"]);const k=JSON.stringify([c.region,c.id]);if(!token(c.region)||!token(c.id)||typeof c.value!=="boolean"||seen.has(k))throw Error("Invalid economic authority condition");seen.add(k);return {...c}}).sort((a,b)=>cmp(JSON.stringify([a.region,a.id]),JSON.stringify([b.region,b.id])));
  return {id:x.id,organization:x.organization,region:x.region,group:x.group,staffGroup:x.staffGroup,permissions:[...x.permissions].sort(),requires};
 }).sort((a,b)=>cmp(a.id,b.id));
}
function proveEconomicAuthority(grants,{grant,organization,actor,region,permission,member,condition}){
 const g=grants?.find(x=>x.id===grant);
 if(!g||g.organization!==organization||g.region!==region||!g.permissions.includes(permission))throw Error("Action outside economic authority scope");
 const groups=[g.group,g.staffGroup].map(id=>{const m=member(id,actor);if(!m.member)throw Error("Actor lacks economic authority membership");return {id,lastEvent:m.lastEvent}});
 const checks=g.requires.map(c=>{const actual=condition(c.region,c.id);if(!actual||actual.value!==c.value)throw Error("Economic authority unavailable");return {...c,lastEvent:actual.lastEvent}});
 return {grant:g.id,organization,actor,region,permission,groups,checks,causes:[...new Set([...groups,...checks].map(x=>x.lastEvent).filter(Number.isSafeInteger))].sort((a,b)=>a-b)};
}
export {normalizeEconomicAuthority,proveEconomicAuthority};
