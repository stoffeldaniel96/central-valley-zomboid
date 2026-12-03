import {runReferenceEconomy} from "./reference-economy.mjs";
for(const disruption of [false,true]){
 const result=runReferenceEconomy({disruption});
 console.log(JSON.stringify({scenario:disruption?"interrupted":"baseline",...result},(_,v)=>typeof v==="bigint"?String(v):v,2));
}
