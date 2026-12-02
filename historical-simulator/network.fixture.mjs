import { MacroWorld } from "./macro-world.mjs";
import { registerReferenceForces } from "./forces.mjs";
import { OpportunityRegistry, OpportunityResolver } from "./opportunities.mjs";
import { ActivationScheduler, createMaintenanceRule } from "./activation.mjs";
import { ResourceNetwork } from "./network.mjs";

// Synthetic scenario, no calibrated biological or economic quantities.
const createSupplyFixture=({outage=false,restoredWorld=null}={})=>{
    const w=restoredWorld??new MacroWorld({id:"supply",templates:[{id:"human",tags:["requires:energy"],states:["living","dead"],lifecycle:{transitions:[{from:"living",to:"dead",via:"exhaustion"},{from:"living",to:"dead",via:"external"}],requirements:[{id:"energy",forceId:"viability.energy",metric:"energyBalance",states:["living"],capacity:10,drain:2,onExhaustion:"dead",resource:{id:"food",unit:"quantum",perReserve:1}}]}}],populations:[{template:"human",state:"living",count:4}]});
    if(!restoredWorld){
    w.partition("world",[{id:"farm",count:2},{id:"town",count:2}]);
    w.defineResource({region:"farm",id:"food",unit:"quantum",amount:0});w.defineResource({region:"town",id:"food",unit:"quantum",amount:0});
    w.defineCondition({region:"world",id:"grid",value:true});w.defineCondition({region:"farm",id:"power",value:true});w.defineCondition({region:"town",id:"delivery",value:true});
    }
    const network=new ResourceNetwork({world:w});
    network.addDerivedCondition({id:"z-farm-power",target:{region:"farm",id:"power"},sources:[{region:"world",id:"grid",value:true}]});
    network.addDerivedCondition({id:"a-town-delivery",target:{region:"town",id:"delivery"},sources:[{region:"farm",id:"power",value:true}]});
    network.addProduction({id:"harvest",boundary:"fixture renewable source",outputs:[{region:"farm",id:"food",unit:"quantum",perBatch:1,target:16}],workers:{region:"farm",template:"human",state:"living",batchesPerWorker:8},requirements:[{region:"farm",id:"power",value:true}],maxBatches:16,period:2,priority:-20});
    network.addRoute({id:"farm-town",from:"farm",to:"town",resource:"food",unit:"quantum",target:8,capacity:8,sourceFloor:8,period:2,priority:-10,requirements:[{region:"town",id:"delivery",value:true}]});
    const registry=new OpportunityRegistry();registry.register({id:"eat",selector:{all:["requires:energy","phase:metabolic"]},facts:["accessible"],effect:{kind:"activity",restore:{requirement:"energy",amount:4}},costs:[{id:"food",unit:"quantum",perEntity:4}]});
    const scheduler=new ActivationScheduler({world:w}),resolver=new OpportunityResolver({world:w,registry,forces:registerReferenceForces()});
    network.install(scheduler,{resume:!!restoredWorld});
    scheduler.register(createMaintenanceRule({registry,resolver,context:()=>({tags:["phase:metabolic"],facts:{accessible:true}})}));
    if(outage){scheduler.register({id:"external",execute:()=>w.setCondition({region:"world",id:"grid",value:false,reason:"fixture grid outage"})});if(!restoredWorld)scheduler.schedule("external",{key:"outage",at:5,priority:-2000})}
    return {w,network,scheduler};
  };

export { createSupplyFixture };
