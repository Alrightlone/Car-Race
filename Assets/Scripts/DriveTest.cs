using System;
using System.Collections;
using System.IO;
using UnityEngine;

// Opt-in, standalone Metal smoke test. Capture the actual player backbuffer including HUD.
public sealed class DriveTest : MonoBehaviour {
    public static bool Active { get; private set; }
    Mistline game;
    string output;
    int errors;
    [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
    static void EnableIfRequested() {
        if(!Application.isEditor && Array.IndexOf(Environment.GetCommandLineArgs(),"-mistline-test")>=0)
            new GameObject("Drive verification").AddComponent<DriveTest>();
    }
    void Awake() {
        Active=true;
        Application.runInBackground=true;
        AudioListener.volume=0;
        Application.logMessageReceived+=OnLog;
        output=Path.Combine(Application.temporaryCachePath,"MistlineTests");
        Directory.CreateDirectory(output);
        Debug.Log("CAPTURE_DIR="+output);
    }
    void OnLog(string msg,string stack,LogType type) {
        if(type==LogType.Exception || type==LogType.Error || type==LogType.Assert)errors++;
    }
    void OnDestroy() { Application.logMessageReceived-=OnLog; }
    IEnumerator Shot(string id,int frames=20) {
        for(int i=0;i<frames;i++)yield return null;
        float begin=Time.realtimeSinceStartup;
        for(int i=0;i<32;i++)yield return null;
        float fps=32f/Mathf.Max(Time.realtimeSinceStartup-begin,.001f);
        if(Application.isBatchMode) {
            Debug.Log($"DRIVE {id} at {game.drive.distance:F1} m (headless)");
            yield break;
        }
        yield return new WaitForEndOfFrame();
        var tex=new Texture2D(Screen.width,Screen.height,TextureFormat.RGB24,false);
        tex.ReadPixels(new Rect(0,0,Screen.width,Screen.height),0,0);
        tex.Apply();
        File.WriteAllBytes(Path.Combine(output,id+".jpg"),tex.EncodeToJPG(95));
        Destroy(tex);
        if(id=="01-Start" && Shader.GetGlobalTexture("_WetView") is RenderTexture surface) {
            var prev=RenderTexture.active;
            RenderTexture.active=surface;
            var screen=new Texture2D(surface.width,surface.height,TextureFormat.RGB24,false);
            screen.ReadPixels(new Rect(0,0,surface.width,surface.height),0,0);screen.Apply();
            File.WriteAllBytes(Path.Combine(output,"Reflection.jpg"),screen.EncodeToJPG(95));
            RenderTexture.active=prev;
            Destroy(screen);
        }
        Debug.Log($"DRIVE {id} at {game.drive.distance:F1} m  speed {game.drive.speed*3.6f:F1} km/h  rain {game.air.Rain:F2}  snow {game.air.Snow:F2}  {fps:F1} FPS");
    }
    IEnumerator Viewpoint(string id,float metres,int camera=3) {
        game.drive.Reset(metres-7);
        game.view=camera;
        game.nextGate=1;
        while(game.nextGate<game.road.gates.Length && game.drive.distance>=game.road.gates[game.nextGate])game.nextGate++;
        yield return Shot(id,47);
    }
    IEnumerator Start() {
        yield return null;
        game=FindAnyObjectByType<Mistline>();
        if(!game || !game.air) { Debug.LogError("Initialisation failed"); Application.Quit(2);yield break; }
        // Verify the same input filter and steering settings used by WASD.
        for(int mode=0;mode<3;mode++) {
            var sample=new Handling{speed=100/3.6f,steeringMode=mode};
            for(int n=0;n<400;n++)sample.Step(.01f,game.road.length,0,0,0,n<18?1:0,false,0,0);
            Debug.Log($"STEERING mode={mode} offset={sample.lateral:F3} heading={sample.heading:F4}");
            if(sample.impact>0 || Mathf.Abs(sample.heading)>.002f || Mathf.Abs(sample.lateral)>.65f)
                Debug.LogError("Keyboard release did not stabilise");
        }
        var car=game.GetComponent<Valley>().Car;
        foreach(var r in car.GetComponentsInChildren<Renderer>())
            Debug.Log("PART "+r.name+" center "+car.InverseTransformPoint(r.bounds.center)+" size "+r.bounds.size);
        yield return Shot("01-Start",36);
        game.autoTour=game.invalid=game.started=true;
        yield return new WaitForSeconds(2);
        yield return Shot("02-Rain");
        if(game.drive.distance<5 || game.drive.speed<1) Debug.LogError("No motion");
        game.view=4;
        yield return Shot("09-Cockpit",35);
        game.view=3;
        game.air.weather=0;
        game.drive.Reset(174);
        yield return new WaitForSeconds(2.3f);
        yield return Shot("03-Tower");
        yield return Viewpoint("10-Sydney",548);
        yield return Viewpoint("04-Campus",865);
        var cockpit=Camera.main.GetComponent<Cockpit>();
        cockpit.TestLook=-1;
        yield return Viewpoint("18-WestlakeGate",873,4);
        cockpit.TestLook=0;
        yield return Viewpoint("11-Pisa",1187);
        yield return Viewpoint("12-London",2007);
        yield return Viewpoint("13-Pagoda",2696);
        yield return Viewpoint("14-Rome",3065);
        yield return Viewpoint("15-Giza",4964);
        yield return Viewpoint("16-CabinTurn",266,4);
        game.drive.Reset(1370);
        game.nextGate=5;
        game.view=0;game.air.weather=2;
        yield return new WaitForSeconds(2.3f);
        yield return Shot("05-Snow");
        yield return Viewpoint("17-CabinSnow",1400,4);
        game.air.weather=1;
        game.drive.Reset(4596);
        game.nextGate=13;
        game.view=3;
        yield return new WaitForSeconds(2.3f);
        yield return Shot("06-Hemudu");
        game.air.Configure(true);
        game.view=1;
        yield return Shot("07-Bonnet");
        game.paused=true;
        yield return Shot("08-Pause",3);
        if(Array.IndexOf(Environment.GetCommandLineArgs(),"-mistline-lap")>=0) {
            game.paused=false;
            game.Restart();
            game.autoTour=game.invalid=game.started=true;
            game.air.Configure(false);
            game.view=3;
            Time.maximumDeltaTime=.5f;Time.timeScale=14;
            int gate=0;
            float limit=Time.realtimeSinceStartup+90;
            while(game.lap==1 && Time.realtimeSinceStartup<limit) {
                if(game.nextGate!=gate) {
                    gate=game.nextGate;
                    Debug.Log($"LAP GATE {gate} at {game.drive.distance:F1} m");
                }
                game.air.weather=game.drive.distance<1000?0:game.drive.distance<3800?2:1;
                yield return null;
            }
            if(game.lap!=2 || gate!=game.road.gates.Length)Debug.LogError("Lap test incomplete");
            else Debug.Log($"LAP COMPLETE {game.last:F2} seconds in simulation");
        }
        Debug.Log("DRIVE FINISHED errors="+errors);
        Application.Quit(errors>0?1:0);
    }
}
