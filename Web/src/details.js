import * as T from 'three'
import {random} from './assets.js'

// Only authored turf triangles receive grass. Keep a small patch around
// each ground-level inspection camera, generated once when it is selected.
export function lawnDetail(group,base,kit){
  const blades=new T.InstancedBufferGeometry()
  const vertices=[]
  for(let i=0;i<4;i++){
    vertices.push(-1,0,i,1,0,i,0,1,i)
  }
  blades.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  const roots=new T.InstancedBufferAttribute(new Float32Array(32000*4),4).setUsage(T.DynamicDrawUsage)
  blades.setAttribute('origin',roots)
  const material=new T.ShaderMaterial({
    side:T.DoubleSide,uniforms:kit.shared,
    vertexShader:`
      uniform sampler2D turf,lightAtlas;
      uniform float time,sunset,wetness;
      uniform vec3 sunTint;
      attribute vec4 origin;
      varying vec3 rgb;
      void main(){
        float range=distance(origin.xyz,cameraPosition);
        float fade=1.-smoothstep(6.,15.,range);
        float a=origin.w*6.28+position.z*2.4;
        vec2 orient=vec2(cos(a),sin(a));
        float h=position.y;
        vec3 point=origin.xyz;
        float wind=sin(point.z*1.5+point.x+time*1.1);
        point.xz+=orient*(.009+h*.016)+vec2(.004*h*wind,0.)+
                  position.x*vec2(orient.y,-orient.x)*(.004+.005*origin.w);
        point.y+=((.027+.043*fract(origin.w*4.89+position.z*.381))*fade*h-.004);
        vec4 cover=texture2D(lightAtlas,.5+point.xz/1240.);
        float fibre=texture2D(turf,point.xz*.276).g;
        vec3 grass=mix(vec3(.037,.067,.012),vec3(.22,.333,.074),origin.w);
        rgb=grass*(.43+.86*h)*(.56+fibre)*sunTint*(1.-.54*cover.a);
        rgb*=mix(vec3(1.),vec3(1.16,.97,.82),wetness*(1.-sunset));
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
      }`,
    fragmentShader:`
      varying vec3 rgb;
      void main(){
        gl_FragColor=vec4(rgb,1.);
        #include <colorspace_fragment>
      }`
  })
  const lawn=new T.Mesh(blades,material)
  lawn.frustumCulled=false
  lawn.visible=false
  group.add(lawn)
  const prev=new T.Vector3(0,1e5,0)
  const faces=[],v=new T.Vector3(),u=new T.Vector3()
  for(const id of [10,32,136]){
    const shape=base.get(id).geometry
    const {position:pos,color}=shape.attributes
    const index=shape.index.array
    for(let i=0;i<index.length;i+=3){
      let j=index[i]
      const green=Math.round(color.getY(j)*255)
      if(![51,70,71].includes(green)||color.getZ(j)>.14)continue
      const corners=[0,1,2].map(k=>new T.Vector3().fromBufferAttribute(pos,index[i+k]))
      const [a,b,c]=corners
      if(Math.abs(v.subVectors(b,a).cross(u.subVectors(c,a)).y)<.001)continue
      const box=new T.Box3().setFromPoints(corners)
      faces.push({a,b,c,box})
    }
  }
  return (cam,hd,driving)=>{
    const eye=cam.position
    lawn.visible=hd&&!driving&&eye.y<7
    if(!lawn.visible||prev.distanceToSquared(eye)<4)return
    prev.copy(eye)
    let count=0
    const rnd=random(7931)
    for(const {a,b,c,box} of faces){
      if(box.distanceToPoint(eye)>15)continue
      const x0=Math.max(eye.x-15,box.min.x),x1=Math.min(eye.x+15,box.max.x)
      const z0=Math.max(eye.z-15,box.min.z),z1=Math.min(eye.z+15,box.max.z)
      const bx=b.x-a.x,bz=b.z-a.z,cx=c.x-a.x,cz=c.z-a.z
      const det=bx*cz-bz*cx
      const n=Math.ceil((x1-x0)*(z1-z0)*140)
      for(let j=0;j<n&&count<roots.count;j++){
        const x=T.MathUtils.lerp(x0,x1,rnd()),z=T.MathUtils.lerp(z0,z1,rnd())
        const w=((x-a.x)*cz-(z-a.z)*cx)/det,k=(bx*(z-a.z)-bz*(x-a.x))/det
        if(w<0||k<0||w+k>1)continue
        let d2=(x-eye.x)**2+(z-eye.z)**2
        if(d2>220||rnd()>.99/(1+d2*.042))continue
        roots.setXYZW(count++,x,a.y+(b.y-a.y)*w+(c.y-a.y)*k,z,rnd())
      }
    }
    blades.instanceCount=count;roots.needsUpdate=true
  }
}

