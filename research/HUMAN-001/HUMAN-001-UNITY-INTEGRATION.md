# GENESIS BRAIN Ω — HUMAN-001-UNITY-INTEGRATION.md
**Program:** PROJECT HUMAN-001 | **Target Runtime:** Unity WebGL  
**Status:** Specification Only — **Existing Unity project was NOT modified, overwritten, or deployed.**

---

## 1. Coordinate System & Import Boundary
- **Internal Physics Spec (`HUMAN-001-SPEC.json`):** Right-handed ISB frame (`+X` anterior, `+Y` superior, `+Z` lateral right), strict SI units (`m, kg, s, N, J, Pa, K, W`).
- **Unity Runtime:** Left-handed Y-up (`+X` right, `+Y` up, `+Z` forward), meters/kg/seconds.
- **Boundary Rule:** Perform **one** explicit handedness transform at Blender glTF/FBX export → Unity import. Verify segment lengths (`1.75 m` height), forward orientation, and left/right asymmetry via an automated Unity Editor import sanity check.

---

## 2. Three-Layer Decoupled Architecture in Unity

1. **Mechanical Body (Authoritative)**
   - Use Unity **ArticulationBody** (Featherstone reduced-coordinate solver) for the skeletal hierarchy — superior joint stability and zero rubbery stretching compared to naive `ConfigurableJoint` chains under high loads (directly mitigates `EXP-004` / `CE-001`).
   - Run **fixed physics timestep** with high substepping (target 240 Hz effective via solver substeps or `FixedDeltaTime = 1/120` + solver iterations) and **Continuous Collision Detection (`CollisionDetectionMode.ContinuousSpeculative`)** on high-speed impactors & extremities (mandated by `CE-004`, which proved 41.7 mm/step tunneling at 240 Hz for 10 m/s strikes).
   - Clamp contact restitution strictly to `e ∈ [0.0, 1.0]` (`CE-002`) and reject non-finite / non-positive mass or inertia (`CE-003`).
   - Subtract parenchymal organ mass (`5.07 kg` total from `ICRP 89`) from parent head/thorax/abdomen segment shells (`ORGAN-001`) so total articulated mass equals **exactly 75.0 kg**.

2. **Visual Body & Live Anatomy View (Non-Authoritative Display)**
   - Skin mesh driven by skeletal bone transforms + lightweight **XPBD / LUT-calibrated surface indentation deformation** (vertex shader or Burst/C# job on WebGL-compatible thread profile — note WebGL threading limitations!).
   - **Live Anatomy Transparency Toggle:** Shader-driven exterior opacity / cutaway revealing internal ribcage & simplified organs whose local offsets respond to **the exact same** thorax deflection / impulse / acceleration state vector driving the exterior skin.
   - Surface appearance shaders (erythema, thermal tint, bruising masks) read physiological/mechanical state values — never disconnected canned animations.

3. **Physiological Body (Multirate, Non-Clinical Research Model)**
   - Execute at **1–10 Hz** using **implicit Backward Euler** compartment updates (`THERM-001` showed explicit FTCS blows up for coarse `dt > 15.22 s` on 2 mm mesh).
   - Track: core/segment temperature (K), circulation proxy, respiration proxy, O2 proxy, neuromuscular drive gain `[0..1]` (feeds directly into active joint torque controller), and consciousness state.
   - Clearly tag UI/telemetry as **computational research simulation — NOT medically validated**.

---

## 3. WebGL-Specific Engineering Constraints
- **Memory & Asset Budget:** Target compressed download size appropriate for browser load; prefer 1K–2K compressed textures (Basis/KTX2/WebGL-safe formats) and low-memory C# LUT/PCA surrogates (<5 MB) over heavy neural runtimes.
- **No Unbounded Native Threading:** Unity WebGL is single-threaded by default (or constrained WASM pthread support requiring COOP/COEP headers); design fixed-step physics + C# deformation proxy to fit cleanly within main-thread frame budget (`<16.6 ms` total at 60 FPS).
- **Deterministic Test Harness Scene:** Build a minimal isolated Unity scene (`HUMAN-001_BenchmarkLab`) with controlled force/impulse injectors for **EXP-001 (Poke), EXP-002 (Push), EXP-003 (Strike), EXP-004 (Lift), EXP-005 (Drop)** and JSON telemetry export matching `HUMAN-001-EXPERIMENTS.json` so Unity outputs can be directly checked by `HUMAN-001-VALIDATION.py`.

---

## 4. Integration Acceptance Checklist
- [ ] Total articulated mass equals `75.0 kg +/- 0.1 kg` (after organ shell subtraction).
- [ ] Neutral standing height equals `1.75 m +/- 0.02 m` with zero resting self-collision jitter.
- [ ] Zero `NaN` / `Inf` states across all 5 benchmark scripts.
- [ ] Live Anatomy toggle displays exterior + rib/organ responding synchronously to identical impact events.
- [ ] Telemetry JSON exported from Unity reproduces momentum conservation (`<1%` error) and free-fall velocity (`<1.5%` error vs `sqrt(2gh)`).
