import {projectOccurrence} from "./history-model.mjs";
const count=rs=>rs.reduce((n,r)=>n+r.end-r.start,0n);
const living=["susceptible","resistant","incubating","ill"];
const total=(c,keys)=>keys.reduce((n,k)=>n+(c[k]??0n),0n);
const empty=()=>({events:0,meals:0n,work:0n,attendance:0n,school:0n,shopping:0n,shoppingIntentions:0n,coordinatedParticipants:0n,coordinationBatches:0,contestedBatches:0,differentiatedBatches:0,differentiatedParticipants:0n,obligationsFulfilled:0n,obligationsMissed:0n,obligationsCancelled:0n,checkoutAttempts:0n,checkoutUnfulfilled:0n,acquisitionPurchased:0n,acquisitionDelivered:0n,acquisitionRestocked:0n,groceryPurchased:0n,groceryDelivered:0n,groceryRestocked:0n,leisure:0n,ordinaryEncounters:0n,interactions:0n,departures:0n,arrivals:0n,transitions:0n,stockEvents:0,conditions:0});
const merge=(a,b)=>{for(const k of Object.keys(a))a[k]+=b[k];return a};
const measure=(o,region)=>{
 const a=empty();a.events=1;
 if(o.kind==="activity"&&o.mechanism.id==="geo.meal")a.meals=o.roles.filter(r=>r.region===region).reduce((n,r)=>n+count(r.ranges),0n);
 if(o.kind==="resource-flow"){a.work=o.roles.filter(r=>r.region===region&&(r.key==="workers"||r.key.startsWith("support:"))).reduce((n,r)=>n+count(r.ranges),0n);if(o.effects.some(e=>e.kind==="resource"&&e.region===region))a.stockEvents++}
 if(o.kind==="activity"&&o.mechanism.kind==="activity"){
  const n=o.roles.filter(r=>r.region===region).reduce((n,r)=>n+count(r.ranges),0n),id=o.mechanism.id;
  if(id.endsWith(".attendance"))a.attendance=n;
  if(o.assessment&&id.startsWith("obligation.")){if(o.evidence.status==="fulfilled")a.obligationsFulfilled=n;else if(o.evidence.status==="missed")a.obligationsMissed=n;else if(o.evidence.status==="cancelled")a.obligationsCancelled=n;}
  if(id==="commerce.replenishment-intention")a.shoppingIntentions=n;
  if(o.evidence?.competition&&(id==="commerce.replenishment-intention"||id==="local.intention")){a.coordinatedParticipants=n;a.coordinationBatches=1;if(o.evidence.competition.alternatives.length)a.contestedBatches=1;if(o.evidence.competition.differentiation?.groups>1){a.differentiatedBatches=1;a.differentiatedParticipants=n}}
  if(id==="commerce.checkout-attempt")a.checkoutAttempts=n;
  if(id==="commerce.checkout-completed")a.shopping=n;
  if(id==="commerce.checkout-unfulfilled")a.checkoutUnfulfilled=n;
 }
 if(o.kind==="resource-flow"){
  const id=o.mechanism.id;
  if(id==="commerce.purchase")a.acquisitionPurchased=o.effects.filter(e=>e.kind==="resource"&&e.region===region&&e.id===(o.evidence?.resource??"food")).reduce((n,e)=>n+e.debit,0n);
  if(id==="commerce.delivery")a.acquisitionDelivered=o.effects.filter(e=>e.kind==="resource"&&e.region===region&&e.id===(o.evidence?.resource??"food")).reduce((n,e)=>n+e.credit,0n);
  if(id==="commerce.restock")a.acquisitionRestocked=o.effects.filter(e=>e.kind==="resource"&&e.region===region&&e.id===(o.evidence?.resource??"food")).reduce((n,e)=>n+e.credit,0n);
 }
 if((o.evidence?.resource??"food")==="food"){a.groceryPurchased=a.acquisitionPurchased;a.groceryDelivered=a.acquisitionDelivered;a.groceryRestocked=a.acquisitionRestocked}
 if(o.kind==="interaction"){a.interactions=o.roles.filter(r=>r.region===region).reduce((n,r)=>n+count(r.ranges),0n);if(o.observation){a.ordinaryEncounters=a.interactions;const visitors=o.roles.filter(r=>r.region===region&&r.key.startsWith("participant:visitor.")).reduce((n,r)=>n+count(r.ranges),0n);if(o.mechanism.id==="local.school.encounter")a.school=visitors;if(o.mechanism.id==="local.retail.encounter")a.shopping=visitors;if(o.mechanism.id==="local.recreation.encounter")a.leisure=visitors}}
 if(o.kind==="transfer")for(const e of o.effects.filter(e=>e.kind==="transfer")){if(e.from===region)a.departures+=count(e.ranges);if(e.to===region)a.arrivals+=count(e.ranges)}
 if(o.kind==="transition"||o.kind==="interaction")for(const e of o.effects.filter(e=>e.kind==="state"&&e.region===region))a.transitions+=count(e.ranges);
 if(o.kind==="condition")a.conditions++;
 return a;
};
class ActivityIndex{
 #data;#cursor=0;#buckets=new Map();
 constructor(data){this.#data=data}
 observe(w,window){
  // Append-only event projection, never enumerate citizens. Keep per-tick
  // regional buckets so changing the window does not reread the archive.
  while(this.#cursor<w.eventCount){const events=w.events(this.#cursor,256);for(const e of events){const o=projectOccurrence(e);let bucket=this.#buckets.get(o.at);if(!bucket){bucket=new Map();this.#buckets.set(o.at,bucket)}
    for(const region of new Set(o.anchors.map(a=>a.region))){let a=bucket.get(region);if(!a){a=empty();bucket.set(region,a)}merge(a,measure(o,region))}
   }this.#cursor+=events.length}
  const start=w.time>=BigInt(window-1)?w.time-BigInt(window-1):0n,stats=new Map();
  for(let t=start;t<=w.time;t++)for(const [id,v] of this.#buckets.get(t)??[]){if(!stats.has(id))stats.set(id,empty());merge(stats.get(id),v)}
  const rows=this.#data.regions.filter(r=>r.model).map(r=>{const s=w.summary(r.id),a=stats.get(r.id)??empty();return {id:r.id,parent:r.parent,kind:r.kind,name:r.name,baseline:r.population,present:s.total,living:total(s.counts,living),affected:total(s.counts,["incubating","ill","infected-corpse","reanimated"]),reanimated:s.counts.reanimated??0n,counts:s.counts,activity:a,operational:w.condition(r.id,"operational")?.value??null}});
  const routes=this.#data.connections.map(r=>{const lanes=[...(r.people?["travel.people."+r.id]:[]),...(r.horde?["travel.horde."+r.id]:[]),...(r.food?["cargo."+r.id]:[])];return {id:r.id,from:r.from,to:r.to,open:w.condition(r.from,"road."+r.id).value,people:lanes.reduce((n,id)=>n+w.summary(id).total,0n),reanimated:lanes.reduce((n,id)=>n+(w.summary(id).counts.reanimated??0n),0n),food:lanes.reduce((n,id)=>n+(w.resource(id,"food")?.amount??0n),0n),activity:lanes.reduce((a,id)=>merge(a,stats.get(id)??empty()),empty())}});
  const summary=rows.reduce((a,r)=>merge(a,r.activity),empty());
  const localTransit=rows.filter(r=>r.kind==="local-transit").reduce((n,r)=>n+r.present,0n),present=rows.reduce((n,r)=>n+r.present,0n)-localTransit,regionalTransit=routes.reduce((n,r)=>n+r.people,0n),transit=regionalTransit+localTransit;
  return {window,from:start,through:w.time,rows,routes,summary,present,transit,localTransit,regionalTransit,worldTotal:w.total,eventsIndexed:this.#cursor,coverage:{areas:rows.length,connectedAreas:new Set(routes.flatMap(r=>[r.from,r.to])).size,connections:routes.length}};
 }
}
export {ActivityIndex};
