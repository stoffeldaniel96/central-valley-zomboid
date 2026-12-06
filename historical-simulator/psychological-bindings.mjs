// Typed bridges to existing pure reference models. Configuration is pinned
// by the binding registry, and operators never commit world occurrences.
import {compilePsychology,referencePsychologyProfile} from "./psychology-reference.mjs";
import {compileRelationship,referenceRelationshipProfile} from "./relationship-reference.mjs";
import {interpersonalOpening,interpretExpression,referenceInterpersonalPolicy} from "./interpersonal-model.mjs";
import {normalizeSemanticFrame} from "./subjective-model.mjs";
const traits=["openness","conscientiousness","extraversion","agreeableness","neuroticism"];
const biological=["hunger","thirst","pain","fatigue","aversion"];
const dimensions=["familiarity","affection","trust","respect","resentment","fear","obligation"];
const axes=["warmth","reliability","competence","harm","threat","benefit"];
const signals=["threat","biological","dispositionalEffort","cognitiveConflict","goalFrustration","socialInsecurity"];
const types=(keys,type="quantity",prefix="")=>Object.fromEntries(keys.map(k=>[prefix+k,type]));
const pick=(raw,keys,prefix="")=>Object.fromEntries(keys.map(k=>[k,raw[prefix+k]]));
const rename=(raw,prefix)=>Object.fromEntries(Object.entries(raw).map(([k,v])=>[prefix+k,v]));
const identity={seed:"text",world:"text",actor:"quantity"};
const scope=x=>pick(x,["seed","world","actor"]);
function registerPsychologicalBindings(registry,{psychology=referencePsychologyProfile(),relationship=referenceRelationshipProfile()}={}){
 const psych=compilePsychology(psychology),rel=compileRelationship(relationship),p=psych.definition(),r=rel.definition();
 const add=(id,authority,configuration,inputs,outputs,run)=>registry.register({id,version:1,kind:"operator",authority,configuration,inputs,outputs,run});
 add("psychology.dispositions",p.id,p,identity,types(traits),x=>psych.dispositions(scope(x)));
 // A bit mask represents which explicit trait demands exist; zero means
 // no behavior demand. The mask is not an inferred intention or conflict.
 add("psychology.appraise",p.id,p,{...identity,occurrence:"text",...types(traits),...types(biological),threat:"quantity",control:"quantity",goalCongruence:"integer",socialSafety:"quantity",valueAction:"quantity",beliefInconsistency:"quantity",demandMask:"quantity",intensity:"quantity",...types(traits,"quantity","demand_")},{stress:"quantity",valence:"integer",arousal:"quantity",variation:"integer",unclampedStress:"integer",...types(signals,"quantity","signal_"),...types(signals,"quantity","contribution_")},x=>{
  if(typeof x.demandMask!=="bigint"||x.demandMask<0n||x.demandMask>31n||typeof x.intensity!=="bigint"||x.intensity<0n||x.intensity>1000000n||traits.some(k=>typeof x["demand_"+k]!=="bigint"||x["demand_"+k]<0n||x["demand_"+k]>1000000n))throw Error("Invalid typed behavior demand");
  const demands=Object.fromEntries(traits.filter((_,i)=>(x.demandMask&(1n<<BigInt(i)))!==0n).map(k=>[k,x["demand_"+k]]));
  const a=psych.appraise({scope:scope(x),occurrence:x.occurrence,disposition:pick(x,traits),perception:pick(x,["threat","control","goalCongruence","socialSafety"]),biological:pick(x,biological),conflict:pick(x,["valueAction","beliefInconsistency"]),behavior:x.demandMask===0n?null:{demands,intensity:x.intensity}});
  return {...a.impulses,variation:a.variation,unclampedStress:a.unclampedStress,...rename(a.signals,"signal_"),...rename(a.contributions,"contribution_")};
 });
 const dimTypes=prefix=>Object.fromEntries(dimensions.map(k=>[prefix+k,["affection","trust","respect"].includes(k)?"integer":"quantity"]));
 const axisTypes=Object.fromEntries(axes.map(k=>[k,["warmth","reliability","competence"].includes(k)?"integer":"quantity"]));
 add("psychology.relationship-update",r.id,r,{...dimTypes("before_"),...types(traits),...axisTypes,intensity:"quantity"},{...dimTypes("after_"),...types(dimensions,"integer","signal_")},x=>{
  const a=rel.evaluate(pick(x,dimensions,"before_"),{intensity:x.intensity,disposition:pick(x,traits),interpretation:pick(x,axes)});
  return {...rename(a.after,"after_"),...rename(a.signals,"signal_")};
 });
 const policy=referenceInterpersonalPolicy();
 add("psychology.interpersonal-pressure",policy.id,policy,{trust:"integer"},{trustOffset:"quantity",affiliation:"quantity",protection:"quantity"},x=>interpersonalOpening(x.trust).quantities);
 add("psychology.interpret-expression",policy.id,policy,{intention:"id",trust:"integer",aware:"boolean",intensity:"quantity",...types(traits)},{received:"boolean",meaning:"id",...axisTypes},x=>{
  const a=interpretExpression({intention:x.intention,trust:x.trust,aware:x.aware,intensity:x.intensity,disposition:pick(x,traits)});
  // Placeholder output fields are never a modeled interpretation when
  // received=false. The consumer must guard admission on received.
  return a?{received:true,meaning:a.meaning,...a.appraisal.interpretation}:{received:false,meaning:"unreceived",...Object.fromEntries(axes.map(k=>[k,0n]))};
 });
 const frame=(x,prefix)=>{const v=pick(x,["meaning","other","hasOther","stance"],prefix);if(typeof v.hasOther!=="boolean"||typeof v.other!=="bigint"||v.other<0n||!v.hasOther&&v.other!==0n)throw Error("Invalid typed semantic referent");return normalizeSemanticFrame({meaning:v.meaning,other:v.hasOther?v.other:null,stance:v.stance})};
 const frameTypes=prefix=>({[prefix+"meaning"]:"id",[prefix+"other"]:"quantity",[prefix+"hasOther"]:"boolean",[prefix+"stance"]:"id"});
 add("semantic.same-frame","reference.subjective-model",{version:1},{...frameTypes("a_"),...frameTypes("b_")},{same:"boolean"},x=>{const a=frame(x,"a_"),b=frame(x,"b_");return {same:a.meaning===b.meaning&&a.other===b.other&&a.stance===b.stance}});
}
export {registerPsychologicalBindings};
