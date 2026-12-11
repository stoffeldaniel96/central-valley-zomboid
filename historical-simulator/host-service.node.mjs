import { createInterface } from "node:readline";
import { HistoricalRun } from "./scenario.mjs";
import { makeScenarioRegistry } from "./scenario.fixture.mjs";
import { HostService, HOST_CONTRACT_VERSION } from "./host-service.mjs";
import { encodeCheckpoint, decodeCheckpoint } from "./checkpoint.mjs";
import { readCheckpoint, writeCheckpoint } from "./checkpoint.node.mjs";
import { createDurableHost, recoverDurableHost } from "./durable-host.node.mjs";

// Reference local-process adapter. stdin/stdout are JSON Lines, not a network
// service. A host supplies branch, world, time, revision and sequence in commands.
// The process does not advance automatically; the controlling application sends
// advance requests on its independent simulation cadence.
const registry = makeScenarioRegistry();
const args = process.argv.slice(2);
let service,durable;
if(args.length===2&&args[0]==="--durable-load"){
  durable=await recoverDurableHost({directory:args[1],registry});
}else if (args.length === 2 && args[0] === "--load") {
  const checkpoint=await readCheckpoint(args[1]);
  if(checkpoint?.recovery!==undefined)throw Error("Durable checkpoint requires durable recovery");
  service = HostService.restore({ registry, checkpoint });
} else if (!args.length||args.length===3&&args[0]==="--durable-new") {
  const run = HistoricalRun.start({
    registry, scenario: "supply", branch: "ordinary",
    stages: [{ id: "historical", at: 4, playable: true }]
  });
  while (!run.status().complete) run.advance({ budget: 1000 });
  service = new HostService({ run });
  if(args.length){durable=await createDurableHost({service,directory:args[1],stream:args[2],registry});service=undefined}
} else throw Error("Usage: node host-service.node.mjs [--load checkpoint.json | --durable-new directory stream | --durable-load directory]");

const json = value => JSON.stringify(value, (_, v) => typeof v === "bigint" ? String(v) : v);
const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
for await (const line of lines) {
  let id = null, version=1;
  try {
    const envelope = JSON.parse(line); id = envelope.id ?? null;
    version=envelope.version??1;
    if(version!==1&&version!==HOST_CONTRACT_VERSION)throw Error("Unsupported host wire version");
    const q=version===1?envelope:decodeCheckpoint(JSON.stringify(envelope.payload));
    let result;
    if(durable){
      if(version!==2)throw Error("Durable mode requires exact wire version 2");
      switch(q.op){
        case "status": result=durable.status();break;
        case "durableSubmit":result=await durable.submit(q);break;
        case "durableReceipt":result=await durable.receipt(q.index);break;
        case "durableSave":result=await durable.save();break;
        case "nativeSavePin":result=durable.nativeSavePin(q);break;
        case "compareNativePin":result=durable.compareNativePin(q.pin);break;
        case "slice":result=durable.slice({...q,clock:()=>performance.now()});break;
        case "inquiry":case "previewStart":result=durable.read(q.op,q.request,{...q.options,clock:()=>performance.now()});break;
        case "previewSlice":case "selectionSlice":result=durable.read(q.op,q,{...q.options,clock:()=>performance.now()});break;
        case "demand":case "receipt":case "physicalContracts":case "events":case "poll":case "reconcileNative":case "reconcileMissing":
        case "inquiryBasis":case "timelineBasis":case "previewStatus":case "previewFrames":case "previewDrop":
        case "selectionStart":case "selectionDrop":result=durable.read(q.op,q);break;
        default:throw Error("Use durableSubmit or durableSave in durable mode");
      }
    }else switch (q.op) {
      case "status": result = service.status(); break;
      case "demand": result=service.demand(); break;
      case "requestThrough": result=service.requestThrough(q.target); break;
      case "slice": result=service.slice({...q,clock:()=>performance.now()}); break;
      case "advance": result = service.advance({...q,clock:()=>performance.now()}); break;
      case "receipt": result=service.receipt(q); break;
      case "physicalContracts": result=service.physicalContracts(); break;
      case "selectionStart": result=service.selectionStart(q); break;
      case "selectionSlice": result=service.selectionSlice(q,{...q.options,clock:()=>performance.now()}); break;
      case "selectionDrop": result=service.selectionDrop(q); break;
      case "reconcileNative": result=service.reconcileNative(q); break;
      case "reconcileMissing": result=service.reconcileMissing(q); break;
      case "inquiryBasis": result=service.inquiryBasis(); break;
      case "inquiry": result=service.inquiry(q.request,{...q.options,clock:()=>performance.now()}); break;
      case "timelineBasis": result=service.timelineBasis(); break;
      case "previewStart": result=service.previewStart(q.request,{...q.options,clock:()=>performance.now()}); break;
      case "previewStatus": result=service.previewStatus(q); break;
      case "previewSlice": result=service.previewSlice(q,{...q.options,clock:()=>performance.now()}); break;
      case "previewFrames": result=service.previewFrames(q); break;
      case "previewDrop": result=service.previewDrop(q); break;
      case "events": result = service.events(q); break;
      case "poll": result = service.poll(q); break;
      case "command": result = service.command(q.command); break;
      case "save": result = await writeCheckpoint(q.path, service.checkpoint()); break;
      default: throw Error("Unknown request operation");
    }
    const response=version===1?{id,ok:true,result}:{id,version,ok:true,payload:JSON.parse(encodeCheckpoint(result))};
    process.stdout.write(json(response) + "\n");
  } catch (e) {
    process.stdout.write(json({ id, ...(version===1?{}:{version}), ok: false, error: e instanceof Error ? e.message : String(e) }) + "\n");
  }
}
