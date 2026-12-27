import * as T from 'three'
import {Batch} from './road.js'
import {canvasTexture,random} from './assets.js'

export const orbit={
  id:'orbit',name:'星环轨道',location:'深空 · 星环轨道',code:'ORBIT',tag:'星际巡航',detail:'行星环、补给站与引力弯道',
  width:8.6,
  points:[
    [0,0,0],[0,-130,0],[0,-215,0],[0,-278,0],[30,-364,4],[126,-408,11],[225,-365,18],[290,-240,22],
    [327,-95,17],[421,-7,11],[526,-26,7],[595,-139,4],[606,-288,0],
    [662,-384,-6],[765,-403,-10],[853,-341,-13],[877,-226,-11],[861,-66,-3],
    [838,113,11],[826,256,19],[758,369,24],[631,387,22],[498,328,19],[354,306,15],
    [212,355,11],[91,354,5],[13,283,1],[0,166,0]
  ],
  sections:[[0,'星环港'],[.082,'晨昏弧线'],[.183,'日冕电站'],[.254,'月海中继'],[.334,'碎星带'],
    [.45,'赤道引力弯'],[.51,'光帆加速廊'],[.659,'远月点'],[.74,'巡航舰坞'],[.849,'入轨回旋'],[.94,'星环港']],
  fog:0x111935,density:.00149,key:[.59,.247,-1],sun:0xffe2c7,energy:4.2,sky:0xc8dcff,bounce:0x5069ad,ambient:1.83,
  wet:0,customSky:true,build:buildOrbit
}

const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const tau=Math.PI*2
const hull=0xc1cfdb,steel=0x64728c,carbon=0x182136,glass=0x0e3654,rust=0xee6819
const cyan=0x4feaff,ice=0xc9f5ff,amber=0xff8726,blue=0x405aff

// Tileable octave noise for clouds, continents and the near-infrared dust lane.
// The four channels have different phases to break up the planet's coastlines.
function atmosphere(rand){
  const n=512,values=new Float32Array(n*n),rgba=new Uint8Array(n*n*4)
  const smooth=x=>x*x*(3-2*x)
  let strength=.38
  for(let scale=4;scale<=n;scale*=2){
    const layer=Float32Array.from({length:scale*scale},rand)
    for(let y=0;y<n;y++){
      const g=y/n*scale,j=Math.floor(g),j0=j*scale,j1=(j+1)%scale*scale,t=smooth(g-j)
      for(let x=0;x<n;x++){
        const h=x/n*scale,i=Math.floor(h),k=(i+1)%scale,u=smooth(h-i)
        const a=layer[j0+i]*(1-u)+layer[j0+k]*u,b=layer[j1+i]*(1-u)+layer[j1+k]*u
        values[y*n+x]+=strength*(a+(b-a)*t)
      }
    }
    strength*=.63
  }
  for(let i=0;i<values.length;i++){
    const j=i*4
    rgba[j]=Math.min(255,values[i]*255)
    rgba[j+1]=Math.min(255,values[(i+175123)%values.length]*255)
    rgba[j+2]=Math.min(255,values[(i+89014)%values.length]*255)
    rgba[j+3]=rand()*255
  }
  const map=new T.DataTexture(rgba,n,n)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipMapLinearFilter
  map.generateMipmaps=true;map.needsUpdate=true
  return map
}

