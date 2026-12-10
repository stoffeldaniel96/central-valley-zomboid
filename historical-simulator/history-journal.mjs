import { encodeCheckpoint, decodeCheckpoint } from "./checkpoint-codec.mjs";

// Ordered append-only journal. Explicit maintenance seals full pages;
// append never encodes or performs host I/O. Only the owner may mutate.
class HistoryJournal {
  #rows; #cacheLimit; #pages=[]; #length=0; #sealed=0; #cache=new Map(); #cacheUnits=0; #cacheUnitLimit=Infinity;
  #encodedUnits=0; #decodes=0; #hits=0; #external=0; #externalReads=0; #prefetches=0; #transfers=new WeakMap();
  constructor({pageRows=256,cachePages=2}={}){
    if(!Number.isSafeInteger(pageRows)||pageRows<1||pageRows>100000||
       !Number.isSafeInteger(cachePages)||cachePages<0||cachePages>100000)throw Error("Invalid history journal options");
    this.#rows=pageRows;this.#cacheLimit=cachePages;
  }
  get length(){return this.#length}
  get canCompact(){return this.#sealed<Math.floor(this.#length/this.#rows)}
  get canArchive(){return this.#external<Math.floor(this.#length/this.#rows)}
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
  // Only trusted capture/host adapters supply immutable references.
  // Full external pages are subsequently decoded and semantically
  // checked by the same MacroWorld validator as legacy arrays.
  static fromSource({count,read,reference},options){
    if(!Number.isSafeInteger(count)||count<0||typeof read!=="function")throw Error("Invalid history journal source");
    const journal=new HistoryJournal(options);
    for(let start=0;start<count;){
      const n=Math.min(journal.#rows,count-start);
      const external=n===journal.#rows&&reference?reference(start,n):null;
      if(external){
        if(!external.store||typeof external.store.get!=="function")throw Error("Invalid external history reference");
        // External references must form a prefix; otherwise append
        // and maintenance cannot maintain their contiguous cursors.
        if(journal.#external!==journal.#pages.length)throw Error("Noncontiguous external history prefix");
        journal.#pages.push({store:external.store,reference:external.reference});
        journal.#external++;journal.#sealed++;journal.#length+=n;
      }else{
        const rows=read(start,n);
        if(!Array.isArray(rows)||rows.length!==n)throw Error("Incomplete history journal source");
        for(const row of rows)journal.append(row);
      }
      start+=n;
    }
    return journal;
  }
  externalReference(start,count){
    if(count!==this.#rows||start%this.#rows!==0||start<0||start+count>this.#external*this.#rows)return null;
    const page=this.#pages[start/this.#rows];
    return {store:page.store,reference:page.reference};
  }
  #page(index){
    const page=this.#pages[index];
    if(Array.isArray(page))return page;
    const external=page!==null&&typeof page==="object"&&page.store;
    if(typeof page!=="string"&&!external)throw Error("Missing authoritative history page "+index);
    if(this.#cache.has(index)){
      const entry=this.#cache.get(index);this.#cache.delete(index);this.#cache.set(index,entry);this.#hits++;return entry.rows;
    }
    const encoded=external?page.store.get(page.reference):page;
    if(external)this.#externalReads++;
    if(typeof encoded!=="string")throw Error("Invalid external history page "+index);
    return this.#decodePage(index,encoded);
  }
  #decodePage(index,encoded){
    const rows=decodeCheckpoint(encoded);
    if(!Array.isArray(rows)||rows.length!==this.#rows)throw Error("Invalid authoritative history page "+index);
    this.#decodes++;
    if(this.#cacheLimit&&encoded.length<=this.#cacheUnitLimit){
      this.#removeCache(index);
      this.#cache.set(index,{rows,codeUnits:encoded.length});this.#cacheUnits+=encoded.length;
      this.#trimCache();
    }
    return rows;
  }
  #removeCache(index){
    const entry=this.#cache.get(index);
    if(entry){this.#cacheUnits-=entry.codeUnits;this.#cache.delete(index)}
  }
  #trimCache(){
    while(this.#cache.size>this.#cacheLimit||this.#cacheUnits>this.#cacheUnitLimit)this.#removeCache(this.#cache.keys().next().value);
  }
  cacheResidency(){
    return {pages:this.#cache.size,maxPages:this.#cacheLimit,encodedCodeUnits:this.#cacheUnits,
      maxEncodedCodeUnits:Number.isFinite(this.#cacheUnitLimit)?this.#cacheUnitLimit:null};
  }
  configureCache({cachePages=this.#cacheLimit,cacheCodeUnits=this.#cacheUnitLimit}={}){
    if(!Number.isSafeInteger(cachePages)||cachePages<0||cachePages>100000||
       cacheCodeUnits!==Infinity&&(!Number.isSafeInteger(cacheCodeUnits)||cacheCodeUnits<0))throw Error("Invalid history cache policy");
    this.#cacheLimit=cachePages;this.#cacheUnitLimit=cacheCodeUnits;this.#trimCache();
    return this.cacheResidency();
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
    const index=this.#sealed,encoded=this.#encode(index);
    this.#pages[index]=encoded;this.#encodedUnits+=encoded.length;this.#sealed++;return true;
  }
  #encode(index){
    const rows=this.#pages[index],encoded=encodeCheckpoint(rows),decoded=decodeCheckpoint(encoded);
    if(!sameValue(rows,decoded))throw Error("History page cannot be losslessly compacted: "+index);
    return encoded;
  }
  // A trusted synchronous host store must publish immutable content
  // before returning its opaque reference, and verify every read.
  // Read-back before replacement protects the live journal on failure.
  // Only full pages are externalized, in prefix order. A failed page
  // stays resident; earlier successful pages are not rolled back.
  archiveOne(store){
    if(!store||typeof store.put!=="function"||typeof store.get!=="function")throw Error("Invalid history page store");
    if(!this.canArchive)return false;
    const index=this.#external,sealed=index<this.#sealed;
    const encoded=sealed?this.#pages[index]:this.#encode(index);
    const reference=store.put(encoded);
    if(store.get(reference)!==encoded)throw Error("External history page read-back mismatch: "+index);
    this.#pages[index]={store,reference};this.#removeCache(index);
    if(sealed)this.#encodedUnits-=encoded.length;
    else this.#sealed++;
    this.#external++;return true;
  }
  // Capture a full immutable page without changing residency or performing I/O.
  prepareArchive(){
    if(!this.canArchive)return null;
    const index=this.#external,source=this.#pages[index];
    const encoded=typeof source==="string"?source:this.#encode(index),token=Object.freeze({});
    this.#transfers.set(token,{kind:"archive",index,source,encoded});
    return {token,index,encoded};
  }
  finishArchive(token,{store,reference,verifiedEncoded}){
    const t=this.#transfers.get(token);
    if(t?.kind!=="archive")throw Error("Invalid archive transfer token");
    if(!store||typeof store.get!=="function"||verifiedEncoded!==t.encoded)throw Error("Archive transfer verification mismatch");
    this.#transfers.delete(token);
    const {index,source,encoded}=t;
    if(index!==this.#external||this.#pages[index]!==source)return {status:"stale",archived:false};
    const sealed=index<this.#sealed;
    this.#pages[index]={store,reference};this.#removeCache(index);
    if(sealed)this.#encodedUnits-=encoded.length;else this.#sealed++;
    this.#external++;
    return {status:"archived",archived:true};
  }
  preparePrefetch(index){
    const info=this.pageInfo(index);
    if(!info||info.kind!=="external"||info.cached||!info.cacheEnabled)return null;
    const source=this.#pages[index],token=Object.freeze({});
    this.#transfers.set(token,{kind:"prefetch",index,source});
    return {token,index,store:source.store,reference:source.reference,externalBytes:info.externalBytes};
  }
  finishPrefetch(token,encoded){
    const t=this.#transfers.get(token);
    if(t?.kind!=="prefetch")throw Error("Invalid prefetch transfer token");
    const {index,source}=t;
    if(this.#pages[index]!==source){this.#transfers.delete(token);return {status:"stale",loaded:false}}
    if(this.#cache.has(index)){this.#transfers.delete(token);return {status:"resident",loaded:false}}
    if(typeof encoded!=="string")throw Error("Invalid external history page "+index);
    this.#decodePage(index,encoded);this.#transfers.delete(token);
    if(!this.#cache.has(index))return {status:"cache-budget",loaded:false};
    this.#prefetches++;return {status:"loaded",loaded:true};
  }
  discardTransfer(token){return this.#transfers.delete(token)}
  // Metadata only. Opaque stores need not expose encoded byte length.
  pageInfo(index){
    if(!Number.isSafeInteger(index)||index<0)throw RangeError("Invalid history page index");
    if(index>=this.#pages.length)return null;
    const p=this.#pages[index],kind=Array.isArray(p)?"expanded":typeof p==="string"?"encoded":"external";
    const size=kind==="external"?p.reference?.bytes:null;
    return {index,start:index*this.#rows,rows:Math.min(this.#rows,this.#length-index*this.#rows),
      kind,cached:this.#cache.has(index),cacheLimit:this.#cacheLimit,
      cacheEnabled:this.#cacheLimit>0&&this.#cacheUnitLimit>0,
      encodedCodeUnits:kind==="encoded"?p.length:null,
      externalBytes:Number.isSafeInteger(size)&&size>=0?size:null};
  }
  prefetch(index){
    const info=this.pageInfo(index);
    if(info===null)return {status:"missing",loaded:false};
    if(info.kind==="expanded"||info.cached)return {status:"resident",loaded:false};
    if(!info.cacheEnabled)return {status:"cache-disabled",loaded:false};
    if(info.encodedCodeUnits!==null&&info.encodedCodeUnits>this.#cacheUnitLimit)return {status:"cache-budget",loaded:false};
    this.#page(index);
    if(!this.#cache.has(index))return {status:"cache-budget",loaded:false};
    this.#prefetches++;return {status:"loaded",loaded:true};
  }
  clearCache(){this.#cache.clear();this.#cacheUnits=0}
  prefetchStats(){return {prefetches:this.#prefetches}}
  stats(){
    return {rows:this.#length,pageRows:this.#rows,pages:this.#pages.length,
      encodedPages:this.#sealed,expandedPages:this.#pages.length-this.#sealed,
      residentEncodedPages:this.#sealed-this.#external,externalPages:this.#external,
      archivablePages:Math.floor(this.#length/this.#rows)-this.#external,externalReads:this.#externalReads,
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
