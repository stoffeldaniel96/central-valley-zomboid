// Optional developer command; writes a candidate only into a new directory.
// Never modifies the active snapshot or lock and never writes upstream.
import {readFileSync,mkdirSync,writeFileSync} from "node:fs";
import {join,resolve} from "node:path";
import {auditCogRCheckout} from "./cogr-corpus-sync.node.mjs";
const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url),"utf8"));
function parse(args){
 if(!args.length||args[0].startsWith("--"))throw Error("Usage: node historical-simulator/run-cogr-corpus-sync.mjs COGR_CHECKOUT [REF] [--select ID,ID] [--out-dir NEW_DIRECTORY]");
 const checkout=args.shift();let ref="HEAD",selected,outDir;
 if(args.length&&!args[0].startsWith("--"))ref=args.shift();
 while(args.length){const flag=args.shift(),value=args.shift();if(!value||value.startsWith("--"))throw Error("Missing option value");
  if(flag==="--select"&&selected===undefined)selected=value.split(",");
  else if(flag==="--out-dir"&&outDir===undefined)outDir=resolve(value);
  else throw Error("Unknown or duplicate option: "+flag);
 }
 return {checkout,ref,selected,outDir};
}
try{
 const {checkout,ref,selected,outDir}=parse(process.argv.slice(2));
 const previousSource=read("./corpus/cogr-source.v1.json"),previousLock=read("./corpus/cogr-lock.v1.json");
 const result=await auditCogRCheckout({checkout,ref,selected,previousSource,previousLock});
 if(outDir!==undefined){
  mkdirSync(outDir); // Fail if directory exists, including active corpus directory.
  writeFileSync(join(outDir,"cogr-source.v1.json"),JSON.stringify(result.candidateSource,null,2)+"\n",{flag:"wx"});
  writeFileSync(join(outDir,"cogr-lock.v1.json"),JSON.stringify(result.candidateLock,null,2)+"\n",{flag:"wx"});
 }
 console.log(JSON.stringify({...result.report,candidateDirectory:outDir??null,adopted:false},null,2));
}catch(e){console.error(JSON.stringify({kind:"he-cogr-sync-error",message:e.message,adopted:false},null,2));process.exitCode=1}
