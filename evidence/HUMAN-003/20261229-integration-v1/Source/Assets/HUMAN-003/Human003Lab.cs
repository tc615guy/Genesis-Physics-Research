using H3Lab;
using System;
using System.Globalization;
using System.IO;
using System.Text;
using UnityEngine;
using System.Runtime.InteropServices;

[DisallowMultipleComponent]
public sealed class Human003Lab : MonoBehaviour
{
    public Shader surfaceShader;
    public Shader probeShader;
    [Tooltip("Optional live unit-scale link. Leave empty to run the articulated fixture.")]
    public ArticulationBody sourceLink;
    public Vector3 patchOrigin = new Vector3(0, .027f, 0);
    public Vector3 patchEuler;
    [Range(.0005f,.005f)] public float indentationM = .005f;
    [Range(6,24)] public int substeps = 8;
    [Range(1,45)] public float softNPerM = 12, firmNPerM = 30;
    [Range(.002f,.1f)] public float dashpotNsPerM = .032f;
    [Range(.01f,1f)] public float equilibrium = .70f, tauS = .12f;
    public bool repeat = true;
    public bool Done {get; private set;}
    const float Dt = 1f/120, Radius = .008f;
    const int Frames = 480;
    ArticulationBody arm;
    ISurfaceMount mount;
    IDeformableSurface patch;
    Transform assembly, probe;
    Mesh sheet;
    Vector3[] vertices;
    Color[] colors;
    SurfaceSample sample;
    StringBuilder csv;
    int tick, trial;
    float peak, depth, oldStep, k;
    string stage;
    readonly float[] chart = new float[Frames];
    readonly float[] load = new float[Frames];
    static readonly Color Teal = new Color(.15f,.84f,.79f), Amber = new Color(1,.61f,.2f);
    static readonly CultureInfo SI = CultureInfo.InvariantCulture;
#if UNITY_WEBGL && !UNITY_EDITOR
    [DllImport("__Internal")] static extern void H3Record(string name, string text);
    [DllImport("__Internal")] static extern void H3Stage(int trial, int tick);
#endif
    void Start()
    {
        oldStep = Time.fixedDeltaTime;
        Time.fixedDeltaTime = Dt;
        if (sourceLink == null)
        {
            // Mechanical test fixture. No link in the biped is pinned or actuated by this lab.
            var root = new GameObject("Bench hinge").AddComponent<ArticulationBody>();
            root.immovable = true;
            root.useGravity = false;
            var link = new GameObject("Moving mount");
            link.transform.SetParent(root.transform,false);
            link.transform.localPosition = Vector3.right*.05f;
            link.AddComponent<BoxCollider>().size = new Vector3(.10f,.004f,.064f);
            arm = link.AddComponent<ArticulationBody>();
            arm.useGravity = false;
            arm.mass = .45f;
            arm.jointType = ArticulationJointType.RevoluteJoint;
            arm.matchAnchors = false;
            arm.anchorPosition = Vector3.left*.05f;
            arm.parentAnchorPosition = Vector3.zero;
            arm.anchorRotation = arm.parentAnchorRotation = Quaternion.Euler(0,-90,0);
            arm.twistLock = ArticulationDofLock.LimitedMotion;
            arm.xDrive = new ArticulationDrive{lowerLimit=-12,upperLimit=12,stiffness=2,damping=.15f,forceLimit=.6f};
            sourceLink = arm;
        }
        mount = new LinkMount(sourceLink,new Pose(patchOrigin,Quaternion.Euler(patchEuler)));
        assembly = new GameObject("Sample in segment frame").transform;
        assembly.SetParent(sourceLink.transform,false);
        assembly.localPosition = patchOrigin;
        assembly.localEulerAngles = patchEuler;
        BuildDisplay();
        BeginTrial();
    }
    void OnDestroy() { if(oldStep>0) Time.fixedDeltaTime=oldStep; }
    void BeginTrial()
    {
        k = trial%2==0 ? softNPerM : firmNPerM;
        patch = new SpringPatch(k,dashpotNsPerM,substeps,equilibrium,tauS);
        tick=0; peak=0;
        csv = new StringBuilder(110000);
        csv.AppendLine("tick,t_s,phase,k_N_m,probe_depth_m,max_compression_m,contact_N,mount_N,contact_nodes,max_speed_m_s,elastic_J,kinetic_J,dissipated_step_J,mount_x_m,mount_y_m,mount_z_m,link_deg,solver_ms");
    }
    void FixedUpdate()
    {
        if (Done && !repeat) return;
        if (tick==Frames) {trial++; BeginTrial();}
        tick++;
        if (arm != null)
        {
            var drive = arm.xDrive;
            drive.target = 5f*Mathf.Sin(2*Mathf.PI*tick/Frames);
            arm.xDrive = drive;
        }
        float t = tick*Dt;
        depth = Mathf.SmoothStep(-.003f,indentationM,Mathf.Clamp01((t-.25f)/.9f))
              - (indentationM+.003f)*Mathf.SmoothStep(0,1,Mathf.Clamp01((t-2.2f)/.45f));
        stage = t<.25f ? "REST" : t<1.15f ? "LOAD" : t<2.2f ? "HOLD" : t<2.65f ? "RELEASE" : "RECOVERY";
        probe.localPosition = Vector3.up*(Radius-depth);
        Pose frame = mount.Frame;
        double start = Time.realtimeSinceStartupAsDouble;
        sample = patch.Advance(mount,frame.position+frame.rotation*probe.localPosition,Radius,Dt);
        double elapsed = 1000*(Time.realtimeSinceStartupAsDouble-start);
        chart[tick-1] = sample.maxDepth;
        load[tick-1] = sample.contactN;
        peak = Mathf.Max(peak,sample.maxDepth);
        csv.AppendFormat(SI,"{0},{1:R},{2},{3:R},{4:R},{5:R},{6:R},{7:R},{8},{9:R},{10:R},{11:R},{12:R},{13:R},{14:R},{15:R},{16:R},{17:R}\n",
            tick,t,stage,k,depth,sample.maxDepth,sample.contactN,sample.mountN,sample.contacts,sample.maxSpeed,sample.elasticJ,
            sample.kineticJ,sample.dampingJ,frame.position.x,frame.position.y,frame.position.z,
            sourceLink.dofCount>0?sourceLink.jointPosition[0]*Mathf.Rad2Deg:0f,elapsed);
#if UNITY_WEBGL && !UNITY_EDITOR
        if (trial<2) H3Stage(trial,tick);
#endif
        if(tick==Frames && trial<2)
        {
            string name = trial==0 ? "soft" : "firm";
#if UNITY_EDITOR
            string folder = Environment.GetEnvironmentVariable("H3_LAB_EVIDENCE");
            if (!string.IsNullOrEmpty(folder)) {
                using (var f=new StreamWriter(new FileStream(Path.Combine(folder,name+".csv"),FileMode.CreateNew)))
                    f.Write(csv.ToString());
            }
#elif UNITY_WEBGL
            H3Record(name,csv.ToString());
#endif
            Debug.Log($"H3 LAB {Application.platform} {Application.unityVersion} {name} peak {peak:R} m, residual {sample.maxDepth:R} m");
            if (trial==1) Done = true;
        }
    }
    Transform Part(string label,PrimitiveType shape,Vector3 size,Vector3 pos,Color color)
    {
        var go=GameObject.CreatePrimitive(shape);
        go.name=label;
        go.GetComponent<Collider>().enabled=false;
        go.transform.SetParent(assembly,false);
        go.transform.localPosition=pos;
        go.transform.localScale=size;
        go.GetComponent<Renderer>().material.color=color;
        return go.transform;
    }
    void BuildDisplay()
    {
        Part("Rigid backing",PrimitiveType.Cube,new Vector3(.068f,.004f,.068f),Vector3.down*.027f,new Color(.22f,.30f,.4f));
        Part("16 mm base",PrimitiveType.Cube,new Vector3(.06f,.016f,.06f),Vector3.down*.017f,new Color(.45f,.27f,.34f));
        // Perimeter only. The numerical sheet is free to sink below the unloaded plane.
        for(int i=0;i<4;i++){
            int sign=(i%2)*2-1;
            Part("6.5 mm middle rim",PrimitiveType.Cube,i<2?new Vector3(.06f,.0065f,.00025f):new Vector3(.00025f,.0065f,.06f),
                Vector3.down*.00575f+(i<2?Vector3.forward:Vector3.right)*.02988f*sign,new Color(.83f,.59f,.31f));
            Part("2.5 mm rim",PrimitiveType.Cube,i<2?new Vector3(.06f,.0025f,.00025f):new Vector3(.00025f,.0025f,.06f),
                Vector3.down*.00125f+(i<2?Vector3.forward:Vector3.right)*.02988f*sign,Teal);
        }
        probe=Part("Spherical probe",PrimitiveType.Sphere,Vector3.one*(Radius*2),Vector3.up*.011f,new Color(.83f,.88f,.97f));
        probe.GetComponent<Renderer>().sharedMaterial=new Material(probeShader);
        var stem=Part("Probe shaft",PrimitiveType.Cylinder,new Vector3(.0038f,.012f,.0038f),Vector3.up*.027f,new Color(.37f,.53f,.7f));
        stem.SetParent(probe,true);
        var skin=new GameObject("Measured node offsets",typeof(MeshFilter),typeof(MeshRenderer));
        skin.transform.SetParent(assembly,false);
        sheet = new Mesh{name="Normal displacement field"};
        sheet.MarkDynamic();
        skin.GetComponent<MeshFilter>().sharedMesh=sheet;
        skin.GetComponent<MeshRenderer>().sharedMaterial=new Material(surfaceShader);
        const int W=SpringPatch.Columns,H=SpringPatch.Rows;
        vertices = new Vector3[W*H]; colors = new Color[W*H];
        var uv=new Vector2[W*H];
        int[] triangles=new int[(W-1)*(H-1)*6];
        for(int i=0,j=0;i<W*H;i++){
            uv[i]=new Vector2(i%W,i/W);
            if(i%W==W-1 || i/W==H-1)continue;
            triangles[j++]=i; triangles[j++]=i+W; triangles[j++]=i+1;
            triangles[j++]=i+1; triangles[j++]=i+W; triangles[j++]=i+W+1;
        }
        sheet.vertices=vertices; sheet.uv=uv; sheet.triangles=triangles;
        var cam=Camera.main;
        if (cam!=null) {
            cam.orthographic=true; cam.orthographicSize=.071f; cam.nearClipPlane=.001f;
            cam.clearFlags=CameraClearFlags.SolidColor; cam.backgroundColor=new Color(.042f,.074f,.119f);
            Vector3 aim=assembly.position+new Vector3(-.021f,-.013f,-.011f);
            cam.transform.position=aim+new Vector3(.085f,.108f,-.15f);
            cam.transform.LookAt(aim);
        }
    }
    void LateUpdate()
    {
        if (patch==null) return;
        for(int i=0;i<vertices.Length;i++){
            Vector3 v=patch.Position(i);
            vertices[i]=v;
            colors[i]=Color.Lerp(Teal,Amber,-v.y/.005f);
        }
        sheet.vertices=vertices; sheet.colors=colors;
        sheet.RecalculateNormals(); sheet.RecalculateBounds();
    }
    static void Fill(float x,float y,float w,float h,Color c)
    {
        GUI.color=c; GUI.DrawTexture(new Rect(x,y,w,h),Texture2D.whiteTexture); GUI.color=Color.white;
    }
    static void Label(float x,float y,string value,int size,Color c)
    {
        var style = new GUIStyle(GUI.skin.label){fontSize=size,fontStyle=size>=21?FontStyle.Bold:FontStyle.Normal};
        style.normal.textColor=c;
        GUI.Label(new Rect(x,y,1020,46),value,style);
    }
    void OnGUI()
    {
        if (Event.current.type!=EventType.Repaint || patch==null) return;
        float scale=Mathf.Min(Screen.width/1080f,Screen.height/720f);
        GUI.matrix=Matrix4x4.TRS(new Vector3((Screen.width-1080*scale)/2,(Screen.height-720*scale)/2,0),Quaternion.identity,Vector3.one*scale);
        Color gray=new Color(.67f,.76f,.87f), white=Color.white;
        Label(40,28,"HUMAN-003     /     DEFORMATION LAB",16,Teal);
        Label(38,55,"Spherical indentation",30,white);
        Label(40,115,(trial%2==0?"01   SOFT":"02   FIRM")+"     /     "+stage,17,Amber);
        Label(40,148,$"{k:0} N/m per node    ·    120 Hz",15,gray);
        Label(40,220,"MAX COMPRESSION",14,gray);
        Label(38,241,$"{sample.maxDepth*1000:F2} mm",32,Teal);
        Label(40,309,"CONTACT LOAD",14,gray);
        Label(38,330,$"{sample.contactN:F3} N",32,Amber);
        Label(40,398,"RECOVERED FROM PEAK",14,gray);
        Label(38,419,peak>.0001f && tick>264 ? $"{100*(1-sample.maxDepth/peak):F1} %" : "-",29,white);
        Label(743,32,"CENTER PROFILE    /    3x depth",14,gray);
        Fill(746,66,282,1,gray);
        for(int i=0;i<282;i++) {
            float u=i*(SpringPatch.Columns-1)/282f;
            int a=SpringPatch.Rows/2*SpringPatch.Columns+(int)u;
            float d=-Mathf.Lerp(vertices[a].y,vertices[a+1].y,u-(int)u);
            Fill(746+i,66+d*14100,1.5f,3,Color.Lerp(Teal,Amber,d/.005f));
        }
        Label(40,527,"Displacement   0-5 mm",15,Teal);
        Label(275,527,"Load   0-2 N",15,Amber);
        Label(895,527,$"{tick*Dt:F2}  /  4.00 s",15,gray);
        for(int j=0;j<3;j++)Fill(43,564+j*42,992,1,new Color(.17f,.24f,.32f));
        for(int i=0;i<tick;i++){
            float x=43+992f*i/Frames;
            Fill(x,647-84*Mathf.Clamp01(chart[i]/.005f),2.6f,3,Teal);
            Fill(x,647-84*Mathf.Clamp01(load[i]/2),2.6f,3,Amber);
        }
        Label(40,672,"One-way reduced model     /     Layer colors are illustrative     /     No biological calibration",15,gray);
    }
}
