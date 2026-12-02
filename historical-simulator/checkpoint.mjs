import { MacroWorld } from "./macro-world.mjs";

function checkpointPack(v,depth=0){
  if(depth>128)throw Error("Checkpoint nesting limit");
  if(v===undefined)return ["u"];
  if(typeof v==="bigint")return ["b",String(v)];
  if(v===null||typeof v==="string"||typeof v==="boolean"||typeof v==="number"&&Number.isFinite(v))return v;
  if(Array.isArray(v))return ["a",v.map(x=>checkpointPack(x,depth+1))];
  if(!v||typeof v!=="object"||![Object.prototype,null].includes(Object.getPrototypeOf(v)))throw Error("Unsupported checkpoint value");
  return ["o",Object.entries(v).map(([k,x])=>[k,checkpointPack(x,depth+1)])];
}

function checkpointUnpack(v,depth=0){
  if(depth>128)throw Error("Checkpoint nesting limit");
  if(v===null||typeof v==="string"||typeof v==="boolean"||typeof v==="number"&&Number.isFinite(v))return v;
  if(!Array.isArray(v))throw Error("Invalid checkpoint encoding");
  const [tag,data]=v;
  if(tag==="u"&&v.length===1)return undefined;
  if(tag==="b"&&v.length===2&&typeof data==="string"&&/^-?(0|[1-9]\d*)$/.test(data))return BigInt(data);
  if(tag==="a"&&v.length===2&&Array.isArray(data))return data.map(x=>checkpointUnpack(x,depth+1));
  if(tag==="o"&&v.length===2&&Array.isArray(data)){
    const seen=new Set(),entries=[];
    for(const e of data){if(!Array.isArray(e)||e.length!==2||typeof e[0]!=="string"||seen.has(e[0]))throw Error("Invalid checkpoint object");seen.add(e[0]);entries.push([e[0],checkpointUnpack(e[1],depth+1)])}
    return Object.fromEntries(entries);
  }
  throw Error("Invalid checkpoint encoding");
}

function encodeCheckpoint(data){return JSON.stringify({format:"historical-simulator-checkpoint",version:1,data:checkpointPack(data)})}

function decodeCheckpoint(text){const d=JSON.parse(text);if(!d||d.format!=="historical-simulator-checkpoint"||d.version!==1)throw Error("Unsupported checkpoint encoding");return checkpointUnpack(d.data)}

function captureCheckpoint({world,scheduler,scenario,configuration=null}){
  if(typeof scenario!=="string"||!scenario.trim()||scheduler.world!==world)throw Error("Invalid checkpoint scenario");
  const activation=scheduler.checkpoint();
  const state=world.checkpoint();
  if(state.revision!==activation.revision||state.time!==activation.time)throw Error("Checkpoint world changed during capture");
  return {format:"simulation",version:1,scenario,configuration,world:state,scheduler:activation};
}

function restoreWorld(checkpoint,scenario){
  if(!checkpoint||checkpoint.format!=="simulation"||checkpoint.version!==1||typeof scenario!=="string"||scenario!==checkpoint.scenario)throw Error("Incompatible checkpoint scenario");
  return MacroWorld.fromCheckpoint(checkpoint.world);
}

export { encodeCheckpoint, decodeCheckpoint, captureCheckpoint, restoreWorld };
