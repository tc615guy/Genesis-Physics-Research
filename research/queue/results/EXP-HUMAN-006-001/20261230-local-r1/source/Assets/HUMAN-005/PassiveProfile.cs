using System;
using UnityEngine;

namespace Human005
{
    [Serializable]
    public sealed class PassiveProfile
    {
        [Serializable] public sealed class Term
        {
            public float[] axis;
            public double logAmplitude, slope, maxStretch;
        }

        [Serializable] public sealed class InertiaReference
        {
            public string segment;
            public float[] radii;
        }

        public Term[] terms;
        public InertiaReference[] inertias;
        public double kneeDamping;

        public Vector3 ElasticMoment(double hip, double knee, double ankle, out double potential)
        {
            potential = 0;
            double h = 0, k = 0, a = 0;
            foreach (var term in terms)
            {
                var axis = term.axis;
                double stretch = hip*axis[0] + knee*axis[1] + ankle*axis[2];
                double clipped = Math.Min(stretch,term.maxStretch);
                double force = Math.Exp(term.logAmplitude+term.slope*clipped);
                potential += force*(1/term.slope + stretch - clipped);
                h -= axis[0]*force;
                k -= axis[1]*force;
                a -= axis[2]*force;
            }
            return new Vector3((float)h,(float)k,(float)a);
        }

        public static string SegmentType(string name) =>
            name.EndsWith("_L",StringComparison.Ordinal)||name.EndsWith("_R",StringComparison.Ordinal)
                ?name.Substring(0,name.Length-2):name;

        public void ApplyAnatomy(ArticulationBody link)
        {
            string type = SegmentType(link.name);
            var box = link.GetComponentInChildren<BoxCollider>();
            var reference = Array.Find(inertias,x=>x.segment==type);
            bool foot = type=="foot";
            float length = foot?box.size.z:box.size.y;
            float scale = length*.01f;
            var r = reference.radii;
            Vector3 axes = new Vector3(r[0],foot?r[1]:r[2],foot?r[2]:r[1])*scale;
            link.inertiaTensor = link.mass*Vector3.Scale(axes,axes);
            link.inertiaTensorRotation = Quaternion.identity;

            bool left = link.name.EndsWith("_L",StringComparison.Ordinal);
            switch (type)
            {
                case "thigh":
                    link.xDrive = Limits(link.xDrive,-120,30);
                    link.yDrive = Limits(link.yDrive,-45,45);
                    link.zDrive = Limits(link.zDrive,left?-45:-30,left?30:45);
                    break;
                case "shank": link.xDrive=Limits(link.xDrive,0,135);break;
                case "foot":
                    link.xDrive = Limits(link.xDrive,-20,50);
                    link.yDrive = Limits(link.yDrive,-20,20);
                    link.zDrive = Limits(link.zDrive,left?-15:-25,left?25:15);
                    break;
                case "upper_arm": link.xDrive=Limits(link.xDrive,-180,60);break;
                case "forearm": link.xDrive=Limits(link.xDrive,-145,0);break;
            }
        }

        static ArticulationDrive Limits(ArticulationDrive drive,float low,float high)
        {
            drive.lowerLimit=low;
            drive.upperLimit=high;
            return drive;
        }
    }

    sealed class SagittalJoint
    {
        public readonly ArticulationBody link;
        readonly ArticulationBody parent;
        readonly float sign;
        Vector3 gradient;
        public float Angle {get; private set;}
        public float Velocity {get; private set;}

        public SagittalJoint(ArticulationBody child,float clinicalSign)
        {
            link=child;
            parent=child.transform.parent.GetComponent<ArticulationBody>();
            sign=clinicalSign;
        }

        public void Read()
        {
            Quaternion basis=parent.transform.rotation*link.parentAnchorRotation;
            Quaternion q=Quaternion.Inverse(basis)*(link.transform.rotation*link.anchorRotation);
            float denominator=q.x*q.x+q.w*q.w;
            // Native swing limits keep the twist decomposition away from its
            // singularity. Skip the wrench if an extreme collision violates it.
            if(denominator<1e-6f){gradient=Vector3.zero;Angle=Velocity=0;return;}
            Angle=sign*Mathf.DeltaAngle(0,2*Mathf.Atan2(q.x,q.w)*Mathf.Rad2Deg)*Mathf.Deg2Rad;
            // The Jacobian of 2 atan2(x,w) gives the work-conjugate torque
            // direction even when the spherical joint has nonzero swing.
            gradient=sign*(basis*new Vector3(1,(q.w*q.z+q.x*q.y)/denominator,(-q.w*q.y+q.x*q.z)/denominator));
            Velocity=Vector3.Dot(gradient,link.angularVelocity-parent.angularVelocity);
        }

        public void Apply(float moment)
        {
            Vector3 torque=moment*gradient;
            link.AddTorque(torque,ForceMode.Force);
            parent.AddTorque(-torque,ForceMode.Force);
        }
    }
}
