Shader "Mistline/CockpitGlass" {
 Properties {
    _MainTex ("Rear feed", 2D) = "black" {}
    _Readout ("Speed, gear, tachometer, brake", Vector) = (0,1,.12,0)
    _Screen ("0 instrument, 1 mirror, 2 side", Float) = 0
 }
 SubShader {
    Tags { "Queue"="Geometry+2" "RenderType"="Opaque" }
    Cull Off
    Pass {
      CGPROGRAM
      #pragma vertex vert
      #pragma fragment frag
      #pragma target 3.5
      #include "UnityCG.cginc"
      sampler2D _MainTex;
      float4 _Readout;
      float _Screen;
      struct Vertex { float4 vertex:POSITION; float2 uv:TEXCOORD0; };
      struct Pixel { float4 pos:SV_POSITION; float2 uv:TEXCOORD0; };
      Pixel vert(Vertex v) {
          Pixel o;
          o.pos=UnityObjectToClipPos(v.vertex);
          o.uv=v.uv;
          return o;
      }
      float rect(float2 p, float2 r, float radius) {
          float2 d=abs(p)-r+radius;
          return length(max(d,0.0))+min(max(d.x,d.y),0.0)-radius;
      }
      float stroke(float2 p, float2 a,float2 b) {
          float2 d=b-a;
          return length((p-a)-d*saturate(dot(p-a,d)/dot(d,d)));
      }
      float numeral(float2 p, int i, float size, float feather) {
          // Seven-segment strokes in millimetres. The eighth diagonal identifies reverse.
          if(i==10) return 0;
          int bits=i<0?243:i==0?63:i==1?6:i==2?91:i==3?79:i==4?102:i==5?109:i==6?125:i==7?7:i==8?127:111;
          p/=size;
          p.x-=.068*p.y;
          float d=1000;
          if((bits&1)!=0)   d=min(d,rect(p-float2(0,19),float2(10.7,2.6),1.6));
          if((bits&2)!=0)   d=min(d,rect(p-float2(10.5,9.5),float2(2.6,9.2),1.6));
          if((bits&4)!=0)   d=min(d,rect(p-float2(10.5,-9.5),float2(2.6,9.2),1.6));
          if((bits&8)!=0)   d=min(d,rect(p+float2(0,19),float2(10.7,2.6),1.6));
          if((bits&16)!=0)  d=min(d,rect(p+float2(10.5,9.5),float2(2.6,9.2),1.6));
          if((bits&32)!=0)  d=min(d,rect(p+float2(10.5,-9.5),float2(2.6,9.2),1.6));
          if((bits&64)!=0)  d=min(d,rect(p,float2(10,2.4),1.25));
          if((bits&128)!=0) d=min(d,stroke(p,float2(-1,-1),float2(11,-19))-2.44);
          return saturate(.5-d*size/feather);
      }
      half4 frag(Pixel i):SV_Target {
          if (_Screen>.5) {
              bool side=_Screen>1.5;
              float2 size=side?float2(181,67):float2(225,60);
              clip(-rect((i.uv-.5)*size,.5*size,side?22:9));
              float2 uv=float2(1-i.uv.x,i.uv.y);
              if(side) uv.x=.558+uv.x*.425;
              half3 reflected=tex2D(_MainTex,uv).rgb;
              return half4(reflected*half3(.78,.87,.95)+half3(.012,.021,.033),1);
          }
          float2 p=(i.uv-.5)*float2(352,108);
          float aa=max(.42,fwidth(p.y));
          float3 ice=float3(.12,1.49,1.3);
          float3 orange=float3(2.26,.15,.045);
          float3 white=float3(1.76,2.06,2.24);
          float3 c=float3(.003,.008,.017)+float3(.001,.017,.029)*saturate(1-length(p/float2(155,60)));
          int s=(int)_Readout.x;
          int gear=(int)_Readout.y;
          int hundreds=(int)floor(s*.01+.001);
          int tens=(int)floor(s*.1+.001)-hundreds*10;
          float2 d=p-float2(-20,4);
          float speed=numeral(d+float2(32,0),s<100?10:hundreds,1,aa)
                     +numeral(d,s<10?10:tens,1,aa)
                     +numeral(d-float2(32,0),s-hundreds*100-tens*10,1,aa);
          c+=white*speed;
          float2 g=p-float2(62,4);
          float3 gearColor=gear<0?orange:ice;
          c+=gearColor*numeral(g,gear,.83,aa);
          c+=gearColor*.71*saturate(.5-(abs(rect(g,float2(18,23),5))-1.1)/aa);
          // Independent shift lights sweep across the physical gauge panel.
          float2 r=p-float2(0,39);
          r.x-=r.y*.18;
          float progress=(r.x+112)/224;
          int lamp=(int)floor(progress*32);
          float2 slot=float2(frac(progress*32)*7-3.5,r.y);
          float amount=saturate(.5-rect(slot,float2(2.78,5),.9)/aa);
          if(lamp>=0 && lamp<32) c+=amount*((lamp+.5)<_Readout.z*32?(lamp>25?orange:ice):float3(.04,.087,.102));
          float2 wings=float2(abs(p.x)-135,p.y);
          c+=float3(.01,.085,.125)*saturate(.5-rect(wings,float2(32,1),.75)/aa);
          c+=orange*_Readout.w*saturate(.5-rect(wings-float2(0,10),float2(18,2),1)/aa);
          return half4(c,1);
      }
      ENDCG
    }
 }
}
