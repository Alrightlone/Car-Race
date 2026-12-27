import * as T from 'three'
import {clamp} from './track.js'
import {canvasTexture} from './assets.js'

import {palette} from './finishes.js'
import {specs} from './race.js'

const rad=Math.PI/180
const axis=new T.Vector3(0,Math.sin(18*rad),Math.cos(18*rad))
function surface(width,height,origin,rotation,offset,map,view=false){
  const geometry=new T.PlaneGeometry(width,height)
  const material=new T.MeshBasicMaterial({map,toneMapped:false})
  if(view){
    material.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        vec2 coords=vMapUv;
        vec2 p=abs(coords-.5)-vec2(.454,.396);
        if(length(max(p*vec2(3.,1.),vec2(0.)))>.104)discard;
        coords.x=1.-coords.x;
        vec3 color=texture2D(map,coords).rgb;
        diffuseColor.rgb=vec3(.016,.024,.03)+.76*color*vec3(.87,.98,1.);
      `)
    }
  }
  const mesh=new T.Mesh(geometry,material)
  mesh.rotation.copy(rotation)
  mesh.position.copy(origin)
  mesh.translateZ(offset)
  return mesh
}

export class Driver {
  constructor(renderer,assets){
    this.renderer=renderer
    const root=this.root=new T.Group()
    const model=assets.models.Cockpit.clone()
    root.add(model)
    this.wheel=model.getObjectByName('Yoke')
    this.base=this.wheel.quaternion.clone()
    this.frame=new T.Group()
    root.add(this.frame)
    this.mats={}
    model.traverse(o=>{
      if(!o.isMesh)return
      const id=o.material.name
      if(!this.mats[id]){
        const mat=o.material.clone()
        mat.side=T.DoubleSide
        if(id==='Cab_Orange'){
          mat.metalness=.43;mat.roughness=.17
        }else if(id==='Cab_Hide'||id==='Cab_Suede'||id==='Cab_Black'){
          mat.envMapIntensity=.33;mat.roughness=.78
        }else if(id==='Cab_Piano'){
          mat.envMapIntensity=.46;mat.roughness=.28
        }else if(id==='Cab_Mint')mat.emissiveIntensity=.79
        else if(id==='Cab_Stitch')mat.emissiveIntensity=.32
        this.mats[id]=mat
      }
      o.material=this.mats[id]
    })
    this.gauge=canvasTexture(768,240,()=>{})
    this.gauge.generateMipmaps=false
    this.gauge.minFilter=T.LinearFilter
    this.gauge.anisotropy=2
    this.rear=new T.WebGLRenderTarget(608,170,{type:T.HalfFloatType})
    this.eye=new T.PerspectiveCamera(25,608/170,.17,310)
    this.eye.rotation.order='YXZ'
    const point=(x,y,z)=>new T.Vector3(x,y,z),rot=(x,y=0)=>new T.Euler(rad*x,rad*y,0,'YXZ')
    this.display=surface(.361,.113,point(-.35,.705,-.585),rot(-20),.0915,this.gauge)
    root.add(this.display)
    const centre=surface(.226,.061,point(-.026,1.228,-.339),rot(7,-11),.0196,this.rear.texture,true)
    root.add(centre)
    for(const side of [-1,1]){
      const panel=surface(.185,.068,point(.962*side,.888,-.596),rot(0),.0052,this.rear.texture,true)
      const uv=panel.geometry.getAttribute('uv')
      for(let i=0;i<uv.count;i++){
        uv.setXY(i,uv.getX(i)*.47+(side<0?.03:.5),.14+uv.getY(i)*.67)
      }
      root.add(panel)
    }
    this.reset(0)
  }
  reset(index,style=0){
    const {base,trim,light}=palette(index,style)
    this.displayColor=style===3?light:trim
    this.index=index;this.boostView=0
    this.root.visible=false
    this.look=this.rack=this.lean=this.pitch=this.bank=this.glance=0
    this.nextRear=-Infinity;this.reading=null
    this.mats.Cab_Orange.color.set(base)
    this.mats.Cab_Stitch.color.set(trim)
    this.mats.Cab_Stitch.emissive.set(trim)
    this.mats.Cab_Mint.color.set(style||index>=3?light:index===0?0x26d9cc:trim)
    this.mats.Cab_Mint.emissive.copy(this.mats.Cab_Mint.color)
  }
  dashboard(race){
    const p=race.player
    const canvas=this.gauge.image,c=canvas.getContext('2d')
    const speed=Math.round(p.v*3.6),rpm=Math.round(p.rpm/8200*36)
    const color=this.displayColor
    c.fillStyle='#06101c';c.fillRect(0,0,768,240)
    c.fillStyle='#1b2b33';c.fillRect(18,14,732,3)
    for(let i=0;i<36;i++){
      c.fillStyle=i>=rpm?'#21323d':i>=30?'#ff4f28':i>=25?'#ffe745':'#7efbd7'
      c.fillRect(23+i*20,30,16,23)
    }
    const text=(s,x,y,font,fill)=>{
      c.textAlign='center';c.fillStyle=fill;c.font=font;c.fillText(s,x,y)
    }
    text(speed,353,150,'italic 800 111px barlow-condensed, sans-serif','#ffffff')
    text('KM/H',351,177,'italic 700 23px barlow, sans-serif','#d6ecf0')
    c.strokeStyle=color;c.lineWidth=5
    c.beginPath();c.roundRect(449,67,87,100,11);c.stroke()
    text(p.gear,493,149,'italic 800 92px barlow-condensed, sans-serif',color)
    text(specs[this.index].name.toUpperCase(),201,95,'italic 900 18px barlow, sans-serif',color)
    text('P'+p.rank+' / '+(8-2*race.gateIndex),206,140,'italic 700 34px barlow,sans-serif','#f2f5fb')
    text(p.brake>.18?'BRAKE':p.boosting?'BOOST':'N₂O',580,103,'italic 900 20px barlow, sans-serif',p.brake>.18?'#ff5136':'#87e7fa')
    c.fillStyle='#2b454f';c.fillRect(545,122,84,11)
    c.fillStyle='#68edfc';c.fillRect(545,122,84*p.boost,11)
    c.fillStyle=color;c.fillRect(33,222,702,4)
    this.gauge.needsUpdate=true
  }
  pose(cam,race,dt,side){
    const {track,player:p}=race,s=p.s,t=track.yaw(s)
    const approach=track.yaw(s+clamp(6+p.v*.26,7,21))-t
    const ahead=Math.atan2(Math.sin(approach),Math.cos(approach))
    const turn=track.curve(s+5)*p.v*p.v
    const damp=(n,v,k)=>n+(v-n)*(1-Math.exp(-k*dt))
    // The cabin follows the wheelbase. The driver's eyes look towards the
    // corner exit, with a separate spring for roll, braking and side glances.
    this.look=damp(this.look,clamp(ahead*.35,-.16,.16)+p.steer*.023,5.5)
    this.glance=damp(this.glance,side,9)
    this.bank=damp(this.bank,clamp(turn*.00088,-.026,.026)+p.steer*.008,5.3)
    this.lean=damp(this.lean,clamp(turn*.0009,-.022,.022),6.4)
    this.pitch=damp(this.pitch,p.brake*.014-p.throttle*.004,6.5)
    this.rack=damp(this.rack,clamp(p.steer*1.42+track.curve(s+2)*13,-1.83,1.83),10)
    const speed=clamp(p.v/71)
    const slope=Math.atan(track.slope(s)/Math.max(.65,1-track.curve(s)*p.x))
    const cabin=this.root
    track.pos(s,p.x,.023+p.alt-.045*p.compression,cabin.position)
    cabin.rotation.set(slope+p.pitch*.64-this.pitch*.38,-t-p.heading,this.bank*.5,'YXZ')
    this.wheel.quaternion.setFromAxisAngle(axis,-this.rack).multiply(this.base)
    const bob=.0014*speed*Math.sin(race.time*33)+.009*p.impact*Math.sin(race.time*46)
    this.frame.position.set(-.35+this.lean,1.12+bob,.202-this.pitch)
    this.frame.rotation.set(-.150-p.pitch*.31+Math.abs(this.glance)*.107-this.pitch,
      -this.look-this.glance*1.14+p.drift*.40,-this.bank*.84,'YXZ')
    cabin.updateMatrixWorld(true)
    this.frame.getWorldPosition(cam.position)
    this.frame.getWorldQuaternion(cam.quaternion)
    cam.aspect=innerWidth/innerHeight
    this.boostView=damp(this.boostView,+(p.boosting||p.pulse>0),6)
    const fov=62+2.4*speed+this.boostView*1.5
    cam.fov=cam.aspect<1.24?Math.min(92,Math.atan(Math.tan(fov*rad/2)*1.24/cam.aspect)*2/rad):fov
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
  }
  draw(scene,race,eco){
    const now=performance.now()
    const p=race.player
    const state=[Math.round(p.v*3.6),p.gear,p.rank,race.gateIndex,Math.round(p.rpm/8200*36),Math.round(p.boost*84),p.boosting,p.brake>.18].join('/')
    if(state!==this.reading){
      this.dashboard(race)
      this.reading=state
    }
    if(now>=this.nextRear){
      const {track,player:p}=race
      const {eye,renderer}=this
      track.pos(p.s-2.43,p.x,1.17+p.alt,eye.position)
      eye.rotation.set(-.067-Math.atan(track.slope(p.s-2.43)),Math.PI-track.yaw(p.s-2.43)-p.heading*.64,0)
      const prev=renderer.getRenderTarget(),old=renderer.shadowMap.autoUpdate
      renderer.shadowMap.autoUpdate=false
      try{
        renderer.setRenderTarget(this.rear)
        renderer.render(scene,eye)
      }finally{
        renderer.setRenderTarget(prev);renderer.shadowMap.autoUpdate=old
      }
      this.nextRear=now+(eco?110:58)
    }
  }
}
