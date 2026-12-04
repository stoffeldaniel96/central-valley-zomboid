import {createServer} from "node:http";
import {readFileSync} from "node:fs";
import {randomBytes,timingSafeEqual} from "node:crypto";
import {pathToFileURL} from "node:url";
import {parseGeography} from "./geography.mjs";
import {syntheticGeography} from "./geographic-inputs.mjs";
import {refineLocalCity} from "./local-pilot.mjs";
import {refineWeeklyCity} from "./weekly-pilot.mjs";
import {refineCommerceCity} from "./commerce-pilot.mjs";
import {refineAcquisitionCity,readAcquisitionTemplate} from "./acquisition-pilot.mjs";
import {refineCompetitionCity,readCoordinationTemplate} from "./competition-pilot.mjs";
import {SimulatorInspector} from "./inspector.mjs";
import {TownInspector} from "./town-inspector.mjs";
const stringify=v=>JSON.stringify(v,(_,x)=>typeof x==="bigint"?String(x):x);
const directory=new URL("./inspector-ui/",import.meta.url);
const assets=new Map([["/town",["town.html","text/html; charset=utf-8"]],["/town.js",["town.js","text/javascript; charset=utf-8"]],["/",["index.html","text/html; charset=utf-8"]],["/app.js",["app.js","text/javascript; charset=utf-8"]],["/style.css",["style.css","text/css; charset=utf-8"]],["/map.js",["map.js","text/javascript; charset=utf-8"]],["/california-map.json",["california-map.json","application/json; charset=utf-8"]]]);
const queries=new Map([["metadata","metadata"],["activity","activity"],["local","local"],["feed","feed"],["households","households"],["realization","realization"],["status","status"],["region","regions"],["capacity","capacity"],["routes","routes"],["ranges","ranges"],["occurrences","occurrences"],["occurrence","occurrence"],["citizen","citizen"],["citizen-history","citizenHistory"],["decision-explanation","decisionExplanation"],["residue","residue"],["trace","trace"],["compare","compare"],["checkpoint","export"]]);
const commands=new Map([["advance","advance"],["reset","reset"],["extend","extend"],["fork","fork"],["mark","mark"],["rewind","rewind"],["restore","restore"],["commerce-supply","commerceSupply"],["organization-signal","organizationSignal"]]);
const townQueries=new Map([["town-status","status"],["town-household","household"],["town-citizen-history","citizenHistory"],["town-decision-explanation","decisionExplanation"],["town-occurrence","occurrence"]]);
const townCommands=new Map([["town-reset","reset"],["town-advance","advance"],["town-corridor","corridor"]]);
function createInspectorServer(inspector){
 let town;const getTown=()=>town??=new TownInspector();
 const token=randomBytes(24).toString("hex");
 return createServer(async(req,res)=>{
  const send=(status,body,type="application/json; charset=utf-8")=>{res.writeHead(status,{"Content-Type":type,"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","Cross-Origin-Resource-Policy":"same-origin","Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"});res.end(type.startsWith("application/json")?stringify(body):body)};
  try{
   // Only local requests, no cross-origin mutation or arbitrary file paths.
   const host=req.headers.host??"";if(!/^127\.0\.0\.1(?::\d+)?$/.test(host))return send(403,{error:"Local loopback host required"});
   if(req.headers.origin&&req.headers.origin!=="http://"+host)return send(403,{error:"Cross-origin request rejected"});
   const url=new URL(req.url,"http://"+host),path=url.pathname;
   if(req.method==="GET"&&assets.has(path)){const [file,type]=assets.get(path);const data=readFileSync(new URL(file,directory));return send(200,type.startsWith("application/json")?JSON.parse(data.toString("utf8")):data,type)}
   if(req.method==="GET"&&path==="/api/session")return send(200,{token});
   if(!path.startsWith("/api/"))return send(404,{error:"Not found"});
   const name=path.slice(5);
   if(req.method==="GET"&&townQueries.has(name))return send(200,getTown()[townQueries.get(name)](Object.fromEntries(url.searchParams)));
   if(req.method==="GET"&&queries.has(name)){
    const q=Object.fromEntries(url.searchParams),method=queries.get(name);return send(200,inspector[method](q));
   }
   if(req.method==="POST"&&(commands.has(name)||townCommands.has(name))){
    const supplied=req.headers["x-inspector-token"]??"";if(typeof supplied!=="string"||supplied.length!==token.length||!timingSafeEqual(Buffer.from(supplied),Buffer.from(token)))return send(403,{error:"Invalid local session token"});
    if(!/^application\/json(?:;|$)/i.test(req.headers["content-type"]??""))return send(415,{error:"JSON required"});
    const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>128*1024*1024){send(413,{error:"Checkpoint/request too large"});return}chunks.push(chunk)}
    const q=JSON.parse(Buffer.concat(chunks).toString("utf8"));if(!q||typeof q!=="object"||Array.isArray(q))throw Error("Invalid command body");
    if(townCommands.has(name))return send(200,getTown()[townCommands.get(name)](q));
    const arg=name==="mark"||name==="rewind"?q.name:name==="restore"?q.encoded:q;
    return send(200,inspector[commands.get(name)](arg));
   }
   return send(404,{error:"Unknown endpoint or method"});
  }catch(e){if(!res.headersSent)send(400,{error:e.message});else res.end()}
 });
}
function launch(args=process.argv.slice(2)){
 const flags=Object.fromEntries(args.map(a=>{const m=/^--([^=]+)=(.*)$/.exec(a);if(!m)throw Error("Use --key=value");return [m[1],m[2]]}));
 if(Object.keys(flags).some(k=>!["port","horizon","input","ring","population","coarse","daily","weekly","commerce","acquisition","competition","coordination"].includes(k))||flags.input&&flags.ring||flags.coordination&&flags.competition!=="true"||flags.competition==="true"&&(flags.input||flags.ring||flags.coarse==="true"||flags.daily==="true"||flags.weekly==="true"||flags.commerce==="true"||flags.acquisition)||flags.acquisition&&(flags.input||flags.ring||flags.coarse==="true"||flags.daily==="true"||flags.weekly==="true"||flags.commerce==="true"))throw Error("Unknown or conflicting flags");
 const port=Number(flags.port??8787);if(!Number.isInteger(port)||port<0||port>65535)throw Error("Invalid port");
 let data=flags.ring?syntheticGeography(Number(flags.ring),BigInt(flags.population??1000)):parseGeography(readFileSync(flags.input??new URL("./california-2020.geography.json",import.meta.url),"utf8"));
 if(!flags.input&&!flags.ring&&flags.coarse!=="true")data=flags.daily==="true"?refineLocalCity(data):flags.weekly==="true"?refineWeeklyCity(data):flags.commerce==="true"?refineCommerceCity(data):flags.competition==="true"?refineCompetitionCity(data,"turlock",flags.coordination?readCoordinationTemplate(flags.coordination):undefined):refineAcquisitionCity(data,"turlock",flags.acquisition?readAcquisitionTemplate(flags.acquisition):undefined);
 const inspector=new SimulatorInspector(data,{horizon:Number(flags.horizon??120)}),server=createInspectorServer(inspector);
 server.listen(port,"127.0.0.1",()=>console.log("Historical simulator inspector: http://127.0.0.1:"+server.address().port));return server;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)launch();
export {createInspectorServer,launch};
