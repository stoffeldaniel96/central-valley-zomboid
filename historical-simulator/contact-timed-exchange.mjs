// Exchange opportunities are conditional on a future contact, not a
// hypothetical immediate encounter. Both tenders face the same contact.
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const bps=x=>Number.isSafeInteger(x)&&x>=0&&x<=10000;
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x);
function projectContactTimedExchange({actor,counterpart,region,at,horizon,delay,id,give,receive,contact,exchange,knownEvidence=[]}){
 if(typeof actor!=="bigint"||actor<0n||typeof counterpart!=="bigint"||counterpart<0n||actor===counterpart||!token(region)||!token(id)||typeof at!=="bigint"||at<0n||typeof horizon!=="bigint"||typeof delay!=="bigint"||delay<=0n||delay>=horizon||!token(give)||!token(receive)||give===receive||contact?.actor!==actor||contact.counterpart!==counterpart||contact.region!==region||typeof contact.asOf!=="bigint"||contact.asOf>at||contact.delay!==at-contact.asOf+delay||!bps(contact.probabilityBps)||exchange?.actor!==actor||exchange.counterpart!==counterpart||exchange.region!==region||exchange.asOf!==at||!bps(exchange.probabilityBps))throw Error("Invalid contact-timed exchange");
 const evidence=[...new Set([...knownEvidence,...contact.causes,...exchange.causes])].sort(cmp);
 if(evidence.length>64||evidence.some(n=>!Number.isSafeInteger(n)||n<1))throw Error("Invalid contact-timed evidence");
 const p=Math.floor(contact.probabilityBps*exchange.probabilityBps/10000);
 return {id,delay,exclusive:true,costs:[{unit:give,quantity:1n}],outcomes:[...(p?[{probabilityBps:p,effects:{},receive:[{unit:receive,quantity:1n}]}]:[]),...(p<10000?[{probabilityBps:10000-p,effects:{},costs:[]}]:[])],evidence,forecast:{version:1,arrivalBps:contact.probabilityBps,conditionalBps:exchange.probabilityBps,topic:id}};
}
export {projectContactTimedExchange};
