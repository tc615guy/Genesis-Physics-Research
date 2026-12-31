using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Xml.Linq;
using Human005;
using RagdollsV1;
using UnityEngine;
using UnityEngine.Scripting;

namespace Human006
{
    [DefaultExecutionOrder(320)]
    public sealed class Human006Bootstrap : MonoBehaviour
    {
        public const float Step=1f/120f;
        public Sandbox sandbox;
        public PassiveStability stability;
        public ThrowDriver probe;
        public TextAsset passiveReference;
        [HideInInspector] public int buildSolver=-1;
        [HideInInspector] public bool interactiveControl;
        public bool Verified { get; private set; }
        public ArticulationBody[] Links { get; private set; }
        GameObject verifiedAvatar;
        readonly List<Collider> contacts=new List<Collider>();
        Baseline expected;
        double stature;
        int motorCount;
        PosturalBalanceController interactive;
        bool telemetryEnabled;
        float nextTelemetry;

        [Serializable] sealed class Baseline
        {
            public string trial,rawTraceSha256,anatomySha256,profileSha256;
            public Segment[] links;
        }
        [Serializable] sealed class Segment
        {
            public string name;
            public int dofs;
            public float mass,angularDamping,linearDamping;
            public Vector3 inertia,lowerRad,upperRad;
            public Quaternion anchor,parentAnchor;
        }
        [Serializable] sealed class StartupEvidence
        {
            public string id="H6-001", failure, platform, unity, solverEvidence, baselineTrace;
            public bool passed,selfContactEnabled,directParentContactsFiltered;
            public int solver,segments,coordinates,motors,positionIterations,velocityIterations;
            public float dt,massKg,statureM,maxDepenetrationSpeed;
        }

        void Awake()=>Physics.simulationMode=SimulationMode.Script;

        void Start()
        {
            Time.fixedDeltaTime=Step;
            Physics.defaultSolverIterations=24;
            Physics.defaultSolverVelocityIterations=12;
            try
            {
                AssertSolver();
                expected=JsonUtility.FromJson<Baseline>(passiveReference.text);
                Require(Hash(sandbox.anatomy)==expected.anatomySha256,"Anatomical XML differs from PR #17.");
                Require(Hash(stability.lab.comparison.parameters)==expected.profileSha256,"Passive profile differs from PR #17.");
                ReadDimensions();
                stability.SelectStableBody("F");
#if UNITY_EDITOR
                sandbox.ResolvePassiveGrab=stability.ResolveGrab;
#endif
                CheckAvatar();
                Verified=true;
                Publish(BuildEvidence());
                Physics.simulationMode=SimulationMode.FixedUpdate;
                if(interactiveControl)
                {
                    interactive=gameObject.AddComponent<PosturalBalanceController>();
                    interactive.lab=this;
#if UNITY_WEBGL && !UNITY_EDITOR
                    Human005Notify("h6ModesReady","true");
#endif
                }
#if UNITY_EDITOR
                string stage=Environment.GetEnvironmentVariable("H6_STAGE");
                if(stage=="Actuation")gameObject.AddComponent<ActuationChecks>().lab=this;
                if(stage=="Contact")gameObject.AddComponent<FloorContactChecks>().lab=this;
                if(stage=="Stance"||stage?.StartsWith("Quiet",StringComparison.Ordinal)==true)
                {
                    var controller=gameObject.AddComponent<PosturalBalanceController>();
                    controller.lab=this;
                    var check=gameObject.AddComponent<StandingChecks>();
                    check.lab=this;
                    check.controller=controller;
                }
                if(stage=="Weight"||stage=="WeightSlow"||stage=="WeightWrench"||stage=="WeightPose"||stage=="WeightExact"||stage=="WeightShare"||stage=="WeightServo")
                {
                    var controller=gameObject.AddComponent<PosturalBalanceController>();
                    controller.lab=this;
                    var check=gameObject.AddComponent<WeightTransferChecks>();
                    check.lab=this;
                    check.controller=controller;
                }
                if(stage=="Transition")
                {
                    var controller=gameObject.AddComponent<PosturalBalanceController>();
                    controller.lab=this;
                    var check=gameObject.AddComponent<ModeTransitionChecks>();
                    check.lab=this;
                    check.controller=controller;
                }
#endif
            }
            catch(Exception exception)
            {
                Publish(BuildEvidence(exception.Message));
                Debug.LogError("H6-001 "+exception.Message);
            }
        }

