using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using H3Lab;
using UnityEngine;

[DefaultExecutionOrder(100)]
public sealed class Human004Lab : MonoBehaviour
{
    public Shader bodyShader;
    public Shader displacementShader;
    public bool deform = true;
    public bool Done { get; private set; }
    const int Ticks = 480;
    static readonly string[] Names = {
        "pelvis","middle_trunk","upper_trunk","head_neck",
        "upper_arm_L","forearm_L","hand_L","upper_arm_R","forearm_R","hand_R",
        "thigh_L","shank_L","foot_L","thigh_R","shank_R","foot_R"
    };
    static readonly string[] Regions = {
        "forearm_anterior_L","thigh_anterior_L","thigh_anterior_R","abdomen_anterior",
        "calf_posterior_L","calf_posterior_R","deltoid_L","deltoid_R"
    };
    static readonly int[] Mounts = {5,10,13,1,11,14,4,7};
    static readonly float[] Springs = {20,12,12,12,30,30,20,20};
    [Serializable] public sealed class Trial
    {
        public bool deformation;
        public float mass, restHeight, physicalRestHeight;
        public int triangles, renderers, meshColliders;
        public string unity, platform;
        public string[] regions = Regions;
        public float[] peak = new float[8], residual = new float[8];
        public Vector3[] localVisualCenters = new Vector3[16];
        public Vector3[] physicalCenters = new Vector3[16];
        public string[] bones = Names;
        public List<Frame> frames = new List<Frame>(Ticks);
    }
    [Serializable] public sealed class Frame
    {
        public Vector3[] position = new Vector3[16];
        public Quaternion[] rotation = new Quaternion[16];
        public float[] caps = new float[48];
    }
    Trial trial;
    ArticulationBody[] links;
    LinkMount[] mounts;
    SpringPatch[] patches;
    Mesh patchMesh;
    Vector3[] patchVertices;
    Color[] patchColors;
    int tick;
    Phase4Archive.Human002DBalance controller;
    GameObject visuals;
    Mesh bodyMesh;
    Material bodyMaterial, patchMaterial;
#if UNITY_WEBGL && !UNITY_EDITOR
    [DllImport("__Internal")] static extern void H4Publish(string key, string value);
#endif
    IEnumerator Start()
    {
        controller = gameObject.AddComponent<Phase4Archive.Human002DBalance>();
        controller.autoRun = false;
        controller.experimentalPhase = 4;
        yield return null;
        yield return null;
        // Use the frozen controller's existing trial entry point. The harness samples
        // only the first four seconds and never reaches its seven-second archive writer.
        bool enabled = deform && !Array.Exists(Environment.GetCommandLineArgs(), value => value=="-h4Off")
                             && !Application.absoluteURL.EndsWith("?deformation=off",StringComparison.Ordinal);
        Begin(enabled);
        while (tick < Ticks) yield return null;
        Export();
        Done = true;
        controller.enabled = false;
    }

    void Begin(bool enabled)
    {
        trial = null;
        var entry = typeof(Phase4Archive.Human002DBalance).GetMethod("BuildTrial", BindingFlags.Instance | BindingFlags.NonPublic);
        var initial = (IEnumerator)entry.Invoke(controller,new object[]{"Level stance"});
        if (initial.MoveNext()) throw new InvalidOperationException("Expected a fresh Phase 4 trial");
        var subject = GameObject.Find("HUMAN002 active subject");
        var byName = new Dictionary<string,ArticulationBody>();
        foreach(var body in subject.GetComponentsInChildren<ArticulationBody>()) byName.Add(body.name,body);
        links = Array.ConvertAll(Names,name=>byName[name]);
        var next = new Trial { deformation=enabled, unity=Application.unityVersion, platform=Application.platform.ToString() };
        foreach(var body in links) next.mass+=body.mass;
        next.meshColliders=subject.GetComponentsInChildren<MeshCollider>().Length;
        BuildVisuals(subject.transform,next);
        tick=0;
        trial=next;
    }

