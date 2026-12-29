// GENESIS BRAIN OMEGA — HUMAN-002C (Phase: Observational Corrective-Step Diagnosis)
// File: Human002CTraceRecorder.cs
// Version: 0.1.0
//
// PURPOSE:
//   Purely observational, read-only 120 Hz FixedUpdate telemetry recorder for the
//   existing 25 N*s HUMAN-002 corrective-step trial.
//   Does NOT modify any joint drive, stiffness, damping, forceLimit, physics
//   setting, acceptance threshold, or transform.
//   Buffers all frames in memory and writes JSON + CSV ONLY when FinalizeAndWrite()
//   is called after the trial finishes, avoiding disk I/O jitter during simulation.
//
// UNITY TARGET:
//   Unity 6000.7.1f1 (uses ArticulationBody.linearVelocity & angularVelocity).
//   Compatible with Human002Balance.cs via explicit read-only snapshot structs.

using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Text;
using UnityEngine;

[Serializable]
public struct H2CJointSample
{
    public string jointName;
    public float angleDeg;              // measured reduced-coord angle converted to deg
    public float angleRad;              // measured reduced-coord angle in rad
    public float targetDeg;             // configured/commanded drive target in deg
    public float stiffness;             // configured drive stiffness
    public float damping;               // configured drive damping
    public float forceLimit;            // configured drive forceLimit (Nm)
    public float estimatedTorqueNm;     // DERIVED clamped-PD estimate (NOT solver actuator torque)
    public bool saturated;              // DERIVED |estimatedTorqueNm| >= 0.99 * forceLimit
}

[Serializable]
public struct H2CEventRecord
{
    public int fixedStep;
    public float simTimeSec;
    public string eventType;            // STEP_TRIGGER | LIFTOFF | TOUCHDOWN | TIMEOUT | FALL | STATE_CHANGE | CONTACT_EDGE
    public string detail;
}

[Serializable]
public struct H2CFootSnapshot
{
    public Vector3 position;
    public Quaternion rotation;
    public Vector3 eulerDeg;
    public Vector3 linearVelocity;
    public Vector3 angularVelocity;
    public bool rawContact;
    public Vector3 contactImpulseNs;    // MEASURED sum of Collision.impulse accumulated this FixedUpdate
    public int contactPointCount;
}

[Serializable]
public struct H2CStepFrame
{
    public int fixedStep;
    public float simTimeSec;
    public string controllerState;

    // MEASURED / RUNTIME STATE
    public Vector3 comPos;
    public Vector3 comVel;
    public Vector2 runtimeCapturePointXZ;
    public bool supportHullValid;
    public float captureMarginM;        // -1 sentinel when hull has < 3 vertices (NOT physical -1 m!)
    public List<Vector2> supportPolygonXZ;

    public H2CFootSnapshot leftFoot;
    public H2CFootSnapshot rightFoot;

    public Vector3 pelvisPos;
    public Quaternion pelvisRot;
    public Vector3 pelvisEulerDeg;
    public Vector3 pelvisAngularVel;

    // PLANNED STEP PARAMETERS (from controller state, read-only)
    public string selectedSwingSide;    // "NONE" | "LEFT" | "RIGHT"
    public bool hasStepPlan;
    public Vector3 stepOrigin;
    public Vector3 stepTarget;
    public float swingClearanceM;       // foot-center Y delta vs step-start foot-center Y

    // JOINT TELEMETRY (stance + key joints)
    public List<H2CJointSample> joints;
    public float kineticEnergyJ;
    public float cumulativePosWorkJ;    // DERIVED integral from controller
}

[Serializable]
public class H2CFieldProvenance
{
    public string[] measured = new[]
    {
        "fixedStep", "simTimeSec", "comPos", "comVel", "leftFoot.*", "rightFoot.*",
        "pelvisPos", "pelvisRot", "pelvisAngularVel", "rawContact", "contactImpulseNs",
        "contactPointCount", "joint.angleRad", "joint.angleDeg"
    };
    public string[] configured = new[]
    {
        "physics.fixedDeltaTime", "physics.gravity", "physics.floorFriction",
        "joint.stiffness", "joint.damping", "joint.forceLimit", "testImpulseNs"
    };
    public string[] derived = new[]
    {
        "runtimeCapturePointXZ", "supportPolygonXZ", "captureMarginM (-1 sentinel if <3 verts)",
        "swingClearanceM (foot-center delta)", "joint.estimatedTorqueNm (clamped PD)",
        "joint.saturated", "kineticEnergyJ", "cumulativePosWorkJ"
    };
    public string[] unavailable = new[]
    {
        "direct_physx_internal_solver_actuator_torque_Nm",
        "per_contact_sub_point_load_distribution_when_unavailable",
        "metabolic_energy_cost_J"
    };
}

