import test from "node:test";
import assert from "node:assert/strict";
import {projectOrdinaryPurchase} from "./ordinary-purchase.mjs";
const lot=(unit,quantity=1n)=>({unit,quantity});
const row=(sourceAt,sourceEvent,counterpart=1n,action="propose",direction="received",unit="food")=>({sourceAt,sourceEvent,counterpart,region:"market",action,direction,give:[lot("note")],receive:[lot(unit)]});
function fixture(){
 const rows=[row(0n,1),row(4n,5),row(8n,9)];
 const settled=[];
 const experience={negotiationObservations:()=>rows,negotiatedOutcomes:()=>settled,estimateNegotiation:(actor,{counterpart,region})=>({actor,counterpart,region,asOf:8n,assent:{probabilityBps:5000,causes:[5]},settlement:{probabilityBps:8000,causes:[6]}})};
 return {rows,settled,q:{actor:0n,at:8n,horizon:6n,region:"market",unit:"food",mealDelays:[2n,4n,6n],contact:{counterpart:1n,event:10,received:true,unit:"food"},experience}};
}
test("ordinary purchase uses observed return contact and conditional bilateral success, not direct service",()=>{
 const {q}=fixture(),r=projectOrdinaryPurchase(q);
 assert.equal(r.diagnostic.status,"estimated");
 assert.equal(r.diagnostic.selected.delay,4n);
 assert.equal(r.diagnostic.selected.arrival.probabilityBps,10000);
 assert.equal(r.diagnostic.selected.exchange.assentBps,5000);
 assert.equal(r.diagnostic.selected.exchange.settlementBps,8000);
 assert.equal(r.diagnostic.selected.availability.status,"unknown");
 assert.equal(r.diagnostic.selected.probabilityBps,4000);
 assert.deepEqual(r.use.outcomes,[{probabilityBps:4000,effects:{},receive:[lot("food")]},{probabilityBps:6000,effects:{},costs:[],receive:[]}]);
 assert.deepEqual(projectOrdinaryPurchase(q),r);
});
test("unknown contact is not guaranteed and failed negotiation is not stock evidence",()=>{
 const {q,rows,settled}=fixture();rows.length=0;
 const unknown=projectOrdinaryPurchase(q);
 assert.equal(unknown.diagnostic.status,"unknown");
 assert.deepEqual(unknown.use.outcomes,[{probabilityBps:10000,effects:{},costs:[],receive:[]}]);
 const prior=projectOrdinaryPurchase({...q,prior:{success:1,failure:1}});
 assert.equal(prior.diagnostic.selected.probabilityBps,2000);
 settled.push({...row(4n,5),outcome:"infeasible"});
 const failed=projectOrdinaryPurchase({...q,prior:{success:1,failure:1}});
 assert.deepEqual(failed,prior);
 const noChannel=projectOrdinaryPurchase({...q,contact:{...q.contact,received:false},prior:{success:1,failure:1}});
 assert.equal(noChannel.diagnostic.status,"unknown");
});
test("retained route uses its own historical contact anchor rather than another peer's current encounter",()=>{
 const {q,rows,settled}=fixture();rows.length=0;
 rows.push(row(1n,2,2n),row(5n,6,2n));
 settled.push({...row(5n,7,2n),outcome:"settled"});
 const r=projectOrdinaryPurchase({...q,contact:{counterpart:1n,event:10,received:true,unit:"other"}});
 assert.equal(r.diagnostic.selected.counterpart,2n);
 assert.equal(r.diagnostic.selected.anchorAt,5n);
 assert.equal(r.diagnostic.selected.delay,1n);
 assert.equal(r.diagnostic.selected.arrival.delay,4n);
 assert.equal(r.diagnostic.selected.arrival.probabilityBps,10000);
 assert.equal(r.diagnostic.selected.availability.status,"unknown");
 assert.ok(r.diagnostic.selected.availability.knownRoutes.some(k=>k.kind==="past-receipt"));
 assert.ok(!r.use.evidence.includes(10));
 const expired=projectOrdinaryPurchase({...q,maxAge:2n,contact:null});
 assert.equal(expired.diagnostic.status,"unknown");
});

test("a remembered capability is a scoped contact anchor, not evidence of stock or assured arrival",()=>{
 const {q,rows}=fixture();rows.length=0;
 const knownRoutes=[{observer:0n,counterpart:1n,region:"market",unit:"food",observedAt:6n,event:7}];
 const r=projectOrdinaryPurchase({...q,contact:null,knownRoutes,prior:{success:1,failure:1}});
 assert.equal(r.diagnostic.selected.anchorAt,6n);
 assert.equal(r.diagnostic.selected.arrival.probabilityBps,5000);
 assert.equal(r.diagnostic.selected.probabilityBps,2000);
 assert.equal(r.diagnostic.selected.availability.status,"unknown");
 assert.ok(r.use.evidence.includes(7));
 assert.equal(projectOrdinaryPurchase({...q,contact:null,knownRoutes,maxAge:1n}).diagnostic.status,"unknown");
 assert.throws(()=>projectOrdinaryPurchase({...q,knownRoutes:[{...knownRoutes[0],observer:2n}]}),/scope/);
});
