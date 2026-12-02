import {geographyV1} from "./geography.mjs";
import {refineWeeklyCity} from "./weekly-pilot.mjs";
// Separate profile preserves checkpoint and regression compatibility.
function refineCommerceCity(raw,city="turlock"){
 const d=refineWeeklyCity(raw,city),source="local-commerce-assumptions",c=d.localActivity[0];
 const places=c.places.map(p=>p.purpose==="retail"?{...p,visitorStart:p.start===8?15:18,end:p.start===8?20:22,visitorDays:p.days}:p);
 const regionSet=new Set(c.homes);
 // Home stock represents shared residential consumption in this first
 // slice. External regional supply is still a separate source.
 const stores=new Set(places.filter(p=>p.purpose==="retail").map(p=>p.id)),population=d.regions.find(r=>r.id===city).population;
 const regions=d.regions.map(r=>regionSet.has(r.id)?{...r,model:{...r.model,source,initialFood:r.population*24n,foodTarget:r.population*28n}}:stores.has(r.id)?{...r,model:{...r.model,source,initialFood:population*14n,foodTarget:population*18n}}:r);
 return geographyV1({...d,id:d.id+"-commerce-v1",sources:[...d.sources,{id:source,kind:"synthetic",reference:"H6H-B commerce reference",description:"Pooled residential food demand, finite grocery stock and delivery capacity, in-kind checkout and carried goods. No monetary prices, individual pantry or measured shopping patterns."}],regions,localActivity:[{...c,source,places,shoppingPercent:0,commerce:{version:1,triggerPerResident:17,targetPerResident:28,carryPerShopper:128,deliveryPerTick:80000,storeReservePerOccupant:4,maxShoppersPerHome:2400}}]});
}
export {refineCommerceCity};
