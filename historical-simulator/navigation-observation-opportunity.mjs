// A real opportunity provider: bounded visible connections whose observation
// is missing from this actor's discovery ledger. Projected information relief
// is a scenario-selected metric, not a promised route or authoritative effect.
import {observeAction} from "./reference-navigation-action.mjs";
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,95}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
function createNavigationObservationProvider({id="navigation.survey",discovery,quantity="information",limit=32,projectionTicks=1}){
 if(!token(id)||!token(quantity)||!discovery||typeof discovery.knownObservation!=="function"||!Number.isSafeInteger(limit)||limit<1||limit>64||!Number.isSafeInteger(projectionTicks)||projectionTicks<1||projectionTicks>1000000)throw Error("Invalid navigation observation provider");
 return {id,discover({world,actor,revision,initial,context}){
  if(!discovery.boundTo(world))throw Error("Foreign navigation observation provider");
  const nav=context?.navigation;
  if(nav===undefined||nav===null)return null;
  if(!token(nav.node)||!token(nav.mode)||typeof initial[quantity]!=="bigint"||initial[quantity]<0n)throw Error("Invalid navigation observation opening");
  const page=discovery.local({actor,node:nav.node,expectedRevision:revision,offset:nav.offset??0,limit});
  const choices=[],actions=[],roots=Object.create(null),semanticActions=Object.create(null);
  for(const [i,c] of page.candidates.entries()){
   if(discovery.knownObservation(actor,{edge:c.edge,mode:nav.mode}))continue;
   const key=id+"."+i;
   choices.push({id:key,costs:{}});roots[key]=key;
   actions.push({id:key,ticks:projectionTicks,requires:[],minimum:{},delta:{[quantity]:1n}});
   semanticActions[key]={action:observeAction,inputs:{actor,node:nav.node,edge:c.edge,mode:nav.mode},fidelity:"reference-exact-person"};
  }
  return {choices,actions,roots,semanticActions};
 },execute(){throw Error("Navigation observation provider requires strict semantic dispatch")}};
}
export {createNavigationObservationProvider};
