# Prospective agency: second-order effects and causal feedback

Design constraints recorded 2026-12-09. This document extends the prospective
motivation roadmap; it is not an implemented contract.

## Separate world dynamics, beliefs and valuation

An asset, relationship, capability, or activity may both enable an objective
and create new constraints or motivations. Model the underlying causal
mechanisms independently of the actor's valuation:

- Authoritative lifecycle: elapsed time, condition, quantity, exposure,
  deterioration, preservation, repair, disposal, and actual resource flows.
- Actor-attributed forecast: perceived rates and uncertainty, anticipated
  obligations, awareness of capacity, possible maintenance or mitigation.
- Motivation: satisfaction or pressure arising from anticipated outcomes,
  including direct preferences for accumulation, security, control or status.
- Opportunity generation: feasible alternatives, including maintain, preserve,
  share, sell, abandon, substitute, increase capacity, or accept a risk.

An actor can ignore or misunderstand a real cost; the authoritative process
still operates. A feared cost can motivate action even when the underlying
hazard is absent. Do not equate objective cost with subjective pressure.

## Carrying consequences

A resource may occupy volume, mass, land, time, labor, capital, custody or
other constrained capacity. Its condition or usefulness may change with time,
environment, use, neglect and protective interventions. Possession can expose
an actor to contingent risks or impose contractual, social or institutional
obligations. Some costs are incurred per lot, others per storage location,
threshold, event, or period; some capacity is already paid for. Do not assume
all holdings incur proportional costs or monetary charges.

Distinguish usable quantity, physical condition, quality and title. Forecasts
can reduce expected usability without destroying actual inventory. Actual
losses require authoritative events with the appropriate conservation boundary.
A transfer cannot erase condition, elapsed age, or attached obligations by
default. Actors can jointly own or share custody/capacity under explicit rules.

Avoid duplicate accounting: a forecast storage payment consumes purchasing
power; its subsequent impact on opportunities should not also be represented
as an arbitrary equivalent motivation penalty. Distinct mechanisms may create
additional pressure (e.g. anxiety about a legitimate obligation).

Second-order effects need not be economic: maintaining a skill requires
practice; a relationship can create obligations or expose someone to stress;
a security measure can restrict mobility. Forecasted changes may both improve
and impair different motivational channels.

## Recursive concerns and feedback

Allow instrumental dependencies to generate additional requirements and
opportunities. Permit cyclic and pathological behavior where explicable by
mechanisms, including inaccurate beliefs or evolving aspirations. Distinguish
time-delayed feedback from instantaneous algebraic cycles. For the latter,
use an explicitly bounded solver where supported, otherwise return an
unresolved dependency with provenance; never silently fabricate convergence.
Bound depth, branching, work and horizon independently of psychological
complexity. A cycle does not supply assets or establish value merely by
revisiting a node. Avoid resource reuse within a portfolio; correlated
outcomes require joint or explicitly conditional representation.

## Implementation ordering

1. Verify the existing B1 uncertain future motivational forecast regression.
2. B2: configurable downside sensitivity and temporal forecast evaluation.
3. B3: bounded causal dependency graphs with typed enabling and adverse
   effects, cycle classification and provenance.
4. B3 extension: introduce a minimal condition/capacity/carrying-cost
   forecast adapter. Reuse exact resource and activity accounting; start
   with controlled perishability, finite storage and maintenance examples.
   Physical mechanisms and forecast operators should be independently
   replaceable by scenario and LOD. Do not commit an arbitrary universal
   carrying-cost coefficient.
5. B4: contingent inter-agent opportunities, including adverse consequences
   and competing plans; B5: persistent psychological preferences.
6. B6: reference-market ablations; preserve the rotated standing positive
   control and test independently. Do not tune to a predetermined price,
   fulfillment rate or forced inventory optimum.

Acceptance examples: identical lots decay differently under different
environments; preservation uses real resources; storage expansion changes
feasibility, not intrinsic utility; a free unused storage slot has no
invented marginal rent; a forecasted loss does not mutate title; a mistaken
belief can produce hoarding; delayed feedback can amplify or settle;
bounded unresolved cycles remain distinguishable from zero value.


## B1/B2 reference evaluator status

Temporal valuation v2 accepts optional actor-attributed timeline.needForecasts:
bounded distributions of typed motivational changes at explicit delays. Changes
persist over subsequent checkpoints. Each forecast can represent correlated
changes in one outcome; separate distributions are independent. The combined
forecast, inflow and action outcome budget remains 256. No forecast mutates
authoritative holdings or history.

The optional compiled model policy
`risk: {version: 1, tailBps: 2000, forceWeightsBps: {food: 10000}}`
blends expected time-weighted force pressure with the mean of that force's
upper tail of trajectory pressures. Fractional probability mass at the tail
boundary is included. A missing or zero force weight means expected pressure;
10000 means entirely tail pressure. A tail mass of 10000 includes the entire
distribution. Hard pressure constraints still inspect the worst individual
checkpoint. Model policy is preserved by compilation and replay, not inferred
from a desired choice. Legacy models omit the policy and retain existing
output shape and scoring. The operator aggregates each force separately;
it is not a joint portfolio-loss tail measure, a risk-seeking model, or a
calibrated personality mapping.

Actual-source adapted V8 verification: all 11 test bodies in
subjective-valuation.test.mjs passed, including B1 precautionary value and B2
risk-sensitive ranking, fractional tail mass, zero-weight parity, policy replay,
hard constraints and invalid policy rejection. The adapter uses a plain-data
structuredClone substitute and a small assertion shim; native Node regression
remains outstanding. Neither policy is enabled in the reference economy yet.

Next: bounded causal dependency graph and temporal feedback classification;
distinguish dependency structure from execution, subjective forecast and
authoritative resource dynamics. A forecast or graph edge alone must not
grant future resources or guarantee another actor's assent.


## Dynamic decision context and cache validity

A perception, forecast, active motivation, or effective risk preference is
an actor-attributed, time-scoped product of context, not a static trait.
Distinguish relatively durable disposition and learned tendencies from
changing beliefs, affect, physiological state, activated memories, goals,
commitments, social context, available attention and perceived circumstances.
These sources can interact causally: a current affective state can change
memory retrieval or interpretation, which changes a belief and hence an
anticipated need or effective tradeoff. Avoid an obligatory single final
mood multiplier or independent additive modifiers. Mechanisms should remain
replaceable by scenario and LOD; do not prescribe arbitrary mappings.

Separate objective event history, remembered experience, currently retrieved
memory, subjective interpretation, forecast and expressed rationale. Later
retrieval or reinterpretation may differ from the original experience without
rewriting it. A decision record must retain the actual contextual inputs,
model/operator revisions, evidence and relevant stochastic realization used
at its evaluation time. Retrospective explanations must distinguish
replayed historical appraisal from a newly constructed explanation.

Cache stable compiled operators, dependency structure, and derived contextual
products separately. Reuse a contextual product only within its declared
validity domain: relevant actor state/revisions, perceived observations,
memory retrieval context, effective policies, time-dependent inputs, and
dependency versions. Use scoped invalidation or explicit lazy recomputation,
including elapsed-time transitions when no new event arrives. A stable
authoritative world revision alone is insufficient; conversely, unrelated
events should not force all cached evaluations to rebuild. Do not leak
unobserved world changes through subjective cache invalidation. Memoization
must preserve deterministic results for the same full inputs and never
resample an already committed realization. Coarse populations may share
contextual computations only where equivalence is warranted at the active
LOD; individual refinement must preserve the established decision evidence.

A pinned decision snapshot and a live decision context have distinct roles.
The former enables replay; the latter generates the next appraisal. An
ongoing commitment does not imply an unchanging motivation: reassessment
may alter intentions, while cancellation or changed execution remains
subject to its own feasibility and authoritative consequences.

B3 should expose dependency provenance and time scope suitable for this
architecture, without requiring the complete affective or autobiographical
model. B5 must bind effective psychological preferences and forecasts to
persistent and transient actor state, rather than treating the B2 compiled
reference risk policy as an immutable lifelong disposition. Acceptance:
identical external situations with different context may produce different
decisions; identical full snapshots replay identically; irrelevant state
changes preserve reusable products; relevant state or elapsed time expires
them; replay remains valid after the actor's beliefs change.


## B3a structural dependency operator

`causal-dependency.mjs` implements normalized actor-attributed graph
snapshots (128 nodes, 512 edges), typed nodes and directed prerequisite/cause
to dependent/consequence edges, explicit mechanism identifiers, nonnegative
BigInt lags, scoped context revisions and causal evidence references.
`dependencyGraphValid` checks actor, inclusive asOf/exclusive validUntil,
and only the declared contextual revision keys. It does not generate
revisions, determine observations, or authenticate journal evidence.

`classifyDependencyCycles` uses strongly connected components on both
the zero-lag subgraph and full graph. Instantaneous cyclic components are
unresolved by this operator; delayed cyclic components may contain such
unresolved subcomponents. No fixed point, amplification, stability, or
psychological diagnosis is inferred from graph structure alone.

`traceDependencies` performs deterministic bounded breadth-first
exploration in either direction. The state key is node plus accumulated lag;
convergent paths share that state while preserving encountered edges.
Forward offset denotes elapsed time; backward offset denotes lookback
distance, not an absolute predicted timestamp. Edge, state and depth cuts
are explicit, distinct from horizon cuts. `complete` means structurally
explored within the selected horizon and work bounds, not numerically
solved; reachable unresolved instantaneous components are reported
separately. The operator does not infer AND/OR prerequisites, probabilities,
resource quantities, valuation or execution authority. Repeated traversal
of a dependency is not evidence of additional value or assets.

Five actual-source test bodies passed in adapted V8, after correcting a
fixture assertion that omitted a retained feedback edge. Native Node
verification is outstanding; no remote CI used. Next B3b: establish
bounded typed requirement/effect bindings and alternative portfolio
generation against the existing temporal evaluator; integrate condition
and storage feasibility without turning structural dependencies into
unconditional future receipts or duplicating inventory. Keep the
structural graph distinct from the executable mechanisms and pinned
decision snapshot.


## B3b executable activity dependency bindings

Temporal cashflow v2 uses may now declare optional `requires` as an AND
of OR groups. Each alternative names a prior use and a nonempty set of
acceptable outcome indices, optionally with a causal edge ID. A selected
use starts only when every clause has a completed qualifying outcome in
that forecast branch. An unselected, skipped, unfunded or unsuccessful
prerequisite cannot satisfy the clause. Instantaneous uses must complete
in a strictly earlier phase/tick than their dependent; delayed completion
may precede a new start at the same tick under the existing completion
phase. A failed gate logs prerequisite-unsatisfied and the failed clause
indices, without spending resources or sampling that use's outcome.
The legacy no-gate path retains its scoring and result shape.

`dependency-valuation.mjs` exposes `bindDependencyUses`, a bounded
adapter (six supplied activity occurrences) which verifies actor/context
validity, graph edge identity and direction, explicit enabling/requiring
relation, occurrence timing including edge lag after predecessor completion,
and outcome indices. Bindings refer to activity nodes; resource feasibility
remains with exact evaluator cashflow. Graph and edge evidence is included
in contextual evidence; the adapter returns the normalized graph and supplied
bindings as a separate provenance receipt. The evaluator snapshot pins the
actual outcome gates, not the complete graph receipt; callers wishing to
audit the graph derivation must preserve that receipt alongside the snapshot.
Only explicitly bound edges impose activity gates. The adapter does not
infer AND/OR semantics or missing requirements from topology. It enumerates
bounded subsets, omitting those with no selected alternative for a required
clause. The evaluator resolves resource competition and uncertain outcomes.
This is scheduled conditional execution, not an adaptive search policy
choosing fresh plans after each branch, or a simulation of other actors.