// Wheel spray follows each tyre's instantaneous world-space position; mist
// falls behind the car as it loses forward velocity to drag.
export function spraySystem(scene){
  const rng=random(9421),capacity=320
  const geo=new T.BufferGeometry()
  const pos=new T.BufferAttribute(new Float32Array(3*capacity),3).setUsage(T.DynamicDrawUsage)
  const data=new T.BufferAttribute(new Float32Array(2*capacity),2).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position',pos);geo.setAttribute('plume',data)
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{pixels:{value:860},dusk:{value:0}},
    vertexShader:`
      uniform float pixels;
      attribute vec2 plume;
      varying float opacity;
      void main(){
        vec4 p=viewMatrix*vec4(position,1.);
        opacity=plume.y*smoothstep(1.6,4.,-p.z);
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp(plume.x*pixels/max(1.,-p.z),1.,142.);
      }`,
    fragmentShader:`
      varying float opacity;
      uniform float dusk;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float f=max(0.,1.-dot(p,p));
        gl_FragColor=vec4(mix(vec3(.79,.88,.97),vec3(.24,.34,.51),dusk),opacity*f*f*f);
        #include <colorspace_fragment>
      }`
  })
  const points=new T.Points(geo,mat)
  points.frustumCulled=false;points.visible=false;points.renderOrder=10
  scene.add(points)
  const cloud=Array.from({length:capacity},()=>({p:new T.Vector3(),v:new T.Vector3(),t:0}))
  let next=0,prev=0
  function update(race,dt,enabled,dusk,renderer){
    if(race.time<prev||race.time===0)for(const puff of cloud)puff.t=0
    prev=race.time
    points.visible=enabled
    if(!enabled)return
    mat.uniforms.dusk.value=dusk?1:0
    mat.uniforms.pixels.value=renderer.domElement.height
    const track=race.track
    for(const car of race.cars){
      if(car.out||car.air||car.ramp||car.v<12||Math.abs(race.gap(race.player,car))>58)continue
      const speed=Math.min(1,(car.v-12)/33)
      const angle=track.yaw(car.s)+car.heading
      for(const side of [-1,1]){
        const puff=cloud[next++%capacity]
        const lateral=side*(.4+rng()*1.6)
        track.pos(car.s-1.66,car.x+side*.844-car.heading*1.65,.084,puff.p)
        puff.v.set(car.v*.38*Math.sin(angle)+Math.cos(angle)*lateral,
          .45+rng()*1.16*speed,-car.v*.38*Math.cos(angle)+Math.sin(angle)*lateral)
        puff.t=.21+rng()*.15
        puff.alpha=speed*(car===race.player?.064:.112)
      }
    }
    let n=0
    for(const puff of cloud){
      if(puff.t<=0)continue
      puff.t-=dt
      puff.p.addScaledVector(puff.v,dt)
      puff.v.multiplyScalar(Math.exp(-dt*4.8))
      puff.v.y+=dt*1.25
      pos.setXYZ(n,puff.p.x,puff.p.y,puff.p.z)
      data.setXY(n,Math.max(.21,1.74-puff.t*4.),puff.alpha*Math.max(0,puff.t/.3))
      n++
    }
    pos.needsUpdate=data.needsUpdate=true
    geo.setDrawRange(0,n)
  }
  return update
}
