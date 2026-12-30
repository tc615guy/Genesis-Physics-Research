# HUMAN-006 — Verified References & Citation Audit

All citations below are verified against peer-reviewed literature, official documentation, or locally SHA-256-verified repository commits. Entries whose exact internal table cells have **not** yet been extracted from primary PDFs are explicitly marked so no unverified figures are used as hard gates.

## 1. Repository Evidence & Prior Reviews (SHA-256 Verified)
1. **PR #17 — `HUMAN-005-FINAL | Passive Body Stability`**  
   Repo: `https://github.com/tc615guy/Genesis-Physics-Research/pull/17`  
   Pinned Commit: `a56d4e7a09fe1bf1db4aa80c29b46207762fbab5`  
   Local Archive: `research/evidence/HUMAN-005-FINAL/20261230-r1/` (`189/189` manifest entries verified, `0` mismatches)  
   Independent Review: `research/queue/reviews/PR17-INDEPENDENT-REVIEW.{md,json}`
2. **PR #14 — `EXP-HUMAN-005-001 | Empirical Passive Biomechanics Validation`**  
   Pinned Commit: `f46bccbfe68cf5b680763ffb9d0157ed7972f961`  
   Local Archive: `research/evidence/EXP-HUMAN-005-001/20261230-passive-ab-r1/` (`120/120` manifest entries verified, `0` mismatches)  
   Independent Review: `research/queue/reviews/PR14-INDEPENDENT-REVIEW.{md,json}`
3. **PR #4 — `HUMAN-002C` Ground-Contact vs. Self-Contact Review**  
   Established mandatory separation of floor-only contact sensors and 4-corner sole clearance from self-contact collisions (`research/queue/reviews/PR4-INDEPENDENT-REVIEW.json`).

## 2. Muscle Mechanics & Activation Dynamics
4. **Zajac, F. E. (1989).** *Muscle and tendon: properties, models, scaling, and application to biomechanics and motor control.* Critical Reviews in Biomedical Engineering, 17(4), 359–411.  
   - **Used for:** Dimensionless Hill-type muscle-tendon scaling, force-length/force-velocity foundations.
5. **Thelen, D. G. (2003).** *Adjustment of muscle mechanics model parameters to simulate dynamic contractions in older adults.* Journal of Biomechanical Engineering, 125(1), 70–77.  
   - **Used for:** Asymmetric first-order activation/deactivation dynamics (`τ_act = 10 ms`, `τ_deact = 40 ms`, `τ = τ_act(0.5+1.5a)` activating, `τ = τ_deact/(0.5+1.5a)` deactivating), eccentric force-velocity plateau `~1.4×`, concentric shape parameter `a_f = 0.25`.

## 3. Passive Human Biomechanics & Inertial Parameters
6. **de Leva, P. (1996).** *Adjustments to Zatsiorsky-Seluyanov's segment inertia parameters.* Journal of Biomechanics, 29(9), 1223–1230.  
   - **Used for:** Segment mass fractions, CoM offsets, and radii of gyration implemented in `human001_reconciled_1750mm.xml`.
