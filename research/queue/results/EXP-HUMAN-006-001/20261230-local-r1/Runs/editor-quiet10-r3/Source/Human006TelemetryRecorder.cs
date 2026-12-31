using System;
using System.Collections.Generic;
using RagdollsV1;
using Human005;
using UnityEngine;

namespace Human006
{
    public sealed class Human006TelemetryRecorder : IDisposable
    {
        readonly ArticulationBody[] links;
        readonly MuscleActuatorBank bank;
        readonly Sandbox sandbox;
        readonly PassiveProfile passive;
        readonly SagittalJoint[] sagittal=new SagittalJoint[6];
        readonly float[] oldClinical=new float[6],elastic=new float[6],viscous=new float[6],oldQ,oldRate,heldActive;
        readonly Vector3[] oldLinear,oldAngular;
        readonly Dictionary<ArticulationBody,int> indices=new Dictionary<ArticulationBody,int>();
        readonly List<Contact> contacts=new List<Contact>(32);
        float oldMechanical,oldElastic,previousStepGain;
        Vector3 priorMomentum;
        Grab pending,previousGrab;
        bool sampled;
        public float CurrentWork=>Current.activeWork;
        public EnergySample Current {get;private set;}

        [Serializable] public struct EnergySample
        {
            public float kinetic,gravity,elasticPotential,mechanical,deltaMechanical,e16Mechanical,
                activeWork,activeVelocityWork,dominantAxisWork,dominantAxisRateBefore,dominantAxisRateAfter,
                grabWork,knownViscousLoss,estimatedEngineLoss,elasticLag,
                staticContactWork,selfContactWork,propContactWork,unassignedWork,penetrationM;
            public string dominantWorkAxis;
            public Vector3 externalContactImpulse,unexplainedImpulse;
        }

        struct Contact
        {
            public int self,other;
            public Vector3 point,impulse;
            public float penetration;
            public Rigidbody prop;
        }

        struct Grab
        {
            public ArticulationBody link;
            public Vector3 force,point,local;
        }

        public Human006TelemetryRecorder(ArticulationBody[] body,MuscleActuatorBank bank,Sandbox sandbox,TextAsset profile)
        {
            links=body;this.bank=bank;this.sandbox=sandbox;
            passive=JsonUtility.FromJson<PassiveProfile>(profile.text);
            oldQ=new float[bank.Axes.Count];oldRate=new float[bank.Axes.Count];heldActive=new float[bank.Axes.Count];
            oldLinear=new Vector3[links.Length];oldAngular=new Vector3[links.Length];
            for(int i=0;i<links.Length;i++)
            {
                var tap=links[i].gameObject.AddComponent<Human006ContactTap>();
                tap.Configure(this,i);
                indices.Add(links[i],i);
            }
            for(int i=0;i<sagittal.Length;i++)
            {
                string part=i%3==0?"thigh":i%3==1?"shank":"foot";
                sagittal[i]=new SagittalJoint(Array.Find(links,b=>b.name==part+(i<3?"_L":"_R")),i%3==1?1:-1);
            }
#if HUMAN005_THROW_PROBE || UNITY_EDITOR
            sandbox.DiagnosticGrabForce+=GrabApplied;
#endif
        }

        void GrabApplied(ArticulationBody body,Vector3 force,Vector3 point,Vector3 goal)
        {
            if(indices.ContainsKey(body))pending=new Grab{link=body,force=force,point=point,local=body.transform.InverseTransformPoint(point)};
        }

        public void ContactFrom(int self,Collision collision)
        {
            var actor=collision.collider.attachedArticulationBody;
            int other=actor&&indices.TryGetValue(actor,out int match)?match:-1;
            if(other>=0&&self>other)return;
            for(int i=0;i<collision.contactCount;i++)
            {
                var sample=collision.GetContact(i);
                var impulse=sample.impulse;
                if(Vector3.Dot(impulse,sample.normal)<0)impulse=-impulse;
                var a=sample.thisCollider;var b=sample.otherCollider;
                float depth=Mathf.Max(0,-sample.separation);
                if(i==0&&Physics.ComputePenetration(a,a.transform.position,a.transform.rotation,b,b.transform.position,b.transform.rotation,
                    out _,out float actual))depth=Mathf.Max(depth,actual);
                contacts.Add(new Contact{self=self,other=other,point=sample.point,impulse=impulse,
                    penetration=depth,prop=collision.collider.attachedRigidbody});
            }
        }

