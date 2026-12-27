import {stuntScene} from './stunts.js'
import {Driver} from './driver.js'
import {destinationScene} from './destinations.js'
import {spraySystem} from './details.js'
import {courseMarkers} from './markers.js'
import {FinishPass} from "./finish-pass.js"
import * as T from 'three'
import {sky,cubeLighting} from './stage.js'
import {vehicle,halo,Reflections} from './vehicles.js'
import {landscape} from './landscape.js'
import {road} from './road.js'
import {clamp} from './track.js'

export class World{
  constructor(renderer,track,assets,campus=null){
    this.renderer=renderer;this.track=track;this.assets=assets
    this.post=new FinishPass(renderer)
    this.cam=new T.PerspectiveCamera(60,1,.08,920)
    const scene=this.scene=new T.Scene()
    this.campus=campus
    this.after=false;this.evening=false
    if(!track.gp)scene.add(sky(assets.images.lake,false))
    scene.fog=new T.FogExp2(0xb7c5cc,.0045)
    const sun=this.sun=new T.DirectionalLight(0xffe4ba,3.35)
    sun.position.set(47,65,-32)
    sun.castShadow=true
    sun.shadow.mapSize.set(2048,2048)
    Object.assign(sun.shadow.camera,{left:-41,right:41,top:41,bottom:-41,near:3,far:176})
    sun.shadow.bias=-.00024;sun.shadow.normalBias=.021;sun.shadow.radius=1.4
    scene.add(sun,sun.target,new T.HemisphereLight(0xdbe6ff,0xc1c5cf,1.64))
    const start=track.pos(16,0,1.14)
    if(campus){
      this.spray=spraySystem(scene)
      this.cam.far=3400
      scene.fog.density=.0027
      scene.add(campus.group)
      this.lane=courseMarkers(track,scene,assets,campus.kit)
      this.props=campus.prepareRace(track)
      this.props(true)
      this.cam.position.copy(start)
      campus.frame(this.cam,0,false)
      this.hemi=scene.children.find(m=>m.isHemisphereLight)
    }else if(track.destination){
      this.cam.far=1900
      this.cam.position.copy(start)
      this.surroundings=destinationScene(scene,track,assets,sun)
      this.lane=courseMarkers(track,scene,assets,this.surroundings.kit)
      this.surroundings.update(0,this.cam,false,0)
      sun.position.copy(start).addScaledVector(this.surroundings.dir,84)
      sun.target.position.copy(start)
      this.lane.update({s:0,v:0,grip:28},false)
      if(track.destination.wet)this.spray=spraySystem(scene)
    }else{
      this.land=landscape(scene,track,assets)
      this.lane=road(scene,track,assets)
      this.land(start,true);this.lane(start)
    }
    this.capture=cubeLighting(scene,renderer,start)
    scene.environmentIntensity=.84
    this.stunts=stuntScene(scene,track)
    this.probe=new Reflections()
    this.cars=[]
    this.driver=new Driver(renderer,assets)
    scene.add(this.driver.root)
    this.lights=track.gp?this.lane.lights:[]
    if(!track.gp)for(let k=-2;k<=2;k++){
      let lamp=new T.Mesh(new T.SphereGeometry(.195,12,8),new T.MeshBasicMaterial({color:0x2d343b}))
      lamp.position.copy(track.pos(-.21,k*.643,5.147))
      scene.add(lamp);this.lights.push(lamp)
    }
    this.bendPitch=0
    this.smoke=[]
    for(let i=0;i<44;i++){
      let puff=halo(0xc6c6c6,1,1,.3)
      puff.material.blending=T.NormalBlending
      puff.visible=false
      this.smoke.push(puff);scene.add(puff)
    }
    this.smokeId=0
    this.zoom=0;this.tilt=0
  }
  // Only one circuit is resident. Keep shared source models/textures for the
  // next race and release render targets, custom geometry and shadow maps.
  dispose(){
    const resources=new Set(),shared=new Set(Object.values(this.assets.images))
    for(const source of Object.values(this.assets.models))source.traverse(o=>{
      if(o.geometry)shared.add(o.geometry)
      if(o.material){
        shared.add(o.material)
        for(const v of Object.values(o.material))if(v?.isTexture)shared.add(v)
      }
    })
    const release=object=>object.traverse(o=>{
      if(o.geometry)resources.add(o.geometry)
      if(o.isInstancedMesh)resources.add(o)
      for(const mat of [o.material].flat().filter(Boolean)){
        resources.add(mat)
        for(const value of Object.values(mat))if(value?.isTexture)resources.add(value)
        for(const item of Object.values(mat.uniforms||{}))if(item?.value?.isTexture)resources.add(item.value)
      }
    })
    for(const obj of [this.scene,this.post.scene,this.post.gather])release(obj)
    for(const car of this.pool?.values()||[])release(car.root)
    for(const item of resources)if(!shared.has(item))item.dispose?.()
    for(const rt of [this.driver.rear,this.capture,this.probe.target,this.post.target,this.post.halo])rt.dispose()
    this.sun.shadow.dispose()
    this.surroundings?.optics.dispose();this.campus?.optics.dispose()
  }
  reset(race,style=0){
    this.props?.(true)
    this.driver.reset(race.player.model,style)
    for(let c of this.cars)this.scene.remove(c.root)
    if(!this.pool)this.pool=new Map()
    this.cars=race.cars.map(c=>{
      let key=c.model+'-'+c.id
      if(!this.pool.has(key)){
        let car=vehicle(this.assets,c.model,c.id)
        if(c.id===0)this.probe.attach(car)
        this.pool.set(key,car)
      }
      let model=this.pool.get(key)
      if(!c.id)model.setPaint(style)
      this.scene.add(model.root)
      return model
    })
    this.smoke.forEach(p=>p.visible=false)
    this.zoom=0;this.tilt=0;this.bendPitch=0
  }
  updateSmoke(dt,p){
    if(!p.air&&!p.ramp&&(p.skid>.45||p.impact>.08)&&p.v>7){
      for(let side of [-1,1]){
        let puff=this.smoke[this.smokeId++%this.smoke.length]
        puff.visible=true
        puff.position.copy(this.track.pos(p.s-1.6,p.x+side*.82,.16))
        puff.userData.life=.65;puff.userData.strength=Math.max(p.skid,p.impact)
      }
    }
    for(let puff of this.smoke)if(puff.visible){
      let remaining=puff.userData.life-=dt
      if(remaining<=0){puff.visible=false;continue}
      puff.scale.setScalar(.41+(.65-remaining)*3.4)
      puff.position.y+=dt*.57
      puff.material.opacity=.48*remaining*puff.userData.strength
    }
  }
  render(race,dt,mode,rear,eco,countdown=0,glance=0){
    this.driver.root.visible=false
    const {cam,scene,track,sun}=this,p=race.player,s=p.s
    this.stunts(race,eco)
    for(let c of race.cars){
      let obj=this.cars[c.id],gap=race.gap(p,c)
      let visible=c===p?mode!==1&&mode!==3&&!rear:Math.abs(gap)<270&&c.s<race.laps*track.length+210
      visible=visible&&!c.out
      obj.root.visible=visible
      if(!visible)continue
      track.pos(c.s,c.x,.023+c.alt,obj.root.position)
      let slope=track.slope(c.s)/(1-track.curve(c.s)*c.x)
      obj.root.rotation.set(Math.atan(slope),-track.yaw(c.s)-c.heading,0,'YXZ')
      obj.animate(c,dt)
    }
    if(track.gp)this.lane.update(p,this.showLine&&!rear)
    else{
      this.land(this.cars[0].root.visible?this.cars[0].root.position:track.pos(s),eco)
      this.lane(track.pos(s))
    }
    this.updateSmoke(dt,p)
    this.spray?.(race,dt,!eco&&(this.after||this.evening||track.destination?.wet>0),this.evening||track.destination?.id==='neon',this.renderer)
    this.lights.forEach((lamp,k)=>{
      const color=countdown>0?(Math.abs(k-2)>=Math.ceil(countdown)-1?0xff1b0a:0x141517):race.time<3?0x75ff2c:0x131616
      lamp.material.color.setHex(color).multiplyScalar(2.85)
    })
    const focus=track.pos(s+16,0,0)
    sun.castShadow=!eco
    sun.target.position.copy(focus)
    sun.position.copy(focus).add(new T.Vector3(47,65,-32))
    this.zoom+=((p.boosting||p.pulse>0?1:0)-this.zoom)*(1-Math.exp(-dt*7))
    this.tilt+=((p.steer*.024+track.curve(s)*p.v*.031)-this.tilt)*(1-Math.exp(-dt*5.7))
    const shake=(Math.random()-.5)*(p.impact*.24+.006*p.v/50)
    const f=clamp(p.v/74)
    let look
    let dist=mode===2?9.1:6.53
    let ht=mode===2?4.25:2.39
    if(track.gp&&mode===0){dist=7.06;ht=2.72}
    if(rear){
      track.pos(s-.18,p.x,1.68,cam.position)
      look=track.pos(s-16,p.x*.8,1.28)
    }else if(mode===1||mode===3){
      track.pos(s+1.37,p.x,1.18,cam.position)
      look=track.pos(s+19,p.x*.74+p.heading*4,1.04)
    }else{
      dist+=f*.57+this.zoom*.41
      track.pos(s-dist,p.x*.96-p.heading*.59,ht+shake,cam.position)
      look=track.pos(s+5.6,p.x*.87+p.heading*1.75,mode===2?.28:.42)
      let lift=track.pos(s,p.x).y
      cam.position.y=clamp(cam.position.y,lift+ht-1.1,lift+ht+1.1)
    }
    if(track.gp&&!rear&&mode!==1&&mode!==3){
      const margin=track.halfWidth(s-dist)-.46
      const offset=clamp(p.x*.92-p.heading*.59,-margin,margin)
      track.pos(s-dist,offset,ht+shake,cam.position)
      // Look through the exit gradually. Do not jerk the camera on a new steering sample.
      const center=track.pos(s,p.x,0)
      const turn=clamp(Math.abs(track.curve(s+12))*42,0,1)
      this.bendPitch+=(turn-this.bendPitch)*(1-Math.exp(-dt*4.5))
      const bend=this.bendPitch
      const range=Math.hypot(cam.position.x-center.x,cam.position.z-center.z)
      cam.position.y+=bend*.37
      look.x=center.x+(look.x-center.x)*.29
      look.z=center.z+(look.z-center.z)*.29
      look.y=center.y+(mode===2?1.33:1.10)+bend*.18+(1-clamp(range/dist))*.33
      if(mode===2)look.y-=.42
    }
    // Follow the jump, keeping the landing zone in frame over the crest.
    const headCam=rear||mode===3
    cam.position.y+=p.alt*(headCam?1:.85)-.13*p.compression
    look.y+=headCam?p.alt+(rear?-1:1)*p.pitch*4:p.alt*.57
    cam.lookAt(look);cam.rotateZ(-this.tilt+shake*.026)
    cam.aspect=innerWidth/innerHeight
    let fov=(mode===3?67:54)+f*8+this.zoom*6
    cam.fov=cam.aspect<1.18?Math.min(94,2*Math.atan(Math.tan(fov*Math.PI/360)*1.18/cam.aspect)*180/Math.PI):fov
    cam.updateProjectionMatrix()
    const inside=mode===1&&!rear
    if(inside)this.driver.pose(cam,race,dt,glance)
    if(this.surroundings){
      sun.position.copy(focus).addScaledVector(this.surroundings.dir,84)
      this.surroundings.update(s,cam,eco,race.time)
      this.surroundings.optics.reset()
    }
    if(this.campus){
      const dusk=this.evening
      this.campus.frame(cam,race.time,!eco,dusk?'dusk':this.after?'after':'day',true)
      sun.position.copy(focus).addScaledVector(this.campus.kit.shared.sunVec.value,84)
      sun.intensity=dusk?.85:this.after?4.85:3.6
      sun.color.set(dusk?0xa9caff:this.after?0xffc279:0xffe5bf)
      this.hemi.intensity=dusk?.53:this.after?1.19:1.48
      this.scene.environmentIntensity=dusk?.41:this.after?.74:.8
    }
    this.probe.update(this.renderer,scene,this.cars[0].root,!eco&&this.cars[0].root.visible)
    if(inside)this.driver.draw(scene,race,eco)
    const realm=this.campus||this.surroundings
    realm?.optics.asphalt(this.renderer,scene,cam,track,p,!eco)
    this.driver.root.visible=inside
    if(eco)this.renderer.render(scene,cam)
    else this.post.draw(scene,cam,f,this.zoom,race.time,realm?.kit.shared)
  }
}
