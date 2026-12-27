Shader "Mistline/Surface" {
 Properties {
    _MainTex("Albedo",2D)="white"{}
    _Normal("Tangent",2D)="bump"{}
    _RoughMap("Roughness",2D)="white"{}
    _Cliff("Rock",2D)="gray"{}
    _StoneN("Rock normal",2D)="bump"{}
    _Frost("Snow",2D)="white"{}
    _Color("Tint",Color)=(1,1,1,1)
    _EmissionColor("Illumination",Color)=(0,0,0,0)
    _Metal("Metallic",Range(0,1))=0
    _Rough("Roughness",Range(0,1))=.5
    _Kind("Layer",Float)=0
    _SnowCover("Coverage",Float)=0
    [Enum(UnityEngine.Rendering.CullMode)] _Cull("Faces",Float)=2
 }
 SubShader {
    Tags {"RenderType"="Opaque" "Queue"="Geometry"}
    Cull [_Cull]
    CGPROGRAM
    #pragma surface surf Standard fullforwardshadows addshadow vertex:vert finalcolor:coat nofog
    #pragma target 3.5
    #pragma multi_compile_instancing
    #include "UnityCG.cginc"
    struct Input {
        float2 uv_MainTex;
        float3 worldPos;
        float3 worldNormal;
        INTERNAL_DATA
    };
    sampler2D _MainTex, _Normal, _Cliff, _Frost, _RoughMap, _StoneN;
    sampler2D _WetView, _SceneSky;
    half4 _Color, _EmissionColor;
    half _Metal,_Rough,_Kind,_SnowCover;
    float _RainAmount, _SnowAmount, _MirrorWeight;
    float4 _VehicleFoot, _VehicleAxes, _Haze;
    float4x4 _WetMatrix;
    float _MistDensity;
    void vert(inout appdata_full v) {
        if(_Kind==4) {
            float3 p=mul(unity_ObjectToWorld,v.vertex).xyz;
            float strength=min(1,max(p.y-unity_ObjectToWorld._m13,0)*.21);
            v.vertex.x+=sin(p.x*.65+p.z*.32+_Time.y*2.4)*(.038+.044*_RainAmount)*strength;
        }
    }
    void coat(Input IN,SurfaceOutputStandard o,inout fixed4 color) {
        #if defined(UNITY_PASS_FORWARDBASE) || defined(UNITY_PASS_FORWARDADD)
        if(_Kind==1 || _Kind==6) {
            float3 p=IN.worldPos;
            float2 rel=p.xz-_VehicleFoot.xz;
            float2 local=abs(float2(dot(rel,_VehicleAxes.xy),dot(rel,_VehicleAxes.zw)));
            half contact=(1-smoothstep(.66,1.49,local.x))*(1-smoothstep(1.82,2.86,local.y));
            contact*=1-smoothstep(.19,.72,abs(p.y-_VehicleFoot.y));
            #if defined(UNITY_PASS_FORWARDBASE)
            if(_Kind==1 && _MirrorWeight>.1) {
                float4 projected=mul(_WetMatrix,float4(p,1));
                float2 coord=.5+.5*projected.xy/max(projected.w,.0001);
                float2 ripple=UnpackNormal(tex2D(_Normal,IN.uv_MainTex)).xy;
                half puddle=smoothstep(.065,.21,tex2D(_Frost,p.xz*.054).r);
                half3 mirror=tex2D(_WetView,coord+ripple*lerp(.012,.003,puddle)).rgb;
                half incidence=saturate(dot(normalize(_WorldSpaceCameraPos.xyz-p),WorldNormalVector(IN,half3(0,0,1))));
                half reflectance=lerp(.11,.62,pow(1-incidence,2.6));
                half wet=_RainAmount*_MirrorWeight*(1-smoothstep(40,110,distance(p,_WorldSpaceCameraPos)));
                color.rgb=lerp(color.rgb,color.rgb*.38+mirror*reflectance*lerp(.50,1.0,puddle),wet);
            }
            #endif
            color.rgb*=1-.95*contact;
        }
        float depth=distance(_WorldSpaceCameraPos,IN.worldPos);
        float relativeHeight=IN.worldPos.y-_WorldSpaceCameraPos.y;
        half suspended=exp(-max(0,relativeHeight)*.008);
        half visibility=exp(-_MistDensity*max(0,depth-5)*lerp(.54,1.0,suspended));
        #if defined(UNITY_PASS_FORWARDBASE)
        color.rgb=lerp(_Haze.rgb,color.rgb,visibility);
        #else
        color.rgb*=visibility;
        #endif
        #endif
    }
    void surf(Input IN,inout SurfaceOutputStandard o) {
        float2 uv=IN.uv_MainTex;
        float3 p=IN.worldPos;
        half4 base=tex2D(_MainTex,uv)*_Color;
        half3 n=half3(0,0,1);
        half rough=_Rough;
        half snow=_SnowAmount*_SnowCover;
        half up=saturate(WorldNormalVector(IN,half3(0,0,1)).y);
        half wet=_RainAmount;
        half3 glow=_EmissionColor.rgb;
        if(_Kind==8 || _Kind==9) {
            half3 normal=normalize(WorldNormalVector(IN,half3(0,0,1)));
            half3 look=normalize(_WorldSpaceCameraPos.xyz-p);
            half3 refl=reflect(-look,normal);
            half edge=pow(1-saturate(dot(look,normal)),3);
            float2 skyUV=float2(.72-atan2(refl.z,refl.x)*.15915494,.5+asin(clamp(refl.y,-1,1))*.31830989);
            half3 light=min(tex2D(_SceneSky,skyUV).rgb,1.9)*smoothstep(-.08,.19,refl.y);
            half strength=_Kind==8?.16+.39*edge:.028+.19*edge;
            glow+=light*strength*(1-.76*_RainAmount);
            if(_Kind==8)base.rgb*=.74;
            snow=0;
        } else if(_Kind==4) {
            clip(base.a-.36);
            half tint=frac(sin(dot(unity_ObjectToWorld._m03_m23,float2(.24,.178)))*77);
            base.rgb*=lerp(half3(.7,.81,.74),half3(1.21,1.07,.82),tint);
            glow+=base.rgb*.14;
            snow*=.15+.6*up;
        } else if (_Kind==1 || _Kind==2 || _Kind==3) {
            n=UnpackNormal(tex2D(_Normal,uv));
            rough=saturate(tex2D(_RoughMap,uv).r*_Rough);
            if(_Kind==2) {
                half cliff=1-smoothstep(.53,.91,up);
                half3 detail=tex2D(_MainTex,uv*2.87+.48).rgb;
                half luminance=dot(base.rgb,half3(.32,.52,.16));
                base.rgb=lerp(base.rgb,half3(.52,.91,.41)*luminance,.48);
                base.rgb*=.85+.32*saturate(detail.g*4);
                float2 dune=(p.xz-float2(445,-360))/float2(127,97);
                float sand=1-smoothstep(.78,1.14,length(dune));
                base.rgb=lerp(base.rgb,half3(.49,.341,.164)*(.71+.55*saturate(detail.r*5)),sand);
                half3 macro=tex2D(_MainTex,uv*.076).rgb;
                base.rgb*=lerp(.68,1.24,saturate(macro.g*4))*half3(.71,1,.83);
                half3 walls=abs(WorldNormalVector(IN,half3(0,0,1)));
                half3 stone=lerp(tex2D(_Cliff,p.zy*.119).rgb,tex2D(_Cliff,p.xy*.119).rgb,
                                 walls.z/max(.001,walls.x+walls.z));
                base.rgb=lerp(base.rgb,stone*.81,cliff);
                n=normalize(lerp(n,UnpackNormal(tex2D(_StoneN,uv*1.84)),cliff));
                snow*=saturate(up*1.63-.39);
                rough=lerp(rough,.87,cliff);
            }
            if(_Kind==1) {
                // Tyres scour two tracks per lane through slush.
                float lane=abs(frac(uv.x*5.6/2.95)-.5)*2.95;
                half wheels=1-smoothstep(.1,.42,abs(lane-.84));
                half side=smoothstep(4.4,5.91,abs(uv.x*5.6-5.9));
                snow*=saturate(.47+.62*side-wheels*.42+tex2D(_Frost,p.xz*.079).r*.29);
                half grit=tex2D(_MainTex,uv*2.1).g;
                base.rgb*=(.89+saturate(grit*9)*.68)*(1-wheels*.16);
                base.rgb+=half3(.009,.009,.009)*(.38+grit);
                half mask=tex2D(_RoughMap,p.xz*.047).r;
                wet*=.58+.42*smoothstep(.38,.72,mask);
                rough=lerp(rough,.385,wet);
                n.xy*=.72-wet*.56;
                n=normalize(n);

            }
        } else if (_Kind==5) {
            n=UnpackNormal(tex2D(_Normal,uv*.3+_Time.y*.014));
            n.xy*=.25;
            n=normalize(n);
        } else if(_Kind==7) {
            n=UnpackNormal(tex2D(_Normal,uv));
            half weathering=tex2D(_Frost,uv*.79).r;
            base.rgb*=saturate(.872+weathering*.38);
            n.xy*=.17;
            n=normalize(n);
            snow*=smoothstep(.23,.93,up);
        } else if(_Kind==6) {
            snow*=smoothstep(.23,.93,up);
            rough=lerp(rough,.22,wet*.42);
        }
        if(snow>.002){
            half3 ice=tex2D(_Frost,p.xz*.21).rgb;
            ice=half3(.72,.81,.89)*(.61+ice.r*.59);
            base.rgb=lerp(base.rgb,ice,saturate(snow));
            rough=lerp(rough,.82,snow);
        }
        if(_Kind!=0 && _Kind!=9)base.rgb*=1-.22*wet;
        // Soft occlusion under the floorpan survives overcast light and the reduced shadow setting.
        if(_Kind==1 || _Kind==6) {
            float2 rel=p.xz-_VehicleFoot.xz;
            float2 local=abs(float2(dot(rel,_VehicleAxes.xy),dot(rel,_VehicleAxes.zw)));
            half shadow=(1-smoothstep(.77,1.32,local.x))*(1-smoothstep(1.67,2.58,local.y));
            half attenuation=1-.73*shadow*(1-smoothstep(.21,.67,abs(p.y-_VehicleFoot.y)));
            base.rgb*=attenuation;
            glow*=attenuation;
        }
        o.Albedo=base.rgb;
        o.Normal=n;
        o.Metallic=_Metal;
        o.Smoothness=saturate(1-rough);
        o.Emission=glow;
        o.Alpha=1;
    }
    ENDCG
 }
 Fallback "Diffuse"
}