Actual-source adapted V8 execution: 19/19 test bodies across causal-dependency,
subjective-valuation and dependency-valuation suites, including three new
binding tests. Tests cover AND/OR completion gates, failed-branch fuel
retention, competition for one note, deterministic replay, stale context,
edge identity, lag, outcome bounds, instantaneous recursion and unselected
prerequisites. The adapter uses a plain-data structuredClone replacement
and assertion shim; native Node remains outstanding. No market scenario
uses these bindings yet. Next B3c: condition, decay, capacity and carrying
consequences, with a forecast adapter distinct from authoritative lifecycle.


## B3c condition and carrying forecasts

`carrying-forecast.mjs` normalizes optional temporal cashflow v2
`timeline.carrying` (version 1): up to 32 dated condition-class
conversions and 16 shared capacity pools. Conversions move an explicit
rational fraction of a projected opening holding to another disjoint
holding class. Numerator, denominator, quantity and capacity are BigInts.
Same-phase conversions read the opening balances and apply net deltas,
with one outgoing conversion per source per tick. They run before new
completion receipts and inflows; newly arrived material is not exposed
to the already elapsed interval. Fractional lots round down; the
reference operator has no residual accumulator or continuous aging
model. Scenario/LOD authors must choose consistent class units and
granularity. A conversion conserves the sum of its represented quantities;
the operator does not authenticate physical material identity or assert
general mass conservation across arbitrary units.

Capacity pools have fixed capacity plus capacity contributed by explicit
holdings; occupancy is the sum of exact per-unit contributions from all
included classes. Projected branches check occupancy at tick zero and
every scheduled forecast/activity/checkpoint boundary after the tick's
receipt and activity phase. Transient within-phase occupancy and capacity
reservation during unfinished work are not represented. A positive
overflow is an explicit hard portfolio constraint, not automatic
disposal, extra storage, or a psychological penalty. Existing spare
capacity has no invented marginal rent. Expansion, preservation and
disposal can be supplied as ordinary resource-funded activities.
Unknown required holdings fail closed. Evidence is checked against the
actor's snapshot and replay preserves the original carrying contract.

These are conditional actor-attributed inventory forecasts; no
authoritative ledger, title, physical storage, or environmental condition
is mutated. Real condition/location class ownership, age transfer,
maintenance and destruction events require later authoritative bindings.
The operator does not yet implement compulsory recurring carrying
payments, contingent failure from nonpayment, stochastic decay or a
general physical maintenance simulator. These must not be replaced with
arbitrary motivation penalties. Existing reference markets omit the
optional policy and remain unchanged.

Four new actual-source carrying test bodies passed in adapted V8,
covering preservation expenditure, conserved condition conversions,
shared capacity, expansion/disposal, unknown holdings, delayed receipts
and replay. Combined focused suites: 23/23 (11 subjective valuation,
5 causal dependency, 3 executable dependency, 4 carrying). Native Node
verification remains outstanding. The adapter used a plain-data
structuredClone substitute and assertion shim, not remote CI.

Next: extend carrying consequences with explicitly timed compulsory
resource exposures and conditional consequences, then build actor-known
contingent inter-agent opportunities on the same branch accounting.
Keep actor forecasts and execution authority separate.


## B3d recurring carrying exposures

The optional carrying forecast now accepts up to 16 exposure schedules
and 64 expanded occurrences within the horizon (at most 32 per schedule).
Each schedule specifies an explicit holding trigger and positive minimum,
first delay, recurrence interval, count, priority, and resource costs as
fixed plus per-trigger-unit exact BigInt quantities. Each occurrence reads
the then-current projected holdings, not the original inventory. A missing
trigger skips that exposure. Paid/unpaid outcomes may specify distinct
quantity-conserving condition-class conversions. A multi-resource payment
is atomic: insufficient holdings debit nothing. No automatic borrowing,
partial payment, arrears, refund, or contractual settlement is inferred.

At each due tick, existing condition transitions run first, followed by
completion receipts and inflows, then carrying exposures, then discretionary
activity starts. Lower explicit numeric priorities execute first; coincident
exposures with equal priorities are rejected rather than ordered by arbitrary
IDs. This is an authored reference service/payment policy, not a general
agent choice to honor a debt or a universal physical event ordering.
Conditional conversions read post-payment opening holdings, with no
same-exposure cascade. Separate exposures may interact through successive
balances. Capacity checks remain at the post-activity boundary. The actor
can plan to earn, acquire, consume or dispose ahead of a deadline, and a
same-tick prior receipt can fund the due exposure. The evaluator records
each occurrence, trigger, exact due/paid lots, status, conversions and
evidence. Unknown required holdings fail closed; omitted exposures preserve
previous scenario behavior.

Disposal does not automatically imply the loss of every associated
capability: the scenario must bind the separate physical consequence
(e.g. moving preserved inventory to an uncooled class when a refrigerator
is relinquished). Likewise, an unpaid bill is not inherently a loss of
service; the authored unpaid conversion expresses that specific forecast.
The implementation is deterministic conditional forecast accounting, not
authoritative billing, physical maintenance, stochastic outages or
contract enforcement. No existing market scenario enables it.

Three new actual-source regression bodies cover recurring resource
competition and subsequent decay, trigger disposal and deadline receipts,
explicit priority and atomic multi-resource failure. Combined focused
suites passed 26/26 in adapted V8 (11 subjective valuation, 5 structural
dependency, 3 executable dependency, 7 carrying forecast). Native Node
verification remains outstanding; the adapter uses a plain-data clone and
assertion shim. No remote CI invoked.

Next B4: actor-attributed contingent inter-agent activity chains. Preserve
the distinction between perceived opportunity and authoritative assent,
capacity, commitments and execution. Begin with a bounded conditional
exchange/manufacturing/reacquisition chain, and compare the reference
market against the existing rotated standing and motivated controls without
tuning preferences or imposing target circulation.


## B4a conditional external activity forecasts

`contingent-forecast.mjs` and temporal cashflow v2 support optional
`timeline.externalActivities`: up to eight actor-attributed stages, each
with an external actor distinct from the evaluating actor, mechanism ID,
explicit delay, bounded named outcome distribution, evidence and optional
prerequisites. A stage may depend on exact hypothetical offer terms
(give/receive from the evaluating actor's perspective) and on AND/OR
clauses over earlier local activity completions or external outcomes.
Offer-gated stages are inactive in the retain baseline; an unrelated
transfer or unmatched bundle cannot activate them. Stage triggers describe
the hypothesized causal effect of the offer assuming settlement, not the
probability of that offer's acceptance. The offer trigger matches exact
lot terms, not an authoritative counterparty identity or settlement ID.
The provider must construct a counterpart-scoped context; stronger
identity/evidence binding is needed before general market integration.

External stages occur after earlier completions, inflows and carrying
exposures and before local activity starts. Prerequisites must respect
causal time: delayed local completion at the stage tick can qualify;
instantaneous local outcomes and external outcomes require an earlier
tick. Local uses can declare `requiresExternal` as AND/OR clauses over
earlier external outcome indices. Inactive stages and unsatisfied gates
are logged, do not sample outcomes, and do not spend local resources.
A stage outcome is a named forecast, never a receipt, cost, physical
effect, reservation, promise, or authoritative action. A later local
exchange must separately account for funding, success and receipt.
The existing 256 combined outcome budget includes external stages.
All supplied external distributions are conditional scenario/actor
estimates, not probabilities inferred by this operator. Correlated
stages can be gated on a common earlier outcome; otherwise distributions
are sampled independently conditional on their gates.

Controlled appraisal: an extractor with five notes, one raw lot and no
food has no incremental use for another note alone. A raw-for-note offer
that enables a forecast manufacturer completion (50% in the fixture),
followed by a separately funded conditional purchase (50%) and consumption,
gives expected gain 0.25. Retain pressure 1, candidate pressure 0.75.
These are deliberately illustrative probabilities, not market calibration,
and no actual production or exchange is executed. The tests also cover
a future local supply activity enabling successive external stages, failed
branches, exact offer matching, evidence, timing, attribution, replay and
budget rejection. All 29 actual-source focused test bodies passed in
adapted V8 (three contingent, seven carrying, three dependency valuation,
eleven subjective valuation, five structural dependency). Native Node
verification remains outstanding; a plain-data structuredClone substitute
and assertion shim were used, not remote CI.

Next B4b: generate stage forecasts from actor-attributed opportunity,
capability, availability, production and exchange evidence; explicitly
scope the enabling offer to the intended counterpart and track perceived
external output quantity and competing claims where required. No stage
outcome alone guarantees a sale or reserves scarce stock. The current
operator has no external inventory/capacity accounting, endogenous
counterparty decision model or dynamic branch-specific plan generation.
In particular, do not grant multiple purchase opportunities an unbounded
claim against one predicted output. Unknown opportunities must remain
distinguishable from observed impossibility and known availability.
Integrate only after controlled evidence/forecast regressions, then
compare against the prior rotated standing/motivated controls. No market
provider or scenario has been changed in B4a.


## B4b reference evidence, counterpart scope and predicted output

External offer triggers may specify a counterpart. Proposal appraisal
sets the actual other participant when scoped triggers are present;
settlement replay checks a supplied snapshot counterpart against the
actual bilateral participants. Exact lot matching is still required.
Unscoped legacy triggers remain accepted for controlled fixtures.
The authoritative settlement and exchange-search changes have not been
exercised in a native coupled run yet.

External stage outcomes may describe finite predicted output as exact
lots. This creates a distinct branch-local availability pool keyed by
stage occurrence and unit, never local title or an authoritative
reservation. Immediate local uses can explicitly claim that pool with
externalClaims; claims must match the corresponding receipt quantities,
and availability is checked before attempting the use. Successful
receipts debit the pool; unsuccessful attempts leave it available.
Multiple purchases claiming the same output compete for the same
quantity even within a tick. This is not global competition between
actors: separate appraisals and separate authored stage occurrences
can still overlap, and providers must avoid duplicating physical
opportunities. Claims are optional for legacy forecasts, and delayed
claims, intervening external depletion, adaptive order and generalized
multi-agent market clearing remain future work.

contingent-experience.mjs provides a reference actor-attributed
activity observation estimator (fresh exact mechanism/counterpart
scope, explicit optional prior, unknown observations censored) and
an adapter for the existing negotiation experience estimator (assent
then conditional settlement). projectObservedSupplyChain assembles
a scoped external production stage and independently funded purchase
from a supplied actor-known capability, explicit known input/output
lots, observation window, opportunity timing and exchange terms.
It distinguishes no estimate/stale capability from a zero probability
estimate. A zero estimate is not proof of objective impossibility.
Capability and observation acquisition and authentication remain the
knowledge provider's responsibility; this helper never inspects
private counterpart holdings, decisions or authoritative production
history. The current reference estimator is a replaceable count model,
not a full context-conditioned psychological forecast. No assumption
of independent stock availability is encoded in the negotiation
estimate. The chain is conditional on initial offer settlement,
not a guarantee of assent or an authoritative production commitment.

Five new actual-source regression bodies passed (two finite output and
scope tests, three evidence adapter tests). Combined focused suites
34/34 passed in adapted V8 using a plain-data structuredClone substitute
and assertion shim. No remote CI. Native integration of exchange-search,
settlement, negotiation replay and the full economy remains outstanding.
No reference market flag or behavior has been enabled in this increment.

Next B4c: expose actor-known production capability and observed outcomes
through the reference market's knowledge/interaction mechanisms (not
private ledger scanning); bind candidate-specific opportunities through
the negotiation provider; include available local input/stock evidence,
arrival schedules and forecast provenance. Run controlled comparison
against the rotated standing and motivated baselines before changing
motivation weights, prices, output quantities or other parameters.


## B4c1 reference production knowledge

production-knowledge.mjs implements a bounded reference communication
policy: explicitly advertised production inputs, outputs and cycle
schedules become known at a directed contact only if the modeled
inbound channel is received. The advertisement is an authored public
claim, not a read of the counterparty's actual private recipe or stock.
The provider receives the existing replayable perception snapshot.
The advertisement adapter checks actor/counterpart/time scope and
replays the perception result; no new journal effects are authorized.

