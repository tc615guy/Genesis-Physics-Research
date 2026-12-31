#!/usr/bin/env python3
"""Independent adversarial verification of HUMAN-007 Forward30 / ForwardLeft30 / Forward65 evidence."""

import csv
import hashlib
import json
import math
import os
from collections import defaultdict

BASE_DIR = "public/assets/aistudio"
OUT_JSON = "research/HUMAN-007/HUMAN-007-FORWARD30-ADVERSARIAL-RESULTS.json"

M_KG = 75.0
G = 9.80665
BW = M_KG * G
DT = 1.0 / 120.0
FOOT_HALF_W = 0.05
FOOT_TOE = 0.18
FOOT_HEEL = -0.07

EXPECTED_FILES = [
    "forward30-inc1c-recovered-trace.csv",
    "forward30-inc1c-recovered-joints.csv",
    "forward30-inc1c-recovered-summary.json",
    "forward30-inc3-fell-trace.csv",
    "forward30-inc3-fell-joints.csv",
    "forward30-inc3-fell-summary.json",
    "inc1c-to-inc3.diff",
    "ANALYSIS.md",
    "GENESIS_REVIEW_REQUEST.md",
    "REPRODUCE.md",
    "SHA256SUMS",
    "directional-pipeline-baseline.csv",
    "DIRECTIONAL_DIVERGENCE_ANALYSIS.md",
]


def load_csv(filename):
    path = os.path.join(BASE_DIR, filename)
    with open(path, newline="") as f:
        return list(csv.DictReader(f))


def fval(row, key, default=None):
    v = row.get(key)
    if v is None or v == "":
        return default
    try:
        return float(v)
    except ValueError:
        return default


def ival(row, key, default=None):
    v = row.get(key)
    if v is None or v == "":
        return default
    try:
        return int(float(v))
    except ValueError:
        return default


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def check_integrity():
    present = sorted(os.listdir(BASE_DIR))
    files = []
    for fn in present:
        p = os.path.join(BASE_DIR, fn)
        digest = sha256_file(p)
        stem = os.path.splitext(fn)[0]
        prefix = stem.split("_")[-1] if "_" in stem else ""
        files.append({
            "filename": fn,
            "bytes": os.path.getsize(p),
            "sha256": digest,
            "filename_hash_prefix_match": bool(prefix) and digest.startswith(prefix),
        })
    missing_documented = []
    for ef in EXPECTED_FILES:
        stem, ext = os.path.splitext(ef)
        found = any(fn == ef or (fn.startswith(stem + "_") and fn.endswith(ext)) for fn in present)
        if not found:
            missing_documented.append(ef)
    return {
        "present_count": len(files),
        "expected_documented_count": len(EXPECTED_FILES),
        "missing_documented_files": missing_documented,
        "all_filename_prefixes_match_sha256": all(x["filename_hash_prefix_match"] for x in files),
        "sha256sums_verified": False,
        "files": files,
    }


def index_by_tick(rows):
    return {ival(r, "tick"): r for r in rows}


