using System;
using System.Collections.Generic;
using System.Globalization;
using System.Runtime.InteropServices;
using RagdollsV1;
using UnityEngine;
using UnityEngine.Scripting;

namespace Human005
{
    [DefaultExecutionOrder(200)]
    public sealed class ComparisonLab : MonoBehaviour
    {
        public Sandbox sandbox;
        public TextAsset parameters, heldout;
        PassiveProfile profile;
        ArticulationBody root;
        ArticulationBody[] links;
        readonly SagittalJoint[,] leg = new SagittalJoint[2,3];
        bool experimental;
        int generation, demoStep=-1;
        Vector2 demoOrigin;
        DemoResult demo;
        public string FixtureEvidence {get; private set;}

        [Serializable] sealed class BodyStatus {public bool experimental;public int generation;}
        [Serializable] public sealed class SegmentState
        {
            public string name;
            public float mass, length;
            public Vector3 inertia, com, x, y, z;
        }
        [Serializable] sealed class AnatomyEvidence {public bool experimental;public SegmentState[] segments;}
        [Serializable] sealed class DemoResult
        {
            public bool experimental;
            public float dt;
            public Vector2 origin;
            public List<DemoFrame> frames=new List<DemoFrame>();
        }
        [Serializable] sealed class DemoFrame
        {
            public int step;
            public Vector2 pointer;
            public Vector3 pelvis, hand, foot;
            public Vector3 leftClinicalDeg, rightClinicalDeg;
        }

#if UNITY_WEBGL && !UNITY_EDITOR
        [DllImport("__Internal")] static extern void Human005Notify(string channel,string json);
#endif
        static void Send(string channel, object result)
        {
#if UNITY_WEBGL && !UNITY_EDITOR
            Human005Notify(channel,JsonUtility.ToJson(result));
#endif
        }

        void Start()
        {
            profile=JsonUtility.FromJson<PassiveProfile>(parameters.text);
            Attach();
        }

        void FixedUpdate()
        {
            if (!root||!root.gameObject.activeInHierarchy) Attach();
            if (!root) return;
            if (demoStep>=0) ContinueDemo();
            if (!experimental) return;
            for (int side=0;side<2;side++)
            {
                Vector3 q=ClinicalAngles(side);
                Vector3 tau=profile.ElasticMoment(q.x,q.y,q.z,out _);
                leg[side,0].Apply(tau.x);
                leg[side,1].Apply(tau.y-(float)profile.kneeDamping*leg[side,1].Velocity);
                leg[side,2].Apply(tau.z);
            }
        }

        void Attach()
        {
            var body=GameObject.Find("V1 anatomical subject");
            if (!body) return;
            root=body.GetComponentInChildren<ArticulationBody>();
            links=body.GetComponentsInChildren<ArticulationBody>();
            var byName=new Dictionary<string,ArticulationBody>();
            foreach (var link in links)
            {
                byName.Add(link.name,link);
                if (experimental) profile.ApplyAnatomy(link);
            }
            for (int side=0;side<2;side++)
            {
                string suffix=side==0?"_L":"_R";
                leg[side,0]=new SagittalJoint(byName["thigh"+suffix],-1);
                leg[side,1]=new SagittalJoint(byName["shank"+suffix],1);
                leg[side,2]=new SagittalJoint(byName["foot"+suffix],-1);
            }
            generation++;
            Send("mode",new BodyStatus{experimental=experimental,generation=generation});
        }

        Vector3 ClinicalAngles(int side)
        {
            for(int axis=0;axis<3;axis++)leg[side,axis].Read();
            return new Vector3(leg[side,0].Angle,leg[side,1].Angle,leg[side,2].Angle);
        }

        [Preserve] public void SelectBody(string model)
        {
            if (model!="original"&&model!="experimental") return;
            experimental=model=="experimental";
            ResetBody();
        }

        [Preserve] public void ResetBody()
        {
            demoStep=-1;
            sandbox.Command("reset");
            Attach();
        }

        internal static SegmentState[] CaptureAnatomy(ArticulationBody[] links)
        {
            var segments=new SegmentState[links.Length];
            for(int i=0;i<links.Length;i++)
            {
                var link=links[i];
                var box=link.GetComponentInChildren<BoxCollider>();
                bool foot=PassiveProfile.SegmentType(link.name)=="foot";
                segments[i]=new SegmentState {
                    name=link.name,mass=link.mass,length=foot?box.size.z:box.size.y,
                    inertia=link.inertiaTensor,com=link.centerOfMass,
                    x=Range(link.xDrive),y=Range(link.yDrive),z=Range(link.zDrive)
                };
            }
            return segments;
        }

        static Vector3 Range(ArticulationDrive drive) => new Vector3(drive.lowerLimit,drive.upperLimit,drive.forceLimit);

        [Preserve] public void CaptureBody()
        {
            Send("anatomy",new AnatomyEvidence{experimental=experimental,segments=CaptureAnatomy(links)});
        }

        [Preserve] public void RunFixtures()
        {
            var material=new PhysicsMaterial("HUMAN-005 fixture");
            var report=Fixtures.Run(profile,sandbox.anatomy,heldout,material);
            Destroy(material);
            FixtureEvidence=JsonUtility.ToJson(report,true);
            Send("fixtures",report);
        }

        [Preserve] public void RepeatLift()
        {
            ResetBody();
            sandbox.Command("grab");
            var hand=Array.Find(links,link=>link.name=="hand_L");
            Vector3 projected=sandbox.view.WorldToViewportPoint(hand.worldCenterOfMass);
            demoOrigin=new Vector2(projected.x,projected.y);
            demo=new DemoResult{experimental=experimental,dt=Time.fixedDeltaTime,origin=demoOrigin};
            demoStep=0;
        }

        void ContinueDemo()
        {
            const int hold=132, release=204, finish=336;
            Vector2 high=new Vector2(demoOrigin.x,.91f);
            Vector2 moved=new Vector2(.46f,.9f);
            Vector2 point=demoStep<=hold?Vector2.Lerp(demoOrigin,high,demoStep/(float)hold):
                Vector2.Lerp(high,moved,(demoStep-hold)/(float)(release-hold));
            string action=demoStep==0?"down":demoStep==release?"up":"move";
            if (demoStep<=release)
                sandbox.Pointer(FormattableString.Invariant($"{action},{point.x:R},{point.y:R}"));
            if(demoStep%4==0)
            {
                demo.frames.Add(new DemoFrame{
                    step=demoStep,pointer=point,pelvis=root.transform.position,
                    hand=Array.Find(links,link=>link.name=="hand_L").worldCenterOfMass,
                    foot=leg[1,2].link.worldCenterOfMass,leftClinicalDeg=ClinicalAngles(0)*Mathf.Rad2Deg,
                    rightClinicalDeg=ClinicalAngles(1)*Mathf.Rad2Deg
                });
            }
            if(++demoStep<=finish)return;
            demoStep=-1;
            Send("demo",demo);
        }
    }
}
