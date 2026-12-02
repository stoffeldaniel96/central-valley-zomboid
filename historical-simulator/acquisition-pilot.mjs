import {createHash} from "node:crypto";
import {normalizeAcquisition} from "./acquisition-template.mjs";
import {readFileSync} from "node:fs";
import {geographyV1} from "./geography.mjs";
import {refineCommerceCity} from "./commerce-pilot.mjs";
function readAcquisitionTemplate(path){return JSON.parse(readFileSync(path,"utf8"))}
function refineAcquisitionCity(raw,city="turlock",template=readAcquisitionTemplate(new URL("./templates/residential-food-acquisition.json",import.meta.url))){
 const d=refineCommerceCity(raw,city),c=d.localActivity[0],source="local-acquisition-template";
 template=normalizeAcquisition(template,{version:c.version,places:c.places,dayTicks:c.dayTicks});
 const fingerprint=createHash("sha256").update(JSON.stringify(template)).digest("hex").slice(0,20);
 return geographyV1({...d,id:d.id+"-template-"+template.id+"-"+fingerprint,sources:[...d.sources,{id:source,kind:"synthetic",reference:"Declarative acquisition template "+template.id,description:"Resource, provider, participant, motivation and tradeoff bindings; rates and capacities are reference assumptions, not observed behavior."}],localActivity:[{...c,source,commerce:template}]});
}
export {refineAcquisitionCity,readAcquisitionTemplate};
