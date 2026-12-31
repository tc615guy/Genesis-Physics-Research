# Directional Pipeline Divergence & Two-Hypothesis Analysis (`H-A` vs `H-B`)

**Frozen Baseline:** `h7-stepdir-baseline-1of10` (`4e3f080`, `H7-STEP-DIR = 1/10`, `recovered = 2`, `plausibleFalls = 5`, `watchdogAborts = 3`; `H6-008/009/010/Stance = PASS`, `H6-011 = 5/13, 4 falls, 4 aborts`).  
**Per-Tick CSV:** `directional-pipeline-baseline.csv` (729 ticks across `Forward30`, `ForwardLeft30`, and `Forward65`, recorded via read-only `H7_DIR_PIPE=1` with zero controller/gain changes).  
**Promotion Verdict:** **NO controller change promoted** — frozen `1/10` baseline (`h7-stepdir-baseline-1of10`) remains untouched pending independent Genesis review.

---

## 1. Stage-by-Stage Directional Pipeline (Numbers per Trial)

| Pipeline Stage | `Forward30` (`0°`, `30 N·s`) | `ForwardLeft30` (`-45°`, `30 N·s`) | `Forward65` (`0°`, `65 N·s` — PASS control) |
|---|---|---|---|
| **[1] Perturbation (world)** | `(0.0000, +1.0000)` (`0.0°`, `Forward`) | `(-0.7071, +0.7071)` (`-45.0°`, `ForwardLeft`) | `(0.0000, +1.0000)` (`0.0°`, `Forward`) |
| **[2] Trigger State** | `t = 280`, `vel = (-0.0088, +0.3155)`, `dXcom = (-0.0048, +0.1257)` (`-2.2°`), `margin = -0.0007`, `Lfy = 337.0 N`, `Rfy = 372.1 N` | `t = 277`, `vel = (-0.1353, +0.2254)` (`-31.0°`), `dXcom = (-0.0563, +0.0632)` (`-41.7°`), `margin = +0.0629`, `Lfy = 342.0 N`, `Rfy = 0.9 N` | `t = 244`, `vel = (-0.0055, +0.8059)`, `dXcom = (-0.0025, +0.2169)` (`-0.7°`), `margin = -0.0919`, `Lfy = 310.8 N`, `Rfy = 327.2 N` |
| **[3] Frames (`pelvis` / `stanceFoot` / `heading`)** | `pelvisYaw = -0.40°`, `stanceFootYaw = 0.00°`, `heading = -0.40°` (aligned) | `pelvisYaw = -1.00°`, `stanceFootYaw = -0.01°`, `heading = -1.00°` (aligned) | `pelvisYaw = -0.29°`, `stanceFootYaw = 0.00°`, `heading = -0.29°` (aligned) |
| **[4] Selector** | `branch = pureForward`, `swingLeg = Left`, `selSector = Forward` (**aligned**) | **`branch = earlyFwdDiag`, `swingLeg = Right` (contralateral!), `selSector = Forward`** (**FIRST DIVERGENCE — H-A**) | `branch = pureForward`, `swingLeg = Left`, `selSector = Forward` (**aligned**) |
| **[5] Planned Foot Target (mid-swing)** | `t = 302`: `init = (-0.1000, 0.0871)` → `plan = (-0.2042, 0.4371)`, `ang = -16.57°` (`Forward`, **aligned**) | **`t = 295`: `init = (+0.0688, 0.0841)` → `plan = (+0.1000, 0.3341)`, `disp = (+0.0312, +0.2500)`, `ang = +7.11°` (`Forward` — 52.1° error from `-45°` push!)** | `t = 261`: `init = (-0.0999, 0.0888)` → `plan = (-0.2003, 0.5410)`, `ang = -12.51°` (`Forward`, **aligned**) |
| **[6] IK Target (mid-swing)** | `hipQ = -0.9121`, `kneeQ = 0.8699`, `rollQ = -0.1271 rad` (tracks plan) | `hipQ = -0.7493`, `kneeQ = 0.8267`, `rollQ = -0.0692 rad` (tracks wrong `+7.11°` plan) | `hipQ = -0.8674`, `kneeQ = 0.6145`, `rollQ = -0.1294 rad` (tracks plan) |
| **[7] Actual Touchdown** | `t = 333`: `td = (-0.2572, 0.5183)`, `ang = -20.03°` (`Forward` — **aligned**; 1-tick bounce at `t = 334` — **H-B**) | `t = 346`: `td = (+0.1136, 0.4059)`, `disp = (+0.0447, +0.3218)`, `ang = +7.91°` (`Forward != ForwardLeft`) | `t = 288`: `td = (-0.2682, 0.6150)`, `ang = -17.73°` (`Forward` — **PASS**) |
| **[8] Resulting CoM Direction** | `t = 495`: `comDisp = (-0.1400, 0.4311)`, `ang = -17.99°` (`Forward`, recovered) | `t = 499`: `comDisp = (-0.0906, 0.3394)`, `ang = -14.95°` (`Forward`, recovered) | `t = 483`: `comDisp = (+0.6831, 0.8652)`, `ang = +38.29°` (`ForwardRight`, plausible fall) |

