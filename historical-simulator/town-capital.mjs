// Bounded town financial composition. Existing ledgers own all execution.
import {createOpportunityRegistry} from "./registered-opportunities.mjs";
import {installCapitalAllocation,rankCapitalChoices} from "./capital-allocation.mjs";
import {effectiveDue,liquidityBudget} from "./temporal-liquidity.mjs";
const min=(a,b)=>a<b?a:b,max=(a,b)=>a>b?a:b;
const local=(world,a,b)=>{const x=world.locate(a),y=world.locate(b);return x.region===y.region&&[x,y].every(p=>p.template==="human"&&["susceptible","resistant","incubating"].includes(p.state))};
const acct=a=>"cash."+a;
const cmp=(a,b)=>a<b?-1:a>b?1:0;
function createTownCapital({world,ledger,merchant,agreements,suppliers,target,offer}){
 const actor=merchant.actor,account=acct(actor),registry=createOpportunityRegistry();
 function fragment(){
  const choices=[],actions=[],roots={};
  function add(id,spend,minimum,delta,request){
   choices.push({id,spend,request});roots[id]=id;actions.push({id,ticks:1,requires:[],minimum:{cash:spend,...minimum},delta:{cash:-spend,...delta}});
  }
  return {choices,actions,roots,add};
 }
 registry.register({id:"repayment",discover:({context})=>{
  const {position,liabilities}=context,f=fragment();
  for(const [i,o] of liabilities.slice(0,8).entries()){
   const reduction=min(o.remaining,position.balance);
   if(reduction>0n&&local(world,actor,o.creditor))f.add("repay-"+i,reduction,{due:reduction},{due:-reduction},{id:o.id,reduction,debtorAssent:true,offer:offer(actor,o.creditor,reduction,"town fixed expense settlement")});
  }
  return f;
 },execute:({choice,expectedRevision})=>ledger.repay(choice.request,{expectedRevision})});
 registry.register({id:"procurement",discover:({context})=>{
  const {position,stock,activeSuppliers}=context,f=fragment();
  for(const [i,p] of activeSuppliers.entries()){
   const state=ledger.procurementState(p.procurement,account);
   if(!local(world,actor,p.seller)||!state.requires.every(q=>world.condition(q.region,q.id)?.value===q.value))continue;
   const quantity=min(max(0n,target-stock),min(state.supplier.amount,position.balance/state.quote.perLot));
   if(!quantity)continue;
   for(const q of [...new Set([quantity,max(1n,quantity/2n)])]){
    const id="buy-"+i+"-"+q,spend=q*state.quote.perLot,request={procurement:p.procurement,quantity:q,buyerAssent:true,offer:offer(actor,p.seller,spend,"town capital replenishment")};
    if(ledger.previewProcurement(request,{expectedRevision:world.revision}).outcome!=="settled")continue;
    f.add(id,spend,{}, {stock:q},request);
    f.actions.push({id:id+"-sale",ticks:12,requires:[id],minimum:{stock:q},delta:{stock:-q,cash:q*merchant.price},successBps:7500});
    const reduction=min(position.recognizedThrough,q*merchant.price);
    if(reduction>0n)f.actions.push({id:id+"-pay",ticks:4,requires:[id+"-sale"],minimum:{cash:reduction,due:reduction},delta:{cash:-reduction,due:-reduction}});
   }
  }
  return f;
 },execute:({choice,expectedRevision})=>ledger.procure(choice.request,{expectedRevision})});
 function preview({only=null}={}){
  const position=liquidityBudget({world,ledger},{actor,account,agreements,through:world.time+24n,buffer:1n,expectedRevision:world.revision});
  const liabilities=agreements.flatMap(id=>{const a=ledger.recurringAgreement(id);return Array.from({length:a.recognized},(_,i)=>ledger.obligation("recurring:"+id+":"+(i+1)))}).filter(o=>o.remaining>0n&&effectiveDue(o)<=world.time).sort((a,b)=>cmp(effectiveDue(a),effectiveDue(b))||cmp(a.id,b.id));
  const stock=world.resource(merchant.region,"shelf."+merchant.id).amount,debtScale=max(position.recognizedOutstanding,target),cashScale=max(target,position.reserve+target);
  const motivation={version:1,id:"town-capital",forces:[{id:"liquidity",metric:"cash",unit:"ratio",channel:"liquidity",lower:1,scale:1},{id:"inventory",metric:"stock",unit:"ratio",channel:"inventory",lower:1,scale:1},{id:"debt",metric:"due",unit:"ratio",channel:"debt",upper:0,scale:1}],activation:[{force:"liquidity",above:0},{force:"inventory",above:0},{force:"debt",above:0}],tradeoff:{channelWeights:{liquidity:1,inventory:1,debt:2*Number(debtScale)/Number(target)}}};
  const metrics={cash:{quantity:"cash",unit:"ratio",scale:cashScale},stock:{quantity:"stock",unit:"ratio",scale:target},due:{quantity:"due",unit:"ratio",scale:debtScale,cap:false}};
  return {position,motivation,limits:{horizonTicks:24,discountTicks:24,maxDepth:3,maxNodes:64},...registry.compose({world,actor,initial:{cash:position.balance,stock,due:position.recognizedThrough},metrics,context:{position,stock,liabilities,activeSuppliers:only===null?suppliers:suppliers.filter(p=>p.procurement===only)}})};
 }
 // Freight arrival is an actual separate encounter; rank against due claims
 // and the offered shipment. Only return an offer for that shipment; never
 // dispatch a different action from within the freight provider.
 function freightOffer(procurement){
  const input=preview({only:procurement}),person=world.locate(actor);
  const decision=rankCapitalChoices({actor,subject:{template:person.template,state:person.state,tags:["scope:capital-choice"]},...input});
  return input.choices.find(c=>c.id===decision.selected&&c.request.procurement===procurement)?.request??null;
 }
 return {preview,freightOffer};
}
function installTownCapital(scheduler,{ledger,merchant,agreements,suppliers,target,offer},{seed=true}={}){
 const capital=createTownCapital({world:scheduler.world,ledger,merchant,agreements,suppliers,target,offer});
 for(const firstAt of [10n,15n,18n])installCapitalAllocation(scheduler,{actor:merchant.actor,firstAt,every:24n,preview:()=>capital.preview()},{rule:"town.capital."+merchant.id+"."+firstAt,seed});
 return capital;
}
// A bounded creditor encounter is not a new visit. The authored job
// window must be active, the two parties present and the debt due.
function installEncounterRepayment(scheduler,{ledger,commitments,encounters,offer,reserve},{seed=true,rule="town.household-claim-encounter"}={}){
 const specs=new Map();
 for(const e of encounters){
  if(specs.has(e.id)||typeof e.firstAt!=="bigint"||typeof e.every!=="bigint"||e.every<=0n||typeof e.until!=="bigint"||e.until<=e.firstAt||!Array.isArray(e.agreements)||!e.agreements.length)throw Error("Invalid household creditor encounter");
  for(const id of e.agreements){const a=ledger.recurringAgreement(id);if(a.debtor!==e.actor||a.creditor!==e.creditor)throw Error("Household creditor encounter authority mismatch")}
  specs.set(e.id,structuredClone(e));
 }
 const task=(e,at)=>({key:e.id,at,priority:7,payload:e});
 scheduler.register({id:rule,execute:({world,time,activation,schedule})=>{
  const e=specs.get(activation.key);
  if(!e||time<e.firstAt||time>=e.until||(time-e.firstAt)%e.every!==0n)throw Error("Invalid household creditor encounter boundary");
  if(time+e.every<e.until)schedule(rule,task(e,time+e.every));
  if(commitments.owner(e.actor)!==e.owner||!local(world,e.actor,e.creditor))return;
  const rev=world.revision,buffer=reserve({world,actor:e.actor});
  if(world.revision!==rev||typeof buffer!=="bigint"||buffer<0n)throw Error("Invalid household encounter reserve");
  const balance=ledger.account(acct(e.actor)).balance;
  const available=max(0n,balance-buffer);
  if(!available)return;
  const claims=e.agreements.flatMap(id=>{const a=ledger.recurringAgreement(id);return Array.from({length:a.recognized},(_,i)=>ledger.obligation("recurring:"+id+":"+(i+1)))}).filter(o=>o.remaining>0n&&effectiveDue(o)<=time).sort((a,b)=>cmp(effectiveDue(a),effectiveDue(b))||cmp(a.id,b.id));
  const o=claims[0];if(!o)return;
  const reduction=min(available,o.remaining);
  ledger.repay({id:o.id,reduction,debtorAssent:true,offer:offer(e.actor,e.creditor,reduction,"household claim at actual workplace encounter")},{expectedRevision:rev});
 }});
 if(seed)for(const e of specs.values())scheduler.schedule(rule,task(e,e.firstAt));
 return rule;
}
export {createTownCapital,installTownCapital,installEncounterRepayment};
