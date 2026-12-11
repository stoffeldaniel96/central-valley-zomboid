// Standalone reference inventory; explicitly scoped, never a census of all HE providers.
import {readFileSync} from "node:fs";
import {resolveCorpus,verifyCorpusPin,corpusHash} from "./shared-corpus.mjs";
import {createReferenceActionRuntime} from "./reference-shared-actions.mjs";
import {buildCoverageInventory} from "./semantic-coverage.mjs";
import {compileModels} from "./model-execution.mjs";
import {MacroWorld} from "./macro-world.mjs";
const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url),"utf8"));
const corpus=await verifyCorpusPin(resolveCorpus(read("./corpus/cogr-source.v1.json")),read("./corpus/cogr-lock.v1.json"));
const world=new MacroWorld({id:"coverage-reference",count:2n,initialState:"susceptible"});
const {registry,runtime}=createReferenceActionRuntime({world,corpus});
const model=compileModels(read("./model-execution.example.json"));
const inventory=buildCoverageInventory({corpus,actionRuntime:runtime,bindingRegistry:registry,modelProfiles:[model]});
inventory.semanticSha256=await corpusHash(corpus);
inventory.scope.label="pinned non-harness COGR packages + local expression + existing model execution example";
inventory.scope.limitations=["no running scenario inspected","legacy domain/provider bindings not exhaustively mapped","Tier A ABI not resolved","no COGR runtime dependency"];
console.log(JSON.stringify(inventory,null,2));
