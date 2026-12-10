// Conditional prospective local sale -> external production -> reacquisition.
// Inputs are actor-attributed forecasts, not actual reservations or assent.
const lot=(unit,quantity=1n)=>({unit,quantity});
const bps=p=>Number.isSafeInteger(p)&&p>=0&&p<=10000;
const cmp=(a,b)=>a<b?-1:a>b?1:0;
function projectExtractionChain({actor,counterpart,raw,product,horizon,saleDelay,productionDelay,purchaseDelay,saleBps,productionBps,purchaseBps,productionQuantity=2n,evidence=[]}){
 if(typeof productionQuantity!=="bigint"||productionQuantity<=0n||typeof actor!=="bigint"||typeof counterpart!=="bigint"||actor===counterpart||actor<0n||counterpart<0n||![raw,product].every(x=>typeof x==="string"&&x.length>0)||new Set([raw,product,"note"]).size!==3||![horizon,saleDelay,productionDelay,purchaseDelay].every(x=>typeof x==="bigint")||saleDelay<1n||productionDelay<=saleDelay||purchaseDelay<=productionDelay||purchaseDelay>=horizon||![saleBps,productionBps,purchaseBps].every(bps)||!Array.isArray(evidence)||evidence.length>64||evidence.some(x=>!Number.isSafeInteger(x)||x<1))throw Error("Invalid extraction chain forecast");
 const anchors=[...new Set(evidence)].sort(cmp);
 if(!saleBps||!productionBps||!purchaseBps)return {status:"zero-estimate",uses:[],externalActivities:[],evidence:anchors};
 const sale={id:"upstream-sale",delay:saleDelay,exclusive:true,costs:[lot(raw)],outcomes:[{probabilityBps:saleBps,effects:{},receive:[lot("note")]},...(saleBps<10000?[{probabilityBps:10000-saleBps,effects:{},costs:[]}]:[])],evidence:anchors};
 const stage={id:"upstream-manufacture",actor:counterpart,mechanism:"reference-production-"+product,delay:productionDelay,requires:[[{kind:"activity",id:sale.id,outcomes:[0]}]],outcomes:[{id:"completed",probabilityBps:productionBps,output:[lot(product,productionQuantity)]},...(productionBps<10000?[{id:"not-completed",probabilityBps:10000-productionBps}]:[])],evidence:anchors};
 const purchase={id:"upstream-purchase",delay:purchaseDelay,exclusive:true,costs:[lot("note")],outcomes:[{probabilityBps:purchaseBps,effects:{},receive:[lot(product)]},...(purchaseBps<10000?[{probabilityBps:10000-purchaseBps,effects:{},costs:[]}]:[])],requiresExternal:[[{kind:"external",id:stage.id,outcomes:[0]}]],externalClaims:[{stage:stage.id,unit:product,quantity:1n}],evidence:anchors};
 return {status:"estimated",uses:[sale,purchase],externalActivities:[stage],evidence:anchors};
}
export {projectExtractionChain};
