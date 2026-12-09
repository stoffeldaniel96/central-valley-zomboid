// Trusted domain adapter. Household identity is not a dwelling. The caller
// binds one actual collection/delivery route to a specific household's needs.
import {deriveProvisionTarget} from "./provisioning-target.mjs";
import {selectPurchase} from "./purchase-opportunities.mjs";
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid household purchase request")};
function planHouseholdPurchase({world,households,ledger},{binding,requirements,policy,candidates=[],expectedRevision,commit=false}={}){
 if(expectedRevision!==world.revision)throw Error("Stale household provisioning observation");
 plain(binding,["household","buyer","merchant","delivery"]);plain(binding.household,["home","index"]);plain(binding.delivery,["region","stock"]);
 if(typeof binding.buyer!=="bigint"||typeof binding.household.index!=="bigint"||!Array.isArray(candidates)||candidates.length>64||typeof commit!=="boolean"||commit&&!candidates.length)throw Error("Invalid household purchase request");
 const hh=households.household(binding.household.home,binding.household.index);
 if(hh.kind!=="household"||hh.members.some(m=>m.template!=="human"))throw Error("Invalid household provisioning membership");
 const result=deriveProvisionTarget({version:1,...binding,requirements,members:hh.members.map(({ordinal,age,state,region})=>({ordinal,age,state,region})),membershipEvent:hh.lastMembershipEvent});
 const route=ledger.deliveryState(binding.merchant,binding.buyer),destination=route.stocks.at(-1);
 if(route.household&&(route.household.home!==binding.household.home||route.household.index!==binding.household.index)||route.stocks.length<2||route.unit!==result.snapshot.requirements.unit||destination.region!==binding.delivery.region||destination.id!==binding.delivery.stock)throw Error("Provisioning requires exact bound household delivery stock");
 const available=(route.reserveStocks??route.stocks).reduce((n,s)=>n+s.amount,0n),shortfall=result.target===null?null:result.target>available?result.target-available:0n;
 const plan={revision:expectedRevision,...result,available,delivered:destination.amount,outstanding:available-destination.amount,...(route.reserveStocks?{routeOutstanding:route.stocks.reduce((n,s)=>n+s.amount,0n)-destination.amount}:{}),shortfall,selection:null};
 if(!result.complete||!shortfall||!candidates.length)return plan;
 plain(policy,["motivation","bindings","tenderReserve"]);
 const intent={version:1,...policy,target:result.target,provisioning:result.snapshot};
 const offers=candidates.map(c=>{
  plain(c,["id","request"]);
  if(c.request?.intent!==undefined||c.request?.merchant!==binding.merchant||String(c.request?.offer?.buyer)!==String(binding.buyer))throw Error("Candidate does not match household provisioning binding");
  return {id:c.id,request:{...c.request,intent}};
 });
 plan.selection=selectPurchase(ledger,{candidates:offers,expectedRevision,commit});
 return plan;
}
export {planHouseholdPurchase};
