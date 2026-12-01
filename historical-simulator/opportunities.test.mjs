import { MacroWorld } from "./macro-world.mjs";
import { registerReferenceForces } from "./forces.mjs";
import { OpportunityRegistry, OpportunityResolver, registerReferenceOpportunities } from "./opportunities.mjs";

function runTests(){
  let passed=0;const a=x=>{if(!x)throw new Error("Assertion failed")},eq=(x,y)=>a(x===y),throws=f=>{let ok=false;try{f()}catch{ok=true}a(ok)},test=f=>{f();passed++};
  const metric=value=>({value,unit:"ratio",evidence:"fixture"});
  const setup=()=>{
    const w=new MacroWorld({id:"fixture",templates:[{id:"human",tags:["requires:water","can:consume-water","can:move","can:avoid-hazard"],states:["living","hydrated"]},{id:"cow",tags:["requires:water","can:consume-water"],states:["living"]}],populations:[{template:"human",state:"living",count:10},{template:"cow",state:"living",count:10}]});
    w.partition("world",[{id:"a",populations:[{template:"human",count:10},{template:"cow",count:10}]},{id:"b",populations:[{template:"human",count:0}]}]);
    w.defineResource({region:"a",id:"water",unit:"quantum",amount:6});
    const registry=registerReferenceOpportunities(),forces=registerReferenceForces(),resolver=new OpportunityResolver({world:w,forces,registry});
    const context={tags:["phase:metabolic"],facts:{waterAccessible:true,routeAvailable:true,destinationAccessible:true},current:{waterBalance:metric(.2),hazardExposure:metric(.2)},after:{waterBalance:metric(.8),hazardExposure:metric(.2)}};
    const request={region:"a",template:"human",state:"living",maxCount:10,offers:[{id:"water.consume"}],provider:()=>context};
    return {w,registry,resolver,context,request};
  };
  test(()=>{const {w,resolver,request}=setup();const p=resolver.preview(request);eq(p.selected.count,6n);eq(w.resource("a","water").amount,6n);eq(w.events().length,0);const e=resolver.resolve(request).event;eq(e.kind,"activity");eq(e.count,6n);eq(e.ranges[0].start,0n);eq(e.ranges[0].end,6n);eq(e.opportunity.resources[0].after,0n);eq(w.resource("a","water").amount,0n);eq(w.summary().total,20n);eq(resolver.resolve(request).event,null)});
  test(()=>{const {w,resolver,request,context}=setup();const r=resolver.resolve({...request,provider:()=>({...context,facts:{}})});eq(r.event,null);a(r.preview.candidates[0].reasons.includes("unknown fact: waterAccessible"));eq(w.resource("a","water").amount,6n);eq(w.events().length,0)});
  test(()=>{const {w,resolver,request,context}=setup();const r=resolver.resolve({...request,provider:()=>({...context,after:{waterBalance:metric(1),hazardExposure:metric(.9)}})});eq(r.event,null);a(r.preview.candidates[0].reasons.includes("unapproved tradeoff: safety"));const ok=resolver.resolve({...request,policy:{channelWeights:{viability:2,safety:1}},provider:()=>({...context,after:{waterBalance:metric(1),hazardExposure:metric(.9)}})});a(ok.event!==null);eq(w.resource("a","water").amount,0n)});
  test(()=>{const {w,resolver,request,context}=setup();const r=resolver.resolve({...request,policy:{channelWeights:{viability:2,safety:1},maxPressure:{"safety.hazard":.5}},provider:()=>({...context,after:{waterBalance:metric(1),hazardExposure:metric(.9)}})});eq(r.event,null);eq(w.events().length,0);eq(resolver.resolve({...request,provider:()=>({...context,after:{waterBalance:metric(1)}})}).event,null)});
  test(()=>{const {w,resolver,request,context}=setup();const e=resolver.resolve({...request,maxCount:3,offers:[{id:"movement.relocate",destination:"b"}]}).event;eq(e.kind,"transfer");eq(e.count,3n);eq(w.locate(0).region,"b");eq(w.locate(3).region,"a");eq(w.summary("b").byTemplate.human.total,3n);eq(w.resource("a","water").amount,6n);eq(e.opportunity.id,"movement.relocate")});
  test(()=>{const {w,resolver,request,context,registry}=setup();registry.register({id:"water.hydrate",selector:{all:["can:consume-water"]},facts:["waterAccessible"],effect:{kind:"transition",to:"hydrated"},costs:[{id:"water",unit:"quantum",perEntity:2}]});const e=resolver.resolve({...request,offers:[{id:"water.hydrate"}]}).event;eq(e.count,3n);eq(w.summary("a").byTemplate.human.counts.hydrated,3n);eq(w.resource("a","water").amount,0n);eq(w.events().length,1)});
  test(()=>{const {w}=setup(),revision=w.revision;const args={expectedRevision:revision,region:"a",template:"human",state:"living",count:2,effect:{kind:"transition",to:"hydrated"},costs:[{region:"a",id:"water",unit:"quantum",amount:4},{region:"a",id:"water",unit:"quantum",amount:4}],opportunityId:"test",reason:"fixture"};throws(()=>w.commitOpportunity(args));eq(w.events().length,0);eq(w.resource("a","water").amount,6n);eq(w.locate(0).state,"living");throws(()=>w.commitOpportunity({...args,costs:[],causes:[99]}));eq(w.events().length,0);w.commitOpportunity({...args,costs:[{region:"a",id:"water",unit:"quantum",amount:2}]});throws(()=>w.commitOpportunity({...args,costs:[]}));eq(w.events().length,1);eq(w.resource("a","water").amount,4n)});
  test(()=>{const {w,resolver,request,context}=setup();const r=resolver.resolve({...request,template:"cow",provider:()=>({...context,causes:[]})});eq(r.event.count,6n);eq(w.summary().byTemplate.cow.total,10n);eq(w.summary().byTemplate.human.total,10n);eq(w.resource("a","water").amount,0n);eq(resolver.resolve(request).event,null)});
  test(()=>{const {w,resolver,request,context}=setup();w.transition({region:"a",template:"human",from:"living",to:"hydrated",count:1,reason:"prior fixture"});const e=resolver.resolve({...request,provider:()=>({...context,causes:[1],evidence:"known field"})}).event;eq(e.opportunity.causes[0],1);eq(e.opportunity.evidence.reference,"known field");e.opportunity.resources[0].after=99n;eq(w.events(1)[0].opportunity.resources[0].after,0n)});
  test(()=>{const {w,resolver,request,context}=setup();const r=resolver.resolve({...request,offers:[{id:"water.consume"},{id:"movement.relocate",destination:"b"}]});eq(r.event.opportunity.id,"movement.relocate");eq(w.summary("b").total,10n);eq(w.resource("a","water").amount,6n)});
  return passed;
}

console.log(runTests()+" opportunity tests passed");