The listener's own settled negotiated outcomes identify prior deliveries
covering the advertised input bundle. Multiple deliveries preceding
the same advertised cycle are deduplicated. At a subsequent received
contact, the supplier-side truthful reporting policy can communicate the
result of the first advertised cycle after each qualifying delivery.
Completed reports carry the production completion event reference;
an explicit failure report is permitted only after its deadline.
Absent reports remain unknown, not failures. The reference speaker
reports cycle results, not private balances, holdings, appraisals,
commitments or reasons for failure. A temporal association between a
delivery and a later completion does not establish that the delivered
material was used or that the delivery caused the completion.
This small reference policy uses a bounded recent completion index
derived from the journal at the speaker-side boundary. No generalized
public observability, independent truthfulness model, or persistent
autobiographical receipt store is implemented. Repeatedly hearing an
old result does not refresh its source-time evidence window.

The optional productionKnowledge flag (requires upstream) pins the
advertisements, twelve-tick observation window, no-prior estimator and
truthful reporting policy in the negotiation provider configuration.
When decision diagnostics are enabled, customer negotiation menu rows
include knowledge with capability, advertisement, observations,
evidence and the completion estimate. The estimator preserves report
and source-event provenance and distinguishes unknown from zero.
This is a diagnostic-only ablation: no knowledge-derived stage is yet
added to a valuation menu and no actor's decision should change.
The CLI switch --knowledge=production adds the flag and -know suffix.

Three actual-source production-knowledge tests passed, and the focused
adapted V8 total is 37/37. The pure perception replay function was
loaded from source, with the unused spatial adapter stubbed to fail
if invoked; structuredClone and Node assertions were adapted as in
previous increments. The new full reference experiment regression
asserts unchanged authoritative world and samples versus the rotated
standing control, actual completed-cycle knowledge, and checkpoint/
budget diagnostic parity. This full-engine test remains unexecuted in
native Node. No remote CI was used.

Next B4c2: infer or declare a separate future encounter/arrival
forecast from actor-available observations; resolve the difference
between a predicted completion boundary and a later purchasing
opportunity. The current four-tick horizon can exclude a real
reacquisition route when demand precedes the next encounter. Do not
treat the public schedule of production as proof of contact or
availability. Add candidate-specific enabling stages and purchase
plans without silently removing competing existing opportunities.
Use an explicit prior-only comparison if no qualifying cycle evidence
exists; do not conceal that assumption as observed experience.
Run the knowledge diagnostic first, then compare the integrated
forecast ablations against rotated standing and motivated controls.


## B4c2 dated contact and opt-in contingent market appraisal

contact-forecast.mjs estimates a recorded negotiating contact at an explicit
future delay using only the actor's retained negotiation observations and
current received contact. It deduplicates contact ticks and selects
most-recent disjoint closed historical windows, excluding other
counterparts, regions and stale observations. Absence of a recorded contact
at the endpoint of a closed retained-message window is a negative sample
for this reference recorded-contact estimator, not proof of physical
absence or impossibility. Retention, negotiation selection, activity
commitments and perception can censor the sample; this is not a calibrated
arrival model. No private schedule, pairing formula or future realization
is consulted. No closed windows yields unknown unless an explicit prior
is supplied.

The supply-chain adapter now carries separate production completion,
dated contact, assent and settlement estimates. Contact probability
multiplies the conditional exchange estimate (basis-point arithmetic);
it is pinned in the purchase forecast with its causal evidence.
This reference approximation uses historical contact frequency as a
proxy for contact conditional on production, rather than learning that
conditional distribution directly. The actor's own funds still determine
purchase feasibility and finite predicted external stock is debited only
on a successful purchase.

supply-opportunity.mjs adds an optional, exact raw-for-one-note enabling
offer scoped to the communicated supplier. It requires the actor's own
input to be available, the advertised input/output, an existing
same-good purchase alternative, and a dated contact strictly after
predicted completion and strictly before a scheduled consumption.
Same-tick receipt cannot serve a meal in the same use phase.
Every original portfolio remains in the menu; additional portfolios
substitute the contingent purchase for the same-good ordinary exchange
rather than assuming two independent claims on that opportunity.
The ordinary opportunity remains an independently evaluated alternative,
not an assertion of actual stock availability. A bounded extended menu
of at most 128 supplied plans is accepted only with external activities;
legacy cap is 64. Existing horizon, quantities, prices, needs, weights,
and production/extraction policies are unchanged.

Reference experiment flags: productionKnowledge and contingentSupply,
with optional contingentPrior (explicit 1:1 pseudocount prior on
production and contact estimates, updated with observations). CLI
--contingent=observed or --contingent=prior enables knowledge and supply
valuation together; the former has no production/contact prior, the
latter exposes the startup assumption. Both use the existing negotiation
experience policy and keep extraction decision menus unchanged.
Menu traces include opportunityForecast, including outside-horizon,
unknown and unavailable outcomes, plus estimates and added plan count.
The four-tick horizon excludes many real opportunities, especially
when production completes near the next requirement. Do not interpret
an excluded chain as intrinsic lack of value or tune gains to force
trade. Compare the separate horizon ablation later.

All 40 focused test bodies passed across adapted V8 runs after correcting
one fixture's expected newest disjoint-window selection. The first
combined run hit the tool-call limit before the structural suite; the
subsequent run passed the three new supply tests and five structural
tests. Native coupled experiment regression is added but unexecuted.
No remote CI was used. Next run native tests and the four ablations
(standing/motivated, observed/prior) against existing rotated controls;
diagnose whether limited contact evidence, horizon, or competing
ordinary opportunities prevent circulation. Do not claim restored
market circulation from controlled valuation tests alone.


## B4d1 separate negotiation-horizon ablation

The four supplied native 18-tick contingent reports matched the previous
rotated control aggregate outcomes. Standing observed/prior fulfilled
26/72 requirements with 18 completed extractions, two raw trades and two
manufacturing completions; motivated observed/prior fulfilled 22/72,
two completed extractions, no raw trade or manufacturing. All four
conserved twelve notes and reconciled. The prior enables contingent
estimates but neither policy restored circulation. The analysis exposed
an opportunity timing limitation: the compatible standing extractors
return to their manufacturers at four-tick intervals, while the existing
post-completion forecast search with a four-tick consumption horizon
typically considers a three-tick return. Ordinary direct-service
purchase forecasts also dominate contingent receipts requiring a later
consumption, and extraction decisions do not yet incorporate prospective
contingent sale/reacquisition opportunities.

The opt-in extendedNegotiationHorizon flag requires upstream temporal
prospective-service appraisal and sets negotiation horizon to six ticks.
All negotiation participants use the same horizon. Upstream consumption
uses are generated at each recurring due date within the horizon
(three per good rather than two); requirements use the existing recurring
timeline generator. Ordinary purchases and known own production retain
their previous occurrence counts. Manufacturing, extraction, recovery,
actual requirements, production cadence, money supply, prices, weights
and acceptance thresholds are unchanged. Provider configuration pins the
horizon, and the experiment flag is included on restoration.

The temporal cashflow reference search may explicitly expand from six to
eight base uses (up to 255 subsets). Non-expanded search retains its
six-use limit. The evaluator accepts larger bounded cashflow menus:
256 supplied plans for seven/eight uses and 512 for more than eight,
with the existing 128 external-stage limit for six or fewer uses.
The per-plan eight-use and 256 combined outcome limits remain unchanged.
The contingent adapter substitutes the relevant ordinary purchase,
retains the original portfolios, and allows the expanded bounded menu.
These are explicit experimental computational bounds rather than an
unbounded search or adaptive planning policy.

CLI --planning=6 selects this ablation independently of --contingent,
with suffix -h6. Use six-tick controls without contingent supply as well
as observed/prior policies to separate the horizon effect from the
contingent opportunity effect. Native coupled regression checks all
negotiation menus cover the full due schedule, bounds, conservation,
checkpoint parity and a considered contact delay of at least four ticks.
Native execution remains outstanding.

Actual-source adapted V8 run: 20/20 bodies passed (four supply
opportunity, eleven subjective valuation, five contingent forecast).
New fixture compares observed four-tick contact spacing across horizons,
retains all 255 original extended alternatives, adds 64 substituted
portfolios, verifies scoped marginal gain 0.25 and deterministic replay.
The unused exchange-experience adapter was stubbed to fail if called;
plain-data clone and assertions were adapted. No remote CI used.

Next B4d2: comparable ordinary purchase forecasts using actor-attributed
availability, contact, assent and settlement evidence, with actual receipt
and consumption accounting rather than direct motivational credit.
Do not infer private stock from an unsuccessful negotiation or treat
absence of observations as objective depletion. B4d3: propagate future
supply/reacquisition opportunity value into upstream activity choices
without requiring already-held output. B4d4: actor-directed coordination
and future contact arrangements. Do not tune economic parameters merely
to force circulation.


## B4d2a physical receipt parity (separate ablation)

The optional physicalPurchaseForecast flag (CLI --purchase=physical)
requires upstream, temporal and prospectiveService. Negotiation menus
continue to use the same ordinary topic estimator, amount, authored
arrival assumption and delay as the legacy control. Successful ordinary
purchases instead credit one projected lot of the relevant good and
have no direct motivational effect. Unsuccessful outcomes receive and
spend nothing. The existing cashflow evaluator checks tender exposure,
posts successful receipts after the use phase, and requires later
consumption to debit inventory before providing service. No new ledger
events or authoritative settlement rights are introduced. Ordinary
purchases and contingent purchases can therefore be compared at the
same receipt/consumption resolution; the same-good portfolio
substitution continues to prevent independent double claims on that
opportunity. This changes only upstream negotiation appraisal, not
extraction, manufacturing, recovery or actual consumption schedules.
Provider configuration pins the policy for checkpoint compatibility;
experiment configuration retains it for restoration. Legacy defaults
are unchanged.

Focused actual-source adapted V8 verification at
90bf76571aac02cbb4dd52906f1726d54dce3c04: 6/6 supply-opportunity test
bodies passed, including two new regressions. The real economic
experience module, exchange search, contact estimator, contingent
projection and subjective valuation were executed; ESM imports,
Node test/assert and structuredClone were adapted, and two unused
encounter helpers were stubbed to throw if invoked. The physical
receipt fixture checks a same-tick meal cannot spend a pending receipt,
later consumption spends exactly one lot, failure retains tender,
unfunded purchase cannot relieve pressure, and snapshot replay.
A controlled equal-timing/equal-probability ordinary versus contingent
receipt comparison yields equal expected pressure 0.5 and zero
incremental gain from the alternative. The new coupled experiment
regression checks actual menus, legacy control, conservation and
restoration but remains unexecuted. Node 22 is present in the sandbox
but repository cloning fails DNS resolution; source access is via the
GitHub connector. No remote CI invoked.

This is accounting parity, NOT evidence parity. The ordinary
topic-level success estimate and authored arrival/delay remain the
legacy abstraction and are deliberately preserved in this ablation.
Do not interpret the estimate as a separately established probability
of physical availability, contact, assent or settlement. B4d2b must
build actor-attributed comparable forecasts from known counterpart
opportunities and dated evidence, preserving unknown availability
and avoiding omniscient inventory reads. No probability, price, need,
production cadence or money supply tuning.

Native verification:
```powershell
git pull --ff-only
node --test historical-simulator/supply-opportunity.test.mjs historical-simulator/market-experiment.test.mjs
```

For each standing/motivated scenario and each control/observed/prior
policy, repeat the prior six-tick command with --purchase=physical.
Compare to the matching six-tick run without that flag. Optionally
repeat the four-tick contrast separately. Do not claim restored
circulation from focused valuation tests.


## B4d2b ordinary actor-local acquisition forecasts

Opt-in observedPurchaseForecast requires physicalPurchaseForecast.
purchaseContactPrior optionally supplies the same explicit 1:1
contact pseudocount prior used by the contingent contact estimator.
CLI --purchase=observed or --purchase=prior enables physical receipt
and actor-local acquisition together, without changing the existing
--purchase=physical ablation. The ordinary contact prior is independent
of --contingent; both can be matched for a controlled comparison.

