import { HistoryJournal } from "./history-journal.mjs";
import { intersectMembers } from "./membership-locality.mjs";
import { selectExact } from "./selection.mjs";
import { DeadlineIndex } from "./deadlines.mjs";
import { historicalContract } from "./history-model.mjs";
import { recordEventId, initialResidueState, prepareResidueChange } from "./residue-lifecycle.mjs";
import { OwnershipIndex, findOwnedRun } from "./ownership.mjs";
import { lifecycleSchema, lifecycleAllows, lifecycleReserves, lifecycleEqual, lifecycleDrain, lifecycleDeadline, lifecycleExhausted, lifecycleMeasurements } from "./lifecycle.mjs";

// H2 macro-first identity ranges; counts are BigInt, end exclusive.

function quantity(v,label="quantity"){if(typeof v==="number"&&!Number.isSafeInteger(v))throw new RangeError(`Unsafe ${label}`);if(typeof v!=="bigint"&&typeof v!=="number"&&!(typeof v==="string"&&/^\d+$/.test(v)))throw new TypeError(`Invalid ${label}`);const n=BigInt(v);if(n<0n)throw new RangeError(`Negative ${label}`);return n}

function name(v,label="name"){if(typeof v!=="string"||!v.trim())throw new TypeError(`Invalid ${label}`);return v}

function normalize(runs){const result=[];for(const r of runs.sort((a,b)=>a.start<b.start?-1:a.start>b.start?1:0)){const last=result.at(-1);if(last&&last.end>r.start)throw new Error("Overlapping entity ranges");if(last&&last.end===r.start&&last.state===r.state&&last.template===r.template&&lifecycleEqual(last.reserves,r.reserves))last.end=r.end;else result.push({...r})}return result}

function take(runs,count,predicate=()=>true){const selected=[],rest=[];let remaining=count;for(const r of runs){if(remaining>0n&&predicate(r)){const len=r.end-r.start,n=remaining<len?remaining:len;selected.push({...r,end:r.start+n});if(n<len)rest.push({...r,start:r.start+n});remaining-=n}else rest.push({...r})}return {selected,rest,remaining}}

function structuredCopy(v){if(Array.isArray(v))return v.map(structuredCopy);if(v&&typeof v==="object")return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,structuredCopy(x)]));return v}


// Detail values are plain deterministic data, not executable providers.
function detailData(v,depth=0){
  if(depth>32)throw new Error("Detail nesting limit");
  if(v===null||typeof v==="string"||typeof v==="boolean"||typeof v==="bigint"||(typeof v==="number"&&Number.isFinite(v)))return v;
  if(Array.isArray(v))return v.map(x=>detailData(x,depth+1));
  if(!v||typeof v!=="object"||![Object.prototype,null].includes(Object.getPrototypeOf(v)))throw new Error("Invalid detail data");
  return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,detailData(x,depth+1)]));
}
function detailEqual(a,b){
  if(a===b)return true;
  if(!a||!b||typeof a!=="object"||typeof b!=="object"||Array.isArray(a)!==Array.isArray(b))return false;
  const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&detailEqual(a[k],b[k]));
}

function groupUnion(ranges){
  const out=[];
  for(const r of [...ranges].sort((a,b)=>a.start<b.start?-1:a.start>b.start?1:0)){
    if(typeof r.start!=="bigint"||typeof r.end!=="bigint"||r.start<0n||r.end<=r.start)throw Error("Invalid group range");
    const last=out.at(-1);
    if(last&&last.end>r.start)throw Error("Overlapping group membership");
    if(last&&last.end===r.start)last.end=r.end;else out.push({start:r.start,end:r.end});
  }
  return out;
}
function groupIntersection(a,b){
  const out=[];let i=0,j=0;
  while(i<a.length&&j<b.length){
    const x=a[i],y=b[j],start=x.start>y.start?x.start:y.start,end=x.end<y.end?x.end:y.end;
    if(start<end)out.push({start,end});
    if(x.end<=y.end)i++;else j++;
  }
  return out;
}
function groupSize(ranges){return ranges.reduce((n,r)=>n+r.end-r.start,0n)}
function groupPlan(groups,{kind,fromGroup,toGroup,ranges}){
  if(fromGroup===toGroup||fromGroup===null&&toGroup===null||!ranges.length)throw Error("Invalid group change");
  const from=fromGroup===null?null:groups.get(fromGroup),to=toGroup===null?null:groups.get(toGroup);
  if((fromGroup!==null&&from?.kind!==kind)||(toGroup!==null&&to?.kind!==kind))throw Error("Invalid group family");
  const selected=groupUnion(ranges),count=groupSize(selected);
  for(const g of groups.values())if(g.kind===kind){
    const n=groupSize(groupIntersection(g.ranges,selected));
    if(g===from?n!==count:n!==0n)throw Error("Group change membership mismatch");
  }
  return {from,to,removed:from?selectExact(from.ranges,selected).rest:null,added:to?groupUnion([...to.ranges,...selected]):null};
}

class MacroWorld {
  #id; #root; #nodes=new Map(); #owners=new OwnershipIndex(); #deadlines=new DeadlineIndex(); #lifecycleStats={leafReindexes:0,leafMaterializations:0,deadlineLeaves:0}; #changes; #events; #historyOptions; #compactTurn=0; #archiveTurn=0; #total=0n;
  #templates=new Map(); #groups=new Map(); #details=new Map(); #detailProfiles=new Map(); #resources=new Map(); #conditions=new Map(); #revision=0; #effectRevision=0; #time=0n; #historyContract=null; #residueStates=new Map(); #conditionJournal=null; #groupJournal=null; #resourceJournal=null; #lifecyclePhase=null; #plannerToken=null; #plannerReading=false; #optionalReading=false;

