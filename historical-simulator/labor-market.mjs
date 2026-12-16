// Synthetic 7-day labor market: explicit standing bilateral service
// agreements, separate employers and actual production/payroll. No job creation
// or guaranteed payment arises from an opportunity projection.
import {MacroWorld} from "./macro-world.mjs";
import {EconomicLedger} from "./economic-ledger.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {installEmployment} from "./employment.mjs";
import {installActivityCommitments} from "./activity-commitments.mjs";
import {installActivityCompetition} from "./activity-competition.mjs";
const day=24n,money="cash.unit",workers=[0n,1n],opening=[0n,19n,28n,42n],totalCash=89n;
const jobs=[{id:"near",actor:2n,region:"near",rate:2n,shift:2n,edge:1n},{id:"far",actor:3n,region:"far",rate:3n,shift:4n,edge:2n}];
const home=b=>"home-"+b,account=b=>"cash."+b,cond=(region,id)=>({region,id,value:true}),line=(region,id,amount)=>({region,id,unit:"lot",amount});
function configuration(){
 return {version:1,source:"synthetic labor choice",accounts:[...opening.map((n,i)=>({id:account(i),owner:{kind:"individual",id:String(i)},unit:money,opening:n,signers:[BigInt(i)]})),{id:"boundary",owner:{kind:"boundary",id:"opening"},unit:money,opening:-totalCash,signers:[]}],settlement:{version:1,units:[{unit:money,form:"physical",denomination:"USD",issuer:"reference.us"}],terminals:[],credentials:[],acceptance:opening.map((_,i)=>({actor:BigInt(i),minimum:5000})),era:{version:1,calendar:{startDate:"2000-04-01",minutesPerTick:60},source:"synthetic cash-only fixture",methods:[{id:"cash",form:"physical",units:[money],introduced:"1900-01-01",deployment:"portable",senderAccess:"open",recipientAccess:"open",workflow:"immediate"}],deployments:[],enrollments:[]},custody:{version:1,sites:[],initial:[]},deferred:{version:1,rules:[],services:jobs.map(j=>({id:j.id,kind:"resource-flow",mechanism:"reference.labor."+j.id,unit:money,rate:j.rate,maxTicks:7n*day,accrual:"automatic"}))}}};
}
function createLaborMarket({checkpoint=null}={}){
 const world=checkpoint?MacroWorld.fromCheckpoint(checkpoint.world):new MacroWorld({id:"labor-choice",count:4n,initialState:"susceptible"}),config=configuration(),seed=!checkpoint;
 let bindings;
 if(seed){
  world.partition("world",[{id:"near",count:3n},{id:"far",count:1n},...workers.map(b=>({id:home(b),count:0n}))]);
  for(const j of jobs){world.defineResource(line(j.region,"raw",14n));world.defineResource(line(j.region,"product",0n));world.defineCondition(cond(j.region,"open"));for(const b of workers)world.defineCondition(cond(home(b),"route-"+j.id))}
  const ledger=new EconomicLedger(world,config);bindings=[];
  const move=(from,to,b)=>world.transferRanges({expectedRevision:world.revision,from,to,template:"human",state:"susceptible",ranges:[{start:b,end:b+1n}],reason:"Reference agreement encounter or home placement"});
  for(const j of jobs){
   for(const b of workers){
    if(j.id==="far")move("near","far",b);
    const contract=ledger.agreeService({policy:j.id,debtor:j.actor,worker:b,duration:7n*day,debtorAssent:true,workerAssent:true},{expectedRevision:world.revision}).eventId;
    bindings.push({worker:b,job:j.id,contract});
   }
  }
  for(const b of workers)move("far",home(b),b);
 }else bindings=checkpoint.bindings;
 const ledger=new EconomicLedger(world,config),scheduler=new ActivationScheduler({world}),commitments=installActivityCommitments(scheduler);
 const competition=installActivityCompetition(scheduler,{commitments,motivation:{version:1,id:"reference-labor-choice",forces:[{id:"cash",metric:"cash",unit:"ratio",channel:"income",lower:1,scale:1},{id:"free-time",metric:"free-time",unit:"ratio",channel:"time",lower:1,scale:1}],activation:[{force:"cash",above:0}],tradeoff:{channelWeights:{income:2,time:0.2}}},measure:({actor,opportunity})=>{
  const balance=ledger.account(account(actor)).balance,rate=opportunity.context.rate,ratio=n=>Number(n>20n?20n:n)/20;
  return {current:{cash:{unit:"ratio",value:ratio(balance)},"free-time":{unit:"ratio",value:1}},after:{cash:{unit:"ratio",value:ratio(balance+rate)},"free-time":{unit:"ratio",value:1-Number(opportunity.duration)/24}}};
 }});
 const specs=bindings.map(b=>{const j=jobs.find(x=>x.id===b.job);return {id:String(b.worker)+"-"+j.id,contract:b.contract,firstAt:1n+j.edge+j.shift,workEvery:day,competitive:true,commute:{route:[{region:home(b.worker),requires:[]},{region:j.region,requires:[cond(home(b.worker),"route-"+j.id)]}],edgeTicks:j.edge,shiftTicks:j.shift},inputs:[line(j.region,"raw",1n)],outputs:[line(j.region,"product",1n)],requires:[cond(j.region,"open")],payDelay:1n,retryEvery:day,maxPayAttempts:2}});
 installEmployment(scheduler,{ledger,commitments,competition,jobs:specs,payment:({contract,obligation})=>({id:obligation.id,reduction:obligation.remaining,debtorAssent:true,offer:{buyer:contract.debtor,seller:contract.worker,purpose:"settle earned reference compensation",legs:[{from:account(contract.debtor),to:account(contract.worker),amount:obligation.remaining,method:"cash"}],assessments:[{actor:contract.worker,value:9000,basis:"reference worker accepts cash"}]}})},{seed});
 if(checkpoint)scheduler.restoreCheckpoint(checkpoint.scheduler);
 return {world,ledger,scheduler,competition,commitments,bindings,checkpoint:()=>({world:world.checkpoint(),scheduler:scheduler.checkpoint(),bindings:structuredClone(bindings)})};
}
function laborSummary({world:w,ledger:l,bindings}){
 const contracts=bindings.map(b=>({...b,credited:l.serviceContract(b.contract).credited})),balances=opening.map((_,i)=>l.account(account(i)).balance);
 const production=jobs.map(j=>({id:j.id,raw:w.resource(j.region,"raw").amount,product:w.resource(j.region,"product").amount,paid:opening[Number(j.actor)]-balances[Number(j.actor)]}));
 const earned=contracts.reduce((n,c)=>n+BigInt(c.credited)*jobs.find(j=>j.id===c.job).rate,0n),paid=production.reduce((n,p)=>n+p.paid,0n),outstanding=l.stats().obligations.units.reduce((n,u)=>n+u.payable,0n);
 const checks={cash:balances.reduce((n,x)=>n+x,0n)===totalCash&&l.account("boundary").balance===-totalCash,production:production.every(p=>p.raw+p.product===14n&&p.product===contracts.filter(c=>c.job===p.id).reduce((n,c)=>n+BigInt(c.credited),0n)),wages:earned===paid+outstanding&&balances[0]+balances[1]-19n===paid,population:w.total===4n};
 if(Object.values(checks).some(x=>!x))throw Error("Labor market conservation failure");
 return {time:w.time,events:w.eventCount,contracts,balances,production,earned,paid,outstanding,checks};
}
function runLaborMarket({disruption=false}={}){
 const p=createLaborMarket(),days=[];
 for(let d=1;d<=7;d++){
  if(disruption&&(d===2||d===4))p.world.setCondition({region:"far",id:"open",value:d===4,reason:"Reference employer availability change"});
  p.scheduler.advance(BigInt(d)*day);days.push(laborSummary(p));
 }
 return {days,final:days.at(-1)};
}
export {createLaborMarket,laborSummary,runLaborMarket};
