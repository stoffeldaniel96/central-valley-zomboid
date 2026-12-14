# R3 — choosing how to check a route

At the owner-confirmed baseline `76220632`, persistent concerns could trigger recall, belief admission, reconsideration and evaluation. The new opt-in path lets a person with one of those concerns inspect the connection or ask someone who might know. The same decision can leave the question open.

## What the person can know

A retained cue identifies the topology version, connection and travel mode. The source search in `navigation-acquisition.mjs` receives a summary of the person's current belief. It can discover the following alternatives alongside the existing `navigationTopicOffers`.

| Possible source | Required evidence | What remains unknown |
| --- | --- | --- |
| A local connection | `NavigationDiscovery.localSubject` matches a visible outbound connection in the person's actual region. The subject perception callback, route and location concepts, shared observation action, capability, permission and affordance must pass. | Physical condition, travel time, safety and survey outcome |
| A current contact | An actual interpreted report in the current tick among the receiver's last eight appraisals. The immediate speaker can be known even if the recipient declined the claim. | The speaker's private knowledge, willingness and ability to answer |
| A recalled person | The immediately preceding selected recall on the same topic still falls within the recall window. Only identities returned by `readRecall` survive. | Forgotten identities, unspoken relay origins, other memory candidates |
| An attributed observer | Active, retained, positively weighted evidence for this topic backed by an admitted named report or recall | Any suppressed origin or assumption of independent corroboration |

Identity candidates are deduplicated in the order above, excluding self. A question requires a perceived local subject, recognized concepts and eligible local request speech. The common semantic gate checks the speaker's permissions and actual affordance. The default contact limit is four and the maximum is six per topic. The finite search can miss a better source. Discovery never asks the respondent's discovery projection whether a useful answer exists.

Each question offer includes the prospective respondent, the recipient's directed credibility score and sample count, and whether the observer already has positive weight in this belief. The choice cites the owned identity witness and latest learning event where present. Attribution is read from the admitted source. An administrative lineage identifier is never decoded to recover a person.

## Choice and consequences

The existing individual ranker compares these alternatives together across due concerns. Two appraisal modes are available.

- Supply the usual trusted `appraise` callback for a scenario-specific model.
- Supply `informationValuation: {}` and omit the concern callback to use a small reference model. The expression and trust callbacks remain independent. The model estimates uncertainty as one minus the gap between the two competing support scores. Inspection and recall scale that uncertainty by assumed effectiveness. A question uses the prospective source's credibility with a configurable discount for an already attributed observer. Admission uses the confidence actually obtained, evaluation uses the support margin, and comparison has its own estimated value. This policy assigns no gain to withdrawing a claim. A custom model can value counterfactual revision. Effort conservation is a competing pressure when a ledger is bound.

Reference values are hypotheses, with no empirical calibration. Effectiveness and benefit parameters are millionths. Defaults are 850000 for inspection, 300000 for recall, 300000 for the repeated observer multiplier, 150000 for evaluation and 250000 for comparison. The default effort weight is 0.25. The ranker can reject every option.

A selected survey rechecks the shared observation contract at dispatch. The discovery authority records actual local evidence and recognition provenance. At the next eligible attempt, the actor may admit this observation as firsthand evidence, compare a retained direct report against it, do something else or do nothing. Comparison requires the same local subject and original observation tick, distinct authorship and named attribution. Only the first eligible comparison is offered. SourceCredibility enforces its origin frontier. A later observation cannot retrospectively establish whether an older report was reliable. In this slice the availability of an unadmitted survey expires with the preceding-choice window. Admission, source learning and downstream belief evaluation remain separate operations.

A selected question prepares one typed payload. An explicit continuation reuses the existing inquiry machine, including separately ranked expression, signal delivery, attention, interpretation, answer or refusal, and recipient appraisal. The prepared payload itself cannot assert an answer. Only the respondent's own observation can ground a direct answer. The scheduler retains at most one in-flight inquiry per asker, with 256 pending by default and a configurable maximum of 4096 per provider. The request uses the opening attention reservation. Subsequent listening, response and appraisal stages use one-tick attention reservations. A blocked stage can end an inquiry. The concern follows its own bounded retry policy.

## Scheduled trust

