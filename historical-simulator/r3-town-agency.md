# R3 and R4 — deciding whether to leave home

This opt-in reference connects persistent concerns to the single-market heterogeneous town. Each household's existing purchasing adult can now compare a paid commute, a trip for supplies, and the value of finding out more about the local approach. The person's own retained belief affects expected trip value. Physical conditions still determine whether movement succeeds.

## Reproducing the scenario

From the repository root in Windows Command Prompt, run the focused tests or the consolidated native suite.

```cmd
node --test historical-simulator/activity-choice.test.mjs historical-simulator/town-agency.test.mjs
node --test historical-simulator/*.test.mjs
```

To inspect a resident selected independently of outcomes, run the trace with an optional sample seed.

```cmd
node historical-simulator/town-agency.trace.mjs town-v1 > town-trace.json
```

The trace checks the local corpus against its lock, hashes the seed to select one purchasing adult before execution, and runs all four days. The seed affects observation only. After execution it pages the existing citizen history, replays recorded concern choices and reports direct participation separately from recorded relevance. Journal references, candidate scores, costs, personal account history, claims, consumption and movement are available for inspection. Integer quantities and times written from BigInt fields are decimal strings. Nothing is inferred about the intervals between events.

With the default sample seed `town-v1`, the selected resident was 2 in `home-001`. The trace had 52 relevant entries out of 217 town events. The resident worked two credited packing shifts, received four of four required food lots and finished with two cash units and five effort units. Cash, goods, production, wage, population and household checks all passed. This is one deterministic sample from the purchasing adults.

The following example runs in an ES module in this directory. It uses the local shared corpus. No game, cognitive process or language model is involved.

```js
import {readFileSync} from "node:fs"
import {resolveCorpus} from "./shared-corpus.mjs"
import {createAgencyTown} from "./town-agency.mjs"
import {townSummary} from "./heterogeneous-town.mjs"

const source = new URL("./corpus/cogr-source.v1.json", import.meta.url)
const corpus = resolveCorpus(JSON.parse(readFileSync(source, "utf8")))
const town = createAgencyTown({corpus, controls: {households: 4, days: 4}})
town.scheduler.advance(1n)
const intent = town.competition.decision(0n)
console.log(town.agency.concerns.replay(intent.jointEvent))
const restored = createAgencyTown({corpus, checkpoint: town.checkpoint()})
restored.scheduler.advance(96n)
console.log(townSummary(restored))
```

The current-tick cache clears on a change of time. Keep the journal event ID for later replay. Supply the same corpus, confidence, capacity, tariff and valuation parameters on restore. The scheduler pins the knowledge, topology, effort model, operation definitions, appraisal, priorities and decision policy. Ordinary `createTown()` has no cognitive controller by default.

## Where the alternatives come from

1. The town seeds households, cash, stock, work contracts and recurring opportunities as before. One extra opening experience per purchasing adult uses the recognized local observation action at that person's actual home. Initial admission of that observation is an explicit scenario assumption.
2. The journal router identifies the actor-owned belief event. The controller delays first consideration by one tick. It discovers the topic from the committed event. It does not seed a preferred action. Subsequent inspections, recall, admission, reconsideration and evaluation use the existing navigation operations.
3. A concern activation at priority 4 can see outstanding work departures at priority 5 and provisioning at priority 10. Only this actor's currently due, feasible commitments enter the graph. Home location, household membership, known contract, available cash, need and outstanding goods constrain the offers. Road and workplace conditions stay out of these prospective filters.
4. The town estimates the probability of traversing the approach in basis points as `5000 + (supportOpen - supportClosed) / 200`, with integer division and support in millionths. A lack of support gives a neutral prior. The result scales the existing root probabilities, including the household's own expectation of finding goods. A change in physical truth alone leaves the forecast unchanged.
5. One call to `rankIndividualChoices` compares the combined graph. The same decision may leave all alternatives unselected. The town's hypotheses about cash reserves, food needs, uncertainty, expected payment, availability and effort conservation are illustrative. No candidate ID or resident identity determines the preferred outcome.

## Decision contract

`installCognitiveConcerns` accepts an optional `competition` from `installActivityCompetition` in exact individual mode. Use the same scheduler and commitment registry, one concern provider per competition and an actor activation strictly earlier than every registered departure source. A source supplies its priority when registering and takes a third argument indicating prospective discovery. A custom source must keep remote truth out of this view. Trusted provider callbacks still require review.

The concern appraisal receives only its own prospective alternatives. The physical planner retains its full contingent graph, including possible pay and later purchase steps. The two domains supply distinct quantities, metrics, force IDs and channels with explicit tradeoff weights. They share the physical time budget, discount, horizon, maximum depth and search bound. Each concern root uses its actual commitment duration. A second domain cannot mint cash, overwrite the clock or attach an unearned follow-up. The ranker rejects incomplete search. The combined ceiling is 64 offers, 128 actions and 32 forces. Excesses fail explicitly.

A cognitive winner holds its configured channels and pays the selected effort price once. The reference prices an inspection at two units and other operations at one from an opening balance of twelve. A still available observation reduces the estimated value of another inspection of the same subject by a configurable multiplier, 250000 millionths in the town. The previous survey remains available for at most eight ticks and only across the next decision. Admission remains a separate choice.

A physical winner records an actor-owned `he.activity.departure-intent` with no action effect. The provisional attention hold is released and the cognitive tariff is not charged. Losing concerns follow normal bounded backoff. The scheduled provider must still win admission, acquire its existing commitment and satisfy the actual conditions. It checks the person's current projection against the recorded opening and forecast. A changed forecast or failed physical admission cannot promote a runner-up. The first actual movement cites the intent. Subsequent events retain the existing travel, service, wage, checkout, delivery and consumption authorities.

The current joint decision is stored once per actor per tick. A checkpoint between intent and departure restores the same decision. The competition verifies the stored selection and projections against replay. The concern controller checks the matching list of same-tick witnesses, including nonselection. A pending first work edge carrying another resident's intention is rejected. Replay verifies the recorded alternatives, ranking and witnessed effects. It cannot establish that discovery was exhaustive.

## Observed behavior and limits

In the four-household test with confidence 850000, resident 0 chose work, reached the market, produced goods and received payment. Resident 3 chose a grocery trip at that same boundary. By the first consumption boundary resident 0's household had consumed two lots and had two cash units left. Lowering confidence to 250000 made resident 0 inspect instead. The missed shift generated no pay. With the same low confidence and only one effort unit the survey was unaffordable and the commute won. These are regression observations under specific model assumptions.

Other tests close an unseen road or workplace, change personal evidence between selection and admission, corrupt a checkpoint, and compare four days of uninterrupted execution with one-unit cooperative restoration. The comparison includes complete world and scheduler checkpoints, household outcomes and conservation checks.

This is a bounded ordinary-life example. Home assignments, starting experience, contracts, prices and opportunity times are configured. The extra controller covers purchasing adults and direct single-market approaches. Their town cohort has observation capability but no request speech. Ranked interpersonal inquiry and relay remain covered separately in [navigation acquisition](r3-navigation-acquisition.md). Concern attempts expire and are not automatically regenerated every morning. Work and trips reserve the person and use existing funds and materials. These town contracts have no effort tariff or independent rest selection yet. The reference does not establish arbitrary-resident ordinary-day acceptance or population-scale cost.
