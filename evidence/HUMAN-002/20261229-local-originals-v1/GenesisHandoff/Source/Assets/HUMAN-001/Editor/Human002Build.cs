using System.IO;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEditor.SceneManagement;
using UnityEngine;
public static class Human002Build
{
    static double started;
    public static void Scene(){var scene=EditorSceneManager.NewScene(NewSceneSetup.EmptyScene,NewSceneMode.Single);new GameObject("HUMAN002").AddComponent<Human002Balance>();var c=new GameObject("Camera").AddComponent<Camera>();c.tag="MainCamera";c.transform.position=new Vector3(2.8f,2,-4);c.transform.LookAt(Vector3.up);new GameObject("Light").AddComponent<Light>().type=LightType.Directional;EditorSceneManager.SaveScene(scene,"Assets/HUMAN-001/Scenes/HUMAN002_BalanceLab.unity");}
    public static void Run(){Scene();started=EditorApplication.timeSinceStartup;EditorApplication.update+=Poll;EditorApplication.EnterPlaymode();}
    static void Poll(){var d=Object.FindAnyObjectByType<Human002Balance>();if(EditorApplication.isPlaying&&d!=null&&!string.IsNullOrEmpty(d.lastJson)){File.WriteAllText("Tools/HUMAN-001/Reports/human002-editor.json",d.lastJson);EditorApplication.Exit(0);}if(EditorApplication.timeSinceStartup-started>240)EditorApplication.Exit(2);}
    public static void Build(){string saved=File.ReadAllText("ProjectSettings/ProjectSettings.asset");try{Scene();PlayerSettings.WebGL.template="APPLICATION:Default";PlayerSettings.WebGL.compressionFormat=WebGLCompressionFormat.Disabled;PlayerSettings.defaultWebScreenWidth=1000;PlayerSettings.defaultWebScreenHeight=700;var r=BuildPipeline.BuildPlayer(new BuildPlayerOptions{scenes=new[]{"Assets/HUMAN-001/Scenes/HUMAN002_BalanceLab.unity"},locationPathName="Builds/HUMAN002",target=BuildTarget.WebGL});Debug.Log("HUMAN002_BUILD "+r.summary.result);}finally{File.WriteAllText("ProjectSettings/ProjectSettings.asset",saved);}}
}
