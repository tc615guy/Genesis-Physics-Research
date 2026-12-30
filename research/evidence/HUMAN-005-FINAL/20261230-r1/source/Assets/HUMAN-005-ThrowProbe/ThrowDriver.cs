using System;
using RagdollsV1;
using UnityEngine;
using UnityEngine.Scripting;

namespace Human005
{
    [DefaultExecutionOrder(90)]
    public sealed class ThrowDriver : MonoBehaviour
    {
        public Sandbox sandbox;
        public FollowupLab followup;
        public ThrowRecorder recorder;
        public PassiveStability stability;
        GameObject avatar;
        Transform pick;
        ArticulationBody selected;
        string pattern;
        bool manual,gotDown;
        int tick;
        float duration, lift,hold,take,end;
        int repetitions;
        public Vector2 Position{get;private set;}
        public Vector2 StartPosition{get;private set;}
        public string Phase{get;private set;}
        public bool Finished{get;private set;}

#if HUMAN005_THROW_PROBE
        void OnEnable()=>sandbox.DiagnosticGrabForce+=recorder.CaptureGrab;
        void OnDisable()=>sandbox.DiagnosticGrabForce-=recorder.CaptureGrab;
#endif

        [Preserve] public void BeginThrowProbe(string specification)
        {
            string[] args=specification.Split(',');
            if(args.Length!=4||!int.TryParse(args[1],out int hz)||(hz!=120&&hz!=240&&hz!=480))
                throw new ArgumentException("Expected id,hz,pattern,mode.");
            string id=args[0],mode=args[3];
            pattern=args[2];
            manual=pattern.StartsWith("manual",StringComparison.Ordinal);
            Time.fixedDeltaTime=1f/hz;
            if(stability)stability.SelectStableBody(mode);
            else followup.SelectFollowupBody(mode=="A"?"original":"experimental");
            sandbox.Command("grab");
            avatar=GameObject.Find("V1 anatomical subject");
            pick=Find(avatar.transform,pattern.Contains("wrist")?"hand_L":pattern.Contains("torso")?"upper_trunk":"foot_R");
            selected=pick.GetComponent<ArticulationBody>();
            tick=0;gotDown=false;Finished=false;
            StartPosition=Position=Vector2.zero;
            Phase=manual?"manual":"settle";
            take=1.4f;
            lift=pattern.Contains("fold")?.64f:.23f;
            hold=.52f;
            end=take+lift+hold;
            repetitions=pattern.Contains("repeat")?3:1;
            duration=manual?(stability?6f:4f):end+((repetitions-1)*3.2f)+(stability?2.5f:1.25f);
            recorder.Begin(this,avatar,id,pattern,mode,hz);
        }

        void FixedUpdate()
        {
            if(!recorder.Recording)return;
            float time=tick++*Time.fixedDeltaTime;
            Finished=time>=duration;
            if(manual)return;
            if(!avatar.activeInHierarchy){Finished=true;return;}
            if(repetitions>1&&time>=take)
            {
                float localTime=time-Mathf.Min(repetitions-1,Mathf.FloorToInt((time-take)/3.2f))*3.2f;
                if(localTime<end&&Phase=="released")gotDown=false;
                time=localTime;
            }
            if(time<take){Phase="settle";return;}
            if(!gotDown)
            {
                if(!float.IsFinite(selected.worldCenterOfMass.y))return;
                StartPosition=Position=sandbox.view.WorldToViewportPoint(selected.worldCenterOfMass);
                Feed("down",Position);gotDown=true;Phase="grip-start";return;
            }
            if(time>=end)
            {
                if(Phase!="released")Feed("up",Position);
                Phase="released";return;
            }
            float u=Mathf.Clamp01((time-take)/lift);
            Vector2 top=new Vector2(StartPosition.x,.938f);
            if(pattern.Contains("fold"))
            {
                Vector2 bent=new Vector2(pattern.Contains("wrist")?.48f:.53f,.66f);
                top.x=pattern.Contains("wrist")?.73f:.71f;
                Position=u<.5f?Vector2.Lerp(StartPosition,bent,u*2):Vector2.Lerp(bent,top,(u-.5f)*2);
                Phase=u<.5f?"fold-drag":u<1?"straighten-drag":"held";
            }
            else
            {
                Position=Vector2.Lerp(StartPosition,top,u);
                Phase=u<1?"lift-drag":"held";
            }
            Feed("move",Position);
        }

        void Feed(string action,Vector2 p)=>sandbox.Pointer(FormattableString.Invariant($"{action},{p.x:R},{p.y:R}"));

        static Transform Find(Transform parent,string name)
        {
            foreach(var link in parent.GetComponentsInChildren<ArticulationBody>())
                if(link.name==name)return link.transform;
            throw new InvalidOperationException("Expected a selectable limb "+name);
        }
    }
}