function cosmos(scene,rand){
  // Intersect a planet, its tilted annular plane and a second moon in ray
  // space. The same sky therefore works in the probe and the rear cameras.
  const dome=new T.Mesh(new T.SphereGeometry(1,40,24),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{dust:{value:atmosphere(rand)},star:{value:v(...orbit.key).normalize()}},
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position.z=gl_Position.w;
      }`,
    fragmentShader:`
      varying vec3 ray;
      uniform vec3 star;
      uniform sampler2D dust;
      vec3 flakes(vec2 st,float density){
        vec2 cell=floor(st);
        vec3 key=fract(vec3(cell.xyx)*vec3(.1031,.1030,.0973));
        key+=dot(key,key.yxz+33.33);
        key=fract((key.xxy+key.yxx)*key.zyx);
        float l=length(fract(st)-.19-.62*key.xy);
        float strength=max(0.,key.z-density)/(1.-density);
        return mix(vec3(.44,.7,1.),vec3(1.,.59,.37),key.y)*pow(strength,4.)*exp(-l*l*108.);
      }
      vec3 cloud(vec2 uv){return texture2D(dust,uv).rgb;}
      void main(){
        vec3 d=normalize(ray);
        vec2 uv=vec2(atan(d.x,-d.z),asin(clamp(d.y,-.99999,.99999)));
        vec3 neb=cloud(uv*vec2(.477465,.67));
        vec3 fog=cloud(uv*vec2(1.7507,1.5)+neb.gb*.19);
        float spine=abs(d.y+.19*d.x+.17*d.z+.23*(neb.b-.5));
        float filaments=smoothstep(.32,.76,.53*neb.g+.47*fog.b);
        vec3 rgb=vec3(.0021,.0045,.016);
        rgb+=mix(vec3(.034,.071,.22),vec3(.155,.033,.212),smoothstep(.38,.64,neb.r))
          *exp(-spine*4.6)*(.05+1.84*filaments);
        rgb+=vec3(.15,.32,.58)*exp(-spine*14.)*smoothstep(.41,.71,fog.g)*neb.g;
        rgb+=flakes(uv*118.,.86)*1.55+flakes(uv*51.,.94)*4.8;
        float glare=length(star-d);
        rgb+=vec3(1.,.54,.23)*(.56*exp(-glare*8.)+2.6*exp(-glare*32.)+27.*exp(-glare*126.));
        rgb+=vec3(9.,7.,4.)*(1.-smoothstep(.017,.019,glare));
        rgb+=vec3(.89,.52,.23)*exp(-abs(star.y-d.y)*350.-glare*5.);
        bool home=d.z<0.;
        vec3 axis=home?normalize(vec3(-.388,.059,-1.)):normalize(vec3(-.32,.087,1.));
        float radius=home?.393:.232;
        float proj=dot(d,axis);
        vec3 closest=d*proj-axis;
        float offset=length(closest)/radius;
        float hit=5.;
        if(proj>0.){
          float edge=max(0.,offset-1.);
          vec3 air=home?vec3(.112,.49,1.38):vec3(.94,.25,.055);
          vec3 normal=normalize(closest-d*radius*sqrt(max(0.,1.-offset*offset)));
          float light=dot(normal,star);
          float sunlit=clamp(.88+light*1.85,.18,1.4);
          rgb+=air*(exp(-edge*12.)*.20+exp(-edge*97.)*1.86)*sunlit;
          if(offset<1.){
            hit=proj-radius*sqrt(1.-offset*offset);
            vec2 sphere=vec2(atan(normal.x,home?normal.z:-normal.z)*.795775,asin(normal.y)*.96);
            sphere.x+=sphere.y*.225;
            vec3 relief=cloud(sphere);
            vec2 warp=(relief.rg-.5)*.09;
            vec3 strata=cloud(sphere*3.+warp*.53);
            vec3 detail=cloud(sphere*10.-warp);
            float elevation=dot(vec3(relief.r,strata.b,detail.g),vec3(.71,.21,.08));
            float land=smoothstep(.511,.531,elevation);
            float cloudmass=smoothstep(.485,.68,.70*relief.g+.22*strata.g+.08*detail.b);
            float polar=smoothstep(.74,.97,abs(normal.y)+.25*strata.g);
            vec3 ocean=vec3(.007,.102,.34);
            vec3 plains=mix(vec3(.033,.143,.136),vec3(.54,.37,.23),smoothstep(.52,.70,relief.b));
            vec3 surface=home?mix(ocean,plains,land):
              mix(vec3(.17,.044,.023),vec3(.69,.232,.087),smoothstep(.4,.64,elevation));
            surface=mix(surface,vec3(.78,.9,1.),polar*.8);
            surface=mix(surface,vec3(.98,.985,1.),cloudmass*(home?.86:.24));
            surface*=.64+.72*detail.r;
            float f=1.-max(0.,-dot(normal,d));
            float sun=smoothstep(-.24,.37,light);
            vec3 day=surface*(.32+1.36*max(light,0.))+air*(.05+.29*f);
            float city=smoothstep(.55,.81,detail.r)*smoothstep(.49,.69,strata.r)*land;
            vec3 night=surface*vec3(.051,.082,.217)+vec3(.003,.009,.036);
            if(home)night+=vec3(1.8,.51,.068)*city*(1.-cloudmass);
            vec3 planet=mix(night,day,sun)+air*sunlit*(.91*pow(f,3.)+1.67*pow(f,11.));
            rgb=mix(planet,rgb,smoothstep(.996,1.,offset));
          }
        }
        if(home){
          vec3 pole=normalize(vec3(-.274,1.,-.164));
          float t=dot(axis,pole)/max(.00001,dot(d,pole));
          float r=length(t*d-axis)/radius;
          if(r>1.19&&r<2.24&&t<hit){
            float layers=.29+.25*sin(r*69.)+.18*cos(r*118.)+.14*sin(r*21.)+.085*cos(r*354.);
            float bands=smoothstep(1.2,1.32,r)*(1.-smoothstep(2.08,2.23,r));
            bands*=1.-smoothstep(1.716,1.739,r)*(1.-smoothstep(1.78,1.806,r));
            bands*=1.-smoothstep(1.984,1.991,r)*(1.-smoothstep(2.,2.008,r));
            vec3 ice=mix(vec3(.44,.31,.21),vec3(1.63,1.4,1.11),layers);
            float opacity=bands*clamp(.33+.63*layers,.04,.89);
            rgb=mix(rgb,ice,opacity);
          }
        }
        gl_FragColor=vec4(rgb,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  dome.renderOrder=975;dome.frustumCulled=false
  scene.add(dome)
}

const zAxis=v(0,0,1)
const rot=(x=0,y=0,z=0)=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z,'YXZ'))
// Structural members use a single box mesh. An independently rotating colony,
// the solar field and each moving craft each need only two draw calls.
function moduleKit(parent,materials){
  const parts=new T.Group()
  parent.add(parts)
  const solid=[],filament=[]
  const box=(position,dims,color,rotation=rot(),shine=false)=>{
    const m=new T.Matrix4().compose(position,rotation,dims)
    ;(shine?filament:solid).push([m,color])
  }
  function strut(a,b,width,color,shine=false,depth=width){
    const delta=b.clone().sub(a)
    box(a.clone().lerp(b,.5),v(width,depth,delta.length()),color,
      new T.Quaternion().setFromUnitVectors(zAxis,delta.normalize()),shine)
  }
  function finish(){
    for(const [batch,mat] of [[solid,materials.shell],[filament,materials.lights]]){
      if(!batch.length)continue
      const mesh=new T.InstancedMesh(materials.block,mat,batch.length)
      for(const [i,[matrix,tint]] of batch.entries()){
        mesh.setMatrixAt(i,matrix)
        mesh.setColorAt(i,new T.Color(tint))
      }
      mesh.receiveShadow=true
      parts.add(mesh)
    }
    return parts
  }
  return {box,strut,finish}
}

