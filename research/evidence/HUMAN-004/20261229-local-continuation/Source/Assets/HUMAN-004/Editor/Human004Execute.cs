using System;
using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEditor.Build.Reporting;
using UnityEngine;

public static class Human004Execute
{
    const string ScenePath = "Assets/HUMAN-004/OneWayLab.unity";

    [MenuItem("Ragdolls.lol/HUMAN-004/Open one-way lab")]
    public static void Open()
    {
        if (File.Exists(ScenePath))
        {
            EditorSceneManager.OpenScene(ScenePath);
            return;
        }
        var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene,NewSceneMode.Single);
        var lab = new GameObject("HUMAN-004 one-way lab").AddComponent<Human004Lab>();
        lab.bodyShader = Shader.Find("Standard");
        lab.displacementShader = AssetDatabase.LoadAssetAtPath<Shader>("Assets/HUMAN-003/Displacement.shader");
        var camera = new GameObject("Camera").AddComponent<Camera>();
        camera.tag = "MainCamera";
        camera.transform.position = new Vector3(2.1f,1.4f,3.7f);
        camera.transform.LookAt(new Vector3(0,.95f,0));
        camera.orthographic = true;
        camera.orthographicSize = 1.15f;
        camera.backgroundColor = new Color(.07f,.1f,.14f);
        camera.clearFlags = CameraClearFlags.SolidColor;
        var light = new GameObject("Key").AddComponent<Light>();
        light.type = LightType.Directional;
        light.transform.rotation = Quaternion.Euler(40,-25,0);
        light.intensity = 1.3f;
        if (!EditorSceneManager.SaveScene(scene,ScenePath)) throw new IOException(ScenePath);
    }

    public static void Run()
    {
        Open();
        double deadline = EditorApplication.timeSinceStartup+90;
        EditorApplication.update += () =>
        {
            var lab = UnityEngine.Object.FindAnyObjectByType<Human004Lab>();
            if (EditorApplication.isPlaying && lab && lab.Done) EditorApplication.Exit(0);
            if (EditorApplication.timeSinceStartup > deadline) EditorApplication.Exit(2);
        };
        EditorApplication.EnterPlaymode();
    }

    public static void Build()
    {
        Open();
        const string path = "ProjectSettings/ProjectSettings.asset";
        byte[] settings = File.ReadAllBytes(path);
        try
        {
            PlayerSettings.WebGL.template = "APPLICATION:Default";
            PlayerSettings.WebGL.compressionFormat = WebGLCompressionFormat.Disabled;
            PlayerSettings.defaultWebScreenWidth = 900;
            PlayerSettings.defaultWebScreenHeight = 680;
            var report = BuildPipeline.BuildPlayer(new BuildPlayerOptions
            {
                scenes = new[]{ScenePath}, locationPathName = "Builds/HUMAN004", target = BuildTarget.WebGL
            });
            Debug.Log("HUMAN-004 build "+report.summary.result);
            if (report.summary.result != BuildResult.Succeeded) throw new InvalidOperationException("HUMAN-004 build failed");
        }
        finally { File.WriteAllBytes(path,settings); }
    }
}
