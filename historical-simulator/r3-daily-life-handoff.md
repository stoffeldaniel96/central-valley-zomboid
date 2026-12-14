# Historical Engine handoff — effort, rest and homecoming

Resume on `stoffeldaniel96/central-valley-zomboid`, branch `historical-simulator`. The last owner-confirmed baseline is `543e9690` with 1,089 native tests. This checkpoint adds four native tests. The focused native run passed 82/82 in 33.0 seconds with no skips, cancellations or todos on Linux with Node v24.24.0. It covered daily life, the original agency town, activity choice, effort and navigation reports. Start the next session by checking the branch head and the complete native result.

## Run the scenario

Pass `dailyLife: {}` to `createAgencyTown` alongside the resolved corpus and the existing town controls. Supply the same policy when restoring. The existing town trace command exercises the original town profile. For a worked example of the daily profile, run the native test from the repository root.

```cmd
node --test historical-simulator/town-daily-life.test.mjs
node --test historical-simulator/*.test.mjs
```

## What changed

- The town forecasts the effort needed for both travel legs, a credited shift, and a prospective purchase after work. Actual movement and credited production debit the ledger at the occurrence. Payment, an unfulfilled intention and an unsuccessful trip proposal add no debit. The direct single-market example starts with twelve units. A leg costs one and a shift costs two.
- Rest enters the existing individual ranking alongside due work, shopping and concern operations. A rest opportunity recurs every four ticks at home. A selected start cites a replayable decision. Recovery occurs after two ticks, capped at capacity, and uses the existing timed commitment and rest ledger. The cadence, recovery amount and motivational weights are scenario parameters.
- Returning from a real trip can renew a route concern. An actor-owned recognition event cites the arrival. A separately witnessed co-present household member becomes an available contact for the next tick. The inquiry stages reuse local speech, perception, report preparation, trust, and motivated intake.
- In the communication fixture an inspection effectiveness of 650000 makes asking locally worthwhile. Compare the same homecoming with and without an opening observation for the other household member. Compare selected requests, reports and refusals in the journal. Changing a respondent's knowledge must never leak an answer into the asker's preview.

## Resume here

Read `town-daily-life.test.mjs`, `town-daily-life.mjs`, `town-homecoming.mjs` and `town-agency.mjs` first. Physical projections enter through `heterogeneous-town.mjs`, `activity-choice.mjs` and `activity-competition.mjs`. Actual charges and rest use `economic-ledger.mjs`, `activity-effort.mjs` and `effort-activation.mjs`.

1. Run the consolidated gate on this checkpoint. Verify the expected 1,093 tests. Preserve the existing four-day trace for the original town profile.
2. Follow the household report through listening, trust selection and intake under realistic time conflicts. A resident can ask and then be busy when the answer arrives. Add an end-to-end daily-town case for actual acceptance and memory or belief admission, alongside the occupied-listener case.
3. Exercise interrupted commutes, changed conditions during a shift, displaced resting residents and corrupted pending tasks. Inspect checkpoint and replay evidence at each phase. Audit combined workloads for double charging and late rest completion.
4. Extend beyond immediate household contacts and direct approaches. Measure recurring opportunities, unmet needs, sleep and effort over longer runs. The modeled horizon currently allows rest to overlap a later shopping opportunity. Contact recognition, the initial experiences and the recovery schedule are configured reference assumptions.

Keep standalone HE as the scope. H9E/H10 and game integration remain deferred.
