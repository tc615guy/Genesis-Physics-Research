using System;
using System.IO;
using Human005;
using RagdollsV1;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEditor.SceneManagement;
using UnityEngine;

public static class Human005Build
{
    const string Baseline="Assets/RagdollsV1/PlayableV1.unity";
    const string ScenePath="Assets/HUMAN-005/Comparison.unity";

    [MenuItem("Ragdolls.lol/Open HUMAN-005 comparison")]
    public static void Open()
    {
        if(!Application.isBatchMode&&!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo())return;
        if(!File.Exists(ScenePath))
        {
            var original=EditorSceneManager.OpenScene(Baseline);
            EditorSceneManager.SaveScene(original,ScenePath,true);
        }
        var scene=EditorSceneManager.OpenScene(ScenePath);
        var lab=UnityEngine.Object.FindAnyObjectByType<ComparisonLab>();
        if(lab)return;
        lab=new GameObject("Human005").AddComponent<ComparisonLab>();
        lab.sandbox=UnityEngine.Object.FindAnyObjectByType<Sandbox>();
        lab.parameters=AssetDatabase.LoadAssetAtPath<TextAsset>("Assets/HUMAN-005/Human005Profile.json");
        lab.heldout=AssetDatabase.LoadAssetAtPath<TextAsset>("Assets/HUMAN-005/Human005Heldout.csv");
        if(!lab.sandbox||!lab.parameters||!lab.heldout)throw new InvalidOperationException("HUMAN-005 dependencies missing.");
        if(!EditorSceneManager.SaveScene(scene))throw new IOException(ScenePath);
    }

    public static void EditorFixtures()
    {
        Open();
        double deadline=EditorApplication.timeSinceStartup+75;
        double playingSince=-1;
        EditorApplication.update+=()=>
        {
            if(EditorApplication.timeSinceStartup>deadline){EditorApplication.Exit(2);return;}
            if(!EditorApplication.isPlaying)return;
            if(playingSince<0)playingSince=EditorApplication.timeSinceStartup;
            if(EditorApplication.timeSinceStartup-playingSince<1)return;
            var lab=UnityEngine.Object.FindAnyObjectByType<ComparisonLab>();
            if(!lab)return;
            try
            {
                lab.RunFixtures();
                string output=Environment.GetEnvironmentVariable("H5_RESULT");
                using(var writer=new StreamWriter(new FileStream(output,FileMode.CreateNew)))
                    writer.Write(lab.FixtureEvidence);
                EditorApplication.Exit(0);
            }
            catch(Exception error){Debug.LogException(error);EditorApplication.Exit(3);}
        };
        EditorApplication.EnterPlaymode();
    }

    public static void Web()
    {
        Open();
        const string path="ProjectSettings/ProjectSettings.asset";
        byte[] settings=File.ReadAllBytes(path);
        try
        {
            PlayerSettings.WebGL.template="PROJECT:Human005";
            PlayerSettings.WebGL.compressionFormat=WebGLCompressionFormat.Disabled;
            var result=BuildPipeline.BuildPlayer(new BuildPlayerOptions{
                scenes=new[]{ScenePath},target=BuildTarget.WebGL,locationPathName="Builds/HUMAN005"
            });
            Debug.Log("HUMAN-005 WEB "+result.summary.result);
            if(result.summary.result!=BuildResult.Succeeded)throw new Exception("HUMAN-005 WebGL build failed");
        }
        finally{File.WriteAllBytes(path,settings);}
    }
}
