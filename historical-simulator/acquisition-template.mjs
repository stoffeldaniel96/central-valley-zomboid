import {normalizeMotivation,compileMotivation} from "./motivation-template.mjs";
const quantities=["targetPerResident","carryPerShopper","deliveryPerTick","storeReservePerOccupant","maxShoppersPerHome","supplierReservePerOccupant"];
const tokens=["id","purpose","destinationPurpose","supplierPurpose","customerGroup","stock","cargo","unit","deliveryCondition"];
const observations={reservePerMember:"q-per-member",journeyBurden:"ratio",riskExposure:"ratio"};
const token=v=>typeof v==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(v)&&!["constructor","prototype","__proto__"].includes(v);
const plain=(x,allowed)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!allowed.includes(k)))throw Error("Invalid acquisition template")};
const integer=(v,min=0)=>{if(!Number.isSafeInteger(v)||v<min||v>1000000)throw Error("Invalid acquisition quantity");return v};
const ratio=v=>{if(typeof v!=="number"||!Number.isFinite(v)||v<0||v>1)throw Error("Invalid acquisition ratio");return v};
function normalizeAcquisition(raw,{version,places,dayTicks}){
 plain(raw,["version","label","initial","siteCost","siteRisk","siteOverrides","motivation","measurements",...tokens,...quantities]);
 if(raw.version!==2||version!==2||tokens.some(k=>!token(raw[k]))||typeof raw.label!=="string"||!raw.label.trim()||raw.label.length>128)throw Error("Invalid acquisition identity");
 const out={version:2,...Object.fromEntries(tokens.map(k=>[k,raw[k]])),label:raw.label};
 if(out.stock===out.cargo||out.destinationPurpose===out.supplierPurpose||!["geography.adults","geography.minors","geography.food-workers","geography.service-workers"].includes(out.customerGroup))throw Error("Invalid acquisition role binding");
 const destinations=places.filter(p=>p.purpose===out.destinationPurpose);
 if(!destinations.length||!places.some(p=>p.purpose===out.supplierPurpose)||destinations.some(p=>p.visitorStart===null||p.visitorStart<p.start+2||p.visitorStart+4>p.end||p.end+1>=dayTicks))throw Error("Invalid acquisition service windows");
 for(const k of quantities)out[k]=integer(raw[k],k==="supplierReservePerOccupant"?0:1);
 if(raw.initial!==undefined){
  const keys=["homePerResident","supplierPerCity","destinationPerCity","destinationTargetPerCity"];plain(raw.initial,keys);
  if(["food","service-material","spent-service"].includes(out.stock))throw Error("Cannot initialize existing stock");
  out.initial=Object.fromEntries(keys.map(k=>[k,integer(raw.initial[k])]));
  if(out.initial.destinationPerCity>out.initial.destinationTargetPerCity)throw Error("Invalid acquisition initial stocks");
 }else if(out.stock!=="food"||out.unit!=="q")throw Error("Existing stock provider not supported");
 if(["food","service-material","spent-service"].includes(out.cargo)||["alert","staffed","operational"].includes(out.deliveryCondition))throw Error("Invalid acquisition resource or condition");
 out.siteCost=ratio(raw.siteCost);out.siteRisk=ratio(raw.siteRisk);
 if(raw.siteOverrides!==undefined){plain(raw.siteOverrides,destinations.map(p=>p.id));out.siteOverrides={};for(const [id,v] of Object.entries(raw.siteOverrides).sort(([a],[b])=>a.localeCompare(b))){plain(v,["cost","risk"]);out.siteOverrides[id]={cost:ratio(v.cost??out.siteCost),risk:ratio(v.risk??out.siteRisk)}}}
 out.motivation=normalizeMotivation(raw.motivation);
 const metrics=[...new Set(out.motivation.forces.map(f=>f.metric))];plain(raw.measurements,metrics);out.measurements={};
 for(const f of out.motivation.forces){const binding=raw.measurements[f.metric];if(!Object.hasOwn(observations,binding)||observations[binding]!==f.unit)throw Error("Invalid acquisition measurement binding");out.measurements[f.metric]=binding}
 return out;
}
function acquisitionSpec(c){
 const q=c.commerce;if(!q)return null;if(q.version===2)return q;
 return {...q,id:"legacy-grocery",label:"Groceries",purpose:"grocery-replenishment",destinationPurpose:"retail",supplierPurpose:"food-work",customerGroup:"geography.adults",stock:"food",cargo:"grocery-cargo",unit:"q",deliveryCondition:"grocery-deliveries",supplierReservePerOccupant:4};
}
const isDestination=(c,p)=>!!c.commerce&&p.purpose===acquisitionSpec(c).destinationPurpose;
const isSupplier=(c,p)=>!!c.commerce&&p.purpose===acquisitionSpec(c).supplierPurpose;
const managesFood=c=>!!c.commerce&&acquisitionSpec(c).stock==="food";
function projectAcquisitionMotivation(spec,{population,stock,requested,place},compiled=compileMotivation(spec.motivation)){
 const perMember=n=>Number(n*1000000n/population)/1000000;
 const override=spec.siteOverrides?.[place],current={reservePerMember:perMember(stock),journeyBurden:0,riskExposure:0},after={reservePerMember:perMember(stock+requested),journeyBurden:override?.cost??spec.siteCost,riskExposure:override?.risk??spec.siteRisk};
 const measurements=o=>Object.fromEntries(Object.entries(spec.measurements).map(([id,field])=>[id,{unit:observations[field],value:o[field],evidence:"projected acquisition context"}]));
 return compiled.evaluate({subject:{template:"human",state:"eligible",tags:["phase:active","can:acquire","scope:residential-demand"]},current:measurements(current),after:measurements(after)});
}
export {normalizeAcquisition,acquisitionSpec,isDestination,isSupplier,managesFood,projectAcquisitionMotivation};
