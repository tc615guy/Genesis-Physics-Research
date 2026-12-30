using System.Collections.Generic;
using UnityEngine;

/// <summary>
/// Keeps a single closed physics volume across the four room environments.
/// </summary>
[DisallowMultipleComponent]
public class WorldRoomManager : MonoBehaviour
{
    public static WorldRoomManager Instance { get; private set; }
    ICourseLayoutGenerator courseLayoutGenerator = new SeededCourseLayoutGenerator();

    public const float RoomWidth = 3.0f;
    public const float RoomDepth = 2.6f;
    public const float RoomHeight = 3.0f;

    public enum WorldKind { Cell, Pool, ZeroG, Pad }

    public WorldKind Current { get; private set; } = WorldKind.Cell;
    public string CurrentName => NameOf(Current);
    public float WaterSurfaceY { get; private set; } = 1.45f;

    public event System.Action<WorldKind> OnWorldChanged;

    Transform roomRoot;
    readonly List<Collider> shellColliders = new List<Collider>();
    readonly List<GameObject> courseObjects = new List<GameObject>();
    RoomInterior interior;
    Light keyLight;
    Light fillLight;
    Camera cam;

    PhysicsMaterial normalSurface;
    PhysicsMaterial padSurface;
    PhysicsMaterial poolSurface;
    Material obstacleMaterial;
    MaterialPropertyBlock obstacleProperties;
    public int CourseSeed { get; private set; }
    public bool HasCourse => CourseSeed != 0;

    public void SetCourseLayoutGenerator(ICourseLayoutGenerator generator)
    {
        if (generator == null) throw new System.ArgumentNullException(nameof(generator));
        courseLayoutGenerator = generator;
    }

    void Awake()
    {
        Instance = this;
    }

    void OnDestroy()
    {
        interior?.Dispose();
        if (normalSurface != null) Destroy(normalSurface);
        if (padSurface != null) Destroy(padSurface);
        if (poolSurface != null) Destroy(poolSurface);
        if (obstacleMaterial != null) Destroy(obstacleMaterial);
        if (Instance == this) Instance = null;
    }

    public void Build(Camera camera, Light key, Light fill, bool includeBarProps = true)
    {
        cam = camera;
        keyLight = key;
        fillLight = fill;
        if (roomRoot != null) return;

        roomRoot = new GameObject("Room").transform;
        roomRoot.SetParent(transform, false);

        normalSurface = new PhysicsMaterial("RoomSurface")
        {
            dynamicFriction = 0.55f, staticFriction = 0.65f, bounciness = 0f,
            bounceCombine = PhysicsMaterialCombine.Minimum
        };
        padSurface = new PhysicsMaterial("PadSurface")
        {
            dynamicFriction = 0.4f, staticFriction = 0.45f, bounciness = 0.75f,
            bounceCombine = PhysicsMaterialCombine.Maximum
        };
        poolSurface = new PhysicsMaterial("PoolSurface")
        {
            dynamicFriction = 0.3f, staticFriction = 0.35f, bounciness = 0.05f,
            bounceCombine = PhysicsMaterialCombine.Minimum
        };

        float w = RoomWidth, d = RoomDepth, h = RoomHeight, t = 0.2f;

        AddShell("Floor", new Vector3(0f, -t * 0.5f, 0f), new Vector3(w + 2f * t, t, d + 2f * t));
        AddShell("Ceiling", new Vector3(0f, h + t * 0.5f, 0f), new Vector3(w + 2f * t, t, d + 2f * t));
        AddShell("BackWall", new Vector3(0f, h * 0.5f, -d * 0.5f - t * 0.5f), new Vector3(w + 2f * t, h, t));
        AddShell("LeftWall", new Vector3(-w * 0.5f - t * 0.5f, h * 0.5f, 0f), new Vector3(t, h, d));
        AddShell("RightWall", new Vector3(w * 0.5f + t * 0.5f, h * 0.5f, 0f), new Vector3(t, h, d));

        AddShell("FrontGlass_Collider", new Vector3(0f, h * 0.5f, d * 0.5f + t * 0.5f), new Vector3(w + 2f * t, h, t));

        interior = new RoomInterior(roomRoot, WaterSurfaceY);
        ApplyWorld(WorldKind.Cell);
        // Keep acceptance experiments deterministic; the playable build receives the full prop set.
        if (includeBarProps && !Application.isBatchMode) BarEnvironment.Build(roomRoot);
    }

