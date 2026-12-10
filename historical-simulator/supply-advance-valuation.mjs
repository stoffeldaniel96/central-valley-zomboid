// A future physical return is evaluated as a conditional receipt, not
// present inventory. The recipient's appraisal includes the actual recipe
// and the promised return as a mandatory cost on successful manufacture.
import {compileSubjectiveValuation} from "./subjective-valuation.mjs";
import {productionUse} from "./production-valuation.mjs";
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const validLot=x=>x&&typeof x.unit==="string"&&x.unit.length&&typeof x.quantity==="bigint"&&x.quantity>0n;
const bps=x=>Number.isSafeInteger(x)&&x>=0&&x<=10000;
const copy=x=>structuredClone(x),anchors=xs=>[...new Set(xs)].sort(cmp);
const use=(id,delay,costs,outcomes,evidence,extra={})=>({id,delay,costs,outcomes,evidence,...extra});
function assessSupplyAdvance({definition,context,terms,role,returnDelay,returnBps,recipe=null,evidence=[]}){
 const x=terms?.exchange;
 if(x?.version!==1||!validLot(x.advance)||!validLot(x.return)||x.advance.unit===x.return.unit||!["advancer","producer"].includes(role)||typeof returnDelay!=="bigint"||returnDelay<=0n||returnDelay>=context?.horizon||!bps(returnBps)||!Array.isArray(evidence)||evidence.length>64||evidence.some(n=>!Number.isSafeInteger(n)||n<1)||!Array.isArray(context.uses)||context.uses.length>8||context.offer!==undefined||!Array.isArray(context.plans)||context.timeline?.externalActivities?.length)throw Error("Invalid supply advance appraisal");
 const model=compileSubjectiveValuation(definition);
 if(model.definition.temporal?.version!==2)throw Error("Supply advance needs temporal physical valuation");
 const source=anchors(evidence),proofEvidence=anchors([...(context.evidence??[]),...source]);
 const base={...copy(context),offer:{give:[],receive:[]}},retention=model.evaluate(base);
 let mandatory;
 if(role==="advancer"){
  mandatory=[use("supply-advance",0n,[x.advance],[{probabilityBps:10000,effects:{}}],source),
   use("supply-return",returnDelay,[],[...(returnBps?[{probabilityBps:returnBps,effects:{},receive:[x.return]}]:[]),...(returnBps<10000?[{probabilityBps:10000-returnBps,effects:{}}]:[])],source,{requires:[[{use:"supply-advance",outcomes:[0]}]]})];
 }else{
  if(!recipe||recipe.actor!==context.actor||!validLot(recipe.input)||!validLot(recipe.output)||recipe.input.unit!==x.advance.unit||recipe.input.quantity!==x.advance.quantity||recipe.output.unit!==x.return.unit||recipe.output.quantity<x.return.quantity||typeof recipe.delay!=="bigint"||recipe.delay<=0n||typeof recipe.duration!=="bigint"||recipe.duration<=0n||recipe.delay+recipe.duration>returnDelay||!bps(recipe.probabilityBps)||recipe.probabilityBps!==returnBps)throw Error("Invalid supply production forecast");
  const work=productionUse({id:"supply-work",delay:recipe.delay,duration:recipe.duration,costs:[recipe.input],receive:[recipe.output],probabilityBps:recipe.probabilityBps,evidence:source,exclusive:true});
  work.requires=[[{use:"supply-funding",outcomes:[0]}]];
  mandatory=[use("supply-funding",0n,[],[{probabilityBps:10000,effects:{},receive:[x.advance]}],source),work,use("supply-payment",returnDelay,[x.return],[{probabilityBps:10000,effects:{}}],source,{requires:[[{use:work.id,outcomes:[0]}]]})];
 }
 const ids=mandatory.map(u=>u.id);
 if(context.uses.some(u=>ids.includes(u.id)))throw Error("Supply advance use collision");
 // Producer's same recipe cannot also be counted as independent production.
 const uses=copy(context.uses).filter(u=>(role!=="producer"||u.id!=="future-work:"+recipe.id)&&(role!=="advancer"||u.id!=="exchange-"+x.return.unit+".0"));
 const available=new Set(uses.map(u=>u.id));
 const portfolios=[{id:"supply-only",uses:ids},...context.plans.filter(p=>p.uses.length+ids.length<=8&&p.uses.every(id=>available.has(id))).map((p,i)=>({id:"supply-plan."+i,uses:[...p.uses,...ids]}))];
 const snapshot={...base,evidence:proofEvidence,uses:[...uses,...mandatory],plans:portfolios},projection=model.evaluate(snapshot);
 const attempted=(o,id)=>o.actions.some(a=>a.id===id&&a.kind==="use"&&a.status==="attempted");
 const honest=p=>p.outcomes.every(o=>{
  if(role==="advancer")return attempted(o,"supply-advance")&&attempted(o,"supply-return");
  if(!attempted(o,"supply-funding")||!attempted(o,"supply-work"))return false;
  const completed=o.actions.some(a=>a.id==="supply-work"&&a.kind==="completion"&&a.outcome===0);
  return !completed||returnBps===0||attempted(o,"supply-payment");
 });
 const best=rows=>rows.filter(p=>p.status==="estimated"&&!p.constraintFailures.length).sort((a,b)=>a.score-b.score||cmp(a.id,b.id))[0]??null;
 const retain=best(retention.current.plans),pursue=best(projection.current.plans.filter(honest)),gain=retain&&pursue?retain.score-pursue.score:null;
 const complete=retention.current.complete&&projection.current.complete;
 return {version:1,role,returnDelay,returnBps,recipe:copy(recipe),evidence:source,terms:copy(terms),baseline:retention.snapshot,snapshot:projection.snapshot,retain:retain?{id:retain.id,score:retain.score}:null,pursue:pursue?{id:pursue.id,score:pursue.score}:null,gain,eligible:complete&&!!pursue&&(!retain||gain>model.definition.minimumGain+1e-12)};
}
const canonical=x=>typeof x==="bigint"?["bigint",String(x)]:Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort(cmp).map(k=>[k,canonical(x[k])])):x;
const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
function verifySupplyAdvance({definition,proof,actor,subject,at,before,terms,role,recipe=null}){
 if(proof?.version!==1||proof.role!==role||proof.baseline?.actor!==actor||proof.baseline.at!==at||!same(proof.baseline.subject,subject)||!same(proof.terms,terms)||proof.returnDelay!==terms.from-at)throw Error("Invalid supply advance proof attribution");
 if(role==="producer"){
  const p=proof.recipe;
  if(!recipe||p?.id!==recipe.id||p.actor!==actor||!same(p.input,recipe.input)||!same(p.output,recipe.output)||p.duration!==recipe.duration)throw Error("Supply advance production recipe mismatch");
 }else if(proof.recipe!==null)throw Error("Unexpected advancer production recipe");
 const {offer,...context}=proof.baseline;
 if(offer?.give?.length||offer?.receive?.length)throw Error("Invalid supply advance baseline");
 const actual=assessSupplyAdvance({definition,context,terms,role,returnDelay:proof.returnDelay,returnBps:proof.returnBps,recipe:proof.recipe,evidence:proof.evidence});
 const causes=anchors([...actual.snapshot.evidence,...actual.baseline.uses.flatMap(u=>u.evidence??[])]);
 if(!actual.eligible||!same(proof,actual)||causes.some(n=>!Number.isSafeInteger(n)||n<1||n>=before))throw Error("Supply advance valuation replay mismatch");
 return causes;
}
// A promise is a motivational consideration, not a property restriction.
// This explicitly configured force competes with consumption and other uses.
function assessSupplyReturn({definition,context,terms,commitmentWeight=1}){
 if(!Number.isFinite(commitmentWeight)||commitmentWeight<0||commitmentWeight>100||context.offer!==undefined||context.uses.length>8||!validLot(terms?.exchange?.return))throw Error("Invalid supply return appraisal");
 const force={id:"supply-promise",metric:"supply-promise",unit:"promise",channel:"commitment",lower:1,scale:1};
 if(definition.motivation.forces.some(f=>f.id===force.id)||Object.hasOwn(definition.motivation.tradeoff.channelWeights,"commitment")||Object.hasOwn(context.measurements,force.metric)||context.uses.some(u=>u.id==="deliver-return"))throw Error("Supply promise force collision");
 const policy={...copy(definition),motivation:{...copy(definition.motivation),forces:[...copy(definition.motivation.forces),force],activation:[...copy(definition.motivation.activation),{force:force.id,above:0}],tradeoff:{...copy(definition.motivation.tradeoff),channelWeights:{...definition.motivation.tradeoff.channelWeights,commitment:commitmentWeight}}}};
 const m=compileSubjectiveValuation(policy),delivery=use("deliver-return",0n,[terms.exchange.return],[{probabilityBps:10000,effects:{"supply-promise":{unit:"promise",delta:1}}}],[]),uses=[...copy(context.uses),delivery],plans=[...copy(context.plans),{id:"return-only",uses:[delivery.id]},...context.plans.filter(p=>p.uses.length<8).map((p,i)=>({id:"return-plan."+i,uses:[...p.uses,delivery.id]}))];
 // The current reference return menu uses a short horizon so enumeration
 // remains bounded. A caller must not silently truncate an oversized menu.
 if(plans.length>512)throw Error("Supply return portfolio budget exceeded");
 const snapshot={...copy(context),measurements:{...context.measurements,"supply-promise":{unit:"promise",value:0}},uses,plans,offer:{give:[],receive:[]}};
 const v=m.evaluate(snapshot),best=want=>v.current.plans.filter(p=>p.status==="estimated"&&!p.constraintFailures.length&&p.uses.includes(delivery.id)===want&&(!want||p.outcomes.every(o=>o.actions.some(a=>a.id===delivery.id&&a.kind==="use"&&a.status==="attempted")))).sort((a,b)=>a.score-b.score||cmp(a.id,b.id))[0]??null;
 const retain=best(false),deliver=best(true),gain=retain&&deliver?retain.score-deliver.score:null;
 return {version:1,definition:m.definition,snapshot:v.snapshot,retain:retain?{id:retain.id,score:retain.score}:null,deliver:deliver?{id:deliver.id,score:deliver.score}:null,gain,eligible:v.current.complete&&!!deliver&&(!retain||gain>m.definition.minimumGain+1e-12)};
}
export {assessSupplyAdvance,verifySupplyAdvance,assessSupplyReturn};
