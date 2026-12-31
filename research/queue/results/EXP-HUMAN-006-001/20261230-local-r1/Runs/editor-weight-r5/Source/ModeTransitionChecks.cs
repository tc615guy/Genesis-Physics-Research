#if UNITY_EDITOR
using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEngine;

namespace Human006
{
    public sealed class ModeTransitionChecks : MonoBehaviour
    {
        public Human006Bootstrap lab;
        public PosturalBalanceController controller;
        const float Dt=Human006Bootstrap.Step;
        [Serializable] sealed class Result
        {
            public string id="H6-012";
            public bool passed, activationDecayMatched, naturalFall, supportedReactivation;
            public float maxLinearStateJump,maxAngularStateJump,maxPositionJump,maxAngleJump,maxRootRotationJump,maxActivationJump,
                activationAfter150ms,activationDecayMaxError,fallTimeS=-1,maxTorqueAfterReactivation;
            public List<Sample> decay=new List<Sample>();
        }
        [Serializable] struct Sample
        {
            public int elapsedTicks;
            public float activation,maxTorque,kinetic,actuatorWork,unassignedWork,pelvisHeight;
        }

        IEnumerator Start()
        {
            var result=new Result();
            var wait=new WaitForFixedUpdate();
            Time.timeScale=4;
            controller.SetMode(PosturalBalanceController.BodyMode.Active);
            lab.ResetStanding(2);
            for(int t=0;t<360;t++)yield return wait;
            CheckSwitch(PosturalBalanceController.BodyMode.Relaxed,result);
            CheckSwitch(PosturalBalanceController.BodyMode.Active,result);
            for(int t=0;t<60;t++)yield return wait;
            var expectedAg=(float[])controller.Bank.Agonist.Clone();
            var expectedAnt=(float[])controller.Bank.Antagonist.Clone();
            float initial=lab.Links[0].transform.position.y;
            CheckSwitch(PosturalBalanceController.BodyMode.Passive,result);
            for(int i=1;i<=720;i++)
            {
                yield return wait;
                for(int axis=0;axis<expectedAg.Length;axis++)
                {
                    expectedAg[axis]=ActivationDynamics.Advance(expectedAg[axis],0,Dt);
                    expectedAnt[axis]=ActivationDynamics.Advance(expectedAnt[axis],0,Dt);
                }
                float height=lab.Links[0].transform.position.y;
                var ledger=controller.Ledger.Current;
                result.decay.Add(new Sample{elapsedTicks=i,activation=controller.Bank.Agonist.Concat(controller.Bank.Antagonist).Max(),
                    maxTorque=controller.Bank.Applied.Max(Mathf.Abs),kinetic=ledger.kinetic,actuatorWork=ledger.activeWork,
                    unassignedWork=ledger.unassignedWork,pelvisHeight=height});
                if(i==18)
                {
                    result.activationAfter150ms=result.decay[i-1].activation;
                    for(int axis=0;axis<expectedAg.Length;axis++)
                        result.activationDecayMaxError=Mathf.Max(result.activationDecayMaxError,
                            Mathf.Abs(expectedAg[axis]-controller.Bank.Agonist[axis]),
                            Mathf.Abs(expectedAnt[axis]-controller.Bank.Antagonist[axis]));
                    result.activationDecayMatched=result.activationDecayMaxError<1e-6f;
                }
                if(result.fallTimeS<0&&(height<.6f*initial||Vector3.Angle(controller.Current.TrunkUp,Vector3.up)>60))
                    result.fallTimeS=i*Dt;
            }
            result.naturalFall=result.fallTimeS>0;
            // Separate fresh initial condition before testing a supported
            // PASSIVE -> ACTIVE switch. The switch itself changes no pose.
            lab.ResetStanding(0);
            for(int t=0;t<5;t++)yield return wait;
            bool ground=controller.Current.Left||controller.Current.Right;
            CheckSwitch(PosturalBalanceController.BodyMode.Active,result);
            for(int t=0;t<30;t++)
            {
                yield return wait;
                result.maxTorqueAfterReactivation=Mathf.Max(result.maxTorqueAfterReactivation,controller.Bank.Applied.Max(Mathf.Abs));
            }
            result.supportedReactivation=ground&&result.maxTorqueAfterReactivation>0&&result.maxTorqueAfterReactivation<=220;
            result.passed=result.naturalFall&&result.activationDecayMatched&&result.supportedReactivation&&result.maxPositionJump==0&&
                result.maxLinearStateJump==0&&result.maxAngularStateJump==0&&result.maxAngleJump==0&&result.maxRootRotationJump==0&&result.maxActivationJump==0;
            Time.timeScale=1;
            string output=Environment.GetEnvironmentVariable("H6_RUN_DIR");
            File.WriteAllText(Path.Combine(output,"H6-012-editor.json"),JsonUtility.ToJson(result,true));
            File.WriteAllText(Path.Combine(output,"gate.json"),result.passed?"passed":"H6-012 failed");
        }

        void CheckSwitch(PosturalBalanceController.BodyMode mode,Result result)
        {
            var jointAngles=controller.Bank.Axes.Select(axis=>axis.Link.jointPosition[axis.LocalIndex]).ToArray();
            var activations=controller.Bank.Agonist.Concat(controller.Bank.Antagonist).ToArray();
            var positions=lab.Links.Select(link=>link.transform.position).ToArray();
            var velocity=lab.Links.Select(link=>link.linearVelocity).ToArray();
            var angular=lab.Links.Select(link=>link.angularVelocity).ToArray();
            Quaternion root=lab.Links[0].transform.rotation;
            controller.SetMode(mode);
            result.maxRootRotationJump=Mathf.Max(result.maxRootRotationJump,Quaternion.Angle(root,lab.Links[0].transform.rotation));
            for(int i=0;i<lab.Links.Length;i++)
            {
                result.maxPositionJump=Mathf.Max(result.maxPositionJump,Vector3.Distance(positions[i],lab.Links[i].transform.position));
                result.maxLinearStateJump=Mathf.Max(result.maxLinearStateJump,Vector3.Distance(velocity[i],lab.Links[i].linearVelocity));
                result.maxAngularStateJump=Mathf.Max(result.maxAngularStateJump,Vector3.Distance(angular[i],lab.Links[i].angularVelocity));
            }
            for(int i=0;i<jointAngles.Length;i++)
            {
                var axis=controller.Bank.Axes[i];
                result.maxAngleJump=Mathf.Max(result.maxAngleJump,Mathf.Abs(jointAngles[i]-axis.Link.jointPosition[axis.LocalIndex]));
                result.maxActivationJump=Mathf.Max(result.maxActivationJump,
                    Mathf.Abs(activations[i]-controller.Bank.Agonist[i]),
                    Mathf.Abs(activations[i+jointAngles.Length]-controller.Bank.Antagonist[i]));
            }
        }
    }
}
#endif
