# HUMAN002C-GENESIS-RESULTS.md
**Runs Analyzed:** 3 | **Consensus Failure Phase:** **`A_BEFORE_SWING_LIFTOFF`** | **All Match Baseline:** `True`

## Reproducibility Summary
- Phases observed: `['A_BEFORE_SWING_LIFTOFF', 'A_BEFORE_SWING_LIFTOFF', 'A_BEFORE_SWING_LIFTOFF']`
- `min_pelvis_m` spread across runs: `0.0 m`
- `max_clearance_m` spread across runs: `0.0 m`

## Per-Run Timeline & Classification
| Run | Phase | Equiv? | Trigger (s) | Liftoff (s) | Touchdown (s) | Loss (s) | Swing | Min Pelvis (m) | Max Clr (m) |
|---|---|---|---|---|---|---|---|---|---|
| `human002c_run1.json` | `A_BEFORE_SWING_LIFTOFF` | `True` | `2.01666522026062` | `None` | `None` | `2.7750086784362793` | `LEFT` | `0.1224` | `0.1095` |
| `human002c_run2.json` | `A_BEFORE_SWING_LIFTOFF` | `True` | `2.01666522026062` | `None` | `None` | `2.7750086784362793` | `LEFT` | `0.1224` | `0.1095` |
| `human002c_run3.json` | `A_BEFORE_SWING_LIFTOFF` | `True` | `2.01666522026062` | `None` | `None` | `2.7750086784362793` | `LEFT` | `0.1224` | `0.1095` |