        void FixedUpdate()
        {
            if(!Verified)return;
            try
            {
                Require(Mathf.Abs(Time.fixedDeltaTime-Step)<1e-7f,"HUMAN-006 timestep changed.");
                if(!verifiedAvatar||!verifiedAvatar.activeInHierarchy)CheckAvatar();
            }
            catch(Exception exception)
            {
                Verified=false;
                Physics.simulationMode=SimulationMode.Script;
                Publish(BuildEvidence(exception.Message));
                Debug.LogError("HUMAN-006 physics blocked: "+exception.Message);
            }
        }

        void AssertSolver()
        {
#if UNITY_EDITOR
            var assets=UnityEditor.AssetDatabase.LoadAllAssetsAtPath("ProjectSettings/DynamicsManager.asset");
            var setting=new UnityEditor.SerializedObject(assets.Single()).FindProperty("m_SolverType");
            Require(setting!=null&&(setting.propertyType==UnityEditor.SerializedPropertyType.Enum?
                setting.enumValueIndex:setting.intValue)==0,"The live Editor PhysicsManager must specify PGS (0). Launch via run.ps1.");
#else
            Require(buildSolver==0,"Missing PGS build attestation. Use Human006Build.Web.");
#endif
        }

        void ReadDimensions()
        {
            var anatomy=XDocument.Parse(sandbox.anatomy.text);
            var bodies=anatomy.Root.Element("worldbody").Descendants("body").ToArray();
            motorCount=anatomy.Root.Element("actuator").Elements("motor").Count();
            Require(bodies.Length==16&&motorCount==37,"The anatomical XML requires 16 bodies and 37 motors.");
            double min=double.PositiveInfinity,max=double.NegativeInfinity;
            foreach(var body in bodies)
            {
                var geometry=body.Element("geom");
                double center=Component(geometry,"pos")+Component(body,"pos");
                for(var parent=body.Parent;parent?.Name=="body";parent=parent.Parent)center+=Component(parent,"pos");
                double half=Component(geometry,"size");
                min=Math.Min(min,center-half);
                max=Math.Max(max,center+half);
            }
            stature=max-min;
            Require(Math.Abs(stature-1.750)<=.001,"Invalid stature for H6-001.");
        }

        static double Component(XElement e,string attribute)=>double.Parse(
            e.Attribute(attribute).Value.Split(new[]{' '},StringSplitOptions.RemoveEmptyEntries)[2],CultureInfo.InvariantCulture);

