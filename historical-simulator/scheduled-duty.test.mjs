import test from "node:test";
import assert from "node:assert/strict";
import {normalizeScheduledDuty,scheduledDutyOccurrence,scheduledDutyOutcome,nextScheduledDuty} from "./scheduled-duty.mjs";
const duty=normalizeScheduledDuty({id:"appointment",agreement:1,obligor:0n,obligee:2n,firstDue:5n,every:24n,duration:3n,until:53n});
test("recurring duty calendar distinguishes due boundaries from actual execution",()=>{
 assert.deepEqual(scheduledDutyOccurrence(duty,29n),{duty:"appointment",agreement:1,obligor:0n,obligee:2n,sequence:1n,start:26n,due:29n});
 for(const due of [4n,6n,53n])assert.throws(()=>scheduledDutyOccurrence(duty,due),/boundary/);
 assert.throws(()=>normalizeScheduledDuty({...duty,obligee:0n}),/Invalid scheduled duty/);
});
test("scheduled duty outcomes distinguish fulfillment from interruption and absence of execution without assigning blame",()=>{
 const o=scheduledDutyOccurrence(duty,5n);
 assert.equal(scheduledDutyOutcome(o).status,"not-started");
 assert.equal(scheduledDutyOutcome(o,{started:2}).status,"started-unfulfilled");
 assert.equal(scheduledDutyOutcome(o,{started:2,fulfilled:3}).status,"fulfilled");
 assert.equal(scheduledDutyOutcome(o,{started:2,interrupted:3}).status,"interrupted");
 assert.throws(()=>scheduledDutyOutcome(o,{started:2,fulfilled:3,interrupted:4}),/evidence/);
 assert.throws(()=>scheduledDutyOutcome(o,{started:4,interrupted:3}),/evidence/);
});

test("anticipating a recurrence uses its start boundary without forecasting a past or cancelled shift",()=>{
 assert.equal(nextScheduledDuty(duty,{at:0n,through:2n}),null);
 assert.equal(nextScheduledDuty(duty,{at:0n,through:3n}).start,2n);
 assert.equal(nextScheduledDuty(duty,{at:2n,through:3n}).due,5n);
 assert.equal(nextScheduledDuty(duty,{at:3n,through:30n}).due,29n);
 assert.equal(nextScheduledDuty(duty,{at:3n,through:30n,until:29n}),null);
 assert.equal(nextScheduledDuty(duty,{at:27n,through:100n}),null);
 assert.throws(()=>nextScheduledDuty(duty,{at:3n,through:2n}),/interval/);
});
