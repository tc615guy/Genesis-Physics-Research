# GENESIS BRAIN Ω — HUMAN-001-RESEARCH.md
**Program:** PROJECT HUMAN-001 (Ragdolls Computational Human Biomechanics)  
**Version:** 0.1.0 | **Date:** 2026-12-28  
**Epistemic Rule:** Zero fabricated citations, measurements, or clinical claims. All retrieved DOIs/PMIDs are listed with their evidence type and limitations.

---

## 1. Verified Literature Foundations Retrieved This Session

| Domain | Citation & Identifier | Evidence Type | Key Finding / Role in HUMAN-001 | Primary Limitation |
|---|---|---|---|---|
| **Segment Inertia & Mass** | de Leva, P. (1996). *J. Biomech.* 29(9):1223–1230. DOI: `10.1016/0021-9290(95)00178-6` | Secondary summary of human gamma-ray scanner cohort | References Zatsiorsky–Seluyanov BSIPs to ISB joint rotation centers | Summary table sums to **99.56%** (`+0.44%` residual vs 100.0%). **Primary PDF Table 4 verification required.** |
| **Joint Coordinate Frames** | Wu, G. et al. (2002) DOI: `10.1016/S0021-9290(01)00222-6`; (2005) DOI: `10.1016/j.jbiomech.2004.05.042` | ISB International Consensus Standard | Right-handed standardized JCS for ankle, hip, spine, shoulder, elbow, wrist, hand | Defines kinematics/axes; does **not** supply passive torque-angle curves. |
| **Internal Organ Masses** | ICRP Publication 89 (2002), Table 2.8. PMID: `14506981` | Adult male reference radiological compilation | Brain 1,450 g; Heart 330 g; Lungs 1,000 g; Liver 1,800 g; Kidneys 310 g; Spleen 180 g (**5.07 kg total**) | Parenchymal masses exclude major chamber/vessel blood and CSF; must subtract from parent rigid segment shells. |
| **Skin & Soft-Tissue Indentation** | Pailler-Mattei et al. (2008) DOI: `10.1016/j.medengphy.2007.06.011`; Boyer et al. (2007) DOI: `10.1109/IEMBS.2007.4353360`; Li & Lu (2024) DOI: `10.1016/j.jmbbm.2024.106574` | In vivo human indentation / hyperelastic inverse fitting | Apparent linear Young's modulus spans **5 kPa to 100 kPa**; layered Ogden/Mooney-Rivlin needed for large strains | Site-, age-, hydration-, and depth-dependent. Separated dermis/fat/muscle constants are **unresolved**. |
| **Brain Tissue Mechanics** | Budday et al. (2015). *JMBBM*. DOI: `10.1016/j.jmbbm.2015.02.024` | Ex vivo coronal slice indentation | White matter avg **1.89 kPa**, gray matter avg **1.39 kPa** | Post-mortem tissue lacks living perfusion/ICP; axonal anisotropy omitted by isotropic scalars. |
| **Compact Bone Mechanics** | Reilly & Burstein (1975). *J. Biomech.* DOI: `10.1016/0021-9290(75)90075-5` | Mechanical testing (bovine & human compact bone) | Establishes transverse isotropy (5 independent constants) & failure bounds | Full numerical table not retrieved this session — exact values left `TBD_from_full_text`. |
| **Musculotendon Dynamics** | Zajac (1989) PMID: `2676342`; Thelen (2003) DOI: `10.1115/1.1531112` | Foundational review & parameter scaling | Generic Hill-type muscle-tendon activation abstraction | Needs specific per-muscle physiological cross-sectional areas and reflex latencies. |
| **Dynamic Balance / Push** | Hof, Gazendam & Sinke (2005). *J. Biomech.* 38(1):1–8. DOI: `10.1016/j.jbiomech.2004.03.025` | Analytical biomechanics | Extrapolated Center of Mass: `XCoM = x_CoM + v_CoM / sqrt(g/l)` | Linearized inverted pendulum; omits hip/arm angular momentum and stepping recovery. |
| **Thorax Impact & Rib Cage** | Nahum et al. (1971) DOI: `10.1097/00005373-197110000-00009`; Kroell et al. (1971) `SAE 710851` DOI: `10.4271/710851`; (1974) `SAE 741187` DOI: `10.4271/741187` | Unembalmed PMHS cadaver blunt impacts (4.3 & 6.7 m/s, 152 mm flat disc) | Standard force-deflection corridors with inertial spike, structural stiffness, unloading hysteresis | **Contradiction / Gap (Kent et al.):** PMHS lacks living intercostal muscle tone & physiological turgor. |
| **Soft-Tissue Rate Criterion** | Viano & Lau (1988). *J. Biomech.* 21(5):387–399. DOI: `10.1016/0021-9290(88)90145-5` | Soft-tissue trauma biomechanics | Viscous Criterion: `VC(t) = v(t) * (delta_x(t) / D_0)` | Illustrative engineering severity index only; **not** a clinical injury diagnostic here. |
| **Bioheat & Thermoregulation** | Pennes (1948) DOI: `10.1152/jappl.1948.1.2.93`; Wissler (1998) DOI: `10.1152/jappl.1998.85.1.35`; Stolwijk (1971) `NASA CR-1855`; IT'IS v5.0 DOI: `10.13099/VIP21000-05-0` | Classical bioheat PDE, multi-node thermoregulation, tissue database | `rho*c*(dT/dt) = div(k*grad T) + q_m + omega_b*c_b*(T_a - T)`. Soft tissue `rho`: 1000–1060 kg/m³, `k`: 0.40–0.55 W/(m·K); fat `rho`: ~920, `k`: ~0.20; bone `rho`: ~1900+ | Pennes lumps perfusion isotropically and neglects discrete counter-current vessels (Wissler 1998 caveat). |
| **Compliant Real-Time Constraints** | Macklin, Müller & Chentanez (2016). *MIG '16*. DOI: `10.1145/2994258.2994272` | Computer physics paper | Extended Position-Based Dynamics (XPBD): timestep- and iteration-independent compliance | Requires careful compliance calibration to match SI Pa/N·m units and CCD for high-speed impacts. |

