using System;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace Human005
{
    public static class NativeRelease
    {
        public static ReleaseTrace Run(Scene scene,ReleaseModel model,ReleaseSpec spec)
        {
            var physics=scene.GetPhysicsScene();
            var pivot=new GameObject(spec.name);
            pivot.SetActive(false);
            SceneManager.MoveGameObjectToScene(pivot,scene);
            pivot.transform.rotation=Quaternion.Euler((float)spec.pitch,0,0);
            var root=pivot.AddComponent<ArticulationBody>();
            var linkObject=new GameObject("Compound shank and foot");
            linkObject.transform.SetParent(pivot.transform,false);
            var link=linkObject.AddComponent<ArticulationBody>();
            link.jointType=ArticulationJointType.RevoluteJoint;
            link.twistLock=ArticulationDofLock.LimitedMotion;
            link.matchAnchors=false;
            link.anchorPosition=link.parentAnchorPosition=Vector3.zero;
            link.anchorRotation=link.parentAnchorRotation=Quaternion.identity;
            link.xDrive=new ArticulationDrive{lowerLimit=(float)spec.min,upperLimit=(float)spec.max};
            link.mass=(float)model.mass;
            link.automaticCenterOfMass=false;
            link.centerOfMass=Vector3.down*(float)model.radius;
            link.automaticInertiaTensor=false;
            link.inertiaTensor=Vector3.one*(float)model.comInertia;
            link.angularDamping=(float)spec.angular;
            link.linearDamping=link.jointFriction=link.sleepThreshold=0;
            link.solverIterations=24;
            link.solverVelocityIterations=12;
            pivot.SetActive(true);
            link.jointPosition=new ArticulationReducedSpace((float)(spec.initial*ReleaseModel.Degrees));
            link.jointVelocity=new ArticulationReducedSpace((float)spec.initialVelocity);
            root.immovable=true;
            root.useGravity=false;
            if(!root.isRoot||!root.immovable)throw new InvalidOperationException("Native fixture must have a fixed base.");

            var trace=ReleaseIntegrator.NewTrace(model,spec,"PhysX ArticulationBody");
            var joint=new SagittalJoint(link,1);
            var pivotStart=pivot.transform.position;
            var start=State(link);
            var energy=Energy(model,spec,link,start);
            var ledger=new EnergyLedger(energy.kinetic+energy.gravity+energy.elastic,energy.reduced);
            var last=ledger.Step(0,start,energy.kinetic,energy.gravity,energy.elastic,energy.reduced,0,0,0,0,false,false,0,0);
            trace.frames.Add(last);
            bool wasAtStop=false;
            int steps=spec.stepsOverride>0?spec.stepsOverride:8*spec.hz*spec.substeps;
            for(int tick=1;tick<=steps;tick++)
            {
                double dt=trace.dt,t=(tick-1)*dt;
                double applied=t+dt*.5<spec.pushUntil?spec.push:0;
                double tauAngle=start.q,tauSpeed=start.v;
                if(spec.method=="midpoint-sampled")
                {
                    var lookahead=model.Midpoint(spec,start,dt,applied);
                    tauAngle=.5*(start.q+lookahead.q);
                    tauSpeed=(lookahead.q-start.q)/dt;
                }
                double elastic=model.Elastic(spec,tauAngle,out _),viscous=-spec.viscous*tauSpeed;
                joint.Read();
                joint.Apply((float)(elastic+viscous+applied));
                Vector3 axis=pivot.transform.right;
                double read=Vector3.Dot(axis,link.GetAccumulatedTorque((float)dt));
                trace.maxNativeTorqueError=Math.Max(trace.maxNativeTorqueError,Math.Abs(read-elastic-viscous-applied));
                physics.Simulate((float)dt);
                var end=State(link);
                var next=Energy(model,spec,link,end);
                trace.maxBaseDrift=Math.Max(trace.maxBaseDrift,Vector3.Distance(pivotStart,pivot.transform.position));
                bool atLow=end.q<=(spec.min+.05)*ReleaseModel.Degrees;
                bool atHigh=end.q>=(spec.max-.05)*ReleaseModel.Degrees;
                bool atStop=(atLow&&start.v<-.01)||(atHigh&&start.v>.01);
                bool stopEntry=atStop&&!wasAtStop;
                // Constraint impulses are not exposed on this native path. An
                // impact-window residual remains unallocated, never zeroed.
                if(stopEntry)trace.unknownStopSteps++;
                double dq=end.q-start.q;
                double viscousIntegral=.5*spec.viscous*dt*(start.v*start.v+end.v*end.v);
                double angularIntegral=.5*spec.angular*model.comInertia*dt*(start.v*start.v+end.v*end.v);
                var frame=ledger.Step(t+dt,end,next.kinetic,next.gravity,next.elastic,next.reduced,
                    applied*dq,viscousIntegral,angularIntegral,0,stopEntry,stopEntry,
                    elastic*dq+next.elastic-energy.elastic,viscous*dq+viscousIntegral);
                ReleaseIntegrator.Record(trace,last,frame);
                if(tick%spec.substeps==0||stopEntry)trace.frames.Add(frame);
                last=frame;
                start=end;
                energy=next;
                wasAtStop=atStop;
            }
            pivot.SetActive(false);
            return trace;
        }

        static ReleaseState State(ArticulationBody link) => new ReleaseState(link.jointPosition[0],link.jointVelocity[0]);

        static (double kinetic,double gravity,double elastic,double reduced) Energy(
            ReleaseModel model,ReleaseSpec spec,ArticulationBody link,ReleaseState state)
        {
            model.Elastic(spec,state.q,out double elastic);
            var principalFrame=link.transform.rotation*link.inertiaTensorRotation;
            var omega=Quaternion.Inverse(principalFrame)*link.angularVelocity;
            double kinetic=.5*link.mass*link.linearVelocity.sqrMagnitude+
                .5*Vector3.Dot(Vector3.Scale(link.inertiaTensor,omega),omega);
            double gravity=link.mass*ReleaseModel.G*(link.worldCenterOfMass.y+model.radius);
            double reduced=.5*model.inertia*state.v*state.v+model.GravitationalEnergy(spec,state.q)+elastic;
            return (kinetic,gravity,elastic,reduced);
        }
    }
}