    void BuildVisuals(Transform subject,Trial result)
    {
        visuals = new GameObject("HUMAN-004 procedural exterior");
        visuals.transform.SetParent(subject,false);
        var skin = visuals.AddComponent<SkinnedMeshRenderer>();
        var reference = GameObject.CreatePrimitive(PrimitiveType.Sphere);
        reference.SetActive(false);
        Destroy(reference.GetComponent<Collider>());
        var sphere = reference.GetComponent<MeshFilter>().sharedMesh;
        var vertices = new List<Vector3>();
        var triangles = new List<int>();
        var weights = new List<BoneWeight>();
        var uv = new List<Vector2>();
        var bones = new Transform[16];
        var bind = new Matrix4x4[16];
        var boxes = new BoxCollider[16];
        var bounds = new Bounds(links[0].transform.position,Vector3.zero);
        for(int i=0;i<links.Length;i++)
        {
            // Archived links carry one authored box on their geometry child.
            boxes[i]=links[i].transform.Find(Names[i]+"_Geom").GetComponent<BoxCollider>();
            bounds.Encapsulate(boxes[i].bounds);
        }
        // Normalize the visual rest envelope only. The recorded physical table remains
        // the archived 1.877 m fixture. These centers are for the proxy, not final binding.
        float visualYScale=1.75f/bounds.size.y;
        result.physicalRestHeight=bounds.size.y;
        for(int i=0;i<links.Length;i++)
        {
            bones[i]=links[i].transform;
            bind[i]=bones[i].worldToLocalMatrix*visuals.transform.localToWorldMatrix;
            var box=boxes[i].bounds;
            var visualCenter=box.center;
            visualCenter.y=bounds.min.y+(visualCenter.y-bounds.min.y)*visualYScale;
            result.physicalCenters[i]=bones[i].position;
            result.localVisualCenters[i]=bones[i].InverseTransformPoint(visualCenter);
            int start=vertices.Count;
            var size=box.size;
            size.y*=visualYScale;
            foreach(var point in sphere.vertices)
            {
                vertices.Add(visuals.transform.InverseTransformPoint(visualCenter+Vector3.Scale(point,size)));
                weights.Add(new BoneWeight { boneIndex0=i,weight0=1 });
            }
            foreach(var coordinate in sphere.uv)
                uv.Add((coordinate+new Vector2(i%4,i/4))*.25f);
            foreach(var index in sphere.triangles) triangles.Add(start+index);
            boxes[i].GetComponent<Renderer>().enabled=false;
        }
        Destroy(reference);
        bodyMesh=new Mesh {name="16 link visual proxy"};
        bodyMesh.SetVertices(vertices);
        bodyMesh.SetTriangles(triangles,0);
        bodyMesh.SetUVs(0,uv);
        bodyMesh.boneWeights=weights.ToArray();
        bodyMesh.bindposes=bind;
        bodyMesh.RecalculateNormals();
        bodyMesh.RecalculateBounds();
        skin.sharedMesh=bodyMesh;
        skin.rootBone=bones[0];
        skin.bones=bones;
        skin.updateWhenOffscreen=true;
        bodyMaterial=new Material(bodyShader) {color=new Color(.28f,.43f,.52f)};
        skin.sharedMaterial=bodyMaterial;
        result.restHeight=bodyMesh.bounds.size.y;
        result.triangles=triangles.Count/3;
        result.renderers=1;
        mounts=new LinkMount[8];
        patches=new SpringPatch[8];
        var patchObject=new GameObject("Regional displacement",typeof(MeshFilter),typeof(MeshRenderer));
        patchObject.transform.SetParent(visuals.transform,false);
        patchMesh=new Mesh {name="Eight regional patches"};
        patchMesh.MarkDynamic();
        patchObject.GetComponent<MeshFilter>().sharedMesh=patchMesh;
        patchMaterial=new Material(displacementShader);
        var renderer=patchObject.GetComponent<MeshRenderer>();
        renderer.sharedMaterial=patchMaterial;
        renderer.enabled=result.deformation;
        const int width=SpringPatch.Columns, rows=SpringPatch.Rows;
        int count=width*rows;
        patchVertices=new Vector3[8*count];
        patchColors=new Color[8*count];
        var patchUv=new Vector2[8*count];
        var topology=new List<int>();
        for(int region=0;region<8;region++)
        {
            int link=Mounts[region];
            bool posterior=region==4 || region==5;
            Vector3 outward=posterior?Vector3.back:Vector3.forward;
            var center=bones[link].TransformPoint(result.localVisualCenters[link])+outward*(boxes[link].bounds.extents.z+.001f);
            var frame=new Pose(bones[link].InverseTransformPoint(center), Quaternion.Inverse(bones[link].rotation)*Quaternion.FromToRotation(Vector3.up,outward));
            mounts[region]=new LinkMount(links[link],frame);
            patches[region]=new SpringPatch(Springs[region],.032f,8);
            for(int j=0;j<count;j++)
            {
                int i=region*count+j;
                patchUv[i]=new Vector2(j%width,j/width);
                if (j%width==width-1 || j/width==rows-1) continue;
                topology.AddRange(new[]{i,i+width,i+1,i+1,i+width,i+width+1});
            }
        }
        patchMesh.vertices=patchVertices;
        patchMesh.uv=patchUv;
        patchMesh.SetTriangles(topology,0);
        result.triangles+=topology.Count/3;
        result.renderers+=result.deformation?1:0;
    }