    public void GenerateNextCourse()
    {
        int seed = CourseSeed == 0 ? Random.Range(1, int.MaxValue) : CourseSeed + 1;
        if (seed <= 0) seed = 1;
        GenerateCourse(seed);
    }

    public void GenerateCourse(int seed)
    {
        if (roomRoot == null)
            throw new System.InvalidOperationException("Build the room before generating a course.");
        seed = Mathf.Max(1, seed);
        CourseObstacleDefinition[] layout = courseLayoutGenerator.GenerateLayout(seed);
        ValidateLayout(layout);
        if (obstacleMaterial == null)
        {
            Material source = Resources.Load<Material>("StandardKeep");
            if (source == null) throw new System.InvalidOperationException("Missing Resources/StandardKeep material.");
            obstacleMaterial = new Material(source);
            obstacleProperties = new MaterialPropertyBlock();
        }

        ClearCourse();
        for (int i = 0; i < layout.Length; i++)
        {
            CourseObstacleDefinition definition = layout[i];
            GameObject obstacle = GameObject.CreatePrimitive(definition.Shape);
            obstacle.name = definition.Dynamic ? "Course_Bumper" : "Course_Block";
            obstacle.transform.SetParent(roomRoot, false);
            obstacle.transform.localPosition = definition.Position;
            obstacle.transform.localRotation = Quaternion.Euler(definition.EulerAngles);
            obstacle.transform.localScale = definition.Scale;

            Renderer renderer = obstacle.GetComponent<Renderer>();
            renderer.sharedMaterial = obstacleMaterial;
            obstacleProperties.SetColor("_Color", definition.Color);
            renderer.SetPropertyBlock(obstacleProperties);

            Collider collider = obstacle.GetComponent<Collider>();
            collider.sharedMaterial = definition.Bouncy ? padSurface : normalSurface;
            if (definition.Dynamic)
            {
                Rigidbody body = obstacle.AddComponent<Rigidbody>();
                body.mass = definition.Mass;
                body.collisionDetectionMode = CollisionDetectionMode.ContinuousDynamic;
                body.interpolation = RigidbodyInterpolation.Interpolate;
            }
            courseObjects.Add(obstacle);
        }
        CourseSeed = seed;
    }

    void ClearCourse()
    {
        foreach (GameObject obstacle in courseObjects)
            if (obstacle != null) Destroy(obstacle);
        courseObjects.Clear();
        CourseSeed = 0;
    }

    static void ValidateLayout(CourseObstacleDefinition[] layout)
    {
        if (layout == null || layout.Length == 0 || layout.Length > 32)
            throw new System.InvalidOperationException("Course layout must contain between 1 and 32 obstacles.");
        foreach (CourseObstacleDefinition obstacle in layout)
        {
            if (obstacle.Shape != PrimitiveType.Cube && obstacle.Shape != PrimitiveType.Sphere)
                throw new System.InvalidOperationException("Course obstacles must be cubes or spheres.");
            if (!Finite(obstacle.Position.x) || !Finite(obstacle.Position.y) || !Finite(obstacle.Position.z) ||
                !Finite(obstacle.EulerAngles.x) || !Finite(obstacle.EulerAngles.y) || !Finite(obstacle.EulerAngles.z) ||
                !Finite(obstacle.Scale.x) || !Finite(obstacle.Scale.y) || !Finite(obstacle.Scale.z) ||
                obstacle.Position.x < -RoomWidth * .5f || obstacle.Position.x > RoomWidth * .5f ||
                obstacle.Position.y <= 0f || obstacle.Position.y >= RoomHeight ||
                obstacle.Position.z < -RoomDepth * .5f || obstacle.Position.z > RoomDepth * .5f ||
                obstacle.Scale.x <= 0f || obstacle.Scale.y <= 0f || obstacle.Scale.z <= 0f ||
                obstacle.Scale.x > RoomWidth || obstacle.Scale.y > RoomHeight || obstacle.Scale.z > RoomDepth ||
                (obstacle.Dynamic && (!Finite(obstacle.Mass) || obstacle.Mass <= 0f || obstacle.Mass > 200f)) ||
                !Finite(obstacle.Color.r) || !Finite(obstacle.Color.g) || !Finite(obstacle.Color.b) || !Finite(obstacle.Color.a))
                throw new System.InvalidOperationException("Course layout contains an invalid obstacle definition.");
        }
    }

