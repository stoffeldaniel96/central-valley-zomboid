import {MacroWorld} from "./macro-world.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {ScenarioRegistry,HistoricalRun} from "./scenario.mjs";
import {HostService} from "./host-service.mjs";
import {encodeCheckpoint,decodeCheckpoint} from "./checkpoint-codec.mjs";
const clone=x=>decodeCheckpoint(encodeCheckpoint(x));
const big=9007199254740993n;
const registry=new ScenarioRegistry();
registry.register({id:"durable",version:"1",initialize:()=>{
 const w=new MacroWorld({id:"durable-world",templates:[{id:"human",states:["living","dead"]}],populations:[{template:"human",state:"living",count:big+2n}],historyPageRows:2});
 w.partition("world",[{id:"a",count:big},{id:"b",count:2n}]);return w;
},bind:({world,resume})=>{
 const s=new ActivationScheduler({world});
 s.register({id:"death",execute:({world,activation})=>world.transitionEntity({ordinal:activation.payload,expectedRevision:world.revision,to:"dead",reason:"macro death"})});
 if(!resume)s.schedule("death",{key:"death",at:6n,payload:big+1n});
 return s;
}});
function fixture(){
 const run=HistoricalRun.start({registry,scenario:"durable",branch:"live",stages:[{id:"playable",at:4n,playable:true}]});
 run.advance();return {run,service:new HostService({run})};
}
function request(s,sequence,body,host="a"){
 const b=s.status().simulation;return {op:"command",command:{host,sequence,world:b.world,branch:b.branch,at:b.time,expectedRevision:b.revision,expectedProjectionRevision:b.projectionRevision,...body}};
}
const reserve={kind:"reserve",candidates:[{ordinal:big,region:"b",template:"human",state:"living"}]};
const native={ordinal:big,token:"1",nativeSession:"native-1",nativeHandle:"object-1"};
function drain(s){for(let i=0;i<1000;i++)if(s.status().simulation.settled)return;else s.slice({workBudget:1});throw Error("Unsettled")}
function fullParts(parts){
 const cp=clone(parts.state),w=cp.run.simulation.world;
 for(const name of ["events","changes"])w[name]=parts.readJournal(name,0,parts.counts[name]);return cp;
}
export {clone,big,registry,fixture,request,reserve,native,drain,fullParts};
