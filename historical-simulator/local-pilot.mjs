import {geographyV1} from "./geography.mjs";
// Synthetic refinement of one observed city control, not invented census
// tracts or named buildings. The same routine contract accepts other cities.
function refineLocalCity(raw,city="turlock"){
 const d=geographyV1(raw),original=d.regions.find(r=>r.id===city);
 if(!original?.model||!original.demographics)throw Error("Local pilot requires a demographic leaf");
 const source="local-pilot-assumptions",m=original.model,n=original.population,dem=original.demographics;
 if(d.sources.some(s=>s.id===source)||d.localActivity?.length)throw Error("Already refined");
 const prefix=city+".local.",homeNames=["North residential pool","East residential pool","South residential pool","West residential / regional gateway pool"];
 const share=(v,i)=>v/4n+(BigInt(i)<v%4n?1n:0n);
 const base=(id,name,kind,population,model,demographics)=>({id,parent:city,kind,name,population,populationSource:source,model:{source,...model},demographics:{source,...demographics}});
 const z={adults:0n,occupiedHousing:0n,housingUnits:0n,groupQuarters:0n};
 const home=homeNames.map((name,i)=>{
  const pop=share(n,i),food=share(m.foodWorkers,i),service=share(m.serviceWorkers,i);
  return base(prefix+"home."+(i+1),name,"residential-pool",pop,{...m,resistant:share(m.resistant,i),foodWorkers:food,serviceWorkers:service,livingCapacity:pop+pop/2n+1000n,initialFood:pop*12n,foodTarget:pop*16n,foodPerWorker:0n,staffThreshold:0n,serviceStock:3n,serviceTarget:3n,serviceRenewal:1n},Object.fromEntries(Object.keys(z).map(k=>[k,share(dem[k],i)])));
 });
 const defs=[
  ["food-work","Food production workplaces",7,16,null,0,1,m.foodWorkers],
  ["service-work","General service workplaces",7,16,null,60,1,m.serviceWorkers],
  ["school","School and education pool",7,15,7,20,20,n-dem.adults+m.serviceWorkers],
  ["retail","Retail and errands pool",7,19,17,15,12,dem.adults/3n+m.serviceWorkers],
  ["recreation","Recreation and social pool",7,22,20,5,30,n/3n+m.serviceWorkers]
 ];
 const sites=[],places=[];
 for(const [purpose,name,start,end,visitorStart,staffWeight,visitorsPerStaff,capacity] of defs){
  const id=prefix+purpose,lane=prefix+"transit."+purpose,cap=capacity+100n,producer=purpose==="food-work";
  const make=(region,display,kind,stock,target,perWorker)=>base(region,display,kind,0n,{resistant:0n,foodWorkers:0n,serviceWorkers:0n,livingCapacity:cap,initialFood:stock,foodTarget:target,foodPerWorker:perWorker,staffThreshold:0n,serviceStock:0n,serviceTarget:0n,serviceRenewal:0n,alertThreshold:4n},z);
  // Finite baseline inventory and explicit production assumptions. Resident
  // population and demographics reconcile to the original city.
  sites.push(make(id,name,"activity-place",producer?n*32n:cap*4n,producer?n*40n:cap*8n,producer?24n:0n),make(lane,name+" transit","local-transit",cap*4n,cap*4n,0n));
  places.push({id,lane,purpose,start,end,visitorStart,staffWeight,visitorsPerStaff});
 }
 const {model:unused,...parent}=original;
 const gateway=home.at(-1).id;
 return geographyV1({...d,id:d.id+"-"+city+"-daily-pilot-v1",sources:[...d.sources,{id:source,kind:"synthetic",reference:"H6F local daily-activity pilot; observed city total retained",description:"Four synthetic residential pools, aggregate activity destinations, 24 model ticks per illustrative day, occupational/visitor assignments, departure schedules, food production and stock assumptions. No real building, household, street or fitted behavior is claimed."}],regions:[...d.regions.filter(r=>r.id!==city),parent,...home,...sites],connections:d.connections.map(r=>({...r,from:r.from===city?gateway:r.from,to:r.to===city?gateway:r.to})),localActivity:[{version:1,city,source,dayTicks:24,homes:home.map(r=>r.id),places,studentPercent:70,shoppingPercent:30,leisurePercent:20}]});
}
export {refineLocalCity};
