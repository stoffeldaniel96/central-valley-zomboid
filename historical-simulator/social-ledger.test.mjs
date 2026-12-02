import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseGeography,geographyV1} from "./geography.mjs";
import {refineCompetitionCity,readCoordinationTemplate} from "./competition-pilot.mjs";
import {SimulatorInspector} from "./inspector.mjs";
import {SocialLedger} from "./social-ledger.mjs";
const raw=parseGeography(readFileSync(new URL("./california-2020.geography.json",import.meta.url),"utf8")),city="turlock",policy=readCoordinationTemplate(new URL("./templates/local-social-forces.json",import.meta.url));
const advance=(i,target,branch="ordinary")=>{while(Number(i.status().branches.find(b=>b.branch===branch).time)<target||!i.status().branches.find(b=>b.branch===branch).settled){const s=i.status().branches.find(b=>b.branch===branch);i.advance({branch,ticks:Math.min(100,Math.max(1,target-Number(s.time))),budget:4096})}};
const contacts=i=>{let after=0,out=[];while(true){const p=i.occurrences({region:city,kind:"interaction",after,limit:100});for(const e of p.occurrences)if(e.mechanism.id==="social.contact")out.push(i.occurrence({eventId:e.eventId}).occurrence);if(p.complete)break;after=p.next}return out};
test("reports propagate only through resolved individual contacts and persist through replay",()=>{
 const data=refineCompetitionCity(raw,city,policy);assert.deepEqual(geographyV1(data),data);
 const i=new SimulatorInspector(data,{horizon:48}),local=()=>i.local({city});
 assert.equal(local().social.ties,0);assert.equal(local().social.reportHolders,0);
 advance(i,8);const cp=i.export();advance(i,11);
 const s=local(),link=s.organizations.supplies[0];assert.ok(link.accepted);assert.ok(s.social.reportHolders>1);assert.ok(s.social.ties>0);assert.ok(s.social.contacts>s.social.ties);
 const rows=contacts(i),reports=rows.filter(o=>o.evidence.report);assert.ok(reports.length);
 for(const o of reports){const r=o.evidence.report,ids=o.roles.map(x=>x.ranges[0].start);
  assert.equal(ids.length,2);assert.notEqual(ids[0],ids[1]);assert.ok(ids.includes(r.from)&&ids.includes(r.to));assert.ok(o.causes.includes(r.sourceEvent)&&o.causes.includes(r.priorHeardEvent));
  assert.equal(r.sourceEvent,link.acceptanceEvent);
  const received=i.citizen({id:r.to}).social.find(x=>x.city===city).reports.find(x=>x.topic===r.topic);assert.equal(received.sourceEvent,r.sourceEvent);
  assert.equal(received.heardEvent,o.eventId);assert.equal(received.from,r.from);assert.equal(received.hops,r.hops);
 }
 const participants=new Set(rows.flatMap(o=>o.roles.map(r=>String(r.ranges[0].start))));
 const ranges=i.ranges({region:s.authority.find(a=>a.role==="purchasing-representative"&&a.holders.some(h=>h.available)).facility,limit:100}).ranges;
 let other=null;for(const r of ranges){for(let id=r.start;id<r.end&&id<r.start+100n;id++)if(!participants.has(String(id))){other=id;break}if(other!==null)break}
 assert.notEqual(other,null);assert.equal(i.citizen({id:other}).social.flatMap(x=>x.reports).length,0);
 assert.ok(i.feed({region:city,category:"social",limit:100}).rows.some(r=>r.headline.includes("Information passes")));
 const end=i.export();i.restore(cp);advance(i,11);assert.equal(i.export(),end);
 const recipient=reports[0].evidence.report.to,retained=i.citizen({id:recipient}).social.flatMap(x=>x.reports)[0];i.organizationSignal({city,kind:"supply",id:"food-to-retail",active:false});advance(i,12);assert.equal(local().organizations.supplies[0].active,false);assert.deepEqual(i.citizen({id:recipient}).social.flatMap(x=>x.reports)[0],retained);
 i.fork({region:city,count:1});assert.deepEqual(i.local({city,branch:"knox"}).social,local().social);assert.equal(i.activity().worldTotal,39538223n);
 console.log("H6H-L sparse contacts "+JSON.stringify(s.social));
});
test("social checkpoint refuses invented contact references",()=>{
 const l=new SocialLedger(policy.social),world={eventCount:1,locate:id=>({template:"human"}),events:()=>[{id:1,interactionId:"local.recreation.encounter",participants:[]}]};
 assert.throws(()=>l.restore({version:1,ties:[{a:1n,b:2n,firstEvent:1,lastEvent:1,contacts:1}],reports:[]},{world}),/contact|tie evidence/);
});