function expressway(scene,track,materials){
  const road=new Batch(scene)
  const metal=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  const glow=new T.MeshBasicMaterial({vertexColors:true,color:new T.Color(3.7,3.7,3.7),side:T.DoubleSide})
  metal.userData.noShadow=glow.userData.noShadow=true
  const supports=moduleKit(scene,materials)
  const P=(s,x,h)=>track.pos(s,x,h)
  const n=Math.ceil(track.length/2.75)
  for(let i=0;i<n;i++){
    const s=i*track.length/n,t=(i+1)*track.length/n
    const warm=s>1230&&s<1850||s>2570&&s<3080
    const pulse=warm?amber:cyan
    // Underfloor is continuous across the horizon, beyond the streamed tarmac.
    road.quad(metal,P(s,-8.99,-.19),P(s,8.99,-.19),P(t,-8.99,-.19),P(t,8.99,-.19),0,0,1,1,carbon)
    for(const side of [-1,1]){
      const strip=(x,h,b,k,color,mat=metal)=>road.quad(mat,P(s,x*side,h),P(t,x*side,h),
        P(s,b*side,k),P(t,b*side,k),0,0,1,1,color)
      strip(9.10,-.012,10.35,-.036,i%6===0?steel:carbon)
      strip(10.35,-.036,10.47,-1.44,i%9<5?steel:carbon)
      strip(10.48,-1.43,6.07,-3.17,carbon)
      strip(10.50,-1.13,10.50,-.77,i%13<9?pulse:blue,glow)
      strip(9.66,.71,9.66,.88,i%7===6?carbon:hull)
      strip(9.655,.76,9.655,.848,i%7===6?blue:pulse,glow)
      strip(9.66,.88,9.91,.88,i%7===6?glass:steel)
      strip(9.91,.71,9.91,.88,carbon)
      strip(9.22,-.01,9.34,-.01,pulse,glow)
      if(i%3===0){
        const outer=side*10.12
        supports.strut(P(s,outer,-.5),P(s+.42,side*9.8,1.0),.31,steel)
        if(i%18===0){
          supports.strut(P(s,side*12.03,-2.2),P(s,side*6.2,-3.7),.92,steel)
          supports.strut(P(s,side*11.9,-2.2),P(s,side*11.9,1.66),.71,carbon)
          supports.strut(P(s,side*11.9,1.18),P(s,side*11.9,1.75),.74,i%36===0?pulse:ice,true)
        }
      }
    }
  }
  road.finish()
  supports.finish()
}

