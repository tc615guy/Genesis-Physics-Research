using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using UnityEngine;

namespace Human005
{
    [DefaultExecutionOrder(310)]
    public sealed class ThrowRecorder : MonoBehaviour
    {
        public ComparisonLab comparison;
        ThrowDriver driver;
        PassiveProfile profile;
        ArticulationBody[] links;
        int[] starts;
        GrabSample incomingGrab, elapsedGrab;
        Vector3[] oldVelocity, oldAngular;
        readonly SagittalJoint[] legs=new SagittalJoint[6];
        readonly float[] heldElastic=new float[6], heldViscous=new float[6];
        readonly List<ContactRow> contacts=new List<ContactRow>();
        readonly Dictionary<ArticulationBody,int> indexOf=new Dictionary<ArticulationBody,int>();
        Trace trace;
        Frame last;
        bool recording;
        float dt;
        int frameCount;
        public bool Recording=>recording;
        [Serializable] sealed class Trace
        {
            public string id,pattern,mode,platform,unity,failure;
            public float hz,dt,mass;
            public Vector3 gravity;
            public int globalIterations,globalVelocityIterations;
            public float contactOffset,maxDepenetrationSpeed;
            public Vector2 origin;
            public LinkInfo[] links;
            public List<Frame> frames=new List<Frame>();
            public string grip;
        }
        [Serializable] sealed class LinkInfo
        {
            public string name;
            public int start,dofs;
            public float mass,angularDamping,linearDamping;
            public int iterations,velocityIterations;
            public float maxDepenetrationSpeed;
            public Quaternion anchor,parentAnchor;
            public Vector3 inertia,lowerRad,upperRad;
        }
        [Serializable] sealed class Frame
        {
            public int tick,appliedGripLink=-1;
            public float t,maxLinear,maxAngular;
            public Vector2 pointer;
            public string pointerPhase,fastestLink;
            public Vector3 com,pelvis,momentum,forceOnLastStep,grabTorqueOnLastStep,grabPointBefore,grabPointAfter,grabGoal,
                externalContactImpulse,unexplainedImpulse;
            public float[] q,qd,clinical,clinicalRate,elapsedElasticTorque;
            public double k,kTrans,kRot,g,u,vizU,workGrab,workElastic,lossKnee,lossKneeHeld,lossEngine,
                workGrabWrenchApprox,workContactApprox,energyDelta,compensatedResidual,elasticHoldDefect,
                workStaticContact,workPropContact,workSelfContact,workPropReceived,energyResidualAfterKnownWork;
            public float contactMagnitude,contactMagnitudeInternal;
            public ContactRow[] contacts;
        }
        struct GrabSample
        {
            public bool active;
            public int index;
            public Vector3 force,torque,local,point,goal;
        }
        [Serializable] struct ContactRow
        {
            public int self,other;
            public string collider;
            public int prop;
            public Vector3 impulse,rawPairImpulse,point,normal;
            public float separation,pointMagnitudeSum;
            public float minimumSeparation,postStepPenetration;
            public string bodyCollider;
            public int treeEdges;
        }
        [Serializable] struct PointRow
        {
            public int self,other,prop;
            public Vector3 impulse,point,normal;
            public float separation;
        }
        readonly List<PointRow> points=new List<PointRow>();
        readonly Rigidbody[] props=new Rigidbody[3];
        readonly Vector3[] propVelocity=new Vector3[3],propAngular=new Vector3[3];
        [Serializable] sealed class Notification
        {
            public string id,grip,failure;
            public int frames;
        }

#if UNITY_WEBGL && !UNITY_EDITOR
        [DllImport("__Internal")] static extern void Human005Notify(string channel,string json);
#endif
        static void Send(string key,string json)
        {
#if UNITY_WEBGL && !UNITY_EDITOR
            Human005Notify(key,json);
#endif
        }
        public void Begin(ThrowDriver source,GameObject avatar,string id,string pattern,string mode,float rate)
        {
            driver=source;
            profile=JsonUtility.FromJson<PassiveProfile>(comparison.parameters.text);
            dt=Time.fixedDeltaTime;frameCount=0;
            links=avatar.GetComponentsInChildren<ArticulationBody>();
            trace=new Trace{id=id,pattern=pattern,mode=mode,platform=Application.platform.ToString(),unity=Application.unityVersion,
                hz=rate,dt=dt,gravity=Physics.gravity,links=new LinkInfo[links.Length],
                globalIterations=Physics.defaultSolverIterations,globalVelocityIterations=Physics.defaultSolverVelocityIterations,
                contactOffset=Physics.defaultContactOffset,maxDepenetrationSpeed=Physics.defaultMaxDepenetrationVelocity};
            string[] names={"Foam block","Rubber ball","Wood block"};
            for(int i=0;i<props.Length;i++)props[i]=GameObject.Find(names[i])?.GetComponent<Rigidbody>();
            starts=new int[links.Length];
            incomingGrab=default;elapsedGrab=default;
            oldVelocity=new Vector3[links.Length];oldAngular=new Vector3[links.Length];
            indexOf.Clear();
            int next=0;
            for(int i=0;i<links.Length;i++)
            {
                var b=links[i];indexOf.Add(b,i);
                int count=b.isRoot?0:b.jointType==ArticulationJointType.RevoluteJoint?1:3;
                starts[i]=next;next+=count;
                var x=b.xDrive;var y=b.yDrive;var z=b.zDrive;
                trace.links[i]=new LinkInfo{name=b.name,start=starts[i],dofs=count,mass=b.mass,inertia=b.inertiaTensor,
                    angularDamping=b.angularDamping,linearDamping=b.linearDamping,iterations=b.solverIterations,
                    velocityIterations=b.solverVelocityIterations,maxDepenetrationSpeed=b.maxDepenetrationVelocity,
                    anchor=b.anchorRotation,parentAnchor=b.parentAnchorRotation,
                    lowerRad=new Vector3(x.lowerLimit,y.lowerLimit,z.lowerLimit)*Mathf.Deg2Rad,
                    upperRad=new Vector3(x.upperLimit,y.upperLimit,z.upperLimit)*Mathf.Deg2Rad};
                trace.mass+=b.mass;
                var tap=b.GetComponent<ThrowContactTap>();
                if(!tap)tap=b.gameObject.AddComponent<ThrowContactTap>();
                tap.index=i;tap.recorder=this;
            }
            if(next!=37)throw new InvalidOperationException("Unexpected coordinate count in throw recorder.");
            for(int i=0;i<6;i++)
            {
                string prefix=i%3==0?"thigh":i%3==1?"shank":"foot";
                string name=prefix+(i<3?"_L":"_R");
                legs[i]=new SagittalJoint(Array.Find(links,b=>b.name==name),i%3==1?1:-1);
            }
            points.Clear();contacts.Clear();last=null;recording=true;
        }
        public void Contact(int self,Collision collision)
        {
            if(!recording||self>=links.Length)return;
            var otherBody=collision.collider.attachedArticulationBody;
            int other=otherBody&&indexOf.TryGetValue(otherBody,out int oi)?oi:-1;
            if(other>=0&&self>other)return;
            var rigid=collision.collider.attachedRigidbody;
            int prop=rigid?Array.IndexOf(props,rigid):-1;
            Vector3 summedNormal=Vector3.zero;
            float magnitude=0;
            Vector3 point=Vector3.zero;
#if HUMAN005_CONTACT_AUDIT
            float minimumSeparation=float.MaxValue;
#endif
            for(int i=0;i<collision.contactCount;i++)
            {
                var c=collision.GetContact(i);
                summedNormal+=c.normal;
                magnitude+=c.impulse.magnitude;
                point+=c.point;
#if HUMAN005_CONTACT_AUDIT
                minimumSeparation=Mathf.Min(minimumSeparation,c.separation);
#endif
                Vector3 pointImpulse=Vector3.Dot(c.impulse,c.normal)<0?-c.impulse:c.impulse;
                points.Add(new PointRow{self=self,other=other,prop=prop,point=c.point,normal=c.normal,
                    impulse=pointImpulse,separation=c.separation});
            }
            if(collision.contactCount>0)point/=collision.contactCount;
            Vector3 raw=collision.impulse;
            Vector3 oriented=Vector3.Dot(raw,summedNormal)<0?-raw:raw;
            var row=new ContactRow{self=self,other=other,prop=prop,collider=collision.collider.name,
                rawPairImpulse=raw,impulse=oriented,point=point,normal=summedNormal.normalized,
                separation=collision.contactCount>0?collision.GetContact(0).separation:0,pointMagnitudeSum=magnitude};
#if HUMAN005_CONTACT_AUDIT
            if(collision.contactCount>0)
            {
                var pair=collision.GetContact(0);
                var a=pair.thisCollider;
                var b=pair.otherCollider;
                row.bodyCollider=a.name;
                row.minimumSeparation=minimumSeparation;
                Physics.ComputePenetration(a,a.transform.position,a.transform.rotation,b,b.transform.position,b.transform.rotation,
                    out _,out row.postStepPenetration);
                row.treeEdges=other>=0?TreeDistance(links[self].transform,links[other].transform):-1;
            }
#endif
            contacts.Add(row);
        }

#if HUMAN005_CONTACT_AUDIT
        static int TreeDistance(Transform first,Transform second)
        {
            int firstSteps=0;
            for(var a=first;a;a=a.parent,firstSteps++)
            {
                int secondSteps=0;
                for(var b=second;b;b=b.parent,secondSteps++)if(a==b)return firstSteps+secondSteps;
            }
            return -1;
        }
#endif

