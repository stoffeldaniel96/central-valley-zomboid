// H6I-B1: exact sparse quantity accounting, independent of geography and host.
// Opening balances are authored commitments against explicit boundary accounts.
// A quantity account is not physical title, possession, or an autonomous agent.
const mechanism="economy.exchange.v1",eligible=["susceptible","resistant","incubating"];
const kinds=["individual","household","organization","public","boundary"];
const validId=x=>typeof x==="string"&&x.trim()===x&&x.length>0&&x.length<=200;
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid economic contract")};
function integer(v){
 if(typeof v==="bigint")return v;
 if(typeof v==="string"&&/^(0|-?[1-9]\d*)$/.test(v))return BigInt(v);
 if(typeof v==="number"&&Number.isSafeInteger(v))return BigInt(v);
 throw Error("Economic quantities must be exact integers");
}
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const unique=xs=>[...new Set(xs)];
function normalizeEconomy(raw){
 plain(raw,["version","source","accounts"]);
 if(raw.version!==1||!validId(raw.source)||!Array.isArray(raw.accounts)||!raw.accounts.length||raw.accounts.length>100000)throw Error("Invalid economy baseline");
 const ids=new Set(),totals=new Map();
 const accounts=raw.accounts.map(x=>{
  plain(x,["id","owner","unit","opening","signers"]);plain(x.owner,["kind","id"]);
  if(!validId(x.id)||ids.has(x.id)||!kinds.includes(x.owner.kind)||!validId(x.owner.id)||!validId(x.unit)||!Array.isArray(x.signers)||x.signers.length>64)throw Error("Invalid economic account");
  ids.add(x.id);
  const opening=integer(x.opening),signers=x.signers.map(integer).sort(cmp),boundary=x.owner.kind==="boundary";
  if(signers.some(n=>n<0n)||unique(signers).length!==signers.length||boundary&&(signers.length||opening>0n)||!boundary&&(opening<0n||!signers.length))throw Error("Invalid opening balance or signers");
  if(x.owner.kind==="individual"&&(!/^(0|[1-9]\d*)$/.test(x.owner.id)||signers.length!==1||String(signers[0])!==x.owner.id))throw Error("Personal account must be authorized by its owner");
  totals.set(x.unit,(totals.get(x.unit)??0n)+opening);
  return {id:x.id,owner:{kind:x.owner.kind,id:x.owner.id},unit:x.unit,opening,signers};
 }).sort((a,b)=>cmp(a.id,b.id));
 if([...totals.values()].some(n=>n!==0n))throw Error("Opening balances require explicit balanced boundary accounts per unit");
 return {version:1,source:raw.source,accounts};
}
class EconomicLedger{
 #world;#config;#accounts=new Map();#cursor=0;#transactions=0;
 constructor(world,raw){this.#world=world;this.#config=normalizeEconomy(raw);for(const x of this.#config.accounts)this.#accounts.set(x.id,{...x,balance:x.opening,lastEvent:null});}
 get configuration(){return structuredClone(this.#config)}
 #plan(raw,actors){
  if(!Array.isArray(raw)||raw.length<2||raw.length>64||!Array.isArray(actors)||!actors.length||actors.length>32||unique(actors).length!==actors.length||actors.some(a=>typeof a!=="bigint"||a<0n))throw Error("Invalid economic participants or postings");
  const ids=new Set(),totals=new Map(),used=new Set(),postings=[];
  for(const x of raw){
   plain(x,["account","delta","signer"]);
   const a=this.#accounts.get(x.account),delta=integer(x.delta),signer=integer(x.signer);
   if(!a||a.owner.kind==="boundary"||ids.has(a.id)||!delta||!actors.includes(signer)||!a.signers.includes(signer))throw Error("Invalid account posting or authorization");
   ids.add(a.id);used.add(signer);
   if(a.balance+delta<0n)throw Error("Insufficient account balance");
   totals.set(a.unit,(totals.get(a.unit)??0n)+delta);
   postings.push({account:a.id,delta,signer,unit:a.unit,before:a.balance,after:a.balance+delta});
  }
  if(used.size!==actors.length||[...totals.values()].some(n=>n!==0n))throw Error("Economic postings must balance per unit with exact participating signers");
  postings.sort((a,b)=>cmp(a.account,b.account));
  return {postings,causes:unique(postings.map(p=>this.#accounts.get(p.account).lastEvent).filter(n=>n!==null)).sort((a,b)=>a-b)};
 }
 #apply(e){
  const p=e.evidence;
  if(p?.version!==1||p.source!==this.#config.source||!Array.isArray(p.actors)||!Array.isArray(p.postings)||!validId(p.purpose))throw Error("Invalid economic journal evidence");
  const actors=p.actors,roles=e.kind==="activity"?[{template:e.template,state:e.state,ranges:e.ranges}]:e.kind==="interaction"&&e.observation?e.participants:[];
  if(e.assessment||roles.length!==actors.length||roles.some((r,i)=>r.template!=="human"||!eligible.includes(r.state)||r.ranges?.length!==1||r.ranges[0].start!==actors[i]||r.ranges[0].end!==actors[i]+1n))throw Error("Economic journal participant mismatch");
  const plan=this.#plan(p.postings.map(({account,delta,signer})=>({account,delta,signer})),actors);
  if(plan.postings.some((x,i)=>Object.keys(x).some(k=>x[k]!==p.postings[i]?.[k]))||plan.causes.some(id=>!e.causes.includes(id)))throw Error("Economic journal replay mismatch");
  for(const x of plan.postings){const a=this.#accounts.get(x.account);a.balance=x.after;a.lastEvent=e.id}
  this.#transactions++;
 }
 #sync(){const r=this.#world.mechanismEvents(this.#cursor,[mechanism]);for(const e of r.events){this.#apply(e);this.#cursor=e.id}this.#cursor=r.next}
 account(id){this.#sync();const a=this.#accounts.get(id);if(!a)throw Error("Unknown economic account");return structuredClone(a)}
 stats(){
  this.#sync();const totals=new Map();for(const a of this.#accounts.values()){const t=totals.get(a.unit)??{unit:a.unit,held:0n,boundary:0n};if(a.owner.kind==="boundary")t.boundary+=a.balance;else t.held+=a.balance;totals.set(a.unit,t)}
  return {source:this.#config.source,accounts:this.#accounts.size,transactions:this.#transactions,units:[...totals.values()].sort((a,b)=>cmp(a.unit,b.unit))};
 }
 // Trusted in-process command. The caller supplies actual individuals, and
 // the adapter must validate present authority beyond the authored grants.
 commit(request,{expectedRevision,authorize}={}){
  const w=this.#world;if(expectedRevision!==w.revision)throw Error("Stale economic transaction");
  plain(request,["actors","postings","purpose"]);if(!validId(request.purpose)||typeof authorize!=="function"||!Array.isArray(request.actors))throw Error("Economic transaction requires explicit authorization");
  this.#sync();const actors=request.actors.map(integer).sort(cmp),plan=this.#plan(request.postings,actors);
  const people=actors.map(id=>w.locate(id)),region=people[0].region;
  if(people.some(e=>e.template!=="human"||!eligible.includes(e.state)||e.region!==region))throw Error("Economic actors must be eligible and co-located");
  for(const p of plan.postings){const a=this.#accounts.get(p.account);if(authorize({account:structuredClone(a),signer:p.signer,delta:p.delta})!==true)throw Error("Economic signer lacks current authority")}
  const evidence={version:1,source:this.#config.source,purpose:request.purpose,actors,postings:plan.postings},common={expectedRevision,region,reason:"Individuals authorize a balanced economic exchange",causes:plan.causes,evidence};
  const ranges=id=>[{start:id,end:id+1n}];
  const event=actors.length===1?w.recordParticipation({...common,activityId:mechanism,template:"human",state:people[0].state,ranges:ranges(actors[0])}):w.commitInteraction({...common,interactionId:mechanism,batches:1n,observation:true,roles:people.map((e,i)=>({id:"signer."+i,template:"human",state:e.state,count:1n,ranges:ranges(actors[i])}))});
  this.#sync();return {eventId:event.id,postings:structuredClone(plan.postings)};
 }
}
export {EconomicLedger,normalizeEconomy};
