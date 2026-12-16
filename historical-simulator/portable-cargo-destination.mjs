// Historical custody witness for a prospective storage-bound deposit.
// No movement, reservation, or custody write is performed here.
const exactPerson=(r,actor)=>r?.template==="human"&&r.count===1n&&r.ranges?.length===1&&r.ranges[0].start===actor&&r.ranges[0].end===actor+1n;
const assetIs=(a,id)=>a?.kind==="purchase"&&a.id===id;
const mechanisms=["economy.portable-purchase.v1","economy.custody.v1"];
function change(e,asset){
 if(e?.flowId===mechanisms[0]&&assetIs(e.evidence?.asset,asset))return e.evidence.custody;
 if((e?.activityId??e?.interactionId)===mechanisms[1]&&assetIs(e.evidence?.request?.asset,asset))return e.evidence.plan;
 return null;
}
function participant(e,actor){
 if(e.kind==="resource-flow")return e.flowKind==="custody"&&exactPerson(e.participants,actor);
 if(e.kind==="activity")return exactPerson(e,actor);
 return e.kind==="interaction"&&e.observation===true&&e.batches===1n&&e.participants.every(r=>r.count===1n&&r.ranges?.length===1&&r.ranges[0].end===r.ranges[0].start+1n)&&e.participants.some(r=>exactPerson(r,actor));
}
function portableCargoWitness(world,actor,cargo,before=world.eventCount+1){
 if(!cargo||typeof cargo.merchant!=="string"||typeof cargo.asset!=="string"||typeof cargo.quantity!=="bigint"||cargo.quantity<=0n||!Number.isSafeInteger(cargo.sourceEvent)||cargo.sourceEvent<1||cargo.sourceEvent>=before||before>world.eventCount+1)return false;
 const e=world.events(cargo.sourceEvent-1,1)[0],c=change(e,cargo.asset);
 if(!c||!Array.isArray(c.lots)||!participant(e,actor)||e.flowId===mechanisms[0]&&(e.evidence.request.buyer!==actor||e.evidence.request.merchant!==cargo.merchant)||c.titleOwner!==undefined&&c.titleOwner!==actor)return false;
 const held=c.lots.filter(l=>l.holder.kind==="person"&&l.holder.id===actor).reduce((n,l)=>n+l.amount,0n);
 if(held!==cargo.quantity)return false;
 // Later changes in the same asset invalidate the historical opening.
 // Later actor movement alone does not change its held lots.
 return !world.mechanismEvents(cargo.sourceEvent,mechanisms).events.some(x=>x.id<before&&change(x,cargo.asset));
}
export {portableCargoWitness};
