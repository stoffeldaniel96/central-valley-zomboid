// Contextual force importance shares the dated observation contract with
// downside risk, but changes only the weight of an evaluated pressure.
// Neither observed deficit nor outcome probability nor hard limits change.
import {normalizeContextualRisk,normalizeRiskContext} from "./contextual-risk.mjs";
const U=1000000n,B=10000n;
function normalizeContextualImportance(raw,forceIds){
 return normalizeContextualRisk(raw,forceIds);
}
function resolveContextualImportance(policy,context,boundary){
 const snapshot=normalizeRiskContext(policy,context,boundary),values=new Map(snapshot.observations.map(o=>[o.id,o.value]));
 const multipliersBps={};
 for(const b of policy.bindings){
  const adjustment=b.terms.reduce((n,t)=>n+values.get(t.input)*BigInt(t.coefficientBps),0n);
  // Keep every force represented; explicit hard limits remain independent.
  const n=B+adjustment/U;
  multipliersBps[b.force]=Number(n<1000n?1000n:n>40000n?40000n:n);
 }
 return {context:snapshot,multipliersBps};
}
export {normalizeContextualImportance,resolveContextualImportance};
