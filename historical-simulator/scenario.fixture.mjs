import { ScenarioRegistry } from "./scenario.mjs";
import { createSupplyFixture } from "./network.fixture.mjs";

function makeScenarioRegistry(){
  const registry=new ScenarioRegistry();
  registry.register({
    id:"supply",version:"1",
    initialize:()=>createSupplyFixture().w,
    bind:({world,resume})=>{
      // Normal supply operations are present in all branches. Scenario shocks
      // are explicit future signals, not a second set of population records.
      const {scheduler}=createSupplyFixture({restoredWorld:world});
      if(!resume){
        scheduler.schedule("resource-network",{key:"harvest",at:world.time+2n,priority:-20,payload:"harvest"});
        scheduler.schedule("resource-network",{key:"farm-town",at:world.time+2n,priority:-10,payload:"farm-town"});
      }
      scheduler.register({id:"grid-signal",execute:({activation})=>world.setCondition({region:"world",id:"grid",value:activation.payload,reason:"Scenario grid signal"})});
      return scheduler;
    }
  });
  return registry;
}

export { makeScenarioRegistry };
