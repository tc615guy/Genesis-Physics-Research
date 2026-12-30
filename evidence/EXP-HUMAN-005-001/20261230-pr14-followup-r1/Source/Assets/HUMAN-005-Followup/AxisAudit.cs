using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Xml.Linq;
using RagdollsV1;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace Human005
{
    public static class AxisAudit
    {
        [Serializable] public sealed class Coordinate
        {
            public string name,link;
            public int axis;
            public Vector3 xmlAxialBasis,expectedParentAxis,historicalParentAxis,correctedParentAxis;
            public Pulse positive,negative;
        }

        [Serializable] public sealed class Pulse
        {
            public int nativeDofCount;
            public Vector3 appliedChildTorque,appliedParentTorque,relativeRotationDeg,nativeCoordinateDelta;
            public Vector3 actualParentFrameAxis;
            public Quaternion initialRelative,finalRelative;
            public float command;
            public double workJ,cartesianEnergyDeltaJ,physicalFrameEnergyDifferenceJ;
        }

        public static List<Coordinate> Run(Scene scene,TextAsset anatomy,PhysicsMaterial material,PassiveProfile profile)
        {
            var element=XDocument.Parse(anatomy.text);
            var coordinates=new List<Coordinate>();
            var historical=new ReconciledBody(anatomy,material);
            SceneManager.MoveGameObjectToScene(historical.root,scene);
            foreach(var body in element.Descendants("body"))
            foreach(var joint in body.Elements("joint"))
            {
                string name=(string)joint.Attribute("name");
                int axis=int.Parse(name.Substring(name.LastIndexOf('_')+1),CultureInfo.InvariantCulture);
                string link=(string)body.Attribute("name");
                var xyz=((string)joint.Attribute("axis")).Split(' ').Select(t=>float.Parse(t,CultureInfo.InvariantCulture)).ToArray();
                var mjcf=new Vector3(xyz[0],xyz[1],xyz[2]).normalized;
                // Y/Z swap is an improper transform. An axial vector also takes
                // its determinant (-1), unlike a position or a linear velocity.
                Vector3 expected=new Vector3(-mjcf.x,-mjcf.z,-mjcf.y);
                coordinates.Add(new Coordinate{name=name,link=link,axis=axis,xmlAxialBasis=mjcf,
                    expectedParentAxis=expected,historicalParentAxis=historical.links[link].parentAnchorRotation*Basis(axis)});
            }
            historical.root.SetActive(false);
            if(coordinates.Count!=37)throw new InvalidOperationException("Expected 37 authored coordinates.");
            foreach(var coordinate in coordinates)
            {
                coordinate.positive=Measure(scene,anatomy,material,profile,coordinate,1);
                coordinate.negative=Measure(scene,anatomy,material,profile,coordinate,-1);
                coordinate.correctedParentAxis=coordinate.positive.actualParentFrameAxis;
            }
            return coordinates;
        }

        static Vector3 Basis(int axis)
        {
            var direction=Vector3.zero;
            direction[axis]=1;
            return direction;
        }

        static Pulse Measure(Scene scene,TextAsset anatomy,PhysicsMaterial material,PassiveProfile profile,Coordinate coordinate,int direction)
        {
            var rig=new ReconciledBody(anatomy,material);
            SceneManager.MoveGameObjectToScene(rig.root,scene);
            AnatomicalJointFrames.AlignFreshBody(rig.root);
            foreach(var link in rig.links.Values)
            {
                profile.ApplyAnatomy(link);
                link.useGravity=false;
                link.angularDamping=link.linearDamping=link.jointFriction=link.sleepThreshold=0;
                foreach(var collider in link.GetComponentsInChildren<Collider>())collider.enabled=false;
            }
            var root=rig.links["pelvis"];
            root.immovable=true;
            var target=rig.links[coordinate.link];
            var parent=target.transform.parent.GetComponent<ArticulationBody>();
            if(target.jointType==ArticulationJointType.RevoluteJoint)
            {
                float center=Mathf.Clamp(0,target.xDrive.lowerLimit+15,target.xDrive.upperLimit-15);
                target.jointPosition=new ArticulationReducedSpace(center*Mathf.Deg2Rad);
            }

            const float dt=1f/240, magnitude=.6f;
            var physics=scene.GetPhysicsScene();
            physics.Simulate(dt);
            Quaternion Relative()=>Quaternion.Inverse(parent.transform.rotation)*target.transform.rotation;
            var initial=Relative();
            var nativeInitial=NativeVector(target.jointPosition);
            Vector3 expected=coordinate.expectedParentAxis;
            var pulse=new Pulse{nativeDofCount=target.dofCount,initialRelative=initial,command=magnitude*direction,
                actualParentFrameAxis=target.parentAnchorRotation*Basis(coordinate.axis)};
            Quaternion frame=Quaternion.Euler(28,39,-17);
            var bodies=rig.root.GetComponentsInChildren<ArticulationBody>();
            var before=Kinetic(bodies,frame,out double convertedBefore);
            for(int step=0;step<4;step++)
            {
                Vector3 torque=parent.transform.rotation*expected*pulse.command;
                Vector3 omega=target.angularVelocity-parent.angularVelocity;
                target.AddTorque(torque,ForceMode.Force);
                parent.AddTorque(-torque,ForceMode.Force);
                if(step==0)
                {
                    pulse.appliedChildTorque=Quaternion.Inverse(parent.transform.rotation)*target.GetAccumulatedTorque(dt);
                    pulse.appliedParentTorque=Quaternion.Inverse(parent.transform.rotation)*parent.GetAccumulatedTorque(dt);
                }
                physics.Simulate(dt);
                Vector3 after=target.angularVelocity-parent.angularVelocity;
                pulse.workJ+=.5*dt*Vector3.Dot(torque,omega+after);
            }
            pulse.finalRelative=Relative();
            pulse.relativeRotationDeg=RotationVector(pulse.finalRelative*Quaternion.Inverse(initial));
            pulse.nativeCoordinateDelta=NativeVector(target.jointPosition)-nativeInitial;
            var final=Kinetic(bodies,frame,out double convertedFinal);
            pulse.cartesianEnergyDeltaJ=final-before;
            pulse.physicalFrameEnergyDifferenceJ=Math.Max(Math.Abs(convertedBefore-before),Math.Abs(convertedFinal-final));
            rig.root.SetActive(false);
            return pulse;
        }

        static double Kinetic(ArticulationBody[] links,Quaternion coordinates,out double converted)
        {
            double sum=0;
            converted=0;
            foreach(var link in links)
            {
                Quaternion principal=link.transform.rotation*link.inertiaTensorRotation;
                Vector3 omega=Quaternion.Inverse(principal)*link.angularVelocity;
                sum+=.5*link.mass*link.linearVelocity.sqrMagnitude+.5*Vector3.Dot(omega,Vector3.Scale(link.inertiaTensor,omega));
                Quaternion moved=coordinates*principal;
                Vector3 transformedOmega=Quaternion.Inverse(moved)*(coordinates*link.angularVelocity);
                converted+=.5*link.mass*(coordinates*link.linearVelocity).sqrMagnitude+
                    .5*Vector3.Dot(transformedOmega,Vector3.Scale(link.inertiaTensor,transformedOmega));
            }
            return sum;
        }

        static Vector3 RotationVector(Quaternion q)
        {
            Vector3 imaginary=new Vector3(q.x,q.y,q.z);
            if(q.w<0){imaginary=-imaginary;q.w=-q.w;}
            float n=imaginary.magnitude;
            return n<1e-9f?Vector3.zero:imaginary*(2*Mathf.Atan2(n,q.w)*Mathf.Rad2Deg/n);
        }

        static Vector3 NativeVector(ArticulationReducedSpace v) =>
            new Vector3(v.dofCount>0?v[0]:0,v.dofCount>1?v[1]:0,v.dofCount>2?v[2]:0);
    }
}
