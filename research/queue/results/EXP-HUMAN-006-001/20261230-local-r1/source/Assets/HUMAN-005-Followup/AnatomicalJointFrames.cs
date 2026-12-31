using System;
using UnityEngine;

namespace Human005
{
    // This adapter exists only in the follow-up scene. A and historical B use the
    // frozen factory verbatim. The new B applies authored axes at a fresh reset.
    [DefaultExecutionOrder(150)]
    public sealed class AnatomicalJointFrames : MonoBehaviour
    {
        public bool corrected;
        GameObject current;

        void FixedUpdate(){Refresh();}

        public void Refresh()
        {
            if(!corrected)return;
            var avatar=GameObject.Find("V1 anatomical subject");
            if(!avatar||avatar==current)return;
            AlignFreshBody(avatar);
            current=avatar;
        }

        internal static void AlignFreshBody(GameObject body)
        {
            var links=body.GetComponentsInChildren<ArticulationBody>();
            body.SetActive(false);
            foreach(var link in links)
            {
                if(link.transform.parent.GetComponent<ArticulationBody>()==null)continue;
                // The reconciled XML and the physical proxies share the local
                // axial basis at neutral pose. Unity's inferred anchors do not.
                link.matchAnchors=false;
                link.anchorRotation=Quaternion.identity;
                link.parentAnchorRotation=Quaternion.identity;
            }
            body.SetActive(true);
            foreach(var link in links)
            {
                if(link.isRoot)continue;
                var parent=link.transform.parent.GetComponent<ArticulationBody>();
                var a=OwnCollision(link);
                var b=OwnCollision(parent);
                if(a&&b)Physics.IgnoreCollision(a,b);
            }
            Physics.SyncTransforms();
        }

        static Collider OwnCollision(ArticulationBody owner) =>
            Array.Find(owner.GetComponentsInChildren<Collider>(),x=>x.enabled&&x.attachedArticulationBody==owner);
    }
}
