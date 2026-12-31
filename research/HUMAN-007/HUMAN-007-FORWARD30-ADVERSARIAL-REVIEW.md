# HUMAN-007 Independent Adversarial Scientific Review — `Forward30` (`inc1c` vs `inc3`), `ForwardLeft30` (`H-A`), and Landing Stability (`H-B`)

**Review Status:** Independent adversarial audit complete — **NO controller change promoted**; frozen baseline `h7-stepdir-baseline-1of10` (`4e3f080`) preserved untouched; **local-only research record** (no public repo publication until approved).  
**Cloud Spend:** `$0.00` (all verification executed locally in Python against attached evidence).  
**Reproduction Script & JSON:** `research/HUMAN-007/HUMAN-007-FORWARD30-ADVERSARIAL-CHECK.py` → `research/HUMAN-007/HUMAN-007-FORWARD30-ADVERSARIAL-RESULTS.json`.

---

## Executive Verdict

1. **Paired `Forward30` (`inc1c` vs `inc3`):** **H1** (premature edge-catch masking) and **H3** (minimal pre-`t=330` pelvis momentum coupling from `inc3` roll gain) are **SUPPORTED**; **H2** (uncompensated stance-hip roll gravity accelerating lateral CoM drift) is **PARTIALLY SUPPORTED** (`80.3–83.2%` of uncontrolled single-support inverted-pendulum acceleration). **HOWEVER, Grok's analysis missed THREE major defects:** (a) a violent **mid-air ankle-roll limit slam in `inc1c`** at `t=322→324` (`-0.18° → -18.54° → -19.72°`, **`-12.38 J`** — 82.5% of the `15 J` watchdog limit!), (b) an **`-100 N` (`-25.1 to -25.7 N·s`) single-support vertical momentum accounting residual** (`t=295..324`) while quiet standing (`t=255..280`) matches to **`0.00 N·s`**, and (c) `inc3` lifted off **2 ticks earlier** than `inc1c` (`+10` Swing ticks vs `+8` Landing ticks).
2. **Hypothesis A (`ForwardLeft30` Direction Selection):** **Grok's framing misses the root trigger defect.** The right leg was **completely airborne (`Rfy = 0.0 N`)** during `t=275..276`. The *very first tick* `Rfy` blipped to **`0.9 N` (`0.0075 N·s`, `0.12% BW`)** at `t=277`, the binary `Grounded` predicate snapped the double-support hull wide (`margin: +0.0210 → +0.0629 m`), allowing `earlyFwdDiag` to fire on a **phantom bilateral contact** and steer the unloaded contralateral `Right` leg `+7.11°` rightward. **Moreover, CoM never actually fell past the stance `Left` foot** (`comX` bottomed at `-0.0482 m`, still **`+52 mm` right of `Left` at `-0.1005 m`**) and reversed rightward to `velX = +0.121 m/s` by `t=346`. **Recommended strategy:** **Strategy 3 (Multi-step safe-catch + corrective repositioning)** — NOT forced crossover and NOT forced active unloading of a `99.7%`-loaded stance foot under fixed torque caps.
3. **Hypothesis B (`Forward30` `t=334` Landing Interruption):** **Both** a **real grazing micro-skid/bounce** (`vS`: `1.54 → 0.57 → 1.16 → 0.05 m/s` while `Lfy: 36.3 → 0.0 → 367.3 N`) **AND** a **scoring/BoS measurement fragility** (binary `Grounded = upImpulse > 0` drops the entire foot on a single `0.0 N` tick, snapping `margin` **`-347.3 mm`** from `+0.0634 → -0.2839 → +0.0616 m`). This is **systemic**, not isolated: `Forward65` exhibits **`52`** `Landing`/`Accepted` swing-foot dropouts (including `t=349, 350, 352`) and `ForwardLeft30` exhibits an analogous stance-foot dropout at `t=450` (`margin: +0.1029 → -0.0367 → +0.1033 m`). **Do NOT filter transients to pass**; keep the unmodified `mNext` score primary alongside a physically grounded **contact-persistence & dual-metric landing stability score**.
4. **RunPod Computation:** **NOT JUSTIFIED (`$0.00`).** Every open defect (`P0–P2`) is deterministic, local, CPU-reproducible at 120 Hz in Unity Editor batchmode (`<2 s/trial`).

---

## 1. Package Integrity & Missing Evidence

