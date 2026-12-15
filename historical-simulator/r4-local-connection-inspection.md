# R4 motivated local unfamiliar-connection inspection

Base ba78839a (owner accepted prior 1,146-test baseline; two obstruction concern tests awaiting native CI at implementation time). This opt-in increment uses the existing ranked navigation inspection operation to consider a previously unobserved visible connection when a persistent journey has a witnessed local obstruction and no route in its own perceived graph.

The read-only adapter verifies the historical obstruction and still-local journey boundary, runs the same perceived planner over actor observations with encountered-obstruction masking, and scans only the first sixteen locally visible candidate slots, admitting at most two unfamiliar survey options. Endpoints, current conditions, remote candidate edges and eventual route success do not enter the unfamiliar inspection view. A separate hypothesized information valuation can prefer an unfamiliar survey, known-edge verification or another action; actual selected inspection goes through the shared semantic runtime and shared effort charge. No direct movement, no predicted downstream route, no automatic belief admission about the original cue from a different-edge survey.

Two integrated tests (1,150 consolidated expected; unexecuted at publication) verify selected unfamiliar inspection versus zero-valued counterfactual, local-only knowledge, cost, no speculative movement, no remote edge admission and budget-sliced replay. The previous 1,148 expected baseline remains pending CI. The feature defaults off and requires destinationInquiry. A selected unfamiliar-edge observation is available to perceived navigation, but explicit belief admission about that separate topic is deferred. This is a bounded local survey, not physical exploration, a search guarantee, or a complete alternative-route discovery mechanism. No empirical calibration, no scan pagination beyond the first sixteen local slots, no active exploratory walking or abandonment. H9E/H10 remain deferred.

```cmd
node --test historical-simulator/town-persistent-destination.test.mjs historical-simulator/town-recovery-loop.test.mjs historical-simulator/cognitive-cycle.test.mjs
node --test historical-simulator/*.test.mjs
```