Both `installNavigationInquiry` and `installNavigationRelay` accept `rankedTrust`. An actual recipient-owned evaluation of the immediate speaker's credibility precedes `chooseNavigationReportTrust`. Fractions default to 0, 500000 and 1000000 millionths of that score. Identical discounts coalesce. Decline, an insufficiently trusted report, a stale report and no selection are distinct. Nonselection leaves the expression unappraised. The legacy receiver callback and optional automatic admission are retained for existing scenarios.

Ranked trust excludes the legacy automatic `beliefs` option on those episodes. Install `installNavigationIntake` separately for motivated memory encoding or direct belief admission. The existing transient intake skips blocked work. The integrated test explicitly allows a compatible encoding channel while appraisal occupies attention. Sharing the same exclusive channel would block immediate intake. Origin correlation and observation dates remain those of the original report.

## Installation and accounting

Use one world, a knowledge-backed reference runtime with the same discovery authority, one-tick instant speech and observation contracts, typed information schemas, and a report profile referencing the configured credibility ID. Install shared commitments before their consumers. The following wiring assumes those authorities and the scenario callbacks for perception, attention, expression and trust have already been constructed.

```js
const rankedTrust = {
  credibility,
  profile: "local.trust.v1",
  appraise: appraiseTrust
}
const concerns = installNavigationConcerns(scheduler, {
  id: "routes",
  from: scheduler.world.eventCount,
  memory, beliefs, commitments,
  appraisalProfile: "local.information.v1",
  informationValuation: {},
  effort: {
    ledger, defaultCost: 1n,
    costs: {
      "he.navigation.inspect-connection": 3n,
      "he.navigation.prepare-inquiry": 2n
    }
  },
  acquisition: {
    runtime, knowledge, exchange, reports, discovery,
    profile: "local.sources.v1", rankedTrust,
    observe, perceiveSubject, attend,
    appraise: appraiseExpression
  }
})
```

The optional `effort` binding works on generic persistent concerns. Its positive costs enter the ranked root's minimum and negative delta. The ledger supplies the opening quantity. The appraisal can value that quantity but cannot replace it or change the cost. Missing effort profiles, ineligible people, exhausted balances and active work or rest defer the concern. An unaffordable candidate can lose to a cheaper one. Inaction costs nothing. A selected attempt, including a failed check, costs the configured amount.

The ledger verifies the immediately preceding actor-owned decision and recomputes its ranking before charging. Its debit cites the decision and prior effort event. Production and completed rest use this same finite balance. Shared commitments still own occupation time. The debit covers the selected concern operation only. It does not price every follow-up speech, relay, interpretation or intake. No new currency, stock or automatic recovery enters the model.

## Scope and verification

`navigation-reports.test.mjs` includes matched cases for physically opposed outcomes behind identical prospective views, forgotten and withheld identities, same-origin reports, attention failure, capability revocation, missing knowledge at a selected contact, independent trust, survey admission and comparison. The route test consumes a fresh evaluation through the existing planner and replays the committed decision. It does not move the person.

A small production test starts with five effort units and one lot of flour. The same scheduled baking opportunity requires three units in both runs. A survey consumes three and leaves too little for work. A cheaper recall leaves enough to start, consume the flour and eventually produce bread. Both executions restore with one-unit cooperative scheduling. This is a controlled cross-domain test with a configured work opportunity. Ordinary-day acceptance still requires independent household, employment, travel, replenishment and institutional behavior over longer runs.

Checkpoint configuration pins the acquisition, trust, attention, valuation and effort policies. Pending inquiries retain the chosen question, actor, decision and stage witnesses. Replay checks recorded rankings and effects. It cannot prove exhaustive source discovery or reconstruct arbitrary callback code. Version trusted callback profiles when changing their behavior. The journal still advances sequentially, and this integration does not yet rank every scheduled work or travel departure alongside cognition. The subsequent [town agency example](r3-town-agency.md) adds joint ranking for competing work commutes and provisioning journeys, plus an optional discount on repeated local inspection while the previous observation is available.

From the repository root in Windows Command Prompt, use the following native checks.

```cmd
node --test historical-simulator/navigation-reports.test.mjs historical-simulator/cognitive-concerns.test.mjs historical-simulator/activity-effort.test.mjs historical-simulator/economic-ledger.test.mjs
node --test historical-simulator/*.test.mjs
```