ordinary-purchase.mjs discovers reference trading routes from received
proposals/counters, observed settled receipts, and the current
communicated public specialty. It uses only scoped actor-local history
and the current inbound communication; it has no world or ledger
dependency. Historical offers and receipts are route knowledge rather
than evidence of current stock. Availability is explicitly unknown.
A failed or refused exchange is not a stock observation. The same
counterparty-specific conditional assent and settlement estimator and
recorded-contact estimator used by the contingent chain are applied.
The conditional exchange estimate already includes settlement risk;
no additional independent stock probability is invented.

For the current communicating peer, forecast windows are anchored to
the current encounter. A different retained peer is anchored to that
peer's latest retained negotiating contact, and target delay measured
from that anchor includes elapsed time. The latter is a conservative
phase-from-last-contact reference approximation: its windows close at
that anchor, not at current time. It is not an active search or meeting
commitment model. The retained history is age-filtered as of decision
time. Only positive delays strictly before the last consumption
opportunity are considered. Each good retains one ordinary purchase
slot, ranked by contact-adjusted probability, earlier timing, then
counterparty identity. Unknown or zero estimate produces a no-receipt,
no-payment placeholder, preserving contingent substitution. This
bounded ranking is not a complete utility-based portfolio search over
suppliers and dates. No simultaneous ordinary/contingent claim on the
same slot is introduced. Ordinary and contingent alternatives may use
different counterparties; the substitution is a conservative menu
limit, not an assertion of physical competition between those parties.

The reference policy does not yet communicate current inventory
quantities or forecast their persistence, independently estimate
physical availability conditional on contact, or authenticate all
subjective forecast inputs on replay. Contact observations are
retained negotiation messages rather than all perceived encounters.
As in the contingent adapter, contact probability is inferred from
closed retained-message windows, not guaranteed physical access.
The observed ordinary policy therefore improves evidence comparability,
but complete availability evidence and active coordination remain
open. Current route advertisements are synthetic reference statements.
Decision diagnostics expose candidates, selected estimate, dated
anchor, conditional components and unknown availability. Selected
use evidence and probability/timing are recorded in the valuation
snapshot; the complete diagnostic candidate set is not persisted as
authoritative historical evidence.

Verification: 3/3 new focused actual-source test bodies passed in
adapted V8 at 8c40a2ffa05e7b0376356ef85b9e386ac1ce50b8 using actual
ordinary-purchase, contact-forecast and contingent-experience source,
with adapted ESM and Node test/assert and a synthetic actor-local
experience provider. Cases cover observed four-tick return and 40%
combined probability, unknown contact, explicit prior, failed exchange
not stock evidence, inbound gating, other-peer anchor and expiry.
The coupled market regression with both policies enabled, six-tick
horizon, diagnostics, conservation and checkpoint restoration is
committed but not executed here. No remote CI invoked.

Native:
```powershell
git pull --ff-only
node --test historical-simulator/ordinary-purchase.test.mjs historical-simulator/supply-opportunity.test.mjs historical-simulator/market-experiment.test.mjs
```

Compare physical-only controls against observed and prior-assisted
ordinary purchase forecasts at matched horizons; compare contingent
off/on separately and match the explicit contact priors. Do not
interpret suppressed startup trades as proof of a broken evaluator;
the observation-only model can have no usable contact evidence.
Next B4d3: prospective extraction output as a conditional local
resource enabling a sale and external production/reacquisition
opportunity, with exact gates and resource competition; retain the
distinction between predicted cooperation and independent assent.


## B4d3 prospective extraction and downstream reacquisition (first increment)

The opt-in extendedExtractionHorizon flag requires motivated extraction,
prospective service and no effort-choice policy. It extends only
extraction appraisal to eight ticks; the separate contingentExtraction
flag adds a conditional sale/manufacture/reacquisition opportunity.
CLI --extraction=long and --extraction=chain select these independently
of the negotiation planning horizon and purchase policy. Restrict the
CLI to a compatible scenario such as renewable-motivated. Default
four-tick extraction and standing extraction remain unchanged.

The long control retains the original three consumption opportunities
and direct note purchase and raw barter; it adds a late primary meal.
The eight-tick requirement schedule includes all due dates, but the
bounded action menu does not include every possible consumption action
or acquisition sequence. In particular, cumulative pressure can clip
late relief when earlier requirements are missed. Do not interpret
zero incremental gain as intrinsic worthlessness of the chain.
The chain variant retains these same opportunities. At extraction
completion, a hypothetical sale debits an actual branch-local raw
lot only if funded and successful and credits one note. A later
external manufacturer stage requires the successful sale outcome,
not merely a plan to sell. Successful forecast production supplies
two predicted external lots; a later purchase requires successful
production, tender and one available predicted external lot.
The purchase debits tender and consumes its external claim only on
success; the receipt can fund the later meal. Failed extraction
cannot provide new raw stock, but existing raw stock can fund the
same downstream chain independently of extraction. No unconditional
money, goods, motivation or external cooperation is created. The
actual production and settlement operators remain authoritative.

Reference adapter uses public scenario specialization and the
advertised two-tick production cadence, with sale at extraction
completion, manufacture two ticks later, purchase two ticks after
that. It uses actor-local exact bilateral assent/settlement estimates
for sale and purchase, and dated recorded contact windows anchored
to the latest retained contact with that peer; if none, an explicit
1:1 contact prior supplies 0.5. External completion currently uses
an explicit 1:1 prior (0.5), not a measurement of actual production
or a read of private recipe/stock/decisions. Production reports are
not yet retained for extraction-time appraisal outside the encounter.
The two contact estimates and other conditional stages are combined
under the bounded reference independence assumptions; they are not
a calibrated joint distribution or a forecast conditioned on a new
meeting commitment. This is an initial causal propagation mechanism,
not generalized opportunity discovery or negotiation coordination.
The existing direct raw barter remains a separate competing route.

Activity valuation allows up to seven total uses without external
stages, nine with external stages. Enumerated portfolios have at
most eight uses (at most 510 supplied nonempty subsets for nine
candidates). Existing outcome cap of 256 remains. Exact productive
proof reconstruction uses the same enumeration and evidence checks;
existing smaller menus retain their ordering. This is a bounded
search extension, not a scalable planning algorithm.

Focused actual-source adapted V8 verification at
f717314bb045cdafaba0d0520644567873364a07: 3/3 new extraction-chain
tests passed using actual extraction-chain, production-valuation,
subjective-valuation and dependencies, with adapted ESM, test/assert
and structuredClone. Controlled independent 50% extraction, sale,
manufacturing and purchase stages yield gain 0.0625, with conserved
branch-local tender and external stock, failure gates, retention
comparison, and exact productive proof replay. The expanded nine-use
menu test verifies 510 portfolios, maximum eight uses and replay.
The coupled regression at 00159a396a1d9ba835ecfda9ef8954567d78a0d3
is committed but unexecuted here. No remote CI invoked.

Native:
```powershell
git pull --ff-only
node --test historical-simulator/extraction-chain.test.mjs historical-simulator/production-valuation.test.mjs historical-simulator/contingent-forecast.test.mjs historical-simulator/market-experiment.test.mjs
```
Compare identical renewable-motivated scenarios with the default
extraction policy, --extraction=long, and --extraction=chain.
Keep negotiation horizon and purchase policies fixed across that
comparison. No claim that the chain increases extraction or market
circulation. Next: persist scoped capability/production observations
for use away from contact, improve bounded multi-stage scheduling
and service opportunity coverage, then introduce intentional contact
and independent coordination (B4d4). Integrate with effort/rest
choice separately rather than bypassing competing recovery.


## B4d3b retained production knowledge

Optional rememberedProduction requires contingentExtraction and
productionKnowledge. CLI --extraction=remembered enables all necessary
extraction and communication flags. The existing --extraction=chain
policy remains an authored public-route control.

The bounded production-memory operator stores delivered advertisements
and reports keyed by observer, counterpart, region and mechanism.
Reference policy retains at most 64 routes and eight reported cycles
per route, with a 12-tick validity window. Reading does not refresh
knowledge. Advertisement age and report age are evaluated separately;
reports are dated by cycle completion, not latest repeated disclosure.
Reports are deduplicated by advertised due tick, including when the
representative input-delivery event changes. Censored reports do not
erase a previously known outcome; changed advertised terms invalidate
prior reports. Oldest routes are deterministically evicted. Reads and
checkpoints are defensive copies.

The reference provider remembers only the rows returned by its existing
inbound-gated production advertisement/report adapter. Extraction
recalls earlier knowledge, recomputes the next advertised cycle after
the prospective sale, and estimates completion from retained reports
plus the explicit existing 1:1 prior. A fresh known capability without
observed outcomes uses that prior; absent or expired capability does
not yield a chain. No private supplier holdings or current production
decisions are consulted on recall. Sale/purchase probability and the
bounded reference contact assumptions remain unchanged.

The memory is checkpointed in an explicit scheduler rule with no
scheduled activations. Restore checks policy, structural attribution,
observation times and causal event boundaries. This is a subjective
checkpoint state, not yet independently reconstructible from a
dedicated communication journal. The current synthetic truthful
communication adapter, fixed reference route selection, and incomplete
authentication of retained report contents remain limitations. The
selected appraisal captures evidence and compiled prospective stages;
the entire memory state is not asserted as historical objective truth.
The next coordination increment should distinguish remembered
capability, current contact intention, communicated proposal and actual
commitment rather than treating recalled knowledge as guaranteed access.

Focused actual-source adapted V8 verification at
25af6cff5b7de1f8b15fb5cba9a9a1fe06988c3b: 3/3 new test bodies passed
using production-memory, production-knowledge and contingent-experience
source with adapted imports, test/assert and structuredClone. The
unused encounter replay dependency was stubbed to throw. Tests cover
scope, freshness, aging without refresh, defensive reads, checkpoint
round-trip and temporal/event boundaries, cycle deduplication despite
changed delivery identity, censorship, changed terms and deterministic
eviction. The coupled regression at 3cb4c4b470bce61dfe4de074eacd614db5304015
is committed but unexecuted here. No remote CI invoked.

Native:
```powershell
git pull --ff-only
node --test historical-simulator/production-memory.test.mjs historical-simulator/production-knowledge.test.mjs historical-simulator/extraction-chain.test.mjs historical-simulator/market-experiment.test.mjs
```

Compare --extraction=chain and --extraction=remembered with
--knowledge=production enabled in both controls and all other options
fixed. This isolates the remembered-capability requirement and learned
completion estimate from merely observing advertisements. Do not claim
market recovery before native coupled experiments.


## B4d4 persistent intention, bilateral arrangement and directed contact

Implemented a domain-neutral, event-projected intention journal. Formation,
pursuit, deferral, attempt/progress, fulfillment, abandonment and expiration
are distinct transitions with actor ownership, dated review boundaries,
causal predecessors and bounded active counts. A completed attempt may
support fulfillment but a private goal is neither a reservation nor an
objective accomplished fact. Intention and arrangement indexes rebuild
from the authoritative event history; historical lookup verifies the
intention frontier at an earlier proposal. The arrangement journal keeps
delivered proposals, recipient-attributed independent appraisals,
acceptance/decline, cancellation, expiry, missed execution and actual
joint occurrences separate. A current bilateral arrangement is not a
claim on future physical stock or guaranteed attendance. A latest-arrangement
index is scoped to the initiating intention, not a transient attempt
counter.

The scheduled coordination reference uses a deliberate visit to a known
venue and actual contact opportunities. The recipient has its own
decision menu. At execution both parties independently reappraise;
only an actual domain interaction can support completed performance.
The initiating actor separately recognizes whether the performance
fulfilled its motivating goal. A history-driven fatigue observation
can reverse an earlier willingness without changing the appraisal rule.
Controls cover cooperation, refusal, cancellation, absence, channel
failure/retry, and completed but inconclusive conversation. These are
controlled mechanism demonstrations, not calibrated human behavior.

