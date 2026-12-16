# Actor information, memory and records

Design direction, 2026-12-16. Shared semantics for HE, future COGR consumers
and [Central Valley Universe (CVU, working title)](../docs/charter.md#project-boundaries).
HE must run independently of those consumers. The implemented
[delta reference](r3-property-deltas.md) covers a bounded part of this design.
Everything below that goes beyond that reference is prospective.

## Whose information is this?

Keep distinct the world fact, an individual's perception, their assessment,
their accessible memory, an external record and the working value they use.
The player sees the controlled character's information. An administrative
inspector may reconstruct historical evidence for verification. It must never
become a convenient source of observations for a character.

The player chooses intent, can contribute guesses and can be wrong. Character
expertise governs available findings, assessment quality and execution.
An inexperienced player controlling a specialist benefits from that expertise.
Changing mushroom identities across saves or hiding the name of a diagnosis
while exposing every decisive variable still leaves the reasoning to the player.
Apply this test when choosing mods as well as when implementing new systems.

## A common property view

Use stable subject and concept identities. Keep competing variants, including
multiple assertions from one source type. All may be wrong. Resolve only
available information, with explicit unknowns where necessary.

| Source | Examples |
| --- | --- |
| Sensed | Subjective warmth, discomfort, impression of heaviness |
| Observed | Deliberate inspection, scale reading, instrument indication |
| Estimated | Guess, inference, calculation, diagnostic opinion or forecast |
| Assumed | Player input or an adopted working premise |
| Reported | Testimony, a note, a chart or a consulted ledger |
| Memorized | Recalled experience or deliberately rehearsed information |

Retain source lineage where supported. A memorized report may lose attribution
while retaining its meaning. A document can preserve what somebody wrote
without verifying it. Unknown is absence of usable knowledge. A character's
confidence, familiarity and retention are distinct from objective accuracy.

* Current defaults to the newest applicable known value. Show the value,
  source type and recency together. Distinguish observation, acquisition,
  recall and assessment times. Rereading yesterday's note does not make its
  measurement fresh. Do not expose exact times the character no longer knows.
* Previous uses a meaningful comparable baseline. Permit property-specific
  comparison intervals. Repeated glances should not push useful history away.
  Current, previous and delta can be independently unavailable.
* Delta is a separate assessment. Use the [shared symbols](r3-property-deltas.md).
  A sensed change in a room can motivate inspection without identifying a single
  object. Preserve direction, magnitude, certainty, precision, interpretation
  and period independently. An increase has no inherent good or bad meaning.
  A trend requires a pattern over time.
* Use the same fields for numbers, measurements, booleans, ordinals, categories,
  text, entity references, locations, times, collections and composite values.
  Named changes can be contextual. Conflicting names could indicate an alias,
  a mistake or a change in knowledge. Reserve "renamed" for supported conclusions.
  A missing reading cannot establish disappearance or stability.

Distinguish observable change from a change of source. If today's guess differs
from yesterday's weighing, a character may suspect a change but cannot establish
a measured gain from those two values alone. The current pair comparator can
describe differences between inputs. Cross-source reliability, comparable
baselines and domain interpretations need separate policies.

## Updating and using knowledge

Information category, data type, acquisition mode and update frequency are
independent. Each variant may refresh continuously, periodically, on a cue,
at a threshold, in a relevant context, by deliberate action or through
communication. Perceived change can prompt a fresh estimate. Experience,
attention, mood, fatigue, relevant conditions and bias can influence what
someone notices. A tooltip may say "estimated from how my clothes fit".
It must not diagnose an unrecognized bias or disclose hidden world state.

The character can feel heavier while losing weight. A new estimate can
coexist with an older reading and a contradictory assertion. Weighing
requires an accessible scale. Recollection may supply a rough number.
Opening the panel never performs a free measurement or creates a fresh roll.

Offer common contextual actions where meaningful, including estimate, inspect,
measure, recall, compare, consult, record, assume and configure. Explain
unavailable actions using accessible information. Make ordinary defaults usable
without manual administration.

* Allow manual values, locked working assumptions, preferred sources, automatic
  resolution and changes to update priority. A lock keeps new observations
  and contradictions available. Unlocking re-resolves surviving evidence.
* Keep a display annotation separate from an adopted premise. A display edit
  changes presentation only. A working assumption may change a plan. Neither
  edits reality or rewrites earlier observations. The exact UI and how a
  preference persists across character changes remain open.
* Calculations inherit limitations in their inputs. An actor might plan a
  journey using remembered fuel and assumed mileage. Actual consumption and
  movement still come from the physical simulation.
* Keep the current working value separate from the last evidence. A low-cost
  cache may reuse an assessment when the actor, evidence, relevant context,
  model and elapsed time permit. A cache hit cannot supply forgotten information.
  Elapsed time alone can make an unchanged observation newly meaningful.

## Memory and records

A character can review a filtered, potentially distorted recollection of
history. Preserve the underlying event journal for HE reconstruction. Forgetting
a number can leave a change, an impression or uncertainty. Losing attribution
must not restore an identity from the journal. Learning a new skill can revise
an interpretation of remembered evidence without improving the old observation.

Provide quick actions such as “Document symptoms”, “Record observation in…”,
“Copy entry” and “Compare with notes”. Offer optional automatic recording in a
designated accessible item when time and materials permit. A missed entry stays
missing. Late dictation uses what the author can recall. Keep routine actions
convenient without silently granting a permanent personal database.

Held or accessible nearby notebooks, charts, maps, ledgers and devices can
support import and export. Recognize values and units in ordinary text with
bounded format/regex rules. An optional structured form can carry subject,
property, unit, author, method, observation date and uncertainty. Preview
ambiguous readings. Do not guess the subject of an isolated number, execute
document contents or treat a claim of measurement as verified provenance.

A copied claim retains its lineage where known. Repeated copies do not become
independent corroboration. Transfer, destruction or loss of an item changes
access. An existing memory can survive loss. A new reader learns only what they
can reach and interpret. External file exchange, multiplayer permissions and
the serialization grammar remain open.

## Next standalone checks

1. **Conflicting fuel readings.** Give one actor an old measurement, a newer
   estimate and a mistaken working assumption. Show source and time, lock,
   observe again, unlock and replan. A display override must leave plans alone.
   Compare the same trip's actual stock debits against the unchanged world.
2. **Independent clocks.** Refresh a spontaneous impression without updating
   the scale reading. A stale recall, a new observation and a copied note must
   stay distinguishable. No opening or repeated polling creates knowledge.
3. **A lost notebook.** Write an inaccurate reading, forget the absolute value,
   retain a directionless impression, transfer the book, and let another actor
   read it. Test absence of access, copied reports, conflicting evidence and
   expiry of recall. Verify that only actual consultation can recover the text.
4. **From change to action.** A noticed difference can support a ranked
   inspection opportunity without disclosing the hidden cause. Allow it to
   lose to another commitment. Explain both outcomes from earlier actor evidence.

Use the existing sparse, actor-owned evidence and recall mechanisms. Pin the
policies used. Verify checkpoint, sliced execution, order and reconstruction
parity. Measure storage and work per active subject before widening coverage.
Avoid allocating the entire property model to each member of a macro cohort.