[Serializable]
public class H2CTraceExport
{
    public string schema = "ragdolls.human002c_step_trace.v0_1";
    public string experiment = "HUMAN-002C_CorrectiveStep_25Ns_Diagnostic";
    public string unityVersion;
    public string platform;
    public float fixedDeltaTime;
    public int defaultSolverIterations;
    public int defaultSolverVelocityIterations;
    public Vector3 gravity;
    public float testImpulseNs;
    public string notes = "READ-ONLY OBSERVATIONAL TRACE. Zero controller, gain, or threshold modifications.";
    public H2CFieldProvenance provenance = new H2CFieldProvenance();

    // Summary fields for baseline-equivalence comparison vs archived human002-editor.json
    public int attemptedSteps;
    public int landedSteps;
    public float minPelvisHeightM = float.MaxValue;
    public float finalPelvisHeightM;
    public float maxSwingClearanceM;

    public List<H2CEventRecord> events = new List<H2CEventRecord>();
    public List<H2CStepFrame> frames = new List<H2CStepFrame>();
}

/// <summary>
/// Attach a single read-only contact impulse accumulator to each foot ArticulationBody
/// (NOT the child visual/collider object!). Does not modify contacts or forces.
/// </summary>
public class Human002CFootProbe : MonoBehaviour
{
    [HideInInspector] public bool rawContactThisStep;
    [HideInInspector] public Vector3 impulseSumNs;
    [HideInInspector] public int contactCount;

    public void BeginFixedStep()
    {
        rawContactThisStep = false;
        impulseSumNs = Vector3.zero;
        contactCount = 0;
    }

    private void OnCollisionStay(Collision collision) => Accumulate(collision);
    private void OnCollisionEnter(Collision collision) => Accumulate(collision);

    private void Accumulate(Collision collision)
    {
        rawContactThisStep = true;
        impulseSumNs += collision.impulse;
        contactCount += collision.contactCount;
    }
}

/// <summary>
/// Observational-only recorder. Call BeginTrial(), RecordFrame() inside FixedUpdate
/// AFTER reading the state used by the controller (without changing any target),
/// RecordEvent() on controller state changes, and FinalizeAndWrite() after the trial.
/// </summary>
public class Human002CTraceRecorder : MonoBehaviour
{
    private H2CTraceExport _export;
    private int _stepIndex;
    private string _prevState = "";
    private bool _prevLeftRaw;
    private bool _prevRightRaw;

    public void BeginTrial(float testImpulseNs = 25.0f)
    {
        _stepIndex = 0;
        _prevState = "";
        _prevLeftRaw = false;
        _prevRightRaw = false;

        _export = new H2CTraceExport
        {
            unityVersion = Application.unityVersion,
            platform = Application.platform.ToString(),
            fixedDeltaTime = Time.fixedDeltaTime,
            defaultSolverIterations = Physics.defaultSolverIterations,
            defaultSolverVelocityIterations = Physics.defaultSolverVelocityIterations,
            gravity = Physics.gravity,
            testImpulseNs = testImpulseNs,
            frames = new List<H2CStepFrame>(1024),
            events = new List<H2CEventRecord>(64)
        };
    }

    public void RecordEvent(float simTimeSec, string eventType, string detail)
    {
        if (_export == null) return;
        _export.events.Add(new H2CEventRecord
        {
            fixedStep = _stepIndex,
            simTimeSec = simTimeSec,
            eventType = eventType,
            detail = detail
        });
    }

    public void RecordFrame(H2CStepFrame frame, int attemptedSteps, int landedSteps)
    {
        if (_export == null) return;

        frame.fixedStep = _stepIndex;

        if (!string.Equals(frame.controllerState, _prevState, StringComparison.Ordinal))
        {
            RecordEvent(frame.simTimeSec, "STATE_CHANGE", $"{_prevState}->{frame.controllerState}");
            _prevState = frame.controllerState;
        }

        if (_stepIndex > 0)
        {
            if (frame.leftFoot.rawContact != _prevLeftRaw)
                RecordEvent(frame.simTimeSec, "CONTACT_EDGE", $"LEFT:{(_prevLeftRaw ? "1->0" : "0->1")}");
            if (frame.rightFoot.rawContact != _prevRightRaw)
                RecordEvent(frame.simTimeSec, "CONTACT_EDGE", $"RIGHT:{(_prevRightRaw ? "1->0" : "0->1")}");
        }
        _prevLeftRaw = frame.leftFoot.rawContact;
        _prevRightRaw = frame.rightFoot.rawContact;

        if (frame.pelvisPos.y < _export.minPelvisHeightM) _export.minPelvisHeightM = frame.pelvisPos.y;
        _export.finalPelvisHeightM = frame.pelvisPos.y;
        if (frame.swingClearanceM > _export.maxSwingClearanceM) _export.maxSwingClearanceM = frame.swingClearanceM;
        _export.attemptedSteps = attemptedSteps;
        _export.landedSteps = landedSteps;

        _export.frames.Add(frame);
        _stepIndex++;
    }

