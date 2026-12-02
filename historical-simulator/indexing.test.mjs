import { OwnershipIndex } from "./ownership.mjs";
import { MacroWorld } from "./macro-world.mjs";
import { ForceRegistry, registerReferenceForces } from "./forces.mjs";
import { OpportunityRegistry, OpportunityResolver } from "./opportunities.mjs";
import { ActivationScheduler, createMaintenanceRule } from "./activation.mjs";
import { InteractionRegistry, InteractionEngine } from "./interactions.mjs";

function runIndexTests(){
  let passed=0;const a=x=>{if(!x)throw Error("Assertion failed")},eq=(x,y)=>{if(x!==y)throw Error(`Expected ${y}, got ${x}`)},throws=f=>{let ok=false;try{f()}catch{ok=true}a(ok)},test=f=>{f();passed++};
  const json=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?String(v):v);
  test(()=>{const idx=new OwnershipIndex(),base=10n**24n;idx.assign(0n,base,"a");idx.assign(7n,9n,"b");eq(idx.lookup(6n),"a");eq(idx.lookup(7n),"b");eq(idx.lookup(9n),"a");eq([...idx.ranges()].length,3);idx.assign(7n,9n,"a");eq([...idx.ranges()].length,1);idx.assign(base,base+100n,"b");eq(idx.lookup(base),"b");eq(idx.lookup(base+100n),null)});
  test(()=>{const idx=new OwnershipIndex(),oracle=Array(500).fill("a");idx.assign(0n,500n,"a");let seed=45;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed};for(let i=0;i<1000;i++){const s=random()%500,e=Math.min(500,s+1+random()%45),owner=String(random()%9);idx.assign(BigInt(s),BigInt(e),owner);oracle.fill(owner,s,e);for(let j=0;j<500;j++)eq(idx.lookup(BigInt(j)),oracle[j]);const ranges=[...idx.ranges()];eq(ranges[0].start,0n);eq(ranges.at(-1).end,500n);for(let j=1;j<ranges.length;j++){eq(ranges[j-1].end,ranges[j].start);a(ranges[j-1].region!==ranges[j].region)}}});
  const w0=()=>{const w=new MacroWorld({id:"index",templates:[{id:"human",creationStates:["living"]}],populations:[{template:"human",state:"living",count:12}]});w.partition("world",[{id:"a",count:4},{id:"b",count:4},{id:"c",count:4}]);return w};
  const verify=w=>{for(const r of w.ranges())for(let id=r.start;id<r.end;id++){const e=w.locate(id);eq(e.region,r.region);eq(e.state,r.state)}let total=0n;for(const r of w.ownershipRanges())total+=r.end-r.start;eq(total,w.total)};
  test(()=>{const w=w0();verify(w);w.transfer({from:"a",to:"b",template:"human",state:"living",count:2,reason:"fixture"});verify(w);w.transferEntity({ordinal:3,expectedRevision:w.revision,to:"c",reason:"fixture"});verify(w);w.transitionEntity({ordinal:3,expectedRevision:w.revision,to:"ill",reason:"fixture"});verify(w);w.partition("b",[{id:"b1",count:3},{id:"b2",count:3}]);verify(w);w.commitInteraction({expectedRevision:w.revision,region:"c",interactionId:"birth",batches:1,roles:[{id:"parent",template:"human",state:"living",count:1}],creation:[{template:"human",state:"living",count:2}],reason:"fixture"});verify(w);eq(w.locate(13).region,"c");eq(w.total,14n)});
  test(()=>{const w=w0();let cursor=w.effectRevision;w.advanceLifecycle(5);eq(w.changesSince(cursor).regions.length,0);w.transferEntity({ordinal:0,expectedRevision:w.revision,to:"b",reason:"fixture"});let c=w.changesSince(cursor);eq(json(c.regions),json(["a","b"]));eq(c.topology,false);cursor=c.cursor;w.partition("c",[{id:"c1",count:2},{id:"c2",count:2}]);c=w.changesSince(cursor);eq(c.topology,true);eq(json(c.regions),json(["c","c1","c2"]));cursor=c.cursor;w.defineGroup({id:"g",members:[{start:0,end:1}]});eq(w.changesSince(cursor).global,true);throws(()=>w.changesSince(w.effectRevision+1))});
  test(()=>{const w=w0();const r=new OpportunityRegistry();r.register({id:"move",facts:["route"],effect:{kind:"transfer"}});const forces=new ForceRegistry();forces.register({id:"test",channel:"test",metric:"value",unit:"q",lower:1,scale:1});const resolver=new OpportunityResolver({world:w,forces,registry:r});const e=resolver.resolve({region:"a",template:"human",state:"living",maxCount:2,offers:[{id:"move",destination:"c"}],provider:()=>({facts:{route:true},current:{value:{value:0,unit:"q"}},after:{value:{value:1,unit:"q"}}})}).event;a(e);verify(w);eq(w.locate(0).region,"c")});
  const contact=({n=100,remote=false}={})=>{
    const w=new MacroWorld({id:"contact",templates:[{id:"human",states:["living","changed"],lifecycle:{transitions:[{from:"living",to:"changed",via:"interaction"}]}}],populations:[{template:"human",state:"living",count:BigInt(n)*2n}]});
    w.partition("world",Array.from({length:n},(_,i)=>({id:"r"+i,count:2})));
    if(remote)w.defineCondition({region:"world",id:"gate",value:false});
    const r=new InteractionRegistry();r.register({id:"pair",roles:[{id:"a",selector:{states:["living"]},to:"changed"},{id:"b",selector:{states:["living"]},to:"changed"}],requirements:remote?[{region:"world",id:"gate",value:true}]:[],maxBatches:1,period:10});
    const e=new InteractionEngine({world:w,registry:r}),s=new ActivationScheduler({world:w});let calls=0;
    const old=e.preview.bind(e);e.preview=(...args)=>{calls++;return old(...args)};
    e.install(s);return {w,e,s,calls:()=>calls};
  };
  test(()=>{const {w,s,calls}=contact();s.next();eq(calls(),100);s.advance(5);eq(calls(),100);w.transferEntity({ordinal:0,expectedRevision:w.revision,to:"r1",reason:"fixture"});s.next();eq(calls(),102);s.advance(9);eq(calls(),102)});
  test(()=>{const {w,s,calls}=contact({n:5,remote:true});s.next();eq(calls(),5);eq(s.next(),null);w.setCondition({region:"world",id:"gate",value:true,reason:"fixture"});eq(s.next().at,10n);eq(calls(),10);s.advance(10);eq(w.summary().counts.changed,10n);eq(w.events().filter(e=>e.kind==="interaction").length,5)});
  test(()=>{const {w,s}=contact({n:3});s.next();w.partition("r0",[{id:"a",count:1},{id:"b",count:1}]);s.advance(10);eq(w.summary("r0").counts.living,2n);eq(w.summary().counts.changed,4n)});
  test(()=>{const t={id:"human",tags:["requires:energy"],states:["living","dead"],lifecycle:{transitions:[{from:"living",to:"dead",via:"exhaustion"}],requirements:[{id:"food",forceId:"viability.energy",metric:"energyBalance",states:["living"],capacity:10,drain:1,onExhaustion:"dead",resource:{id:"food",unit:"q",perReserve:1}}]}};
    const w=new MacroWorld({id:"maintenance",templates:[t],populations:[{template:"human",state:"living",count:100}]});w.partition("world",Array.from({length:100},(_,i)=>({id:"r"+i,count:1})));for(let i=0;i<100;i++)w.defineResource({region:"r"+i,id:"food",unit:"q",amount:i===0?10:0});
    const r=new OpportunityRegistry();r.register({id:"eat",facts:["access"],selector:{all:["phase:metabolic"]},effect:{kind:"activity",restore:{requirement:"food",amount:2}},costs:[{id:"food",unit:"q",perEntity:2}]});
    const resolver=new OpportunityResolver({world:w,forces:registerReferenceForces(),registry:r}),s=new ActivationScheduler({world:w});const rule=createMaintenanceRule({resolver,registry:r,context:()=>({tags:["phase:metabolic"],facts:{access:true}})});let scanned=0;const old=w.ranges.bind(w);w.ranges=(...args)=>{if(args[0]?.startsWith("r"))scanned++;return old(...args)};s.register(rule);eq(s.next().at,2n);eq(scanned,100);s.advance(1);eq(scanned,100);s.advance(2);eq(w.events().length,1);a(scanned<110);eq(s.next().at,4n)});
  return passed;
}

console.log(runIndexTests()+" indexing tests passed");
