import {Vector3} from 'three'
export const mod=(s,n)=>((s%n)+n)%n
export const clamp=(a,l=0,h=1)=>Math.min(h,Math.max(l,a))
export class Track {
  constructor({route,heights}){
    this.length=route.length
    this.step=route.step
    this.heights=heights
    this.destination=route.destination
    this.gp=!!route.widths
    this.campus=this.gp&&!this.destination
    this.connection=route.connection
    this.widths=route.widths
    this.sections=route.sections||[]
    this.points=route.points.map(([x,y,z])=>new Vector3(x,y,z))
    this.count=this.points.length
    const xs=this.points.map(p=>p.x),zs=this.points.map(p=>p.z)
    const west=Math.min(...xs),east=Math.max(...xs),north=Math.min(...zs),south=Math.max(...zs)
    let scale=94/Math.max(east-west,south-north)
    this.map=p=>[50+(p.x-(west+east)*.5)*scale,50+(p.z-(north+south)*.5)*scale]
    const at=(i)=>this.points[mod(i,this.count)]
    this.angles=this.points.map((p,i)=>Math.atan2(at(i+2).x-at(i-2).x,at(i-2).z-at(i+2).z))
    this.slopes=this.points.map((p,i)=>(at(i+2).y-at(i-2).y)/(4*this.step))
    this.curves=this.points.map((p,i)=>{
      let d=this.angles[(i+2)%this.count]-this.angles[mod(i-2,this.count)]
      return Math.atan2(Math.sin(d),Math.cos(d))/(4*this.step)
    })
  }
  sample(data,s,angle=false){
    let n=mod(s,this.length)/this.step,i=Math.floor(n),a=data[i%this.count],b=data[(i+1)%this.count],delta=b-a
    if(angle&&Math.abs(delta)>Math.PI)delta-=Math.sign(delta)*Math.PI*2
    return a+delta*(n-i)
  }
  slope(s){return this.sample(this.slopes,s)}
  halfWidth(s){return this.widths?this.sample(this.widths,s):6.2}
  section(s){
    const at=mod(s,this.length)
    for(let i=this.sections.length-1;i>=0;i--)if(this.sections[i].at<=at)return this.sections[i].name
    return this.sections.at(-1)?.name||''
  }
  curve(s){return this.sample(this.curves,s)}
  yaw(s){return this.sample(this.angles,s,true)}
  pos(s,x=0,y=0,out=new Vector3()){
    let n=mod(s,this.length)/this.step,i=Math.floor(n)
    out.lerpVectors(this.points[i%this.count],this.points[(i+1)%this.count],n-i)
    if(x){
      let a=this.yaw(s)
      out.x+=Math.cos(a)*x
      out.z+=Math.sin(a)*x
    }
    out.y+=y
    return out
  }
  ground(x,z){
    let u=(x+670)/3,v=(-z+940)/3
    if(u<0||v<0||u>=900||v>=880)return 0
    let i=Math.floor(u),j=Math.floor(v),t=i+j*901,h=this.heights
    u-=i;v-=j
    return ((h[t]*(1-u)+h[t+1]*u)*(1-v)+(h[t+901]*(1-u)+h[t+902]*u)*v)/40
  }
}