function habitat(scene,materials,rand){
  const {box,strut,finish}=moduleKit(scene,materials)
  const radial=(a,r,z=0)=>v(Math.cos(a)*r,Math.sin(a)*r,z)
  for(const [r,w,depth,color] of [[54,5,9,hull],[48,1.9,7,steel],[19,3,10,steel],[7,10,23,hull]]){
    const count=r>40?96:36
    for(let i=0;i<count;i++){
      const a=tau*i/count,q=rot(0,0,a),length=2*r*Math.tan(Math.PI/count)
      box(radial(a,r),v(w,length*1.01,depth),i%8<2?carbon:color,q)
      box(radial(a,r,depth*.51),v(w*.28,length*.84,.41),i%16<3?amber:cyan,q,true)
      if(r===54){
        box(radial(a,r+2.86),v(1+rand()*2,length*.92,6+rand()*4),i%7===0?rust:steel,q)
        box(radial(a,r-1.61,depth*.5),v(.72,length*.98,.62),glass,q)
        for(let k=-1;k<2;k++)box(radial(a+k*tau/(count*3),r-1.61,depth*.54),v(.19,length*.2,.16),ice,q,true)
      }
    }
  }
  for(let j=0;j<8;j++){
    const a=j*tau/8,q=rot(0,0,a)
    box(radial(a,31),v(42,2.7,6.3),steel,q)
    box(radial(a,37,3.4),v(13,3.9,1.7),hull,q)
    for(let sign of [-1,1]){
      strut(radial(a+sign*.049,21,2),radial(a+sign*.18,48,2),.63,hull)
      strut(radial(a+sign*.32,11,7),radial(a+sign*.04,48,-3),.49,steel)
    }
    box(radial(a,49,3.6),v(8,4,4),rust,q)
    box(radial(a,58),v(13,.28,.51),hull,q)
    box(radial(a,64),v(.82,.86,.84),amber,q,true)
  }
  box(v(0,0,4),v(8,8,30),carbon)
  box(v(0,0,16.5),v(11,11,3.6),hull)
  box(v(0,0,19.15),v(6,6,.4),cyan,rot(),true)
  const wheel=finish()
  wheel.position.set(124,30,-241)
  wheel.quaternion.copy(rot(.35,-.32,.18))
  return wheel
}

function arrays(scene,track,materials){
  const {box,strut,finish}=moduleKit(scene,materials)
  for(const [count,s0,gap,side] of [[9,574,24,-1],[6,647,25,1],[6,3050,24,-1]]){
    for(let i=0;i<count;i++){
      const s=s0+gap*i
      const center=track.pos(s,side*42,2+i*1.52)
      const q=rot(.39,-track.yaw(s)+.14*side,-.4*side)
      const block=(x,y,z,w,h,d,tint,lit=false)=>box(v(x,y,z).applyQuaternion(q).add(center),v(w,h,d),tint,q,lit)
      strut(track.pos(s,side*10,-1.5),center,1.8,steel)
      block(0,0,0,41,1.8,1.8,hull)
      block(0,0,1,4.7,3.1,2.4,rust)
      block(0,0,2.38,3.86,.54,.54,cyan,true)
      for(const side of [-1,1]){
        block(side*11,0,0,.8,33,.9,steel)
        for(let k=-3;k<=3;k++){
          const h=k*5.1
          block(side*11,h,.8,17.6,5.06,.32,hull)
          block(side*11,h,1.01,17.25,4.79,.24,0x15338d)
          for(let l=-1;l<=1;l++)block(side*11+l*4.35,h,1.17,.1,4.76,.14,0x539cd0)
        }
        block(side*11,18,.8,17.6,.22,.46,ice,true)
      }
    }
  }
  finish()
}

