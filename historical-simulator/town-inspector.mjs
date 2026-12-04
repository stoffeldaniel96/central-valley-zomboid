// H6I-E2: bounded independent town inspector; no synthetic geographic coordinates.
import {createTown,townSummary} from "./heterogeneous-town.mjs";
import {inspectCitizenHistory,inspectDecisionExplanation} from "./citizen-inspection.mjs";
import {projectOccurrence} from "./history-model.mjs";
const int=(v,k,min,max)=>{if(typeof v==="string"&&/^\d+$/.test(v))v=Number(v);if(!Number.isSafeInteger(v)||v<min||v>max)throw Error("Invalid "+k);return v};
// Count each committed consumption plan once, including shortfall-only plans.
function foodEvidence(p){
 const rows=new Map(p.layout.residences.map(h=>[h.id,{id:h.id,demand:0n,consumed:0n,shortfall:0n,assessments:0}]));
 for(const e of p.world.events()){if(e.interactionId!=="household.consumption.v1"&&e.activityId!=="household.provisioning-shortfall.v1")continue;const x=e.evidence;if(x.sequence!==0)continue;const row=rows.get(x.binding.id);if(!row||!x.plan.complete)throw Error("Invalid town consumption evidence");for(const k of ["demand","consumed","shortfall"])row[k]+=x.plan[k];row.assessments++}
 const households=[...rows.values()],total={demand:0n,consumed:0n,shortfall:0n,assessments:0};for(const h of households)for(const k of Object.keys(total))total[k]+=h[k];
 return {...total,households,classification:"recorded present-member requirements, not calibrated nutrition"};
}
const settled=p=>{const n=p.scheduler.next();return !n||n.at>p.world.time};
class TownInspector{
 #p;#generation=0;#cached=null;
 constructor(q={}){this.reset(q)}
 #token(){const w=this.#p.world;return {generation:this.#generation,branch:"town-inspector",time:w.time,revision:w.revision}}
 #pin(q){const t=this.#token();for(const k of ["generation","revision"])if(q[k]!==undefined&&int(q[k],k,0,Number.MAX_SAFE_INTEGER)!==t[k])throw Error("Stale town observation")}
 #read(q){this.#pin(q);if(!settled(this.#p))throw Error("Unsettled town boundary");return this.#p}
 #summary(){const r=this.#p.world.revision;if(this.#cached?.revision!==r)this.#cached={revision:r,value:{...townSummary(this.#p),food:foodEvidence(this.#p)}};return structuredClone(this.#cached.value)}
 reset({households=8,days=7}={}){const controls={households:int(households,"households",2,128),days:int(days,"days",4,28),connected:true,freight:true,financial:true};const p=createTown({controls,branch:"town-inspector"});this.#p=p;this.#generation++;this.#cached=null;return this.status()}
 status(){const p=this.#p,ready=settled(p);return {...this.#token(),settled:ready,horizon:p.layout.duration,controls:p.layout.controls,events:p.world.eventCount,corridorOpen:p.world.condition("crossing","open").value,source:"Synthetic connected financial/freight town; not calibrated geography or prices",...(ready?{summary:this.#summary()}:{} )}}
 advance({target,budget=2048,...q}={}){this.#pin(q);const p=this.#p,t=int(target,"target",Number(p.world.time),Number(p.layout.duration)),b=int(budget,"budget",1,100000);const result=p.scheduler.advance(BigInt(t),{budget:b});return {...this.status(),advance:result}}
 corridor({open,...q}={}){const p=this.#read(q);if(typeof open!=="boolean")throw Error("Invalid corridor state");if(p.world.condition("crossing","open").value!==open)p.world.setCondition({region:"crossing",id:"open",value:open,reason:open?"Inspector corridor reopening":"Inspector corridor closure"});return this.status()}
 household({id,...q}={}){const p=this.#read(q),h=p.layout.residences.find(h=>h.id===id);if(!h)throw Error("Unknown town household");const summary=this.#summary(),economic=summary.households.find(x=>x.id===id);return {...this.#token(),household:p.households.household(h.home,h.index),economic,food:summary.food.households.find(x=>x.id===id)}}
 citizenHistory(q={}){const p=this.#read(q);return inspectCitizenHistory(p.citizenHistory,this.#token(),q)}
 decisionExplanation(q={}){const p=this.#read(q);return inspectDecisionExplanation(p.citizenHistory,this.#token(),q)}
 occurrence({eventId,...q}={}){const p=this.#read(q),id=int(eventId,"event",1,p.world.eventCount);return {...this.#token(),occurrence:projectOccurrence(p.world.events(id-1,1)[0])}}
}
export {TownInspector};
