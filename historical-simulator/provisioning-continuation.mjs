// Conditional continuation of independently selected purchases and pickups.
// This is a hypothetical path, not custody, reserved time or a journal event.
import {applyObservedFoodPressure} from "./observed-need.mjs";
const pos=x=>typeof x==="bigint"&&x>0n;
const same=(a,b)=>{const encode=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v&&typeof v==="object"&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);return encode(a)===encode(b)};
const own=(e,a)=>e?.template==="human"&&e.count===1n&&e.ranges?.length===1&&e.ranges[0].start===a&&e.ranges[0].end===a+1n;
function storageContinuation({quantity,stepTicks,route,alreadyPickedUp=false}){
 if(!pos(quantity)||!pos(stepTicks)||!pos(route?.travelTicks)||!pos(route.travelEffort)||!Number.isSafeInteger(route.successBps)||route.successBps<0||route.successBps>10000)throw Error("Invalid provisioning continuation");
 return [
  ...(!alreadyPickedUp?[{duration:stepTicks,minimum:{cargo:quantity},delta:{cargo:-quantity,heldCargo:quantity},successBps:10000}]:[]),
  {duration:route.travelTicks,minimum:{heldCargo:quantity,effort:route.travelEffort},delta:{effort:-route.travelEffort,atHome:1n},successBps:route.successBps},
  {duration:stepTicks,minimum:{heldCargo:quantity},delta:{heldCargo:-quantity,food:quantity},successBps:10000}
 ];
}
function validateStorageContinuationRoute(world,{route:r,actor,region,home,leg,choice,offer,kind="storage"}){
 const fail=()=>{throw Error("Invalid ranked local provisioning route witness")};
 const decision=choice.id,get=id=>Number.isSafeInteger(id)&&id>0&&id<decision?world.events(id-1,1)[0]:null;
 const site=get(r?.siteEvent),v=site?.evidence?.situatedDiscovery;
 if(r?.version!==1||r.origin!==region||r.region!==home||region===home||r.site!==(kind==="home"?"residence.":"storage.")+home||
    !own(site,actor)||!site.assessment||site.activityId!=="shared.situated-discovery.v1"||site.region!==home||
    v?.actor!==actor||v.profile!==r.profile||v.site!==r.site||v.region!==home||v.kind!==kind||
    !Array.isArray(r.nodes)||r.nodes[0]!==region||r.nodes.at(-1)!==home||!Array.isArray(r.edges)||!r.edges.length||r.edges.length!==r.nodes.length-1||!pos(leg))fail();
 let confidence=10000,ticks=0n,mode=null;
 for(const [i,x] of r.edges.entries()){
  const e=get(x.sourceEvent),o=e?.evidence?.discovery;
  if(!own(e,actor)||e.activityId!=="reference.navigation-discovery.v1"||o?.node!==r.nodes[i]||o.edge!==x.edge||!o.available||
     !pos(x.ticks)||o.expectedTicks!==x.ticks||typeof o.confidence!=="bigint"||o.confidence<0n||o.confidence>1000000n||typeof o.mode!=="string"||mode!==null&&o.mode!==mode)fail();
  mode=o.mode;ticks+=x.ticks;confidence=Math.floor(confidence*Number(o.confidence/100n)/10000);
 }
 const causes=[...new Set([r.siteEvent,...r.edges.map(x=>x.sourceEvent)])].sort((a,b)=>a-b);
 if(r.travelTicks!==ticks||r.travelEffort!==leg*BigInt(r.edges.length)||r.successBps!==confidence||
    !same(r.causes,causes)||causes.some(id=>!choice.causes.includes(id)||!offer.causes.includes(id)))fail();
}
function validateRankedProvisioningContinuation({choice,offer,root:expectedRoot,followups}){
 const d=choice.evidence.cognitiveChoice,g=d.input.graph,root=g.actions.find(a=>a.id===g.roots[offer.id]),opening=g.initial;
 const fail=()=>{throw Error("Invalid ranked local provisioning continuation")};
 if(!root||root.requires.length||opening.atHome!==0n||!Array.isArray(followups)||!followups.length)fail();
 const actions=[expectedRoot,...followups].map(f=>{
  const delta={...f.delta,time:-f.duration},owned=(delta.cargo??0n)+(delta.heldCargo??0n)+(delta.food??0n);
  if(owned!==0n)delta.ownedSupplies=owned;
  return {ticks:Number(f.duration),minimum:{...f.minimum,time:f.duration},delta,successBps:f.successBps};
 });
 if(Object.hasOwn(opening,"foodNeedStreak")){
  if(typeof opening.foodNeedStreak!=="bigint"||opening.foodNeedStreak<0n||typeof opening.foodNeedSource!=="bigint"||opening.foodNeedSource<0n||opening.foodNeedSource>=BigInt(choice.id))fail();
  const q=applyObservedFoodPressure({initial:{food:opening.food},metrics:{},actions},{shortfallStreak:opening.foodNeedStreak,event:opening.foodNeedSource},g.metrics.food.scale);
  if(q.initial.foodPreparedness!==opening.foodPreparedness||!same(q.metrics.foodPreparedness,g.metrics.foodPreparedness))fail();
 }
 let node=root;
 for(const [i,a] of actions.entries()){
  if(i){const next=g.actions.filter(x=>x.requires.includes(node.id));if(next.length!==1||next[0].requires.length!==1)fail();node=next[0];}
  if(node.ticks!==a.ticks||!same(node.minimum,a.minimum)||!same(node.delta,a.delta)||a.successBps!==undefined&&node.successBps!==a.successBps)fail();
 }
 if(g.actions.some(x=>x.requires.includes(node.id)))fail();
}
export {storageContinuation,validateStorageContinuationRoute,validateRankedProvisioningContinuation};
