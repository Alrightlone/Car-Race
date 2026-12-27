using UnityEngine;
using UnityEngine.Rendering;
using System.Collections.Generic;

// Driver-only geometry follows the same interpolated transform as the exterior.
// All dimensions and local axes come from Art/Tools/cockpit.py.
[RequireComponent(typeof(Camera))]
public sealed class Cockpit : MonoBehaviour
{
    const int CabinLayer=12;
    const int ExteriorLayer=8;
    Camera eye, rear;
    GameObject cabin;
    Transform wheel;
    Quaternion wheelBase;
    Material display;
    RenderTexture feed;
    Mesh screen;
    int originalMask;
    bool showing;
    float nextImage,glance;
    internal float TestLook;
    readonly Dictionary<string,Material> trims=new Dictionary<string,Material>();
    readonly List<Material> glass=new List<Material>();
    static readonly int Readout=Shader.PropertyToID("_Readout");

    Material Finish(string key)
    {
        if(trims.TryGetValue(key,out Material cached))return cached;
        string code="21242a";
        float metal=0,rough=.48f,emit=.043f;
        switch(key)
        {
            case "Cab_Hide":code="30343e";break;
            case "Cab_Suede":code="191c22";rough=.73f;break;
            case "Cab_Black":code="090b10";rough=.61f;break;
            case "Cab_Piano":code="101720";metal=.35f;rough=.17f;break;
            case "Cab_Titanium":code="868994";metal=.74f;rough=.32f;break;
            case "Cab_Steel":code="ccd3da";metal=.81f;rough=.24f;break;
            case "Cab_Orange":code="ef4515";metal=.32f;rough=.24f;break;
            case "Cab_Stitch":code="fc681f";rough=.51f;emit=.16f;break;
            case "Cab_White":code="b9dfef";emit=1.03f;break;
            case "Cab_Mint":code="2ce2cf";emit=1.24f;break;
            case "Cab_Red":code="ff3414";emit=1.1f;break;
        }
        var m=new Material(Resources.Load<Material>("Shaders/Instanced")){name=key};
        ColorUtility.TryParseHtmlString("#"+code,out Color col);
        m.color=col;
        m.SetColor("_EmissionColor",col*emit);
        m.SetFloat("_Metal",metal);
        m.SetFloat("_Rough",rough);
        m.SetFloat("_Kind",0);
        m.SetInt("_Cull",0);
        trims.Add(key,m);
        return m;
    }

    static void NoShadows(Renderer r)
    {
        r.receiveShadows=false;
        r.shadowCastingMode=ShadowCastingMode.Off;
        r.lightProbeUsage=LightProbeUsage.Off;
    }

    Material Surface(string id, int kind, Vector3 centre, Quaternion rotation, float depth, float w, float h)
    {
        var obj=new GameObject(id,typeof(MeshFilter),typeof(MeshRenderer));
        obj.layer=CabinLayer;
        var t=obj.transform;
        t.SetParent(cabin.transform,false);
        t.localPosition=centre+rotation*Vector3.back*depth;
        t.localRotation=rotation;
        t.localScale=new Vector3(w,h,1);
        obj.GetComponent<MeshFilter>().sharedMesh=screen;
        var r=obj.GetComponent<MeshRenderer>();
        NoShadows(r);
        var m=new Material(Resources.Load<Shader>("Shaders/CockpitGlass")){name=id};
        m.SetFloat("_Screen",kind);
        if(kind!=0)m.mainTexture=feed;
        r.sharedMaterial=m;
        glass.Add(m);
        return m;
    }

