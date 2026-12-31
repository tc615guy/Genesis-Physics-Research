using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using UnityEngine;

namespace Human006
{
    public sealed class StandingChecks : MonoBehaviour
    {
        public Human006Bootstrap lab;
        public PosturalBalanceController controller;
        const float Dt=Human006Bootstrap.Step;

        [Serializable] sealed class Experiment
        {
            public string id;
            public bool passed;
            public string failure;
            public List<Trial> trials=new List<Trial>();
        }
        [Serializable] sealed class Trial
        {
            public string mode;
            public float fallS=-1,maxTrunkTilt,maxActiveTorque,minMargin,maxPenetrationM,peakWorkWindow,currentSupportForce;
            public int firstSupportTick=-1,maxAdditionTick=-1,maxKineticRiseTick=-1;
            public string abort;
            public List<Sample> frames=new List<Sample>();
        }
        [Serializable] struct Sample
        {
            public int tick;
            public bool groundedL,groundedR;
            public Vector3 com,pelvis,forcesL,forcesR;
            public Vector4 soleL,soleR;
            public Vector2 cop,xcom;
            public float height,tilt,margin,maxActTorque,maxActivation,totalFz;
            public string strongestAxis;
            public float commandAtPeak,velocityAtPeak;
            public Human006TelemetryRecorder.EnergySample energy;
        }

        IEnumerator Start()
        {
#if UNITY_EDITOR
            string stage=Environment.GetEnvironmentVariable("H6_STAGE");
            if(string.IsNullOrEmpty(stage)||stage!="Stance"&&!stage.StartsWith("Quiet",StringComparison.Ordinal))yield break;
            int seconds=stage=="Quiet10"?10:stage=="Quiet30"?30:stage=="Quiet60"?60:6;
            bool quiet=stage!="Stance";
            yield return Execute(seconds,quiet,4,(report,result)=>{
                string output=Environment.GetEnvironmentVariable("H6_RUN_DIR");
                File.WriteAllText(Path.Combine(output,(quiet?"H6-007":"H6-006")+"-editor.json"),report);
                File.WriteAllText(Path.Combine(output,"gate.json"),result?"passed":(quiet?"H6-007":"H6-006")+" failed");
            });
#else
            yield break;
#endif
        }

        public IEnumerator Execute(int seconds,bool quiet,float timeScale,Action<string,bool> report)
        {
            var experiment=new Experiment{id=quiet?"H6-007":"H6-006"};
            Time.timeScale=timeScale;
            if(quiet)
                yield return Measure(experiment,PosturalBalanceController.BodyMode.Active,seconds,true);
            else
                foreach(var mode in new[]{PosturalBalanceController.BodyMode.Passive,PosturalBalanceController.BodyMode.Relaxed,
                        PosturalBalanceController.BodyMode.Active})
                    yield return Measure(experiment,mode,seconds,false);
            Time.timeScale=1;
            if(quiet)
            {
                var active=experiment.trials[0];
                experiment.passed=string.IsNullOrEmpty(active.abort)&&active.fallS<0&&active.firstSupportTick>=0&&active.minMargin>0&&
                    active.peakWorkWindow<=1.0f&&active.maxPenetrationM<=.010f;
            }
            else
            {
                var p=experiment.trials[0];var r=experiment.trials[1];var a=experiment.trials[2];
                experiment.passed=p.fallS>=0&&p.maxActiveTorque==0&&string.IsNullOrEmpty(a.abort)&&
                    a.fallS<0&&r.maxTrunkTilt>a.maxTrunkTilt;
            }
            if(!experiment.passed)experiment.failure="The recorded stance did not satisfy the pre-registered gate.";
            report(JsonUtility.ToJson(experiment,true),experiment.passed);
        }

