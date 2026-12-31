using UnityEngine;

namespace Human006
{
    public sealed class Human006ContactTap : MonoBehaviour
    {
        Human006TelemetryRecorder recorder;
        int index;
        public void Configure(Human006TelemetryRecorder owner,int linkIndex){recorder=owner;index=linkIndex;}
        void OnCollisionEnter(Collision value)=>recorder?.ContactFrom(index,value);
        void OnCollisionStay(Collision value)=>recorder?.ContactFrom(index,value);
    }
}
