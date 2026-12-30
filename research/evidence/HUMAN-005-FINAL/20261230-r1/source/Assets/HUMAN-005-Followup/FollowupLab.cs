using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using RagdollsV1;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.Scripting;

namespace Human005
{
    [DefaultExecutionOrder(300)]
    public sealed class FollowupLab : MonoBehaviour
    {
        public ComparisonLab comparison;
        public Sandbox sandbox;
        public AnatomicalJointFrames frames;
        PassiveProfile profile;
        List<LiveStep> live;
        int mode;
        int gestureTick;
        Gesture gesture;
        ArticulationBody gesturePelvis,gestureHand,gestureFoot;
        SagittalJoint[] gestureLegs;
        public string Evidence {get;private set;}
        public string LiveA {get;private set;}
        public string LiveB {get;private set;}
        public string LiveHistorical {get;private set;}

        [Serializable] sealed class EvidencePacket
        {
            public string platform,unity;
            public List<HipProbe.Trace> hipProbes=new List<HipProbe.Trace>();
            public List<ReleaseTrace> releases=new List<ReleaseTrace>();
            public List<InertiaCheck> inertias=new List<InertiaCheck>();
            public List<AxisAudit.Coordinate> coordinateAudit;
        }
        [Serializable] sealed class InertiaCheck
        {
            public string segment;
            public float mass,length;
            public Vector3 center,tensor,measuredTensor;
            public Quaternion tensorRotation;
        }
        [Serializable] sealed class LiveEvidence
        {
            public string platform,unity;
            public bool experimental,corrected;
            public List<LiveStep> steps;
        }
        [Serializable] struct LiveStep
        {
            public float time;
            public Vector3 clinicalAngles,clinicalRates,calculatedMoments;
            public Vector3 leftThighExpected,leftThighObserved,rightThighExpected,rightThighObserved,pelvisExpected,pelvisObserved;
            public float generalizedPower,worldPairPower,accumulatedWorldPower;
        }
        [Serializable] sealed class Gesture
        {
            public bool experimental;
            public float dt;
            public Vector2 origin;
            public List<GestureStep> frames=new List<GestureStep>();
        }
        [Serializable] struct GestureStep
        {
            public int step;
            public Vector2 pointer;
            public Vector3 pelvis,hand,foot,leftClinicalDeg,rightClinicalDeg;
        }

#if UNITY_WEBGL && !UNITY_EDITOR
        [DllImport("__Internal")] static extern void Human005Notify(string channel,string json);
#endif
        static void Send(string key,string payload)
        {
#if UNITY_WEBGL && !UNITY_EDITOR
            Human005Notify(key,payload);
#endif
        }

        void Start(){profile=JsonUtility.FromJson<PassiveProfile>(comparison.parameters.text);}

        [Preserve] public void SelectFollowupBody(string body)
        {
            gesture=null;
            frames.corrected=body=="experimental";
            comparison.SelectBody(body=="original"?"original":"experimental");
            frames.Refresh();
        }

        [Preserve] public void RepeatFollowupLift()
        {
            comparison.ResetBody();
            sandbox.Command("grab");
            var avatar=GameObject.Find("V1 anatomical subject");
            var links=avatar.GetComponentsInChildren<ArticulationBody>();
            gesturePelvis=links[0];
            gestureHand=Array.Find(links,x=>x.name=="hand_L");
            gestureFoot=Array.Find(links,x=>x.name=="foot_R");
            gestureLegs=new SagittalJoint[6];
            for(int n=0;n<6;n++)
            {
                string s=n<3?"_L":"_R";
                string prefix=n%3==0?"thigh":n%3==1?"shank":"foot";
                gestureLegs[n]=new SagittalJoint(Array.Find(links,x=>x.name==prefix+s),n%3==1?1:-1);
            }
            gesture=new Gesture{experimental=frames.corrected,dt=Time.fixedDeltaTime,
                origin=sandbox.view.WorldToViewportPoint(gestureHand.worldCenterOfMass)};
            gestureTick=0;
            frames.Refresh();
        }