// Accelerator rails and high-clearance transfer collars. The smallest clear
// radius is 17 metres. The car and the moving follow camera both pass inside.
function collars(scene,track,materials){
  const {box,strut,finish}=moduleKit(scene,materials)
  for(const [s0,count,spacing,radius,tint] of [[62,4,46,18,cyan],[896,9,26,20,ice],[1890,8,43,21,cyan],[2580,4,36,19,amber],[3300,3,53,18,cyan]]){
    const partial=s0===62
    for(let i=0;i<count;i++){
      const s=s0+i*spacing,r=radius+(i%3)*1.3
      const q=rot(0,-track.yaw(s))
      const pt=(a,rad,z=0)=>v(Math.cos(a)*rad,Math.sin(a)*rad,z).applyQuaternion(q).add(track.pos(s))
      const sectors=24
      const length=2*r*Math.tan(Math.PI/sectors)
      for(let k=0;k<sectors;k++){
        const a=k*tau/sectors
        if(partial&&Math.sin(a)>.4)continue
        if(s0===1890&&Math.sin(a)>.59&&i%3!==0)continue
        const quat=q.clone().multiply(rot(0,0,a))
        box(pt(a,r),v(1.4,length*1.02,2.18),k%4===0?steel:carbon,quat)
        box(pt(a,r-.74,.52),v(.13,length*.94,.61),tint,quat,true)
        box(pt(a,r,1.15),v(.27,length*.95,.2),k%5===0?amber:tint,quat,true)
        if(k%3===0){
          box(pt(a,r+1.03),v(2.2,2.6,3.5),k%2?rust:hull,quat)
          box(pt(a,r+1.11,1.81),v(.47,1.23,.22),ice,quat,true)
        }
      }
      for(const side of [-1,1]){
        strut(track.pos(s,side*8.5,-2.7),track.pos(s,side*r,-.7),1.6,hull)
        if(i+1<count&&!partial){
          strut(track.pos(s,side*(r+1),0),track.pos(s+spacing,side*(radius+(i+1)%3*1.3+1),0),1.2,steel)
          strut(track.pos(s,side*(r-1.6),1.4),track.pos(s+spacing,side*(radius+(i+1)%3*1.3-1.6),1.4),.19,tint,true)
        }
      }
    }
  }
  finish()
}
// The debris belt is outside the playable envelope. A seeded, deformed
// icosahedron with flat facets supplies all of the rocks in a cluster.
function debris(scene,track,rand){
  const near=track.points.filter((_,i)=>i%10===0)
  const rock=new T.IcosahedronGeometry(1,1)
  const pos=rock.getAttribute('position')
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
    const r=1+.16*Math.sin(7*x+4*z)*Math.cos(5*y-z)+.11*Math.sin(12*y-3*z)
    pos.setXYZ(i,r*x,r*y,r*z)
  }
  rock.computeVertexNormals()
  const field=new T.InstancedMesh(rock,new T.MeshStandardMaterial({roughness:.93,metalness:.11}),360)
  let count=0
  for(let i=0;i<360;i++){
    const primary=i<255
    const a=rand(),x=primary?294+624*a:240-a*540
    const y=(a-.25)*130+(rand()-.5)*127
    const z=primary?-460+rand()*381:61+rand()*349
    const extent=1+Math.pow(rand(),4)*22
    const center=v(x,y,z)
    if(near.some(pt=>pt.distanceToSquared(center)<(extent*1.6+41)**2))continue
    if(x>292&&x<430&&z>-266)continue
    if(x<170&&z<188)continue
    const size=v(.54+rand()*.55,.66+rand()*.47,.95+rand()*.37).multiplyScalar(extent)
    field.setMatrixAt(count,new T.Matrix4().compose(center,rot(rand()*6,rand()*6,rand()*6),size))
    field.setColorAt(count,new T.Color(0x786e76).lerp(new T.Color(0x384560),rand()))
    count++
  }
  field.count=count
  scene.add(field)
}

