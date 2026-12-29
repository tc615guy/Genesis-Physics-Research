# HUMAN-002C — Static Pre-Execution Audit & Access Blocker Report
**Date:** 2026-12-29 | **Runtime Execution Status:** **BLOCKED — NOT EXECUTED**  
**Cloud Credits Spent:** **$0.00** | **Controller Changes:** **NONE**

> **No Runtime Results Claimed:** Unity `6000.7.1f1`, `C:/Users/joshl/Desktop/ragdolls-lol-unity`, `Human002Balance.cs`, and a C# compiler are **not** accessible from this cloud container. Therefore, **Requirements 4–9 were NOT executed**, no `HUMAN002C-GENESIS-RESULTS.md` runtime report or raw 120 Hz traces were generated, and **no failure phase (`A`–`E`) is claimed**.

---

## 1. Completed Static Audit (Requirements 2 & 3 — What Could Be Checked Here)
- **Zero-perturbation check on `Human002CTraceRecorder.cs`:**
  - Zero `AddForce`, `AddTorque`, `transform.position` writes, or `ArticulationDrive` mutations inside the recorder or `Human002CFootProbe`.
  - All telemetry buffers stay in RAM (`List<H2CStepFrame>`) and flush to disk **only** inside `FinalizeAndWrite(...)` after the 7 s trial completes.
- **Unity `6000.7.1f1` compatibility review:**
  - Uses `ArticulationBody.linearVelocity` / `angularVelocity` and `[Serializable]` structs compatible with `JsonUtility`.
  - **1-step PhysX callback timing note:** `OnCollisionEnter`/`OnCollisionStay` populate `Human002CFootProbe` *after* `FixedUpdate`. Call `probe.BeginFixedStep()` at the end of `FixedUpdate` after recording so each recorded frame captures the immediately preceding physics step's contact impulses cleanly (matching the existing `Human002Balance` listener convention).
  - **One limitation flagged:** `Human002CTraceRecorder.cs` cannot be syntax-compiled in this container because no C# compiler (`dotnet`/`mcs`/`csc`/`mono`) or Unity installation exists here — check Unity Console for zero red errors on import.
- **Analyzer upgraded (`analyze_human002c_trace.py` v0.2.0):**
  - Added strict **`INCONCLUSIVE`** output when balance loss is absent, step trigger/swing side is missing, or the instrumented run drifts outside baseline equivalence tolerance.
  - Added **`--inputs run1.json run2.json run3.json`** for the 3-run reproducibility check (reports consensus phase + `min_pelvis_m` / `max_clearance_m` spreads).
  - Added **`--write-report HUMAN002C-GENESIS-RESULTS.md`** to emit the final results report directly from real measured JSON traces.

---

## 2. Exact Commands to Execute Locally in `ragdolls-lol-unity`
1. Copy `research/HUMAN-002C/Human002CTraceRecorder.cs` into `Assets/HUMAN-002C/` and wire read-only snapshots per `HUMAN-002C-PROTOCOL.md`.
2. Run the `25 N·s` corrective-step trial **3 times** in Unity Editor (`6000.7.1f1`), exporting:
   - `human002c_run1.json` / `.csv`
   - `human002c_run2.json` / `.csv`
   - `human002c_run3.json` / `.csv`
3. Run the analyzer locally against the **real** exported traces:
   ```bash
   python3 research/HUMAN-002C/analyze_human002c_trace.py \
     --inputs human002c_run1.json human002c_run2.json human002c_run3.json \
     --write-report HUMAN002C-GENESIS-RESULTS.md
   ```
4. Return `HUMAN002C-GENESIS-RESULTS.md`, the 3 raw JSON/CSV trace pairs, and the `Human002Balance.cs` snapshot for GENESIS review.
