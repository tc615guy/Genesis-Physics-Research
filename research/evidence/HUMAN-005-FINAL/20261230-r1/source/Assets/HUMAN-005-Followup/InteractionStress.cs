using System;
using System.Collections.Generic;
using RagdollsV1;
using UnityEngine;
using UnityEngine.Scripting;

namespace Human005
{
    [DefaultExecutionOrder(290)]
    public sealed class InteractionStress : MonoBehaviour
    {
        public FollowupLab lab;
        public Sandbox sandbox;
        [SerializeField] int normalHz=480;
        int step;
        float rate;
        Vector2 origin;
        Result run;
        ArticulationBody[] links;
        public string Evidence {get;private set;}

        [Serializable] sealed class Result
        {
            public float hz, dt;
            public string failure;
            public List<Sample> frames=new List<Sample>();
        }
        [Serializable] struct Sample
        {
            public float t,maxAngularRadPerSec,maxLinearMPerSec,pelvisY;
            public string fastestLink;
            public Vector3 reducedAngle,worldPosition;
        }

        void Start(){Time.fixedDeltaTime=1f/normalHz;}

        [Preserve] public void SetRate(string selection)
        {
            if (int.TryParse(selection,out int hz)&&(hz==120||hz==240||hz==480))
                Time.fixedDeltaTime=1f/hz;
        }

        [Preserve] public void StartAnkleStress(string hz)
        {
            SetRate(hz);
            rate=1f/Time.fixedDeltaTime;
            lab.SelectFollowupBody("experimental");
            sandbox.Command("grab");
            var avatar=GameObject.Find("V1 anatomical subject");
            links=avatar.GetComponentsInChildren<ArticulationBody>();
            Evidence=null;
            run=new Result{dt=Time.fixedDeltaTime,hz=rate};
            step=0;
        }

        void FixedUpdate()
        {
            if(run==null)return;
            float time=step++/rate;
            const float take=1.4f,lift=.23f,hold=.52f;
            float release=take+lift+hold;
            const float settle=.60f;
            int begin=Mathf.RoundToInt(take*rate);
            int end=Mathf.RoundToInt(release*rate);
            if(step-1==begin)
            {
                var foot=Array.Find(links,b=>b.name=="foot_R");
                origin=sandbox.view.WorldToViewportPoint(foot.worldCenterOfMass);
            }
            if(step-1>=begin&&step-1<=end)
            {
                string message=step-1==begin?"down":step-1==end?"up":"move";
                Vector2 uv=Vector2.Lerp(origin,new Vector2(origin.x,.938f),Mathf.Clamp01((time-take)/lift));
                sandbox.Pointer(FormattableString.Invariant($"{message},{uv.x:R},{uv.y:R}"));
            }

            var frame=new Sample{t=time,pelvisY=links[0].transform.position.y};
            foreach(var link in links)
            {
                Vector3 position=link.transform.position;
                Vector3 velocity=link.linearVelocity;
                Vector3 angular=link.angularVelocity;
                if(!Finite(position)||!Finite(velocity)||!Finite(angular)||
                    position.sqrMagnitude>1e5f||angular.sqrMagnitude>1e8f||velocity.sqrMagnitude>1e8f)
                {
                    run.failure=FormattableString.Invariant($"{link.name} at {time:F5} s, position={position}, velocity={velocity}, angular={angular}");
                    End();
                    return;
                }
                frame.maxLinearMPerSec=Mathf.Max(frame.maxLinearMPerSec,velocity.magnitude);
                if(angular.magnitude<=frame.maxAngularRadPerSec)continue;
                frame.fastestLink=link.name;
                frame.maxAngularRadPerSec=angular.magnitude;
                frame.worldPosition=position;
                var q=link.jointPosition;
                frame.reducedAngle=new Vector3(q.dofCount>0?q[0]:0,q.dofCount>1?q[1]:0,q.dofCount>2?q[2]:0);
            }
            run.frames.Add(frame);
            if(time>=release+settle)End();
        }

        void End()
        {
            Evidence=JsonUtility.ToJson(run,true);
            run=null;
        }

        static bool Finite(Vector3 v) =>
            !(float.IsNaN(v.x)||float.IsInfinity(v.x)||float.IsNaN(v.y)||float.IsInfinity(v.y)||float.IsNaN(v.z)||float.IsInfinity(v.z));
    }
}
