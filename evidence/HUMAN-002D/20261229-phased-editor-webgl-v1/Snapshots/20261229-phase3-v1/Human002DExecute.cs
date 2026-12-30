using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
public static class Human002DExecute
{
    static double start;static Human002DBalance runner;
    public static void Run(){EditorSceneManager.NewScene(NewSceneSetup.EmptyScene,NewSceneMode.Single);runner=new GameObject("HUMAN002D").AddComponent<Human002DBalance>();start=EditorApplication.timeSinceStartup;EditorApplication.update+=Poll;EditorApplication.EnterPlaymode();}
    static void Poll(){if(EditorApplication.isPlaying){var d=Object.FindAnyObjectByType<Human002DBalance>();if(d!=null&&!string.IsNullOrEmpty(d.lastJson)){EditorApplication.Exit(0);return;}}if(EditorApplication.timeSinceStartup-start>220)EditorApplication.Exit(2);}
}
