// GENESIS BRAIN OMEGA — PROJECT HUMAN-001 (Phase 2)
// File: Human001WebGLBenchmark.cs
// Version: 0.2.1
// Purpose: Minimal zero-asset Unity WebGL benchmark for a 14-link articulated
//          75.00 kg / 1.75 m human using de Leva (1996) Table 4 exact mass
//          fractions (sum = 100.00%, NO arbitrary normalization).
// Tests:   T1 standing stability, T2 1.0m free-fall drop, T3 10m/s contact/CCD,
//          T4 bilateral wrist suspension lift. Exports JSON telemetry.
//
// Hierarchy Fix (v0.2.1):
//          Every ArticulationBody GameObject stays strictly at localScale = (1,1,1)
//          so parent scaling never distorts child joints/colliders. Each segment's
//          visual mesh and BoxCollider live on a dedicated child GameObject.
//
// Compatibility:
//          Supports both Unity 6 (PhysicsMaterial / linearVelocity) and
//          Unity 2022.3 LTS (PhysicMaterial / velocity) via preprocessor guards.
//
// WARNING: Browser WebGL performance, determinism, and CCD behavior are
//          UNVERIFIED until compiled and executed in actual browsers.

using System;
using System.Collections.Generic;
using UnityEngine;

[Serializable]
public class BenchmarkPhaseReport
{
    public string phase;
    public float durationSec;
    public int fixedSteps;
    public float avgFrameMs;
    public float p95FrameMs;
    public float maxPenetrationMm;
    public float maxJointStretchMm;
    public float peakSpeedMps;
    public float finalKineticEnergyJ;
    public float measuredImpactVelY;
    public float staticReactionForceN;
    public bool impactorTunneled;
    public int nanInfCount;
}

[Serializable]
public class BenchmarkExport
{
    public string program = "PROJECT HUMAN-001";
    public string version = "0.2.1";
    public string unityVersion;
    public string platform;
    public float fixedDeltaTime;
    public int solverIterations;
    public string ccdMode;
    public float totalMassKg;
    public float standingHeightM;
    public List<BenchmarkPhaseReport> phases = new List<BenchmarkPhaseReport>();
}

public class Human001WebGLBenchmark : MonoBehaviour
{
#if UNITY_WEBGL && !UNITY_EDITOR
    [System.Runtime.InteropServices.DllImport("__Internal")]
    static extern void Human001PublishTelemetry(string json);
#endif
    [Header("Benchmark Settings")]
    public float totalMassKg = 75.0f;
    public float fixedTimestep = 1f / 120f;
    public int solverIterations = 12;
    public int solverVelocityIterations = 4;
    public CollisionDetectionMode ccdMode = CollisionDetectionMode.ContinuousSpeculative;
    public bool autoRunOnStart = true;
    public bool showOverlay = true;

    [Header("Output")]
    [TextArea(6, 20)]
    public string lastJsonExport = "";

    private struct LinkRecord
    {
        public ArticulationBody body;
        public ArticulationBody parent;
        public Vector3 boxSize;
        public Vector3 anchorLocal;
        public Vector3 parentAnchorLocal;
    }

    private readonly List<LinkRecord> _links = new List<LinkRecord>();
    private readonly List<float> _frameTimesMs = new List<float>();
    private ArticulationBody _pelvis;
    private ArticulationBody _thorax;
    private ArticulationBody _leftHand;
    private ArticulationBody _rightHand;
    private GameObject _humanRoot;
    private GameObject _floor;
    private GameObject _impactor;

    private enum Phase { Idle, T1_Stand, T2_Drop, T3_Strike, T4_Lift, Done }
    private Phase _phase = Phase.Idle;
    private float _phaseElapsed;
    private int _phaseSteps;
    private BenchmarkPhaseReport _current;
    private BenchmarkExport _export;
    private bool _impactRecorded;
    private float _impactorStartX;

