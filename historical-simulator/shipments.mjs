function integer(v,min=0n){if(typeof v==="number"&&!Number.isSafeInteger(v)||!["number","bigint","string"].includes(typeof v)||typeof v==="string"&&!/^\d+$/.test(v))throw Error("Invalid shipment quantity");const n=BigInt(v);if(n<min)throw Error("Invalid shipment quantity");return n}
const min=(...xs)=>xs.reduce((a,b)=>a<b?a:b);
// A lane owns stock, not a second copy of a shipment manifest. Each route
// has one outstanding consignment; actual world stock is authoritative.
class DelayedResourceRoutes{
  #world;#routes=new Map();#lanes=new Set();#installed=false;
  constructor({world}){this.#world=world}
  add(def){
    if(this.#installed||typeof def.id!=="string"||!def.id||this.#routes.has(def.id)||new Set([def.from,def.to,def.lane]).size!==3||this.#lanes.has(def.lane))throw Error("Invalid or duplicate shipment route");
    const w=this.#world;
    for(const r of [def.from,def.to,def.lane]){
      const s=w.resource(r,def.resource);
      if(!s||s.unit!==def.unit||w.summary(r).children.length)throw Error("Invalid shipment stock");
    }
    if(w.summary(def.lane).kind!=="cargo-transit"||[def.from,def.to].some(x=>w.summary(x).kind==="cargo-transit"))throw Error("Shipment lane must be dedicated cargo transit");
    const conditions=raw=>{
      if(!Array.isArray(raw))throw Error("Invalid shipment conditions");
      return raw.map(c=>{if(typeof c.value!=="boolean"||!w.condition(c.region,c.id))throw Error("Unknown shipment condition");return {region:c.region,id:c.id,value:c.value}});
    };
    const r={id:def.id,from:def.from,to:def.to,lane:def.lane,resource:def.resource,unit:def.unit,
      capacity:integer(def.capacity,1n),target:integer(def.target),sourceFloor:integer(def.sourceFloor??0),travelTicks:integer(def.travelTicks,1n),
      period:integer(def.period??1,1n),first:integer(def.first??1),dispatch:conditions(def.dispatch??[]),arrival:conditions(def.arrival??[])};
    this.#routes.set(r.id,r);this.#lanes.add(r.lane);
  }
  install(scheduler,{id="shipments",resume=false}={}){
    if(this.#installed||scheduler.world!==this.#world)throw Error("Invalid shipment installation");
    const w=this.#world,dispatchId=id+".dispatch",arrivalId=id+".arrival";
    if(!resume)for(const r of this.#routes.values())if(r.first<w.time||w.resource(r.lane,r.resource).amount!==0n)throw Error("Invalid initial shipment lane");
    const open=checks=>checks.every(c=>w.condition(c.region,c.id).value===c.value);
    const stock=(r,region)=>w.resource(region,r.resource).amount;
    const line=(r,region,amount)=>({region,id:r.resource,unit:r.unit,amount});
    const transfer=(r,from,to,n,phase,requirements,evidence,causes=[])=>w.commitResourceFlow({expectedRevision:w.revision,flowId:r.id+"."+phase,kind:"transport",inputs:[line(r,from,n)],outputs:[line(r,to,n)],requirements,causes,reason:"Resolved shipment "+phase,evidence:{route:r.id,phase,origin:r.from,destination:r.to,lane:r.lane,...evidence}});
    const scheduleArrival=(schedule,r,p,at)=>schedule(arrivalId,{key:r.id,at,priority:-1200,payload:p});
    scheduler.register({id:dispatchId,execute:({activation,time,schedule})=>{
      const r=this.#routes.get(activation.payload);if(!r)throw Error("Unknown shipment route");
      if(stock(r,r.lane)===0n&&open(r.dispatch)){
        const source=stock(r,r.from),target=stock(r,r.to),n=min(r.capacity,source>r.sourceFloor?source-r.sourceFloor:0n,r.target>target?r.target-target:0n);
        if(n){
          const due=time+r.travelTicks,e=transfer(r,r.from,r.lane,n,"dispatch",r.dispatch,{departedAt:time,earliestArrival:due,amount:n});
          scheduleArrival(schedule,r,{route:r.id,dispatchEvent:e.id,departedAt:time,earliestArrival:due,amount:n},due);
        }
      }
      schedule(dispatchId,{key:r.id,at:time+r.period,priority:-30,payload:r.id});
    }});
    scheduler.register({id:arrivalId,execute:({activation,time,schedule})=>{
      const p=activation.payload,r=this.#routes.get(p.route),e=w.events(p.dispatchEvent-1,1)[0];
      if(!r||!e||e.kind!=="resource-flow"||e.flowId!==r.id+".dispatch"||e.evidence?.lane!==r.lane||e.at!==p.departedAt||p.earliestArrival!==p.departedAt+r.travelTicks||time<p.earliestArrival||e.evidence.amount!==p.amount||p.amount<=0n||stock(r,r.lane)!==p.amount||w.resourceLastEvent(r.lane,r.resource)!==e.id)throw Error("Shipment manifest does not match committed cargo");
      // Arrival may wait on access or destination headroom. No cargo is
      // clipped, duplicated or destroyed merely because a destination fills.
      if(!open(r.arrival)||stock(r,r.to)+p.amount>r.target){scheduleArrival(schedule,r,p,time+1n);return}
      transfer(r,r.lane,r.to,p.amount,"arrival",r.arrival,{departedAt:p.departedAt,earliestArrival:p.earliestArrival,arrivedAt:time,amount:p.amount},[p.dispatchEvent]);
    }});
    if(!resume)for(const r of this.#routes.values()){
      scheduler.schedule(dispatchId,{key:r.id,at:r.first,priority:-30,payload:r.id});
    }
    this.#installed=true;
  }
}
export { DelayedResourceRoutes };
