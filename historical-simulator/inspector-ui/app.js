import {ActivityMap,aggregate} from "./map.js";
const $=id=>document.getElementById(id);
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=String(text);if(cls)e.className=cls;return e};
const button=(text,fn,cls="link")=>{const b=node("button",text,cls);b.type="button";b.addEventListener("click",()=>act(fn));return b};
const fmt=x=>(typeof x==="bigint"||typeof x==="string"&&/^-?\d+$/.test(x))?BigInt(x).toLocaleString():typeof x==="number"?x.toLocaleString(undefined,{maximumFractionDigits:2}):String(x??"—");
const json=x=>JSON.stringify(x,null,2);
const states=["susceptible","resistant","incubating","ill","dead","infected-corpse","reanimated","destroyed"];
const colors=["#75aeba","#9ac6a0","#ddb86a","#d9905b","#777f88","#ad79b9","#d66e76","#555d68"];
let token,meta,status,region,branch="ordinary",tab="activity",current,busy=false,playing=false,timer=null;
let activityMap,activityData,geometry;let page=null,citizen="",kind="",residueMode="available",rangeState="",site="",historyKind="",expanded=new Set(["world"]),hostLimit="";
const name=id=>meta?.regions.find(r=>r.id===id)?.name??id;
const total=(counts,keys)=>keys.reduce((n,k)=>n+BigInt(counts[k]??0),0n);
const living=c=>total(c,states.slice(0,4));
function message(text="",error=false){$("message").textContent=text;$("message").classList.toggle("error",error)}
async function api(endpoint,params={},post=false){
 const q=new URLSearchParams(Object.entries(params).filter(([,v])=>v!==undefined&&v!==null&&v!=="").map(([k,v])=>[k,String(v)]));
 const response=await fetch("/api/"+endpoint+(post?"":"?"+q),post?{method:"POST",headers:{"Content-Type":"application/json","X-Inspector-Token":token},body:JSON.stringify(params)}:{});
 const result=await response.json();if(!response.ok)throw Error(result.error??"Request failed");return result;
}
function resetPage(){page=null;$("detail").hidden=true}
function pin(){return {branch,revision:current.revision,generation:current.generation}}
function selectRegion(id){if(!status.branches.find(b=>b.branch===branch)?.settled)return;region=id;site="";resetPage();for(let r=meta.regions.find(x=>x.id===id);r;r=meta.regions.find(x=>x.id===r.parent))expanded.add(r.id);return refresh()}
function showDetail(title,value){const d=$("detail");d.hidden=false;d.replaceChildren(node("h2",title),node("pre",json(value)))}
async function eventDetail(id){const d=await api("occurrence",{...pin(),eventId:id});const el=$("detail");el.hidden=false;el.replaceChildren(node("h2","Occurrence #"+id),node("p",d.occurrence.reason),node("h3","Causal predecessors"),table(["Event","Tick","Kind","Reason"],d.causal.map(o=>[button("#"+o.eventId,()=>eventDetail(o.eventId)),o.at,o.kind,o.reason])),node("h3","Committed occurrence"),node("pre",json(d.occurrence)))}
function table(headers,rows){const wrap=node("div",undefined,"scroll"),t=node("table"),head=node("thead"),tr=node("tr");for(const h of headers)tr.append(node("th",h));head.append(tr);t.append(head);const body=node("tbody");for(const row of rows){const r=node("tr");for(const v of row){const c=node("td");if(v instanceof Node)c.append(v);else c.textContent=fmt(v);r.append(c)}body.append(r)}t.append(body);wrap.append(t);if(!rows.length)wrap.append(node("p","No matching entries.","muted"));return wrap}
function field(label,value,onChange,options){const l=node("label",label),input=options?node("select"):node("input");if(options)for(const [id,text] of options){const o=node("option",text);o.value=id;input.append(o)}input.value=value;input.addEventListener("change",()=>act(async()=>{onChange(input.value);resetPage();await renderView()}));l.append(input);return l}
function heading(text,desc){const v=$("view");v.replaceChildren(node("h2",text));if(desc)v.append(node("p",desc,"muted"));return v}
function pager(v,p){const controls=node("div",undefined,"controls");controls.append(node("span","Cursor "+p.next+(p.complete?" · end":""),"muted"),button("First page",async()=>{page=null;await renderView()},""));if(!p.complete)controls.append(button("Next page",async()=>{page={after:p.next,revision:current.revision,generation:current.generation};await renderView()},""));v.append(controls)}
function graph(){const tree=$("tree");tree.replaceChildren();const walk=(id,depth)=>{const r=meta.regions.find(x=>x.id===id),cs=meta.regions.filter(x=>x.parent===id),row=node("div",undefined,"tree-node");row.style.setProperty("--depth",depth);const toggle=button(cs.length?(expanded.has(id)?"▾":"▸"):"·",async()=>{if(expanded.has(id))expanded.delete(id);else expanded.add(id);graph()},"tree-toggle");toggle.disabled=!cs.length;row.append(toggle,button((r?.name??id),()=>selectRegion(id),"tree-row"+(region===id?" active":"")));tree.append(row);if(expanded.has(id))for(const c of cs)walk(c.id,depth+1)};walk("world",0);const synthetic=current?.summary.children.filter(x=>!meta.regions.some(r=>r.id===x))??[];if(synthetic.length){tree.append(node("h3","Runtime containers"));for(const id of synthetic)tree.append(button(id,()=>selectRegion(id),"tree-row"))}}
function renderSummary(){const s=current.summary,c=s.counts;$("regionTitle").textContent=name(region);$("parent").disabled=!s.parent;$("metrics").replaceChildren(...[["Population",s.total],["Living",living(c)],["Reanimated",c.reanimated??0],["Ranges",s.segments],["Authored baseline",current.authored?.population??"—"]].map(([label,value])=>{const e=node("div",undefined,"metric");e.append(node("strong",fmt(value)),node("span",label));return e}));
 const d=$("distribution");d.replaceChildren();const bar=node("div",undefined,"bar"),legend=node("div",undefined,"legend");for(const [i,k] of states.entries()){const n=BigInt(c[k]??0),p=BigInt(s.total)>0n?Number(n*1000000n/BigInt(s.total))/10000:0;const seg=node("span");seg.style.width=p+"%";seg.style.background=colors[i];seg.title=k+": "+fmt(String(n));bar.append(seg);const l=node("span"),key=node("i");key.style.background=colors[i];l.append(key,document.createTextNode(k+" "+fmt(String(n))));legend.append(l)}d.append(bar,legend);
 const ch=$("children");ch.replaceChildren();if(current.children.length){const authored=current.children.filter(x=>meta.regions.some(r=>r.id===x.id)),runtime=current.children.filter(x=>!meta.regions.some(r=>r.id===x.id));for(const [label,items] of [["Administrative children",authored],["Runtime containers",runtime]])if(items.length){ch.append(node("h3",label),table(["Region","Population","Living","Reanimated"],items.map(x=>[button(x.name,()=>selectRegion(x.id)),x.summary.total,String(living(x.summary.counts)),x.summary.counts.reanimated??"0"])))}}}