Directed contact adds a positive-duration exclusive activity owned by
the searching actor. Formation alone does not acquire that activity.
At completion authority checks actual eligibility, same-region presence
and configured search coverage; failed coverage, absence or a closed
site can all yield the same actor-local not-found observation. A
deterministic draw is keyed by world, actor, counterpart, intention and
start tick rather than unrelated event IDs. A successful search produces
a modeled observation interaction recognized by the existing encounter
peer/context interfaces; it does not establish awareness, message
reception, assent or settlement. The searcher has no direct target
location lookup in appraisal. In-flight commitments and activations
restore exactly; interruption releases the commitment. Current reference
search checks endpoint co-presence, not a continuous spatial route or
guaranteed contact with a moving target. Directed-only reference runs
demonstrate the complete arrangement loop without passive encounters.

The optional reference market policy activeContactSearch requires
rememberedProduction, observedPurchaseForecast and purchaseContactPrior,
and currently excludes effort-enabled scenarios. CLI --contact=directed
is separate from --pairing=rotated and other existing controls. A customer
appraises only recalled communicated capabilities, own stock, known
requirement schedule and bounded actor-local negotiation experience.
Active acquisition uses a four-tick appraisal horizon, one-tick exclusive
search, conditional contact probability and conditional exchange
probability, followed by a physical receipt that must actually fund
consumption. Search does not itself provide utility, create a receipt,
reserve another actor, or bypass normal independent bargaining. The
same remembered route, exact tender and receipt, and matched explicit
1:1 contact prior are available to the passive alternatives at each
positive usable delay. The passive and active alternatives substitute
the same purchase slot rather than double-counting one receipt. The
unchanged minimumGain 0.1 remains operative; no target-dependent
threshold, probability, money, production or pressure adjustment was made.

A selected search forms/reviews a persistent acquisition intention.
Actor-local settled receipt observations can support fulfillment;
contact without the requested receipt can support a failed attempt
and deferral. Search experience retains bounded actor-scoped rows:
not-found is failure, physical contact without a retained negotiating
message is censored, a retained message supports successful negotiating
access. In particular contact success is not evidence of stock.
The existing settlement operator remains authoritative. Optional
same-pair same-tick negotiation dispatch deduplication prevents a passive
and directed contact from creating two negotiation sessions for that
pair; its frontier is pinned on checkpoint restore. Diagnostics retain
compact alternative gains and conditional forecasts; a selected
appraisal retains its full valuation proof. This is a bounded reference
policy, not a general optimal planner. Active/passive estimates and
conditional stages remain simplified; appraisals do not authenticate
every subjective provider input. The reference market currently uses
directed acquisition rather than future supply appointments; generalized
market arrangements, effort/rest/search competition and richer dynamic
need and expectation feedback remain subsequent work.

Verification: actual-source adapted V8 intention/arrangement and
coordination tests passed 11/11 at 9b7e74840b64de09c7a474a6589ba025dea6b396;
expanded coordination/directed tests passed 11/11 at
f4fe5ff7c98bdb27a2e48cd17312f0d82eb9a01e (includes five previous
coordination cases), with four existing spatial tests also passed
earlier. Ordinary purchase and market-contact-choice test bodies passed
7/7 at 26198b4975d40402a174044aa7fb388477feb491. Three new
market-directed-contact test bodies passed at
d3991884dbad317cbfeecc6b9bda64ce981efbd4: selected-search lifecycle
using a controlled synthetic acquisition observer, censored observations,
and actual full reference-market execution and restore. The controlled
observer is not a physical ledger settlement test; the coupled run
uses the actual ledger and negotiation implementation. Actual sources
were loaded through connector-fetched source bundles, with adapted
ESM, Node test/assert and structuredClone; no production stubs in the
coupled run. Native full suite still needs local execution; remote CI
was not used.

Actual-source 18-tick comparison at 26198b4 (checkpoints 4/8/12/18):
renewable motivated, prospective service, rotated pairing, remembered
extraction, prior-assisted ordinary purchase, active contact off/on.
Both fulfilled 26/72 requirements, settled seven exchanges, completed
four extraction and two manufacturing cycles, transferred zero notes
and conserved 12 notes. All samples reconciled. Active policy produced
32 appraisals, selected zero searches, maximum incremental gain
0.020850000000000035. Exact samples, complete final checkpoint and
diagnostics reproduced with budget one and restoration at tick eight.
This is a negative ablation result, not restored circulation. Do not
change gain thresholds or prior success counts to compel search.
Investigate value across multi-stage negotiated supply and deliberate
future commitments, and the effect of dynamic needs and bounded
opportunity menus before calibration.

Native:
```powershell
git pull --ff-only
node --test historical-simulator/*.test.mjs
node historical-simulator/run-market-experiments.mjs --scenario=renewable-motivated --horizon=18 --service=prospective --pairing=rotated --purchase=prior --extraction=remembered --diagnostics=decisions > market-passive.json
node historical-simulator/run-market-experiments.mjs --scenario=renewable-motivated --horizon=18 --service=prospective --pairing=rotated --purchase=prior --extraction=remembered --contact=directed --diagnostics=decisions > market-directed.json
```

CLI derives quarter checkpoints (4/9/13/18) rather than the exact
library experiment checkpoints above; use matched boundaries for
comparisons. Continue B4d4 market appointment integration and B5
dynamic psychological state; preserve the separation of remembered
facts, predictions, intentions, agreements and actual execution.


## B5a — Contextual prospective downside policy

Contextual risk is an optional, versioned per-force operator over
actor-attributed micro-ratio observations. The static risk definition
remains pinned; signed configurable input coefficients derive bounded
effective downside weights at appraisal time. It does not modify
physical outcomes, forecast probabilities, objective holdings, hard
pressure constraints or the minimum gain. Multiple distinct inputs
can contribute to each force; no universal mood multiplier is assumed.
The snapshot pins actor, source model/field/version, observed value,
anchor, evidence and explicit validity interval. Replaying the same
snapshot uses its historical context, not present-day beliefs.
The separate bounded derived-product cache compares relevant observation
identity and values, policy and baseline; unrelated world revisions
are not cache keys. Expired contexts cannot be reused. This initial
cache is available to callers, not a globally installed optimization.

The persistent-state bridge prepares a bounded projection, reads exact
actor-scoped micro-ratio values and uses a conservative one-tick expiry
because decay may occur without a new event. It returns an explicit
work-budget status when not prepared. The reference market uses a
100000-event preparation budget and fails explicitly if it is exceeded.
The optional contextualPreferences policy requires upstream,
prospectiveService and no effort model. It binds the same preference
definition across negotiation, productive work, extraction and
directed-contact appraisal. Own missed requirements supply an authored
250000 micro-ratio salience impulse for the corresponding good; the
salience relaxes toward zero with an eight-tick half-life. A served
requirement gives no additional impulse. The reference maps each
good's salience to its downside weight (0..10000 bps), with a fixed
2000-bps tail. These are illustrative, uncalibrated policy choices, not
an asserted human psychological law or parameters chosen to force
market recovery. A shortfall is not debited again from future needs.
State rebuilds from actual actor-attributed demand events; configuration
is pinned. The static policy remains unchanged by default.

The operator verifies context structure, identity, dated evidence
membership and source definition, not authenticity of every supplied
subjective observation against authoritative world history. More
general effective tradeoffs and memory retrieval/interpretation,
state-dependent subjective forecasts, richer affect/disposition
composition and cross-domain scheduling remain outstanding. This is
B5a, not full autobiographical psychology or final B5 acceptance.

Verification at 7a1385ab6f18f025dc1e04995edfbde09053c950: 28/28
selected actual-source test bodies passed in adapted V8 (3 contextual
risk, 11 subjective valuation, 3 market-contact choice, 7 production
valuation, 3 directed-market and 1 new coupled market experiment).
The larger combined invocation timed out; split verification succeeded.
Existing unchanged dependency source bundles plus changed candidate
source were used, adapting ESM, test/assert and structuredClone;
no production stubs in coupled runs. Controlled history-driven stress
changes risky vs safe selection for the same physical menu; unrelated
actor events preserve reusable context, own events and elapsed time
invalidate it, and prior decisions replay exactly after state changes.

Matched actual 18-tick contextual versus static directed market
comparison: both fulfilled 26/72 requirements, completed four
extraction and two manufacturing cycles, settled seven exchanges,
transferred zero notes and conserved 12 notes. All checkpoints
reconciled. Both ran 32 search appraisals and selected none.
Maximum directed-search incremental gain fell from 0.02085 to
0.010425 with contextual preferences. Of 92 contextual negotiation
menus, 61 had nonzero state. Full final checkpoint, samples and
diagnostics matched after tick-eight restoration with scheduler
budget one. This demonstrates actual preference variation and
determinism, not recovered trade or calibrated psychology.

## B6 candidate ablation matrix — first execution

The prospectiveExperimentSuite exposes fourteen scenarios and thirteen
named matched comparisons. Each contrast changes only one policy
flag or the speech disruption; the older default experiment suite
is unchanged. Separate standing and motivated rotated contingent
controls retain the six-tick negotiation horizon and observed/prior
contact alternatives. The motivated progression independently enables
physical receipt, actor-local observed purchase, contact prior,
extraction horizon, conditional extraction chain, remembered
capability, directed acquisition and contextual downside. Composite
scenario IDs may be up to 128 characters. CLI --suite=prospective
pins the matrix and rejects policy overrides; --scenario selects
a named individual run. Comparisons use explicit matched pairs,
not the order of returned runs.

Actual-source execution at c0c8a023ac257a96c67f70d21b03417b86ff1c72:
all fourteen scenarios ran to tick 18 at checkpoints 4/8/12/18,
including the opening sample (70 reconciled samples total).
All conserved 12 notes. The matrix structure regression passed.
Results, fulfilled/72, extraction, manufacturing, settled, gross
notes transferred:

| Scenario | Fulfilled | Extracted | Manufactured | Settled | Notes moved |
|---|---:|---:|---:|---:|---:|
| standing-rotated-prior | 26 | 18 | 2 | 6 | 0 |
| motivated-rotated-prior | 26 | 4 | 2 | 8 | 2 |
| standing-rotated-observed | 26 | 18 | 2 | 6 | 0 |
| motivated-rotated-observed | 26 | 4 | 2 | 8 | 2 |
| motivated-legacy | 22 | 2 | 0 | 6 | 2 |
| motivated-physical | 22 | 2 | 0 | 6 | 2 |
| motivated-observed | 26 | 4 | 2 | 7 | 0 |
| motivated-prior | 26 | 4 | 2 | 7 | 0 |
| motivated-long | 26 | 4 | 2 | 7 | 0 |
| motivated-chain | 26 | 4 | 2 | 7 | 0 |
| motivated-remembered | 26 | 4 | 2 | 7 | 0 |
| motivated-directed | 26 | 4 | 2 | 7 | 0 |
| motivated-contextual | 26 | 4 | 2 | 7 | 0 |
| motivated-contextual-outage | 26 | 4 | 2 | 7 | 0 |

The matched motivated extraction control avoids 14 extraction cycles
without changing fulfilled requirements/manufacturing and settles
two additional trades. The ordinary observed forecast comparison
adds four fulfilled requirements and two manufacturing cycles;
physical receipt alone does not. The later additions do not improve
final throughput in this bounded fixture. The speech outage between
settled ticks six and twelve gives identical final aggregates; this
does not establish resilience or post-disruption recovery. Do not
force positive deltas through gain/probability/price tuning. The
standing control remains positive for real manufacturing; its exact
current totals should not be equated with older user-supplied reports
from different commit/configuration boundaries.