    // Exact de Leva (1996) Table 4 male mass fractions (sum = 100.00% exact!)
    // Right-handed ISB -> Unity left-handed (+X right, +Y up, +Z forward)
    private const float M_PELVIS = 0.1117f;
    private const float M_MID_TRUNK = 0.1633f;
    private const float M_UPPER_TRUNK = 0.1596f;
    private const float M_HEAD_NECK = 0.0694f;
    private const float M_UPPER_ARM = 0.0271f;
    private const float M_FOREARM = 0.0162f;
    private const float M_HAND = 0.0061f;
    private const float M_THIGH = 0.1416f;
    private const float M_SHANK = 0.0433f;
    private const float M_FOOT = 0.0137f;

    private void Start()
    {
        Time.fixedDeltaTime = fixedTimestep;
        Physics.defaultSolverIterations = solverIterations;
        Physics.defaultSolverVelocityIterations = solverVelocityIterations;
        Physics.gravity = new Vector3(0f, -9.80665f, 0f);

        EnsureFloor();
        _export = new BenchmarkExport
        {
            unityVersion = Application.unityVersion,
            platform = Application.platform.ToString(),
            fixedDeltaTime = fixedTimestep,
            solverIterations = solverIterations,
            ccdMode = ccdMode.ToString()
        };

        if (autoRunOnStart)
        {
            StartPhase(Phase.T1_Stand);
        }
    }

    private void EnsureFloor()
    {
        if (_floor != null) return;
        _floor = GameObject.CreatePrimitive(PrimitiveType.Cube);
        _floor.name = "HUMAN001_Floor";
        _floor.transform.position = new Vector3(0f, -0.5f, 0f);
        _floor.transform.localScale = new Vector3(20f, 1f, 20f);
#if UNITY_6000_0_OR_NEWER
        var mat = new PhysicsMaterial("FloorMat")
        {
            staticFriction = 0.8f,
            dynamicFriction = 0.8f,
            bounciness = 0.1f,
            bounceCombine = PhysicsMaterialCombine.Minimum
        };
#else
        var mat = new PhysicMaterial("FloorMat")
        {
            staticFriction = 0.8f,
            dynamicFriction = 0.8f,
            bounciness = 0.1f,
            bounceCombine = PhysicMaterialCombine.Minimum
        };
#endif
        _floor.GetComponent<Collider>().material = mat;
    }

    private void BuildHuman(Vector3 pelvisWorldPos, bool activeStand)
    {
        if (_humanRoot != null) Destroy(_humanRoot);
        if (_impactor != null) Destroy(_impactor);
        _links.Clear();

        _humanRoot = new GameObject("HUMAN001_RefMale_75kg");

        // Segment sizes in SI meters (unit-scale ArticulationBody GameObjects)
        Vector3 pelvisSize = new Vector3(0.30f, 0.252f, 0.20f);
        Vector3 midSize = new Vector3(0.30f, 0.216f, 0.20f);
        Vector3 upperSize = new Vector3(0.34f, 0.242f, 0.22f);
        Vector3 headSize = new Vector3(0.18f, 0.243f, 0.20f);

        _pelvis = CreateLink(
            "pelvis", null, _humanRoot.transform,
            pelvisWorldPos, Vector3.zero, Vector3.zero,
            M_PELVIS, pelvisSize, true, activeStand, 0f
        );
        _pelvis.immovable = false;

        // Spine & Head stacked cleanly edge-to-edge in meters
        var midTrunk = CreateLink(
            "middle_trunk", _pelvis, _pelvis.transform,
            new Vector3(0f, (pelvisSize.y + midSize.y) * 0.5f, 0f),
            new Vector3(0f, -midSize.y * 0.5f, 0f),
            new Vector3(0f, pelvisSize.y * 0.5f, 0f),
            M_MID_TRUNK, midSize, false, activeStand, 40f
        );

        _thorax = CreateLink(
            "upper_trunk", midTrunk, midTrunk.transform,
            new Vector3(0f, (midSize.y + upperSize.y) * 0.5f, 0f),
            new Vector3(0f, -upperSize.y * 0.5f, 0f),
            new Vector3(0f, midSize.y * 0.5f, 0f),
            M_UPPER_TRUNK, upperSize, false, activeStand, 40f
        );

        CreateLink(
            "head_neck", _thorax, _thorax.transform,
            new Vector3(0f, (upperSize.y + headSize.y) * 0.5f, 0f),
            new Vector3(0f, -headSize.y * 0.5f, 0f),
            new Vector3(0f, upperSize.y * 0.5f, 0f),
            M_HEAD_NECK, headSize, false, activeStand, 15f
        );

        // Bilateral Arms
        _leftHand = BuildArm(_thorax, upperSize, -1f, activeStand);
        _rightHand = BuildArm(_thorax, upperSize, 1f, activeStand);

        // Bilateral Legs
        BuildLeg(_pelvis, pelvisSize, -1f, activeStand);
        BuildLeg(_pelvis, pelvisSize, 1f, activeStand);

        float massSum = 0f;
        foreach (var lr in _links) massSum += lr.body.mass;
        _export.totalMassKg = massSum;
        _export.standingHeightM = 1.75f;
    }

