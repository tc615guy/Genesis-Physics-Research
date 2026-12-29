# HUMAN-001 Phase 3 — Unity WebGL Build & Run Procedure
**Program:** PROJECT HUMAN-001 | **Version:** 0.3.0 | **Date:** 2026-12-28  
**Runtime Status:** **BLOCKED (Project/Editor Not Accessible Here) — UNVERIFIED IN BROWSER.**

---

## 1. Environment & Access Audit (Verified This Session)
- **Ragdolls Unity project present in this workspace:** **NO** (no `Assets/`, `ProjectSettings/ProjectVersion.txt`, `Packages/manifest.json`, or `*.csproj` found).
- **Unity Editor installed in this container:** **NO** (`unity`, `unity-editor`, `Unity`: `NOT_FOUND`).
- **Standalone C# compiler installed:** **NO** (`dotnet`, `mcs`, `csc`, `mono`: `NOT_FOUND`).
- **Conclusion:** I cannot compile `Human001WebGLBenchmark.cs` or execute a WebGL browser test from this container. All build commands and verification scripts below are ready to run immediately on your local machine where the Ragdolls Unity project lives.

---

## 2. Files to Copy Into the Existing Ragdolls Unity Project
Place these two files inside your existing project (do **not** overwrite existing scenes or controllers):
1. `research/HUMAN-001/Human001WebGLBenchmark.cs` → `Assets/HUMAN-001/Runtime/Human001WebGLBenchmark.cs`
2. `research/HUMAN-001/Human001WebGLBuild.cs` → `Assets/HUMAN-001/Editor/Human001WebGLBuild.cs`

*(Optional: keep `Human001WebGLBenchmark.cs` in an isolated folder with no custom asmdef so it compiles directly into `Assembly-CSharp`.)*

---

## 3. Required Unity Packages & Compatibility
No Asset Store or third-party packages are required. Verify these **built-in modules** are enabled in `Packages/manifest.json`:
- `com.unity.modules.physics` (for `ArticulationBody`, `Rigidbody`, `BoxCollider`, `PhysicsMaterial`/`PhysicMaterial`)
- `com.unity.modules.jsonserialize` (for `JsonUtility`)
- `com.unity.modules.imgui` (for the lightweight `OnGUI` phase/copy overlay)

**Unity Version Compatibility:**
- **Unity 2022.3 LTS:** Supported via `#else` branch (`PhysicMaterial`, `velocity`).
- **Unity 6 (6000.0+):** Supported via `#if UNITY_6000_0_OR_NEWER` branch (`PhysicsMaterial`, `linearVelocity`).
- **Check on first import:** Confirm zero red compiler errors in Console; if your project uses an older Unity (e.g., 2021.3 LTS), confirm `ArticulationBody.linearDamping` exists (added in 2022.2+).

---

## 4. Minimal Scene Setup (Manual or Automated)
### Option A — Manual (2 minutes in Unity Editor)
1. Create a new empty scene: `Assets/HUMAN-001/Scenes/HUMAN001_BenchmarkScene.unity`.
2. Keep **Main Camera** at `(0, 1.5, -4.0)` looking at `(0, 1.0, 0)` and one **Directional Light**.
3. Create an empty GameObject named `BenchmarkRunner` and attach **`Human001WebGLBenchmark`**.
4. Leave defaults:
   - `totalMassKg = 75.0`
   - `fixedTimestep = 0.008333334` (`1/120 s`)
   - `solverIterations = 12`
   - `solverVelocityIterations = 4`
   - `ccdMode = ContinuousSpeculative`
   - `autoRunOnStart = true`
   - `showOverlay = true`
5. Save scene and press **Play** in Editor first to verify the articulated human stands, falls, gets struck by the `10 m/s` sphere, and lifts by both wrists (~8.5 s total runtime).

### Option B — One-Click Editor Menu / CLI Build
Inside Unity Editor: **`HUMAN-001 → Build WebGL Benchmark`** (creates the isolated benchmark scene automatically and outputs to `Builds/HUMAN001_WebGL/`).

