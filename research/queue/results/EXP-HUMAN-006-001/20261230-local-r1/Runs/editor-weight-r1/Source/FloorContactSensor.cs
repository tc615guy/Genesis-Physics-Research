using System.Collections.Generic;
using UnityEngine;

namespace Human006
{
    public sealed class FloorContactSensor : MonoBehaviour
    {
        static readonly float MinUpNormal=Mathf.Cos(25*Mathf.Deg2Rad);
        BoxCollider sole,floor;
        HashSet<Collider> selfGeometry;
        int selfContacts,floorPoints;
        Vector3 floorImpulse,weightedCenter;
        float weight;

        public readonly struct Sample
        {
            public readonly bool Grounded;
            public readonly int FloorPoints,SelfContacts;
            public readonly Vector3 Force,CenterOfPressure;
            public readonly Vector4 SoleClearance;
            public readonly float VerticalImpulse;
            public Sample(int floorPoints,int selfContacts,Vector3 force,Vector3 center,Vector4 clearance,float upImpulse)
            {
                Grounded=floorPoints!=0&&upImpulse>0;
                FloorPoints=floorPoints;SelfContacts=selfContacts;Force=force;CenterOfPressure=center;
                SoleClearance=clearance;VerticalImpulse=upImpulse;
            }
            public float MinClearance=>Mathf.Min(Mathf.Min(SoleClearance.x,SoleClearance.y),Mathf.Min(SoleClearance.z,SoleClearance.w));
        }

        public void Setup(BoxCollider foot,BoxCollider support,HashSet<Collider> bodyColliders)
        {
            sole=foot;
            floor=support;
            selfGeometry=bodyColliders;
        }

        void OnCollisionEnter(Collision hit)=>Measure(hit);
        void OnCollisionStay(Collision hit)=>Measure(hit);

        void Measure(Collision hit)
        {
            if(!sole)return;
            // A same-body contact is measured separately and cannot create
            // a support point. Use each contact's actual collider, not names.
            if(hit.collider!=floor)
            {
                if(selfGeometry.Contains(hit.collider))selfContacts++;
                return;
            }
            for(int i=0;i<hit.contactCount;i++)
            {
                var point=hit.GetContact(i);
                if(point.otherCollider!=floor||point.thisCollider!=sole||point.normal.y<=MinUpNormal)continue;
                var impulse=point.impulse;
                if(Vector3.Dot(impulse,point.normal)<0)impulse=-impulse;
                if(impulse.y<=0)continue;
                floorPoints++;
                floorImpulse+=impulse;
                weight+=impulse.y;
                weightedCenter+=point.point*impulse.y;
            }
        }

        public Sample Consume(float dt)
        {
            var supportNormal=floor.transform.up;
            var surface=floor.transform.TransformPoint(floor.center+Vector3.up*floor.size.y*.5f);
            float Height(int corner)=>Vector3.Dot(Corner(corner)-surface,supportNormal);
            var clearances=new Vector4(Height(0),Height(1),Height(2),Height(3));
            var sample=new Sample(floorPoints,selfContacts,floorImpulse/dt,weight>0?weightedCenter/weight:Vector3.zero,clearances,weight);
            floorPoints=selfContacts=0;
            floorImpulse=weightedCenter=Vector3.zero;
            weight=0;
            return sample;
        }

        public Vector3 Corner(int i)
        {
            var half=sole.size*.5f;
            var local=sole.center+new Vector3((i&1)==0?-half.x:half.x,-half.y,(i&2)==0?-half.z:half.z);
            return sole.transform.TransformPoint(local);
        }

        public static bool Center(Sample left,Sample right,out Vector3 position)
        {
            float impulse=left.VerticalImpulse+right.VerticalImpulse;
            position=impulse>0?(left.CenterOfPressure*left.VerticalImpulse+right.CenterOfPressure*right.VerticalImpulse)/impulse:Vector3.zero;
            return impulse>0;
        }
    }
}
