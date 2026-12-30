using System;
using System.Collections;
using System.Globalization;
using System.Runtime.InteropServices;
using UnityEngine;
using UnityEngine.Rendering;

namespace RagdollsV1
{
    [DefaultExecutionOrder(100)]
    public sealed class Sandbox : MonoBehaviour
    {
        public TextAsset anatomy;
        public Shader bodyShader,patchShader;
        public Camera view;
        public Light key,fill;
        public SkinnedMeshRenderer acceptedExterior;
        public bool editorRegression;
        public bool regressionDeformation=true;
        public string Evidence {get;private set;}
        const int Capacity=960;
        readonly Vector3[] historyPositions=new Vector3[Capacity*19];
        readonly Quaternion[] historyRotations=new Quaternion[Capacity*19];
        Transform[] playback;
        GameObject playbackRoot;
        int cursor,count,replayFrame;
        float replayClock,playRate=1,yaw=-15,pitch=13,distance=3.45f;
        float friction=.7f,gravity=1;
        bool replay,paused,ready,ownsPointer,orbit;
        int pointerMode;
        float downTime,lastNudge=-100,grabDistance,probeDepth;
        Vector2 previous,pressed,dragPoint;
        Vector3 pivot=new Vector3(0,.93f,0),grabLocal;
        Rigidbody grabbed;
        ArticulationBody pushBody;
        Vector3 pushPoint;
        int probeRegion;
        int inputs,grabs,nudges;
        float lastInputLatencyMs,peakStepMs;
        float nextStats;
        bool characterOnly;
        ReconciledBody rig;
        BalanceController balance;
        Exterior exterior;
        Rigidbody[] props;
        Collider floor;
        PhysicsMaterial surface;
        readonly Vector3[] propPositions={new Vector3(-.74f,.2f,.48f),new Vector3(.64f,.17f,.53f),new Vector3(-.58f,.12f,-.66f)};
        static readonly CultureInfo Inv=CultureInfo.InvariantCulture;
        int nextRegression;
        static readonly string[] Scenarios={"Level stance","Weight shift","Gentle push","Voluntary left","Voluntary right","Passive transition"};
        [Serializable] sealed class Regression
        {
            public BalanceController.Trial[] trials=new BalanceController.Trial[Scenarios.Length];
            public float mass,height,comHeight,anchorError,visualHeight,bindError,hip90AnchorError,knee90AnchorError;
            public int links,coordinates,triangles,meshColliders;
            public string platform,unity;
            public bool deformation;
            public string[] poseHashes=new string[Scenarios.Length];
            public float[] peakDepth=new float[8], releaseDepth=new float[8];
            public bool quietThreeSeconds;
            public float quietDriftM;
        }
        readonly Regression results=new Regression();
        [Serializable] sealed class LiveStats
        {
            public string label;
            public float depthMm,inputMs,sceneStepMs,propY,gravity,friction,rate;
            public int inputs,grabs,nudges;
            public long allocated,reserved;
            public bool replay,paused,grabbed;
            public float[] chest,prop;
        }
        readonly System.IO.MemoryStream poseBytes=new System.IO.MemoryStream();
        System.IO.BinaryWriter poseWriter;
#if UNITY_WEBGL && !UNITY_EDITOR
        [DllImport("__Internal")] static extern void V1Notify(string channel,string payload);
#endif
        void Send(string channel,string payload)
        {
#if UNITY_WEBGL && !UNITY_EDITOR
            V1Notify(channel,payload);
#endif
        }
        void Start()
        {
            Time.fixedDeltaTime=1f/120f;
            Time.maximumDeltaTime=.075f;
            Physics.defaultSolverIterations=12;
            Physics.defaultSolverVelocityIterations=4;
            poseWriter=new System.IO.BinaryWriter(poseBytes);
            var room=gameObject.AddComponent<WorldRoomManager>();
            room.Build(view,key,fill,false);
            floor=transform.Find("Room/Floor").GetComponent<Collider>();
            surface=new PhysicsMaterial("V1 adjustable contact"){frictionCombine=PhysicsMaterialCombine.Minimum,bounceCombine=PhysicsMaterialCombine.Minimum};
            foreach(var collider in transform.Find("Room").GetComponentsInChildren<Collider>())collider.sharedMaterial=surface;
            // Keep the authored wall/floor appearance and make room for a free orbit.
            SetFriction(friction);
            SetGravity(gravity);
            view.fieldOfView=42;
            CameraPosition();
            bool regress=editorRegression||Application.absoluteURL.Contains("regression=");
            regressionDeformation=!Application.absoluteURL.Contains("regression=off")&&regressionDeformation;
            if(regress)
            {
                editorRegression=true;
                Spawn(Scenarios[0]);
            }
            else Spawn("Sandbox");
            ready=true;
            Send("ready",JsonUtility.ToJson(results));
        }

