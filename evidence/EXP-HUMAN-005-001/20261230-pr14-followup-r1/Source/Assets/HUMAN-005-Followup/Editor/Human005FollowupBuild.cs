using System;
using System.IO;
using Human005;
using RagdollsV1;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEditor.SceneManagement;
using UnityEngine;

public static class Human005FollowupBuild
{
    const string Source="Assets/HUMAN-005/Comparison.unity";
    const string ScenePath="Assets/HUMAN-005-Followup/ComparisonFollowup.unity";

    static void Open()
    {
        if(!File.Exists(ScenePath))
        {
            var original=EditorSceneManager.OpenScene(Source);
            if(!EditorSceneManager.SaveScene(original,ScenePath,true))throw new IOException(ScenePath);
        }
        var scene=EditorSceneManager.OpenScene(ScenePath);
        var comparison=UnityEngine.Object.FindAnyObjectByType<ComparisonLab>();
        if(!comparison)throw new InvalidOperationException("Frozen comparison component missing.");
        var followup=comparison.GetComponent<FollowupLab>();
        if(!followup)followup=comparison.gameObject.AddComponent<FollowupLab>();
        var stress=comparison.GetComponent<InteractionStress>();
        if(followup.frames&&stress)return;
        followup.comparison=comparison;
        followup.sandbox=UnityEngine.Object.FindAnyObjectByType<Sandbox>();
        if(!followup.frames)followup.frames=comparison.gameObject.AddComponent<AnatomicalJointFrames>();
        if(!stress)stress=comparison.gameObject.AddComponent<InteractionStress>();
        stress.lab=followup;stress.sandbox=followup.sandbox;
        if(!EditorSceneManager.SaveScene(scene))throw new IOException(ScenePath);
    }

    public static void EditorStress()
    {
        Open();
        double deadline=EditorApplication.timeSinceStartup+75,start=-1;
        string[] rates={"120","240","480"};
        int current=0;
        bool running=false;
        EditorApplication.update+=()=>
        {
            if(EditorApplication.timeSinceStartup>deadline){EditorApplication.Exit(2);return;}
            if(!EditorApplication.isPlaying)return;
            if(start<0)start=EditorApplication.timeSinceStartup;
            if(EditorApplication.timeSinceStartup-start<1)return;
            var stress=UnityEngine.Object.FindAnyObjectByType<InteractionStress>();
            if(!stress)return;
            if(!running){stress.StartAnkleStress(rates[current]);running=true;return;}
            if(stress.Evidence==null)return;
            Write(Environment.GetEnvironmentVariable("H5_FOLLOWUP_OUTPUT"),"ankle-"+rates[current]+".json",stress.Evidence);
            running=false;
            if(++current==rates.Length)EditorApplication.Exit(0);
        };
        EditorApplication.EnterPlaymode();
    }

    public static void EditorRun()
    {
        Open();
        double deadline=EditorApplication.timeSinceStartup+160,start=-1;
        int stage=0;
        EditorApplication.update+=()=>
        {
            if(EditorApplication.timeSinceStartup>deadline){EditorApplication.Exit(2);return;}
            if(!EditorApplication.isPlaying)return;
            if(start<0)start=EditorApplication.timeSinceStartup;
            if(EditorApplication.timeSinceStartup-start<1)return;
            var lab=UnityEngine.Object.FindAnyObjectByType<FollowupLab>();
            if(!lab)return;
            try
            {
                if(stage==0){lab.MeasureLiveHip("original");stage++;return;}
                if(stage==1&&lab.LiveA!=null){lab.MeasureLiveHip("historical");stage++;return;}
                if(stage==2&&lab.LiveHistorical!=null){lab.MeasureLiveHip("experimental");stage++;return;}
                if(stage!=3||lab.LiveB==null)return;
                string destination=Environment.GetEnvironmentVariable("H5_FOLLOWUP_OUTPUT");
                lab.RunFollowup();
                Write(destination,"fixtures.json",lab.Evidence);
                Write(destination,"live-A.json",lab.LiveA);
                Write(destination,"live-B.json",lab.LiveB);
                Write(destination,"live-PR14-B.json",lab.LiveHistorical);
                EditorApplication.Exit(0);
            }
            catch(Exception ex){Debug.LogException(ex);EditorApplication.Exit(3);}
        };
        EditorApplication.EnterPlaymode();
    }

    static void Write(string folder,string name,string text)
    {
        using(var writer=new StreamWriter(new FileStream(Path.Combine(folder,name),FileMode.CreateNew)))writer.Write(text);
    }

    public static void Web()
    {
        Open();
        const string settings="ProjectSettings/ProjectSettings.asset";
        byte[] original=File.ReadAllBytes(settings);
        try
        {
            PlayerSettings.WebGL.template="PROJECT:Human005Followup";
            PlayerSettings.WebGL.compressionFormat=WebGLCompressionFormat.Disabled;
            var result=BuildPipeline.BuildPlayer(new BuildPlayerOptions{
                scenes=new[]{ScenePath},target=BuildTarget.WebGL,locationPathName="Builds/HUMAN005Followup"
            });
            Debug.Log("HUMAN-005 FOLLOWUP WEB "+result.summary.result);
            if(result.summary.result!=BuildResult.Succeeded)throw new InvalidOperationException("Follow-up WebGL build failed.");
        }
        finally{File.WriteAllBytes(settings,original);}
    }
}
