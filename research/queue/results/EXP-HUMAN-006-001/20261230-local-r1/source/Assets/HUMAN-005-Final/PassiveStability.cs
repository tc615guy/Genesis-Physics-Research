using System;
using System.Runtime.InteropServices;
using RagdollsV1;
using UnityEngine;
using UnityEngine.Scripting;

namespace Human005
{
    [DefaultExecutionOrder(155)]
    public sealed class PassiveStability : MonoBehaviour
    {
        public FollowupLab lab;
        public Sandbox sandbox;
        [Min(.05f)] public float overlapRecoverySpeed=1f;
        [Min(.05f)] public float lowOverlapRecoverySpeed=.35f;
        [Min(24)] public int robustPositionIterations=48;
        [Min(12)] public int robustVelocityIterations=24;
        public string Variant { get; private set; }="B";
        GameObject configuredBody;

#if HUMAN005_FINAL
        void OnEnable()=>sandbox.ResolvePassiveGrab=ResolveGrab;
        void OnDisable()=>sandbox.ResolvePassiveGrab=null;
#endif

        [Preserve] public void SelectStableBody(string variant)
        {
            Variant=variant;
            lab.SelectFollowupBody(variant=="A"?"original":"experimental");
            Refresh();
#if UNITY_WEBGL && !UNITY_EDITOR
            Human005Notify("stability",JsonUtility.ToJson(new Selection{variant=Variant,hz=1f/Time.fixedDeltaTime}));
#endif
        }

        void FixedUpdate()=>Refresh();

        void Refresh()
        {
            var avatar=GameObject.Find("V1 anatomical subject");
            if(!avatar||avatar==configuredBody)return;
            configuredBody=avatar;
            if(Variant=="B-no-self")
            {
                // Diagnostic only. Retain room and prop contacts, all native
                // articulation constraints, and exactly the archived grab.
                var colliders=Array.FindAll(avatar.GetComponentsInChildren<Collider>(),c=>c.enabled&&c.attachedArticulationBody);
                for(int i=0;i<colliders.Length;i++)
                    for(int j=i+1;j<colliders.Length;j++)Physics.IgnoreCollision(colliders[i],colliders[j],true);
                return;
            }
            if(Variant=="A"||Variant=="B"||Variant=="B-zero-elastic"||Variant=="G")return;
            foreach(var link in avatar.GetComponentsInChildren<ArticulationBody>())
            {
                link.maxDepenetrationVelocity=Variant.StartsWith("S",StringComparison.Ordinal)?lowOverlapRecoverySpeed:overlapRecoverySpeed;
                if(Variant.StartsWith("D",StringComparison.Ordinal)||Variant.StartsWith("J",StringComparison.Ordinal)||
                    Variant.StartsWith("S",StringComparison.Ordinal))
                    link.collisionDetectionMode=CollisionDetectionMode.ContinuousSpeculative;
                if(Variant.StartsWith("I",StringComparison.Ordinal)||Variant.StartsWith("J",StringComparison.Ordinal))
                {
                    link.solverIterations=robustPositionIterations;
                    link.solverVelocityIterations=robustVelocityIterations;
                }
                if(!link.isRoot&&Variant.EndsWith("-no-stops",StringComparison.Ordinal))
                {
                    link.twistLock=ArticulationDofLock.FreeMotion;
                    if(link.jointType==ArticulationJointType.SphericalJoint)
                        link.swingYLock=link.swingZLock=ArticulationDofLock.FreeMotion;
                }
            }
        }

        public Vector3 ResolveGrab(ArticulationBody link,Vector3 point,Vector3 goal,Vector3 velocity)
        {
            const float stiffness=3600f,damping=155f,forceLimit=1500f;
            if(Variant=="A"||Variant.StartsWith("B",StringComparison.Ordinal)||Variant=="C")
                return Vector3.ClampMagnitude(stiffness*(goal-point)-damping*velocity,forceLimit);

            // Backward Euler for the existing spring/damper, using the inverse
            // mass at the picked point from its own segment. The free-segment
            // response is an upper bound on mobility once attached to the rig.
            float step=Time.fixedDeltaTime,velocityGain=damping+stiffness*step;
            float scale=step*velocityGain;
            Vector3 lever=point-link.worldCenterOfMass;
            Quaternion basis=link.transform.rotation*link.inertiaTensorRotation;
            Quaternion inverse=Quaternion.Inverse(basis);
            Vector3 inertia=link.inertiaTensor;
            Vector3 matrixColumn(Vector3 axis)
            {
                Vector3 torque=inverse*Vector3.Cross(lever,axis);
                Vector3 domega=basis*new Vector3(torque.x/inertia.x,torque.y/inertia.y,torque.z/inertia.z);
                return axis+scale*(axis/link.mass+Vector3.Cross(domega,lever));
            }
            Vector3 x=matrixColumn(Vector3.right), y=matrixColumn(Vector3.up), z=matrixColumn(Vector3.forward);
            Vector3 yz=Vector3.Cross(y,z),zx=Vector3.Cross(z,x),xy=Vector3.Cross(x,y);
            Vector3 rhs=stiffness*(goal-point)-velocityGain*velocity;
            float determinant=Vector3.Dot(x,yz);
            Vector3 force=new Vector3(Vector3.Dot(rhs,yz),Vector3.Dot(rhs,zx),Vector3.Dot(rhs,xy))/determinant;
            return Vector3.ClampMagnitude(force,forceLimit);
        }

#if UNITY_WEBGL && !UNITY_EDITOR
        [Serializable] sealed class Selection { public string variant; public float hz; }
        [DllImport("__Internal")] static extern void Human005Notify(string channel,string json);
#endif
    }
}