        void Spawn(string scenario)
        {
            EndPointer();
            StopReplay();
            if(rig!=null)
            {
                rig.root.SetActive(false);
                exterior.Dispose();
                Destroy(rig.root);
                foreach(var prop in props){prop.gameObject.SetActive(false);Destroy(prop.gameObject);}
            }
            rig=new ReconciledBody(anatomy,surface);
            balance=rig.root.AddComponent<BalanceController>();
            balance.Initialize(rig,floor,scenario,editorRegression);
            exterior=new Exterior(rig,bodyShader,patchShader,acceptedExterior);
            exterior.Enabled=!editorRegression||regressionDeformation;
            exterior.Renderer.gameObject.layer=28;
            if(editorRegression) props=Array.Empty<Rigidbody>();
            else
            {
                props=new Rigidbody[3];
                for(int i=0;i<props.Length;i++)
                {
                    var go=GameObject.CreatePrimitive(i==1?PrimitiveType.Sphere:PrimitiveType.Cube);
                    go.name=i==0?"Foam block":i==1?"Rubber ball":"Wood block";
                    go.transform.position=propPositions[i];
                    go.transform.localScale=i==0?new Vector3(.30f,.25f,.24f):Vector3.one*(i==1?.24f:.16f);
                    go.GetComponent<Collider>().sharedMaterial=surface;
                    var material=new Material(bodyShader){color=i==0?new Color(.88f,.48f,.21f):i==1?new Color(.22f,.63f,.46f):new Color(.54f,.31f,.17f)};
                    go.GetComponent<Renderer>().sharedMaterial=material;
                    go.AddComponent<PropMaterial>().material=material;
                    var actor=go.AddComponent<Rigidbody>();
                    actor.mass=i==0?.45f:i==1?.7f:1.2f;
                    actor.collisionDetectionMode=CollisionDetectionMode.ContinuousDynamic;
                    actor.interpolation=RigidbodyInterpolation.Interpolate;
                    props[i]=actor;
                }
            }
            cursor=count=0;
            poseBytes.SetLength(0);
            results.mass=rig.mass;results.links=rig.links.Count;results.height=rig.height;
            results.coordinates=rig.coordinates;results.comHeight=rig.comHeight;
            results.meshColliders=rig.root.GetComponentsInChildren<MeshCollider>().Length;
            results.anchorError=rig.maxAnchorError;results.visualHeight=exterior.RestVisualHeight;
            results.bindError=exterior.MaxBindError;results.triangles=exterior.TriangleCount;
            results.hip90AnchorError=MeasureFlexionPivot("thigh_L");
            results.knee90AnchorError=MeasureFlexionPivot("shank_L");
            results.platform=Application.platform.ToString();results.unity=Application.unityVersion;
            results.deformation=exterior.Enabled;
        }

        float MeasureFlexionPivot(string name)
        {
            var link=rig.links[name];
            int index=Array.IndexOf(exterior.Renderer.bones,link.transform);
            var boneMatrix=link.transform.localToWorldMatrix*Matrix4x4.Rotate(Quaternion.Euler(90,0,0));
            var skinMatrix=boneMatrix*exterior.Mesh.bindposes[index];
            var originalPivot=exterior.Renderer.transform.InverseTransformPoint(link.transform.position);
            var rotated=skinMatrix.MultiplyPoint3x4(originalPivot);
            return Vector3.Distance(rotated,link.transform.parent.TransformPoint(link.parentAnchorPosition));
        }

