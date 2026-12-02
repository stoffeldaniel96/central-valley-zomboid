// Opt-in fictional policy, scoped to actual post-outbreak ordinary deaths.
// The original death remains in history and current ownership is respected.
function installDeathPolicy(scheduler){
  const w=scheduler.world;let cursor=0;
  scheduler.register({id:"knox.ordinary-death",saveState:()=>({cursor}),loadState:s=>{
    if(!Number.isSafeInteger(s.cursor)||s.cursor<0||s.cursor>w.eventCount)throw Error("Invalid death-policy cursor");cursor=s.cursor;
  },planDelta:({time,revisit})=>{
    const end=w.eventCount,outbreak=w.condition("world","outbreak"),upsert=[];
    if(outbreak.value){
      cursor=Math.max(cursor,outbreak.lastEvent);
      while(cursor<end){
        for(const e of w.events(cursor,Math.min(1024,end-cursor))){
          if(e.kind==="transition"&&e.template==="human"&&e.to==="dead")upsert.push({key:String(e.id),at:time,priority:-1900,payload:{deathEvent:e.id,outbreakEvent:outbreak.lastEvent}});
          cursor=e.id;
        }
      }
    }else cursor=end;
    return {upsert,remove:revisit.map(t=>t.key)};
  },execute:({activation})=>{
    const {deathEvent,outbreakEvent}=activation.payload,e=w.events(deathEvent-1,1)[0],flag=w.events(outbreakEvent-1,1)[0];
    if(!e||e.kind!=="transition"||e.template!=="human"||e.to!=="dead"||!flag||flag.kind!=="condition"||flag.region!=="world"||flag.condition!=="outbreak"||!flag.after||deathEvent<=outbreakEvent)throw Error("Invalid ordinary-death policy source");
    const ranges=e.effects.flatMap(p=>p.ranges),eligible=w.identityRanges({ranges,template:"human",state:"dead"});
    if(eligible.length)w.transitionRanges({ranges:eligible,template:"human",from:"dead",to:"infected-corpse",expectedRevision:w.revision,reason:"Fictional post-outbreak ordinary-death policy",causes:[deathEvent,outbreakEvent],evidence:{policy:"post-outbreak-ordinary-death-v1",deathEvent,deathAt:e.at}});
  }});
}
export { installDeathPolicy };