def check_inc1c_vs_inc3():
    t1_rows = load_csv("forward30-inc1c-recovered-trace_abf9bb90.csv")
    t3_rows = load_csv("forward30-inc3-fell-trace_06eee369.csv")
    j1_rows = load_csv("forward30-inc1c-recovered-joints_13bbeff4.csv")
    j3_rows = load_csv("forward30-inc3-fell-joints_f4626385.csv")
    with open(os.path.join(BASE_DIR, "forward30-inc1c-recovered-summary_1eda1f6b.json")) as f:
        s1 = json.load(f)
    with open(os.path.join(BASE_DIR, "forward30-inc3-fell-summary_0282bfd6.json")) as f:
        s3 = json.load(f)

    t1, t3 = index_by_tick(t1_rows), index_by_tick(t3_rows)
    j1, j3 = index_by_tick(j1_rows), index_by_tick(j3_rows)

    # First numeric divergence in trace & joints
    trace_cols = [c for c in t1_rows[0].keys() if c not in ("trial", "tick", "phase", "swing")]
    first_trace_diff = None
    for tk in sorted(set(t1) & set(t3)):
        diffs = {}
        for c in trace_cols:
            v1, v3 = fval(t1[tk], c), fval(t3[tk], c)
            if v1 is not None and v3 is not None and abs(v1 - v3) > 1e-6:
                diffs[c] = round(v3 - v1, 6)
        if diffs:
            first_trace_diff = {"tick": tk, "diffs": diffs}
            break

    joint_cols = [c for c in j1_rows[0].keys() if c not in ("trial", "tick", "phase", "swLeg", "stepN")]
    first_joint_diff = None
    for tk in sorted(set(j1) & set(j3)):
        diffs = {}
        for c in joint_cols:
            v1, v3 = fval(j1[tk], c), fval(j3[tk], c)
            if v1 is not None and v3 is not None and abs(v1 - v3) > 1e-6:
                diffs[c] = round(v3 - v1, 6)
        if diffs:
            first_joint_diff = {"tick": tk, "diffs": diffs}
            break

    # Swing/Landing/Unloading tick counts
    def phase_ticks(tmap, start=255, end=400):
        out = defaultdict(list)
        for tk in range(start, end + 1):
            if tk in tmap:
                out[tmap[tk]["phase"]].append(tk)
        return {k: {"first": min(v), "last": max(v), "count": len(v)} for k, v in out.items()}

    def first_step_phases(tmap):
        seq = []
        last_ph = None
        for tk in range(255, 460):
            if tk not in tmap:
                continue
            ph = tmap[tk]["phase"]
            if ph != last_ph:
                seq.append((tk, ph, tmap[tk]["swing"]))
                last_ph = ph
            if len(seq) >= 10:
                break
        return seq

    # Pre-t=330 coupling comparison (H3)
    h3_samples = []
    for tk in [280, 282, 285, 290, 291, 295, 300, 310, 315, 320, 322, 323, 324, 325, 329, 330]:
        r1, r3 = t1[tk], t3[tk]
        jr1, jr3 = j1.get(tk), j3.get(tk)
        entry = {
            "tick": tk,
            "dComX_mm": round((fval(r3, "comX") - fval(r1, "comX")) * 1000.0, 3),
            "dComZ_mm": round((fval(r3, "comZ") - fval(r1, "comZ")) * 1000.0, 3),
            "dComY_mm": round((fval(r3, "comY") - fval(r1, "comY")) * 1000.0, 3),
            "dTilt_deg": round(fval(r3, "tilt") - fval(r1, "tilt"), 4),
            "dRfy_N": round(fval(r3, "Rfy") - fval(r1, "Rfy"), 2),
            "inc1c_win_J": round(fval(r1, "win"), 4),
            "inc3_win_J": round(fval(r3, "win"), 4),
        }
        if jr1 and jr3:
            entry["inc1c_swFootRoll_deg"] = round(fval(jr1, "swFootRoll"), 3)
            entry["inc3_swFootRoll_deg"] = round(fval(jr3, "swFootRoll"), 3)
            entry["inc1c_swAnkR_rad"] = round(fval(jr1, "swAnkR"), 4)
            entry["inc3_swAnkR_rad"] = round(fval(jr3, "swAnkR"), 4)
            entry["inc1c_swAnkFD"] = round(fval(jr1, "swAnkFD"), 3)
            entry["inc3_swAnkFD"] = round(fval(jr3, "swAnkFD"), 3)
            entry["inc1c_pelPitch"] = round(fval(jr1, "pelPitch"), 3)
            entry["inc3_pelPitch"] = round(fval(jr3, "pelPitch"), 3)
        h3_samples.append(entry)

    # Detailed inc1c roll snap window t=320..335 and t=287..295
    inc1c_roll_snap = []
    for tk in list(range(287, 295)) + list(range(320, 336)):
        jr1 = j1[tk]
        tr1 = t1[tk]
        inc1c_roll_snap.append({
            "tick": tk,
            "phase": tr1["phase"],
            "swFootRoll_deg": round(fval(jr1, "swFootRoll"), 3),
            "swFootPitch_deg": round(fval(jr1, "swFootPitch"), 3),
            "swAnkR_rad": round(fval(jr1, "swAnkR"), 4),
            "swAnkPD": round(fval(jr1, "swAnkPD"), 3),
            "swAnkFD": round(fval(jr1, "swAnkFD"), 3),
            "swAnkNm": round(fval(jr1, "swAnkNm"), 3),
            "swKneeR_rad": round(fval(jr1, "swKneeR"), 4),
            "swC0_mm": round(fval(jr1, "swC0") * 1000.0, 2),
            "swC1_mm": round(fval(jr1, "swC1") * 1000.0, 2),
            "swC2_mm": round(fval(jr1, "swC2") * 1000.0, 2),
            "swC3_mm": round(fval(jr1, "swC3") * 1000.0, 2),
            "swMinClr_mm": round(fval(jr1, "swMinClr") * 1000.0, 2),
            "Lfy_N": round(fval(tr1, "Lfy"), 2),
            "Rfy_N": round(fval(tr1, "Rfy"), 2),
            "margin_m": round(fval(tr1, "margin"), 4),
            "win_J": round(fval(tr1, "win"), 4),
            "sWin_J": round(fval(tr1, "signedWin"), 4),
            "pen_mm": round(fval(tr1, "pen") * 1000.0, 3),
        })

    # H2: Inverted-pendulum lateral acceleration check during single support (t=295..329)
    def lateral_ip_check(tmap, start=295, end=329):
        com_xs = [fval(tmap[tk], "comX") for tk in range(start - 2, end + 3)]
        com_ys = [fval(tmap[tk], "comY") for tk in range(start - 2, end + 3)]
        rows_out = []
        ratios = []
        ax_obs_list = []
        ax_ip_list = []
        for i, tk in enumerate(range(start, end + 1)):
            idx = i + 2
            ax_obs = (com_xs[idx + 1] - 2 * com_xs[idx] + com_xs[idx - 1]) / (DT * DT)
            st_x = fval(tmap[tk], "Rx")  # Right is stance during Step 1
            h_eff = max(0.5, com_ys[idx])
            ax_ip = G * (com_xs[idx] - st_x) / h_eff
            ax_obs_list.append(ax_obs)
            ax_ip_list.append(ax_ip)
            if abs(ax_ip) > 0.1:
                ratios.append(ax_obs / ax_ip)
            if tk in (295, 305, 315, 320, 325, 329):
                rows_out.append({
                    "tick": tk,
                    "comX_m": round(com_xs[idx], 4),
                    "stRx_m": round(st_x, 4),
                    "ax_obs_mps2": round(ax_obs, 3),
                    "ax_uncontrolled_ip_mps2": round(ax_ip, 3),
                    "ratio_obs_to_ip": round(ax_obs / ax_ip, 3) if abs(ax_ip) > 1e-4 else None,
                    "implied_counter_frac": round(1.0 - ax_obs / ax_ip, 3) if abs(ax_ip) > 1e-4 else None,
                })
        mean_obs = sum(ax_obs_list) / len(ax_obs_list)
        mean_ip = sum(ax_ip_list) / len(ax_ip_list)
        # Note: compute stance-hip lateral torque required to zero acceleration: tau = m * h_eff * |ax_ip|
        return {
            "window": f"{start}..{end}",
            "comX_start_m": round(fval(tmap[start], "comX"), 4),
            "comX_end_m": round(fval(tmap[end], "comX"), 4),
            "dComX_mm": round((fval(tmap[end], "comX") - fval(tmap[start], "comX")) * 1000.0, 2),
            "mean_ax_obs_mps2": round(mean_obs, 3),
            "mean_ax_uncontrolled_ip_mps2": round(mean_ip, 3),
            "mean_ratio_obs_to_ip": round(mean_obs / mean_ip, 3) if abs(mean_ip) > 1e-6 else None,
            "mean_implied_gravity_moment_Nm": round(M_KG * 0.95 * abs(mean_ip), 1),
            "samples": rows_out,
        }

    # Vertical velocity & clearance descent rate just prior to TD
    def td_approach(tmap, jmap, td_tick):
        out = []
        for tk in range(td_tick - 4, td_tick + 6):
            if tk not in tmap or tk not in jmap:
                continue
            tr, jr = tmap[tk], jmap[tk]
            clr = fval(jr, "swMinClr")
            prev_clr = fval(jmap[tk - 1], "swMinClr") if (tk - 1) in jmap else clr
            out.append({
                "tick": tk,
                "phase": tr["phase"],
                "comY_m": round(fval(tr, "comY"), 4),
                "vy_mps": round(fval(jr, "vy"), 3),
                "swMinClr_mm": round(clr * 1000.0, 2),
                "dClr_dt_mps": round((clr - prev_clr) / DT, 3),
                "swFootRoll_deg": round(fval(jr, "swFootRoll"), 2),
                "swFootPitch_deg": round(fval(jr, "swFootPitch"), 2),
                "Lfy_N": round(fval(tr, "Lfy"), 1),
                "Rfy_N": round(fval(tr, "Rfy"), 1),
                "sumFy_N": round(fval(tr, "Lfy") + fval(tr, "Rfy"), 1),
                "margin_m": round(fval(tr, "margin"), 4),
                "pen_mm": round(fval(tr, "pen") * 1000.0, 3),
                "win_J": round(fval(tr, "win"), 4),
            })
        return out

    # Peak window & fall timeline in inc3
    t3_peak_win = max(t3_rows, key=lambda r: fval(r, "win"))
    t1_peak_win = max(t1_rows, key=lambda r: fval(r, "win"))
    t3_peak_pos_win = max(t3_rows, key=lambda r: fval(r, "signedWin"))
    t1_peak_pos_win = max(t1_rows, key=lambda r: fval(r, "signedWin"))
    t3_peak_Lfy = max([r for r in t3_rows if 330 <= ival(r, "tick") <= 360], key=lambda r: fval(r, "Lfy"))
    t1_peak_Lfy = max([r for r in t1_rows if 325 <= ival(r, "tick") <= 355], key=lambda r: fval(r, "Lfy"))

    # Vertical impulse check on inc1c t=255..350 and inc3 t=255..350
    def vert_impulse(tmap, start, end):
        imp_net = sum((fval(tmap[tk], "Lfy") + fval(tmap[tk], "Rfy") - BW) * DT for tk in range(start, end + 1))
        vy0 = (fval(tmap[start + 1], "comY") - fval(tmap[start - 1], "comY")) / (2 * DT)
        vy1 = (fval(tmap[end + 1], "comY") - fval(tmap[end - 1], "comY")) / (2 * DT)
        dp_obs = M_KG * (vy1 - vy0)
        return {
            "window": f"{start}..{end}",
            "net_grf_impulse_Ns": round(imp_net, 3),
            "m_delta_vy_Ns": round(dp_obs, 3),
            "residual_Ns": round(imp_net - dp_obs, 3),
            "vy0_mps": round(vy0, 3),
            "vy1_mps": round(vy1, 3),
        }

    # Verify inc1c step1 contact dropouts during Landing/Accepted
    def find_grf_dropouts(tmap, td_tick, end_offset=20):
        drops = []
        for tk in range(td_tick, td_tick + end_offset + 1):
            if tk not in tmap:
                continue
            r = tmap[tk]
            if fval(r, "Lfy") == 0.0:
                drops.append({"tick": tk, "phase": r["phase"], "Lfy": fval(r, "Lfy"), "Rfy": fval(r, "Rfy"), "margin": fval(r, "margin")})
        return drops

    # Verify inc3 t=338..595 key milestones (peak win ticks > 10 J)
    t3_high_win = [
        {"tick": ival(r, "tick"), "phase": r["phase"], "win": round(fval(r, "win"), 2), "sWin": round(fval(r, "signedWin"), 2),
         "tilt": round(fval(r, "tilt"), 2), "comY": round(fval(r, "comY"), 3), "pen_mm": round(fval(r, "pen") * 1000.0, 2)}
        for r in t3_rows if fval(r, "win") >= 10.0
    ]
    t1_high_win = [
        {"tick": ival(r, "tick"), "phase": r["phase"], "win": round(fval(r, "win"), 2), "sWin": round(fval(r, "signedWin"), 2),
         "tilt": round(fval(r, "tilt"), 2), "comY": round(fval(r, "comY"), 3), "pen_mm": round(fval(r, "pen") * 1000.0, 2)}
        for r in t1_rows if fval(r, "win") >= 5.0
    ]

    # Check step1 landing margin jump in inc1c
    inc1c_margin_td = {
        tk: {"phase": t1[tk]["phase"], "margin": fval(t1[tk], "margin"), "Lfy": fval(t1[tk], "Lfy"), "Rfy": fval(t1[tk], "Rfy"),
             "Lx": fval(t1[tk], "Lx"), "Lz": fval(t1[tk], "Lz"), "xcomX": fval(t1[tk], "xcomX"), "xcomZ": fval(t1[tk], "xcomZ")}
        for tk in range(329, 336)
    }

    return {
        "first_trace_diff": first_trace_diff,
        "first_joint_diff": first_joint_diff,
        "inc1c_phase_seq": first_step_phases(t1),
        "inc3_phase_seq": first_step_phases(t3),
        "inc1c_summary_check": {
            "step1SwingTicks": s1["step1SwingTicks"],
            "tdTick_Landing": 330,
            "swing_ticks_from_Unloading_to_Landing": 330 - 280,
            "tdRollDeg": s1["tdRollDeg"],
            "tdPitchDeg": s1["tdPitchDeg"],
            "landingMarginM": s1["landingMarginM"],
            "landingMarginNextTickM": s1["landingMarginNextTickM"],
            "peakWindowJ_summary": s1["peakWindowJ"],
            "peakWindow_tick_from_trace": ival(t1_peak_win, "tick"),
            "peakWindow_signed_from_trace": fval(t1_peak_win, "signedWin"),
            "peakPositiveWindow_from_trace": {"tick": ival(t1_peak_pos_win, "tick"), "sWin": fval(t1_peak_pos_win, "signedWin")},
            "peakStep1Lfy_N": fval(t1_peak_Lfy, "Lfy"),
            "peakStep1Lfy_tick": ival(t1_peak_Lfy, "tick"),
        },
        "inc3_summary_check": {
            "step1SwingTicks": s3["step1SwingTicks"],
            "tdTick_Landing": 338,
            "swing_ticks_from_Unloading_to_Landing": 338 - 280,
            "tdRollDeg": s3["tdRollDeg"],
            "tdPitchDeg": s3["tdPitchDeg"],
            "landingMarginM": s3["landingMarginM"],
            "landingMarginNextTickM": s3["landingMarginNextTickM"],
            "peakWindowJ_summary": s3["peakWindowJ"],
            "peakWindow_tick_from_trace": ival(t3_peak_win, "tick"),
            "peakWindow_signed_from_trace": fval(t3_peak_win, "signedWin"),
            "fallTick": s3["fallTick"],
            "peakWindow_after_fall": ival(t3_peak_win, "tick") > s3["fallTick"],
            "peakPositiveWindow_from_trace": {"tick": ival(t3_peak_pos_win, "tick"), "sWin": fval(t3_peak_pos_win, "signedWin")},
            "peakStep1Lfy_N": fval(t3_peak_Lfy, "Lfy"),
            "peakStep1Lfy_tick": ival(t3_peak_Lfy, "tick"),
        },
        "h3_pre_330_comparison": h3_samples,
        "inc1c_unmentioned_roll_snap": inc1c_roll_snap,
        "inc1c_high_win_ge5J": t1_high_win,
        "inc3_high_win_ge10J": t3_high_win,
        "h2_lateral_ip_inc1c": lateral_ip_check(t1, 295, 329),
        "h2_lateral_ip_inc3": lateral_ip_check(t3, 295, 337),
        "inc1c_td_approach": td_approach(t1, j1, 330),
        "inc3_td_approach": td_approach(t3, j3, 338),
        "inc1c_vert_impulse_255_350": vert_impulse(t1, 255, 350),
        "inc3_vert_impulse_255_350": vert_impulse(t3, 255, 350),
        "inc1c_margin_td_329_335": inc1c_margin_td,
        "inc1c_step1_Lfy_dropouts": find_grf_dropouts(t1, 330, 20),
        "inc3_step1_Lfy_dropouts": find_grf_dropouts(t3, 338, 20),
    }


