# HE — health, inspection and care

Prospective standalone design, 2026-12-16. This is a simulation contract for
future work. It supplies neither clinical guidance nor an implementation.
See [actor information](actor-information-design.md) for the shared knowledge
rules and [the CV condition](cv-knox-condition.md) for fictional preset choices.

## General model

Keep organism identity continuous through injury, altered agency, illness,
recovery, loss of function and death. Represent injuries, infectious and
noninfectious conditions, chronic disorders, symptoms, functional limitations,
care, adverse effects and complications independently where they matter.
Ordinary human and animal ailments remain relevant in every scenario.
Species, history, current circumstances and supported model scope determine
which interactions are plausible. Avoid assuming universal cross-species
effects or blanket immunity.

Separate the configurable pathology from the event that introduces it into
history. The same machinery should support ordinary life without any outbreak.
Keep world condition, capabilities, motivation, perception, memory and voluntary
agency separable. A diagnosis cannot itself inflict a disease or trigger death.
A prior personal identity need not imply present access to personal memories.

Use a compact continuing state for accumulated exposure, host response,
illness and consequences. Allow conditional uncertainty when additional detail
would not change meaningful outcomes. Time, prior evidence and real changes
matter. Identical histories at the same configuration and seed must reproduce
results across save, restore, refinement and scheduler budgets. Extra UI checks
or smaller time slices must not generate extra independent chances. Keep
models interchangeable at supported scales. No mandatory cellular simulation.

## What the character can know

| Activity | Example result | Boundary |
| --- | --- | --- |
| Sense | My arm hurts. | May be delayed, vague or misleading. |
| Observe | My sleeve is wet. | Does not automatically identify an injury. |
| Inspect | I can see torn skin and two marks. | Depends on access, attention, lighting and assistance. |
| Diagnose | I suspect a bite and a local infection. | An examiner's potentially mistaken conclusion. |
| Assess prognosis | I expect deterioration, but the pace is unclear. | A forecast from the evidence then available. |
| Communicate | The examiner told me to return tomorrow. | The recipient only learns what reaches them. |
| Reevaluate | My earlier interpretation may have been wrong. | A new conclusion with its own time and supporting evidence. |

Model diagnosis and prognosis as separate executable skills with immutable
outcome snapshots. Capture examiner, patient, time, available evidence,
relevant expertise and resources, limitations, hypotheses and confidence,
as supported. A simple infection can be recognized by a layperson. Even a
specialist can identify the wrong cause. An experienced survivor can have
more relevant local knowledge than a broadly trained newcomer. A skilled
character should suggest meaningful interpretations and options even when
the player lacks that expertise.

Do not furnish a complete diagnostic checklist, hidden condition flags or an
exact death clock. The patient, examiner, family and settlement can hold
different accounts. Preserve old conclusions even when later proven wrong.
A diagnosis recorded privately does not automatically enter patient memory.

Cache on meaningful perceived changes, examination context and elapsed time.
Twelve unchanged checks in thirty minutes might warrant one assessment and a
lightweight count. This is an example, not a fixed window. Repeated inspection
costs real attention where applicable. It cannot reroll a result or reveal a
hidden change through a cache invalidation signal. Better evidence, a different
examiner, more thorough work, an elapsed comparison interval or a new symptom
may justify a new finding. Retain consequential activity for causal accounting.
Character access to findings and check counts follows memory and record access.

## Consequences and care

Represent relief, stabilization, preserved function, extended survival,
prevention of a particular complication, clearance and lasting impairment
separately. Time, dependency on other people, side effects, scarce equipment,
lost mobility and access to services can make care costly. A grim prognosis
still leaves room for a change in useful time or capability. An exact deadline
hidden behind vague text would undermine that goal.

A useful design test is whether the same character can change a meaningful
outcome after receiving a grave prognosis. Compare remaining activities and
care needs, as well as survival. A farewell scene alone would leave the
mechanical incentive to abandon the character unresolved. Transferable skills,
documents and persistent world effects may help. Playable succession remains
an open design option.

Health must interact with ordinary work, provisioning, relationships and
infrastructure. Distinguish absence of medical services, sanitation failure,
ordinary spoilage, persistent hazards and the presence of active infected.
A settlement can have no mobile threat and still need care and recovery.
Keep future environmental consequences tied to the actual local history.

## Proposed first health acceptance case

Use an ordinary injury in a household without Knox. The injured resident
notices pain. Clothing limits inspection. A second person can see more and
forms a fallible assessment. The patient hears only part of it. Rechecking
under unchanged conditions adds no diagnosis. New evidence justifies revision.
A written entry preserves the earlier mistake after its author forgets it.

Verify the following across step budgets and checkpoint reconstruction.

- No leaked injury label, privileged forecast or other person's private evidence.
- Independent diagnoses, prognosis and communication, each traceable to its
  actual earlier evidence. No automatic diagnosis from possession of a tool.
- A care commitment competes with other real activities. Its effects can change
  function or time available while leaving the underlying condition unresolved.
- The old note, revised opinion and underlying state can disagree. Previous
  opinions remain reconstructible without granting unlimited character recall.
- Removing the optional outbreak preset leaves the ordinary case intact.
