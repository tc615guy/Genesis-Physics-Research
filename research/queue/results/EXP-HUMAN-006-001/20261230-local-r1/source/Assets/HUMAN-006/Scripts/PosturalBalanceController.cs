using System;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;

namespace Human006
{
    [DefaultExecutionOrder(340)]
    public sealed class PosturalBalanceController : MonoBehaviour
    {
        public enum BodyMode { Passive, Relaxed, Active }
        public Human006Bootstrap lab;
        public BodyMode Mode {get;private set;}
        public bool LimitTransferWrench {get;set;}
        public bool UseTransferPose {get;set;}
        public bool UseLoadShare {get;set;}
        public float Authority {get;private set;}=1;
        public DelayedSensoryBuffer.Observation Current {get;private set;}
        public FloorContactSensor.Sample Left {get;private set;}
        public FloorContactSensor.Sample Right {get;private set;}
        public MuscleActuatorBank Bank {get;private set;}
        public IReadOnlyList<float> Requested=>demand;
        public bool HasCop {get;private set;}
        public Human006TelemetryRecorder Ledger {get;private set;}
        public float ActiveMechanicalWork=>Ledger==null?0:Ledger.CurrentWork;
        readonly DelayedSensoryBuffer delay=new DelayedSensoryBuffer();
        readonly List<float> gravityForces=new List<float>(43);
        readonly Vector2[] footprint=new Vector2[8],hull=new Vector2[16];
        FloorContactSensor leftFoot,rightFoot;
        ArticulationBody pelvis,trunk,leftAnkle,rightAnkle,leftHip,rightHip;
        ArticulationBody waist;
        ArticulationBody[] links;
        float[] demand,neutral;
        Vector2 stanceTarget,shift;
        float lumbarWeightGradient,chestWeightGradient;
        float legLengthLeft,legLengthRight;
        bool targetReady;
        bool pressureReady;
        Vector2 filteredPressure;
        int supportCount;
        public Vector2 BalanceTarget=>stanceTarget+shift;
        public Vector2 FilteredCop=>filteredPressure;
        public Vector2 FilteredFloorLoads=>new Vector2(delay.AverageLeft,delay.AverageRight);
        public const float ReferenceHeight=.985284f;
        const float GravitationalGradient=724.674847f;
        const float Gravity=9.80665f;

        public void SetMode(BodyMode next)=>Mode=next;
        public void SetAuthority(float next)=>Authority=Mathf.Clamp01(next);
        public void SetWeightShift(Vector2 metres)=>shift=metres;

        void Attach()
        {
            links=lab.Links;
            pelvis=links.Single(b=>b.isRoot);
            waist=links.Single(b=>b.name=="middle_trunk");
            trunk=links.Single(b=>b.name=="upper_trunk");
            Bank=new MuscleActuatorBank(links,lab.sandbox.anatomy);
            demand=new float[Bank.Axes.Count];
            neutral=new float[Bank.Axes.Count];
            var floor=lab.sandbox.transform.Find("Room/Floor").GetComponent<BoxCollider>();
            var colliders=new HashSet<Collider>(pelvis.transform.parent.GetComponentsInChildren<Collider>()
                .Where(c=>c.enabled&&c.attachedArticulationBody));
            leftFoot=SetupFoot("foot_L",floor,colliders);
            rightFoot=SetupFoot("foot_R",floor,colliders);
            leftAnkle=leftFoot.GetComponent<ArticulationBody>();
            rightAnkle=rightFoot.GetComponent<ArticulationBody>();
            leftHip=links.Single(b=>b.name=="thigh_L");
            rightHip=links.Single(b=>b.name=="thigh_R");
            legLengthLeft=Vector3.Distance(leftHip.transform.position,leftAnkle.transform.position);
            legLengthRight=Vector3.Distance(rightHip.transform.position,rightAnkle.transform.position);
            delay.Clear();
            targetReady=false;
            shift=Vector2.zero;
            Ledger?.Dispose();
            Ledger=new Human006TelemetryRecorder(links,Bank,lab.sandbox,lab.stability.lab.comparison.parameters);
            lumbarWeightGradient=WeightGradient(waist);
            chestWeightGradient=WeightGradient(trunk);
        }