---

## 2. Explicit Distinction: Data Provenance Classes
- **Living human in vivo:** `Pailler-Mattei 2008`, `Boyer 2007`, `Hof 2005` (analytical over human standing).
- **Human cadaver (PMHS):** `Kroell 1971/1974`, `Nahum 1971`, `Budday 2015` (ex vivo coronal slices).
- **Human reference standard:** `ICRP 89`, `de Leva 1996` (secondary summary retrieved; primary PDF needed).
- **Mixed human/mammalian compilation:** `IT'IS v5.0`, `Reilly & Burstein 1975` (human + bovine bone).
- **Computational / mathematical model:** `Zajac 1989`, `Thelen 2003`, `Pennes 1948`, `Stolwijk 1971`, `XPBD 2016`.
- **Not retrieved / unknown (DO NOT INVENT):** Joint passive stiffness/damping curves for all 9 major joints, organ ligament tether stiffnesses, separated dermis/fat/muscle Ogden parameters, and human reflex delay constants.

---

## 3. Recommended Hybrid Architecture (Unity WebGL + RunPod + Replicate)

| Evaluated Method | Runtime Latency (WebGL) | Memory | Stability | Recommended Role |
|---|---|---|---|---|
| **Articulated Rigid-Body + Constraint Joints (Featherstone / PhysX ArticulationBody)** | Very Low | Very Low | High (with substeps) | **YES — Unity WebGL core skeleton** |
| **XPBD Compliant Constraints (Macklin 2016)** | Low | Low | High (unconditionally stable positional step) | **YES — Unity soft-tissue proxy & joint/organ tethers** |
| **Volumetric FEM (NVIDIA Warp)** | Too High for WebGL | High | High | **YES — Offline RunPod ground-truth soft-tissue calibration** |
| **Material Point Method (MPM)** | Too High | Very High | Good for fracture/rupture | **DEFER — Phase 2 extreme trauma/tearing only** |
| **Mass-Spring** | Very Low | Low | Poor (stiff explosions; proven in `CE-001`) | **NO — Replace with XPBD** |
| **Lookup Tables / Interpolation / Reduced-Order (RBF / PCA Modes)** | Very Low (<0.1 ms) | Low (<5 MB) | High (bounded clamping) | **YES — First Unity surrogate from RunPod sweeps** |
| **Neural Surrogate (MLP/PINN)** | Low–Moderate (ONNX/Sentis WebGL overhead) | Moderate | Unpredictable OOD | **PHASE 2 ONLY — Only after LUT/ROM baseline & OOD guards** |
| **Compartment ODE Bioheat (Stolwijk/Pennes, Implicit Backward Euler)** | Negligible (1–10 Hz) | Negligible | Unconditionally stable | **YES — Unity multirate physiology loop** |

### Multirate Scheduling Design
- **240 Hz+ substeps (or Unity PhysX ArticulationBody + CCD):** Skeletal motion, contacts, swept impact tests (prevents `CE-004` 10 m/s tunneling).
- **60 Hz:** Surface soft-tissue deformation proxy (XPBD / surrogate displacement field), Live Anatomy organ proxy relative motion, visual skinning sync.
- **1–10 Hz:** Implicit Backward Euler thermal/perfusion compartment model + respiratory/circulation/O2/fatigue ODE updates.

---

## 4. Surrogate-Model Pipeline & Physical Verification Gates
1. Generate labeled `(anatomical_site, force_N, rate_m_s, angle_rad) -> (peak_disp_m, hysteresis_J, displacement_mode_coeffs)` grids on RunPod via Warp FEM.
2. Fit **Stage 1: Clamped LUT / PCA Reduced-Order Model** first (predictable memory, guaranteed monotonicity when verified, trivial C# execution in Unity WebGL with zero WASM neural runtime bloat).
3. Only evaluate **Stage 2: Physics-Informed Neural Surrogate** if Stage 1 exceeds 1.0 mm RMSE or 5 MB footprint.
4. **Mandatory Surrogate Tests (visual plausibility is NOT accepted):**
   - Passivity / non-negative dissipation (`W_unloading <= W_loading`).
   - Exact zero-response at zero input (`f(0) = 0`).
   - Monotonicity check on indentation loading.
   - Out-of-distribution (OOD) clamping & safe fallback flag whenever query exceeds RunPod training envelope.
   - Memory & frame-time budget inside real Unity WebGL build (`< 1.0 ms` per frame for deformation update).