        void FixedUpdate()
        {
            if(!ready||replay)return;
            float began=Time.realtimeSinceStartup;
            if(grabbed!=null)
            {
                var ray=view.ViewportPointToRay(dragPoint);
                Vector3 target=ray.GetPoint(grabDistance);
                target=new Vector3(Mathf.Clamp(target.x,-1.3f,1.3f),Mathf.Clamp(target.y,.12f,2.7f),Mathf.Clamp(target.z,-1.1f,1.1f));
                var point=grabbed.transform.TransformPoint(grabLocal);
                var force=Vector3.ClampMagnitude((target-point)*150f-grabbed.GetPointVelocity(point)*16f,55f);
                grabbed.AddForceAtPosition(force,point,ForceMode.Force);
            }
            if(editorRegression)
            {
                // Identical prescribed probe exposure for both runs. The one-way
                // surface reads poses only, so the pose hash must remain identical.
                int region=nextRegression==0?(int)(balance.Elapsed*5)%8:0;
                float press=balance.Elapsed>.45f&&balance.Elapsed<2.25f?.0045f:0;
                exterior.Tick(region,press,props,Time.fixedDeltaTime);
                WritePose();
                if(balance.Finished)
                {
                    if(nextRegression==0)
                    {
                        for(int i=0;i<8;i++){results.peakDepth[i]=exterior.peak[i];results.releaseDepth[i]=exterior.residual[i];}
                        var quiet=balance.Current.samples.FindAll(sample=>sample.t<=3);
                        float lo=float.PositiveInfinity,hi=float.NegativeInfinity;
                        foreach(var sample in quiet){lo=Mathf.Min(lo,sample.height);hi=Mathf.Max(hi,sample.height);}
                        results.quietDriftM=hi-lo;results.quietThreeSeconds=hi-lo<=.015f&&lo>.8f;
                    }
                    results.trials[nextRegression]=balance.Current;
                    results.poseHashes[nextRegression]=HashPose();
                    nextRegression++;
                    if(nextRegression==Scenarios.Length)
                    {
                        Evidence=JsonUtility.ToJson(results,true);
                        Send("regression",Evidence);
                        ready=false;
                    }
                    else Spawn(Scenarios[nextRegression]);
                }
            }
            else
            {
                exterior.Tick(probeRegion,probeDepth,props,Time.fixedDeltaTime);
                SaveFrame();
            }
            peakStepMs=Mathf.Max(peakStepMs,(Time.realtimeSinceStartup-began)*1000f);
        }

        void WritePose()
        {
            foreach(var bone in exterior.Bones)
            {
                Vector3 p=bone.position;Quaternion q=bone.rotation;
                poseWriter.Write(p.x);poseWriter.Write(p.y);poseWriter.Write(p.z);
                poseWriter.Write(q.x);poseWriter.Write(q.y);poseWriter.Write(q.z);poseWriter.Write(q.w);
            }
        }
        string HashPose()
        {
            using(var sha=System.Security.Cryptography.SHA256.Create())
                return BitConverter.ToString(sha.ComputeHash(poseBytes.ToArray())).Replace("-","").ToLowerInvariant();
        }

        void SaveFrame()
        {
            int offset=cursor*19;
            for(int i=0;i<19;i++)
            {
                Transform item=i<16?exterior.Bones[i]:props[i-16].transform;
                historyPositions[offset+i]=item.position;
                historyRotations[offset+i]=item.rotation;
            }
            cursor=(cursor+1)%Capacity;
            count=Mathf.Min(count+1,Capacity);
        }

        void BeginReplay()
        {
            if(replay){StopReplay();return;}
            if(count<2)return;
            EndPointer();
            replay=true;Time.timeScale=0;replayFrame=0;replayClock=0;
            playbackRoot=new GameObject("Visual replay");
            playback=new Transform[19];
            for(int i=0;i<19;i++)
            {
                var clone=new GameObject("Replay transform");
                clone.transform.SetParent(playbackRoot.transform,false);
                playback[i]=clone.transform;
                if(i>=16)
                {
                    var source=props[i-16];
                    clone.transform.localScale=source.transform.localScale;
                    clone.AddComponent<MeshFilter>().sharedMesh=source.GetComponent<MeshFilter>().sharedMesh;
                    clone.AddComponent<MeshRenderer>().sharedMaterial=source.GetComponent<Renderer>().sharedMaterial;
                    source.GetComponent<Renderer>().enabled=false;
                }
            }
            var ghost=playbackRoot.AddComponent<SkinnedMeshRenderer>();
            ghost.sharedMesh=exterior.Mesh;
            ghost.bones=Array.ConvertAll(exterior.Renderer.bones, bone=>playback[Array.IndexOf(exterior.Bones,bone)]);
            ghost.rootBone=playback[Array.IndexOf(exterior.Bones,rig.links["pelvis"].transform)];
            ghost.sharedMaterials=exterior.Renderer.sharedMaterials;ghost.updateWhenOffscreen=true;
            exterior.Renderer.enabled=false;
        }

        void StopReplay()
        {
            if(!replay)return;
            replay=false;
            Destroy(playbackRoot);
            exterior.Renderer.enabled=true;
            foreach(var prop in props)prop.GetComponent<Renderer>().enabled=true;
            Time.timeScale=paused?0:playRate;
        }

