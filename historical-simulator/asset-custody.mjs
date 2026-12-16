// Sparse physical custody partition of authoritative title balances.
// Credentials have one physical unit; their custody is independent of the
// account claim they authenticate. Neither possession nor access confers title.
const valid=x=>typeof x==="string"&&x.trim()===x&&x.length>0&&x.length<=200;
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid asset custody contract")};
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const integer=x=>{if(typeof x==="bigint"&&x>=0n)return x;if(typeof x==="string"&&/^(0|[1-9]\d*)$/.test(x)||Number.isSafeInteger(x)&&x>=0)return BigInt(x);throw Error("Invalid custody quantity or identity")};
const person=id=>({kind:"person",id:integer(id)});
const site=id=>({kind:"site",id});
const key=x=>JSON.stringify([x.kind,String(x.id)]);
const eq=(a,b)=>key(a)===key(b);
const assetKey=x=>JSON.stringify([x.kind,x.id]);
function normalizeCustody(raw,accounts,units,credentials){
 plain(raw,["version","sites","initial"]);
 if(raw.version!==1||!Array.isArray(raw.sites)||raw.sites.length>100000||!Array.isArray(raw.initial)||raw.initial.length>100000)throw Error("Invalid asset custody profile");
 const ids=new Set(),sites=raw.sites.map(x=>{
  plain(x,["id","region","access","actors"]);
  if(!valid(x.id)||ids.has(x.id)||!valid(x.region)||!["open","restricted"].includes(x.access)||!Array.isArray(x.actors)||x.actors.length>64||x.access==="open"&&x.actors.length)throw Error("Invalid storage site");
  ids.add(x.id);const actors=x.actors.map(integer).sort(cmp);
  if(new Set(actors).size!==actors.length)throw Error("Duplicate site access");
  return {id:x.id,region:x.region,access:x.access,actors};
 }).sort((a,b)=>cmp(a.id,b.id));
 const physical=new Set(units.filter(u=>u.form==="physical").map(u=>u.unit)),byAccount=new Map(accounts.filter(a=>a.owner.kind==="individual"&&physical.has(a.unit)).map(a=>[a.id,a])),byCredential=new Map(credentials.map(c=>[c.id,c]));
 const seen=new Set(),initial=raw.initial.map(x=>{
  plain(x,["asset","lots"]);plain(x.asset,["kind","id"]);
  const {kind,id}=x.asset,a=kind==="account"?byAccount.get(id):kind==="credential"?byCredential.get(id):null,k=assetKey(x.asset);
  if(!a||seen.has(k)||!Array.isArray(x.lots)||x.lots.length>256)throw Error("Invalid initial custody asset");
  seen.add(k);const locations=new Set(),lots=x.lots.map(l=>{
   plain(l,["holder","amount"]);plain(l.holder,["kind","id"]);const h=l.holder.kind==="person"?person(l.holder.id):l.holder.kind==="site"&&ids.has(l.holder.id)?site(l.holder.id):null,amount=integer(l.amount);
   if(!h||!amount||locations.has(key(h)))throw Error("Invalid initial custody lot");
   locations.add(key(h));return {holder:h,amount};
  }).sort((a,b)=>cmp(key(a.holder),key(b.holder)));
  if(lots.reduce((n,l)=>n+l.amount,0n)!==(kind==="credential"?1n:a.opening))throw Error("Custody lots must equal opening title quantity");
  return {asset:{kind,id},lots};
 }).sort((a,b)=>cmp(assetKey(a.asset),assetKey(b.asset)));
 return {version:1,sites,initial};
}
class AssetCustody{
 #profile;#initial;#changed=new Map();#sites;#units;#credentials;#purchase;
 constructor(profile,{purchase=null}={}){
  this.#purchase=purchase;
  this.#profile=profile.custody;this.#initial=new Map(this.#profile.initial.map(x=>[assetKey(x.asset),x.lots]));
  this.#sites=new Map(this.#profile.sites.map(s=>[s.id,s]));this.#units=new Set(profile.units.filter(u=>u.form==="physical").map(u=>u.unit));this.#credentials=new Map(profile.credentials.map(c=>[c.id,c]));
 }
 #resolve(asset,account){
  plain(asset,["kind","id"]);if(!valid(asset.id))throw Error("Invalid custody asset");
  if(asset.kind==="account"){
   const a=account(asset.id);if(a.owner.kind!=="individual"||!this.#units.has(a.unit))throw Error("Asset has no physical custody");
   return {owner:integer(a.owner.id),quantity:a.balance};
  }
  if(asset.kind==="credential"){const c=this.#credentials.get(asset.id);if(c)return {owner:c.holder,quantity:1n}}
  if(asset.kind==="purchase"){const p=this.#purchase?.(asset.id);if(p)return p;}
  throw Error("Unknown physical asset");
 }
 #lots(asset,account){
  const {owner,quantity}=this.#resolve(asset,account),k=assetKey(asset),record=this.#changed.get(k);
  const lots=record?.lots??this.#initial.get(k)??(quantity?[{holder:person(owner),amount:quantity}]:[]);
  if(lots.reduce((n,l)=>n+l.amount,0n)!==quantity)throw Error("Custody/title conservation violation");
  return {asset:{kind:asset.kind,id:asset.id},titleOwner:owner,quantity,lots:structuredClone(lots),lastEvent:record?.event??null};
 }
 state(asset,account){return this.#lots(asset,account)}
 // Current physical projection: a held lot follows the actual holder's
 // location, not its title owner or an authored transport route. A stored
 // lot stays at its site. No custody event is created by merely reading it.
 locatedState(asset,account,world){
  const revision=world.revision,at=world.time,state=this.#lots(asset,account);
  const lots=state.lots.map(l=>{
   if(l.holder.kind==="person"){
    const p=world.locate(l.holder.id);
    if(p.template!=="human")throw Error("Physical custody requires a human holder");
    return {...l,region:p.region,holderState:p.state};
   }
   const s=this.#sites.get(l.holder.id);
   if(!s)throw Error("Unknown physical custody site");
   world.summary(s.region);
   return {...l,region:s.region};
  });
  if(world.revision!==revision||world.time!==at)throw Error("Custody location projection changed frontier");
  return {...state,lots,at,revision};
 }
 #amount(lots,holder){return lots.find(l=>eq(l.holder,holder))?.amount??0n}
 #shift(lots,holder,delta){
  const n=this.#amount(lots,holder)+delta;if(n<0n)throw Error("Insufficient physical custody");
  const result=lots.filter(l=>!eq(l.holder,holder));if(n)result.push({holder,amount:n});
  return result.sort((a,b)=>cmp(key(a.holder),key(b.holder)));
 }
 #site(id,region,actor){
  const s=this.#sites.get(id);
  if(!s||s.region!==region)throw Error("Storage site not present");
  if(s.access==="restricted"&&!s.actors.includes(actor))throw Error("Actor lacks storage access");
  return s;
 }
 // store/retrieve move actual custody at a site; handoff needs both exact
 // individuals. Retrieval does not imply legal title or adjudicate theft.
 plan(request,region,account){
  plain(request,["action","asset","actor","amount","site","recipient"]);
  const actor=integer(request.actor),amount=integer(request.amount),state=this.#lots(request.asset,account);
  if(!amount)throw Error("Empty custody movement");
  let from,to,actors=[actor],normalized={action:request.action,asset:state.asset,actor,amount};
  if(request.action==="store"||request.action==="retrieve"){
   if(request.recipient!==undefined)throw Error("Unexpected custody recipient");
   const s=this.#site(request.site,region,actor);normalized.site=s.id;
   [from,to]=request.action==="store"?[person(actor),site(s.id)]:[site(s.id),person(actor)];
  }else if(request.action==="handoff"){
   if(request.site!==undefined)throw Error("Unexpected custody site");
   const recipient=integer(request.recipient);if(recipient===actor)throw Error("Custody handoff requires distinct people");
   normalized.recipient=recipient;actors=[actor,recipient].sort(cmp);from=person(actor);to=person(recipient);
  }else throw Error("Unknown custody action");
  const lots=this.#shift(this.#shift(state.lots,from,-amount),to,amount);
  return {request:normalized,actors,from,to,amount,titleOwner:state.titleOwner,prior:state.lastEvent,lots};
 }
 // Only the economic stock bridge changes the quantity of a purchase asset.
 purchaseChange(asset,actor,delta,account){
  const state=this.#lots(asset,account);
  if(asset.kind!=="purchase"||state.titleOwner!==actor||typeof delta!=="bigint"||!delta)throw Error("Invalid portable purchase custody change");
  return {asset:state.asset,prior:state.lastEvent,lots:this.#shift(state.lots,person(actor),delta)};
 }
 apply(plan,event){this.#changed.set(assetKey(plan.request.asset),{lots:plan.lots,event})}
 // Account ownership remains authoritative, so settlement only conveys lots
 // held by the title owner. Non-owner custody is not authorization to sell.
 check({unit,from,to,sender,recipient,amount,credential},account){
  const assets=unit.form==="physical"?[{kind:"account",id:from},{kind:"account",id:to}]:[{kind:"credential",id:credential}];
  const states=assets.map(a=>this.#lots(a,account)),held=this.#amount(states[0].lots,person(sender)),needed=unit.form==="physical"?amount:1n;
  return {assets:states.map(s=>({asset:s.asset,lastEvent:s.lastEvent})),held,needed,available:held>=needed};
 }
 consume(id,actor,amount,account){
  const state=this.#lots({kind:"account",id},account);
  if(state.titleOwner!==actor||amount<=0n)throw Error("Invalid physical consumption custody");
  return {asset:state.asset,prior:state.lastEvent,lots:this.#shift(state.lots,person(actor),-amount)};
 }
 produce(id,actor,amount,account){
  const state=this.#lots({kind:"account",id},account);
  if(state.titleOwner!==actor||typeof amount!=="bigint"||amount<=0n)throw Error("Invalid physical production custody");
  return {asset:state.asset,prior:state.lastEvent,lots:this.#shift(state.lots,person(actor),amount)};
 }
 trade(legs,account){
  const changes=[];
  for(const leg of legs){
   const a=account(leg.from),b=account(leg.to);
   if(!this.#units.has(a.unit))continue;
   const from=this.#lots({kind:"account",id:a.id},account),to=this.#lots({kind:"account",id:b.id},account);
   changes.push({asset:from.asset,lots:this.#shift(from.lots,person(from.titleOwner),-leg.amount)},{asset:to.asset,lots:this.#shift(to.lots,person(to.titleOwner),leg.amount)});
  }return changes;
 }
 documentHandoff(id,from,to,account){const state=this.#lots({kind:"credential",id},account);return {asset:state.asset,lots:this.#shift(this.#shift(state.lots,person(from),-1n),person(to),1n)}}
 applyTrade(changes,event){for(const c of changes)this.#changed.set(assetKey(c.asset),{lots:c.lots,event})}
 get touched(){return this.#changed.size}
}
export {normalizeCustody,AssetCustody};
