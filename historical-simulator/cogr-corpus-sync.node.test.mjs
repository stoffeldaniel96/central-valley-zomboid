import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import {sourceAt,auditCogRCheckout} from "./cogr-corpus-sync.node.mjs";
import {resolveCorpus,corpusHash} from "./shared-corpus.mjs";
import {compareCorpora} from "./corpus-compatibility.mjs";
const pkg="cogr.common-person",action=pkg+"/concept/action";
const entry={packageId:pkg,packageVersion:"0.1.0",document:"packages/"+pkg+".v1.json"};
const document=()=>({documentVersion:1,packageId:pkg,packageVersion:"0.1.0",manifestSchemaVersion:1,canonicalizationVersion:1,packageKind:"seed",features:[],artifacts:[{id:action,kind:"concept",schemaVersion:1,payload:"",displayName:"action"}]});
const registry=()=>({documentVersion:1,packages:[entry]});
function fixture(t){
 const checkout=mkdtempSync(join(tmpdir(),"he-cogr-sync-"));t.after(()=>rmSync(checkout,{recursive:true,force:true}));
 const git=(...args)=>execFileSync("git",["-C",checkout,...args],{encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
 git("init","-q");git("config","user.name","HE fixture");git("config","user.email","he-fixture@example.invalid");git("config","commit.gpgsign","false");
 mkdirSync(join(checkout,"corpus","packages"),{recursive:true});
 const write=(path,value)=>writeFileSync(join(checkout,"corpus",path),JSON.stringify(value,null,2)+"\n");
 const commit=message=>{git("add","corpus");git("commit","-qm",message);return git("rev-parse","HEAD")};
 write("registry.v1.json",registry());write(entry.document,document());const rev=commit("seed");
 return {checkout,write,commit,rev};
}
async function pin(source){const c=resolveCorpus(source);return {kind:"he-cogr-compatibility-lock",version:1,normalization:"he-cogr-normalization-v1",semanticSha256:await corpusHash(c),source:c.pin(),tierA:"not-resolved"}}
test("immutable Git object audit verifies original provenance and ignores dirty working tree",async t=>{
 const f=fixture(t),previousSource=sourceAt(f.checkout,f.rev,[pkg]).source,previousLock=await pin(previousSource);
 const dirty=document();dirty.artifacts[0].payload="uncommitted";f.write(entry.document,dirty);
 const a=await auditCogRCheckout({...f,previousSource,previousLock});
 assert.equal(a.report.verifiedPreviousGitObjects,true);assert.equal(a.report.sourceChanged,false);assert.equal(a.report.semanticChanged,false);
 assert.deepEqual(a.candidateLock,previousLock);
 const tampered=structuredClone(previousSource);tampered.packages[0].document.artifacts[0].displayName="changed without blob update";
 await assert.rejects(()=>auditCogRCheckout({...f,previousSource:tampered,previousLock}),/do not match actual upstream/);
});
test("source metadata drift and semantic changes are distinct; new packages remain explicitly unselected",async t=>{
 const f=fixture(t),previousSource=sourceAt(f.checkout,f.rev,[pkg]).source,previousLock=await pin(previousSource);
 const next=document();next.artifacts[0].displayName="renamed";f.write(entry.document,next);f.commit("display only");
 const a=await auditCogRCheckout({...f,previousSource,previousLock});assert.equal(a.report.semanticChanged,false);assert.equal(a.report.sourceChanged,true);assert.equal(a.report.provenance.changed.length,1);
 const newEntry={packageId:"cogr.new-domain",packageVersion:"0.1.0",document:"packages/cogr.new-domain.v1.json"};
 f.write("registry.v1.json",{documentVersion:1,packages:[entry,newEntry]});next.artifacts[0].payload="semantic";f.write(entry.document,next);f.commit("semantic and registry drift");
 const b=await auditCogRCheckout({...f,previousSource,previousLock});assert.equal(b.report.semanticChanged,true);assert.deepEqual(b.report.artifacts.changed,[{id:action,fields:["payload"]}]);assert.deepEqual(b.report.newUnselected,[newEntry.packageId]);
 assert.equal(b.report.automaticMigration,false);assert.notEqual(b.candidateLock.semanticSha256,previousLock.semanticSha256);
 const c=compareCorpora(resolveCorpus(previousSource),resolveCorpus(b.candidateSource));assert.deepEqual(c.artifacts,b.report.artifacts);
});
test("removed selected packages and unsupported new package contracts cannot be silently adopted",async t=>{
 const f=fixture(t),previousSource=sourceAt(f.checkout,f.rev,[pkg]).source,previousLock=await pin(previousSource);
 f.write("registry.v1.json",{documentVersion:1,packages:[]});f.commit("remove selected");
 await assert.rejects(()=>auditCogRCheckout({...f,previousSource,previousLock}),/Selected packages removed/);
 const invalid={...document(),providedTierAContract:{contractVersion:"1.0.0"}};f.write("registry.v1.json",registry());f.write(entry.document,invalid);f.commit("unsupported Tier A provider");
 await assert.rejects(()=>auditCogRCheckout({...f,previousSource,previousLock}),/Unsupported package/);
});
