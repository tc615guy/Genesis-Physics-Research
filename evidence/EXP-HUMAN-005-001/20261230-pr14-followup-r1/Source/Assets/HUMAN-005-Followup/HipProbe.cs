using System.Collections.Generic;
using RagdollsV1;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace Human005
{
    public static class HipProbe
    {
        [System.Serializable] public sealed class Trace
        {
            public string name;
            public int warmup,dofCount;
            public bool rootNativeFixed;
            public float lowerX,upperX,stiffness,damper,cap,friction;
            public string twistLock;
            public Quaternion childAnchor,parentAnchor;
            public Vector3 parentLocalNativeTwistAxis;
            public List<Frame> frames=new List<Frame>();
        }

        [System.Serializable] public struct Frame
        {
            public double t;
            public float command,angle,velocity,absolutePoseChangeDeg,legacyLocalRotationX;
            public Vector3 reduced,reducedVelocity,childTorque,parentTorque,childAngular,parentAngular;
        }

        public static Trace Run(Scene scene,TextAsset anatomy,PhysicsMaterial material,PassiveProfile profile,
            string name,int warmup,int steps,float command,bool rebuild,bool fixedRoot,bool applyProfile,bool corrected=false)
        {
            var rig=new ReconciledBody(anatomy,material);
            if(rebuild)rig.root.SetActive(false);
            SceneManager.MoveGameObjectToScene(rig.root,scene);
            if(rebuild)rig.root.SetActive(true);
            if(corrected)AnatomicalJointFrames.AlignFreshBody(rig.root);
            var pelvis=rig.links["pelvis"];
            pelvis.immovable=fixedRoot;
            foreach(var link in rig.links.Values)
            {
                if(applyProfile)profile.ApplyAnatomy(link);
                link.useGravity=false;
                link.jointFriction=0;
                link.sleepThreshold=0;
                foreach(var collider in link.GetComponentsInChildren<Collider>())collider.enabled=false;
            }
            var body=rig.links["thigh_L"];
            var joint=new SagittalJoint(body,-1);
            var physics=scene.GetPhysicsScene();
            const float dt=1f/120;
            for(int i=0;i<warmup;i++)physics.Simulate(dt);
            pelvis.immovable=fixedRoot;
            var drive=body.xDrive;
            var trace=new Trace{name=name,warmup=warmup,dofCount=body.dofCount,rootNativeFixed=pelvis.immovable,
                lowerX=drive.lowerLimit,upperX=drive.upperLimit,stiffness=drive.stiffness,damper=drive.damping,cap=drive.forceLimit,
                friction=body.jointFriction,twistLock=body.twistLock.ToString(),
                childAnchor=body.anchorRotation,parentAnchor=body.parentAnchorRotation,
                parentLocalNativeTwistAxis=body.parentAnchorRotation*Vector3.right};
            var initial=body.transform.localRotation;
            for(int i=0;i<=steps;i++)
            {
                joint.Read();
                float applied=applyProfile&&command==0?profile.ElasticMoment(joint.Angle,0,0,out _).x:command;
                if(i<steps)joint.Apply(applied);
                trace.frames.Add(new Frame{t=i*dt,command=i<steps?applied:0,angle=joint.Angle,velocity=joint.Velocity,
                    absolutePoseChangeDeg=Quaternion.Angle(initial,body.transform.localRotation),
                    legacyLocalRotationX=(Quaternion.Inverse(initial)*body.transform.localRotation).x,
                    reduced=NativeVector(body.jointPosition),reducedVelocity=NativeVector(body.jointVelocity),
                    childTorque=body.GetAccumulatedTorque(dt),parentTorque=pelvis.GetAccumulatedTorque(dt),
                    childAngular=body.angularVelocity,parentAngular=pelvis.angularVelocity});
                if(i<steps)physics.Simulate(dt);
            }
            rig.root.SetActive(false);
            return trace;
        }

        static Vector3 NativeVector(ArticulationReducedSpace space) => new Vector3(
            space.dofCount>0?space[0]:0,space.dofCount>1?space[1]:0,space.dofCount>2?space[2]:0);

        // Independent projection from the two native anchor frames. This checks
        // the existing gameplay joint actuator without changing its force path.
        public static Vector3 Gradient(ArticulationBody link,float sign)
        {
            var parent=link.transform.parent.GetComponent<ArticulationBody>();
            Quaternion basis=parent.transform.rotation*link.parentAnchorRotation;
            Quaternion r=Quaternion.Inverse(basis)*(link.transform.rotation*link.anchorRotation);
            float length=r.w*r.w+r.x*r.x;
            return sign*(basis*new Vector3(1,(r.w*r.z+r.x*r.y)/length,(r.x*r.z-r.w*r.y)/length));
        }
    }
}
