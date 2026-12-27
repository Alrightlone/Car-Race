Shader "Mistline/Lens" {
 Properties { _MainTex("Source",2D)="white"{} }
 SubShader {
   Cull Off ZWrite Off ZTest Always
   Pass {
    CGPROGRAM
    #pragma target 3.5
    #pragma vertex vert_img
    #pragma fragment frag
    #include "UnityCG.cginc"
    sampler2D _MainTex;
    float4 _MainTex_TexelSize;
    float _RainAmount, _SnowAmount, _Velocity, _Contact;
    UNITY_DECLARE_DEPTH_TEXTURE(_CameraDepthTexture);
    float eyeDepth(float2 uv) {return LinearEyeDepth(SAMPLE_DEPTH_TEXTURE(_CameraDepthTexture,uv));}
    // Opposite samples reject slopes and place contact shadows into creases.
    half cavity(float z,float2 uv,float2 span) {
        float2 gap=z-float2(eyeDepth(uv+span),eyeDepth(uv-span));
        float radius=.36+min(z,35)*.021;
        float2 fade=1-smoothstep(.26*radius,radius,abs(gap));
        return saturate(dot(fade,clamp((gap-.002*z)/radius*5,-1,1)));
    }
    half contact(float2 uv) {
        float z=eyeDepth(uv);
        float2 r=abs(_MainTex_TexelSize.xy)*clamp(104/max(.1,z),1.7,11);
        half a=cavity(z,uv,r*float2(1,0))+cavity(z,uv,r*float2(0,1));
        a+=cavity(z,uv,r*float2(.48,.48))+cavity(z,uv,r*float2(.48,-.48));
        return 1-a*.094*(1-smoothstep(25,95,z))*smoothstep(.24,1.35,z);
    }
    float hash21(float2 p){return frac(sin(dot(p,float2(89.44,65.3)))*1671.22);}
    float2 drops(float2 uv,float scale) {
        float2 g=uv*scale;
        g.y+=.16*_Time.y;
        float2 id=floor(g);
        float f=hash21(id);
        float2 cell=frac(g)-float2(.16+f*.68,.25+.44*frac(f*28.6));
        cell.y*=.64;
        float shape=1-smoothstep(.014,.075,length(cell));
        return cell*shape*smoothstep(.66,.91,f);
    }
    half4 frag(v2f_img i):SV_Target {
        float2 p=i.uv-.5;
        half edge=dot(p,p);
        float2 uv=i.uv;
        if(_RainAmount>.001) {
            uv+=_RainAmount*smoothstep(.025,.26,edge)*(.48*drops(uv,17)+.33*drops(uv+4,32));
        }
        half3 col=tex2D(_MainTex,uv).rgb;
        float2 stepUV=abs(_MainTex_TexelSize.xy)*2.6;
        half3 glow=0;
        [unroll] for(int j=0;j<6;j++) {
            float2 offset=float2(cos(j*1.0472),sin(j*1.0472))*stepUV;
            glow+=max(0,tex2D(_MainTex,uv+offset).rgb-1);
            col=lerp(col,tex2D(_MainTex,uv+p*edge*j*.017).rgb,_Velocity*.12);
        }
        if(_Contact>.5) {
            float2 coord=uv;
            #if UNITY_UV_STARTS_AT_TOP
                if(_MainTex_TexelSize.y<0)coord.y=1-coord.y;
            #endif
            col*=contact(coord);
        }
        col+=glow*.053;
        col*=float3(1.02,1,.98)*(1-edge*.49);
        col=lerp(col,col*float3(.86,.97,1.085),saturate(_RainAmount+_SnowAmount));
        #if defined(UNITY_COLORSPACE_GAMMA)
            col=GammaToLinearSpace(col);
        #endif
        col=max(0,col);
        col*=.93;
        half luma=dot(col,half3(.2126,.7152,.0722));
        col=lerp(luma.xxx,col,.941);
        col+=half3(.003,.005,.007)*(1-smoothstep(0,.21,luma));
        col=saturate((col*(2.51*col+.03))/(col*(2.43*col+.59)+.14));
        #if defined(UNITY_COLORSPACE_GAMMA)
            col=LinearToGammaSpace(col);
        #endif
        return half4(col,1);
    }
    ENDCG
   }
 }
}
