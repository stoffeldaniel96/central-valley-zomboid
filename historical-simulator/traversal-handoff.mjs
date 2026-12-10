// Trusted runtime provider bindings, scoped to the actual scheduler.
// Persistent state remains in the provider's existing checkpoint.
const bindings=new WeakMap();
function registerTraversalProvider(scheduler,id,provider){
  let map=bindings.get(scheduler);
  if(!map){map=new Map();bindings.set(scheduler,map)}
  if(map.has(id))throw Error("Duplicate traversal handoff provider");
  map.set(id,provider);
}
function traversalProvider(scheduler,id){return bindings.get(scheduler)?.get(id)??null}
function traversalOwnership(scheduler,ordinal){
  const out=[];
  for(const [provider,binding] of bindings.get(scheduler)??[]){
    const status=binding.inspect(ordinal);
    if(status)out.push({provider,...status});
  }
  return out;
}
function traversalClaims(scheduler){
  const out=[];
  for(const [provider,binding] of bindings.get(scheduler)??[])
    for(const claim of binding.claims())out.push({provider,...claim});
  return out;
}
export {registerTraversalProvider,traversalProvider,traversalOwnership,traversalClaims};
