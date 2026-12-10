import { MacroWorld } from "./macro-world.mjs";
import { encodeCheckpoint, decodeCheckpoint } from "./checkpoint-codec.mjs";

function captureCheckpoint({world,scheduler,scenario,configuration=null}){
  if(typeof scenario!=="string"||!scenario.trim()||scheduler.world!==world)throw Error("Invalid checkpoint scenario");
  const activation=scheduler.checkpoint();
  const state=world.checkpoint();
  if(state.revision!==activation.revision||state.time!==activation.time)throw Error("Checkpoint world changed during capture");
  return {format:"simulation",version:1,scenario,configuration,world:state,scheduler:activation};
}

// Same simulation wrapper, but historical prefixes are read by range.
function captureCheckpointParts({world,scheduler,scenario,configuration=null}){
  if(typeof scenario!=="string"||!scenario.trim()||scheduler.world!==world)throw Error("Invalid checkpoint scenario");
  const activation=decodeCheckpoint(encodeCheckpoint(scheduler.checkpoint()));
  const parts=world.checkpointParts();
  if(parts.state.revision!==activation.revision||parts.state.time!==activation.time)throw Error("Checkpoint world changed during capture");
  return {...parts,state:{format:"simulation",version:1,scenario,
    configuration:decodeCheckpoint(encodeCheckpoint(configuration)),world:parts.state,scheduler:activation}};
}

function restoreWorld(checkpoint,scenario){
  if(!checkpoint||checkpoint.format!=="simulation"||checkpoint.version!==1||typeof scenario!=="string"||scenario!==checkpoint.scenario)throw Error("Incompatible checkpoint scenario");
  return MacroWorld.fromCheckpoint(checkpoint.world);
}

function restoreWorldParts(parts,scenario,options){
  const checkpoint=parts?.state;
  if(!checkpoint||checkpoint.format!=="simulation"||checkpoint.version!==1||typeof scenario!=="string"||scenario!==checkpoint.scenario)throw Error("Incompatible checkpoint scenario");
  return MacroWorld.fromCheckpointParts({...parts,state:checkpoint.world},options);
}

export { encodeCheckpoint, decodeCheckpoint, captureCheckpoint, captureCheckpointParts, restoreWorld, restoreWorldParts };
