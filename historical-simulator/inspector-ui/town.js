const $=id=>document.getElementById(id);
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=String(text);if(cls)e.className=cls;return e};
const btn=(label,fn)=>{const b=node("button",label,"link");b.type="button";b.addEventListener("click",()=>act(fn));return b};
let token,state,cursor=null,activeActor=null,busy=false;
const pin=()=>({generation:state.generation,revision:state.revision});
async function api(name,params={},post=false){
 const q=new URLSearchParams(Object.entries(params).filter(([,v])=>v!==null&&v!==undefined).map(([k,v])=>[k,String(v)]));
 const r=await fetch("/api/"+name+(post?"":"?"+q),post?{method:"POST",headers:{"Content-Type":"application/json","x-inspector-token":token},body:JSON.stringify(params)}:undefined);
 const d=await r.json();if(!r.ok)throw Error(d.error??"Request failed");return d;
}
function controls(){for(const id of ["reset","advance","corridor","inspect","next"])$(id).disabled=busy||((id==="corridor"||id==="inspect"||id==="next")&&!state?.settled)}
async function act(fn){if(busy)return;busy=true;controls();$("message").textContent="";try{await fn()}catch(e){$("message").textContent=e.message}finally{busy=false;controls()}}
function table(headers,rows){const wrap=node("div",undefined,"scroll"),t=node("table"),head=node("thead"),hr=node("tr");for(const h of headers)hr.append(node("th",h));head.append(hr);t.append(head);const body=node("tbody");for(const r of rows){const tr=node("tr");for(const v of r){const td=node("td");if(v instanceof Node)td.append(v);else td.textContent=String(v??"—");tr.append(td)}body.append(tr)}t.append(body);wrap.append(t);return wrap}
const details=x=>node("pre",JSON.stringify(x,null,2));
function clearDetails(){cursor=null;activeActor=null;for(const id of ["householdView","citizenView","occurrenceView"])$(id).replaceChildren();$("next").hidden=true}
function render(s){
 state=s;clearDetails();$("townStatus").textContent="Tick "+s.time+" / "+s.horizon+(s.settled?" · settled":" · continue pending work");$("target").min=s.time;$("target").max=s.horizon;if(Number($("target").value)<Number(s.time))$("target").value=s.time;
 $("corridor").textContent=s.corridorOpen?"Close corridor":"Reopen corridor";
 const metrics=$("metrics"),view=$("townSummary");metrics.replaceChildren();view.replaceChildren();
 const a=s.summary;if(!a){view.append(node("p","No inspection until the current tick settles."));return}
 for(const [label,value] of [["Population",a.population],["Occurrences",a.events],["Produced",a.produced],["Consumed",a.consumed],["Recorded food demand",a.food.demand],["Recorded food shortfall",a.food.shortfall],["Wages paid",a.paid],["Wage arrears",a.outstanding],["Recurring claims unpaid",a.finance?.outstanding],["Freight lots sold",a.freight?.sold],["Freight in transit",a.freight?.cargo]]){const x=node("div",undefined,"metric");x.append(node("strong",value),node("span",label));metrics.append(x)}
 view.append(node("p","Conservation: "+Object.entries(a.checks).map(([k,v])=>k+" "+(v?"✓":"FAIL")).join(" · ")),node("h3","Households"),table(["Household","Members","Cash","Pantry","Consumed"],a.households.map(h=>[btn(h.id,()=>household(h.id)),h.size,h.balance,h.pantry,h.consumed])),node("h3","Employers"),table(["Employer","Cash","Raw stock","Output stock","Earned wages"],a.employers.map(e=>[e.id,e.balance,e.raw,e.stock,e.earned])),node("h3","Merchants"),table(["Merchant","Cash","Stock","Sold"],a.merchants.map(m=>[m.id,m.balance,m.stock,m.sold])));
}
async function household(id){const d=await api("town-household",{...pin(),id}),h=d.household;$("householdView").replaceChildren(node("h3",id),table(["Citizen","Location","Age class"],h.members.map(m=>[btn(String(m.ordinal),()=>inspect(String(m.ordinal))),m.region,m.age])),details({economic:d.economic,food:d.food}))}
async function occurrence(eventId){const d=await api("town-occurrence",{...pin(),eventId}),e=d.occurrence;$("occurrenceView").replaceChildren(node("h3","#"+e.eventId+" · "+e.reason),...e.causes.map(id=>btn("Cause #"+id,()=>occurrence(id))),details(e))}
async function explain(id,eventId){
 const d=await api("town-decision-explanation",{...pin(),id,eventId}),e=d.explanation,v=$("occurrenceView");
 v.replaceChildren(node("h3","Explanation · citizen "+id+" · #"+eventId),node("p",e.classification),node("p",e.selected===null?(e.policy?"Completed evaluation: no eligible selection":"No recorded selected choice"):"Selected: "+e.selected),node("p",e.limitations.join(" · ")),...e.context.sources.map(s=>btn("Source #"+s.eventId+" · "+s.mechanism,()=>occurrence(s.eventId))),details(e));
}
async function inspect(id,more=false){
 if(!more){cursor=null;activeActor=id;$("actor").value=id;$("citizenView").replaceChildren()}
 const d=await api("town-citizen-history",{...pin(),id,cursor:more?cursor:null,limit:30,scan:2048,indexBudget:2048}),v=$("citizenView");
 if(!more)v.append(node("h3","Citizen "+id),details({profile:d.profile,context:d.context}));
 const p=d.page;v.append(node("p",p.complete?"History complete":"Bounded page; continue for additional evidence."),table(["Occurrence","Tick","Classification","Mechanism","Explanation"],p.rows.map(r=>[btn("#"+r.eventId,()=>occurrence(r.eventId)),r.at,r.classification,r.mechanism?.id??"—",r.roles?.length?btn("Explain",()=>explain(id,r.eventId)):"—"])));
 cursor=p.cursor;$("next").hidden=p.complete;
}
$("reset").addEventListener("click",()=>act(async()=>{render(await api("town-reset",{households:Number($("households").value),days:Number($("days").value)},true));$("target").value=Math.min(24,Number(state.horizon))}));
$("advance").addEventListener("click",()=>act(async()=>render(await api("town-advance",{...pin(),target:Number($("target").value),budget:Number($("budget").value)},true))));
$("corridor").addEventListener("click",()=>act(async()=>render(await api("town-corridor",{...pin(),open:!state.corridorOpen},true))));
$("inspect").addEventListener("click",()=>act(()=>inspect($("actor").value)));
$("next").addEventListener("click",()=>act(()=>inspect(activeActor,true)));
act(async()=>{token=(await api("session")).token;const s=await api("town-status");$("households").value=s.controls.households;$("days").value=s.controls.days;render(s)});
