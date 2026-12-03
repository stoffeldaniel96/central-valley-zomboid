// Decision-only liquidity projection. No cash is reserved or transferred.
const tick=x=>typeof x==="bigint"&&x>=0n;
const free=(cash,reserve)=>cash>reserve?cash-reserve:0n;
const shortage=(cash,reserve)=>reserve>cash?reserve-cash:0n;
function effectiveDue(o){
 const original=o.origin?.dueAt,due=o.effectiveDueAt??original;
 if(!tick(original)||!tick(due)||due<original)throw Error("Invalid obligation due date");
 return due;
}
function repaymentBase(o,delay,dueAware=false){
 const base=o.issuedAt+delay;
 return dueAware&&o.origin.dueAt>base?o.origin.dueAt:base;
}
// Preserve the provider's encounter cadence. Skipped slots are not attempts.
function repaymentTiming({obligation,base,interval,attempt,slot,time,dueAware=false}){
 if(!tick(base)||!tick(interval)||interval===0n||!Number.isSafeInteger(attempt)||attempt<1||typeof dueAware!=="boolean")throw Error("Invalid repayment timing");
 const ordinal=BigInt(attempt-1),index=slot??ordinal;
 if(!tick(index)||index<ordinal||(!dueAware&&slot!==undefined)||time!==base+index*interval)throw Error("Invalid repayment boundary");
 const due=dueAware?effectiveDue(obligation):base;
 const first=due>base?(due-base+interval-1n)/interval:0n;
 if(index>first+ordinal)throw Error("Invalid repayment slot");
 const defer=dueAware&&obligation.status==="outstanding"&&time<due;
 return {deferAt:defer?base+first*interval:null,deferSlot:defer?first:null,nextAt:time+interval,nextSlot:dueAware?index+1n:undefined};
}
function liquidityBudget({world,ledger},{actor,account,agreements=[],creditObligations=[],through,buffer=0n,expectedRevision}){
 if(expectedRevision!==world.revision)throw Error("Stale liquidity position");
 if(!tick(actor)||typeof account!=="string"||!Array.isArray(agreements)||!Array.isArray(creditObligations)||agreements.length+creditObligations.length>4096||new Set(agreements).size!==agreements.length||new Set(creditObligations).size!==creditObligations.length||!tick(through)||through<world.time||!tick(buffer))throw Error("Invalid liquidity position");
 const a=ledger.account(account);
 if(a.owner.kind!=="individual"||a.owner.id!==String(actor))throw Error("Liquidity position requires personally titled account");
 const contracts=agreements.map(id=>{const c=ledger.recurringAgreement(id);if(c.debtor!==actor||c.unit!==a.unit)throw Error("Liquidity agreement owner or unit mismatch");return c});
 if(contracts.reduce((n,c)=>n+c.recognized,creditObligations.length)>4096)throw Error("Liquidity obligation budget exceeded");
 let recognizedOutstanding=0n,recognizedNow=0n,recognizedThrough=0n,scheduledNow=0n,scheduledThrough=0n;
 const add=(o,kind)=>{
  if(o.debtor!==actor||o.unit!==a.unit||o.origin?.kind!==kind||!tick(o.remaining))throw Error("Liquidity obligation owner, unit or kind mismatch");
  const due=effectiveDue(o);recognizedOutstanding+=o.remaining;
  if(due<=through)recognizedThrough+=o.remaining;if(due<=world.time)recognizedNow+=o.remaining;
 };
 for(const c of contracts){
  for(let i=1;i<=c.recognized;i++)add(ledger.obligation("recurring:"+c.id+":"+i),"recurring");
  const pending=at=>{const count=at<c.firstDue?0n:(at-c.firstDue)/c.every+1n;const bounded=count>BigInt(c.installments)?BigInt(c.installments):count;return free(bounded,BigInt(c.recognized))*c.amount};
  scheduledNow+=pending(world.time);scheduledThrough+=pending(through);
 }
 for(const id of creditObligations)add(ledger.obligation(id),"trade-credit");
 if(world.revision!==expectedRevision)throw Error("Stale liquidity position");
 const dueNow=recognizedNow+scheduledNow,dueThrough=recognizedThrough+scheduledThrough,immediateReserve=dueNow+buffer,reserve=dueThrough+buffer;
 return {revision:expectedRevision,actor,account,unit:a.unit,at:world.time,through,balance:a.balance,buffer,recognizedOutstanding,recognizedNow,recognizedThrough,scheduledNow,scheduledThrough,deferredOutstanding:recognizedOutstanding-recognizedThrough,dueNow,dueThrough,immediateReserve,reserve,immediateFree:free(a.balance,immediateReserve),free:free(a.balance,reserve),immediateShortfall:shortage(a.balance,immediateReserve),shortfall:shortage(a.balance,reserve)};
}
// Compare a hypothetical competing use of the same cash, without projecting revenue.
function projectLiquiditySpend(position,amount){
 if(!tick(amount)||!tick(position.balance)||!tick(position.immediateReserve)||!tick(position.reserve)||position.reserve<position.immediateReserve)throw Error("Invalid liquidity spend projection");
 if(amount>position.balance)return {feasible:false,amount};
 const balance=position.balance-amount;
 return {feasible:true,amount,balance,immediateFree:free(balance,position.immediateReserve),free:free(balance,position.reserve),immediateShortfall:shortage(balance,position.immediateReserve),shortfall:shortage(balance,position.reserve)};
}
export {effectiveDue,repaymentBase,repaymentTiming,liquidityBudget,projectLiquiditySpend};
