using System;
using System.IO;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEditor.SceneManagement;
using UnityEngine;

public static class Human003Execute
{
    const string SceneFile="Assets/HUMAN-003/DeformationLab.unity";
    [MenuItem("Ragdolls.lol/HUMAN-003/Open deformation lab")]
    public static void Open()
    {
        if(!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo())return;
        if (File.Exists(SceneFile)) {
            var existing=EditorSceneManager.OpenScene(SceneFile);
            var current=UnityEngine.Object.FindAnyObjectByType<Human003Lab>();
            if(!current.probeShader){
                current.probeShader=AssetDatabase.LoadAssetAtPath<Shader>("Assets/HUMAN-003/Probe.shader");
                EditorSceneManager.SaveScene(existing);
            }
            return;
        }
        var scene=EditorSceneManager.NewScene(NewSceneSetup.EmptyScene,NewSceneMode.Single);
        var lab=new GameObject("HUMAN-003 / one-way surface").AddComponent<Human003Lab>();
        lab.surfaceShader=AssetDatabase.LoadAssetAtPath<Shader>("Assets/HUMAN-003/Displacement.shader");
        lab.probeShader=AssetDatabase.LoadAssetAtPath<Shader>("Assets/HUMAN-003/Probe.shader");
        if(!lab.surfaceShader)throw new Exception("Missing patch shader");
        var cam=new GameObject("Camera").AddComponent<Camera>();
        cam.tag="MainCamera";
        var key=new GameObject("Key").AddComponent<Light>();
        key.type=LightType.Directional;
        key.transform.rotation=Quaternion.Euler(52,-38,0);
        key.intensity=1.35f;
        if(!EditorSceneManager.SaveScene(scene,SceneFile))throw new Exception("Scene save failed");
    }
    static double start;
    public static void Run()
    {
        Open();
        start=EditorApplication.timeSinceStartup;
        EditorApplication.update+=Poll;
        EditorApplication.EnterPlaymode();
    }
    static void Poll()
    {
        var lab=UnityEngine.Object.FindAnyObjectByType<Human003Lab>();
        if (EditorApplication.isPlaying && lab && lab.Done) EditorApplication.Exit(0);
        if(EditorApplication.timeSinceStartup-start>90) EditorApplication.Exit(2);
    }
    public static void Build()
    {
        Open();
        var path="ProjectSettings/ProjectSettings.asset";
        byte[] settings=File.ReadAllBytes(path);
        try
        {
            PlayerSettings.WebGL.template="APPLICATION:Default";
            PlayerSettings.WebGL.compressionFormat=WebGLCompressionFormat.Disabled;
            PlayerSettings.defaultWebScreenWidth=1080;
            PlayerSettings.defaultWebScreenHeight=720;
            var report=BuildPipeline.BuildPlayer(new BuildPlayerOptions{scenes=new[]{SceneFile},locationPathName="Builds/HUMAN003",target=BuildTarget.WebGL});
            Debug.Log("H3 BUILD "+report.summary.result);
            if(report.summary.result!=BuildResult.Succeeded) throw new Exception("WebGL build failed");
        }
        finally { File.WriteAllBytes(path,settings); }
    }
}
