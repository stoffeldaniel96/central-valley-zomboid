// Pure, host-independent calibration adapter. Never mutates a ledger.
const integer=x=>{if(typeof x==="bigint")return x;if(Number.isSafeInteger(x))return BigInt(x);if(typeof x==="string"&&/^(0|[1-9]\d*)$/.test(x))return BigInt(x);throw Error("Expected exact reference quantity")};
const year=x=>{if(!Number.isSafeInteger(x)||x<1||x>9999)throw Error("Invalid reference year");return x};
const require=(v,message)=>{if(!v)throw Error(message)};
const pos=x=>Number.isSafeInteger(x)&&x>0;
const nonneg=x=>Number.isSafeInteger(x)&&x>=0;
const round=(n,d)=>(n+d/2n)/d;
class EconomicReference{
 #data;#cpi;#prices;#items;
 constructor(raw){
  require(raw?.format==="historical-economic-reference"&&raw.version===1&&typeof raw.id==="string"&&raw.id.length&&raw.sources?.cpi?.url&&raw.sources?.prices?.url&&raw.sources?.census?.url,"Invalid economic reference");
  this.#data=structuredClone(raw);const d=this.#data;
  this.#cpi=new Map();this.#prices=new Map();this.#items=new Map();
  for(const row of d.cpi){require(Array.isArray(row)&&row.length===3&&pos(row[1])&&Number.isSafeInteger(row[2])&&!this.#cpi.has(year(row[0])),"Invalid CPI observation");this.#cpi.set(row[0],row)}
  for(const item of d.priceItems){require(typeof item.id==="string"&&item.id.length&&typeof item.unit==="string"&&item.unit.length&&!this.#items.has(item.id),"Invalid price item");this.#items.set(item.id,item)}
  for(const row of d.januaryPrices){require(Array.isArray(row)&&row.length===this.#items.size+1&&!this.#prices.has(year(row[0]))&&row.slice(1).every(x=>x===null||pos(x)),"Invalid price observation");this.#prices.set(row[0],row)}
  const c=d.census,i=c.income;
  require(typeof c.region==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(c.referenceDate)&&[c.population,c.adults,c.householdPopulation,c.groupQuarters,c.households,c.housingUnits,c.ownerOccupied,c.renterOccupied,c.familyHouseholds,c.onePersonHouseholds].every(nonneg)&&c.adults<=c.population&&c.householdPopulation+c.groupQuarters===c.population&&c.ownerOccupied+c.renterOccupied===c.households&&c.households<=c.housingUnits&&c.familyHouseholds<=c.households&&c.onePersonHouseholds<=c.households,"Invalid census demographic controls");
  require(pos(i.households)&&pos(i.medianUSD)&&Array.isArray(i.bands)&&i.bands.length>1&&i.bands.every((b,j)=>nonneg(b.count)&&(j===0?b.lowerUSD===null:nonneg(b.lowerUSD)&&b.lowerUSD===i.bands[j-1].upperExclusiveUSD)&&(j===i.bands.length-1?b.upperExclusiveUSD===null:pos(b.upperExclusiveUSD)&&b.upperExclusiveUSD>(b.lowerUSD??0)))&&i.bands.reduce((n,b)=>n+b.count,0)===i.households,"Invalid census income distribution");
  year(i.year);year(c.rent.year);year(c.employment.year);
  require(pos(c.rent.medianGrossUSD)&&pos(c.rent.specifiedRenterUnits)&&[c.employment.civilianLaborForce,c.employment.employed,c.employment.unemployed].every(nonneg)&&c.employment.employed+c.employment.unemployed===c.employment.civilianLaborForce,"Invalid census economic controls");
 }
 get id(){return this.#data.id}
 census(){return structuredClone({dataset:this.id,kind:"observed-statistical-control",source:this.#data.sources.census,...this.#data.census})}
 cpi(yearValue){
  const y=year(yearValue),row=this.#cpi.get(y);require(row,"Missing annual CPI observation");
  return {dataset:this.id,year:y,indexMilli:BigInt(row[1]),annualInflationBasisPoints:row[2]*10,source:structuredClone(this.#data.sources.cpi),kind:"observed-annual-index"};
 }
 // Ex-post annual average equivalence, not a prediction at the start of a year.
 equivalentCents({cents,fromYear,toYear}){
  const n=integer(cents);require(n>=0n,"Negative reference amount");const from=this.cpi(fromYear),to=this.cpi(toYear);
  return {kind:"derived-purchasing-power",dataset:this.id,cents:round(n*to.indexMilli,from.indexMilli),inputCents:n,fromYear,toYear,fromIndexMilli:from.indexMilli,toIndexMilli:to.indexMilli,source:to.source};
 }
 price({item,year:rawYear}){
  const y=year(rawYear),entry=this.#items.get(item),row=this.#prices.get(y);require(entry&&row,"Missing direct price observation");
  const index=[...this.#items.keys()].indexOf(item)+1;require(row[index]!==null,"Missing direct price observation");
  return {kind:"observed-national-reference-price",dataset:this.id,item,unit:entry.unit,year:y,month:1,cents:BigInt(row[index]),source:structuredClone(this.#data.sources.prices)};
 }
 basket({year:rawYear,items}){
  const y=year(rawYear);require(Array.isArray(items)&&items.length>0&&items.length<=256,"Invalid reference basket");
  const seen=new Set(),lines=items.map(x=>{require(x&&!seen.has(x.item),"Duplicate reference basket item");seen.add(x.item);const quantity=integer(x.quantity);require(quantity>0n,"Invalid reference basket quantity");const price=this.price({item:x.item,year:y});return {...price,quantity,totalCents:quantity*price.cents}});
  return {kind:"derived-reference-basket",dataset:this.id,year:y,month:1,lines,totalCents:lines.reduce((n,x)=>n+x.totalCents,0n)};
 }
 // Exact integer proportional apportionment of SAMPLE estimates to a
 // separately specified modeled count. It is not a survey microdata roster.
 incomeBands(households){
  const i=this.#data.census.income,n=integer(households);require(n>=0n,"Invalid modeled household count");
  let cumulative=0n,last=0n;const bands=i.bands.map(b=>{cumulative+=BigInt(b.count);const next=n*cumulative/BigInt(i.households),modeledCount=next-last;last=next;return {...b,modeledCount}});
  return {kind:"derived-apportionment",dataset:this.id,region:this.#data.census.region,incomeYear:i.year,observedSampleEstimate:i.households,modeledHouseholds:n,medianUSD:i.medianUSD,bands,source:structuredClone(this.#data.sources.census)};
 }
 // Dated baseline income/tenure profiles. Not a live household income ledger.
 householdProfiles(options){return new HouseholdEconomicProfiles(this,options)}
 // Compile an authored opening quote from an actual observed price.
 // Variation and tender denomination are explicit scenario assumptions.
 merchantQuote({item,year,unit,centsPerUnit,quantityPerLot=1n,priceBasisPoints=10000}){
  const observed=this.price({item,year}),mapping=integer(centsPerUnit),quantity=integer(quantityPerLot);
  require(typeof unit==="string"&&unit.length&&unit.trim()===unit&&mapping>0n&&quantity>0n&&Number.isSafeInteger(priceBasisPoints)&&priceBasisPoints>0&&priceBasisPoints<=1000000,"Invalid calibrated merchant quote");
  const numerator=observed.cents*quantity*BigInt(priceBasisPoints),denominator=10000n*mapping,perLot=(numerator+denominator-1n)/denominator;
  return {unit,perLot,calibration:{dataset:this.id,item,referenceUnit:observed.unit,year:observed.year,month:observed.month,observedCents:observed.cents,quantityPerLot:quantity,priceBasisPoints,centsPerUnit:mapping,source:observed.source.url,rounding:"ceil"}};
 }
 // A planning constraint, not an account, an inferred cashflow, or authority
 // to spend another member's assets. Income is supplied in nominal cents.
 monthlyBudget({year,annualIncomeCents,commitments=[],reserveCents=0n,items}){
  const y=year,annual=integer(annualIncomeCents),reserve=integer(reserveCents);
  require(reserve>=0n&&Array.isArray(commitments)&&commitments.length<=256,"Invalid budget commitments");
  const seen=new Set(),lines=commitments.map(x=>{
   require(x&&typeof x.id==="string"&&x.id.trim()===x.id&&x.id.length&&!seen.has(x.id),"Invalid or duplicate budget commitment");
   seen.add(x.id);const cents=integer(x.monthlyCents);require(cents>=0n,"Negative budget commitment");return {id:x.id,monthlyCents:cents};
  });
  // Negative incomes are possible in Census income universes. Floor division
  // avoids silently rounding a negative monthly income toward zero.
  const income=annual>=0n?annual/12n:-((-annual+11n)/12n),fixed=lines.reduce((n,x)=>n+x.monthlyCents,0n),basket=this.basket({year:y,items}),remaining=income-fixed-reserve,after=remaining-basket.totalCents;
  return {kind:"derived-monthly-budget",dataset:this.id,year:y,annualIncomeCents:annual,monthlyIncomeCents:income,commitments:lines,committedCents:fixed,reserveCents:reserve,basket,remainingBeforeBasketCents:remaining,remainingAfterBasketCents:after,plannedAffordable:after>=0n,planningCapacityCents:remaining>0n?remaining:0n};
 }
 // An actual account balance is an independent upper bound, not evidence
 // of custody, legal access, shared title, or present payment feasibility.
 qualifyBudget(ledger,{account,unit,centsPerUnit,budget}){
  const plan=this.monthlyBudget(budget),mapping=integer(centsPerUnit),a=ledger.account(account);
  require(mapping>0n&&a.unit===unit&&a.owner.kind==="individual","Invalid budget account mapping");
  const available=a.balance*mapping,cost=plan.basket.totalCents;
  return {kind:"reference-budget-qualification",plan,account:a.id,owner:a.owner,unit,centsPerUnit:mapping,titleBalanceCents:available,balanceAffordable:available>=cost,financiallyQualified:plan.plannedAffordable&&available>=cost};
 }
 // Explicit unit mapping, not automatic dollar denomination inference.
 // This tests accounting sufficiency only, not acceptance or physical access.
 qualifyBasket(ledger,{pool,year,items,unit,centsPerUnit,ranges,maxNodes}){
  const basket=this.basket({year,items}),mapping=integer(centsPerUnit);require(mapping>0n&&typeof unit==="string"&&unit.length,"Explicit positive USD-cent mapping required");
  const summary=ledger.poolRange(pool);require(summary.unit===unit,"Reference basket unit mismatch");
  const minimum=(basket.totalCents+mapping-1n)/mapping;
  const qualification=ledger.affordability({pool,minimum,...(ranges===undefined?{}:{ranges}),...(maxNodes===undefined?{}:{maxNodes})});
  return {kind:"reference-affordability",basket,unit,centsPerUnit:mapping,minimum,qualification};
 }
}
// A versioned bijection on a finite rank space; exact marginal counts
// without materializing a shuffled roster. Not a cryptographic PRNG.
const profileAlgorithm="he.household-economic-profile.affine.v1";
const maxRank=18446744073709551616n;
const text=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x;
function hash(parts){
 let h=14695981039346656037n;
 for(const c of JSON.stringify(parts)){h^=BigInt(c.codePointAt(0));h=BigInt.asUintN(64,h*1099511628211n)}
 return h;
}
function gcd(a,b){while(b){const t=a%b;a=b;b=t}return a}
function permutation(n,domain){
 if(n<=1n)return {a:0n,b:0n};
 let a=hash([...domain,"stride"])%n;
 // There is always a coprime stride (1). Bound startup work even for
 // adversarial authored counts; a deterministic fallback is a bijection.
 for(let i=0;i<128&&gcd(a,n)!==1n;i++)a=(a+1n)%n;
 if(gcd(a,n)!==1n)a=1n;
 return {a,b:hash([...domain,"offset"])%n};
}
const permute=(n,p,rank)=>n===1n?0n:(p.a*rank+p.b)%n;
class HouseholdEconomicProfiles{
 #reference;#config;#homes=new Map();#bands;#total;#ownerTotal;#permutation;
 constructor(reference,options){
  require(options&&Object.keys(options).every(k=>["region","referenceDate","seed","homes","openBandBounds","ownerCountsByBand","algorithm"].includes(k)),"Invalid household profile options");
  const c=reference.census(),{region,referenceDate,seed}=options;
  require(region===c.region&&referenceDate===c.referenceDate&&text(seed)&&(options.algorithm===undefined||options.algorithm===profileAlgorithm)&&Array.isArray(options.homes)&&options.homes.length>0&&options.homes.length<=100000,"Household profile requires matching census geography and date");
  this.#reference=reference;
  let offset=0n;
  const homes=options.homes.map(x=>{
   require(x&&Object.keys(x).every(k=>["home","households"].includes(k))&&text(x.home),"Invalid household profile home");
   const households=integer(x.households);require(households>0n,"Invalid household profile count");return {home:x.home,households};
  }).sort((a,b)=>a.home<b.home?-1:a.home>b.home?1:0);
  for(const h of homes){require(!this.#homes.has(h.home),"Duplicate household profile home");this.#homes.set(h.home,{...h,offset});offset+=h.households}
  require(offset<=maxRank,"Household profile population exceeds bound");this.#total=offset;
  const apportionment=reference.incomeBands(offset),ownerTotal=offset*BigInt(c.ownerOccupied)/BigInt(c.households);
  this.#ownerTotal=ownerTotal;
  const explicit=options.ownerCountsByBand!==undefined;
  require(!explicit||Array.isArray(options.ownerCountsByBand)&&options.ownerCountsByBand.length===apportionment.bands.length,"Invalid authored joint tenure controls");
  const tails=options.openBandBounds;
  let bounds;
  if(tails!==undefined){
   require(tails&&Object.keys(tails).every(k=>["lowerCents","upperExclusiveCents"].includes(k)),"Invalid open income bounds");
   const lowerCents=integer(tails.lowerCents),upperExclusiveCents=integer(tails.upperExclusiveCents);
   require(lowerCents<BigInt(apportionment.bands[0].upperExclusiveUSD)*100n&&upperExclusiveCents>BigInt(apportionment.bands.at(-1).lowerUSD)*100n&&lowerCents>=-maxRank&&upperExclusiveCents<=maxRank,"Invalid open income bounds");
   bounds={lowerCents,upperExclusiveCents};
  }
  const domain=[profileAlgorithm,reference.id,region,referenceDate,seed],ownerCounts=[];let cumulative=0n,priorOwners=0n;
  this.#permutation=permutation(offset,[...domain,"income-rank"]);
  this.#bands=apportionment.bands.map((b,i)=>{
   const start=cumulative;cumulative+=b.modeledCount;
   const owners=explicit?integer(options.ownerCountsByBand[i]):ownerTotal*cumulative/offset-priorOwners;
   require(owners>=0n&&owners<=b.modeledCount,"Invalid authored joint tenure controls");
   priorOwners+=owners;ownerCounts.push(owners);
   return {...b,start,end:cumulative,owners,permutation:permutation(b.modeledCount,[...domain,"tenure-rank",i])};
  });
  require(priorOwners===ownerTotal,"Authored joint tenure controls must conserve owner total");
  this.#config={region,referenceDate,seed,homes,algorithm:profileAlgorithm,...(bounds?{openBandBounds:bounds}:{}),...(explicit?{ownerCountsByBand:ownerCounts}:{})};
 }
 get configuration(){return structuredClone(this.#config)}
 controls(){
  const c=this.#reference.census();
  return {kind:"derived-household-profile-controls",dataset:this.#reference.id,algorithm:profileAlgorithm,region:c.region,referenceDate:c.referenceDate,incomeYear:c.income.year,observedHouseholds:c.households,observedIncomeEstimateHouseholds:c.income.households,modeledHouseholds:this.#total,ownerOccupied:this.#ownerTotal,renterOccupied:this.#total-this.#ownerTotal,tenureJointModel:this.#config.ownerCountsByBand?"authored-joint-counts":"proportional-within-income-band",bands:this.#bands.map(({permutation,start,end,...b})=>({...b,renters:b.modeledCount-b.owners})),source:c.source};
 }
 resolve({home,index}){
  const h=this.#homes.get(home),id=integer(index);
  require(h&&id>=0n&&id<h.households,"Unknown baseline household profile");
  const r=permute(this.#total,this.#permutation,h.offset+id),bandIndex=this.#bands.findIndex(b=>r>=b.start&&r<b.end),b=this.#bands[bandIndex];
  const tenure=permute(b.modeledCount,b.permutation,r-b.start)<b.owners?"owner-occupied":"renter-occupied";
  const low=b.lowerUSD===null?this.#config.openBandBounds?.lowerCents:BigInt(b.lowerUSD)*100n,high=b.upperExclusiveUSD===null?this.#config.openBandBounds?.upperExclusiveCents:BigInt(b.upperExclusiveUSD)*100n;
  // Bounded within-band values are model estimates, not measured incomes.
  // Leave open tails unresolved unless explicitly bounded by the author.
  const domain=[profileAlgorithm,this.#reference.id,this.#config.region,this.#config.referenceDate,this.#config.seed,home,String(id),"income-amount"];
  const annualIncomeCents=low===undefined||high===undefined?null:low+hash(domain)%(high-low);
  const c=this.#reference.census();
  return {kind:"generated-baseline-household-profile",dataset:this.#reference.id,algorithm:profileAlgorithm,household:{home,index:id},referenceDate:c.referenceDate,income:{year:c.income.year,bandIndex,lowerUSD:b.lowerUSD,upperExclusiveUSD:b.upperExclusiveUSD,annualIncomeCents,amountModel:annualIncomeCents===null?"unresolved-open-band":"uniform-bounded-band",...(b.lowerUSD===null||b.upperExclusiveUSD===null?{authoredTailBounds:this.#config.openBandBounds??null}:{})},tenure:{year:Number(c.referenceDate.slice(0,4)),category:tenure,model:this.#config.ownerCountsByBand?"authored-joint-counts":"proportional-within-income-band"},housingCostReference:tenure==="renter-occupied"?{kind:"observed-regional-median-not-personal-rent",year:c.rent.year,monthlyCents:BigInt(c.rent.medianGrossUSD)*100n}:null,source:c.source};
 }
 forCitizen(households,id){
  require(households.referenceDate===this.#config.referenceDate,"Household profile date differs from authoritative baseline");
  const baseline=households.baselineMembership(integer(id));
  if(!baseline||baseline.kind!=="household")return null;
  const binding=this.#homes.get(baseline.home);
  if(!binding)return null;
  require(households.controls(baseline.home)?.households===binding.households,"Household profile count differs from authoritative baseline");
  return {citizen:integer(id),baselineAge:baseline.age,profile:this.resolve({home:baseline.home,index:baseline.index})};
 }
}
export {EconomicReference,HouseholdEconomicProfiles};
