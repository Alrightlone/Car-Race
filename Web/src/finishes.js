import * as T from 'three'
// The Blender exports use metres with the nose at -Z and the ground at Y = 0.
// Small variations in headlight, exhaust and axle positions matter in chase view.
export const garageCars=[
  {id:'vesper',type:'均衡型 · 双涡轮 V8 · 后轮驱动',base:'#ff4511',trim:'#ff793e',light:'#d4ebff',
    head:[.675,.606,-2.135],tail:[.667,.731,2.232],jet:[.647,.301,2.26],radius:[.346,.346]},
  {id:'strada',type:'操控型 · 水平对置六缸 · 四轮驱动',base:'#e9eff4',trim:'#efbd68',light:'#d4ebff',
    head:[.67,.653,-2.258],tail:[.69,.7,2.35],jet:[.627,.301,2.36],radius:[.346,.346]},
  {id:'apex',type:'极速型 · 自然吸气 V10 · 后轮驱动',base:'#075eee',trim:'#ceff30',light:'#d4ebff',
    head:[.71,.584,-2.08],tail:[.704,.69,2.2],jet:[.156,.301,2.24],radius:[.346,.346]},
  {id:'gallardo',type:'兰博基尼 · 5.2 L V10 · 四轮驱动',base:'#a5eb1a',trim:'#b5f31c',light:'#dcf2ff',
    head:[.697,.557,-1.924],tail:[.623,.783,2.07],jet:[.612,.333,2.119],radius:[.322,.322]},
  {id:'458',type:'法拉利 · 4.5 L V8 · 后轮驱动',base:'#ef1018',trim:'#ffb42e',light:'#e4f6ff',
    head:[.76,.61,-1.91],tail:[.745,.877,2.138],jet:[.127,.337,2.267],radius:[.358,.358]},
  {id:'noctis',type:'暗夜装甲 · 双涡轮 V8 · 四轮驱动',base:'#292e35',trim:'#d5854b',light:'#ffb553',
    head:[.79,.544,-2.28],tail:[.79,.744,2.278],jet:[.204,.512,2.372],radius:[.368,.390]},
  {id:'arc',type:'能量回收 · V6 混动 · 四轮驱动',base:'#b10b23',trim:'#f6b33c',light:'#7ef7ff',
    head:[.72,.60,-2.055],tail:[.713,.735,2.19],jet:[.08,.386,2.34],radius:[.356,.375]}
]
export const finishes=[
  {id:'stock',name:'原厂车漆',short:'原厂'},
  {id:'shadow',name:'暗夜装甲',short:'暗夜',base:'#20252d',second:'#474e59',trim:'#ff9b37',light:'#ffb252'},
  {id:'westlake',name:'西湖大学',short:'西湖',base:'#00498f',second:'#f4faff',trim:'#f18b1c',light:'#d0eeff'},
  {id:'reactor',name:'钢铁侠 · 反应堆',short:'钢铁侠',base:'#b30417',second:'#fdb63e',trim:'#ffc55e',light:'#7afaff'},
  {id:'wind',name:'原神 · 风之诗',short:'原神风',base:'#00a69e',second:'#ecfff9',trim:'#ffcd6b',light:'#82ffe5'},
  {id:'storm',name:'原神 · 雷之影',short:'原神雷',base:'#301071',second:'#b86aff',trim:'#f9c764',light:'#e3bfff'}
]
export const palette=(model,style)=>style?finishes[style]:garageCars[model]

// Object-space paint stays bonded to each panel, including on models without UVs.
// Keep the base layer beneath the physical clearcoat and the live reflection probe.
const functions=`
  varying vec3 panelPos;
  uniform float scheme;
  uniform vec3 lacquer, piping;
  float edgeAA(float d){float e=max(.001,fwidth(d)*.6);return 1.-smoothstep(-e,e,d);}
  float band(float d,float w){return edgeAA(abs(d)-w);}
  float star(vec2 uv,float r){
    vec2 t=sqrt(abs(uv)*vec2(1.,.72));
    return edgeAA(t.x+t.y-sqrt(r));
  }
  vec3 livery(vec3 base){
    if(scheme<.5)return base;
    float x=abs(panelPos.x),y=panelPos.y,z=panelPos.z;
    float shoulder=x-.45*y;
    vec3 col=base;
    if(scheme<1.5){
      float cut=shoulder-.13*abs(z+.18);
      col=mix(base,lacquer,edgeAA(.24-cut)*.82);
      col=mix(col,piping,max(band(cut-.23,.006),band(y-.213,.013)*.9));
      col=mix(col,lacquer,band(x-.18,.105)*.58);
    }else if(scheme<2.5){
      // Two tapered arcs and a split orange racing stripe, in Westlake colours.
      float wave=y-.43-.23*sin(z*1.5-.75);
      float flank=smoothstep(.52,.84,x);
      col=mix(col,lacquer,flank*band(wave,.104+.068*sin(z*1.5+.1)));
      col=mix(col,piping,flank*band(wave+.186,.032));
      col=mix(col,lacquer,band(x-.14,.058));
      col=mix(col,piping,band(x-.056,.022));
    }else if(scheme<3.5){
      float plate=shoulder+.23*abs(z+.64);
      col=mix(base,lacquer,band(plate-.85,.092));
      col=mix(col,piping,band(plate-.695,.012));
      col=mix(col,lacquer,band(x-.43-.17*z,.038));
      col=mix(col,vec3(.19,1.,1.2),band(x-.43-.17*z-.064,.008));
    }else if(scheme<4.5){
      float eddy=y-.49+.16*cos(z*2.4-.3)-.19*z;
      float ribbon=x-.526-.15*cos(z*2.6);
      col=mix(col,lacquer,edgeAA(ribbon));
      col=mix(col,piping,band(ribbon-.043,.014));
      float side=smoothstep(.68,.86,x);
      col=mix(col,lacquer,side*edgeAA(eddy));
      col=mix(col,piping,side*band(eddy-.047,.012));
      float spark=max(star(vec2(x-.26,z+1.55),.114),star(vec2(x-.14,z+1.39),.054));
      col=mix(col,piping,max(spark,side*star(vec2(z+.43,y-.55),.151)));
    }else{
      float zig=abs(fract(z*.83+y*.48)-.5);
      float slash=shoulder-.34-.48*zig;
      col=mix(base,lacquer,band(slash,.115));
      col=mix(col,piping,band(slash-.148,.011));
      col=mix(col,lacquer,band(x-.073-.18*zig,.027));
      col=mix(col,piping,star(vec2(x-.29,z+1.42),.119));
    }
    return col;
  }
`
export function coat(mat){
  const scheme={value:0},lacquer={value:new T.Color()},piping={value:new T.Color()}
  mat.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{scheme,lacquer,piping})
    s.vertexShader='varying vec3 panelPos;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npanelPos=position;')
    s.fragmentShader=functions+s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb=livery(diffuseColor.rgb);')
  }
  mat.customProgramCacheKey=()=> 'mistline-livery'
  return (style,colors)=>{
    scheme.value=style
    lacquer.value.set(colors.second||colors.base)
    piping.value.set(colors.trim)
    mat.color.set(colors.base)
    const satin=style===1||colors.id==='noctis'
    mat.metalness=satin?.62:.48
    mat.roughness=satin?.38:.19
    mat.clearcoat=satin?.55:1
    mat.clearcoatRoughness=satin?.22:.06
  }
}