        float WeightGradient(ArticulationBody joint)
        {
            float result=0;
            Vector3 origin=joint.transform.TransformPoint(joint.anchorPosition);
            foreach(var link in links)
                if(link.transform.IsChildOf(joint.transform))result+=link.mass*Gravity*Mathf.Max(0,link.worldCenterOfMass.y-origin.y);
            return result;
        }

        FloorContactSensor SetupFoot(string name,BoxCollider floor,HashSet<Collider> body)
        {
            var link=links.Single(b=>b.name==name);
            var sensor=link.gameObject.AddComponent<FloorContactSensor>();
            sensor.Setup(link.GetComponentInChildren<BoxCollider>(),floor,body);
            return sensor;
        }

        void FixedUpdate()
        {
            if(!lab||!lab.Verified)return;
            if(!pelvis||!pelvis.gameObject.activeInHierarchy)Attach();
            const float step=Human006Bootstrap.Step;
            Ledger.ReadElapsed(step);
            Left=leftFoot.Consume(step);
            Right=rightFoot.Consume(step);
            HasCop=FloorContactSensor.Center(Left,Right,out var cop);
            Vector3 com=Vector3.zero,velocity=Vector3.zero;
            foreach(var link in links)
            {
                com+=link.mass*link.worldCenterOfMass;
                velocity+=link.mass*link.linearVelocity;
            }
            com/=75;velocity/=75;
            float omega=Mathf.Sqrt(Gravity/ReferenceHeight);
            Vector2 xcom=Ground(com)+Ground(velocity)/omega;
            supportCount=BuildSupport();
            float margin=SupportMargin(xcom,supportCount);
            if(!targetReady&&Left.Grounded&&Right.Grounded)
            {
                stanceTarget=Ground(com);
                targetReady=true;
            }
            Current=new DelayedSensoryBuffer.Observation(com,velocity,Ground(cop),xcom,trunk.transform.up,
                trunk.angularVelocity,Left.Grounded,Right.Grounded,margin);
            var delayed=delay.Push(Current);
            pressureReady=delay.Pressure(Current.Cop,Left.Force.y,Right.Force.y,out filteredPressure);
            if(Mode==BodyMode.Passive)
            {
                Array.Clear(demand,0,demand.Length);
                Bank.Step(step,demand,0,0,neutral);
            }
            else
            {
                float kp=Mode==BodyMode.Active?1.45f:.90f;
                float kd=Mode==BodyMode.Active?.42f:.25f;
                float tone=Mode==BodyMode.Active?.12f:.05f;
                Demand(delayed,kp,kd);
                Bank.Step(step,demand,tone,Authority,neutral);
            }
            Ledger.HoldForNextStep();
        }