        void LateUpdate()
        {
            if(!ready)return;
            if(replay)
            {
                replayClock+=Time.unscaledDeltaTime*60;
                replayFrame=Mathf.Min(count-1,(int)replayClock);
                int offset=((cursor-count+replayFrame+Capacity)%Capacity)*19;
                for(int i=0;i<19;i++)playback[i].SetPositionAndRotation(historyPositions[offset+i],historyRotations[offset+i]);
                if(replayFrame>=count-1)StopReplay();
            }
            exterior.Render(replay);
            if(Time.unscaledTime>=nextStats)
            {
                nextStats=Time.unscaledTime+.25f;
                string label=$"{results.mass:F0} kg · {results.coordinates} axes · {results.triangles:N0} tris";
                float compression=Mathf.Max(exterior.residual)*1000;
                var stats=new LiveStats{
                    label=label,depthMm=compression,inputs=inputs,grabs=grabs,nudges=nudges,
                    inputMs=lastInputLatencyMs,sceneStepMs=peakStepMs,
                    allocated=UnityEngine.Profiling.Profiler.GetTotalAllocatedMemoryLong(),
                    reserved=UnityEngine.Profiling.Profiler.GetTotalReservedMemoryLong(),
                    replay=replay,paused=paused,grabbed=grabbed!=null,
                    chest=Viewport(rig.links["upper_trunk"].worldCenterOfMass),
                    prop=props.Length>0?Viewport(props[0].worldCenterOfMass):null,
                    propY=props.Length>0?props[0].position.y:0,gravity=gravity,friction=friction,rate=playRate
                };
                Send("stats",JsonUtility.ToJson(stats));
            }
        }
        float[] Viewport(Vector3 position)
        {
            var p=view.WorldToViewportPoint(position);
            return new[]{p.x,p.y};
        }

        void CameraPosition()
        {
            var direction=Quaternion.Euler(pitch,yaw,0)*Vector3.back;
            // Camera looks through the authored front opening. Orbit is bounded at
            // the sides so the existing room walls do not obstruct observation.
            view.transform.position=pivot-direction*distance;
            view.transform.LookAt(pivot);
        }

        void SetGravity(float value){gravity=Mathf.Clamp(value,0,1.5f);Physics.gravity=Vector3.down*(9.80665f*gravity);}
        void SetFriction(float value){friction=Mathf.Clamp(value,.02f,1.1f);surface.dynamicFriction=friction;surface.staticFriction=friction;}
        [UnityEngine.Scripting.Preserve]
        public void Command(string action)
        {
            if(!ready||editorRegression)return;
            switch(action)
            {
                case "pause":StopReplay();paused=!paused;Time.timeScale=paused?0:playRate;break;
                case "slow":playRate=playRate==1?.3f:1;Time.timeScale=(paused||replay)?0:playRate;break;
                case "reset":paused=false;StopReplay();Time.timeScale=playRate;Spawn("Sandbox");break;
                case "replay":BeginReplay();break;
                case "deform":exterior.Enabled=!exterior.Enabled;break;
                case "relax":balance.SetPassive();break;
                case "orbit":pointerMode=1;break;
                case "press":pointerMode=2;break;
                case "grab":pointerMode=0;break;
                case "home":yaw=-15;pitch=13;distance=3.45f;pivot=new Vector3(0,.93f,0);CameraPosition();break;
                case "character":
                    characterOnly=!characterOnly;
                    view.cullingMask=characterOnly?(1<<28):~0;
                    break;
                default:
                    if(action.StartsWith("gravity=")&&float.TryParse(action.Substring(8),NumberStyles.Float,Inv,out float g))SetGravity(g);
                    if(action.StartsWith("friction=")&&float.TryParse(action.Substring(9),NumberStyles.Float,Inv,out float f))SetFriction(f);
                    if(action.StartsWith("zoom=")&&float.TryParse(action.Substring(5),NumberStyles.Float,Inv,out float z))
                    {distance=Mathf.Clamp(distance+z,1.2f,5.4f);CameraPosition();}
                    break;
            }
        }

