using UnityEngine;

/// <summary>
/// Wires the playable scene at runtime: camera framing, lighting, room, ragdoll, controls and HUD.
/// Also acts as a safety net if the scene is played before the editor builder ran.
/// </summary>
[DisallowMultipleComponent]
public class RagdollsBootstrap : MonoBehaviour
{
    [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
    static void EnsureManagerExists()
    {
        // The isolated GENESIS lab owns gravity, timestep and its articulated reference body.
        if (Object.FindAnyObjectByType<Human001WebGLBenchmark>() != null) return;
        if (Object.FindAnyObjectByType<Human001ArticulationDiagnostic>() != null) return;
        if (Object.FindAnyObjectByType<Human002Balance>() != null) return;
        if (Object.FindAnyObjectByType<Human002DBalance>() != null) return;
        if (Object.FindAnyObjectByType<Human003Lab>() != null) return;
        if (Object.FindAnyObjectByType<Human004Lab>() != null) return;
        if (Object.FindAnyObjectByType<RagdollsV1.Sandbox>() != null) return;
        if (Object.FindAnyObjectByType<RagdollsBootstrap>() != null) return;
        GameObject go = new GameObject("RagdollManager");
        go.AddComponent<RagdollsBootstrap>();
    }

    void Awake()
    {
        Application.targetFrameRate = 60;
        Screen.sleepTimeout = SleepTimeout.NeverSleep;

        PhoneGravityController gravity = GetComponent<PhoneGravityController>();
        if (gravity == null) gravity = gameObject.AddComponent<PhoneGravityController>();

        ActiveRagdollRig rig = GetComponent<ActiveRagdollRig>();
        if (rig == null) rig = gameObject.AddComponent<ActiveRagdollRig>();

        WorldRoomManager worlds = GetComponent<WorldRoomManager>();
        if (worlds == null) worlds = gameObject.AddComponent<WorldRoomManager>();

        TouchFlingController touch = GetComponent<TouchFlingController>();
        if (touch == null) touch = gameObject.AddComponent<TouchFlingController>();

        RagdollsHUD hud = GetComponent<RagdollsHUD>();
        if (hud == null) hud = gameObject.AddComponent<RagdollsHUD>();

        Camera cam = SetupCamera();
        Light key, fill;
        SetupLights(out key, out fill);

        worlds.Build(cam, key, fill);
        rig.Build();
        rig.UseLegacyCellBalance = false;
        touch.viewCamera = cam;
        hud.Build();

        gravity.OnShake += () =>
        {
            if (ActiveRagdollRig.Instance != null) ActiveRagdollRig.Instance.ApplyShake();
        };
    }

    Camera SetupCamera()
    {
        Camera cam = Camera.main;
        if (cam == null)
        {
            GameObject go = new GameObject("Main Camera");
            go.tag = "MainCamera";
            cam = go.AddComponent<Camera>();
            go.AddComponent<AudioListener>();
        }
        cam.fieldOfView = 42f;
        cam.nearClipPlane = 0.05f;
        cam.farClipPlane = 60f;
        cam.clearFlags = CameraClearFlags.SolidColor;
        cam.allowHDR = false;

        cam.gameObject.AddComponent<RoomCamera>();
        return cam;
    }

    void SetupLights(out Light key, out Light fill)
    {
        key = null;
        foreach (Light l in Object.FindObjectsByType<Light>())
        {
            if (l.type == LightType.Directional && l.name != "Fill Light") { key = l; break; }
        }
        if (key == null)
        {
            GameObject go = new GameObject("Key Light");
            key = go.AddComponent<Light>();
            key.type = LightType.Directional;
        }
        key.transform.rotation = Quaternion.Euler(58f, -28f, 0f);
        key.color = new Color(1f, 0.93f, 0.84f);
        key.intensity = 1.6f;
        key.shadows = LightShadows.Soft;
        key.shadowStrength = 0.55f;

        GameObject fillGo = GameObject.Find("Fill Light");
        if (fillGo == null) fillGo = new GameObject("Fill Light");
        fill = fillGo.GetComponent<Light>();
        if (fill == null) fill = fillGo.AddComponent<Light>();
        fill.type = LightType.Directional;
        fill.transform.rotation = Quaternion.Euler(20f, 160f, 0f);
        fill.color = new Color(0.75f, 0.84f, 1f);
        fill.intensity = 0.6f;
        fill.shadows = LightShadows.None;

        RenderSettings.ambientMode = UnityEngine.Rendering.AmbientMode.Flat;
        RenderSettings.ambientLight = new Color(0.42f, 0.42f, 0.44f);
    }
}