        void Demand(DelayedSensoryBuffer.Observation delayed,float kp,float kd)
        {
            int count=(Left.Grounded?1:0)+(Right.Grounded?1:0);
            Vector2 pitchAndRoll=Vector2.zero;
            Vector2 pressureMoment=Vector2.zero;
            float loadShareMoment=0;
            if(targetReady&&count>0)
            {
                Vector2 delta=Ground(delayed.Com)-BalanceTarget;
                Vector2 rate=Ground(delayed.Velocity);
                pitchAndRoll=GravitationalGradient/ReferenceHeight*(kp*delta+kd*rate)/count;
                if(HasCop&&pressureReady&&supportCount>=3)
                {
                    Vector2 requestedPressure=BalanceTarget+kp*(Current.XCom-BalanceTarget);
                    Vector2 reachable=BoundPressure(requestedPressure);
                    pressureMoment=75*Gravity*(reachable-filteredPressure)/count;
                }
                if(UseLoadShare&&count==2&&shift.x!=0&&pressureReady)
                {
                    float span=leftAnkle.worldCenterOfMass.x-rightAnkle.worldCenterOfMass.x;
                    if(Mathf.Abs(span)>.01f)
                    {
                        float desiredLeft=Mathf.Clamp01(.5f+shift.x/span);
                        float actualLeft=delay.AverageLeft/Mathf.Max(1,delay.AverageLeft+delay.AverageRight);
                        // Difference in vertical support force times the
                        // measured stance width yields an internal hip moment.
                        loadShareMoment=-(desiredLeft-actualLeft)*span*75*Gravity*.5f;
                    }
                }
            }
            pelvis.GetJointGravityForces(gravityForces);
            for(int i=0;i<Bank.Axes.Count;i++)
            {
                var axis=Bank.Axes[i];
                float requestedAngle=neutral[i];
                float rate=axis.Link.jointVelocity[axis.LocalIndex];
                float step=Human006Bootstrap.Step;
                float stiffness=axis.Cap*kp,damping=axis.Cap*kd;
                var parent=axis.Link.transform.parent.GetComponent<ArticulationBody>();
                Vector3 unit=axis.LocalIndex==0?Vector3.right:axis.LocalIndex==1?Vector3.up:Vector3.forward;
                Vector3 world=parent.transform.rotation*axis.Link.parentAnchorRotation*unit;
                float mobility=MuscleActuatorBank.Mobility(axis.Link,parent,world);
                if(UseTransferPose&&axis.LocalIndex!=1)
                {
                    bool left=axis.Link==leftHip||axis.Link==leftAnkle;
                    bool right=axis.Link==rightHip||axis.Link==rightAnkle;
                    if(left||right)
                    {
                        float length=left?legLengthLeft:legLengthRight;
                        // Angle targets only. The existing actuator still
                        // moves the joints through bounded physical torque.
                        // The two targets keep a level sole during the lean.
                        Vector3 legTarget=new Vector3(Mathf.Atan2(shift.y,length),0,-Mathf.Atan2(shift.x,length));
                        bool ankle=axis.Link==leftAnkle||axis.Link==rightAnkle;
                        requestedAngle+=(ankle?-1:1)*Vector3.Dot(legTarget,world);
                    }
                }
                float error=requestedAngle-axis.Link.jointPosition[axis.LocalIndex];
                // Keep the static restoring moment at a loaded stance joint.
                // Limit the discrete spring-to-inertia ratio and evaluate its
                // velocity feedback implicitly in the two-segment model.
                stiffness=Mathf.Min(stiffness,.5f/(step*step*mobility));
                float coefficient=damping+stiffness*step;
                float target=stiffness*error-coefficient*rate/(1+step*coefficient*mobility);
                if(count>0&&axis.LocalIndex!=1&&(axis.Link==waist||axis.Link==trunk))
                {
                    // Tilt of the load above the joint is observable even
                    // when the whole-body COM is still inside both feet.
                    float scale=axis.Link==waist?lumbarWeightGradient:chestWeightGradient;
                    Vector3 tilt=Vector3.Cross(Current.TrunkUp,Vector3.up);
                    float correction=scale*(kp*Vector3.Dot(tilt,world)-kd*Vector3.Dot(Current.TrunkAngular,world));
                    target+=correction/(1+step*scale*(kd+step*kp)*mobility);
                }
                // Only internal, XML-capped torques. No base/root force is allowed.
                // The reduced-coordinate gravity term is enabled during physical support.
                if(count!=0&&axis.NativeIndex<gravityForces.Count)target+=gravityForces[axis.NativeIndex];
                bool support=axis.Link==leftAnkle&&Left.Grounded||axis.Link==rightAnkle&&Right.Grounded;
                if(support)
                {
                    bool bounded=LimitTransferWrench&&shift.sqrMagnitude>0&&pressureReady;
                    bool isLeft=axis.Link==leftAnkle;
                    float sideLoad=isLeft?delay.AverageLeft:delay.AverageRight;
                    float distribution=bounded?count*sideLoad/Mathf.Max(1,delay.AverageLeft+delay.AverageRight):1;
                    if(axis.LocalIndex==0)target+=distribution*(pitchAndRoll.y+pressureMoment.y);
                    if(axis.LocalIndex==2)target-=distribution*(pitchAndRoll.x+pressureMoment.x);
                    if(bounded&&axis.LocalIndex!=1)
                        target=BoundAnkleMoment(target,axis,isLeft?leftFoot:rightFoot,sideLoad);
                }
                bool stanceHip=axis.Link==leftHip&&Left.Grounded||axis.Link==rightHip&&Right.Grounded;
                if(stanceHip&&axis.LocalIndex==2)
                {
                    // Weight transfer starts with an internal hip reaction on
                    // the physically loaded leg. A local roll reflex can act
                    // before the delayed whole-body balance signal arrives.
                    float supported=Left.Force.y+Right.Force.y;
                    float fraction=(axis.Link==leftHip?Left.Force.y:Right.Force.y)/supported;
                    float tilt=Vector3.Dot(Vector3.Cross(pelvis.transform.up,Vector3.up),world);
                    float angular=Vector3.Dot(pelvis.angularVelocity,world);
                    float scale=GravitationalGradient*fraction;
                    float feedback=scale*(kp*tilt-kd*angular);
                    target-=feedback/(1+step*scale*(kd+step*kp)*mobility);
                    target-=loadShareMoment*Vector3.Dot(world,Vector3.forward);
                }
                demand[i]=target;
            }
        }