        void UpdateGesture()
        {
            if(gesture==null)return;
            if(!gestureHand.gameObject.activeInHierarchy)
            {
                gesture=null;
                return;
            }
            int grip=Mathf.RoundToInt(1.1f/gesture.dt);
            int release=Mathf.RoundToInt(1.7f/gesture.dt);
            int end=Mathf.RoundToInt(2.8f/gesture.dt);
            var high=new Vector2(gesture.origin.x,.91f);
            var point=gestureTick<=grip?Vector2.Lerp(gesture.origin,high,gestureTick/(float)grip):
                Vector2.Lerp(high,new Vector2(.46f,.90f),(gestureTick-grip)/(float)(release-grip));
            if(gestureTick<=release)
            {
                string action=gestureTick==0?"down":gestureTick==release?"up":"move";
                sandbox.Pointer(FormattableString.Invariant($"{action},{point.x:R},{point.y:R}"));
            }
            int cadence=Mathf.RoundToInt((1f/30)/gesture.dt);
            if(gestureTick%cadence==0)
            {
                foreach(var link in gestureLegs)link.Read();
                gesture.frames.Add(new GestureStep{step=gestureTick,pointer=point,pelvis=gesturePelvis.transform.position,
                    hand=gestureHand.worldCenterOfMass,foot=gestureFoot.worldCenterOfMass,
                    leftClinicalDeg=new Vector3(gestureLegs[0].Angle,gestureLegs[1].Angle,gestureLegs[2].Angle)*Mathf.Rad2Deg,
                    rightClinicalDeg=new Vector3(gestureLegs[3].Angle,gestureLegs[4].Angle,gestureLegs[5].Angle)*Mathf.Rad2Deg});
            }
            if(++gestureTick<=end)return;
            Send("demo",JsonUtility.ToJson(gesture));
            gesture=null;
        }

        [Preserve] public void MeasureLiveHip(string body)
        {
            mode=body=="experimental"?2:body=="historical"?3:1;
            SelectFollowupBody(body);
            live=new List<LiveStep>(48);
        }

        void FixedUpdate()
        {
            UpdateGesture();
            if(live==null)return;
            var avatar=GameObject.Find("V1 anatomical subject");
            if(!avatar)return;
            var pelvis=avatar.GetComponentInChildren<ArticulationBody>();
            float dt=Time.fixedDeltaTime;
            var result=new LiveStep{time=live.Count*dt,pelvisObserved=pelvis.GetAccumulatedTorque(dt)};
            for(int side=0;side<2;side++)
            {
                string s=side==0?"_L":"_R";
                var thigh=pelvis.transform.Find("thigh"+s).GetComponent<ArticulationBody>();
                var shin=thigh.transform.Find("shank"+s).GetComponent<ArticulationBody>();
                var foot=shin.transform.Find("foot"+s).GetComponent<ArticulationBody>();
                var hipJoint=new SagittalJoint(thigh,-1);
                var kneeJoint=new SagittalJoint(shin,1);
                var ankleJoint=new SagittalJoint(foot,-1);
                hipJoint.Read();kneeJoint.Read();ankleJoint.Read();
                Vector3 tau=mode!=1?profile.ElasticMoment(hipJoint.Angle,kneeJoint.Angle,ankleJoint.Angle,out _):Vector3.zero;
                tau.y-=mode!=1?(float)profile.kneeDamping*kneeJoint.Velocity:0;
                Vector3 hipTorque=HipProbe.Gradient(thigh,-1)*tau.x;
                Vector3 kneeTorque=HipProbe.Gradient(shin,1)*tau.y;
                Vector3 ankleTorque=HipProbe.Gradient(foot,-1)*tau.z;
                Vector3 thighTorque=hipTorque-kneeTorque;
                result.generalizedPower+=tau.x*hipJoint.Velocity+tau.y*kneeJoint.Velocity+tau.z*ankleJoint.Velocity;
                result.worldPairPower+=Vector3.Dot(hipTorque,thigh.angularVelocity-pelvis.angularVelocity)+
                    Vector3.Dot(kneeTorque,shin.angularVelocity-thigh.angularVelocity)+
                    Vector3.Dot(ankleTorque,foot.angularVelocity-shin.angularVelocity);
                result.accumulatedWorldPower+=Vector3.Dot(thigh.GetAccumulatedTorque(dt),thigh.angularVelocity)+
                    Vector3.Dot(shin.GetAccumulatedTorque(dt),shin.angularVelocity)+Vector3.Dot(foot.GetAccumulatedTorque(dt),foot.angularVelocity);
                result.pelvisExpected-=hipTorque;
                if(side==0)
                {
                    result.clinicalAngles=new Vector3(hipJoint.Angle,kneeJoint.Angle,ankleJoint.Angle);
                    result.clinicalRates=new Vector3(hipJoint.Velocity,kneeJoint.Velocity,ankleJoint.Velocity);
                    result.calculatedMoments=tau;
                    result.leftThighExpected=thighTorque;
                    result.leftThighObserved=thigh.GetAccumulatedTorque(dt);
                }
                else
                {
                    result.rightThighExpected=thighTorque;
                    result.rightThighObserved=thigh.GetAccumulatedTorque(dt);
                }
            }
            result.accumulatedWorldPower+=Vector3.Dot(result.pelvisObserved,pelvis.angularVelocity);
            live.Add(result);
            if(live.Count<Mathf.RoundToInt(.4f/dt))return;
            var evidence=JsonUtility.ToJson(new LiveEvidence{steps=live,experimental=mode!=1,corrected=mode==2,
                platform=Application.platform.ToString(),unity=Application.unityVersion});
            if(mode==2)LiveB=evidence;else if(mode==3)LiveHistorical=evidence;else LiveA=evidence;
            live=null;
            Send(mode==2?"followupB":mode==3?"followupHistorical":"followupA",evidence);
        }