        public void ReadElapsed(float step)
        {
            var sample=new EnergySample();
            Vector3 nextMomentum=Vector3.zero;
            for(int i=0;i<links.Length;i++)
            {
                var link=links[i];
                Vector3 linear=link.linearVelocity, angular=link.angularVelocity;
                Quaternion inverse=Quaternion.Inverse(link.transform.rotation*link.inertiaTensorRotation);
                Vector3 axial=inverse*angular, before=inverse*oldAngular[i];
                Vector3 inertia=link.inertiaTensor;
                nextMomentum+=link.mass*linear;
                sample.kinetic+=.5f*(link.mass*linear.sqrMagnitude+Vector3.Dot(axial,Vector3.Scale(inertia,axial)));
                sample.gravity-=link.mass*Vector3.Dot(Physics.gravity,link.worldCenterOfMass);
                if(sampled)sample.estimatedEngineLoss+=.5f*step*(link.mass*link.linearDamping*(linear.sqrMagnitude+oldLinear[i].sqrMagnitude)
                    +link.angularDamping*(Vector3.Dot(axial,Vector3.Scale(inertia,axial))+Vector3.Dot(before,Vector3.Scale(inertia,before))));
            }
            foreach(var c in contacts)
            {
                sample.penetrationM=Mathf.Max(sample.penetrationM,c.penetration);
                if(c.other<0)sample.externalContactImpulse+=c.impulse;
                if(!sampled)continue;
                float work=Vector3.Dot(c.impulse,MeanPointVelocity(c.self,c.point));
                if(c.other>=0)sample.selfContactWork+=work-Vector3.Dot(c.impulse,MeanPointVelocity(c.other,c.point));
                else if(c.prop)sample.propContactWork+=work;
                else sample.staticContactWork+=work;
            }
            contacts.Clear();
            for(int i=0;i<bank.Axes.Count;i++)
            {
                var axis=bank.Axes[i];
                float q=axis.Link.jointPosition[axis.LocalIndex];
                float rate=axis.Link.jointVelocity[axis.LocalIndex];
                if(sampled)
                {
                    float work=heldActive[i]*AngleDifference(oldQ[i],q);
                    sample.activeWork+=work;
                    sample.activeVelocityWork+=.5f*step*heldActive[i]*(oldRate[i]+rate);
                    if(Mathf.Abs(work)>Mathf.Abs(sample.dominantAxisWork))
                    {
                        sample.dominantAxisWork=work;sample.dominantWorkAxis=axis.Name;
                        sample.dominantAxisRateBefore=oldRate[i];sample.dominantAxisRateAfter=rate;
                    }
                }
                oldQ[i]=q;
                oldRate[i]=rate;
            }
            for(int i=0;i<sagittal.Length;i++)sagittal[i].Read();
            for(int i=0;i<sagittal.Length;i+=3)
            {
                var torque=passive.ElasticMoment(sagittal[i].Angle,sagittal[i+1].Angle,sagittal[i+2].Angle,out double u);
                sample.elasticPotential+=(float)u;
                for(int j=0;j<3;j++)
                {
                    int k=i+j;
                    float displacement=AngleDifference(oldClinical[k],sagittal[k].Angle);
                    if(sampled)
                    {
                        sample.elasticLag+=elastic[k]*displacement;
                        sample.knownViscousLoss-=viscous[k]*displacement;
                    }
                    oldClinical[k]=sagittal[k].Angle;
                    elastic[k]=torque[j];
                    viscous[k]=j==1?-(float)passive.kneeDamping*sagittal[k].Velocity:0;
                }
            }
            sample.mechanical=sample.kinetic+sample.gravity+sample.elasticPotential;
            if(sampled)
            {
                sample.deltaMechanical=sample.mechanical-oldMechanical;
                sample.e16Mechanical=sample.deltaMechanical+previousStepGain;
                Vector3 grabImpulse=Vector3.zero;
                if(previousGrab.link)
                {
                    sample.grabWork=Vector3.Dot(previousGrab.force,
                        previousGrab.link.transform.TransformPoint(previousGrab.local)-previousGrab.point);
                    grabImpulse=previousGrab.force*step;
                }
                sample.elasticLag+=sample.elasticPotential-oldElastic;
                sample.unassignedWork=sample.deltaMechanical-sample.activeWork-sample.grabWork-
                    sample.staticContactWork-sample.selfContactWork-sample.propContactWork+
                    sample.knownViscousLoss+sample.estimatedEngineLoss-sample.elasticLag;
                sample.unexplainedImpulse=nextMomentum-priorMomentum-75*Physics.gravity*step-grabImpulse-sample.externalContactImpulse;
            }
            oldMechanical=sample.mechanical;oldElastic=sample.elasticPotential;
            priorMomentum=nextMomentum;
            previousStepGain=sample.deltaMechanical;
            Current=sample;
            for(int i=0;i<links.Length;i++)
            {
                oldLinear[i]=links[i].linearVelocity;
                oldAngular[i]=links[i].angularVelocity;
            }
            sampled=true;
        }

        Vector3 MeanPointVelocity(int actor,Vector3 point)
        {
            var body=links[actor];
            return .5f*(oldLinear[actor]+body.linearVelocity+
                Vector3.Cross(oldAngular[actor]+body.angularVelocity,point-body.worldCenterOfMass));
        }

        static float AngleDifference(float original,float current)=>Mathf.DeltaAngle(original*Mathf.Rad2Deg,current*Mathf.Rad2Deg)*Mathf.Deg2Rad;

        public void HoldForNextStep()
        {
            Array.Copy(bank.Applied,heldActive,heldActive.Length);
            previousGrab=pending;pending=default;
        }

        public void Dispose()
        {
#if HUMAN005_THROW_PROBE || UNITY_EDITOR
            if(sandbox)sandbox.DiagnosticGrabForce-=GrabApplied;
#endif
        }
    }
}
