// Local H6 verification driver. No remote CI or dependency installation.
// A failed or omitted gate cannot be reported as full acceptance.
import {readdirSync} from "node:fs";
import {join,dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {spawnSync} from "node:child_process";
import {performance} from "node:perf_hooks";
const directory=dirname(fileURLToPath(import.meta.url)),root=resolve(directory,"..");
const argv=process.argv.slice(2),allowed=["--browser","--scale","--browser-only","--help"];
if(argv.some(a=>!allowed.includes(a))||new Set(argv).size!==argv.length)throw Error("Invalid H6 verification option");
if(argv.includes("--browser-only")&&(argv.includes("--browser")||argv.includes("--scale")))throw Error("--browser-only cannot be combined with --browser or --scale");
if(argv.includes("--help")){
 console.log("node historical-simulator/run-h6-verification.mjs [--browser] [--scale] | --browser-only");
 console.log("Default: complete native Node test suite including HTTP integration. Optional: existing browser and scale workloads. --browser-only retries only the two browser gates.");
 process.exit(0);
}
function discover(dir){
 return readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()&&!e.isSymbolicLink()?discover(join(dir,e.name)):e.isFile()&&e.name.endsWith(".test.mjs")?[join(dir,e.name)]:[]);
}
const tests=discover(directory).sort();
if(!tests.length)throw Error("No native test files found");
const gates=[{id:"native-regression",args:["--test",...tests]}];
const optional=[
 {id:"browser-town",flag:"--browser",args:[join(directory,"town-inspector.browser.mjs")]},
 {id:"browser-geography",flag:"--browser",args:[join(directory,"inspector.browser.mjs")]},
 {id:"scale-town",flag:"--scale",args:[join(directory,"town-inspector.bench.mjs"),"--max"]},
 {id:"scale-ring",flag:"--scale",args:[join(directory,"geographic-world.bench.mjs"),"ring","128","312500","18"]},
 {id:"scale-california",flag:"--scale",args:[join(directory,"geographic-world.bench.mjs"),"california","0","0","24"]},
 {id:"scale-counties",flag:"--scale",args:[join(directory,"geographic-world.bench.mjs"),"counties","0","0","24"]},
 {id:"scale-stress",flag:"--scale",args:[join(directory,"geographic-world.bench.mjs"),"stress","32","1000","48"]}
];
gates.push(...optional);
const revision=spawnSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8"});
const dirty=spawnSync("git",["status","--porcelain","--untracked-files=no"],{cwd:root,encoding:"utf8"});
console.log(JSON.stringify({kind:"h6-verification-start",version:1,head:revision.status===0?revision.stdout.trim():null,trackedChanges:dirty.status===0?!!dirty.stdout.trim():null,node:process.version,platform:process.platform,arch:process.arch,testFiles:tests.length,requested:argv}));
const results=[],browserOnly=argv.includes("--browser-only");
for(const gate of gates){
 if(browserOnly?gate.flag!=="--browser":gate.flag&&!argv.includes(gate.flag)){results.push({id:gate.id,status:"not-run"});continue}
 console.log("\n--- "+gate.id+" ---");
 const start=performance.now();
 const child=spawnSync(process.execPath,gate.args,{cwd:root,stdio:"inherit",windowsHide:true});
 results.push({id:gate.id,status:child.status===0&&!child.error?"passed":"failed",exitCode:child.status,signal:child.signal,error:child.error?.message??null,elapsedMs:Math.round(performance.now()-start)});
}
const failed=results.some(r=>r.status==="failed"),incomplete=results.some(r=>r.status==="not-run");
console.log(JSON.stringify({kind:"h6-verification-result",version:1,status:failed?"failed":incomplete?"selected-gates-passed":"all-driver-gates-passed",results,scope:"Native test and requested workload execution only; H6 feature acceptance, historical calibration and benchmark review remain separate."},null,2));
if(failed)process.exitCode=1;
