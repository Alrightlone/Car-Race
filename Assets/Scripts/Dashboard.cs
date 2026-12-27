using UnityEngine;

public sealed class Dashboard : MonoBehaviour {
    Mistline race;
    GUIStyle text;
    Font ui, numbers;
    Texture2D map;
    static readonly Color ice=new Color(.44f,1,.88f), chalk=Color.white,
        shadow=new Color(.012f,.023f,.037f,.78f), light=new Color(.84f,.89f,.93f),
        flame=new Color(1,.44f,.2f);
    static readonly string[] names={"晨曦","烟雨","雾雪"};

    public static string Stamp(float seconds) {
        int cs=(int)(seconds*100);
        return (cs/6000).ToString("00")+":"+((cs/100)%60).ToString("00")+"."+ (cs%100).ToString("00");
    }
    Vector2 Plot(Vector3 v) => new Vector2((v.x+90)*.127f,(1050-v.z)*.127f);
    void Start() {
        race=GetComponent<Mistline>();
        ui=Font.CreateDynamicFontFromOSFont(new[]{"PingFang SC","Hiragino Sans GB","Microsoft YaHei","SimHei","Noto Sans CJK SC","Arial"},23);
        numbers=Font.CreateDynamicFontFromOSFont(new[]{"Avenir Next","Arial","Helvetica"},38);
        map=new Texture2D(384,360,TextureFormat.RGBA32,false);
        var pixels=new Color32[384*360];
        for(float s=0;s<race.road.length;s+=1.8f) {
            Vector2 p=Plot(race.road.Point(s))*2;
            int x=Mathf.RoundToInt(p.x),y=359-Mathf.RoundToInt(p.y);
            for(int a=-5;a<=5;a++)for(int b=-5;b<=5;b++) {
                int at=(x+a)+(y+b)*384;
                if(at<0 || at>=pixels.Length || a*a+b*b>22)continue;
                if(a*a+b*b<=7) pixels[at]=new Color32(238,246,248,232);
                else if(pixels[at].r<50)pixels[at]=new Color32(4,15,22,155);
            }
        }
        map.SetPixels32(pixels);map.Apply(false,true);
    }
    void Box(float x,float y,float w,float h,Color color) {
        GUI.color=color;
        GUI.DrawTexture(new Rect(x,y,w,h),Texture2D.whiteTexture);
    }
    void Label(float x,float y,float w,float h,string content,int size,Color color,bool numeric=false,TextAnchor anchor=TextAnchor.MiddleLeft,bool bold=false) {
        text.fontSize=size;
        text.font=numeric?numbers:ui;
        text.alignment=anchor;
        text.fontStyle=bold?FontStyle.Bold:FontStyle.Normal;
        GUI.color=Color.white;
        text.normal.textColor=new Color(0,0,0,.43f);
        GUI.Label(new Rect(x+1,y+1,w,h),content,text);
        text.normal.textColor=color;
        GUI.Label(new Rect(x,y,w,h),content,text);
    }
    void Info(float w,float h) {
        var driver=race.drive;
        var road=race.road;
        int region=road.RegionAt(driver.distance);
        float kmh=Mathf.Abs(driver.speed)*3.6f;
        const TextAnchor end=TextAnchor.MiddleRight, center=TextAnchor.MiddleCenter;
        Box(31,30,250,63,shadow);Box(31,30,4,63,ice);
        Label(47,33,215,21,"M I S T L I N E    /    "+(region+1).ToString("00"),12,ice,true);
        Label(47,53,158,33,road.sections[region].label,19,chalk,false,TextAnchor.MiddleLeft,true);
        Label(208,54,58,31,names[race.air.weather],16,light,false,end);
        if(race.TipTime>0) {
            Box(31,97,250,33,shadow);
            Label(47,97,222,33,race.Tip,16,ice);
        }
        if(!race.DriverView) {
        Box(w-276,30,245,63,shadow);
        Label(w-264,34,91,26,"LAP   "+race.lap.ToString("00"),16,ice,true);
        Label(w-202,31,157,32,Stamp(race.timer),24,chalk,true,end,true);
        string record=race.best>0?Stamp(race.best):"--:--.--";
        Label(w-264,62,105,25,race.invalid?"巡游 · 不计成绩":"BEST",13,light);
        Label(w-186,62,141,25,record,16,light,true,end);
        Box(w-276,92,245,3,new Color(.04f,.06f,.11f,.54f));
        Box(w-276,92,245*driver.distance/road.length,3,Color.Lerp(ice,chalk,race.flash));
        Box(w-276,95,245,30,shadow);
        Label(w-271,95,226,30,"CP  "+race.nextGate.ToString("00")+" / "+road.gates.Length+"     "+(driver.distance*.001f).ToString("0.00")+"  /  "+(road.length*.001f).ToString("0.00")+" KM",14,chalk,true,end,true);
        }
        GUI.color=Color.white;
        GUI.DrawTexture(new Rect(29,h-218,192,180),map);
        float gate=race.nextGate<road.gates.Length?road.gates[race.nextGate]:0;
        Vector2 target=Plot(road.Point(gate))+new Vector2(29,h-218);
        Box(target.x-4,target.y-4,8,8,flame);
        Vector2 at=Plot(road.Point(driver.distance))+new Vector2(29,h-218);
        var v=road.Forward(driver.distance);
        Matrix4x4 saved=GUI.matrix;
        GUIUtility.RotateAroundPivot(Mathf.Atan2(v.x,v.z)*Mathf.Rad2Deg,at);
        Box(at.x-5,at.y-7,10,16,shadow);
        Box(at.x-3,at.y-6,6,12,ice);
        Box(at.x-3,at.y-6,6,3,chalk);
        GUI.matrix=saved;
        if(!race.DriverView) {
        Box(w-271,h-130,240,95,shadow);
        Label(w-264,h-130,125,80,Mathf.RoundToInt(kmh).ToString("000"),55,chalk,true,end,true);
        Label(w-130,h-87,62,28,"KM/H",14,light,true);
        Box(w-88,h-111,41,41,ice);
        Label(w-88,h-112,41,40,driver.speed<-.1?"R":driver.gear.ToString(),25,shadow,true,center,true);
        for(int j=0;j<27;j++)Box(w-256+7.8f*j,h-55,6.2f,6,driver.rpm>(j+1)*300?(j>22?flame:ice):new Color(.41f,.5f,.58f,.46f));
        }
        float danger=0,which=0,meters=0;
        float grip=1-.24f*race.air.Rain-.45f*race.air.Snow;
        for(int j=9;j<Mathf.Max(64,driver.speed*3.5f);j+=4) {
            float curve=road.Curve(driver.distance+j);
            if(Mathf.Abs(curve)>danger){danger=Mathf.Abs(curve);which=curve;meters=j;}
        }
        if(!race.autoTour && danger>.009f && driver.speed>6) {
            float safe=Mathf.Sqrt(9.6f*grip/danger)*3.6f;
            Color alert=kmh>safe+12?flame:ice;
            Box(w*.5f-97,30,194,38,shadow);
            Label(w*.5f-95,30,190,38,(which>0?"右弯":"左弯")+"    "+meters+" m    "+Mathf.RoundToInt(safe)+" km/h",15,alert,false,center,true);
        }
        if(!race.started && !race.DriverView) {
            Box(w*.5f-228,h-109,456,75,shadow);
            Label(w*.5f-226,h-108,452,41,"W   加速起跑       /       TAB   自动巡游",18,ice,false,center,true);
            Label(w*.5f-226,h-73,452,28,"F  驾驶舱    G  转向    T  天气    C  镜头    ESC  按键",14,light,false,center);
        } else if(race.autoTour && !race.DriverView) {
            Label(w*.5f-180,h-69,360,30,"自动巡游      /      TAB  接管驾驶",16,chalk,false,center,true);
        }
        if(race.banner>0)Label(w*.5f-300,85,600,48,race.notice,27,chalk,true,center,true);
    }
    void OnGUI() {
        if(Event.current.type!=EventType.Repaint || !race || (race.hide && !race.paused))return;
        if(text==null)text=new GUIStyle(GUI.skin.label){padding=new RectOffset(),wordWrap=false};
        var m=GUI.matrix;
        float scale=Mathf.Min(Screen.width/1280f,Screen.height/720f);
        if(scale<=0)return;
        float w=Screen.width/scale,h=Screen.height/scale;
        GUI.matrix=Matrix4x4.Scale(new Vector3(scale,scale,1));
        if(!race.paused)Info(w,h);
        else {
            Box(0,0,w,h,shadow);
            float x=w/2-260,y=h/2-298;
            Label(x,y,520,50,"M I S T L I N E    /    暂停",28,ice,false,TextAnchor.MiddleLeft,true);
            string[] keys={"W A S D   /   ARROWS","SPACE   /   R","1   /   2   /   3","F   /   C   /   B","J   /   L","G","TAB   /   N","H   /   Q","ENTER","ESC   /   P"};
            string[] help={"加速、转向、制动和倒车","手刹漂移   /   回到路中","晨曦   /   烟雨   /   雾雪","驾驶舱   /   五种镜头   /   按住回看","驾驶舱内按住向左或向右看","切换转向灵敏度  ·  "+race.SteeringLabel,"自动巡游   /   跳至下一路段","隐藏仪表   /   切换画质","重新开始计时挑战","继续驾驶"};
            for(int i=0;i<keys.Length;i++) {
                float row=y+71+45*i;
                Box(x,row,520,1,new Color(1,1,1,.17f));
                Label(x,row,245,42,keys[i],17,chalk,true);
                Label(x+240,row,280,42,help[i],17,light);
            }
            Label(x,y+534,530,26,"跳转、巡游或行驶中复位后，本圈不计入最快成绩。",14,ice);
        }
        GUI.matrix=m;GUI.color=Color.white;
    }
    void OnDestroy() {Destroy(map);Destroy(ui);Destroy(numbers);}
}