- **Attachment Verification:** `11 / 13` files documented in `REPRODUCE_99650623.md` are present and readable under `public/assets/aistudio/`. All 11 computed SHA-256 digests match their 8-hex-character filename prefixes (`11/11` prefix match).
- **Missing Documented Artifacts (`2 / 13`):**
  1. **`SHA256SUMS`** — full independent checksum verification against Grok's manifest **could not be performed**.
  2. **`inc1c-to-inc3.diff`** — exact code diff claiming `CaptureStep.cs`-only change **could not be audited directly**; bit-identity of `PosturalBalanceController.cs` is therefore *unverified from this bundle*.
- **Additional Missing Raw Evidence:** Per-tick traces/joints/summaries for `Corr 1–5`, `Cand A/A2/B`, `ForwardLeft30` full joints/energy trace, and `H7-STEP-DIR` trials `1–9` (only summary tables cited in `DIRECTIONAL_DIVERGENCE_ANALYSIS_27d9190e.md`).
- **Remote Ref Verification (Read-Only):** Commit `4e3f080` and tag `h7-stepdir-baseline-1of10` returned **HTTP `422`** via the GitHub API on `tc615guy/ragdolls-lol-unity` at audit time (not yet pushed/resolvable remotely). Read-only source cross-checks of `FloorContactSensor.cs`, `PosturalBalanceController.cs`, and `CaptureStep.cs` were performed strictly against **`grok-bot@f034850befac`** and are explicitly tagged as such (no private source snippets reproduced here).

---

## 2. Paired `inc1c` vs `inc3` Adversarial Audit (`Forward30`, seed `70100`)

### 2.1 Reproduction of Reported Comparison & Discrepancies

| Check | Grok Claim | Independent Trace/Joint Result | Verdict |
|---|---|---|---|
| First numeric divergence | Bit-identical through `t=285` | `Rfy` differs by **`+0.1 N` at `t=282`**; `swMinClr` by **`+0.01 mm` at `t=283`**; `Unloading`→`Swing` differs by 2 ticks (`t=292` vs `t=290`) | **Minor overstatement** (macro-identical through `t=285`, micro-diverges at `t=282`) |
| Step 1 swing duration | `+8 ticks (+66.7 ms)` | `Landing`: `t=330` vs `t=338` (**`+8 ticks`, `+66.7 ms`**). `step1SwingTicks`: **`38` (`292..329`) vs `48` (`290..337`) = `+10 ticks (+83.3 ms)`** | **Confirmed nuance** (`inc3` lifted off 2 ticks earlier) |
| `tdPitch / tdRoll` | `-5.38° / -19.17°` vs `-0.39° / -0.30°` | Exact match (`joints.csv` stores **radians**: `-0.3345 rad = -19.17°` vs `-0.0052 rad = -0.30°`) | **Confirmed** |
| Peak Step 1 GRF | `1366.5 N` (`t=334`) vs `1773.4 N` (`t=340`) | Exact match (`sumFy`: `1678.6 N = 2.28 BW` vs `2081.7 N = 2.83 BW`) | **Confirmed** |
| `inc3` `peakWindowJ = 64.77 J` | Not highlighted | Occurs at **`t=600` (`sWin = -64.77 J`)**, **14 ticks AFTER `fallTick = 586`** (floor impact during fall; `peakPositiveWindowPostPushJ = 1.46 J @ t=511`) | **Dissipative post-fall impact** |
| `inc1c` `t=322..324` stability | **Omitted completely** | **Violent mid-air roll slam:** `roll: -0.18° → -18.54° → -19.72°` (**`-18.36°` in `8.33 ms` = `38.4 rad/s`!**), `swAnkR: 0.036 → -0.622 → +19.653 N·m`, **`sWin = -12.38 J @ t=324`** (82.5% of `15 J` watchdog!) | **Major omission in `ANALYSIS.md`** |
| `swAnkFD` saturation | Not mentioned | **Both** `inc1c` (`t=334–335`) and `inc3` (`t=340`) saturate at **`90.0 N·m`** immediately on `Accepted` | **New finding** |

### 2.2 Direct Verdict on `H1`, `H2`, `H3`, and Target Formulation

