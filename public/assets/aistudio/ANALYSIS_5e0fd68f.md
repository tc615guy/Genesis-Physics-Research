# Quantitative Analysis — Paired Forward30 Traces (`inc1c` RECOVERED vs `inc3` FELL)

## Executive Summary
Under identical seed (`70100`), push (`30.0 N·s` forward at `t = 255`), and `PosturalBalanceController.cs` (bit-identical), fixing a genuine local control bug in `CaptureStep.cs` — specifically the **inverted swing-foot roll feedback sign** (`-0.4f * rollTilt` → `+kR * rollTilt`, see `inc1c-to-inc3.diff`) — transformed a **2-step recovery (`inc1c`)** into a **4-step fall (`inc3`)** on `Forward30`.

Per-tick trace comparison proves why: `inc1c` was **not** recovering because its swing foot was well-controlled; it was recovering *by accident* because the inverted roll sign rolled the swing foot to `-19.17°` in mid-air, causing the lateral edge of the sole to strike the floor **8 ticks (`66.7 ms`) early** at `t = 330`. Flattening the foot to `-0.30°` roll (`inc3`) prevented that premature lateral-edge catch, allowing the open-loop XCoM-chasing target to over-stride **`+69.8 mm` further forward** and **`+55.8 mm` further laterally**, amplifying peak touchdown GRF by **`+29.8%` (`1773.4 N` vs `1366.5 N`)**, delaying Step 2 square-up by 6 ticks, and triggering an unrecoverable lateral-sagittal collapse.

## 1. Planned vs Actual Foot Placement, Touchdown Velocity, GRF, CoM/XCoM, and Support Polygon

| Metric (Step 1 Touchdown) | `inc1c` (RECOVERED) | `inc3` (FELL) | Delta (`inc3 - inc1c`) |
|---|---:|---:|---:|
| Outcome | **Recovered (2 steps)** | **Fell (4 steps)** | Regression |
| Touchdown tick (`Phase.Landing`) | `t = 330` | `t = 338` | `+8 ticks (+66.7 ms)` |
| Touchdown foot pitch / roll | `-5.38° / -19.17°` | `-0.39° / -0.30°` | Roll error `-18.87°` (fixed) |
| Planned `PlannedZ` at TD | `0.5770 m` | `0.6372 m` | `+60.2 mm` |
| Actual sole `Lz` at TD | `0.4950 m` | `0.5649 m` | `+69.8 mm` |
| Actual vs planned `Z` error | `-82.0 mm` | `-72.3 mm` | `+9.7 mm` |
| Actual sole `Lx` at TD (init `-0.100 m`) | `-0.2351 m` | `-0.2910 m` | `-55.8 mm` (wider left) |
| Stance-to-swing split `(dX, dZ)` | `(0.335 m, 0.408 m)` | `(0.391 m, 0.478 m)` | `(+56 mm, +70 mm)` |
| Foot velocity at TD `(vx, vz, vy_clr)` | `(-0.360, +1.080, -0.143) m/s` | `(-0.480, +0.480, -0.055) m/s` | `vx +33%` faster left |
| CoM at TD `(x, y, z)` | `(-0.0753, 0.957, 0.2832) m` | `(-0.1067, 0.943, 0.3216) m` | `-31.4 mm X, -14 mm Y, +38.4 mm Z` |
| XCoM at TD `(x, z)` | `(-0.202, 0.448) m` | `(-0.270, 0.509) m` | `-68 mm X, +61 mm Z` |
| Support polygon margin at TD | `-0.0998 m` | `+0.0692 m` | `+169.0 mm` |
| Support polygon margin at TD+1 | `+0.0637 m` | `+0.0734 m` | `+9.7 mm` |
| Vertical GRF at TD `(Lfy, Rfy)` | `(13.0 N, 557.3 N)` | `(20.6 N, 488.6 N)` | — |
| **Peak Step 1 impact GRF (`Lfy`)** | **`1366.5 N`** (`t = 334`) | **`1773.4 N`** (`t = 340`) | **`+406.9 N (+29.8%)`** |
| Peak trunk tilt (entire trial) | `28.45°` (`t = 422`) | `57.27°` (`t = 594`) | `+28.82°` |

## 2. Step-by-Step Causal Divergence Timeline
1. **`t = 255..285` (Push & Trigger):** Bit-identical state up to Step 1 `Unloading` at `t = 285` (`margin = -0.0134 m`, `tilt = 4.30°`, `L = (-0.100, 0.087)`, `R = (0.100, 0.087)`).
2. **`t = 286..329` (Swing Phase):** In `inc1c`, the inverted roll feedback (`-0.4f * rollTilt`) drives the left foot into `-19.17°` roll, lowering its lateral sole edge by ~`17 mm`. In `inc3`, `+kR * rollTilt` keeps the sole level (`-0.30°` roll).
3. **`t = 330` (Divergence Point):**
   - `inc1c`: Lateral sole edge contacts the floor at `L = (-0.235, 0.495)`, immediately triggering `Phase.Landing` and arresting further lateral/forward swing.
   - `inc3`: Level sole still clears the floor by `8.2 mm`, so the leg continues swinging outward and forward for 8 more ticks (`66.7 ms`) while `PlannedZ` keeps chasing the advancing XCoM (`0.577 m → 0.637 m`) and CoM drifts `-31.4 mm` further left (`-0.1067 m`).
4. **`t = 338..345` (Weight Acceptance):** `inc3` lands in a much wider, deeper split stance (`0.391 m × 0.478 m`) with `CoM.y` already `14 mm` lower, producing a `1773.4 N` (`2.41× BW`) vertical GRF spike at `t = 340` (vs `1366.5 N` / `1.86× BW` in `inc1c`).
5. **`t = 359..430` (Step 2 Square-Up):**
   - `inc1c` initiates Step 2 square-up at `t = 359` and plants the right foot cleanly at `R = (0.048, 0.495)` by `t = 430`, capping tilt at `28.45°` and settling to quiet bilateral stance.
   - `inc3` initiates Step 2 later (`t = 365`) from a `-0.291 m` lateral stance base; during Step 2 swing (`t = 390..430`), the right foot crosses past `x = -0.025 m` while trunk tilt climbs past `29.2°`, forcing Steps 3 and 4 and culminating in a fall (`57.27°` tilt).

## 3. Core Engineering Conclusion
This paired trace demonstrates a classic **compensating-defect trap**:
- The inverted swing-foot roll sign in `inc1c` was a real bug (failing `|tdRoll| <= 15°` at `-19.17°`), yet it accidentally masked an underlying **lateral CoM drift + unbounded XCoM-chasing stride length** during single-support swing.
- Fixing swing-foot roll in isolation cannot be evaluated solely by whether `Forward30` recovers unless the stance-hip lateral drift (lack of gravity compensation on `hips[stance]` roll in `inc1c`) and Step 1 target stride/descent timing are diagnosed separately.
