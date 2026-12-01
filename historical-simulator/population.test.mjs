import { Population } from "./population.mjs";

function runTests(){
  let passed=0;const assert=(x)=>{if(!x)throw new Error("Assertion failed")},eq=(a,b)=>assert(JSON.stringify(a)===JSON.stringify(b)),throws=(f)=>{let ok=false;try{f()}catch{ok=true}assert(ok)},test=f=>{f();passed++};
  const config={seed:123,regions:[{id:"a",count:1001},{id:"b",count:73}],workCapacity:7,schoolCapacity:9};
  test(()=>{const p=new Population(config);eq(p.size,1074);eq(p.region("a").count,1001);eq(p.citizen(1001).homeRegion,"a");eq(p.citizen(1002).homeRegion,"b");eq(p.citizen(1074).homeRegion,"b")});
  test(()=>{const a=new Population(config),b=new Population(config);eq(a.batch("a",0,1001),b.batch("a",0,1001));eq(a.routine(19),b.routine(19));assert(JSON.stringify(a.batch("a"))!==JSON.stringify(new Population({...config,seed:124}).batch("a")))});
  test(()=>{const p=new Population(config);let n=0;for(let h=1;h<=p.householdCount;h++){const g=p.household(h);assert(g.members.some(c=>c.age>=18));for(const c of g.members){eq(c.householdId,h);eq(c.homeRegion,g.region);eq(c.id,++n)}}eq(n,p.size)});
  test(()=>{const p=new Population(config),counts=new Map();for(let i=1;i<=p.size;i++){const c=p.citizen(i);if(c.establishmentId){const e=p.establishment(c.establishmentId);eq(e.region,c.homeRegion);eq(e.kind,c.role);counts.set(e.id,(counts.get(e.id)||0)+1);assert(c.role==="school"?c.age>=6&&c.age<18:c.age>=18&&c.age<65);const s=p.routine(i);assert(s[0].minute<s[1].minute&&s[1].minute<1440)}else eq(p.routine(i),[])}for(let e=1;e<=p.establishmentCount;e++){const v=p.establishment(e);eq(v.occupied,counts.get(e));assert(v.occupied<=v.capacity)}});
  test(()=>{const p=new Population(config);let cursor=0,n=0;do{const b=p.batch("b",cursor,11);for(const c of b.citizens)eq(c.id,1002+n++);cursor=b.next;if(b.complete)break}while(true);eq(n,73);eq(p.batch("b",73,1).citizens,[])});
  test(()=>{const p=new Population({seed:0,regions:[{id:"single",count:1}]});eq(p.householdCount,1);assert(p.citizen(1).age>=18);throws(()=>p.citizen(0));throws(()=>p.batch("single",2));throws(()=>new Population({...config,regions:[{id:"a",count:1},{id:"a",count:1}]}))});
  test(()=>{const p=new Population(config);const c=p.citizen(1);c.age=255;assert(p.citizen(1).age<=90);const g=p.region("a");g.count=0;eq(p.region("a").count,1001);assert(p.columnBytes>=5*p.size)});
  test(()=>{const p=new Population(config);for(const id of ["a","b"]){const r=p.region(id),b=p.batch(id,0,r.count).citizens;eq(b.filter(c=>c.role==="work").length,r.workers);eq(b.filter(c=>c.role==="school").length,r.students);eq(new Set(b.map(c=>c.householdId)).size,r.households)}});
  return passed;
}

console.log(runTests()+" population tests passed");
