let feedCategory="all";
import {ActivityMap,aggregate} from "./map.js";
const $=id=>document.getElementById(id);
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=String(text);if(cls)e.className=cls;return e};
const button=(text,fn,cls="link")=>{const b=node("button",text,cls);b.type="button";b.addEventListener("click",()=>act(fn));return b};
const fmt=x=>(typeof x==="bigint"||typeof x==="string"&&/^-?\d+$/.test(x))?BigInt(x).toLocaleString():typeof x==="number"?x.toLocaleString(undefined,{maximumFractionDigits:2}):String(x??"—");
const json=x=>JSON.stringify(x,null,2);
const states=["susceptible","resistant","incubating","ill","dead","infected-corpse","reanimated","destroyed"];
const colors=["#75aeba","#9ac6a0","#ddb86a","#d9905b","#777f88","#ad79b9","#d66e76","#555d68"];
let token,meta,status,region,branch="ordinary",tab="activity",current,busy=false,playing=false,timer=null;
let activityMap,activityData,geometry,localData;let page=null,citizen="",kind="",residueMode="available",rangeState="",site="",historyKind="",expanded=new Set(["world"]),hostLimit="";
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
const localConfig=()=>meta.localActivity?.find(c=>c.city===region||c.homes.includes(region)||c.places.some(p=>p.id===region||p.lane===region));
async function inspectPresent(id){
 const p=await api("ranges",{...pin(),region:id,limit:1});
 if(!p.ranges.length){message("No citizens currently present in this container.");return}
 citizen=p.ranges[0].start;tab="citizen";resetPage();tabs();await renderView();$("view").scrollIntoView({block:"start"});
}
const weekdays=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
let householdHome=null,householdAfter="0";
function inspectCitizen(id){citizen=String(id);tab="citizen";resetPage();tabs();return renderView()}
function inspectHouseholds(home){householdHome=home;householdAfter="0";tab="households";resetPage();tabs();return renderView().then(()=>$("view").scrollIntoView({block:"start"}))}
function schoolMap(places){
 const refs=places.filter(p=>p.reference);if(!refs.length)return null;
 const wrap=node("div",undefined,"local-geography");
 wrap.append(node("h3","School reference locations"),node("p","Geographic point positions from the reference directory. Circle color and size reflect actual simulated occupancy; enrollment and schedules are synthetic. Residential pools and streets are not mapped.","muted"));
 const ns="http://www.w3.org/2000/svg",make=(tag,attrs={},text)=>{const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(text!==undefined)e.textContent=text;return e};
 const svg=make("svg",{viewBox:"0 0 620 460",role:"group","aria-label":"Interactive geographic school reference points"});
 const minX=Math.min(...refs.map(p=>p.reference.lon))-.008,maxX=Math.max(...refs.map(p=>p.reference.lon))+.008,minY=Math.min(...refs.map(p=>p.reference.lat))-.008,maxY=Math.max(...refs.map(p=>p.reference.lat))+.008;
 const x=lon=>45+530*(lon-minX)/(maxX-minX),y=lat=>35+390*(maxY-lat)/(maxY-minY);
 for(let j=0;j<5;j++){const u=j/4,l=minX+(maxX-minX)*u,a=minY+(maxY-minY)*u;svg.append(make("line",{x1:x(l),x2:x(l),y1:35,y2:425,stroke:"#344651","stroke-dasharray":"3 5"}),make("line",{x1:45,x2:575,y1:y(a),y2:y(a),stroke:"#344651","stroke-dasharray":"3 5"}),make("text",{x:x(l),y:443,"text-anchor":"middle",fill:"#91a5b1","font-size":10},l.toFixed(3)),make("text",{x:40,y:y(a)+3,"text-anchor":"end",fill:"#91a5b1","font-size":10},a.toFixed(3)))}
 svg.append(make("text",{x:585,y:20,fill:"#d6e2e9","font-size":12,"text-anchor":"middle"},"N ↑"));
 for(const p of refs){const px=x(p.reference.lon),py=y(p.reference.lat),count=Number(p.present),g=make("g",{tabindex:0,role:"button","data-place":p.id,"aria-label":p.name+" · "+fmt(p.present)+" present",class:"school-map-point"}),radius=count?Math.min(21,6+Math.sqrt(count)/3):5;
  g.append(make("circle",{cx:px,cy:py,r:radius,fill:count?"#79cbd6":"#334b5a",opacity:0.85,stroke:p.id===region?"#fff":"#20303b","stroke-width":p.id===region?3:1}),make("title",{},p.name+" · "+fmt(p.present)+" present"),make("text",{x:px,y:py-radius-5,"text-anchor":"middle",fill:"#e5edf2","font-size":10},p.name.replace(/ Elementary.*| Middle School| High School| Two-Way Immersion Academy/,"")));
  g.addEventListener("click",()=>act(()=>selectRegion(p.id)));g.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();act(()=>selectRegion(p.id))}});svg.append(g)
 }wrap.append(svg);return wrap
}
function placeCard(r,caption,extra,capacity){
 const e=node("div",undefined,"place-card"+(r.id===region?" selected":""));
 const head=node("div",undefined,"place-heading");head.append(button(r.name,()=>selectRegion(r.id)),node("strong",fmt(r.present)));e.append(head,node("p",caption,"muted"));
 const bar=node("div",undefined,"place-bar"),fill=node("span"),max=BigInt(capacity??r.assigned??r.present);fill.style.width=(max>0n?Math.min(100,Number(BigInt(r.present)*1000n/max)/10):0)+"%";bar.append(fill);e.append(bar,node("p",extra,"place-detail"));
 const b=button("Inspect a present citizen",()=>inspectPresent(r.id),"");b.disabled=BigInt(r.present)===0n;e.append(b);if(r.households)e.append(button("Browse "+fmt(r.households.households)+" households",()=>inspectHouseholds(r.id),""));return e;
}
async function renderLocal(){
 const c=localConfig(),panel=$("localPanel");panel.hidden=!c;if(!c){localData=null;return}
 const d=await api("local",{...pin(),city:c.city,window:$("mapWindow").value});localData=d;
 const top=node("div",undefined,"heading"),left=node("div");left.append(node("p","DETAILED CITY PILOT","eyebrow"),node("h2",name(c.city)+" · daily life"),node("p",d.version===2?"Illustrative weekly cycle; inferred household and attendance assignments. School reference locations are sourced.":"Illustrative 24-tick day. Place pools and schedules are synthetic; movements and activities are committed.","muted"));top.append(left,node("strong","Day "+d.day+(d.version===2?" · "+weekdays[d.weekday]:"")+" · tick "+String(d.phase).padStart(2,"0")+"/"+d.dayTicks,"local-clock"));panel.replaceChildren(top);
 const ruler=node("div",undefined,"day-ruler");for(let t=0;t<d.dayTicks;t++){const b=node("span",t%3===0?String(t):"",t===d.phase?"now":"");b.title="Phase "+t;ruler.append(b)}panel.append(ruler);if(d.version===2){const week=node("div",undefined,"week-ruler");for(const [idx,label] of weekdays.entries())week.append(node("span",label,idx===d.weekday?"now":""));panel.append(week)}
 const homes=d.homes.reduce((n,r)=>n+BigInt(r.present),0n),sites=d.places.reduce((n,r)=>n+BigInt(r.present),0n),transit=d.lanes.reduce((n,r)=>n+BigInt(r.present),0n);
 const cards=node("div",undefined,"metrics");for(const [label,value] of [["In residential pools",homes],["At activity destinations",sites],["In local transit",transit],["City population",d.citySummary.total]]){const x=node("div",undefined,"metric");x.append(node("strong",fmt(value)),node("span",label));cards.append(x)}panel.append(cards,node("p","Population occupancy schematic — not a street map. Select any pool or citizen to inspect exact simulation state.","muted"));
 if(d.commerce){
  const grocery=node("section",undefined,"commerce-panel");grocery.append(node("h3",d.acquisition?.stock==="food"?"Residential grocery economy":"Residential "+d.acquisition.label.toLowerCase()+" economy"),node("p","Demand emerges from shared residential stock. Purchases are finite in-kind transfers, not individual household budgets or monetary transactions.","muted"));
  const sums=(rows,f)=>rows.reduce((n,r)=>n+BigInt(f(r)),0n),stores=d.places.filter(p=>p.purpose===d.acquisition.destinationPurpose);
  const metrics=node("div",undefined,"metrics");
  for(const [label,value] of [["Residential "+d.acquisition.stock+" stock",sums(d.homes,h=>h.stock)],["Shopping intentions",sums(d.homes,h=>h.activity.shoppingIntentions)],["Checkout attempts",sums(stores,p=>p.activity.checkoutAttempts)],["Unfulfilled checkouts",sums(stores,p=>p.activity.checkoutUnfulfilled)],[d.acquisition.label+" delivered home",sums(d.homes,h=>h.activity.acquisitionDelivered)],[d.acquisition.label+" currently carried",sums(stores,p=>p.cargo)]]){const x=node("div",undefined,"metric");x.append(node("strong",fmt(value)),node("span",label));metrics.append(x)}
  if(d.commerce.version===2){const policy=node("details");policy.append(node("summary","Configured motivation and force channels"),node("p","The following pressures and constraints are declarative, not hardcoded grocery behavior. An intention records projected improvement; actual service may still fail.","muted"),table(["Force","Channel","Metric","Band","Weight"],d.commerce.motivation.forces.map(f=>[f.id,f.channel,f.metric,(f.lower??"—")+" / "+(f.upper??"—"),f.weight??1])),node("pre",json({activation:d.commerce.motivation.activation,tradeoff:d.commerce.motivation.tradeoff,measurements:d.commerce.measurements,siteOverrides:d.commerce.siteOverrides??{}})));grocery.append(policy)}
  grocery.append(metrics,node("h3","Store inventory and deliveries"),table(["Store","Stock / target","Checkout attempts","Completed","Unfulfilled","Supplier access"],stores.map(p=>[p.name,fmt(p.stock)+" / "+fmt(p.stockTarget),p.activity.checkoutAttempts,p.activity.shopping,p.activity.checkoutUnfulfilled,button(p.deliveryOpen?"Interrupt deliveries":"Resume deliveries",async()=>{const r=await api("commerce-supply",{branch,place:p.id,open:!p.deliveryOpen},true);message("Supply change scheduled at tick "+r.scheduledAt+". Advance to apply it.");})])));
  grocery.append(node("p","Supply controls are explicit experimental interventions, applied on the next tick. Inventory is in abstract conserved units.","muted"),node("h3","Residential demand and delivery"),table(["Residential pool","Stock / target","Shopping intentions","Delivered"],d.homes.map(h=>[button(h.name,()=>selectRegion(h.id)),fmt(h.stock)+" / "+fmt(h.stockTarget),h.activity.shoppingIntentions,h.activity.acquisitionDelivered])));panel.append(grocery)
 }
 if(d.coordination){
  const competition=node("section",undefined,"commerce-panel"),sum=(key)=>d.homes.reduce((n,h)=>n+BigInt(h.activity[key]??0),0n);
  competition.append(node("h3","Competing local opportunities"),node("p","Scheduled commitments and acquisition offers share exact available residents, destination capacity and outstanding demand. The scores are reference policy projections, not private thoughts.","muted"),table(["Window statistic","Count"],[["Coordinated participant commitments",fmt(sum("coordinatedParticipants"))],["Committed batches",fmt(sum("coordinationBatches"))],["Batches with overlapping alternatives",fmt(sum("contestedBatches"))],...(d.coordination.differentiation?[["Differentiated commitment batches",fmt(sum("differentiatedBatches"))],["Participants in differentiated batches",fmt(sum("differentiatedParticipants"))]]:[])]));
  const weights=node("details");weights.append(node("summary","Cross-opportunity policy weights"),table(["Role","Purpose","Scale"],[["Acquisition",d.acquisition.label,d.coordination.acquisitionWeight],...d.coordination.policies.map(p=>[p.role,p.purpose,p.weight])]));competition.append(weights,button("Inspect competing intentions",async()=>{tab="feed";feedCategory="competition";resetPage();tabs();await selectRegion(d.city)},""));panel.append(competition);
 }
 if(d.social){
  const p=node("section",undefined,"commerce-panel");
  p.append(node("h3","Interpersonal contacts and reports"),node("p","Sparse, explicit pair contacts and received reports. Co-location alone does not establish a relationship or shared knowledge.","muted"),table(["Measurement","Count"],[["Distinct contact pairs",fmt(d.social.ties)],["Committed contacts",fmt(d.social.contacts)],["Report holders",fmt(d.social.reportHolders)],["Retained reports",fmt(d.social.reports)]]),button("Inspect interpersonal contacts",async()=>{tab="feed";feedCategory="social";resetPage();tabs();await selectRegion(d.city)},""));panel.append(p);
 }
 if(d.coordination?.representatives){const p=node("section",undefined,"commerce-panel");p.append(node("h3","Individual representative opportunities"),node("p","Configured role-bound opportunities are evaluated for available individuals. Acceptance permits restocking but cannot restore an externally disrupted relationship or guarantee fulfillment.","muted"),table(["Policy","Represented organization","Role","Relationship","Required report"],d.coordination.representatives.policies.map(r=>[r.id,r.organization,r.role,r.relationship,r.requiresReport?r.requiresReport.topic+" · "+(r.requiresReport.value?"accepted":"not accepted")+" · hops "+r.requiresReport.minHops+"–"+r.requiresReport.maxHops+" · age ≤ "+r.requiresReport.maxSourceAge+" ticks":"None"])));panel.append(p)}
 if(d.associations){
  const p=node("section",undefined,"commerce-panel");p.append(node("h3","Voluntary associations"),node("p","Dynamically founded groups retain their identity after dissolution. Membership changes are individual actions; no legal ownership or independent agency is implied.","muted"),table(["Association","Purpose","Members","Status","Founding occurrence"],d.associations.map(g=>[g.name+" · "+g.id,g.purpose,fmt(g.count),g.status,String(g.foundingEvent)])));panel.append(p);
 }
 if(d.epistemic?.length){
  const p=node("section",undefined,"commerce-panel");p.append(node("h3","Individual information availability"),node("p","Read-only report admissibility checks, not a complete action feasibility check or inferred beliefs.","muted"),table(["Policy","Citizen","Available at facility","Report status","Source age"],d.epistemic.map(x=>[x.policy,String(x.actor),x.available?"Yes":"No",x.assessment.reason,x.assessment.sourceAge===undefined?"—":String(x.assessment.sourceAge)])));panel.append(p);
 }
 if(d.authority){
  const p=node("section",undefined,"commerce-panel");p.append(node("h3","Delegated organizational authority"),node("p","Actual staff identities hold scoped roles. Availability requires a living eligible holder at an accessible assigned facility. This panel is read-only; scenario interventions do not exercise delegated authority.","muted"),table(["Organization / role","Facility","Individual","Available","Permissions"],d.authority.flatMap(a=>a.holders.map(h=>[a.organization+" · "+a.role,name(a.facility),String(h.id),h.available?"Yes":"No",a.permissions.join(", ")]))));if(d.authority.some(a=>a.delegation))p.append(node("h4","Mutable role membership"),table(["Organization / role","Facility","Holders / limit","Permitted changes","Last membership event"],d.authority.filter(a=>a.delegation).map(a=>[a.organization+" · "+a.role,name(a.facility),a.holders.length+" / "+a.delegation.maxHolders,["appoint","revoke","resign"].filter(k=>a.delegation[k]).join(", "),a.lastMembershipEvent??"—"])));panel.append(p);
 }
 if(d.organizations){
  const p=node("section",undefined,"commerce-panel"),signal=(kind,id,active)=>async()=>{const r=await api("organization-signal",{branch,city:d.city,kind,id,active},true);message("Organization change scheduled at tick "+r.scheduledAt+". Advance to apply.");};
  p.append(node("h3","Organizations and facilities"),node("p","Reference organizations retain their identity and assigned workforce when facility access or a supply relationship is interrupted. Facility stocks remain in place; no legal ownership is inferred.","muted"));
  for(const o of d.organizations.organizations){p.append(node("h4",o.name+" · "+o.identity),node("p",fmt(o.assigned)+" assigned staff · "+o.accessibleFacilities+" / "+o.facilities.length+" accessible facilities"),table(["Facility","Assigned","Present","Access"],o.facilities.map(f=>[name(f.id),fmt(f.assigned),fmt(f.present),button(f.accessible?"Interrupt facility access":"Restore facility access",signal("facility",f.id,!f.accessible))])))}
  p.append(table(["Supplier","Customer","Resource","Customer acceptance","External availability"],d.organizations.supplies.map(r=>[r.supplier,r.customer,r.resource,r.accepted===undefined?"Legacy combined permission":r.accepted?"Accepted":"Not accepted",button(r.active?"Interrupt supply relationship":"Restore supply relationship",signal("supply",r.id,!r.active))])),button("Inspect organizational changes",async()=>{tab="feed";feedCategory="organizations";resetPage();tabs();await selectRegion(d.city)},""));panel.append(p);
 }
 if(d.institutions){
  const p=node("section",undefined,"commerce-panel");p.append(node("h3","Institutional service capacity"),node("p","Committed staffing outcomes change persistent capacity accounting. Current staff and inventory still constrain actual service. Capacity points are not money or physical supplies.","muted"),table(["Institution / place","Readiness","Impairment","Throughput factor","Service channels"],d.institutions.map(x=>[x.id+" · "+name(x.place),(Number(x.ready)/10000).toFixed(2)+"%",(Number(x.impaired)/10000).toFixed(2)+"%",(Number(x.throughput)/10000).toFixed(2)+"%",x.channels.join(", ")])),button("Inspect institutional changes",async()=>{tab="feed";feedCategory="institutions";resetPage();tabs();await selectRegion(d.city)},""));panel.append(p);
 }
 if(d.obligationCycles){
  const p=node("section",undefined,"commerce-panel"),rows=[...d.homes,...d.places,...d.lanes],sum=k=>rows.reduce((n,r)=>n+BigInt(r.activity[k]??0),0n);
  p.append(node("h3","Obligation deadlines"),node("p","Administrative assessments compare opening rosters with committed fulfillment. Missing fulfillment is not evidence of a voluntary refusal.","muted"),table(["Window outcome (assessed in city)","People"],[["Fulfilled",fmt(sum("obligationsFulfilled"))],["Missed",fmt(sum("obligationsMissed"))],["Cancelled",fmt(sum("obligationsCancelled"))]]),table(["Pending cycle","Assigned place","Due tick","Roster","Credited"],d.obligationCycles.map(o=>[o.id,name(o.place),String(o.due),fmt(o.roster),fmt(o.credited)])),button("Inspect obligation assessments",async()=>{tab="feed";feedCategory="obligations";resetPage();tabs();await selectRegion(d.city)},""));panel.append(p);
 }
 if(d.temporal){
  const t=node("section",undefined,"commerce-panel");t.append(node("h3","Temporal force measurements"),node("p","Exact range-backed state with lazy elapsed-time drift. Actual recorded participation changes only the participants' values. "+(d.coordination?.differentiation?"Exact joint-value cohorts guide temporal opportunity allocation.":"Group averages guide opportunity allocation.")+" These values are not psychological diagnoses.","muted"),table(["Field","Explicit identities","Sparse segments"],d.temporal.fields.map(f=>[f.id,fmt(f.explicitIdentities),fmt(f.segments)])),table(["Field / assignment","Population","Mean","Minimum","Maximum"],d.temporal.groups.map(g=>[g.field+" · "+name(g.place)+" · "+g.role,fmt(g.count),g.value===null?"—":g.value.toFixed(3),g.min===null?"—":g.min.toFixed(3),g.max===null?"—":g.max.toFixed(3)])));panel.append(t);
 }
 const geographic=schoolMap(d.places);if(geographic)panel.append(geographic);
 const grid=node("div",undefined,"place-grid");const h=node("section",undefined,"place-column"),p=node("section",undefined,"place-column");h.append(node("h3","Residential pools"),...d.homes.map(r=>placeCard(r,fmt(r.atHome)+" assigned residents currently home",fmt(r.assigned)+" assigned residents · "+fmt(r.activity.meals)+" meal participations",r.assigned)));
 p.append(node("h3","Destinations"),...d.places.map(r=>{const visitors=r.visitorStart!==null?fmt(r.visitorPresent)+(d.acquisition&&r.purpose===d.acquisition.destinationPurpose?" nonstaff occupants · ":" visitors · "):"";const e=placeCard(r,fmt(r.staffPresent)+" assigned staff present · "+visitors+(r.alert?"Emergency alert":r.days&&!r.days.includes(d.weekday)?"Scheduled closed":"No alert"),fmt(r.activity.attendance)+" attendance · "+fmt(BigInt(r.activity.school)+BigInt(r.activity.shopping)+BigInt(r.activity.leisure))+" visitor participations",r.capacity);const lane=button(fmt(r.lanePresent)+" in transit to/from this pool",()=>selectRegion(r.lane));e.append(lane);if(r.days)e.append(node("p","Staff: "+r.days.map(x=>weekdays[x]).join(" ")+" · depart "+r.start+" / return "+r.end+(r.visitorStart!==null?" · visitors "+r.visitorDays.map(x=>weekdays[x]).join(" ")+" at "+r.visitorStart:""),"muted"));return e}));grid.append(h,p);panel.append(grid);
 const schedule=node("details"),summary=node("summary","Declared daily schedule and committed participation");schedule.append(summary,table(["Destination","Staff departure / return","Visitor departure","Staff present / assigned","Recent attendance","Recent visitors"],d.places.map(r=>[r.name,r.start+" / "+r.end,r.visitorStart??"—",fmt(r.staffPresent)+" / "+fmt(r.staffAssigned),r.activity.attendance,String(BigInt(r.activity.school)+BigInt(r.activity.shopping)+BigInt(r.activity.leisure))])));panel.append(schedule);
}
function showHousehold(h){const d=$("detail");d.hidden=false;d.replaceChildren(node("h2",h.id),node("p",fmt(h.atHome)+" / "+fmt(h.count)+" members at assigned home · inferred membership"),table(["Citizen","Age class","Current location","State"],h.members.map(m=>[button(String(m.ordinal),()=>inspectCitizen(m.ordinal)),m.age,name(m.region),m.state])));d.scrollIntoView({block:"start"})}
function renderSummary(){const s=current.summary,c=s.counts;$("regionTitle").textContent=name(region);$("parent").disabled=!s.parent;$("metrics").replaceChildren(...[["Population",s.total],["Living",living(c)],["Reanimated",c.reanimated??0],["Ranges",s.segments],["Authored baseline",current.authored?.population??"—"]].map(([label,value])=>{const e=node("div",undefined,"metric");e.append(node("strong",fmt(value)),node("span",label));return e}));
 const d=$("distribution");d.replaceChildren();const bar=node("div",undefined,"bar"),legend=node("div",undefined,"legend");for(const [i,k] of states.entries()){const n=BigInt(c[k]??0),p=BigInt(s.total)>0n?Number(n*1000000n/BigInt(s.total))/10000:0;const seg=node("span");seg.style.width=p+"%";seg.style.background=colors[i];seg.title=k+": "+fmt(String(n));bar.append(seg);const l=node("span"),key=node("i");key.style.background=colors[i];l.append(key,document.createTextNode(k+" "+fmt(String(n))));legend.append(l)}d.append(bar,legend);
 const ch=$("children");ch.replaceChildren();if(current.children.length){const authored=current.children.filter(x=>meta.regions.some(r=>r.id===x.id)),runtime=current.children.filter(x=>!meta.regions.some(r=>r.id===x.id));for(const [label,items] of [["Administrative children",authored],["Runtime containers",runtime]])if(items.length){ch.append(node("h3",label),table(["Region","Population","Living","Reanimated"],items.map(x=>[button(x.name,()=>selectRegion(x.id)),x.summary.total,String(living(x.summary.counts)),x.summary.counts.reanimated??"0"])))}}}