def check_directional_pipeline():
    rows = load_csv("directional-pipeline-baseline_3c229249.csv")
    by_trial = defaultdict(list)
    for r in rows:
        by_trial[r["trial"]].append(r)

    # Scan ALL 3 trials for contact dropouts during Landing/Accepted or step transitions
    dropout_scan = {}
    for trial, trows in by_trial.items():
        drops = []
        for i, r in enumerate(trows):
            ph = r["phase"]
            sw = r["swingLeg"]
            lfy = fval(r, "selInputLfy")
            rfy = fval(r, "selInputRfy")
            sw_fy = lfy if sw == "Left" else rfy
            if ph in ("Landing", "Accepted") and sw_fy == 0.0:
                prev_r = trows[i - 1] if i > 0 else None
                next_r = trows[i + 1] if i + 1 < len(trows) else None
                drops.append({
                    "tick": ival(r, "tick"),
                    "stepN": ival(r, "stepN"),
                    "phase": ph,
                    "swingLeg": sw,
                    "sw_fy_prev": fval(prev_r, "selInputLfy" if sw == "Left" else "selInputRfy") if prev_r else None,
                    "sw_fy": sw_fy,
                    "sw_fy_next": fval(next_r, "selInputLfy" if sw == "Left" else "selInputRfy") if next_r else None,
                    "stance_fy": rfy if sw == "Left" else lfy,
                    "margin_prev": fval(prev_r, "margin") if prev_r else None,
                    "margin": fval(r, "margin"),
                    "margin_next": fval(next_r, "margin") if next_r else None,
                    "actualSoleX": fval(r, "actualSoleX"),
                    "actualSoleZ": fval(r, "actualSoleZ"),
                })
        dropout_scan[trial] = drops

    # Detailed Forward30 t=330..340 (Hypothesis B)
    f30_map = index_by_tick(by_trial["Forward30"])
    f30_hb = []
    for tk in range(330, 341):
        r = f30_map[tk]
        prev_r = f30_map[tk - 1]
        vx_sole = (fval(r, "actualSoleX") - fval(prev_r, "actualSoleX")) / DT
        vz_sole = (fval(r, "actualSoleZ") - fval(prev_r, "actualSoleZ")) / DT
        vy_pel = (fval(r, "pelvisPosY") - fval(prev_r, "pelvisPosY")) / DT
        lfy = fval(r, "selInputLfy")
        rfy = fval(r, "selInputRfy")
        f30_hb.append({
            "tick": tk,
            "phase": r["phase"],
            "isTD": r["isTouchdown"],
            "Lfy_N": round(lfy, 1),
            "Rfy_N": round(rfy, 1),
            "sumFy_N": round(lfy + rfy, 1),
            "L_impulse_Ns": round(lfy * DT, 4),
            "margin_m": round(fval(r, "margin"), 4),
            "centerX": round(fval(r, "centerX"), 4),
            "centerZ": round(fval(r, "centerZ"), 4),
            "xcomX": round(fval(r, "xcomX"), 4),
            "xcomZ": round(fval(r, "xcomZ"), 4),
            "soleX": round(fval(r, "actualSoleX"), 4),
            "soleZ": round(fval(r, "actualSoleZ"), 4),
            "vx_sole_mps": round(vx_sole, 3),
            "vz_sole_mps": round(vz_sole, 3),
            "pelvisY_m": round(fval(r, "pelvisPosY"), 4),
            "vy_pel_mps": round(vy_pel, 3),
            "pelvisPitch_deg": round(fval(r, "pelvisPitchDeg"), 2),
            "pelvisRoll_deg": round(fval(r, "pelvisRollDeg"), 2),
            "ikDrop_mm": round(fval(r, "ikDrop") * 1000.0, 2),
            "ikLift_mm": round(fval(r, "ikLift") * 1000.0, 2),
            "ikAnkGoal_rad": round(fval(r, "ikAnkleGoalRad"), 3),
            "ikRollGoal_rad": round(fval(r, "ikRollGoalRad"), 3),
        })

    # Compute exact distance from XCoM to Right stance foot box in Forward30 t=333..335
    # Right stance foot starts near (+0.100, +0.087) with yaw=0; box x:[0.05, 0.15], z:[0.017, 0.267]
    r_st_x = fval(f30_map[334], "stanceFootPosX")
    r_st_z = fval(f30_map[334], "stanceFootPosZ")
    xcom_x_334 = fval(f30_map[334], "xcomX")
    xcom_z_334 = fval(f30_map[334], "xcomZ")
    # Signed distance outside right foot AABB
    dx_out = max(0.0, (r_st_x - FOOT_HALF_W) - xcom_x_334, xcom_x_334 - (r_st_x + FOOT_HALF_W))
    dz_out = max(0.0, (r_st_z + FOOT_HEEL) - xcom_z_334, xcom_z_334 - (r_st_z + FOOT_TOE))
    dist_to_R_only = -math.hypot(dx_out, dz_out)

    # Also Forward65 bounce window t=346..358
    f65_map = index_by_tick(by_trial["Forward65"])
    f65_hb = []
    for tk in range(345, 358):
        if tk not in f65_map:
            continue
        r = f65_map[tk]
        f65_hb.append({
            "tick": tk,
            "stepN": ival(r, "stepN"),
            "phase": r["phase"],
            "swingLeg": r["swingLeg"],
            "Lfy_N": round(fval(r, "selInputLfy"), 1),
            "Rfy_N": round(fval(r, "selInputRfy"), 1),
            "margin_m": round(fval(r, "margin"), 4),
            "soleX": round(fval(r, "actualSoleX"), 4),
            "soleZ": round(fval(r, "actualSoleZ"), 4),
        })

    # Detailed ForwardLeft30 unloading & trigger (Hypothesis A)
    fl_map = index_by_tick(by_trial["ForwardLeft30"])
    fl_ticks_all = sorted(fl_map.keys())
    fl_pre = []
    for tk in range(fl_ticks_all[0], 296):
        if tk not in fl_map:
            continue
        r = fl_map[tk]
        fl_pre.append({
            "tick": tk,
            "phase": r["phase"],
            "swingLeg": r["swingLeg"],
            "selBranch": r["selBranch"],
            "selSector": r["selSector"],
            "Lfy_N": round(fval(r, "selInputLfy"), 1),
            "Rfy_N": round(fval(r, "selInputRfy"), 1),
            "sumFy_N": round(fval(r, "selInputLfy") + fval(r, "selInputRfy"), 1),
            "margin_m": round(fval(r, "margin"), 4),
            "comX": round(fval(r, "comX"), 4),
            "comZ": round(fval(r, "comZ"), 4),
            "velX": round(fval(r, "velX"), 4),
            "velZ": round(fval(r, "velZ"), 4),
            "dXcomX": round(fval(r, "dXcomX"), 4),
            "dXcomZ": round(fval(r, "dXcomZ"), 4),
            "pelvisY": round(fval(r, "pelvisPosY"), 4),
            "pelvisYaw": round(fval(r, "pelvisYawDeg"), 2),
            "pelvisPitch": round(fval(r, "pelvisPitchDeg"), 2),
            "pelvisRoll": round(fval(r, "pelvisRollDeg"), 2),
            "planX": round(fval(r, "planTargetX"), 4),
            "planZ": round(fval(r, "planTargetZ"), 4),
            "planDirDeg": round(fval(r, "planDirDeg"), 2),
        })

    # Extract exact trigger row for all 3 trials
    triggers = {}
    for trial, trows in by_trial.items():
        for r in trows:
            if r["phase"] == "Unloading" and ival(r, "stepN") == 1:
                dx, dz = fval(r, "dXcomX"), fval(r, "dXcomZ")
                vx, vz = fval(r, "velX"), fval(r, "velZ")
                triggers[trial] = {
                    "tick": ival(r, "tick"),
                    "selBranch": r["selBranch"],
                    "swingLeg": r["swingLeg"],
                    "selSector": r["selSector"],
                    "selStepCrossover": r["selStepCrossover"],
                    "margin_m": fval(r, "margin"),
                    "Lfy_N": fval(r, "selInputLfy"),
                    "Rfy_N": fval(r, "selInputRfy"),
                    "vel": [vx, vz],
                    "velDirDeg": round(math.degrees(math.atan2(vx, vz)), 2),
                    "dXcom": [dx, dz],
                    "dXcomDirDeg": round(math.degrees(math.atan2(dx, dz)), 2),
                    "pelvisYawDeg": fval(r, "pelvisYawDeg"),
                    "stanceFootYawDeg": fval(r, "stanceFootYawDeg"),
                    "headingDeg": fval(r, "headingDeg"),
                    "pelvisRollDeg": fval(r, "pelvisRollDeg"),
                    "pelvisPitchDeg": fval(r, "pelvisPitchDeg"),
                    "initSole": [fval(r, "initSoleX"), fval(r, "initSoleZ")],
                    "planTarget": [fval(r, "planTargetX"), fval(r, "planTargetZ")],
                    "planDisp": [fval(r, "planDispX"), fval(r, "planDispZ")],
                    "planDirDeg": fval(r, "planDirDeg"),
                }
                break

    # Hypothesis A: 3-strategy geometry & dynamic feasibility calculations for ForwardLeft30
    fl277 = fl_map[277]
    com_x, com_z = fval(fl277, "comX"), fval(fl277, "comZ")
    vx, vz = fval(fl277, "velX"), fval(fl277, "velZ")
    xcom_x, xcom_z = fval(fl277, "xcomX"), fval(fl277, "xcomZ")
    st_x, st_z = fval(fl277, "stanceFootPosX"), fval(fl277, "stanceFootPosZ")  # Left foot ~ (-0.100, +0.087)
    r_init_x, r_init_z = fval(fl277, "initSoleX"), fval(fl277, "initSoleZ")    # Right foot ~ (+0.0688, +0.0841)
    h_com = 0.985
    omega0 = math.sqrt(G / h_com)
    # Estimate hip center height & lateral hip spacing
    l_leg = fval(fl277, "pelvisPosY")
    r_hip_x = fval(fl277, "pelvisPosX") + 0.095  # ~ right hip lateral offset
    # Ideal -45 deg step displacement of 0.35 m from Right vs from Left
    # Strategy 1: Crossover (Right leg crosses left of Left foot to XCoM_target)
    # Wait: by t=346 (0.575s later? no, 69 ticks), XCoM keeps drifting left+forward
    # Compute open-loop inverted pendulum XCoM growth for Δt = 60, 100, 150, 200 ms from t=277
    delay_proj = []
    for dt_ms in [0, 40, 60, 80, 100, 120, 150, 200]:
        dt_s = dt_ms / 1000.0
        # Uncontrolled 2D LIPM around stance Left foot (-0.100, 0.087)
        x0, z0 = com_x - st_x, com_z - st_z
        c, s = math.cosh(omega0 * dt_s), math.sinh(omega0 * dt_s)
        x_t = x0 * c + (vx / omega0) * s
        z_t = z0 * c + (vz / omega0) * s
        vx_t = x0 * omega0 * s + vx * c
        vz_t = z0 * omega0 * s + vz * c
        xc_x = st_x + x_t + vx_t / omega0
        xc_z = st_z + z_t + vz_t / omega0
        delay_proj.append({
            "delay_ms": dt_ms,
            "ticks": round(dt_ms / (DT * 1000.0), 1),
            "com": [round(st_x + x_t, 4), round(st_z + z_t, 4)],
            "vel": [round(vx_t, 4), round(vz_t, 4)],
            "xcom": [round(xc_x, 4), round(xc_z, 4)],
            "dx_past_Left_stance_mm": round((xc_x - st_x) * 1000.0, 1),
            "dz_past_Left_stance_mm": round((xc_z - st_z) * 1000.0, 1),
            "dXcom_angle_deg": round(math.degrees(math.atan2(xc_x - st_x, xc_z - st_z)), 1),
        })

    # Crossover geometry for Right foot stepping to (-0.25, +0.42) vs anterior clearance around Left foot
    # Left foot box: x in [st_x - 0.05, st_x + 0.05], z in [st_z - 0.07, st_z + 0.18]
    # Mid-thigh clearance threshold ~0.16 m center-to-center (2 * ~0.08 m thigh radius)
    cross_targets = [
        {"name": "medial_tight_no_cross", "x": st_x + 0.01, "z": 0.35},
        {"name": "bare_cross_front", "x": st_x - 0.08, "z": 0.42},
        {"name": "target_45deg_0p35m", "x": r_init_x - 0.2475, "z": r_init_z + 0.2475},
        {"name": "target_45deg_0p45m", "x": r_init_x - 0.3182, "z": r_init_z + 0.3182},
    ]
    cross_geom = []
    for ct in cross_targets:
        dx_rhip = ct["x"] - r_hip_x
        dz_rhip = ct["z"] - st_z
        add_deg = math.degrees(math.atan2(-dx_rhip, l_leg)) if dx_rhip < 0 else -math.degrees(math.atan2(dx_rhip, l_leg))
        # Mid-swing foot box clearance relative to Left stance foot box edge
        dx_foot_centers = ct["x"] - st_x
        clear_to_st_foot_x = abs(dx_foot_centers) - 2 * FOOT_HALF_W
        dir_from_init = math.degrees(math.atan2(ct["x"] - r_init_x, ct["z"] - r_init_z))
        cross_geom.append({
            "name": ct["name"],
            "target_xz": [round(ct["x"], 4), round(ct["z"], 4)],
            "dir_from_Right_init_deg": round(dir_from_init, 1),
            "hip_adduction_req_deg": round(add_deg, 1),
            "foot_center_dx_from_Left_mm": round(dx_foot_centers * 1000.0, 1),
            "foot_edge_clearance_mm_at_same_z": round(clear_to_st_foot_x * 1000.0, 1),
            "requires_anterior_or_posterior_arc": ct["x"] < st_x + 2 * FOOT_HALF_W,
            "anterior_z_clearance_mm": round((ct["z"] - (st_z + FOOT_TOE + FOOT_HEEL)) * 1000.0, 1),
        })

    # Ipsilateral weight-transfer impulse budget: unload Left from 342 N to 90 N (~252 N shift over Δt)
    # Lateral CoM shift required to transfer ΔF=252 N over 0.20 m stance width: Δx = (ΔF / BW) * d_feet
    d_feet = r_init_x - st_x
    dx_shift_needed = (252.0 / BW) * d_feet
    # Wait: lateral velocity is ALREADY -0.1353 m/s (AWAY from Right!)
    # To shift CoM rightward by dx_shift_needed in time T from v0 = -0.1353 m/s:
    wt_budget = []
    for T_ms in [60, 100, 150, 200]:
        T = T_ms / 1000.0
        # Minimum constant rightward acceleration: dx = v0*T + 0.5*a*T^2 => a = 2*(dx - v0*T)/T^2
        a_req = 2.0 * (dx_shift_needed - vx * T) / (T * T)
        F_lat_req = M_KG * a_req
        # CoP limit: max lateral force from Left stance foot without tipping is bounded by vertical load * mu
        # Wait: even more fundamentally, CoP can't move left of Left foot edge (st_x - 0.05) -> max lever arm = (com_x - (st_x - 0.05))
        max_lever_m = com_x - (st_x - 0.05)
        F_lat_cop_max = (342.0 / h_com) * max_lever_m
        wt_budget.append({
            "T_ms": T_ms,
            "dx_right_needed_mm": round(dx_shift_needed * 1000.0, 1),
            "a_right_req_mps2": round(a_req, 2),
            "F_lat_req_N": round(F_lat_req, 1),
            "max_CoP_lever_on_Left_mm": round(max_lever_m * 1000.0, 1),
            "max_CoP_F_lat_at_342N_N": round(F_lat_cop_max, 1),
            "physically_feasible_without_Right_load": F_lat_req <= F_lat_cop_max,
        })

    # Notice what happens in ForwardLeft30 trigger -> also check actual touchdown/outcome rows
    fl_summary = {
        "row_count": len(by_trial["ForwardLeft30"]),
        "tick_range": [ival(by_trial["ForwardLeft30"][0], "tick"), ival(by_trial["ForwardLeft30"][-1], "tick")],
        "td_ticks": [
            {"tick": ival(r, "tick"), "stepN": ival(r, "stepN"), "swingLeg": r["swingLeg"],
             "tdSole": [fval(r, "tdSoleX"), fval(r, "tdSoleZ")],
             "actualDirDeg": fval(r, "actualDirDeg"), "actualSector": r["actualSector"],
             "comDirDeg": fval(r, "comDirDeg"), "comSector": r["comSector"]}
            for r in by_trial["ForwardLeft30"] if r["isTouchdown"] == "1"
        ],
    }

    return {
        "triggers": triggers,
        "dropout_scan_Landing_Accepted": dropout_scan,
        "hypothesis_B_Forward30_t330_340": f30_hb,
        "hypothesis_B_Forward30_t334_R_only_margin_check": {
            "stanceFootR_xz": [round(r_st_x, 4), round(r_st_z, 4)],
            "xcom_334_xz": [round(xcom_x_334, 4), round(xcom_z_334, 4)],
            "dx_out_of_R_box_m": round(dx_out, 4),
            "dz_out_of_R_box_m": round(dz_out, 4),
            "computed_margin_to_R_only_m": round(dist_to_R_only, 4),
            "reported_margin_334_m": fval(f30_map[334], "margin"),
            "matches_R_only_snapback": abs(dist_to_R_only - fval(f30_map[334], "margin")) < 0.015,
        },
        "hypothesis_B_Forward65_t345_357": f65_hb,
        "hypothesis_A_ForwardLeft30_pre296": fl_pre,
        "hypothesis_A_ForwardLeft30_summary": fl_summary,
        "hypothesis_A_delay_LIPM_projection": delay_proj,
        "hypothesis_A_crossover_geometry": cross_geom,
        "hypothesis_A_ipsilateral_weight_transfer_budget": {
            "d_feet_m": round(d_feet, 4),
            "dF_unload_needed_N": 252.0,
            "dx_com_shift_right_needed_mm": round(dx_shift_needed * 1000.0, 1),
            "initial_vx_mps": round(vx, 4),
            "budget_by_duration": wt_budget,
        },
        "omega0_rad_s": round(omega0, 4),
    }


