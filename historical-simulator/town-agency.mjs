// Opt-in detailed single-market town. Contracts, groceries, travel,
// service credit, pay and meals remain with the existing town providers.
import {createTown} from "./heterogeneous-town.mjs";
import {ActorSemanticKnowledge} from "./actor-semantic-knowledge.mjs";
import {createReferenceActionRuntime} from "./reference-shared-actions.mjs";
import {LocalSemanticExchange,perceptionCapability} from "./local-semantic-exchange.mjs";
import {observeAction,navigationObservationCapability} from "./reference-navigation-action.mjs";
import {createSemanticOpportunityGate} from "./semantic-opportunities.mjs";
import {NavigationDiscovery} from "./navigation-discovery.mjs";
import {informationSchemas} from "./information-payload.mjs";
import {NavigationReports} from "./navigation-reports.mjs";
import {createNavigationMemory} from "./navigation-memory.mjs";
import {createNavigationBeliefs,navigationBeliefPredicate,firsthandNavigationBelief} from "./navigation-beliefs.mjs";
import {createNavigationCredibility} from "./navigation-credibility.mjs";
import {installNavigationConcerns} from "./navigation-concerns.mjs";
import {encodeCheckpoint} from "./checkpoint-codec.mjs";

const topologyVersion="town.local.v1",mode="walk";
const road=h=>"approach."+h.home;
const sync=p=>{while(!p.sync({budget:2048}).complete){}};
function localRoads(world,layout,route,confidence){
 const nodes=[...layout.homes.map(h=>h.home),layout.merchants[0].region].map(id=>({id,region:id}));
 const globalGraph={version:1,id:topologyVersion,scopes:[{id:"town",parent:null,kind:"region"}],
  nodes:nodes.map(({id})=>({id,scope:"town",kind:"point"})),
  edges:layout.homes.map(h=>({id:road(h),from:h.home,to:h.area,kind:"link",ticks:1n,capacity:layout.population,modes:[mode],requires:[]}))};
 const candidates=layout.homes.map(h=>{
  const {region,id}=route(h);
  return {edge:road(h),visible:true,pathKind:"established",effort:0n,risk:0n,confidence,condition:{region,id},engineering:null};
 });
 return new NavigationDiscovery({world,globalGraph,topologyVersion,nodes,candidates});
}
function createAgencyTown({corpus,confidence=850000n,capacity=12n,inspectionCost=2n,informationValuation={},...options}){
 const agencyModel={
  effort(layout){
   if(layout.connected)throw Error("Town agency requires direct single-market routes");
   return layout.homes.map(({actor})=>({actor,capacity,initial:capacity,restDuration:1n,restRecovery:1n}));
  },
  install({scheduler,ledger,competition,commitments,layout,route,seed}){
   const world=scheduler.world,discovery=localRoads(world,layout,route,confidence);
   const homes=new Map(layout.homes.map(h=>[h.actor,h]));
   const capabilities=["communication.speak_local",perceptionCapability,navigationObservationCapability];
   const knowledge=new ActorSemanticKnowledge({world,corpus,id:"town.residents",capabilities,
    cohorts:[{id:"residents",ranges:layout.homes.map(h=>({start:h.actor,end:h.actor+1n})),
     knowledge:[observeAction,...informationSchemas()[0].concepts],capabilities:[perceptionCapability,navigationObservationCapability]}]});
   const {runtime}=createReferenceActionRuntime({world,corpus,actorKnowledge:knowledge,discovery,speechProjectionTicks:1,informationReports:true});
   const exchange=new LocalSemanticExchange({world,corpus,actorKnowledge:knowledge,informationReports:true});
   const reports=new NavigationReports({world,knowledge,exchange,topologyVersion,credibilityProfile:"reference.source-credibility"});
   const credibility=createNavigationCredibility({world,reports,discovery});
   const memory=createNavigationMemory({world,reports}),beliefs=createNavigationBeliefs({world,discovery,reports,memory});
   const observe=()=>({perceived:true,permission:true}),gate=createSemanticOpportunityGate({runtime,observe});
   const pin=encodeCheckpoint({version:1,knowledge:knowledge.configuration(),discovery:discovery.configuration()});
   scheduler.register({id:"town.local-awareness",saveState:()=>pin,loadState:value=>{
    if(value!==pin)throw Error("Incompatible town awareness profile");
   },execute:()=>{throw Error("Town profile has no direct activation")}});
   // Initial experience is explicit, actor-owned and restricted to the
   // person's home approach. No further observation or admission is seeded.
   if(seed)for(const h of layout.homes){
    sync(knowledge);sync(discovery);
    const actor=h.actor;
    const r=gate.commit({world,actor,time:world.time,revision:world.revision,projectionTicks:1},
     {action:observeAction,inputs:{actor,node:h.home,edge:road(h),mode},fidelity:"reference-exact-person"});
    if(!r.result?.id)throw Error("Missing local opening experience");
    sync(beliefs);
    beliefs.ingest({actor,binding:firsthandNavigationBelief,sourceEvent:r.result.id,expectedRevision:world.revision});
   }
   // This cohort recognizes local observation only. It has no speech
   // capability or request concept and cannot invent a contact.
   const unavailable=()=>{throw Error("No town communication model installed")};
   const concerns=installNavigationConcerns(scheduler,{id:"town.approach",from:0,initialDelay:1n,priority:3,
    competition,commitments,memory,beliefs,recallWindow:8n,appraisalProfile:"town.information",informationValuation:{repeatInspection:250000n,...informationValuation},
    effort:{ledger,defaultCost:1n,costs:{"he.navigation.inspect-connection":inspectionCost}},
    acquisition:{runtime,knowledge,exchange,reports,discovery,profile:"town.local",observe,
     perceiveSubject:()=>true,attend:()=>false,appraise:unavailable,
     rankedTrust:{credibility,profile:"town.trust",appraise:unavailable}}});
   function routeExpectation(actor){
    const h=homes.get(actor);if(!h)throw Error("Unknown resident");
    sync(beliefs);
    const subject={topologyVersion,edge:road(h),mode};
    const b=beliefs.inspect({actor,predicate:navigationBeliefPredicate,subject,expectedRevision:world.revision});
    // Unknown approaches have a neutral prior. Retained support shifts it
    // toward either extreme. Never consult the current road condition.
    const support=value=>b.scores.find(x=>x.value===value).support;
    return 5000+Number((support(true)-support(false))/200n);
   }
   return {concerns,beliefs,discovery,knowledge,routeExpectation};
  }
 };
 return createTown({...options,agencyModel});
}
export {createAgencyTown};
