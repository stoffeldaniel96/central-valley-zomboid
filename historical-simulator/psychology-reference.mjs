// HE psychological reference v1. Fixed-point illustrative model, NOT a
// psychometric instrument, empirical parameterization, or COGR dependency.
// Observations/appraisals are explicitly supplied; no inference of awareness
// from participation, or cognitive dissonance from trait mismatch alone.
import {clampQuantity,discrepancy,keyedVariation} from "./model-temporal.mjs";
const U=1000000n, HALF=U/2n;
const traits=["openness","conscientiousness","extraversion","agreeableness","neuroticism"];
const bio=["hunger","thirst","pain","fatigue","aversion"];
const stress=["threat","biological","dispositionalEffort","cognitiveConflict","goalFrustration","socialInsecurity"];
const abs=x=>x<0n?-x:x, mul=(a,b)=>a*b/U, clamp=x=>clampQuantity(x,0n,U), signed=x=>clampQuantity(x,-U,U);
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const shape=(x,keys,label)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).length!==keys.length||keys.some(k=>!Object.hasOwn(x,k)))throw Error("Invalid "+label);return x};
const ratio=(x,label,lo=0n)=>{if(typeof x!=="bigint"||x<lo||x>U)throw Error("Invalid "+label);return x};
const decimal=(x,label)=>{if(typeof x!=="string"||!/^(0|[1-9][0-9]{0,6})$/.test(x))throw Error("Invalid "+label);return ratio(BigInt(x),label)};
const vector=(x,keys,label)=>{shape(x,keys,label);return Object.fromEntries(keys.map(k=>[k,ratio(x[k],label+"."+k)]))};
const dataVector=(x,keys,label)=>{shape(x,keys,label);return Object.fromEntries(keys.map(k=>[k,decimal(x[k],label+"."+k)]))};
const average=xs=>xs.reduce((a,b)=>a+b,0n)/BigInt(xs.length);
function referencePsychologyProfile(){
 return {version:1,id:"reference.psychology",traitCenters:Object.fromEntries(traits.map(k=>[k,"500000"])),traitSpread:Object.fromEntries(traits.map(k=>[k,"350000"])),threatSensitivity:"1000000",noise:"0",stressWeights:{threat:"700000",biological:"350000",dispositionalEffort:"250000",cognitiveConflict:"500000",goalFrustration:"250000",socialInsecurity:"150000"}};
}
function compilePsychology(raw){
 shape(raw,["version","id","traitCenters","traitSpread","threatSensitivity","noise","stressWeights"],"psychology profile");
 if(raw.version!==1||!token(raw.id))throw Error("Invalid psychology version or id");
 const id=raw.id,centers=dataVector(raw.traitCenters,traits,"trait centers"),spread=dataVector(raw.traitSpread,traits,"trait spread"),weights=dataVector(raw.stressWeights,stress,"stress weights"),sensitivity=decimal(raw.threatSensitivity,"threat sensitivity"),noise=decimal(raw.noise,"noise");
 const definition={version:1,id,traitCenters:Object.fromEntries(traits.map(k=>[k,String(centers[k])])),traitSpread:Object.fromEntries(traits.map(k=>[k,String(spread[k])])),threatSensitivity:String(sensitivity),noise:String(noise),stressWeights:Object.fromEntries(stress.map(k=>[k,String(weights[k])]))};
 function variation(scope,channel,magnitude,occurrence=null){return keyedVariation({seed:scope.seed,world:scope.world,model:id,version:1,subject:String(scope.actor),channel,occurrence,magnitude})}
 function checkScope(scope){if(!scope||typeof scope.actor!=="bigint"||scope.actor<0n||typeof scope.seed!=="string"||!scope.seed.length||typeof scope.world!=="string"||!scope.world.length)throw Error("Invalid psychological identity scope")}
 function dispositions(scope){
  checkScope(scope);return Object.fromEntries(traits.map(k=>[k,clamp(centers[k]+variation(scope,"trait."+k,spread[k]))]));
 }
 function appraise({scope,occurrence,disposition,perception,biological,behavior,conflict}){
  checkScope(scope);if(typeof occurrence!=="string"||!occurrence.length||occurrence.length>256)throw Error("Invalid appraisal occurrence key");
  const personality=vector(disposition,traits,"dispositions"),body=vector(biological,bio,"biological pressure");
  shape(perception,["threat","control","goalCongruence","socialSafety"],"perception");
  const threat=ratio(perception.threat,"perceived threat"),control=ratio(perception.control,"perceived control"),goal=ratio(perception.goalCongruence,"goal congruence",-U),social=ratio(perception.socialSafety,"social safety");
  shape(conflict,["valueAction","beliefInconsistency"],"explicit cognitive conflict");
  const valueAction=ratio(conflict.valueAction,"value/action conflict"),belief=ratio(conflict.beliefInconsistency,"belief inconsistency");
  // Trait demand is a reference behavioral demand, not a moral obligation.
  // Null means no specified behavior. Only explicit axes are compared.
  let effort=0n,traitGaps={};
  if(behavior!==null){
   shape(behavior,["demands","intensity"],"behavior demand");const intensity=ratio(behavior.intensity,"behavior intensity"),ds=behavior.demands;
   if(!ds||typeof ds!=="object"||Array.isArray(ds)||!Object.keys(ds).length||Object.keys(ds).some(k=>!traits.includes(k)))throw Error("Invalid trait demands");
   traitGaps=Object.fromEntries(traits.filter(k=>Object.hasOwn(ds,k)).map(k=>[k,discrepancy(personality[k],ratio(ds[k],"trait demand"))]));
   effort=mul(average(Object.values(traitGaps)),intensity);
  }
  const threatGain=U+mul(personality.neuroticism-HALF,sensitivity);
  const appraisedThreat=clamp(mul(mul(threat,U-control/2n),threatGain));
  const signals={threat:appraisedThreat,biological:body.hunger>body.thirst?body.hunger:body.thirst,dispositionalEffort:effort,cognitiveConflict:clamp(valueAction+belief),goalFrustration:goal<0n?-goal:0n,socialInsecurity:U-social};
  // Strongest biological channel is a simple reference aggregation policy.
  for(const k of bio)if(body[k]>signals.biological)signals.biological=body[k];
  const contributions=Object.fromEntries(stress.map(k=>[k,mul(signals[k],weights[k])]));
  const variationValue=variation(scope,"appraisal.stress",noise,occurrence);
  const sum=Object.values(contributions).reduce((a,b)=>a+b,0n),stressImpulse=clamp(sum+variationValue);
  // Separate valence and arousal from stress; neither is a diagnostic scale.
  const valenceImpulse=signed(goal/2n-appraisedThreat/2n-signals.cognitiveConflict/4n+ (social-HALF)/4n);
  const arousalImpulse=clamp(appraisedThreat/2n+signals.biological/4n+abs(goal)/4n);
  return {version:1,model:id,actor:scope.actor,occurrence,classification:"reference-model-appraisal",disposition:personality,perception:{threat,control,goalCongruence:goal,socialSafety:social},biological:body,conflict:{valueAction,beliefInconsistency:belief},traitGaps,signals,contributions,variation:variationValue,unclampedStress:sum+variationValue,impulses:{stress:stressImpulse,valence:valenceImpulse,arousal:arousalImpulse}};
 }
 return {definition:()=>structuredClone(definition),dispositions,appraise};
}
// Narrow typed operator for the common stress composition step, with explicit
// channels and configurable profile. Host registrations remain trusted.
function registerStressOperator(registry,profile=referencePsychologyProfile()){
 const compiled=compilePsychology(profile),definition=compiled.definition(),weights=Object.fromEntries(stress.map(k=>[k,BigInt(definition.stressWeights[k])]));
 registry.register({id:"psychology.stress-compose",version:1,kind:"operator",authority:"reference.psychology",inputs:Object.fromEntries(stress.map(k=>[k,"quantity"])),outputs:{stress:"quantity"},run:raw=>{
  const signals=vector(raw,stress,"stress signals");return {stress:clamp(stress.reduce((n,k)=>n+mul(signals[k],weights[k]),0n))};
 }});
}
export {referencePsychologyProfile,compilePsychology,registerStressOperator};