def main():
    results = {
        "integrity": check_integrity(),
        "inc1c_vs_inc3": check_inc1c_vs_inc3(),
        "directional_pipeline": check_directional_pipeline(),
    }
    os.makedirs(os.path.dirname(OUT_JSON), exist_ok=True)
    with open(OUT_JSON, "w") as f:
        json.dump(results, f, indent=2)
    print(f"Wrote {OUT_JSON}")

    # Concise stdout summary
    integ = results["integrity"]
    print(f"Integrity: {integ['present_count']}/{integ['expected_documented_count']} files present, "
          f"missing={integ['missing_documented_files']}, prefix_match={integ['all_filename_prefixes_match_sha256']}")

    ic = results["inc1c_vs_inc3"]
    print("First trace diff:", ic["first_trace_diff"])
    print("First joint diff:", ic["first_joint_diff"])
    print("inc1c summary check:", ic["inc1c_summary_check"])
    print("inc3 summary check:", ic["inc3_summary_check"])
    print("inc1c roll snap t=322..325:")
    for row in ic["inc1c_unmentioned_roll_snap"]:
        if row["tick"] in (289, 290, 291, 322, 323, 324, 325, 330):
            print("  ", row["tick"], row["phase"], "roll=", row["swFootRoll_deg"],
                  "ankR=", row["swAnkR_rad"], "ankFD=", row["swAnkFD"],
                  "win=", row["win_J"], "sWin=", row["sWin_J"], "clr=", row["swMinClr_mm"], "Lfy=", row["Lfy_N"])
    print("H2 lateral IP inc1c:", {k: v for k, v in ic["h2_lateral_ip_inc1c"].items() if k != "samples"})
    print("H2 lateral IP inc3:", {k: v for k, v in ic["h2_lateral_ip_inc3"].items() if k != "samples"})
    print("inc1c vert impulse:", ic["inc1c_vert_impulse_255_350"])
    print("inc3 vert impulse:", ic["inc3_vert_impulse_255_350"])
    print("inc1c high win >=5J:", ic["inc1c_high_win_ge5J"])
    print("inc3 high win >=10J:", ic["inc3_high_win_ge10J"][:8])

    dp = results["directional_pipeline"]
    print("Dropout scan counts:", {k: len(v) for k, v in dp["dropout_scan_Landing_Accepted"].items()})
    for tr, ds in dp["dropout_scan_Landing_Accepted"].items():
        if ds:
            print(f"  {tr} dropouts:", ds[:6])
    print("H-B R-only margin check @t=334:", dp["hypothesis_B_Forward30_t334_R_only_margin_check"])
    print("H-A triggers:")
    for k, v in dp["triggers"].items():
        print(f"  {k}: t={v['tick']} branch={v['selBranch']} sw={v['swingLeg']} m={v['margin_m']} L={v['Lfy_N']} R={v['Rfy_N']} dXang={v['dXcomDirDeg']} planAng={v['planDirDeg']}")
    print("H-A weight-transfer budget:", dp["hypothesis_A_ipsilateral_weight_transfer_budget"])
    print("H-A crossover geom:", dp["hypothesis_A_crossover_geometry"])
    print("H-A delay LIPM proj:", dp["hypothesis_A_delay_LIPM_projection"])


if __name__ == "__main__":
    main()