        void CheckAvatar()
        {
            var avatar=GameObject.Find("V1 anatomical subject");
            Require(avatar,"The passive foundation failed to spawn.");
            verifiedAvatar=avatar;
            Links=avatar.GetComponentsInChildren<ArticulationBody>();
            Require(Links.Length==16&&expected.links.Length==16,"The runtime articular hierarchy has the wrong size.");
            Require(Mathf.Abs(Links.Sum(link=>link.mass)-75)<=.001f,"Invalid runtime mass.");
            Require(Links.Sum(link=>link.isRoot?0:link.jointType==ArticulationJointType.RevoluteJoint?1:3)==37,"Invalid number of rotational coordinates.");
            contacts.Clear();
            for(int i=0;i<Links.Length;i++)
            {
                var link=Links[i];
                var reference=expected.links[i];
                Require(link.name==reference.name&&Close(link.mass,reference.mass)&&
                    (link.inertiaTensor-reference.inertia).sqrMagnitude<1e-12f&&
                    RotationEqual(link.inertiaTensorRotation,Quaternion.identity)&&
                    RotationEqual(link.anchorRotation,reference.anchor)&&RotationEqual(link.parentAnchorRotation,reference.parentAnchor)&&
                    Close(link.angularDamping,reference.angularDamping)&&Close(link.linearDamping,reference.linearDamping),
                    "PR #17 inertia, anchor, mass or passive damping mismatch at "+link.name);
                Require(!link.immovable&&link.useGravity&&link.collisionDetectionMode==CollisionDetectionMode.Discrete&&
                    Close(link.maxDepenetrationVelocity,1)&&link.solverIterations==24&&link.solverVelocityIterations==12,
                    "PGS link settings mismatch at "+link.name);
                if(!link.isRoot)
                {
                    CheckDrive(link,link.xDrive,reference.lowerRad.x,reference.upperRad.x,link.twistLock);
                    if(reference.dofs==3)
                    {
                        CheckDrive(link,link.yDrive,reference.lowerRad.y,reference.upperRad.y,link.swingYLock);
                        CheckDrive(link,link.zDrive,reference.lowerRad.z,reference.upperRad.z,link.swingZLock);
                    }
                    else Require(link.swingYLock==ArticulationDofLock.LockedMotion&&link.swingZLock==ArticulationDofLock.LockedMotion,
                        "Revolute anatomical joint has extra freedoms at "+link.name);
                }
                contacts.Add(link.GetComponentsInChildren<Collider>().Single(c=>c.enabled&&c.attachedArticulationBody==link));
            }
            for(int a=0;a<contacts.Count;a++)
                for(int b=a+1;b<contacts.Count;b++)
                {
                    var x=Links[a].transform;
                    var y=Links[b].transform;
                    bool adjacent=x.parent==y||y.parent==x;
                    Require(!Physics.GetIgnoreLayerCollision(contacts[a].gameObject.layer,contacts[b].gameObject.layer)&&
                        Physics.GetIgnoreCollision(contacts[a],contacts[b])==adjacent,"Unexpected intra-body collision filter.");
                }
            // Keep the workshop props' per-body solver settings identical to PR #17.
            foreach(string name in new[]{"Foam block","Rubber ball","Wood block"})
            {
                var prop=GameObject.Find(name)?.GetComponent<Rigidbody>();
                if(prop){prop.solverIterations=12;prop.solverVelocityIterations=4;}
            }
        }

        static void CheckDrive(ArticulationBody link,ArticulationDrive drive,float lower,float upper,ArticulationDofLock freedom)
        {
            Require(freedom==ArticulationDofLock.LimitedMotion&&Close(drive.lowerLimit*Mathf.Deg2Rad,lower)&&
                Close(drive.upperLimit*Mathf.Deg2Rad,upper)&&drive.stiffness==0&&drive.damping==0,
                "Native anatomical hard stop or passive drive mismatch at "+link.name);
        }

        static bool Close(float a,float b)=>Mathf.Abs(a-b)<1e-6f;
        static bool RotationEqual(Quaternion a,Quaternion b)=>1-Mathf.Abs(Quaternion.Dot(a,b))<1e-6f;
        static void Require(bool condition,string message)
        {
            if(!condition)throw new InvalidOperationException(message);
        }

        static string Hash(TextAsset asset)
        {
            using(var hash=SHA256.Create())return BitConverter.ToString(hash.ComputeHash(asset.bytes)).Replace("-","").ToLowerInvariant();
        }

        StartupEvidence BuildEvidence(string failure=null)=>new StartupEvidence
        {
            failure=failure,passed=failure==null,platform=Application.platform.ToString(),unity=Application.unityVersion,
            solver=failure==null?0:-1,dt=Time.fixedDeltaTime,segments=Links?.Length??0,coordinates=failure==null?37:0,
            massKg=Links?.Sum(l=>l.mass)??0,statureM=(float)stature,motors=motorCount,
            positionIterations=Physics.defaultSolverIterations,velocityIterations=Physics.defaultSolverVelocityIterations,
            maxDepenetrationSpeed=Links?.FirstOrDefault()?.maxDepenetrationVelocity??0,selfContactEnabled=failure==null,
            directParentContactsFiltered=failure==null,baselineTrace=expected?.rawTraceSha256,
            solverEvidence=Application.isEditor?"Live Editor PhysicsManager serialized m_SolverType":
                "PGS verified in PhysicsManager before WebGL build; no player-side Unity solver-type getter"
        };

