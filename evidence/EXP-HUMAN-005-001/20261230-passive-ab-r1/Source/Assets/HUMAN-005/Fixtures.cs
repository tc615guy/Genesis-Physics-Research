using System;
using System.Collections.Generic;
using System.Globalization;
using RagdollsV1;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace Human005
{
    public static class Fixtures
    {
        [Serializable] public sealed class Report
        {
            public string platform, unity;
            public string[] jointOrder = {"hip","knee","ankle"};
            public Vector3 sourceTorqueSquaredError, baselineTorqueSquaredError;
            public Vector3Int heldoutN;
            public ComparisonLab.SegmentState[] original, candidate;
            public List<Swing> swings = new List<Swing>();
            public Vector3 angularMappingObserved, fullBodyMappingObserved;
            public int solverIterations=24,solverVelocityIterations=12;
        }

        [Serializable] public sealed class Swing
        {
            public string name;
            public int hz;
            public float mass, radius, pivotInertia, initialDeg, rootPitch, kneeDamping;
            public float measuredPivotInertia, jointFriction;
            public float fixedBaseMaxDriftM;
            public bool fixedBaseImmovable;
            public List<Frame> frames=new List<Frame>();
        }

        [Serializable] public struct Frame
        {
            public float t, angle, speed, torque;
            public double energy, idealEnergy;
        }

        struct Pendulum
        {
            public float mass, distance, inertia;
        }

        public static Report Run(PassiveProfile profile,TextAsset anatomy,TextAsset heldout,PhysicsMaterial material)
        {
            var report=new Report{platform=Application.platform.ToString(),unity=Application.unityVersion};
            var scene=SceneManager.CreateScene("HUMAN-005 controlled fixtures",new CreateSceneParameters(LocalPhysicsMode.Physics3D));
            var physics=scene.GetPhysicsScene();
            Vector3 savedGravity=Physics.gravity;
            try
            {
                Physics.gravity=Vector3.down*9.80665f;
                var body=new ReconciledBody(anatomy,material);
                SceneManager.MoveGameObjectToScene(body.root,scene);
                var links=body.root.GetComponentsInChildren<ArticulationBody>();
                report.original=ComparisonLab.CaptureAnatomy(links);
                var originalKnee=Compound(body.links["shank_L"],body.links["foot_L"]);
                var originalElbow=Compound(body.links["forearm_L"],body.links["hand_L"]);
                foreach(var link in links)profile.ApplyAnatomy(link);
                report.candidate=ComparisonLab.CaptureAnatomy(links);
                var candidateKnee=Compound(body.links["shank_L"],body.links["foot_L"]);
                var candidateElbow=Compound(body.links["forearm_L"],body.links["hand_L"]);
                body.root.SetActive(false);
                ScoreHeldout(profile,heldout,report);
                report.fullBodyMappingObserved=ProbeAxes(anatomy,material,scene,physics);
                report.angularMappingObserved=ProbeIsolatedAxes(scene,physics);
                report.swings.Add(Simulate(scene,physics,"A knee small angle",originalKnee,480,2,0,0,null));
                report.swings.Add(Simulate(scene,physics,"B knee small angle",candidateKnee,480,2,0,0,null));
                report.swings.Add(Simulate(scene,physics,"A elbow small angle",originalElbow,480,2,0,0,null));
                report.swings.Add(Simulate(scene,physics,"B elbow small angle",candidateElbow,480,2,0,0,null));
                report.swings.Add(Simulate(scene,physics,"A knee release",originalKnee,120,0,-90,.09f,null,true));
                report.swings.Add(Simulate(scene,physics,"B knee release, no viscous term",candidateKnee,120,0,-90,.09f,profile,true,false));
                report.swings.Add(Simulate(scene,physics,"B knee release",candidateKnee,120,0,-90,.09f,profile,true));
                report.swings.Add(Simulate(scene,physics,"B knee release",candidateKnee,480,0,-90,.09f,profile,true));
                report.swings.Add(Simulate(scene,physics,"B knee hard stop",candidateKnee,120,20,0,0,null,true,false,-40));
            }
            finally {Physics.gravity=savedGravity;SceneManager.UnloadSceneAsync(scene);}
            return report;
        }

        static Pendulum Compound(ArticulationBody first,ArticulationBody second)
        {
            Vector3 origin=first.transform.position;
            Vector3 a=first.worldCenterOfMass-origin,b=second.worldCenterOfMass-origin;
            a.x=b.x=0;
            float m=first.mass+second.mass;
            return new Pendulum{
                mass=m,distance=(first.mass*a+second.mass*b).magnitude/m,
                inertia=first.inertiaTensor.x+second.inertiaTensor.x+first.mass*a.sqrMagnitude+second.mass*b.sqrMagnitude
            };
        }

        static Vector3 ProbeAxes(TextAsset source,PhysicsMaterial material,Scene scene,PhysicsScene physics)
        {
            var rig=new ReconciledBody(source,material);
            SceneManager.MoveGameObjectToScene(rig.root,scene);
            var pelvis=rig.links["pelvis"];
            pelvis.immovable=true;
            foreach (var link in rig.links.Values)
            {
                link.useGravity=false;
                link.jointFriction=0;
                link.sleepThreshold=0;
                foreach(var collider in link.GetComponentsInChildren<Collider>())collider.enabled=false;
            }
            var hip=rig.links["thigh_L"];
            var knee=rig.links["shank_L"];
            var ankle=rig.links["foot_L"];
            var joints=new[]{hip,knee,ankle};
            Vector3 directions=Vector3.zero;
            physics.Simulate(1f/120f);
            pelvis.immovable=true;
            for(int i=0;i<joints.Length;i++)
            {
                var joint=joints[i];
                float sign=i==1?1:-1;
                var measure=new SagittalJoint(joint,sign);
                measure.Read();
                float before=measure.Angle;
                var rotation=joint.transform.localRotation;
                for(int step=0;step<6;step++)
                {
                    measure.Read();
                    measure.Apply(8);
                    physics.Simulate(1f/120f);
                }
                measure.Read();
                var rotationChange=Quaternion.Inverse(rotation)*joint.transform.localRotation;
                float delta=Vector3.Dot(new Vector3(rotationChange.x,rotationChange.y,rotationChange.z),Vector3.right);
                directions[i]=measure.Angle>before&&delta*sign>0?1:-1;
                if(Mathf.Abs(delta)<1e-7f||Mathf.Abs(measure.Angle-before)<1e-7f)directions[i]=0;
                foreach(var link in rig.links.Values){link.linearVelocity=Vector3.zero;link.angularVelocity=Vector3.zero;}
            }
            rig.root.SetActive(false);
            return directions;
        }

        static void ScoreHeldout(PassiveProfile profile,TextAsset source,Report report)
        {
            var lines=source.text.Split(new[]{'\r','\n'},StringSplitOptions.RemoveEmptyEntries);
            double[] y2=new double[3], error2=new double[3];
            var n=new int[3];
            for(int i=1;i<lines.Length;i++)
            {
                string[] row=lines[i].Split(',');
                double Angle(int column)=>double.Parse(row[column],CultureInfo.InvariantCulture)*Math.PI/180;
                double observed=double.Parse(row[3],CultureInfo.InvariantCulture);
                int joint=Array.IndexOf(report.jointOrder,row[4]);
                var predicted=profile.ElasticMoment(Angle(0),Angle(1),Angle(2),out _);
                error2[joint]+=Math.Pow(predicted[joint]-observed,2);
                y2[joint]+=observed*observed;
                n[joint]++;
            }
            report.sourceTorqueSquaredError=new Vector3((float)error2[0],(float)error2[1],(float)error2[2]);
            report.baselineTorqueSquaredError=new Vector3((float)y2[0],(float)y2[1],(float)y2[2]);
            report.heldoutN=new Vector3Int(n[0],n[1],n[2]);
        }

        static Vector3 ProbeIsolatedAxes(Scene scene,PhysicsScene physics)
        {
            Vector3 result=Vector3.zero;
            for(int i=0;i<3;i++)
            {
                var pivot=new GameObject("Sagittal direction fixture "+i);
                pivot.SetActive(false);
                SceneManager.MoveGameObjectToScene(pivot,scene);
                var root=pivot.AddComponent<ArticulationBody>();
                root.immovable=true;
                root.useGravity=false;
                var child=new GameObject("Joint segment");
                child.transform.SetParent(pivot.transform,false);
                var link=child.AddComponent<ArticulationBody>();
                link.jointType=i==1?ArticulationJointType.RevoluteJoint:ArticulationJointType.SphericalJoint;
                link.twistLock=ArticulationDofLock.LimitedMotion;
                link.swingYLock=link.swingZLock=i==1?ArticulationDofLock.LockedMotion:ArticulationDofLock.LimitedMotion;
                link.xDrive=new ArticulationDrive{lowerLimit=-40,upperLimit=40};
                link.yDrive=link.zDrive=new ArticulationDrive{lowerLimit=-30,upperLimit=30};
                link.useGravity=false;
                link.jointFriction=0;
                link.sleepThreshold=0;
                link.automaticInertiaTensor=false;
                link.inertiaTensor=Vector3.one;
                pivot.SetActive(true);
                root.immovable=true;
                var joint=new SagittalJoint(link,i==1?1:-1);
                physics.Simulate(1f/120f);
                for(int step=0;step<12;step++)
                {
                    joint.Read();
                    joint.Apply(8);
                    physics.Simulate(1f/120f);
                }
                joint.Read();
                result[i]=joint.Angle*Mathf.Rad2Deg;
                pivot.SetActive(false);
            }
            return result;
        }

        static Swing Simulate(Scene scene,PhysicsScene physics,string name,Pendulum props,int hz,
            float initial,float rootPitch,float angularDamping,PassiveProfile profile,
            bool anatomical=false,bool damp=true,float applied=0)
        {
            var pivot=new GameObject(name);
            pivot.SetActive(false);
            SceneManager.MoveGameObjectToScene(pivot,scene);
            pivot.transform.rotation=Quaternion.Euler(rootPitch,0,0);
            var fixedBody=pivot.AddComponent<ArticulationBody>();
            fixedBody.immovable=true;
            fixedBody.useGravity=false;
            var child=new GameObject("compound segment");
            child.transform.SetParent(pivot.transform,false);
            var link=child.AddComponent<ArticulationBody>();
            link.jointType=ArticulationJointType.RevoluteJoint;
            link.twistLock=ArticulationDofLock.LimitedMotion;
            link.matchAnchors=false;
            link.anchorPosition=link.parentAnchorPosition=Vector3.zero;
            link.anchorRotation=link.parentAnchorRotation=Quaternion.identity;
            link.xDrive=new ArticulationDrive{lowerLimit=anatomical?0:-170,upperLimit=anatomical?135:170};
            link.mass=props.mass;
            link.automaticCenterOfMass=false;
            link.centerOfMass=Vector3.down*props.distance;
            link.automaticInertiaTensor=false;
            float inertia=props.inertia-props.mass*props.distance*props.distance;
            link.inertiaTensor=Vector3.one*Mathf.Max(inertia,1e-5f);
            link.angularDamping=angularDamping;
            link.linearDamping=0;
            // The reference pendulum isolates the stated viscous term. PhysX's
            // default reduced-coordinate Coulomb friction stalls small releases.
            link.jointFriction=0;
            link.sleepThreshold=0;
            link.solverIterations=24;
            link.solverVelocityIterations=12;
            pivot.SetActive(true);
            link.jointPosition=new ArticulationReducedSpace(initial*Mathf.Deg2Rad);
            link.jointVelocity=new ArticulationReducedSpace(0);
            fixedBody.immovable=true;
            fixedBody.useGravity=false;
            Vector3 pivotStart=pivot.transform.position;
            if(!fixedBody.isRoot||!fixedBody.immovable)throw new InvalidOperationException("Pendulum fixture base is not a fixed articulation root.");
            float dt=1f/hz;
            float viscosity=profile!=null&&damp?(float)profile.kneeDamping:0;
            float g=-Physics.gravity.y;
            var measurement=new SagittalJoint(link,1);
            float measuredI=link.inertiaTensor.x+link.mass*link.centerOfMass.sqrMagnitude;
            var result=new Swing{name=name,hz=hz,mass=props.mass,radius=props.distance,pivotInertia=props.inertia,
                initialDeg=initial,rootPitch=rootPitch,kneeDamping=viscosity,measuredPivotInertia=measuredI,
                jointFriction=link.jointFriction,fixedBaseImmovable=fixedBody.immovable};
            for(int step=0;step<=hz*8;step++)
            {
                float q=link.jointPosition[0],v=link.jointVelocity[0];
                result.fixedBaseMaxDriftM=Mathf.Max(result.fixedBaseMaxDriftM,Vector3.Distance(pivotStart,pivot.transform.position));
                double potential=0;
                float torque=profile==null?0:profile.ElasticMoment(Math.PI/2,q,0,out potential).y-viscosity*v;
                if(step<hz/2)torque+=applied;
                Vector3 omega=link.transform.InverseTransformDirection(link.angularVelocity);
                double kinetic=.5*link.mass*link.linearVelocity.sqrMagnitude+.5*Vector3.Dot(Vector3.Scale(link.inertiaTensor,omega),omega);
                result.frames.Add(new Frame{t=step*dt,angle=q,speed=v,torque=torque,
                    energy=kinetic+link.mass*g*(link.worldCenterOfMass.y+props.distance)+potential,
                    idealEnergy=.5*props.inertia*v*v+props.mass*g*props.distance*(1-Math.Cos(rootPitch*Math.PI/180+q))+potential});
                measurement.Read();
                measurement.Apply(torque);
                if(step<hz*8)physics.Simulate(dt);
            }
            pivot.SetActive(false);
            return result;
        }
    }
}
