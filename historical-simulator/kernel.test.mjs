import { Simulator } from "./kernel.mjs";

function runTests(){
  let passed=0;const equal=(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw new Error("Expected "+JSON.stringify(b)+", got "+JSON.stringify(a))};const throws=(fn)=>{let ok=false;try{fn()}catch{ok=true}if(!ok)throw new Error("Expected rejection")};const test=(fn)=>{fn();passed++};
  const fresh=()=>{const s=new Simulator();for(let i=0;i<3;i++)s.addCitizen({id:"p"+i,region:"a"});return s};
  test(()=>{const s=fresh();equal(s.population("a").total,3);throws(()=>s.addCitizen({id:"p0",region:"a"}));equal(s.population("b").total,0)});
  test(()=>{const s=fresh();s.schedule({id:"p0",at:10,change:{state:"infected"},reason:"exposure"});s.schedule({id:"p1",at:5,change:{region:"b"},reason:"travel"});equal(s.advance(10,1),{time:5,processed:1,complete:false});equal(s.advance(10,1),{time:10,processed:1,complete:true});equal(s.population("a").counts.infected,1);equal(s.population("b").total,1);equal(s.events().map(e=>e.at),[5,10])});
  test(()=>{const s=fresh();for(const id of ["p2","p0"])s.schedule({id,at:1,change:{state:"deceased"},reason:"scenario"});equal(s.advance(1,0),{time:0,processed:0,complete:false});s.advance(1);equal(s.events().map(e=>e.citizenId),["p2","p0"])});
  test(()=>{const s=fresh();throws(()=>s.schedule({id:"p0",at:0,change:{state:"destroyed"},reason:"bad"}));throws(()=>s.schedule({id:"p0",at:0,change:{region:"b"},reason:"",causes:[]}));throws(()=>s.schedule({id:"p0",at:0,change:{region:"b"},reason:"travel",causes:[1]}));equal(s.events().length,0)});
  test(()=>{const s=fresh();s.schedule({id:"p0",at:1,change:{state:"infected"},reason:"exposure"});s.advance(1);s.schedule({id:"p0",at:2,change:{state:"reanimated"},reason:"conversion",causes:[1]});s.advance(2);const e=s.events(1,1)[0];equal(e.causes,[1]);e.after.state="living";equal(s.citizen("p0").state,"reanimated");equal(s.events(1)[0].after.state,"reanimated")});
  test(()=>{const s=fresh();const [p]=s.acquire({region:"a",state:"living",limit:1,host:"h"});const others=s.acquire({region:"a",state:"living",limit:5,host:"other"});equal(others.length,2);throws(()=>s.schedule({id:p.id,at:1,change:{state:"infected"},reason:"exposure"}));throws(()=>s.release({...p,host:"wrong"}));s.release({...p,host:"h",change:{region:"b"},reason:"physical movement"});throws(()=>s.release({...p,host:"h"}));equal(s.population("b").total,1);equal(s.events()[0].source,"host")});
  test(()=>{const s=fresh();s.schedule({id:"p0",at:3,change:{state:"infected"},reason:"exposure"});equal(s.acquire({region:"a",state:"living",limit:3,host:"h"}).map(x=>x.id),["p1","p2"]);throws(()=>s.schedule({id:"p0",at:4,change:{region:"b"},reason:"travel"}));s.advance(3);equal(s.citizen("p0").state,"infected")});
  test(()=>{const s=fresh();s.advance(3);throws(()=>s.advance(2));throws(()=>s.addCitizen({id:"late",region:"a"}));const p=s.citizen("p0");p.region="b";equal(s.population("a").total,3)});
  return passed;
}

console.log(runTests() + " tests passed");
