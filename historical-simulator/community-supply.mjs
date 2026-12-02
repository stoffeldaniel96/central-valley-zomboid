import { stratifiedRanges } from "./selection.mjs";
const size=rs=>rs.reduce((n,r)=>n+r.end-r.start,0n),min=(...xs)=>xs.reduce((a,b)=>a<b?a:b);
const q=BigInt;
const healthy=["susceptible","resistant"];
// A reusable periodic resource conversion provider. It uses declared
// stocks, local labor and explicit external replenishment boundaries.
// It never restores spent stocks by fiat or fabricates workers.
class CommunitySupply{
  #world;#labor;#sites=new Map();#installed=false;
  constructor({world,labor}){this.#world=world;this.#labor=labor}
  add({region,group,template="human",states=healthy,raw="raw-material",rawCap,renewal=0,recipes=[],period=1}){
    if(this.#installed||this.#sites.has(region)||!Array.isArray(states)||!states.length||!Array.isArray(recipes)||!recipes.length)throw Error("Invalid community supply site");
    const w=this.#world;
    if(w.summary(region).children.length||!w.resource(region,raw)||w.resource(region,raw).unit!=="q")throw Error("Invalid raw material stock");
    w.groupMembers(group);
    const integer=(v,positive=false)=>{if(!Number.isSafeInteger(v)||v<(positive?1:0))throw Error("Invalid supply quantity");return q(v)};
    const cap=integer(rawCap),rate=integer(renewal),p=integer(period,true);
    if(w.resource(region,raw).amount>cap)throw Error("Initial raw stock exceeds cap");
    const seen=new Set(),rs=recipes.map(r=>{
      if(typeof r.id!=="string"||r.id===raw||seen.has(r.id)||!w.resource(region,r.id)||w.resource(region,r.id).unit!=="q")throw Error("Invalid supply recipe");
      seen.add(r.id);
      return {id:r.id,target:integer(r.target),cost:integer(r.cost??1,true),output:integer(r.output??1,true),limit:integer(r.limit??1)};
    });
    this.#sites.set(region,{region,group,template,states:[...states],raw,cap,rate,p,recipes:rs});
  }
  install(scheduler,{resume=false,id="community.supply"}={}){
    if(this.#installed||scheduler.world!==this.#world)throw Error("Invalid supply installation");
    this.#installed=true;
    const w=this.#world,labor=this.#labor,stock=(r,s)=>w.resource(r,s).amount,line=(region,id,amount)=>({region,id,unit:"q",amount});
    scheduler.register({id,execute:({activation,time,schedule})=>{
      const site=this.#sites.get(activation.payload);if(!site)throw Error("Unknown supply site");
      const {region,group,template,states,raw,cap,rate,p,recipes}=site;
      const incoming=min(rate,cap>stock(region,raw)?cap-stock(region,raw):0n);
      if(incoming)w.commitResourceFlow({expectedRevision:w.revision,flowId:id+".renew."+region,kind:"production",boundary:"Declared local renewable raw material yield",outputs:[line(region,raw,incoming)],reason:"Resolved bounded local material renewal",evidence:{capacity:cap,rate}});
      for(const recipe of recipes){
        const available=labor.available(w.groupRanges(group,{region,template}).filter(r=>states.includes(r.state)));
        const headroom=recipe.target>stock(region,recipe.id)?recipe.target-stock(region,recipe.id):0n;
        const n=min(recipe.limit,size(available),stock(region,raw)/recipe.cost,headroom/recipe.output);
        if(!n)continue;
        const chosen=stratifiedRanges(available,n,{seed:region+recipe.id+time}),workers=w.identityRanges({ranges:chosen,template});
        const a=workers[0],support=workers.map((r,i)=>i===0?{...r,start:r.start+1n}:r).filter(r=>r.start<r.end);
        const e=w.commitResourceFlow({expectedRevision:w.revision,flowId:id+".make."+region+"."+recipe.id,kind:"production",inputs:[line(region,raw,n*recipe.cost)],outputs:[line(region,recipe.id,n*recipe.output)],workers:{region,template,state:a.state,count:1n,ranges:[{start:a.start,end:a.start+1n}],group},supportingWorkers:support.length?[{region,template,group,states,ranges:support}]:[],reason:"Resolved local material conversion",evidence:{batches:n,rawPerBatch:recipe.cost,outputPerBatch:recipe.output,target:recipe.target}});
        labor.claim({id:"work:"+e.id,ranges:chosen,end:time+1n});
      }
      schedule(id,{key:region,at:time+p,priority:-1310,payload:region});
    }});
    if(!resume)for(const site of this.#sites.values())scheduler.schedule(id,{key:site.region,at:1n,priority:-1310,payload:site.region});
  }
}
export { CommunitySupply };
