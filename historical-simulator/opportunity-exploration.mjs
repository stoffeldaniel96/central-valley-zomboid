// Optional information-value weighting. Evidence age and count are supplied
// by an explicit observation adapter, not read from hidden world state.
const integer=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid exploration policy or evidence")};
function normalizeExploration(raw){
 plain(raw,["version","maxBonusBps","staleTicks"]);
 if(raw.version!==1||!integer(raw.maxBonusBps,0,10000)||typeof raw.staleTicks!=="bigint"||raw.staleTicks<=0n)throw Error("Invalid exploration policy");
 return {version:1,maxBonusBps:raw.maxBonusBps,staleTicks:raw.staleTicks};
}
function explorationWeight(policy,evidence,at){
 const p=normalizeExploration(policy);
 plain(evidence,["samples","latestAt"]);
 if(typeof at!=="bigint"||at<0n||!integer(evidence.samples,0,1024)||!(evidence.latestAt===null||typeof evidence.latestAt==="bigint"&&evidence.latestAt>=0n&&evidence.latestAt<=at)||evidence.samples>0&&evidence.latestAt===null)throw Error("Invalid exploration evidence");
 const scarcityBps=Math.floor(10000/(1+evidence.samples)),age=evidence.latestAt===null?p.staleTicks:at-evidence.latestAt;
 const staleBps=Number((age>=p.staleTicks?p.staleTicks:age)*10000n/p.staleTicks);
 const uncertaintyBps=Math.max(scarcityBps,staleBps),bonusBps=Math.floor(p.maxBonusBps*uncertaintyBps/10000);
 return {samples:evidence.samples,latestAt:evidence.latestAt,scarcityBps,staleBps,uncertaintyBps,bonusBps,multiplier:1+bonusBps/10000};
}
export {normalizeExploration,explorationWeight};