Native commands:
```powershell
git pull --ff-only
node --test historical-simulator/contextual-risk.test.mjs historical-simulator/subjective-valuation.test.mjs historical-simulator/production-valuation.test.mjs historical-simulator/market-directed-contact.test.mjs historical-simulator/market-experiment.test.mjs
node historical-simulator/run-market-experiments.mjs --suite=prospective --horizon=18 --diagnostics=decisions > market-b6.json
```
The CLI uses quarter checkpoints (4/9/13/18) and the same 6/12
disruption for horizon 18, unlike the explicit library sample
boundaries above. Native full-suite and CLI verification remain
pending; no remote CI invoked. B6 has a runnable candidate matrix,
not acceptance sign-off. Next finish the explicit future market
arrangement boundary and extend context beyond downside risk where
required; run long-horizon and nontrivial disruption controls,
full native regression and geographic/HTTP/browser/scale H6 gates.


## B4d4 continued — staged supply financing and B6 capacity control

A physical supply arrangement can now specify exact advance and return
lots (different units), with a future delivery window. The agreement
does not create assets. At an actual encounter both participants
independently reappraise the advance; the authority checks their
current appraisals, exact terms, contact, actor attribution, causal
frontier, physical holdings/custody and the configured producer recipe.
The advance debits the owner and credits the recipient. A subsequent
ordinary production activation consumes actual raw input and delivers
actual output. At a later contact within the agreed window the parties
independently appraise delivery and actual existing stock can be
transferred back. The ledger rejects duplicates and unsupported
advance proofs. Completion/fulfillment is recorded only after the
return event. Cancellation/miss preserves the funded exposure; neither
automatic refund nor manufactured repayment is permitted.

The supply appraisal compares retention/ordinary opportunities against
a staged portfolio. The advancer spends physical input and forecasts
a conditional future receipt; the producer forecasts funding, work and
mandatory payment from successful manufacture rather than valuing all
output as personal stock. The advance forecasts and exact configured
recipe are checked at settlement. The return provider compares the
promise's configured motivational weight against actual alternative
uses; its decision remains discretionary. Return authority verifies
current independent assent and physical tender, not universal replay
of every possible subjective provider. The controlled reference
commitment weight is illustrative, not calibrated psychology. No
legal debt or enforcement mechanism is implied. Transfers and
arrangement transitions are distinct causal journal occurrences;
the scheduler executes both within one activation. Recovery of an
arbitrary externally interrupted write between these occurrences is
not established. Future productive work/negotiation menus do not yet
bind outstanding promises as ongoing competing concerns. Consequently
funding does not guarantee production, retention, or delivery.

Optional stagedSupply requires remembered production, observed ordinary
purchase, explicit purchase contact prior and no effort policy.
A proposer uses own held input and fresh communicated capability, not
another actor's stock. Six-tick appraisal and a three-tick delivery
window are bounded reference choices. Earliest advertised completion
is the forecast receipt time, not guaranteed attendance. Joint funded
return reliability uses up to eight own recent resolved agreements
within twelve ticks, with explicit 1:1 prior; zero selected advances
means that prior has not yet acquired market-specific evidence.
No gain threshold or success prior was adjusted to force circulation.
Staged transfers have separate measurement counts (advanced, returned,
unreturned, defaulted), independent reconciliation, and gross unit
flows; immediate settlement totals remain distinct.

The optional capacitySufficient control changes only manufacturing
yield (two to four lots per raw input per cycle); raw input quantities,
production cadence, extraction and opening stock are unchanged.
Advertisements and contingent extraction forecasts use the corresponding
yield. With two producers and a two-tick cadence, maximum manufactured
output rises from four to eight lots per two ticks, equal to the eight
requirements of four agents. This is a physical capacity ablation,
not a behavioral improvement or assurance of complete fulfillment.

Actual-source adapted V8 verification: at 7a9d245428ec59ba2aa1e5013c2fcc25020a1a12
all seven new test bodies passed (five staged supply authority/appraisal/
scheduler tests and two extended matrix/coupled restore tests). Three
existing arrangement test bodies also passed earlier. The positive
controlled fixture uses real funding, ordinary scheduled production
with an explicit standing choice, and independently appraised return;
it is not evidence of selection in the reference market. A default
control changes only illustrative promise weight, and retains the
manufactured output without fictional return. Native full suite remains
pending; no remote CI used.

Four additional matched runs to tick 18 at ae278528 (checkpoints
4/8/12/18, including opening):

| Scenario | Fulfilled/72 | Extraction | Manufacturing | Immediate settlements | Advances | Max advance gain |
|---|---:|---:|---:|---:|---:|---:|
| motivated-staged | 26 | 4 | 2 | 7 | 0 | 0.0833333 |
| motivated-contextual-staged | 26 | 4 | 2 | 7 | 0 | 0.0625 |
| motivated-capacity | 44 | 8 | 6 | 16 | disabled | — |
| motivated-capacity-staged | 44 | 8 | 6 | 16 | 0 | 0.0625 |

All twenty samples reconciled and conserved twelve notes.
Capacity-staged final checkpoint, samples and diagnostic trace were
exact under budget-one execution and restoration at tick eight.
Original gain threshold 0.1 remains unchanged.

Actual-source longer runs at 7a9d245 (checkpoints 9/18/27/36,
without disruption):

| Scenario | Fulfilled at 9/18/27/36 | Manufacturing at 36 | Extraction at 36 | Immediate settlements at 36 | Advance appraisals/selected |
|---|---|---:|---:|---:|---|
| motivated-contextual-staged | 24/26/26/26 | 2 | 4 | 7 | 30/0 |
| motivated-capacity | 24/44/60/80 | 16 | 18 | 29 | disabled |
| motivated-capacity-staged | 24/44/60/80 | 16 | 18 | 29 | 16/0 |

All fifteen samples reconciled with twelve notes conserved. Total
observed requirements at tick 36 were 144. Capacity enables continued
circulation after the opening stocks are depleted; financing does not
improve the coupled outcome yet. In the final interval the capacity
control fulfills 20/40 newly observed requirements, not all demand.
This isolates physical yield from the still unresolved behavioral
limitations. Preserve the original low-capacity fixture, rather than
relabel the capacity control as a corrected baseline.

The original 14-case B6 matrix remains unchanged; optional
prospective-supply adds four cases and six single-policy comparisons
(18 cases, 19 contrasts with the default disruption). The next
behavioral focus is dynamic per-force urgency and persistence of
accepted commitments across subsequent production/spending decisions,
not tuning the minimum gain or the joint return prior. Then test
long-horizon disruption/recovery and native/regional integration.
B6/H6 acceptance remains open.

Native commands:

```powershell
git pull --ff-only
node --test historical-simulator/*.test.mjs
node historical-simulator/run-market-experiments.mjs --suite=prospective-supply --horizon=18 --diagnostics=decisions > market-b6-supply.json
node historical-simulator/run-market-experiments.mjs --suite=prospective-supply --scenario=motivated-capacity-staged --horizon=36 --diagnostics=decisions > market-capacity-staged-36.json
```


## B5b — Contextual importance independent of downside sensitivity

Contextual importance is a separately switchable versioned operator
using the same actor-attributed dated observation contract as contextual
risk. Its signed, fixed-point input contributions adjust the effective
weight of a force, not the pressure measurement, physical consequences,
outcome probability, hard constraint, or minimum gain. The multiplier
starts at 10000 bps and is bounded to 1000..40000 bps; unbound forces
retain their original weights. Both plan ranking and offer comparison
use the same effective force weight. The original force registry and
hard worst-pressure checks remain unmodified. The historical snapshot
pins the input observations and effective policy; replay does not read
present-day state. Importance alone does not model a separate temporal
urgency curve or the physiological consequences of delayed relief.

The reference contextualImportance flag is independent of
contextualPreferences (downside sensitivity). It adds separate
priority.<good> persistent fields to the shortfall profile. Each
missed requirement supplies the existing 250000 micro-ratio impulse;
the priority field relaxes with a four-tick half-life, compared with
the downside field's eight-tick half-life. A served requirement
supplies no new impulse. Each priority field contributes up to 10000
bps additional weight to its corresponding force. These are authored,
illustrative reference coefficients, not calibrated psychology, not
a changed minimum gain and not parameters fitted to induce financing.
Independent fields share the same experienced-shortfall event in this
fixture; future configurations can bind different observations and
signed coefficients. Dated validity, scope, version and causal
evidence checks apply equally to both preference bindings.

At ab9b91c the three added actual-source 18-tick runs selected:
importance alone 2 advances, both defaulted; importance plus downside
0 advances; capacity plus both 0 advances. The importance-only
maximum gain was 0.10416666666666652, versus 0.078125 with downside.
No gain threshold or delivery prior changed. Both advances occurred
at tick six, manufacturing occurred at tick eight, and both attempted
returns at tick ten failed because the finished stock was unavailable.
This is the first coupled-market physical funding, not merely a
controlled positive fixture.

## B5c — Funded commitment readiness as a competing concern

The optional commitmentReadiness flag requires stagedSupply. It
extends the reference valuation model with a separate soft
promise-readiness force and preparedness channel, weight one.
A funded, agreed, unexpired arrangement contributes an actor-local
reserve measurement for the recipient's one promised return lot.
The reserve measures preparedness, not performance. It does not
change physical title, create a legal restriction, generate an asset,
or count a promise as fulfilled. No funded promise means no readiness
pressure; expired/resolved arrangements cease to contribute it.
This reference is deliberately bounded to one return lot and the
existing one-active-arrangement-per-actor policy. The appraisal
includes agreement, actual advance and arrangement frontier evidence.

Production and negotiation menus now account for readiness alongside
ordinary service requirements and other uses. Actual periodic
consumption of the promised unit is independently appraised against
retention while the funded arrangement remains open. A surplus lot
may be consumed; a last lot may be retained; sufficiently important
personal consumption can override preparedness. Equal appraisals
favor immediate nourishment. Routine consumption does not use the
negotiation minimum-gain threshold. The actual demand event retains
its appraisal snapshot and causal evidence. Physical consumption
still requires real ledger stock; unserved requirements remain
recorded, not silently satisfied. At actual return appraisal the
readiness measurement is discharged and the already-existing
promise-fulfillment force governs the comparison, avoiding counting
delivery itself as a failure to prepare. This is a soft anticipatory
concern, not a universal theory of commitments or a complete
persistent memory/obligation system. The return provider is still
discretionary and its subjective inputs are not universally
authenticated against objective history.

The new B5/B6 cases at af65ff0 (18 ticks, 4/8/12/18 checkpoints):

| Scenario | Fulfilled/72 | Extraction | Manufacturing | Immediate settlements | Advances | Returns | Defaulted |
|---|---:|---:|---:|---:|---:|---:|---:|
| motivated-staged-importance | 26 | 2 | 2 | 6 | 2 | 0 | 2 |
| motivated-contextual-staged-importance | 26 | 4 | 2 | 7 | 0 | 0 | 0 |
| motivated-capacity-staged-importance | 44 | 8 | 6 | 15 | 0 | 0 | 0 |
| motivated-staged-importance-readiness | 28 | 4 | 4 | 5 | 4 | 4 | 0 |
| motivated-contextual-staged-importance-readiness | 26 | 4 | 2 | 7 | 0 | 0 | 0 |
| motivated-capacity-staged-importance-readiness | 44 | 8 | 6 | 15 | 0 | 0 | 0 |

All samples reconciled and all conserved twelve notes. Exact final
checkpoint, sample and diagnostic parity held for the positive
readiness case under budget one and restoration at tick eight.
With readiness, four physical advances returned four actual lots;
maximum advance gain 0.1709829. Producers retained their last
promised lots at tick 18 when consume-versus-retain gain was
-0.39065; earlier positive-gain consumption remained permitted.
The combined downside control does not select funding. Do not
describe this as a universal improvement from enabling all features.

## B6 repeated financing and funded-return disruption