    void Awake()
    {
        eye=GetComponent<Camera>();
        cabin=new GameObject("Driver interior"){layer=CabinLayer};
        cabin.SetActive(false);
        var model=Instantiate(Resources.Load<GameObject>("Art/Cockpit"),cabin.transform,false);
        foreach(var t in model.GetComponentsInChildren<Transform>(true))
        {
            t.gameObject.layer=CabinLayer;
            if(t.name.StartsWith("Yoke"))wheel=t;
        }
        // Some importer versions leave the Blender axis conversion on the root.
        if(cabin.transform.InverseTransformPoint(wheel.position).z<0)
            model.transform.Rotate(Vector3.up,180,Space.World);
        wheel.SetParent(cabin.transform,true);
        wheelBase=wheel.localRotation;
        foreach(var r in cabin.GetComponentsInChildren<MeshRenderer>(true))
        {
            var mats=r.sharedMaterials;
            for(int i=0;i<mats.Length;i++)
                mats[i]=Finish(mats[i]?mats[i].name.Split('.')[0]:"Cab_Hide");
            r.sharedMaterials=mats;
            NoShadows(r);
        }
        screen=new Mesh{name="Cabin display surface"};
        screen.vertices=new[]{new Vector3(-.5f,-.5f,0),new Vector3(.5f,-.5f,0),
                              new Vector3(.5f,.5f,0),new Vector3(-.5f,.5f,0)};
        screen.uv=new[]{Vector2.zero,Vector2.right,Vector2.one,Vector2.up};
        screen.triangles=new[]{0,2,1,0,3,2};
        screen.UploadMeshData(true);

        feed=new RenderTexture(416,112,24,RenderTextureFormat.ARGB32)
            {name="Interior rear camera",filterMode=FilterMode.Bilinear,wrapMode=TextureWrapMode.Clamp};
        var monitor=new GameObject("Rear monitor");
        monitor.transform.SetParent(cabin.transform,false);
        monitor.transform.localPosition=new Vector3(0,1.16f,-2.23f);
        monitor.transform.localRotation=Quaternion.Euler(4,180,0);
        rear=monitor.AddComponent<Camera>();
        rear.enabled=false;
        rear.renderingPath=RenderingPath.Forward;
        rear.nearClipPlane=.2f;
        rear.farClipPlane=219;
        rear.fieldOfView=24;
        rear.aspect=416f/112;
        rear.allowMSAA=false;
        rear.allowHDR=false;
        rear.targetTexture=feed;
        rear.clearFlags=CameraClearFlags.Skybox;
        rear.cullingMask=eye.cullingMask&~((1<<ExteriorLayer)|(1<<10)|(1<<CabinLayer));

        display=Surface("Vesper tachometer",0,new Vector3(-.35f,.705f,.585f),Quaternion.Euler(20,0,0),.089f,.352f,.108f);
        Surface("Rear view",1,new Vector3(-.026f,1.228f,.339f),Quaternion.Euler(-7,11,0),.019f,.225f,.060f);
        Surface("Door mirror",2,new Vector3(-.962f,.888f,.596f),Quaternion.identity,.006f,.181f,.067f);
    }

    public void Tick(Transform car, Handling drive, bool visible)
    {
        if(!visible)
        {
            if(showing)Close();
            return;
        }
        if(!showing)
        {
            glance=0;
            originalMask=eye.cullingMask;
            eye.cullingMask=(originalMask&~(1<<ExteriorLayer))|(1<<CabinLayer);
            cabin.transform.SetParent(car,false);
            cabin.SetActive(true);
            nextImage=0;
            showing=true;
        }
        float speed=Mathf.InverseLerp(4,62,Mathf.Abs(drive.speed));
        cabin.transform.localRotation=Quaternion.Euler(drive.pitch*.25f,0,drive.roll*.23f);
        // Preserve the wheel's rake as it turns around the steering column.
        Vector3 axis=Quaternion.Euler(18,0,0)*Vector3.forward;
        wheel.localRotation=Quaternion.AngleAxis(-drive.steering*116,axis)*wheelBase;
        display.SetVector(Readout,new Vector4(
            Mathf.RoundToInt(Mathf.Abs(drive.speed)*3.6f),drive.speed<-.1f?-1:drive.gear,
            Mathf.Clamp01(drive.rpm/8100),drive.brake));
        eye.fieldOfView=62+speed*3.4f;
        Vector3 head=new Vector3(-.35f+.011f*drive.steering,1.121f,-.198f+.011f*drive.brake);
        float side=DriveTest.Active?TestLook:(Input.GetKey(KeyCode.L)?1:0)-(Input.GetKey(KeyCode.J)?1:0);
        glance=Mathf.Lerp(glance,side,1-Mathf.Exp(-12*Time.deltaTime));
        float look=Mathf.Abs(glance);
        eye.fieldOfView+=look*4;
        transform.SetPositionAndRotation(cabin.transform.TransformPoint(head),
            cabin.transform.rotation*Quaternion.Euler(8.6f-look*12,glance*78+drive.steering*1.55f,-drive.roll*.16f));
    }

    // Runs after Mistline's scene submission. Both mirrors share this one feed.
    void LateUpdate()
    {
        if(!showing || Time.timeScale==0 || Time.time<nextImage)return;
        nextImage=Time.time+(QualitySettings.realtimeReflectionProbes?.064f:.105f);
        float strength=Shader.GetGlobalFloat("_MirrorWeight");
        Shader.SetGlobalFloat("_MirrorWeight",0);
        try {rear.Render();}
        finally {Shader.SetGlobalFloat("_MirrorWeight",strength);}
    }

    void Close()
    {
        showing=false;
        if(eye)eye.cullingMask=originalMask;
        if(cabin)cabin.SetActive(false);
    }
    void OnDisable(){if(showing)Close();}
    void OnDestroy()
    {
        if(rear)rear.targetTexture=null;
        if(feed){feed.Release();Destroy(feed);}
        foreach(var m in trims.Values)Destroy(m);
        foreach(var m in glass)Destroy(m);
        if(screen)Destroy(screen);
        if(cabin)Destroy(cabin);
    }
}
