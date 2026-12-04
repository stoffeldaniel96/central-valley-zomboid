// Controlled, uncalibrated psychological reference. Same external exposure,
// explicitly different dispositions; actual appraisal records drive state.
import {MacroWorld} from "./macro-world.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {PersistentModelState} from "./persistent-model-state.mjs";
import {installPersistentDecision,persistentObservation} from "./persistent-decision.mjs";
import {compilePsychology,referencePsychologyProfile} from "./psychology-reference.mjs";
const scale=1000000n,range=actor=>[{start:actor,end:actor+1n}];
const psych=compilePsychology(referencePsychologyProfile());
const temporal=(id,min,halfLife)=>({version:1,id,unit:"micro-ratio",timeUnit:"tick",min,max:"1000000",kind:"relax",baseline:"0",halfLife});
const field=(id,min,halfLife,extra=[])=>({id,initial:"0",operator:temporal(id+".recovery",min,halfLife),feedback:[{id:"appraisal",kind:"activity",mechanism:"reference.psychological-appraisal",rolePrefix:"actor",operation:"impulse",amountField:id},...extra]});
const model={version:1,id:"reference.psychology-state",template:"human",scope:[{start:0n,end:2n}],fields:[
 field("stress","0","4",[{id:"recovery",kind:"activity",mechanism:"reference.recovery",rolePrefix:"actor",operation:"impulse",amount:"-400000"}]),
 field("valence","-1000000","6"),field("arousal","0","3")
]};
const motivation={version:1,id:"reference.psychology-work-recovery",forces:[{id:"stress",channel:"recovery",metric:"stress",unit:"ratio",upper:0,scale:1},{id:"output",channel:"production",metric:"output",unit:"ratio",lower:1,scale:1}],activation:[{force:"stress",above:0},{force:"output",above:0}],tradeoff:{channelWeights:{recovery:1,production:1}}};
const limits={horizonTicks:1,discountTicks:1,maxDepth:1,maxNodes:8};
const policyKey=JSON.stringify({version:1,psychology:psych.definition(),motivation,limits,relief:"400000",target:"4",cadence:"4",first:"1"});
function createPsychologyReference({checkpoint=null,syncBudget=2,captureReplay=true}={}){
 const world=checkpoint?MacroWorld.fromCheckpoint(checkpoint.world):new MacroWorld({id:"psychology-agency-reference",count:2n,initialState:"susceptible"}),scheduler=new ActivationScheduler({world});
 if(!checkpoint){
  world.defineResource({region:"world",id:"raw",unit:"lot",amount:4n});world.defineResource({region:"world",id:"finished",unit:"lot",amount:0n});
  const exposure=world.recordParticipation({expectedRevision:world.revision,region:"world",activityId:"reference.shared-exposure",template:"human",state:"susceptible",ranges:[{start:0n,end:2n}],reason:"Authored shared adverse exposure"});
  for(const actor of [0n,1n]){
   const scope={seed:"reference",world:world.id,actor};
   // Hold all other traits and perceived circumstances constant for this
   // controlled comparison. Not a generated psychometric population.
   const disposition={openness:500000n,conscientiousness:500000n,extraversion:500000n,agreeableness:500000n,neuroticism:actor===0n?1000000n:0n};
   const inputs={scope,occurrence:String(exposure.id),disposition,perception:{threat:800000n,control:200000n,goalCongruence:0n,socialSafety:1000000n},biological:{hunger:0n,thirst:0n,pain:0n,fatigue:0n,aversion:0n},behavior:null,conflict:{valueAction:0n,beliefInconsistency:0n}};
   const result=psych.appraise(inputs);
   world.recordParticipation({expectedRevision:world.revision,region:"world",activityId:"reference.psychological-appraisal",template:"human",state:"susceptible",ranges:range(actor),reason:"Modeled actor-specific appraisal of explicit shared exposure",causes:[exposure.id],evidence:{version:1,psychologicalAppraisal:{version:1,profile:psych.definition(),inputs,result},temporalFeedback:{version:1,model:model.id,actor,values:result.impulses}}});
  }
 }
 const state=new PersistentModelState(world,model);
 function observe(actor,time,expectedRevision){return persistentObservation({world,state,field:"stress",actor,time,expectedRevision})}
 function opening(actor,time){
  const p=observe(actor,time,world.revision),raw=world.resource("world","raw").amount,output=world.resource("world","finished").amount;
  return {p,quantities:{stress:p.value,raw,output}};
 }
 function proof(actor,time,decision,expectedRevision,replay){
  const p=observe(actor,time,expectedRevision);
  const stockEvents=["raw","finished"].map(id=>world.resourceLastEvent("world",id));
  return {causes:[...new Set([p.anchor.event,...stockEvents].filter(Number.isSafeInteger))].sort((a,b)=>a-b),evidence:{version:1,decision:{version:1,actor,at:time,policy:"reference.psychology-work-recovery.v1",selected:decision.selected,complete:decision.complete,...(replay?{replay}:{}),observation:p,stock:{raw:world.resource("world","raw").amount,output:world.resource("world","finished").amount},candidates:decision.candidates.map(c=>({id:c.id,eligible:c.eligible,score:c.score,reason:c.reason??null,path:c.path,after:c.after??null}))}}};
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
   const {p,quantities}=opening(actor,time),relief=quantities.stress<400000n?quantities.stress:400000n;
   const choices=[{id:"recover",costs:{}},{id:"work",costs:{raw:1n}}];
   return {opening:{actor,at:time,revision:p.revision,quantities},resources:["raw"],motivation,limits,choices,graph:{initial:quantities,metrics:{stress:{quantity:"stress",unit:"ratio",scale},output:{quantity:"output",unit:"ratio",scale:4n}},roots:{recover:"recover",work:"work"},actions:[{id:"recover",ticks:1,requires:[],minimum:{},delta:{stress:-relief}},{id:"work",ticks:1,requires:[],minimum:{raw:1n},delta:{raw:-1n,output:1n}}]}};
  },execute:apply,onNoSelection:apply},{rule:"reference.decision."+actor,seed:!checkpoint});
 }
 if(checkpoint)scheduler.restoreCheckpoint(checkpoint.scheduler);
 return {world,scheduler,state,checkpoint:()=>({world:world.checkpoint(),scheduler:scheduler.checkpoint()})};
}
export {createPsychologyReference};