---

## 5. WebGL Player Settings & Compiler Constraints
- **Platform:** WebGL (`WebGLBuildTarget`)
- **Compression Format:** `Disabled` or `Brotli` (note: if using `Brotli`, your static HTTP server must send `Content-Encoding: br`; **`Disabled` is recommended for the first local smoke test**).
- **Multithreading (`threadsSupport`):** **OFF (single-threaded WASM)** for the baseline worst-case test. Only enable Unity 6 WASM threads later if `ragdolls.lol` serves `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`.
- **Managed Stripping Level:** `Minimal` (preserves `JsonUtility` fields on `[Serializable]` classes).
- **Exception Support:** `Explicitly Thrown Exceptions Only` (smaller WASM, faster startup).
- **Auto-run note:** No external textures, shaders, or meshes are referenced — only Unity built-in `Cube`/`Sphere` primitives.

---

## 6. Exact CLI Build & Local Browser Execution Commands
Replace `<UNITY_EDITOR_PATH>` and `<RAGDOLLS_PROJECT_PATH>` with your local paths:

```bash
# macOS example: /Applications/Unity/Hub/Editor/<VERSION>/Unity.app/Contents/MacOS/Unity
# Windows example: "C:\Program Files\Unity\Hub\Editor\<VERSION>\Editor\Unity.exe"
# Linux example: /home/<user>/Unity/Hub/Editor/<VERSION>/Editor/Unity

"<UNITY_EDITOR_PATH>" \
  -batchmode -quit -nographics \
  -projectPath "<RAGDOLLS_PROJECT_PATH>" \
  -buildTarget WebGL \
  -executeMethod Human001WebGLBuild.BuildFromCLI \
  -logFile human001_webgl_build.log
```

Serve the built folder locally and open it in **Chrome, Firefox, and Safari**:
```bash
cd "<RAGDOLLS_PROJECT_PATH>/Builds/HUMAN001_WebGL"
python3 -m http.server 8080
# Open http://localhost:8080 in Chrome, Firefox, and Safari
```

*(Note: Unity WebGL `threadsSupport` requires COOP/COEP headers; single-threaded baseline works directly over `python3 -m http.server`.)*

---

## 7. Telemetry Export & Automated Acceptance Check
1. Wait ~8.5 seconds for the overlay to read `Phase: Done | Status: COMPLETE`.
2. Click **Copy JSON to Clipboard** (or copy from Browser DevTools Console after `[HUMAN-001 WEBGL BENCHMARK COMPLETE]`).
3. Save the JSON to `research/HUMAN-001/evidence/webgl_chrome_result.json` (and repeat for Firefox/Safari).
4. Run the local validator:
```bash
python3 research/HUMAN-001/validate_webgl_telemetry.py \
  --input research/HUMAN-001/evidence/webgl_chrome_result.json
```

### Acceptance Thresholds (Enforced by `validate_webgl_telemetry.py`)
| Metric | Threshold |
|---|---|
| `totalMassKg` | `75.00 ± 0.05 kg` |
| `nanInfCount` (every phase) | `0` |
| `T2_Drop` `measuredImpactVelY` | Within `1.5%` of `-4.4287 m/s` *(watch whether pelvis vs sole contact introduces offset)* |
| `maxPenetrationMm` (every phase) | `<= 5.0 mm` |
| `T4_Lift` `maxJointStretchMm` | `<= 5.0 mm` |
| `T3_Strike` `impactorTunneled` | `false` |
| `avgFrameMs` / `p95FrameMs` | `<= 16.6 ms` / `<= 25.0 ms` (desktop Chrome 60 FPS target) |

> **Known Caveat to Watch in First Run:** In `Human001WebGLBenchmark.cs` v0.2.1, `T2_Drop` samples `measuredImpactVelY` from `_pelvis` when the first link penetrates `> 0.5 mm`. If the legs rotate slightly before foot contact or bounce triggers at the exact step boundary, record that discrepancy honestly — do not alter the threshold to hide it.