        [UnityEngine.Scripting.Preserve]
        public void Pointer(string message)
        {
            if(!ready||editorRegression||replay)return;
            var fields=message.Split(',');
            if(fields.Length!=3||!float.TryParse(fields[1],NumberStyles.Float,Inv,out float x)
                ||!float.TryParse(fields[2],NumberStyles.Float,Inv,out float y))return;
            float started=Time.realtimeSinceStartup;
            Vector2 point=new Vector2(x,y);
            if(fields[0]=="down"||fields[0]=="orbit")BeginPointer(point,fields[0]=="orbit");
            if(fields[0]=="move"&&ownsPointer)MovePointer(point);
            if(fields[0]=="up"&&ownsPointer)
            {
                if(pushBody!=null&&pointerMode==0&&!paused&&Time.unscaledTime-lastNudge>.35f)
                {
                    var delta=point-pressed;
                    Vector3 direction=delta.magnitude>.018f?
                        view.transform.right*delta.x+Vector3.up*Mathf.Clamp(delta.y,-.15f,.15f)+view.transform.forward*.075f:
                        view.transform.forward;
                    pushBody.AddForceAtPosition(direction.normalized*Mathf.Lerp(1.5f,6f,Mathf.Clamp01(delta.magnitude*4f)),pushPoint,ForceMode.Impulse);
                    lastNudge=Time.unscaledTime;nudges++;
                }
                EndPointer();
            }
            if(fields[0]=="cancel")EndPointer();
            lastInputLatencyMs=(Time.realtimeSinceStartup-started)*1000f;
        }

        void BeginPointer(Vector2 point,bool forceOrbit)
        {
            EndPointer();ownsPointer=true;inputs++;
            dragPoint=previous=pressed=point;
            orbit=forceOrbit||pointerMode==1;
            if(orbit)return;
            var ray=view.ViewportPointToRay(point);
            RaycastHit best=default;
            float nearest=100;
            foreach(var hit in Physics.RaycastAll(ray,12f,~0,QueryTriggerInteraction.Ignore))
            {
                if(hit.distance>=nearest)continue;
                var actor=hit.collider.attachedArticulationBody;
                if(hit.rigidbody==null&&(actor==null||!actor.transform.IsChildOf(rig.root.transform)))continue;
                nearest=hit.distance;best=hit;
            }
            if(best.collider==null){orbit=true;return;}
            if(best.rigidbody!=null&&pointerMode==0&&!paused)
            {
                grabbed=best.rigidbody;grabLocal=grabbed.transform.InverseTransformPoint(best.point);
                grabDistance=best.distance;grabs++;return;
            }
            if(best.collider.attachedArticulationBody!=null)
            {
                probeRegion=exterior.NearestRegion(best.point);
                probeDepth=.005f;pushBody=best.collider.attachedArticulationBody;pushPoint=best.point;
            }
        }

        void MovePointer(Vector2 point)
        {
            if(orbit)
            {
                Vector2 delta=point-previous;
                yaw=Mathf.Clamp(yaw-delta.x*190f,-63,63);
                pitch=Mathf.Clamp(pitch+delta.y*120f,-10,65);
                CameraPosition();
            }
            dragPoint=previous=point;
        }

        void EndPointer(){ownsPointer=false;orbit=false;grabbed=null;pushBody=null;probeDepth=0;}
#if !UNITY_WEBGL || UNITY_EDITOR
        void Update()
        {
            if(!ready||editorRegression)return;
            var p=Input.mousePosition;
            var coordinates=string.Format(Inv,",{0},{1}",p.x/Screen.width,p.y/Screen.height);
            if(Input.GetMouseButtonDown(0))Pointer("down"+coordinates);
            if(Input.GetMouseButtonDown(1))Pointer("orbit"+coordinates);
            if(Input.GetMouseButton(0)||Input.GetMouseButton(1))Pointer("move"+coordinates);
            if(Input.GetMouseButtonUp(0)||Input.GetMouseButtonUp(1))Pointer("up"+coordinates);
            if(Input.mouseScrollDelta.y!=0)Command("zoom="+(-Input.mouseScrollDelta.y*.21f).ToString(Inv));
            if(Input.GetKeyDown(KeyCode.Space))Command("pause");
            if(Input.GetKeyDown(KeyCode.R))Command("reset");
            if(Input.GetKeyDown(KeyCode.T))Command("replay");
        }
#endif
        void OnDestroy()
        {
            if(exterior!=null)exterior.Dispose();
            if(rig!=null)Destroy(rig.root);
            if(props!=null)foreach(var prop in props)if(prop)Destroy(prop.gameObject);
            if(surface!=null)Destroy(surface);
            poseWriter?.Dispose();
        }
    }

    sealed class PropMaterial : MonoBehaviour
    {
        public Material material;
        void OnDestroy(){if(material)Destroy(material);}
    }
}