    private ArticulationBody BuildArm(ArticulationBody thorax, Vector3 thoraxSize, float side, bool activeStand)
    {
        Vector3 uaSize = new Vector3(0.09f, 0.282f, 0.09f);
        Vector3 faSize = new Vector3(0.07f, 0.270f, 0.07f);
        Vector3 hdSize = new Vector3(0.06f, 0.086f, 0.04f);

        Vector3 shoulderParentAnchor = new Vector3(side * (thoraxSize.x * 0.5f + uaSize.x * 0.5f), thoraxSize.y * 0.42f, 0f);
        Vector3 shoulderChildAnchor = new Vector3(0f, uaSize.y * 0.5f, 0f);
        var ua = CreateLink(
            side < 0 ? "upper_arm_L" : "upper_arm_R", thorax, thorax.transform,
            shoulderParentAnchor - shoulderChildAnchor,
            shoulderChildAnchor, shoulderParentAnchor,
            M_UPPER_ARM, uaSize, false, activeStand, 10f
        );

        Vector3 elbowParentAnchor = new Vector3(0f, -uaSize.y * 0.5f, 0f);
        Vector3 elbowChildAnchor = new Vector3(0f, faSize.y * 0.5f, 0f);
        var fa = CreateLink(
            side < 0 ? "forearm_L" : "forearm_R", ua, ua.transform,
            elbowParentAnchor - elbowChildAnchor,
            elbowChildAnchor, elbowParentAnchor,
            M_FOREARM, faSize, false, activeStand, 5f
        );

        Vector3 wristParentAnchor = new Vector3(0f, -faSize.y * 0.5f, 0f);
        Vector3 wristChildAnchor = new Vector3(0f, hdSize.y * 0.5f, 0f);
        var hd = CreateLink(
            side < 0 ? "hand_L" : "hand_R", fa, fa.transform,
            wristParentAnchor - wristChildAnchor,
            wristChildAnchor, wristParentAnchor,
            M_HAND, hdSize, false, activeStand, 2f
        );
        return hd;
    }

