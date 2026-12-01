import { MacroWorld } from "./macro-world.mjs";
import { ForceRegistry, registerReferenceForces } from "./forces.mjs";

function runTests(){
  let passed=0;const a=x=>{if(!x)throw new Error("Assertion failed")},eq=(x,y)=>a(x===y),throws=f=>{let ok=false;try{f()}catch{ok=true}a(ok)},test=f=>{f();passed++};
  const metric=(value,unit="ratio",evidence="fixture")=>({value,unit,evidence});
  const living={template:"plant",state:"growing",tags:["requires:water","requires:energy","phase:metabolic"]};
  const reg=()=>registerReferenceForces();
  test(()=>{const r=reg();eq(r.applicable(living).length,2);eq(r.definitions({tags:["persistent"]}).length,3);eq(r.applicable({...living,tags:["requires:water"]}).length,0)});
  test(()=>{const r=reg(),e=r.evaluate(living,{waterBalance:metric(.25),energyBalance:metric(1.5)});eq(e.forces[0].pressure,.75);eq(e.forces[0].direction,"increase");eq(e.forces[1].pressure,0);eq(e.forces[0].evidence,"fixture")});
  test(()=>{const r=reg(),e=r.evaluate(living,{waterBalance:metric(2,"litres")});eq(e.unknown.length,2);eq(e.forces[0].status,"unknown");a(!Object.hasOwn(e.forces[0],"pressure"))});
  test(()=>{const r=reg(),s={template:"cow",state:"living",tags:["can:avoid-hazard","requires:water","phase:metabolic"]};const e=r.compare(s,{waterBalance:metric(.2),hazardExposure:metric(.1)},{waterBalance:metric(.8),hazardExposure:metric(.7)});a(Math.abs(e.channelScores.viability-.6)<1e-9);a(Math.abs(e.channelScores.safety+.6)<1e-9);eq(e.complete,true);eq(r.compare(s,{},{}).complete,false)});
  test(()=>{const r=new ForceRegistry();r.register({id:"test",channel:"test",metric:"temp",unit:"C",lower:10,upper:20,scale:5,weight:2,selector:{all:["a"],any:["b","c"],none:["d"],templates:["x"],states:["live"]}});const s={template:"x",state:"live",tags:["a","c"]};eq(r.evaluate(s,{temp:metric(25,"C")}).forces[0].weightedPressure,2);eq(r.evaluate(s,{temp:metric(25,"C")}).forces[0].direction,"decrease");eq(r.applicable({...s,tags:["a","c","d"]}).length,0);eq(r.applicable({...s,state:"dead"}).length,0)});
  test(()=>{const r=reg(),d=r.definitions()[0];d.selector.all.length=0;eq(r.applicable({...living,tags:[]}).length,0);throws(()=>r.register(d));throws(()=>r.register({...d,id:"bad",scale:0}));throws(()=>r.register({...d,id:"bad2",selector:{typo:[]}}))});
  test(()=>{const r=reg(),world=new MacroWorld({id:"mixed",templates:[{id:"human",tags:["requires:water","requires:energy"]},{id:"tree",tags:["requires:water"]},{id:"rock"}],populations:[{template:"human",state:"living",count:10n**18n},{template:"tree",state:"growing",count:12},{template:"rock",state:"inert",count:5}]});let calls=0;const e=r.evaluateWorld(world,"world",c=>{calls++;return {tags:c.state==="inert"?[]:["phase:metabolic"],measurements:{waterBalance:metric(.5),energyBalance:metric(1)}}});eq(calls,3);eq(e[0].count,10n**18n);eq(e[0].forces.length,2);eq(e[1].forces.length,1);eq(e[2].forces.length,0);eq(world.events().length,0)});
  test(()=>{const r=reg(),world=new MacroWorld({id:"world",templates:[{id:"human",tags:["requires:water"]}],populations:[{template:"human",state:"living",count:8}]});world.transition({region:"world",template:"human",from:"living",to:"dead",count:2,reason:"fixture"});let n=0;const e=r.evaluateWorld(world,"world",c=>{n++;return {tags:c.state==="living"?["phase:metabolic"]:[],measurements:{waterBalance:metric(0)}}});eq(n,2);eq(e.find(c=>c.state==="dead").forces.length,0);eq(e.find(c=>c.state==="living").count,6n)});
  return passed;
}

console.log(runTests()+" force registry tests passed");
