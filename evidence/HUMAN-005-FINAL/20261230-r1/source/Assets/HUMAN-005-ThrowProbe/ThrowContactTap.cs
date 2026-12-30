using UnityEngine;

namespace Human005
{
    public sealed class ThrowContactTap : MonoBehaviour
    {
        public ThrowRecorder recorder;
        public int index;
        void OnCollisionEnter(Collision collision) => recorder.Contact(index,collision);
        void OnCollisionStay(Collision collision) => recorder.Contact(index,collision);
    }

}
