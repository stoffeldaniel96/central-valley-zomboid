# R4 exploration-driven local discovery

Owner accepted 11dcfb65 green (1,152 expected native). This increment extends the opt-in one-hop exploratory movement with a witnessed exploratory-arrival assessment and an event-driven local information concern. Arrival records only the completed transfer and unresolved destination identity. It does not survey the new location or imply any onward route. The cue adapter independently verifies exact-person movement, ranked start, condition continuity and historical node/region binding; the concern is linked to the latest actual transfer and cannot inspect from the former region after departure.

The existing unfamiliar-connection offer adapter can now operate on the new location's bounded visible outbound candidates when the original perceived route is still unreachable. Existing semantic recognition, cognitive ranker, effort tariff and physical admission remain the only execution authorities. An actor may inspect, decline or lack effort. A selected available survey may close the missing link; the standard complete-route provider must independently rank and admit the remaining actual movement. No second exploratory hop from an arrival is added in this increment.

Two integrated tests (1,154 expected native, pending) exercise affordable arrival-triggered local discovery and subsequent actual destination arrival, and the same exploratory arrival with insufficient effort for a survey. Tests compare checkpoint restoration and sliced scheduler execution and reject forged or foreign arrival cues. Fixture information valuation and inspection costs are explicit counterfactual hypotheses. The new setting exploratoryArrivalInquiry requires positive exploratoryWalkWeight and defaults off. General recursive exploration/backtracking, generalized goal viability and explicit abandonment, calibration and indexed history remain open. H9E/H10 and Zomboid integration remain deferred.

```cmd
node --test historical-simulator/town-persistent-destination.test.mjs historical-simulator/town-recovery-loop.test.mjs historical-simulator/cognitive-cycle.test.mjs
node --test historical-simulator/*.test.mjs
```
