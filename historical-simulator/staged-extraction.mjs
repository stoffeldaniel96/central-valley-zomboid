// A contingent physical advance and later delivery are two distinct acts.
// Formation/contact and joint funded return are actor-local estimates.
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const bps=p=>Number.isSafeInteger(p)&&p>=0&&p<=10000;
const lot=(unit,quantity=1n)=>({unit,quantity});
const unique=xs=>[...new Set(xs)].sort(cmp);
function estimateStagedSupply({rows,actor,counterpart,region,product,raw,at,prior={success:1,failure:1},maxAge=12n,maxSamples=8}){
 if(!Array.isArray(rows)||typeof actor!=="bigint"||typeof counterpart!=="bigint"||actor===counterpart||typeof at!=="bigint"||typeof maxAge!=="bigint"||maxAge<0n||!Number.isSafeInteger(maxSamples)||maxSamples<1||maxSamples>64||![prior.success,prior.failure].every(n=>Number.isSafeInteger(n)&&n>0))throw Error("Invalid staged experience scope");
 const scoped=rows.filter(r=>r.proposer===actor&&r.recipient===counterpart&&r.terms?.region===region&&r.terms.target===product&&r.terms.exchange?.advance.unit===raw&&r.terms.exchange.advance.quantity===1n&&r.terms.exchange.return.unit===product&&r.terms.exchange.return.quantity===1n&&typeof r.updatedAt==="bigint"&&r.updatedAt<=at&&at-r.updatedAt<=maxAge&&["completed","declined","cancelled","missed","expired"].includes(r.status)).sort((a,b)=>cmp(a.updatedAt,b.updatedAt)||cmp(a.lastEvent,b.lastEvent));
 const formation=scoped.slice(-maxSamples),funded=scoped.filter(r=>Number.isSafeInteger(r.advanceEvent)).slice(-maxSamples);
 const estimate=(rs,predicate)=>({probabilityBps:Math.floor(10000*(rs.filter(predicate).length+prior.success)/(rs.length+prior.success+prior.failure)),samples:rs.length,evidence:unique(rs.flatMap(r=>[r.proposalEvent,r.advanceEvent,r.lastEvent].filter(n=>Number.isSafeInteger(n)&&n>0)))});
 return {formation:estimate(formation,r=>Number.isSafeInteger(r.advanceEvent)),delivery:estimate(funded,r=>r.status==="completed")};
}
function projectStagedExtraction({raw,product,horizon,fundDelay,returnDelay,contactBps,formationBps,returnBps,evidence=[]}){
 if(typeof raw!=="string"||!raw||typeof product!=="string"||!product||raw===product||![horizon,fundDelay,returnDelay].every(x=>typeof x==="bigint")||fundDelay<1n||returnDelay<=fundDelay||returnDelay>=horizon||![contactBps,formationBps,returnBps].every(bps)||!Array.isArray(evidence)||evidence.length>64||evidence.some(n=>!Number.isSafeInteger(n)||n<1))throw Error("Invalid staged extraction forecast");
 const anchors=unique(evidence),fundBps=Math.floor(contactBps*formationBps/10000);
 if(!fundBps||!returnBps)return {status:"zero-estimate",uses:[],evidence:anchors,fundBps,returnBps};
 const funding={id:"staged-funding",delay:fundDelay,exclusive:true,costs:[lot(raw)],outcomes:[{probabilityBps:fundBps,effects:{}},...(fundBps<10000?[{probabilityBps:10000-fundBps,effects:{},costs:[]}]:[])],evidence:anchors};
 const delivery={id:"staged-delivery",delay:returnDelay,exclusive:true,costs:[],requires:[[{use:funding.id,outcomes:[0]}]],outcomes:[{probabilityBps:returnBps,effects:{},receive:[lot(product)]},...(returnBps<10000?[{probabilityBps:10000-returnBps,effects:{}}]:[])],evidence:anchors};
 return {status:"estimated",uses:[funding,delivery],evidence:anchors,fundBps,returnBps};
}
export {estimateStagedSupply,projectStagedExtraction};