        IEnumerator Measure(Experiment experiment,PosturalBalanceController.BodyMode mode,int seconds,bool enforceGuard)
        {
            controller.SetMode(mode);
            lab.ResetStanding(2);
            var trial=new Trial{mode=mode.ToString(),minMargin=float.MaxValue};
            experiment.trials.Add(trial);
            var wait=new WaitForFixedUpdate();
            float maximumEnergyGain=float.NegativeInfinity,maximumKineticRise=float.NegativeInfinity;
            var pelvis=lab.Links[0];
            float initialHeight=pelvis.transform.position.y;
            for(int i=0;i<seconds*120+120;i++)
            {
                yield return wait;
                if(!lab.Verified||controller.Bank==null||controller.Ledger==null)
                {trial.abort="Rig or active actuator map unavailable.";break;}
                var state=controller.Current;
                var record=controller.Ledger.Current;
                var left=controller.Left;var right=controller.Right;
                float height=pelvis.transform.position.y;
                float tilt=Vector3.Angle(Vector3.up,state.TrunkUp);
                float effort=0,activation=0;
                int strongest=0;
                for(int j=0;j<controller.Bank.Axes.Count;j++)
                {
                    float actual=Mathf.Abs(controller.Bank.Applied[j]);
                    if(actual>effort){effort=actual;strongest=j;}
                    activation=Mathf.Max(activation,Mathf.Max(controller.Bank.Agonist[j],controller.Bank.Antagonist[j]));
                }
                if(trial.firstSupportTick<0&&(state.Left||state.Right))trial.firstSupportTick=i;
                if(state.Left||state.Right)trial.minMargin=Mathf.Min(trial.minMargin,state.Margin);
                else if(trial.firstSupportTick>=0)trial.minMargin=Mathf.Min(trial.minMargin,-1);
                float workWindow=record.unassignedWork+(i>0?trial.frames[i-1].energy.unassignedWork:0);
                trial.peakWorkWindow=Mathf.Max(trial.peakWorkWindow,Mathf.Abs(workWindow));
                trial.maxPenetrationM=Mathf.Max(trial.maxPenetrationM,record.penetrationM);
                trial.maxTrunkTilt=Mathf.Max(trial.maxTrunkTilt,tilt);
                trial.maxActiveTorque=Mathf.Max(trial.maxActiveTorque,effort);
                if(trial.fallS<0&&(height<.6f*initialHeight||tilt>60))trial.fallS=i*Dt;
                trial.currentSupportForce=left.Force.y+right.Force.y;
                if(record.e16Mechanical>maximumEnergyGain){maximumEnergyGain=record.e16Mechanical;trial.maxAdditionTick=i;}
                float rise=i>0?record.kinetic-trial.frames[i-1].energy.kinetic:0;
                if(rise>maximumKineticRise){maximumKineticRise=rise;trial.maxKineticRiseTick=i;}
                var measured=controller.Bank.Axes[strongest];
                trial.frames.Add(new Sample{tick=i,groundedL=left.Grounded,groundedR=right.Grounded,cop=state.Cop,xcom=state.XCom,
                    forcesL=left.Force,forcesR=right.Force,soleL=left.SoleClearance,soleR=right.SoleClearance,
                    com=state.Com,pelvis=pelvis.transform.position,height=height,tilt=tilt,margin=state.Margin,
                    maxActTorque=effort,maxActivation=activation,totalFz=trial.currentSupportForce,energy=record,
                    strongestAxis=measured.Name,commandAtPeak=controller.Requested[strongest],
                    velocityAtPeak=measured.Link.jointVelocity[measured.LocalIndex]});
                if(!float.IsFinite(record.mechanical)||!float.IsFinite(height)){trial.abort="Nonfinite body state.";break;}
                if(enforceGuard&&trial.firstSupportTick>=0&&
                    (Mathf.Abs(workWindow)>10||record.penetrationM>.025f||trial.fallS>=0))
                {trial.abort="Quiet stance exceeded the pre-registered work, penetration or fall abort condition.";break;}
                if(trial.firstSupportTick>=0&&i-trial.firstSupportTick>=seconds*120)break;
            }
            if(trial.minMargin==float.MaxValue)trial.minMargin=-1;
        }
    }
}
