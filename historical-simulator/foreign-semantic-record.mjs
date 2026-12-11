// Opaque foreign evidence is a historical attachment, not executable code,
// recognized concepts, learned knowledge, or a claim of actor experience.
const mechanism="shared.foreign-semantic-record.v1";
const exact=(x,ks)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const text=(x,n)=>typeof x==="string"&&x.length>0&&x.length<=n;
const nat=x=>typeof x==="bigint"&&x>=0n;
function normalizeForeignRecord(raw){
 if(!exact(raw,["version","origin","payload"])||raw.version!==1||!exact(raw.origin,["system","schema","revision","record"])||Object.values(raw.origin).some(x=>!text(x,256)||x.trim()!==x)||!text(raw.payload,65536))throw Error("Invalid opaque foreign semantic record");
 return {version:1,origin:{...raw.origin},payload:raw.payload};
}
function attachForeignSemanticRecord(world,{expectedRevision,actor,record}){
 if(world.revision!==expectedRevision)throw Error("Stale foreign semantic attachment");
 if(!nat(actor)||actor>=world.total)throw Error("Invalid foreign semantic subject");
 const p=world.locate(actor),foreignSemanticRecord=normalizeForeignRecord(record);
 if(p.template!=="human")throw Error("Invalid foreign semantic subject");
 return world.recordAssessment({expectedRevision,region:p.region,activityId:mechanism,template:p.template,state:p.state,ranges:[{start:actor,end:actor+1n}],reason:"Preserved opaque foreign semantic record",evidence:{foreignSemanticRecord}});
}
function projectForeignSemanticRecord(world,eventId,actor){
 if(!Number.isSafeInteger(eventId)||eventId<1||eventId>world.eventCount||!nat(actor))throw Error("Invalid foreign semantic query");
 const e=world.events(eventId-1,1)[0];
 if(e?.id!==eventId||e.kind!=="activity"||e.activityId!==mechanism)return null;
 if(!e.assessment||e.template!=="human"||e.count!==1n||e.ranges?.length!==1||e.ranges[0].end!==e.ranges[0].start+1n)throw Error("Invalid foreign semantic attachment history");
 if(e.ranges[0].start!==actor)return null;
 return {classification:"opaque-foreign-record-not-modeled-experience",eventId,actor,record:normalizeForeignRecord(e.evidence?.foreignSemanticRecord)};
}
export {attachForeignSemanticRecord,projectForeignSemanticRecord};
