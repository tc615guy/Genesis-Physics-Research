using System;

namespace Human006
{
    public static class ActivationDynamics
    {
        public const float RiseSeconds=.010f;
        public const float FallSeconds=.040f;

        public static float Advance(float activation,float excitation,float step)
        {
            float a=Math.Max(0,Math.Min(1,activation));
            float u=Math.Max(0,Math.Min(1,excitation));
            float activationScale=.5f+1.5f*a;
            float tau=u>a?RiseSeconds*activationScale:FallSeconds/activationScale;
            return Math.Max(0,Math.Min(1,u+(a-u)*(float)Math.Exp(-step/tau)));
        }
    }
}
