import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {geographyV1} from "./geography.mjs";
import {refineAcquisitionCity} from "./acquisition-pilot.mjs";
import {normalizeCoordination} from "./coordination-template.mjs";
function readCoordinationTemplate(path){return JSON.parse(readFileSync(path,"utf8"))}
function refineCompetitionCity(raw,city="turlock",coordination=readCoordinationTemplate(new URL("./templates/local-opportunity-competition.json",import.meta.url))){
 const d=refineAcquisitionCity(raw,city),c=d.localActivity[0],source="local-opportunity-competition";
 // Reference fixture only: overlap retail and recreation windows to
 // make competition observable. No claim of measured local timetables.
 const places=c.places.map(p=>p.purpose==="retail"?{...p,visitorStart:18,end:22}:p.purpose==="recreation"?{...p,visitorStart:18,visitorDays:p.days}:p);
 coordination=normalizeCoordination(coordination,{version:c.version,places,commerce:c.commerce});
 const fingerprint=createHash("sha256").update(JSON.stringify(coordination)).digest("hex").slice(0,20);
 return geographyV1({...d,id:d.id+"-competition-"+fingerprint,sources:[...d.sources,{id:source,kind:"synthetic",reference:"H6H-D competing windows",description:"Reference overlap of retail and recreation schedules; explicit comparable force weights. Not observed individual schedules or preferences."}],localActivity:[{...c,source,places,coordination}]});
}
export {refineCompetitionCity,readCoordinationTemplate};
