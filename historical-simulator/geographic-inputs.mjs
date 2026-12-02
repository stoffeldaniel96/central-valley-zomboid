// Authored workload generator and a separately sourced population calibration.
// All model quantities and route demands below are explicit assumptions;
// the 2020 Census counts are not estimates of outbreak outcomes.
const source={id:"model-assumptions",kind:"synthetic",reference:"H5H reference model v1",description:"Illustrative workforce, stocks, capacity, tick rates and fictional outbreak assumptions; not empirically calibrated."};
const policy={source:source.id,nutritionReserve:12,mealReserve:4,incubation:3,illness:4,reanimation:2,contactCap:12,biteCap:8};
const model=(population,{producer=true}={})=>{
 const n=BigInt(population);
 return {source:source.id,resistant:n/10n,foodWorkers:producer?n/4n:0n,serviceWorkers:n/5n,livingCapacity:n+n/2n+10n,initialFood:n*12n,foodTarget:n*24n,foodPerWorker:8,staffThreshold:n/20n,serviceStock:12,serviceTarget:12,serviceRenewal:2,alertThreshold:4};
};
const area=(id,parent,population,populationSource,options={})=>({id,parent,kind:"district",name:id,population,populationSource,model:model(population,options)});
const node=(id,parent,kind,population,populationSource)=>({id,parent,kind,name:id,population,populationSource});
const route=(id,from,to,overrides={})=>({id,from,to,source:source.id,travelTicks:2,period:3,people:4,horde:4,food:40,foodFloor:4,open:true,...overrides});
function syntheticGeography(sites=8,population=1000n){
 if(!Number.isSafeInteger(sites)||sites<2||typeof population!=="bigint"||population<100n)throw Error("Invalid synthetic geography size");
 const regions=[node("world",null,"world",BigInt(sites)*population,source.id)],connections=[];
 for(let i=0;i<sites;i++){
  const id="district."+String(i).padStart(6,"0"),next="district."+String((i+1)%sites).padStart(6,"0");
  regions.push(area(id,"world",population,source.id,{producer:i%4!==1}));
  connections.push(route("ring."+i,id,next,{food:population*4n,foodFloor:population*4n}));
 }
 return {format:"historical-geography",version:1,id:"synthetic-ring-"+sites+"-"+population,referenceDate:"2020-04-01",sources:[{...source}],regions,connections,policy:{...policy}};
}
function californiaPopulation2020(){
 const census=(id,reference,description)=>({id,kind:"observed",reference,description});
 const sources=[{...source},
 census("census-ca","https://www.census.gov/quickfacts/fact/table/CA/PST040225","April 1 2020 decennial census resident population, California: 39538223."),
 census("census-stanislaus","https://www.census.gov/quickfacts/fact/table/stanislauscountycalifornia/PST040225","April 1 2020 decennial census resident population, Stanislaus County: 552878."),
 census("census-turlock","https://www.census.gov/quickfacts/fact/table/turlockcitycalifornia/POP060220","April 1 2020 decennial census resident population, Turlock city: 72740."),
 census("census-modesto","https://www.census.gov/quickfacts/fact/table/modestocitycalifornia/POP010220","April 1 2020 decennial census resident population, Modesto city: 218464."),
 {id:"census-remainder",kind:"derived",reference:"census-ca minus census-stanislaus; census-stanislaus minus census-turlock and census-modesto",description:"Disjoint arithmetic remainders, not independently surveyed districts."},
 {id:"sr99",kind:"assumption",reference:"https://dot.ca.gov/caltrans-near-me/district-6/district-6-programs/d6-transportation-planning/d6-sr-99-master-plan ; https://cwwp2.dot.ca.gov/vm/streamlist.htm",description:"SR-99 corridor connects Turlock and Modesto; abstract link capacity and ticks are synthetic, not measured traffic."}];
 const ca=39538223n,county=552878n,turlock=72740n,modesto=218464n;
 const regions=[node("world",null,"world",ca,"census-ca"),node("us-ca","world","state",ca,"census-ca"),node("us-ca-06099","us-ca","county",county,"census-stanislaus"),
 area("turlock","us-ca-06099",turlock,"census-turlock"),area("modesto","us-ca-06099",modesto,"census-modesto"),
 area("stanislaus-remainder","us-ca-06099",county-turlock-modesto,"census-remainder"),
 area("california-remainder","us-ca",ca-county,"census-remainder")];
 const connections=[route("sr99-north","turlock","modesto",{source:"sr99",people:100,food:400,horde:50}),route("sr99-south","modesto","turlock",{source:"sr99",people:100,food:400,horde:50})];
 return {format:"historical-geography",version:1,id:"california-population-2020",referenceDate:"2020-04-01",sources,regions,connections,policy:{...policy}};
}
export {syntheticGeography,californiaPopulation2020};
