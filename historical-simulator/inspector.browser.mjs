import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {parseGeography} from "./geography.mjs";
import {refineLocalCity} from "./local-pilot.mjs";
import {refineWeeklyCity} from "./weekly-pilot.mjs";
import {refineCommerceCity} from "./commerce-pilot.mjs";
import {refineCompetitionCity,readCoordinationTemplate} from "./competition-pilot.mjs";
import {SimulatorInspector} from "./inspector.mjs";
import {createInspectorServer} from "./inspector-server.mjs";
const {chromium}=await import(pathToFileURL(process.env.INSPECTOR_PLAYWRIGHT).href);
const data=parseGeography(readFileSync(new URL("./california-2020.geography.json",import.meta.url),"utf8"));
const i=new SimulatorInspector(data,{horizon:36}),server=createInspectorServer(i);
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const browser=await chromium.launch({headless:true});const errors=[];
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on("pageerror",e=>errors.push(e.message));
 await page.goto("http://127.0.0.1:"+server.address().port);
 const idle=()=>page.waitForFunction(()=>document.body.dataset.busy==="false");
 const wait=async text=>{await page.getByText(text,{exact:true}).first().waitFor({state:"visible"});await idle()};
 await wait("Turlock");await wait("72,740");await page.locator("#view h2").filter({hasText:"What is happening here?"}).waitFor();await idle();
 assert.equal(await page.locator("#activityMap path.map-area").count(),58);const fitted=await page.locator("#activityMap svg").getAttribute("viewBox");await page.locator("#zoomIn").click();assert.notEqual(await page.locator("#activityMap svg").getAttribute("viewBox"),fitted);await page.locator("#zoomReset").click();assert.equal(await page.locator("#activityMap svg").getAttribute("viewBox"),fitted);
 await page.locator("#mapMode").selectOption("outbreak");await idle();await page.locator("#mapMode").selectOption("activity");await idle();
 await page.locator('#activityMap [data-region="us-ca-06099"]').focus();await page.keyboard.press("Enter");await idle();assert.equal(await page.locator("#regionTitle").innerText(),"Stanislaus");await page.locator('#activityMap [data-region="turlock"]').focus();await page.keyboard.press("Enter");await idle();assert.equal(await page.locator("#regionTitle").innerText(),"Turlock");
 await page.locator("#ticks").fill("6");await page.locator("#step").click();await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("tick 6 /"));
 await idle();await page.locator("#markName").fill("Common prefix");await page.locator("#mark").click();await wait("Checkpoint bookmarked.");
 await page.locator("#fork").click();await wait("Knox fork created from the settled ordinary prefix.");
 await page.locator("#ticks").fill("15");await page.locator("#step").click();await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("knox · tick 21 /")&&document.querySelector("#status").textContent.includes("settled"));await page.waitForFunction(()=>document.querySelector("#message").textContent.startsWith("Processed"));
 for(const [tab,title] of [["routes","Directed flows"],["institutions","Institutional activity"],["history","Committed occurrences"],["residue","Independent residue discovery"],["citizen","Persistent citizen investigation"],["compare","Ordinary / Knox comparison"],["provenance","Authored geography and provenance"],["performance","Performance instrumentation"]]){
  await page.locator('[data-tab="'+tab+'"]').click();await page.locator("#view h2").filter({hasText:title}).waitFor();await idle();
 }
 await page.locator('[data-tab="history"]').click();await idle();await page.locator("#view table button").first().click();await page.locator("#detail h2").waitFor();await idle();
 await page.locator('[data-tab="population"]').click();await idle();await page.locator("#view table button").first().click();await page.locator("#view h2").filter({hasText:"Persistent citizen investigation"}).waitFor();await page.locator("#view table").first().waitFor();await idle();
 await page.getByRole("heading",{name:"Indexed citizen history"}).waitFor();await page.getByRole("button",{name:"First evidence page"}).waitFor();await idle();
 await page.locator("#marks").selectOption("Common prefix");await page.locator("#rewind").click();await wait("Restored bookmarked timeline.");
 assert.equal((await page.locator("#branch option").count()),1);assert.match(await page.locator("#status").innerText(),/ordinary · tick 6/);
 await page.locator("#ticks").fill("1");await page.locator("#speed").selectOption("50");await page.locator("#play").click();await page.waitForFunction(()=>Number(document.querySelector("#status").textContent.match(/tick (\d+)/)[1])>=7);await page.locator("#pause").click();
 await idle();await page.waitForTimeout(300);const stopped=await page.locator("#status").innerText();await page.waitForTimeout(250);assert.equal(await page.locator("#status").innerText(),stopped);
 await page.locator("#runLength").fill("20");await page.locator("#extend").click();await wait("Extended both branches to tick 56.");assert.match(await page.locator("#status").innerText(),/56/);
 page.once("dialog",d=>d.accept());await page.locator("#runLength").fill("10");await page.locator("#reset").click();await wait("New ordinary run at tick zero.");assert.match(await page.locator("#status").innerText(),/tick 0 \/ 10/);assert.deepEqual(errors,[]);console.log("H6 browser acceptance passed: authored geography, controls, all nine views, citizen/occurrence selection, branch fork and timeline restore");
 // Exercise the detailed pilot using the same browser, independent server.
 const refined=refineLocalCity(data),pilot=new SimulatorInspector(refined,{horizon:24}),localServer=createInspectorServer(pilot);
 await new Promise(resolve=>localServer.listen(0,"127.0.0.1",resolve));
 try{
  const detail=await browser.newPage({viewport:{width:1440,height:1000}});detail.on("pageerror",e=>errors.push(e.message));
  const idleLocal=()=>detail.waitForFunction(()=>document.body.dataset.busy==="false");
  await detail.goto("http://127.0.0.1:"+localServer.address().port);await detail.getByRole("heading",{name:"Turlock · daily life"}).waitFor();await idleLocal();
  assert.equal(await detail.locator("#localPanel .place-card").count(),9);assert.equal(await detail.locator("#activityMap path.map-area").count(),58);
  await detail.locator("#budget").fill("100000");await detail.locator("#ticks").fill("7");await detail.locator("#step").click();await detail.waitForFunction(()=>document.querySelector("#status").textContent.includes("tick 7 /"));await idleLocal();
  assert.ok((await detail.locator("#localPanel").innerText()).includes("in transit to/from this pool"));
  await detail.locator("#ticks").fill("1");await detail.locator("#step").click();await detail.waitForFunction(()=>document.querySelector("#status").textContent.includes("tick 8 /"));await idleLocal();
  const school=detail.locator("#localPanel .place-card").filter({hasText:"School and education pool"});assert.match(await school.innerText(),/visitors/);assert.ok(Number((await school.locator(".place-heading strong").innerText()).replaceAll(",",""))>10000);
  await school.getByRole("button",{name:"Inspect a present citizen"}).click();await detail.getByRole("heading",{name:"Daily-life assignments"}).waitFor();await idleLocal();
  await detail.locator("#mapMode").selectOption("school");await idleLocal();
  await detail.locator("#fork").click();await detail.waitForFunction(()=>document.querySelector("#message").textContent.includes("Knox fork created"));await idleLocal();
  assert.match(await detail.locator("#status").innerText(),/knox · tick 8/);
  assert.deepEqual(errors,[]);await detail.close();console.log("H6F detailed city browser acceptance passed: local occupancy, day cycle, exact citizen and city outbreak fork");
 }finally{await new Promise(resolve=>localServer.close(resolve))}
 const weekly=new SimulatorInspector(refineWeeklyCity(data),{horizon:24}),weeklyServer=createInspectorServer(weekly);
 await new Promise(resolve=>weeklyServer.listen(0,"127.0.0.1",resolve));
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on("pageerror",e=>errors.push(e.message));
  const idle=()=>page.waitForFunction(()=>document.body.dataset.busy==="false");
  await page.goto("http://127.0.0.1:"+weeklyServer.address().port);await page.getByRole("heading",{name:"Turlock · daily life"}).waitFor();await idle();
  assert.equal(await page.locator("#localPanel .place-card").count(),28);assert.equal(await page.locator(".school-map-point").count(),12);
  assert.equal(await page.locator(".week-ruler .now").innerText(),"Mon");
  await page.locator(".school-map-point").first().focus();await page.keyboard.press("Enter");await idle();assert.notEqual(await page.locator("#regionTitle").innerText(),"Turlock");
  await page.locator("#parent").click();await idle();
  await page.getByRole("button",{name:/Browse .* households/}).first().click();await page.getByRole("heading",{name:"Persistent household membership"}).waitFor();await idle();
  await page.locator("#view").getByRole("button",{name:"View",exact:true}).first().click();await page.locator("#detail h2").waitFor();await idle();
  await page.locator("#detail table button").first().click();await page.getByRole("heading",{name:"Household / group quarters"}).waitFor();await idle();
  await page.getByRole("heading",{name:"HE → COGR realization context"}).waitFor();await idle();
  await page.getByRole("button",{name:"Inspect realization packet"}).click();await page.getByRole("heading",{name:"HE realization context",exact:true}).waitFor();await idle();
  assert.match(await page.locator("#detail pre").innerText(),/participation|unresolved/);
  const download=page.waitForEvent("download");await page.getByRole("button",{name:"Export realization JSON"}).click();assert.match((await download).suggestedFilename(),/^he-realization-\d+\.json$/);

  await page.locator("#budget").fill("100000");await page.locator("#ticks").fill("9");await page.locator("#step").click();await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("tick 9 /"));await idle();
  assert.ok((await page.locator(".school-map-point circle").all()).length===12);assert.ok((await page.locator(".school-map-point").first().getAttribute("aria-label")).includes("present"));
  assert.deepEqual(errors,[]);await page.close();console.log("H6G weekly browser acceptance passed: sourced points, weekly schedule, household pagination and citizen navigation");
 }finally{await new Promise(resolve=>weeklyServer.close(resolve))}
 const grocery=new SimulatorInspector(refineCommerceCity(data),{horizon:24}),groceryServer=createInspectorServer(grocery);
 await new Promise(resolve=>groceryServer.listen(0,"127.0.0.1",resolve));
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on("pageerror",e=>errors.push(e.message));
  const idle=()=>page.waitForFunction(()=>document.body.dataset.busy==="false");
  await page.goto("http://127.0.0.1:"+groceryServer.address().port);await page.getByRole("heading",{name:"Residential grocery economy"}).waitFor();await idle();
  await page.getByRole("button",{name:"Interrupt deliveries"}).first().click();await idle();
  await page.locator("#budget").fill("100000");await page.locator("#ticks").fill("23");await page.locator("#step").click();await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("tick 23 /"));await idle();
  await page.getByRole("button",{name:"Resume deliveries"}).waitFor();
  await page.getByRole("button",{name:"Historical feed",exact:true}).click();await page.getByRole("heading",{name:"Historical activity feed"}).waitFor();await idle();
  await page.getByRole("combobox",{name:"Activity feed category"}).selectOption("commerce");await idle();
  assert.ok(await page.locator(".feed-entry").count()>0);
  await page.locator(".feed-entry button").first().click();await page.locator("#detail h2").waitFor();await idle();
  assert.deepEqual(errors,[]);await page.close();console.log("H6H-B commerce browser acceptance passed: stock, supply controls, historical feed and occurrence detail");
 }finally{await new Promise(resolve=>groceryServer.close(resolve))}
 const competition=new SimulatorInspector(refineCompetitionCity(data),{horizon:24}),competitionServer=createInspectorServer(competition);
 await new Promise(resolve=>competitionServer.listen(0,"127.0.0.1",resolve));
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on("pageerror",e=>errors.push(e.message));
  const idle=()=>page.waitForFunction(()=>document.body.dataset.busy==="false");
  await page.goto("http://127.0.0.1:"+competitionServer.address().port);await page.getByRole("heading",{name:"Competing local opportunities"}).waitFor();await idle();
  await page.locator("#budget").fill("100000");await page.locator("#ticks").fill("18");await page.locator("#step").click();await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("tick 18 /"));await idle();
  await page.getByRole("button",{name:"Inspect competing intentions"}).click();await page.getByRole("heading",{name:"Historical activity feed"}).waitFor();await idle();
  assert.equal(await page.getByRole("combobox",{name:"Activity feed category"}).inputValue(),"competition");
  assert.ok(await page.locator(".feed-entry").count()>0);
  await page.locator(".feed-entry button").first().click();await page.locator("#detail h2").waitFor();await idle();
  assert.match(await page.locator("#detail pre").innerText(),/rankedScore/);
  assert.deepEqual(errors,[]);await page.close();console.log("H6H-D competing opportunity browser acceptance passed: configured policy, feed and committed evidence");
 }finally{await new Promise(resolve=>competitionServer.close(resolve))}
 const temporalPolicy=readCoordinationTemplate(new URL("./templates/local-differentiated-forces.json",import.meta.url)),temporal=new SimulatorInspector(refineCompetitionCity(data,"turlock",temporalPolicy),{horizon:24}),temporalServer=createInspectorServer(temporal);
 await new Promise(resolve=>temporalServer.listen(0,"127.0.0.1",resolve));
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on("pageerror",e=>errors.push(e.message));
  const idle=()=>page.waitForFunction(()=>document.body.dataset.busy==="false");
  await page.goto("http://127.0.0.1:"+temporalServer.address().port);await page.getByRole("heading",{name:"Temporal force measurements",exact:true}).waitFor();await idle();
  await page.locator("#budget").fill("100000");await page.locator("#ticks").fill("19");await page.locator("#step").click();await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("tick 19 /"));await idle();
  assert.match(await page.locator("#localPanel").innerText(),/activity-strain/);assert.match(await page.locator("#localPanel").innerText(),/affiliation-satisfaction/);assert.match(await page.locator("#localPanel").innerText(),/Differentiated commitment batches/);
  await page.getByRole("button",{name:"Inspect competing intentions"}).click();await idle();
  assert.match(await page.locator("#view").innerText(),/affiliation-satisfaction/);assert.match(await page.locator("#view").innerText(),/Exact temporal cohort/);
  assert.deepEqual(errors,[]);await page.close();console.log("H6H-E temporal force browser acceptance passed");
 }finally{await new Promise(resolve=>temporalServer.close(resolve))}
 const institutionalPolicy=readCoordinationTemplate(new URL("./templates/local-institution-forces.json",import.meta.url)),institutional=new SimulatorInspector(refineCompetitionCity(data,"turlock",institutionalPolicy),{horizon:24}),institutionalServer=createInspectorServer(institutional);
 await new Promise(resolve=>institutionalServer.listen(0,"127.0.0.1",resolve));
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on("pageerror",e=>errors.push(e.message));
  const idle=()=>page.waitForFunction(()=>document.body.dataset.busy==="false");
  await page.goto("http://127.0.0.1:"+institutionalServer.address().port);await page.getByRole("heading",{name:"Institutional service capacity",exact:true}).waitFor();await idle();
  await page.locator("#budget").fill("100000");await page.locator("#ticks").fill("20");await page.locator("#step").click();await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("tick 20 /"));await idle();
  assert.match(await page.locator("#localPanel").innerText(),/retail-service-readiness/);
  await page.getByRole("button",{name:"Inspect institutional changes"}).click();await idle();
  assert.equal(await page.getByRole("combobox",{name:"Activity feed category"}).inputValue(),"institutions");
  assert.ok(await page.locator(".feed-entry").count()>0);await page.locator(".feed-entry button").first().click();await page.locator("#detail h2").waitFor();await idle();
  assert.match(await page.locator("#detail pre").innerText(),/capacity-point/);
  assert.deepEqual(errors,[]);await page.close();console.log("H6H-H institutional capacity browser acceptance passed");
 }finally{await new Promise(resolve=>institutionalServer.close(resolve))}
 const orgPolicy=readCoordinationTemplate(new URL("./templates/local-organization-forces.json",import.meta.url)),org=new SimulatorInspector(refineCompetitionCity(data,"turlock",orgPolicy),{horizon:24}),orgServer=createInspectorServer(org);
 await new Promise(resolve=>orgServer.listen(0,"127.0.0.1",resolve));
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on("pageerror",e=>errors.push(e.message));
  const idle=()=>page.waitForFunction(()=>document.body.dataset.busy==="false");
  await page.goto("http://127.0.0.1:"+orgServer.address().port);await page.getByRole("heading",{name:"Organizations and facilities",exact:true}).waitFor();await idle();
  await page.getByRole("button",{name:"Interrupt facility access"}).first().click();await idle();
  await page.getByRole("button",{name:"Interrupt supply relationship"}).click();await idle();
  await page.locator("#budget").fill("100000");await page.locator("#ticks").fill("1");await page.locator("#step").click();await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("tick 1 /"));await idle();
  await page.getByRole("button",{name:"Restore facility access"}).waitFor();await page.getByRole("button",{name:"Restore supply relationship"}).waitFor();
  await page.getByRole("button",{name:"Inspect organizational changes"}).click();await idle();assert.equal(await page.getByRole("combobox",{name:"Activity feed category"}).inputValue(),"organizations");assert.ok(await page.locator(".feed-entry").count()>=2);
  assert.deepEqual(errors,[]);await page.close();console.log("H6H-I organization browser acceptance passed");
 }finally{await new Promise(resolve=>orgServer.close(resolve))}
 const socialPolicy=readCoordinationTemplate(new URL("./templates/local-social-forces.json",import.meta.url)),social=new SimulatorInspector(refineCompetitionCity(data,"turlock",socialPolicy),{horizon:24}),socialServer=createInspectorServer(social);
 await new Promise(resolve=>socialServer.listen(0,"127.0.0.1",resolve));
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on("pageerror",e=>errors.push(e.message));
  const idle=()=>page.waitForFunction(()=>document.body.dataset.busy==="false");
  await page.goto("http://127.0.0.1:"+socialServer.address().port);await page.getByRole("heading",{name:"Interpersonal contacts and reports",exact:true}).waitFor();await idle();
  await page.locator("#budget").fill("100000");await page.locator("#ticks").fill("11");await page.locator("#step").click();await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("tick 11 /"));await idle();
  await page.getByRole("button",{name:"Inspect interpersonal contacts"}).click();await idle();
  assert.equal(await page.getByRole("combobox",{name:"Activity feed category"}).inputValue(),"social");assert.match(await page.locator("#view").innerText(),/Information passes between individuals/);
  assert.deepEqual(errors,[]);await page.close();console.log("H6H-L interpersonal contact browser acceptance passed");
 }finally{await new Promise(resolve=>socialServer.close(resolve))}
 const epistemicPolicy=readCoordinationTemplate(new URL("./templates/local-epistemic-forces.json",import.meta.url)),epistemic=new SimulatorInspector(refineCompetitionCity(data,"turlock",epistemicPolicy),{horizon:24}),epistemicServer=createInspectorServer(epistemic);
 await new Promise(resolve=>epistemicServer.listen(0,"127.0.0.1",resolve));
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on("pageerror",e=>errors.push(e.message));
  const idle=()=>page.waitForFunction(()=>document.body.dataset.busy==="false");
  await page.goto("http://127.0.0.1:"+epistemicServer.address().port);await page.getByRole("heading",{name:"Individual information availability",exact:true}).waitFor();await idle();
  assert.match(await page.locator("#localPanel").innerText(),/unreported/);
  await page.locator("#budget").fill("100000");await page.locator("#ticks").fill("11");await page.locator("#step").click();await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("tick 11 /"));await idle();
  assert.match(await page.locator("#localPanel").innerText(),/qualifying-report/);
  assert.match(await page.locator("#localPanel").innerText(),/transmission-depth/);
  assert.deepEqual(errors,[]);await page.close();console.log("H6H-L2 individual epistemic diagnostics browser acceptance passed");
 }finally{await new Promise(resolve=>epistemicServer.close(resolve))}
 const governancePolicy=readCoordinationTemplate(new URL("./templates/local-association-forces.json",import.meta.url)),governance=new SimulatorInspector(refineCompetitionCity(data,"turlock",governancePolicy),{horizon:24}),governanceServer=createInspectorServer(governance);
 const g=governance.local({city:"turlock"}),rs=governance.ranges({region:g.homes[0].id,limit:100}).ranges,founders=[];
 for(const r of rs){if(!["susceptible","resistant","incubating"].includes(r.state))continue;for(let id=r.start;id<r.end&&founders.length<2;id++)founders.push(id);if(founders.length===2)break}
 governance.authorizedAssociationAction({city:"turlock",generation:g.generation,revision:g.revision,request:{action:"found",actor:founders[0],participants:founders,name:"Browser reference association",purpose:"Voluntary coordination"}});
 await new Promise(resolve=>governanceServer.listen(0,"127.0.0.1",resolve));
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on("pageerror",e=>errors.push(e.message));
  const idle=()=>page.waitForFunction(()=>document.body.dataset.busy==="false");
  await page.goto("http://127.0.0.1:"+governanceServer.address().port);await page.getByRole("heading",{name:"Voluntary associations",exact:true}).waitFor();await idle();
  assert.match(await page.locator("#localPanel").innerText(),/Browser reference association/);assert.match(await page.locator("#localPanel").innerText(),/Mutable role membership/);
  await page.locator("#budget").fill("100000");await page.locator("#ticks").fill("12");await page.locator("#step").click();await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("tick 12 /"));await idle();
  assert.match(await page.locator("#localPanel").innerText(),/3 \/ 4/);
  assert.deepEqual(errors,[]);await page.close();console.log("H6H-M5 consolidated governance inspector acceptance passed");
 }finally{await new Promise(resolve=>governanceServer.close(resolve))}
}finally{await browser.close();await new Promise(resolve=>server.close(resolve))}
