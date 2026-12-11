// Strict semantic adapter for the existing bounded opportunity graph.
// Provider descriptors carry proposed semantic meaning, not knowledge or authority.
// The configured observation adapter is trusted; it must return actor-local evidence.
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const plain=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
function createSemanticOpportunityGate({runtime,observe,measure=false}){
 if(!runtime||typeof runtime.preflight!=="function"||typeof runtime.recognize!=="function"||typeof runtime.inspect!=="function"||typeof runtime.dispatch!=="function"||typeof runtime.boundTo!=="function"||typeof observe!=="function"||typeof measure!=="boolean")throw Error("Invalid semantic opportunity gate");
 const counters=new Map();let saturated=false;
 function count(phase,assessment){
  if(!measure)return;
  const action=assessment.declared===true?assessment.action:null,key=JSON.stringify([phase,action,assessment.status]);
  const old=counters.get(key);
  if(old?.count===Number.MAX_SAFE_INTEGER){saturated=true;return}
  if(old)old.count++;else counters.set(key,{phase,action,status:assessment.status,count:1});
 }
 function checkBoundary({world,actor,time,revision}){
  if(!runtime.boundTo(world)||typeof actor!=="bigint"||actor<0n||world.time!==time||world.revision!==revision)throw Error("Stale or foreign semantic opportunity boundary");
 }
 function evaluate(scope,descriptor,phase){
  checkBoundary(scope);
  if(descriptor===null||descriptor===undefined)return {assessment:{action:null,declared:false,status:"unmapped"}};
  if(!plain(descriptor)||Object.keys(descriptor).length!==3||!["action","inputs","fidelity"].every(k=>Object.hasOwn(descriptor,k))||typeof descriptor.action!=="string"||typeof descriptor.fidelity!=="string"||!plain(descriptor.inputs))throw Error("Invalid semantic opportunity descriptor");
  // No provider-supplied knowledge/permission accepted. The observer receives
  // a copy, and cannot change the proposed semantic parameters.
  const proposal={...structuredClone(descriptor),actor:scope.actor,projectionTicks:scope.projectionTicks,...(scope.contextEvents===undefined?{}:{contextEvents:[...scope.contextEvents]})};
  const preliminary=runtime.preflight(proposal);
  if(preliminary.status!=="actor-context-required")return {assessment:preliminary};
  const evidence=observe({...scope,phase,descriptor:structuredClone(descriptor)});
  checkBoundary(scope);
  if(!plain(evidence)||Object.keys(evidence).some(k=>!["knowledge","capabilities","perceived","available","permission"].includes(k))||["perceived","available","permission"].some(k=>evidence[k]!==undefined&&typeof evidence[k]!=="boolean"))throw Error("Invalid actor-local opportunity evidence");
  const request={...proposal,...evidence};
  const assessment=phase==="plan"?runtime.recognize(request):runtime.inspect(request);
  return {request,assessment};
 }
 function assess(scope,descriptor,phase){
  if(!["root","plan"].includes(phase))throw Error("Invalid opportunity recognition phase");
  const {assessment}=evaluate(scope,descriptor,phase);count(phase,assessment);return assessment;
 }
 function dependencyBlocked(assessment){count("projection",{...assessment,status:"prerequisite-blocked"})}
 function decision(assessment,status){if(!["selected","not-selected","ineligible","incomplete"].includes(status))throw Error("Invalid decision measurement");count("evaluation",{...assessment,status})}
 function commit(scope,descriptor){
  const {request,assessment}=evaluate(scope,descriptor,"commit");
  count("selected",assessment);count("commit",assessment);
  if(assessment.status!=="eligible")return {status:"blocked",assessment};
  try{
   const result=runtime.dispatch(request,{world:scope.world,expectedRevision:scope.revision,time:scope.time,selected:true,admitted:true,...(scope.contextEvents===undefined?{}:{contextEvents:scope.contextEvents})});
   if(result?.status==="started"){count("lifecycle",{...assessment,status:"started"});return {status:"started",assessment,result}}
   if(result?.status==="blocked"){count("lifecycle",{...assessment,status:"blocked"});return {status:"blocked",assessment,result}}
   count("effect",{...assessment,status:"returned"});
   return {status:"dispatched",assessment,result};
  }catch(e){count("effect",{...assessment,status:"error"});throw e}
 }
 function coverage(){return {kind:"he-semantic-opportunity-coverage",version:1,enabled:measure,saturated,scope:"actual bounded candidate assessments in this gate instance; not durable run history",rows:[...counters.entries()].sort(([a],[b])=>cmp(a,b)).map(([,v])=>({...v}))}}
 return Object.freeze({assess,dependencyBlocked,decision,commit,coverage,measurementEnabled:measure});
}
export {createSemanticOpportunityGate};
