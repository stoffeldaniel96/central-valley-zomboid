// A bounded reference renewal operator over authoritative world stocks.
// Boundary flux is explicit: growth is not a proof of mass/energy closure.
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const token=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x;
const tick=x=>typeof x==="bigint"&&x>=0n;
const pos=x=>tick(x)&&x>0n;
const min=(...xs)=>xs.reduce((a,b)=>a<b?a:b);
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid renewal policy")};
const canon=v=>typeof v==="bigint"?["bigint",String(v)]:Array.isArray(v)?["array",v.map(canon)]:v&&typeof v==="object"?["object",Object.keys(v).sort(cmp).map(k=>[k,canon(v[k])])]:["scalar",v];
const same=(a,b)=>JSON.stringify(canon(a))===JSON.stringify(canon(b));
function normalizeRenewal(raw,world){
 plain(raw,["id","stock","boundary","capacity","growthNumerator","growthDenominator","maxPerStep","budget","first","period","priority","requirements"]);
 const {id,stock,boundary,capacity,growthNumerator,growthDenominator,maxPerStep,budget=null,first,period,priority=0}=raw;
 plain(stock,["region","id","unit"]);
 if(![id,boundary,stock.region,stock.id,stock.unit].every(token)||![capacity,growthNumerator,growthDenominator,maxPerStep,period].every(pos)||!tick(first)||budget!==null&&!tick(budget)||!Number.isSafeInteger(priority)||world.resource(stock.region,stock.id)?.unit!==stock.unit||!Array.isArray(raw.requirements??[])||(raw.requirements??[]).length>16)throw Error("Invalid renewal policy");
 const seen=new Set(),requirements=(raw.requirements??[]).map(q=>{
  plain(q,["region","id","value"]);const key=JSON.stringify([q.region,q.id]);
  if(!token(q.region)||!token(q.id)||seen.has(key)||typeof q.value!=="boolean"||!world.condition(q.region,q.id))throw Error("Invalid renewal condition");
  seen.add(key);return {...q};
 }).sort((a,b)=>cmp(a.region,b.region)||cmp(a.id,b.id));
 return {version:1,id,stock:{region:stock.region,id:stock.id,unit:stock.unit},boundary,capacity,growthNumerator,growthDenominator,maxPerStep,budget,first,period,priority,requirements};
}
function renewalAmount(policy,stock,issued){
 if(!tick(stock)||!tick(issued))throw Error("Invalid renewal state");
 if(stock===0n||stock>=policy.capacity)return 0n;
 const room=policy.capacity-stock;
 const growth=stock*room*policy.growthNumerator/(policy.capacity*policy.growthDenominator);
 const remaining=policy.budget===null?policy.maxPerStep:policy.budget>issued?policy.budget-issued:0n;
 return min(room,growth,policy.maxPerStep,remaining);
}
class ResourceRenewal{
 #world;#policies;#state=new Map();#cursor=0;
 constructor(world,raw){
  if(!Array.isArray(raw)||!raw.length||raw.length>4096)throw Error("Invalid renewal configuration");
  this.#world=world;this.#policies=new Map();const stocks=new Set();
  for(const x of raw){
   const p=normalizeRenewal(x,world),key=JSON.stringify([p.stock.region,p.stock.id]);
   if(this.#policies.has(p.id)||stocks.has(key))throw Error("Duplicate renewal flow or stock");
   this.#policies.set(p.id,p);stocks.add(key);this.#state.set(p.id,{issued:0n,lastEvent:null,lastAt:null});
  }
 }
 configuration(){return structuredClone([...this.#policies.values()].sort((a,b)=>cmp(a.id,b.id)))}
 #due(p,at){return at>=p.first&&(at-p.first)%p.period===0n}
 #plan(p,s,at,stock,conditions){
  const amount=renewalAmount(p,stock.amount,s.issued),eligible=this.#due(p,at)&&(s.lastAt===null||s.lastAt<at)&&conditions.every((c,i)=>c?.value===p.requirements[i].value)&&amount>0n;
  const evidence={version:1,policy:structuredClone(p),issuedBefore:s.issued,issuedAfter:s.issued+amount,amount,previousRenewal:s.lastEvent};
  const causes=[...new Set([s.lastEvent,stock.lastEvent,...conditions.map(c=>c?.lastEvent)].filter(Number.isSafeInteger))].sort(cmp);
  return {eligible,amount,evidence,causes};
 }
 #sync(){
  const w=this.#world,rows=w.mechanismEvents(this.#cursor,[...this.#policies.keys()]);
  // Stage the entire prefix before publishing cursor/state.
  const staged=new Map(this.#state);
  for(const e of rows.events){
   const p=this.#policies.get(e.flowId);if(!p)throw Error("Invalid renewal journal");
   const s=staged.get(p.id),stock=w.resourceBefore(p.stock.region,p.stock.id,e.id),conditions=p.requirements.map(q=>w.conditionBefore(q.region,q.id,e.id));
   const plan=this.#plan(p,s,e.at,stock,conditions),expected={...p.stock,before:stock.amount,after:stock.amount+plan.amount,debit:0n,credit:plan.amount};
   if(!plan.eligible||e.kind!=="resource-flow"||e.flowKind!=="production"||e.boundary!==p.boundary||e.participants!==null||e.supportingWorkers?.length||e.effects?.length||!same(e.requirements,conditions)||!same(e.resources,[expected])||!same(e.evidence,plan.evidence)||plan.causes.some(c=>!e.causes.includes(c)))throw Error("Renewal replay mismatch");
   staged.set(p.id,{issued:plan.evidence.issuedAfter,lastEvent:e.id,lastAt:e.at});
  }
  this.#state=staged;this.#cursor=rows.next;
 }
 state(id){this.#sync();const s=this.#state.get(id);if(!s)throw Error("Unknown renewal flow");return structuredClone(s)}
 preview(id){
  this.#sync();const p=this.#policies.get(id);if(!p)throw Error("Unknown renewal flow");
  const w=this.#world,stock=w.resourceBefore(p.stock.region,p.stock.id,w.eventCount+1),conditions=p.requirements.map(q=>w.condition(q.region,q.id));
  return structuredClone({id,revision:w.revision,...this.#plan(p,this.#state.get(id),w.time,stock,conditions)});
 }
 execute(id){
  const plan=this.preview(id),p=this.#policies.get(id),w=this.#world;
  if(!plan.eligible)return {preview:plan,event:null};
  const event=w.commitResourceFlow({expectedRevision:plan.revision,flowId:p.id,kind:"production",boundary:p.boundary,outputs:[{...p.stock,amount:plan.amount}],requirements:p.requirements,reason:"Resolved bounded environmental renewal: "+id,causes:plan.causes,evidence:plan.evidence});
  this.#sync();return {preview:plan,event};
 }
}
function installResourceRenewal(scheduler,{policies,id="environment.renewal",seed=true}){
 if(!token(id)||typeof seed!=="boolean")throw Error("Invalid renewal schedule");
 const renewal=new ResourceRenewal(scheduler.world,policies),config=renewal.configuration(),byId=new Map(config.map(p=>[p.id,p]));
 if(seed&&config.some(p=>p.first<scheduler.time))throw Error("Renewal starts in past");
 const task=(p,at)=>({key:p.id,at,priority:p.priority,payload:p.id});
 scheduler.register({id,saveState:()=>({version:1,policies:renewal.configuration()}),loadState:s=>{if(!same(s,{version:1,policies:config}))throw Error("Incompatible renewal checkpoint");for(const p of config)renewal.state(p.id)},execute({time,activation,schedule}){
  const p=byId.get(activation.payload);
  if(!p||activation.key!==p.id||activation.priority!==p.priority||time<p.first||(time-p.first)%p.period!==0n)throw Error("Invalid renewal activation");
  renewal.execute(p.id);schedule(id,task(p,time+p.period));
 }});
 if(seed)for(const p of config)scheduler.schedule(id,task(p,p.first));
 return renewal;
}
export {normalizeRenewal,renewalAmount,ResourceRenewal,installResourceRenewal};
