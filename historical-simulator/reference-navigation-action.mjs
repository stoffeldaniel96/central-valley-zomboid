// Narrow COGR observe-action binding to the existing sparse navigation
// survey authority. This does not assert a completed movement or grant a route.
const observeAction="cogr.common-person/concept/observe-action";
const capability="he.navigation.local-observation";
const parameters={actor:"quantity",node:"id",edge:"id",mode:"id"};
const effect={id:"he.navigation.observe-local-connection",version:1};
const reader={id:"he.navigation.local-observation-available",version:1};
function registerReferenceNavigationObservation(registry,world,discovery){
 if(!discovery?.boundTo(world))throw Error("Foreign navigation discovery authority");
 const configuration=discovery.configuration();
 registry.register({...reader,kind:"reader",authority:"NavigationDiscovery.assessObservation",inputs:parameters,outputs:{available:"boolean"},configuration,run:(inputs,{expectedRevision,time})=>{
  if(world.revision!==expectedRevision||world.time!==time)throw Error("Stale navigation observation reader");
  return discovery.assessObservation({...inputs,expectedRevision});
 }});
 registry.register({...effect,kind:"effect",authority:"NavigationDiscovery.observe",inputs:parameters,configuration,run:(inputs,{expectedRevision,time,sharedAction=null})=>{
  if(world.revision!==expectedRevision||world.time!==time)throw Error("Stale navigation observation effect");
  return discovery.observe({...inputs,expectedRevision,sharedAction});
 }});
}
function referenceNavigationObservationContract({projectionTicks=1}={}){
 return {version:2,action:observeAction,binding:{...effect},parameters:{...parameters},roles:{actor:"actor"},conceptParameters:[],conceptValues:{},capabilities:[capability],fidelities:["reference-exact-person"],limitations:["targeted-local-connection-only","requires-synchronized-discovery-projection","no-traversal-or-global-route-knowledge","instant-observation-not-physical-duration"],affordance:{id:"he.navigation.local-connection-observation",version:1,reader:{...reader}},timing:{effect:"instant",projectionMinTicks:projectionTicks,projectionMaxTicks:projectionTicks}};
}
export {observeAction,capability as navigationObservationCapability,registerReferenceNavigationObservation,referenceNavigationObservationContract};
