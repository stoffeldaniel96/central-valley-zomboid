import { Population } from "./population.mjs";

function int(value,label,min=0,max=0xffffffff){if(!Number.isInteger(value)||value<min||value>max)throw new RangeError(`Invalid ${label}`);return value}

function benchmark(count,regionCount=100){
  int(count,"count",1,0xfffffffe);int(regionCount,"regions",1,count);const regions=Array.from({length:regionCount},(_,i)=>({id:`region-${i}`,count:Math.floor(count/regionCount)+(i<count%regionCount?1:0)}));
  const t0=Date.now(),p=new Population({seed:42,regions}),t1=Date.now();let checksum=0;
  for(let i=0;i<100000;i++){const c=p.citizen(1+((Math.imul(i,2654435761)>>>0)%count));checksum+=c.age}
  const t2=Date.now();let batchCount=0;
  for(const r of regions){const b=p.batch(r.id,0,Math.min(r.count,1000));batchCount+=b.citizens.length;checksum+=b.citizens[0].id}
  const t3=Date.now();return {citizens:count,regions:regionCount,households:p.householdCount,establishments:p.establishmentCount,columnBytes:p.columnBytes,bytesPerCitizen:p.columnBytes/count,buildMs:t1-t0,lookup100kMs:t2-t1,batchCount,batchMs:t3-t2,checksum}
}

const count=Number(process.argv[2]??100000);const regions=Number(process.argv[3]??100);console.log(JSON.stringify({...benchmark(count,regions),processMemory:process.memoryUsage()},null,2));
