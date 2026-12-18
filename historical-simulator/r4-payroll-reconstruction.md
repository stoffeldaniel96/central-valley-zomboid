# R4: Authoritative payroll reconstruction

Baseline: `693070d` (`4e921cd` plus its final-verification record). This increment closes the checkpoint-completeness limitation recorded in [R4 situated compensation collection](r4-compensation-collection.md): collection validation relied on pending employment payroll tasks, so a checkpoint that omitted a recognition credit, its collection task **and** the payroll task silently dropped a legitimate payment opportunity and the attempt itself. It adds no actor behaviour, changes no wage, weight, retry or probability, and leaves the matched eight-day histories byte-for-byte equivalent in every behavioural and economic metric (see Verification).

## Which source is authoritative

The scheduler's explicit tasks and the collection provider's credits are checkpointed components; a validator that derives its expectation from either is circular. The authoritative evidence for "earned and still owed" is:

1. the **economic ledger's obligation records** (issue, partial reduction and clearing are applied by journal replay, so the ledger is not checkpointed and cannot be omitted from a scheduler checkpoint), and
2. the **immutable journal work event** that earned each obligation (`origin.event`), which says whether the employment provider itself authored the work (`evidence.employment`, `contract`, `workBoundary`) or some other qualifying flow accrued the debt.

Alternatives rejected: pending payroll tasks (the thing being validated); a journal scan for production events (global and history-proportional); the service contract's `credited` count (a count without identities); enumerating every ledger record (also history-proportional because cleared obligations are retained as authoritative history).

## Mechanism (no duplicated authority)

