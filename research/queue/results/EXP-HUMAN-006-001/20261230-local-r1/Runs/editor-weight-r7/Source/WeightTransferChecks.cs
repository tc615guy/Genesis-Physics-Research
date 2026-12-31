#if UNITY_EDITOR
using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEngine;

namespace Human006
{
    public sealed class WeightTransferChecks : MonoBehaviour
    {
        public Human006Bootstrap lab;
        public PosturalBalanceController controller;
        const float Dt=Human006Bootstrap.Step;
        static readonly string[] Names={"Left","Right","Anterior","Posterior"};

        [Serializable] sealed class Evidence
        {
            public string id="H6-008";
            public bool passed;
            public bool limitedContactWrench;
            public bool transferPose;
            public bool loadShare;
            public bool loadFeedback;
            public bool lateralCasesPassed;
            public float lateralTargetShare;
            public float rampSeconds;
            public List<Trial> trials=new List<Trial>();
        }
        [Serializable] sealed class Trial
        {
            public string direction,abort;
            public Vector2 requestedTargetM;
            public bool passed;
            public float maximumFootSlipM,maximumPenetrationM,maximumResidualJ,minimumMarginM=float.MaxValue,
                meanLeftLoaded,meanLeftReturned,meanComDisplacementM,meanCopDisplacementM;
            public List<Frame> data=new List<Frame>();
        }
        [Serializable] struct Frame
        {
            public float seconds,grfL,grfR,margin,maximumTorque,leftSlip,rightSlip,penetration,activeWork,unassignedWork;
            public Vector2 command,nominal,cop,com,xcom;
        }

        IEnumerator Start()
        {
            string stage=Environment.GetEnvironmentVariable("H6_STAGE");
            var result=new Evidence{rampSeconds=stage=="Weight"?3:6,
                limitedContactWrench=stage=="WeightWrench",transferPose=stage=="WeightPose",
                lateralTargetShare=stage=="WeightExact"||stage=="WeightShare"||stage=="WeightServo" ? .75f : .875f,
                loadShare=stage=="WeightShare",loadFeedback=stage=="WeightServo"};
            controller.LimitTransferWrench=result.limitedContactWrench;
            controller.UseTransferPose=result.transferPose;
            controller.UseLoadShare=result.loadShare;
            Time.timeScale=4;
            for(int trial=0;trial<(result.loadShare?2:Names.Length);trial++)yield return Run(result,trial);
            Time.timeScale=1;
            result.lateralCasesPassed=result.trials.Take(2).All(t=>t.passed);
            result.passed=result.trials.Count==Names.Length&&result.trials.All(t=>t.passed);
            string folder=Environment.GetEnvironmentVariable("H6_RUN_DIR");
            File.WriteAllText(Path.Combine(folder,"H6-008-editor.json"),JsonUtility.ToJson(result,true));
            File.WriteAllText(Path.Combine(folder,"gate.json"),result.passed?"passed":"H6-008 failed");
        }

