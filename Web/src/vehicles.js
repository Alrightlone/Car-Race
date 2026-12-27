import * as T from 'three'
import {canvasTexture} from './assets.js'

const paints=[0xff4511,0xe9eff4,0x075eee]
const liveries=[0,0x0babb6,0xffbd0c,0xe7ebf1,0x7d38eb,0xd40d32,0x137aff,0x82cb20]
let aoTexture,haloMap
function carShadow(){
  if(!aoTexture)aoTexture=canvasTexture(256,512,(c,w,h)=>{
    for(let [left,top,blur,a] of [[42,46,23,.7],[50,52,9,.96],[57,61,3,1]]){
      c.filter='blur('+blur+'px)';c.fillStyle='rgba(0,0,0,'+a+')'
      c.beginPath();c.roundRect(left,top,w-left*2,h-top*2,32);c.fill()
    }
    c.filter='blur(3px)';c.fillStyle='#000'
    for(let x of [51,205])for(let y of [139,373]){
      c.beginPath();c.ellipse(x,y,16,21,0,0,7);c.fill()
    }
  })
  let shadow=new T.Mesh(new T.PlaneGeometry(3.1,6.2),new T.MeshBasicMaterial({map:aoTexture,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,toneMapped:false}))
  shadow.rotation.x=-Math.PI/2
  shadow.position.y=.014
  return shadow
}
export function halo(color,w,h,opacity){
  if(!haloMap)haloMap=canvasTexture(128,128,c=>{
    let g=c.createRadialGradient(64,64,0,64,64,64)
    ;[[0,1],[.065,.9],[.2,.42],[.5,.105],[1,0]].forEach(([r,a])=>g.addColorStop(r,'rgba(255,255,255,'+a+')'))
    c.fillStyle=g;c.fillRect(0,0,128,128)
  })
  let sprite=new T.Sprite(new T.SpriteMaterial({map:haloMap,transparent:true,depthWrite:false,opacity,color,blending:T.AdditiveBlending,toneMapped:false}))
  sprite.scale.set(w,h,1)
  return sprite
}
export function vehicle(assets,model,id=0){
  const root=new T.Group(),body=assets.models['car'+model].clone(),wheels=[],brakes=[],lamps=[],jets=[]
  const mats=new Map()
  body.traverse(n=>{
    if(/^Wheel(F|R)[LR]$/.test(n.name))wheels.push({node:n,base:n.quaternion.clone(),front:n.name[5]==='F'})
    if(!n.isMesh)return
    n.castShadow=true;n.receiveShadow=true
    const key=n.material.name
    if(!mats.has(key)){
      let old=n.material,m=old.clone()
      if(key==='Car_Paint'){
        if(!m.isMeshPhysicalMaterial)m=new T.MeshPhysicalMaterial()
        m.color.set(id?liveries[id]:paints[model])
        m.metalness=.48;m.roughness=.19;m.clearcoat=1;m.clearcoatRoughness=.06
      }
      if(key==='Car_Glass'){
        m.color.set(0x101c29);m.metalness=.48;m.roughness=.085
        m.transparent=false;m.opacity=1
        if(m.isMeshPhysicalMaterial){m.transmission=0;m.clearcoat=.6}
      }
      if(key==='Car_LED'){m.emissive.set(0xd4ebff);m.emissiveIntensity=5.8}
      if(key==='Car_Tail'){m.emissive.set(0xff0801);m.emissiveIntensity=2.4}
      if(key==='Car_Stop'){m.emissive.set(0xff0902);m.emissiveIntensity=.2;brakes.push(m)}
      if(/Rubber|Interior/.test(key)){m.envMapIntensity=.52;m.roughness=.7}
      if(/Chrome|Alloy|Steel/.test(key)){m.envMapIntensity=1.42}
      m.name=key
      mats.set(key,m)
    }
    n.material=mats.get(key)
  })
  for(let side of [-1,1]){
    let head=halo(0xc7e9ff,.74,.46,.43)
    head.position.set(side*[.675,.67,.71][model],[.606,.653,.584][model],[-2.135,-2.258,-2.08][model])
    let line=halo(0xdbf6ff,1.48,.075,.52); line.position.copy(head.position)
    let tail=halo(0xff1b06,.95,.38,.33)
    tail.position.set(side*[.667,.69,.704][model],[.731,.7,.69][model],[2.232,2.35,2.2][model]);lamps.push(tail)
    let jet=halo(0x54caef,.44,.54,.9)
    jet.position.set(side*[.647,.627,.156][model],.301,[2.26,2.36,2.24][model]);jet.visible=false;jets.push(jet)
    body.add(head,line,tail,jet)
  }
  root.add(body,carShadow())
  const rx=new T.Quaternion(),ry=new T.Quaternion(),X=new T.Vector3(1,0,0),Y=new T.Vector3(0,1,0)
  let spin=0
  const animate=(c,dt)=>{
    spin=(spin-c.v*dt/.346)%(Math.PI*2)
    rx.setFromAxisAngle(X,spin);ry.setFromAxisAngle(Y,-c.steer*.255)
    for(let wheel of wheels){
      wheel.node.quaternion.copy(wheel.base).premultiply(rx)
      if(wheel.front)wheel.node.quaternion.premultiply(ry)
    }
    const b=c.brake
    for(let mat of brakes)mat.emissiveIntensity=.32+5*b
    for(let mesh of lamps)mesh.material.opacity=.33+b*.52
    for(let jet of jets){jet.visible=c.boosting;jet.material.opacity=.72+Math.random()*.27}
    body.rotation.z=(c.steer*.032+c.drift*.035)*Math.min(1,c.v/20)
    body.rotation.x=c.throttle*.008-b*.016
  }
  return {root,body,animate}
}

