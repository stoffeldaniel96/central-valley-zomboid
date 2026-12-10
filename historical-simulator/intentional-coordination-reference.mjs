// A deliberately small reference exercising intentional contact without
// inventing a meeting, a reservation or the recipient's cooperation.
import {MacroWorld} from "./macro-world.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {installActivityCommitments} from "./activity-commitments.mjs";
import {createEncounterContext} from "./encounter-context.mjs";
import {installSpatialEncounters} from "./spatial-encounter.mjs";
import {rankIndividualChoices} from "./individual-decision.mjs";
import {PersistentModelState} from "./persistent-model-state.mjs";
import {persistentObservation} from "./persistent-decision.mjs";
import {installDirectedContactSearch} from "./directed-contact.mjs";
import {IntentionState} from "./intention-state.mjs";
import {ArrangementState} from "./arrangement-state.mjs";
import {installIntentionalCoordination} from "./intentional-coordination.mjs";
const range=actor=>[{start:actor,end:actor+1n}];
const U=1000000n,profile={attention:U,visibility:U,send:["speech"],receive:["speech"]};
const motivation={version:1,id:"reference.coordination-needs",forces:[{id:"contact",metric:"contact",unit:"ratio",channel:"social",lower:1,scale:1},{id:"rest",metric:"rest",unit:"ratio",channel:"recovery",lower:1,scale:1}],activation:[{force:"contact",above:0},{force:"rest",above:0}],tradeoff:{channelWeights:{social:1,recovery:1}}};
const limits={horizonTicks:8,discountTicks:8,maxDepth:1,maxNodes:8};
const fatigueModel={version:1,id:"reference.coordination-fatigue",template:"human",scope:[{start:0n,end:2n}],fields:[{id:"fatigue",initial:"0",operator:{version:1,id:"fatigue.recovery",unit:"micro-ratio",timeUnit:"tick",min:"0",max:"1000000",kind:"relax",baseline:"0",halfLife:"100"},feedback:[{id:"work-strain",kind:"activity",mechanism:"reference.coordination-fatigue",rolePrefix:"actor",operation:"impulse",amount:"1000000"}]}]};
const same=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v);
function createCoordinationReference({checkpoint=null,mode="cooperate",contactMode="passive"}={}){
 if(!["cooperate","decline","cancel","miss","retry","unfulfilled"].includes(mode))throw Error("Invalid reference coordination mode");
 if(!["passive","directed"].includes(contactMode))throw Error("Invalid reference contact mode");
 const w=checkpoint?MacroWorld.fromCheckpoint(checkpoint.world):new MacroWorld({id:"reference.intentional-coordination",count:2n,initialState:"susceptible"});
 if(!checkpoint){w.partition("world",[{id:"home",count:1n},{id:"venue",count:1n}]);w.defineCondition({region:"venue",id:"speech",value:mode!=="retry"});}
 function fatigue(){const p=w.locate(1n);return w.recordParticipation({expectedRevision:w.revision,region:p.region,activityId:"reference.coordination-fatigue",template:p.template,state:p.state,ranges:range(1n),reason:"Reference strenuous work experience"})}
 if(!checkpoint&&mode==="decline")fatigue();
 const psychology=new PersistentModelState(w,fatigueModel);
 const scheduler=new ActivationScheduler({world:w}),intentions=new IntentionState(w),arrangements=new ArrangementState(w,{intentions}),commitments=installActivityCommitments(scheduler);
 const encounterContext=createEncounterContext(w,{actors:[0n,1n].map(actor=>({actor,...profile})),sites:[{region:"venue",visibility:U,awarenessThreshold:1n,receptionThreshold:1n,channels:[{id:"speech",strength:U,condition:{region:"venue",id:"speech"}}]}]});
 // The recipient has its own competing priority. The cancellation
 // control changes that priority after an earlier sincere assent.
 function rank(actor,stage){
  if(!psychology.sync({budget:2048}).complete)throw Error("Reference psychological projection budget exceeded");
  const observation=persistentObservation({world:w,state:psychology,actor,field:"fatigue",time:w.time,expectedRevision:w.revision});
  const initial={contact:0n,rest:U-observation.value,time:1n};
  const subject={template:w.locate(actor).template,state:w.locate(actor).state,tags:["scope:individual-choice"]};
  const input={actor,subject,opening:{actor,at:w.time,revision:w.revision,quantities:initial},resources:["time"],motivation,limits,choices:[{id:"contact",costs:{time:1n}},{id:"rest",costs:{time:1n}}],graph:{initial,metrics:{contact:{quantity:"contact",unit:"ratio",scale:U},rest:{quantity:"rest",unit:"ratio",scale:U}},roots:{contact:"contact",rest:"rest"},actions:[{id:"contact",ticks:2,requires:[],minimum:{time:1n},delta:{time:-1n,contact:U}},{id:"rest",ticks:1,requires:[],minimum:{time:1n},delta:{time:-1n,rest:observation.value}}]}};
  const result=rankIndividualChoices(input);
  return {accept:result.selected==="contact",reason:result.selected==="contact"?"contact-valued":"competing-priority",evidence:observation.anchor.event===null?[]:[observation.anchor.event],basis:{version:1,stage,observation,input,result}};
 }
 const provider={
  configuration:()=>({version:1,mode,contactMode,policy:"reference-contact-versus-rest",motivation,limits,fatigue:psychology.configurationKey()}),
  propose({actor,intention,at}){return {id:"meeting."+intention.attempts,terms:{kind:"contact",target:"useful-conversation",mechanism:"reference.arranged-conversation",region:"venue",from:at+2n,until:at+4n}}},
  appraise:({actor,stage})=>rank(actor,stage),
  perform({world,arrangement,choices,perceptions,causes,expectedRevision}){
   return world.commitInteraction({expectedRevision,region:"venue",interactionId:"reference.arranged-conversation",batches:1n,roles:[arrangement.proposer,arrangement.recipient].map(actor=>({id:"person."+actor,template:world.locate(actor).template,state:world.locate(actor).state,count:1n,ranges:range(actor)})),observation:true,reason:"Independently chosen actual arranged conversation",causes,evidence:{arrangement:arrangement.id,choices,perceptions,result:mode==="unfulfilled"?"inconclusive":"useful"}}).id;
  },
  recognize({occurrence}){const e=w.events(occurrence-1,1)[0],fulfilled=e.evidence.result==="useful";return {fulfilled,reason:fulfilled?"useful-conversation":"conversation-inconclusive",evidence:[occurrence]}}
 };
 const agency=installIntentionalCoordination(scheduler,{intentions,arrangements,encounterContext,commitments,actors:[0n,1n],provider});
 const search=contactMode==="directed"?installDirectedContactSearch(scheduler,{intentions,commitments,sites:[{region:"venue",duration:1n,coverageBps:10000}],agency,priority:0}):null;
 if(!search)installSpatialEncounters(scheduler,{sites:[{id:"venue",region:"venue",every:1n,ratePerTick:U,maxPairs:1n}],agency,seed:!checkpoint});
 const rule="reference.intentional-review";
 const state={version:1,mode,contactMode};
 const task=at=>({key:"review",at,priority:-1,payload:null});
 function recordRank(actor,stage){
  const d=rank(actor,stage),p=w.locate(actor);
  const event=w.recordAssessment({expectedRevision:w.revision,region:p.region,activityId:"reference.coordination-choice",template:p.template,state:p.state,ranges:range(actor),reason:"Reference independent decision",causes:d.evidence,evidence:{coordinationChoice:d.basis}});
  return {...d,event:event.id};
 }
 scheduler.register({id:rule,saveState:()=>state,loadState:s=>{if(!same(s,state))throw Error("Incompatible coordination reference checkpoint")},execute({time,schedule}){
  let i=intentions.get(0n,"seek-contact");
  if(!i&&time===1n){
   const d=recordRank(0n,"formation");
   if(d.accept)i=intentions.change({actor:0n,id:"seek-contact",action:"form",reason:"contact-valued",goal:{kind:"contact",target:"useful-conversation",counterpart:1n,region:"venue"},motivation:"social",expiresAt:12n,evidence:[d.event]}).intention;
  }
  for(const a of arrangements.active(0n)){
   if(a.status==="proposed"&&time>=a.terms.from)arrangements.change({id:a.id,actor:0n,action:"expire"});
   if(a.status==="agreed"&&time>=a.terms.until)arrangements.change({id:a.id,actor:0n,action:"miss"});
  }
  const activeArrangement=arrangements.active(0n).find(a=>a.proposer===0n)??null;
  const searchWindow=search&&activeArrangement?.status==="agreed"&&time+1n>=activeArrangement.terms.from&&time+1n<activeArrangement.terms.until;
  if(i&&["formed","pursuing","deferred"].includes(i.status)){
   if(time>=i.expiresAt)intentions.change({actor:0n,id:i.id,action:"expire",reason:"intention-window-ended"});
   else if(time>=i.reviewAt&&commitments.owner(0n)===null&&(!activeArrangement||searchWindow)){
    // This reference permits retry after communication failure only; the
    // other variants deliberately stop seeking after a resolved proposal.
    const previous=i.attempts?arrangements.get("meeting."+String(i.attempts-1)):null;
    if(previous&&!["proposed","agreed"].includes(previous.status)){
     intentions.change({actor:0n,id:i.id,action:"abandon",reason:"arrangement-resolved",evidence:[previous.lastEvent]});
    }else{
     const d=recordRank(0n,"review");
     if(d.accept)intentions.change({actor:0n,id:i.id,action:"review",reason:"still-valued",disposition:"pursuing",reviewAt:time,evidence:[d.event]});
     else intentions.change({actor:0n,id:i.id,action:"abandon",reason:"changed-priority",evidence:[d.event]});
    }
   }
  }
  i=intentions.get(0n,"seek-contact");
  // A declared adjacent one-tick travel reference, not a global path
  // planner. Completion changes actual occupancy before contact sampling.
  if(time===2n&&i?.status==="pursuing"&&w.locate(0n).region==="home"){
   w.transferRanges({expectedRevision:w.revision,from:"home",to:"venue",template:"human",state:"susceptible",ranges:range(0n),reason:"Intentional visit to known venue",movementId:"reference.intentional-visit",causes:[i.lastEvent],evidence:{intention:i.id,departedAt:1n,arrivedAt:2n}});
  }
  if(mode==="cancel"&&time===4n)fatigue();
  if(mode==="retry"&&time===4n)w.setCondition({region:"venue",id:"speech",value:true,reason:"Reference communication restored"});
  if(mode==="miss"&&time===4n&&w.locate(1n).region==="venue")w.transferRanges({expectedRevision:w.revision,from:"venue",to:"home",template:"human",state:"susceptible",ranges:range(1n),reason:"Reference recipient leaves venue"});
  if(search&&i?.status==="pursuing"&&(!activeArrangement||searchWindow)&&w.locate(0n).region==="venue")search.start({actor:0n,intentionId:i.id});
  if(time<12n)schedule(rule,task(time+1n));
 }});
 if(checkpoint)scheduler.restoreCheckpoint(checkpoint.scheduler);else scheduler.schedule(rule,task(1n));
 return {world:w,scheduler,intentions,arrangements,commitments,search,checkpoint:()=>({world:w.checkpoint(),scheduler:scheduler.checkpoint()})};
}
export {createCoordinationReference};