        IEnumerator Run(Evidence report,int direction)
        {
            controller.SetMode(PosturalBalanceController.BodyMode.Active);
            lab.ResetStanding(2);
            var wait=new WaitForFixedUpdate();
            var trial=new Trial{direction=Names[direction]};
            report.trials.Add(trial);
            for(int i=0;i<360;i++)yield return wait;
            var left=lab.Links.Single(link=>link.name=="foot_L").GetComponentInChildren<BoxCollider>();
            var right=lab.Links.Single(link=>link.name=="foot_R").GetComponentInChildren<BoxCollider>();
            Vector2 lp=Ground(left.transform.TransformPoint(left.center)),rp=Ground(right.transform.TransformPoint(right.center));
            Vector2 midpoint=(lp+rp)*.5f;
            Vector2 target;
            float lateralOffset=2*(report.lateralTargetShare-.5f);
            if(direction==0)target=lateralOffset*(lp-midpoint);
            else if(direction==1)target=lateralOffset*(rp-midpoint);
            else target=new Vector2(0,(direction==2?1:-1)*left.size.z*.25f);
            trial.requestedTargetM=target;
            var baseline=controller.Current;
            float previousResidual=0;
            float ramp=report.rampSeconds,holdEnd=ramp+3,returnEnd=holdEnd+ramp;
            Vector2 command=Vector2.zero;
            for(int i=0;i<=Mathf.RoundToInt((returnEnd+3)/Dt);i++)
            {
                float time=i*Dt;
                float amount=time<ramp?Smooth(time/ramp):time<holdEnd?1:time<returnEnd?Smooth((returnEnd-time)/ramp):0;
                Vector2 nominal=amount*target;
                command=report.loadFeedback?LoadControlledTarget(direction,command,target,amount,lp-rp,baseline.Cop,ramp):nominal;
                controller.SetWeightShift(command);
                yield return wait;
                var state=controller.Current;
                var energy=controller.Ledger.Current;
                float residual=Mathf.Abs(energy.unassignedWork+previousResidual);
                previousResidual=energy.unassignedWork;
                var frame=new Frame{seconds=time,grfL=controller.Left.Force.y,grfR=controller.Right.Force.y,
                    margin=state.Margin,maximumTorque=controller.Bank.Applied.Max(Mathf.Abs),command=command,nominal=nominal,
                    cop=state.Cop,com=Ground(state.Com),xcom=state.XCom,penetration=energy.penetrationM,
                    activeWork=energy.activeWork,unassignedWork=energy.unassignedWork,
                    leftSlip=Vector2.Distance(lp,Ground(left.transform.TransformPoint(left.center))),
                    rightSlip=Vector2.Distance(rp,Ground(right.transform.TransformPoint(right.center)))};
                trial.data.Add(frame);
                trial.maximumFootSlipM=Mathf.Max(trial.maximumFootSlipM,Mathf.Max(frame.leftSlip,frame.rightSlip));
                trial.maximumPenetrationM=Mathf.Max(trial.maximumPenetrationM,frame.penetration);
                trial.maximumResidualJ=Mathf.Max(trial.maximumResidualJ,residual);
                trial.minimumMarginM=Mathf.Min(trial.minimumMarginM,frame.margin);
                if(frame.penetration>.025f||residual>10||Vector3.Angle(state.TrunkUp,Vector3.up)>60)
                {trial.abort="Penetration, unassigned work or loss of upright posture.";break;}
            }
            var plateau=trial.data.Where(x=>x.seconds>=holdEnd-1&&x.seconds<holdEnd).ToArray();
            var back=trial.data.Where(x=>x.seconds>=returnEnd+2).ToArray();
            if(plateau.Length>0)
            {
                var commanded=target.normalized;
                trial.meanLeftLoaded=LeftFraction(plateau);
                trial.meanComDisplacementM=(float)plateau.Average(f=>Vector2.Dot(f.com-Ground(baseline.Com),commanded));
                trial.meanCopDisplacementM=(float)plateau.Average(f=>Vector2.Dot(f.cop-baseline.Cop,commanded));
            }
            if(plateau.Length==0||back.Length==0)
            {
                if(string.IsNullOrEmpty(trial.abort))trial.abort="The load or return window was incomplete.";
            }
            else
            {
                trial.meanLeftReturned=LeftFraction(back);
                bool targetReached=direction==0?trial.meanLeftLoaded>=.75f:direction==1?trial.meanLeftLoaded<=.25f:
                    trial.meanComDisplacementM>0&&trial.meanCopDisplacementM>0;
                trial.passed=string.IsNullOrEmpty(trial.abort)&&targetReached&&trial.minimumMarginM>0&&
                    trial.maximumFootSlipM<=.020f&&trial.maximumPenetrationM<=.010f&&Mathf.Round(trial.meanLeftReturned*100)==50;
            }
        }

        Vector2 LoadControlledTarget(int direction,Vector2 current,Vector2 peak,float amount,
            Vector2 bilateralSpan,Vector2 initialCop,float ramp)
        {
            if(!controller.Current.Left||!controller.Current.Right||controller.Current.Margin<=0)return current;
            Vector2 axis;
            float error,maximumTravel;
            if(direction<2)
            {
                var support=controller.FilteredFloorLoads;
                if(support.x+support.y<=0)return current;
                axis=bilateralSpan.normalized;
                float requestedLeft=.5f+(direction==0?.25f:-.25f)*amount;
                error=(requestedLeft-support.x/(support.x+support.y))/.25f;
                maximumTravel=bilateralSpan.magnitude*.5f;
            }
            else
            {
                axis=peak.normalized;
                Vector2 requestedCop=initialCop+amount*peak;
                error=Vector2.Dot(requestedCop-controller.FilteredCop,axis)/peak.magnitude;
                maximumTravel=peak.magnitude;
            }
            // The outer task changes a desired COM target. Its travel rate is
            // derived from the prescribed ramp; the body moves only by torque.
            float increment=Mathf.Clamp(error,-1,1)*(peak.magnitude/ramp)*Dt;
            return axis*Mathf.Clamp(Vector2.Dot(current,axis)+increment,-maximumTravel,maximumTravel);
        }

        static float LeftFraction(Frame[] frames)
        {
            double left=frames.Sum(f=>(double)f.grfL),right=frames.Sum(f=>(double)f.grfR);
            return left+right>0?(float)(left/(left+right)):0;
        }
        static Vector2 Ground(Vector3 v)=>new Vector2(v.x,v.z);
        static float Smooth(float t)=>t*t*(3-2*t);
    }
}
#endif
