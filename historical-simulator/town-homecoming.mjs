// A witnessed trip home can remind someone of the approach. It supplies
// neither an outbound road condition nor a claim by another resident.
import {informationSchemas,reportMeaning,requestMeaning} from "./information-payload.mjs";
import {perceptionCapability} from "./local-semantic-exchange.mjs";

const activity="town.homecoming.v1",presence="town.co-presence.v1";
const mechanisms=new Set(["employment.commute.v1","household.provisioning-travel.v1","economy.merchant-delivery.v1"]);
const concepts=informationSchemas()[0].concepts;
const includes=(e,actor)=>e.ranges.some(r=>r.start<=actor&&r.end>actor);
const range=actor=>({start:actor,end:actor+1n});
function homecoming({world,knowledge,discovery,households,homes,road,communication,returnRoad=null,cargoReturns=false}){
 const profile={version:1,activity,communication,topologyVersion:discovery.topologyVersion(),...(returnRoad?{blockedActivity:"employment.return-blocked.v1"}:{}),...(cargoReturns?{cargoBlockedActivity:"household.return-blocked.v1"}:{})};
 const read=n=>world.events(n-1,1)[0];
 function arrival(actor,id){
  const event=read(id),h=homes.get(actor);
  if(!h||event?.id!==id||event.kind!=="transfer"||!mechanisms.has(event.movementId)||event.template!=="human"||
     event.count!==1n||!includes(event,actor)||event.from!==h.area||event.to!==h.home)throw Error("Invalid homecoming movement");
  return h;
 }
 function recognize(actor,id){
  const h=arrival(actor,id),p=world.locate(actor);
  if(world.eventCount!==id||read(id).at!==world.time||p.region!==h.home)throw Error("Stale homecoming");
  for(const x of [knowledge,discovery])while(!x.sync({budget:2048}).complete){}
  const recognition=knowledge.evidence(actor,{knowledge:concepts,capabilities:[perceptionCapability]}).rows;
  if(!recognition.every(x=>x.known))return;
  const edge=road(h),mode="walk";
  if(!discovery.localSubject({actor,edge,mode,expectedRevision:world.revision}))return;
  const base={region:h.home,template:"human",state:p.state};
  let contact=null;
  if(communication){
   const members=households.household(h.home,h.index).members;
   const other=members.find(x=>x.ordinal!==actor&&world.locate(x.ordinal).region===h.home&&world.locate(x.ordinal).state===p.state);
   if(other&&members.some(x=>x.ordinal===actor)){
    const person=other.ordinal;
    const pair=world.recordAssessment({...base,expectedRevision:world.revision,activityId:presence,
     ranges:[range(actor),range(person)],reason:"Household members present at return",causes:[id],evidence:{arrival:id}});
    contact={person,presence:pair.id};
   }
  }
  const causes=[id,...(contact?[contact.presence]:[]),...recognition.map(x=>x.sourceEvent).filter(Number.isSafeInteger)];
  world.recordAssessment({...base,expectedRevision:world.revision,activityId:activity,ranges:[range(actor)],
   reason:"Resident recognizes the home approach after actual travel",causes:[...new Set(causes)].sort((a,b)=>a-b),
   evidence:{homecoming:{version:1,actor,arrival:id,recognition,contact}}});
 }
 function identify(actor,event){
  if(returnRoad&&(event.activityId===profile.blockedActivity||event.activityId===profile.cargoBlockedActivity)){
   const cargo=event.activityId===profile.cargoBlockedActivity;
   const h=homes.get(actor),r=event.evidence;
   if(!h||!event.assessment||event.template!=="human"||event.count!==1n||!includes(event,actor)||event.region!==h.area||r?.actor!==actor||r.from!==h.area||r.to!==h.home||r.version!==1||(!cargo&&!event.causes.includes(r.contract))||(cargo&&(typeof r.journey!=="string"||typeof r.merchant!=="string"))||r.checks.length!==1||r.checks[0].region!==h.home||r.checks[0].id!=="route-open"||r.checks[0].value!==true||r.checks[0].actual?.value!==false||!event.causes.includes(r.checks[0].actual.lastEvent)||world.conditionBefore(h.home,"route-open",event.id).lastEvent!==r.checks[0].actual.lastEvent)throw Error("Invalid witnessed return obstruction");
   return {topologyVersion:profile.topologyVersion,edge:returnRoad(h),mode:"walk"};
  }
  const r=event.evidence?.homecoming;
  if(event.activityId!==activity||!event.assessment||event.count!==1n||!includes(event,actor)||r?.version!==1||
     r.actor!==actor||r.arrival>=event.id||!event.causes.includes(r.arrival)||read(r.arrival).at!==event.at||
     ![...concepts,perceptionCapability].every(id=>r.recognition.some(x=>x.id===id&&x.known&&(x.sourceEvent===null||event.causes.includes(x.sourceEvent)))))throw Error("Invalid recognized homecoming");
  const h=arrival(actor,r.arrival);
  if(event.region!==h.home)throw Error("Foreign homecoming");
  if(r.contact){
   const {person,presence:n}=r.contact,pair=read(n);
   if(!communication||person===actor||n<=r.arrival||n>=event.id||!event.causes.includes(n)||pair.activityId!==presence||!pair.assessment||
      pair.at!==event.at||pair.region!==h.home||pair.count!==2n||!includes(pair,actor)||!includes(pair,person)||
      !pair.causes.includes(r.arrival))throw Error("Invalid homecoming contact");
  }
  return {topologyVersion:profile.topologyVersion,edge:road(h),mode:"walk"};
 }
 function contact(actor,event,at,subject){
  if(event.activityId!==activity||event.at+1n!==at)return null;
  const s=identify(actor,event);
  if(subject.edge!==s.edge||subject.mode!==s.mode||subject.topologyVersion!==s.topologyVersion)return null;
  return event.evidence.homecoming.contact?.person??null;
 }
 return {profile,recognize,identify,contact};
}

