// Domain-neutral, event-projected individual intentions. An intention is
// neither an activity reservation nor an assertion of achieved outcome.
const mechanism="agency.intention.v1";
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const nat=x=>typeof x==="bigint"&&x>=0n;
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const event=x=>Number.isSafeInteger(x)&&x>0;
const links=xs=>[...new Set(xs)].sort(cmp);
const terminal=new Set(["fulfilled","abandoned","expired"]);
const copy=x=>structuredClone(x);
const fields={form:["goal","motivation","expiresAt"],review:["reviewAt","disposition"],attempt:["actionEvent","outcome"],fulfill:["actionEvent"],abandon:[],expire:[]};
function validateActionEvidence(world,p,prior,at){
 if(p.actionEvent===undefined)return;
 const e=world.events(p.actionEvent-1,1)[0];
 const recognized=p.action==="fulfill"&&prior.lastAttempt?.event===p.actionEvent&&prior.lastAttempt.outcome==="succeeded";
 if(!e||!recognized&&(e.id<=prior.lastEvent||e.at<prior.updatedAt)||e.at>at||e.assessment||e.activityId===mechanism||!e.ranges?.some(r=>r.start<=p.actor&&p.actor<r.end)&&!e.participants?.some(r=>r.ranges?.some(q=>q.start<=p.actor&&p.actor<q.end)))throw Error("Intention action evidence does not identify recent actor action");
}
function goal(g){
 if(!g||!token(g.kind)||!token(g.target)||Object.keys(g).some(k=>!["kind","target","counterpart","region"].includes(k))||g.counterpart!==undefined&&!nat(g.counterpart)||g.region!==undefined&&!token(g.region))throw Error("Invalid intention goal");
 return copy(g);
}
function transition(prior,p,at,id){
 if(!Object.hasOwn(fields,p.action)||Object.keys(p).some(k=>!["actor","id","action","reason","evidence","version","previous",...fields[p.action]].includes(k))||!nat(p.actor)||!token(p.id)||!token(p.reason)||!Array.isArray(p.evidence)||p.evidence.length>64||p.evidence.some(e=>!event(e)||e>=id))throw Error("Invalid intention transition");
 if(p.action==="form"){
  if(prior||p.previous!==undefined||!nat(p.expiresAt)||p.expiresAt<=at||!token(p.motivation)||p.goal?.counterpart===p.actor)throw Error("Invalid intention formation");
  return {actor:p.actor,id:p.id,goal:goal(p.goal),motivation:p.motivation,formedAt:at,expiresAt:p.expiresAt,updatedAt:at,lastEvent:id,status:"formed",attempts:0,reviewAt:at};
 }
 if(!prior||terminal.has(prior.status)||p.previous!==prior.lastEvent||at<prior.updatedAt)throw Error("Invalid intention predecessor");
 if(p.action!=="expire"&&at>=prior.expiresAt)throw Error("Intention expired");
 let row={...prior,updatedAt:at,lastEvent:id};
 switch(p.action){
  case "review":
   if(at<prior.reviewAt||!nat(p.reviewAt)||p.reviewAt<at||p.reviewAt>=prior.expiresAt||!["pursuing","deferred"].includes(p.disposition))throw Error("Invalid intention review");
   row={...row,status:p.disposition,reviewAt:p.reviewAt};break;
  case "attempt":
   if(prior.status!=="pursuing"||at<prior.reviewAt||!event(p.actionEvent)||!p.evidence.includes(p.actionEvent)||!["failed","progress","succeeded"].includes(p.outcome))throw Error("Invalid intention attempt");
   row={...row,status:"formed",attempts:prior.attempts+1,lastAttempt:{event:p.actionEvent,outcome:p.outcome,at},reviewAt:at};break;
  case "fulfill":
   if(!event(p.actionEvent)||!p.evidence.includes(p.actionEvent))throw Error("Missing intention fulfillment evidence");
   row={...row,status:"fulfilled",outcomeEvent:p.actionEvent};break;
  case "abandon":row.status="abandoned";break;
  case "expire":if(at<prior.expiresAt)throw Error("Premature intention expiration");row.status="expired";break;
  default:throw Error("Unknown intention transition");
 }
 return row;
}
class IntentionState{
 #world;#cursor=0;#rows=new Map();#active=new Map();#activeIds=new Map();#history=new Map();#max;
 constructor(world,{maxActivePerActor=16}={}){if(!Number.isSafeInteger(maxActivePerActor)||maxActivePerActor<1||maxActivePerActor>128)throw Error("Invalid intention budget");this.#world=world;this.#max=maxActivePerActor}
 #key(actor,id){return actor+":"+id}
 #apply(e){
  const p=e.evidence?.intention,k=this.#key(p?.actor,p?.id),prior=this.#rows.get(k);
  if(p?.version!==1||e.assessment!==true||e.count!==1n||e.ranges?.length!==1||e.ranges[0].start!==p.actor||e.ranges[0].end!==p.actor+1n||p.evidence?.some(n=>!e.causes.includes(n))||prior&&!e.causes.includes(prior.lastEvent))throw Error("Invalid historical intention attribution");
  const next=transition(prior,p,e.at,e.id);if(p.goal?.counterpart!==undefined)this.#world.locate(p.goal.counterpart);validateActionEvidence(this.#world,p,prior,e.at);const n=this.#active.get(p.actor)??0;
  if(!prior&&n>=this.#max)throw Error("Intention budget exceeded");
  const history=this.#history.get(k)??[];history.push(e.id);this.#history.set(k,history);
  this.#rows.set(k,next);if(!prior){this.#active.set(p.actor,n+1);const ids=this.#activeIds.get(p.actor)??new Set();ids.add(p.id);this.#activeIds.set(p.actor,ids)}else if(terminal.has(next.status)){this.#active.set(p.actor,n-1);this.#activeIds.get(p.actor).delete(p.id)}
 }
 sync(){const page=this.#world.mechanismEvents(this.#cursor,[mechanism]);for(const e of page.events){this.#apply(e);this.#cursor=e.id}this.#cursor=page.next}
 get(actor,id){this.sync();return copy(this.#rows.get(this.#key(actor,id))??null)}
 active(actor){this.sync();return [...(this.#activeIds.get(actor)??[])].sort(cmp).map(id=>copy(this.#rows.get(this.#key(actor,id))))}
 due(actor,at=this.#world.time){if(!nat(at)||at!==this.#world.time)throw Error("Invalid intention review time");return this.active(actor).filter(r=>at>=r.reviewAt||at>=r.expiresAt)}
 lastEventBefore(actor,id,before){
  this.sync();if(!event(before)||before>this.#world.eventCount+1)throw Error("Invalid intention historical boundary");
  const rows=this.#history.get(this.#key(actor,id))??[];let lo=0,hi=rows.length;
  while(lo<hi){const mid=(lo+hi)>>1;if(rows[mid]<before)lo=mid+1;else hi=mid}
  return lo?rows[lo-1]:null;
 }
 configuration(){return {version:1,maxActivePerActor:this.#max}}
 change(request,{expectedRevision=this.#world.revision}={}){
  const w=this.#world;this.sync();if(expectedRevision!==w.revision)throw Error("Stale intention decision");
  if(!request||Object.hasOwn(request,"version")||Object.hasOwn(request,"previous"))throw Error("Invalid intention request");
  const {actor,id,action}=request,prior=this.#rows.get(this.#key(actor,id));
  if(request.evidence!==undefined&&!Array.isArray(request.evidence))throw Error("Invalid intention evidence");
  const p={...copy(request),version:1,evidence:links(request.evidence??[]),...(prior?{previous:prior.lastEvent}:{})};
  if(action==="form"&&(this.#active.get(actor)??0)>=this.#max)throw Error("Intention budget exceeded");
  transition(prior,p,w.time,w.eventCount+1);
  if(p.goal?.counterpart!==undefined)w.locate(p.goal.counterpart);
  validateActionEvidence(w,p,prior,w.time);
  const person=w.locate(actor),e=w.recordAssessment({expectedRevision,region:person.region,activityId:mechanism,template:person.template,state:person.state,ranges:[{start:actor,end:actor+1n}],reason:"Actor-attributed intention "+action,causes:links([...p.evidence,...(prior?[prior.lastEvent]:[])]),evidence:{intention:p}});
  this.sync();return {event:e.id,intention:this.get(actor,id)};
 }
}
export {IntentionState};
