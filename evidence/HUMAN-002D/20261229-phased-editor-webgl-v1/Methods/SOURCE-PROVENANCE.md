# Source and review provenance

HUMAN-002D is a separate experimental clone. Its starting controller is the unchanged original `Tools/HUMAN-002C/Human002Balance.pre-instrumentation.cs.txt`, originally archived in PR #4. HUMAN-001/002/002C scripts and all their original runtime evidence remain unchanged. Production bootstrap gains only an exclusion for the isolated HUMAN-002D runner.

Completed independent review originals are now published on `origin/main` commit `8537591` at `research/queue/reviews/PR4-INDEPENDENT-REVIEW.md` and `.json`. They were fetched and copied unchanged under `Tools/HUMAN-002D/Reviews`. Their finding supersedes the old pinned analyzer label; original analyzer output remains historical evidence.

Each run takes a source snapshot before Unity starts. `experimentalPhase` is passed by explicit CLI argument and recorded in each trial. Phase 1-v1 lacks a before-run source snapshot and is preserved as exploratory/superseded instrumentation, not used as the finalized baseline. Phase 1-v2, v3 and v4 and every later phase have exact source snapshots.

Measurement revisions: v1 recorded manifold contacts including speculative separation. v2 adds per-contact impulse/separation and 2 mm proximity filtering. v3 corrects event bookkeeping and samples sole geometry before event evaluation. v4 adopts the independent review's real-contact condition: nonpositive separation or positive normal impulse. The controller dynamics in every Phase 1 revision are unchanged and reproduce the archived minimum pelvis height and foot-center maximum exactly. Earliest missing source snapshot is explicitly unavailable; no historical source is reconstructed.

Later phase switches are cumulative and isolated: placement at phase >=2, swing-ankle orientation at >=3, preparatory loading/dynamic replanning at >=4, landing/load acceptance at >=5. Snapshot contents are authoritative if helpers were refined between run IDs. Configured finite torque caps are unchanged. Compare measured outputs, not just source compilation. Frame contacts reflect preceding physics callbacks; COM and geometry are pre-next-solve, and drive targets are the newly set values.
