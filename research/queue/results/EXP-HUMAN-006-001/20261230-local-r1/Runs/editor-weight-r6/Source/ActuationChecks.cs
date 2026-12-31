#if UNITY_EDITOR
using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using Human005;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace Human006
{
    public sealed class ActuationChecks : MonoBehaviour
    {
        public Human006Bootstrap lab;
        const float FixtureInertia=84.816675f;
        const float Step=Human006Bootstrap.Step;

        [Serializable] sealed class ActivationResult
        {
            public bool passed,bounded;
            public float riseSeconds,fallSeconds,ratio;
        }

        [Serializable] sealed class TorqueResult
        {
            public bool passed;
            public string failure;
            public float zeroCrossing,eccentricMaximum,maxAngularResponseError,maxWorkError,maxDisplacementWorkError;
            public float wristInertia,wristInitialEnergy,wristExplicitPeakEnergy,wristImplicitPeakEnergy;
            public List<Pulse> pulses=new List<Pulse>();
        }

        [Serializable] struct Pulse
        {
            public string axis;
            public bool fixedBase;
            public int nativeBufferSize,nativeCoordinate;
            public float cap,requested,measured,angleRadians,velocityRadiansPerSecond,kinetic,velocityWork,displacementWork;
        }

        [Serializable] sealed class PairResult
        {
            public bool passed;
            public float[] activation={0,.1f,.25f};
            public float[] netTorque=new float[3],computedStiffness=new float[3],observedStiffness=new float[3];
        }

        IEnumerator Start()
        {
            yield return new WaitForFixedUpdate();
            var a=Activation();
            Save("H6-002-editor",a);
            if(!a.passed){File.WriteAllText(ResultPath("gate"),"H6-002 failed");yield break;}
            try
            {
                var bank=new MuscleActuatorBank(lab.Links,lab.sandbox.anatomy);
                var t=MeasureTorques(bank);
                Save("H6-003-editor",t);
                if(!t.passed){File.WriteAllText(ResultPath("gate"),"H6-003 failed");yield break;}
                var p=MeasurePairs();
                Save("H6-004-editor",p);
                File.WriteAllText(ResultPath("gate"),p.passed?"passed":"H6-004 failed");
            }
            catch(Exception exception)
            {
                File.WriteAllText(ResultPath("gate"),exception.ToString());
                Debug.LogException(exception);
            }
        }

        static ActivationResult Activation()
        {
            float a=0;
            int rise=0,fall=0;
            bool bounded=true;
            for(int i=1;i<=240;i++)
            {
                a=ActivationDynamics.Advance(a,1,Step);
                bounded&=a>=0&&a<=1;
                if(rise==0&&a>=.9f)rise=i;
            }
            for(int i=1;i<=240;i++)
            {
                a=ActivationDynamics.Advance(a,0,Step);
                bounded&=a>=0&&a<=1;
                if(fall==0&&a<=.1f)fall=i;
            }
            float ratio=(float)fall/rise;
            return new ActivationResult{passed=bounded&&rise==3&&fall==11&&ratio>3,
                bounded=bounded,riseSeconds=rise*Step,fallSeconds=fall*Step,ratio=ratio};
        }

        static TorqueResult MeasureTorques(MuscleActuatorBank bank)
        {
            var result=new TorqueResult{passed=true,zeroCrossing=MuscleActuatorBank.ForceVelocity(-1),
                eccentricMaximum=MuscleActuatorBank.ForceVelocity(12)};
            result.passed=result.zeroCrossing==0&&result.eccentricMaximum<=1.4f;
            var scene=SceneManager.CreateScene("H6-003 isolated torque measurement",new CreateSceneParameters(LocalPhysicsMode.Physics3D));
            var physics=scene.GetPhysicsScene();
            foreach(var coordinate in bank.Axes)
            {
                for(int sign=-1;sign<=1;sign+=2)
                {
                    float request=MuscleActuatorBank.Torque(coordinate.Cap,sign>0?1:0,sign<0?1:0,0,0);
                    var pulse=PulseFixture(scene,physics,coordinate.Name,coordinate.Cap,request,0);
                    result.pulses.Add(pulse);
                    float error=Mathf.Abs(pulse.requested-pulse.measured);
                    float workError=Mathf.Abs(pulse.kinetic-pulse.velocityWork);
                    float displacementWorkError=Mathf.Abs(pulse.kinetic-pulse.displacementWork);
                    result.maxAngularResponseError=Mathf.Max(result.maxAngularResponseError,error);
                    result.maxWorkError=Mathf.Max(result.maxWorkError,workError);
                    result.maxDisplacementWorkError=Mathf.Max(result.maxDisplacementWorkError,displacementWorkError);
                    result.passed&=pulse.fixedBase&&Mathf.Abs(request)<=coordinate.Cap&&error<.01f&&workError<.05f&&displacementWorkError<.05f;
                }
            }
            if(!result.passed)result.failure="A native hinge pulse or energy check failed.";
            SceneManager.UnloadSceneAsync(scene);
            var wrist=new List<MuscleActuatorBank.Axis>(bank.Axes).Find(axis=>axis.Name=="hand_L_0");
            result.wristInertia=wrist.Link.inertiaTensor.x;
            result.wristInitialEnergy=.5f*result.wristInertia;
            result.wristImplicitPeakEnergy=result.wristExplicitPeakEnergy=result.wristInitialEnergy;
            float explicitRate=1,implicitRate=1;
            for(int i=0;i<120;i++)
            {
                const float coactivation=.12f;
                explicitRate+=Step/result.wristInertia*MuscleActuatorBank.Torque(wrist.Cap,coactivation,coactivation,
                    explicitRate/MuscleActuatorBank.ScreenSpeedRadiansPerSecond,0);
                implicitRate+=Step/result.wristInertia*MuscleActuatorBank.StableTorque(wrist.Cap,coactivation,coactivation,
                    implicitRate,0,1/result.wristInertia,Step);
                result.wristExplicitPeakEnergy=Mathf.Max(result.wristExplicitPeakEnergy,.5f*result.wristInertia*explicitRate*explicitRate);
                result.wristImplicitPeakEnergy=Mathf.Max(result.wristImplicitPeakEnergy,.5f*result.wristInertia*implicitRate*implicitRate);
            }
            result.passed&=result.wristImplicitPeakEnergy<=result.wristInitialEnergy+1e-6f;
            return result;
        }

        static PairResult MeasurePairs()
        {
            var result=new PairResult{passed=true};
            var scene=SceneManager.CreateScene("H6-004 isolated antagonists",new CreateSceneParameters(LocalPhysicsMode.Physics3D));
            var physics=scene.GetPhysicsScene();
            const float displacement=.01f;
            for(int i=0;i<3;i++)
            {
                float a=result.activation[i];
                result.netTorque[i]=MuscleActuatorBank.Torque(100,a,a,0,MuscleActuatorBank.AnkleShortRangeTorque(a,a,0));
                float unilateral=MuscleActuatorBank.AnkleShortRangeTorque(a,a,displacement);
                var measured=PulseFixture(scene,physics,"unilateral ankle",100,unilateral,displacement);
                result.computedStiffness[i]=-2*unilateral/displacement;
                result.observedStiffness[i]=-2*measured.measured/displacement;
                result.passed&=result.netTorque[i]==0&&Mathf.Abs(result.observedStiffness[i]-result.computedStiffness[i])<.25f;
                if(i>0)result.passed&=result.observedStiffness[i]>result.observedStiffness[i-1];
            }
            SceneManager.UnloadSceneAsync(scene);
            return result;
        }

        static Pulse PulseFixture(Scene scene,PhysicsScene physics,string axis,float cap,float request,float startAngle)
        {
            // Fixed-base non-human bench, no floor or external contact. The
            // inertia is the protocol's derived ankle-pendulum test inertia.
            var frame=new GameObject("Isolated torque fixture");
            SceneManager.MoveGameObjectToScene(frame,scene);
            frame.SetActive(false);
            var root=frame.AddComponent<ArticulationBody>();
            root.immovable=true;
            root.useGravity=false;
            var segment=new GameObject("Test mass");
            segment.transform.SetParent(frame.transform,false);
            segment.transform.localRotation=Quaternion.AngleAxis(startAngle*Mathf.Rad2Deg,Vector3.right);
            var link=segment.AddComponent<ArticulationBody>();
            link.jointType=ArticulationJointType.RevoluteJoint;
            link.matchAnchors=false;
            link.anchorPosition=link.parentAnchorPosition=Vector3.zero;
            link.anchorRotation=link.parentAnchorRotation=Quaternion.identity;
            link.twistLock=ArticulationDofLock.LimitedMotion;
            link.xDrive=new ArticulationDrive{lowerLimit=-170,upperLimit=170};
            link.useGravity=false;
            link.linearDamping=link.angularDamping=link.jointFriction=0;
            link.automaticCenterOfMass=false;
            link.centerOfMass=Vector3.zero;
            link.automaticInertiaTensor=false;
            link.inertiaTensor=Vector3.one*FixtureInertia;
            link.inertiaTensorRotation=Quaternion.identity;
            frame.SetActive(true);
            root.immovable=true;
            Physics.SyncTransforms();
            link.jointPosition=new ArticulationReducedSpace(startAngle);
            var starts=new List<int>();
            var forces=new List<float>();
            root.GetDofStartIndices(starts);
            root.GetJointForces(forces);
            int coordinate=starts[link.index];
            for(int i=0;i<forces.Count;i++)forces[i]=0;
            forces[coordinate]=request;
            root.SetJointForces(forces);
            physics.Simulate(Step);
            float q=link.jointPosition[0]-startAngle;
            float dq=link.jointVelocity[0];
            bool fixedBase=root.immovable;
            frame.SetActive(false);
            Destroy(frame);
            return new Pulse{axis=axis,cap=cap,requested=request,measured=FixtureInertia*dq/Step,
                nativeBufferSize=forces.Count,nativeCoordinate=coordinate,fixedBase=fixedBase,
                angleRadians=q,velocityRadiansPerSecond=dq,kinetic=.5f*FixtureInertia*dq*dq,
                velocityWork=.5f*request*dq*Step,displacementWork=request*q};
        }

        static string ResultPath(string name)=>Path.Combine(Environment.GetEnvironmentVariable("H6_RUN_DIR"),name+".json");
        static void Save(string name,object value)=>File.WriteAllText(ResultPath(name),JsonUtility.ToJson(value,true));
    }
}
#endif
