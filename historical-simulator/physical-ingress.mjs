// Declarative scenario-owned admission contracts for exact physical ingress.
// These are submission permissions, not exclusive executive delegation.
const LIMIT=128;
function obj(v,keys,label){
  if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).some(k=>!keys.includes(k)))throw Error("Invalid "+label);
  return v;
}
function text(v,k){if(typeof v!=="string"||!v.trim()||v.length>256)throw Error("Invalid "+k);return v}
function arr(v,k,max=LIMIT){if(!Array.isArray(v)||v.length>max)throw Error("Invalid "+k);return v}
function strings(v,k,empty=false){const a=arr(v,k).map(x=>text(x,k)).sort();if(!empty&&!a.length||new Set(a).size!==a.length)throw Error("Invalid "+k);return a}
function ordinal(v,k){
  if(typeof v==="number"&&!Number.isSafeInteger(v)||typeof v!=="number"&&typeof v!=="bigint"&&!(typeof v==="string"&&/^\d+$/.test(v)))throw Error("Invalid "+k);
  const n=BigInt(v);if(n<0n)throw Error("Invalid "+k);return n;
}
function subjects(v){
  if(v==="all")return v;
  const ranges=arr(v??[],"physical subjects").map(x=>{
    obj(x,["start","end"],"physical subject range");
    const start=ordinal(x.start,"subject start"),end=ordinal(x.end,"subject end");
    if(end<=start)throw Error("Invalid physical subject range");return {start,end};
  }).sort((a,b)=>a.start<b.start?-1:a.start>b.start?1:0),out=[];
  for(const range of ranges){
    const prior=out.at(-1);
    if(prior&&range.start<prior.end)throw Error("Overlapping physical subject ranges");
    if(prior&&range.start===prior.end)prior.end=range.end;else out.push(range);
  }
  return out;
}
function edges(v,k,keys){
  const a=arr(v,k).map(x=>{
    obj(x,keys,k);
    return Object.fromEntries(keys.map(key=>[key,text(x[key],key)]));
  });
  if(a.some(x=>x.from===x.to))throw Error("Invalid self edge");
  const key=x=>JSON.stringify(x);
  a.sort((x,y)=>key(x)<key(y)?-1:key(x)>key(y)?1:0);
  if(new Set(a.map(key)).size!==a.length)throw Error("Duplicate "+k);
  return a;
}
function physicalIngressContracts(raw=[]){
  const ids=new Set(),out=arr(raw,"physical ingress contracts",32).map(p=>{
    obj(p,["id","version","hosts","template","subjects","reportActions","movement","lifecycle"],"physical ingress contract");
    const id=text(p.id,"contract id"),version=text(p.version,"contract version");
    if(ids.has(id))throw Error("Duplicate physical ingress contract");ids.add(id);
    const reportActions=strings(p.reportActions??[],"report actions",true);
    if(reportActions.some(x=>!["movement","lifecycle"].includes(x)))throw Error("Unknown report action");
    const scope=subjects(p.subjects),movement=edges(p.movement??[],"movement edges",["state","from","to"]),
      lifecycle=edges(p.lifecycle??[],"lifecycle edges",["region","from","to"]);
    if((movement.length||lifecycle.length||reportActions.length)&&scope!=="all"&&!scope.length)throw Error("Explicit physical subject scope required");
    return {id,version,hosts:strings(p.hosts,"hosts"),template:text(p.template,"template"),subjects:scope,reportActions,movement,lifecycle};
  });
  return out.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
}
function physicalAdmission(contracts,{host,contract,contractVersion,entity,action,disposition,to}){
  const c=contracts.find(x=>x.id===contract);
  if(!c||c.version!==contractVersion||!c.hosts.includes(host)||c.template!==entity.template||
     c.subjects!=="all"&&!c.subjects.some(r=>r.start<=entity.ordinal&&entity.ordinal<r.end))
    throw Error("Physical ingress contract not authorized");
  if(!["movement","lifecycle"].includes(action))throw Error("Unknown physical action");
  if(!["reported","attempted","effect"].includes(disposition))throw Error("Invalid physical disposition");
  text(to,"physical target");
  if(disposition!=="effect"){
    if(!c.reportActions.includes(action))throw Error("Physical report not authorized");
  }else if(action==="movement"){
    if(!c.movement.some(x=>x.state===entity.state&&x.from===entity.region&&x.to===to))throw Error("Physical movement edge not authorized");
  }else if(!c.lifecycle.some(x=>x.region===entity.region&&x.from===entity.state&&x.to===to)){
    throw Error("Physical lifecycle edge not authorized");
  }
  return c;
}
export { physicalIngressContracts, physicalAdmission };