- **H1 (Premature Edge-Catch Masking) — SUPPORTED (with severity correction):** At `t=330` in `inc1c`, corner `C0 = +0.07 mm` strikes while `C1 = +33.42 mm`, `C2 = +15.06 mm`, `C3 = +48.41 mm` (`33.4 mm` roll tilt across the sole). Crucially, that `-19.17°` roll did **not** accumulate smoothly: it suffered **two discrete limit-slam events** (`t=290→291`: `+1.37° → -8.86°`, `-5.90 J`; `t=322→323→324`: `-0.18° → -18.54° → -19.72°`, `-12.38 J`). `inc1c` also failed `H7-STEP-DIR` (`tdOrient = (-5.4, -19.2) deg`).
- **H2 (Uncompensated Stance-Hip Roll Gravity) — PARTIALLY SUPPORTED:** Comparing observed lateral CoM acceleration `d²(comX)/dt²` against an uncontrolled single-support inverted pendulum `g · (comX - R_x) / h_eff` (`t=295..329` / `295..337`):
  - `inc1c`: `dComX = -66.1 mm`, `mean ax_obs = -1.070 m/s²` vs `ax_ip = -1.332 m/s²` (**`80.3%`** of free-fall; implied mean overturning moment **`94.9 N·m`**).
  - `inc3`: `dComX = -96.4 mm`, `mean ax_obs = -1.206 m/s²` vs `ax_ip = -1.449 m/s²` (**`83.2%`** of free-fall; implied mean overturning moment **`103.2 N·m`**).
  - Note: humans *do* allow partial medial-lateral fall during single support, so **100% compensation is neither necessary nor biologically desirable** — the issue is leaving **`>80%`** uncompensated with **no lateral stride cap or stance-hip roll damping/gravity feedforward**, making recovery hypersensitive to a `66.7 ms` swing extension.
- **H3 (Ankle Roll Gain Coupling Before `t=330`) — SUPPORTED:** Through `t=325`, `|ΔcomX| <= 0.5 mm`, `|ΔcomZ| <= 0.2 mm`, `|ΔcomY| <= 1.0 mm`, `|Δtilt| <= 0.07°`; at `t=330`, `Δcom = (-0.10, +0.50, -1.00) mm` and `Δtilt = -0.01°`. Moreover, `inc3` keeps swing roll within `±1.1°` (`win = 0.46–0.51 J`). `inc3`'s roll gain is **not** the source of the `t=338` fall.
- **Target Formulation & Descent Timing:** In `CaptureStep.cs` (`f034850`), `PlannedZ` continuously chases `XCoM` through swing and descends toward `-0.020 m` below the floor (`line 350`). **Both** contribute to `inc3`'s `1773.4 N` spike: `inc3` enters `Accepted` in **only 1 tick of `Landing`** (`t=338→339`: `20.6 → 751.9 → 1773.4 N`, `pen = 2.76 mm`), vs `inc1c`'s 3-tick ramp (`t=330→333`). Freeze/dampen `PlannedZ` & `swingTargetX` after ~`60%` swing progress (with stride-length feasibility cap relative to hip height), and replace the `-0.020 m` subsurface target with `+0.002 m` plus velocity-gated touchdown descent (`<= 0.15 m/s`) before any landing compliance tuning.

### 2.3 New Unreported Finding (`F-NEW-1`): `-25.7 N·s` Single-Support Vertical Momentum Residual

Using exact `joints.csv` `vy` (no position-differentiation noise), `M = 75.0 kg`, `g = 9.80665 m/s²`, `dt = 1/120 s`:

| Phase Window | Ticks | `inc1c` `imp - mΔvy` (`N·s`) | `inc1c` avg (`N`) | `inc3` `imp - mΔvy` (`N·s`) | `inc3` avg (`N`) |
|---|---:|---:|---:|---:|---:|
| `Watching` (bilateral) | `255..280` | **`+0.00`** | **`0.0`** | **`+0.00`** | **`0.0`** |
| `Unloading` | `281..294` | `-2.70` | `-23.2` | `-2.90` | `-24.8` |
| **`Pure Swing` (single support)** | **`295..324`** | **`-25.73`** | **`-102.9`** | **`-25.09`** | **`-100.4`** |
| `Late Swing / TD` | `325..338` | `-8.41` | `-72.0` | `-18.19` | `-155.9` |
| `Accepted` (bilateral) | `339..360` | `+13.94` | `+76.1` | `+0.27` | `+1.5` |

