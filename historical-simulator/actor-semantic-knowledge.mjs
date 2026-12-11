// Sparse, event-backed actor recognition state. Baseline cohorts are immutable
// scenario assumptions; administrative overrides are not claims of consciousness.
const mechanism="shared.semantic-knowledge.v1",cmp=(a,b)=>a<b?-1:a>b?1:0;
const nat=x=>typeof x==="bigint"&&x>=0n;
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const exact=(x,ks)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const clone=x=>structuredClone(x);
const living=new Set(["susceptible","resistant","incubating","ill"]);
function sortedUnique(xs,valid,label){
 if(!Array.isArray(xs)||xs.length>4096||xs.some(x=>!valid(x))||new Set(xs).size!==xs.length)throw Error("Invalid "+label);
 return [...xs].sort(cmp);
}
class ActorSemanticKnowledge{
 #world;#corpus;#profile;#ranges=[];#overrides=new Map();#cursor=0;#capabilities;
 constructor({world,corpus,id="reference.semantic-knowledge",capabilities=[],cohorts=[]}){
  if(!world||!corpus||!token(id)||!Array.isArray(cohorts)||cohorts.length>4096)throw Error("Invalid semantic knowledge profile");
  this.#world=world;this.#corpus=corpus;
  const declared=sortedUnique(capabilities,token,"declared capabilities");this.#capabilities=new Set(declared);
  const seen=new Set(),rows=cohorts.map(c=>{
   if(!exact(c,["id","ranges","knowledge","capabilities"])||!token(c.id)||seen.has(c.id)||!Array.isArray(c.ranges)||!c.ranges.length)throw Error("Invalid semantic cohort");
   seen.add(c.id);const knowledge=sortedUnique(c.knowledge,x=>corpus.recognizes(x),"cohort concepts"),caps=sortedUnique(c.capabilities,x=>this.#capabilities.has(x),"cohort capabilities");
   const row={id:c.id,ranges:c.ranges.map(r=>{
    if(!exact(r,["start","end"])||!nat(r.start)||!nat(r.end)||r.end<=r.start||r.end>world.total)throw Error("Invalid semantic cohort range");
    return {start:r.start,end:r.end};
   }).sort((a,b)=>cmp(a.start,b.start)),knowledge,capabilities:caps};
   const state={id:c.id,knowledge:new Set(knowledge),capabilities:new Set(caps)};
   for(const r of row.ranges){if(this.#ranges.length>=100000)throw Error("Semantic cohort range limit");this.#ranges.push({...r,state})}
   return row;
  }).sort((a,b)=>cmp(a.id,b.id));
  this.#ranges.sort((a,b)=>cmp(a.start,b.start));
  for(let i=1;i<this.#ranges.length;i++)if(this.#ranges[i-1].end>this.#ranges[i].start)throw Error("Overlapping semantic cohorts");
  this.#profile={version:1,id,source:corpus.pin(),capabilities:declared,cohorts:rows};
 }
 boundTo(world){return world===this.#world}
 compatible(corpus){return JSON.stringify(corpus.pin())===JSON.stringify(this.#corpus.pin())&&JSON.stringify(corpus.normalized())===JSON.stringify(this.#corpus.normalized())}
 configuration(){return clone(this.#profile)}
 #actor(actor){if(!nat(actor)||actor>=this.#world.total||this.#world.locate(actor).template!=="human")throw Error("Invalid semantic actor");return this.#world.locate(actor)}
 #base(actor){let lo=0,hi=this.#ranges.length;while(lo<hi){const mid=(lo+hi)>>1;if(this.#ranges[mid].start<=actor)lo=mid+1;else hi=mid}const r=this.#ranges[lo-1];return r&&actor<r.end?r.state:null}
 #valid(kind,id){return kind==="concept"?this.#corpus.recognizes(id):kind==="capability"&&this.#capabilities.has(id)}
 #value(actor,kind,id){const row=this.#overrides.get(actor)?.get(kind+":"+id);if(row)return {known:row.known,sourceEvent:row.event,cohort:null};const base=this.#base(actor);return {known:(kind==="concept"?base?.knowledge:base?.capabilities)?.has(id)??false,sourceEvent:null,cohort:base?.id??null}}
 #ready(){if(this.#cursor!==this.#world.eventCount)throw Error("Semantic knowledge projection requires synchronization")}
 #normalize(raw){if(!exact(raw,["version","profile","actor","kind","id","known","previous",...(raw?.version===2?["instruction"]:[])])||![1,2].includes(raw.version)||raw.profile!==this.#profile.id||!nat(raw.actor)||!this.#valid(raw.kind,raw.id)||typeof raw.known!=="boolean"||!(raw.previous===null||Number.isSafeInteger(raw.previous)&&raw.previous>0))throw Error("Invalid semantic knowledge change");if(raw.version===2&&(raw.kind!=="concept"||raw.known!==true||!Number.isSafeInteger(raw.instruction)||raw.instruction<1))throw Error("Invalid learned concept change");return raw}
 sync({budget=2048,through=this.#world.eventCount}={}){
  if(!Number.isSafeInteger(budget)||budget<0||budget>100000||!Number.isSafeInteger(through)||through<this.#cursor||through>this.#world.eventCount)throw Error("Invalid semantic knowledge frontier");
  const rows=this.#world.events(this.#cursor,Math.min(budget,through-this.#cursor));
  for(const e of rows){
   if(e.id!==this.#cursor+1)throw Error("Semantic knowledge event gap");
   if(e.kind==="activity"&&e.activityId===mechanism&&e.evidence?.semanticKnowledge?.profile===this.#profile.id){
    const r=this.#normalize(e.evidence.semanticKnowledge),before=this.#value(r.actor,r.kind,r.id);
    if(!e.assessment||e.template!=="human"||e.count!==1n||e.ranges?.length!==1||e.ranges[0].start!==r.actor||e.ranges[0].end!==r.actor+1n||r.actor>=this.#world.total||!living.has(e.state)||before.known===r.known||before.sourceEvent!==r.previous||r.previous!==null&&(r.previous>=e.id||!e.causes.includes(r.previous)))throw Error("Invalid semantic knowledge history");
    if(r.version===2){this.#instruction(r.actor,r.id,r.instruction,e.id,e.at);if(!e.causes.includes(r.instruction)||r.previous!==null&&r.previous>=r.instruction)throw Error("Invalid learning chronology")}
    const map=this.#overrides.get(r.actor)??new Map();map.set(r.kind+":"+r.id,{known:r.known,event:e.id});this.#overrides.set(r.actor,map);
   }
   this.#cursor=e.id;
  }
  return {cursor:this.#cursor,complete:this.#cursor===through,work:rows.length};
 }
 #instruction(actor,id,source,before,at){
  const w=this.#world;
  if(!Number.isSafeInteger(source)||source<1||source>=before||source>w.eventCount)throw Error("Invalid instructional source");
  const e=w.events(source-1,1)[0],r=e?.evidence?.semanticInstruction;
  if(e?.id!==source||e.at!==at||e.kind!=="activity"||e.activityId!=="shared.semantic-instruction.v1"||!e.assessment||e.template!=="human"||e.count!==1n||e.ranges?.length!==1||e.ranges[0].start!==actor||e.ranges[0].end!==actor+1n||r?.version!==1||r.actor!==actor||r.concept!==id||r.knowledgeProfile!==this.#profile.id||r.corpusRevision!==this.#profile.source.revision||!Number.isSafeInteger(r.minExamples)||r.minExamples<1||r.minExamples>64||!Array.isArray(r.examples)||!Array.isArray(r.interpretations)||r.examples.length!==r.interpretations.length||r.examples.length<r.minExamples||r.examples.length>64||new Set(r.examples).size!==r.examples.length||new Set(r.interpretations).size!==r.interpretations.length)throw Error("Invalid actor-owned instructional source");
  const examples=new Set(r.examples);
  for(const link of r.interpretations){
   if(!Number.isSafeInteger(link)||link<1||link>=source||!e.causes.includes(link))throw Error("Invalid instructional interpretation cause");
   const i=w.events(link-1,1)[0],p=i?.evidence?.localSignal;
   if(i?.id!==link||i.kind!=="activity"||i.activityId!=="shared.local-signal.v1"||i.assessment||i.template!=="human"||i.count!==1n||i.ranges?.length!==1||i.ranges[0].start!==actor||i.ranges[0].end!==actor+1n||p?.phase!=="interpretation"||p.profile!==r.profile||p.sender!==r.instructor||p.recipient!==actor||p.interpretation?.status!=="unrecognized"||!examples.delete(p.expression)||!Number.isSafeInteger(p.expression)||p.expression<1||p.expression>=link)throw Error("Invalid instructional interpretation source");
   const x=w.events(p.expression-1,1)[0],a=x?.evidence?.sharedAction;
   if(a?.action!=="cogr.common-person/concept/speak-action"||a.actor!==r.instructor||a.parameters?.recipient!==actor||a.parameters?.meaning!==id||a.corpusRevision!==r.corpusRevision)throw Error("Invalid instructional expression source");
  }
  return e;
 }
 learnFromInstruction({actor,id,instruction,expectedRevision}){
  this.#ready();if(this.#world.revision!==expectedRevision)throw Error("Stale semantic knowledge change");
  this.#instruction(actor,id,instruction,this.#world.eventCount+1,this.#world.time);
  return this.#change({actor,kind:"concept",id,known:true,expectedRevision,instruction});
 }
 change({actor,kind,id,known,expectedRevision}){return this.#change({actor,kind,id,known,expectedRevision})}
 #change({actor,kind,id,known,expectedRevision,instruction=null}){
  this.#ready();const w=this.#world;if(w.revision!==expectedRevision)throw Error("Stale semantic knowledge change");
  const p=this.#actor(actor);if(!living.has(p.state)||!this.#valid(kind,id)||typeof known!=="boolean")throw Error("Invalid semantic knowledge change");
  const prior=this.#value(actor,kind,id);if(prior.known===known)return null;
  if(instruction!==null){this.#instruction(actor,id,instruction,w.eventCount+1,w.time);if(kind!=="concept"||known!==true||prior.sourceEvent!==null&&prior.sourceEvent>=instruction)throw Error("Invalid learning chronology")}
  const semanticKnowledge={version:instruction===null?1:2,profile:this.#profile.id,actor,kind,id,known,previous:prior.sourceEvent,...(instruction===null?{}:{instruction})};
  const e=w.recordAssessment({expectedRevision,region:p.region,activityId:mechanism,template:p.template,state:p.state,ranges:[{start:actor,end:actor+1n}],reason:instruction===null?"Explicit modeled semantic recognition state change":"Modeled instructional concept acquisition",causes:[prior.sourceEvent,instruction].filter(x=>x!==null).sort((a,b)=>a-b),evidence:{semanticKnowledge}});
  this.sync({budget:1});return e;
 }
 inspect(actor,kind,id){this.#ready();this.#actor(actor);if(!this.#valid(kind,id))throw Error("Unknown semantic knowledge identity");return this.#value(actor,kind,id)}
 // Return only requested identities; cost does not scale with the entire corpus.
 evidence(actor,requirements={}){
  this.#ready();return this.#evidence(actor,requirements);
 }
 evidenceBefore(actor,eventId,requirements={}){
  if(!Number.isSafeInteger(eventId)||eventId<1||eventId>this.#world.eventCount||this.#cursor!==eventId-1)throw Error("Semantic knowledge reconstruction requires exact pre-event frontier");
  return this.#evidence(actor,requirements);
 }
 #evidence(actor,{knowledge=[],capabilities=[]}={}){
  this.#actor(actor);
  const concepts=sortedUnique(knowledge,x=>this.#corpus.recognizes(x),"requested concepts"),caps=sortedUnique(capabilities,x=>this.#capabilities.has(x),"requested capabilities");
  const rows=[...concepts.map(id=>({kind:"concept",id,...this.#value(actor,"concept",id)})),...caps.map(id=>({kind:"capability",id,...this.#value(actor,"capability",id)}))];
  return {knowledge:new Set(rows.filter(r=>r.kind==="concept"&&r.known).map(r=>r.id)),capabilities:new Set(rows.filter(r=>r.kind==="capability"&&r.known).map(r=>r.id)),rows};
 }
 stats(){return {cursor:this.#cursor,cohortRanges:this.#ranges.length,overrideActors:this.#overrides.size,overrides:[...this.#overrides.values()].reduce((n,m)=>n+m.size,0)}}
}
export {ActorSemanticKnowledge};
