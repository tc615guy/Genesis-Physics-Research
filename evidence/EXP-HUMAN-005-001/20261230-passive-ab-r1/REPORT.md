# EXP-HUMAN-005-001 · Unity passive A/B

Open http://127.0.0.1:8089/ on the Unity workstation. **A · Original** and **B · Calibrated** both open the same workshop with the same controls, starting pose, room, props and exterior. **Repeat lift** sends the same fixed-step mouse-equivalent gesture in each body. Direct mouse and touch grabs use the existing workshop interaction. Switching bodies resets the workshop. The isolated scene is `Assets/HUMAN-005/Comparison.unity`. The playable passive build continues to be served separately on port 8088.

## Inputs and calibration

The experiment used 26 verified Git blobs from `f166d44b478fa0ba95c7b82138fa4ad7a8fbf81f`. This includes the queue, request, original script and result, unchanged protocol, frozen and reconciled anatomy files, and pinned Stanford NMBL archive. All 1,072 CSV data rows matched the four source angle columns exactly. Torque rounding in the CSV was at most 0.000005 N·m relative to the MATLAB archive. The original T1–T7 suite was rerun in place of its output path using the exported logic. The rerun JSON was semantically identical to the published result. [Experiment request](https://github.com/tc615guy/Genesis-Physics-Research/blob/f166d44b478fa0ba95c7b82138fa4ad7a8fbf81f/research/queue/requests/EXP-HUMAN-005-001.json) · [Pinned source data](https://github.com/stanfordnmbl/PassiveMuscleForceCalibration/tree/5244f7d32abb2399d065a741479bbe4323586b45)

B uses the gradient of one shared eight-term exponential energy per leg. This gives coupled terms a single stored energy across the hip, knee and ankle. The fit uses only the original calibration postures and scores the unchanged held-out postures. At a term's largest measured stretch, the energy continues along its tangent so the corresponding tension stays bounded outside the measured range. This continuation is an engineering choice. The sagittal angle uses the twist between the Unity anchors. The Jacobian of that angle turns the moment into equal and opposite torques on the two connected bodies, preserving the pair's work relationship even when the joint is swung away from its neutral plane. No additional frontal or transverse stiffness coefficients are assigned. The cohort-mean data cannot establish individual variability. [Silder et al. methods and appendix](https://uwnmbl.engr.wisc.edu/pubs/jb07_silder.pdf)

The original export assigns several values to de Leva's Table 4 that differ from the paper. The candidate uses the published male rows, including the cervicale endpoints for head and upper trunk and the ankle joint center for shank. Each measured radius is scaled by the existing proxy segment length. The foot's longitudinal axis is fore-aft. The candidate retains the 75 kg mass distribution, collider shapes, joint pivot positions and proxy centers of mass. Results are reported against both the original exported numbers and the verified table, with the same 5 percentage-point tolerance for each. The two references give different outcomes. [de Leva, Table 4](https://ebm.ufabc.edu.br/wp-content/uploads/2013/12/Leva-1996.pdf#page=6)

The protocol's original range is retained. B adds the published relaxed-task knee coefficient of 1.0 N·m·s/rad as a Unity sensitivity case. The coefficient came from the LOPES perturbation study. The test also runs B with that term disabled. Ankle, elbow, wrist and other damping coefficients without suitable source measurements were left unspecified. The original workshop's engine angular damping still applies in both gameplay variants. [Koopman et al., §IV-B](https://ris.utwente.nl/ws/portalfiles/portal/6910054/Koopman%20Estimation%20of%20Human%20Hip%20and%20Knee%20Multi-Joint%20Dynamics%20Using%20the%20LOPES%20Gait%20Trainer%202016.pdf#page=10) · [Stillman and McMeeken, healthy pendulum study](https://pubmed.ncbi.nlm.nih.gov/7848075/)

## Unity Editor measurements

| Check | A · Original | B · Calibrated | Registered comparison |
| --- | ---: | ---: | --- |
| T1 maximum mass-fraction error | 0.000001 percentage points | 0.000001 percentage points | Pass, within 2 points |
| T1 maximum radius error against the verified table | 30.963 percentage points of segment length | 0.000003 percentage points | B passes the 5-point gate against the paper |
| T1 maximum radius error against the exported table | 36.052 percentage points of segment length | 29.800 percentage points | Both fail this unchanged legacy comparison |
| T2 held-out sagittal hip RMSE | 14.802 N·m | 0.575 N·m | B passes 6.0 N·m |
| T2 held-out sagittal knee RMSE | 5.633 N·m | 1.302 N·m | B passes 3.4 N·m |
| T2 held-out sagittal ankle RMSE | 5.898 N·m | 0.476 N·m | B passes 1.8 N·m |
| T5 configured ROM checks, both sides | 6 of 18 pass | 18 of 18 pass | 10° tolerance |

T1 verifies that Unity stored the intended tensors on the established proxy geometry. T5 checks the configured drive limits in anatomical coordinates. Dynamic end-range contact and combined-axis shoulder motion remain unvalidated. Three isolated signed-axis torque probes each rotated approximately +2.48° in the intended clinical direction. The short full-body hip probe remained inconclusive. The pendulum tests are fixed-base fixtures. The workshop body stays free.

T3 passed all four 2° native knee and elbow period checks at 480 Hz. The largest relative period error was 0.074% against the 0.5% gate. T4 with the published knee damping gave an estimated ζ of 0.200 and three positive peaks above 2°. The original target is 0.08–0.15 and five to eight peaks. Without that added term B exhibited eight peaks with near-zero estimated decay across its first two peaks. Some peaks interacted with the knee flexion stop. The primary study's coefficient cannot substitute for a measured cohort trajectory in the fixture, and raw cohort trajectories remain unavailable.

T6 failed the native energy gates. Maximum relative undamped drift was about 0.77% at 480 Hz, above 0.01%, and the damped knee at 120 Hz showed a maximum 0.277 J one-step increase, above 1e-9 J. This energy includes native link velocity, inertia, gravity and the elastic potential. The separate applied-torque hard-stop test is excluded from the conservation verdict because its input does work. The T7 native sensitivity check differed by 0.000568 rad between 120 and 480 Hz at four seconds, within the original 0.001 rad numerical threshold. The original T7 RK4 check was also reproduced separately.

Earlier native runs are retained. The first all-axis mapping API probe failed. A later fixture exhibited substantial base drift. The final configuration sets and checks the fixture's fixed base after articulation creation, and measured zero base translation. The invalid fixture traces do not contribute to the reported gates. [Final Editor fixture traces](Runs/unity-editor-r6/fixtures.json) · [Original suite rerun](Runs/calibration-r2/original-suite-rerun.json) · [Conservative fit and held-out scores](Runs/calibration-r2/fit.json)

## Hardware Chrome and WebGL measurements

Chrome 159.0.8154.113 ran on ANGLE Direct3D11 with the AMD Radeon 860M. The matched 120 Hz lift recorded 85 corresponding pose samples. Both bodies received identical pointer coordinates at each sampled tick. Both visibly picked up by the left wrist. B's free foot took a different path and contacted the props differently. The peak A/B differences were 0.323 m in pelvis position, 0.206 m in right foot position and 52.4° in right-knee angle. These describe the sandbox response to this sequence. Switching from B back to A returned identical runtime mass, inertia and limit values.

| Measured during the comparison | A · Original | B · Calibrated |
| --- | ---: | ---: |
| Drawn frames observed | 172 | 173 |
| Median / p95 frame interval | 16.7 / 16.9 ms | 16.7 / 17.2 ms |
| Median WebGL draw commands | 11 | 11 |
| Unity allocated / reserved memory | 26,973,870 / 74,317,824 bytes | 27,039,406 / 74,317,824 bytes |
| Median pointer-down to selection label callback | 0.7 ms | 0.9 ms |
| Direct wrist pickups and releases | 3 of 3 | 3 of 3 |

Frame intervals are browser requestAnimationFrame samples with draws. Selection timing measures the browser label update before presentation. Hardware input-to-photon latency, GPU VRAM and a physical phone remain unmeasured. The final Chrome run captured zero browser errors.

WebGL reproduced the Editor's T1, T2, T3, T4 and T5 gate outcomes. The 120 Hz native damped energy increase was 0.277 J on both platforms. The 480 Hz damped increases were 0.0000130 J in the Editor and 0.00000710 J on WebGL, both above 1e-9 J. T7's native 120-to-480 Hz comparison returned 0.000568 rad on both platforms. These results support keeping B an experimental variant. [A lift](Runs/chrome-r3/A-fixture-gesture.png) · [B lift](Runs/chrome-r3/B-fixture-gesture.png) · [Browser measurements](browser-final.json) · [Editor and WebGL checks](validation-final.json)

## Reproduction

Run `python -B Tools/HUMAN-005/import_inputs.py <Genesis-checkout>` for a new workspace, then `python -B Tools/HUMAN-005/prepare_model.py <fresh-output-directory>`. The Python fit requires NumPy and SciPy. The engine runs used Unity 6000.7.1f1, Windows x64, the 120 Hz workshop timestep and native local-physics fixtures with 24 position and 12 velocity solver iterations. The independent pendulum trials also use 480 Hz. Run `Human005Build.EditorFixtures` in Unity batch mode with `H5_RESULT` set to a new JSON path. Run `Human005Build.Web` with the WebGL target to write `Builds/HUMAN005`. Serve it over loopback and pass its URL and a fresh output directory to `Tools/HUMAN-005/browser.cjs` with Playwright and Chrome installed. The input manifest, build hashes and evidence hashes accompany the results. No cloud jobs or paid assets were used.
