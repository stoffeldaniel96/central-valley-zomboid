// Deliberately uncalibrated agency reference: recovery versus productive
// work. This is a reference fixture, not the town's economic policy.
import {MacroWorld} from "./macro-world.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {PersistentModelState} from "./persistent-model-state.mjs";
import {installPersistentDecision,persistentObservation} from "./persistent-decision.mjs";
const scale=1000000n,range=actor=>[{start:actor,end:actor+1n}];
const model={version:1,id:"reference.agency-strain",template:"human",scope:[{start:0n,end:2n}],fields:[{id:"strain",initial:"0",operator:{version:1,id:"strain.recovery",unit:"micro-ratio",timeUnit:"tick",min:"0",max:"1000000",kind:"relax",baseline:"0",halfLife:"4"},feedback:[
 {id:"adverse",kind:"activity",mechanism:"reference.adverse",rolePrefix:"actor",operation:"impulse",amount:"800000"},
 {id:"recovery",kind:"activity",mechanism:"reference.recovery",rolePrefix:"actor",operation:"impulse",amount:"-400000"}]}]};
const motivation={version:1,id:"reference.work-recovery",forces:[{id:"strain",channel:"recovery",metric:"strain",unit:"ratio",upper:0,scale:1},{id:"output",channel:"production",metric:"output",unit:"ratio",lower:1,scale:1}],activation:[{force:"strain",above:0},{force:"output",above:0}],tradeoff:{channelWeights:{recovery:1,production:1}}};
const limits={horizonTicks:1,discountTicks:1,maxDepth:1,maxNodes:8};
const policyKey=JSON.stringify({version:1,motivation,limits,relief:"400000",target:"4",cadence:"4",first:"1"});
function createAgencyReference({checkpoint=null,adverse=true,syncBudget=2,captureReplay=true}={}){
 const world=checkpoint?MacroWorld.fromCheckpoint(checkpoint.world):new MacroWorld({id:"persistent-agency-reference",count:2n,initialState:"susceptible"}),scheduler=new ActivationScheduler({world});
 if(!checkpoint){
  world.defineResource({region:"world",id:"raw",unit:"lot",amount:4n});world.defineResource({region:"world",id:"finished",unit:"lot",amount:0n});
  if(adverse)world.recordParticipation({expectedRevision:world.revision,region:"world",activityId:"reference.adverse",template:"human",state:"susceptible",ranges:range(0n),reason:"Authored adverse reference experience"});
 }
 const state=new PersistentModelState(world,model);
 function observe(actor,time,expectedRevision){return persistentObservation({world,state,field:"strain",actor,time,expectedRevision})}
 function opening(actor,time){
  const p=observe(actor,time,world.revision),raw=world.resource("world","raw").amount,output=world.resource("world","finished").amount;
  return {p,quantities:{strain:p.value,raw,output}};
 }
 function proof(actor,time,decision,expectedRevision,replay){
  const p=observe(actor,time,expectedRevision);
  const stockEvents=["raw","finished"].map(id=>world.resourceLastEvent("world",id));
  return {causes:[...new Set([p.anchor.event,...stockEvents].filter(Number.isSafeInteger))].sort((a,b)=>a-b),evidence:{version:1,decision:{version:1,actor,at:time,policy:"reference.work-recovery.v1",selected:decision.selected,complete:decision.complete,...(replay?{replay}:{}),observation:p,stock:{raw:world.resource("world","raw").amount,output:world.resource("world","finished").amount},candidates:decision.candidates.map(c=>({id:c.id,eligible:c.eligible,score:c.score,reason:c.reason??null,path:c.path,after:c.after??null}))}}};
 }
 for(const actor of [0n,1n]){
  const apply=({time,decision,expectedRevision,choice,replay})=>{
   const p=world.locate(actor),common=proof(actor,time,decision,expectedRevision,replay);
   if(choice?.id==="work"){
    world.commitResourceFlow({expectedRevision,flowId:"reference.work",kind:"production",inputs:[{region:p.region,id:"raw",unit:"lot",amount:1n}],outputs:[{region:p.region,id:"finished",unit:"lot",amount:1n}],workers:{region:p.region,template:p.template,state:p.state,count:1n,ranges:range(actor)},reason:"Individual selects and executes finite resource conversion",...common});
   }else{
    world.recordParticipation({expectedRevision,region:p.region,activityId:choice?.id==="recover"?"reference.recovery":"reference.no-selection",template:p.template,state:p.state,ranges:range(actor),reason:choice?"Individual selects recovery activity":"Completed decision evaluation finds no eligible improving choice",...common});
   }
  };
  installPersistentDecision(scheduler,{state,syncBudget,policyKey,captureReplay,actor,firstAt:1n,every:4n,preview:({time})=>{
   const {p,quantities}=opening(actor,time),relief=quantities.strain<400000n?quantities.strain:400000n;
   const choices=[{id:"recover",costs:{}},{id:"work",costs:{raw:1n}}];
   return {opening:{actor,at:time,revision:p.revision,quantities},resources:["raw"],motivation,limits,choices,graph:{initial:quantities,metrics:{strain:{quantity:"strain",unit:"ratio",scale},output:{quantity:"output",unit:"ratio",scale:4n}},roots:{recover:"recover",work:"work"},actions:[{id:"recover",ticks:1,requires:[],minimum:{},delta:{strain:-relief}},{id:"work",ticks:1,requires:[],minimum:{raw:1n},delta:{raw:-1n,output:1n}}]}};
  },execute:apply,onNoSelection:apply},{rule:"reference.decision."+actor,seed:!checkpoint});
 }
 if(checkpoint)scheduler.restoreCheckpoint(checkpoint.scheduler);
 return {world,scheduler,state,checkpoint:()=>({world:world.checkpoint(),scheduler:scheduler.checkpoint()})};
}
export {createAgencyReference};
