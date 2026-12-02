import { residueSource } from "./history-model.mjs";

function recordEventId(id){
  if(typeof id!=="string")throw Error("Invalid residue id");
  let key;try{key=JSON.parse(id)}catch{throw Error("Invalid residue id")}
  if(!Array.isArray(key)||key.length!==3||!Number.isSafeInteger(key[0])||key[0]<1||typeof key[1]!=="string"||!Number.isSafeInteger(key[2])||key[2]<0||JSON.stringify(key)!==id)throw Error("Invalid residue id");
  return key[0];
}
function initialResidueState({id,contract,event}){
  if(!contract)throw Error("Historical residue contract not bound");
  const source=residueSource({id,event,contract});
  return {site:source.site,lastKnownSite:source.site,status:"available",integrity:100,lastEvent:source.eventId};
}

// Commands are explicit, trusted world effects. No spontaneous decay, loss,
// transport, or physical object is inferred from a record's historical age.
function prepareResidueChange({contract,id,before,action,toSite,amount,eventId}){
  const get=site=>{
    const s=contract.sites.find(s=>s.id===site);
    if(!s)throw Error("Unknown residue site");
    return s;
  };
  if(before.status==="destroyed")throw Error("Destroyed residue is terminal");
  if((action==="move"||action==="recover")!==(toSite!==undefined)||(action==="damage")!==(amount!==undefined))throw Error("Unexpected residue action arguments");
  const after={...before,lastEvent:eventId};
  const origin=get(before.lastKnownSite);
  const destination=()=>{
    const target=get(toSite);
    if(origin.medium!==target.medium||origin.id!==target.id&&(!origin.portable||!target.portable))throw Error("Incompatible or immovable residue site");
    after.site=target.id;after.lastKnownSite=target.id;
  };
  switch(action){
    case "move":
      if(before.status!=="available"||toSite===before.site)throw Error("Invalid residue movement");
      destination();break;
    case "damage":
      if(before.status!=="available"||!Number.isSafeInteger(amount)||amount<=0||amount>before.integrity)throw Error("Invalid residue damage");
      after.integrity-=amount;
      if(!after.integrity){after.status="destroyed";after.site=null}
      break;
    case "destroy":
      if(before.status!=="available")throw Error("Only available residue can be destroyed");
      after.status="destroyed";after.integrity=0;after.site=null;break;
    case "lose":
      if(before.status!=="available")throw Error("Only available residue can be lost");
      after.status="lost";after.site=null;break;
    case "recover":
      if(before.status!=="lost")throw Error("Only lost residue can be recovered");
      destination();after.status="available";break;
    default:throw Error("Unknown residue action");
  }
  return {recordId:id,sourceEvent:recordEventId(id),action,...(toSite===undefined?{}:{toSite}),...(amount===undefined?{}:{amount}),before,after,
    fromRegion:before.site===null?null:get(before.site).region,toRegion:after.site===null?null:get(after.site).region};
}
export { recordEventId, initialResidueState, prepareResidueChange };
