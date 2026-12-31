# HUMAN-006 — Executive Report: Active Musculoskeletal Control

**Project:** Ragdolls.lol (`https://github.com/tc615guy/Genesis-Physics-Research`)  
**Date:** 2026-12-30 | **Cloud Spend:** `$0.00` *(no paid RunPod jobs launched)*  
**Phase 0 Verdict (PR #17):** **`CONDITIONAL_GO_FOR_HUMAN006_DESIGN_AND_CPU_PROTOTYPING`**  
**Current Package Status:** Architecture, 15 pre-registered experiments (`H6-001`..`H6-015`), isolated Unity WebGL spec, RunPod feasibility hold, and pure-Python CPU pre-screening complete (**`8/8` CPU checks passed, `0.0 J` energy residual**).

---

## 1. Phase 0 Review of `HUMAN-005-FINAL` (PR #17)
- **Integrity:** Retrieved `190` core files from pinned commit `a56d4e7a09fe1bf1db4aa80c29b46207762fbab5`; **`189/189`** manifest entries matched (`0` mismatches).
- **What Holds Up:** `PGS F @ 120 Hz` (`24/12` iters, `1.0 m/s` per-link depenetration cap, backward-Euler implicit grab, self-contact ON) eliminated the catastrophic TGS throws inside the tested 120 Hz envelope (`E16 = 0.00–0.68 J` single, `3.96–10.12 J` 9-grab repeats, `0` errors) and ran at **`59.91 FPS`** (`16.8 ms` p95, `11` draws, `27.3 MB` alloc) in hardware Chrome on AMD Radeon 860M.
- **What Blocks Blind Promotion:**
  1. `PGS` regressed severely at `240/480 Hz` (`+165 to +400 J` unassigned, `2,039.91 J` CCD 480 Hz), so active-impact stability at `120 Hz` must be logged continuously (`H6-011`).
  2. Floor-only foot contact, 4-corner sole clearance, GRF, and COP sensors must be strictly isolated from self-contact (`H6-005`, PR #4 lesson). Self-contact stays **ON**.
  3. `DynamicsManager.asset` still defaults to `TGS (1)` and `10 m/s`, so the active Unity scene must explicitly assert `PGS (0)` and `1.0 m/s`.
- **Non-Blocking Separate Tracks:** Full-body wrist suspension, `H3Lab.SpringPatch` extreme-throw clamp, raycast pick ambiguity (`2/9` repeats), `kneeDamping = 1.0` cohort validation, and `Silder 2007` extrapolation beyond `hip = 45°`.

---

## 2. CPU Pre-Screening Results (`HUMAN-006-VALIDATION.py`)
Reduced-order 1D sagittal verification using exact reconciled XML constants (`75.0 kg`, `1.750 m`, `COM_z = 0.985 m`, `I_ankle = 84.817 kg·m²`, `mgh = 724.675 N·m/rad`, bilateral ankle cap `200 Nm`), Thelen (2003) activation (`10 ms / 40 ms`), Hill F–V, and Peterka (2002) `150 ms` delay — **zero hidden forces**:

| Test | Key Result | Energy Residual | Status |
|---|---|---|---|
| `H6-001` Baseline XML equivalence | `16` seg, `37` dof, `75.0 kg`, `1.750 m` | n/a | `PASS` |
| `H6-002/003` Thelen activation | Rise `0→90% = 0.025 s`, fall `100→10% = 0.0917 s` (`3.67×`), `[0,1]` bounded | n/a | `PASS` |
| `H6-004` Antagonist co-activation | `0.0 Nm` net bias; stiffness `0 → 116 → 290 N·m/rad` | n/a | `PASS` |
| `H6-006` `PASSIVE` unsupported | Falls at `1.35 s` (`0.0 Nm` active torque) | `0.0 J` | `PASS` |
| `H6-007` `ACTIVE` `60 s` standing | Upright, `COP RMS = 5.514 mm`, `vel = 3.361 mm/s`, `min MoS = +0.0473 m`, `max τ = 37.04 Nm`, `0` sat | `0.0 J` | `PASS` |
| `H6-009` `12 N·s` gentle push | Recovered upright (`min MoS = +0.0333 m`, `max τ = 73.57 Nm`) | `0.0 J` | `PASS` |
| `H6-009` `30 N·s` large push | Flags capture-point breach (`min MoS = -0.0200 m`, `max τ = 176.84 Nm` → step required) | `0.0 J` | `PASS` |
| `H6-012` `ACTIVE → PASSIVE @ 3.0 s` | Decays smoothly (`a = 0.01455` @ `+0.15 s`), falls at `5.25 s` | `0.0 J` | `PASS` |

*Transparency note:* An initial script defect (`1 - cos θ` PE sign and start-of-step work quadrature) produced `-0.883 J` residual and was fixed to exact `cos θ - 1` PE + RK4-stage work integration. Also, `RELAXED` mode (`k_p=0.90 + k_int=0.15 = 1.05·mgh`) stayed marginally supra-critical statically in 1D; retune below `1.0·mgh` in 37-DOF Unity if an unsupported slump feel is targeted.

---

## 3. Recommended Next Step (`$0.00`)
Execute **`EXP-HUMAN-006-001`** locally in an isolated Unity scene (`Assets/HUMAN-006/Scenes/Human006ActiveLab.unity`):
1. Implement `Human006Bootstrap.cs` (PGS/`120 Hz`/`1 m/s` assertions) + `FloorContactSensor.cs` (`H6-005`).
2. Port `MuscleActuatorBank.cs`, `DelayedSensoryBuffer.cs`, and `PosturalBalanceController.cs` (`H6-002..004`, `H6-006..012`).
3. Audit `H6-011` (`maxAdditionTick`) and `H6-015` (Chrome `~60 FPS` regression gate).
4. **Keep paid RunPod GPU on hold** until `H6-001..H6-011` are complete and natural stepping (`H6-010`) warrants RL policy assistance.

## 4. Delivered Files
- `research/HUMAN-006/HUMAN-006-{RESEARCH,CONTROL-ARCHITECTURE,UNITY-INTEGRATION,RUNPOD-FEASIBILITY,REFERENCES,EXECUTIVE-REPORT}.md`
- `research/HUMAN-006/HUMAN-006-{SPEC,EXPERIMENTS,EVIDENCE-LEDGER,VALIDATION-RESULTS}.json`
- `research/HUMAN-006/HUMAN-006-PARAMETERS.csv` & `HUMAN-006-VALIDATION.py`
- `research/queue/reviews/PR17-INDEPENDENT-REVIEW.{md,json}`
- `research/queue/requests/EXP-HUMAN-006-001.json` & updated `research/queue/EXPERIMENT-QUEUE.json`