async function renderView(){
 if(!status.branches.find(b=>b.branch===branch)?.settled)return;
 const q={...pin(),region,...(page??{})};
 if(tab==="activity"){
  const v=heading("What is happening here?","These are committed actions in the selected window, not invented citizen schedules. A citizen can participate more than once; categories overlap.");
  const r=aggregate(region,activityData.rows,meta.regions);
  if(r){v.append(table(["Activity","Count","Meaning"],[["Meals",r.activity.meals,"Recorded nutritional maintenance participations"],["Work",r.activity.work,"Workers participating in recorded resource flows"],["Encounters",r.activity.interactions,"Participants in resolved interactions"],["Departures",r.activity.departures,"People leaving this area"],["Arrivals",r.activity.arrivals,"People entering this area"],["State changes",r.activity.transitions,"Lifecycle or interaction effects"],["Stock events",r.activity.stockEvents,"Resource transactions affecting this area"],["Condition events",r.activity.conditions,"Institutional / environmental condition changes"],["Anchored events",r.activity.events,"Distinct occurrences per leaf; parent sums may count an event at multiple leaves"] ]));}
  else v.append(node("p","This is a runtime transit container. See Flows and Occurrences for its recorded history."));
  v.append(node("h3","Recent area activity"),table(["Area","Present","Meals","Work","Encounters","Departures","Arrivals","Affected"],activityData.rows.filter(x=>region==="world"||region==="us-ca"||x.id===region||(()=>{for(let p=x.parent;p;p=meta.regions.find(z=>z.id===p)?.parent)if(p===region)return true;return false})()).sort((a,b)=>Number(BigInt(b.activity.meals)+BigInt(b.activity.work)-BigInt(a.activity.meals)-BigInt(a.activity.work))).map(x=>[button(x.name,()=>selectRegion(x.id)),x.present,x.activity.meals,x.activity.work,x.activity.interactions,x.activity.departures,x.activity.arrivals,x.affected])));return;
 }
 if(tab==="population"){
  const v=heading("Population and identity ranges","Every range represents existing, persistent citizen identities. Select a range start to inspect one individual.");
  v.append(table(["Membership group","Present population"],Object.entries(current.groups)),node("h3","Compressed identity ranges"));
  const c=node("div",undefined,"controls");c.append(field("State",rangeState,x=>rangeState=x,[["","All states"],...states.map(s=>[s,s])]));v.append(c);const p=await api("ranges",{...q,state:rangeState});v.append(table(["Start ordinal","Exclusive end","State","Region","Count"],p.ranges.map(r=>[button(r.start,async()=>{citizen=r.start;tab="citizen";resetPage();await renderView();tabs()}),r.end,r.state,button(name(r.region),()=>selectRegion(r.region)),String(BigInt(r.end)-BigInt(r.start))])));pager(v,p);
  if(current.capacity)v.append(node("h3","Authored living capacity (not host admission)"),table(["Living","Capacity","Excess"],[[current.capacity.living,current.capacity.limit,current.capacity.excess]]));
  const audit=await api("capacity",pin());v.append(node("h3","Geographic capacity audit"),node("p","Uncovered living (including transit): "+fmt(audit.audit.uncoveredLiving)+" · total excess: "+fmt(audit.audit.excess)));return;
 }
 if(tab==="routes"){
  const v=heading("Directed flows","Actual committed travel lanes and stock, not simulated map icons. Connections are authored, not a complete road network."),p=await api("routes",q);
  v.append(table(["Route","Origin → destination","Access","Mode / lane","People in transit","Reanimated","Food"],p.routes.flatMap(r=>r.lanes.map(l=>[r.id,name(r.from)+" → "+name(r.to),r.condition.value?"Open":"Closed",button(l.mode,()=>selectRegion(l.id)),l.summary.total,l.summary.counts.reanimated??"0",l.food]))));return;
 }
 if(tab==="institutions"){
  const v=heading("Institutional activity","Observed staffing and actual stocks; a condition is not an inferred physical facility.");v.append(table(["Resource","Amount","Last occurrence"],current.resources.map(r=>[r.id,r.amount,r.lastEvent?button("#"+r.lastEvent,()=>eventDetail(r.lastEvent)):"Initial stock"])),table(["Condition","Value","Last occurrence"],current.conditions.map(c=>[c.id,c.value?"True":"False",c.lastEvent?button("#"+c.lastEvent,()=>eventDetail(c.lastEvent)):"Initial condition"])),node("h3","Authored operating parameters"),node("pre",json(current.authored?.model??null)));
  const p=await api("occurrences",{...q,kind:"resource-flow"});v.append(node("h3","Resource-flow occurrences"),eventTable(p.occurrences));pager(v,p);return;
 }
 if(tab==="history"){
  const v=heading("Committed occurrences","Filtered by historical geographic anchors, including descendants. Sparse pages may need additional cursor advances.");const c=node("div",undefined,"controls");c.append(field("Kind",historyKind,x=>historyKind=x,[["","All kinds"],...["transition","transfer","activity","interaction","resource-flow","condition","group-change","detail","residue-change"].map(k=>[k,k])]));v.append(c);const p=await api("occurrences",{...q,kind:historyKind});v.append(eventTable(p.occurrences));pager(v,p);return;
 }
 if(tab==="residue"){
  const v=heading("Independent residue discovery","Browse records by exact historical region or authored site, independently of selecting an occurrence. Parent regions do not automatically include descendant sites.");
  const c=node("div",undefined,"controls");c.append(field("Discovery mode",residueMode,x=>residueMode=x,[["available","Currently available"],["historical","Historical provenance"]]),field("Record kind",kind,x=>kind=x,[["","All records"],...["stock-record","service-record","movement-record","population-record","interaction-record"].map(x=>[x,x])]),field("Site (optional)",site,x=>site=x));v.append(c);
  const p=await api("residue",{...q,site,kind,mode:residueMode});v.append(table(["Sequence","Tick","Kind","Site","Occurrence","Record"],p.residue.map(r=>[r.sequence,r.at,r.kind,r.site,button("#"+r.eventId,()=>eventDetail(r.eventId)),button("Trace",async()=>{const x=await api("trace",{...pin(),region:r.region,site:r.site,id:r.id});showDetail("Residue "+r.sequence,x)})])));pager(v,p);return;
 }
 if(tab==="citizen"){
  const v=heading("Persistent citizen investigation","Select an ordinal from a range, or enter any exact world-relative ordinal. No individual records are synthesized for display.");
  const c=node("div",undefined,"controls"),input=node("input");input.value=citizen;input.placeholder="Citizen ordinal";input.setAttribute("aria-label","Citizen ordinal");c.append(input,button("Find citizen",async()=>{citizen=input.value;resetPage();await renderView()},""));v.append(c);if(!citizen)return;const p=await api("citizen",{...q,id:citizen});
  v.append(table(["Ordinal","Current region","State","Membership"],[[p.entity.ordinal,button(name(p.entity.region),()=>selectRegion(p.entity.region)),p.entity.state,p.groups.join(", ")||"Unassigned / unknown"] ]));
  if(p.transit)v.append(node("p","In transit: "+name(p.transit.from)+" → "+name(p.transit.to)+". Exact position along the route is not modeled."));
  v.append(node("h3","Most recent recorded participation"));
  if(p.recent)v.append(eventTable([p.recent]),node("p","Recorded at tick "+p.recent.at+"; this is not a claim about the citizen's current action.","muted"));
  else v.append(node("p",p.recentSearchComplete?"No recorded participation yet.":"No participation found in the newest 2,000 events; browse earlier history below.","muted"));
  v.append(node("h3","Committed participant history"),eventTable(p.events));pager(v,p);return;
 }
 if(tab==="compare"){
  const v=heading("Ordinary / Knox comparison","Branches share a committed prefix. Compare only aligned ticks for meaningful differences.");if(!status.branches.some(b=>b.branch==="knox")){v.append(node("p","Fork Knox from a settled ordinary tick using the selected geographic leaf."));return}
  const p=await api("compare",{region});v.append(node("p","Ordinary tick "+p.ordinary.time+" · Knox tick "+p.knox.time+(p.aligned?" · aligned":" · NOT aligned"),p.aligned?"good":"bad"),table(["State","Ordinary","Knox","Knox − ordinary"],states.map(k=>[k,p.ordinary.summary.counts[k]??"0",p.knox.summary.counts[k]??"0",p.delta[k]??"0"])),node("h3","Shared prefix"),node("pre",json(p.prefix)));return;
 }
 if(tab==="provenance"){
  const v=heading("Authored geography and provenance","Observed, derived and assumed inputs remain distinguishable.");v.append(node("pre",json(meta.audit)),node("h3","Selected authored region"),node("pre",json(current.authored)),table(["Source","Kind","Reference","Description"],meta.sources.map(s=>[s.id,s.kind,s.reference,s.description])),node("h3","Fictional scenario policy"),node("pre",json(meta.policy)));return;
 }
 if(tab==="performance"){
  const v=heading("Performance instrumentation","Process-wide memory; timing includes scheduler and settled historical archive work. Counters reset after restoring a bookmark or imported checkpoint.");const b=status.branches.find(x=>x.branch===branch);v.append(table(["Metric","Value"],Object.entries({...b.metrics,...status.memory,events:b.events,residue:b.archive?.residue,segments:b.summary?.segments})),node("h3","Lifecycle index counters"),node("pre",json(b.lifecycle)),node("h3","Next scheduled activation"),node("pre",json(b.nextActivation)));return;
 }
}
function eventTable(es){return table(["Event","Tick","Kind","Reason","Anchors"],es.map(e=>[button("#"+e.eventId,()=>eventDetail(e.eventId)),e.at,e.kind,e.reason,e.anchors?.map(a=>a.region).join(", ")??""]))}
function tabs(){for(const b of document.querySelectorAll("[data-tab]"))b.setAttribute("aria-selected",String(b.dataset.tab===tab))}
async function renderMap(){
 if(!activityMap||!status.branches.find(b=>b.branch===branch)?.settled)return;
 activityData=await api("activity",{...pin(),window:$("mapWindow").value});
 const l=activityMap.render(activityData,meta.regions,{mode:$("mapMode").value,selected:region,routeOverlay:$("mapRoutes").checked});
 const legend=$("mapLegend");legend.replaceChildren(node("span","0"));for(const color of l.palette){const sw=node("i");sw.style.background=color;legend.append(sw)}legend.append(node("span",fmt(l.max)+" max · log color scale"));
 $("mapHint").textContent=l.description+" · ticks "+activityData.from+"–"+activityData.through+" · "+(l.geometry?"County polygons include their city populations; city dots are reference locations, not additive.":"Schematic layout: no geographic geometry for this dataset.")+" Only "+activityData.coverage.connectedAreas+" of "+activityData.coverage.areas+" population areas have authored routes. Click an area to inspect it. Scroll to zoom; drag to pan.";
 const totals=$("activityTotals");const a=activityData.summary;totals.replaceChildren(...[["Present in areas",activityData.present],["In transit",activityData.transit],["Meal participations",a.meals],["Work participations",a.work],["Encounter participations",a.interactions],["Connected areas",activityData.coverage.connectedAreas+" / "+activityData.coverage.areas]].map(([label,value])=>{const e=node("div",undefined,"metric");e.append(node("strong",fmt(value)),node("span",label));return e}));
}
async function refresh(){
 status=await api("status");const bs=status.branches;const select=$("branch");select.replaceChildren(...bs.map(b=>{const o=node("option",b.branch);o.value=b.branch;return o}));if(!bs.some(b=>b.branch===branch))branch="ordinary";select.value=branch;
 const b=bs.find(x=>x.branch===branch);$("status").textContent=branch+" · tick "+b.time+" / "+status.horizon+" · "+(b.settled?"settled":"processing");$("fork").disabled=playing||!b.settled||branch!=="ordinary"||bs.length>1||!meta.regions.find(r=>r.id===region)?.model||b.complete;
 $("step").disabled=playing||b.complete;$("play").disabled=playing||b.complete;$("pause").disabled=!playing;
 const m=$("marks"),selected=m.value;m.replaceChildren(node("option","Timeline bookmarks"));m.firstChild.value="";for(const mark of status.marks){const o=node("option",mark.name+" · "+mark.branches.map(x=>x.branch+":"+x.time).join(" / "));o.value=mark.name;m.append(o)}m.value=selected;
 $("extend").disabled=playing||bs.some(x=>!x.settled)||status.horizon>=10000;$("reset").disabled=playing;$("mark").disabled=playing||bs.some(x=>!x.settled);$("export").disabled=$("mark").disabled;$("rewind").disabled=playing;$("import").disabled=playing;
 for(const tabButton of document.querySelectorAll("[data-tab]"))tabButton.disabled=!b.settled;
 if(!b.settled){$("mapHint").textContent="Map shows the previous settled observation; finish this tick to update it.";$("detail").hidden=true;$("parent").disabled=true;$("view").replaceChildren(node("p","Work budget exhausted mid-tick. Advance again to finish the current boundary.","muted"));return}
 if(page&&(page.generation!==status.generation||page.revision!==b.revision))resetPage();
 current=await api("region",{branch,region});graph();renderSummary();await renderMap();await renderView();
}
async function advance(){const result=await api("advance",{branch,ticks:Number($("ticks").value),budget:Number($("budget").value)},true);resetPage();await refresh();if(result.complete)stop();message("Processed "+fmt(result.used)+" work units; "+result.completed+" completed tick(s).")}
function stop(){playing=false;clearTimeout(timer);timer=null;$("pause").disabled=true;const complete=status?.branches.find(x=>x.branch===branch)?.complete;$("play").disabled=!!complete;$("step").disabled=!!complete}
async function loop(){if(!playing)return;await act(advance);if(playing)timer=setTimeout(loop,Number($("speed").value))}
async function act(fn){if(busy)return;busy=true;document.body.dataset.busy="true";try{await fn()}catch(e){stop();message(e.message,true)}finally{busy=false;document.body.dataset.busy="false"}}
$("branch").addEventListener("change",()=>act(async()=>{stop();branch=$("branch").value;resetPage();await refresh()}));
$("step").addEventListener("click",()=>act(advance));$("play").addEventListener("click",()=>{if(busy||playing)return;playing=true;$("play").disabled=true;$("step").disabled=true;$("pause").disabled=false;loop()});$("pause").addEventListener("click",()=>{stop();act(refresh)});
$("fork").addEventListener("click",()=>act(async()=>{await api("fork",{region,count:$("seed").value},true);branch="knox";resetPage();await refresh();message("Knox fork created from the settled ordinary prefix.")}));
$("parent").addEventListener("click",()=>act(()=>selectRegion(current.summary.parent)));
$("mark").addEventListener("click",()=>act(async()=>{await api("mark",{name:$("markName").value},true);await refresh();message("Checkpoint bookmarked.")}));
$("rewind").addEventListener("click",()=>act(async()=>{stop();await api("rewind",{name:$("marks").value},true);resetPage();await refresh();message("Restored bookmarked timeline.")}));
$("export").addEventListener("click",()=>act(async()=>{const encoded=await api("checkpoint"),url=URL.createObjectURL(new Blob([encoded],{type:"application/json"})),a=node("a");a.href=url;a.download=meta.dataset+"-inspector.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}));
$("import").addEventListener("change",()=>act(async()=>{stop();const f=$("import").files[0];if(f){await api("restore",{encoded:await f.text()},true);resetPage();await refresh();message("Checkpoint restored.")}$("import").value=""}));
$("extend").addEventListener("click",()=>act(async()=>{stop();const r=await api("extend",{ticks:Number($("runLength").value)},true);resetPage();await refresh();message("Extended both branches to tick "+r.horizon+".")}));
$("reset").addEventListener("click",()=>act(async()=>{if(!confirm("Reset the simulation and clear in-memory bookmarks? Export first to retain history."))return;stop();await api("reset",{horizon:Number($("runLength").value)},true);branch="ordinary";resetPage();await refresh();message("New ordinary run at tick zero.")}));
for(const id of ["mapMode","mapWindow","mapRoutes"])$(id).addEventListener("change",()=>act(async()=>{await renderMap();if(tab==="activity")await renderView()}));
$("zoomIn").addEventListener("click",()=>activityMap.zoomIn());$("zoomOut").addEventListener("click",()=>activityMap.zoomOut());$("zoomReset").addEventListener("click",()=>activityMap.reset());
for(const b of document.querySelectorAll("[data-tab]"))b.addEventListener("click",()=>act(async()=>{tab=b.dataset.tab;resetPage();tabs();await renderView()}));
await act(async()=>{token=(await api("session")).token;meta=await api("metadata");const g=await fetch("/california-map.json").then(r=>r.ok?r.json():null).catch(()=>null);geometry=g?.dataset===meta.dataset?g:null;activityMap=new ActivityMap($("activityMap"),geometry,id=>act(()=>selectRegion(id)));region=meta.regions.some(r=>r.id==="turlock")?"turlock":meta.regions.find(r=>r.model)?.id??"world";for(let r=meta.regions.find(x=>x.id===region);r;r=meta.regions.find(x=>x.id===r.parent))expanded.add(r.id);$("dataset").textContent=meta.dataset+" · "+meta.referenceDate;await refresh()});