    private void BuildLeg(ArticulationBody pelvis, Vector3 pelvisSize, float side, bool activeStand)
    {
        Vector3 thSize = new Vector3(0.14f, 0.422f, 0.14f);
        Vector3 shSize = new Vector3(0.10f, 0.432f, 0.10f);
        Vector3 ftSize = new Vector3(0.10f, 0.070f, 0.250f);

        Vector3 hipParentAnchor = new Vector3(side * 0.10f, -pelvisSize.y * 0.5f, 0f);
        Vector3 hipChildAnchor = new Vector3(0f, thSize.y * 0.5f, 0f);
        var th = CreateLink(
            side < 0 ? "thigh_L" : "thigh_R", pelvis, pelvis.transform,
            hipParentAnchor - hipChildAnchor,
            hipChildAnchor, hipParentAnchor,
            M_THIGH, thSize, false, activeStand, 60f
        );

        Vector3 kneeParentAnchor = new Vector3(0f, -thSize.y * 0.5f, 0f);
        Vector3 kneeChildAnchor = new Vector3(0f, shSize.y * 0.5f, 0f);
        var sh = CreateLink(
            side < 0 ? "shank_L" : "shank_R", th, th.transform,
            kneeParentAnchor - kneeChildAnchor,
            kneeChildAnchor, kneeParentAnchor,
            M_SHANK, shSize, false, activeStand, 40f
        );

        Vector3 ankleParentAnchor = new Vector3(0f, -shSize.y * 0.5f, 0f);
        Vector3 ankleChildAnchor = new Vector3(0f, ftSize.y * 0.5f, -0.055f);
        CreateLink(
            side < 0 ? "foot_L" : "foot_R", sh, sh.transform,
            ankleParentAnchor - ankleChildAnchor,
            ankleChildAnchor, ankleParentAnchor,
            M_FOOT, ftSize, false, activeStand, 30f
        );
    }

    private ArticulationBody CreateLink(
        string linkName,
        ArticulationBody parent,
        Transform parentTransform,
        Vector3 localOffset,
        Vector3 anchorLocal,
        Vector3 parentAnchorLocal,
        float massFrac,
        Vector3 boxSize,
        bool isRoot,
        bool activeStand,
        float driveStiffness)
    {
        // ArticulationBody stays at unit scale (1,1,1) to avoid distorting child links
        var go = new GameObject(linkName);
        go.transform.SetParent(parentTransform, false);
        go.transform.localPosition = localOffset;
        go.transform.localRotation = Quaternion.identity;
        go.transform.localScale = Vector3.one;

        // Visual + primitive BoxCollider on a dedicated child mesh
        var geom = GameObject.CreatePrimitive(PrimitiveType.Cube);
        geom.name = linkName + "_Geom";
        geom.transform.SetParent(go.transform, false);
        geom.transform.localPosition = Vector3.zero;
        geom.transform.localRotation = Quaternion.identity;
        geom.transform.localScale = boxSize;

        var ab = go.AddComponent<ArticulationBody>();
        ab.mass = totalMassKg * massFrac;
        ab.collisionDetectionMode = ccdMode;
        ab.linearDamping = 0.05f;
        ab.angularDamping = 0.05f;

        if (!isRoot)
        {
            ab.jointType = ArticulationJointType.SphericalJoint;
            ab.anchorPosition = anchorLocal;
            ab.parentAnchorPosition = parentAnchorLocal;
            var drive = new ArticulationDrive
            {
                stiffness = activeStand ? driveStiffness : 0f,
                damping = activeStand ? driveStiffness * 0.2f : 0.5f,
                forceLimit = 500f,
                target = 0f
            };
            ab.xDrive = drive;
            ab.yDrive = drive;
            ab.zDrive = drive;
            ab.twistLock = ArticulationDofLock.LimitedMotion;
            ab.swingYLock = ArticulationDofLock.LimitedMotion;
            ab.swingZLock = ArticulationDofLock.LimitedMotion;
        }

        _links.Add(new LinkRecord
        {
            body = ab,
            parent = parent,
            boxSize = boxSize,
            anchorLocal = anchorLocal,
            parentAnchorLocal = parentAnchorLocal
        });
        return ab;
    }

