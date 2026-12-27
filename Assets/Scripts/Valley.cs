using System;
using System.Collections.Generic;
using System.IO;
using UnityEngine;
using UnityEngine.Rendering;
using Object = UnityEngine.Object;

// Materials are re-created from the authored values, since FBX does not carry the full BSDF.
public sealed class Valley : MonoBehaviour {
    [Serializable] public sealed class Finish {
        public string id, color;
        public float metal,rough,lit;
    }
    [Serializable] public sealed class Palette { public Finish[] items; }
    readonly Dictionary<string,Material> finishes=new Dictionary<string,Material>();
    readonly Dictionary<string,GameObject> prefabs=new Dictionary<string,GameObject>();
    readonly List<Mesh> roads=new List<Mesh>();
    readonly List<Batch> forest=new List<Batch>();
    readonly List<Transform> wheels=new List<Transform>();
    readonly List<Quaternion> original=new List<Quaternion>();
    readonly List<Light> lamps=new List<Light>();
    public Transform Car {get;private set;}
    Transform body;
    float angle, rearAngle;
    Material surface;
    class Batch {
        public Mesh mesh;
        public Material[] mats;
        public Matrix4x4[] instances;
        public Vector3 center;
        public float range;
    }
    static Texture2D Map(string path) => Resources.Load<Texture2D>("Textures/"+path);
    public static Color Hex(string code) {
        ColorUtility.TryParseHtmlString("#"+code,out var c);
        return c;
    }
    Material Make(string name) {
        if(finishes.TryGetValue(name,out Material result))return result;
        var m=new Material(surface){name=name,enableInstancing=true};
        m.SetTexture("_Frost",Map("Frost"));
        finishes.Add(name,m);
        return m;
    }
    void Paint() {
        surface=Resources.Load<Material>("Shaders/Instanced");
        var finishesList=new List<Finish>();
        foreach(string filename in new[]{"Palette","CampusPalette","WondersPalette"}) {
            var palette=Resources.Load<TextAsset>(filename);
            if(palette)finishesList.AddRange(JsonUtility.FromJson<Palette>(palette.text).items);
        }
        foreach(var item in finishesList) {
            string key=item.id;
            var m=Make(key);
            var c=Hex(item.color);
            m.color=c;
            m.SetColor("_EmissionColor",c*item.lit);
            m.SetFloat("_Metal",item.metal);
            m.SetFloat("_Rough",item.rough);
            if(key.StartsWith("Car_")) {
                if(key=="Car_Paint") {m.SetFloat("_Kind",9);m.SetFloat("_Rough",.165f);}
                if(key=="Car_Glass")m.SetFloat("_Kind",8);
                continue;
            }
            m.SetFloat("_Kind",6);
            m.SetFloat("_SnowCover",key=="Stripe" || key=="Yellow" ? .28f : .93f);
            if(key.StartsWith("Build_Glass") || key.Contains("Lit"))m.SetFloat("_SnowCover",0);
            if(key.StartsWith("Build_Glass") || key=="Build_CampusGlazing") {
                m.SetFloat("_Kind",8);
                m.SetFloat("_Rough",.18f);
            }
            if(key=="Lake") {
                m.SetFloat("_Kind",5);
                m.SetFloat("_SnowCover",.1f);
                m.SetTexture("_Normal",Map("TarmacN"));
            }
            if(key=="Build_CampusGranite" || key=="Build_CampusLimestone" || key=="Build_CampusGneiss" || key=="Build_CampusPaving" || key=="Build_Sandstone" || key=="Build_Plaster" || key=="Build_Cream" || key=="Build_Ivory" || key=="Build_Relief"){
                m.SetFloat("_Kind",7);
                m.SetTexture("_Normal",Map("GravelN"));
            }
        }
        void Pbr(string key,string tex,int type,float rough,string tint) {
            Material m=Make(key);
            m.SetTexture("_MainTex",Map(tex));
            m.SetTexture("_Normal",Map(tex+"N"));
            m.SetTexture("_RoughMap",Map(tex+"R"));
            m.SetFloat("_Kind",type);
            m.SetFloat("_Rough",rough);
            m.color=Hex(tint);
        }
        if(finishes.ContainsKey("Build_CampusLawn"))Pbr("Build_CampusLawn","Meadow",3,.97f,"afc593");
        Pbr("Road","Tarmac",1,.86f,"ebeaec");
        Pbr("Hills","Meadow",2,1,"c5cbb6");
        Make("Hills").SetTexture("_Cliff",Map("Cliff"));
        Make("Hills").SetTexture("_StoneN",Map("CliffN"));
        Pbr("Peaks","Cliff",3,1,"acb0bc");
        Make("Peaks").SetInt("_Cull",0);
        Pbr("Pavers","Pavers",3,.92f,"dbd9d5");
        Pbr("Gravel","Gravel",3,1,"bbbbba");
        foreach(string k in new[]{"OakLeaf","GrassBlade","PineLeaf","RockStone","Bark"}) {
            bool leaf=k.EndsWith("Leaf") || k=="GrassBlade";
            var m=Make(k);
            m.mainTexture=Resources.Load<Texture2D>("Art/"+k);
            m.SetFloat("_Kind",leaf?4:6);
            m.SetFloat("_Rough",.8f);
            m.SetFloat("_SnowCover",k=="Bark"?.34f:.93f);
            m.SetFloat("_Cull",leaf?0:2);
            if(leaf)m.renderQueue=2450;
        }
    }
    void ReadValley() {
        var bytes=Resources.Load<TextAsset>("Valley");
        using(var f=new BinaryReader(new MemoryStream(bytes.bytes))) {
            if(f.ReadUInt32()!=0x31564c4d)throw new InvalidDataException("Unknown Mistline terrain");
            while(f.BaseStream.Position<f.BaseStream.Length) {
                string id=f.ReadString();
                int n=f.ReadInt32(), count=f.ReadInt32();
                var points=new Vector3[n];var tex=new Vector2[n];var faces=new int[count];
                for(int i=0;i<n;i++)points[i]=new Vector3(f.ReadSingle(),f.ReadSingle(),f.ReadSingle());
                for(int i=0;i<n;i++)tex[i]=new Vector2(f.ReadSingle(),f.ReadSingle());
                Buffer.BlockCopy(f.ReadBytes(count*4),0,faces,0,count*4);
                if(id=="Peaks") {
                    for(int j=0;j<faces.Length;j+=3)(faces[j],faces[j+1])=(faces[j+1],faces[j]);
                }
                var mesh=new Mesh{name=id,indexFormat=n>65535?IndexFormat.UInt32:IndexFormat.UInt16};
                mesh.vertices=points;mesh.uv=tex;mesh.triangles=faces;
                mesh.RecalculateNormals();mesh.RecalculateTangents();mesh.UploadMeshData(true);
                roads.Add(mesh);
                var g=new GameObject(id,typeof(MeshFilter),typeof(MeshRenderer));
                g.transform.SetParent(transform,false);
                g.GetComponent<MeshFilter>().sharedMesh=mesh;
                var r=g.GetComponent<MeshRenderer>();
                r.sharedMaterial=finishes[id];
                r.lightProbeUsage=LightProbeUsage.Off;
                if(id=="Road" || id=="Yellow" || id=="Stripe" || id=="Pavers" || id=="Gravel" || id=="Lake") {
                    g.layer=9;r.shadowCastingMode=ShadowCastingMode.Off;
                }
                if(id=="Hills" || id=="Peaks")g.layer=11;
            }
        }
        Resources.UnloadAsset(bytes);
    }
    Material[] Resolve(Renderer renderer) {
        var arr=renderer.sharedMaterials;
        for(int j=0;j<arr.Length;j++) {
            string name=arr[j]?arr[j].name.Split('.')[0]:"Ivory";
            if(!finishes.TryGetValue(name,out arr[j])) {
                Debug.LogWarning("Missing authored finish "+name);
                arr[j]=finishes["Ivory"];
            }
        }
        return arr;
    }
    GameObject Model(string id) {
        if(!prefabs.TryGetValue(id,out GameObject g)) {
            g=Resources.Load<GameObject>("Art/"+id);
            if(!g)throw new InvalidDataException("Missing FBX "+id);
            prefabs.Add(id,g);
        }
        return g;
    }
    GameObject Place(string id,Vector3 p,Quaternion r,float sc) {
        var g=Object.Instantiate(Model(id),transform);
        g.transform.position=p;
        g.transform.rotation=r*g.transform.rotation;
        g.transform.localScale*=sc;
        foreach(var renderer in g.GetComponentsInChildren<MeshRenderer>()) {
            renderer.sharedMaterials=Resolve(renderer);
            renderer.lightProbeUsage=LightProbeUsage.Off;
        }
        return g;
    }
    void Populate(Circuit circuit) {
        var tiles=new Dictionary<(string,int,int),List<Matrix4x4>>();
        foreach(var p in circuit.props) {
            if(p.id!="Pine" && p.id!="Oak" && p.id!="Grass" && p.id!="Rock") {
                Place(p.id,p.Position,p.Rotation,p.scale);
                continue;
            }
            var index=(p.id,Mathf.FloorToInt(p.x/64),Mathf.FloorToInt(p.z/64));
            if(!tiles.TryGetValue(index,out var list))tiles.Add(index,list=new List<Matrix4x4>());
            list.Add(Matrix4x4.TRS(p.Position,p.Rotation,Vector3.one*p.scale));
        }
        foreach(var tile in tiles) {
            string id=tile.Key.Item1;
            foreach(var part in Model(id).GetComponentsInChildren<MeshFilter>()) {
                var local=part.transform.localToWorldMatrix;
                var matrices=tile.Value.ToArray();
                for(int j=0;j<matrices.Length;j++)matrices[j]*=local;
                var b=new Batch{mesh=part.sharedMesh,mats=Resolve(part.GetComponent<MeshRenderer>()),
                    instances=matrices, center=new Vector3(tile.Key.Item2*64+32,0,tile.Key.Item3*64+32),
                    range=id=="Grass"?92:id=="Rock"?173:365 };
                forest.Add(b);
            }
        }
    }
    public void DrawTrees(Vector3 observer,bool economy,float rain,float snow) {
        observer.y=0;
        float factor=(economy?.7f:1)*(1-.2f*rain-.36f*snow);
        foreach(var b in forest) {
            float r=b.range*factor+38;
            float dd=(observer-b.center).sqrMagnitude;
            if(dd>r*r)continue;
            var mode=dd<145*145?ShadowCastingMode.On:ShadowCastingMode.Off;
            for(int s=0;s<b.mesh.subMeshCount;s++)
                Graphics.DrawMeshInstanced(b.mesh,s,b.mats[s],b.instances,b.instances.Length,null,mode,true,0,null,LightProbeUsage.Off);
        }
    }
    public void Create(Circuit circuit) {
        Paint();ReadValley();Populate(circuit);
        Car=new GameObject("Vesper GT").transform;
        Car.SetParent(transform,false);
        body=new GameObject("Suspension").transform;
        body.SetParent(Car,false);
        var model=Place("Car",Vector3.zero,Quaternion.identity,1).transform;
        model.SetParent(body,false);
        foreach(var child in model.GetComponentsInChildren<Transform>())child.gameObject.layer=8;
        Transform front=null;
        foreach(var child in model.GetComponentsInChildren<Transform>())
            if(child.name.StartsWith("WheelF"))front=child;
        if(front && front.position.z<0)model.Rotate(Vector3.up,180,Space.World);
        foreach(var child in model.GetComponentsInChildren<Transform>()) {
            if(!child.name.StartsWith("Wheel"))continue;
            child.SetParent(Car,true);
            wheels.Add(child);original.Add(child.localRotation);
        }
        foreach(int sign in new[]{-1,1}) {
            var light=new GameObject("Projector").AddComponent<Light>();
            light.transform.SetParent(Car,false);
            light.transform.localPosition=new Vector3(sign*.61f,.64f,2.24f);
            light.transform.localRotation=Quaternion.Euler(5,0,0);
            light.type=LightType.Spot;light.spotAngle=58;light.range=44;
            light.color=Hex("d5edff");lamps.Add(light);
        }
    }
    public void Pose(Circuit circuit,Handling drive,float weather) {
        float s=drive.distance;
        var direction=circuit.Forward(s);
        Car.SetPositionAndRotation(circuit.Position(s,drive.lateral)+Vector3.up*.018f,
            Quaternion.LookRotation(direction,Vector3.up)*Quaternion.Euler(0,drive.heading*Mathf.Rad2Deg,0));
        Shader.SetGlobalVector("_VehicleFoot",Car.position);
        Shader.SetGlobalVector("_VehicleAxes",new Vector4(Car.right.x,Car.right.z,Car.forward.x,Car.forward.z));
        body.localRotation=Quaternion.Euler(drive.pitch*.33f,0,drive.roll*.28f);
        angle=(angle+Time.deltaTime*drive.speed*Mathf.Rad2Deg/.344f)%360;
        rearAngle=(rearAngle+Time.deltaTime*drive.speed*Mathf.Rad2Deg/.355f)%360;
        for(int i=0;i<wheels.Count;i++)
            wheels[i].localRotation=Quaternion.Euler(0,wheels[i].localPosition.z>0?drive.steering*14:0,0)*Quaternion.AngleAxis(wheels[i].localPosition.z>0?angle:rearAngle,Vector3.right)*original[i];
        finishes["Car_Stop"].SetColor("_EmissionColor",new Color(1,.008f,.005f)*(.22f+drive.brake*6));
        foreach(var light in lamps)light.intensity=.19f+weather*1.23f;
    }
    void OnDestroy() {
        foreach(var m in finishes.Values)Destroy(m);
        foreach(var r in roads)Destroy(r);
    }
}
