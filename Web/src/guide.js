import * as T from 'three'
import {clamp} from './track.js'
const $=id=>document.getElementById(id)
// glTF metres: east, up, south. These views share every building with the race.
const places=[
  ['全校鸟瞰',0,0,0,0,0,47],
  ['南门广场',-5.65,1.68,525.6,0,4.8,53],
  ['学术环',-113.6,1.85,-18.1,177,8,61],
  ['学术会堂',-20,1.68,39.5,47,4.1,46],
  ['图书中心',-48,1.96,8,3,12.8,46],
  ['水环',-28.3,1.8,316,80,3,54],
  ['田径场',455,1.85,246,-11,3,62]
]
export class Guide {
  constructor(world){
    this.world=world
    this.inputs=new Map()
    this.cam=new T.PerspectiveCamera(47,1,.1,4300)
    this.dots=world.track.points.filter((p,i)=>i%4===0)
    this.pin=new T.Vector3()
    this.canvas=$('routeOverlay')
    this.ctx=this.canvas.getContext('2d')
    this.select(0)
    this.timeOfDay=world.evening?1:world.after?2:0
    $('stations').replaceChildren()
    places.forEach(([name],i)=>{
      const b=document.createElement('button')
      b.textContent=name
      b.onclick=()=>this.select(i)
      $('stations').append(b)
    })
    $('toggleTime').onclick=()=>this.cycle()
    $('routeVis').onclick=()=>this.off=!this.off
  }
  cycle(){this.timeOfDay=[2,0,1][this.timeOfDay]}
  open(){
    this.world.props(false)
    this.saved=this.world.scene.children.filter(o=>o.visible&&o!==this.world.campus.group&&!o.isLight)
    this.saved.forEach(o=>o.visible=false)
    this.select(0)
    this.timeOfDay=this.world.evening?1:this.world.after?2:0;this.off=false
    this.elapsed=0
  }
  close(){this.saved.forEach(o=>o.visible=true)}
  select(i){
    this.i=(i+places.length)%places.length
    this.yaw=0;this.pitch=0;this.zoom=1;this.drag=null;this.inputs.clear()
    $('routeVis').hidden=this.i!==0
    this.canvas.hidden=this.i!==0
    Array.from($('stations').children).forEach((b,index)=>b.classList.toggle('chosen',index===this.i))
    $('placeName').textContent=places[this.i][0]
    $('guideHint').textContent=this.i?'拖动环视　·　左右键切换地标':(matchMedia('(pointer:coarse)').matches?'拖动旋转　·　双指缩放':'拖动旋转　·　滚轮缩放')
  }
  down(e){
    e.target.setPointerCapture(e.pointerId)
    this.inputs.set(e.pointerId,new T.Vector2(e.clientX,e.clientY))
    if(this.inputs.size===2){
      let [u,v]=this.inputs.values()
      this.initialZoom=this.zoom;this.distance=u.distanceTo(v)
      this.drag=null
      return
    }
    this.drag=[e.clientX,e.clientY,this.yaw,this.pitch]
  }
  up(e){
    this.inputs.delete(e.pointerId);this.drag=null
  }
  move(e){
    const point=this.inputs.get(e.pointerId)
    if(!point)return
    point.set(e.clientX,e.clientY)
    if(this.inputs.size===2){
      let [u,v]=this.inputs.values()
      this.zoom=clamp(this.initialZoom*this.distance/Math.max(5,u.distanceTo(v)),.18,1.65)
      return
    }
    if(!this.drag)return
    let [x,y,a,b]=this.drag
    this.yaw=a+(x-e.clientX)*.0045
    this.pitch=clamp(b+(e.clientY-y)*.004,-.47,this.i?1.14:.64)
  }
  draw(dt){
    const {cam,world}=this
    const {renderer,scene,campus}=world
    const [,x,y,z,a,b,fov]=places[this.i]
    this.elapsed+=dt
    $('toggleTime').textContent=['切换雨后','切换晴日','切换夜景'][this.timeOfDay]
    $('routeVis').textContent=this.off?'显示赛道':'隐藏赛道'
    if(!this.i){
      const elev=clamp(.83+this.pitch,.22,1.49)
      const dist=clamp(1080*this.zoom,155,1600)
      const turn=this.yaw+.19
      cam.position.set(dist*Math.sin(turn)*Math.cos(elev)+62,dist*Math.sin(elev),dist*Math.cos(turn)*Math.cos(elev)+71)
      cam.lookAt(62,0,71)
    }else{
      cam.position.set(x,y,z)
      cam.rotation.set(clamp(b*Math.PI/180+this.pitch,-1.43,1.43),-a*Math.PI/180-this.yaw,0,'YXZ')
    }
    const fit=Math.max(1,1.12*innerHeight/innerWidth)
    cam.fov=this.i?clamp(fov*this.zoom,26,91):2*Math.atan(Math.tan(47*Math.PI/360)*fit)*180/Math.PI
    cam.aspect=innerWidth/innerHeight
    cam.updateProjectionMatrix()
    campus.frame(cam,this.elapsed,this.hd,['day','dusk','after'][this.timeOfDay])
    campus.optics.water(renderer,scene,cam,this.hd)
    if(this.hd)world.post.draw(scene,cam,0,0,this.elapsed,campus.kit.shared)
    else renderer.render(scene,cam)
    if(this.i===0)this.route()
  }
  route(){
    const {ctx,canvas,cam}=this
    const w=innerWidth,h=innerHeight,scale=Math.min(2,devicePixelRatio)
    if(canvas.width!==Math.floor(w*scale)||canvas.height!==Math.floor(h*scale)){
      canvas.width=Math.floor(w*scale);canvas.height=Math.floor(h*scale)
    }
    ctx.setTransform(scale,0,0,scale,0,0)
    ctx.clearRect(0,0,w,h)
    if(this.off)return
    const project=p=>{
      const u=this.pin.copy(p);u.y+=1.5
      u.project(cam)
      return [(u.x+1)*w*.5,(1-u.y)*h*.5]
    }
    const path=new Path2D()
    for(const p of this.dots)path.lineTo(...project(p))
    path.closePath()
    ctx.lineJoin='round'
    ctx.strokeStyle='#0c1725b8';ctx.lineWidth=6.5;ctx.stroke(path)
    ctx.strokeStyle='#d3ff30';ctx.lineWidth=3.35;ctx.stroke(path)
    let [x,y]=project(this.dots[0])
    ctx.fillStyle='#111722';ctx.fillRect(x-23,y-29,46,22)
    ctx.fillStyle='white';ctx.textAlign='center';ctx.font='bold 12px sans-serif'
    ctx.fillText('起点',x,y-14)
    ctx.fillRect(x-4,y-4,8,8)
    const pos=this.world.track.pos((this.elapsed*86)%this.world.track.length)
    ;[x,y]=project(pos)
    ctx.beginPath();ctx.arc(x,y,5.8,0,Math.PI*2);ctx.lineWidth=2;ctx.strokeStyle='#16212b';ctx.fill();ctx.stroke()
  }
}