---

## 2. Hypothesis H-A — Direction Selection (`ForwardLeft30`)

### First Divergence Stage
- **Stages [1]–[3] are exact:** Perturbation is `-45.0°`, `dXcom` at trigger (`t = 277`) is `-41.7°` (`ForwardLeft`), and `pelvis` / `stanceFoot` / `heading` transforms all agree within `1.00°`.
- **FIRST DIVERGENCE occurs at Stage [4] (Selector) → Stage [5] (Planned Foot Target):**
  1. `earlyFwdDiag` fires at `t = 277` while `Lfy = 342.0 N` (`99.7%` of support load) and `Rfy = 0.9 N`, picking the **contralateral** `Right` leg (`outSign = +1`) and collapsing `ForwardLeft` into the pure `Forward` branch.
  2. Stage [5] (`CaptureStep.cs` lines 296–298) then adds `+outSign * 0.145 m` and clamps `swingTargetX >= stanceSole.x + 0.20 = +0.1000 m`, commanding a **rightward (`+7.11°`)** step on a **leftward (`-45.0°`)** push.

### Isolated H-A Corrections Tested (Zero Gain / Scoring / Boundary Changes; Never Combined with H-B)
Every candidate was tested in strict isolation on `h7-stepdir-baseline-1of10` with **two identical `StepDir` reruns** (bit-exact JSON SHA-256 verified) plus `Stance`, `H6-008`, `H6-009`, `H6-010`, and `H6-011`:

| Candidate (H-A) | Isolated Change | R1 & R2 (`H7-STEP-DIR`) | Reproducible (R1==R2 SHA-256) | `H6-008/009/010/Stance` | `H6-011` (rec / fall / aborts) | Status |
|---|---|---|---|---|---|---|
| **Baseline** | Frozen `h7-stepdir-baseline-1of10` | `1/10` (`rec=2, fall=5, wd=3`) | **YES** | PASS / PASS / PASS / PASS | `5/13, 4, 4` | **FROZEN** |
| **Cand B** | Live `vel.x` forward-diagonal `diagLat` | `0/10` (`rec=2, fall=4, wd=4`) | **YES** | PASS / PASS / PASS / — | `2/13, 4, 7` | **Unpromoted / Reverted** (fired on pure forward, `H6-011` aborts `4→7`) |
| **Corr 1** | Stage 5 contralateral target using `XCom.x - stanceSole.x` | `1/10` (`rec=2, fall=5, wd=3`) | **YES** (`B3DB4EF7...`) | PASS / PASS / PASS / PASS | `5/13, 4, 4` | **Unpromoted / Reverted** (no-op: `XCom.x > stanceSole.x` at trigger) |
| **Corr 2** | Stage 5 contralateral target `XCom.x + sign(dXcom.x)*0.14` | `1/10` (`rec=1, fall=5, wd=4`) | **YES** (`8BC252DD...`) | PASS / PASS / PASS / PASS | `4/13, 4, 5` | **Unpromoted / Reverted** (`+1` abort: right leg crossed into left stance leg) |
| **Corr 3** | Stage 4 selector: pick ipsilateral `Left` leg in `earlyFwdDiag` | `1/10` (`rec=1, fall=5, wd=4`) | **YES** (`179C4478...`) | PASS / PASS / PASS / PASS | `4/13, 3, 6` | **Unpromoted / Reverted** (`+1` abort: yanked `Left` leg at `99.7%` load) |
| **Corr 4** | Stage 5 contralateral target `XCom.x` clamped to `stanceSole.x + 0.01` | `1/10` (`rec=1, fall=5, wd=4`) | **YES** (`923D27B7...`) | PASS / PASS / PASS / PASS | `4/13, 3, 6` | **Unpromoted / Reverted** (`+1` abort at `t=402`, hip adduction/collision limit) |
| **Corr 5** | Stage 5 staged path (advance `z > stance.z + 0.10` before medial steer) | `1/10` (`rec=1, fall=5, wd=4`) | **YES** (`155A1AC8...`) | — | — | **Unpromoted / Reverted** (reached `+0.026 m` only; Step 2 `thigh_L_0` abort `t=394`) |

