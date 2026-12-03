import test from "node:test";
import assert from "node:assert/strict";
import {EconomicReference} from "./economic-reference.mjs";
import {reference} from "./us-turlock-economic-reference.mjs";
import {MacroWorld} from "./macro-world.mjs";
import {HouseholdIndex} from "./households.mjs";
const options={region:"turlock",referenceDate:"2000-04-01",seed:"scenario-2000",homes:[{home:"south",households:8000n},{home:"north",households:10408n}]};
test("Census household profile preserves apportioned income and tenure counts without a generated roster",()=>{
 const r=new EconomicReference(reference),p=r.householdProfiles(options),controls=p.controls(),counts=controls.bands.map(()=>0n),owners=controls.bands.map(()=>0n);
 for(const h of options.homes)for(let i=0n;i<h.households;i++){
  const x=p.resolve({home:h.home,index:i}),b=x.income;counts[b.bandIndex]++;
  if(x.tenure.category==="owner-occupied")owners[b.bandIndex]++;
  if(b.lowerUSD===null||b.upperExclusiveUSD===null)assert.equal(b.annualIncomeCents,null);
  else assert.ok(b.annualIncomeCents>=BigInt(b.lowerUSD)*100n&&b.annualIncomeCents<BigInt(b.upperExclusiveUSD)*100n);
 }
 assert.deepEqual(counts,controls.bands.map(b=>b.modeledCount));assert.deepEqual(owners,controls.bands.map(b=>b.owners));
 assert.equal(owners.reduce((a,b)=>a+b,0n),10275n);assert.equal(controls.renterOccupied,8133n);
 const other=r.householdProfiles({...options,homes:[...options.homes].reverse()});
 for(const h of options.homes)for(const i of [0n,10n,h.households-1n])assert.deepEqual(other.resolve({home:h.home,index:i}),p.resolve({home:h.home,index:i}));
 assert.deepEqual(r.householdProfiles(p.configuration).controls(),controls);
 assert.throws(()=>r.householdProfiles({...options,referenceDate:"2020-04-01"}),/matching census geography and date/);
 assert.throws(()=>r.householdProfiles({...options,ownerCountsByBand:counts}),/conserve owner total/);
});
test("open tails require explicit bounds and large profile controls remain compressed",()=>{
 const r=new EconomicReference(reference),p=r.householdProfiles({...options,homes:[{home:"reference",households:15000000n}],openBandBounds:{lowerCents:-1000000n,upperExclusiveCents:100000000n}});
 const c=p.controls();assert.equal(c.bands.reduce((n,b)=>n+b.modeledCount,0n),15000000n);
 const x=p.resolve({home:"reference",index:14999999n});assert.ok(typeof x.income.annualIncomeCents==="bigint");
 assert.deepEqual(r.householdProfiles(p.configuration).resolve({home:"reference",index:14999999n}),x);
 assert.throws(()=>p.resolve({home:"reference",index:15000000n}),/Unknown baseline household/);
 const small=r.householdProfiles({...options,homes:[{home:"tiny",households:20n}],openBandBounds:{lowerCents:-1000000n,upperExclusiveCents:100000000n}});
 for(let i=0n;i<20n;i++){const b=small.resolve({home:"tiny",index:i}).income;assert.ok(b.annualIncomeCents>=(b.lowerUSD===null?-1000000n:BigInt(b.lowerUSD)*100n));assert.ok(b.annualIncomeCents<(b.upperExclusiveUSD===null?100000000n:BigInt(b.upperExclusiveUSD)*100n))}
});
test("citizen baseline profile is shared and persists through household departure, foundation and checkpoint replay",()=>{
 const w=new MacroWorld({id:"profile-fixture",count:12n,initialState:"susceptible"});
 w.partition("world",[{id:"home",count:12n},{id:"else",count:0n}]);
 w.defineGroup({id:"local.city.home.home",members:[{start:0n,end:12n}]});
 w.defineGroup({id:"geography.adults",members:[{start:0n,end:8n}]});
 w.defineGroup({id:"geography.minors",members:[{start:8n,end:12n}]});
 const data={referenceDate:"2000-04-01",localActivity:[{version:2,city:"city",source:"synthetic",homes:["home"]}],regions:[{id:"home",demographics:{groupQuarters:2n,occupiedHousing:3n}}]},h=new HouseholdIndex(w,data);
 const r=new EconomicReference(reference),p=r.householdProfiles({...options,homes:[{home:"home",households:3n}]});
 const hh=h.household("home",0n),actor=hh.members.find(m=>m.age==="adult").ordinal,first=p.forCitizen(h,actor);
 for(const m of hh.members)assert.deepEqual(p.forCitizen(h,m.ordinal).profile,first.profile);
 assert.equal(p.forCitizen(h,0n),null);
 const rev=w.revision;assert.deepEqual(p.forCitizen(h,actor),first);assert.equal(w.revision,rev);
 const founded=h.commit({action:"found",actor},{expectedRevision:w.revision});assert.ok(founded.to.index>=3n);assert.deepEqual(p.forCitizen(h,actor),first);
 assert.throws(()=>p.resolve(founded.to),/Unknown baseline household/);
 const restored=new HouseholdIndex(MacroWorld.fromCheckpoint(w.checkpoint()),data);assert.deepEqual(p.forCitizen(restored,actor),first);
 const wrong=new HouseholdIndex(w,{...data,referenceDate:"2020-04-01"});assert.throws(()=>p.forCitizen(wrong,actor),/date differs/);
 const mismatch=r.householdProfiles({...options,homes:[{home:"home",households:4n}]});assert.throws(()=>mismatch.forCitizen(h,actor),/count differs/);
});

test("baseline roster is stable even after household foundation",()=>{
 const w=new MacroWorld({id:"profile-roster",count:12n,initialState:"susceptible"});
 w.partition("world",[{id:"home",count:12n},{id:"else",count:0n}]);w.defineGroup({id:"local.city.home.home",members:[{start:0n,end:12n}]});w.defineGroup({id:"geography.adults",members:[{start:0n,end:8n}]});w.defineGroup({id:"geography.minors",members:[{start:8n,end:12n}]});
 const data={referenceDate:"2000-04-01",localActivity:[{version:2,city:"city",source:"synthetic",homes:["home"]}],regions:[{id:"home",demographics:{groupQuarters:2n,occupiedHousing:3n}}]},h=new HouseholdIndex(w,data),members=h.baselineMembers("home",0n);
 h.commit({action:"found",actor:members[0].ordinal},{expectedRevision:w.revision});assert.deepEqual(h.baselineMembers("home",0n),members);assert.deepEqual(new HouseholdIndex(MacroWorld.fromCheckpoint(w.checkpoint()),data).baselineMembers("home",0n),members);
});