- Quiet recovery (`t=800..1200`) averages **`735.51 N`** (`75.00 kg × 9.80665 = 735.50 N` exact). Thus **mass, `g`, `vy`, and `dt` are exact**.
- During single support, **measured `swFy + stFy` (`~592 N`) under-reports the vertical force implied by `vy` (`~692 N`) by `~100 N` (`13.6% BW`)**! Because `FloorContactSensor.cs:54` filters by `otherCollider == floor && thisCollider == sole && normal.y > cos(25°)` and `OnCollisionStay` accumulates `point.impulse`, plausible causes are: (1) unmeasured solver/split-impulse position correction or constraint reaction, (2) contact-normal tilt/edge filtering or non-`sole` collider contact, or (3) `OnCollisionStay` / `Consume()` timing mismatch under single-foot dynamic rocking. **Must be diagnosed before trusting GRF-based load-transfer thresholds or `Lfy`/`Rfy` energy audits.**

---

## 3. Hypothesis A — Directional Stepping (`ForwardLeft30`)

### 3.1 Independent Root-Cause Reconstruction (Exposing the `0.9 N` Phantom Trigger)

From `directional-pipeline-baseline_3c229249.csv`:
- `t=259`: Quiet standing (`L = 367.5 N, R = 368.5 N`, `margin = +0.0781 m`).
- `t=260`: Push hits (`vel = (-0.2643, +0.2555) m/s`, `-45.97°`).
- `t=275..276`: Lateral tilt lifts the right foot completely off the floor (`Rfy = 0.0 N`, `pelvisRoll = -6.40°`, `pelvisY = 1.0016 m`). `earlyFwdDiag` is **blocked** because `s.Right == false` (`CaptureStep.cs:124` at `f034850`).
- **`t=277` (CRITICAL):** `Rfy` blips **`0.0 → 0.9 N` (`0.0075 N·s`, `0.12% BW`)**. Because `FloorContactSensor.cs:24` sets `Grounded = floorPoints != 0 && upImpulse > 0` with **zero force hysteresis**, the hull **snaps** from single-support (`+0.0210 m`) to bilateral (`+0.0629 m`). `earlyFwdDiag` **immediately fires on that `0.9 N` phantom contact**, picks contralateral `Right` (`outSign = +1`), and overwrites the target on `t=278` to `(0.0999, 0.3341)` (`+7.09°`, **52.1° error** from `-45°`).
- **Lateral Turnaround (Missed by Grok):** During single support on `Left` (`x = -0.1005 m`), `comX` **never crossed left of the stance foot** — it bottomed at `-0.0482 m` (`t=310`, still **`+52.3 mm` right of `Left`**), so gravity around `Left` reversed `velX` from `-0.135 m/s` (`t=277`) → `+0.016 m/s` (`t=320`) → **`+0.121 m/s` (`t=346`)**. Notice `Lfy + Rfy = 342.9 N` at `t=277` (not `735.5 N`) — the body was also dynamically unloading vertically (`pelvisY` rising `+10 mm` onto the left foot's edge).

### 3.2 Comparative Evaluation of the Three Biologically Plausible Strategies

Geometry computed for `ForwardLeft30` at `t=277` (`Left = (-0.1005, 0.087)`, `Right_init = (+0.0688, 0.0841)`, `com = (-0.0291, 0.0769)`, `v = (-0.1353, 0.2254) m/s`, `h = 0.985 m`, `ω₀ = 3.155 rad/s`):

| Criterion | (1) Crossover Stepping (`Right` crosses past `Left`) | (2) Preparatory Weight Transfer → Ipsilateral `Left` Step | (3) Multi-Step Recovery (Safe-Catch + Corrective Repositioning) |
|---|---|---|---|
| **Feasibility (at `t=277`, `30 N·s`)** | **Low–Moderate.** Reaching `-45°` (`0.35–0.45 m`) requires `14.5–18.2°` hip adduction + crossing `78–149 mm` past `Left` (`190–261 mm` anterior arc clearance required to clear `Left` toe box). Under fixed torque/collision bounds, `Corr 2/4/5` aborted via collision/adduction. | **Very Low (Physically Infeasible at `t=277`).** Unloading `Left` (`342→90 N`) requires shifting CoM **`+58.0 mm` right** against `vx = -0.1353 m/s`. Even over `200 ms`, required lateral force is **`319 N`**, exceeding the maximum CoP lever-arm force on `Left` (`42.2 N` at `342 N` load / `121 mm` lever) by **`7.6×`**! | **High.** Matches how `ForwardLeft30` *actually* evolved: `Left` is already loaded and holding CoM inside `+52 mm` right of `Left`! Step 1 places `Right` cleanly in a collision-free forward/anterior-neutral catch box (`x >= stance.x + 0.14..0.18 m`), re-establishes load, then Step 2 steps ipsilateral `Left` into the `-45°` sector if residual momentum persists. |
| **Dynamic Stability** | Poor margin if delayed or tripped; high torsional angular momentum & risk of tripping over stance leg (observed in `Corr 2/4/5`). | Severe forward growth during delay: over `100–150 ms`, uncontrolled forward `XCoM` grows `+43..+71 mm` (`dz: 117 → 160.5..187.9 mm`), risking sagittal collapse even before liftoff. | Highest: maintains wide bilateral base, zero stance-leg crossing, preserves `H6-008..010` upright gains, smoothly rotates pelvis heading toward residual `v` between steps. |
| **Collision Avoidance** | **Hardest.** Foot-box overlap at same `z` (`-20` to `-90 mm` lateral clearance); requires strict curved anterior trajectory + thigh-capsule clearance check. | Good once shifted, **but** impossible to shift fast enough without loading `Right` first (circular dependency!). | **Cleanest.** Step 1 stays strictly ipsilateral-free (`>= 0.14 m` foot separation); Step 2 steps **outward** away from `Right`. |
| **Response Latency** | Fast trigger (`~200 ms`), **slow** curved swing (`+80..120 ms` arc transit). | Slowest (`+120..200 ms` transfer **before** `Unloading` can even begin — breaks `<= 250 ms` initiation gate!). | **Fastest safe initiation** (`<= 210 ms`, immediate Step 1 on unloaded `Right`, Step 2 triggered cleanly once `Right` carries `>= 50%` BW). |
| **Computational Cost** | Moderate (curved spline obstacle-avoidance IK + thigh-capsule swept distance check). | Low–Moderate (CoM shift planner, but fails physical feasibility constraint). | **Low** (analytic collision-free landing box + existing single-step IK + state-machine handoff). |
| **Recommendation** | **Fallback only** (for *pure* lateral/high-energy cases where `CoM` **actually crosses past** stance foot outer edge — e.g. `comX < stance.x - 0.02 m` — with mandatory anterior arc & collision check). | **Reject** for `ForwardLeft30` pre-loaded state (`7.6×` over CoP force bound). | **PRIMARY RECOMMENDED ARCHITECTURE.** Also note: evaluate `H7-STEP-DIR` sector matching on **net multi-step CoM displacement & final recovery**, not solely forcing Step 1 of an unloaded contralateral leg to cross into `-45°`! |

---

## 4. Hypothesis B — Landing Stability (`Forward30` `t=334` Contact Interruption)

### 4.1 Forensic Verdict: Real Grazing Micro-Skid + Binary Hull-Snap Fragility

| Tick | Phase | `Lfy` (N) | `Rfy` (N) | `L_imp` (`N·s`) | `sole` horiz. speed (`m/s`) | `pelvisY` (m) | `margin` (m) |
|---:|---|---:|---:|---:|---:|---:|---:|
| `332` | `Swing` | `0.0` | `539.3` | `0.000` | **`1.54`** (`-1.19, +0.98`) | `0.9554` | `-0.2683` |
| `333` | `Landing` (TD) | **`36.3`** | `502.3` | **`0.303`** | **`0.57`** (`-0.19, +0.54`) | `0.9539` | **`+0.0634`** |
| **`334`** | **`Landing` (TD+1)** | **`0.0`** | `499.7` | **`0.000`** | **`1.16`** (`-0.96, +0.65`) | `0.9523` | **`-0.2839`** |
| `335` | `Accepted` (TD+2) | **`367.3`** | `441.5` | **`3.061`** | **`0.05`** (`-0.05, +0.02`) | `0.9509` | **`+0.0616`** |
| `336` | `Accepted` | `947.2` | `330.5` | `7.893` | **`0.04`** (`+0.00, +0.04`) | `0.9501` | `+0.0610` |

- **Is it a genuine loss of support?** **Partially YES — a real 1-tick (`8.33 ms`) grazing micro-skid/rebound**, NOT a pure logging glitch: `t=333` delivered only **`0.30 N·s`** while horizontal sole speed was `1.54 m/s`; the foot briefly slowed to `0.57 m/s`, **unloaded completely and surged `9.7 mm` forward-left (`1.16 m/s`) at `t=334`**, then planted solidly at `t=335` (`3.06 N·s`, `vS = 0.05 m/s`).
- **Is it a scoring / BoS measurement defect?** **YES — MASSIVELY.** At `t=334`, dropping the Left foot from the binary hull snaps `margin` by **`-347.3 mm`** (`+0.0634 → -0.2839 → +0.0616 m`), matching `xcomX - rightFootLeftEdge = -0.2838 m` to **`0.1 mm`**, even though `pelvisY` descended smoothly (`0.9554 → 0.9539 → 0.9523 → 0.9509 m`), the body never tipped, and `Forward30` recovered cleanly in 2 steps!
- **Systemic Across Trials (Not Isolated to `Forward30`):**
  - `Forward30`: **`1`** `Landing` dropout (`t=334`).
  - `Forward65`: **`52`** `Landing`/`Accepted` swing-foot dropouts, including `t=349, 350, 352` (`Rfy: 40.5 → 0.0 → 0.0 → 8.6 → 0.0 → 10.0 → 107.1 N`, `margin` oscillating **`-0.068 ↔ -0.255 m`**!).
  - `ForwardLeft30`: **`0`** swing-foot dropouts during `Landing`/`Accepted`, **but** stance-foot `Rfy` drops `53.4 → 0.0 → 6.3 → 197.9 N` at `t=450` (`margin: +0.1029 → -0.0367 → +0.1033 m`).

### 4.2 Principled Dual-Metric Policy (Never Filter Transients Just to Pass)

- **Always retain the unmodified legacy score** (`landingMarginNextTickM` at fixed `TD+1`, binary `Grounded`) in every summary JSON and table as `legacy_mNext_m`.
- **Add physically justified secondary metrics** (applied identically to **all** archived and new trials):
  1. **Confirmed Touchdown (`TD_conf`):** First tick where vertical contact meets **both** persistence (`>= 2` consecutive ticks `OR` accumulated vertical impulse `>= 1.5 N·s` ≈ `0.02 × BW × 0.1 s` equivalent check) AND load threshold (`Fy >= 30 N`, ~`4% BW`, eliminating `0.9 N` phantom contacts like `ForwardLeft30 t=277` and `36.3 N` grazing touches like `Forward30 t=333`).
  2. **Sustained Support Margin (`mSustained_24ms`):** Minimum `margin` evaluated over the 3-tick (`25 ms`) window starting at `TD_conf` using force-hysteresis `Grounded` (enter `>= 25 N`, exit `<= 5 N` for `>= 2` consecutive ticks).
  3. **Touchdown Quality Diagnostics:** Horizontal slip at `TD_conf` (`m/s`), peak Step 1 vertical GRF (`×BW`), `|tdPitch|`, `|tdRoll|`, and contact-interruption count/duration (`ms`).

---

## 5. Ranked Hypotheses & Uncertainty

| Rank | Hypothesis / Finding | Confidence | Key Evidence | Main Uncertainty |
|---:|---|---:|---|---|
| **1** | `FloorContactSensor` zero-hysteresis binary `Grounded = upImpulse > 0` drives both `ForwardLeft30` `t=277` phantom trigger (`0.9 N`) and `Forward30` `t=334` / `Forward65` `-347 mm` margin snaps | **Very High (95%)** | `FloorContactSensor.cs:24` (`f034850`), `ForwardLeft30 t=277`, `Forward30 t=334`, `Forward65 t=349..352`, `ForwardLeft30 t=450` | Exact `4e3f080` diff unverified remotely (HTTP 422); verify identical line on `4e3f080` |
| **2** | `inc1c` recovered via premature `-19.17°` lateral-edge catch preceded by violent `t=322→324` roll limit slam (`-12.38 J`), while `inc3` over-strode `+69.8 mm / +55.8 mm` due to open-loop `PlannedZ` chasing + `-0.020 m` descent | **High (90%)** | `joints.csv` exact radians, `C0=+0.07` vs `C1=+33.42 mm`, `sWin=-12.38 J @ t=324`, `inc3` 1-tick `Landing` (`1773.4 N`) | Missing `inc1c-to-inc3.diff` prevents confirming zero other line edits |
| **3** | Unreported `-25.1 to -25.7 N·s` (`~100 N` avg) single-support vertical momentum residual (`t=295..324`) while bilateral `Watching` is **`0.00 N·s` exact** | **High (90% observed; cause TBD)** | `joints.csv` exact `vy` vs `swFy+stFy` in both `inc1c` and `inc3` | Root cause (`normal.y` filter vs `OnCollisionStay` timing vs PGS split-impulse) requires 1-hr Unity diagnostic |
| **4** | `Forward30 t=334` is a real grazing micro-skid (`vS = 1.54 → 0.57 → 1.16 → 0.05 m/s`) exacerbated by insufficient horizontal braking / vertical descent shaping | **High (85%)** | `sole` kinematics in `directional-pipeline-baseline_3c229249.csv` | No raw `swMinClr` or `contactPoint` velocity logged in `directional-pipeline-baseline.csv` |
| **5** | Uncompensated stance-hip roll gravity (`80.3–83.2%` of free-fall pendulum acceleration) amplifies sensitivity to swing duration | **Medium–High (80%)** | `ax_obs / ax_ip = 0.803` (`inc1c`), `0.832` (`inc3`) | Optimal human-like partial compensation fraction (`30–60%`) must be tuned empirically without regressing `H6-008..010` |

---

## 6. Recommended Controller Architecture

1. **Contact Debounce & Load-Threshold Layer (`FloorContactSensor` → `SupportState`):** Separate **raw contact** (`Fy_raw`) from **support-eligible contact** with Schmitt hysteresis (`enter >= 25 N` or `>= 2` ticks `>= 10 N`; `exit < 5 N` for `>= 2` consecutive ticks). Keep raw `Fy` untouched for physics/logging.
2. **Trigger & Leg-Selection Arbiter (`CaptureStep` Stage 4):**
   - Block `earlyFwdDiag` unless **both** feet pass support-eligible contact (`>= 25 N`) — kills the `0.9 N` phantom trigger immediately.
   - Adopt **Strategy 3 (Multi-step safe-catch)** as default when the requested push-side leg carries `> 70%` BW **and** `CoM` has not crossed past the stance foot outer edge: Step 1 places the unloaded foot in a collision-free forward/lateral-safe catch box, rotates heading smoothly toward residual velocity during `Accepted`, then Step 2 steps outward into the target sector.
   - Reserve **Strategy 1 (Crossover)** strictly for cases where `CoM` has crossed outside the stance foot outer edge (`com_lat < stance_outer - 0.02 m`), gated by a curved anterior arc and thigh-capsule clearance check.
3. **Bounded Target & Soft Descent (`CaptureStep` Stage 5):**
   - Keep `inc3`'s fixed swing-foot roll sign (`±1.1°`, eliminating `inc1c`'s `-12.38 J` slam).
   - Freeze/low-pass `PlannedZ` and `swingTargetX` after `60%` swing progress with hip-relative stride cap (`<= 0.42 m` at `h = 0.985 m`).
   - Change descent floor target from `-0.020 m` to `+0.002 m` with velocity damping (`vy_foot -> -0.10 m/s` as `clr < 25 mm`) to eliminate both the `t=334` micro-skid AND the `1773.4 N` spike.
   - Add bounded partial stance-hip roll gravity feedforward (`30–50%` of `m·g·(comX - stFootX)` capped to stay inside joint/energy limits) **only** after `EXP-H7-FWD30-03` isolates the target freeze first.
