using System.IO;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEditor.SceneManagement;
using UnityEngine;
public static class Human002DWebBuild
{
    public static void Build(){string settings=File.ReadAllText("ProjectSettings/ProjectSettings.asset");try{
        var scene=EditorSceneManager.NewScene(NewSceneSetup.EmptyScene,NewSceneMode.Single);
        var runner=new GameObject("HUMAN002D Phase 5").AddComponent<Human002DBalance>();runner.experimentalPhase=5;runner.outputId="webgl-phase5";
        var camera=new GameObject("Camera").AddComponent<Camera>();camera.tag="MainCamera";camera.transform.position=new Vector3(2.8f,2,-4);camera.transform.LookAt(Vector3.up);
        new GameObject("Light").AddComponent<Light>().type=LightType.Directional;
        EditorSceneManager.SaveScene(scene,"Assets/HUMAN-002D/HUMAN002D_Phase5.unity");
        PlayerSettings.WebGL.template="APPLICATION:Default";PlayerSettings.WebGL.compressionFormat=WebGLCompressionFormat.Disabled;PlayerSettings.defaultWebScreenWidth=1000;PlayerSettings.defaultWebScreenHeight=700;
        var report=BuildPipeline.BuildPlayer(new BuildPlayerOptions{scenes=new[]{"Assets/HUMAN-002D/HUMAN002D_Phase5.unity"},locationPathName="Builds/HUMAN002D",target=BuildTarget.WebGL});
        Debug.Log("HUMAN002D_BUILD "+report.summary.result);if(report.summary.result!=BuildResult.Succeeded)throw new System.Exception("HUMAN002D build failed");
    }finally{File.WriteAllText("ProjectSettings/ProjectSettings.asset",settings);}}
}
