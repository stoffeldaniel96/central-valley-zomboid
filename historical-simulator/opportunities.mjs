import { selector, matches } from "./forces.mjs";

// H2.3: read-only opportunity evaluation and explicit synchronous commit.

function oppCount(v,min=0n){if(typeof v==="number"&&!Number.isSafeInteger(v))throw new Error("Unsafe quantity");if(typeof v!=="bigint"&&typeof v!=="number"&&!(typeof v==="string"&&/^\d+$/.test(v)))throw new Error("Invalid quantity");const n=BigInt(v);if(n<min)throw new Error("Invalid quantity");return n}

function oppName(v){if(typeof v!=="string"||!v.trim())throw new Error("Invalid name");return v}

function oppCopy(v){if(Array.isArray(v))return v.map(oppCopy);if(v&&typeof v==="object")return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,oppCopy(x)]));return v}

function oppNames(v=[]){if(!Array.isArray(v))throw new Error("Invalid names");return [...new Set(v.map(oppName))]}

function oppMin(a,b){return a<b?a:b}

function oppPolicy(policy={}){
  const weights=policy.channelWeights??null,limits=policy.maxPressure??{};
  if(weights!==null&&(!weights||typeof weights!=="object"||Array.isArray(weights)))throw new Error("Invalid channel weights");
  if(!limits||typeof limits!=="object"||Array.isArray(limits))throw new Error("Invalid pressure limits");
  for(const v of Object.values(weights??{}))if(typeof v!=="number"||!Number.isFinite(v)||v<=0)throw new Error("Invalid channel weight");
  for(const v of Object.values(limits))if(typeof v!=="number"||!Number.isFinite(v)||v<0||v>1)throw new Error("Invalid pressure limit");
  return {weights:weights===null?null:{...weights},limits:{...limits}};
}

