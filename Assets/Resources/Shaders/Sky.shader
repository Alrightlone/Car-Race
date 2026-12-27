Shader "Mistline/Sky" {
 Properties {
    _Dawn("Sunrise",2D)="white"{}
    _Clear("Cloud detail",2D)="white"{}
    _Cloud("Overcast",2D)="white"{}
 }
 SubShader {
  Tags { "Queue"="Background" "RenderType"="Background" "PreviewType"="Skybox" }
  Cull Off ZWrite Off
  Pass {
   CGPROGRAM
   #pragma vertex vert
   #pragma fragment frag
   #include "UnityCG.cginc"
   struct v2f {float4 position:SV_POSITION;float3 dir:TEXCOORD0;};
   sampler2D _Dawn, _Cloud, _Clear;
   float _RainAmount, _SnowAmount;
   float4 _Haze;
   v2f vert(float4 vertex:POSITION) {
       v2f o;o.position=UnityObjectToClipPos(vertex);o.dir=vertex.xyz;return o;
   }
   half4 frag(v2f i):SV_Target {
       float3 d=normalize(i.dir);
       float2 uv=float2(.5-atan2(d.z,d.x)*.15915494, .5+asin(clamp(d.y,-1,1))*.31830989);
       half3 c=tex2D(_Dawn,uv).rgb;
       half3 over=tex2D(_Cloud,uv).rgb;
       half3 blue=tex2D(_Clear,uv+float2(.22+_Time.y*.00018,0)).rgb;
       half3 clearSky=blue*.92+min(c,1.5)*half3(.095,.08,.065);
       c=lerp(clearSky,over*(.37+.34*_SnowAmount),saturate(_RainAmount+_SnowAmount));
       return half4(lerp(_Haze.rgb,min(c,6),smoothstep(-.035,.19,d.y)),1);
   }
   ENDCG
  }
 }
 Fallback Off
}
