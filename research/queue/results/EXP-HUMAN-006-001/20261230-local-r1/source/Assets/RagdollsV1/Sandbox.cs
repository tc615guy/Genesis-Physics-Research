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
        internal const int PickLayer=27;
#if HUMAN006_INTERACTIVE
        const int Capacity=1200;
#else
        const int Capacity=960;
#endif
        readonly Vector3[] historyPositions=new Vector3[Capacity*19];
        readonly Quaternion[] historyRotations=new Quaternion[Capacity*19];
        Transform[] playback;
        GameObject playbackRoot;
        int cursor,count,replayFrame;
        float replayClock,playRate=1,yaw=-12,pitch=22,distance=4.0f;
        float friction=.7f,gravity=1;
        bool replay,paused,ready,ownsPointer,orbit;
        int pointerMode;
        float probeDepth,previousAspect;
        Vector2 previous,dragPoint;
        Vector3 pivot=new Vector3(0,.90f,0),grabLocal,grabGoal,grabBias;
#if HUMAN005_THROW_PROBE || UNITY_EDITOR
        public event Action<ArticulationBody,Vector3,Vector3,Vector3> DiagnosticGrabForce;
#endif
#if HUMAN005_FINAL || UNITY_EDITOR
        public Func<ArticulationBody,Vector3,Vector3,Vector3,Vector3> ResolvePassiveGrab;
