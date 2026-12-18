# Historical Engine — Agent Instructions

Scope: this file governs work on the Historical Engine (HE) under `historical-simulator/`. It does not override unrelated Central Valley Zomboid game, asset or CVU instructions elsewhere in the repository.

## Project identity

HE is a general-purpose, macro-first human civilization simulator. It is independent of Project Zomboid, COGR and any particular historical scenario, setting or benchmark. Preserve that independence in APIs, data models, tests and policy defaults.

## Invariants to preserve

- **Macro-first architecture:** aggregate authoritative reality first; materialize bounded detail only where causally needed.
- **Independence from games and scenarios:** no scenario-specific branches, assets or hidden assumptions in the engine.
- **Exact deterministic continuation:** identical inputs, versions and seeds produce identical histories and reconstructions.
- **Checkpoint restoration equivalence:** restoring a checkpoint and continuing must equal uninterrupted continuation, including in-flight commitments and decision state.
- **Causal consistency across reconstruction resolutions:** reconstructed detail must remain consistent with aggregate and higher-resolution boundaries.
- **Actor-owned knowledge and legitimate evidence:** actors act on what they observed or were told, with provenance; never grant omniscience of other actors, balances, remote state or future outcomes.
- **Separation of authoritative state and derived projections:** rankings, forecasts, probabilities and graph actions never commit resources or replace domain authority.
- **Economic and physical conservation:** cash, goods, custody, production and obligations use legitimate accounting; no creation, duplication or silent loss.
- **Population-scale and long-duration feasibility:** designs must remain bounded and viable for substantially larger populations and much longer simulated histories.
- **Bounded active computation without arbitrary truncation of authoritative reality:** bound materialized work, scheduling and projections; do not silently discard authoritative events, identities or obligations to fit a budget.
- **Explicit lifecycle management for retained state:** every retained record, cache, task, recognition or history entry needs a bounded lifecycle, provenance and cleanup or compaction strategy.
- **Failure atomicity and recoverability:** validation, capacity checks and allocation must happen before irreversible state mutation; a failed operation must not leave invalid authoritative state or unrestorable checkpoints.
- **Emergent outcomes without benchmark-specific intervention:** do not tune wages, weights, prices, probabilities, retries or special cases merely to improve benchmark numbers.

## Consequential-change review requirements

A change is consequential when it affects simulation architecture, authoritative state, persistence/checkpointing, scheduling/ordering, economic or physical invariants, shared mechanisms, or broad coupling. Review depth and reviewer count are separate considerations.

- **Routine and low-risk work:** parent verification and applicable deterministic tests; no automatic independent reviewer.
- **Substantive engineering:** parent verification and targeted testing; independent review when justified by meaningful correctness or architectural risk.
- **Consequential engineering:** one independent `he-review` invocation following implementation and initial verification.
- **Additional reviewers:** require explicit user authorization. `he-audit` is available only when explicitly authorized by the user and is never invoked automatically based solely on task difficulty, risk classification or an existing review convention. `he-adversarial` automatic invocation is suspended (configuration retained for future explicit experimentation). `he-supplementary` is invoked only when explicitly requested. Do not automatically repeat exhaustive reviews after routine corrections; verify corrections directly with focused tests and evidence. If unresolved consequential uncertainty remains, disclose it and request authorization for further review.

For every consequential change:

1. Examine behavior under substantially larger populations, longer simulated histories and adverse boundary conditions (capacity exhaustion, partial failure, restoration, ordering collisions, invalid input, adversarial tampering).
2. Verify correctness against the actual requirements, not only against the implementation's own tests. A green regression suite is necessary where applicable but insufficient for architectural acceptance.
3. Perform the one independent `he-review` using the `independent-engineering-review` protocol/skill: the reviewer receives original requirements, architectural constraints and the actual changes; the implementer's self-assessment and suspected defects are withheld initially; the reviewer inspects source directly, constructs concrete counterexamples and has no implementation authority.
4. Independently verify material review findings before accepting them; verify routine corrections directly with focused tests and evidence rather than automatic exhaustive re-review. Re-review consequential corrections where warranted.
5. Report honestly: unexpected or unfavorable simulation outcomes are legitimate findings; do not hide them or tune the simulation to make metrics look better. Record specialist review usage in the specialist review ledger, separate from ordinary delegation routing history; preserve actual/estimated cost distinctions.

## Execution efficiency conventions

- Avoid redundant repository exploration; reuse verified findings within the current task.
- Pass narrowly scoped context to delegated agents and avoid transmitting entire logs, simulation outputs or repository contents unnecessarily.
- Avoid repeated full regression suites before implementation is stable.
- Run independent deterministic verification concurrently with review when safe and practical.
- Do not repeatedly poll long-running processes through unnecessary model calls.
- Do not delegate tasks the parent can complete more efficiently directly; do not initiate recursive review cycles.
- Ordinary engineering cycle target: approximately 5–10 minutes and $0.50–$1 total inference expenditure. These are efficiency targets, not guarantees or permission to compromise correctness. If substantial overruns are foreseeable, provide a concise progress report before launching additional expensive work.
- Initial standard specialist review budget: approximately 300 seconds and 12 model turns where supported. Treat incomplete or timed-out reviews as incomplete; never silently convert a timeout into a successful review.

Do not require heavyweight independent review for trivial edits, documentation edits, ordinary conversation or routine low-risk maintenance.

## Windows environment and verification commands

- **Git on PATH (required).** The Hermes terminal on this Windows host runs git-bash where Node-spawned `git` is not resolvable without the Git for Windows `cmd` directory on PATH (observed: prior sessions without it saw `git` spawned from Node (for example `cogr-corpus-sync.node.test.mjs` `spawnSync git`) fail with `EPERM`, three spurious failures). Prefix every HE session shell (and every native test or diagnostic command) with:

  ```bash
  export PATH="/c/Program Files/Git/cmd:$PATH"
  ```

  With this in place the full native suite is clean (1,348/1,348 at the close of the authoritative payroll reconstruction cycle). Treat those three `cogr-corpus-sync` failures as an environment fault, not a simulation result, and do not record them as "known failures".
- Native suite: `cd historical-simulator && node --test *.test.mjs` (about 2.5 minutes). Paired eight-day diagnostic: `node historical-simulator/run-r4-autonomy.mjs 8 <pair-name>` from the repository root (stdout is JSON, stderr is per-day progress). Timing measured while another job runs is not a benchmark; label it as concurrent.
- Native Node imports on Windows need absolute `file:///C:/...` URLs in scratch diagnostics; use forward-slash `C:/...` paths for native tools and `$TMPDIR` for scratch files.
