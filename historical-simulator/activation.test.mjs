import { MacroWorld } from "./macro-world.mjs";
import { registerReferenceForces } from "./forces.mjs";
import { OpportunityRegistry, OpportunityResolver } from "./opportunities.mjs";
import { ActivationScheduler, createMaintenanceRule } from "./activation.mjs";

function runTests(){
  let passed=0;const assert=x=>{if(!x)throw new Error("Assertion failed")},eq=(a,b)=>{if(a!==b)throw new Error(`Expected ${b}, got ${a}`)},throws=f=>{let ok=false;try{f()}catch{ok=true}assert(ok)},test=f=>{f();passed++};
  const template=(id,resource,metric,forceId,capacity=10,drain=2)=>({id,tags:[forceId==="viability.energy"?"requires:energy":"requires:water"],states:["living","dead"],lifecycle:{transitions:[{from:"living",to:"dead",via:"exhaustion"},{from:"living",to:"dead",via:"external"}],requirements:[{id:resource,forceId,metric,states:["living"],capacity,drain,onExhaustion:"dead",resource:{id:resource,unit:"quantum",perReserve:1}}]}});
  const simple=()=>new MacroWorld({id:"simple",count:3});
  const setup=({accessible=true,count=4}={})=>{
    const w=new MacroWorld({id:"mixed",templates:[template("human","food","energyBalance","viability.energy"),template("cow","food","energyBalance","viability.energy"),template("plant","water","waterBalance","viability.water",12,2)],populations:[{template:"human",state:"living",count},{template:"cow",state:"living",count:3},{template:"plant",state:"living",count:3}]});
    w.defineResource({region:"world",id:"food",unit:"quantum",amount:20});w.defineResource({region:"world",id:"water",unit:"quantum",amount:8});
    const registry=new OpportunityRegistry();
    for(const [id,tag] of [["food","requires:energy"],["water","requires:water"]])registry.register({id:"consume."+id,selector:{all:[tag,"phase:metabolic"]},facts:["accessible"],effect:{kind:"activity",restore:{requirement:id,amount:4}},costs:[{id,unit:"quantum",perEntity:4}]});
    const resolver=new OpportunityResolver({world:w,forces:registerReferenceForces(),registry});
    const scheduler=new ActivationScheduler({world:w});
    scheduler.register(createMaintenanceRule({resolver,registry,context:()=>({tags:["phase:metabolic"],facts:{accessible}})}));
    return {w,scheduler};
  };
  const json=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?String(v):v);
  test(()=>{const w=simple(),s=new ActivationScheduler({world:w}),seen=[];s.register({id:"b",execute:({activation,time})=>seen.push([activation.key,time])});s.register({id:"a",execute:({activation,time})=>seen.push([activation.key,time])});s.schedule("b",{key:"late",at:5});s.schedule("a",{key:"second",at:2});s.schedule("b",{key:"first",at:2,priority:-1});s.schedule("a",{key:"third",at:2});const r=s.advance(5);eq(r.complete,true);eq(r.activations,4);eq(json(seen),json([["first",2n],["second",2n],["third",2n],["late",5n]]));eq(w.eventCount,0)});
  test(()=>{const {w,scheduler:s}=setup();eq(s.next().at,2n);const r=s.advance(8);eq(r.complete,true);eq(w.time,8n);eq(w.resource("world","food").amount,0n);eq(w.resource("world","water").amount,0n);eq(w.summary().counts.dead,10n);const e=w.events();const food=e.filter(x=>x.opportunity?.id==="consume.food");eq(food.length,2);eq(food.reduce((n,x)=>n+x.count,0n),5n);eq(food[0].at,2n);eq(e.filter(x=>x.at===5n&&x.via==="exhaustion").reduce((n,x)=>n+x.count,0n),2n);eq(e.filter(x=>x.at===7n&&x.via==="exhaustion").reduce((n,x)=>n+x.count,0n),5n);eq(e.filter(x=>x.at===6n&&x.via==="exhaustion").reduce((n,x)=>n+x.count,0n),1n);eq(e.filter(x=>x.at===8n&&x.via==="exhaustion").reduce((n,x)=>n+x.count,0n),2n)});
  test(()=>{const a=setup(),b=setup();a.scheduler.advance(8);let r,calls=0;do{r=b.scheduler.advance(8,{budget:1});calls++;assert(calls<100);assert(r.units<=1)}while(!r.complete);eq(json(a.w.events()),json(b.w.events()));eq(json(a.w.summary()),json(b.w.summary()));assert(calls>1)});
  test(()=>{const a=setup(),b=setup();a.scheduler.advance(8);for(let t=0;t<=8;t++)b.scheduler.advance(t);eq(json(a.w.events()),json(b.w.events()));eq(json(a.w.summary()),json(b.w.summary()))});
  test(()=>{const {w,scheduler:s}=setup();const r=s.advance(8,{budget:0});eq(r.complete,false);eq(w.time,0n);eq(w.eventCount,0);const r2=s.advance(2,{budget:1});eq(r2.complete,false);eq(w.time,2n);eq(w.eventCount,0);s.advance(2);assert(w.eventCount>0)});
  test(()=>{const w=new MacroWorld({id:"deadline",templates:[template("human","food","energyBalance","viability.energy")],populations:[{template:"human",state:"living",count:1}]});const s=new ActivationScheduler({world:w});let seen;s.register({id:"observe",execute:()=>{seen=w.locate(0).state}});s.schedule("observe",{key:"same",at:5,priority:-999});s.advance(5);eq(seen,"dead");eq(w.events()[0].at,5n)});
  test(()=>{const w=simple(),s=new ActivationScheduler({world:w});let hits=0;s.register({id:"blocked",plan:({time})=>[{key:"k",at:time}],execute:()=>{hits++}});s.advance(0);eq(hits,1);s.advance(5);eq(hits,1);w.transition({region:"world",from:"living",to:"changed",count:1,reason:"external fixture"});s.advance(5);eq(hits,2)});
  test(()=>{const a=setup({accessible:false}),b=setup({accessible:false});a.scheduler.advance(8);for(let t=0;t<=8;t++)b.scheduler.advance(t);eq(json(a.w.events()),json(b.w.events()));eq(a.w.resource("world","food").amount,20n);eq(a.w.events().filter(x=>x.kind==="activity").length,0)});
  test(()=>{const w=simple(),s=new ActivationScheduler({world:w});let hits=0;s.register({id:"chain",execute:({time,schedule})=>{hits++;if(hits<3)schedule("chain",{key:"recur",at:time+1n})}});s.schedule("chain",{key:"recur",at:1});throws(()=>s.schedule("chain",{key:"recur",at:2}));s.schedule("chain",{key:"cancel",at:1});eq(s.cancel("chain","cancel"),true);s.advance(10);eq(hits,3);throws(()=>s.schedule("chain",{key:"past",at:9}));throws(()=>s.advance(9))});
  test(()=>{const w=simple(),s=new ActivationScheduler({world:w});let hits=0;s.register({id:"blocked",plan:({time})=>[{key:"k",at:time}],execute:()=>{hits++}});s.register({id:"event",execute:()=>w.transition({region:"world",from:"living",to:"changed",count:1,reason:"scheduled fixture"})});s.schedule("event",{key:"change",at:3});s.advance(5);eq(hits,2);eq(w.events()[0].at,3n)});
  test(()=>{const n=10n**24n,w=new MacroWorld({id:"huge",templates:[template("organism","food","energyBalance","viability.energy")],populations:[{template:"organism",state:"living",count:n}]});const s=new ActivationScheduler({world:w});const r=s.advance(1000000000);eq(r.units,2);eq(r.exhaustions,1);eq(w.events()[0].count,n);eq(w.summary().segments,1)});
  test(()=>{const w=simple(),s=new ActivationScheduler({world:w});s.register({id:"bad",plan:()=>{w.transition({region:"world",from:"living",to:"changed",count:1,reason:"invalid planner"});return []},execute:()=>{}});throws(()=>s.advance(1))});
  return passed;
}

console.log(runTests()+" activation tests passed");