function carrier(scene,materials,rand){
  const {box,strut,finish}=moduleKit(scene,materials)
  const brick=(x,y,z,w,h,d,c,lit=false)=>box(v(x,y,z),v(w,h,d),c,rot(),lit)
  brick(0,0,0,28,18,209,carbon)
  brick(0,0,112,21,14,35,hull)
  brick(0,0,130,17,10,2,steel)
  brick(0,0,131.1,14,1.1,.45,amber,true)
  brick(0,14,-37,21,12,39,steel)
  brick(0,22,-36,33,4,25,glass)
  brick(0,25,-36,34,2,26,hull)
  for(let i=0;i<12;i++){
    const h=4+rand()*13,x=rand()*23-11.5,z=rand()*19-45.5
    brick(x,26+h/2,z,.53,h,.53,carbon)
    brick(x,26+h,z,.51,.92,.51,amber,true)
  }
  for(const side of [-1,1]){
    brick(side*12,0,0,6,21,199,steel)
    brick(side*17,0,-10,4,12,181,glass)
    brick(side*19,4,-9,.45,.79,179,cyan,true)
    for(let j=-8;j<=8;j++){
      const z=j*11
      brick(side*15,8,z,7,5,10,j%5===0?rust:hull)
      brick(side*16,-8,z,7,3.4,9.8,hull)
      brick(side*16,-5,z,6,3.5,8.8,carbon)
      for(let k=0;k<4;k++){
        brick(side*19,.84,z+k*2.2-4,.49,1.3,1.64,rand()>.24?ice:glass,true)
        brick(side*19,-1.83,z+k*2.2-4,.49,.82,1.64,rand()>.4?ice:glass,true)
      }
      brick(side*16,12.07,z,1.12,3.2,4,steel)
    }
    for(let q=0;q<4;q++){
      const z=q*32-83
      strut(v(side*17,-7,z),v(side*28,-14,z+1),3.8,steel)
      brick(side*28,-14,z,9,9,23.3,q%2?rust:hull)
      brick(side*28,-13,z-7,9.24,9,1,steel)
      brick(side*28,-13,z+7,9.24,9,1,steel)
      brick(side*32.62,-13,z,.41,.39,11,amber,true)
    }
    for(const y of [-7,7]){
      brick(side*10,y,-104,15,15,32,steel)
      for(let i=0;i<16;i++){
        const a=tau*i/16
        const q=rot(0,0,a)
        box(v(10*side+8*Math.cos(a),y+8*Math.sin(a),-119),v(2.7,3.2,13),i%4===0?hull:carbon,q)
        box(v(10*side+6.1*Math.cos(a),y+6.1*Math.sin(a),-121.5),v(1.2,2.36,3),cyan,q,true)
      }
      brick(side*10,y,-120.4,6,6,2,ice,true)
    }
  }
  const cruiser=finish()
  cruiser.position.set(456,41,467)
  cruiser.rotation.set(.06,-1.96,.11,'YXZ')
}

function shuttles(scene,track,materials){
  const {box,finish}=moduleKit(scene,materials)
  box(v(),v(1.86,.93,10.8),hull)
  box(v(0,.16,-5.4),v(1.21,.59,3.1),steel,rot(-.12))
  box(v(0,.72,-2.28),v(1.21,.67,3.84),glass,rot(-.14))
  for(const side of [-1,1]){
    box(v(side*2.1,.05,.79),v(1.65,.34,6.63),steel,rot(0,side*.67))
    box(v(side*3,.09,1.14),v(1.84,.33,6.37),hull,rot(0,side*.69))
    box(v(side*5,.18,2.67),v(.54,.63,4.96),rust,rot(0,side*.12))
    box(v(side*5,.76,3.64),v(.25,1.3,2.1),carbon,rot(.39,0,-.26*side))
    box(v(side*5,.12,5.08),v(.46,.54,.61),amber,rot(),true)
    box(v(side*1.19,.06,2.35),v(1.52,1.26,6.78),carbon)
    box(v(side*1.19,.06,4),v(1.57,1.36,1.69),steel)
    box(v(side*1.19,.06,5.77),v(1.16,1.01,.6),ice,rot(),true)
    box(v(side*1.19,.06,7.1),v(.59,.51,2.4),cyan,rot(),true)
  }
  const first=finish()
  const wing=first.clone()
  scene.add(wing)
  return t=>{
    // A small formation follows an independent flight path through the circuit.
    const at=t*56+175
    for(const [i,craft] of [first,wing].entries()){
      const s=at-i*24,side=24*Math.cos(t*.32)-i*13,h=40+6*Math.sin(.47*t)-i*7
      track.pos(s,side,h,craft.position)
      craft.rotation.set(track.slope(s)-.038,-track.yaw(s+3)+.12*Math.sin(t*.32),
        T.MathUtils.clamp(-track.curve(s)*40,-.52,.52)-.12*Math.sin(t*.32),'YXZ')
    }
  }
}