    private void StartPhase(Phase next)
    {
        _phase = next;
        _phaseElapsed = 0f;
        _phaseSteps = 0;
        _impactRecorded = false;
        _frameTimesMs.Clear();
        _current = new BenchmarkPhaseReport { phase = next.ToString() };

        // Distance from pelvis center to bottom of feet:
        // pelvis(0.126) + thigh(0.422) + shank(0.432) + foot(0.070) = 1.050 m
        const float pelvisToSoleM = 1.050f;

        switch (next)
        {
            case Phase.T1_Stand:
                BuildHuman(new Vector3(0f, pelvisToSoleM + 0.005f, 0f), true);
                break;
            case Phase.T2_Drop:
                // Passive ragdoll released with foot soles exactly 1.00 m above floor
                BuildHuman(new Vector3(0f, pelvisToSoleM + 1.00f, 0f), false);
                break;
            case Phase.T3_Strike:
                BuildHuman(new Vector3(0f, pelvisToSoleM + 0.005f, 0f), false);
                _impactor = GameObject.CreatePrimitive(PrimitiveType.Sphere);
                _impactor.name = "HUMAN001_KroellImpactor";
                _impactor.transform.position = new Vector3(-1.2f, _thorax.worldCenterOfMass.y, 0f);
                _impactor.transform.localScale = Vector3.one * 0.152f;
                var rb = _impactor.AddComponent<Rigidbody>();
                rb.mass = 23.4f;
                rb.useGravity = false;
                rb.collisionDetectionMode = ccdMode;
                SetLinearVelocity(rb, new Vector3(10.0f, 0f, 0f));
                _impactorStartX = -1.2f;
                break;
            case Phase.T4_Lift:
                BuildHuman(new Vector3(0f, pelvisToSoleM + 0.45f, 0f), false);
                if (_leftHand != null) _leftHand.immovable = false;
                if (_rightHand != null) _rightHand.immovable = false;
                break;
            case Phase.Done:
                lastJsonExport = JsonUtility.ToJson(_export, true);
#if UNITY_WEBGL && !UNITY_EDITOR
                Human001PublishTelemetry(lastJsonExport);
#endif
                Debug.Log("[HUMAN-001 WEBGL BENCHMARK COMPLETE]\n" + lastJsonExport);
                break;
        }
    }

    private void FixedUpdate()
    {
        if (_phase == Phase.Idle || _phase == Phase.Done) return;

        float dtMs = Time.unscaledDeltaTime * 1000f;
        _frameTimesMs.Add(dtMs);
        _phaseElapsed += Time.fixedDeltaTime;
        _phaseSteps++;

        float ke = 0f;
        foreach (var lr in _links)
        {
            var ab = lr.body;
            Vector3 p = ab.worldCenterOfMass;
            Vector3 v = GetLinearVelocity(ab);
            if (!IsFinite(p) || !IsFinite(v))
            {
                _current.nanInfCount++;
                continue;
            }

            float spd = v.magnitude;
            if (spd > _current.peakSpeedMps) _current.peakSpeedMps = spd;
            ke += 0.5f * ab.mass * v.sqrMagnitude;

            float bottomY = ab.transform.position.y - lr.boxSize.y * 0.5f;
            if (bottomY < 0f)
            {
                float penMm = -bottomY * 1000f;
                if (penMm > _current.maxPenetrationMm) _current.maxPenetrationMm = penMm;
            }

            if (lr.parent != null)
            {
                Vector3 childAnchorW = ab.transform.TransformPoint(lr.anchorLocal);
                Vector3 parentAnchorW = lr.parent.transform.TransformPoint(lr.parentAnchorLocal);
                float stretchMm = Vector3.Distance(childAnchorW, parentAnchorW) * 1000f;
                if (stretchMm > _current.maxJointStretchMm) _current.maxJointStretchMm = stretchMm;
            }
        }
        _current.finalKineticEnergyJ = ke;

        if (_phase == Phase.T2_Drop && !_impactRecorded && _current.maxPenetrationMm > 0.5f)
        {
            _impactRecorded = true;
            _current.measuredImpactVelY = GetLinearVelocity(_pelvis).y;
        }

        if (_phase == Phase.T3_Strike && _impactor != null)
        {
            if (_impactor.transform.position.x > _thorax.worldCenterOfMass.x + 0.5f && _impactorStartX < _thorax.worldCenterOfMass.x)
            {
                _current.impactorTunneled = true;
            }
        }

        if (_phase == Phase.T4_Lift && _leftHand != null && _rightHand != null)
        {
            Vector3 targetL = new Vector3(-0.22f, 2.0f, 0f);
            Vector3 targetR = new Vector3(0.22f, 2.0f, 0f);
            float kp = 1500f;
            float kd = 120f;
            Vector3 fL = kp * (targetL - _leftHand.worldCenterOfMass) - kd * GetLinearVelocity(_leftHand);
            Vector3 fR = kp * (targetR - _rightHand.worldCenterOfMass) - kd * GetLinearVelocity(_rightHand);
            _leftHand.AddForce(fL, ForceMode.Force);
            _rightHand.AddForce(fR, ForceMode.Force);
            _current.staticReactionForceN = fL.y + fR.y;
        }

        float targetDur = _phase == Phase.T2_Drop ? 2.5f : (_phase == Phase.T3_Strike ? 1.0f : 2.0f);
        if (_phaseElapsed >= targetDur)
        {
            _current.durationSec = _phaseElapsed;
            _current.fixedSteps = _phaseSteps;
            FinalizeFrameMetrics(_current);
            _export.phases.Add(_current);

            if (_phase == Phase.T1_Stand) StartPhase(Phase.T2_Drop);
            else if (_phase == Phase.T2_Drop) StartPhase(Phase.T3_Strike);
            else if (_phase == Phase.T3_Strike) StartPhase(Phase.T4_Lift);
            else StartPhase(Phase.Done);
        }
    }

