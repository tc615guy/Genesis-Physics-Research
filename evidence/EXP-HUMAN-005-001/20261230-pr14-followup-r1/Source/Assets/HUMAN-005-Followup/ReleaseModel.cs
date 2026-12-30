using System;
using System.Collections.Generic;
using UnityEngine;

namespace Human005
{
    [Serializable]
    public sealed class ReleaseSpec
    {
        public string name, method;
        public int hz=120, substeps=1;
        public int stepsOverride;
        public double hip, ankle, pitch, initial, viscous, angular, min=0, max=135;
        public double initialVelocity, push, pushUntil;
        public bool elastic, measuredSlice;
    }

    [Serializable]
    public struct ReleaseState
    {
        public double q, v;
        public ReleaseState(double angle,double velocity){q=angle;v=velocity;}
    }

    public sealed class ReleaseModel
    {
        public const double G=9.80665, Degrees=Math.PI/180;
        readonly PassiveProfile profile;
        public readonly double mass, radius, inertia, comInertia;
        public ReleaseModel(PassiveProfile p,double m,double r,double ip)
        {profile=p;mass=m;radius=r;inertia=ip;comInertia=ip-m*r*r;}

        public double Elastic(ReleaseSpec spec,double q,out double potential)
        {
            potential=0;
            if(!spec.elastic)return 0;
            double torque=0;
            foreach(var term in profile.terms)
            {
                var v=term.axis;
                double length=v[0]*spec.hip*Degrees+v[1]*q+v[2]*spec.ankle*Degrees;
                double sample=Math.Min(length,term.maxStretch);
                double tension=Math.Exp(term.logAmplitude+term.slope*sample);
                potential+=tension*(1/term.slope+length-sample);
                torque-=v[1]*tension;
            }
            return torque;
        }

        public double Gravity(ReleaseSpec spec,double q) => -mass*G*radius*Math.Sin(spec.pitch*Degrees+q);
        public double GravitationalEnergy(ReleaseSpec spec,double q) =>
            mass*G*radius*(1-Math.Cos(spec.pitch*Degrees+q));

        public double Torque(ReleaseSpec spec,ReleaseState s,double applied) =>
            Gravity(spec,s.q)+Elastic(spec,s.q,out _)+applied-(spec.viscous+spec.angular*comInertia)*s.v;

        public ReleaseState Midpoint(ReleaseSpec spec,ReleaseState start,double dt,double applied)
        {
            double q=start.q+dt*start.v+.5*dt*dt*Torque(spec,start,applied)/inertia;
            double Residual(double end)
            {
                var middle=new ReleaseState(.5*(start.q+end),(end-start.q)/dt);
                return end-start.q-dt*start.v-.5*dt*dt*Torque(spec,middle,applied)/inertia;
            }
            for(int iteration=0;iteration<20;iteration++)
            {
                double r=Residual(q);
                if(Math.Abs(r)<1e-13)
                    return new ReleaseState(q,2*(q-start.q)/dt-start.v);
                const double epsilon=1e-6;
                q-=r/((Residual(q+epsilon)-Residual(q-epsilon))/(2*epsilon));
            }
            throw new InvalidOperationException("Midpoint did not converge.");
        }

        public ReleaseState Step(ReleaseSpec spec,ReleaseState start,double dt,double applied)
        {
            if(spec.method=="midpoint")return Midpoint(spec,start,dt,applied);
            double velocity=start.v+dt*Torque(spec,start,applied)/inertia;
            return new ReleaseState(start.q+dt*velocity,velocity);
        }
    }

    // Keep component totals independent. Constraint dissipation is added only
    // when the event state is directly known or solved in the analytical model.
    public sealed class EnergyLedger
    {
        struct Sum
        {
            public double value;
            double rounding;
            public void Add(double input)
            {
                double increment=input-rounding;
                double next=value+increment;
                rounding=(next-value)-increment;
                value=next;
            }
        }

        Sum external, viscous, angular, constraint, elasticError, viscousError;
        readonly double start, startReduced;
        public EnergyLedger(double initial,double reduced)
        {start=initial;startReduced=reduced;}

        public LedgerFrame Step(double t,ReleaseState state,double kinetic,double gravity,double elastic,double reduced,
            double externalWork,double viscousLoss,double angularLoss,double constraintLoss,bool stop,bool unknownConstraint,
            double heldElasticError,double heldViscousError)
        {
            double e=kinetic+gravity+elastic;
            external.Add(externalWork);
            viscous.Add(viscousLoss);
            angular.Add(angularLoss);
            constraint.Add(constraintLoss);
            elasticError.Add(heldElasticError);
            viscousError.Add(heldViscousError);
            return new LedgerFrame{
                t=t,q=state.q,v=state.v,kinetic=kinetic,gravity=gravity,elastic=elastic,energy=e,reducedEnergy=reduced,
                externalWork=externalWork,viscousLoss=viscousLoss,angularLoss=angularLoss,constraintLoss=constraintLoss,
                externalWorkTotal=external.value,viscousLossTotal=viscous.value,
                angularLossTotal=angular.value,constraintLossTotal=constraint.value,
                elasticHoldError=heldElasticError,viscousHoldError=heldViscousError,
                elasticHoldErrorTotal=elasticError.value,viscousHoldErrorTotal=viscousError.value,
                residual=e-start-external.value+viscous.value+angular.value+constraint.value,
                reducedResidual=reduced-startReduced-external.value+viscous.value+angular.value+constraint.value,
                stop=stop,constraintLossUnknown=unknownConstraint
            };
        }
    }