4. **Telemetry & Dual Scoring:** Preserve unmodified `legacy_mNext_m`, `H7-STEP-DIR`, and `15 J` watchdog gates alongside `TD_conf`, `mSustained_24ms`, and full-body vertical momentum residual diagnostics.

---

## 7. Preregistered Isolated Validation Experiments (`$0.00` Local Unity Batchmode)

All experiments run from frozen `h7-stepdir-baseline-1of10` (two consecutive identical runs, SHA-256 verified), **one isolated variable per experiment**, zero changes to `H6-008..010` gains or legacy pass thresholds:

| ID | Isolated Change | Primary Hypothesis | Explicit Pass Criteria | Explicit Reject / Abort Criteria | Complexity |
|---|---|---|---|---|---|
| **`EXP-H7-FWD30-01`** | Read-only diagnostic: log all body-collider vertical impulses, `OnCollisionStay` counts, `normal.y`, and `sum(m_i * vy_i)` during `Forward30` | Pinpoint the `-25.7 N·s` single-support vertical residual (`F-NEW-1`) | Residual reduced to `<= 2.0 N·s` (`< 8 N` avg) OR exact solver/filter cause identified | N/A (read-only diagnostic, zero controller change) | **Small** (`~0.5 day`, `~40 LOC`) |
| **`EXP-H7-FWD30-02`** | Schmitt hysteresis on support-eligible `Grounded` (`enter >= 25 N`, `exit < 5 N` for 2 ticks) — raw physics unchanged | Kills `ForwardLeft30 t=277` `0.9 N` trigger & `Forward30/65` 1-tick hull snaps | `ForwardLeft30` no longer triggers on `Rfy < 25 N`; legacy `H6-008..010` PASS; `H6-011` aborts `<= 4`; `0` new watchdogs | Any regression on `H6-008..010`, `> 4` `H6-011` aborts, or `initMs > 250 ms` | **Small** (`~0.5 day`, `~35 LOC`) |
| **`EXP-H7-FWD30-03`** | Combine `inc3` fixed roll sign + freeze `PlannedZ`/`swingTargetX` at `60%` swing + stride cap `0.42 m` | Recovers `Forward30` **with** flat foot (`|tdRoll| <= 15°`) and eliminates `inc1c`'s `-12.38 J` snap | `Forward30` recovers in `<= 3` steps, `|tdRoll| <= 10°`, `peakWin < 6 J`, `peakStep1Lfy <= 1450 N`, `legacy_mNext >= -0.06 m` | Fall, `peakWin >= 10 J`, `|tdRoll| > 15°`, or `H6-008..010` regression | **Small–Med** (`~1 day`, `~60 LOC`) |
| **`EXP-H7-FWD30-04`** | Descent target `-0.020 m → +0.002 m` + velocity taper (`clr < 25 mm`) on top of passing `03` | Eliminates `Forward30 t=334` micro-skid (`vS` at `TD`) and reduces `inc3` `1773 N` spike | Zero `Landing` dropouts (`0` ticks `Lfy == 0`) on `Forward30`, `TD` slip `<= 0.35 m/s`, `peakStep1Lfy <= 1300 N`, `H6-008..010` PASS | Early contact (`step1SwingTicks < 8`), foot hovering (`> 600 ms` swing), or `H6-011` aborts `> 4` | **Small–Med** (`~1 day`, `~50 LOC`) |
| **`EXP-H7-FWD30-05`** | Partial stance-hip roll gravity feedforward sweep (`0%, 30%, 50%`) on top of passing `03+04` | Cuts single-support lateral drift (`-96 mm → <= -55 mm`) without over-stiffening | `Forward30` `|dComX_swing| <= 55 mm`, recovers across `10` seeds `70100..70109` improving `H7-STEP-DIR` above `1/10`, `0` new aborts | Any `H6-008..010` fail, `peakPosWinPostPush > 3.0 J`, or unnatural hopping | **Medium** (`~1–2 days`, `~80 LOC`) |
| **`EXP-H7-FWD30-06`** | Strategy 3 multi-step safe-catch + Step 2 heading-aligned repositioning on `ForwardLeft30` (on top of `02+03+04`) | Achieves collision-free recovery & net `ForwardLeft` displacement without forced crossover | `ForwardLeft30` recovers with `0` thigh-collision aborts, `initMs <= 250 ms`, `H6-008..010` PASS, `H6-011` aborts `<= 4` | Any `thigh` self-contact abort, `> 3.5 s` recovery, or increased watchdog count | **Medium** (`~2–3 days`, `~150 LOC`) |

