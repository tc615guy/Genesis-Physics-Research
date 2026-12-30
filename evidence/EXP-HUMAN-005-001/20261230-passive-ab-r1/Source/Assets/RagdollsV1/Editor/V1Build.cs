using System;
using System.IO;
using System.Linq;
using RagdollsV1;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEditor.SceneManagement;
using UnityEngine;

public static class V1Build
{
    const string ScenePath="Assets/RagdollsV1/PlayableV1.unity";
    [MenuItem("Ragdolls.lol/Open playable V1")]
    public static void Open()
    {
        if(!Application.isBatchMode&&!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo())return;
        if(File.Exists(ScenePath)){EditorSceneManager.OpenScene(ScenePath);return;}
        var scene=EditorSceneManager.NewScene(NewSceneSetup.EmptyScene,NewSceneMode.Single);
        var lab=new GameObject("Sandbox").AddComponent<Sandbox>();
        lab.anatomy=AssetDatabase.LoadAssetAtPath<TextAsset>("Assets/RagdollsV1/Reference/human001_reconciled_1750mm.xml");
        lab.bodyShader=Shader.Find("Standard");
        lab.patchShader=AssetDatabase.LoadAssetAtPath<Shader>("Assets/HUMAN-003/Displacement.shader");
        if(!lab.anatomy||!lab.bodyShader||!lab.patchShader)throw new Exception("Missing V1 scene dependencies");
        lab.view=new GameObject("Camera").AddComponent<Camera>();
        lab.view.tag="MainCamera";
        lab.view.nearClipPlane=.045f;
        lab.key=new GameObject("Key").AddComponent<Light>();
        lab.key.type=LightType.Directional;
        lab.fill=new GameObject("Fill").AddComponent<Light>();
        lab.fill.type=LightType.Directional;
        if(!EditorSceneManager.SaveScene(scene,ScenePath))throw new IOException(ScenePath);
    }
    public static void Regression()
    {
        Open();
        var lab=UnityEngine.Object.FindAnyObjectByType<Sandbox>();
        lab.editorRegression=true;
        lab.regressionDeformation=!Environment.GetCommandLineArgs().Contains("-v1Off");
        double deadline=EditorApplication.timeSinceStartup+150;
        EditorApplication.update+=()=>
        {
            var runtime=UnityEngine.Object.FindAnyObjectByType<Sandbox>();
            if(EditorApplication.isPlaying&&runtime&&!string.IsNullOrEmpty(runtime.Evidence))
            {
                var path=Environment.GetEnvironmentVariable("V1_RESULT");
                using(var writer=new StreamWriter(new FileStream(path,FileMode.CreateNew)))writer.Write(runtime.Evidence);
                EditorApplication.Exit(0);
            }
            if(EditorApplication.timeSinceStartup>deadline)EditorApplication.Exit(2);
        };
        EditorApplication.EnterPlaymode();
    }
    public static void Web() => BuildWeb("Builds/RagdollsV1");
    public static void GameplayWeb() => BuildWeb("Builds/RagdollsV1Passive");

    static void BuildWeb(string output)
    {
        Open();
        const string path="ProjectSettings/ProjectSettings.asset";
        byte[] settings=File.ReadAllBytes(path);
        try
        {
            PlayerSettings.WebGL.template="PROJECT:RagdollsV1";
            PlayerSettings.WebGL.compressionFormat=WebGLCompressionFormat.Disabled;
            var result=BuildPipeline.BuildPlayer(new BuildPlayerOptions{
                scenes=new[]{ScenePath},target=BuildTarget.WebGL,locationPathName=output
            });
            Debug.Log("V1 WEB "+result.summary.result);
            if(result.summary.result!=BuildResult.Succeeded)throw new Exception("V1 WebGL build failed");
        }
        finally{File.WriteAllBytes(path,settings);}
    }
}
