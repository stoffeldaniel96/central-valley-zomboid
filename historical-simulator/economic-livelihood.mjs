// Pure bounded reconciliation of dated household profiles with existing
// baseline work assignments. This module never creates employment or money.
const require=(x,m)=>{if(!x)throw Error(m)};
const text=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x;
const integer=x=>{if(typeof x==="bigint")return x;if(Number.isSafeInteger(x))return BigInt(x);if(typeof x==="string"&&/^(0|-?[1-9]\d*)$/.test(x))return BigInt(x);throw Error("Expected exact livelihood quantity")};
const plain=(x,keys)=>require(x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).every(k=>keys.includes(k)),"Invalid livelihood options");
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const positive=x=>Number.isSafeInteger(x)&&x>0;
const hash=parts=>{let h=14695981039346656037n;for(const c of JSON.stringify(parts)){h^=BigInt(c.codePointAt(0));h=BigInt.asUintN(64,h*1099511628211n)}return h};
class LivelihoodReference{
 #data;#wages=new Map();#liquidity=new Map();
 constructor(raw){
  require(raw?.version===1&&text(raw.id)&&raw.wages?.year===1999&&raw.liquidity?.year===2001&&text(raw.wages.source)&&text(raw.liquidity.source)&&JSON.stringify(raw.wages.percentiles)==="[10,25,50,75,90]","Invalid livelihood reference");
  this.#data=structuredClone(raw);
  for(const row of this.#data.wages.rows){
   require(text(row.id)&&text(row.label)&&positive(row.meanCents)&&Array.isArray(row.cents)&&row.cents.length===5&&row.cents.every((x,i)=>positive(x)&&(i===0||x>=row.cents[i-1]))&&!this.#wages.has(row.id),"Invalid wage observation");this.#wages.set(row.id,row);
  }
  for(const row of this.#data.liquidity.rows){
   require(text(row.id)&&Number.isSafeInteger(row.holdingBasisPoints)&&row.holdingBasisPoints>=0&&row.holdingBasisPoints<=10000&&positive(row.conditionalMedianCents)&&!this.#liquidity.has(row.id),"Invalid liquidity observation");this.#liquidity.set(row.id,row);
  }
  require(["all","owner-occupied","renter-occupied"].every(k=>this.#liquidity.has(k)),"Missing tenure liquidity controls");
  let end=0;for(const row of this.#data.liquidity.incomePercentileRows){require(row.start===end&&Number.isSafeInteger(row.end)&&row.end>row.start&&row.end<=100&&Number.isSafeInteger(row.holdingBasisPoints)&&row.holdingBasisPoints>=0&&row.holdingBasisPoints<=10000&&positive(row.conditionalMedianCents),"Invalid income liquidity controls");end=row.end}require(end===100,"Incomplete income liquidity controls");
 }
 wage({occupation,percentile=50}){
  const w=this.#wages.get(occupation);require(w&&Number.isSafeInteger(percentile)&&percentile>=10&&percentile<=90,"Missing wage observation or unsupported percentile");
  const ps=this.#data.wages.percentiles,j=ps.findIndex(p=>p>=percentile);
  const cents=ps[j]===percentile?BigInt(w.cents[j]):BigInt(w.cents[j-1])+BigInt(w.cents[j]-w.cents[j-1])*BigInt(percentile-ps[j-1])/BigInt(ps[j]-ps[j-1]);
  const {rows,percentiles,...source}=this.#data.wages;
  return {kind:ps[j]===percentile?"observed-wage-percentile":"derived-interpolated-wage",dataset:this.#data.id,occupation,label:w.label,percentile,hourlyCents:cents,meanCents:BigInt(w.meanCents),source};
 }
 liquidity({tenure="all",nationalIncomePercentile}={}){
  require(nationalIncomePercentile===undefined||tenure==="all","Choose one observed liquidity grouping");
  let row;if(nationalIncomePercentile===undefined)row=this.#liquidity.get(tenure);
  else {require(Number.isSafeInteger(nationalIncomePercentile)&&nationalIncomePercentile>=0&&nationalIncomePercentile<100,"Invalid national income percentile");row=this.#data.liquidity.incomePercentileRows.find(r=>r.start<=nationalIncomePercentile&&nationalIncomePercentile<r.end)}
  require(row,"Missing liquidity observation");const {rows,incomePercentileRows,...source}=this.#data.liquidity;
  return {kind:"observed-liquidity-control",dataset:this.#data.id,...row,conditionalMedianCents:BigInt(row.conditionalMedianCents),source};
 }
 // All amounts use the same nominal income year. Baseline membership is
 // evidence of an authored work assignment, not proof of prior year hours.
 reconcile({world,households,profiles,home,index,bindings,seed}){
  require(text(seed)&&Array.isArray(bindings)&&bindings.length<=256,"Invalid livelihood bindings");
  const profile=profiles.resolve({home,index:integer(index)}),members=households.baselineMembers(home,integer(index));
  require(households.referenceDate===profile.referenceDate&&profile.income.year===this.#data.wages.year,"Income and wage reference periods differ");
  const checked=profiles.forCitizen(households,members[0].ordinal);require(checked&&checked.profile.household.home===home&&checked.profile.household.index===integer(index),"Household profile binding mismatch");
  const seen=new Set(),rules=bindings.map(b=>{
   plain(b,["group","occupation","annualHours","percentile"]);
   const annualHours=integer(b.annualHours);require(text(b.group)&&!seen.has(b.group)&&this.#wages.has(b.occupation)&&annualHours>=0n&&annualHours<=8760n&&(b.percentile===undefined||Number.isSafeInteger(b.percentile)&&b.percentile>=10&&b.percentile<=90),"Invalid livelihood work binding");seen.add(b.group);
   // Validate group existence even if nobody in this household belongs.
   world.groupMembers(b.group);
   return {...b,annualHours};
  }).sort((a,b)=>cmp(a.group,b.group));
  const workers=[],unresolved=[];
  for(const m of members){
   const matches=rules.filter(b=>world.groupMembershipBefore(b.group,m.ordinal,1).member);
   if(m.age!=="adult"){require(!matches.length,"Minor work assignment requires separate model");continue}
   if(matches.length!==1){unresolved.push({ordinal:m.ordinal,reason:matches.length?"multiple-baseline-work-bindings":"no-bound-baseline-work-assignment",groups:matches.map(b=>b.group)});continue}
   const b=matches[0],percentile=b.percentile??10+Number(hash(["he.wage-profile.v1",this.#data.id,seed,home,String(index),String(m.ordinal),b.group])%81n),wage=this.wage({occupation:b.occupation,percentile});
   workers.push({ordinal:m.ordinal,group:b.group,assignmentBoundary:1,wage,annualHours:b.annualHours,estimatedAnnualEarningsCents:wage.hourlyCents*b.annualHours});
  }
  const estimated=workers.reduce((n,w)=>n+w.estimatedAnnualEarningsCents,0n),income=profile.income.annualIncomeCents;
  return {kind:"generated-baseline-livelihood-reconciliation",dataset:this.#data.id,profile,workers,unresolved,estimatedAnnualEarningsCents:estimated,referenceHouseholdIncomeCents:income,unexplainedIncomeCents:income===null?null:income-estimated,liquidityReference:this.liquidity({tenure:profile.tenure.category}),note:"Baseline group assignments and authored hours are proxies, not actual historical earnings. Residual may be negative or unresolved; no balancing job or transfer is inferred."};
 }
 // Explicit local authoring pass. This is a synthetic three-point positive
 // balance distribution fitting incidence and conditional median, not a
 // claim that SCF measured the total, joint household assets, or local tails.
 compileLiquidityPools({households,profiles,year,unit,prefix,seed,lowerBasisPoints,upperBasisPoints,maxHouseholds=100000}){
  require(year===this.#data.liquidity.year&&text(unit)&&typeof prefix==="string"&&/^[A-Za-z0-9._-]{1,70}$/.test(prefix)&&text(seed)&&Number.isSafeInteger(lowerBasisPoints)&&lowerBasisPoints>0&&lowerBasisPoints<10000&&Number.isSafeInteger(upperBasisPoints)&&upperBasisPoints>10000&&upperBasisPoints<=1000000&&Number.isSafeInteger(maxHouseholds)&&maxHouseholds>=1&&maxHouseholds<=100000,"Invalid liquidity authoring options");
  const cfg=profiles.configuration;
  require(households.referenceDate===cfg.referenceDate,"Liquidity profile date differs from authoritative baseline");
  const total=cfg.homes.reduce((n,h)=>n+h.households,0n);
  require(total<=BigInt(maxHouseholds),"Liquidity authoring exceeds local household budget");
  const groups=new Map([["owner-occupied",[]],["renter-occupied",[]]]),owners=new Set();
  for(const h of cfg.homes){
   require(households.controls(h.home)?.households===h.households,"Liquidity household count differs from authoritative baseline");
   for(let index=0n;index<h.households;index++){
    const p=profiles.resolve({home:h.home,index}),members=households.baselineMembers(h.home,index),adult=members.find(m=>m.age==="adult");
    require(adult&&!owners.has(adult.ordinal),"Invalid liquidity baseline ownership binding");owners.add(adult.ordinal);
    const domain=["he.liquidity-fit.v1",this.#data.id,seed,h.home,String(index)];
    groups.get(p.tenure.category).push({id:adult.ordinal,rank:hash([...domain,"holding"]),amountRank:hash([...domain,"amount"])});
   }
  }
  const pools=[],strata=[];let openingTotal=0n;
  for(const [tenure,rows] of groups){
   const ref=this.liquidity({tenure}),n=BigInt(rows.length),holders=(n*BigInt(ref.holdingBasisPoints)+5000n)/10000n,median=ref.conditionalMedianCents;
   const low=median*BigInt(lowerBasisPoints)/10000n,high=median*BigInt(upperBasisPoints)/10000n;
   require(low>0n&&low<median&&high>median,"Invalid liquidity balance tiers");
   const chosen=rows.sort((a,b)=>cmp(a.rank,b.rank)||cmp(a.id,b.id)).slice(0,Number(holders)).sort((a,b)=>cmp(a.amountRank,b.amountRank)||cmp(a.id,b.id));
   const outer=holders*2n/5n,tiers=[{label:"low",count:outer,amount:low},{label:"median",count:holders-2n*outer,amount:median},{label:"high",count:outer,amount:high}];
   let cursor=0,subtotal=0n;
   for(const tier of tiers){
    if(!tier.count)continue;
    const ids=chosen.slice(cursor,cursor+Number(tier.count)).map(x=>x.id).sort(cmp);cursor+=ids.length;
    const members=[];for(const id of ids){const last=members.at(-1);if(last&&last.end===id)last.end=id+1n;else members.push({start:id,end:id+1n})}
    const amount=tier.count*tier.amount;subtotal+=amount;
    pools.push({id:prefix+"."+(tenure==="owner-occupied"?"owner":"renter")+"."+tier.label,unit,start:members[0].start,end:members.at(-1).end,total:amount,seed,skew:0,source:this.#data.id+"; modeled "+tenure+" "+tier.label+"; 2001 USD cents",algorithm:"he.asset-pool.sparse-fixed.v1",members,fixedOpening:tier.amount});
   }
   openingTotal+=subtotal;
   strata.push({tenure,households:n,holders,nonholders:n-holders,referenceHoldingBasisPoints:ref.holdingBasisPoints,referenceConditionalMedianCents:median,modeledConditionalMedianCents:holders?median:null,tiers,openingTotalCents:subtotal});
  }
  return {kind:"authored-local-liquidity-fit",algorithm:"he.liquidity-fit.v1",dataset:this.#data.id,year,baselineDate:cfg.referenceDate,unit,centsPerUnit:1n,seed,profiles:cfg,assumptions:{lowerBasisPoints,upperBasisPoints,holdingRounding:"nearest",ownerSelection:"first-baseline-adult",amountDistribution:"40/20/40 bounded three-point tiers with symmetric outer counts"},strata,pools,openingTotalCents:openingTotal,requiredBoundaryOpeningCents:-openingTotal,source:this.#data.liquidity.source,note:"Scenario author must bind unit to a nominal USD-cent claim, include the explicit matching boundary, and preserve this manifest. No payment credentials, joint title, or later account formation are inferred."};
 }
 // Compare authoritative personally titled claims to a dated statistical
 // reference. The caller selects account units and observation year; no
 // automatic inference of full family liquidity or current spending access.
 compareLiquidity({ledger,households,profiles,home,index,year,units}){
  require(year===this.#data.liquidity.year&&Array.isArray(units)&&units.length>0&&units.length<=64,"Liquidity comparison requires explicit survey-year mapping");
  const profile=profiles.resolve({home,index:integer(index)}),members=households.baselineMembers(home,integer(index));
  const checked=profiles.forCitizen(households,members[0].ordinal);require(checked&&checked.profile.household.index===integer(index)&&checked.profile.household.home===home,"Household profile binding mismatch");
  const mapping=new Map(),configuration=ledger.configuration;
  for(const u of units){plain(u,["unit","centsPerUnit"]);const n=integer(u.centsPerUnit);require(n>0n&&!mapping.has(u.unit)&&configuration.settlement?.units.some(x=>x.unit===u.unit&&x.form==="claim"),"Liquidity mapping requires declared claim units");mapping.set(u.unit,n)}
  const accounts=[];for(const m of members)for(const a of ledger.citizenAssets(m.ordinal).accounts)if(mapping.has(a.unit))accounts.push({ordinal:m.ordinal,account:a.id,unit:a.unit,balance:a.balance,cents:a.balance*mapping.get(a.unit)});
  const total=accounts.reduce((n,a)=>n+a.cents,0n),reference=this.liquidity({tenure:profile.tenure.category});
  return {kind:"baseline-roster-claim-comparison",year,household:{home,index:integer(index)},accounts,selectedTitleBalanceCents:total,reference,conditionalMedianDifferenceCents:total-reference.conditionalMedianCents,note:"Selected current ledger claims for baseline members, not a complete SCF family balance or spendable joint account. Caller supplies the snapshot year; no inference of actual ownership of transaction accounts."};
 }
}
export {LivelihoodReference};
