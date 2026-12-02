import { MacroWorld } from "./macro-world.mjs";
import { HistoricalArchive } from "./history.mjs";
import { encodeCheckpoint } from "./checkpoint.mjs";

const eq=(x,y)=>{if(x!==y)throw Error("Expected "+y+", got "+x)};
const same=(x,y)=>eq(encodeCheckpoint(x),encodeCheckpoint(y));
const world=new MacroWorld({id:"history-index",count:128});
const sites=Array.from({length:64},(_,i)=>({id:"s"+i,region:"r"+i,medium:"paper"}));
world.partition("world",sites.map(s=>({id:s.region,count:2})));
const hooks=[
  {id:"global-first",kind:"trace",facet:"occurrence"},
  ...sites.map(s=>({id:s.id,kind:"record",facet:"occurrence",site:s.id})),
  {id:"global-last",kind:"trace",facet:"occurrence"}
];
world.bindHistoryContract({sites,hooks});
const archive=new HistoricalArchive({world,sites,hooks});
world.transfer({from:"r10",to:"r50",state:"living",count:1,reason:"fixture movement"});
archive.sync();
eq(archive.stats().hooks,66);
eq(archive.stats().hookCandidates,4);
eq(archive.stats().residue,9);
const region=archive.discover({region:"r10"}).residue;
same(region.map(r=>r.hook),["global-first","global-first","s10","s10","global-last","global-last"]);
same(region.map(r=>r.sequence),[1,2,4,5,7,8]);
eq(archive.available({site:"s10"}).residue.length,2);
eq(archive.available({site:"s50"}).residue.length,1);
eq(archive.available({site:"s11"}).residue.length,0);
world.transition({region:"r63",from:"living",to:"dead",count:1,reason:"fixture transition"});
archive.sync();
eq(archive.stats().hookCandidates,7);
eq(archive.discover({site:"s63"}).residue.length,3);
const restored=MacroWorld.fromCheckpoint(world.checkpoint());
const replay=new HistoricalArchive({world:restored,sites,hooks});
replay.sync();same(replay.stats(),archive.stats());
for(const site of ["s10","s50","s63"]){
  same(replay.discover({site}),archive.discover({site}));
  same(replay.available({site}),archive.available({site}));
}
console.log("Historical hook locality, stable ordering and replay checks passed");
