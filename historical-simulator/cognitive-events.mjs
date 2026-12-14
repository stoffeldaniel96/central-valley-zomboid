// Journal-triggered internal choices for exact actors. One scan frontier,
// one continuation task; no tick loop per person or global population scan.
import {chooseCognitiveOperation,replayCognitiveChoice} from "./cognitive-cycle.mjs";
import {encodeCheckpoint} from "./checkpoint-codec.mjs";
const cmp=(a,b)=>a<b?-1:a>b?1:0,nat=x=>typeof x==="bigint"&&x>=0n,token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,95}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const clone=x=>structuredClone(x),canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort(cmp).map(k=>[k,canonical(x[k])])):x;
const fingerprint=x=>encodeCheckpoint(canonical(x)),same=(a,b)=>fingerprint(a)===fingerprint(b);
const exact=(x,ks)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const living=new Set(["susceptible","resistant","incubating","ill"]);
const single=e=>e.kind==="activity"&&e.template==="human"&&e.count===1n&&e.ranges?.length===1&&nat(e.ranges[0].start)&&e.ranges[0].end===e.ranges[0].start+1n;
function installCognitiveEvents(scheduler,{id,from,operations,triggerProfile,activities,discover,appraise,prepare=()=>true,pageSize=64,priority=5,releasePriority=0,commitments=null,channels=["attention"],duration=1n}){
 const w=scheduler.world;
 if(!token(id)||!Number.isSafeInteger(from)||from<0||from>w.eventCount||!token(triggerProfile)||!Array.isArray(activities)||!activities.length||activities.length>64||new Set(activities).size!==activities.length||activities.some(x=>!token(x))||!Array.isArray(operations)||!operations.length||operations.length>32||typeof discover!=="function"||typeof appraise!=="function"||typeof prepare!=="function"||!Number.isSafeInteger(pageSize)||pageSize<1||pageSize>2048||!Number.isSafeInteger(priority)||!Number.isSafeInteger(releasePriority)||releasePriority>=priority||!nat(duration)||duration===0n||!Array.isArray(channels)||!channels.length||channels.length>32||new Set(channels).size!==channels.length||channels.some(x=>!token(x))||commitments!==null&&!commitments.boundTo(w))throw Error("Invalid cognitive event profile");
 const rule="shared.cognitive-events."+id,owner=rule,watched=new Set(activities),configuredChannels=[...channels].sort(cmp);
 const config={version:1,id,from,triggerProfile,activities:[...watched].sort(cmp),pageSize,priority,releasePriority,commitment:commitments===null?null:{channels:configuredChannels,duration},operations:operations.map(({id,version,configuration})=>({id,version,configuration:clone(configuration)})).sort((a,b)=>cmp(a.id,b.id))},pin=fingerprint(config);
 let state={cursor:from,continuing:false,matched:0,blocked:0,expired:0,choices:0,lastDecision:null};
 const active=new Map();
 const task=(key,at,priority,payload)=>({key,at,priority,payload});
 const continuation=(schedule,time)=>{state.continuing=true;schedule(rule,task("continue",time,priority,{phase:"continue"}))};
 const releaseTask=(actor,due)=>task("release."+actor,due,releasePriority,{phase:"release",actor});
 function fresh(revision,time,count){if(w.revision!==revision||w.time!==time||w.eventCount!==count)throw Error("Cognitive event preview mutated world")}
 function scan(time,schedule){
  const page=w.events(state.cursor,Math.min(pageSize,w.eventCount-state.cursor));
  for(const e of page){
   if(e.id!==state.cursor+1)throw Error("Cognitive event journal gap");
   if(!single(e)||!watched.has(e.activityId)||e.activityId==="shared.cognitive-choice.v1"&&e.evidence?.cognitiveChoice?.profile===id){state.cursor=e.id;continue}
   const actor=e.ranges[0].start,p=w.locate(actor);
   // No retroactive cognitive action. Delayed media is a separate arrival
   // event, not a reason to rewrite an earlier actor's subjective history.
   if(e.at!==time||p.template!=="human"||!living.has(p.state)){state.expired++;state.cursor=e.id;continue}
   const rev=w.revision,count=w.eventCount;
   const ready=prepare({actor,at:time,revision:rev,event:clone(e)});fresh(rev,time,count);
   if(typeof ready!=="boolean")throw Error("Invalid cognitive event preparation");
   if(!ready){continuation(schedule,time);return}
   const offers=discover({actor,at:time,revision:rev,event:clone(e)});fresh(rev,time,count);
   if(!Array.isArray(offers)||offers.length>64||offers.some(o=>!Array.isArray(o.causes)||!o.causes.includes(e.id)))throw Error("Cognitive event offers require trigger cause");
   state.cursor=e.id;
   if(!offers.length)continue;
   state.matched++;
   // Use the existing whole-person/channel compatibility authority.
   // A blocked transient concern is not queued or fabricated as experience.
   if(commitments!==null&&!commitments.acquireChannels(actor,owner,duration,configuredChannels)){state.blocked++;continue}
   let choice;
   try{
    choice=chooseCognitiveOperation({world:w,actor,profile:id,operations,discover:()=>offers,appraise:x=>appraise({...x,trigger:{eventId:e.id,activity:e.activityId}}),expectedRevision:rev});
   }catch(err){if(commitments!==null)commitments.releaseChannels(actor,owner);throw err}
   if(choice){state.choices++;state.lastDecision=choice.record.id}
   if(commitments!==null){
    if(choice?.decision.selected!==null&&choice?.decision.selected!==undefined){
     const due=time+duration;active.set(actor,due);schedule(rule,releaseTask(actor,due));
    }else commitments.releaseChannels(actor,owner);
   }
   // One actual decision per activation, so cooperative work accounting
   // remains bounded even when a page contains many actionable events.
   break;
  }
  if(state.cursor<w.eventCount)continuation(schedule,time);
 }
 function validate(saved){
  if(!exact(saved,["state","active"])||!exact(saved.state,Object.keys(state))||!Number.isSafeInteger(saved.state.cursor)||saved.state.cursor<from||saved.state.cursor>w.eventCount||typeof saved.state.continuing!=="boolean"||["matched","blocked","expired","choices"].some(k=>!Number.isSafeInteger(saved.state[k])||saved.state[k]<0)||saved.state.matched+saved.state.expired>saved.state.cursor-from||saved.state.blocked+saved.state.choices!==saved.state.matched||!Array.isArray(saved.active)||new Set(saved.active.map(x=>x.actor)).size!==saved.active.length||commitments===null&&saved.active.length)throw Error("Invalid cognitive event checkpoint");
  const d=saved.state.lastDecision;
  if((d===null)!==(saved.state.choices===0))throw Error("Invalid cognitive event decision frontier");
  if(d!==null){
   const e=w.events(d-1,1)[0];if(e?.id!==d||e.evidence?.cognitiveChoice?.profile!==id||e.evidence.cognitiveChoice.openingEventCount<from)throw Error("Invalid cognitive event decision witness");
   replayCognitiveChoice(w,d,operations);
  }
  for(const x of saved.active){
   const c=commitments?.channelCommitment(x.actor,owner);
   if(!exact(x,["actor","due"])||!nat(x.actor)||!nat(x.due)||x.due<w.time||!c||c.expectedUntil!==x.due||!same(c.channels,configuredChannels))throw Error("Invalid cognitive channel commitment checkpoint");
  }
 }
 scheduler.register({id:rule,
  plan:({world,time})=>!state.continuing&&state.cursor<world.eventCount?[task("journal",time,priority,{phase:"journal"})]:[],
  saveState:()=>({pin,state:clone(state),active:[...active].sort((a,b)=>cmp(a[0],b[0])).map(([actor,due])=>({actor,due}))}),
  loadState:s=>{if(s?.pin!==pin)throw Error("Incompatible cognitive event profile");validate({state:s.state,active:s.active});state=clone(s.state);active.clear();for(const x of s.active)active.set(x.actor,x.due)},
  execute({world,time,activation,schedule}){
   if(world!==w)throw Error("Foreign cognitive event scheduler");
   const phase=activation.payload?.phase;
   if(phase==="release"){
    const actor=activation.payload.actor;if(activation.key!=="release."+actor||active.get(actor)!==time||!commitments?.releaseChannels(actor,owner))throw Error("Invalid cognitive release");active.delete(actor);return;
   }
   if(phase==="journal"){
    if(activation.key!=="journal"||state.continuing||state.cursor>=w.eventCount)throw Error("Invalid cognitive journal wake");
   }else if(phase==="continue"){
    if(activation.key!=="continue"||!state.continuing)throw Error("Invalid cognitive continuation");state.continuing=false;
   }else throw Error("Unknown cognitive event activation");
   scan(time,schedule);
  }
 });
 return Object.freeze({configuration:()=>clone(config),state:()=>({...clone(state),active:[...active].sort((a,b)=>cmp(a[0],b[0])).map(([actor,due])=>({actor,due}))}),replay:eventId=>replayCognitiveChoice(w,eventId,operations)});
}
export {installCognitiveEvents};