        [Preserve] public void RunFollowup()
        {
            var output=new EvidencePacket{platform=Application.platform.ToString(),unity=Application.unityVersion};
            var scene=SceneManager.CreateScene("HUMAN-005 follow-up fixture",new CreateSceneParameters(LocalPhysicsMode.Physics3D));
            var material=new PhysicsMaterial("Follow-up fixture");
            Vector3 gravity=Physics.gravity;
            try
            {
                Physics.gravity=Vector3.down*(float)ReleaseModel.G;
                output.hipProbes.Add(HipProbe.Run(scene,sandbox.anatomy,material,profile,"historical six-step reconstruction",1,6,8,false,true,false));
                output.hipProbes.Add(HipProbe.Run(scene,sandbox.anatomy,material,profile,"warmup only",8,6,8,false,true,false));
                output.hipProbes.Add(HipProbe.Run(scene,sandbox.anatomy,material,profile,"reinsert only",1,6,8,true,true,false));
                output.hipProbes.Add(HipProbe.Run(scene,sandbox.anatomy,material,profile,"positive fixed-root pulse",8,24,8,true,true,false));
                output.hipProbes.Add(HipProbe.Run(scene,sandbox.anatomy,material,profile,"negative fixed-root pulse",8,24,-8,true,true,false));
                output.hipProbes.Add(HipProbe.Run(scene,sandbox.anatomy,material,profile,"zero fixed-root control",8,24,0,true,true,false));
                output.hipProbes.Add(HipProbe.Run(scene,sandbox.anatomy,material,profile,"positive free-root pulse",8,24,8,true,false,false));
                output.hipProbes.Add(HipProbe.Run(scene,sandbox.anatomy,material,profile,"B profile hip-only pulse",8,24,0,true,true,true));
                output.hipProbes.Add(HipProbe.Run(scene,sandbox.anatomy,material,profile,"corrected B positive pulse",1,6,8,true,true,true,true));
                output.hipProbes.Add(HipProbe.Run(scene,sandbox.anatomy,material,profile,"corrected B negative pulse",1,6,-8,true,true,true,true));
                output.hipProbes.Add(HipProbe.Run(scene,sandbox.anatomy,material,profile,"corrected B profile hip-only pulse",8,24,0,true,true,true,true));
                output.coordinateAudit=AxisAudit.Run(scene,sandbox.anatomy,material,profile);
                var body=new ReconciledBody(sandbox.anatomy,material);
                SceneManager.MoveGameObjectToScene(body.root,scene);
                foreach(var link in body.links.Values)
                {
                    profile.ApplyAnatomy(link);
                    output.inertias.Add(SnapshotInertia(link));
                }
                var shank=body.links["shank_L"];
                var foot=body.links["foot_L"];
                var a=shank.worldCenterOfMass-shank.transform.position;
                var b=foot.worldCenterOfMass-shank.transform.position;
                a.x=b.x=0;
                double mass=shank.mass+foot.mass;
                double radius=(shank.mass*a+foot.mass*b).magnitude/mass;
                double inertia=shank.inertiaTensor.x+foot.inertiaTensor.x+shank.mass*a.sqrMagnitude+foot.mass*b.sqrMagnitude;
                body.root.SetActive(false);
                foreach(var check in output.inertias)AuditInertia(scene,check);
                var model=new ReleaseModel(profile,mass,radius,inertia);
                foreach(var method in new[]{"lagged","midpoint"})
                foreach(int substeps in new[]{1,4,8})
                {
                    output.releases.Add(ReleaseIntegrator.Simulate(model,Setup("legacy posture, undamped",method,substeps,true,false)));
                    output.releases.Add(ReleaseIntegrator.Simulate(model,Setup("measured posture, undamped",method,substeps,false,false)));
                }
                foreach(var label in new[]{"lagged","midpoint-sampled"})
                foreach(int substeps in new[]{1,4,8})
                {
                    output.releases.Add(NativeRelease.Run(scene,model,Setup("legacy posture, damped",label,substeps,true,true)));
                    output.releases.Add(NativeRelease.Run(scene,model,Setup("measured posture, undamped",label,substeps,false,false)));
                }
                foreach(bool damped in new[]{false,true})
                {
                    string label=damped?"measured posture, published b sensitivity":"measured posture, zero viscosity";
                    output.releases.Add(NativeRelease.Run(scene,model,Setup(label,"lagged",4,false,damped)));
                    output.releases.Add(ReleaseIntegrator.Simulate(model,Setup(label,"midpoint",4,false,damped)));
                }
                var forced=Setup("external-work check","midpoint",4,false,true);
                forced.push=4;forced.pushUntil=.25;
                output.releases.Add(ReleaseIntegrator.Simulate(model,forced));
                forced=Setup("external-work check","midpoint-sampled",4,false,true);
                forced.push=4;forced.pushUntil=.25;
                output.releases.Add(NativeRelease.Run(scene,model,forced));
                foreach(bool limit in new[]{true,false})
                {
                    var stop=new ReleaseSpec{name=limit?"matched impulse, 135° stop":"matched impulse, 170° control",
                        method="lagged",stepsOverride=1,initial=134,initialVelocity=3,max=limit?135:170,pitch=-90};
                    output.releases.Add(NativeRelease.Run(scene,model,stop));
                }
            }
            finally
            {
                Physics.gravity=gravity;
                SceneManager.UnloadSceneAsync(scene);
                Destroy(material);
            }
            Evidence=JsonUtility.ToJson(output);
            Send("followup",Evidence);
        }

