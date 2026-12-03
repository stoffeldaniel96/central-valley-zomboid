// H6I-E2: bounded independent town inspector; no synthetic geographic coordinates.
import {createTown,townSummary} from "./heterogeneous-town.mjs";
import {inspectCitizenHistory} from "./citizen-inspection.mjs";
import {projectOccurrence} from "./history-model.mjs";
const int=(v,k,min,max)=>{if(typeof v==="string"&&/^\d+$/.test(v))v=Number(v);if(!Number.isSafeInteger(v)||v<min||v>max)throw Error("Invalid "+k);return v};
const settled=p=>{const n=p.scheduler.next();return !n||n.at>p.world.time};
class TownInspector{
 #p;#generation=0;#cached=null;
 constructor(q={}){this.reset(q)}
 #token(){const w=this.#p.world;return {generation:this.#generation,branch:"town-inspector",time:w.time,revision:w.revision}}
 #pin(q){const t=this.#token();for(const k of ["generation","revision"])if(q[k]!==undefined&&int(q[k],k,0,Number.MAX_SAFE_INTEGER)!==t[k])throw Error("Stale town observation")}
 #read(q){this.#pin(q);if(!settled(this.#p))throw Error("Unsettled town boundary");return this.#p}
 #summary(){const r=this.#p.world.revision;if(this.#cached?.revision!==r)this.#cached={revision:r,value:townSummary(this.#p)};return structuredClone(this.#cached.value)}
 reset({households=8,days=7}={}){const controls={households:int(households,"households",2,128),days:int(days,"days",4,28),connected:true,freight:true,financial:true};const p=createTown({controls,branch:"town-inspector"});this.#p=p;this.#generation++;this.#cached=null;return this.status()}
 status(){const p=this.#p,ready=settled(p);return {...this.#token(),settled:ready,horizon:p.layout.duration,controls:p.layout.controls,events:p.world.eventCount,corridorOpen:p.world.condition("crossing","open").value,source:"Synthetic connected financial/freight town; not calibrated geography or prices",...(ready?{summary:this.#summary()}:{} )}}
 advance({target,budget=2048,...q}={}){this.#pin(q);const p=this.#p,t=int(target,"target",Number(p.world.time),Number(p.layout.duration)),b=int(budget,"budget",1,100000);const result=p.scheduler.advance(BigInt(t),{budget:b});return {...this.status(),advance:result}}
 corridor({open,...q}={}){const p=this.#read(q);if(typeof open!=="boolean")throw Error("Invalid corridor state");if(p.world.condition("crossing","open").value!==open)p.world.setCondition({region:"crossing",id:"open",value:open,reason:open?"Inspector corridor reopening":"Inspector corridor closure"});return this.status()}
 household({id,...q}={}){const p=this.#read(q),h=p.layout.residences.find(h=>h.id===id);if(!h)throw Error("Unknown town household");const summary=this.#summary(),economic=summary.households.find(x=>x.id===id);return {...this.#token(),household:p.households.household(h.home,h.index),economic}}
 citizenHistory(q={}){const p=this.#read(q);return inspectCitizenHistory(p.citizenHistory,this.#token(),q)}
 occurrence({eventId,...q}={}){const p=this.#read(q),id=int(eventId,"event",1,p.world.eventCount);return {...this.#token(),occurrence:projectOccurrence(p.world.events(id-1,1)[0])}}
}
export {TownInspector};