- **Open-obligation index** (`deferred-payment.mjs`, exposed as `EconomicLedger.openServiceObligations(contract)` / `openObligationIndexSize()`): `DeferredPayments` already owns obligation status transitions; it now also maintains, in the same two places that clear an obligation, a derived `scope -> Set(id)` index (scope `service:<contract>`). It holds exactly the outstanding obligations (including partially settled ones), is removed from on clearing, is rebuilt automatically by journal replay, and is not a second authority: every returned row is the ledger's own record state. Retained size is the unsettled set, not the number ever issued; the 20,000-obligation regression keeps 5.
- **Pure reconstruction** (`payroll-reconstruction.mjs`): for one job it enumerates that contract's open obligations (one journal read each) and classifies them without mutating anything:
  - *ledger state*: `outstanding` or `partially-settled` (the ledger has no disputed or other unresolved status; if one is added it must be classified explicitly here rather than inferred);
  - *authorship*: `provider` (the journal work event carries this job's employment evidence) or `other-accrual` (an automatic accrual from other qualifying production; legitimately has no payroll schedule and no recognition);
  - *schedule phase* from the immutable schedule `issuedAt + payDelay + retryEvery*(n-1)`: `scheduled` (a future attempt must be pending), `boundary` (an attempt falls exactly on the restoration tick), `exhausted` (every bounded attempt has passed; the debt stays owed with no pending attempt), `unscheduled` (other accrual).
- **Payroll provider restoration hook** (`employment.mjs`, `loaded`): forward, every provider-authored open obligation with an attempt ahead must hold exactly the implied pending task (right key, priority, attempt and boundary); reverse, every pending payroll task must bind to a real obligation of its job with an exact attempt boundary, and a task for an outstanding obligation must have been validated forward (a task for an already-settled obligation is benign, as at runtime). Rejections: `Incomplete payroll checkpoint`, `Invalid payroll checkpoint`.
- **Collection provider hook** (`compensation-collection.mjs`, `loaded`): the pending-payroll-task enumeration and the `payrollRule` option are removed. Completeness now comes from the same reconstruction over the registered jobs: every provider-authored obligation whose payment attempt is still ahead requires its recognition credit (`Incomplete compensation recognition checkpoint`); obligations with no attempt ahead, or earned by other accrual, require nothing. Each saved credit must also match a real earned obligation of that actor and contract.

Because each provider validates against the ledger and journal independently, omitting any combination of credit, collection task and payroll task is detected by at least one of them without any saved component vouching for another.

## Mid-tick restoration (a defect found and fixed)

A budget-limited `advance` can stop with tasks at the current tick still pending. Restoring such a checkpoint was rejected by the collection hook (`Invalid compensation recognition checkpoint tasks`) because it required every pending boundary to be strictly later than the clock; a native reproduction at tick 77 in the enabled town confirmed it before the change. Both providers now accept the two legitimate states at a boundary exactly on the restoration tick (executed: next attempt pending, or none after the final attempt; unexecuted: the boundary itself pending). A credit whose boundary chain should already have retired is still rejected. Residual one-tick ambiguity: for the **final** attempt exactly on the restoration tick, an absent task is indistinguishable from a just-executed one, so that single omission is not detectable (the obligation is then exhausted either way).

## Employment-side lookups

`pendingExplicit(rule).find(t=>t.key===activation.key)` in the immediate-interruption guard now uses the O(1) keyed `scheduler.getExplicit`. The guard's `plan` previously copied every pending employment task (including every payroll attempt) on each planning refresh; it now visits registered jobs and does one keyed lookup for jobs whose worker currently holds that job's commitment (activation order is a total order on `(at, priority, rule, key)`, so enumeration order is irrelevant). A regression records every `pendingExplicit` call made from `employment.mjs` during an enabled run and requires none. The remaining `pendingExplicit(rule)` uses are restore-time validation passes. Not changed: `activity-competition` still calls `pendingExplicit` for each registered source per decision; that is a shared mechanism outside this increment.

## Actor knowledge and provenance

Obligation ids, work-event ids and `lastEvent` values appear only in engine-side validation; reconstruction is read-only and never writes to the journal (a regression asserts event count and revision are unchanged by a validating restore). The worker-owned outcome record no longer copies the ledger's repayment event id or `remaining` balance into its evidence: the repayment (an interaction the worker took part in) is kept only as a causal link, and the observable receipt is `applied`. A regression asserts that every cause of every integrated outcome record is an event the actor participated in and that no `ledgerEvent`, `remaining` or `issues` field exists. This changes only the content of retrospective assessment records, not any decision input.

## Verification

Environment: Windows, Node v26.4.0, `PATH="/c/Program Files/Git/cmd:$PATH"`.

- **Full native suite** (`node --test *.test.mjs`): **1,348 tests, 1,348 pass, 0 fail** (138.7 s). That is the 1,330 of the prior cycle plus 18 new: 10 in `compensation-collection.hardening.test.mjs` (now 31) and 8 in `settlement.test.mjs`.
- **New adversarial coverage.** Coordinated omission (credit + collection tasks + payroll tasks together) in a real town checkpoint and in the harness with no payroll rule at all; payroll-task-only omission; single and total payroll omission, wrong attempt number, shifted boundary and a forged task for a nonexistent obligation against the real ledger; legitimate outstanding obligations with no pending attempt (exhausted, final-attempt boundary, other-accrual, and a real control history at tick 112 in which exhausted obligations are still outstanding alongside scheduled ones and every outstanding obligation is classified exactly once); partial settlement staying open with its true remainder (50 of 250) and still requiring recognition while an attempt remains; duplicate recognition (idempotent), duplicate scheduler keys and duplicated saved tasks (rejected); a restoration at every `budget:1` step of an employment run including unexecuted payroll boundaries, each continued to the final checkpoint; a real-town mid-tick restoration continuing 30 ticks identically to the uninterrupted original; a collection task whose boundary disagrees with its key; journal-read counts independent of settled history; no journal writes during validation; actor-owned provenance.
- **The tests exercise the new behaviour.** Replacing `compensation-collection.mjs` and `employment.mjs` with the `693070d` versions while keeping the new tests fails 10 of them (coordinated omission of payroll tasks, mid-tick restoration, ledger-only completeness, observable-outcome provenance, read counts and others).
- **Matched eight-day pair** (`run-r4-autonomy.mjs 8 payment-collection-pair`): both histories pass every conservation, replay and audit gate; the complete JSON is identical to the pre-change run excluding runtime and RSS (control and enabled; earned 89/73, paid 19/69, outstanding 70/4, 24/20 fulfilled duties, 19 settled, 11 incompatible-commitment, 3 absent-from-payment-location). Elapsed 44.8 s and 34.8 s, partly concurrent with the independent review (not a benchmark).

### Scaling

| Evidence | Result |
| --- | --- |
| `DeferredPayments` index, 20,000 service obligations issued, all but 4 (plus 1 in another contract) cleared | `openIndexSize` 5; `open(scope)` returns only the unsettled |
| Collection restoration reads, harness with 20 vs 20,000 settled obligations and 3 open | 3 journal reads in both |
| Real control history, `reconstructPayroll` over all jobs, day 8 / 16 / 28 | journal events 1,292 / 2,092 / 3,292; open obligations 19 / 19 / 19; journal reads per pass 19 / 19 / 19; 0.13 / 0.12 / 0.12 ms per pass |
| Real enabled history, day 8 / 16 / 28 | events 1,448 / 2,253 / 3,453; 1 / 1 / 1 open obligation; 1 read per pass; about 0.03 ms |
| Control at day 8 | 19 open: 10 scheduled with a pending attempt, 9 exhausted with none (legitimately owed) |

Cost therefore tracks outstanding obligations of registered contracts, not history. These histories end their contracts, so open obligations did not grow with days; the table shows independence from journal length, not behaviour under unbounded arrears (which would scale linearly in the unsettled count, the authoritative quantity). The microbenchmark ran alone; it is a diagnostic, not a formal benchmark.

### Independent review

One standard `he-review` (`rev-20261218T122906Z-01l8sm`, `z-ai/glm-5.4`, max effort, source-first, no implementation authority) ran concurrently with the full suite. It exhausted its 12-turn budget (`max_iterations_reached(12/12)`), so the ledger status stays **incomplete**; the report was delivered and its claims were verified by the parent, but it is not recorded as a completed review. It did not run the full suite, the paired diagnostic or any scratch counterexample (its probe failed on an empty `$TMPDIR`), so its assurances rest on source reading and the two focused test files (111/111). Verdict: sound with limitations; no CRITICAL, HIGH or MEDIUM finding.

- *Confirmed by the parent and fixed*: the collection reverse check did not compare a task's `at` with the time encoded in its key (tampering failed loudly at execution rather than at restoration). Fixed; regression added.
- *Confirmed and accepted as an inherent limitation* (three LOW reports with one cause): a boundary exactly on the restoration tick is ambiguous because the scheduler checkpoint carries no intra-tick execution cursor. A just-executed attempt or collection boundary can be re-added (one repeated attempt or one repeated collection decision, no conservation breach), and the final attempt/credit can be omitted together. These cannot be closed without either breaking legitimate restorations or persisting an executed-through cursor `(at, priority, rule, key)` in the scheduler checkpoint, which would make boundary state exact. That is a shared scheduler checkpoint-format change outside this increment and is recommended as the next step.
- *Not a defect*: a request that the collection hook require exactly one of two candidate boundaries is incorrect in general, because another credit of the same actor can legitimately make the later key pending.
- Reviewer-cleared: index maintenance on every status transition, replay equivalence, absence of false rejections for exhausted/other-accrual/partial/settled/expired cases, dynamic-job registration order, the interruption-guard rewrite, and removal of ledger identifiers from outcome evidence.
- Cost (locally estimated): 12 API calls, 945,953 input tokens (848,320 cache reads, 0 writes), 30,216 output tokens, 26,634 reasoning tokens, about $0.49.

## Limitations

- A pure-function schedule model: reconstruction assumes the provider's fixed `payDelay`/`retryEvery`/`maxPayAttempts` per job and that no payroll task is ever cancelled (true today; asserted by the reverse check for forged tasks, not by an authority). A future policy that reschedules or cancels attempts must update `payrollPhase`.
- Disputed or otherwise unresolved obligations are not representable in the ledger today; the classification is explicit about that rather than guessing.
- The restoration-tick boundary ambiguity described above (no scheduler execution cursor); the recommended follow-up is persisting an executed-through cursor in the scheduler checkpoint and validating pending tasks against it.
- Restoration cost includes one `pendingExplicit` copy pass per rule (employment and collection), proportional to pending tasks, which scales with outstanding obligations awaiting attempts; it never touches the journal or cleared history.
- The competition layer still copies each source's pending tasks per decision (unchanged shared mechanism).