// A moving wide-angle reflection probe. Project its view into the top coat
// and rear glazing and let the filtered environment cover the other angles.
export class Reflections{
  constructor(){
    this.target=new T.WebGLRenderTarget(384,256,{type:T.HalfFloatType})
    this.camera=new T.PerspectiveCamera(107,1.5,.34,105)
    this.matrix=new T.Matrix4()
    this.active={value:0}
  }
  attach(car){
    car.body.traverse(n=>{
      if(!n.isMesh||!['Car_Glass','Car_Paint'].includes(n.material.name))return
      const mat=n.material
      const glass=mat.name==='Car_Glass'
      mat.onBeforeCompile=s=>{
        s.uniforms.viewProbe={value:this.target.texture}
        s.uniforms.probeMatrix={value:this.matrix}
        s.uniforms.probeMix=this.active
        s.uniforms.glazing={value:glass?1:0}
        s.fragmentShader='uniform sampler2D viewProbe;uniform mat4 probeMatrix;uniform float probeMix,glazing;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
          vec3 eye=normalize(vViewPosition);
          vec3 reflectionR=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
          vec4 pr=probeMatrix*vec4(reflectionR,0.);
          vec2 at=pr.xy/max(.001,pr.w);
          vec3 live=texture2D(viewProbe,.5+.5*clamp(at,vec2(-1.),vec2(1.))).rgb;
          float mask=(1.-smoothstep(.69,1.,max(abs(at.x),abs(at.y))))*step(.01,pr.w)*probeMix;
          float grazing=pow(1.-clamp(dot(normal,eye),0.,1.),3.);
          outgoingLight*=mix(vec3(1.),vec3(mix(.88,.5,glazing)),mask);
          outgoingLight+=live*mask*(.043+.08*glazing+grazing*.31);
          #include <opaque_fragment>
        `)
      }
      mat.customProgramCacheKey=()=> 'mistline-reflection-'+mat.name
    })
  }
  update(renderer,scene,vehicle,enabled){
    this.active.value=+enabled
    if(!enabled)return
    const cam=this.camera
    cam.position.copy(vehicle.position)
    cam.position.y+=1.35
    cam.rotation.set(.84,vehicle.rotation.y,0,'YXZ')
    cam.updateMatrixWorld()
    this.matrix.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
    const old=renderer.shadowMap.autoUpdate
    renderer.shadowMap.autoUpdate=false
    vehicle.visible=false
    renderer.setRenderTarget(this.target)
    renderer.render(scene,cam)
    renderer.setRenderTarget(null)
    vehicle.visible=true
    renderer.shadowMap.autoUpdate=old
  }
}
