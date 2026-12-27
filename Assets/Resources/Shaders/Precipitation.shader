Shader "Mistline/Precipitation" {
    Properties {
        _Mode("Rain, snow, or mist",Float) = 0
        _Density("Intensity",Range(0,1)) = 0
        _CameraVelocity("Camera velocity",Vector) = (0,0,0,0)
    }
    SubShader {
        Tags { "Queue"="Transparent+5" "RenderType"="Transparent" "IgnoreProjector"="True" }
        Cull Off ZWrite Off ZTest LEqual
        Blend SrcAlpha OneMinusSrcAlpha
        Pass {
            CGPROGRAM
            #pragma target 3.0
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"

            float _Mode, _Density;
            float3 _CameraVelocity;
            struct InputData {
                float4 vertex : POSITION;
                float2 uv : TEXCOORD0;
                half4 color : COLOR;
            };
            struct Varyings {
                float4 pos : SV_POSITION;
                float2 uv : TEXCOORD0;
                half4 color : COLOR;
            };

            Varyings vert(InputData v) {
                Varyings o;
                o.uv = v.uv * 2.0 - 1.0;
                if (_Mode > 1.5) {
                    o.pos = UnityObjectToClipPos(v.vertex);
                    o.color = v.color;
                    o.color.a *= smoothstep(.85, 2.85, o.pos.w);
                    return o;
                }
                // Wrap fixed seeds through a world-axis-aligned box. No rotation
                // or velocity is inherited from the chase camera.
                float snow = _Mode;
                float3 seed = frac(v.vertex.xyz + snow * float3(.21,.49,.63));
                float vary = frac(dot(seed, float3(53.3,43.7,19.2)));
                float size = frac(dot(seed, float3(16.2,7.7,41.1)));
                float time = _Time.y;
                float3 velocity = lerp(float3(1.7, -7.3 - 3.5 * vary, .64),
                                       float3(1.31, -.78 - 1.06 * vary, .44), snow);
                float3 drift = velocity * time;
                if (snow > .5) {
                    float2 angle = time * float2(1.7,1.18) + seed.zy * 47.2;
                    drift.xz += .52 * sin(angle);
                    velocity.xz += float2(.884,.614) * cos(angle);
                }
                const float3 extent = float3(46,26,46);
                float3 relative = (frac(seed + (drift - _WorldSpaceCameraPos) / extent + .5) - .5) * extent;
                float3 eye = mul((float3x3)UNITY_MATRIX_V,relative);
                float3 movement = mul((float3x3)UNITY_MATRIX_V,velocity - _CameraVelocity);
                float depth = max(.15,-eye.z);
                float2 projected = movement.xy + eye.xy * (movement.z / depth);
                float speed = length(projected);
                float2 axis = speed > .001 ? projected / max(speed,.001) : float2(0,1);
                float2 across = float2(-axis.y,axis.x);
                // A finite shutter projects the true relative velocity. Limit
                // the nearest streaks so the centreline stays legible at speed.
                float px = 2.0 * depth / (_ScreenParams.y * abs(UNITY_MATRIX_P._m11));
                float radius = max(px * .88, lerp(.004 + .004 * size, .012 + .024 * size, snow));
                float halfLength = radius + min(.31, speed * lerp(.0087,.00168,snow));
                eye.xy += axis * (o.uv.y * halfLength) + across * (o.uv.x * radius);
                o.pos = mul(UNITY_MATRIX_P, float4(eye,1.0));
                float visibility = smoothstep(1.25,3.65,depth) * (1.0 - smoothstep(16,22,length(relative)));
                visibility *= 1.0 - smoothstep(10.8,12.9,abs(relative.y));
                float intensity = lerp(.25,.74,snow) * lerp(.54,1.0,size);
                o.color = half4(lerp(float3(.65,.75,.82),float3(.89,.94,.99),snow),
                                intensity * visibility * _Density);
                return o;
            }

            half4 frag(Varyings i) : SV_Target {
                float r2 = dot(i.uv,i.uv);
                half4 c = i.color;
                if (_Mode > 1.5) {
                    float2 p = i.uv;
                    float swirl = .5 + .5 * sin(7*p.x + 3*p.y) * cos(9*p.y - 5*p.x);
                    c.a *= saturate(1-r2) * saturate(1-r2) * (.43 + .57 * swirl);
                } else {
                    float feather = 1.0 - smoothstep(.04,1.0,r2);
                    c.a *= feather * lerp(.78 + .22 * i.uv.y, 1.0, _Mode);
                }
                return c;
            }
            ENDCG
        }
    }
    Fallback Off
}