        ReleaseSpec Setup(string name,string method,int substeps,bool legacy,bool damped) =>
            new ReleaseSpec{name=name,method=method,substeps=substeps,hip=legacy?90:45,ankle=0,pitch=legacy?-90:-62,
                initial=legacy?0:45,elastic=true,measuredSlice=!legacy,viscous=damped?profile.kneeDamping:0,angular=legacy&&damped?.09:0};

        static InertiaCheck SnapshotInertia(ArticulationBody original)
        {
            var box=original.GetComponentInChildren<BoxCollider>();
            bool foot=PassiveProfile.SegmentType(original.name)=="foot";
            return new InertiaCheck{segment=original.name,mass=original.mass,length=foot?box.size.z:box.size.y,
                center=original.centerOfMass,tensor=original.inertiaTensor,tensorRotation=original.inertiaTensorRotation};
        }

        static void AuditInertia(Scene scene,InertiaCheck check)
        {
            const float dt=1f/120, impulseTorque=.03f;
            for(int axis=0;axis<3;axis++)
            {
                var go=new GameObject("Free inertia probe "+check.segment);
                SceneManager.MoveGameObjectToScene(go,scene);
                var body=go.AddComponent<ArticulationBody>();
                body.useGravity=false;body.angularDamping=0;body.linearDamping=0;body.sleepThreshold=0;
                body.mass=check.mass;body.automaticCenterOfMass=false;body.centerOfMass=check.center;
                body.automaticInertiaTensor=false;body.inertiaTensor=check.tensor;body.inertiaTensorRotation=check.tensorRotation;
                Vector3 direction=Vector3.zero;
                direction[axis]=1;
                body.AddTorque(direction*impulseTorque,ForceMode.Force);
                scene.GetPhysicsScene().Simulate(dt);
                float delta=Vector3.Dot(body.angularVelocity,direction);
                check.measuredTensor[axis]=Mathf.Abs(delta)>1e-10f?impulseTorque*dt/delta:-1;
                go.SetActive(false);
            }
        }
    }
}
