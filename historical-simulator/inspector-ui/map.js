const NS="http://www.w3.org/2000/svg";
const elem=(tag,attrs={},text)=>{const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(text!==undefined)e.textContent=text;return e};
const modes={activity:["Recent participant activity",r=>BigInt(r.activity.meals)+BigInt(r.activity.work)+BigInt(r.activity.interactions),"Meal, work and encounter participations (repeat participation counts)"],rate:["Activity per 1,000 present",r=>BigInt(r.present)>0n?(BigInt(r.activity.meals)+BigInt(r.activity.work)+BigInt(r.activity.interactions))*1000n/BigInt(r.present):0n,"Recorded participations per 1,000 currently present citizens, rounded down; not unique individuals"],population:["Living population",r=>BigInt(r.living),"Living citizens currently in each geographic area"],outbreak:["Active outbreak",r=>BigInt(r.affected),"Incubating, ill, infected corpses and reanimated"],hordes:["Reanimated",r=>BigInt(r.reanimated),"Current reanimated population"],movement:["Movement",r=>BigInt(r.activity.departures)+BigInt(r.activity.arrivals),"Departure and arrival participations in the selected window"],work:["Work activity",r=>BigInt(r.activity.work),"Recorded resource-flow worker participations"],daily:["Daily-life activity",r=>BigInt(r.activity.attendance??0)+BigInt(r.activity.ordinaryEncounters??0),"Committed local attendance and ordinary encounter participation"],school:["Education",r=>BigInt(r.activity.school??0),"Students in resolved education encounters"],shopping:["Retail",r=>BigInt(r.activity.shopping??0),"Customers in resolved retail encounters"],leisure:["Recreation",r=>BigInt(r.activity.leisure??0),"Visitors in resolved recreational encounters"],events:["Committed events",r=>BigInt(r.activity.events),"Events anchored in each area, not number of citizens"]};
const palette=["#26333d","#335560","#477b78","#70a78a","#d2ba72","#e58b60","#d65c57"];
const fmt=n=>BigInt(n??0).toLocaleString();
const projection=([lon,lat])=>[(lon+125)*75,(42.5-lat)*95];
const pathOf=f=>f.polygons.map(p=>p.map(r=>r.map((xy,i)=>{const [x,y]=projection(xy);return (i?"L":"M")+x.toFixed(2)+" "+y.toFixed(2)}).join("")+"Z").join("")).join("");
const center=f=>{const p=f.polygons.flat(1).flat(1),xs=p.map(c=>c[0]),ys=p.map(c=>c[1]);return projection([(Math.min(...xs)+Math.max(...xs))/2,(Math.min(...ys)+Math.max(...ys))/2])};
const color=(n,max)=>n===0n||max===0n?palette[0]:palette[1+Math.min(5,Math.floor(Math.log1p(Number(n))/Math.log1p(Number(max))*5))];
const add=(a,b)=>Object.fromEntries(Object.keys(a).map(k=>[k,String(BigInt(a[k])+BigInt(b[k]??0))]));
function aggregate(id,rows,regions){
 const own=rows.find(r=>r.id===id);if(own)return own;
 const below=r=>{for(let p=r.parent;p;){if(p===id)return true;p=regions.find(x=>x.id===p)?.parent}return false};
 const rs=rows.filter(below);if(!rs.length)return null;
 const out={id,name:regions.find(r=>r.id===id)?.name??id,present:"0",living:"0",affected:"0",reanimated:"0",activity:Object.fromEntries(Object.keys(rs[0].activity).map(k=>[k,"0"]))};
 for(const r of rs){for(const k of ["present","living","affected","reanimated"])out[k]=String(BigInt(out[k])+BigInt(r[k]));out.activity=add(out.activity,r.activity)}return out;
}
class ActivityMap{
 #host;#svg;#layer;#geo;#view=[0,0,900,780];#initial=[0,0,900,780];#drag=null;#moved=false;#callback;#title;#legend;
 constructor(host,geometry,onSelect){
  this.#host=host;this.#geo=geometry;this.#callback=onSelect;
  this.#svg=elem("svg",{role:"img","aria-label":"Interactive regional simulation activity map",viewBox:this.#view.join(" "),preserveAspectRatio:"xMidYMid meet",tabindex:0});
  this.#layer=elem("g");this.#svg.append(this.#layer);host.replaceChildren(this.#svg);
  if(geometry){const pts=geometry.features.flatMap(f=>f.polygons.flat(1).flat(1).map(projection)),xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);this.#initial=[Math.min(...xs)-20,Math.min(...ys)-20,Math.max(...xs)-Math.min(...xs)+40,Math.max(...ys)-Math.min(...ys)+40];this.reset()}
  this.#svg.addEventListener("wheel",e=>{e.preventDefault();const p=this.#point(e);this.#zoom(e.deltaY<0?.83:1.2,p)}, {passive:false});
  this.#svg.addEventListener("pointerdown",e=>{if(e.button!==0)return;this.#drag={x:e.clientX,y:e.clientY,view:[...this.#view]};this.#moved=false});
  this.#svg.addEventListener("pointermove",e=>{if(!this.#drag)return;const d=this.#drag,dx=e.clientX-d.x,dy=e.clientY-d.y;if(Math.abs(dx)+Math.abs(dy)>4)this.#moved=true;if(!this.#moved)return;const box=this.#svg.getBoundingClientRect(),scale=Math.max(d.view[2]/box.width,d.view[3]/box.height);this.#view=[d.view[0]-dx*scale,d.view[1]-dy*scale,d.view[2],d.view[3]];this.#apply()});
  for(const k of ["pointerup","pointercancel","pointerleave"])this.#svg.addEventListener(k,()=>this.#drag=null);
  this.#svg.addEventListener("keydown",e=>{if(e.key==="+"||e.key==="="){e.preventDefault();this.zoomIn()}else if(e.key==="-"){e.preventDefault();this.zoomOut()}else if(e.key==="Home"){e.preventDefault();this.reset()}});
 }
 #apply(){this.#svg.setAttribute("viewBox",this.#view.join(" "))}
 #point(e){const p=this.#svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;const q=p.matrixTransform(this.#svg.getScreenCTM().inverse());return [q.x,q.y]}
 #zoom(f,p){const [x,y,w,h]=this.#view;if(w*f<this.#initial[2]/40||w*f>this.#initial[2]*3)return;p??=[x+w/2,y+h/2];this.#view=[p[0]+(x-p[0])*f,p[1]+(y-p[1])*f,w*f,h*f];this.#apply()}
 zoomIn(){this.#zoom(.7)} zoomOut(){this.#zoom(1.43)} reset(){this.#view=[...this.#initial];this.#apply()}
 #target(e,id,tip){e.setAttribute("tabindex","0");e.setAttribute("role","button");e.setAttribute("aria-label",tip);e.append(elem("title",{},tip));e.addEventListener("click",()=>{if(!this.#moved)this.#callback(id)});e.addEventListener("keydown",ev=>{if(ev.key==="Enter"||ev.key===" "){ev.preventDefault();this.#callback(id)}})}
 render(data,regions,{mode="activity",selected="world",routeOverlay=true}={}){
  const [label,value,description]=modes[mode]??modes.activity,rows=data.rows;
  const features=this.#geo?.features??[],points=this.#geo?.points??[],positions=new Map(),entries=[];
  if(features.length){for(const f of features){const r=aggregate(f.id,rows,regions);if(r){positions.set(f.id,center(f));entries.push({id:f.id,r,feature:f})}}
   for(const p of points){const r=aggregate(p.id,rows,regions);if(r){positions.set(p.id,projection(p.coordinate));entries.push({id:p.id,r,point:p})}}
   const county=positions.get("us-ca-06099");if(county)positions.set("stanislaus-remainder",county);
  }else{const n=rows.length;for(const [i,r] of rows.entries()){const a=i*2*Math.PI/n-Math.PI/2,xy=[450+310*Math.cos(a),390+310*Math.sin(a)];positions.set(r.id,xy);entries.push({id:r.id,r,schematic:true})}}
  const max=entries.reduce((n,e)=>value(e.r)>n?value(e.r):n,0n);
  this.#layer.replaceChildren();
  const tip=e=>e.r.name+" · "+label+": "+fmt(value(e.r))+" · present: "+fmt(e.r.present);
  for(const e of entries.filter(x=>x.feature)){const p=elem("path",{d:pathOf(e.feature),fill:color(value(e.r),max),stroke:e.id===selected?"#f9e0a5":"#111b24","stroke-width":e.id===selected?2:0.8,"fill-rule":"evenodd","vector-effect":"non-scaling-stroke",class:"map-area","data-region":e.id});this.#target(p,e.id,tip(e));this.#layer.append(p)}
  if(routeOverlay){const defs=elem("defs"),marker=elem("marker",{id:"arrow",viewBox:"0 0 10 10",refX:8,refY:5,markerWidth:4,markerHeight:4,orient:"auto-start-reverse"});marker.append(elem("path",{d:"M 0 0 L 10 5 L 0 10 z",fill:"#c8dce5"}));defs.append(marker);this.#layer.append(defs);
   for(const r of data.routes){const position=id=>{for(let p=id;p;p=regions.find(z=>z.id===p)?.parent)if(positions.has(p))return positions.get(p);return null};const a=position(r.from),b=position(r.to);if(!a||!b)continue;const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1,offset=1.8,ox=-dy/len*offset,oy=dx/len*offset;const l=elem("line",{x1:a[0]+ox,y1:a[1]+oy,x2:b[0]+ox,y2:b[1]+oy,stroke:r.open?(BigInt(r.reanimated)>0n?"#fb7975":"#b6d8dd"):"#e58b60","stroke-width":BigInt(r.people)>0n?2.4:1,"stroke-dasharray":r.open?"none":"3 3",opacity:BigInt(r.people)>0n?.9:.45,"marker-end":"url(#arrow)","vector-effect":"non-scaling-stroke"});l.append(elem("title",{},r.id+" · "+fmt(r.people)+" in transit · "+fmt(r.food)+" food units"));this.#layer.append(l)}
  }
  for(const e of entries.filter(x=>!x.feature)){const [x,y]=positions.get(e.id),g=elem("g",{class:"map-point","data-region":e.id});g.append(elem("circle",{cx:x,cy:y,r:e.schematic?11:4.5,fill:color(value(e.r),max),stroke:e.id===selected?"#ffe0a3":"#eef5fa","stroke-width":e.id===selected?2.5:1.1,"vector-effect":"non-scaling-stroke"}));if(e.schematic||e.id===selected)g.append(elem("text",{x:x+9,y:y-8,fill:"#f4f7fa","font-size":e.schematic?12:9,"paint-order":"stroke",stroke:"#14212b","stroke-width":2},e.r.name));this.#target(g,e.id,tip(e));this.#layer.append(g)}
  return {label,description,max:String(max),palette,geometry:!!features.length};
 }
}
export {ActivityMap,aggregate,modes};