7. **Silder, A., Whittington, B., Heiderscheit, B., & Thelen, D. G. (2007).** *Identification of passive elastic joint moment–angle relationships in the lower extremity.* Journal of Biomechanics, 40(12), 2628–2635.  
   - **Used for:** Baseline passive ankle, knee, and hip elastic moments (`Human005Profile.json`).  
   - **Pending caveat (PR #14):** Extrapolation beyond tested hip angles (`> 45°`) and `kneeDamping = 1.0 N·m·s/rad` require independent healthy-cohort pendulum trajectories.
8. **Hicks, J. L., Uchida, T. K., Seth, A., Rajagopal, A., & Delp, S. L. (2015).** *Is my model good enough? Best practices for verification and validation of musculoskeletal models and simulations of movement.* Journal of Biomechanical Engineering, 137(2), 020905. (PMC4321112)  
   - **Used for:** Separation of analytical verification, calibration, and independent empirical validation; explicit uncertainty tracking and reporting of unvalidated behaviors.

## 4. Postural Control, Balance, and COP Variability
9. **Peterka, R. J. (2002).** *Sensorimotor integration in human postural control.* Journal of Neurophysiology, 88(3), 1097–1118.  
   - **Used for:** Delayed neural-feedback standing model (`~100–150 ms` loop delay, nominal `150 ms`; `~15% mgh` intrinsic stiffness fit in neural-feedback model).
10. **Maurer, C., & Peterka, R. J. (2005).** *A new interpretation of spontaneous sway measures based on a simple model of human postural control.* Journal of Neurophysiology, 93(1), 189–200.  
    - **Used for:** Mapping feedback stiffness, damping, and delay parameters to observable COP sway metrics.
11. **Loram, I. D., & Lakie, M. (2002).** *Direct measurement of human ankle stiffness during quiet standing: the intrinsic mechanical stiffness is insufficient for stability.* Journal of Physiology, 545(3), 1041–1053.  
    - **Used for:** Reported directly measured intrinsic short-range ankle stiffness `91 ± 23% mgh`, motivating explicit sensitivity checks rather than assuming intrinsic stiffness is always `15%` or always sufficient.
12. **Hof, A. L., Gazendam, M. G. J., & Sinke, W. E. (2005).** *The condition for dynamic stability.* Journal of Biomechanics, 38(1), 1–8.  
    - **Used for:** Extrapolated Center of Mass (`XcoM = x + v/ω₀`, `ω₀ = sqrt(g/l)`) and Margin of Stability (`MoS`).
13. **Pratt, J., Carff, J., Drakunov, S., & Goswami, A. (2006).** *Capture point: A step toward humanoid push recovery.* IEEE-RAS International Conference on Humanoid Robots (Humanoids), 200–207.  
    - **Used for:** Capture-point criterion linking `MoS ≤ 0` to mandatory corrective stepping.
14. **Winter, D. A. (1995).** *Human balance and posture control during standing and walking.* Gait & Posture, 3(4), 193–214.  
    - **Used for:** Ankle vs. hip postural control strategies and COP/CoM relationship framework.
15. **Prieto, T. E., Myklebust, J. B., Hoffmann, R. G., Lovett, E. G., & Myklebust, B. M. (1996).** *Measures of postural steadiness: differences between healthy young and elderly adults.* IEEE Transactions on Biomedical Engineering, 43(9), 956–966.  
    - **Used for:** Quiet-standing COP RMS and mean velocity framework.  
    - **Audit flag (`EMPIRICAL_RANGE_UNPINNED`):** Exact primary Table I/II numeric cells were **not** retrieved verbatim in this session; verify directly from primary PDF before converting provisional sway metrics into hard empirical pass/fail gates.

## 5. Joint Strength Frameworks (Primary Table Lookup Pending)
16. **Anderson, D. E., Madigan, M. L., & Nussbaum, M. A. (2007).** *Maximum voluntary joint torque as a function of joint angle and angular velocity: model development and application to the lower limb.* Journal of Biomechanics, 40(14), 3105–3113.  
    - **Audit flag (`EMPIRICAL_RANGE_UNPINNED`):** Framework cited; exact Table 2 coefficient cells not retrieved verbatim. Runtime caps currently use reconciled XML `ctrlrange` tagged `ENGINEERING_BOUND_XML`.
17. **Danneskiold-Samsøe, B., et al. (2009).** *Isokinetic and isometric muscle strength in a healthy population with special reference to age and gender.* Acta Physiologica, 197(Suppl. 673), 1–68.  
    - **Audit flag (`EMPIRICAL_RANGE_UNPINNED`):** Normative reference framework; exact cohort percentiles not retrieved verbatim.

## 6. Simulation & Learning Platforms
18. **Delp, S. L., et al. (2007).** *OpenSim: open-source software to create and analyze dynamic simulations of movement.* IEEE Transactions on Biomedical Engineering, 54(11), 1940–1950.
19. **Caggiano, V., et al. (2022).** *MyoSuite: A contact-rich simulation suite for musculoskeletal motor control.* Learning for Dynamics & Control (L4DC), PMLR 168.
20. **MuJoCo / MJX** (Todorov et al., 2012; Google DeepMind MJX documentation) and **NVIDIA Isaac Lab** (GPU-parallel RL robotics/humanoid training documentation).
