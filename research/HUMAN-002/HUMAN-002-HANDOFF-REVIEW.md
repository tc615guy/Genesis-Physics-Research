# HUMAN-002 — Scientific Handoff Review & Next Diagnostic Step
**Date:** 2026-12-29 | **Source:** Handoff Markdown + verbatim `HUMAN002-EXECUTION.md`  
**HUMAN-001 Evidence:** Preserved untouched (`research/HUMAN-001/`) | **Cloud Credits:** **$0.00**

> **Verification Boundary:** This review covers the **handoff text** you pasted. The underlying package folders (`Evidence/`, `Source/`, `SteppingExperiments/`, `BrowserBuild/`, `MANIFEST-SHA256.json`, `verify_genesis_handoff.py`) were not uploaded into this container, so I did **not** verify SHA-256 hashes, run `verify_genesis_handoff.py`, or inspect the C# source/CSVs directly.

---

## 1. Key Findings From the 30-Trial Summary
1. **Tight Editor ↔ Chrome WebGL agreement on the final build (`human002-editor.json` vs `human002-chrome.json`):**
   - Level stance: `1.0470 m` vs `1.0470 m` (`Δ = 0.0 mm`)
   - Weight shift: `1.0469 m` vs `1.0469 m` (`Δ = 0.0 mm`)
   - Gentle push (`3 Ns`): `1.0469 m` vs `1.0469 m` (`Δ = 0.0 mm`)
   - Corrective step (`25 Ns`): **`1` attempt, `0` landings**, min pelvis `0.1224 m` vs `0.1236 m`, identical max swing-foot-center clearance **`0.1095 m`** (`~11 cm`).
   - Excessive shove (`110 Ns`): `1` attempt, `0` landings, min pelvis `0.1233 m` vs `0.1018 m` (expected fall).
   - Passive collapse: `0.2069 m` vs `0.2044 m` (`Δ = 2.5 mm`).
2. **Consistent stepping failure rate across all valid post-fix trials:**  
   **`0 / 7` step attempts landed** across `contact-fixed`, `45Ns`, final `editor`, and `chrome` datasets (excluding the broken-listener `initial` run). The lift itself reliably reaches `~10–11.5 cm`, so **initiation/lift works — landing/recovery never succeeds**.
3. **Provenance & metric caveats properly respected:**
   - `human002-editor-initial.json` excluded from physical support claims (broken contact listener).
   - No cryptographic build-to-source lineage assumed; historical `18 Ns`/`45 Ns` source not snapshotted.
   - `margin = -1` treated as insufficient-hull sentinel, not a `-1 m` instability.
   - `torque`/`work` treated as aggregate clamped-PD estimates, not solver-measured torques or metabolism.
   - No mobile or hardware-accelerated WebGL claim.

---

## 2. Leading Hypotheses (From Reported Code Leads — **Not Yet Proven**)
1. **No stance-leg load transfer or CoM recentering before lift** *(leads #1 & #2)*: keeping the CoM reference at global `(shift, 0, 0.01)` while lifting a leg puts the body in immediate unsupported fall during the `11 cm` swing.
2. **Swing-side choice via `capturePoint.x` sign on a pure `+Z` push** *(lead #3)*: tiny lateral drift arbitrarily picks left vs right leg without checking which leg actually bears less load.
3. **Missing contact-aware touchdown → weight-acceptance transition** *(lead #4)*: sagittal two-link IK without force-gated braking makes touchdown either buckle or bounce.
4. **Possible single-leg torque saturation** *(lead #6)*: cannot confirm whether the `100/220/150 Nm` caps saturate because only trial-wide max estimated torque is logged.

---

## 3. Single Recommended Next Step (Before Changing Any Controller Logic)
Authorize **one read-only instrumented trace** (`HUMAN-002-INSTRUMENTED-STEP-TRACE`, **zero** controller/gain/threshold changes) capturing, during the `25 Ns` step trial at `120 Hz` (or event-triggered):
1. `state_enum`, `swing_side`, exact timestamps (`trigger_t`, `liftoff_t`, `touchdown_t`, `timeout_t`, `fall_t`)
2. `stepOrigin_xz`, `stepTarget_xz`, actual `leftFoot`/`rightFoot` world pos & vel
3. Per-foot contact normal impulse (`N·s` / force proxy) alongside raw contact flags
4. `pelvis` orientation (Euler deg) + stance hip/knee/ankle angle vs target deg
5. Per-joint clamped-PD torque (`Nm`) & saturation boolean

That single trace will immediately distinguish **mid-swing topple** (fix load transfer + stance-foot recentering first) from **touchdown buckle/overshoot** (fix `XCoM` target + contact-gated weight acceptance first), instead of guessing across 4 coupled code leads.