    /// <summary>Helper computing clamped-PD estimate for logging only (matches controller PD sign convention).</summary>
    public static H2CJointSample EstimateJointPD(
        string jointName,
        float angleRad,
        float angularVelRadS,
        float targetDeg,
        float stiffness,
        float damping,
        float forceLimit)
    {
        float angleDeg = angleRad * Mathf.Rad2Deg;
        float rawTorque = stiffness * (targetDeg - angleDeg) * Mathf.Deg2Rad - damping * angularVelRadS;
        float clamped = Mathf.Clamp(rawTorque, -forceLimit, forceLimit);
        bool sat = forceLimit > 0f && Mathf.Abs(clamped) >= 0.99f * forceLimit;
        return new H2CJointSample
        {
            jointName = jointName,
            angleRad = angleRad,
            angleDeg = angleDeg,
            targetDeg = targetDeg,
            stiffness = stiffness,
            damping = damping,
            forceLimit = forceLimit,
            estimatedTorqueNm = clamped,
            saturated = sat
        };
    }

    public string FinalizeAndWrite(string outputDirectory, string filePrefix = "human002c_step_trace")
    {
        if (_export == null) throw new InvalidOperationException("BeginTrial() was not called.");
        Directory.CreateDirectory(outputDirectory);

        string jsonPath = Path.Combine(outputDirectory, filePrefix + ".json");
        string csvPath = Path.Combine(outputDirectory, filePrefix + ".csv");

        File.WriteAllText(jsonPath, JsonUtility.ToJson(_export, true), Encoding.UTF8);
        File.WriteAllText(csvPath, BuildCsv(_export), Encoding.UTF8);

        Debug.Log($"[HUMAN-002C TRACE SAVED] frames={_export.frames.Count} events={_export.events.Count} json={jsonPath} csv={csvPath}");
        return jsonPath;
    }

    private static string BuildCsv(H2CTraceExport ex)
    {
        var ci = CultureInfo.InvariantCulture;
        var sb = new StringBuilder(ex.frames.Count * 220);
        sb.AppendLine(string.Join(",",
            "fixedStep", "simTimeSec", "controllerState", "swingSide",
            "comX", "comY", "comZ", "velX", "velY", "velZ",
            "xcomX", "xcomZ", "hullValid", "marginM",
            "pelvisY", "pelvisEulerX", "pelvisEulerY", "pelvisEulerZ",
            "leftRaw", "leftImpY", "leftFootX", "leftFootY", "leftFootZ",
            "rightRaw", "rightImpY", "rightFootX", "rightFootY", "rightFootZ",
            "targetX", "targetZ", "swingClearanceM", "satCount", "keJ", "posWorkJ"
        ));

        foreach (var f in ex.frames)
        {
            int satCount = 0;
            if (f.joints != null)
            {
                for (int i = 0; i < f.joints.Count; i++)
                    if (f.joints[i].saturated) satCount++;
            }

            sb.AppendFormat(ci,
                "{0},{1:F5},{2},{3},{4:F5},{5:F5},{6:F5},{7:F5},{8:F5},{9:F5},{10:F5},{11:F5},{12},{13:F5},{14:F5},{15:F2},{16:F2},{17:F2},{18},{19:F4},{20:F5},{21:F5},{22:F5},{23},{24:F4},{25:F5},{26:F5},{27:F5},{28:F5},{29:F5},{30:F5},{31},{32:F4},{33:F4}\n",
                f.fixedStep, f.simTimeSec, f.controllerState, f.selectedSwingSide,
                f.comPos.x, f.comPos.y, f.comPos.z,
                f.comVel.x, f.comVel.y, f.comVel.z,
                f.runtimeCapturePointXZ.x, f.runtimeCapturePointXZ.y,
                f.supportHullValid ? 1 : 0, f.captureMarginM,
                f.pelvisPos.y, f.pelvisEulerDeg.x, f.pelvisEulerDeg.y, f.pelvisEulerDeg.z,
                f.leftFoot.rawContact ? 1 : 0, f.leftFoot.contactImpulseNs.y,
                f.leftFoot.position.x, f.leftFoot.position.y, f.leftFoot.position.z,
                f.rightFoot.rawContact ? 1 : 0, f.rightFoot.contactImpulseNs.y,
                f.rightFoot.position.x, f.rightFoot.position.y, f.rightFoot.position.z,
                f.stepTarget.x, f.stepTarget.z,
                f.swingClearanceM, satCount, f.kineticEnergyJ, f.cumulativePosWorkJ
            );
        }
        return sb.ToString();
    }
}