// Repeated transfer-pier pylons give the long zero-gravity straights a clear
// sense of scale. All large markings share one small decal atlas.
function piers(scene,track,materials){
  const atlas=canvasTexture(1024,512,(c,w,h)=>{
    c.fillStyle='#c6d7df';c.fillRect(0,0,w,h)
    for(let i=0;i<8;i++){
      c.save();c.translate((i%4)*256,Math.floor(i/4)*256)
      c.fillStyle='#131e33'
      c.textAlign='center';c.textBaseline='middle'
      c.font='italic 800 149px barlow-condensed, sans-serif';c.fillText('0'+(i+1),128,117,213)
      c.fillRect(0,0,256,34);c.fillRect(0,209,256,47)
      c.fillStyle=i%2?'#ff8d29':'#6cfbff'
      c.font='italic 900 33px barlow, sans-serif';c.fillText('ORBITAL',128,231,219)
      for(let x=12;x<252;x+=24)c.fillRect(x,7,14,19)
      c.restore()
    }
  })
  const panels=new Batch(scene)
  const sign=new T.MeshBasicMaterial({map:atlas,side:T.DoubleSide})
  sign.userData.noShadow=true
  const {box,strut,finish}=moduleKit(scene,materials)
  for(const [i,s] of [24,424,838,1220,1750,2050,2480,3140].entries()){
    const yaw=track.yaw(s),warm=i%2
    for(const side of [-1,1]){
      const q=rot(0,-yaw-side*.18)
      const P=(x,y,z)=>v(x,y,z).applyQuaternion(q).add(track.pos(s,side*14,0))
      const block=(x,y,z,w,h,d,tint,emit=false)=>box(P(x,y,z),v(w,h,d),tint,q,emit)
      block(0,1.7,0,1.46,14.3,2.6,steel)
      block(0,5.1,0,2.36,5.6,2.14,carbon)
      block(0,5.1,1.23,2.64,3.86,.58,hull)
      block(0,1.4,.5,1.71,2.58,2.23,rust)
      block(-side*.95,1.3,1.65,.21,3.31,.3,warm?amber:cyan,true)
      block(0,8.74,0,1.59,.32,2.75,warm?amber:cyan,true)
      strut(track.pos(s,side*8.6,-1),P(0,-3.8,0),1.6,steel)
      const u=(i%4)*.25,b=i<4?.5:0
      panels.quad(sign,P(-1.285,3.8,1.55),P(1.285,3.8,1.55),P(-1.285,6.37,1.55),P(1.285,6.37,1.55),
        u+.002,b+.002,u+.248,b+.498)
    }
  }
  panels.finish();finish()
}

export function buildOrbit(scene,track,assets){
  const rand=random(7193)
  const materials={
    block:new T.BoxGeometry(),
    shell:new T.MeshStandardMaterial({roughness:.46,metalness:.47}),
    lights:new T.MeshBasicMaterial({color:new T.Color(4.3,4.3,4.3)})
  }
  cosmos(scene,rand)
  expressway(scene,track,materials)
  const wheel=habitat(scene,materials,rand)
  arrays(scene,track,materials)
  collars(scene,track,materials)
  debris(scene,track,rand)
  carrier(scene,materials,rand)
  piers(scene,track,materials)
  const fly=shuttles(scene,track,materials)
  return function update(s,cam,eco,time){
    fly(time)
    wheel.rotation.z=.18+time*.029
  }
}
