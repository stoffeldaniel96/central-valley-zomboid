// Bounded household resource consumption. No money, stock creation, inferred
// dwelling, or consumption of goods which have not arrived.
import {normalizeRequirements} from "./provisioning-target.mjs";
import {emptyObservedNeed,advanceObservedNeed} from "./observed-need.mjs";
import {createBindingRegistry,compileBoundSchedule} from "./model-bindings.mjs";
const consumeId="household.consumption.v1",shortfallId="household.provisioning-shortfall.v1";
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid consumption contract")};
const token=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x;
const exact=x=>{if(typeof x==="bigint")return x;if(typeof x==="string"&&/^(0|[1-9][0-9]*)$/.test(x))return BigInt(x);if(Number.isSafeInteger(x))return BigInt(x);throw Error("Invalid consumption quantity")};
const cmp=(a,b)=>a<b?-1:a>b?1:0,min=(a,b)=>a<b?a:b;
const key=(...x)=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
const equal=(a,b)=>key(a)===key(b);
const links=xs=>[...new Set(xs.filter(Number.isSafeInteger))].sort((a,b)=>a-b);
const range=id=>({start:id,end:id+1n});
function normalizeConsumption(raw){
 plain(raw,["id","household","delivery","requirements","firstAt"]);
 plain(raw.household,["home","index"]);plain(raw.delivery,["region","stock"]);
 const index=exact(raw.household.index),firstAt=exact(raw.firstAt),requirements=normalizeRequirements(raw.requirements);
 if(!token(raw.id)||!token(raw.household.home)||index<0n||!token(raw.delivery.region)||!token(raw.delivery.stock)||firstAt<requirements.periodTicks)throw Error("Invalid household consumption binding");
 return {id:raw.id,household:{home:raw.household.home,index},delivery:{region:raw.delivery.region,stock:raw.delivery.stock},requirements,firstAt};
}
function allocateConsumption(binding,members,stock){
 if(!Array.isArray(members)||members.length>100||!stock||stock.region!==binding.delivery.region||stock.id!==binding.delivery.stock||stock.unit!==binding.requirements.unit||typeof stock.amount!=="bigint"||stock.amount<0n)throw Error("Invalid consumption stock or roster");
 const seen=new Set(),rates=new Map(binding.requirements.rates.map(r=>[key(r.age,r.state),r.perPeriod]));
 const rows=members.map(m=>{
  plain(m,["ordinal","age","state","region"]);const ordinal=exact(m.ordinal);
  if(ordinal<0n||seen.has(ordinal)||!["adult","minor"].includes(m.age)||!token(m.state)||!token(m.region))throw Error("Invalid consumption member");
  seen.add(ordinal);const present=m.region===binding.delivery.region;
  return {ordinal,age:m.age,state:m.state,region:m.region,present,required:present?rates.get(key(m.age,m.state))??null:0n,allocated:0n};
 }).sort((a,b)=>cmp(a.ordinal,b.ordinal));
 const unresolved=rows.filter(m=>m.required===null).map(m=>m.ordinal),knownDemand=rows.reduce((n,m)=>n+(m.required??0n),0n);
 if(unresolved.length)return {rows,unresolved,demand:null,knownDemand,consumed:0n,shortfall:null,complete:false};
 const consumed=min(knownDemand,stock.amount);
 if(knownDemand>0n){
  const remainders=rows.filter(m=>m.required>0n).map(m=>{
   const scaled=consumed*m.required;m.allocated=scaled/knownDemand;
   return {m,remainder:scaled%knownDemand};
  }).sort((a,b)=>cmp(b.remainder,a.remainder)||cmp(a.m.ordinal,b.m.ordinal));
  let remaining=consumed-rows.reduce((n,m)=>n+m.allocated,0n);
  for(const {m} of remainders){if(!remaining)break;m.allocated++;remaining--}
  if(remaining!==0n)throw Error("Consumption allocation mismatch");
 }
 return {rows,unresolved,demand:knownDemand,knownDemand,consumed,shortfall:knownDemand-consumed,complete:true};
}
function membersOnly(rows){return rows.map(({ordinal,age,state,region})=>({ordinal,age,state,region}))}
function descriptors(plan){
 const out=[];
 if(plan.consumed>0n)out.push({kind:"consume",rows:plan.rows.filter(m=>m.allocated>0n)});
 const groups=new Map();
 for(const m of plan.rows)if(m.required!==null&&m.required>m.allocated){const rows=groups.get(m.state)??[];rows.push(m);groups.set(m.state,rows)}
 for(const [state,rows] of [...groups].sort(([a],[b])=>cmp(a,b)))out.push({kind:"shortfall",state,rows});
 return out;
}
function idsOf(ranges){const ids=[];for(const r of ranges??[]){if(typeof r.start!=="bigint"||typeof r.end!=="bigint"||r.end<=r.start||r.end-r.start>100n||ids.length+Number(r.end-r.start)>100)throw Error("Invalid consumption participants");for(let id=r.start;id<r.end;id++)ids.push(id)}return ids.sort(cmp)}
class HouseholdConsumption{
 #world;#households;#bindings=new Map();#last=new Map();#cursor=0;#trackNeeds;#needs=new Map();
 constructor({world,households,bindings,trackNeeds=false}){
  if(!world||!households||!Array.isArray(bindings)||!bindings.length||bindings.length>4096)throw Error("Invalid bounded consumption configuration");
  if(typeof trackNeeds!=="boolean")throw Error("Invalid observed need tracking");
  this.#trackNeeds=trackNeeds;this.#world=world;this.#households=households;const stocks=new Set(),householdUnits=new Set();
  for(const raw of bindings){const b=normalizeConsumption(raw),s=key(b.delivery.region,b.delivery.stock),h=key(b.household.home,b.household.index,b.requirements.unit);
   if(this.#bindings.has(b.id)||stocks.has(s)||householdUnits.has(h))throw Error("Duplicate household consumption binding");
   stocks.add(s);householdUnits.add(h);this.#bindings.set(b.id,b);
  }
 }
 configuration(){return structuredClone([...this.#bindings.values()].sort((a,b)=>cmp(a.id,b.id)))}
 #binding(id){const b=this.#bindings.get(id);if(!b)throw Error("Unknown household consumption binding");return b}
 #period(b,at){if(at<b.firstAt||(at-b.firstAt)%b.requirements.periodTicks!==0n)throw Error("Consumption requires configured period boundary");return (at-b.firstAt)/b.requirements.periodTicks}
 #membershipCause(b,id,before){
  if(id===null)return;
  if(!Number.isSafeInteger(id)||id<1||id>=before)throw Error("Invalid consumption membership predecessor");
  const e=this.#world.events(id-1,1)[0],p=e?.evidence,matches=x=>x?.home===b.household.home&&x.index===b.household.index;
  if(!(e?.activityId==="household.membership.v1"||e?.interactionId==="household.membership.v1")||!(matches(p?.from)||matches(p?.to)))throw Error("Invalid consumption membership predecessor");
 }
 #sync(){
  const w=this.#world,{events,next}=w.mechanismEvents(this.#cursor,[consumeId,shortfallId]),staged=new Map(this.#last),observed=[];
  for(let i=0;i<events.length;){
   const e=events[i],p=e.evidence,b=this.#binding(p?.binding?.id);
   if(p?.version!==1||!equal(p.binding,b)||p.firstEvent!==e.id||p.sequence!==0||p.at!==e.at||p.period!==this.#period(b,e.at))throw Error("Invalid consumption journal boundary");
   const prior=staged.get(b.id);
   if(prior&&p.period<=prior.period)throw Error("Duplicate household consumption period");
   this.#membershipCause(b,p.membershipEvent,e.id);
   const stock=w.resourceBefore(b.delivery.region,b.delivery.stock,e.id),plan=allocateConsumption(b,membersOnly(p.plan.rows),stock),steps=descriptors(plan);
   if(!plan.complete||!steps.length||!equal(p.stock,stock)||!equal(p.plan,plan)||p.steps!==steps.length)throw Error("Consumption plan replay mismatch");
   const common={version:1,binding:b,at:e.at,period:p.period,firstEvent:e.id,steps:steps.length,membershipEvent:p.membershipEvent,stock,plan};
   for(let j=0;j<steps.length;j++){
    const x=events[i+j],d=steps[j],evidence={...common,sequence:j};
    if(!x||x.id!==e.id+j||x.at!==e.at||x.region!==b.delivery.region||!equal(x.evidence,evidence))throw Error("Incomplete or inconsistent consumption batch");
    const required=links([stock.lastEvent,p.membershipEvent,prior?.event,j?x.id-1:null]);
    if(required.some(id=>!x.causes.includes(id)))throw Error("Missing consumption causal predecessor");
    if(d.kind==="consume"){
     const roles=x.participants??[],s=x.resources?.[0];
     if(x.kind!=="interaction"||x.interactionId!==consumeId||x.observation||x.batches!==1n||roles.length!==d.rows.length||x.effects.length||x.created.length||x.resources.length!==1||!s||s.region!==stock.region||s.id!==stock.id||s.unit!==stock.unit||s.before!==stock.amount||s.debit!==plan.consumed||(s.credit??0n)!==0n||s.after!==stock.amount-plan.consumed)throw Error("Consumption debit replay mismatch");
     for(let k=0;k<roles.length;k++){const role=roles[k],m=d.rows[k];if(role.id!=="consumer."+k||role.template!=="human"||role.state!==m.state||role.count!==1n||!equal(idsOf(role.ranges),[m.ordinal]))throw Error("Consumption participant replay mismatch")}
    }else if(x.kind!=="activity"||x.activityId!==shortfallId||x.assessment!==true||x.template!=="human"||x.state!==d.state||x.count!==BigInt(d.rows.length)||!equal(idsOf(x.ranges),d.rows.map(m=>m.ordinal)))throw Error("Shortfall assessment replay mismatch");
   }
   const last=e.id+steps.length-1;
   if(this.#trackNeeds)for(const m of plan.rows)if(m.present&&m.required>0n)observed.push({actor:m.ordinal,event:last,at:e.at,required:m.required,allocated:m.allocated});
   staged.set(b.id,{period:p.period,event:last});i+=steps.length;
  }
  // Stage derived records only after complete batch verification. No
  // consumption outcome is applied a second time or inferred for absentees.
  const suffix=new Map();
  for(const {actor,...sample} of observed){
   const rows=suffix.get(actor)??[],prior=rows.at(-1)??this.#needs.get(actor)?.at(-1);
   rows.push(advanceObservedNeed(prior,sample));suffix.set(actor,rows);
  }
  for(const [actor,rows] of suffix){let history=this.#needs.get(actor);if(!history){history=[];this.#needs.set(actor,history)}for(const row of rows)history.push(row);}
  this.#last=staged;this.#cursor=next;
 }
 needState(actor,{before=this.#world.eventCount+1}={}){
  if(!this.#trackNeeds||typeof actor!=="bigint"||actor<0n||actor>=this.#world.total||!Number.isSafeInteger(before)||before<1||before>this.#world.eventCount+1)throw Error("Invalid observed need query");
  this.#sync();const rows=this.#needs.get(actor)??[];let lo=0,hi=rows.length;
  while(lo<hi){const mid=lo+Math.floor((hi-lo)/2);if(rows[mid].event<before)lo=mid+1;else hi=mid;}
  return lo?structuredClone(rows[lo-1]):emptyObservedNeed();
 }
 verify(){this.#sync();return {bindings:this.#bindings.size,recordedBindings:this.#last.size,last:[...this.#last].map(([id,v])=>({id,...v}))}}
 preview(id,{expectedRevision}={}){
  const w=this.#world;if(expectedRevision!==w.revision)throw Error("Stale consumption observation");
  this.#sync();const b=this.#binding(id),period=this.#period(b,w.time),prior=this.#last.get(id);
  if(prior&&period<=prior.period)throw Error("Duplicate household consumption period");
  const hh=this.#households.household(b.household.home,b.household.index);
  if(hh.kind!=="household"||hh.members.some(m=>m.template!=="human"))throw Error("Invalid consumption household");
  const membershipEvent=hh.lastMembershipEvent??null;this.#membershipCause(b,membershipEvent,w.eventCount+1);
  const stock=w.resourceBefore(b.delivery.region,b.delivery.stock),plan=allocateConsumption(b,membersOnly(hh.members),stock);
  return structuredClone({revision:w.revision,binding:b,at:w.time,period,membershipEvent,stock,plan});
 }
 consume(id,{expectedRevision}={}){
  const w=this.#world,{revision,binding:b,at,period,membershipEvent,stock,plan}=this.preview(id,{expectedRevision});
  if(!plan.complete||plan.demand===0n)return {period,plan,events:[]};
  const steps=descriptors(plan),firstEvent=w.eventCount+1,prior=this.#last.get(id),common={version:1,binding:b,at,period,firstEvent,steps:steps.length,membershipEvent,stock,plan},events=[];
  for(let j=0;j<steps.length;j++){
   const d=steps[j],evidence={...common,sequence:j},causes=links([stock.lastEvent,membershipEvent,prior?.event,events.at(-1)]),base={expectedRevision:j?w.revision:revision,region:b.delivery.region,causes,evidence};
   const event=d.kind==="consume"?w.commitInteraction({...base,interactionId:consumeId,batches:1n,roles:d.rows.map((m,k)=>({id:"consumer."+k,template:"human",state:m.state,count:1n,ranges:[range(m.ordinal)]})),costs:[{region:stock.region,id:stock.id,unit:stock.unit,amount:plan.consumed}],reason:"Present household members consume allocated resource"}):w.recordAssessment({...base,activityId:shortfallId,template:"human",state:d.state,ranges:d.rows.map(m=>range(m.ordinal)),reason:"Unmet modeled household resource requirement at period boundary"});
   events.push(event.id);
  }
  this.#sync();return {period,plan,events};
 }
}
// Rebind with seed:false before restoring a scheduler checkpoint.
function installHouseholdConsumption(scheduler,provider,{rule="household.consume",priority=0,seed=true,execution="legacy"}={}){
 if(!token(rule)||!Number.isSafeInteger(priority)||typeof seed!=="boolean"||!["legacy","compiled"].includes(execution))throw Error("Invalid consumption activation configuration");
 const config=provider.configuration(),bindings=new Map(config.map(b=>[b.id,b]));
 if(seed&&config.some(b=>b.firstAt<scheduler.time))throw Error("Cannot seed consumption in the past");
 provider.verify();
 if(execution==="compiled"){
  const registry=createBindingRegistry(),binding={id:"household.consume",version:1};
  registry.register({...binding,kind:"effect",authority:"HouseholdConsumption",inputs:{household:"id"},run:({household},{expectedRevision})=>provider.consume(household,{expectedRevision})});registry.seal();
  compileBoundSchedule({version:1,id:rule,inputs:{household:"id"},operators:[],effect:{binding,args:{household:"household"}},configuration:config,tasks:config.map(b=>({key:b.id,firstAt:b.firstAt,every:b.requirements.periodTicks,priority,inputs:{household:b.id}}))},registry).install(scheduler,{seed});
  return rule;
 }
 scheduler.register({id:rule,execute:({world,time,activation,schedule})=>{
  const b=bindings.get(activation.key);
  if(!b||activation.at!==time||!equal(activation.payload,b))throw Error("Invalid household consumption activation");
  provider.consume(b.id,{expectedRevision:world.revision});
  schedule(rule,{key:b.id,at:time+b.requirements.periodTicks,priority,payload:b});
 }});
 if(seed)for(const b of config)scheduler.schedule(rule,{key:b.id,at:b.firstAt,priority,payload:b});
 return rule;
}
export {normalizeConsumption,allocateConsumption,HouseholdConsumption,installHouseholdConsumption};