async function renderView(){
 if(!status.branches.find(b=>b.branch===branch)?.settled)return;
 const q={...pin(),region,...(page??{})};
 if(tab==="activity"){
  const v=heading("What is happening here?","These are committed actions in the selected window, not invented citizen schedules. A citizen can participate more than once; categories overlap.");
  const r=aggregate(region,activityData.rows,meta.regions);
  if(r){v.append(table(["Activity","Count","Meaning"],[["Meals",r.activity.meals,"Recorded nutritional maintenance participations"],["Work",r.activity.work,"Workers participating in recorded resource flows"],["Shift attendance",r.activity.attendance,"Actual local assigned attendance"],["Education",r.activity.school,"Students in resolved co-located sessions"],["Retail",r.activity.shopping,"Customers in resolved staff-supported encounters"],["Recreation",r.activity.leisure,"Visitors in resolved recreational encounters"],["Ordinary encounters",r.activity.ordinaryEncounters,"Co-located ordinary service and social participations"],["Encounters",r.activity.interactions,"Participants in resolved interactions"],["Departures",r.activity.departures,"People leaving this area"],["Arrivals",r.activity.arrivals,"People entering this area"],["State changes",r.activity.transitions,"Lifecycle or interaction effects"],["Stock events",r.activity.stockEvents,"Resource transactions affecting this area"],["Condition events",r.activity.conditions,"Institutional / environmental condition changes"],["Anchored events",r.activity.events,"Distinct occurrences per leaf; parent sums may count an event at multiple leaves"] ]));}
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
  const c=node("div",undefined,"controls");c.append(field("Discovery mode",residueMode,x=>residueMode=x,[["available","Currently available"],["historical","Historical provenance"]]),field("Record kind",kind,x=>kind=x,[["","All records"],...["stock-record","service-record","movement-record","population-record","interaction-record","activity-record","encounter-record"].map(x=>[x,x])]),field("Site (optional)",site,x=>site=x));v.append(c);
  const p=await api("residue",{...q,site,kind,mode:residueMode});v.append(table(["Sequence","Tick","Kind","Site","Occurrence","Record"],p.residue.map(r=>[r.sequence,r.at,r.kind,r.site,button("#"+r.eventId,()=>eventDetail(r.eventId)),button("Trace",async()=>{const x=await api("trace",{...pin(),region:r.region,site:r.site,id:r.id});showDetail("Residue "+r.sequence,x)})])));pager(v,p);return;
 }
 if(tab==="households"){
  const v=heading("Persistent household membership","Synthetic baseline households reconcile to occupied housing and group-quarters counts. Current membership may change; family relationships, dwelling and tenure are not inferred.");
  const c=localConfig()??meta.localActivity?.find(x=>x.version===2),homes=c?.homes??[];
  if(!c||c.version!==2){v.append(node("p","Household detail is available in the weekly profile."));return}
  if(!homes.includes(householdHome))householdHome=homes[0];
  v.append(field("Residence pool",householdHome,x=>{householdHome=x;householdAfter="0"},homes.map(id=>[id,name(id)])));
  const p=await api("households",{...pin(),home:householdHome,after:householdAfter,limit:12});
  v.append(node("p",fmt(p.households.length)+" households on page · "+fmt(p.householdPopulation)+" baseline household residents · "+fmt(p.groupQuarters)+" baseline group-quarters residents","muted"));
  v.append(table(["Household","Members","In origin residence pool","Inspect members"],p.households.map(h=>[h.id,h.count,h.atHome,button("View",()=>showHousehold(h))])));
  const controls=node("div",undefined,"controls");controls.append(button("First page",async()=>{householdAfter="0";await renderView()},""));if(!p.complete)controls.append(button("Next page",async()=>{householdAfter=p.next;await renderView()},""));v.append(controls);return;
 }
 if(tab==="feed"){
  const v=heading("Historical activity feed","Readable projections of committed activity, not authored scenes or inferred private thoughts. Counts represent participation batches.");
  const c=node("div",undefined,"controls"),select=node("select");select.setAttribute("aria-label","Activity feed category");
  for(const [value,label] of [["all","All meaningful activity"],["commerce","Commerce"],["movement","Movement"],["daily-life","Daily life"],["conditions","Conditions"],["competition","Competing intentions"],["obligations","Obligation assessments"],["institutions","Institutional changes"],["organizations","Organizational changes"],["social","Interpersonal contacts"]]){const opt=node("option",label);opt.value=value;select.append(opt)}select.value=feedCategory;
  select.addEventListener("change",()=>act(async()=>{feedCategory=select.value;resetPage();await renderView()}));c.append(select);v.append(c);
  const p=await api("feed",{...pin(),region,category:feedCategory,before:page??undefined,limit:25});
  for(const r of p.rows){const item=node("article",undefined,"feed-entry");item.append(node("p","Tick "+r.at+" · "+r.category,"muted"),node("h3",r.headline),node("p",r.summary),button("Occurrence #"+r.eventId,()=>eventDetail(r.eventId),""));v.append(item)}
  if(!p.rows.length)v.append(node("p","No matching committed activity in this bounded scan.","muted"));
  const nav=node("div",undefined,"controls");nav.append(button("Latest",async()=>{page=null;await renderView()},""));if(!p.complete)nav.append(button("Older activity",async()=>{page=p.nextBefore;await renderView()},""));v.append(nav);return;
 }
 if(tab==="citizen"){
  const v=heading("Persistent citizen investigation","Select an ordinal from a range, or enter any exact world-relative ordinal. No individual records are synthesized for display.");
  const c=node("div",undefined,"controls"),input=node("input");input.value=citizen;input.placeholder="Citizen ordinal";input.setAttribute("aria-label","Citizen ordinal");c.append(input,button("Find citizen",async()=>{citizen=input.value;resetPage();await renderView()},""));v.append(c);if(!citizen)return;const p=await api("citizen",{...q,id:citizen});
  v.append(table(["Ordinal","Current region","State","Membership"],[[p.entity.ordinal,button(name(p.entity.region),()=>selectRegion(p.entity.region)),p.entity.state,p.groups.join(", ")||"Unassigned / unknown"] ]));
  if(p.local){v.append(node("h3","Daily-life assignments"),table(["Assignment","Place"],[["Residence",p.local.home?button(name(p.local.home),()=>selectRegion(p.local.home)):"Not assigned"],...p.local.assignments.map(a=>[a.role+" · "+a.purpose,button(name(a.place),()=>selectRegion(a.place))])]));if(p.local.place&&p.entity.region===p.local.place.lane)v.append(node("p","Currently in a local journey lane for "+p.local.place.purpose+"."));}
  if(p.household){const h=p.household;v.append(node("h3","Household / group quarters"));if(h.kind==="household"){v.append(node("p",h.id+" · "+fmt(h.atHome)+" of "+fmt(h.count)+" members in the origin residence pool"),table(["Citizen","Age class","Current location","State"],h.members.map(m=>[button(String(m.ordinal),()=>inspectCitizen(m.ordinal)),m.age,name(m.region),m.state])))}else if(h.kind==="unattached")v.append(node("p","No current household membership. Physical location and routine assignment are separate."));else v.append(node("p","Assigned to "+name(h.home)+" group quarters ("+fmt(h.groupQuartersPopulation)+" residents). No individual household is inferred."));}
  if(p.associations?.length)v.append(node("h3","Voluntary association memberships"),table(["Association","Purpose","Founding occurrence"],p.associations.map(g=>[g.name+" · "+g.id,g.purpose,String(g.foundingEvent)])));
  if(p.social?.length){v.append(node("h3","Interpersonal evidence"));for(const s of p.social){v.append(node("h4",name(s.city)),table(["Other citizen","Contacts","First / last occurrence"],s.contacts.map(t=>[String(t.other),fmt(t.contacts),t.firstEvent+" / "+t.lastEvent])),table(["Report topic","Reported state","Source","Received via","Hops"],s.reports.map(r=>[r.topic,r.value?"Accepted":"Not accepted",String(r.sourceEvent),r.from===null?"Own action":"Citizen #"+r.from,String(r.hops)])))}}
  if(p.authority?.length)v.append(node("h3","Delegated roles"),table(["Organization","Role","Facility","Available","Permissions"],p.authority.map(a=>[a.organization,a.role,name(a.facility),a.available?"Yes":"No",a.permissions.join(", ")])));
  if(p.affiliations?.length)v.append(node("h3","Organization affiliations"),table(["Organization","Assigned facility"],p.affiliations.map(a=>[a.organization,name(a.facility)])));
  if(p.temporal)v.append(node("h3","Temporal force measurements"),table(["Field","Current measurement"],p.temporal.map(f=>[f.id,f.value===null?"—":f.value.toFixed(3)])));
  if(p.transit)v.append(node("p","In transit: "+name(p.transit.from)+" → "+name(p.transit.to)+". Exact position along the route is not modeled."));
  v.append(node("h3","HE → COGR realization context"),node("p","Inspect or export the grounding packet for this identity. This is host-side evidence, not a generated mind or a memory graph.","muted"));
  const realization=await api("realization",{...pin(),id:citizen,limit:12}),rc=realization.context;
  v.append(table(["Realization field","Value"],[["Stable identity",rc.identity.key],["Eligible living entity",rc.eligibility.living?"Yes":"No"],["Cognitive continuity",rc.cognitiveContinuity.status],["Unresolved domains",rc.initialization.unresolved.join(", ")],["Historical evidence",rc.evidence.records.length+" records on page; "+(rc.evidence.complete?"complete":"more history may exist")]]));
  const controls=node("div",undefined,"controls");
  controls.append(button("Inspect realization packet",()=>showDetail("HE realization context",rc),""),
   button("Export realization JSON",()=>{const blob=new Blob([json(rc)],{type:"application/json"}),url=URL.createObjectURL(blob),a=node("a");a.href=url;a.download="he-realization-"+rc.identity.ordinal+".json";a.click();URL.revokeObjectURL(url)},""));
  v.append(controls);
  v.append(node("h3","Most recent recorded participation"));
  if(p.recent)v.append(eventTable([p.recent]),node("p","Recorded at tick "+p.recent.at+"; this is not a claim about the citizen's current action.","muted"));
  else v.append(node("p",p.recentSearchComplete?"No recorded participation yet.":"No participation found in the newest 2,000 events; browse earlier history below.","muted"));
  const evidence=node("section",undefined,"commerce-panel");v.append(evidence);await renderCitizenEvidence(evidence,citizen);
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
async function renderCitizenEvidence(panel,id,cursor=null){
 const response=await api("citizen-history",{...pin(),id,cursor,limit:24,indexBudget:2048,scan:2048}),p=response.page;
 panel.replaceChildren(node("h3","Indexed citizen history"),node("p","Direct participation and recorded relevance are distinct. Source occurrences and causal predecessors remain authoritative.","muted"));
 if(response.context?.classification==="deterministic-contextual-elaboration"){
  const c=response.context,f=c.fields;panel.append(node("h4","Generated personal context (not historical evidence)"),table(["Field","Context"],[["Name",f.givenName+" "+f.familyName],["Birth date",f.birthDate],["Age at reference date",f.ageAtReference],["Policy",c.policy],["Source",c.source]]));
 }else panel.append(node("p","No personal name or age elaboration is enabled for this identity.","muted"));
 if(response.profile.accounts.length)panel.append(node("h4","Current personally titled accounts"),table(["Account","Unit","Opening","Current balance"],response.profile.accounts.map(a=>[a.id,a.unit,a.opening,a.balance])));
 panel.append(node("p","Pinned through occurrence "+p.through+" · covered through "+p.next+" · "+p.candidatesExamined+" candidates examined · "+p.indexedThisPage+" newly indexed","muted"));
 panel.append(table(["Occurrence","Tick","Relevance","Mechanism","Typed evidence","Causal sources"],p.rows.map(r=>{
  const fact=node("div");fact.append(node("span",r.facts.map(f=>f.kind).join(", ")||"Recorded role"),button("Inspect evidence",()=>{
   const d=$("detail");d.hidden=false;d.replaceChildren(node("h2","Citizen evidence · occurrence #"+r.eventId),node("p",r.classification),button("Open committed occurrence",()=>eventDetail(r.eventId)),table(["Counterparty","Connection"],r.relations.map(x=>[button(String(x.other),()=>inspectCitizen(x.other)),x.kind])),node("pre",json(r)));d.scrollIntoView({block:"start"});
  }));const causes=node("div");for(const cause of r.causes.slice(0,8))causes.append(button("#"+cause,()=>eventDetail(cause)));if(r.causes.length>8)causes.append(node("span","… "+(r.causes.length-8)+" more in source"));
  return [button("#"+r.eventId,()=>eventDetail(r.eventId)),r.at,r.classification,r.mechanism.id,fact,causes];
 })));
 if(!p.rows.length&&!p.complete)panel.append(node("p","No matching evidence in this bounded step. Continue to advance the index or history frontier.","muted"));
 const controls=node("div",undefined,"controls");controls.append(button("First evidence page",()=>renderCitizenEvidence(panel,id),""));if(!p.complete)controls.append(button("Next evidence page",()=>renderCitizenEvidence(panel,id,p.cursor),""));else controls.append(node("span","Pinned history complete","muted"));panel.append(controls);
 if(response.summary)panel.append(node("h4","Complete recorded-history summary"),node("pre",json(response.summary)));
}
function eventTable(es){return table(["Event","Tick","Kind","Reason","Anchors"],es.map(e=>[button("#"+e.eventId,()=>eventDetail(e.eventId)),e.at,e.kind,e.reason,e.anchors?.map(a=>a.region).join(", ")??""]))}
function tabs(){for(const b of document.querySelectorAll("[data-tab]"))b.setAttribute("aria-selected",String(b.dataset.tab===tab))}
async function renderMap(){
 if(!activityMap||!status.branches.find(b=>b.branch===branch)?.settled)return;
 activityData=await api("activity",{...pin(),window:$("mapWindow").value});
 const l=activityMap.render(activityData,meta.regions,{mode:$("mapMode").value,selected:region,routeOverlay:$("mapRoutes").checked});
 const legend=$("mapLegend");legend.replaceChildren(node("span","0"));for(const color of l.palette){const sw=node("i");sw.style.background=color;legend.append(sw)}legend.append(node("span",fmt(l.max)+" max · log color scale"));
 $("mapHint").textContent=l.description+" · ticks "+activityData.from+"–"+activityData.through+" · "+(l.geometry?"County polygons include their city populations; city dots are reference locations, not additive.":"Schematic layout: no geographic geometry for this dataset.")+" Only "+activityData.coverage.connectedAreas+" of "+activityData.coverage.areas+" population areas have authored routes. Click an area to inspect it. Scroll to zoom; drag to pan.";
 const totals=$("activityTotals");const a=activityData.summary;totals.replaceChildren(...[["Present in areas",activityData.present],["Regional transit",activityData.regionalTransit],["Local transit",activityData.localTransit],["Meal participations",a.meals],["Work participations",a.work],["Encounter participations",a.interactions],["Connected areas",activityData.coverage.connectedAreas+" / "+activityData.coverage.areas]].map(([label,value])=>{const e=node("div",undefined,"metric");e.append(node("strong",fmt(value)),node("span",label));return e}));
}
async function refresh(){
 status=await api("status");const bs=status.branches;const select=$("branch");select.replaceChildren(...bs.map(b=>{const o=node("option",b.branch);o.value=b.branch;return o}));if(!bs.some(b=>b.branch===branch))branch="ordinary";select.value=branch;
 const b=bs.find(x=>x.branch===branch);$("status").textContent=branch+" · tick "+b.time+" / "+status.horizon+" · "+(b.settled?"settled":"processing");$("fork").disabled=playing||!b.settled||branch!=="ordinary"||bs.length>1||(!meta.regions.find(r=>r.id===region)?.model&&!meta.localActivity?.some(c=>c.city===region))||b.complete;
 $("step").disabled=playing||b.complete;$("play").disabled=playing||b.complete;$("pause").disabled=!playing;
 const m=$("marks"),selected=m.value;m.replaceChildren(node("option","Timeline bookmarks"));m.firstChild.value="";for(const mark of status.marks){const o=node("option",mark.name+" · "+mark.branches.map(x=>x.branch+":"+x.time).join(" / "));o.value=mark.name;m.append(o)}m.value=selected;
 $("extend").disabled=playing||bs.some(x=>!x.settled)||status.horizon>=10000;$("reset").disabled=playing;$("mark").disabled=playing||bs.some(x=>!x.settled);$("export").disabled=$("mark").disabled;$("rewind").disabled=playing;$("import").disabled=playing;
 for(const tabButton of document.querySelectorAll("[data-tab]"))tabButton.disabled=!b.settled;
 if(!b.settled){$("mapHint").textContent="Map shows the previous settled observation; finish this tick to update it.";$("detail").hidden=true;$("parent").disabled=true;$("view").replaceChildren(node("p","Work budget exhausted mid-tick. Advance again to finish the current boundary.","muted"));return}
 if(page&&(page.generation!==status.generation||page.revision!==b.revision))resetPage();
 current=await api("region",{branch,region});graph();renderSummary();await renderMap();await renderLocal();await renderView();
}
async function advance(){const result=await api("advance",{branch,ticks:Number($("ticks").value),budget:Number($("budget").value)},true);resetPage();await refresh();if(result.complete)stop();message("Processed "+fmt(result.used)+" work units; "+result.completed+" completed tick(s).")}
function stop(){
 playing=false;clearTimeout(timer);timer=null;$("pause").disabled=true;
 const bs=status?.branches,b=bs?.find(x=>x.branch===branch);$("play").disabled=!!b?.complete;$("step").disabled=!!b?.complete;
 // Pause may be clicked during a refresh, after playback controls were
 // rendered but before act() releases its busy lock. Restore controls
 // from the latest authoritative snapshot even in that case.
 if(!b)return;
 const unsettled=bs.some(x=>!x.settled);
 $("extend").disabled=unsettled||status.horizon>=10000;$("reset").disabled=false;$("mark").disabled=unsettled;$("export").disabled=unsettled;$("rewind").disabled=false;$("import").disabled=false;
 $("fork").disabled=!b.settled||branch!=="ordinary"||bs.length>1||(!meta.regions.find(r=>r.id===region)?.model&&!meta.localActivity?.some(c=>c.city===region))||b.complete;
}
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
for(const id of ["mapMode","mapWindow","mapRoutes"])$(id).addEventListener("change",()=>act(async()=>{await renderMap();await renderLocal();if(tab==="activity")await renderView()}));
$("zoomIn").addEventListener("click",()=>activityMap.zoomIn());$("zoomOut").addEventListener("click",()=>activityMap.zoomOut());$("zoomReset").addEventListener("click",()=>activityMap.reset());
for(const b of document.querySelectorAll("[data-tab]"))b.addEventListener("click",()=>act(async()=>{tab=b.dataset.tab;resetPage();tabs();await renderView()}));
await act(async()=>{token=(await api("session")).token;meta=await api("metadata");const g=await fetch("/california-map.json").then(r=>r.ok?r.json():null).catch(()=>null);geometry=g&&(g.dataset===meta.dataset||g.features.every(f=>meta.regions.some(r=>r.id===f.id&&r.kind==="county")))?g:null;activityMap=new ActivityMap($("activityMap"),geometry,id=>act(()=>selectRegion(id)));region=meta.regions.some(r=>r.id==="turlock")?"turlock":meta.regions.find(r=>r.model)?.id??"world";for(let r=meta.regions.find(x=>x.id===region);r;r=meta.regions.find(x=>x.id===r.parent))expanded.add(r.id);$("dataset").textContent=meta.dataset+" · "+meta.referenceDate;await refresh()});
