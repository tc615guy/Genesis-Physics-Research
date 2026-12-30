using System;
using System.IO;
using Human005;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEditor.SceneManagement;
using UnityEngine;

public static class ThrowProbeBuild
{
    const string Source="Assets/HUMAN-005-Followup/ComparisonFollowup.unity";
    const string Target="Assets/HUMAN-005-ThrowProbe/ThrowProbe.unity";

    static void Open()
    {
        if(!File.Exists(Target))
        {
            var original=EditorSceneManager.OpenScene(Source);
            if(!EditorSceneManager.SaveScene(original,Target,true))throw new IOException(Target);
        }
        var scene=EditorSceneManager.OpenScene(Target);
        var lab=UnityEngine.Object.FindAnyObjectByType<FollowupLab>();
        if(!lab)throw new InvalidOperationException("Expected the archived follow-up workshop.");
        GameObjectUtility.RemoveMonoBehavioursWithMissingScript(lab.gameObject);
        if(lab.GetComponent<ThrowRecorder>())
        {
            if(!EditorSceneManager.SaveScene(scene))throw new IOException(Target);
            return;
        }
        var recorder=lab.gameObject.AddComponent<ThrowRecorder>();
        var driver=lab.gameObject.AddComponent<ThrowDriver>();
        recorder.comparison=lab.comparison;
        driver.followup=lab;driver.sandbox=lab.sandbox;driver.recorder=recorder;
        if(!EditorSceneManager.SaveScene(scene))throw new IOException(Target);
    }

    public static void Web()
    {
        Open();
        const string settings="ProjectSettings/ProjectSettings.asset";
        byte[] previous=File.ReadAllBytes(settings);
        try
        {
            PlayerSettings.WebGL.template="PROJECT:Human005Followup";
            PlayerSettings.WebGL.compressionFormat=WebGLCompressionFormat.Disabled;
            var result=BuildPipeline.BuildPlayer(new BuildPlayerOptions{
                scenes=new[]{Target},target=BuildTarget.WebGL,locationPathName="Builds/HUMAN005ThrowProbe-r2",
                extraScriptingDefines=new[]{"HUMAN005_THROW_PROBE"}
            });
            Debug.Log("HUMAN-005 THROW PROBE WEB "+result.summary.result);
            if(result.summary.result!=BuildResult.Succeeded)throw new InvalidOperationException("Throw probe build failed.");
        }
        finally{File.WriteAllBytes(settings,previous);}
    }
}