    void FixedUpdate()
    {
        if (trial==null || tick>=Ticks) return;
        tick++;
        var frame=new Frame();
        for(int i=0;i<links.Length;i++)
        {
            frame.position[i]=links[i].transform.position;
            frame.rotation[i]=links[i].transform.rotation;
            if(links[i].isRoot) continue;
            frame.caps[3*i]=links[i].xDrive.forceLimit;
            frame.caps[3*i+1]=links[i].yDrive.forceLimit;
            frame.caps[3*i+2]=links[i].zDrive.forceLimit;
        }
        trial.frames.Add(frame);
        if (!trial.deformation) return;
        float t=tick/120f;
        float depth=Mathf.SmoothStep(-.003f,.005f,Mathf.Clamp01((t-.25f)/.9f))
            -.008f*Mathf.SmoothStep(0,1,Mathf.Clamp01((t-2.2f)/.45f));
        for(int r=0;r<8;r++)
        {
            Pose pose=mounts[r].Frame;
            Vector3 probe=pose.position+pose.rotation*Vector3.up*(.008f-depth);
            var sample=patches[r].Advance(mounts[r],probe,.008f,Time.fixedDeltaTime);
            trial.peak[r]=Mathf.Max(trial.peak[r],sample.maxDepth);
            trial.residual[r]=sample.maxDepth;
        }
    }

    void LateUpdate()
    {
        if (trial==null || !trial.deformation) return;
        for(int r=0;r<patches.Length;r++)
        {
            Pose pose=mounts[r].Frame;
            var patch=patches[r];
            for(int j=0;j<patch.Count;j++)
            {
                Vector3 p=patch.Position(j);
                int i=r*patch.Count+j;
                patchVertices[i]=visuals.transform.InverseTransformPoint(pose.position+pose.rotation*p);
                patchColors[i]=Color.Lerp(new Color(.16f,.8f,.76f),new Color(1,.48f,.12f),-p.y/.005f);
            }
        }
        patchMesh.vertices=patchVertices;
        patchMesh.colors=patchColors;
        patchMesh.RecalculateNormals();
        patchMesh.RecalculateBounds();
    }

    void Export()
    {
        string key=trial.deformation?"on":"off";
        string json=JsonUtility.ToJson(trial);
#if UNITY_WEBGL && !UNITY_EDITOR
        H4Publish(key,json);
#else
        string output=Environment.GetEnvironmentVariable("H4_EVIDENCE");
        if(!string.IsNullOrEmpty(output))
        {
            using(var file=new StreamWriter(new FileStream(Path.Combine(output,key+".json"),FileMode.CreateNew)))
                file.Write(json);
        }
#endif
        Debug.Log("HUMAN-004 complete "+key);
    }
}