The named prospective-context suite extends the existing 18-case
supply matrix to 21 cases and 24 matched contrasts. The
prospective-commitment suite extends this to 25 cases and 28
matched contrasts at the default horizon. For horizons that include
tick twelve, with disruption enabled, its additional funded-return
outage closes speech from settled tick eight to tick twelve. This
intervention intentionally falls after the reference first funding
and spans its return window, unlike the earlier aggregate speech
outage. With no disruption requested or shorter horizons, that
stress case is omitted. Existing suite identities and controls
remain unchanged.

Actual-source execution, 36 ticks (checkpoints 4/8/12/18/24/30/36):

| Scenario | Fulfilled at 18/24/30/36 | Manufacturing | Extraction | Immediate settlements | Advanced / returned / defaulted |
|---|---|---:|---:|---:|---|
| motivated-staged-importance-readiness | 28/32/34/38 | 8 | 10 | 5 | 8 / 8 / 0 |
| funded-return speech outage (8..12) | 26/26/26/26 | 2 | 2 | 5 | 2 / 0 / 2 |

Both runs conserve all twelve notes and reconcile all checkpoints.
The undisrupted case funds at ticks 6,14,22,30 and delivers at
10,18,26,34, two bilateral arrangements per cycle. The disrupted
case funds at tick six, actually manufactures, then misses the
repayment window. Its advance remains visible; no new funding or
manufacturing occurs through tick 36. This is a meaningful disruption
effect, but not recovery. The original-capacity reference remains
structurally scarce, and neither run circulates notes. The positive
financing case fulfills 38/144 requirements, not a sustainable
complete economy. The earlier capacity-sufficient control provides
a separate throughput ablation.

Verification at af65ff0cd1cb56afbb011eefc907d067131b89ac:
9/9 focused contextual-risk and commitment-readiness test bodies
passed (six newly added), followed by 25/25 existing subjective
valuation, production valuation, supply advance and staged-market
test bodies. All ran against actual source via adapted V8 imports,
test/assert and structuredClone, with previously pinned unchanged
dependency bundles; no production stubs or remote CI. The native
18-case supply report supplied before this increment established
the previous reference boundary; the expanded native matrix and
full Node regression remain to be run. The entire 25-case matrix
has not been executed in a single final-HEAD run here.

Remaining B6 behavioral issue: the post-default actor's extraction
appraisal still enumerates immediate exchange and the ordinary
sale/manufacture/purchase chain, not the future possibility of
funding a staged return agreement using newly extracted material.
That is a specific missing opportunity family, distinct from
lowering gain thresholds, changing reliability priors or compelling
recovery. Adding it must preserve comparable competing portfolios,
actor-local remembered capability and scoped formation/return
experience, bounded search and actual physical funding. The
importance binding is not yet a distinct temporal urgency model.
H6 remains open for native regression, regional/HTTP/browser and
scale acceptance; no behavioral calibration claim is made.

Native verification:
```powershell
git pull --ff-only
node --test historical-simulator/*.test.mjs
node historical-simulator/run-market-experiments.mjs --suite=prospective-commitment --horizon=18 --diagnostics=decisions > market-b6-commitment.json
node historical-simulator/run-market-experiments.mjs --suite=prospective-commitment --scenario=motivated-staged-importance-readiness --horizon=36 --diagnostics=decisions > market-commitment-36.json
node historical-simulator/run-market-experiments.mjs --suite=prospective-commitment --scenario=motivated-staged-importance-readiness-outage --horizon=36 --diagnostics=decisions > market-commitment-outage-36.json
```


## B6 staged extraction and recovery candidate

Native input boundary: the user reports all tests passing and
supplied the 18-tick market-b6-commitment.json, covering 25 cases
at sample ticks 0/4/9/13/18. All 125 sampled states reconcile.
The low-capacity importance-only case fulfills 26/72 requirements,
advances twice and defaults twice. Readiness fulfills 28/72,
completes four manufacturing cycles and returns all four advances.
The funded-return outage fulfills 26/72 and defaults on both
advances. The native capacity-plus-readiness case fulfills 44/72
with six manufacturing cycles and no advances. This validates the
earlier experimental boundary, not the new recovery candidate.

The optional stagedExtraction flag requires stagedSupply. The
extraction menu now projects a distinct staged funding route
from recently communicated compatible one-lot input/output
capability. The reference chooses the expected funding encounter
at extraction completion and projects delivery at the advertised
manufacturing completion plus one two-tick encounter, within the
three-tick agreed return window. It excludes the route when speech
is currently unavailable, fresh compatible terms are unknown, the
actor has an active intention/arrangement, the expected delivery
exceeds the horizon, or the combined evidence budget is exceeded.
No peer private inventory or future scheduler state is read.
This conservative opportunity policy is not a complete forecast of
future condition restoration or alternative counterpart search.

staged-extraction.mjs distinguishes contact, conditional formation
and conditional funded return. Formation uses up to eight resolved,
exactly matching own proposals in the past twelve ticks; actual
advances count as formation successes even if they default later.
Delivery uses up to eight resolved actually funded arrangements;
only completion counts as success. Both use explicit unchanged
1:1 priors. Known contact is the existing recorded-contact estimate.
The proposal-level formation sample does not include hypothetical
proposals the actor never attempted. The joint delivery estimate
includes production, later contact and actual repayment; multiplying
a separate production or return-contact probability would double
count that uncertainty. The projected route has two exclusive
instantaneous uses: attempted funding consumes input only in the
funded outcome, and delayed delivery requires that outcome. The
waiting period is not occupied activity time. Funding failure
has no material debit; funded default retains the debit with no
output. Nothing in this projection changes the authoritative
arrangement or production rules.

Wider conditional production menus support up to ten competing
uses plus the proposed activity. When exceeding the old menu
limit, deterministic structural pruning keeps at most one
exclusive intention at the same start time and requires selected
local/external prerequisites. At most eight uses per portfolio
and 512 portfolios remain permitted; overflow fails closed.
The reference's mutually exclusive raw barter, raw sale and
funding alternatives share the same raw cost and contact time.
This is a bounded static route-choice search, not an adaptive
same-tick fallback planner. Existing small-menu enumeration is
unchanged. Verification recomputes the deterministic menu and
rejects omitted or altered portfolios. No price, gain threshold,
physical output or probability prior is tuned to force recovery.

The prospective-recovery matrix preserves the previous 25 controls
and 28 contrasts. It adds five matched staged-extraction variants
(importance only; readiness; combined downside and readiness;
capacity and readiness; funded-return outage) plus a matched
outage contrast. When the horizon includes the fixed outage,
the matrix has 30 scenarios and 34 contrasts. Arranged supply
deltas are explicit alongside ordinary settled trade. Compact
recovery diagnostics retain extraction opportunity forecasts,
production assent/gain and selected portfolios, actual supply
events and preparedness decisions, but intentionally omit full
negotiation menus and proof snapshots. Full decisions remains
available for exact appraisal inspection.

Verification at fc1c7aa7aacd9e19ad95814ee9d1ee6b108dd6ae:
4/4 focused actual-source staged extraction test bodies passed
in adapted V8; 11/11 existing subjective valuation test bodies
passed at 4bb315c. The actual matrix structure test passed in
isolation with runtime imports not invoked, and changed module
syntax and a compact trace projection were checked. A combined
larger source load exceeded the connector per-call tool budget;
the full coupled outage/restore regression remains unexecuted.
Six new native tests are committed (four focused, one matrix
structure, one coupled). No remote CI invoked. Do not claim
post-default recovery until the matched native experiment is run.

Native commands:

```powershell
git pull --ff-only
node --test historical-simulator/staged-extraction.test.mjs historical-simulator/staged-extraction-market.test.mjs
node historical-simulator/run-market-experiments.mjs --suite=prospective-recovery --horizon=18 --diagnostics=recovery > market-b6-recovery.json
node historical-simulator/run-market-experiments.mjs --suite=prospective-recovery --scenario=motivated-staged-importance-readiness-outage-recovery --horizon=36 --diagnostics=recovery > market-b6-recovery-outage-36.json
node historical-simulator/run-market-experiments.mjs --suite=prospective-recovery --scenario=motivated-staged-importance-readiness-recovery --horizon=36 --diagnostics=recovery > market-b6-recovery-36.json
$tests = Get-ChildItem historical-simulator -Filter "*.test.mjs" -Recurse
node --test $tests.FullName
```

Next compare actual extraction selections, conditional formation
and return estimates, staged transfers and post-outage intervals.
If extraction is still unselected, distinguish low perceived
return from missing knowledge, timing or opportunity competition;
if selected but funding fails, inspect subsequent bilateral
appraisal. Do not manufacture positive recovery by changing the
gain threshold or replacing failed experience. H6 still requires
full native, geographic/HTTP/browser and scale acceptance.


## B6 native staged extraction result and matched contact timing

The user supplied the completed native market-b6-recovery.json and
market-b6-recovery-outage-36.json reports. The former has 30 cases,
34 matched comparisons and 150 reconciled samples. The latter has
five reconciled samples. The new staged-extraction forecast did not
change any of the five matched variants' final requirement fulfillment,
extraction, manufacturing, ordinary settlement or arranged-supply
totals. At tick 18 the importance-only variant fulfilled 26/72 with
2 advances and 0 returns; readiness fulfilled 28/72 with 4/4;
downside+readiness fulfilled 26/72 with 0/0; capacity+readiness
fulfilled 44/72 with 0/0; outage+readiness fulfilled 26/72 with
2/0. None of 90 extraction choices across the five new variants
included staged funding in its best work or best retain portfolio.
The native reports are experiment outputs, not an enumerated new
full-test log.

The 36-tick outage variant ends with 26/144 fulfilled, two extraction
and two manufacturing completions, five immediate settlements, two
funded defaults, zero monetary turnover and all twelve notes conserved.
Actor zero's staged forecast at tick 13 has 3333 bps funding and
3333 bps conditional delivery, with work gain -0.01329619. At tick
15 funding falls to 2221 bps and gain is zero. Subsequent work gains
remain zero, including tick 25 when the bounded default sample has
aged out and the conditional return prior is again 5000 bps. Thus
the route is known and estimated, not absent; neither retaining
default evidence nor restoring its prior alone explains stagnation.
The existing compact reports do not establish the route-constrained
best scores, or prove that any one remaining mechanism causes the
entire deadlock.

A concrete opportunity-construction inconsistency is that the old
extraction menu offers an immediate delay-zero note exchange using
conditional assent/settlement alone, despite appraisal occurring
before a verified negotiating encounter. Barter waits until
extraction completion, and staged funding also waits for contact.
The opt-in contactTimedExtraction flag requires stagedExtraction
and pins the new reference policy in the extraction checkpoint.
It removes both old direct exchange projections. Given recent
communicated capability and locally available speech, the new
contact-timed-exchange.mjs operator uses an explicit positive delay
and actor/counterpart/region/time-scoped retained contact estimate
for both the one-note and one-raw-lot tender at the completion tick.
The conditional exchange estimates remain separately derived from
exact actor-attributed experience. The receipt probability is the
product of contact and conditional exchange probability; a failed
attempt spends no tender. No current stock or peer decisions are
read. Both tenders retain the same exclusive activity semantics
and receipt cannot feed that tick's preceding consumption.

The contact estimate is anchored by the latest of own retained
negotiation messages and remembered communicated capability,
using the existing bounded recorded-contact operator and unchanged
1:1 prior. The same anchor applies to the chain and staged route.
This is a bounded first future encounter hypothesis, not a
guaranteed arrival, a complete multi-contact adaptive strategy,
or a claim that the peer can deliver the good. No gain threshold,
yield, prior, or underlying economic authority changes. The old
behavior remains available as an explicit control.

Production appraisal now optionally emits a compact route diagnostic.
For each competing use, select the best estimated constraint-valid
portfolio with and without the proposed work in which that use
actually attempts in at least one positive-weight branch. The work
portfolio must still attempt the proposed work in every branch.
Report its score, use IDs, attempted/received branch probabilities
and gain against the best overall retention. Listing an unfunded
or never-attempted use does not count. These are scores of bounded
static enumerated plans, not causal marginal values of each route
or an independently complete planning search. The observer is
outside the authoritative proof; replay does not invoke it and
the proof remains identical. Both staged extraction controls and
contact-timed variants expose the new diagnostic when tracing.
Existing recovery trace mode retains these compact rows.