        static float BoundAnkleMoment(float requested,MuscleActuatorBank.Axis axis,FloorContactSensor foot,float forceY)
        {
            Vector3 pivot=axis.Link.transform.TransformPoint(axis.Link.anchorPosition);
            float lo=0,hi=0;
            for(int i=0;i<4;i++)
            {
                Vector3 lever=foot.Corner(i)-pivot;
                float component=axis.LocalIndex==0?lever.z:-lever.x;
                lo=Mathf.Min(lo,component);hi=Mathf.Max(hi,component);
            }
            return Mathf.Clamp(requested,lo*forceY,hi*forceY);
        }

        int BuildSupport()
        {
            int count=0;
            AddFoot(leftFoot,Left,ref count);
            AddFoot(rightFoot,Right,ref count);
            for(int i=1;i<count;i++)
            {
                var current=footprint[i];int j=i-1;
                while(j>=0&&(current.x<footprint[j].x||current.x==footprint[j].x&&current.y<footprint[j].y))
                {footprint[j+1]=footprint[j];j--;}
                footprint[j+1]=current;
            }
            int n=0;
            for(int i=0;i<count;i++)
            {
                while(n>=2&&Cross(hull[n-1]-hull[n-2],footprint[i]-hull[n-1])<=0)n--;
                hull[n++]=footprint[i];
            }
            int lower=n;
            for(int i=count-2;i>=0;i--)
            {
                while(n>lower&&Cross(hull[n-1]-hull[n-2],footprint[i]-hull[n-1])<=0)n--;
                hull[n++]=footprint[i];
            }
            return n>1?n-1:n;
        }

        void AddFoot(FloorContactSensor foot,FloorContactSensor.Sample sample,ref int count)
        {
            if(!sample.Grounded)return;
            for(int i=0;i<4;i++)
                if(sample.SoleClearance[i]<=.010f)footprint[count++]=Ground(foot.Corner(i));
        }

        float SupportMargin(Vector2 capture,int count)
        {
            if(count<3)return -1;
            float margin=float.PositiveInfinity;
            for(int i=0;i<count;i++)
            {
                Vector2 edge=hull[(i+1)%count]-hull[i];
                if(edge.sqrMagnitude>1e-10f)margin=Mathf.Min(margin,Cross(edge,capture-hull[i])/edge.magnitude);
            }
            return margin;
        }

        Vector2 BoundPressure(Vector2 requested)
        {
            if(SupportMargin(requested,supportCount)>=0)return requested;
            Vector2 closest=hull[0];
            float squared=float.PositiveInfinity;
            for(int i=0;i<supportCount;i++)
            {
                Vector2 a=hull[i];Vector2 edge=hull[(i+1)%supportCount]-a;
                if(edge.sqrMagnitude<1e-10f)continue;
                Vector2 onEdge=a+edge*Mathf.Clamp01(Vector2.Dot(requested-a,edge)/edge.sqrMagnitude);
                float distance=(onEdge-requested).sqrMagnitude;
                if(distance<squared){closest=onEdge;squared=distance;}
            }
            return closest;
        }

        static float Cross(Vector2 a,Vector2 b)=>a.x*b.y-a.y*b.x;
        static Vector2 Ground(Vector3 value)=>new Vector2(value.x,value.z);

        void OnDestroy()=>Ledger?.Dispose();
    }
}
