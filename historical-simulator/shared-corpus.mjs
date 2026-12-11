// R1 common-corpus reader. Only the audited document subset is supported.
// COGR payloads remain source strings, never executable code. HE normalization is not the COGR binary canonical hash.
function canonical(x){if(x===null||typeof x==="string"||typeof x==="boolean"||typeof x==="number"&&Number.isFinite(x))return x;if(Array.isArray(x))return x.map(canonical);if(x&&typeof x==="object"&&(Object.getPrototypeOf(x)===Object.prototype||Object.getPrototypeOf(x)===null))return Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])]));throw Error("Non-JSON corpus value")}
function exact(x,allowed,label){if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!allowed.includes(k)))throw Error("Unsupported "+label+" fields");return x}
function strings(xs,label){if(!Array.isArray(xs)||xs.some(x=>typeof x!=="string"||!x)||new Set(xs).size!==xs.length)throw Error("Invalid "+label);return [...xs].sort()}
function version(s){if(typeof s!=="string"||! /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(s))throw Error("Invalid corpus version");const n=s.split(".").map(Number);if(n.some(x=>!Number.isSafeInteger(x)))throw Error("Invalid corpus version");return n}
function compareVersion(a,b){const x=version(a),y=version(b);for(let i=0;i<3;i++)if(x[i]!==y[i])return x[i]<y[i]?-1:1;return 0}
function normalizePackage(raw){exact(raw,["documentVersion","packageId","packageVersion","manifestSchemaVersion","canonicalizationVersion","packageKind","dependencies","features","description","provenanceMetadata","artifacts"],"package");
 if(raw.documentVersion!==1||raw.manifestSchemaVersion!==1||raw.canonicalizationVersion!==1||typeof raw.packageId!=="string"||!/^[a-z][a-z0-9.-]+$/.test(raw.packageId)||typeof raw.packageKind!=="string"||!Array.isArray(raw.artifacts))throw Error("Unsupported package format");
 version(raw.packageVersion);const deps=(raw.dependencies??[]).map(d=>{exact(d,["packageId","minimumVersion","maximumExclusive","requirement","requiredFeatures"],"dependency");if(d.requirement!=="required"||typeof d.packageId!=="string"||compareVersion(d.minimumVersion,d.maximumExclusive)>=0)throw Error("Unsupported package dependency");return {...d,requiredFeatures:strings(d.requiredFeatures??[],"required features")}}).sort((a,b)=>a.packageId<b.packageId?-1:a.packageId>b.packageId?1:0);
 if(new Set(deps.map(d=>d.packageId)).size!==deps.length)throw Error("Duplicate package dependency");
 const artifacts=raw.artifacts.map(a=>{exact(a,["id","kind","schemaVersion","payload","displayName","dependencies","specializes"],"artifact");
 if(typeof a.id!=="string"||typeof a.kind!=="string"||!a.id.startsWith(raw.packageId+"/"+a.kind+"/")||! /^[a-z0-9.-]+\/[a-z0-9.-]+\/[a-z0-9._-]+$/.test(a.id)||!(a.schemaVersion===1||a.schemaVersion===2&&["cognitive-expectation","action-preparation-profile"].includes(a.kind)||a.schemaVersion===3&&a.kind==="handheld-ingestion-profile")||typeof a.payload!=="string")throw Error("Invalid artifact identity or schema: "+a.id);
 return {id:a.id,kind:a.kind,schemaVersion:a.schemaVersion,payload:a.payload,dependencies:strings(a.dependencies??[],"artifact dependencies"),specializes:strings(a.specializes??[],"specializations")}}).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 if(new Set(artifacts.map(a=>a.id)).size!==artifacts.length)throw Error("Duplicate artifact");
 return {packageId:raw.packageId,packageVersion:raw.packageVersion,documentVersion:1,manifestSchemaVersion:1,canonicalizationVersion:1,packageKind:raw.packageKind,features:strings(raw.features??[],"features"),dependencies:deps,artifacts};
}
function resolveCorpus(source,{selected}={}){
 if(source?.kind!=="he-cogr-source-snapshot"||source.version!==1||source.repository!=="stoffeldaniel96/COGR"||! /^[a-f0-9]{40}$/.test(source.revision)||source.registry?.document?.documentVersion!==1||! /^[a-f0-9]{40}$/.test(source.registry?.blob)||!Array.isArray(source.packages))throw Error("Invalid source snapshot");
 const entries=new Map(),packages=new Map(),provenance=new Map();
 for(const e of source.registry.document.packages){if(entries.has(e.packageId))throw Error("Duplicate registry package");entries.set(e.packageId,e)}
 for(const row of source.packages){const p=normalizePackage(row.document),e=entries.get(p.packageId);if(!e||e.packageVersion!==p.packageVersion||row.path!=="corpus/"+e.document||! /^[a-f0-9]{40}$/.test(row.blob)||packages.has(p.packageId))throw Error("Package registry mismatch");packages.set(p.packageId,p);provenance.set(p.packageId,{path:row.path,blob:row.blob})}
 const roots=strings(selected??[...packages.keys()],"selected packages"),resolved=new Set(),visiting=new Set(),order=[];
 function visit(id){if(resolved.has(id))return;if(visiting.has(id))throw Error("Package dependency cycle: "+id);const p=packages.get(id);if(!p)throw Error("Missing package: "+id);visiting.add(id);for(const d of p.dependencies){const dep=packages.get(d.packageId);if(!dep||compareVersion(dep.packageVersion,d.minimumVersion)<0||compareVersion(dep.packageVersion,d.maximumExclusive)>=0||d.requiredFeatures.some(x=>!dep.features.includes(x)))throw Error("Missing or incompatible package dependency: "+d.packageId);visit(d.packageId)}visiting.delete(id);resolved.add(id);order.push(id)}
 for(const id of roots)visit(id);
 const artifacts=new Map(),owners=new Map();
 for(const id of order)for(const a of packages.get(id).artifacts){if(artifacts.has(a.id))throw Error("Duplicate artifact");artifacts.set(a.id,a);owners.set(a.id,id)}
 const closure=new Map();for(const id of order){const deps=new Set([id]);for(const d of packages.get(id).dependencies)for(const k of closure.get(d.packageId))deps.add(k);closure.set(id,deps)}
 for(const a of artifacts.values())for(const id of [...a.dependencies,...a.specializes])if(!artifacts.has(id)||!closure.get(owners.get(a.id)).has(owners.get(id)))throw Error("Unresolved artifact dependency: "+a.id+" -> "+id);
 const actionRoot="cogr.common-person/concept/action",memo=new Map(),active=new Set();
 function isAction(id){if(memo.has(id))return memo.get(id);if(active.has(id))throw Error("Concept specialization cycle");const a=artifacts.get(id);if(a?.kind!=="concept")return false;active.add(id);const parents=a.specializes.map(p=>{if(artifacts.get(p)?.kind!=="concept")throw Error("Non-concept specialization");return isAction(p)});active.delete(id);const result=id===actionRoot||parents.some(Boolean);memo.set(id,result);return result}
 const actions=new Map();for(const a of artifacts.values())if(isAction(a.id))actions.set(a.id,{id:a.id,capabilityMappings:[],intendedActions:[]});
 for(const a of artifacts.values())if(["action-capability-map","intended-action"].includes(a.kind)){const p=JSON.parse(a.payload),id=a.kind==="action-capability-map"?a.dependencies[0]:p.actionConcept;if(a.dependencies.length!==1||a.dependencies[0]!==id||artifacts.get(id)?.kind!=="concept")throw Error("Invalid action reference: "+a.id);
 if(!actions.has(id))actions.set(id,{id,capabilityMappings:[],intendedActions:[]});
 if(a.kind==="action-capability-map"){exact(p,["actionType"],"action capability payload");if(typeof p.actionType!=="string"||!p.actionType)throw Error("Invalid action type");actions.get(id).capabilityMappings.push({artifact:a.id,actionType:p.actionType})}
 else{exact(p,["actionConcept","invocationBinding"],"intended action payload");if(typeof p.invocationBinding!=="string"||!p.invocationBinding)throw Error("Invalid invocation binding");actions.get(id).intendedActions.push({artifact:a.id,invocationBinding:p.invocationBinding})}}
 const sorted=[...resolved].sort(),semantic=canonical({format:"he-cogr-normalization-v1",packages:sorted.map(id=>packages.get(id))}),pin=canonical({repository:source.repository,revision:source.revision,registryBlob:source.registry.blob,packages:sorted.map(id=>({id,version:packages.get(id).packageVersion,...provenance.get(id)}))});
 const clone=x=>JSON.parse(JSON.stringify(x));
 return Object.freeze({pin:()=>clone(pin),normalized:()=>clone(semantic),order:()=>[...order],artifact:id=>artifacts.has(id)?clone(artifacts.get(id)):null,action:id=>actions.has(id)?clone(actions.get(id)):null,artifacts:()=>[...artifacts.keys()].sort().map(id=>clone(artifacts.get(id))),actions:()=>[...actions.keys()].sort().map(id=>clone(actions.get(id))),recognizes:id=>artifacts.get(id)?.kind==="concept"});
}
async function corpusHash(corpus){const bytes=new TextEncoder().encode(JSON.stringify(corpus.normalized()));const hash=await globalThis.crypto.subtle.digest("SHA-256",bytes);return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,"0")).join("")}
async function verifyCorpusPin(corpus,lock){
 if(lock?.kind!=="he-cogr-compatibility-lock"||lock.version!==1||lock.normalization!=="he-cogr-normalization-v1"||lock.tierA!=="not-resolved"||JSON.stringify(canonical(lock.source))!==JSON.stringify(corpus.pin())||lock.semanticSha256!==await corpusHash(corpus))throw Error("Incompatible corpus pin");
 return corpus;
}
export {resolveCorpus,corpusHash,verifyCorpusPin};
