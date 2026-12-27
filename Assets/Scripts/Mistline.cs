using UnityEngine;

// Runtime assembly keeps an empty editor scene and the standalone build equivalent.
[DefaultExecutionOrder(-80)]
public sealed class Mistline : MonoBehaviour {
    public Circuit road {get;private set;}
    public readonly Handling drive=new Handling();
    public Atmosphere air {get;private set;}
    public bool paused,autoTour,invalid,hide,started;
    public int view,nextGate=1,lap=1;
    public float timer,best,last,banner,flash,shake;
    public string notice;
    Valley valley;
    Camera eye;
    Chase chase;
    Cockpit cockpit;
    int outside;
    public bool DriverView => view==4;
    static readonly string[] steeringLabels={"舒适","标准","运动"};
    public string SteeringLabel => steeringLabels[drive.steeringMode];
    public string Tip {get;private set;}
    public float TipTime {get;private set;}
    DriveAudio sound;
    Precipitation spray;
    bool snap=true;
    readonly Handling pose=new Handling();
    float previousDistance, previousLateral, previousHeading;
    // Smooth the hundred-Hz simulation for the display, including the lap seam.
    void Interpolate() {
        float t=snap?1:Mathf.Clamp01((Time.time-Time.fixedTime)/Time.fixedDeltaTime);
        float length=road.length;
        float diff=Mathf.Repeat(drive.distance-previousDistance+.5f*length,length)-.5f*length;
        if(Mathf.Abs(diff)>1.5f)t=1;
        pose.distance=Mathf.Repeat(drive.distance-diff*(1-t),length);
        pose.lateral=Mathf.Lerp(previousLateral,drive.lateral,t);
        pose.heading=Mathf.Lerp(previousHeading,drive.heading,t);
        pose.speed=drive.speed;pose.pitch=drive.pitch;pose.roll=drive.roll;
        pose.steering=drive.steering;pose.brake=drive.brake;
    }
    float gas,steer;
    bool drift;
    const string Record="Mistline.5827.Best";
    [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
    static void Launch() {
        if(!Object.FindAnyObjectByType<Mistline>())new GameObject("Mistline").AddComponent<Mistline>();
    }
    void Awake() {
        best=PlayerPrefs.GetFloat(Record,0);
        drive.steeringMode=Mathf.Clamp(PlayerPrefs.GetInt("Mistline.Steering",0),0,2);
        Application.targetFrameRate=60;
        Time.fixedDeltaTime=.01f;
        Time.maximumDeltaTime=.12f;
        road=JsonUtility.FromJson<Circuit>(Resources.Load<TextAsset>("Route").text);
        valley=gameObject.AddComponent<Valley>();
        valley.Create(road);
        sound=valley.Car.gameObject.AddComponent<DriveAudio>();
        eye=Camera.main;
        if(!eye) {
            eye=new GameObject("Chase camera").AddComponent<Camera>();
            eye.tag="MainCamera";
        }
        eye.transform.SetParent(transform,false);
        if(!eye.GetComponent<AudioListener>())eye.gameObject.AddComponent<AudioListener>();
        foreach(var lamp in Object.FindObjectsByType<Light>()) {
            if(lamp.type==LightType.Directional)lamp.enabled=false;
        }
        chase=eye.gameObject.AddComponent<Chase>();
        air=eye.gameObject.AddComponent<Atmosphere>();
        spray=eye.gameObject.AddComponent<Precipitation>();
        cockpit=eye.gameObject.AddComponent<Cockpit>();
        gameObject.AddComponent<Dashboard>();
        Restart();
    }
    internal void Restart() {
        drive.Reset(0);drive.travelled=0;
        nextGate=1;timer=0;lap=1;invalid=autoTour=started=false;
        last=banner=flash=shake=0;
        snap=true;outside=view=0;gas=steer=0;TipTime=0;
    }
    void Tell(string info) { Tip=info;TipTime=2; }
    internal void CameraView(int mode) {
        if(view!=4)outside=view;
        view=mode;
        snap=true;
        Tell(new[]{"跟车视角","引擎盖视角","远景视角","观景视角","驾驶舱  ·  J / L 左右看"}[view]);
    }
    internal void NextRegion() {
        int next=(road.RegionAt(drive.distance)+1)%road.sections.Length;
        drive.Reset(road.sections[next].at);
        invalid=true;snap=true;nextGate=1;
        while(nextGate<road.gates.Length && drive.distance>=road.gates[nextGate])nextGate++;
        Tell(road.sections[next].label);
    }
    void Say(string text) {notice=text;banner=2.4f;}
    void SetPaused(bool value) {
        paused=value;
        Time.timeScale=paused?0:1;
        AudioListener.pause=paused;
        if(!paused)snap=true;
    }
    static bool Press(KeyCode code) => Input.GetKeyDown(code);
    static float Axis(KeyCode a,KeyCode b,KeyCode c,KeyCode d) =>
        (Input.GetKey(a)||Input.GetKey(b)?1:0)-(Input.GetKey(c)||Input.GetKey(d)?1:0);
    void Update() {
        if(DriveTest.Active)return;
        if(Press(KeyCode.Escape) || Press(KeyCode.P))SetPaused(!paused);
        if(Press(KeyCode.Return)){SetPaused(false);Restart();return;}
        if(paused)return;
        if(Press(KeyCode.H))hide=!hide;
        TipTime-=Time.deltaTime;
        if(Press(KeyCode.F)) CameraView(DriverView?outside:4);
        if(Press(KeyCode.C)) CameraView(view==0?4:view==4?1:view==3?0:view+1);
        if(Press(KeyCode.G)) {
            drive.steeringMode=(drive.steeringMode+1)%3;
            PlayerPrefs.SetInt("Mistline.Steering",drive.steeringMode);
            PlayerPrefs.Save();
            Tell("转向  ·  "+SteeringLabel);
        }
        if(Press(KeyCode.Q)) {
            air.Configure(!air.economy);
            Say(air.economy?"PERFORMANCE":"HIGH DETAIL");
        }
        if(Press(KeyCode.T))air.weather=(air.weather+1)%3;
        if(Press(KeyCode.Alpha1))air.weather=0;
        if(Press(KeyCode.Alpha2))air.weather=1;
        if(Press(KeyCode.Alpha3))air.weather=2;
        if(Press(KeyCode.R)) {
            drive.Reset(drive.distance);
            snap=true;invalid|=started;Say("BACK ON TRACK");
        }
        if(Press(KeyCode.Tab)) {
            autoTour=!autoTour;
            if(!DriverView)view=autoTour?3:0;
            snap=true;
            if(autoTour)invalid=true;
            Say(autoTour?"SCENIC DRIVE":"MANUAL CONTROL");
        }
        if(Press(KeyCode.N))NextRegion();
        gas=Axis(KeyCode.W,KeyCode.UpArrow,KeyCode.S,KeyCode.DownArrow);
        steer=Axis(KeyCode.D,KeyCode.RightArrow,KeyCode.A,KeyCode.LeftArrow);
        drift=Input.GetKey(KeyCode.Space);
        if(autoTour && (gas!=0 || steer!=0 || drift)) {
            autoTour=false;if(view==3)view=0;snap=true;Tell("手动驾驶");
        }
        if(gas!=0 || autoTour)started=true;
        banner-=Time.deltaTime;
        flash=Mathf.Max(0,flash-Time.deltaTime*1.6f);
        shake=Mathf.Max(0,shake-Time.deltaTime*3.7f);
    }
    void Guide(out float throttle,out float turn) {
        float s=drive.distance,v=Mathf.Max(0,drive.speed);
        float grip=1-.24f*air.Rain-.45f*air.Snow;
        float target=32*32;
        for(int d=0;d<=184;d+=4) {
            float safe=8.7f*grip/Mathf.Max(.0001f,Mathf.Abs(road.Curve(s+d)));
            target=Mathf.Min(target,safe+16*grip*Mathf.Max(0,d-6));
        }
        throttle=v>Mathf.Sqrt(target)+.5f?-1:v<Mathf.Sqrt(target)-.5f?1:0;
        float look=Mathf.Max(6,v*.54f),bend=road.Curve(s+.11f*v);
        float heading=.0057f*bend*v*v/grip;
        float aim=bend+2*(heading-drive.heading)/look-2*drive.lateral/(look*look);
        turn=Mathf.Clamp(aim*Mathf.Max(v*v/(12.8f*grip),1/.263f),-1,1);
    }
    void FixedUpdate() {
        if(paused || !started)return;
        previousDistance=drive.distance;previousLateral=drive.lateral;previousHeading=drive.heading;
        float s=drive.distance,accel=gas,turn=steer;
        if(autoTour)Guide(out accel,out turn);
        drive.Step(Time.fixedDeltaTime,road.length,road.Curve(s),road.Forward(s).y,accel,turn,drift,air.Rain,air.Snow,!autoTour);
        if(drive.impact>0) {
            sound.Impact(drive.impact);
            shake=Mathf.Max(shake,drive.impact);
            drive.impact=0;
        }
        timer+=Time.fixedDeltaTime;
        if(drive.speed>0 && nextGate<road.gates.Length && s<road.gates[nextGate] && drive.distance>=road.gates[nextGate]) {
            nextGate++;flash=1;
        }
        if(s>road.length-3 && drive.distance<3 && drive.speed>0 && nextGate==road.gates.Length) {
            last=timer;
            if(!invalid && (best<=0 || timer<best)) {
                best=timer;
                PlayerPrefs.SetFloat(Record,best);PlayerPrefs.Save();
                Say("PERSONAL BEST    "+Dashboard.Stamp(last));
            } else Say((invalid?"TOUR    ":"LAP    ")+Dashboard.Stamp(last));
            lap++;nextGate=1;timer=0;invalid=autoTour;
        }
    }
    void LateUpdate() {
        float kmh=Mathf.Abs(drive.speed)*3.6f;
        if(!paused) {
            Interpolate();
            valley.Pose(road,pose,air.Rain+air.Snow);
            bool rear=Input.GetKey(KeyCode.B);
            chase.Tick(valley.Car,road,pose,view,rear,shake,snap);
            cockpit.Tick(valley.Car,drive,DriverView&&!rear);
            snap=false;
            air.Tick(valley.Car,Mathf.Abs(drive.speed));
            spray.Tick(valley.Car,kmh,air.Rain,air.Snow,drive.skid);
            sound.SetState(kmh,drive.rpm,drive.brake>0?0:drive.throttle,drive.skid,air.Rain,air.Snow);
        }
        valley.DrawTrees(eye.transform.position,air.economy,air.Rain,air.Snow);
        if(!paused)air.Reflect(road.Point(pose.distance),valley.Car.up);
    }
    void OnDestroy() {Time.timeScale=1;AudioListener.pause=false;}
}
