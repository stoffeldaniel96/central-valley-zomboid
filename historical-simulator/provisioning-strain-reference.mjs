// Illustrative projection of recorded provisioning outcomes, not a validated
// health, hunger, affect, or stress model. Opt-in, no modifications to town.
import {PersistentModelState} from "./persistent-model-state.mjs";
function createProvisioningStrain(world,{population=world.total}={}){
 return new PersistentModelState(world,{version:1,id:"reference.provisioning-strain",template:"human",scope:[{start:0n,end:population}],fields:[{
  id:"strain",initial:"0",operator:{version:1,id:"reference.strain-recovery",unit:"micro-ratio",timeUnit:"tick",min:"0",max:"1000000",kind:"relax",baseline:"0",halfLife:"48"},
  feedback:[
   {id:"recorded-unmet-requirement",kind:"activity",mechanism:"household.provisioning-shortfall.v1",rolePrefix:"assessed",operation:"impulse",amount:"250000"},
   {id:"recorded-consumption",kind:"interaction",mechanism:"household.consumption.v1",rolePrefix:"participant:consumer.",operation:"reinforcement",amount:"-200000"}
  ]
 }]});
}
export {createProvisioningStrain};