    private void OnGUI()
    {
        if (!showOverlay) return;
        GUILayout.BeginArea(new Rect(12, 12, 380, 140), GUI.skin.box);
        GUILayout.Label($"HUMAN-001 WebGL Benchmark v0.2.1 | Phase: {_phase}");
        if (_phase == Phase.Done)
        {
            GUILayout.Label("Status: COMPLETE (JSON printed to Console & Inspector)");
            if (GUILayout.Button("Copy JSON to Clipboard"))
            {
                GUIUtility.systemCopyBuffer = lastJsonExport;
            }
            if (GUILayout.Button("Re-Run Benchmark"))
            {
                _export.phases.Clear();
                StartPhase(Phase.T1_Stand);
            }
        }
        else if (_current != null)
        {
            GUILayout.Label($"t={_phaseElapsed:F2}s | Pen={_current.maxPenetrationMm:F2}mm | Stretch={_current.maxJointStretchMm:F2}mm | NaN={_current.nanInfCount}");
        }
        GUILayout.EndArea();
    }

    private void FinalizeFrameMetrics(BenchmarkPhaseReport rep)
    {
        if (_frameTimesMs.Count == 0) return;
        float sum = 0f;
        foreach (float f in _frameTimesMs) sum += f;
        rep.avgFrameMs = sum / _frameTimesMs.Count;
        _frameTimesMs.Sort();
        int idx = Mathf.Clamp((int)(_frameTimesMs.Count * 0.95f), 0, _frameTimesMs.Count - 1);
        rep.p95FrameMs = _frameTimesMs[idx];
    }

    private static Vector3 GetLinearVelocity(ArticulationBody ab)
    {
#if UNITY_6000_0_OR_NEWER
        return ab.linearVelocity;
#else
        return ab.velocity;
#endif
    }

    private static void SetLinearVelocity(Rigidbody rb, Vector3 v)
    {
#if UNITY_6000_0_OR_NEWER
        rb.linearVelocity = v;
#else
        rb.velocity = v;
#endif
    }

    private static bool IsFinite(Vector3 v)
    {
        return float.IsFinite(v.x) && float.IsFinite(v.y) && float.IsFinite(v.z);
    }
}
