import test from "node:test";
import assert from "node:assert/strict";
import {routeSlackCalendar} from "./obligation-route-slack.mjs";
const calendar={version:1,at:1n,windows:[{agreement:1,start:8n,due:11n},{agreement:2,start:9n,due:12n}],fulfills:{}};
const project=(alternatives,roots)=>routeSlackCalendar(calendar,{alternatives,roots,home:"home",workplace:id=>id===1?"work":"home",blockedRegion:()=>null});
const journey={destination:{origin:"home",region:"work"},route:{status:"found",expectedTravelTicks:3n},
 leg:{region:"junction",ticks:1n},activity:{homeRoute:{origin:"work",region:"home",travelTicks:4n}}};
test("offered directed multileg routes supply only witnessed arrival and departure slack",()=>{
 const a=project([{owner:"work",context:{journey}},{owner:"rest",context:{kind:"rest",region:"home"}}],{work:"w",rest:"r"});
 assert.deepEqual(a.arrivals,{w:"junction","w-remaining":"work","w-followup-0":"home"});
 assert.deepEqual(a.windows.map(w=>w.travel),[{home:3n,junction:2n},{junction:6n,work:4n}]);
 const b=project([{owner:"work",context:{journey:{...journey,activity:null}}}],{work:"w"});
 assert.deepEqual(b.windows[1].travel,{});
 assert.equal(b.origin,"home");
});
test("exploration gives a projected first leg but no invented route to the workplace",()=>{
 const a=project([{owner:"explore",context:{journey:{...journey,route:{status:"unknown"},exploratory:true,activity:null}}}],{explore:"e"});
 assert.deepEqual(a.arrivals,{e:"junction"});assert.deepEqual(a.windows[0].travel,{});
 assert.throws(()=>project([{owner:"explore",context:{journey}},{owner:"rest",context:{kind:"rest",region:"work"}}],{explore:"e",rest:"r"}),/Conflicting/);
});
