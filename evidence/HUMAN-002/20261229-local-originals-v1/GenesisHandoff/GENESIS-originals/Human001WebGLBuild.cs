// GENESIS BRAIN OMEGA — PROJECT HUMAN-001 (Phase 3)
// File: Human001WebGLBuild.cs
// Place at: Assets/HUMAN-001/Editor/Human001WebGLBuild.cs
// Purpose: One-click & CLI WebGL build entrypoint for Human001WebGLBenchmark.cs.
//          Creates an isolated benchmark scene without modifying existing project scenes.
//
// CLI Usage:
//   Unity -batchmode -quit -nographics -projectPath <PROJECT> -buildTarget WebGL \
//         -executeMethod Human001WebGLBuild.BuildFromCLI -logFile human001_webgl_build.log

#if UNITY_EDITOR
using System;
using System.IO;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;

public static class Human001WebGLBuild
{
    private const string ScenePath = "Assets/HUMAN-001/Scenes/HUMAN001_BenchmarkScene.unity";
    private const string OutputDir = "Builds/HUMAN001_WebGL";

    [MenuItem("HUMAN-001/Build WebGL Benchmark")]
    public static void BuildFromMenu()
    {
        BuildInternal(false);
    }

    public static void BuildFromCLI()
    {
        BuildInternal(true);
    }

    private static void BuildInternal(bool isBatch)
    {
        EnsureBenchmarkScene();

        // Safe single-threaded baseline for first WebGL runtime verification
        PlayerSettings.WebGL.compressionFormat = WebGLCompressionFormat.Disabled;
        PlayerSettings.WebGL.exceptionSupport = WebGLExceptionSupport.ExplicitlyThrownExceptionsOnly;
        PlayerSettings.WebGL.dataCaching = false;
#if UNITY_6000_0_OR_NEWER
        PlayerSettings.WebGL.threadsSupport = false;
#endif
        PlayerSettings.SetManagedStrippingLevel(BuildTargetGroup.WebGL, ManagedStrippingLevel.Minimal);

        Directory.CreateDirectory(OutputDir);

        var options = new BuildPlayerOptions
        {
            scenes = new[] { ScenePath },
            locationPathName = OutputDir,
            target = BuildTarget.WebGL,
            options = BuildOptions.None
        };

        BuildReport report = BuildPipeline.BuildPlayer(options);
        BuildSummary summary = report.summary;

        string msg = $"[HUMAN-001 WebGL Build] result={summary.result} sizeBytes={summary.totalSize} errors={summary.totalErrors} warnings={summary.totalWarnings} output={Path.GetFullPath(OutputDir)}";
        if (summary.result == BuildResult.Succeeded)
        {
            Debug.Log(msg);
        }
        else
        {
            Debug.LogError(msg);
            if (isBatch) EditorApplication.Exit(1);
        }
    }

    private static void EnsureBenchmarkScene()
    {
        Directory.CreateDirectory(Path.GetDirectoryName(ScenePath) ?? "Assets/HUMAN-001/Scenes");

        Scene scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);

        var camGo = new GameObject("Main Camera");
        var cam = camGo.AddComponent<Camera>();
        cam.tag = "MainCamera";
        cam.clearFlags = CameraClearFlags.SolidColor;
        cam.backgroundColor = new Color(0.11f, 0.13f, 0.17f);
        camGo.transform.position = new Vector3(0f, 1.55f, -4.2f);
        camGo.transform.LookAt(new Vector3(0f, 1.0f, 0f));

        var lightGo = new GameObject("Directional Light");
        var light = lightGo.AddComponent<Light>();
        light.type = LightType.Directional;
        light.intensity = 1.1f;
        lightGo.transform.rotation = Quaternion.Euler(45f, -35f, 0f);

        var runner = new GameObject("BenchmarkRunner");
        var bench = runner.AddComponent<Human001WebGLBenchmark>();
        bench.totalMassKg = 75.0f;
        bench.fixedTimestep = 1f / 120f;
        bench.solverIterations = 12;
        bench.solverVelocityIterations = 4;
        bench.ccdMode = CollisionDetectionMode.ContinuousSpeculative;
        bench.autoRunOnStart = true;
        bench.showOverlay = true;

        EditorSceneManager.SaveScene(scene, ScenePath);
        AssetDatabase.SaveAssets();
        AssetDatabase.Refresh();
    }
}
#endif
