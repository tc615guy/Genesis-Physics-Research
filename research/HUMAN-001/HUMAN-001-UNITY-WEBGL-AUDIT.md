# HUMAN-001-UNITY-WEBGL-AUDIT.md
**Phase:** 2 (Independent Architecture & WebGL Verification) | **Date:** 2026-12-28  
**Runtime Verification Status:** **NOT TESTED IN BROWSER YET.** Do **not** claim WebGL compatibility, frame-rate, or determinism until `Human001WebGLBenchmark.cs` runs inside an actual compiled Unity WebGL build across Chrome/Firefox/Safari.

---

## 1. Documented Unity Support vs. Unverified Runtime Assumptions

| Capability / Component | Documented Unity Status | Source Basis | Needs Browser Runtime Test? |
|---|---|---|---|
| **`ArticulationBody` (Featherstone reduced coordinates)** | **Documented supported** in Unity PhysX for tree-structured hierarchies; avoids maximal-coordinate joint stretching at lower solver iterations than `ConfigurableJoint`. | Unity Manual (`ArticulationBody`, `solverIterations`) | **YES** — measure CPU ms/step & jitter on WebGL main thread with 14–16 links. |
| **CCD (`ContinuousDynamic` vs `ContinuousSpeculative`)** | **Documented restriction:** CCD for `ArticulationBody`/rigidbodies works **only with primitive colliders (`Sphere`, `Capsule`, `Box`)** — NOT `MeshCollider` or convex hulls. `ContinuousSpeculative` is cheaper than sweep-based `ContinuousDynamic` but can still tunnel at extreme velocity/low FPS. | Unity Physics CCD Documentation | **YES** — verify `10 m/s` primitive impactor vs thoracic `Capsule`/`Box` collider with `ContinuousSpeculative` at `120 Hz` & `240 Hz`. |
| **WebGL Threading / Burst Jobs** | **Classic WebGL is single-threaded WASM** (managed threads & PhysX run synchronously on main browser thread). **Unity 6** introduces optional WASM threads (`threadsSupport`) backed by `SharedArrayBuffer`, which **strictly requires** HTTP response headers `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`. | Unity WebGL Multithreading Docs | **YES** — confirm whether `ragdolls.lol` hosting/CDN/embeds serve COOP/COEP headers without breaking Replicate/asset fetches or analytics. |
| **Cross-Browser Determinism** | **Documented NOT guaranteed** across browser engines/devices due to JS/WASM/IEEE-754 variations. | Unity Physics Determinism Docs | **YES** — compare Chrome vs Safari/Firefox free-fall & tipping outputs from the benchmark JSON export. |
| **Two-Way Rigid-Body ↔ XPBD Soft-Tissue Coupling** | **Architectural risk:** Unity PhysX does **not** expose a native, WebGL-proven two-way XPBD soft-body solver tightly coupled inside the `ArticulationBody` constraint solve. | Architectural audit | **YES — Recommendation:** Keep Phase 1 coupling **strictly one-way** (`ArticulationBody` authoritative → C# XPBD/LUT visual mesh & Live Anatomy organ offset display). Only add impulse feedback after baseline frame time passes `< 4 ms` physics/step budget in WebGL. |

---

## 2. Minimal Executable Unity WebGL Benchmark Protocol (`Human001WebGLBenchmark.cs`)
1. Open a blank Unity project (Unity 2022.3 LTS or Unity 6) set to **WebGL** target.
2. Create an empty scene, add a flat `Plane`/`BoxCollider` floor at `y = 0` (`mu = 0.8`, `restitution = 0.1`), and attach `Human001WebGLBenchmark.cs` to an empty GameObject.
3. Press Play in Editor first (baseline sanity), then **Build & Run for WebGL** (single-threaded first — worst-case browser budget!).
4. The script runs 4 deterministic phases automatically (zero external meshes/assets needed — pure primitive capsules/boxes matching **exact `de Leva (1996)` Table 4 masses summing to `75.00 kg` and `1.75 m` height**):
   - **T1 (`standing_hold`, 2.0 s):** PD-driven standing pose (`ArticulationDrive`). Measures CoM drift, ankle/hip jitter, and main-thread physics frame time (`ms`).
   - **T2 (`free_fall_drop`, 1.0 m drop, 2.5 s):** Passive ragdoll (`stiffness = 0`) dropped from `h0 = 1.0 m`. Verifies `v_impact` vs analytical `-sqrt(2*g*h0) = -4.4287 m/s`, floor penetration (`<= 5 mm`), rest settle KE (`<= 0.05 J`), and zero `NaN/Inf`.
   - **T3 (`horizontal_strike`, `10 m/s` `23.4 kg` sphere):** Fires a primitive impactor horizontally at chest center with `ContinuousSpeculative` vs `Discrete` toggle to measure tunneling directly in WebGL.
   - **T4 (`joint_suspension_lift`, 2.0 s):** Suspends the passive ragdoll at both wrists via a stiff anchor and records vertical reaction force vs `735.5 N` static baseline and shoulder stretch separation (`mm`).
5. Click the on-screen **Copy JSON to Clipboard** button (or copy from console / Inspector `lastJsonExport`) and feed the result back into GENESIS validation.

## 3. Pass / Fail Criteria for First WebGL Build (Provisional Engineering Targets)
- Total articulated mass reported in JSON: **`75.00 kg ± 0.05 kg`**.
- `NaN` / `Inf` count across all links and steps: **`0`**.
- Free-fall velocity error (`h0 = 1.0 m`): **`<= 1.5%`** vs `-4.4287 m/s`.
- Floor penetration at rest: **`<= 5.0 mm`**.
- Wrist suspension stretch separation: **`<= 5.0 mm`** at `1 g`.
- Single-threaded WebGL average physics step + render frame time: **`<= 16.6 ms`** (`60 FPS` desktop Chrome baseline) with **`p95 <= 25 ms`**.
- Tunneling at `10 m/s` strike with `ContinuousSpeculative`: **`0` pass-throughs** (if tunneling occurs, increase fixed frequency from `120 Hz` → `240 Hz` or switch ONLY the impactor/thorax pair to `ContinuousDynamic`).
