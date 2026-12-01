// H2 compact immutable population baseline; no host dependencies.

function int(value,label,min=0,max=0xffffffff){if(!Number.isInteger(value)||value<min||value>max)throw new RangeError(`Invalid ${label}`);return value}

function hash(seed,text){let h=seed>>>0;for(let i=0;i<text.length;i++){h=Math.imul(h^text.charCodeAt(i),16777619)}h^=h>>>16;h=Math.imul(h,0x7feb352d);h^=h>>>15;h=Math.imul(h,0x846ca68b);return (h^(h>>>16))>>>0}

function random(seed){let x=seed>>>0;return ()=>{x=(x+0x6d2b79f5)|0;let t=Math.imul(x^(x>>>15),1|x);t^=t+Math.imul(t^(t>>>7),61|t);return ((t^(t>>>14))>>>0)/4294967296}}

function planHousehold(draw,remaining){const v=draw();let n,adults;if(v<.28){n=1;adults=1}else if(v<.57){n=2;adults=2}else if(v<.87){n=3+Math.floor(draw()*3);adults=2}else{n=3+Math.floor(draw()*2);adults=n}n=Math.min(n,remaining);return [n,Math.min(n,adults)]}

function findStart(starts,id){let lo=0,hi=starts.length-1;while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(starts[mid]<=id)lo=mid;else hi=mid-1}return lo}

class Population {
  #seed; #age; #placement; #regions=[]; #byRegion=new Map(); #establishments=[null]; #households=0;
  constructor({seed,regions,workCapacity=50,schoolCapacity=300}){
    this.#seed=int(seed,"seed");int(workCapacity,"workCapacity",1);int(schoolCapacity,"schoolCapacity",1);
    if(!Array.isArray(regions)||!regions.length)throw new Error("Regions required");
    let total=0;const seen=new Set();
    for(const r of regions){if(typeof r.id!=="string"||!r.id.trim()||seen.has(r.id))throw new Error("Invalid or duplicate region");seen.add(r.id);total+=int(r.count,"count",1);int(total,"total",1,0xfffffffe)}
    this.#age=new Uint8Array(total);this.#placement=new Uint32Array(total);
    let offset=0;
    for(const input of regions){
      const {id,count}=input,hs=hash(seed,`households:${id}`),dem=random(hash(seed,`demographics:${id}`));
      let draw=random(hs),remaining=count,nh=0;while(remaining){const [n]=planHousehold(draw,remaining);remaining-=n;nh++}
      const starts=new Uint32Array(nh+1);starts[nh]=count;
      const region={id,count,offset,starts,householdOffset:this.#households,workers:0,students:0,workplaces:0,schools:0};
      this.#regions.push(region);this.#byRegion.set(id,region);this.#households+=nh;
      draw=random(hs);let local=0,work=null,school=null;
      for(let h=0;h<nh;h++){
        starts[h]=local;const [n,adults]=planHousehold(draw,count-local);
        for(let j=0;j<n;j++){
          const index=offset+local+j;
          let age;
          if(j<adults){age=n>adults?25+Math.floor(dem()*30):18+Math.floor(dem()*73)}
          else{age=Math.floor(dem()*18)}
          this.#age[index]=age;
          const student=age>=6&&age<18,worker=age>=18&&age<65&&dem()<.78;
          if(student){if(!school||school.occupied===school.capacity){school=this.#newEstablishment(id,"school",schoolCapacity);region.schools++}school.occupied++;region.students++;this.#placement[index]=school.id}
          else if(worker){if(!work||work.occupied===work.capacity){work=this.#newEstablishment(id,"work",workCapacity);region.workplaces++}work.occupied++;region.workers++;this.#placement[index]=work.id}
        }
        local+=n;
      }
      offset+=count;
    }
  }
  #newEstablishment(region,kind,capacity){const e={id:this.#establishments.length,region,kind,capacity,occupied:0};this.#establishments.push(e);return e}
  get size(){return this.#age.length}
  get householdCount(){return this.#households}
  get establishmentCount(){return this.#establishments.length-1}
  get columnBytes(){return this.#age.byteLength+this.#placement.byteLength+this.#regions.reduce((n,r)=>n+r.starts.byteLength,0)}
  #regionFor(id){int(id,"citizen id",1,this.size);let lo=0,hi=this.#regions.length-1;while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(this.#regions[mid].offset<id)lo=mid;else hi=mid-1}return this.#regions[lo]}
  #read(id,r){const local=id-1-r.offset,house=findStart(r.starts,local),age=this.#age[id-1],establishmentId=this.#placement[id-1]||null;return {id,homeRegion:r.id,householdId:r.householdOffset+house+1,age,establishmentId,role:establishmentId?this.#establishments[establishmentId].kind:"home"}}
  citizen(id){return this.#read(id,this.#regionFor(id))}
  establishment(id){int(id,"establishment id",1,this.establishmentCount);return {...this.#establishments[id]}}
  region(id){const r=this.#byRegion.get(id);if(!r)throw new Error("Unknown region");return {id:r.id,count:r.count,households:r.starts.length-1,workers:r.workers,students:r.students,workplaces:r.workplaces,schools:r.schools,firstCitizen:r.offset+1}}
  household(id){int(id,"household id",1,this.#households);let lo=0,hi=this.#regions.length-1;while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(this.#regions[mid].householdOffset<id)lo=mid;else hi=mid-1}const r=this.#regions[lo],h=id-1-r.householdOffset;return {id,region:r.id,members:Array.from({length:r.starts[h+1]-r.starts[h]},(_,i)=>this.#read(r.offset+r.starts[h]+i+1,r))}}
  batch(regionId,after=0,limit=1000){const r=this.#byRegion.get(regionId);if(!r)throw new Error("Unknown region");int(after,"cursor",0,r.count);int(limit,"limit",1);const end=Math.min(r.count,after+limit);return {citizens:Array.from({length:end-after},(_,i)=>this.#read(r.offset+after+i+1,r)),next:end,complete:end===r.count}}
  routine(id){const c=this.citizen(id);if(c.role==="home")return [];const start=c.role==="school"?480: [360,480,540,840][hash(this.#seed,`shift:${id}`)%4];return [{minute:start,place:"establishment",establishmentId:c.establishmentId},{minute:start+(c.role==="school"?420:480),place:"home",householdId:c.householdId}]}
}

export { Population };