    [Serializable]
    public struct LedgerFrame
    {
        public double t,q,v,kinetic,gravity,elastic,energy,reducedEnergy,
            externalWork,viscousLoss,angularLoss,constraintLoss,elasticHoldError,viscousHoldError,
            externalWorkTotal,viscousLossTotal,angularLossTotal,constraintLossTotal,
            elasticHoldErrorTotal,viscousHoldErrorTotal,residual,reducedResidual;
        public bool stop,constraintLossUnknown;
    }

    [Serializable]
    public sealed class ReleaseTrace
    {
        public ReleaseSpec settings;
        public string implementation;
        public double mass,radius,inertia,comInertia,dt,maxBaseDrift,maxNativeTorqueError;
        public double maxAbsSubstepResidual,maxPositiveSubstepResidual;
        public double maxPositiveResidualAwayFromStops,maxRawEnergyIncrease,maxElasticHoldError;
        public int resolvedStopEvents,unknownStopSteps;
        public List<LedgerFrame> frames=new List<LedgerFrame>();
    }

    public static class ReleaseIntegrator
    {
        public static ReleaseTrace Simulate(ReleaseModel model,ReleaseSpec spec)
        {
            double dt=1.0/(spec.hz*spec.substeps), time=0;
            double lo=spec.min*ReleaseModel.Degrees, hi=spec.max*ReleaseModel.Degrees;
            var state=new ReleaseState(spec.initial*ReleaseModel.Degrees,spec.initialVelocity);
            model.Elastic(spec,state.q,out double u);
            double initialKinetic=.5*model.inertia*state.v*state.v;
            double initial=initialKinetic+model.GravitationalEnergy(spec,state.q)+u;
            var ledger=new EnergyLedger(initial,initial);
            var trace=NewTrace(model,spec,"scalar");
            var last=ledger.Step(0,state,initialKinetic,model.GravitationalEnergy(spec,state.q),u,initial,0,0,0,0,false,false,0,0);
            trace.frames.Add(last);
            int steps=spec.stepsOverride>0?spec.stepsOverride:8*spec.hz*spec.substeps;
            for(int step=1;step<=steps;step++)
            {
                double applied=time+dt*.5<spec.pushUntil?spec.push:0;
                var start=state;
                state=model.Step(spec,start,dt,applied);
                double viscous=0, angular=0, loss=0;
                bool hit=state.q<lo||state.q>hi;
                if(hit)
                {
                    double boundary=state.q<lo?lo:hi;
                    double left=0,right=dt;
                    for(int i=0;i<45;i++)
                    {
                        double midway=.5*(left+right);
                        var trial=model.Step(spec,start,midway,applied);
                        if((trial.q-boundary)*(state.q-boundary)>0)right=midway;
                        else left=midway;
                    }
                    double split=.5*(left+right);
                    var contact=model.Step(spec,start,split,applied);
                    Work(model,spec,start,contact,split,ref viscous,ref angular);
                    loss=.5*model.inertia*contact.v*contact.v;
                    var atStop=new ReleaseState(boundary,0);
                    bool outward=model.Torque(spec,atStop,applied)*(boundary==lo?-1:1)>0;
                    state=outward?atStop:model.Step(spec,atStop,dt-split,applied);
                    if(!outward)Work(model,spec,atStop,state,dt-split,ref viscous,ref angular);
                    trace.resolvedStopEvents++;
                }
                else Work(model,spec,start,state,dt,ref viscous,ref angular);
                double heldError=spec.method=="lagged"&&!hit?
                    model.Elastic(spec,start.q,out double oldU)*(state.q-start.q)+Potential(model,spec,state.q)-oldU:0;
                double kinetic=.5*model.inertia*state.v*state.v;
                double gravity=model.GravitationalEnergy(spec,state.q);
                model.Elastic(spec,state.q,out u);
                time=step*dt;
                var frame=ledger.Step(time,state,kinetic,gravity,u,kinetic+gravity+u,
                    applied*(state.q-start.q),viscous,angular,loss,hit,false,heldError,0);
                Record(trace,last,frame);
                if(step%spec.substeps==0||hit)trace.frames.Add(frame);
                last=frame;
            }
            return trace;
        }

        public static ReleaseTrace NewTrace(ReleaseModel model,ReleaseSpec spec,string type) =>
            new ReleaseTrace{settings=spec,implementation=type,mass=model.mass,radius=model.radius,
                inertia=model.inertia,comInertia=model.comInertia,dt=1.0/(spec.hz*spec.substeps)};

        public static void Record(ReleaseTrace trace,LedgerFrame before,LedgerFrame after)
        {
            double delta=after.residual-before.residual;
            trace.maxAbsSubstepResidual=Math.Max(trace.maxAbsSubstepResidual,Math.Abs(delta));
            trace.maxPositiveSubstepResidual=Math.Max(trace.maxPositiveSubstepResidual,delta);
            if(!before.stop&&!after.stop)
                trace.maxPositiveResidualAwayFromStops=Math.Max(trace.maxPositiveResidualAwayFromStops,delta);
            trace.maxRawEnergyIncrease=Math.Max(trace.maxRawEnergyIncrease,after.energy-before.energy);
            trace.maxElasticHoldError=Math.Max(trace.maxElasticHoldError,after.elasticHoldError);
        }

        static double Potential(ReleaseModel model,ReleaseSpec spec,double q)
        {model.Elastic(spec,q,out double potential);return potential;}

        static void Work(ReleaseModel model,ReleaseSpec spec,ReleaseState a,ReleaseState b,double dt,
            ref double viscous,ref double angular)
        {
            double v2=spec.method=="midpoint"?.25*(a.v+b.v)*(a.v+b.v):.5*(a.v*a.v+b.v*b.v);
            viscous+=dt*spec.viscous*v2;
            angular+=dt*spec.angular*model.comInertia*v2;
        }
    }
}
