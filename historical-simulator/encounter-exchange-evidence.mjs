// Shared exact-person encounter exchange proof, including historical
// replay at an explicit event boundary. No current-location inference here.
import {encounterPeer} from "./spatial-encounter.mjs";
const activity="reference.encounter-exchange.v1";
const equal=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v&&typeof v==="object"&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v&&typeof v==="object"&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
function proveExchange(world,{link,requester,responder,region,at,before}){
 const {encounter,requestEvent,responseEvent,provider,payload}=link??{};
 if(![encounter,requestEvent,responseEvent,before].every(Number.isSafeInteger)||encounter<1||!(encounter<requestEvent&&requestEvent<responseEvent&&responseEvent===before-1)||before>world.eventCount+1||typeof provider!=="string"||!payload||typeof payload!=="object")throw Error("Invalid encounter exchange proof");
 const a=world.events(requestEvent-1,1)[0],b=world.events(responseEvent-1,1)[0],r=a?.evidence?.exchange,s=b?.evidence?.exchange,peer=encounterPeer(world,{eventId:encounter,actor:requester});
 const exact=(e,actor)=>e?.kind==="activity"&&e.activityId===activity&&e.region===region&&e.at===at&&e.count===1n&&e.ranges?.length===1&&e.ranges[0].start===actor&&e.ranges[0].end===actor+1n;
 if(!peer||peer.other!==responder||peer.at!==at||peer.region!==region||!exact(a,requester)||!exact(b,responder)||r?.stage!=="request"||s?.stage!=="response"||r.actor!==requester||r.other!==responder||s.actor!==responder||s.other!==requester||r.encounter!==encounter||s.encounter!==encounter||s.request!==requestEvent||!r.selected||r.selected!==s.selected||[r,s].some(x=>x.binding?.provider!==provider||!equal(x.binding.payload,payload)||x.decision?.selected!==x.selected||x.decision?.complete!==true||x.delivery&&x.delivery.received!==true)||!a.causes.includes(encounter)||!b.causes.includes(encounter)||!b.causes.includes(requestEvent))throw Error("Invalid encounter exchange proof");
 return {link:structuredClone({encounter,requestEvent,responseEvent,provider,payload}),causes:[encounter,requestEvent,responseEvent]};
}
export {proveExchange};
