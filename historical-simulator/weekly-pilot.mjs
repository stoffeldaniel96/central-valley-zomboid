import {geographyV1} from "./geography.mjs";
const SCHOOL_REFERENCES=[["brown","Brown Elementary",37.5172862,-120.8640817],["crowell","Crowell Elementary",37.5086989,-120.8476507],["cunningham","Cunningham Elementary",37.4770386,-120.8524468],["earl","Earl Elementary",37.5306439,-120.8411401],["julien","Julien Elementary",37.4989865,-120.8272671],["medeiros","Medeiros Elementary",37.5337926,-120.8566422],["osborn","Osborn Two-Way Immersion Academy",37.4937727,-120.8636422],["wakefield","Wakefield Elementary",37.4845183,-120.8542906],["walnut","Walnut Elementary Education Center",37.5321224,-120.8691823],["dutcher","Dutcher Middle School",37.5063187,-120.8375726],["pitman","Pitman High School",37.5314389,-120.8783195],["turlock-high","Turlock High School",37.4982195,-120.8308475]];
const weekdays=[0,1,2,3,4],all=[0,1,2,3,4,5,6];
// Population controls remain observed. Residential partitions, enrollment,
// employers, retail and recreation demand are explicitly synthetic.
function refineWeeklyCity(raw,city="turlock"){
 const d=geographyV1(raw),original=d.regions.find(r=>r.id===city);
 if(!original?.model||!original.demographics||d.localActivity?.length)throw Error("Weekly pilot requires a demographic leaf");
 const source="local-weekly-assumptions",schoolSource="turlock-school-reference",m=original.model,n=original.population,dem=original.demographics;
 const prefix=city+".weekly.",count=8n;
 const share=(v,i)=>v/count+(BigInt(i)<v%count?1n:0n);
 const base=(id,name,kind,population,model,demographics)=>({id,parent:city,kind,name,population,populationSource:source,model:{source,...model},demographics:{source,...demographics}});
 const zero={adults:0n,occupiedHousing:0n,housingUnits:0n,groupQuarters:0n};
 const homes=Array.from({length:Number(count)},(_,i)=>{
  const pop=share(n,i);
  return base(prefix+"home."+String(i+1).padStart(2,"0"),"Residential pool "+(i+1)+(i===7?" / regional gateway":""),"residential-pool",pop,{...m,resistant:share(m.resistant,i),foodWorkers:share(m.foodWorkers,i),serviceWorkers:share(m.serviceWorkers,i),livingCapacity:pop+pop/2n+1000n,initialFood:pop*12n,foodTarget:pop*16n,foodPerWorker:0n,staffThreshold:0n,serviceStock:3n,serviceTarget:3n,serviceRenewal:1n},Object.fromEntries(Object.keys(zero).map(k=>[k,share(dem[k],i)])));
 });
 const defs=[
  {key:"food-a",name:"Food production · early shift",purpose:"food-work",start:6,end:15,staffWeight:50,capacity:m.foodWorkers/2n+1000n,days:all},
  {key:"food-b",name:"Food production · later shift",purpose:"food-work",start:8,end:17,staffWeight:50,capacity:m.foodWorkers/2n+1000n,days:all},
  {key:"service-a",name:"Service workplaces · weekday",purpose:"service-work",start:7,end:16,staffWeight:30,capacity:m.serviceWorkers/2n,days:weekdays},
  {key:"service-b",name:"Service workplaces · alternate week",purpose:"service-work",start:9,end:18,staffWeight:26,capacity:m.serviceWorkers/2n,days:[1,2,3,4,5,6]},
  {key:"retail-a",name:"Retail pool A",purpose:"retail",start:8,end:19,visitorStart:17,staffWeight:7,capacity:dem.adults/5n,days:all,visitorDays:[0,2,4,6]},
  {key:"retail-b",name:"Retail pool B",purpose:"retail",start:10,end:21,visitorStart:18,staffWeight:7,capacity:dem.adults/5n,days:all,visitorDays:[1,3,5,6]},
  {key:"recreation-a",name:"Recreation pool A",purpose:"recreation",start:10,end:21,visitorStart:19,staffWeight:3,capacity:n/6n,days:all,visitorDays:[0,2,4,5]},
  {key:"recreation-b",name:"Recreation pool B",purpose:"recreation",start:12,end:22,visitorStart:20,staffWeight:3,capacity:n/6n,days:all,visitorDays:[1,3,5,6]}
 ];
 // Actual school reference points (not surveyed enrollment/capacity); generic
 // cities receive two schematic schools instead of Turlock-specific names.
 const schoolDefs=city==="turlock"?SCHOOL_REFERENCES:[["school-a","School pool A"],["school-b","School pool B"]];
 let left=24;
 for(const [i,[key,name,lat,lon]] of schoolDefs.entries()){
  const staffWeight=i===schoolDefs.length-1?left:Math.floor(24/schoolDefs.length);left-=staffWeight;
  const start=7+i%2;
  defs.push({key:"school-"+key,name,purpose:"school",start,end:14+i%2,visitorStart:start,staffWeight,capacity:(n-dem.adults)/BigInt(schoolDefs.length)+m.serviceWorkers/BigInt(schoolDefs.length)+100n,days:weekdays,visitorDays:weekdays,...(lat===undefined?{}:{reference:{source:schoolSource,name,lat,lon}})});
 }
 const sites=[],places=[];
 for(const def of defs){
  const id=prefix+def.key,lane=prefix+"transit."+def.key,cap=def.capacity,producer=def.purpose==="food-work";
  const make=(region,name,kind,stock,target,perWorker)=>base(region,name,kind,0n,{resistant:0n,foodWorkers:0n,serviceWorkers:0n,livingCapacity:cap,initialFood:stock,foodTarget:target,foodPerWorker:perWorker,staffThreshold:0n,serviceStock:0n,serviceTarget:0n,serviceRenewal:0n,alertThreshold:4n},zero);
  sites.push(make(id,def.name,"activity-place",producer?n*16n:cap*4n,producer?n*20n:cap*8n,producer?32n:0n),make(lane,def.name+" transit","local-transit",cap*4n,cap*4n,0n));
  const {key,name,capacity,...p}=def;
  places.push({...p,id,lane,visitorStart:p.visitorStart??null,visitorDays:p.visitorDays??[],visitorsPerStaff:producer?1:p.purpose==="school"?20:p.purpose==="retail"?12:30});
 }
 const {model:unused,...parent}=original,gateway=homes.at(-1).id;
 const sources=[...d.sources,{id:source,kind:"synthetic",reference:"H6G weekly city pilot",description:"Eight synthetic residence pools; inferred households and schedules; staggered work shifts, education, retail/recreation cohorts; all capacities and assignments assumed. No exact residential parcels or road paths."}];
 if(city==="turlock")sources.push({id:schoolSource,kind:"observed",reference:"https://www.turlock.k12.ca.us/schools/elementary-schools ; https://www.turlock.k12.ca.us/schools ; https://www.latlong.net/pois/us/turlock/schools",description:"Named school facilities checked against district listings, approximate point coordinates from secondary location directory. Model catchments, grade allocation, attendance and capacities are synthetic, not actual school data or historical canon."});
 return geographyV1({...d,id:d.id+"-"+city+"-weekly-pilot-v2",sources,regions:[...d.regions.filter(r=>r.id!==city),parent,...homes,...sites],connections:d.connections.map(r=>({...r,from:r.from===city?gateway:r.from,to:r.to===city?gateway:r.to})),localActivity:[{version:2,city,source,dayTicks:24,homes:homes.map(r=>r.id),places,studentPercent:70,shoppingPercent:30,leisurePercent:20}]});
}
export {refineWeeklyCity};