## Full Analyzer JSON Output
```json
{
  "program": "PROJECT HUMAN-002C",
  "analyzer_version": "0.2.0",
  "run_count": 3,
  "consensus_failure_phase": "A_BEFORE_SWING_LIFTOFF",
  "phases_observed": [
    "A_BEFORE_SWING_LIFTOFF",
    "A_BEFORE_SWING_LIFTOFF",
    "A_BEFORE_SWING_LIFTOFF"
  ],
  "all_runs_match_baseline": true,
  "min_pelvis_m_spread": 0.0,
  "max_clearance_m_spread": 0.0,
  "runs": [
    {
      "label": "human002c_run1.json",
      "source_platform": "WindowsEditor",
      "source_unity_version": "6000.7.1f1",
      "frames_analyzed": 841,
      "baseline_equivalence": {
        "matches_archived_editor_baseline": true,
        "archived": {
          "min_pelvis_m": 0.1224,
          "max_clearance_m": 0.1095,
          "attempts": 1,
          "landings": 0
        },
        "observed": {
          "min_pelvis_m": 0.1224,
          "max_clearance_m": 0.1095,
          "attempts": 1,
          "landings": 0
        },
        "delta_min_pelvis_m": 0.0,
        "delta_max_clearance_m": 0.0
      },
      "ordered_events_s": {
        "trigger_s": 2.01666522026062,
        "liftoff_s": null,
        "touchdown_s": null,
        "balance_loss_s": 2.7750086784362793,
        "selected_swing_side": "LEFT",
        "bounce_within_50ms": false
      },
      "placement_diagnostics": {
        "target_minus_xcom_m": 0.0,
        "actual_minus_target_m": null
      },
      "saturation_summary": {
        "frames_with_any_saturated_joint": 391,
        "by_joint": {
          "head_neck:0": 9,
          "foot_R:0": 12,
          "foot_R:2": 2,
          "foot_L:2": 7,
          "upper_trunk:1": 3,
          "head_neck:1": 1,
          "upper_arm_L:0": 380,
          "upper_arm_L:2": 17,
          "upper_arm_R:2": 13,
          "forearm_R:0": 5,
          "hand_R:0": 5,
          "hand_R:2": 5,
          "forearm_L:0": 6,
          "hand_L:0": 11,
          "hand_L:1": 8,
          "upper_arm_R:0": 379,
          "shank_R:0": 1,
          "middle_trunk:2": 18,
          "upper_trunk:0": 4,
          "thigh_L:2": 1,
          "shank_L:0": 1,
          "thigh_R:2": 1,
          "middle_trunk:0": 1,
          "middle_trunk:1": 2,
          "hand_R:1": 18,
          "foot_L:0": 3,
          "foot_L:1": 2,
          "foot_R:1": 4,
          "upper_arm_R:1": 3,
          "hand_L:2": 1
        }
      },
      "classified_failure_phase": "A_BEFORE_SWING_LIFTOFF",
      "classification_reason": "Loss of balance occurred before swing-foot raw contact opened."
    },
    {
      "label": "human002c_run2.json",
      "source_platform": "WindowsEditor",
      "source_unity_version": "6000.7.1f1",
      "frames_analyzed": 841,
      "baseline_equivalence": {
        "matches_archived_editor_baseline": true,
        "archived": {
          "min_pelvis_m": 0.1224,
          "max_clearance_m": 0.1095,
          "attempts": 1,
          "landings": 0
        },
        "observed": {
          "min_pelvis_m": 0.1224,
          "max_clearance_m": 0.1095,
          "attempts": 1,
          "landings": 0
        },
        "delta_min_pelvis_m": 0.0,
        "delta_max_clearance_m": 0.0
      },
      "ordered_events_s": {
        "trigger_s": 2.01666522026062,
        "liftoff_s": null,
        "touchdown_s": null,
        "balance_loss_s": 2.7750086784362793,
        "selected_swing_side": "LEFT",
        "bounce_within_50ms": false
      },
      "placement_diagnostics": {
        "target_minus_xcom_m": 0.0,
        "actual_minus_target_m": null
      },
      "saturation_summary": {
        "frames_with_any_saturated_joint": 391,
        "by_joint": {
          "head_neck:0": 9,
          "foot_R:0": 12,
          "foot_R:2": 2,
          "foot_L:2": 7,
          "upper_trunk:1": 3,
          "head_neck:1": 1,
          "upper_arm_L:0": 380,
          "upper_arm_L:2": 17,
          "upper_arm_R:2": 13,
          "forearm_R:0": 5,
          "hand_R:0": 5,
          "hand_R:2": 5,
          "forearm_L:0": 6,
          "hand_L:0": 11,
          "hand_L:1": 8,
          "upper_arm_R:0": 379,
          "shank_R:0": 1,
          "middle_trunk:2": 18,
          "upper_trunk:0": 4,
          "thigh_L:2": 1,
          "shank_L:0": 1,
          "thigh_R:2": 1,
          "middle_trunk:0": 1,
          "middle_trunk:1": 2,
          "hand_R:1": 18,
          "foot_L:0": 3,
          "foot_L:1": 2,
          "foot_R:1": 4,
          "upper_arm_R:1": 3,
          "hand_L:2": 1
        }
      },
      "classified_failure_phase": "A_BEFORE_SWING_LIFTOFF",
      "classification_reason": "Loss of balance occurred before swing-foot raw contact opened."
    },
    {
      "label": "human002c_run3.json",
      "source_platform": "WindowsEditor",
      "source_unity_version": "6000.7.1f1",
      "frames_analyzed": 841,
      "baseline_equivalence": {
        "matches_archived_editor_baseline": true,
        "archived": {
          "min_pelvis_m": 0.1224,
          "max_clearance_m": 0.1095,
          "attempts": 1,
          "landings": 0
        },
        "observed": {
          "min_pelvis_m": 0.1224,
          "max_clearance_m": 0.1095,
          "attempts": 1,
          "landings": 0
        },
        "delta_min_pelvis_m": 0.0,
        "delta_max_clearance_m": 0.0
      },
      "ordered_events_s": {
        "trigger_s": 2.01666522026062,
        "liftoff_s": null,
        "touchdown_s": null,
        "balance_loss_s": 2.7750086784362793,
        "selected_swing_side": "LEFT",
        "bounce_within_50ms": false
      },
      "placement_diagnostics": {
        "target_minus_xcom_m": 0.0,
        "actual_minus_target_m": null
      },
      "saturation_summary": {
        "frames_with_any_saturated_joint": 391,
        "by_joint": {
          "head_neck:0": 9,
          "foot_R:0": 12,
          "foot_R:2": 2,
          "foot_L:2": 7,
          "upper_trunk:1": 3,
          "head_neck:1": 1,
          "upper_arm_L:0": 380,
          "upper_arm_L:2": 17,
          "upper_arm_R:2": 13,
          "forearm_R:0": 5,
          "hand_R:0": 5,
          "hand_R:2": 5,
          "forearm_L:0": 6,
          "hand_L:0": 11,
          "hand_L:1": 8,
          "upper_arm_R:0": 379,
          "shank_R:0": 1,
          "middle_trunk:2": 18,
          "upper_trunk:0": 4,
          "thigh_L:2": 1,
          "shank_L:0": 1,
          "thigh_R:2": 1,
          "middle_trunk:0": 1,
          "middle_trunk:1": 2,
          "hand_R:1": 18,
          "foot_L:0": 3,
          "foot_L:1": 2,
          "foot_R:1": 4,
          "upper_arm_R:1": 3,
          "hand_L:2": 1
        }
      },
      "classified_failure_phase": "A_BEFORE_SWING_LIFTOFF",
      "classification_reason": "Loss of balance occurred before swing-foot raw contact opened."
    }
  ]
}
```
