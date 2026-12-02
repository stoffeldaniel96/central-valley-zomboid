// H3E: sparse interval ownership index; state/reserve changes do not alter ownership.

function ixPriority(n){let z=BigInt.asUintN(64,n+0x9e3779b97f4a7c15n);z=BigInt.asUintN(64,(z^(z>>30n))*0xbf58476d1ce4e5b9n);z=BigInt.asUintN(64,(z^(z>>27n))*0x94d049bb133111ebn);return z^(z>>31n)}

function ownerNode(start,end,region){return {start,end,region,priority:ixPriority(start),left:null,right:null}}

function ownerMerge(a,b){if(!a)return b;if(!b)return a;if(a.priority<=b.priority){a.right=ownerMerge(a.right,b);return a}b.left=ownerMerge(a,b.left);return b}

function ownerSplit(root,key){if(!root)return [null,null];if(root.start<key){const [a,b]=ownerSplit(root.right,key);root.right=a;return [root,b]}const [a,b]=ownerSplit(root.left,key);root.left=b;return [a,root]}

function ownerFirst(n){if(!n)return null;while(n.left)n=n.left;return n}

function ownerLast(n){if(!n)return null;while(n.right)n=n.right;return n}

function ownerRemoveFirst(n){if(!n.left)return n.right;n.left=ownerRemoveFirst(n.left);return n}

function ownerRemoveLast(n){if(!n.right)return n.left;n.right=ownerRemoveLast(n.right);return n}

class OwnershipIndex {
  #root=null;
  lookup(id){let n=this.#root;while(n){if(id<n.start)n=n.left;else if(id>=n.end)n=n.right;else return n.region}return null}
  #cut(key){
    const [a,b]=ownerSplit(this.#root,key),last=ownerLast(a);
    if(last&&last.end>key){
      const end=last.end,region=last.region;last.end=key;
      return [a,ownerMerge(ownerNode(key,end,region),b)];
    }
    return [a,b];
  }
  assign(start,end,region){
    if(typeof start!=="bigint"||typeof end!=="bigint"||start<0n||end<=start||typeof region!=="string"||!region)throw Error("Invalid ownership interval");
    const [left,remaining]=this.#cut(start);this.#root=remaining;
    const [,right]=this.#cut(end);
    let a=left,b=right;
    const previous=ownerLast(a),next=ownerFirst(b);
    if(previous&&previous.end===start&&previous.region===region){start=previous.start;a=ownerRemoveLast(a)}
    if(next&&next.start===end&&next.region===region){end=next.end;b=ownerRemoveFirst(b)}
    this.#root=ownerMerge(ownerMerge(a,ownerNode(start,end,region)),b);
  }
  *ranges(){const stack=[];let n=this.#root;while(n||stack.length){while(n){stack.push(n);n=n.left}n=stack.pop();yield {start:n.start,end:n.end,region:n.region};n=n.right}}
}

function findOwnedRun(runs,id){let lo=0,hi=runs.length-1;while(lo<=hi){const mid=Math.floor((lo+hi)/2),r=runs[mid];if(id<r.start)hi=mid-1;else if(id>=r.end)lo=mid+1;else return r}return null}

export { OwnershipIndex, findOwnedRun };
