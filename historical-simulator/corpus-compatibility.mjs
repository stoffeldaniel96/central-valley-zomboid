// Compare only actual resolved semantic declarations. Changes in payload
// strings are meaningful; metadata/source revision changes are separate.
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function diffRows(before,after,key){
 const a=new Map(before.map(x=>[key(x),x])),b=new Map(after.map(x=>[key(x),x]));
 const added=[],removed=[],changed=[];
 for(const id of [...new Set([...a.keys(),...b.keys()])].sort(cmp)){
  if(!a.has(id))added.push(id);else if(!b.has(id))removed.push(id);
  else if(!equal(a.get(id),b.get(id)))changed.push({id,fields:[...new Set([...Object.keys(a.get(id)),...Object.keys(b.get(id))])].sort(cmp).filter(k=>!equal(a.get(id)[k],b.get(id)[k]))});
 }
 return {added,removed,changed};
}
function compareCorpora(previous,next){
 const a=previous.normalized(),b=next.normalized(),pa=previous.pin(),pb=next.pin();
 const packages=diffRows(a.packages.map(({artifacts,...p})=>p),b.packages.map(({artifacts,...p})=>p),p=>p.packageId);
 const artifacts=diffRows(previous.artifacts(),next.artifacts(),x=>x.id),actions=diffRows(previous.actions(),next.actions(),x=>x.id);
 const provenance=diffRows(pa.packages,pb.packages,p=>p.id);
 const semanticChanged=!equal(a,b),sourceChanged=!equal(pa,pb);
 return {kind:"he-cogr-compatibility-diff",version:1,previousRevision:pa.revision,nextRevision:pb.revision,semanticChanged,sourceChanged,registryChanged:pa.registryBlob!==pb.registryBlob,packages,artifacts,actions,provenance,tierA:"not-resolved",automaticMigration:false};
}
export {compareCorpora};
