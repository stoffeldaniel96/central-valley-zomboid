// Read-only observation of one purchasing adult. Sampling is independent of
// what happens and the trace is built only after the entire run has settled.
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {resolveCorpus,verifyCorpusPin} from "./shared-corpus.mjs";
import {createAgencyTown} from "./town-agency.mjs";
import {townSummary} from "./heterogeneous-town.mjs";
import {summarizeCitizen} from "./citizen-history.mjs";

const seed=process.argv[2]??"town-v1";
if(!seed.length||seed.length>128||process.argv.length>3)throw Error("Expected one optional sample seed");
const read=name=>JSON.parse(readFileSync(new URL("./corpus/"+name,import.meta.url),"utf8"));
const corpus=await verifyCorpusPin(resolveCorpus(read("cogr-source.v1.json")),read("cogr-lock.v1.json"));
const controls={households:4,days:4};
const index=createHash("sha256").update(seed).digest().readUInt32BE()%controls.households;
const town=createAgencyTown({corpus,controls});
const {actor,home}=town.layout.homes[index];
while(!town.scheduler.advance(town.layout.duration,{budget:512}).complete){}
const through=town.world.eventCount,revision=town.world.revision,pages=[];
let after=0;
do{
 const page=town.citizenHistory.page({actor,through,after,limit:64,scan:256});
 pages.push(page);after=page.next;
}while(after<through);
const history=summarizeCitizen(pages);
const timeline=pages.flatMap(p=>p.rows).map(({eventId,at,mechanism,classification,causes})=>{
 const e=town.world.events(eventId-1,1)[0],choice=e.evidence?.cognitiveChoice;
 const row={eventId,at,mechanism:mechanism.id,classification,causes};
 if(!choice||choice.actor!==actor)return row;
 const {decision}=town.agency.concerns.replay(eventId);
 return {...row,selected:decision.selected,operation:choice.selectedOperation,result:choice.result,
  alternatives:decision.candidates.map(({id,eligible,score,costs,reason})=>({id,eligible,score,costs,reason}))};
});
const summary=townSummary(town);
const result={version:1,seed,sampling:"one purchasing adult selected before execution",controls,actor,home,
 household:summary.households[index],townChecks:summary.checks,effort:town.ledger.effortState(actor),
 history,timeline};
if(town.world.revision!==revision||town.world.eventCount!==through)throw Error("Citizen trace changed history");
console.log(JSON.stringify(result,(_,v)=>typeof v==="bigint"?String(v):v,2));
