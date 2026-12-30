using System;
using System.IO;
using Human005;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEditor.SceneManagement;
using UnityEngine;

public static class PassiveStabilityBuild
{
    const string Scene="Assets/HUMAN-005-Final/PassiveStability.unity";
    const string Foundation="Assets/HUMAN-005-ThrowProbe/ThrowProbe.unity";

    public static void Web()=>Build("Builds/HUMAN005Final",null,false);
    public static void AuditContacts()=>Build("Builds/HUMAN005Final-ContactAudit",null,false,true);
    public static void CompareSolvers()
    {
        Build("Builds/HUMAN005Final-PGS",0,true);
        Build("Builds/HUMAN005Final-CCD",null,true);
    }

    static void Build(string output,int? solver,bool spectralSweep,bool auditContacts=false)
    {
        if(!File.Exists(Scene))
        {
            var existing=EditorSceneManager.OpenScene(Foundation);
            if(!EditorSceneManager.SaveScene(existing,Scene,true))throw new IOException(Scene);
        }
        var scene=EditorSceneManager.OpenScene(Scene);
        var lab=UnityEngine.Object.FindAnyObjectByType<FollowupLab>();
        var stability=lab.GetComponent<PassiveStability>();
        if(!stability)stability=lab.gameObject.AddComponent<PassiveStability>();
        stability.lab=lab;
        stability.sandbox=lab.sandbox;
        lab.GetComponent<ThrowDriver>().stability=stability;
        if(!EditorSceneManager.SaveScene(scene))throw new IOException(Scene);

        const string settings="ProjectSettings/ProjectSettings.asset";
        const string dynamics="ProjectSettings/DynamicsManager.asset";
        byte[] previous=File.ReadAllBytes(settings);
        byte[] previousDynamics=File.ReadAllBytes(dynamics);
        int? originalSolver=null;
        try
        {
            if(solver.HasValue)originalSolver=SetSolver(dynamics,solver.Value);
            PlayerSettings.WebGL.template="PROJECT:Human005Final";
            PlayerSettings.WebGL.compressionFormat=WebGLCompressionFormat.Disabled;
            var result=BuildPipeline.BuildPlayer(new BuildPlayerOptions{
                scenes=new[]{Scene},target=BuildTarget.WebGL,locationPathName=output,
                extraScriptingDefines=auditContacts?new[]{"HUMAN005_THROW_PROBE","HUMAN005_FINAL","HUMAN005_CONTACT_AUDIT"}:
                    new[]{"HUMAN005_THROW_PROBE","HUMAN005_FINAL"}
            });
            Debug.Log("HUMAN-005 FINAL WEB "+result.summary.result+" "+output+" solver="+(solver.HasValue?"PGS":"project TGS"));
            if(result.summary.result!=BuildResult.Succeeded)throw new InvalidOperationException("Passive stability WebGL build failed.");
            string config=Path.Combine(output,"stability-rate.js");
            if(!File.Exists(config))File.WriteAllText(config,"window.passiveStabilityConfig={hz:240,variant:'"+(spectralSweep?"D":"F")+"'};\n");
        }
        finally
        {
            File.WriteAllBytes(settings,previous);
            if(solver.HasValue)
            {
                if(originalSolver.HasValue)SetSolver(dynamics,originalSolver.Value);
                File.WriteAllBytes(dynamics,previousDynamics);
            }
        }
    }

    static int SetSolver(string settings,int value)
    {
        var objects=AssetDatabase.LoadAllAssetsAtPath(settings);
        if(objects.Length!=1)throw new InvalidOperationException("Expected the project Physics settings asset.");
        var manager=new SerializedObject(objects[0]);
        var setting=manager.FindProperty("m_SolverType");
        if(setting==null)throw new InvalidOperationException("Physics solver setting was not found.");
        bool enumSetting=setting.propertyType==SerializedPropertyType.Enum;
        int previous=enumSetting?setting.enumValueIndex:setting.intValue;
        if(enumSetting)setting.enumValueIndex=value;
        else setting.intValue=value;
        manager.ApplyModifiedPropertiesWithoutUndo();
        AssetDatabase.SaveAssetIfDirty(objects[0]);
        return previous;
    }
}
