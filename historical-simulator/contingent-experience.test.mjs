import test from "node:test";
import assert from "node:assert/strict";
import {estimateObservedActivity,observedExchangeProbability,projectObservedSupplyChain} from "./contingent-experience.mjs";
test("activity evidence distinguishes unknown from failure and excludes stale or unrelated observations",()=>{
 const scope={actor:0n,counterpart:1n,mechanism:"production",at:10n,maxAge:4n};
 const row=(event,outcome,observedAt=8n,actor=1n)=>({observer:0n,actor,mechanism:"production",event,outcome,observedAt});
 const observations=[row(1,"completed"),row(2,"failed"),row(3,"unknown"),row(4,"completed",5n),row(5,"completed",8n,2n)];
 const e=estimateObservedActivity({...scope,observations});
 assert.equal(e.probabilityBps,5000);assert.deepEqual(e.causes,[1,2,3]);assert.equal(e.unknown,1);
 assert.equal(estimateObservedActivity({...scope,observations:[row(3,"unknown")]}).probabilityBps,null);
 assert.equal(estimateObservedActivity({...scope,observations:[row(2,"failed")]}).probabilityBps,0);
 assert.equal(estimateObservedActivity({...scope,observations:[],prior:{success:1,failure:3}}).probabilityBps,2500);
 assert.throws(()=>estimateObservedActivity({...scope,observations:[{...row(1,"completed"),observer:2n}]}),/Invalid actor-attributed/);
 assert.throws(()=>estimateObservedActivity({...scope,observations:[row(1,"completed",11n)]}),/Invalid actor-attributed/);
});
test("exchange probability preserves assent and settlement stages and evidence",()=>{
 const scope={actor:0n,counterpart:1n,region:"market",at:10n,give:[],receive:[]};
 const e={actor:0n,counterpart:1n,region:"market",asOf:10n,assent:{probabilityBps:6000,causes:[1,2]},settlement:{probabilityBps:5000,causes:[2,3]}};
 const provider={estimateNegotiation:(actor,q)=>{assert.equal(actor,0n);assert.equal(q.counterpart,1n);return e}};
 assert.deepEqual(observedExchangeProbability(provider,scope),{actor:0n,counterpart:1n,region:"market",asOf:10n,assentBps:6000,settlementBps:5000,probabilityBps:3000,causes:[1,2,3]});
 assert.throws(()=>observedExchangeProbability(provider,{...scope,at:11n}),/Stale or foreign/);
});

test("known input and output, observed completion and conditional exchange compose a scoped chain",()=>{
 const lot=(unit,quantity)=>({unit,quantity}),scope={actor:0n,counterpart:1n,at:10n,horizon:5n,region:"market",maxAge:4n};
 const args={...scope,capability:{observer:0n,actor:1n,mechanism:"production",observedAt:8n,event:1,delay:2n,input:[lot("raw",1n)],output:[lot("food",2n)]},offer:{give:[lot("raw",1n)],receive:[lot("note",1n)]},purchase:{delay:3n,give:[lot("note",1n)],receive:[lot("food",1n)]},observations:[{observer:0n,actor:1n,mechanism:"production",observedAt:8n,event:2,outcome:"completed"},{observer:0n,actor:1n,mechanism:"production",observedAt:9n,event:3,outcome:"failed"}],experience:{estimateNegotiation:()=>({actor:0n,counterpart:1n,region:"market",asOf:10n,assent:{probabilityBps:8000,causes:[4]},settlement:{probabilityBps:5000,causes:[5]}})}};
 const p=projectObservedSupplyChain(args);
 assert.equal(p.status,"estimated");assert.equal(p.externalActivity.offer.counterpart,1n);
 assert.equal(p.externalActivity.outcomes[0].probabilityBps,5000);
 assert.deepEqual(p.externalActivity.outcomes[0].output,[lot("food",2n)]);
 assert.equal(p.use.outcomes[0].probabilityBps,4000);
 assert.deepEqual(p.use.externalClaims,[{stage:"supply-chain.produce",unit:"food",quantity:1n}]);
 assert.deepEqual(p.evidence,[1,2,3,4,5]);
 assert.equal(projectObservedSupplyChain({...args,observations:[]}).status,"unknown");
 assert.equal(projectObservedSupplyChain({...args,observations:[args.observations[1]]}).status,"unavailable");
 assert.equal(projectObservedSupplyChain({...args,capability:{...args.capability,observedAt:5n}}).status,"unknown");
 assert.throws(()=>projectObservedSupplyChain({...args,offer:{give:[lot("food",1n)],receive:[lot("note",1n)]}}),/Supply chain terms/);
});
