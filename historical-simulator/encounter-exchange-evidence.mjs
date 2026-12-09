// Shared exact-person encounter exchange proof, including historical
// replay at an explicit event boundary. No current-location inference here.
import {encounterPeer} from "./spatial-encounter.mjs";
import {replayEncounterContext} from "./encounter-context.mjs";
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
// Negotiation turns are exact-person activities. A final acceptance can
// authorize only its immediately preceding communicated proposal, once.
const negotiationActivity="economy.negotiation-turn.v1";
function proveNegotiation(world,{link,offer,region,at,before}){
 const fail=()=>{throw Error("Invalid negotiation proof")};
 if(!link||Object.keys(link).some(k=>!["encounter","acceptEvent"].includes(k))||![link.encounter,link.acceptEvent,before].every(Number.isSafeInteger)||link.encounter<1||link.acceptEvent!==before-1||link.encounter>=link.acceptEvent||before>world.eventCount+1)fail();
 const {buyer,seller}=offer,peer=encounterPeer(world,{eventId:link.encounter,actor:buyer});
 if(!peer||peer.other!==seller||peer.region!==region||peer.at!==at)fail();
 const chain=[];let id=link.acceptEvent;
 while(id!==null){
  if(!Number.isSafeInteger(id)||id<=link.encounter||id>=before||chain.length>=9)fail();
  const e=world.events(id-1,1)[0],p=e?.evidence?.negotiation,actor=p?.actor,other=actor===buyer?seller:buyer;
  if(![buyer,seller].includes(actor)||e.kind!=="activity"||e.activityId!==negotiationActivity||e.region!==region||e.at!==at||e.template!=="human"||!["susceptible","resistant","incubating"].includes(e.state)||e.count!==1n||e.ranges?.length!==1||e.ranges[0].start!==actor||e.ranges[0].end!==actor+1n||p.version!==1||p.encounter!==link.encounter||p.buyer!==buyer||p.seller!==seller||p.other!==other||!["propose","counter","accept"].includes(p.action)||p.proposal?.buyer!==buyer||p.proposal?.seller!==seller||!p.snapshot||p.snapshot.actor!==actor||p.snapshot.at!==at||!e.causes.includes(link.encounter)||p.previous!==null&&(!Number.isSafeInteger(p.previous)||p.previous>=id||!e.causes.includes(p.previous)))fail();
  const q=p.perception;
  if(q?.eventId!==link.encounter||q.actor!==actor||q.other!==other||q.at!==at||!equal(q.result,replayEncounterContext(q.input))||!q.result.outbound.received||p.previous===null&&!q.result.aware||!Array.isArray(q.causes)||q.causes.some(x=>!e.causes.includes(x)))fail();
  for(const [binding,observed] of [[q.input.site.sight,q.input.sight],...q.input.site.channels.map((c,i)=>[c.condition,q.input.channels[i]])]){
   if(binding===null){if(observed!==null)fail();continue}
   const actual=world.conditionBefore(binding.region,binding.id,e.id)??{...binding,value:null,lastEvent:null};
   if(!equal(actual,observed)||actual.lastEvent!==null&&!e.causes.includes(actual.lastEvent))fail();
  }
  const evidence=[...(p.snapshot.evidence??[]),...p.snapshot.uses.flatMap(u=>u.evidence??[])];
  if(evidence.some(x=>!e.causes.includes(x)))fail();
  chain.push({id,p});id=p.previous;
 }
 chain.reverse();
 if(chain.length<2||chain[0].p.action!=="propose"||chain[0].p.actor!==buyer||chain.at(-1).p.action!=="accept"||chain.some(({p},i)=>p.round!==i+1||i>0&&(p.actor===chain[i-1].p.actor||p.previous!==chain[i-1].id)||i>0&&i<chain.length-1&&p.action!=="counter"))fail();
 const last=chain.at(-1).p,prior=chain.at(-2).p;
 if(!equal(last.proposal,prior.proposal)||last.proposal.purpose!==offer.purpose||!equal(last.proposal.legs.map(({id,side,unit,...l})=>l),offer.legs)||!Array.isArray(offer.valuationAssessments)||offer.valuationAssessments.length!==2||[last,prior].some(p=>!offer.valuationAssessments.some(a=>a.actor===p.actor&&a.assent===true&&equal(a.snapshot,p.snapshot))))fail();
 return {link:structuredClone(link),causes:[link.encounter,...chain.map(x=>x.id)]};
}
export {proveExchange,proveNegotiation,negotiationActivity};
