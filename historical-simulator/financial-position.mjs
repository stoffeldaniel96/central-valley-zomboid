// Bounded, unit-specific forecast from a person's known agreements.
// A reserve target is decision input, not an escrow, lien or balance transfer.
function recurringBudget({world,ledger},{actor,account,agreements,through,buffer=0n,expectedRevision}){
 if(expectedRevision!==world.revision)throw Error("Stale financial position");
 if(typeof actor!=="bigint"||actor<0n||typeof account!=="string"||!Array.isArray(agreements)||agreements.length>4096||new Set(agreements).size!==agreements.length||typeof through!=="bigint"||through<world.time||typeof buffer!=="bigint"||buffer<0n)throw Error("Invalid financial position");
 const a=ledger.account(account);
 if(a.owner.kind!=="individual"||a.owner.id!==String(actor))throw Error("Financial position requires personally titled account");
 const rows=agreements.slice().sort((a,b)=>a-b).map(id=>{
  const c=ledger.recurringAgreement(id);if(c.debtor!==actor||c.unit!==a.unit)throw Error("Financial position agreement owner or unit mismatch");
  return ledger.recurringExposure(id,through);
 });
 const outstanding=rows.reduce((n,x)=>n+x.outstanding,0n),scheduled=rows.reduce((n,x)=>n+x.unrecognizedDue,0n),reserve=outstanding+scheduled+buffer;
 return {revision:expectedRevision,actor,account,unit:a.unit,through,balance:a.balance,outstanding,scheduled,buffer,reserve,free:a.balance>reserve?a.balance-reserve:0n,shortfall:reserve>a.balance?reserve-a.balance:0n,agreements:rows};
}
export {recurringBudget};
