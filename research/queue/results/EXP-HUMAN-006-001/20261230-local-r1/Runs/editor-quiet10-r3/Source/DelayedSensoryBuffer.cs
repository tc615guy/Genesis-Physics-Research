using UnityEngine;

namespace Human006
{
    public sealed class DelayedSensoryBuffer
    {
        public readonly struct Observation
        {
            public readonly Vector3 Com,Velocity;
            public readonly Vector2 Cop,XCom;
            public readonly Vector3 TrunkUp,TrunkAngular;
            public readonly bool Left,Right;
            public readonly float Margin;
            public Observation(Vector3 com,Vector3 velocity,Vector2 cop,Vector2 xcom,Vector3 up,Vector3 angular,
                bool left,bool right,float margin)
            {
                Com=com;Velocity=velocity;Cop=cop;XCom=xcom;TrunkUp=up;TrunkAngular=angular;
                Left=left;Right=right;Margin=margin;
            }
        }
        readonly Observation[] samples=new Observation[19];
        readonly Vector2[] pressure=new Vector2[18];
        readonly float[] weights=new float[18];
        Vector2 pressureSum;
        float weightSum;
        int pressureCursor,pressureCount;
        int cursor;
        bool initialized;

        public Observation Push(Observation current)
        {
            if(!initialized)
            {
                for(int i=0;i<samples.Length;i++)samples[i]=current;
                initialized=true;
            }
            samples[cursor]=current;
            cursor=(cursor+1)%samples.Length;
            return samples[cursor];
        }

        public bool Pressure(Vector2 center,float verticalForce,out Vector2 filtered)
        {
            pressureSum-=pressure[pressureCursor];weightSum-=weights[pressureCursor];
            pressure[pressureCursor]=center*verticalForce;weights[pressureCursor]=verticalForce;
            pressureSum+=pressure[pressureCursor];weightSum+=verticalForce;
            pressureCursor=(pressureCursor+1)%pressure.Length;
            pressureCount=Mathf.Min(pressureCount+1,pressure.Length);
            filtered=weightSum>0?pressureSum/weightSum:Vector2.zero;
            return pressureCount==pressure.Length&&weightSum>0;
        }

        public void Clear()
        {
            cursor=pressureCursor=pressureCount=0;initialized=false;
            pressureSum=Vector2.zero;weightSum=0;
            System.Array.Clear(pressure,0,pressure.Length);
            System.Array.Clear(weights,0,weights.Length);
        }
    }
}