#endif
        public float? NextSpawnStandingLean { get; set; }
        Plane grabPlane;
        Rigidbody grabbed;
        ArticulationBody grabbedLink;
        int probeRegion;
        int inputs,grabs;
        readonly RaycastHit[] pointerHits = new RaycastHit[32];
        float lastInputLatencyMs,peakStepMs;
        float nextStats;
        bool characterOnly;
        ReconciledBody rig;
        BalanceController balance;
        Exterior exterior;
        bool liveDeformation=true;
        Rigidbody[] props;
        Collider floor;
        PhysicsMaterial surface;
        readonly Vector3[] propPositions={new Vector3(-.88f,.2f,.41f),new Vector3(.82f,.17f,.53f),new Vector3(-.76f,.12f,-.71f)};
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
            public string label,mode,held;
            public float depthMm,inputMs,sceneStepMs,propY,gravity,friction,rate,pelvisY,pelvisTilt,resetMs,minBodyY;
            public int inputs,grabs,nudges;
            public long allocated,reserved;
            public bool replay,paused,grabbed;
            public float[] chest,prop;
            public LiveTarget[] targets;
        }
        [Serializable] sealed class LiveTarget
        {
            public string id;
            public float[] uv,joints;
            public Vector3 position,velocity;
        }
        bool measureGameplay;
        float resetMs;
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
            measureGameplay=Application.absoluteURL.Contains("measure=1");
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
            rig=new ReconciledBody(anatomy,surface,!editorRegression,NextSpawnStandingLean);
            NextSpawnStandingLean=null;
            if (editorRegression)
            {
                balance=rig.root.AddComponent<BalanceController>();
                balance.Initialize(rig,floor,scenario,true);
            }
            exterior=new Exterior(rig,bodyShader,patchShader,acceptedExterior);
            exterior.Enabled=editorRegression?regressionDeformation:liveDeformation;
            exterior.Renderer.gameObject.layer=28;
            if(editorRegression) props=Array.Empty<Rigidbody>();
            else
            {
                props=new Rigidbody[3];
                for(int i=0;i<props.Length;i++)
                {
                    var go=GameObject.CreatePrimitive(i==1?PrimitiveType.Sphere:PrimitiveType.Cube);
                    go.layer=PickLayer;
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
            ApplyGrab();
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

        void ApplyGrab()
        {
            if (!grabbed && !grabbedLink) return;
            Ray ray = view.ViewportPointToRay(dragPoint);
            if (!grabPlane.Raycast(ray, out float distanceToPlane)) return;
            Vector3 target = ray.GetPoint(distanceToPlane) + grabBias;
            target.y = Mathf.Clamp(target.y, .025f, 2.85f);
            grabGoal = Vector3.MoveTowards(grabGoal,target,5.5f*Time.fixedDeltaTime);
            if (grabbedLink)
            {
                Vector3 point = grabbedLink.transform.TransformPoint(grabLocal);
                Vector3 velocity = grabbedLink.linearVelocity + Vector3.Cross(grabbedLink.angularVelocity, point - grabbedLink.worldCenterOfMass);
                // The external grip can lift 75 kg. It applies force only at the picked surface point.
                Vector3 force = Vector3.ClampMagnitude((grabGoal - point) * 3600 - velocity * 155, 1500);
#if HUMAN005_FINAL || UNITY_EDITOR
                if(ResolvePassiveGrab!=null)force=ResolvePassiveGrab(grabbedLink,point,grabGoal,velocity);
#endif
                grabbedLink.AddForceAtPosition(force, point, ForceMode.Force);
#if HUMAN005_THROW_PROBE || UNITY_EDITOR
                DiagnosticGrabForce?.Invoke(grabbedLink,force,point,grabGoal);
#endif
            }
            else
            {
                Vector3 point = grabbed.transform.TransformPoint(grabLocal);
                Vector3 force = Vector3.ClampMagnitude((grabGoal - point) * 200 - grabbed.GetPointVelocity(point) * 22, 75);
                grabbed.AddForceAtPosition(force, point, ForceMode.Force);
            }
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
            if (!Mathf.Approximately(previousAspect,view.aspect)) CameraPosition();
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
                    label=label,depthMm=compression,inputs=inputs,grabs=grabs,
                    inputMs=lastInputLatencyMs,sceneStepMs=peakStepMs,
                    allocated=UnityEngine.Profiling.Profiler.GetTotalAllocatedMemoryLong(),
                    reserved=UnityEngine.Profiling.Profiler.GetTotalReservedMemoryLong(),
                    replay=replay,paused=paused,grabbed=grabbed||grabbedLink,
                    chest=Viewport(rig.links["upper_trunk"].worldCenterOfMass),
                    prop=props.Length>0?Viewport(props[0].worldCenterOfMass):null,
                    propY=props.Length>0?props[0].position.y:0,gravity=gravity,friction=friction,rate=playRate,
                    mode=editorRegression?"Regression":"Passive",held=grabbedLink?grabbedLink.name:grabbed?grabbed.name:"",
                    resetMs=resetMs
                };
                if (!editorRegression && measureGameplay)
                {
                    var pelvis = rig.links["pelvis"];
                    stats.pelvisY = pelvis.transform.position.y;
                    stats.pelvisTilt = Vector3.Angle(pelvis.transform.up,Vector3.up);
                    stats.minBodyY = float.PositiveInfinity;
                    foreach (var collider in rig.contacts.Values) stats.minBodyY = Mathf.Min(stats.minBodyY,collider.bounds.min.y);
                    stats.targets = CaptureTargets();
                }
                Send("stats",JsonUtility.ToJson(stats));
            }
        }

        LiveTarget[] CaptureTargets()
        {
            var targets = new LiveTarget[rig.links.Count + props.Length];
            int index = 0;
            foreach (var link in rig.links.Values)
            {
                var q = link.jointPosition;
                var angles = new float[q.dofCount];
                for (int joint = 0; joint < angles.Length; joint++) angles[joint] = q[joint] * Mathf.Rad2Deg;
                targets[index++] = new LiveTarget {id=link.name,uv=Viewport(link.worldCenterOfMass),joints=angles,
                    position=link.worldCenterOfMass,velocity=link.linearVelocity};
            }
            foreach (var prop in props)
                targets[index++] = new LiveTarget {id=prop.name,uv=Viewport(prop.worldCenterOfMass),
                    position=prop.worldCenterOfMass,velocity=prop.linearVelocity};
            return targets;
        }
        float[] Viewport(Vector3 position)
        {
            var p=view.WorldToViewportPoint(position);
            return new[]{p.x,p.y};
        }

        void CameraPosition()
        {
            var direction=Quaternion.Euler(-pitch,yaw,0)*Vector3.forward;
            // Camera looks through the authored front opening. Orbit is bounded at
            // the sides so the existing room walls do not obstruct observation.
            previousAspect=view.aspect;
            Vector3 position=pivot+direction*(distance*Mathf.Max(1,.64f/Mathf.Max(.25f,previousAspect)));
            position.x=Mathf.Clamp(position.x,-1.25f,1.25f);
            position.y=Mathf.Max(.22f,position.y);
            view.transform.position=position;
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
                case "pause":EndPointer();StopReplay();paused=!paused;Time.timeScale=paused?0:playRate;break;
                case "slow":playRate=playRate==1?.3f:1;Time.timeScale=(paused||replay)?0:playRate;break;
                case "reset":
                    float start=Time.realtimeSinceStartup;
                    paused=false;StopReplay();playRate=1;Time.timeScale=1;ResetCamera();Spawn("Sandbox");
                    resetMs=(Time.realtimeSinceStartup-start)*1000;
                    nextStats=0;
                    break;
                case "replay":BeginReplay();break;
                case "deform":exterior.Enabled=liveDeformation=!liveDeformation;break;
                case "orbit":EndPointer();pointerMode=1;break;
                case "press":EndPointer();pointerMode=2;break;
                case "grab":EndPointer();pointerMode=0;break;
                case "home":ResetCamera();break;
                case "character":
                    characterOnly=!characterOnly;
                    view.cullingMask=characterOnly?(1<<28):~0;
                    break;
                default:
                    if(action.StartsWith("gravity=")&&float.TryParse(action.Substring(8),NumberStyles.Float,Inv,out float g))SetGravity(g);
                    if(action.StartsWith("friction=")&&float.TryParse(action.Substring(9),NumberStyles.Float,Inv,out float f))SetFriction(f);
                    if(action.StartsWith("zoom=")&&float.TryParse(action.Substring(5),NumberStyles.Float,Inv,out float z))
                    {distance=Mathf.Clamp(distance+z,1.2f,5.4f);CameraPosition();}
                    if(action.StartsWith("rate=")&&float.TryParse(action.Substring(5),NumberStyles.Float,Inv,out float rate)&&
                        (rate==.25f||rate==.50f||rate==1f))
                    {playRate=rate;if(!paused&&!replay)Time.timeScale=rate;}
                    break;
            }
        }

        void ResetCamera()
        {
            yaw=-12;pitch=22;distance=4.0f;pivot=new Vector3(0,.90f,0);CameraPosition();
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
            if(fields[0]=="down"||fields[0]=="touch"||fields[0]=="orbit")
                BeginPointer(point,fields[0]=="orbit",fields[0]=="touch");
            if(fields[0]=="move"&&ownsPointer)MovePointer(point);
            if(fields[0]=="up"&&ownsPointer)EndPointer();
            if(fields[0]=="cancel")EndPointer();
            lastInputLatencyMs=(Time.realtimeSinceStartup-started)*1000f;
        }

        void BeginPointer(Vector2 point,bool forceOrbit,bool touch)
        {
            EndPointer();ownsPointer=true;inputs++;
            dragPoint=previous=point;
            orbit=forceOrbit||pointerMode==1;
            if(orbit)return;
            var ray=view.ViewportPointToRay(point);
            if (!FindTarget(ray,touch,out var hit)) {orbit=true;return;}
            var actor = hit.collider.attachedArticulationBody;
            if (pointerMode == 2)
            {
                if (actor)
                {
                    probeRegion=exterior.NearestRegion(hit.point);
                    probeDepth=.005f;
                }
                return;
            }
            if (paused) return;
            grabbed=hit.rigidbody;
            grabbedLink=actor;
            var target=actor?actor.transform:grabbed.transform;
            grabLocal=target.InverseTransformPoint(hit.point);
            Vector3 horizontalView=Vector3.ProjectOnPlane(view.transform.forward,Vector3.up).normalized;
            grabPlane=new Plane(horizontalView,hit.point);
            grabGoal=hit.point;
            grabBias=grabPlane.Raycast(ray,out float depth)?hit.point-ray.GetPoint(depth):Vector3.zero;
            grabs++;
            Send("hold",JsonUtility.ToJson(new LiveTarget{id=target.name}));
        }

        bool FindTarget(Ray ray,bool touch,out RaycastHit best)
        {
            best=default;
            if (Physics.Raycast(ray,out var exact,12,1<<PickLayer,QueryTriggerInteraction.Ignore)&&IsPlayable(exact))
            {best=exact;return true;}
            float radius=touch?.044f:.021f;
            int hits=Physics.SphereCastNonAlloc(ray,radius,pointerHits,12,1<<PickLayer,QueryTriggerInteraction.Ignore);
            float nearest=12;
            for (int i=0;i<hits;i++)
            {
                var hit=pointerHits[i];
                if (hit.distance>=nearest||!IsPlayable(hit)) continue;
                nearest=hit.distance;
                best=hit;
            }
            return best.collider;
        }

        bool IsPlayable(RaycastHit hit)
        {
            var actor=hit.collider.attachedArticulationBody;
            return actor?actor.transform.IsChildOf(rig.root.transform):Array.IndexOf(props,hit.rigidbody)>=0;
        }

        void MovePointer(Vector2 point)
        {
            if(orbit)
            {
                Vector2 delta=point-previous;
                yaw=Mathf.Clamp(yaw-delta.x*145f,-46,46);
                pitch=Mathf.Clamp(pitch-delta.y*115f,-5,48);
                CameraPosition();
            }
            dragPoint=previous=point;
        }

        void EndPointer()
        {
            bool held=grabbed||grabbedLink;
            ownsPointer=false;orbit=false;grabbed=null;grabbedLink=null;probeDepth=0;
            if (held) Send("hold","{}");
        }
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
