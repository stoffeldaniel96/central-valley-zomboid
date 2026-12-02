import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {parseGeography} from "./geography.mjs";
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
 await page.locator("#marks").selectOption("Common prefix");await page.locator("#rewind").click();await wait("Restored bookmarked timeline.");
 assert.equal((await page.locator("#branch option").count()),1);assert.match(await page.locator("#status").innerText(),/ordinary · tick 6/);
 await page.locator("#ticks").fill("1");await page.locator("#speed").selectOption("50");await page.locator("#play").click();await page.waitForFunction(()=>Number(document.querySelector("#status").textContent.match(/tick (\d+)/)[1])>=7);await page.locator("#pause").click();
 await page.waitForTimeout(300);const stopped=await page.locator("#status").innerText();await page.waitForTimeout(250);assert.equal(await page.locator("#status").innerText(),stopped);
 await page.locator("#runLength").fill("20");await page.locator("#extend").click();await wait("Extended both branches to tick 56.");assert.match(await page.locator("#status").innerText(),/56/);
 page.once("dialog",d=>d.accept());await page.locator("#runLength").fill("10");await page.locator("#reset").click();await wait("New ordinary run at tick zero.");assert.match(await page.locator("#status").innerText(),/tick 0 \/ 10/);assert.deepEqual(errors,[]);console.log("H6 browser acceptance passed: authored geography, controls, all nine views, citizen/occurrence selection, branch fork and timeline restore");
}finally{await browser.close();await new Promise(resolve=>server.close(resolve))}