    static bool Finite(float value)
    {
        return !float.IsNaN(value) && !float.IsInfinity(value);
    }

    void AddShell(string name, Vector3 pos, Vector3 size)
    {
        var wall = new GameObject(name);
        wall.transform.SetParent(roomRoot, false);
        wall.transform.localPosition = pos;
        var collider = wall.AddComponent<BoxCollider>();
        collider.size = size;
        shellColliders.Add(collider);
    }

    void LateUpdate()
    {
        interior?.TrackCharacter(ActiveRagdollRig.Instance);
    }

    public void CycleWorld()
    {
        int next = ((int)Current + 1) % 4;
        ApplyWorld((WorldKind)next);
    }

    public void ApplyWorld(WorldKind kind)
    {
        Current = kind;
        PhysicsMaterial surface = normalSurface;
        var mode = PhoneGravityController.GravityMode.Normal;
        Color key = new Color(1f, 0.86f, 0.69f);
        Color fill = new Color(0.70f, 0.85f, 1f);
        Color ambient = new Color(0.43f, 0.41f, 0.40f);
        float intensity = 1.18f;

        switch (kind)
        {
            case WorldKind.Pool:
                surface = poolSurface;
                key = new Color(0.94f, 0.98f, 1f);
                fill = new Color(0.54f, 0.9f, 1f);
                ambient = new Color(0.36f, 0.51f, 0.58f);
                mode = PhoneGravityController.GravityMode.Pool;
                break;
            case WorldKind.ZeroG:
                key = new Color(0.68f, 0.86f, 1f);
                fill = new Color(0.58f, 0.72f, 1f);
                ambient = new Color(0.32f, 0.35f, 0.46f);
                mode = PhoneGravityController.GravityMode.ZeroG;
                break;
            case WorldKind.Pad:
                surface = padSurface;
                key = new Color(1f, 0.96f, 0.90f);
                ambient = new Color(0.52f, 0.5f, 0.49f);
                intensity = 1.15f;
                break;
        }

        foreach (Collider wall in shellColliders)
            wall.sharedMaterial = surface;
        interior?.Show(kind);

        if (cam != null)
        {
            cam.clearFlags = CameraClearFlags.SolidColor;
            cam.backgroundColor = new Color(0.025f, 0.029f, 0.04f);
        }

        if (keyLight != null)
        {
            keyLight.transform.rotation = Quaternion.LookRotation(new Vector3(-0.55f, -1f, -0.82f));
            keyLight.color = key;
            keyLight.intensity = intensity;
            keyLight.shadowBias = 0.02f;
            keyLight.shadowNormalBias = 0.12f;
            keyLight.shadowStrength = 0.65f;
        }

        if (fillLight != null)
        {
            fillLight.transform.rotation = Quaternion.LookRotation(new Vector3(0.48f, -0.35f, 1f));
            fillLight.color = fill;
            fillLight.intensity = kind == WorldKind.ZeroG ? 1.15f : 0.75f;
        }

        RenderSettings.ambientMode = UnityEngine.Rendering.AmbientMode.Flat;
        RenderSettings.ambientLight = ambient;

        if (PhoneGravityController.Instance != null)
            PhoneGravityController.Instance.SetGravityMode(mode);
        if (ActiveRagdollRig.Instance != null)
            ActiveRagdollRig.Instance.SetWorld(kind);

        OnWorldChanged?.Invoke(kind);
    }

    public static string NameOf(WorldKind kind)
    {
        switch (kind)
        {
            case WorldKind.Pool: return "Pool";
            case WorldKind.ZeroG: return "Zero-G";
            case WorldKind.Pad: return "Pad";
            default: return "Bar";
        }
    }
}

