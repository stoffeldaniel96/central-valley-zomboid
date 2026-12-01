// H2 macro-first identity ranges; counts are BigInt, end exclusive.

function quantity(v,label="quantity"){if(typeof v==="number"&&!Number.isSafeInteger(v))throw new RangeError(`Unsafe ${label}`);if(typeof v!=="bigint"&&typeof v!=="number"&&!(typeof v==="string"&&/^\d+$/.test(v)))throw new TypeError(`Invalid ${label}`);const n=BigInt(v);if(n<0n)throw new RangeError(`Negative ${label}`);return n}

function name(v,label="name"){if(typeof v!=="string"||!v.trim())throw new TypeError(`Invalid ${label}`);return v}

function normalize(runs){const result=[];for(const r of runs.sort((a,b)=>a.start<b.start?-1:a.start>b.start?1:0)){const last=result.at(-1);if(last&&last.end>r.start)throw new Error("Overlapping citizen ranges");if(last&&last.end===r.start&&last.state===r.state)last.end=r.end;else result.push({...r})}return result}

function take(runs,count,predicate=()=>true){const selected=[],rest=[];let remaining=count;for(const r of runs){if(remaining>0n&&predicate(r)){const len=r.end-r.start,n=remaining<len?remaining:len;selected.push({...r,end:r.start+n});if(n<len)rest.push({...r,start:r.start+n});remaining-=n}else rest.push({...r})}return {selected,rest,remaining}}

function structuredCopy(v){if(Array.isArray(v))return v.map(structuredCopy);if(v&&typeof v==="object")return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,structuredCopy(x)]));return v}

class MacroWorld {
  #id; #root; #nodes=new Map(); #events=[]; #total;
  constructor({id,root="world",count,initialState="living"}){
    this.#id=name(id,"world id");this.#root=name(root,"root");this.#total=quantity(count);name(initialState,"state");this.#nodes.set(root,{id:root,parent:null,children:[],runs:this.#total?[{start:0n,end:this.#total,state:initialState}]:[]});
  }
  get id(){return this.#id}
  get total(){return this.#total}
  #node(id){const r=this.#nodes.get(id);if(!r)throw new Error(`Unknown region: ${id}`);return r}
  *#leaves(node){if(!node.children.length){yield node;return}for(const id of node.children)yield* this.#leaves(this.#node(id))}
  #size(node){let count=0n;for(const leaf of this.#leaves(node))for(const r of leaf.runs)count+=r.end-r.start;return count}
  summary(region=this.#root){const node=this.#node(region),counts=new Map();let total=0n,segments=0,leaves=0;for(const l of this.#leaves(node)){leaves++;for(const r of l.runs){const n=r.end-r.start;total+=n;segments++;counts.set(r.state,(counts.get(r.state)??0n)+n)}}return {id:region,parent:node.parent,children:[...node.children],total,counts:Object.fromEntries(counts),segments,leaves}}
  partition(region,children){const node=this.#node(region);if(node.children.length||!Array.isArray(children)||children.length<2)throw new Error("Partition requires an unsplit leaf and at least two children");let total=0n;const seen=new Set(),defs=children.map(c=>{const id=name(c.id,"region id");if(this.#nodes.has(id)||seen.has(id))throw new Error("Duplicate region");seen.add(id);const count=quantity(c.count);total+=count;return {id,count}});if(total!==this.#size(node))throw new Error("Partition must conserve population");let rest=node.runs;const prepared=[];for(const c of defs){const part=take(rest,c.count);if(part.remaining)throw new Error("Partition underflow");prepared.push({id:c.id,parent:region,children:[],runs:part.selected});rest=part.rest}node.children=prepared.map(c=>c.id);node.runs=[];for(const c of prepared)this.#nodes.set(c.id,c);return this.summary(region)}
  #plan(node,count,predicate){let remaining=count;const plans=[];for(const leaf of this.#leaves(node)){if(!remaining)break;const part=take(leaf.runs,remaining,predicate);if(part.selected.length)plans.push({leaf,...part});remaining=part.remaining}if(remaining)throw new Error("Insufficient matching population");return plans}
  #record(kind,reason,details){const event={id:this.#events.length+1,kind,reason,...details};this.#events.push(event);return structuredCopy(event)}
  transition({region,from,to,count,reason}){name(from,"source state");name(to,"target state");name(reason,"reason");const n=quantity(count);if(!n||from===to)throw new Error("Empty transition");const plans=this.#plan(this.#node(region),n,r=>r.state===from);const effects=[];for(const p of plans){p.leaf.runs=normalize([...p.rest,...p.selected.map(r=>({...r,state:to}))]);effects.push({region:p.leaf.id,ranges:p.selected.map(r=>({...r}))})}return this.#record("transition",reason,{region,from,to,count:n,effects})}
  transfer({from,to,state,count,reason}){name(state,"state");name(reason,"reason");const source=this.#node(from),target=this.#node(to),n=quantity(count);if(!n||source===target||source.children.length||target.children.length)throw new Error("Transfer requires two different leaf regions");const [p]=this.#plan(source,n,r=>r.state===state);const merged=normalize([...target.runs,...p.selected]);source.runs=p.rest;target.runs=merged;return this.#record("transfer",reason,{from,to,state,count:n,ranges:p.selected.map(r=>({...r}))})}
  locate(ordinal){const id=quantity(ordinal,"citizen ordinal");if(id>=this.#total)throw new RangeError("Unknown citizen");for(const l of this.#leaves(this.#node(this.#root)))for(const r of l.runs)if(id>=r.start&&id<r.end)return {world:this.#id,ordinal:id,region:l.id,state:r.state};throw new Error("Citizen conservation failure")}
  *ranges(region=this.#root,state){for(const l of this.#leaves(this.#node(region)))for(const r of l.runs)if(state===undefined||r.state===state)yield {region:l.id,...r}}
  events(after=0){if(!Number.isSafeInteger(after)||after<0)throw new RangeError("Invalid cursor");return this.#events.slice(after).map(structuredCopy)}
}

export { MacroWorld };