*(Also required before promoting any fix: obtain and verify the missing `SHA256SUMS` and `inc1c-to-inc3.diff`, and push/tag `4e3f080` so remote read-only audit resolves cleanly.)*

---

## 8. RunPod Computation Justification

- **Recommendation: NO PAID RUNPOD COMPUTATION (`$0.00` authorized).**
- **Reason:** All unresolved issues (`F-NEW-1` vertical momentum residual, binary `Grounded` hysteresis, `inc1c` roll-snap sign fix + `60%` target freeze, `+0.002 m` descent taper, Strategy 3 state machine) are deterministic 16-segment rigid-body control & instrumentation problems on CPU at 120 Hz. Local Unity batchmode sweeps `10 × 2` trials in seconds per variant. Cloud GPU compute only becomes justifiable later if large-scale randomized domain sweeps (`>= 10,000` perturbed episodes) or offline soft-tissue FEM (`HUMAN-003`) are explicitly authorized.

---

## 9. Scope & Governance Compliance

- Frozen baseline `h7-stepdir-baseline-1of10` (`4e3f080`) and all `HUMAN-005`/`HUMAN-006` validated results & thresholds remain **unmodified**.
- **No** private repository files were modified; **no** credentials were printed or saved; **no** private source code is included in this report.
- **No** public repository push has been performed; release awaits explicit user approval.