const speech="cogr.common-person/concept/speak-action",refusal="cogr.common-communication/concept/refusal";
const conversation=[speech,reportMeaning,requestMeaning,refusal];
const U=1000000n;
const aged=(value,age)=>value*24n/(24n+age);
function appraise(rows,value){
 return {initial:{usefulness:0n},metrics:{usefulness:{quantity:"usefulness",unit:"ratio",scale:U}},resources:[],
  motivation:{version:1,id:"household.exchange",forces:[{id:"useful",metric:"usefulness",unit:"ratio",channel:"information",lower:1,scale:1}],
   activation:[{force:"useful",above:0}],tradeoff:{channelWeights:{information:1}}},
  limits:{horizonTicks:1,discountTicks:1,maxDepth:1,maxNodes:16},
  candidates:rows.map(x=>({id:x.id,costs:{},delta:{usefulness:value(x)}}))};
}
// Explicit model assumptions. Only the respondent sees their observation
// before speech. An old or weak observation can lose to refusal.
function expression({at,candidates,context}){
 const own=context.ownObservation;
 return appraise(candidates,c=>{
  if(c.meaning===requestMeaning)return U;
  if(c.meaning===reportMeaning)return aged(own.confidence,at-own.observedAt);
  return 250000n;
 });
}
function trust({at,alternatives}){
 return appraise(alternatives,({view})=>view.selected?
  aged(view.report.values.confidence*view.trust/U,at-view.report.values.observedAt):200000n);
}
function intake({at,alternatives}){
 return appraise(alternatives,({view})=>{
  const weight=aged(view.report.confidence,at-view.report.observedAt);
  return view.strength===undefined?weight*weight/U:(U-weight)*weight/U*view.strength/U;
 });
}
export {homecoming,conversation,expression,trust,intake};