// Shared by immediate opportunities and projected multi-stage intentions.
// A projection can justify an intention; it cannot authorize world effects.
function scoreForceComparison(comparison,p){
 const reasons=[];
  if(!comparison.complete)reasons.push("unknown force comparison");
  for(const [id,limit] of Object.entries(p.limits)){
    const f=comparison.forces.find(f=>f.forceId===id);
    if(!f||f.after.status!=="known"||f.after.pressure>limit)reasons.push("pressure constraint: "+id);
  }
  let score=0;
  for(const [channel,delta] of Object.entries(comparison.channelScores)){
    if(p.weights===null){if(delta< -1e-12)reasons.push("unapproved tradeoff: "+channel);score+=delta}
    else if(Math.abs(delta)>1e-12){if(!Object.hasOwn(p.weights,channel))reasons.push("missing channel weight: "+channel);else score+=delta*p.weights[channel]}
  }
  if(!Number.isFinite(score)||score<=1e-12)reasons.push("no demonstrated improvement");

 return {score,reasons};
}
class OpportunityRegistry {
  #defs=new Map();
  register(def){
    const id=oppName(def.id);
    if(this.#defs.has(id))throw new Error("Duplicate opportunity");
    const select=selector(def.selector),tags=oppNames(def.tags),facts=oppNames(def.facts);
    if(!facts.length)throw new Error("Explicit feasibility facts required");
    if(!def.effect||!["transition","transfer","activity"].includes(def.effect.kind))throw new Error("Invalid effect");
    const effect=def.effect.kind==="transition"?{kind:"transition",to:oppName(def.effect.to)}:{kind:def.effect.kind};
    if(def.effect.restore!==undefined){if(effect.kind!=="activity")throw new Error("Restore requires activity");effect.restore={requirement:oppName(def.effect.restore.requirement),amount:oppCount(def.effect.restore.amount,1n)};}
    if(def.costs!==undefined&&!Array.isArray(def.costs))throw new Error("Invalid costs");
    const costs=(def.costs??[]).map(c=>{
      const where=c.where??"source";if(!["source","destination"].includes(where)||(where==="destination"&&effect.kind!=="transfer"))throw new Error("Invalid cost location");
      return {id:oppName(c.id),unit:oppName(c.unit),where,perEntity:oppCount(c.perEntity,1n)};
    });
    if(effect.kind==="activity"&&!costs.length)throw new Error("Activity needs committed resource effects");
    const d={id,selector:select,tags,facts,effect,costs};
    this.#defs.set(id,d);return oppCopy(d);
  }
  definitions(){return [...this.#defs.values()].map(oppCopy)}
  get(id){const d=this.#defs.get(id);if(!d)throw new Error("Unknown opportunity: "+id);return oppCopy(d)}
}

class OpportunityResolver {
  #world; #forces; #registry;
  constructor({world,forces,registry}){this.#world=world;this.#forces=forces;this.#registry=registry}
  preview({region,template,state,maxCount,offers,provider,policy={},reserveSignature}){
    if(typeof provider!=="function"||!Array.isArray(offers))throw new Error("Offers and context provider required");
    const w=this.#world,revision=w.revision,p=oppPolicy(policy),t=w.templates().find(t=>t.id===template),s=w.summary(region);
    if(!t||s.children.length)throw new Error("Unknown template or nonleaf container");
    const available=s.byTemplate[template]?.counts[state]??0n,maximum=oppMin(available,oppCount(maxCount,1n));
    const candidates=[];
    for(const offer of offers){
      const d=this.#registry.get(offer.id),effect=oppCopy(d.effect);
      const candidate={id:d.id,effect,status:"blocked",reasons:[],count:maximum,costs:[]};
      const block=reason=>candidate.reasons.push(reason);
      if(!maximum)block("no eligible population");
      if(effect.kind==="transfer"){
        effect.to=oppName(offer.destination);
        if(effect.to===region||w.summary(effect.to).children.length)block("invalid destination");
      }
      if(effect.kind==="transition"&&!w.canTransition(template,state,effect.to,"opportunity"))block("invalid state transition");
      const combined=new Map();
      for(const c of d.costs){
        const location=c.where==="source"?region:effect.to,key=JSON.stringify([location,c.id]);
        if(combined.has(key)&&combined.get(key).unit!==c.unit)throw new Error("Conflicting resource units");
        if(!combined.has(key))combined.set(key,{region:location,id:c.id,unit:c.unit,perEntity:0n});
        combined.get(key).perEntity+=c.perEntity;
      }
      for(const c of combined.values()){
        const stock=w.resource(c.region,c.id);
        if(!stock||stock.unit!==c.unit){block("unknown or incompatible resource: "+c.id);continue}
        candidate.count=oppMin(candidate.count,stock.amount/c.perEntity);
      }
      if(!candidate.count&&maximum)block("insufficient resources");
      let batch=null;
      if(!candidate.reasons.length){
        try{batch=w.opportunityBatch({region,template,state,maxCount:candidate.count,effect,reserveSignature});candidate.count=batch.count;if(!candidate.count)block("no compatible reserve cohort");}
        catch(e){block("invalid lifecycle opportunity: "+e.message)}
      }
      candidate.costs=[...combined.values()].map(c=>({region:c.region,id:c.id,unit:c.unit,amount:c.perEntity*candidate.count}));
      if(effect.restore&&!candidate.reasons.length){const req=t.lifecycle?.requirements.find(q=>q.id===effect.restore.requirement&&q.states.includes(state));const stock=req?.resource;const paid=stock&&combined.get(JSON.stringify([region,stock.id]));if(!paid||paid.unit!==stock.unit||paid.perEntity!==effect.restore.amount*stock.perReserve)block("invalid reserve conversion");}
      if(!candidate.reasons.length){
        const input={region,template,state,tags:[...t.tags],count:candidate.count,reserves:oppCopy(batch.reserves),opportunity:oppCopy(d),effect:oppCopy(effect),costs:oppCopy(candidate.costs)};
        const context=provider(input)??{};
        const subject={template,state,tags:[...new Set([...t.tags,...oppNames(context.tags)])]};
        if(!matches(d.selector,subject))block("selector mismatch");
        const facts={};
        for(const fact of d.facts){
          const value=Object.hasOwn(context.facts??{},fact)?context.facts[fact]:undefined;
          Object.defineProperty(facts,fact,{value:value===true?true:value===false?false:null,enumerable:true});
          if(value!==true)block((value===false?"failed fact: ":"unknown fact: ")+fact);
        }
        const comparison=this.#forces.compare(subject,{...(context.current??{}),...batch.current},{...(context.after??{}),...batch.after});
        const {score,reasons}=scoreForceComparison(comparison,p);
        for(const reason of reasons)block(reason);
        candidate.reserveSignature=oppCopy(batch.reserves);candidate.score=score;candidate.evidence={facts,comparison,policy:oppCopy(p),reference:typeof context.evidence==="string"?context.evidence:null};
        candidate.causes=oppCopy(context.causes??[]);
      }
      if(!candidate.reasons.length)candidate.status="eligible";
      candidates.push(candidate);
    }
    if(w.revision!==revision)throw new Error("Context provider mutated world during evaluation");
    const ranked=candidates.filter(c=>c.status==="eligible").sort((a,b)=>b.score-a.score||(a.id<b.id?-1:a.id>b.id?1:0)||(String(a.effect.to??"")<String(b.effect.to??"")?-1:String(a.effect.to??"")>String(b.effect.to??"")?1:0));
    return {revision,region,template,state,candidates,selected:ranked.length?oppCopy(ranked[0]):null};
  }
  resolve(request){
    const preview=this.preview(request),c=preview.selected;
    if(!c)return {preview,event:null};
    const event=this.#world.commitOpportunity({expectedRevision:preview.revision,region:preview.region,template:preview.template,state:preview.state,count:c.count,effect:c.effect,reserveSignature:c.reserveSignature,costs:c.costs,opportunityId:c.id,reason:"Resolved opportunity: "+c.id,evidence:c.evidence,causes:c.causes});
    return {preview,event};
  }
}

function registerReferenceOpportunities(registry=new OpportunityRegistry()){
  registry.register({id:"water.consume",tags:["resource","biological"],selector:{all:["requires:water","phase:metabolic","can:consume-water"]},facts:["waterAccessible"],effect:{kind:"activity"},costs:[{id:"water",unit:"quantum",perEntity:1n}]});
  registry.register({id:"movement.relocate",tags:["movement"],selector:{all:["can:move"]},facts:["routeAvailable","destinationAccessible"],effect:{kind:"transfer"}});
  return registry;
}

export { OpportunityRegistry, OpportunityResolver, registerReferenceOpportunities, oppPolicy as normalizeForceTradeoff, scoreForceComparison };
