import * as T from 'three'
import {Track} from './track.js'
import {giza,buildGiza} from './giza.js'
import {london,buildLondon} from './london.js'
import {kamakura,buildKamakura} from './kamakura.js'
import {neon} from './neon.js'
import {orbit} from './orbit.js'
import {sceneOptics} from './optics.js'

export const locations=[
  {id:'yungu',name:'云谷环线',location:'西湖大学 · 云谷校区',code:'YUNGU',tag:'校园巡回',detail:'大半径弯道与长直道'},
  {id:'valley',name:'雾岭环线',location:'雾岭公路 · 山巅赛段',code:'MISTLINE',tag:'山地耐力',detail:'湖畔、斜拉桥和山口'},
  {...giza,location:'埃及 · 吉萨高原',code:'GIZA',tag:'沙漠高速',detail:'金字塔群、绿洲与赤岩山口',build:buildGiza,
    fog:0xebc79b,density:.00121,key:[1,.58,.45],sun:0xffdb9f,energy:3.95,sky:0xcee2ff,ambient:1.49,bounce:0xd7a671,wet:0},
  {...london,location:'英国 · 伦敦街头',code:'LONDON',tag:'雨后街道',detail:'大本钟、伦敦眼与塔桥',build:buildLondon,
    fog:0x9eb4c5,density:.00177,key:[.62,.54,.34],sun:0xffddb0,energy:2.76,sky:0xe2ecfe,ambient:1.75,bounce:0x847a76,wet:.85},
  {...kamakura,location:'日本 · 镰仓海岸',code:'KAMAKURA',tag:'沿海竞速',detail:'海岸电车、参道和樱花街',build:buildKamakura,
    fog:0xb7d4e6,density:.00143,key:[-.67,.56,-.67],sun:0xffe3bc,energy:3.52,sky:0xd7e8ff,ambient:1.72,bounce:0xc6aa91,wet:0},
  neon,orbit
]

// Redistribute the closed spline by distance so AI and player share the
// exact same positions, in metres, even through the start/finish seam.
export function destinationTrack(def){
  const curve=new T.CatmullRomCurve3(def.points.map(([x,z,y])=>new T.Vector3(x,y,z)),true,'centripetal')
  curve.arcLengthDivisions=16000
  const length=curve.getLength(),n=Math.round(length/.7)
  const points=Array.from({length:n},(_,i)=>curve.getPointAt(i/n).toArray())
  const sections=def.sections.map(([u,name])=>({at:u*length,name}))
  return new Track({route:{points,length,step:length/n,widths:new Array(n).fill(def.width),sections,destination:def}})
}
function skyDome(def,images,sunDir){
  const wall=new T.Mesh(new T.SphereGeometry(1,48,24),new T.ShaderMaterial({
    uniforms:{clouds:{value:images.horizon},overcast:{value:images.overcast},sun:{value:sunDir},
      haze:{value:new T.Color(def.fog)},styleID:{value:def.id==='giza'?0:def.id==='london'?1:2}},
    side:T.BackSide,depthWrite:false,depthTest:false,
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position.z=gl_Position.w;
      }`,
    fragmentShader:`
      varying vec3 ray;
      uniform sampler2D clouds,overcast;
      uniform vec3 sun,haze;
      uniform int styleID;
      void main(){
        vec3 r=normalize(ray);
        vec2 uv=vec2(.5+atan(r.z,r.x)*.15915494,.5+asin(clamp(r.y,-.9999,.9999))*.3183099);
        vec3 clear=texture2D(clouds,uv).rgb;
        vec3 mist=texture2D(overcast,uv).rgb;
        float v=max(.0,r.y);
        float dist=1.-clamp(dot(sun,r),.0,1.);
        float contrast=smoothstep(.20,.64,clear.r);
        vec3 rgb;
        if(styleID==0){
          rgb=mix(vec3(.038,.224,.511),haze,exp(-4.8*v));
          rgb+=vec3(.64,.54,.37)*contrast*.31;
        }else if(styleID==1){
          rgb=mix(clear*vec3(.63,.86,1.03),mist*vec3(.84,1.,1.14),.56);
          rgb*=.92+.38*contrast;
        }else{
          rgb=mix(clear*vec3(.56,1.,1.54),vec3(1.31,1.22,1.08),.65*contrast);
        }
        rgb=mix(rgb,haze,exp(-13.*v));
        rgb+=vec3(1.,.73,.47)*(.19*exp(-dist*8.)+.54*exp(-dist*100.)+14.*exp(-dist*11000.));
        gl_FragColor=vec4(rgb,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  wall.frustumCulled=false;wall.renderOrder=-110
  return wall
}
export function destinationScene(scene,track,assets,sun){
  const loc=track.destination
  const dir=new T.Vector3(...loc.key).normalize()
  if(!loc.customSky)scene.add(skyDome(loc,assets.images,dir))
  scene.fog=new T.FogExp2(loc.fog,loc.density)
  const hemi=scene.children.find(o=>o.isHemisphereLight)
  hemi.color.set(loc.sky);hemi.groundColor.set(loc.bounce);hemi.intensity=loc.ambient
  sun.color.set(loc.sun);sun.intensity=loc.energy
  // The campus shaders expect an AO/height field. Outside campus the road
  // is lit from the regular shadow map and this neutral one-pixel substitute.
  const atlas=new T.DataTexture(new Uint8Array([0,255,0,0]),1,1)
  atlas.needsUpdate=true
  const kit={shared:{lightAtlas:{value:atlas},sunset:{value:0}}}
  const optics=sceneOptics(kit,new Map())
  if(loc.id==='neon')kit.shared.sunset.value=1
  kit.shared.sunVec.value.copy(dir);kit.shared.wetness.value=loc.wet
  const update=loc.build(scene,track,assets)
  return {kit,optics,update,dir}
}
