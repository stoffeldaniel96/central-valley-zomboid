// Dynamic voluntary associations are human-founded membership structures.
// No independent agency, implicit property rights, or automatic institution
// creation. A closed identity remains discoverable but cannot be reopened.
const states=["susceptible","resistant","incubating"];
const size=rs=>rs.reduce((n,r)=>n+r.end-r.start,0n);
const has=(rs,id)=>rs.some(r=>r.start<=id&&id<r.end);
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid association contract")};
const prefix=c=>"association."+c.city+".";
function normalizeAssociations(raw){
 plain(raw,["version","maxAssociations","maxMembers","minFounders"]);
 const int=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
 if(raw.version!==1||!int(raw.maxAssociations,1,1024)||!int(raw.maxMembers,2,64)||!int(raw.minFounders,2,raw.maxMembers))throw Error("Invalid association limits");
 return {...raw};
}
function associationSnapshot(w,c){
 if(!c?.coordination?.associations)return null;
 return w.foundedGroups(prefix(c)).map(g=>{
  const proof=w.events(g.foundingEvent-1,1)[0].evidence;
  return {...g,name:proof.name,purpose:proof.purpose,city:c.city,formedAt:proof.formedAt,status:g.members.length?"active":"dissolved",count:size(g.members)};
 });
}
function commitAssociationAction(w,c,request,{expectedRevision}={}){
 if(expectedRevision!==w.revision)throw Error("Stale association action");
 const policy=c.coordination?.associations;if(!policy)throw Error("Association provider not enabled");
 plain(request,["action","actor","participants","id","name","purpose"]);
 const {action,actor,participants}=request;
 if(typeof actor!=="bigint"||actor<0n||!Array.isArray(participants)||!participants.length||participants.length>policy.maxMembers||new Set(participants).size!==participants.length||!participants.includes(actor)||participants.some(id=>typeof id!=="bigint"||id<0n))throw Error("Invalid distinct association participants");
 const entity=w.locate(actor),region=entity.region;
 if(![...c.homes,...c.places.map(p=>p.id)].includes(region)||participants.some(id=>{const e=w.locate(id);return e.template!=="human"||!states.includes(e.state)||e.region!==region})||w.condition(region,"alert").value)throw Error("Association participants must be eligible and co-located");
 const known=associationSnapshot(w,c),rs=participants.map(id=>({start:id,end:id+1n}));
 if(action==="found"){
  const valid=x=>typeof x==="string"&&x.trim().length>0&&x.length<=128;
  if(request.id!==undefined||!valid(request.name)||!valid(request.purpose)||known.length>=policy.maxAssociations||participants.length<policy.minFounders)throw Error("Invalid association foundation or capacity");
  const id=prefix(c)+(w.eventCount+1)+"."+actor,kind="voluntary-association:"+id;
  const event=w.commitGroupFoundation({expectedRevision:w.revision,id,kind,region,template:"human",states,ranges:rs,reason:"Individuals establish a voluntary association",evidence:{association:id,action,actor,participants,name:request.name,purpose:request.purpose,formedAt:w.time,city:c.city,classification:"explicit joint founding request; no inferred private belief or property rights"}});
  return {id,eventId:event.id,action};
 }
 if(request.name!==undefined||request.purpose!==undefined)throw Error("Association identity is immutable");
 const group=known.find(g=>g.id===request.id);
 if(!group||group.status!=="active")throw Error("Unknown or dissolved association");
 let ranges,instructor=null,fromGroup=null,toGroup=null;
 if(action==="join"){
  // One new applicant plus unanimous current members, all present and
  // explicitly supplied. The applicant is the acting subject.
  if(has(group.members,actor)||group.count>=BigInt(policy.maxMembers)||BigInt(participants.length)!==group.count+1n||participants.filter(id=>id!==actor).some(id=>!has(group.members,id)))throw Error("Association admission requires applicant and all current members");
  ranges=[{start:actor,end:actor+1n}];toGroup=group.id;instructor={group:group.id,states,ranges:rs.filter(r=>r.start!==actor)};
 }else if(action==="leave"){
  if(participants.length!==1||!has(group.members,actor))throw Error("Association departure must be self-directed");
  ranges=rs;fromGroup=group.id;
 }else if(action==="dissolve"){
  if(BigInt(participants.length)!==group.count||participants.some(id=>!has(group.members,id)))throw Error("Dissolution requires all current members");
  ranges=rs;fromGroup=group.id;
 }else throw Error("Unknown association action");
 const event=w.commitGroupChange({expectedRevision:w.revision,region,template:"human",states,ranges,kind:group.kind,fromGroup,toGroup,instructor,reason:"Individuals "+action+" voluntary association",causes:[group.lastEvent],evidence:{association:group.id,action,actor,participants,city:c.city,classification:"explicit individual membership request; no inferred private belief"}});
 return {id:group.id,eventId:event.id,action};
}
export {normalizeAssociations,associationSnapshot,commitAssociationAction};
