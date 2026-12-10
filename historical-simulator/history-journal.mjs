import { encodeCheckpoint, decodeCheckpoint } from "./checkpoint-codec.mjs";

// Ordered append-only journal. Explicit maintenance seals full pages;
// append never encodes or performs host I/O. Only the owner may mutate.
class HistoryJournal {
  #rows; #cacheLimit; #pages=[]; #length=0; #sealed=0; #cache=new Map();
  #encodedUnits=0; #decodes=0; #hits=0;
  constructor({pageRows=256,cachePages=2}={}){
    if(!Number.isSafeInteger(pageRows)||pageRows<1||pageRows>100000||
       !Number.isSafeInteger(cachePages)||cachePages<0||cachePages>100000)throw Error("Invalid history journal options");
    this.#rows=pageRows;this.#cacheLimit=cachePages;
  }
  get length(){return this.#length}
  get canCompact(){return this.#sealed<Math.floor(this.#length/this.#rows)}
  append(row){
    if(this.#length===Number.MAX_SAFE_INTEGER)throw Error("History journal exhausted");
    if(this.#length%this.#rows===0)this.#pages.push([]);
    this.#pages[this.#pages.length-1].push(row);this.#length++;
  }
  static from(rows,options){
    if(!Array.isArray(rows))throw Error("Invalid history journal");
    const journal=new HistoryJournal(options);
    for(const row of rows)journal.append(row);
    return journal;
  }
  #page(index){
    const page=this.#pages[index];
    if(Array.isArray(page))return page;
    if(typeof page!=="string")throw Error("Missing authoritative history page "+index);
    if(this.#cache.has(index)){
      const rows=this.#cache.get(index);this.#cache.delete(index);this.#cache.set(index,rows);this.#hits++;return rows;
    }
    const rows=decodeCheckpoint(page);
    if(!Array.isArray(rows)||rows.length!==this.#rows)throw Error("Invalid authoritative history page "+index);
    this.#decodes++;
    if(this.#cacheLimit){
      this.#cache.set(index,rows);
      if(this.#cache.size>this.#cacheLimit)this.#cache.delete(this.#cache.keys().next().value);
    }
    return rows;
  }
  get(index){
    if(!Number.isSafeInteger(index)||index<0||index>=this.#length)throw RangeError("Invalid history row index");
    return this.#page(Math.floor(index/this.#rows))[index%this.#rows];
  }
  *range(start=0,end=this.#length){
    if(!Number.isSafeInteger(start)||start<0||!Number.isSafeInteger(end)||end<0)throw RangeError("Invalid history range");
    const stop=Math.min(end,this.#length);
    for(let i=start;i<stop;){
      const pageIndex=Math.floor(i/this.#rows),rows=this.#page(pageIndex);
      const last=Math.min(stop,(pageIndex+1)*this.#rows);
      for(;i<last;i++)yield rows[i%this.#rows];
    }
  }
  [Symbol.iterator](){return this.range()}
  toArray(){return Array.from(this)}
  // Existing codec normalizes some JS values (e.g. -0); reject a
  // non-roundtrippable live page rather than changing its facts.
  compactOne(){
    if(!this.canCompact)return false;
    const index=this.#sealed,rows=this.#pages[index];
    const encoded=encodeCheckpoint(rows),decoded=decodeCheckpoint(encoded);
    if(!sameValue(rows,decoded))throw Error("History page cannot be losslessly compacted: "+index);
    this.#pages[index]=encoded;this.#encodedUnits+=encoded.length;this.#sealed++;return true;
  }
  clearCache(){this.#cache.clear()}
  stats(){
    return {rows:this.#length,pageRows:this.#rows,pages:this.#pages.length,
      encodedPages:this.#sealed,expandedPages:this.#pages.length-this.#sealed,
      compactablePages:Math.floor(this.#length/this.#rows)-this.#sealed,
      encodedCodeUnits:this.#encodedUnits,cachePages:this.#cache.size,cacheLimit:this.#cacheLimit,
      decodedPages:this.#decodes,cacheHits:this.#hits};
  }
}
function sameValue(a,b){
  if(Object.is(a,b))return true;
  if(!a||!b||typeof a!=="object"||typeof b!=="object"||Array.isArray(a)!==Array.isArray(b))return false;
  if(Array.isArray(a)&&a.length!==b.length)return false;
  const ak=Object.keys(a),bk=Object.keys(b);
  return ak.length===bk.length&&ak.every((k,i)=>k===bk[i]&&sameValue(a[k],b[k]));
}
export { HistoryJournal };
