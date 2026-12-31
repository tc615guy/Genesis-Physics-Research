using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Xml.Linq;
using UnityEngine;

namespace Human006
{
    public sealed class MuscleActuatorBank
    {
        // From HUMAN-006-VALIDATION.py. This is an engineering speed
        // normalization for the prototype, not a measured muscle coefficient.
        public const float ScreenSpeedRadiansPerSecond=12f;
        public const float BilateralAnkleStiffnessPerActivation=.8f*725f;
        readonly ArticulationBody root;
        readonly List<float> torqueBuffer;
        readonly Axis[] axes;

        public readonly struct Axis
        {
            public readonly ArticulationBody Link;
            public readonly string Name;
            public readonly float Cap;
            public readonly int LocalIndex;
            public readonly int NativeIndex;
            internal Axis(ArticulationBody link,string name,float cap,int localIndex,int nativeIndex)
            {
                Link=link; Name=name; Cap=cap; LocalIndex=localIndex; NativeIndex=nativeIndex;
            }
        }

        public IReadOnlyList<Axis> Axes=>axes;
        public readonly float[] Agonist;
        public readonly float[] Antagonist;
        public readonly float[] Applied;
        public readonly float[] ExcitationAgonist;
        public readonly float[] ExcitationAntagonist;
        public int SaturatedAxes { get; private set; }

        public MuscleActuatorBank(ArticulationBody[] links,TextAsset baseline)
        {
            root=links.Single(link=>link.isRoot);
            var motors=XDocument.Parse(baseline.text).Root.Element("actuator").Elements("motor").ToDictionary(
                actuator=>actuator.Attribute("joint").Value,actuator=>ParseCap(actuator.Attribute("ctrlrange").Value));
            var starts=new List<int>();
            root.GetDofStartIndices(starts);
            torqueBuffer=new List<float>();
            root.GetJointForces(torqueBuffer);
            var mapped=new List<Axis>(motors.Count);
            var unique=new HashSet<int>();
            foreach(var link in links)
            {
                if(link.isRoot)continue;
                int start=starts[link.index];
                for(int i=0;i<link.dofCount;i++)
                {
                    string joint=link.name+"_"+i;
                    int native=start+i;
                    if(native<0||native>=torqueBuffer.Count||!unique.Add(native))
                        throw new InvalidOperationException($"Cannot map {joint}: native={native}, linkIndex={link.index}, nativeForces={torqueBuffer.Count}, starts=[{string.Join(",",starts)}].");
                    mapped.Add(new Axis(link,joint,motors[joint],i,native));
                }
            }
            axes=mapped.OrderBy(axis=>axis.NativeIndex).ToArray();
            if(axes.Length!=37||axes.Any(axis=>!axis.Link))throw new InvalidOperationException("Invalid XML to reduced-coordinate torque map.");
            Agonist=new float[axes.Length];
            Antagonist=new float[axes.Length];
            ExcitationAgonist=new float[axes.Length];
            ExcitationAntagonist=new float[axes.Length];
            Applied=new float[axes.Length];
        }

        static float ParseCap(string ctrl)
        {
            var limits=ctrl.Split(new[]{' '},StringSplitOptions.RemoveEmptyEntries);
            float lo=float.Parse(limits[0],CultureInfo.InvariantCulture);
            float hi=float.Parse(limits[1],CultureInfo.InvariantCulture);
            if(hi<=0||Mathf.Abs(lo+hi)>1e-6f)throw new InvalidOperationException("Expected a symmetric finite engineering torque cap.");
            return hi;
        }

        public static float ForceVelocity(float normalizedVelocity)
        {
            if(normalizedVelocity>=0)return Mathf.Min(1.4f,(1+1.8f*normalizedVelocity)/(1+normalizedVelocity));
            return normalizedVelocity<=-1?0:(1+normalizedVelocity)/(1-4*normalizedVelocity);
        }

        public static float Torque(float cap,float agonist,float antagonist,float normalizedJointRate,float stiffnessWork)
        {
            return Mathf.Clamp(cap*(agonist*ForceVelocity(-normalizedJointRate)-
                antagonist*ForceVelocity(normalizedJointRate))+stiffnessWork,-cap,cap);
        }

        public static float AnkleShortRangeTorque(float agonist,float antagonist,float displacement)
        {
            float equalTone=2*Mathf.Min(agonist,antagonist);
            return -.5f*BilateralAnkleStiffnessPerActivation*equalTone*displacement;
        }

        public void Step(float dt,float[] demand,float baselineTone,float authority,float[] neutralAngles)
        {
            SaturatedAxes=0;
            for(int i=0;i<torqueBuffer.Count;i++)torqueBuffer[i]=0;
            for(int i=0;i<axes.Length;i++)
            {
                var axis=axes[i];
                float effort=Mathf.Clamp(demand[i]/axis.Cap,-1,1);
                ExcitationAgonist[i]=Mathf.Clamp01((baselineTone+Mathf.Max(0,effort))*authority);
                ExcitationAntagonist[i]=Mathf.Clamp01((baselineTone+Mathf.Max(0,-effort))*authority);
                Agonist[i]=ActivationDynamics.Advance(Agonist[i],ExcitationAgonist[i],dt);
                Antagonist[i]=ActivationDynamics.Advance(Antagonist[i],ExcitationAntagonist[i],dt);
                float rate=axis.Link.jointVelocity[axis.LocalIndex];
                float stiffness=0;
                if(axis.LocalIndex==0&&(axis.Link.name=="foot_L"||axis.Link.name=="foot_R"))
                {
                    float displacement=axis.Link.jointPosition[0]-neutralAngles[i];
                    stiffness=AnkleShortRangeTorque(Agonist[i],Antagonist[i],displacement);
                }
                float torque=Torque(axis.Cap,Agonist[i],Antagonist[i],rate/ScreenSpeedRadiansPerSecond,stiffness);
                Applied[i]=torque;
                torqueBuffer[axis.NativeIndex]=torque;
                if(Mathf.Abs(torque)>=axis.Cap-1e-6f)SaturatedAxes++;
            }
            root.SetJointForces(torqueBuffer);
        }
    }
}
