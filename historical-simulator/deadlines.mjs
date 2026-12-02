// Indexed minimum heap: exactly one pending deadline per owning leaf.

function deadlineCompare(a,b){if(a.at!==b.at)return a.at<b.at?-1:1;const n=Math.min(a.order.length,b.order.length);for(let i=0;i<n;i++)if(a.order[i]!==b.order[i])return a.order[i]-b.order[i];return a.order.length-b.order.length}

class DeadlineIndex{
  #heap=[];#positions=new Map();
  get size(){return this.#heap.length}
  peek(){const x=this.#heap[0];return x?{id:x.id,at:x.at}:null}
  #swap(i,j){const a=this.#heap;[a[i],a[j]]=[a[j],a[i]];this.#positions.set(a[i].id,i);this.#positions.set(a[j].id,j)}
  #up(i){while(i){const p=Math.floor((i-1)/2);if(deadlineCompare(this.#heap[p],this.#heap[i])<=0)break;this.#swap(i,p);i=p}return i}
  #down(i){const a=this.#heap;while(i*2+1<a.length){let j=i*2+1;if(j+1<a.length&&deadlineCompare(a[j+1],a[j])<0)j++;if(deadlineCompare(a[i],a[j])<=0)break;this.#swap(i,j);i=j}}
  remove(id){const i=this.#positions.get(id);if(i===undefined)return false;const a=this.#heap,last=a.pop();this.#positions.delete(id);if(i<a.length){a[i]=last;this.#positions.set(last.id,i);this.#down(this.#up(i))}return true}
  set(id,at,order){if(typeof id!=="string"||!id||typeof at!=="bigint"||at<0n||!Array.isArray(order)||order.some(n=>!Number.isSafeInteger(n)||n<0))throw Error("Invalid deadline");const item={id,at,order:[...order]},i=this.#positions.get(id);if(i===undefined){this.#positions.set(id,this.#heap.length);this.#heap.push(item);this.#up(this.#heap.length-1)}else{this.#heap[i]=item;this.#down(this.#up(i))}}
}

export { DeadlineIndex };
