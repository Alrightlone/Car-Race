using System;
using System.IO;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEditor.SceneManagement;
using UnityEngine;

public static class MistlineBuild {
    const string Scene="Assets/Scenes/Mistline.unity";
    [MenuItem("Mistline/Drive")]
    public static void Play() {
        if(EditorApplication.isPlaying || !EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo())return;
        EditorSceneManager.OpenScene(Scene);
        EditorApplication.isPlaying=true;
    }
    [MenuItem("Mistline/Validate assets")]
    public static void Validate() {
        var route=JsonUtility.FromJson<Circuit>(Resources.Load<TextAsset>("Route").text);
        if(route.points.Length<1000 || route.gates.Length!=16 || !Resources.Load<TextAsset>("Valley"))
            throw new InvalidDataException("Incomplete track");
        foreach(var id in new[]{"Oak","Pine","Rock","Grass","Eiffel","Arc","Shops","Westlake","Hemudu","Car","Cockpit","Sydney","Pisa","BigBen","Pagoda","Colosseum","Giza"}) {
            var model=Resources.Load<GameObject>("Art/"+id);
            if(!model || model.GetComponentsInChildren<MeshFilter>().Length==0)
                throw new InvalidDataException("Import failed for "+id);
        }
        foreach(var id in new[]{"Surface","Sky","Lens","Precipitation","CockpitGlass"}) {
            var shader=Resources.Load<Shader>("Shaders/"+id);
            if(!shader || ShaderUtil.ShaderHasError(shader))throw new InvalidDataException("Shader error in "+id);
        }
        Debug.Log("Mistline — 16 gates, all models and shaders found");
    }
    [MenuItem("Mistline/Build macOS")]
    public static void Mac() {
        Validate();
        Directory.CreateDirectory("Builds");
        var result=BuildPipeline.BuildPlayer(new[]{Scene},"Builds/Mistline.app",BuildTarget.StandaloneOSX,BuildOptions.None);
        if(result.summary.result!=BuildResult.Succeeded)throw new Exception("Build failed, check the Unity Console.");
        #if UNITY_EDITOR_OSX
        if(File.Exists("Art/Mistline.icns"))
            File.Copy("Art/Mistline.icns","Builds/Mistline.app/Contents/Resources/PlayerIcon.icns",true);
        // Locally built, ad-hoc signed player for this Mac. No developer identity is used.
        foreach(var args in new[]{"--force --deep --sign - --timestamp=none", "--verify --deep --strict"}) {
            using(var process=System.Diagnostics.Process.Start("/usr/bin/codesign",args+" Builds/Mistline.app")) {
                process.WaitForExit();
                if(process.ExitCode!=0)throw new InvalidOperationException("macOS signing or verification failed");
            }
        }
        #endif
        Debug.Log("Built Builds/Mistline.app");
    }
}
