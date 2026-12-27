using UnityEngine;
using UnityEngine.Rendering;

[RequireComponent(typeof(Camera))]
public sealed class Atmosphere : MonoBehaviour {
    public int weather=1;
    public bool economy;
    public float Rain {get;private set;}=1;
    public float Snow {get;private set;}
    Camera eye,mirror;
    Light sun;
    Material sky,finish;
    RenderTexture wet;
    ReflectionProbe probe;
    float nextProbe, nextSky;
    Vector3 capturePos;
    static readonly Color dawn=Valley.Hex("b6c3ca"), drizzle=Valley.Hex("8b9ba8"), flurry=Valley.Hex("cfdae2");
    void Awake() {
        eye=GetComponent<Camera>();
        eye.allowHDR=true;
        eye.nearClipPlane=.085f;
        eye.farClipPlane=3400;
        eye.clearFlags=CameraClearFlags.Skybox;
        eye.renderingPath=RenderingPath.Forward;
        RenderSettings.fog=true;
        RenderSettings.fogMode=FogMode.Exponential;
        RenderSettings.ambientMode=AmbientMode.Trilight;
        RenderSettings.reflectionIntensity=.9f;
        RenderSettings.ambientGroundColor=Valley.Hex("464039");
        RenderSettings.ambientEquatorColor=Valley.Hex("828f98");
        sky=new Material(Resources.Load<Shader>("Shaders/Sky"));
        sky.SetTexture("_Dawn",Resources.Load<Texture>("Textures/Dawn"));
        sky.SetTexture("_Cloud",Resources.Load<Texture>("Textures/Overcast"));
        var clouds=Resources.Load<Texture>("Textures/Clouds");
        sky.SetTexture("_Clear",clouds);
        Shader.SetGlobalTexture("_SceneSky",clouds);
        RenderSettings.skybox=sky;
        sun=new GameObject("Low sun").AddComponent<Light>();
        sun.transform.SetParent(transform.parent,false);
        sun.type=LightType.Directional;
        sun.transform.rotation=Quaternion.Euler(29,-39,0);
        sun.shadows=LightShadows.Soft;
        sun.shadowBias=.027f;
        sun.shadowNormalBias=.215f;
        sun.shadowStrength=.71f;
        RenderSettings.sun=sun;
        probe=new GameObject("Roadside reflections").AddComponent<ReflectionProbe>();
        probe.transform.SetParent(transform.parent,false);
        probe.mode=ReflectionProbeMode.Realtime;
        probe.resolution=128;
        probe.refreshMode=ReflectionProbeRefreshMode.ViaScripting;
        probe.timeSlicingMode=ReflectionProbeTimeSlicingMode.IndividualFaces;
        probe.cullingMask=~((1<<8)|(1<<9)|(1<<10)|(1<<12));
        probe.farClipPlane=240;
        probe.size=new Vector3(155,85,155);
        probe.hdr=true;
        probe.importance=10;
        mirror=new GameObject("Wet asphalt reflections").AddComponent<Camera>();
        mirror.transform.SetParent(transform.parent,false);
        mirror.enabled=false;
        finish=new Material(Resources.Load<Shader>("Shaders/Lens"));
        Shader.SetGlobalTexture("_WetView",Texture2D.blackTexture);
        Configure(false);
    }
    public void Configure(bool low) {
        economy=low;
        QualitySettings.shadows=low?ShadowQuality.HardOnly:ShadowQuality.All;
        QualitySettings.shadowResolution=low?ShadowResolution.Medium:ShadowResolution.VeryHigh;
        QualitySettings.shadowDistance=low?70:112;
        QualitySettings.antiAliasing=low?0:2;
        QualitySettings.pixelLightCount=low?2:4;
        QualitySettings.realtimeReflectionProbes=!low;
        QualitySettings.anisotropicFiltering=AnisotropicFiltering.Enable;
        QualitySettings.vSyncCount=1;
        eye.allowMSAA=!low;
        eye.depthTextureMode=low?DepthTextureMode.None:DepthTextureMode.Depth;
        finish.SetFloat("_Contact",low?0:1);
        probe.enabled=!low;
        nextProbe=0;
        var layers=new float[32];
        layers[0]=low?480:830;
        layers[9]=low?425:694;
        layers[10]=65;
        eye.layerCullDistances=layers;
    }
    public void Tick(Transform car,float speed) {
        float dt=Time.deltaTime*.46f;
        Rain=Mathf.MoveTowards(Rain,weather==1?1:0,dt);
        Snow=Mathf.MoveTowards(Snow,weather==2?1:0,dt);
        Shader.SetGlobalFloat("_RainAmount",Rain);
        Shader.SetGlobalFloat("_SnowAmount",Snow);
        var skyColor=Color.Lerp(Color.Lerp(dawn,drizzle,Rain),flurry,Snow);
        RenderSettings.fogColor=skyColor;
        Shader.SetGlobalColor("_Haze",QualitySettings.activeColorSpace==ColorSpace.Linear?skyColor.linear:skyColor);
        RenderSettings.fogDensity=.00185f+.0038f*Rain+.0069f*Snow;
        Shader.SetGlobalFloat("_MistDensity",RenderSettings.fogDensity);
        RenderSettings.ambientSkyColor=Color.Lerp(Valley.Hex("ccddea"),skyColor,.72f);
        sun.intensity=1.35f-.80f*Rain-.57f*Snow;
        sun.color=Color.Lerp(Valley.Hex("ffe6c6"),Valley.Hex("eff6ff"),Rain+Snow);
        finish.SetFloat("_Velocity",economy?0:Mathf.SmoothStep(0,1,Mathf.InverseLerp(23,72,speed)));
        if(Time.time>=nextSky) {
            nextSky=Time.time+2.25f;
            DynamicGI.UpdateEnvironment();
        }
        if(!economy && Time.time>=nextProbe && (nextProbe==0 || (car.position-capturePos).sqrMagnitude>160 || Time.time>nextProbe+1)) {
            capturePos=car.position;
            probe.transform.position=capturePos+Vector3.up*1.8f;
            probe.RenderProbe();
            nextProbe=Time.time+.48f;
        }
    }
    // Reflect the camera across the local road plane, then obliquely clip below the asphalt.
    public void Reflect(Vector3 point,Vector3 normal) {
        bool active=!economy && Rain>.012f;
        Shader.SetGlobalFloat("_MirrorWeight",active?1:0);
        if(!active)return;
        if(!wet) {
            wet=new RenderTexture(864,486,24,RenderTextureFormat.DefaultHDR){name="Asphalt",filterMode=FilterMode.Bilinear};
            wet.Create();
            Shader.SetGlobalTexture("_WetView",wet);
        }
        mirror.CopyFrom(eye);
        mirror.enabled=false;
        mirror.targetTexture=wet;
        mirror.allowMSAA=false;
        mirror.cullingMask=~((1<<9)|(1<<10)|(1<<12));
        mirror.farClipPlane=185;
        mirror.aspect=eye.aspect;
        normal.Normalize();
        var h=-Vector3.Dot(point,normal);
        var a=new Vector4(normal.x,normal.y,normal.z,h);
        var m=Matrix4x4.identity;
        for(int i=0;i<3;i++)for(int j=0;j<4;j++)m[i,j]-=2*a[i]*a[j];
        mirror.transform.position=m.MultiplyPoint(eye.transform.position);
        var view=eye.worldToCameraMatrix*m;
        mirror.worldToCameraMatrix=view;
        Vector3 p=view.MultiplyPoint(point+normal*.025f), n=view.MultiplyVector(normal).normalized;
        mirror.projectionMatrix=mirror.CalculateObliqueMatrix(new Vector4(n.x,n.y,n.z,-Vector3.Dot(p,n)));
        Shader.SetGlobalMatrix("_WetMatrix",mirror.projectionMatrix*view);
        bool old=GL.invertCulling;
        Shader.SetGlobalTexture("_WetView",Texture2D.blackTexture);
        try {GL.invertCulling=!old;mirror.Render();}
        finally {GL.invertCulling=old;Shader.SetGlobalTexture("_WetView",wet);}
    }
    void OnRenderImage(RenderTexture src,RenderTexture dst) {
        if(finish && finish.shader.isSupported)Graphics.Blit(src,dst,finish);
        else Graphics.Blit(src,dst);
    }
    void OnDestroy() {
        if(wet){wet.Release();Destroy(wet);}
        Destroy(sky);Destroy(finish);
    }
}
