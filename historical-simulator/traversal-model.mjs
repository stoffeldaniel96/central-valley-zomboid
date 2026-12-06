// Geometry-derived reference traversal model. Integer millimeters, ticks,
// and millionths. Illustrative coefficients, not empirically calibrated
// pedestrian/traffic engineering. Physical evaluation is NOT perception.
import {keyedVariation} from "./model-temporal.mjs";
const U=1000000n,abs=x=>x<0n?-x:x,min=(a,b)=>a<b?a:b,max=(a,b)=>a>b?a:b;
const clamp=x=>max(0n,min(U,x)),ceil=(a,b)=>(a+b-1n)/b;
const nat=x=>typeof x==="bigint"&&x>=0n;
const pos=x=>nat(x)&&x>0n;
const ratio=x=>nat(x)&&x<=U;
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x);
function referenceTraversalProfile(){return {version:1,id:"reference.traversal",clearanceWeight:400000n,gradeWeight:200000n,congestionWeight:250000n,surfaceWeight:150000n,gradeSpeedWeight:500000n,minimumSpeedFactor:100000n,complicationDelayTicks:2n}}
function compileTraversal(raw=referenceTraversalProfile()){
 const p=structuredClone(raw),weights=["clearanceWeight","gradeWeight","congestionWeight","surfaceWeight","gradeSpeedWeight","minimumSpeedFactor"];
 if(p?.version!==1||!token(p.id)||weights.some(k=>!ratio(p[k]))||p.minimumSpeedFactor===0n||!nat(p.complicationDelayTicks)||Object.keys(p).length!==9)throw Error("Invalid traversal profile");
 function evaluate({edge,traveler,occupancy=0n}){
  if(!edge||!token(edge.id)||!pos(edge.lengthMm)||!pos(edge.widthMm)||!pos(edge.heightMm)||!nat(edge.obstructionMm)||edge.obstructionMm>edge.widthMm||typeof edge.grade!=="bigint"||abs(edge.grade)>U||!ratio(edge.surfaceSpeed)||edge.surfaceSpeed===0n||typeof edge.open!=="boolean"||!Array.isArray(edge.modes)||!edge.modes.length||edge.modes.some(x=>!token(x))||new Set(edge.modes).size!==edge.modes.length)throw Error("Invalid traversal geometry");
  if(!traveler||!token(traveler.mode)||!pos(traveler.widthMm)||!pos(traveler.heightMm)||!pos(traveler.lengthMm)||!nat(traveler.lateralGapMm)||!nat(traveler.longitudinalGapMm)||!pos(traveler.speedMmPerTick)||!ratio(traveler.maxGrade)||!nat(occupancy))throw Error("Invalid traveler geometry");
  const width=edge.widthMm-edge.obstructionMm,fitWidth=traveler.widthMm,fitHeight=traveler.heightMm,headway=traveler.lengthMm+traveler.longitudinalGapMm,laneWidth=fitWidth+traveler.lateralGapMm;
  const reasons=[];
  if(!edge.open)reasons.push("closed");if(!edge.modes.includes(traveler.mode))reasons.push("mode");
  if(width<fitWidth)reasons.push("width");if(edge.heightMm<fitHeight)reasons.push("height");if(abs(edge.grade)>traveler.maxGrade)reasons.push("grade");
  const geometry={availableWidthMm:width,availableHeightMm:edge.heightMm,requiredWidthMm:fitWidth,requiredHeightMm:fitHeight,headwayMm:headway,laneWidthMm:laneWidth};
  if(reasons.length)return {model:p.id,version:1,edge:edge.id,feasible:false,reasons,geometry,lanes:0n,occupancyCapacity:0n,flow:{numerator:0n,denominator:headway},freeTicks:null,travelTicks:null,transitionLikelihood:0n};
  // A physically fitting traveler can squeeze through even without the
  // preferred lateral gap; the clearance term records the complication.
  const lanes=max(1n,width/laneWidth),slots=max(1n,edge.lengthMm/headway),capacity=lanes*slots;
  const gradeRatio=traveler.maxGrade===0n?0n:abs(edge.grade)*U/traveler.maxGrade;
  const clearanceRisk=max(traveler.lateralGapMm===0n?0n:clamp((laneWidth-width)*U/traveler.lateralGapMm),clamp((fitHeight*1100000n-edge.heightMm*U)/(max(1n,fitHeight/10n))));
  const congestion=clamp(occupancy*U/capacity),gradeFactor=max(p.minimumSpeedFactor,U-gradeRatio*p.gradeSpeedWeight/U);
  const speed=max(1n,traveler.speedMmPerTick*edge.surfaceSpeed*gradeFactor/(U*U));
  const freeTicks=ceil(edge.lengthMm,speed);
  // Simple increasing delay from occupancy; actual queues must use the
  // shared temporal capacity authority, not independent random delays.
  const travelTicks=ceil(freeTicks*(U+congestion),U);
  const signals={clearance:clearanceRisk,grade:gradeRatio,congestion,surface:U-edge.surfaceSpeed};
  const penalties={clearance:signals.clearance*p.clearanceWeight/U,grade:signals.grade*p.gradeWeight/U,congestion:signals.congestion*p.congestionWeight/U,surface:signals.surface*p.surfaceWeight/U};
  const transitionLikelihood=clamp(U-Object.values(penalties).reduce((n,x)=>n+x,0n));
  return {model:p.id,version:1,edge:edge.id,feasible:true,reasons:[],geometry,lanes,occupancyCapacity:capacity,flow:{numerator:lanes*speed,denominator:headway},speedMmPerTick:speed,freeTicks,travelTicks,signals,penalties,transitionLikelihood};
 }
 function attempt(input,{seed,world,actor,occurrence}={}){
  const a=evaluate(input);
  if(typeof actor!=="bigint"||actor<0n||typeof occurrence!=="string"||!occurrence.length)throw Error("Invalid traversal attempt identity");
  if(!a.feasible)return {...a,classification:"reference-traversal-attempt",outcome:"physically-blocked",draw:null,delayTicks:null};
  // Probability here means an uneventful transition, not eventual success.
  // A complication is a modeled delay, not a magically impassable edge.
  const draw=keyedVariation({seed,world,model:p.id,version:1,subject:String(actor),channel:"edge."+a.edge,occurrence,magnitude:499999n})+499999n;
  const complicated=a.transitionLikelihood===0n||draw>=a.transitionLikelihood;
  return {...a,classification:"reference-traversal-attempt",outcome:complicated?"complication":"clear",draw,delayTicks:complicated?p.complicationDelayTicks:0n,estimatedTicks:a.travelTicks+(complicated?p.complicationDelayTicks:0n)};
 }
 return {definition:()=>structuredClone(p),evaluate,attempt};
}
function flowOverWindow(evaluation,ticks){
 if(!nat(ticks)||!evaluation?.flow||!nat(evaluation.flow.numerator)||!pos(evaluation.flow.denominator))throw Error("Invalid throughput window");
 return evaluation.flow.numerator*ticks/evaluation.flow.denominator;
}
// Adapt authoritative geometry observations to the existing planner snapshot.
// Only explicitly marked coarse edges may use authored costs. No implicit
// transfer of these physical facts into an actor's perception.
function deriveTraversalSnapshot({graph,revision,traveler,measurements,coarseEdges=[],model=compileTraversal()}){
 if(typeof graph?.definition!=="function"||!Number.isSafeInteger(revision)||revision<0||!Array.isArray(measurements)||!Array.isArray(coarseEdges)||typeof model?.evaluate!=="function")throw Error("Invalid geometry snapshot");
 const edges=new Map(graph.definition().edges.map(e=>[e.id,e])),coarse=new Set(coarseEdges),seen=new Set(),changes=[],evaluations=[];
 if(coarse.size!==coarseEdges.length||coarseEdges.some(e=>!edges.has(e)))throw Error("Invalid coarse geometry fallback");
 for(const m of measurements){
  const edge=m?.edge?.id,base=edges.get(edge);
  if(!base||seen.has(edge)||coarse.has(edge)||m.sourceEvent!==null&&(!Number.isSafeInteger(m.sourceEvent)||m.sourceEvent<1))throw Error("Invalid geometry observation");
  seen.add(edge);
  const a=model.evaluate({edge:m.edge,traveler,occupancy:m.occupancy??0n});
  const open=a.feasible&&base.modes.includes(traveler.mode);
  // Capacity here is simultaneous occupancy, not flow per tick. The
  // reservation provider must separately account for existing reservations.
  changes.push({edge,open,capacity:open?a.occupancyCapacity:0n,...(open?{ticks:a.travelTicks}:{}),...(m.sourceEvent===null?{}:{sourceEvent:m.sourceEvent})});
  evaluations.push({edge,sourceEvent:m.sourceEvent,evaluation:a});
 }
 for(const edge of edges.keys())if(!seen.has(edge)&&!coarse.has(edge))throw Error("Missing non-coarse edge geometry");
 changes.sort((a,b)=>a.edge<b.edge?-1:a.edge>b.edge?1:0);evaluations.sort((a,b)=>a.edge<b.edge?-1:a.edge>b.edge?1:0);
 return {classification:"geometry-derived-navigation-snapshot",snapshot:{revision,changes},evaluations,coarseEdges:[...coarse].sort(),profile:model.definition()};
}
export {referenceTraversalProfile,compileTraversal,flowOverWindow,deriveTraversalSnapshot};
