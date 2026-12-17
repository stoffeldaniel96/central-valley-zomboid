// Domain-neutral recurring obligation calendar and evidence classification.
// A schedule is not execution, compensation, a reservation or an excuse.
const nat=x=>typeof x==="bigint"&&x>=0n;
const pos=x=>nat(x)&&x>0n;
const event=x=>Number.isSafeInteger(x)&&x>0;
const token=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x;
function normalizeScheduledDuty(raw){
 if(!raw||Object.keys(raw).some(k=>!["id","agreement","obligor","obligee","firstDue","every","duration","until"].includes(k))||
    !token(raw.id)||!event(raw.agreement)||!nat(raw.obligor)||!nat(raw.obligee)||raw.obligor===raw.obligee||
    !nat(raw.firstDue)||!pos(raw.every)||!pos(raw.duration)||raw.duration>raw.every||
    raw.firstDue<raw.duration||!pos(raw.until)||raw.firstDue>=raw.until)throw Error("Invalid scheduled duty");
 return {id:raw.id,agreement:raw.agreement,obligor:raw.obligor,obligee:raw.obligee,firstDue:raw.firstDue,every:raw.every,duration:raw.duration,until:raw.until};
}
function scheduledDutyOccurrence(duty,due){
 if(!nat(due)||due<duty.firstDue||due>=duty.until||(due-duty.firstDue)%duty.every!==0n)throw Error("Invalid scheduled duty boundary");
 return {duty:duty.id,agreement:duty.agreement,obligor:duty.obligor,obligee:duty.obligee,sequence:(due-duty.firstDue)/duty.every,start:due-duty.duration,due};
}
// First not-yet-started occurrence in a bounded interval; no iteration
// through prior recurrences and no assumption that a past shift was missed.
function nextScheduledDuty(duty,{at,through,until=duty.until}){
 if(!nat(at)||!nat(through)||through<at||!nat(until)||until>duty.until)throw Error("Invalid duty anticipation interval");
 const first=duty.firstDue-duty.duration;
 const start=at<=first?first:first+((at-first+duty.every-1n)/duty.every)*duty.every;
 const due=start+duty.duration;
 return start<through&&due<until?scheduledDutyOccurrence(duty,due):null;
}
function scheduledDutyOutcome(occurrence,{started=null,fulfilled=null,interrupted=null}={}){
 if([started,fulfilled,interrupted].some(x=>x!==null&&(!event(x)||x<=occurrence.agreement))||
    fulfilled!==null&&interrupted!==null||
    interrupted!==null&&(started===null||interrupted<=started)||
    fulfilled!==null&&started!==null&&fulfilled<=started)throw Error("Invalid scheduled duty evidence");
 const status=fulfilled!==null?"fulfilled":interrupted!==null?"interrupted":started!==null?"started-unfulfilled":"not-started";
 return {occurrence:structuredClone(occurrence),status,started,fulfilled,interrupted};
}
export {normalizeScheduledDuty,scheduledDutyOccurrence,nextScheduledDuty,scheduledDutyOutcome};