  constructor({id,root="world",count,initialState="living",templates,populations,historyPageRows=256,historyCachePages=2}){
    this.#historyOptions={pageRows:historyPageRows,cachePages:historyCachePages};
    this.#events=new HistoryJournal(this.#historyOptions);this.#changes=new HistoryJournal(this.#historyOptions);
    this.#id=name(id,"world id"); this.#root=name(root,"root");
    if(populations!==undefined && count!==undefined) throw new Error("Use populations or legacy count, not both");
    if(templates===undefined && populations===undefined) templates=[{id:"human",tags:["organism","animal","human"]}];
    if(!Array.isArray(templates)||!templates.length) throw new Error("Templates required");
    for(const t of templates){
      const key=name(t.id,"template id");
      if(this.#templates.has(key)) throw new Error("Duplicate template");
      let states=null;
      if(t.states!==undefined){
        if(!Array.isArray(t.states)||!t.states.length) throw new Error("Invalid template states");
        states=new Set(t.states.map(s=>name(s,"state")));
        if(states.size!==t.states.length) throw new Error("Duplicate template state");
      }
      const tags=t.tags??[];
      if(!Array.isArray(tags)) throw new Error("Invalid template tags");
      const normalizedTags=[...new Set(tags.map(tag=>name(tag,"tag")))].sort();
      const creationStates=t.creationStates??[];
      if(!Array.isArray(creationStates)||creationStates.some(s=>typeof s!=="string"||!s.trim()||(states&&!states.has(s))))throw new Error("Invalid creation states");
      this.#templates.set(key,{id:key,states,tags:normalizedTags,creationStates:[...new Set(creationStates)],lifecycle:lifecycleSchema(t.lifecycle,states)});
    }
    if(populations===undefined) populations=[{template:"human",count,state:initialState}];
    if(!Array.isArray(populations)) throw new Error("Invalid populations");
    const runs=[];
    for(const p of populations){
      const template=name(p.template,"template"),state=name(p.state,"state"),n=quantity(p.count);
      this.#checkState(template,state);
      if(n){const life=this.#templates.get(template).lifecycle; runs.push({start:this.#total,end:this.#total+n,template,state,...(life?{reserves:lifecycleReserves(life,state)}:{})});}
      this.#total+=n;
    }
    const rootNode={id:root,kind:"world",parent:null,children:[],runs:[],at:0n,order:[]};this.#nodes.set(root,rootNode);this.#writeRuns(rootNode,normalize(runs));
    if(this.#total)this.#owners.assign(0n,this.#total,root);
  }

  // Versioned authoritative state; indexes are deliberately derived on load.
  // Pin mutable state and the committed journal prefixes synchronously.
  // Later appends cannot enter this capture. Journal rows are immutable;
  // representation maintenance may move them but never changes their data.
  checkpointParts(){this.#assertWritable();
    const counts=Object.freeze({events:this.#events.length,changes:this.#changes.length});
    const state=structuredCopy({format:"macro-world",version:1,id:this.#id,root:this.#root,total:this.#total,time:this.#time,revision:this.#revision,effectRevision:this.#effectRevision,
      templates:this.templates(),nodes:[...this.#nodes.values()],events:[],changes:[],
      resources:[...this.#resources].flatMap(([region,stocks])=>[...stocks].map(([id,s])=>({region,id,...s}))),
      conditions:[...this.#conditions].map(([key,s])=>({key,...s})),groups:[...this.#groups.values()],
      profiles:[...this.#detailProfiles],details:[...this.#details].map(([id,profiles])=>[id,[...profiles]]),...(this.#historyContract?{historyContract:this.#historyContract}:{})});
    const readJournal=(name,start,count)=>{
      if(!Object.hasOwn(counts,name)||!Number.isSafeInteger(start)||start<0||
         !Number.isSafeInteger(count)||count<0||start>counts[name]||count>counts[name]-start)
        throw RangeError("Invalid captured journal range");
      const journal=name==="events"?this.#events:this.#changes;
      const rows=Array.from(journal.range(start,start+count),structuredCopy);
      if(rows.length!==count)throw Error("Incomplete captured journal range");
      return rows;
    };
    const referenceJournal=(name,start,count)=>{
      if(!Object.hasOwn(counts,name)||!Number.isSafeInteger(start)||start<0||
         !Number.isSafeInteger(count)||count<0||start>counts[name]||count>counts[name]-start)
        throw RangeError("Invalid captured journal range");
      return (name==="events"?this.#events:this.#changes).externalReference(start,count);
    };
    return {state,counts,readJournal,referenceJournal};
  }
  checkpoint(){this.#assertWritable();
    const {state,counts,readJournal}=this.checkpointParts();
    state.events=readJournal("events",0,counts.events);
    state.changes=readJournal("changes",0,counts.changes);
    return state;
  }
  static fromCheckpoint(snapshot,{historyPageRows=256,historyCachePages=2}={}){
    const s=structuredCopy(snapshot),options={pageRows:historyPageRows,cachePages:historyCachePages};
    if(!s||s.format!=="macro-world"||s.version!==1)throw Error("Unsupported macro checkpoint");
    for(const k of ["events","changes"])if(!Array.isArray(s[k]))throw Error("Invalid checkpoint "+k);
    return MacroWorld.#restore(s,HistoryJournal.from(s.events,options),HistoryJournal.from(s.changes,options),options);
  }
  // The source is a trusted immutable snapshot adapter; every row is
  // still checked by the shared authoritative validator before return.
  static fromCheckpointParts(parts,{historyPageRows=256,historyCachePages=2}={}){
    const s=structuredCopy(parts?.state),options={pageRows:historyPageRows,cachePages:historyCachePages};
    if(!s||s.format!=="macro-world"||s.version!==1||!Array.isArray(s.events)||s.events.length||
       !Array.isArray(s.changes)||s.changes.length||typeof parts.readJournal!=="function")
      throw Error("Invalid macro checkpoint parts");
    const make=name=>HistoryJournal.fromSource({count:parts.counts?.[name],
      read:(start,n)=>structuredCopy(parts.readJournal(name,start,n)),
      reference:typeof parts.referenceJournal==="function"?(start,n)=>parts.referenceJournal(name,start,n):null},options);
    return MacroWorld.#restore(s,make("events"),make("changes"),options);
  }
  static #restore(s,events,changes,{pageRows:historyPageRows,cachePages:historyCachePages}){
    for(const k of ["templates","nodes","resources","conditions","groups","profiles","details"])if(!Array.isArray(s[k]))throw Error("Invalid checkpoint "+k);
    const integer=(v,label)=>{if(!Number.isSafeInteger(v)||v<0)throw Error("Invalid "+label);return v};
    const bigint=(v,label)=>{if(typeof v!=="bigint"||v<0n)throw Error("Invalid "+label);return v};
    const total=bigint(s.total,"total"),time=bigint(s.time,"time"),revision=integer(s.revision,"revision"),effect=integer(s.effectRevision,"effect revision");
    if(effect!==changes.length||revision<effect||effect<events.length)throw Error("Invalid checkpoint revisions");
    const templates=s.templates.map(t=>({...t,states:t.states??undefined,lifecycle:t.lifecycle?{...t.lifecycle,requirements:t.lifecycle.requirements.map(q=>({...q,resource:q.resource??undefined}))}:undefined}));
    const w=new MacroWorld({id:s.id,root:s.root,templates,populations:[],historyPageRows,historyCachePages});
    w.#nodes.clear();w.#owners=new OwnershipIndex();w.#deadlines=new DeadlineIndex();w.#total=total;w.#time=time;
    for(const n of s.nodes){
      name(n.id,"container");name(n.kind,"container kind");
      if(w.#nodes.has(n.id)||!Array.isArray(n.children)||!Array.isArray(n.runs)||!Array.isArray(n.order)||bigint(n.at,"reserve timestamp")>time||n.children.length&&n.runs.length)throw Error("Invalid checkpoint container");
      w.#nodes.set(n.id,n);
    }
    const root=w.#node(s.root);if(root.parent!==null||root.order.length||root.kind!=="world")throw Error("Invalid checkpoint root");
    const visited=new Set(),stack=[root],ownership=[];
    while(stack.length){
      const n=stack.pop();if(visited.has(n.id))throw Error("Cyclic or duplicate container");visited.add(n.id);
      for(let i=n.children.length-1;i>=0;i--){
        const child=w.#node(n.children[i]);
        if(child.parent!==n.id||!detailEqual(child.order,[...n.order,i]))throw Error("Invalid container hierarchy");
        stack.push(child);
      }
      let previous=0n;
      for(const r of n.runs){
        const start=bigint(r.start,"range start"),end=bigint(r.end,"range end");
        if(start<previous||end<=start||end>total)throw Error("Invalid checkpoint range");
        previous=end;w.#checkState(r.template,name(r.state,"state"));
        const life=w.#templates.get(r.template).lifecycle;
        if(life){
          const active=life.requirements.filter(q=>q.states.includes(r.state));
          if(!r.reserves||Object.keys(r.reserves).length!==active.length||active.some(q=>typeof r.reserves[q.id]!=="bigint"||r.reserves[q.id]<=0n||r.reserves[q.id]>q.capacity))throw Error("Invalid checkpoint reserves");
          const d=lifecycleDeadline(life,r.state,r.reserves);
          if(d!==null&&n.at+d<=time)throw Error("Unsettled checkpoint lifecycle deadline");
        }else if(r.reserves!==undefined)throw Error("Unexpected checkpoint reserves");
        ownership.push({start,end,region:n.id});
      }
      if(!n.children.length){
        // Preserve lazy snapshots and absolute deadline times without draining.
        let earliest=null;
        for(const r of n.runs){const d=lifecycleDeadline(w.#templates.get(r.template).lifecycle,r.state,r.reserves);if(d!==null&&(earliest===null||d<earliest))earliest=d}
        if(earliest!==null)w.#deadlines.set(n.id,n.at+earliest,n.order);
      }
    }
    if(visited.size!==w.#nodes.size)throw Error("Unreachable checkpoint container");
    ownership.sort((a,b)=>a.start<b.start?-1:a.start>b.start?1:0);
    let end=0n;for(const r of ownership){if(r.start!==end)throw Error("Checkpoint ownership gap or overlap");w.#owners.assign(r.start,r.end,r.region);end=r.end}
    if(end!==total)throw Error("Checkpoint population mismatch");
    if(s.historyContract!==undefined)w.bindHistoryContract(s.historyContract);
    let last=0n,i=0;
    // Iterate contiguous pages rather than random-get per row; a
    // zero-sized decoded cache must not cause a decode for every row.
    for(const e of events){
      if(e.id!==++i||bigint(e.at,"event time")<last||e.at>time)throw Error("Invalid checkpoint ledger order");
      name(e.kind,"event kind");name(e.reason,"reason");last=e.at;
      for(const refs of [e.causes,e.opportunity?.causes])if(refs!==undefined&&(!Array.isArray(refs)||refs.some(id=>!Number.isSafeInteger(id)||id<1||id>=e.id)))throw Error("Invalid checkpoint causal reference");
    }
    // Replay only changed residue states from their authoritative events.
    // Validate provenance, legal lifecycle, before/after values and causes.
    for(const e of events)if(e.kind==="residue-change"){
      const source=recordEventId(e.recordId);
      if(source>=e.id)throw Error("Invalid residue source order");
      const before=w.#residueStates.get(e.recordId)??initialResidueState({id:e.recordId,contract:w.#historyContract,event:events.get(source-1)});
      const expected=prepareResidueChange({contract:w.#historyContract,id:e.recordId,before,action:e.action,toSite:e.toSite,amount:e.amount,eventId:e.id});
      const actual=Object.fromEntries(Object.entries(e).filter(([k])=>!["id","at","kind","reason","causes"].includes(k)));
      if(!detailEqual(expected,actual)||!e.causes?.includes(source)||!e.causes?.includes(before.lastEvent))throw Error("Residue ledger mismatch");
      w.#residueStates.set(e.recordId,expected.after);
    }
    const checkEvent=id=>{if(id!==null&&(!Number.isSafeInteger(id)||id<1||id>events.length))throw Error("Invalid checkpoint event reference")};
    for(const e of changes){if(!Array.isArray(e.regions)||typeof e.topology!=="boolean"||typeof e.global!=="boolean"||e.regions.some(id=>!w.#nodes.has(id)))throw Error("Invalid change journal")}
    for(const r of s.resources){
      if(w.#node(r.region).children.length)throw Error("Invalid checkpoint stock owner");
      name(r.id,"stock id");name(r.unit,"unit");bigint(r.amount,"stock");checkEvent(r.lastEvent);
      if(!w.#resources.has(r.region))w.#resources.set(r.region,new Map());const stocks=w.#resources.get(r.region);
      if(stocks.has(r.id))throw Error("Duplicate checkpoint stock");stocks.set(r.id,{unit:r.unit,amount:r.amount,lastEvent:r.lastEvent});
    }
    for(const r of s.conditions){
      const [region,id]=JSON.parse(r.key);w.#node(region);name(id,"condition");checkEvent(r.lastEvent);
      if(r.key!==JSON.stringify([region,id])||w.#conditions.has(r.key)||typeof r.value!=="boolean")throw Error("Invalid checkpoint condition");
      w.#conditions.set(r.key,{value:r.value,lastEvent:r.lastEvent});
    }
    for(const g of s.groups){
      name(g.id,"group");name(g.kind,"group kind");if(w.#groups.has(g.id)||!Array.isArray(g.ranges))throw Error("Invalid checkpoint group");
      let end=0n;for(const r of g.ranges){if(bigint(r.start,"member start")<end||bigint(r.end,"member end")<=r.start||r.end>total)throw Error("Invalid group membership");end=r.end}
      w.#groups.set(g.id,g);
    }
    // Reconstruct mutable groups from initial membership and ledger deltas.
    const replayGroups=new Map([...w.#groups].filter(([,g])=>g.foundingEvent===undefined).map(([id,g])=>{
      const initial=g.initialRanges??g.ranges;
      if(!Array.isArray(initial)||!detailEqual(groupUnion(initial),initial)||initial.some(r=>r.end>total))throw Error("Invalid initial group membership");
      return [id,{id,kind:g.kind,ranges:structuredCopy(initial),lastEvent:null}];
    }));
    for(const e of events)if(e.kind==="group-change"){
      w.#node(e.region);
      if(!Array.isArray(e.ranges)||!e.ranges.length||e.ranges.some(r=>typeof r.start!=="bigint"||typeof r.end!=="bigint"||r.start<0n||r.end<=r.start||r.end>total||r.template!==e.template)||groupSize(e.ranges)!==e.count)throw Error("Invalid group ledger ranges");
      if(e.foundedGroup!==undefined){
        const g=w.#groups.get(e.toGroup);
        if(e.foundedGroup!==true||e.fromGroup!==null||!g||g.foundingEvent!==e.id||g.kind!==e.groupKind||replayGroups.has(g.id)||!Array.isArray(g.initialRanges)||g.initialRanges.length||[...replayGroups.values()].some(x=>x.kind===g.kind))throw Error("Invalid group foundation ledger");
        replayGroups.set(g.id,{id:g.id,kind:g.kind,ranges:[],lastEvent:null});
      }
      if(e.instructor){
        const g=replayGroups.get(e.instructor.group),rs=groupUnion(e.instructor.ranges);
        if(g?.kind!==e.groupKind||groupSize(rs)!==e.instructor.count||groupSize(groupIntersection(g.ranges,rs))!==e.instructor.count||groupIntersection(groupUnion(e.ranges),rs).length)throw Error("Invalid group ledger instructor");
      }
      const destination=replayGroups.get(e.toGroup);if(e.foundedGroup!==true&&w.#groups.get(e.toGroup)?.foundingEvent!==undefined&&!destination?.ranges.length)throw Error("Dissolved group ledger cannot be reopened");
      const plan=groupPlan(replayGroups,{kind:e.groupKind,fromGroup:e.fromGroup,toGroup:e.toGroup,ranges:e.ranges});
      for(const [g,next] of [[plan.from,plan.removed],[plan.to,plan.added]])if(g){g.ranges=next;g.lastEvent=e.id}
    }
    for(const [id,g] of w.#groups){
      const replay=replayGroups.get(id);
      if(!replay)throw Error("Missing group foundation event");
      if(!detailEqual(g.ranges,replay.ranges)||replay.lastEvent!==null&&(g.initialRanges===undefined||g.lastEvent!==replay.lastEvent)||replay.lastEvent===null&&(g.initialRanges!==undefined||g.lastEvent!==undefined))throw Error("Group ledger mismatch");
    }
    for(const [template,profile] of s.profiles){if(w.#detailProfiles.has(template))throw Error("Duplicate profile");w.bindDetailProfile(template,profile)}
    for(const [id,profiles] of s.details){
      bigint(id,"detail identity");if(w.#details.has(id)||!Array.isArray(profiles)||profiles.length!==1)throw Error("Invalid checkpoint detail");
      const entity=w.locate(id),map=new Map();
      for(const [key,d] of profiles){
        if(w.#detailProfiles.get(entity.template)!==key||d.profile!==key||!integer(d.version,"detail version")||d.lastEvent===null)throw Error("Invalid detail profile");
        checkEvent(d.lastEvent);const e=events.get(d.lastEvent-1);
        if(e.kind!=="detail"||e.profile!==key||e.ranges[0].start!==id||!detailEqual(e.after,d.fields))throw Error("Detail ledger mismatch");
        detailData(d.fields);map.set(key,d);
      }
      w.#details.set(id,map);
    }
    w.#events=events;w.#changes=changes;w.#revision=revision;w.#effectRevision=effect;
    w.#lifecycleStats={leafReindexes:0,leafMaterializations:0,deadlineLeaves:0};
    return w;
  }

  get id(){return this.#id}
  get total(){this.#assertBoundary();return this.#total}
  get revision(){this.#assertBoundary();return this.#revision}
  get time(){return this.#time}
  get eventCount(){this.#assertBoundary();return this.#events.length}
  // Representation maintenance never advances time, revisions or cursors.
  compactHistory({budget=1}={}){this.#assertWritable();
    if(!Number.isSafeInteger(budget)||budget<0)throw RangeError("Invalid history compaction budget");
    let pages=0,eventPages=0,changePages=0;
    while(pages<budget&&(this.#events.canCompact||this.#changes.canCompact)){
      const events=this.#events.canCompact&&(!this.#changes.canCompact||this.#compactTurn===0);
      if(events){this.#events.compactOne();eventPages++;this.#compactTurn=1}
      else{this.#changes.compactOne();changePages++;this.#compactTurn=0}
      pages++;
    }
    return {pages,eventPages,changePages,complete:!this.#events.canCompact&&!this.#changes.canCompact};
  }
  // Explicit host-backed maintenance; no I/O on the append path.
  // The caller owns the store and must retain its objects for the
  // lifetime of every world that references them.
  archiveHistory({store,budget=1}={}){this.#assertWritable();
    if(!Number.isSafeInteger(budget)||budget<0)throw RangeError("Invalid history archival budget");
    if(!store||typeof store.put!=="function"||typeof store.get!=="function")throw Error("Invalid history page store");
    let pages=0,eventPages=0,changePages=0;
    while(pages<budget&&(this.#events.canArchive||this.#changes.canArchive)){
      const events=this.#events.canArchive&&(!this.#changes.canArchive||this.#archiveTurn===0);
      if(events){this.#events.archiveOne(store);eventPages++;this.#archiveTurn=1}
      else{this.#changes.archiveOne(store);changePages++;this.#archiveTurn=0}
      pages++;
    }
    return {pages,eventPages,changePages,complete:!this.#events.canArchive&&!this.#changes.canArchive};
  }
  #historyJournal(name){
    if(name==="events")return this.#events;
    if(name==="changes")return this.#changes;
    throw Error("Invalid history journal name");
  }
  historyPageInfo(name,index){this.#assertBoundary();return this.#historyJournal(name).pageInfo(index)}
  historyCacheResidency(){this.#assertBoundary();return {events:this.#events.cacheResidency(),changes:this.#changes.cacheResidency()}}
  configureHistoryCache(name,options){this.#assertWritable();return this.#historyJournal(name).configureCache(options)}
  prepareHistoryArchive(name){this.#assertWritable();return this.#historyJournal(name).prepareArchive()}
  finishHistoryArchive(name,token,publication){this.#assertWritable();return this.#historyJournal(name).finishArchive(token,publication)}
  prepareHistoryPrefetch(name,index){this.#assertWritable();return this.#historyJournal(name).preparePrefetch(index)}
  finishHistoryPrefetch(name,token,encoded){this.#assertWritable();return this.#historyJournal(name).finishPrefetch(token,encoded)}
  discardHistoryTransfer(name,token){this.#assertWritable();return this.#historyJournal(name).discardTransfer(token)}
  prefetchHistoryPage(name,index){this.#assertWritable();return this.#historyJournal(name).prefetch(index)}
  historyPrefetchStats(){this.#assertBoundary();return {events:this.#events.prefetchStats(),changes:this.#changes.prefetchStats()}}
  historyStorageStats(){this.#assertBoundary();return {events:this.#events.stats(),changes:this.#changes.stats()}}
  clearHistoryCache(){this.#assertWritable();this.#events.clearCache();this.#changes.clearCache()}
  get effectRevision(){this.#assertBoundary();return this.#effectRevision}
  changesSince(cursor=0){this.#assertBoundary();
    if(!Number.isSafeInteger(cursor)||cursor<0||cursor>this.#effectRevision)throw new RangeError("Invalid change cursor");
    const regions=new Set();let topology=false,global=false;
    for(const c of this.#changes.range(cursor)){for(const region of c.regions)regions.add(region);topology||=c.topology;global||=c.global;}
    return {cursor:this.#effectRevision,regions:[...regions],topology,global};
  }
  #note(regions,{topology=false,global=false}={}){this.#effectRevision++;this.#changes.append({regions:[...new Set(regions)],topology,global});}
  #assignOwner(ranges,region){for(const r of ranges)this.#owners.assign(r.start,r.end,region);}
  *ownershipRanges(){this.#assertBoundary();for(const r of this.#owners.ranges()){this.#assertBoundary();yield r}}
  templates(){this.#assertBoundary();return [...this.#templates.values()].map(t=>({id:t.id,states:t.states?[...t.states]:null,tags:[...t.tags],creationStates:[...t.creationStates],lifecycle:structuredCopy(t.lifecycle)}))}
  #checkState(template,state){
    const t=this.#templates.get(template);
    if(!t) throw new Error("Unknown template: "+template);
    if(t.states&&!t.states.has(state)) throw new Error("State not supported by template: "+template);
  }
  #node(id){const r=this.#nodes.get(id);if(!r)throw new Error("Unknown container: "+id);return r}
  *#leaves(node){
    const stack=[node];
    while(stack.length){const n=stack.pop();if(!n.children.length)yield n;else for(let i=n.children.length-1;i>=0;i--)stack.push(this.#node(n.children[i]))}
  }
  leafIds(region=this.#root){this.#assertBoundary();return [...this.#leaves(this.#node(region))].map(n=>n.id)}
  lifecycleStats(){this.#assertBoundary();return {...this.#lifecycleStats,indexedLeaves:this.#deadlines.size}}
  #currentRun(leaf,r){
    if(!r.reserves||leaf.at===this.#time)return r;
    return {...r,reserves:lifecycleDrain(this.#templates.get(r.template).lifecycle,r.state,r.reserves,this.#time-leaf.at)};
  }
  #runs(leaf){
    if(leaf.at!==this.#time){
      leaf.runs=leaf.runs.map(r=>this.#currentRun(leaf,r));leaf.at=this.#time;
      this.#lifecycleStats.leafMaterializations++;
    }
    return leaf.runs;
  }
  #writeRuns(leaf,runs){
    leaf.runs=runs;leaf.at=this.#time;this.#lifecycleStats.leafReindexes++;
    let earliest=null;
    for(const r of runs){
      const d=lifecycleDeadline(this.#templates.get(r.template).lifecycle,r.state,r.reserves);
      if(d!==null&&(earliest===null||d<earliest))earliest=d;
    }
    if(earliest===null)this.#deadlines.remove(leaf.id);
    else this.#deadlines.set(leaf.id,this.#time+earliest,leaf.order);
  }
  #size(node){let n=0n;for(const leaf of this.#leaves(node))for(const r of leaf.runs)n+=r.end-r.start;return n}
  #summarize(runs){
    const counts=new Map(),types=new Map();let total=0n,segments=0;
    for(const r of runs){
      const n=r.end-r.start;total+=n;segments++;
      counts.set(r.state,(counts.get(r.state)??0n)+n);
      if(!types.has(r.template))types.set(r.template,{total:0n,counts:new Map()});
      const t=types.get(r.template);t.total+=n;t.counts.set(r.state,(t.counts.get(r.state)??0n)+n);
    }
    return {total,counts:Object.fromEntries(counts),byTemplate:Object.fromEntries([...types].map(([id,t])=>[id,{total:t.total,counts:Object.fromEntries(t.counts)}])),segments};
  }
  summary(region=this.#root){this.#assertBoundary();
    const node=this.#node(region);
    return {id:region,kind:node.kind,parent:node.parent,children:[...node.children],...this.#summarize(this.ranges(region)),leaves:[...this.#leaves(node)].length};
  }
  partition(region,children){this.#assertWritable();
    const node=this.#node(region);
    if(this.#resources.has(region))throw new Error("Partition with resource stocks requires explicit redistribution");
    if(node.children.length||!Array.isArray(children)||children.length<2)throw new Error("Partition requires an unsplit leaf and at least two children");
    const seen=new Set(),mixed=new Set(node.runs.map(r=>r.template)).size>1;
    let total=0n;
    const defs=children.map(c=>{
      const id=name(c.id,"container id"),kind=name(c.kind??"region","container kind");
      if(this.#nodes.has(id)||seen.has(id))throw new Error("Duplicate container");
      seen.add(id);
      if(c.populations!==undefined){
        if(c.count!==undefined||!Array.isArray(c.populations))throw new Error("Use count or populations");
        const parts=c.populations.map(p=>{
          const template=name(p.template,"template"),count=quantity(p.count),state=p.state;
          if(!this.#templates.has(template))throw new Error("Unknown template");
          if(state!==undefined)this.#checkState(template,name(state,"state"));
          return {template,count,state};
        });
        total+=parts.reduce((n,p)=>n+p.count,0n);return {id,kind,parts};
      }
      if(mixed)throw new Error("Mixed populations require explicit template composition");
      const count=quantity(c.count);total+=count;return {id,kind,parts:[{count}]};
    });
    if(total!==this.#size(node))throw new Error("Partition must conserve population");
    let rest=this.#runs(node);const prepared=[];
    for(const c of defs){
      const selected=[];
      for(const p of c.parts){
        const part=take(rest,p.count,r=>(p.template===undefined||r.template===p.template)&&(p.state===undefined||r.state===p.state));
        if(part.remaining)throw new Error("Partition composition underflow");
        selected.push(...part.selected);rest=part.rest;
      }
      prepared.push({id:c.id,kind:c.kind,parent:region,children:[],runs:normalize(selected),at:this.#time,order:[...node.order,prepared.length]});
    }
    node.children=prepared.map(c=>c.id);this.#writeRuns(node,[]);for(const c of prepared){this.#nodes.set(c.id,c);this.#writeRuns(c,c.runs);this.#assignOwner(c.runs,c.id);}
    this.#revision++;this.#note([region,...node.children],{topology:true});
    return this.summary(region);
  }
  #plan(node,count,predicate){
    let remaining=count;const plans=[];
    for(const leaf of this.#leaves(node)){
      if(!remaining)break;
      const part=take(this.#runs(leaf),remaining,predicate);
      if(part.selected.length)plans.push({leaf,...part});
      remaining=part.remaining;
    }
    if(remaining)throw new Error("Insufficient matching population");
    return plans;
  }
  #record(kind,reason,details){
    const event=structuredCopy({id:this.#events.length+1,at:this.#time,kind,reason,...details});
    this.#events.append(event);this.#revision++;
    if(kind==="group-change"&&this.#groupJournal!==null)for(const id of new Set([event.fromGroup,event.toGroup].filter(x=>x!==null))){const rows=this.#groupJournal.get(id)??[];rows.push(event.id);this.#groupJournal.set(id,rows)}
    if(kind==="condition"&&this.#conditionJournal!==null){const k=JSON.stringify([event.region,event.condition]),rows=this.#conditionJournal.get(k)??[];rows.push({id:event.id,before:event.before,after:event.after});this.#conditionJournal.set(k,rows)}
    if(this.#resourceJournal!==null)for(const s of [...(event.resources??[]),...(event.opportunity?.resources??[])]){const k=JSON.stringify([s.region,s.id]),rows=this.#resourceJournal.get(k)??[];rows.push({event:event.id,before:s.before,after:s.after});this.#resourceJournal.set(k,rows)}
    const regions=[];
    if(typeof event.region==="string")regions.push(event.region);
    if(kind==="transfer")regions.push(event.from,event.to);
    if(kind==="residue-change")for(const region of [event.fromRegion,event.toRegion])if(region!==null)regions.push(region);
    for(const p of event.effects??[]){if(typeof p.region==="string")regions.push(p.region);if(kind==="resource-flow"&&typeof p.destination==="string")regions.push(p.destination)}
    for(const s of [...(event.resources??[]),...(event.opportunity?.resources??[])])regions.push(s.region);
    this.#note(regions,{global:!regions.length});
    return structuredCopy(event);
  }
  #predicate(template,state){
    if(template!==undefined&&!this.#templates.has(template))throw new Error("Unknown template");
    return r=>(template===undefined||r.template===template)&&(state===undefined||r.state===state);
  }
  // Resolve exact compressed identity intervals through the ownership index.
  // No per-identity expansion or implicit selection.
  #identitySegments(ranges){
    if(!Array.isArray(ranges)||!ranges.length)throw Error("Identity ranges required");
    const wanted=ranges.map(r=>({start:quantity(r.start,"range start"),end:quantity(r.end,"range end")})).sort((a,b)=>a.start<b.start?-1:a.start>b.start?1:0);
    let previous=0n;
    for(const r of wanted){if(r.start<previous||r.end<=r.start||r.end>this.#total)throw Error("Invalid or overlapping identity ranges");previous=r.end}
    const segments=[];
    for(const r of wanted){
      let start=r.start;
      while(start<r.end){
        const leaf=this.#node(this.#owners.lookup(start)),run=findOwnedRun(leaf.runs,start);
        if(!run)throw Error("Ownership index mismatch");
        const end=run.end<r.end?run.end:r.end;
        segments.push({leaf,run:{...this.#currentRun(leaf,run),start,end}});
        start=end;
      }
    }
    return segments;
  }
  identityRanges({ranges,template,state}){this.#assertBoundary();
    const matches=this.#predicate(template,state);
    return this.#identitySegments(ranges).filter(x=>matches(x.run)).map(x=>structuredCopy({region:x.leaf.id,...x.run}));
  }
  transitionRanges({ranges,expectedRevision,template,from,to,reason,causes=[],evidence}){this.#assertWritable();
    if(expectedRevision!==this.#revision)throw Error("Stale range transition");
    name(template,"template");name(from,"source state");name(to,"target state");name(reason,"reason");
    if(!this.canTransition(template,from,to,"external"))throw Error("Lifecycle transition forbidden");
    const links=this.#validateCauses(causes),proof=evidence===undefined?undefined:detailData(evidence);
    const byLeaf=new Map();let count=0n;
    for(const {leaf,run} of this.#identitySegments(ranges)){
      if(run.template!==template||run.state!==from)throw Error("Exact range participant state mismatch");
      if(!byLeaf.has(leaf))byLeaf.set(leaf,[]);
      byLeaf.get(leaf).push(run);count+=run.end-run.start;
    }
    const plans=[];
    for(const [leaf,selected] of byLeaf){
      const rest=[];let i=0;
      for(const original of leaf.runs){
        const r=this.#currentRun(leaf,original);let start=r.start;
        while(i<selected.length&&selected[i].start<r.end){
          const part=selected[i++];
          if(part.start<start||part.end>r.end)throw Error("Exact range plan mismatch");
          if(start<part.start)rest.push({...r,start,end:part.start});
          rest.push(this.#changedState(part,to));start=part.end;
        }
        if(start<r.end)rest.push({...r,start});
      }
      if(i!==selected.length)throw Error("Unresolved exact range");
      plans.push({leaf,selected,runs:normalize(rest)});
    }
    const effects=plans.map(p=>({region:p.leaf.id,ranges:p.selected}));
    const event=this.#record("transition",reason,{region:plans.length===1?plans[0].leaf.id:this.#root,template,from,to,count,via:"external",effects,causes:links,...(proof===undefined?{}:{evidence:proof})});
    for(const p of plans)this.#writeRuns(p.leaf,p.runs);
    return event;
  }
  transition(args){this.#assertWritable();return this.#transition(args,"external")}
  canTransition(template,from,to,via="external"){this.#assertBoundary();
    const t=this.#templates.get(template);return !!t&&from!==to&&(!t.states||(t.states.has(from)&&t.states.has(to)))&&lifecycleAllows(t.lifecycle,from,to,via);
  }
  #transition({region,template,from,to,count,reason,opportunity,causes=[],evidence},via){
    name(from,"source state");name(to,"target state");name(reason,"reason");
    const n=quantity(count);if(!n||from===to)throw new Error("Empty transition");
    const links=this.#validateCauses(causes),proof=evidence===undefined?undefined:detailData(evidence);
    const node=this.#node(region),predicate=this.#predicate(template,from);
    if(template===undefined&&new Set([...this.ranges(region,from)].map(r=>r.template)).size>1)throw new Error("Mixed transition requires template");
    const plans=this.#plan(node,n,predicate),effects=[];
    for(const p of plans)for(const r of p.selected){this.#checkState(r.template,to);if(!this.canTransition(r.template,from,to,via))throw new Error("Lifecycle transition forbidden");}
    for(const p of plans){
      this.#writeRuns(p.leaf,normalize([...p.rest,...p.selected.map(r=>this.#changedState(r,to))]));
      effects.push({region:p.leaf.id,ranges:p.selected.map(r=>({...r}))});
    }
    return this.#record("transition",reason,{region,template:template??null,from,to,count:n,effects,via,...(opportunity?{opportunity}: {}),...(links.length?{causes:links}:{}),...(proof===undefined?{}:{evidence:proof})});
  }
  transferRanges({from,to,template,state,ranges,expectedRevision,reason,causes=[],evidence,cargo=[],movementId}){this.#assertWritable();
    if(expectedRevision!==this.#revision)throw Error("Stale range transfer");
    name(template,"template");name(state,"state");name(reason,"reason");
    const source=this.#node(from),target=this.#node(to);
    if(source===target||source.children.length||target.children.length)throw Error("Transfer requires two different leaf containers");
    const links=new Set(this.#validateCauses(causes)),proof=evidence===undefined?undefined:detailData(evidence);
    if(!Array.isArray(cargo)||cargo.length>32||cargo.length&&!movementId)throw Error("Invalid carried stock");
    if(movementId!==undefined)name(movementId,"movement mechanism");
    const resources=[],used=new Set();
    for(const t of cargo){
      const amount=quantity(t.amount),a=this.resource(from,t.from),b=this.resource(to,t.to);
      if(!amount||!a||!b||a.unit!==t.unit||b.unit!==t.unit||a.amount<amount)throw Error("Invalid or insufficient carried stock");
      for(const [s,debit,credit] of [[a,amount,0n],[b,0n,amount]]){
        const k=JSON.stringify([s.region,s.id]);if(used.has(k))throw Error("Duplicate carried stock");used.add(k);
        const prior=this.resourceLastEvent(s.region,s.id);if(prior!==null)links.add(prior);
        resources.push({region:s.region,id:s.id,unit:s.unit,before:s.amount,after:s.amount-debit+credit,debit,credit});
      }
    }
    const part=selectExact(source.runs.map(r=>this.#currentRun(source,r)),ranges);
    if(!part.count||part.selected.some(r=>r.template!==template||r.state!==state))throw Error("Exact transfer participant state mismatch");
    const sourceRuns=normalize(part.rest),targetRuns=normalize([...target.runs.map(r=>this.#currentRun(target,r)),...part.selected]);
    const event=this.#record("transfer",reason,{from,to,template,state,count:part.count,ranges:part.selected,causes:[...links].sort((a,b)=>a-b),...(movementId===undefined?{}:{movementId}),...(resources.length?{resources}:{}),...(proof===undefined?{}:{evidence:proof})});
    this.#writeRuns(source,sourceRuns);this.#writeRuns(target,targetRuns);this.#assignOwner(part.selected,to);
    for(const s of resources){const stock=this.#resources.get(s.region).get(s.id);stock.amount=s.after;stock.lastEvent=event.id}
    return event;
  }
  transfer({from,to,template,state,count,reason,opportunity,causes=[],evidence}){this.#assertWritable();
    name(state,"state");name(reason,"reason");
    const links=this.#validateCauses(causes),proof=evidence===undefined?undefined:detailData(evidence);
    const source=this.#node(from),target=this.#node(to),n=quantity(count);
    if(!n||source===target||source.children.length||target.children.length)throw new Error("Transfer requires two different leaf containers");
    if(template===undefined&&new Set([...this.ranges(from,state)].map(r=>r.template)).size>1)throw new Error("Mixed transfer requires template");
    const [p]=this.#plan(source,n,this.#predicate(template,state));
    const merged=normalize([...this.#runs(target),...p.selected]);this.#writeRuns(source,p.rest);this.#writeRuns(target,merged);this.#assignOwner(p.selected,to);
    return this.#record("transfer",reason,{from,to,template:template??null,state,count:n,ranges:p.selected.map(r=>({...r})),...(opportunity?{opportunity}: {}),...(links.length?{causes:links}:{}),...(proof===undefined?{}:{evidence:proof})});
  }
  // Exact-identity mutations are still macro transactions; no detail cache
  // is allowed to own a second copy of lifecycle or location state.
  #selectEntity(ordinal){
    const id=quantity(ordinal,"entity ordinal");
    if(id>=this.#total)throw new RangeError("Unknown entity");
    const owner=this.#owners.lookup(id);
    if(owner!==null){
      const leaf=this.#node(owner),r=findOwnedRun(this.#runs(leaf),id);
      if(!r)throw new Error("Ownership index mismatch");
      const selected={...r,start:id,end:id+1n},rest=leaf.runs.filter(x=>x!==r);
      if(r.start<id)rest.push({...r,end:id});
      if(id+1n<r.end)rest.push({...r,start:id+1n});
      return {leaf,selected,rest};
    }
    throw new Error("Entity conservation failure");
  }
  transitionEntity({ordinal,expectedRevision,to,reason,causes=[]}){this.#assertWritable();
    if(expectedRevision!==this.#revision)throw new Error("Stale entity transition");
    name(reason,"reason");name(to,"target state");
    const {leaf,selected,rest}=this.#selectEntity(ordinal);
    if(!this.canTransition(selected.template,selected.state,to,"external"))throw new Error("Lifecycle transition forbidden");
    const links=this.#validateCauses(causes);
    const runs=normalize([...rest,this.#changedState(selected,to)]);
    const event=this.#record("transition",reason,{region:leaf.id,template:selected.template,from:selected.state,to,count:1n,via:"external",effects:[{region:leaf.id,ranges:[selected]}],causes:links});
    this.#writeRuns(leaf,runs);return event;
  }
  transferEntity({ordinal,expectedRevision,to,reason,causes=[]}){this.#assertWritable();
    if(expectedRevision!==this.#revision)throw new Error("Stale entity transfer");
    name(reason,"reason");const {leaf,selected,rest}=this.#selectEntity(ordinal),target=this.#node(to);
    if(target===leaf||target.children.length)throw new Error("Invalid entity destination");
    const links=this.#validateCauses(causes),sourceRuns=normalize(rest),targetRuns=normalize([...this.#runs(target),selected]);
    const event=this.#record("transfer",reason,{from:leaf.id,to,template:selected.template,state:selected.state,count:1n,ranges:[selected],causes:links});
    this.#writeRuns(leaf,sourceRuns);this.#writeRuns(target,targetRuns);this.#assignOwner([selected],to);return event;
  }
  bindDetailProfile(template,profile){this.#assertWritable();
    if(!this.#templates.has(template))throw new Error("Unknown detail template");name(profile,"profile id");
    const existing=this.#detailProfiles.get(template);
    if(existing!==undefined&&existing!==profile)throw new Error("Detail profile already bound; migration required");
    this.#detailProfiles.set(template,profile);return profile;
  }
  detail(ordinal,profile){this.#assertBoundary();
    const entity=this.locate(ordinal);name(profile,"profile id");
    if(this.#detailProfiles.get(entity.template)!==profile)throw new Error("Unbound detail profile");
    const record=this.#details.get(entity.ordinal)?.get(profile);
    return record?structuredCopy(record):{profile,version:0,fields:{},lastEvent:null};
  }
  // Sparse extension facts are journaled independently of active refinement.
  // They cannot override macro identity, lifecycle, reserves or containment.
  commitDetail({ordinal,profile,expectedRevision,expectedVersion,fields,reason,causes=[]}){this.#assertWritable();
    if(expectedRevision!==this.#revision)throw new Error("Stale detail world revision");
    const entity=this.locate(ordinal),before=this.detail(ordinal,profile);
    name(reason,"reason");
    if(expectedVersion!==before.version)throw new Error("Stale detail version");
    if(!fields||typeof fields!=="object"||Array.isArray(fields)||!Object.keys(fields).length)throw new Error("Invalid detail fields");
    const safe=detailData(fields);
    const next={...before.fields,...safe};
    if(detailEqual(before.fields,next))throw new Error("Empty detail change");
    const links=this.#validateCauses([...this.#validateCauses(causes),...(before.lastEvent===null?[]:[before.lastEvent])]);
    const record={profile,version:before.version+1,fields:next,lastEvent:this.#events.length+1};
    const event=this.#record("detail",reason,{region:entity.region,template:entity.template,ranges:[{start:entity.ordinal,end:entity.ordinal+1n}],profile,before:before.fields,after:next,causes:links});
    if(!this.#details.has(entity.ordinal))this.#details.set(entity.ordinal,new Map());
    this.#details.get(entity.ordinal).set(profile,record);return event;
  }
  get detailedEntityCount(){this.#assertBoundary();return this.#details.size}
  locate(ordinal){this.#assertBoundary();
    const id=quantity(ordinal,"entity ordinal");
    if(id>=this.#total)throw new RangeError("Unknown entity");
    const region=this.#owners.lookup(id),leaf=region===null?null:this.#node(region),raw=leaf?findOwnedRun(leaf.runs,id):null,r=raw?this.#currentRun(leaf,raw):null;
    if(r)return {world:this.#id,ordinal:id,region,template:r.template,state:r.state,...(r.reserves?{reserves:{...r.reserves}}:{})};
    throw new Error("Entity conservation failure");
  }
  *ranges(region=this.#root,state,template){this.#assertBoundary();
    const predicate=this.#predicate(template,state);
    for(const l of this.#leaves(this.#node(region)))for(const r of l.runs)if(predicate(r)){this.#assertBoundary();yield {region:l.id,...structuredCopy(this.#currentRun(l,r))}}
  }



  #changedState(r,to){
    const life=this.#templates.get(r.template).lifecycle;
    return {...r,state:to,...(life?{reserves:lifecycleReserves(life,to,r.reserves)}:{})};
  }
  #applySelectedTransition(plans,{region,template,from,to,count,reason,opportunity}){
    const effects=[];
    for(const p of plans){this.#writeRuns(p.leaf,normalize([...p.rest,...p.selected.map(r=>this.#changedState(r,to))]));effects.push({region:p.leaf.id,ranges:p.selected});}
    return this.#record("transition",reason,{region,template,from,to,count,via:"opportunity",effects,opportunity});
  }
  #requirement(template,state,id){
    const req=this.#templates.get(template)?.lifecycle?.requirements.find(r=>r.id===id&&r.states.includes(state));
    if(!req)throw new Error("Inactive or unknown requirement");
    return req;
  }
  reserveMeasurements(template,state,reserves){this.#assertBoundary();return lifecycleMeasurements(this.#templates.get(template)?.lifecycle,state,reserves??{})}
  opportunityBatch({region,template,state,maxCount,effect,reserveSignature}){this.#assertBoundary();
    const node=this.#node(region),max=quantity(maxCount);
    if(node.children.length)throw new Error("Opportunity requires a leaf");
    let req=null,amount=0n;
    if(effect?.restore){req=this.#requirement(template,state,effect.restore.requirement);amount=quantity(effect.restore.amount);if(!amount||!req.resource)throw new Error("Invalid restoration")}
    let signature=null,count=0n;
    for(const r of this.#runs(node)){
      if(r.template!==template||r.state!==state||(reserveSignature!==undefined&&!lifecycleEqual(r.reserves,reserveSignature)))continue;
      if(req&&r.reserves[req.id]+amount>req.capacity)continue;
      if(signature===null)signature={...r.reserves};
      if(!lifecycleEqual(signature,r.reserves))continue;
      count+=r.end-r.start;if(count>=max){count=max;break}
    }
    const reserves=signature??{},after={...reserves};
    if(req&&count)after[req.id]+=amount;
    return {count,reserves,current:count?this.reserveMeasurements(template,state,reserves):{},after:count?this.reserveMeasurements(template,state,after):{}};
  }
  get lifecyclePending(){return this.#lifecyclePhase!==null}
  get plannerReconciliationPending(){return this.#plannerToken!==null}
  #assertBoundary(){
    if(this.#lifecyclePhase!==null)throw Error("Unsettled lifecycle boundary");
    if(this.#plannerToken!==null&&!this.#plannerReading)throw Error("Unsettled planner reconciliation");
  }
  #assertWritable(){
    this.#assertBoundary();
    if(this.#plannerToken!==null)throw Error("Planner reconciliation cannot mutate world");
    if(this.#optionalReading)throw Error("Optional work cannot mutate world");
  }
  // Synchronous read-only capability for trusted optional operators.
  withOptionalRead(read){
    this.#assertBoundary();
    if(this.#optionalReading||this.#plannerToken!==null||typeof read!=="function")throw Error("Invalid optional read");
    this.#optionalReading=true;
    try{return read()}finally{this.#optionalReading=false}
  }
  // Internal single-writer scheduler capability. No host time or token is
  // serialized. Callbacks can read world facts only while admitted.
  beginPlannerReconciliation(token){
    this.#assertWritable();
    if(!token||typeof token!=="object"||this.#plannerToken!==null)throw Error("Invalid planner reconciliation owner");
    this.#plannerToken=token;
  }
  readPlannerReconciliation(token,read){
    if(this.#plannerToken===null||token!==this.#plannerToken||this.#plannerReading||typeof read!=="function")throw Error("Invalid planner reconciliation read");
    this.#plannerReading=true;
    try{return read()}finally{this.#plannerReading=false}
  }
  endPlannerReconciliation(token){
    if(this.#plannerToken===null||token!==this.#plannerToken||this.#plannerReading)throw Error("Invalid planner reconciliation owner");
    this.#plannerToken=null;
  }
  nextLifecycleDeadline(){this.#assertBoundary();return this.#deadlines.peek()?.at??null}
  #resolveDeadlineLeaf(){
    const entry=this.#deadlines.peek(),leaf=this.#node(entry.id),next=[];
    this.#lifecycleStats.deadlineLeaves++;
    for(const original of this.#runs(leaf)){
      let r=original;
      const life=this.#templates.get(r.template).lifecycle;
      let req;
      while((req=lifecycleExhausted(life,r.state,r.reserves))){
        const before=r,exhausted=life.requirements.filter(q=>q.states.includes(before.state)&&before.reserves[q.id]===0n).map(q=>({requirement:q.id,forceId:q.forceId,metric:q.metric}));r=this.#changedState(r,req.onExhaustion);
        this.#record("transition","Requirement exhausted: "+req.id,{region:leaf.id,template:before.template,from:before.state,to:r.state,count:before.end-before.start,via:"exhaustion",effects:[{region:leaf.id,ranges:[before]}],lifecycle:{requirement:req.id,forceId:req.forceId,metric:req.metric,reserve:0n,drain:req.drain,exhausted}});
      }
      next.push(r);
    }
    this.#writeRuns(leaf,normalize(next));
    if(this.#deadlines.peek()?.id===leaf.id&&this.#deadlines.peek()?.at===this.#time)throw Error("Unresolved lifecycle exhaustion");
  }
  advanceLifecycle(target){this.#assertWritable();
    target=quantity(target,"target time");
    if(target<this.#time)throw new Error("Cannot reverse lifecycle time");
    const cursor=this.#events.length;
    while(this.#time<target){
      const due=this.#deadlines.peek();
      const stop=due&&due.at<target?due.at:target;
      if(stop<=this.#time)throw new Error("Unresolved lifecycle exhaustion");
      this.#time=stop;this.#revision++;
      while(this.#deadlines.peek()?.at===this.#time)this.#resolveDeadlineLeaf();
    }
    return {time:this.#time,events:this.events(cursor)};
  }
  // One clock jump and at most one due leaf; subsequent calls resume the
  // same boundary. No historical row copies are needed for work telemetry.
  // This phase is deliberately not checkpointable.
  advanceLifecycleSlice(target){
    if(this.#optionalReading)throw Error("Optional work cannot mutate world");
    if(this.#plannerToken!==null)throw Error("Unsettled planner reconciliation");
    target=quantity(target,"target time");
    if(this.#lifecyclePhase?.failed)throw Error("Failed lifecycle phase; restore a settled checkpoint");
    if(this.#lifecyclePhase!==null&&target!==this.#time)throw Error("Lifecycle continuation must finish current boundary");
    if(target<this.#time)throw Error("Cannot reverse lifecycle time");
    const cursor=this.#events.length;let clockJumps=0,leaves=0;
    if(this.#lifecyclePhase===null){
      const deadline=this.#deadlines.peek()?.at??null;
      if(deadline!==null&&target>deadline)throw Error("Lifecycle slice cannot bypass deadline");
      if(target>this.#time){this.#time=target;this.#revision++;clockJumps=1}
      if(deadline===this.#time)this.#lifecyclePhase={failed:false};
    }
    if(this.#lifecyclePhase!==null){
      try{
        this.#resolveDeadlineLeaf();leaves=1;
        if(this.#deadlines.peek()?.at!==this.#time)this.#lifecyclePhase=null;
      }catch(e){this.#lifecyclePhase.failed=true;throw e}
    }
    return {time:this.#time,complete:this.#lifecyclePhase===null,commits:this.#events.length-cursor,clockJumps,leaves};
  }

  defineResource({region,id,unit,amount}){this.#assertWritable();
    const node=this.#node(region);
    if(node.children.length||this.#events.length||this.#time!==0n)throw new Error("Resource setup requires a leaf before history begins");
    name(id,"resource id");name(unit,"resource unit");const n=quantity(amount);
    let stocks=this.#resources.get(region);
    if(!stocks){stocks=new Map();this.#resources.set(region,stocks)}
    if(stocks.has(id))throw new Error("Duplicate resource stock");
    stocks.set(id,{unit,amount:n,lastEvent:null});this.#revision++;this.#note([region]);
    return this.resource(region,id);
  }
  resource(region,id){this.#assertBoundary();
    this.#node(region);name(id,"resource id");const s=this.#resources.get(region)?.get(id);
    return s?{region,id,unit:s.unit,amount:s.amount}:null;
  }

  resourceBefore(region,id,before=this.#events.length+1){this.#assertBoundary();
    if(!Number.isSafeInteger(before)||before<1||before>this.#events.length+1)throw Error("Invalid historical stock boundary");
    const current=this.resource(region,id);if(!current)return null;
    const lastEvent=this.resourceLastEvent(region,id);if(lastEvent===null||lastEvent<before)return {...current,lastEvent};
    if(this.#resourceJournal===null){this.#resourceJournal=new Map();for(const e of this.#events)for(const s of [...(e.resources??[]),...(e.opportunity?.resources??[])]){const k=JSON.stringify([s.region,s.id]),rows=this.#resourceJournal.get(k)??[];rows.push({event:e.id,before:s.before,after:s.after});this.#resourceJournal.set(k,rows)}}
    const rows=this.#resourceJournal.get(JSON.stringify([region,id]))??[];
    if(!rows.length||rows.at(-1).event!==lastEvent||rows.at(-1).after!==current.amount)throw Error("Invalid stock history");
    let lo=0,hi=rows.length;while(lo<hi){const mid=(lo+hi)>>>1;if(rows[mid].event<before)lo=mid+1;else hi=mid}
    const prior=rows[lo-1],amount=prior?prior.after:rows[0].before;
    if(typeof amount!=="bigint"||amount<0n||rows[lo]&&rows[lo].before!==amount)throw Error("Invalid historical stock continuity");
    return {...current,amount,lastEvent:prior?.event??null};
  }
  resourceLastEvent(region,id){this.#assertBoundary();this.#node(region);return this.#resources.get(region)?.get(id)?.lastEvent??null}
  defineCondition({region,id,value}){this.#assertWritable();
    this.#node(region);name(id,"condition id");
    if(typeof value!=="boolean"||this.#time!==0n||this.#events.length)throw new Error("Invalid condition initialization");
    const key=JSON.stringify([region,id]);if(this.#conditions.has(key))throw new Error("Duplicate condition");
    this.#conditions.set(key,{value,lastEvent:null});this.#revision++;this.#note([region]);
    return this.condition(region,id);
  }
  condition(region,id){this.#assertBoundary();
    this.#node(region);name(id,"condition id");
    const s=this.#conditions.get(JSON.stringify([region,id]));
    return s?{region,id,...s}:null;
  }
  // Query the actual condition immediately before a committed occurrence.
  // A lazily built sparse journal avoids repeated scans of unrelated history.
  conditionBefore(region,id,before){this.#assertBoundary();
    if(!Number.isSafeInteger(before)||before<1||before>this.#events.length+1)throw Error("Invalid historical condition boundary");
    const current=this.condition(region,id);if(!current)return null;
    if(current.lastEvent===null||current.lastEvent<before)return current;
    if(this.#conditionJournal===null){
      this.#conditionJournal=new Map();
      for(const e of this.#events)if(e.kind==="condition"){const k=JSON.stringify([e.region,e.condition]),rows=this.#conditionJournal.get(k)??[];rows.push({id:e.id,before:e.before,after:e.after});this.#conditionJournal.set(k,rows)}
    }
    const rows=this.#conditionJournal.get(JSON.stringify([region,id]))??[];
    if(!rows.length||rows.at(-1).id!==current.lastEvent||rows.at(-1).after!==current.value)throw Error("Invalid condition history");
    let lo=0,hi=rows.length;while(lo<hi){const mid=(lo+hi)>>>1;if(rows[mid].id<before)lo=mid+1;else hi=mid}
    const prior=rows[lo-1],value=prior?prior.after:rows[0].before;
    if(typeof value!=="boolean"||rows[lo]&&rows[lo].before!==value)throw Error("Invalid historical condition continuity");
    return {region,id,value,lastEvent:prior?.id??null};
  }
  #validateCauses(causes){
    if(!Array.isArray(causes)||causes.some(c=>!Number.isSafeInteger(c)||c<1||c>this.#events.length))throw new Error("Unknown causal event");
    return [...new Set(causes)].sort((a,b)=>a-b);
  }
  // Immutable scenario binding. H4A-C checkpoints may acquire the binding
  // on scenario restore; it is configuration, not a simulated occurrence.
  bindHistoryContract(contract){this.#assertWritable();
    const normalized=historicalContract(contract);
    for(const site of normalized.sites)this.#node(site.region);
    if(this.#historyContract){
      if(!detailEqual(this.#historyContract,normalized))throw Error("Historical world contract mismatch");
      return;
    }
    if(normalized.hooks.length||normalized.sites.length||normalized.elaborations.length)this.#historyContract=structuredCopy(normalized);
  }
  historyContract(){this.#assertBoundary();return structuredCopy(this.#historyContract)}
  residueState(id){this.#assertBoundary();
    const source=recordEventId(id);
    if(source>this.#events.length)throw Error("Unknown residue source event");
    return structuredCopy(this.#residueStates.get(id)??initialResidueState({id,contract:this.#historyContract,event:this.#events.get(source-1)}));
  }
  commitResidueChange({id,expectedRevision,action,toSite,amount,reason,causes=[]}){this.#assertWritable();
    if(expectedRevision!==this.#revision)throw Error("Stale residue change");
    name(reason,"reason");const before=this.residueState(id);
    const details=prepareResidueChange({contract:this.#historyContract,id,before,action,toSite,amount,eventId:this.#events.length+1});
    const links=this.#validateCauses([...this.#validateCauses(causes),details.sourceEvent,before.lastEvent]);
    const event=this.#record("residue-change",reason,{...details,causes:links});
    this.#residueStates.set(id,details.after);
    return event;
  }
  setCondition({region,id,value,reason,causes=[],evidence}){this.#assertWritable();
    name(reason,"reason");const before=this.condition(region,id);
    if(!before||typeof value!=="boolean"||before.value===value)throw new Error("Invalid condition change");
    const links=this.#validateCauses([...this.#validateCauses(causes),...(before.lastEvent===null?[]:[before.lastEvent])]);
    const proof=evidence===undefined?undefined:detailData(evidence);
    const event=this.#record("condition",reason,{region,condition:id,before:before.value,after:value,causes:links,...(proof===undefined?{}:{evidence:proof})});
    this.#conditions.set(JSON.stringify([region,id]),{value,lastEvent:event.id});return event;
  }

  // One atomic stock transaction. A transfer preserves stock identity and quantity.
  // Production is a declared domain conversion or an explicit boundary inflow.
  commitResourceFlow({expectedRevision,flowId,kind,inputs=[],outputs=[],boundary,requirements=[],workers=null,supportingWorkers=[],subject=null,reason,causes=[],evidence}){this.#assertWritable();
    if(expectedRevision!==this.#revision)throw new Error("Stale resource flow");
    name(flowId,"flow id");name(reason,"reason");
    if(!["production","transport","custody"].includes(kind)||!Array.isArray(inputs)||!Array.isArray(outputs)||kind!=="custody"&&!outputs.length)throw new Error("Invalid flow");
    // A custody conversion is one local stock side of an atomic domain
    // event. The owning ledger must validate the matching held quantity.
    if(kind==="custody"&&(inputs.length+outputs.length!==1||boundary!==undefined||!workers||quantity(workers.count)!==1n||workers.template!=="human"||!Array.isArray(workers.ranges)||workers.ranges.length!==1||workers.ranges[0].end-workers.ranges[0].start!==1n||workers.region!==(inputs[0]??outputs[0]).region||supportingWorkers.length||subject!==null||requirements.length))throw Error("Invalid local custody conversion");
    if(kind==="production"&&!inputs.length&&!boundary)throw new Error("Production requires inputs or declared boundary source");
    if(boundary!==undefined){name(boundary,"boundary source");if(kind!=="production"||inputs.length)throw new Error("Invalid boundary source");}
    if(kind==="transport"&&(inputs.length!==1||outputs.length!==1||inputs[0].region===outputs[0].region||inputs[0].id!==outputs[0].id||inputs[0].unit!==outputs[0].unit||quantity(inputs[0].amount)!==quantity(outputs[0].amount)))throw new Error("Transport must conserve stock");
    const refs=this.#validateCauses(causes),links=new Set(refs),checks=[];
    if(!Array.isArray(requirements))throw new Error("Invalid requirements");
    for(const req of requirements){
      const c=this.condition(req.region,req.id);if(!c||typeof req.value!=="boolean"||c.value!==req.value)throw new Error("Unsatisfied flow dependency");
      if(c.lastEvent!==null)links.add(c.lastEvent);checks.push(c);
    }
    let participants=null;
    if(workers!==null){
      const n=quantity(workers.count),node=this.#node(workers.region);
      if(!n||node.children.length)throw new Error("Invalid worker cohort");
      this.#checkState(workers.template,workers.state);
      let ranges;
      if(workers.ranges!==undefined){
        const selected=this.#identitySegments(workers.ranges);
        if(selected.some(p=>p.leaf!==node||p.run.template!==workers.template||p.run.state!==workers.state)||selected.reduce((s,p)=>s+p.run.end-p.run.start,0n)!==n)throw Error("Exact worker state or location mismatch");
        ranges=selected.map(p=>p.run);
        if(workers.group!==undefined){
          const members=this.groupMembers(workers.group);let i=0;
          for(const r of ranges){while(i<members.length&&members[i].end<=r.start)i++;if(i===members.length||members[i].start>r.start||members[i].end<r.end)throw Error("Worker outside assigned group")}
        }
      }else{
        if(workers.group!==undefined)throw Error("Assigned workers require exact ranges");
        const [plan]=this.#plan(node,n,this.#predicate(workers.template,workers.state));ranges=plan.selected;
      }
      participants={region:workers.region,template:workers.template,state:workers.state,count:n,ranges,...(workers.group===undefined?{}:{group:workers.group})};
    }
    if(!Array.isArray(supportingWorkers))throw Error("Invalid supporting workers");
    const support=[],occupied=participants?participants.ranges.map(r=>({start:r.start,end:r.end})):[];
    for(const worker of supportingWorkers){
      if(!participants||worker.region!==participants.region||!Array.isArray(worker.states)||!worker.states.length)throw Error("Invalid support role");
      const group=this.groupMembers(worker.group),segments=this.#identitySegments(worker.ranges),ranges=segments.map(p=>p.run);
      if(segments.some(p=>p.leaf.id!==worker.region||p.run.template!==worker.template||!worker.states.includes(p.run.state))||groupSize(groupIntersection(group,groupUnion(ranges)))!==groupSize(ranges)||groupIntersection(groupUnion(occupied),groupUnion(ranges)).length)throw Error("Invalid supporting worker participants");
      occupied.push(...ranges);support.push({region:worker.region,template:worker.template,group:worker.group,count:groupSize(ranges),ranges});
    }
    let subjectPlan=null;
    if(subject!==null){
      if(!participants||kind!=="production"||!inputs.length)throw Error("Subject service requires workers and finite inputs");
      const source=this.#node(subject.region),destination=subject.destination===undefined?source:this.#node(subject.destination);
      if(source.children.length||destination.children.length)throw Error("Service requires leaf containers");
      name(subject.template,"subject template");name(subject.state,"subject state");
      const to=subject.to??subject.state;
      if(to===subject.state&&source===destination||to!==subject.state&&!this.canTransition(subject.template,subject.state,to,"interaction"))throw Error("Invalid subject service effect");
      const segments=this.#identitySegments(subject.ranges),ranges=segments.map(p=>p.run);
      if(segments.some(p=>p.leaf!==source||p.run.template!==subject.template||p.run.state!==subject.state)||groupIntersection(groupUnion(occupied),groupUnion(ranges)).length)throw Error("Invalid service subjects");
      const part=selectExact(source.runs.map(r=>this.#currentRun(source,r)),ranges);
      const changed=to===subject.state?part.selected:part.selected.map(r=>this.#changedState(r,to));
      subjectPlan={source,destination,sourceRuns:normalize(source===destination?[...part.rest,...changed]:part.rest),targetRuns:source===destination?null:normalize([...destination.runs.map(r=>this.#currentRun(destination,r)),...changed]),effect:{region:source.id,destination:destination.id,template:subject.template,from:subject.state,to,count:part.count,ranges:part.selected}};
    }
    const combined=new Map();
    for(const [side,entries] of [["debit",inputs],["credit",outputs]])for(const entry of entries){
      const stock=this.resource(entry.region,entry.id),n=quantity(entry.amount);
      if(!stock||stock.unit!==entry.unit||!n)throw new Error("Invalid flow stock");
      const key=JSON.stringify([entry.region,entry.id]);if(!combined.has(key))combined.set(key,{...stock,debit:0n,credit:0n});
      combined.get(key)[side]+=n;
      const last=this.resourceLastEvent(entry.region,entry.id);if(last!==null)links.add(last);
    }
    const changes=[...combined.values()].map(s=>{
      if(s.amount<s.debit)throw new Error("Insufficient flow inputs");
      return {region:s.region,id:s.id,unit:s.unit,before:s.amount,after:s.amount-s.debit+s.credit,debit:s.debit,credit:s.credit};
    });
    if(changes.every(s=>s.before===s.after))throw new Error("Empty resource flow");
    const event=this.#record("resource-flow",reason,{flowId,flowKind:kind,resources:changes,boundary:boundary??null,requirements:checks,participants,...(support.length?{supportingWorkers:support}:{}),...(subjectPlan?{effects:[subjectPlan.effect]}:{}),causes:[...links].sort((a,b)=>a-b),evidence});
    for(const change of changes){const stock=this.#resources.get(change.region).get(change.id);stock.amount=change.after;stock.lastEvent=event.id;}
    if(subjectPlan){
      const {source,destination,sourceRuns,targetRuns,effect}=subjectPlan;
      this.#writeRuns(source,sourceRuns);
      if(source!==destination){this.#writeRuns(destination,targetRuns);this.#assignOwner(effect.ranges,destination.id)}
    }
    return event;
  }

  // An executed non-consumptive activity (e.g. attendance) records exact
  // participants, not a change in their physical or lifecycle state.
  recordParticipation({expectedRevision,region,activityId,template,state,ranges,reason,causes=[],evidence}){this.#assertWritable();
    if(expectedRevision!==this.#revision)throw Error("Stale participation");
    name(activityId,"activity id");name(reason,"reason");this.#checkState(template,state);
    const node=this.#node(region),segments=this.#identitySegments(ranges);
    if(node.children.length||!segments.length||segments.some(p=>p.leaf!==node||p.run.template!==template||p.run.state!==state))throw Error("Participation requires exact co-located eligible identities");
    const actual=segments.map(p=>p.run),count=actual.reduce((n,r)=>n+r.end-r.start,0n);
    return this.#record("activity",reason,{region,activityId,template,state,count,ranges:actual,causes:this.#validateCauses(causes),evidence:detailData(evidence??{})});
  }

  // Administrative classification of exact subjects, not an assertion of
  // voluntary activity, awareness, or the reason for nonfulfillment.
  recordAssessment({expectedRevision,region,activityId,template,state,ranges,reason,causes=[],evidence}){this.#assertWritable();
    if(expectedRevision!==this.#revision)throw Error("Stale assessment");
    name(activityId,"assessment id");name(reason,"reason");this.#checkState(template,state);
    const node=this.#node(region),segments=this.#identitySegments(ranges);
    if(node.children.length||!segments.length||segments.some(p=>p.leaf!==node||p.run.template!==template||p.run.state!==state))throw Error("Assessment requires exact current subject identities");
    const actual=segments.map(p=>p.run),count=actual.reduce((n,r)=>n+r.end-r.start,0n);
    return this.#record("activity",reason,{region,activityId,assessment:true,template,state,count,ranges:actual,causes:this.#validateCauses(causes),evidence:detailData(evidence??{})});
  }

  // A co-located multi-party occurrence. Each role gets a disjoint identity
  // selection from the pre-event state, and all effects are prepared first.
  commitInteraction({expectedRevision,region,interactionId,batches,roles,creation=[],costs=[],localTransfers=[],requirements=[],reason,causes=[],evidence,observation=false}){this.#assertWritable();
    if(expectedRevision!==this.#revision)throw new Error("Stale interaction");
    if(!Array.isArray(localTransfers)||localTransfers.length>64||localTransfers.length&&!observation)throw Error("Local stock transfers require an observed encounter");
    if(typeof observation!=="boolean"||observation&&(roles?.length<2||creation.length||costs.length||roles.some(r=>r.to!==undefined)))throw Error("Invalid non-consumptive encounter");
    name(interactionId,"interaction id");name(reason,"reason");const n=quantity(batches);
    const node=this.#node(region);
    if(!n||node.children.length||!Array.isArray(roles)||!roles.length||!Array.isArray(creation)||!Array.isArray(costs)||!Array.isArray(requirements))throw new Error("Invalid interaction");
    const links=new Set(this.#validateCauses(causes)),checks=[];
    for(const req of requirements){
      const c=this.condition(req.region,req.id);
      if(!c||typeof req.value!=="boolean"||c.value!==req.value)throw new Error("Unsatisfied interaction condition");
      if(c.lastEvent!==null)links.add(c.lastEvent);checks.push(c);
    }
    let rest=node.runs.map(r=>this.#currentRun(node,r));const participants=[],effects=[],ids=new Set();
    for(const role of roles){
      const id=name(role.id,"role id"),count=quantity(role.count);
      if(!count||ids.has(id))throw new Error("Invalid or duplicate role");
      ids.add(id);name(role.template,"role template");name(role.state,"role state");this.#checkState(role.template,role.state);
      if(role.to!==undefined&&!this.canTransition(role.template,role.state,role.to,"interaction"))throw new Error("Interaction transition forbidden");
      const predicate=this.#predicate(role.template,role.state);
      const part=role.ranges===undefined?take(rest,count,predicate):selectExact(rest,role.ranges);
      if(part.remaining||role.ranges!==undefined&&(part.count!==count||part.selected.some(r=>!predicate(r))))throw Error("Insufficient or mismatched distinct participants");
      rest=part.rest;
      participants.push({id,template:role.template,state:role.state,count,ranges:part.selected});
      const changed=role.to===undefined?part.selected:part.selected.map(r=>this.#changedState(r,role.to));
      if(role.to!==undefined)effects.push({role:id,from:role.state,to:role.to,ranges:part.selected,count});
      // Do not expose selected identities to any subsequent role.
      participants.at(-1).result=changed;
    }
    const created=[];let total=this.#total;
    for(const entry of creation){
      const template=name(entry.template,"creation template"),state=name(entry.state,"creation state"),count=quantity(entry.count);
      this.#checkState(template,state);const t=this.#templates.get(template);
      if(!count||!t.creationStates.includes(state))throw new Error("Creation state not allowed");
      const r={start:total,end:total+count,template,state,...(t.lifecycle?{reserves:lifecycleReserves(t.lifecycle,state)}:{})};
      created.push(r);total+=count;
    }
    const combined=new Map();
    for(const cost of costs){
      const stock=this.resource(cost.region,cost.id),amount=quantity(cost.amount);
      if(cost.region!==region||!stock||stock.unit!==cost.unit||!amount)throw new Error("Invalid interaction cost");
      const key=JSON.stringify([cost.region,cost.id]);if(!combined.has(key))combined.set(key,{...stock,debit:0n});
      combined.get(key).debit+=amount;
      const last=this.resourceLastEvent(cost.region,cost.id);if(last!==null)links.add(last);
    }
    // Local stock transfers preserve quantity without population effects.
    for(const t of localTransfers){
      const amount=quantity(t.amount),a=this.resource(region,t.from),b=this.resource(region,t.to);
      if(!amount||!a||!b||a.id===b.id||a.unit!==t.unit||b.unit!==t.unit)throw Error("Invalid local stock transfer");
      for(const [stock,side] of [[a,"debit"],[b,"credit"]]){
        const key=JSON.stringify([region,stock.id]);if(!combined.has(key))combined.set(key,{...stock,debit:0n,credit:0n});combined.get(key)[side]+=amount;
        const last=this.resourceLastEvent(region,stock.id);if(last!==null)links.add(last);
      }
    }
    const resources=[...combined.values()].map(s=>{
      if(s.amount<s.debit)throw new Error("Insufficient interaction stock");
      return {region:s.region,id:s.id,unit:s.unit,before:s.amount,after:s.amount-s.debit+(s.credit??0n),debit:s.debit,...(s.credit===undefined?{}:{credit:s.credit})};
    });
    if(!effects.length&&!created.length&&!resources.length&&!observation)throw new Error("Interaction has no committed effect");
    const runs=normalize([...rest,...participants.flatMap(p=>p.result),...created]);
    const detail=structuredCopy({region,interactionId,batches:n,participants:participants.map(({result,...p})=>p),effects,created,resources,requirements:checks,causes:[...links].sort((a,b)=>a-b),evidence,...(observation?{observation:true}:{})});
    const event=this.#record("interaction",reason,detail);
    if(!observation)this.#writeRuns(node,runs);this.#total=total;this.#assignOwner(created,region);
    for(const s of resources){const stock=this.#resources.get(s.region).get(s.id);stock.amount=s.after;stock.lastEvent=event.id;}
    return event;
  }

  // Synchronous single-writer transaction: one population effect and zero or
  // more stock debits. All feasibility checks occur before any mutation.
  commitOpportunity({expectedRevision,region,template,state,count,effect,reserveSignature,costs=[],opportunityId,reason,evidence,causes=[]}){this.#assertWritable();
    if(expectedRevision!==this.#revision)throw new Error("Stale opportunity");
    name(opportunityId,"opportunity id");name(reason,"reason");
    const node=this.#node(region),n=quantity(count);
    if(node.children.length||!n)throw new Error("Opportunity requires positive leaf cohort");
    this.#checkState(template,state);
    const selected=this.opportunityBatch({region,template,state,maxCount:n,effect,reserveSignature});
    if(selected.count!==n)throw new Error("Opportunity participants unavailable or heterogeneous");
    const plans=this.#plan(node,n,r=>r.template===template&&r.state===state&&lifecycleEqual(r.reserves,selected.reserves));
    if(!Array.isArray(causes)||causes.some(c=>!Number.isSafeInteger(c)||c<1||c>this.#events.length))throw new Error("Unknown causal event");
    if(!effect||!["transition","transfer","activity"].includes(effect.kind))throw new Error("Invalid opportunity effect");
    if(effect.kind==="transition"){this.#checkState(template,name(effect.to,"target state"));if(!this.canTransition(template,state,effect.to,"opportunity"))throw new Error("Lifecycle transition forbidden")}
    if(effect.restore&&effect.kind!=="activity")throw new Error("Reserve restoration requires activity");
    if(effect.kind==="transfer"){const target=this.#node(effect.to);if(target===node||target.children.length)throw new Error("Invalid transfer destination")}
    if(!Array.isArray(costs))throw new Error("Invalid costs");
    const combined=new Map();
    for(const c of costs){
      const stock=this.resource(c.region,c.id),amount=quantity(c.amount);
      if(!stock||stock.unit!==c.unit||!amount)throw new Error("Invalid resource debit");
      const key=JSON.stringify([c.region,c.id]);
      if(!combined.has(key))combined.set(key,{...stock,debit:0n});
      combined.get(key).debit+=amount;
    }
    const changes=[...combined.values()].map(s=>{
      if(s.amount<s.debit)throw new Error("Insufficient resources");
      return {region:s.region,id:s.id,unit:s.unit,before:s.amount,after:s.amount-s.debit,debit:s.debit};
    });
    if(effect.kind==="activity"&&!changes.length)throw new Error("Activity requires a committed effect");
    let restoration=null;
    if(effect.restore){
      const req=this.#requirement(template,state,effect.restore.requirement),amount=quantity(effect.restore.amount);
      if(!amount||!req.resource)throw new Error("Invalid restoration");
      const paid=changes.find(c=>c.region===region&&c.id===req.resource.id&&c.unit===req.resource.unit);
      if(!paid||paid.debit!==amount*req.resource.perReserve*n)throw new Error("Restoration requires exact resource conversion");
      restoration={requirement:req.id,before:selected.reserves[req.id],after:selected.reserves[req.id]+amount,perEntity:amount};
    }
    const stockCauses=changes.map(c=>this.resourceLastEvent(c.region,c.id)).filter(id=>id!==null);
    const detail=structuredCopy({id:opportunityId,causes:[...new Set([...causes,...stockCauses])].sort((a,b)=>a-b),evidence,resources:changes,...(restoration?{restoration}:{})});
    let event;
    if(effect.kind==="transition")event=this.#applySelectedTransition(plans,{region,template,from:state,to:effect.to,count:n,reason,opportunity:detail});
    else if(effect.kind==="transfer"){
      const target=this.#node(effect.to),p=plans[0];this.#writeRuns(target,normalize([...this.#runs(target),...p.selected]));this.#writeRuns(p.leaf,p.rest);this.#assignOwner(p.selected,effect.to);
      event=this.#record("transfer",reason,{from:region,to:effect.to,template,state,count:n,ranges:p.selected,opportunity:detail});
    }
    else {
      const p=plans[0];
      if(restoration)this.#writeRuns(p.leaf,normalize([...p.rest,...p.selected.map(r=>({...r,reserves:{...r.reserves,[restoration.requirement]:restoration.after}}))]));
      event=this.#record("activity",reason,{region,template,state,count:n,ranges:p.selected,opportunity:detail});
    }
    for(const c of changes){const stock=this.#resources.get(c.region).get(c.id);stock.amount=c.after;stock.lastEvent=event.id;}
    return event;
  }

  // Groups reference identity ranges; they never own or duplicate population.
  defineGroup({id,kind="group",members}){this.#assertWritable();
    name(id,"group id");name(kind,"group kind");
    if(this.#groups.has(id)||!Array.isArray(members))throw new Error("Invalid or duplicate group");
    const sorted=members.map(m=>{
      const start=quantity(m.start),end=quantity(m.end);
      if(start>=end||end>this.#total)throw new Error("Invalid group range");
      return {start,end};
    }).sort((a,b)=>a.start<b.start?-1:a.start>b.start?1:0);
    const ranges=[];
    for(const r of sorted){
      const last=ranges.at(-1);
      if(last&&last.end>r.start)throw new Error("Overlapping group membership");
      if(last&&last.end===r.start)last.end=r.end;else ranges.push({...r});
    }
    this.#groups.set(id,{id,kind,ranges});this.#revision++;this.#note([],{global:true});
    return this.group(id);
  }
  // Runtime creation of a new independent membership family. Founders
  // are exact currently co-located identities; definition and first
  // membership are one committed historical occurrence.
  commitGroupFoundation({expectedRevision,id,kind,region,template,states,ranges,reason,causes=[],evidence}){this.#assertWritable();
    if(expectedRevision!==this.#revision)throw Error("Stale group foundation");
    name(id,"group id");name(kind,"group family");name(reason,"reason");name(template,"template");
    if(this.#groups.has(id)||[...this.#groups.values()].some(g=>g.kind===kind))throw Error("Group foundation requires a new independent family");
    if(!Array.isArray(states)||!states.length||new Set(states).size!==states.length||states.some(s=>typeof s!=="string"))throw Error("Invalid group founder states");
    const node=this.#node(region),segments=this.#identitySegments(ranges),selected=segments.map(p=>p.run);
    if(node.children.length||segments.some(p=>p.leaf!==node||p.run.template!==template||!states.includes(p.run.state)))throw Error("Group founder state or location mismatch");
    const links=this.#validateCauses(causes),proof=evidence===undefined?undefined:detailData(evidence),members=groupUnion(selected);
    const event=this.#record("group-change",reason,{region,template,groupKind:kind,fromGroup:null,toGroup:id,count:groupSize(selected),ranges:selected,instructor:null,resources:[],causes:links,foundedGroup:true,...(proof===undefined?{}:{evidence:proof})});
    this.#groups.set(id,{id,kind,ranges:members,initialRanges:[],foundingEvent:event.id,lastEvent:event.id});
    return event;
  }
  // Exact membership change within a declared exclusive group family.
  // All stock and participant checks precede the committed occurrence.
  commitGroupChange({expectedRevision,region,template,states,ranges,kind,fromGroup=null,toGroup=null,reason,causes=[],evidence,costs=[],instructor=null}){this.#assertWritable();
    if(expectedRevision!==this.#revision)throw Error("Stale group change");
    name(reason,"reason");name(kind,"group family");name(template,"template");
    if(!Array.isArray(states)||!states.length||new Set(states).size!==states.length||states.some(s=>typeof s!=="string"))throw Error("Invalid group participant states");
    const node=this.#node(region);if(node.children.length)throw Error("Group change requires a leaf");
    const segments=this.#identitySegments(ranges),selected=segments.map(p=>p.run);
    if(segments.some(p=>p.leaf!==node||p.run.template!==template||!states.includes(p.run.state)))throw Error("Group participant state or location mismatch");
    const destination=this.#groups.get(toGroup);if(destination?.foundingEvent!==undefined&&!destination.ranges.length)throw Error("Dissolved group cannot be reopened");
    const plan=groupPlan(this.#groups,{kind,fromGroup,toGroup,ranges:selected});
    const links=new Set(this.#validateCauses(causes)),proof=evidence===undefined?undefined:detailData(evidence);
    let teacher=null;
    if(instructor!==null){
      if(!Array.isArray(instructor.states)||!instructor.states.length)throw Error("Invalid instructor states");
      const g=this.#groups.get(instructor.group);
      if(!g||g.kind!==kind)throw Error("Invalid instructor group");
      const people=this.#identitySegments(instructor.ranges),rs=people.map(p=>p.run);
      if(people.some(p=>p.leaf!==node||p.run.template!==template||!instructor.states.includes(p.run.state))||groupSize(groupIntersection(g.ranges,rs))!==groupSize(rs)||groupIntersection(groupUnion(selected),groupUnion(rs)).length)throw Error("Invalid instructor participants");
      teacher={region,group:g.id,ranges:rs,count:groupSize(rs)};
    }
    if(!Array.isArray(costs))throw Error("Invalid group costs");
    const debits=new Map();
    for(const c of costs){
      const stock=this.resource(region,c.id),amount=quantity(c.amount);
      if(c.region!==region||!stock||stock.unit!==c.unit||!amount)throw Error("Invalid group cost");
      if(!debits.has(c.id))debits.set(c.id,{...stock,debit:0n});
      debits.get(c.id).debit+=amount;
      const last=this.resourceLastEvent(region,c.id);if(last!==null)links.add(last);
    }
    const resources=[...debits.values()].map(s=>{if(s.debit>s.amount)throw Error("Insufficient group resources");return {region,id:s.id,unit:s.unit,before:s.amount,after:s.amount-s.debit,debit:s.debit}});
    const event=this.#record("group-change",reason,{region,template,groupKind:kind,fromGroup,toGroup,count:groupSize(selected),ranges:selected,instructor:teacher,resources,causes:[...links].sort((a,b)=>a-b),...(proof===undefined?{}:{evidence:proof})});
    for(const [g,next] of [[plan.from,plan.removed],[plan.to,plan.added]])if(g){
      if(g.initialRanges===undefined)g.initialRanges=g.ranges.map(r=>({...r}));
      g.ranges=next;g.lastEvent=event.id;
    }
    for(const s of resources){const stock=this.#resources.get(region).get(s.id);stock.amount=s.after;stock.lastEvent=event.id}
    return event;
  }
  groupRanges(id,{region=this.#root,template,state}={}){this.#assertBoundary();
    const g=this.#groups.get(id);if(!g)throw Error("Unknown group");
    return intersectMembers(this.ranges(region,state,template),g.ranges);
  }
  foundedGroups(prefix=""){this.#assertBoundary();if(typeof prefix!=="string")throw Error("Invalid group prefix");return [...this.#groups.values()].filter(g=>g.foundingEvent!==undefined&&g.id.startsWith(prefix)).map(g=>structuredCopy({id:g.id,kind:g.kind,members:g.ranges,foundingEvent:g.foundingEvent,lastEvent:g.lastEvent}))}
  groupMembershipBefore(id,ordinal,before=this.#events.length+1){this.#assertBoundary();
    const actor=quantity(ordinal,"group member identity"),g=this.#groups.get(id);
    if(!g||!Number.isSafeInteger(before)||before<1||before>this.#events.length+1)throw Error("Invalid historical group boundary");
    const contains=rs=>rs.some(r=>r.start<=actor&&actor<r.end);
    let member=contains(g.ranges),lastEvent=g.lastEvent??null;
    if(lastEvent===null||lastEvent<before)return {member,lastEvent};
    if(this.#groupJournal===null){this.#groupJournal=new Map();for(const e of this.#events)if(e.kind==="group-change")for(const k of new Set([e.fromGroup,e.toGroup].filter(x=>x!==null))){const rows=this.#groupJournal.get(k)??[];rows.push(e.id);this.#groupJournal.set(k,rows)}}
    const rows=this.#groupJournal.get(id)??[];
    if(rows.at(-1)!==lastEvent)throw Error("Invalid historical group journal");
    let i=rows.length-1;for(;i>=0&&rows[i]>=before;i--){const e=this.#events.get(rows[i]-1);if(contains(e.ranges)){if(e.toGroup===id)member=false;if(e.fromGroup===id)member=true}}
    return {member,lastEvent:rows[i]??null};
  }
  groupMembersBefore(id,before=this.#events.length+1){this.#assertBoundary();
    const g=this.#groups.get(id);if(!g||!Number.isSafeInteger(before)||before<1||before>this.#events.length+1||g.foundingEvent!==undefined&&g.foundingEvent>=before)throw Error("Invalid historical group boundary");
    let ranges=g.ranges.map(r=>({...r})),lastEvent=g.lastEvent??null;
    if(lastEvent===null||lastEvent<before)return {ranges,lastEvent};
    if(this.#groupJournal===null){this.#groupJournal=new Map();for(const e of this.#events)if(e.kind==="group-change")for(const k of new Set([e.fromGroup,e.toGroup].filter(x=>x!==null))){const rows=this.#groupJournal.get(k)??[];rows.push(e.id);this.#groupJournal.set(k,rows)}}
    const rows=this.#groupJournal.get(id)??[];
    if(rows.at(-1)!==lastEvent)throw Error("Invalid historical group journal");
    let i=rows.length-1;for(;i>=0&&rows[i]>=before;i--){const e=this.#events.get(rows[i]-1);if(e.toGroup===id)ranges=selectExact(ranges,e.ranges).rest;if(e.fromGroup===id)ranges=groupUnion([...ranges,...e.ranges])}
    return {ranges:groupUnion(ranges),lastEvent:rows[i]??null};
  }
  groupLastEvent(id){this.#assertBoundary();const g=this.#groups.get(id);if(!g)throw Error("Unknown group");return g.lastEvent??null}
  groupMembers(id){this.#assertBoundary();const g=this.#groups.get(id);if(!g)throw Error("Unknown group");return g.ranges.map(r=>({...r}))}
  group(id){this.#assertBoundary();
    const g=this.#groups.get(id);if(!g)throw new Error("Unknown group");
    const intersections=[];
    for(const r of this.ranges()){
      for(const m of g.ranges){
        if(m.start>=r.end)break;
        if(m.end<=r.start)continue;
        intersections.push({...r,start:r.start>m.start?r.start:m.start,end:r.end<m.end?r.end:m.end});
      }
    }
    return {id:g.id,kind:g.kind,members:g.ranges.map(r=>({...r})),...this.#summarize(intersections)};
  }
  // Historical identity lookup is intentionally independent of current cohort merging.
  // Optional exclusive event-ID frontier and union of event kinds/mechanisms.
  // Apply the selector before cloning evidence (often much larger than the
  // event header). Returned rows remain independent defensive copies.
  entityHistory(ordinal,after=0,options={}){this.#assertBoundary();
    const id=quantity(ordinal,"entity ordinal");
    if(id>=this.#total||!Number.isSafeInteger(after)||after<0)throw new RangeError("Invalid history query");
    if(!options||typeof options!=="object"||![Object.prototype,null].includes(Object.getPrototypeOf(options))||Object.keys(options).some(k=>!["before","kinds","mechanisms"].includes(k)))throw Error("Invalid entity history selector");
    const {before=this.#events.length+1,kinds,mechanisms}=options;
    if(!Number.isSafeInteger(before)||before<1||before>this.#events.length+1||
       [kinds,mechanisms].some(xs=>xs!==undefined&&(!Array.isArray(xs)||Array.from(xs).some(x=>typeof x!=="string"||!x))))throw Error("Invalid entity history selector");
    const byKind=new Set(kinds),byMechanism=new Set(mechanisms),filtered=kinds!==undefined||mechanisms!==undefined;
    const has=ranges=>(ranges??[]).some(r=>id>=r.start&&id<r.end);
    const matches=[];
    for(const e of this.#events.range(after,before-1)){
      if(filtered&&!byKind.has(e.kind)&&!byMechanism.has(e.activityId)&&!byMechanism.has(e.interactionId)&&!byMechanism.has(e.flowId)&&!byMechanism.has(e.movementId)&&!byMechanism.has(e.opportunity?.id))continue;
      if(has(e.ranges)||has(e.created)||(e.effects??[]).some(p=>has(p.ranges))||(Array.isArray(e.participants)?e.participants.some(p=>has(p.ranges)):has(e.participants?.ranges))||has(e.instructor?.ranges)||(e.supportingWorkers??[]).some(p=>has(p.ranges)))matches.push(structuredCopy(e));
    }
    return matches;
  }
  // Sparse domain projections can advance a cursor without cloning unrelated events.
  mechanismEvents(after,ids){this.#assertBoundary();if(!Number.isSafeInteger(after)||after<0||after>this.#events.length||!Array.isArray(ids)||ids.some(id=>typeof id!=="string"))throw Error("Invalid mechanism cursor");const wanted=new Set(ids),events=[];for(const e of this.#events.range(after)){if(wanted.has(e.activityId??e.interactionId??e.flowId??e.movementId??e.opportunity?.id))events.push(structuredCopy(e))}return {next:this.#events.length,events}}
  events(after=0,limit=Number.MAX_SAFE_INTEGER){this.#assertBoundary();if(!Number.isSafeInteger(after)||after<0||!Number.isSafeInteger(limit)||limit<0)throw new RangeError("Invalid event page");return Array.from(this.#events.range(after,Math.min(this.#events.length,after+limit)),structuredCopy)}
}

export { MacroWorld };