        void Publish(StartupEvidence value)
        {
            string json=JsonUtility.ToJson(value,true);
#if UNITY_WEBGL && !UNITY_EDITOR
            Human005Notify("h6Startup",json);
#endif
#if UNITY_EDITOR
            string dir=Environment.GetEnvironmentVariable("H6_RUN_DIR");
            if(!string.IsNullOrEmpty(dir))File.WriteAllText(Path.Combine(dir,"H6-001-editor.json"),json);
#endif
        }

        [Preserve] public void ResetHuman006()
        {
            if(!Verified)return;
            if(interactive)ResetStanding(0);
            else stability.SelectStableBody("F");
        }

        public void ResetStanding(float initialLean)
        {
            if(!Verified)return;
            sandbox.NextSpawnStandingLean=initialLean;
            stability.SelectStableBody("F");
            CheckAvatar();
        }

        [Preserve] public void SetHuman006Mode(string name)
        {
            if(!Verified||!Enum.TryParse(name,out PosturalBalanceController.BodyMode mode))return;
            if(interactive)interactive.SetMode(mode);
            else if(mode!=PosturalBalanceController.BodyMode.Passive)return;
#if UNITY_WEBGL && !UNITY_EDITOR
            Human005Notify("h6Mode",JsonUtility.ToJson(new ModeNotice{mode=mode.ToString()}));
#endif
        }

        [Preserve] public void SetHuman006Activation(string value)
        {
            if(interactive&&float.TryParse(value,NumberStyles.Float,CultureInfo.InvariantCulture,out float activation)&&float.IsFinite(activation))
                interactive.SetAuthority(activation);
        }

        [Preserve] public void SetHuman006Telemetry(string value)=>telemetryEnabled=value=="on";

        [Preserve] public void RunHuman006Quiet(string value)
        {
#if UNITY_WEBGL && !UNITY_EDITOR
            if(!interactive||!Application.absoluteURL.Contains("measure=1")||GetComponent<StandingChecks>()||
                !int.TryParse(value,out int seconds)||(seconds!=10&&seconds!=30&&seconds!=60))return;
            var trial=gameObject.AddComponent<StandingChecks>();
            trial.lab=this;trial.controller=interactive;
            Human005Notify("h6Mode","{\"mode\":\"Active\"}");
            trial.StartCoroutine(trial.Execute(seconds,true,1,(json,passed)=>{
                Human005Notify("h6Quiet",json);
                Destroy(trial);
            }));
#endif
        }

        void Update()
        {
#if UNITY_WEBGL && !UNITY_EDITOR
            if(!telemetryEnabled||!interactive||interactive.Bank==null||Time.unscaledTime<nextTelemetry)return;
            nextTelemetry=Time.unscaledTime+.12f;
            var state=interactive.Current;
            var energy=interactive.Ledger.Current;
            Human005Notify("h6Telemetry",JsonUtility.ToJson(new Status{
                grfLeft=interactive.Left.Force.y,grfRight=interactive.Right.Force.y,cop=state.Cop,xcom=state.XCom,
                margin=state.Margin,work=energy.unassignedWork,penetration=energy.penetrationM,
                activations=interactive.Bank.Agonist,opposingActivations=interactive.Bank.Antagonist,activeTorques=interactive.Bank.Applied
            }));
#endif
        }

#if UNITY_WEBGL && !UNITY_EDITOR
        [Serializable] sealed class ModeNotice { public string mode; }
        [Serializable] sealed class Status
        {
            public float grfLeft,grfRight,margin,work,penetration;
            public Vector2 cop,xcom;
            public float[] activations,opposingActivations,activeTorques;
        }
        [DllImport("__Internal")] static extern void Human005Notify(string channel,string json);
#endif
    }
}
