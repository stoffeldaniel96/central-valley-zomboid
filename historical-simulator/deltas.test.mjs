import { MacroWorld } from "./macro-world.mjs";
import { ActivationScheduler } from "./activation.mjs";

function runDeltaTests(){
  let passed=0;const eq=(a,b)=>{if(a!==b)throw Error(`Expected ${b}, got ${a}`)},a=x=>{if(!x)throw Error("Assertion failed")},throws=f=>{let ok=false;try{f()}catch{ok=true}a(ok)},test=f=>{f();passed++};
  const world=()=>new MacroWorld({id:"delta",count:1});
  test(()=>{const w=world(),s=new ActivationScheduler({world:w});let first=true,changed=false,seen=[];s.register({id:"delta",planDelta:({revisit})=>{if(first){first=false;return {upsert:Array.from({length:1000},(_,i)=>({key:"k"+i,at:100+i,payload:i}))}}if(changed){changed=false;return {upsert:[{key:"k500",at:2,payload:500}],remove:["k0"]}}return {remove:revisit.map(t=>t.key)}},execute:({activation})=>seen.push(activation.payload)});eq(s.next().at,100n);eq(s.queueStats().deltaTasks,1000);s.advance(1);eq(s.queueStats().deltaTasks,1000);changed=true;w.transition({region:"world",from:"living",to:"changed",count:1,reason:"fixture"});eq(s.next().at,2n);eq(s.queueStats().deltaTasks,1001);eq(s.queueStats().pending,999);s.advance(2);eq(seen.join(","),"500");eq(s.queueStats().pending,998);eq(s.queueStats().legacyTasks,0)});
  test(()=>{const w=world(),s=new ActivationScheduler({world:w});let hits=0,first=true;s.register({id:"delta",planDelta:({time,revisit})=>{const keys=first?["k"]:revisit.map(t=>t.key);first=false;return {upsert:keys.map(key=>({key,at:time}))}},execute:()=>{hits++}});s.advance(0);eq(hits,1);s.advance(5);eq(hits,1);w.transition({region:"world",from:"living",to:"changed",count:1,reason:"fixture"});s.advance(5);eq(hits,2);s.wake("delta","k");s.advance(5);eq(hits,3)});
  test(()=>{const w=world(),s=new ActivationScheduler({world:w});let hits=0;s.register({id:"delta",planDelta:()=>({remove:["explicit"]}),execute:()=>{hits++}});s.schedule("delta",{key:"explicit",at:2});eq(s.next().at,2n);s.advance(2);eq(hits,1)});
  test(()=>{const w=world(),s=new ActivationScheduler({world:w});s.register({id:"delta",planDelta:()=>({upsert:[{key:"k",at:2}]}),execute:()=>{}});s.schedule("delta",{key:"k",at:3});throws(()=>s.next())});
  test(()=>{const w=world(),s=new ActivationScheduler({world:w});let first=true;s.register({id:"delta",planDelta:()=>{if(first){first=false;return {upsert:[{key:"k",at:0}]}}return {}},execute:()=>{}});throws(()=>s.advance(0))});
  test(()=>{const w=world(),s=new ActivationScheduler({world:w});let first=true,seen=[];s.register({id:"b",planDelta:({revisit})=>{if(first){first=false;return {upsert:[{key:"d",at:2,priority:-1},{key:"e",at:2}]}}return {remove:revisit.map(t=>t.key)}},execute:({activation})=>seen.push(activation.key)});s.register({id:"a",plan:({time})=>time<=2n?[{key:"p",at:2}]:[],execute:({activation})=>seen.push(activation.key)});s.schedule("b",{key:"x",at:2});s.advance(2);eq(seen.join(","),"d,p,e,x")});
  return passed;
}

console.log(runDeltaTests()+" activation delta tests passed");
