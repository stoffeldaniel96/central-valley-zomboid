// Illustrative reference operators, not calibrated psychology or inferred intent.
const U=1000000n;
const dimensions=["openness","conscientiousness","extraversion","agreeableness","neuroticism"];
const ratio=(x,min=0n)=>{if(typeof x!=="bigint"||x<min||x>U)throw Error("Invalid interpersonal ratio");return x};
const clamp=(x,min=0n)=>x<min?min:x>U?U:x;
function validateDisposition(p){
 if(!p||Object.keys(p).length!==dimensions.length||dimensions.some(k=>!Object.hasOwn(p,k)))throw Error("Invalid interpersonal disposition");
 return Object.fromEntries(dimensions.map(k=>[k,ratio(p[k])]));
}
function referenceInterpersonalPolicy(){
 return {version:1,id:"reference.interpersonal.v1",threshold:"10000",motivation:{version:1,id:"reference.interpersonal-motivation",forces:[{id:"affiliation",channel:"affiliation",metric:"affiliation",unit:"ratio",upper:0,scale:1},{id:"protection",channel:"protection",metric:"protection",unit:"ratio",upper:0,scale:1}],activation:[{force:"affiliation",above:0},{force:"protection",above:0}],tradeoff:{channelWeights:{affiliation:1,protection:1}}},limits:{horizonTicks:1,discountTicks:1,maxDepth:1,maxNodes:8}};
}
function interpersonalOpening(trust){
 ratio(trust,-U);const {motivation,limits,threshold}=referenceInterpersonalPolicy(),t=BigInt(threshold);
 // The projected relief is a forecast of the actor's own pressure, never
 // a prediction that the peer will accept or that trust will increase.
 const quantities={trustOffset:trust+U,affiliation:trust>t?trust-t:0n,protection:trust< -t?-trust-t:0n};
 const choices=[{id:"offer-support",costs:{}},{id:"set-boundary",costs:{}}];
 const graph={initial:quantities,metrics:{affiliation:{quantity:"affiliation",unit:"ratio",scale:U},protection:{quantity:"protection",unit:"ratio",scale:U}},roots:{"offer-support":"offer-support","set-boundary":"set-boundary"},actions:[{id:"offer-support",ticks:1,requires:[],minimum:{},delta:{affiliation:-quantities.affiliation}},{id:"set-boundary",ticks:1,requires:[],minimum:{},delta:{protection:-quantities.protection}}]};
 return {quantities,resources:[],motivation,limits,choices,graph};
}
function interpretExpression({intention,trust,disposition,aware,intensity=U}){
 if(!["offer-support","set-boundary"].includes(intention)||typeof aware!=="boolean")throw Error("Invalid interpersonal expression");
 ratio(trust,-U);ratio(intensity);const p=validateDisposition(disposition);
 if(!aware)return null;
 // Same utterance can receive a different meaning. The receiver uses only
 // their own directed trust and disposition, not the sender's private rationale.
 const supportive=intention==="offer-support",bias=trust/2n+(p.agreeableness-p.neuroticism)/4n;
 const warmth=clamp((supportive?400000n:-150000n)+bias,-U),reliability=clamp((supportive?350000n:100000n)+trust/2n,-U);
 const threat=clamp((supportive?0n:200000n)-trust/2n+(p.neuroticism-500000n)/4n);
 const harm=clamp(-warmth/2n),benefit=supportive?clamp(warmth):0n;
 const meaning=supportive?(warmth>0n?"perceived-support":"perceived-intrusion"):(threat>250000n?"perceived-threat":"perceived-boundary");
 return {meaning,appraisal:{intensity,disposition:p,interpretation:{warmth,reliability,competence:0n,harm,threat,benefit}}};
}
export {validateDisposition,referenceInterpersonalPolicy,interpersonalOpening,interpretExpression};
