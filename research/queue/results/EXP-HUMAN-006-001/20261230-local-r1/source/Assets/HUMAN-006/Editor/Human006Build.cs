using System;
using System.IO;
using System.Linq;
using Human005;
using Human006;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEditor.SceneManagement;
using UnityEngine;

public static class Human006Build
{
    const string ScenePath="Assets/HUMAN-006/Scenes/Human006ActiveLab.unity";
    const string Foundation="Assets/HUMAN-005-Final/PassiveStability.unity";

    [MenuItem("Ragdolls.lol/HUMAN-006/Open isolated lab")]
    public static void AuthorScene()=>PrepareScene(-1);

    static void PrepareScene(int solver)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(ScenePath));
        if(!File.Exists(ScenePath))
        {
            var source=EditorSceneManager.OpenScene(Foundation);
            if(!EditorSceneManager.SaveScene(source,ScenePath,true))throw new IOException(ScenePath);
        }
        var scene=EditorSceneManager.OpenScene(ScenePath);
        var lab=UnityEngine.Object.FindAnyObjectByType<FollowupLab>();
        GameObjectUtility.RemoveMonoBehavioursWithMissingScript(lab.gameObject);
        var oldStress=lab.GetComponent<InteractionStress>();
        if(oldStress)UnityEngine.Object.DestroyImmediate(oldStress);
        var bootstrap=lab.GetComponent<Human006Bootstrap>();
        if(!bootstrap)bootstrap=lab.gameObject.AddComponent<Human006Bootstrap>();
        bootstrap.sandbox=lab.sandbox;
        bootstrap.stability=lab.GetComponent<PassiveStability>();
        bootstrap.probe=lab.GetComponent<ThrowDriver>();
        bootstrap.passiveReference=AssetDatabase.LoadAssetAtPath<TextAsset>("Assets/HUMAN-006/Reference/PR17-passive-reference.json");
        bootstrap.buildSolver=solver;
        bootstrap.interactiveControl=solver==0&&Environment.GetEnvironmentVariable("H6_INTERACTIVE")=="1";
        if(!EditorSceneManager.SaveScene(scene))throw new IOException(ScenePath);
    }

    static int CurrentSolver()
    {
        var physics=AssetDatabase.LoadAllAssetsAtPath("ProjectSettings/DynamicsManager.asset").Single();
        var solver=new SerializedObject(physics).FindProperty("m_SolverType");
        if(solver==null)throw new InvalidOperationException("Unity does not expose m_SolverType in PhysicsManager.");
        return solver.propertyType==SerializedPropertyType.Enum?solver.enumValueIndex:solver.intValue;
    }

    public static void EditorBatch()
    {
        PrepareScene(-1);
        EditorApplication.EnterPlaymode();
    }

    [InitializeOnLoadMethod]
    static void TrackEditorRun()
    {
        var output=Environment.GetEnvironmentVariable("H6_RUN_DIR");
        if(string.IsNullOrEmpty(output)||Environment.GetEnvironmentVariable("H6_EDITOR_TEST")!="1")return;
        double timeout=EditorApplication.timeSinceStartup+100;
        EditorApplication.update+=()=> {
            if(EditorApplication.isPlaying&&File.Exists(Path.Combine(output,"H6-001-editor.json")))
            {
                var body=UnityEngine.Object.FindAnyObjectByType<Human006Bootstrap>();
                bool negative=Environment.GetEnvironmentVariable("H6_EXPECT_TGS")=="1";
                bool extraGate=Environment.GetEnvironmentVariable("H6_STAGE")!="Passive";
                string gate=Path.Combine(output,"gate.json");
                if(body!=null&&(!extraGate||!body.Verified||File.Exists(gate)))
                    EditorApplication.Exit(body.Verified!=negative&&(!extraGate||File.ReadAllText(gate)=="passed")?0:1);
            }
            if(EditorApplication.timeSinceStartup>timeout)EditorApplication.Exit(2);
        };
    }

    public static void Web()
    {
        var configured=CurrentSolver();
        if(configured!=0)throw new InvalidOperationException("HUMAN-006 requires PGS m_SolverType=0 before launching Unity.");
        PrepareScene(configured);
        PlayerSettings.WebGL.template="PROJECT:Human006";
        PlayerSettings.WebGL.compressionFormat=WebGLCompressionFormat.Disabled;
        string output=Environment.GetEnvironmentVariable("H6_BUILD_DIR")??"Builds/HUMAN006Passive";
        bool interactive=Environment.GetEnvironmentVariable("H6_INTERACTIVE")=="1";
        var result=BuildPipeline.BuildPlayer(new BuildPlayerOptions {
            scenes=new[]{ScenePath}, target=BuildTarget.WebGL, locationPathName=output,
            extraScriptingDefines=interactive?new[]{"HUMAN005_FINAL","HUMAN005_THROW_PROBE","HUMAN006_INTERACTIVE"}:
                new[]{"HUMAN005_FINAL","HUMAN005_THROW_PROBE"}
        });
        Debug.Log("HUMAN-006 WEB "+result.summary.result+" PhysicsManager="+configured);
        if(result.summary.result!=BuildResult.Succeeded)throw new InvalidOperationException("HUMAN-006 WebGL build failed.");
    }
}