The prospective-contact-timed suite preserves all 30 previous
specifications and 34 contrasts, then adds five single-flag
variants and a matched outage comparison, for 35 cases and 40
comparisons with the default disruption. Five new native test
bodies cover scoped contact timing, failed exposure, diagnostic
proof parity, matrix preservation, and coupled restoration.

Verification: at 36aa8ce, 18/18 selected actual-source test bodies
passed in adapted V8 (3 new contact-timed tests, 4 staged extraction,
11 subjective valuation). At d8950f6, both recovery and contact-timed
matrix structure bodies passed in isolation, and changed reference
and CLI syntax checked. Full native coupled timing/replay and
regression execution remain outstanding. No remote CI was used.
The expected empirical effect is deliberately not asserted.

Native commands:

```powershell
git pull --ff-only
node --test historical-simulator/contact-timed-exchange.test.mjs historical-simulator/staged-extraction.test.mjs historical-simulator/staged-extraction-market.test.mjs
node historical-simulator/run-market-experiments.mjs --suite=prospective-contact-timed --horizon=18 --diagnostics=recovery > market-b6-contact-timed.json
node historical-simulator/run-market-experiments.mjs --suite=prospective-contact-timed --scenario=motivated-staged-importance-readiness-outage-recovery-contact-timed --horizon=36 --diagnostics=recovery > market-b6-contact-timed-outage-36.json
```

Next compare the feasible per-route scores, before and after the
outage, across the matched controls. If the contact-timing
correction does not change execution, separate lack of expected
physical availability, the late receipt/need-pressure horizon,
limited adaptive retry/option value, and competition between uses.
Do not force an improvement; preserve genuine pathological
outcomes when the mechanisms explain them. H6 integration gates
remain outstanding.


## B6 contact timing: native recovery, residual option value

The supplied market-b6-contact-timed.json executes 35 cases and
40 comparisons, all 175 sampled states reconciled. Its five new
variants versus their matched staged-extraction controls at tick 18:

| Policy | Fulfilled before/after | Extracted before/after | Manufactured before/after | Advances before/after | Returns before/after |
| --- | --- | --- | --- | --- | --- |
| Importance | 26/26 | 2/4 | 2/2 | 2/2 | 0/0 |
| Importance + readiness | 28/30 | 4/6 | 4/4 | 4/6 | 4/4 |
| Downside + readiness | 26/26 | 4/4 | 2/2 | 0/0 | 0/0 |
| Capacity + readiness | 44/44 | 8/8 | 6/6 | 0/0 | 0/0 |
| Outage + readiness | 26/26 | 2/4 | 2/2 | 2/2 | 0/0 |

The 36-tick contact-timed outage report reconciles all five samples.
At tick 9: 22/32 fulfilled, four extraction and two manufacturing
completions. At tick 18: 26/72 fulfilled, still four and two, two
funded defaults. At tick 27: 26/104 fulfilled, four extraction and
two manufacturing completions, two new funded work starts. At tick
36: 34/144 fulfilled, eight extraction and six manufacturing
completions, six total advances, four returns, two defaults.
The previous 36-tick outage control remained at 26/144 fulfilled,
two extraction, two manufacturing and two defaulted advances.
The twelve notes remain conserved and untransferred in both.

Actor zero extracts at ticks 3 and 7, funds at 6, then funds again
at 26 using existing stock, extracts at 29, funds at 31 and
extracts at 35. The mirrored actor follows the same pattern.
At tick 13, the best feasible raw barter portfolio scores
2.91888375 with or without new work and a 0.125 receipt
probability. At tick 25, the best note route is 3.27450875
with or without work and a 0.125 receipt probability.
At tick 29 the raw route cannot be attempted in retention but
can be attempted with work (receipt probability 0.125), giving
positive overall work gain 0.007702824. At tick 35 the raw route
again requires work (receipt probability 0.0555) and overall
gain is 0.004575324. This distinguishes inventory sufficiency
within the bounded menu from a lack of feasible future use.
The contact-timing correction enables recovery but does not
establish broad sustained prosperity, currency circulation,
or an optimal planning policy. Reports are native experiment
outputs, not a complete enumerated test log.

### Explicit terminal service continuation, v1

A resource may enable a future choice without being consumed
in the current planning window. Do not approximate this
by adding a universal utility per unit, a raw material price
or a target accumulation reward. Instead attach one explicit
bounded service episode to temporal physical valuation:
timeline.terminalService (version 1). The optional snapshot
contract contains a contactDelay at or after the prefix horizon,
a serviceDelay strictly later and at most twice the prefix
horizon, a positive integer checkpoint weight, up to eight
distinct service metrics and disjoint holding classes, and up
to eight exchange options. Each requirement has quantity,
baseline service metric, positive delta per lot, and evidence.
Options specify costs, physical receipts, probability of
successful exchange, and known evidence. This is intentionally
a one-action continuation, not a general stochastic program.

For every prefix branch, use residual holdings after all
projected spending/receipts. Enumerate retention plus feasible
single exchanges, excluding those blocked by an existing
exclusive commitment at contactDelay. Each exchange's success
spends the specified lots and receives the specified lots;
failure spends nothing. At serviceDelay consume at most the
remaining quantity required from each distinct service holding.
Service metrics are explicitly measured for this separate
episode; other metrics retain their prefix values or read
remaining reserve stock. No prior checkpoint or actual
physiological debt is erased. Only this model's service-count
measurement is reset at the new episode.

Select one candidate before sampling its own outcome using
the same applicable weighted forces, contextual importance,
force-specific downside blend and pressure limits. Retention
wins an exact tie. The selection is local to the future
episode and observes residual own balances and own commitment,
not the hidden counterparty stock or the subsequent exchange
outcome. Append selected conditional outcome branches and the
additional weighted checkpoint to the original trajectory
evaluation, where risk and hard constraints still see the
whole trajectory. There is no new currency-denominated score.
A successful selected exchange and subsequent consumption are
hypothetical trace actions only. All input evidence must
belong to the snapshot; production proof replay reproduces
the result unchanged. Selected route summaries are optional
diagnostics, not additional committed proof fields.

The operator is limited to 8 service requirements, 8 options,
one continuation and 256 combined outcome branches. No recursive
valuation, no circular resource dependency or same-lot reuse,
no inferred unidentified future deal, no automatic storage
value. Holding a surplus beyond known useful service has no
extra value in this episode. Selection is not a global
precommitted CVaR-optimal adaptive policy. V1 explicitly
rejects combination with carrying or effort continuation
rather than silently ignoring future carrying costs/decay or
exertion. It assumes no intervening transitions between the
boundary contact and the single service deadline. A future
operator can extend to successive service windows, carrying
costs and decay, information acquisition, correlated contact,
multiple activities and recursive needs-of-needs with explicit
cycle control. The existing carrying operator remains intact
for ordinary prefix contexts. No actual event is emitted.

The reference terminalServiceExtraction policy requires the
contactTimedExtraction flag. At the 8-tick horizon boundary
the extractor considers a single contact-adjusted one-note or
one-raw-lot exchange for its known product, estimated using
its retained negotiation history and recent capability, the
same exact assent/settlement and unchanged 1:1 contact prior.
No remembered capability or currently available speech means
no exchange forecast, but residual finished stock can still
meet the subsequent service. The next actual cadence-aligned
due service (delay 9) is a weight-one checkpoint with a
one-lot requirement per good. This scope and weight are
reference modeling choices, not an empirically calibrated
human reserve preference. The main menu, material authority,
reliability priors, thresholds and yield remain unchanged.

The flag is pinned in the extraction scheduler configuration.
Recovery diagnostics include the forecast and best retention
and work portfolios' selected terminal routes, their selection
and receipt probabilities, and expected physical service by
metric. These do not enter the proof or change behavior.

Native experiments: prospective-terminal preserves the 35
contact-timed specs and 40 comparisons, adds five single-flag
variants and matched outage contrast (40 specs, 46 contrasts).
No asserted economic improvement; compare residual option
value and real execution separately.

Verification at 7a583f6: 26/26 actual-source selected test
bodies passed under adapted V8 (8 terminal-service, 3
contact-timed exchange, 4 staged extraction, 11 subjective
valuation). At 6da6fd7 the three matrix structure bodies
passed in isolation; changed reference/experiment/CLI syntax
checked. New native coupled checkpoint, budget-one restore,
trace parity and full regression remain pending. No remote CI.

```powershell
git pull --ff-only
node --test historical-simulator/terminal-service.test.mjs historical-simulator/contact-timed-exchange.test.mjs historical-simulator/staged-extraction.test.mjs historical-simulator/staged-extraction-market.test.mjs
node historical-simulator/run-market-experiments.mjs --suite=prospective-terminal --horizon=18 --diagnostics=recovery > market-b6-terminal.json
node historical-simulator/run-market-experiments.mjs --suite=prospective-terminal --scenario=motivated-staged-importance-readiness-outage-recovery-contact-timed-terminal --horizon=36 --diagnostics=recovery > market-b6-terminal-outage-36.json
```

B6 acceptance should not require a thriving economy: require
accounting, replay, bounded costs, explainable agency and
appropriate reference sensitivity; economic failure must be
possible. After the new experiment, review whether opportunity
evaluation now captures the major causal differences, identify
any remaining structural rather than parameter defects, then
consolidate native full-suite and integrated H6 acceptance.


## B6 behavioral acceptance evidence and final gate

The native prospective-terminal report completed all 40 scenarios,
46 matched contrasts and 200 sampled states, with five additional
reconciled states in the extended 36-tick outage. All 35 unchanged
contact-timed controls reproduce their complete prior compact reports.
The five terminal variants preserve final fulfillment, manufacture,
settlement and arrangement counts. Three increase extraction by two
lots, and all shift work at tick 5 from retention to extraction.
At that boundary actor zero's expected later service rises from
0.1197875 to 0.125, with note fallback replaced by a raw-lot route.
The 36-tick outage preserves 34/144 fulfilled, eight extraction,
six manufacture, six advances/four returns/two defaults; its event
history is not identical to the contact-timed control.

This meets the reference behavioral criterion: explainable instrumental
acquisition, stagnation, default and recovery can arise without a
required market output. It does not demonstrate long-run stability,
historical calibration, general adaptive planning, or full H6
acceptance. The terminal operator remains an opt-in reference policy.
No additional behavior flags or parameter changes are introduced in
this consolidation.

See the final README B6 consolidation section for the exact native
report audit and full regression commands. The read-only auditor
checks compact reports independently of their reported reconciliation
boolean; the new coupled tests exercise it on actual native engine
outputs, including a budget-one restore at the post-outage funding
boundary. The local H6 driver collects commit-scoped native regression
and optional browser/scale evidence. Four focused audit test bodies
passed in adapted V8; the user-provided reports were also independently
checked in Python. Native execution of the new audit and integration
tests is still required. Do not conflate report integrity, replay,
scenario behavior and real-world calibration as a single criterion.


### B6 final acceptance (2026-12-10)

Accepted within the specified reference-model scope. The full
native logs identify clean tracked HEAD
7e9f91d497004013cf2e2b500743e6f9fee616da, Node v26.4.0 Windows
x64, 174 test files. Both runs pass all 757 reported tests;
the coupled B6 and extended post-outage replay gates pass
explicitly. The separately supplied native report auditor output
returns report-integrity-passed for 41 scenarios, 205 samples,
46 comparisons, 126 terminal forecasts and 46 adaptive
portfolios. Its output is not independently SHA-pinned.
All five H6 scale workloads also pass. Browser acceptance
is still setup-blocked, not a B6 failure.

No output target, additional policy, production parameter,
or default behavior change is required to close B6. Preserve
all earlier controls and documented deferred modeling limits.
See README for the tested baseline and separate remaining H6
browser gate.
