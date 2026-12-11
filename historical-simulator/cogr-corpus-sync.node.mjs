// Development-only local Git source acquisition. No COGR runtime dependency.
// All reads target immutable Git objects, never the mutable working tree.
import {execFileSync} from "node:child_process";
import {resolveCorpus,corpusHash,verifyCorpusPin} from "./shared-corpus.mjs";
import {compareCorpora} from "./corpus-compatibility.mjs";
const registryPath="corpus/registry.v1.json",repository="stoffeldaniel96/COGR",hex=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
const git=(checkout,...args)=>execFileSync("git",["-C",checkout,...args],{encoding:"utf8",maxBuffer:32*1024*1024,windowsHide:true,stdio:["ignore","pipe","pipe"]});
function commitAt(checkout,ref){
 if(typeof checkout!=="string"||!checkout||typeof ref!=="string"||!ref||ref.length>256)throw Error("Invalid COGR checkout or ref");
 const revision=git(checkout,"rev-parse","--verify","--end-of-options",ref+"^{commit}").trim();
 if(!hex(revision))throw Error("Unsupported Git object identity");return revision;
}
function fileAt(checkout,revision,path){
 const object=revision+":"+path,blob=git(checkout,"rev-parse","--verify","--end-of-options",object).trim();
 if(!hex(blob)||git(checkout,"cat-file","-t",blob).trim()!=="blob")throw Error("Invalid upstream blob: "+path);
 const document=JSON.parse(git(checkout,"cat-file","blob",blob));
 return {path,blob,document};
}
function registryAt(checkout,ref){
 const revision=commitAt(checkout,ref),registry=fileAt(checkout,revision,registryPath),entries=new Map();
 if(registry.document?.documentVersion!==1||!Array.isArray(registry.document.packages))throw Error("Unsupported upstream corpus registry");
 for(const e of registry.document.packages){
  if(typeof e.packageId!=="string"||!/^cogr\.[a-z0-9.-]+$/.test(e.packageId)||typeof e.packageVersion!=="string"||typeof e.document!=="string"||!/^packages\/[a-z0-9.-]+\.json$/.test(e.document)||entries.has(e.packageId))throw Error("Invalid upstream registry entry");
  entries.set(e.packageId,e);
 }
 return {revision,registry,entries};
}
function sourceAt(checkout,ref,selected){
 const {revision,registry,entries}=registryAt(checkout,ref);
 if(!Array.isArray(selected)||!selected.length||new Set(selected).size!==selected.length||selected.some(x=>typeof x!=="string"))throw Error("Invalid selected package set");
 const missing=selected.filter(id=>!entries.has(id));
 if(missing.length)throw Error("Selected packages removed upstream: "+missing.sort().join(", "));
 const packages=[...selected].sort().map(id=>fileAt(checkout,revision,"corpus/"+entries.get(id).document));
 const unselected=[...entries.keys()].filter(id=>!selected.includes(id)).sort();
 return {source:{kind:"he-cogr-source-snapshot",version:1,repository,revision,registry,packages},unselected};
}
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
function compareSourceDocuments(a,b){
 const map=x=>new Map(x.packages.map(p=>[p.document.packageId,p]));
 const am=map(a),bm=map(b);
 return a.repository===b.repository&&a.revision===b.revision&&same(a.registry,b.registry)&&am.size===bm.size&&[...am].every(([id,p])=>same(p,bm.get(id)));
}
async function auditCogRCheckout({checkout,ref="HEAD",previousSource,previousLock,selected}){
 const previous=await verifyCorpusPin(resolveCorpus(previousSource),previousLock),oldIds=previous.pin().packages.map(p=>p.id);
 const verified=sourceAt(checkout,previous.pin().revision,oldIds);
 if(!compareSourceDocuments(verified.source,previousSource))throw Error("Pinned source documents do not match actual upstream Git objects");
 const current=sourceAt(checkout,ref,selected??oldIds),next=resolveCorpus(current.source);
 const lock={kind:"he-cogr-compatibility-lock",version:1,normalization:"he-cogr-normalization-v1",semanticSha256:await corpusHash(next),source:next.pin(),tierA:"not-resolved"};
 const diff=compareCorpora(previous,next);
 return {report:{...diff,verifiedPreviousGitObjects:true,previousUnselected:verified.unselected,nextUnselected:current.unselected,newUnselected:current.unselected.filter(id=>!verified.unselected.includes(id)),removedUnselected:verified.unselected.filter(id=>!current.unselected.includes(id)),previousSemanticSha256:previousLock.semanticSha256,nextSemanticSha256:lock.semanticSha256},candidateSource:current.source,candidateLock:lock};
}
export {sourceAt,compareSourceDocuments,auditCogRCheckout};
