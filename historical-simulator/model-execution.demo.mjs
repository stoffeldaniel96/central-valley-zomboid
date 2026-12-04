// Illustrative model composition; not an empirical health or food model.
import {readFileSync} from "node:fs";
import {MacroWorld} from "./macro-world.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {compileModels} from "./model-execution.mjs";
const raw=JSON.parse(readFileSync(new URL("./model-execution.example.json",import.meta.url),"utf8"));
const w=new MacroWorld({id:"model-example",count:200n});
w.partition("world",[{id:"east",count:100n},{id:"west",count:100n}]);
for(const region of ["east","west"]){
 w.defineResource({region,id:"food",unit:"lot",amount:10n});
 w.defineResource({region,id:"spent",unit:"lot",amount:0n});
 for(const [id,value] of [["route-open",true],["shortage",false],["alert",false]])w.defineCondition({region,id,value});
}
const plan=compileModels(raw),scheduler=new ActivationScheduler({world:w}),runtime=plan.install(scheduler);
scheduler.advance(0n);
w.commitResourceFlow({expectedRevision:w.revision,flowId:"fixture-use",kind:"production",inputs:[{region:"east",id:"food",unit:"lot",amount:6n}],outputs:[{region:"east",id:"spent",unit:"lot",amount:6n}],reason:"Illustrative stock transformation"});
w.setCondition({region:"east",id:"route-open",value:false,reason:"Illustrative corridor closure"});
scheduler.advance(0n);
const json=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?String(v):v,2);
console.log(json({modelOrder:plan.order(),east:runtime.inspect({model:"health",rule:"alert",region:"east"}),west:runtime.inspect({model:"health",rule:"alert",region:"west"}),occurrences:w.events(),stats:runtime.stats()}));
