// Optional deterministic context, not a source of committed events.
// Independent keyed fields remain stable across query order, append and branch.
const token=x=>typeof x==="string"&&x.trim()===x&&x.length>0&&x.length<=128;
const band=x=>Array.isArray(x)&&x.length===2&&x.every(Number.isSafeInteger)&&x[0]>=0&&x[1]>=x[0]&&x[1]<=120;
function hash(parts){
 let h=14695981039346656037n;for(const c of JSON.stringify(parts)){h^=BigInt(c.codePointAt(0));h=BigInt.asUintN(64,h*1099511628211n)}return h;
}
function normalizeContextPolicy(p){
 if(!p||!token(p.id)||!token(p.source)||!token(p.seed)||!band(p.adult)||p.adult[0]<18||!band(p.minor)||p.minor[1]>17||!Array.isArray(p.givenNames)||!Array.isArray(p.familyNames)||[p.givenNames,p.familyNames].some(xs=>!xs.length||xs.length>10000||xs.some(x=>!token(x))||new Set(xs).size!==xs.length))throw Error("Invalid citizen contextual policy");
 return structuredClone({id:p.id,source:p.source,seed:p.seed,adult:p.adult,minor:p.minor,givenNames:p.givenNames,familyNames:p.familyNames});
}
function dateParts(date){
 if(typeof date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error("Invalid citizen baseline date");
 const t=Date.parse(date+"T00:00:00Z");if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==date||Number(date.slice(0,4))<1)throw Error("Invalid citizen baseline date");
 return date.split("-").map(Number);
}
const pad=x=>String(x).padStart(2,"0");
const leap=y=>y%4===0&&(y%100!==0||y%400===0);
function birthdayBoundary(year,month,day){const d=Math.min(day,month===2?(leap(year)?29:28):[4,6,9,11].includes(month)?30:31);const t=new Date(0);t.setUTCFullYear(year,month-1,d);return t.getTime()}
function elaborateCitizenContext({world,actor,baseline,referenceDate,policy}){
 if(!token(world)||typeof actor!=="bigint"||actor<0n)throw Error("Invalid citizen context identity");
 const p=normalizeContextPolicy(policy),ageBand=baseline?.age;
 if(ageBand!=="adult"&&ageBand!=="minor")return {classification:"unresolved-context",policy:p.id,actor,reason:"No baseline age class"};
 const [year,month,day]=dateParts(referenceDate),[min,max]=p[ageBand],key=[world,String(actor),p.id,p.seed],pick=(field,n)=>Number(hash([...key,field])%BigInt(n));
 // Birth dates in the interval consistent with the declared age band at
 // reference date. Feb 29 is handled by checking the final calendar age.
 if(year<=max+1)throw Error("Citizen reference date exceeds supported birth interval");
 const lo=birthdayBoundary(year-max-1,month,day)+86400000,hi=birthdayBoundary(year-min,month,day),days=Math.floor((hi-lo)/86400000)+1;
 if(days<1)throw Error("Invalid citizen birth interval");
 const birthDate=new Date(lo+86400000*pick("birth-date",days)).toISOString().slice(0,10);
 const [by,bm,bd]=dateParts(birthDate),age=year-by-(month<bm||month===bm&&day<bd?1:0);
 if(age<min||age>max)throw Error("Context birth date violates age class");
 const givenName=p.givenNames[pick("given-name",p.givenNames.length)],familyName=p.familyNames[pick("family-name",p.familyNames.length)];
 const household=baseline.kind==="household"&&typeof baseline.index==="bigint"?{home:baseline.home,index:baseline.index,contextKey:"household-"+hash([world,baseline.home,String(baseline.index),p.id,p.seed]).toString(16)}:null;
 return {classification:"deterministic-contextual-elaboration",world,actor,policy:p.id,source:p.source,referenceDate,baselineAgeClass:ageBand,fields:{givenName,familyName,birthDate,ageAtReference:age},baselineHousehold:household,limits:["Not committed identity facts","No kinship inferred from names or shared membership","No address, private beliefs or unrecorded activity generated"]};
}
export {normalizeContextPolicy,elaborateCitizenContext};