        public void CaptureGrab(ArticulationBody link,Vector3 force,Vector3 point,Vector3 goal)
        {
            if(!recording||!indexOf.TryGetValue(link,out int index))return;
            incomingGrab=new GrabSample{active=true,index=index,force=force,
                torque=Vector3.Cross(point-link.worldCenterOfMass,force),local=link.transform.InverseTransformPoint(point),
                point=point,goal=goal};
        }

        void FixedUpdate()
        {
            if(!recording)return;
            if(!links[0]||!links[0].gameObject.activeInHierarchy){Stop("Rig reset during capture");return;}
            var f=new Frame{tick=frameCount,t=frameCount*dt,pointer=driver.Position,pointerPhase=driver.Phase,
                q=new float[37],qd=new float[37],clinical=new float[6],clinicalRate=new float[6],
                elapsedElasticTorque=(float[])heldElastic.Clone(),contacts=contacts.ToArray()};
            bool hasPrevious=last!=null;
            Vector3 grabImpulse=Vector3.zero;
            for(int i=0;i<links.Length;i++)
            {
                var b=links[i];
                var linear=b.linearVelocity;
                var angular=b.angularVelocity;
                var center=b.worldCenterOfMass;
                if(!Finite(linear)||!Finite(angular)||!Finite(center)||linear.sqrMagnitude>1e8f||center.sqrMagnitude>1e6f)
                {
                    Stop(FormattableString.Invariant($"{b.name} at {f.t:F6} s, COM={center}, velocity={linear}, angular={angular}"));
                    return;
                }
                Vector3 axisAngular=Quaternion.Inverse(b.transform.rotation*b.inertiaTensorRotation)*angular;
                f.com+=center*b.mass;f.momentum+=linear*b.mass;
                f.kTrans+=.5*b.mass*linear.sqrMagnitude;
                f.kRot+=.5*Vector3.Dot(axisAngular,Vector3.Scale(b.inertiaTensor,axisAngular));
                f.g-=b.mass*Vector3.Dot(trace.gravity,center);
                if(linear.magnitude>f.maxLinear){f.maxLinear=linear.magnitude;f.fastestLink=b.name;}
                f.maxAngular=Mathf.Max(f.maxAngular,angular.magnitude);
                if(hasPrevious)
                {
                    Vector3 before=oldVelocity[i],prior=oldAngular[i];
                    Vector3 localPrior=Quaternion.Inverse(b.transform.rotation*b.inertiaTensorRotation)*prior;
                    f.lossEngine+=.5*dt*(b.mass*b.linearDamping*(before.sqrMagnitude+linear.sqrMagnitude)+
                        b.angularDamping*(Vector3.Dot(axisAngular,Vector3.Scale(b.inertiaTensor,axisAngular))+
                        Vector3.Dot(localPrior,Vector3.Scale(b.inertiaTensor,localPrior))));
                    if(elapsedGrab.active&&elapsedGrab.index==i)
                    {
                        f.appliedGripLink=i;f.forceOnLastStep=elapsedGrab.force;f.grabTorqueOnLastStep=elapsedGrab.torque;
                        f.grabGoal=elapsedGrab.goal;f.grabPointBefore=elapsedGrab.point;
                        f.grabPointAfter=b.transform.TransformPoint(elapsedGrab.local);
                        f.workGrab=Vector3.Dot(elapsedGrab.force,f.grabPointAfter-f.grabPointBefore);
                        f.workGrabWrenchApprox=.5*dt*(Vector3.Dot(elapsedGrab.force,before+linear)+Vector3.Dot(elapsedGrab.torque,prior+angular));
                        grabImpulse=elapsedGrab.force*dt;
                        if(string.IsNullOrEmpty(trace.grip))trace.grip=b.name;
                    }
                }
                var native=b.jointPosition;var velocity=b.jointVelocity;
                for(int j=0;j<native.dofCount&&j<trace.links[i].dofs;j++)
                {f.q[starts[i]+j]=native[j];f.qd[starts[i]+j]=velocity[j];}
            }
            f.k=f.kTrans+f.kRot;
            f.com/=trace.mass;
            f.pelvis=links[0].transform.position;
            foreach(var contact in f.contacts)
            {
                if(contact.other<0)
                {f.externalContactImpulse+=contact.impulse;f.contactMagnitude+=contact.pointMagnitudeSum;}
                else f.contactMagnitudeInternal+=contact.pointMagnitudeSum;
                if(!hasPrevious)continue;
                var b=links[contact.self];
                Vector3 lever=contact.point-b.worldCenterOfMass;
                Vector3 v=b.linearVelocity+oldVelocity[contact.self]+Vector3.Cross(b.angularVelocity+oldAngular[contact.self],lever);
                // Internal callbacks are deduplicated. Subtract the other
                // side's point velocity so the impulse work includes both links.
                if(contact.other>=0)
                {
                    var other=links[contact.other];
                    v-=other.linearVelocity+oldVelocity[contact.other]+
                        Vector3.Cross(other.angularVelocity+oldAngular[contact.other],contact.point-other.worldCenterOfMass);
                }
                f.workContactApprox+=.5*Vector3.Dot(contact.impulse,v);
            }
            if(hasPrevious)
            {
                foreach(var contact in points)
                {
                    double onLink=.5*Vector3.Dot(contact.impulse,PointVelocitySum(contact.self,contact.point));
                    if(contact.other>=0)
                        f.workSelfContact+=onLink-.5*Vector3.Dot(contact.impulse,PointVelocitySum(contact.other,contact.point));
                    else if(contact.prop>=0&&props[contact.prop])
                    {
                        var prop=props[contact.prop];
                        Vector3 velocitySum=prop.linearVelocity+propVelocity[contact.prop]+Vector3.Cross(
                            prop.angularVelocity+propAngular[contact.prop],contact.point-prop.worldCenterOfMass);
                        f.workPropContact+=onLink;
                        f.workPropReceived-=.5*Vector3.Dot(contact.impulse,velocitySum);
                    }
                    else f.workStaticContact+=onLink;
                }
            }
            bool cancelElastic=trace.mode.EndsWith("-zero-elastic",StringComparison.Ordinal);
            bool elasticOn=trace.mode!="A"&&!cancelElastic;
            bool motorOn=trace.mode!="A";
            for(int i=0;i<6;i++)
            {
                legs[i].Read();
                f.clinical[i]=legs[i].Angle;f.clinicalRate[i]=legs[i].Velocity;
                if(!hasPrevious)continue;
                double displacement=Mathf.DeltaAngle(last.clinical[i]*Mathf.Rad2Deg,f.clinical[i]*Mathf.Rad2Deg)*Mathf.Deg2Rad;
                f.workElastic+=heldElastic[i]*displacement;
                if(i%3==1&&motorOn)
                {
                    f.lossKnee+=.5*dt*profile.kneeDamping*(last.clinicalRate[i]*last.clinicalRate[i]+f.clinicalRate[i]*f.clinicalRate[i]);
                    f.lossKneeHeld-=heldViscous[i]*displacement;
                }
            }
            for(int i=0;i<6;i+=3)
            {
                Vector3 model=profile.ElasticMoment(f.clinical[i],f.clinical[i+1],f.clinical[i+2],out double u);
                f.vizU+=u;
                if(elasticOn)f.u+=u;
                for(int j=0;j<3;j++)
                {
                    heldElastic[i+j]=elasticOn?model[j]:0;
                    heldViscous[i+j]=motorOn&&j==1?-(float)profile.kneeDamping*f.clinicalRate[i+j]:0;
                    // Diagnostic counterfactual only. Cancel the existing
                    // elastic pair exactly while keeping its viscous term.
                    if(cancelElastic)legs[i+j].Apply(-model[j]);
                }
            }
            if(hasPrevious)
            {
                f.energyDelta=(f.k+f.g+f.u)-(last.k+last.g+last.u);
                f.elasticHoldDefect=f.u-last.u+f.workElastic;
                f.compensatedResidual=f.energyDelta-f.workGrab+f.lossKnee+f.lossEngine;
                f.energyResidualAfterKnownWork=f.energyDelta-f.workGrab+f.lossKneeHeld+f.lossEngine-
                    f.elasticHoldDefect-f.workStaticContact-f.workSelfContact-f.workPropContact;
                f.unexplainedImpulse=f.momentum-last.momentum-grabImpulse-trace.mass*trace.gravity*dt-f.externalContactImpulse;
            }
            for(int i=0;i<links.Length;i++)
            {
                oldVelocity[i]=links[i].linearVelocity;
                oldAngular[i]=links[i].angularVelocity;
            }
            for(int i=0;i<props.Length;i++)if(props[i])
            {propVelocity[i]=props[i].linearVelocity;propAngular[i]=props[i].angularVelocity;}
            elapsedGrab=incomingGrab;incomingGrab=default;
            trace.frames.Add(f);last=f;points.Clear();contacts.Clear();frameCount++;
            if(driver.Finished)Stop(null);
        }

        Vector3 PointVelocitySum(int index,Vector3 point)
        {
            var link=links[index];
            return link.linearVelocity+oldVelocity[index]+Vector3.Cross(link.angularVelocity+oldAngular[index],
                point-link.worldCenterOfMass);
        }

        public void Stop(string failure)
        {
            if(!recording)return;
            recording=false;trace.failure=failure;trace.origin=driver.StartPosition;
            Send("throwTrace",JsonUtility.ToJson(trace));
            Send("throwDone",JsonUtility.ToJson(new Notification{id=trace.id,grip=trace.grip,failure=failure,frames=frameCount}));
        }

        static bool Finite(Vector3 a)=>float.IsFinite(a.x)&&float.IsFinite(a.y)&&float.IsFinite(a.z);
    }
}
