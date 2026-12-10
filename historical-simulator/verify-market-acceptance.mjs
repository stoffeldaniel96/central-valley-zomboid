// Audit the exact supplied B6 compact artifacts; no mutation or rerun.
// PowerShell 5 redirection may write UTF-16LE with a BOM.
import {readFileSync} from "node:fs";
import {prospectiveExperimentSuite} from "./market-experiment.mjs";
import {auditProspectiveReport} from "./market-acceptance.mjs";
function read(path){
 const bytes=readFileSync(path);
 const text=bytes[0]===255&&bytes[1]===254?bytes.subarray(2).toString("utf16le"):bytes.toString("utf8").replace(/^\uFEFF/,"");
 return JSON.parse(text);
}
const paths=process.argv.slice(2);
if(paths.length!==2)throw Error("Usage: node historical-simulator/verify-market-acceptance.mjs <18-tick terminal matrix report> <36-tick terminal outage report>");
const outage="motivated-staged-importance-readiness-outage-recovery-contact-timed-terminal";
function audit(path,horizon,scenario){
 const report=read(path),checkpoints=[horizon/4n,horizon/2n,3n*horizon/4n,horizon];
 const matrix=prospectiveExperimentSuite({checkpoints,disruption:{from:horizon/3n,until:2n*horizon/3n},supply:true,importance:true,readiness:true,stagedExtraction:true,contactTimedExtraction:true,terminalServiceExtraction:true});
 return auditProspectiveReport(report,matrix,{scenario});
}
const matrix=audit(paths[0],18n,null),recovery=audit(paths[1],36n,outage);
console.log(JSON.stringify({version:1,status:"report-integrity-passed",scope:"compact report consistency, not native replay or historical calibration",matrix,recovery},null,2));
