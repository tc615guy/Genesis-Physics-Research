using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using System.IO;
public static class Human002CExecute
{
    static double started;
    public static void Run(){EditorSceneManager.NewScene(NewSceneSetup.EmptyScene,NewSceneMode.Single);new GameObject("HUMAN002C observational executor").AddComponent<Human002Balance>();started=EditorApplication.timeSinceStartup;EditorApplication.update+=Poll;EditorApplication.EnterPlaymode();}
    static void Poll(){if(File.Exists(Path.Combine(Human002COutput.Directory,"controller-summary.json"))){EditorApplication.Exit(0);return;}if(EditorApplication.timeSinceStartup-started>180)EditorApplication.Exit(2);}
}
