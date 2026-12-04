// Native browser acceptance; use an already installed local Playwright.
import assert from "node:assert/strict";
import {pathToFileURL} from "node:url";
import {createInspectorServer} from "./inspector-server.mjs";
const playwright=process.env.INSPECTOR_PLAYWRIGHT;
if(!playwright)throw Error("Set INSPECTOR_PLAYWRIGHT to the local Playwright entry file");
const {chromium}=await import(pathToFileURL(playwright).href);
const server=createInspectorServer({});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
let browser;
try{
 browser=await chromium.launch({headless:true});
 const page=await browser.newPage({viewport:{width:1280,height:900}}),errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 await page.goto("http://127.0.0.1:"+server.address().port+"/town");
 const settled=async tick=>{await page.waitForFunction(t=>document.querySelector("#townStatus").textContent.startsWith("Tick "+t+" /")&&document.querySelector("#townStatus").textContent.includes(" · settled")&&!document.querySelector("#advance").disabled,tick)};
 await settled(0);
 await page.getByRole("button",{name:"home-000",exact:true}).waitFor();
 await page.locator("#target").fill("24");await page.locator("#budget").fill("100000");await page.locator("#advance").click();await settled(24);
 await page.locator("#corridor").click();await page.getByRole("button",{name:"Reopen corridor"}).waitFor();await settled(24);
 await page.locator("#target").fill("72");await page.locator("#advance").click();await settled(72);
 await page.locator("#corridor").click();await page.getByRole("button",{name:"Close corridor"}).waitFor();await settled(72);
 await page.locator("#target").fill("168");await page.locator("#advance").click();await settled(168);
 assert.match(await page.locator("#townSummary").innerText(),/cash ✓/);
 assert.match(await page.locator("#metrics").innerText(),/Recorded food shortfall/);
 await page.getByRole("button",{name:"home-000",exact:true}).click();
 await page.locator("#householdView h3").filter({hasText:"home-000"}).waitFor();
 await page.locator("#householdView").getByRole("button",{name:"0",exact:true}).click();
 await page.locator("#citizenView h3").filter({hasText:"Citizen 0"}).waitFor();
 await page.locator("#citizenView table button").first().waitFor();
 const count=await page.locator("#citizenView table tr").count();
 await page.locator("#citizenView table button").first().click();await page.locator("#occurrenceView h3").waitFor();
 assert.match(await page.locator("#occurrenceView h3").innerText(),/^#/);
 // A continuation belongs to the selected actor even if the unsubmitted input changes.
 await page.locator("#next").waitFor({state:"visible"});await page.locator("#actor").fill("1");await page.locator("#next").click();
 await page.waitForFunction(n=>document.querySelectorAll("#citizenView table tr").length>n,count);
 assert.match(await page.locator("#citizenView h3").innerText(),/Citizen 0/);
 await page.locator("#reset").click();await settled(0);
 assert.equal(await page.locator("#citizenView h3").count(),0);assert.equal(await page.locator("#householdView h3").count(),0);
 assert.equal(await page.locator("#message").innerText(),"");assert.deepEqual(errors,[]);
 console.log("Town browser acceptance passed: controls, disruption, household, citizen paging, occurrences and reset");
}finally{try{if(browser)await browser.close()}finally{await new Promise(resolve=>server.close(resolve))}}