**H-A Conclusion:** Under frozen gains, `ForwardLeft30` cannot reach `ForwardLeft` via a single-stage target or selector edit alone because the ipsilateral `Left` leg carries `99.7%` of load at `t = 277` while the unloaded contralateral `Right` leg hits thigh-collision/adduction limits or Step 2 instability when steered `>133 mm` medially.

---

## 3. Hypothesis H-B — Landing Stability (`Forward30`)

### Exact Per-Tick Proof (`directional-pipeline-baseline.csv`, `Forward30`, `t = 330..340`)
`Forward30` has **ZERO directional divergence** (`actualDirDeg = -20.03°` = `Forward`, `recovered = true`). Its sole gate failure (`mNext = -0.2839 < -0.06`) is a **single-tick (`8.33 ms`) touchdown contact bounce** at `t = 334`:

| Tick | Phase | Support Margin | `Lfy` (Swing Left) | `Rfy` (Stance Right) | Left Sole `(x, z)` | XCoM `(x, z)` |
|---:|---|---:|---:|---:|---|---|
| `332` | `Swing` | `-0.2683 m` | `0.0 N` | `539.3 N` | `(-0.2556, 0.5138)` | `(-0.2182, 0.4626)` |
| `333` | `Landing` (TD) | **`+0.0634 m`** | **`36.3 N`** | `502.3 N` | `(-0.2572, 0.5183)` | `(-0.2260, 0.4683)` |
| **`334`** | **`Landing` (TD+1)** | **`-0.2839 m`** | **`0.0 N` (bounce!)** | `499.7 N` | `(-0.2652, 0.5237)` | `(-0.2338, 0.4755)` |
| `335` | `Accepted` (TD+2) | **`+0.0616 m`** | **`367.3 N`** | `441.5 N` | `(-0.2656, 0.5239)` | `(-0.2357, 0.4779)` |
| `337` | `Accepted` | `+0.0847 m` | `1176.4 N` | `305.1 N` | `(-0.2645, 0.5245)` | `(-0.2236, 0.4668)` |

### Additional Foot-Clearance Isolation Tests (Zero Foot Roll)
| Candidate | Isolated Change | R1 & R2 (`H7-STEP-DIR`) | Reproducible | `H6-008/009/010` | `H6-011` (rec / fall / aborts) | Status |
|---|---|---|---|---|---|---|
| **Cand A** | All-step `liftPeak` + backward `dz = 0` | `0/10` (`rec=2, fall=5, wd=3`) | **YES** | PASS / PASS / **FAIL** | `5/13, 3, 5` | **Unpromoted / Reverted** (`H6-010` fail, `Forward65` fail, `H6-011` aborts `4→5`) |
| **Cand A2** | Backward-only `liftPeak = 0.145`, `dz = 0` | `1/10` (`rec=2, fall=4, wd=4`) | **YES** | PASS / PASS / PASS | `5/13, 4, 4` | **Unpromoted / Reverted** (`H7-STEP-DIR` aborts `3→4`, no pass gain) |

**H-B Conclusion:** Because `Forward30`'s `mNext = -0.2839` is a 1-tick contact rebound (`Lfy: 36.3 N → 0.0 N → 367.3 N`) caused by touchdown impact velocity/compliance rather than directional planning, no gain or landing-compliance change was applied under the frozen-gain rule. Both `H-A` and `H-B` are packaged cleanly for independent Genesis review before any controller promotion.
