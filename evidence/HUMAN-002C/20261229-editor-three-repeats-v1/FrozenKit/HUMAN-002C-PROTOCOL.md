# HUMAN-002C — Instrumented Corrective-Step Diagnosis Protocol
**Date:** 2026-12-29 | **Status:** **KIT PREPARED — BLOCKED ON LOCAL UNITY 6000.7.1f1 ACCESS**  
**Cloud Credits Spent:** **$0.00** | **Controller Changes Allowed:** **NONE (Observational Only)**

> **Access Honesty:** This container cannot access `C:/Users/joshl/Desktop/ragdolls-lol-unity`, Unity `6000.7.1f1`, or `Human002Balance.cs`. No Unity simulation was run here, and no runtime failure phase (`A`–`E`) is claimed yet.

---

## 1. Zero-Perturbation Rules
- Do **not** modify any joint gain, `stiffness`, `damping`, `forceLimit`, `fixedDeltaTime` (`1/120 s`), solver iteration count (`24/12`), impulse magnitude (`25 N·s`), initial pose `(0, 1.052, 0)`, or acceptance threshold.
- Keep `HUMAN-001` and all five archived `HUMAN-002` JSON datasets untouched.
- Buffer all telemetry in RAM during the 7 s trial; flush JSON/CSV **only after** the trial ends.

---

## 2. Minimal Wiring Steps in `ragdolls-lol-unity` (Unity `6000.7.1f1`)
1. Copy `research/HUMAN-002C/Human002CTraceRecorder.cs` into `Assets/HUMAN-002C/` (outside existing scenes/prefabs).
2. Add one `Human002CFootProbe` component onto each foot **`ArticulationBody`** (NOT child collider meshes) — call `probe.BeginFixedStep()` at the end of each `FixedUpdate` after recording.
3. Add one `Human002CTraceRecorder` to the `HUMAN-002` runner GameObject and hook strictly **read-only** calls inside the `25 N·s` Corrective Step trial only:
   - On trial reset: `recorder.BeginTrial(25.0f);`
   - On step trigger / liftoff / touchdown / timeout / fall: `recorder.RecordEvent(simTime, "<EVENT>", "<detail>");`
   - Each `FixedUpdate`: populate `H2CStepFrame` with current `COM`, `comVel`, runtime `capturePointXZ`, support hull vertices, foot snapshots, pelvis pose/angularVel, `stepOrigin`/`stepTarget`/`selectedSwingSide`, and `Human002CTraceRecorder.EstimateJointPD(...)` for stance/swing joints, then call `recorder.RecordFrame(frame, attemptedSteps, landedSteps);`.
   - At trial end (`t >= 7.0 s`): `recorder.FinalizeAndWrite("Tools/HUMAN-001/Reports/HUMAN002C");`.

---

## 3. Execution & Baseline-Equivalence Verification
1. Run the `25 N·s` Corrective Step trial in **Unity Editor (`6000.7.1f1`) Play Mode**.
2. Export `human002c_step_trace.json` and `human002c_step_trace.csv` plus a snapshot of `Human002Balance.cs`.
3. Run the analyzer locally:
   ```bash
   python3 research/HUMAN-002C/analyze_human002c_trace.py \
     --input Tools/HUMAN-001/Reports/HUMAN002C/human002c_step_trace.json
   ```
4. **Verify `baseline_equivalence.matches_archived_editor_baseline == true`:**
   - `attempts == 1`, `landings == 0`
   - `min_pelvis_m ≈ 0.1224 m` (`± 0.015 m`)
   - `max_clearance_m ≈ 0.1095 m` (`± 0.010 m`)
   *(If instrumentation changed the trajectory beyond tolerance, halt and fix logging overhead before interpreting A–E.)*
5. Repeat in **Chrome WebGL** only if Editor behavior diverges from `human002-chrome.json` or if platform comparison is required after reading the Editor phase classification.

---

## 4. Handoff Back to GENESIS
Return:
- `human002c_step_trace.json` (or `.csv`)
- JSON output from `analyze_human002c_trace.py`
- Relevant `Human002Balance.cs` snapshot (with SHA-256)
- Short diagnostic note citing the observed timestamps for `trigger_s`, `liftoff_s`, `touchdown_s`, and `balance_loss_s`.
