// Exact-person directed contact search, distinct from passive encounter
// sampling. The searcher's known objective is not target location authority.
const startMechanism="agency.contact-search-start.v1",foundMechanism="agency.directed-contact.v1",failureMechanism="agency.contact-search-result.v1";
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const nat=x=>typeof x==="bigint"&&x>=0n;
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const event=x=>Number.isSafeInteger(x)&&x>0;
const bps=x=>Number.isSafeInteger(x)&&x>=0&&x<=10000;
const range=a=>[{start:a,end:a+1n}];
const anchors=xs=>[...new Set(xs.filter(Number.isSafeInteger))].sort(cmp);
const exact=(r,a)=>r?.count===1n&&r.ranges?.length===1&&r.ranges[0].start===a&&r.ranges[0].end===a+1n;
const eligible=p=>p.template==="human"&&["susceptible","resistant","incubating"].includes(p.state);
const same=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v);
// Reference coverage draw is pinned to the search identity/time, not to
// the number of unrelated events or order of unrelated actors' decisions.
function contactSearchDraw({world,actor,counterpart,intention,at}){
 let hash=14695981039346656037n;
 for(const c of JSON.stringify([world,String(actor),String(counterpart),intention,String(at)]))hash=BigInt.asUintN(64,(hash^BigInt(c.charCodeAt(0)))*1099511628211n);
 return Number(hash%10000n);
}
function directedContactPeer(world,{eventId,actor}){
 const e=world.events(eventId-1,1)[0],p=e?.evidence?.directedContact,start=event(p?.startEvent)?world.events(p.startEvent-1,1)[0]:null,s=start?.evidence?.contactSearch;
 if(e?.interactionId!==foundMechanism||e.kind!=="interaction"||!e.observation||e.batches!==1n||p?.version!==1||!nat(p.actor)||!nat(p.counterpart)||p.actor===p.counterpart||!start||start.activityId!==startMechanism||start.id>=e.id||!exact(start,p.actor)||s?.version!==1||s.actor!==p.actor||s.counterpart!==p.counterpart||s.region!==e.region||s.due!==e.at||start.at>=e.at||!e.causes.includes(start.id)||p.draw!==contactSearchDraw({world:world.id,actor:p.actor,counterpart:p.counterpart,intention:s.intention,at:start.at})||!bps(s.coverageBps)||p.draw>=s.coverageBps||e.participants?.length!==2||!exact(e.participants.find(r=>r.id==="searcher"),p.actor)||!exact(e.participants.find(r=>r.id==="target"),p.counterpart))throw Error("Invalid directed contact occurrence");
 if(actor!==p.actor&&actor!==p.counterpart)return null;
 return {classification:"modeled-directed-contact-peer",eventId,actor,other:actor===p.actor?p.counterpart:p.actor,region:e.region,at:e.at};
}
function installDirectedContactSearch(scheduler,{id="agency.contact-search",intentions,commitments,sites,agency=null,priority=-1}){
 const w=scheduler.world;
 if(!token(id)||!intentions||!commitments||!Array.isArray(sites)||!sites.length||sites.length>100000||!Number.isSafeInteger(priority)||agency!==null&&(!agency.configuration||!agency.dispatch))throw Error("Invalid contact search binding");
 const regions=new Map();
 for(const s of sites){
  if(!token(s.region)||regions.has(s.region)||!nat(s.duration)||s.duration===0n||!bps(s.coverageBps)||s.condition!==undefined&&!token(s.condition))throw Error("Invalid contact search site");
  w.summary(s.region);regions.set(s.region,{region:s.region,duration:s.duration,coverageBps:s.coverageBps,...(s.condition?{condition:s.condition}:{})});
 }
 const config={version:1,id,priority,sites:[...regions.values()].sort((a,b)=>cmp(a.region,b.region)),intentions:intentions.configuration(),agency:agency?.configuration()??null};
 const configuration=()=>structuredClone(config);
 const owner=actor=>id+":"+actor;
 function resultEvent(p,outcome,reason,causes){
  const a=w.locate(p.actor);
  return w.recordParticipation({expectedRevision:w.revision,region:a.region,activityId:failureMechanism,template:a.template,state:a.state,ranges:range(p.actor),reason:"Directed contact search "+outcome,causes:anchors(causes),evidence:{contactSearchResult:{version:1,actor:p.actor,intention:p.intention,counterpart:p.counterpart,region:p.region,startEvent:p.startEvent,outcome,reason}}});
 }
 scheduler.register({id,saveState:()=>({configuration:configuration()}),loadState:s=>{if(!same(s?.configuration,config))throw Error("Incompatible contact search checkpoint")},execute({world,time,activation,schedule}){
  const p=activation.payload,site=regions.get(p?.region),start=event(p?.startEvent)?w.events(p.startEvent-1,1)[0]:null;
  if(world!==w||!site||!start||start.activityId!==startMechanism||!exact(start,p.actor)||!same(start.evidence?.contactSearch,{version:1,actor:p.actor,intention:p.intention,counterpart:p.counterpart,region:p.region,due:p.due,coverageBps:site.coverageBps})||start.at+site.duration!==time||p.due!==time||activation.key!==String(p.actor)||activation.priority!==priority||activation.source!=="explicit"||commitments.owner(p.actor)!==owner(p.actor))throw Error("Invalid contact search completion");
  const i=intentions.get(p.actor,p.intention),own=w.locate(p.actor);
  try{
   if(!i||i.status!=="pursuing"||time>=i.expiresAt||time<i.reviewAt||!eligible(own)||own.region!==p.region){
    resultEvent(p,"interrupted","searcher-no-longer-pursuing",[start.id,i?.lastEvent]);return;
   }
   const condition=site.condition?w.condition(site.region,site.condition):null;
   const draw=contactSearchDraw({world:w.id,actor:p.actor,counterpart:p.counterpart,intention:p.intention,at:start.at});
   // Authority checks actual target presence only at resolution. A failed
   // search exposes no target location, state, or private refusal reason.
   const target=w.locate(p.counterpart);
   if(site.condition&&condition?.value!==true||draw>=site.coverageBps||target.region!==p.region||!eligible(target)){
    const e=resultEvent(p,"not-found","no-contact-established",[start.id,i.lastEvent,condition?.lastEvent]);
    intentions.change({actor:p.actor,id:i.id,action:"attempt",reason:"search-unsuccessful",actionEvent:e.id,outcome:"failed",evidence:[e.id]});return;
   }
   const e=w.commitInteraction({expectedRevision:w.revision,region:p.region,interactionId:foundMechanism,batches:1n,roles:[{id:"searcher",template:own.template,state:own.state,count:1n,ranges:range(p.actor)},{id:"target",template:target.template,state:target.state,count:1n,ranges:range(p.counterpart)}],observation:true,reason:"Modeled contact following directed search",causes:anchors([start.id,i.lastEvent,condition?.lastEvent]),evidence:{directedContact:{version:1,actor:p.actor,counterpart:p.counterpart,startEvent:start.id,draw}}});
   // Search success establishes a contact, not understanding, agreement,
   // or goal satisfaction. Leave the pursuit available for its dispatcher.
   commitments.release(p.actor,owner(p.actor));
   if(agency)agency.dispatch({world:w,time,eventId:e.id,schedule});
  }finally{commitments.release(p.actor,owner(p.actor))}
 }});
 function start({actor,intentionId,expectedRevision=w.revision}){
  if(expectedRevision!==w.revision)throw Error("Stale contact search decision");
  if(!nat(actor)||!token(intentionId))throw Error("Invalid contact search request");
  const i=intentions.get(actor,intentionId),own=w.locate(actor),site=regions.get(i?.goal.region);
  if(!i||i.status!=="pursuing"||w.time<i.reviewAt||!nat(i.goal.counterpart)||!site||own.region!==site.region||!eligible(own))return {status:"unavailable"};
  const due=w.time+site.duration;
  if(due>=i.expiresAt||commitments.owner(actor)!==null||scheduler.pendingExplicit(id).some(t=>t.key===String(actor))||!commitments.canAcquire(actor,owner(actor),site.duration))return {status:"blocked"};
  if(!commitments.acquire(actor,owner(actor),site.duration))return {status:"blocked"};
  try{
   const p={version:1,actor,intention:i.id,counterpart:i.goal.counterpart,region:site.region,due,coverageBps:site.coverageBps};
   const e=w.recordParticipation({expectedRevision,region:site.region,activityId:startMechanism,template:own.template,state:own.state,ranges:range(actor),reason:"Individual begins directed contact search",causes:[i.lastEvent],evidence:{contactSearch:p}});
   scheduler.schedule(id,{key:String(actor),at:due,priority,payload:{actor,intention:i.id,counterpart:i.goal.counterpart,region:site.region,due,startEvent:e.id}});
   return {status:"started",event:e.id,due};
  }catch(e){commitments.release(actor,owner(actor));throw e}
 }
 return {configuration,start};
}
export {contactSearchDraw,directedContactPeer,installDirectedContactSearch};
