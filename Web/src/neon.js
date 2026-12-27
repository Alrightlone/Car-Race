import * as T from 'three'
import {canvasTexture,random} from './assets.js'
import {Batch} from './road.js'
import {mod} from './track.js'

export const neon={
  id:'neon',name:'霓虹夜城',width:8.4,location:'新港 · 极夜特区',code:'NEON',
  tag:'光轨夜赛',detail:'悬空街市、霓虹天桥与轨道列车',
  fog:0x28244e,density:.0035,key:[-.62,.74,-.37],sun:0xb0daff,energy:2.45,
  sky:0xc6d2ff,bounce:0x8b479d,ambient:1.72,wet:1,customSky:true,build:buildNeon,
  points:[
    [0,0,0],[0,-100,0],[0,-155,0],[0,-200,0],[22,-294,2],[100,-355,6],[194,-355,12],
    [285,-326,17],[373,-347,21],[433,-428,24],[495,-521,28],[598,-565,29],
    [656,-565,29],[740,-565,29],[825,-565,29],[860,-565,29],[931,-565,29],[1010,-512,27],[1030,-417,24],
    [976,-327,17],[878,-277,10],[801,-214,8],[791,-109,7],[823,-30,6],
    [817,60,5],[756,133,5],[646,157,9],[558,205,14],[489,300,17],[398,337,18],
    [352,337,18],[267,337,18],[189,337,18],[145,337,18],[56,303,11],[0,212,3],[0,150,0],[0,109,0]
  ],
  sections:[[0,'星潮大道'],[.105,'信号塔弯道'],[.18,'空轨市集'],[.29,'天际快线'],
    [.44,'港湾回旋'],[.54,'脉冲回廊'],[.68,'电厂匝道'],[.78,'日蚀天桥'],[.91,'回声广场']]
}

const V=(x,y,z)=>new T.Vector3(x,y,z)
const tau=Math.PI*2
const cyan=0x28eaff,blue=0x4078ff,pink=0xff1682,gold=0xff8d2a,
      plum=0xaa36ff,white=0xa7edff,steel=0x243044,black=0x090e1b
const over=(color,s=2)=>new T.Color(color).multiplyScalar(s)
const palette=[cyan,pink,blue,plum,white,gold]

// Two panes of sky colour and a layer of backlit storm clouds. Faces the same
// way in the rear-view mirrors and the planar wet road reflection.
function midnight(scene){
  const sky=new T.Mesh(new T.SphereGeometry(1,32,16),new T.ShaderMaterial({
    depthTest:false,depthWrite:false,side:T.BackSide,
    uniforms:{glow:{value:new T.Color(neon.fog)}},
    vertexShader:`
      varying vec3 bearing;
      void main(){
        bearing=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position.z=gl_Position.w;
      }`,
    fragmentShader:`
      uniform vec3 glow;
      varying vec3 bearing;
      float toss(vec2 p){
        vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));
        q+=dot(q,q.yzx+19.19);
        return fract((q.x+q.y)*q.z);
      }
      float mist(vec2 p){
        vec2 f=fract(p),i=floor(p);
        f=f*f*(3.-2.*f);
        return mix(mix(toss(i),toss(i+vec2(1,0)),f.x),mix(toss(i+vec2(0,1)),toss(i+1.),f.x),f.y);
      }
      void main(){
        vec3 d=normalize(bearing);
        float h=max(d.y,.0);
        vec2 uv=d.xz*1.9/(h+.16);
        float cloud=.56*mist(uv)+.29*mist(uv*2.21)+.15*mist(uv*5.43);
        float east=smoothstep(-.83,.50,d.x);
        vec3 reflected=mix(vec3(.23,.025,.25),vec3(.01,.23,.57),east);
        vec3 rgb=mix(glow,vec3(.003,.008,.057),smoothstep(.06,.99,h));
        rgb+=reflected*exp(-4.*h)*(.46+cloud)*smoothstep(.0,.19,h);
        vec3 moon=normalize(vec3(.45,.4,.82));
        float a=length(moon-d);
        rgb+=vec3(.23,.68,1.)*(.23*exp(-10.*a)+1.6*(1.-smoothstep(.074,.078,a)))*(.6+.4*cloud);
        gl_FragColor=vec4(rgb,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  sky.renderOrder=-110;sky.frustumCulled=false;scene.add(sky)
}

// A single atlas for four curtain-wall systems, four animated-light poster
// designs and a row of individually typeset shop signs.
function displayAtlas(){
  const rng=random(472)
  const map=canvasTexture(2048,2048,c=>{
    const fill=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h)}
    const text=(s,x,y,font,color,w)=>{
      c.textAlign='center';c.textBaseline='middle';c.fillStyle=color;c.font=font;c.fillText(s,x,y,w)
    }
    const grad=(x0,y0,x1,y1,...cols)=>{
      const g=c.createLinearGradient(x0,y0,x1,y1)
      cols.forEach((col,i)=>g.addColorStop(i/(cols.length-1),col));return g
    }
    const disc=(x,y,r,col)=>{
      c.beginPath();c.arc(x,y,r,0,tau);c.fillStyle=col;c.fill()
    }
    const panel=(x,y,w,h)=>{
      c.save();c.translate(x,y);c.beginPath();c.rect(0,0,w,h);c.clip()
    }
    for(let i=0;i<4;i++){
      panel(i*512,0,512,1024)
      const w=[32,16,32,64][i],h=[32,32,16,32][i]
      const lamps=['#90d6ff','#67a0d1','#5171cf','#99b2ee','#ffd298','#eb7961']
      fill(0,0,512,1024,grad(0,0,512,0,'#131631','#173051','#0b1330','#262045'))
      for(let y=0;y<1024;y+=h){
        const floor=rng()>.8,lit=lamps[Math.floor(rng()*lamps.length)]
        for(let x=0;x<512;x+=w){
          const col=lamps[Math.floor(rng()*lamps.length)]
          const work=rng()<(floor?.67:.19)
          const opening=h*(.5+.32*rng())
          fill(x,y,w-2,h-5,work?(floor?lit:col):rng()>.5?'#060a16cc':'#0d1a3899')
          fill(x,y,w-2,h-5,grad(0,y,0,y+h,'#192a4333','#010614da'))
          fill(x,y,w-2,h*.14,work?'#ffffff48':'#11162c')
          fill(x,y+opening,w-2,h-opening,'#060917b5')
          for(let k=w*.25;k<w-2;k+=w*.25)fill(x+k,y,1.8,h-4,'#050918b0')
          if(work)for(let k=0;k<4;k++)fill(x+rng()*(w-6),y+h*.49,2+rng()*4,h*.31,'#0711297f')
        }
        fill(0,y+h-3,512,2,'#050811')
      }
      for(let x=0;x<512;x+=128){
        fill(x,0,5,1024,'#080f23')
        fill(x+5,0,1,1024,'#6086bd')
      }
      fill(0,0,512,1024,grad(0,0,440,1000,'#321c6f2e','#2deefe12','#890d3c20','#00041bdd'))
      c.restore()
    }
    for(let i=0;i<4;i++){
      panel(i*512,1024,512,512)
      const col=['#ff1d91','#24f4ff','#f9612c','#9858ff'][i]
      fill(0,0,512,512,grad(10,0,260,460,col,'#130e34','#030716'))
      if(i===0){
        // A stylised orbital sunrise, combed into discrete LED bands.
        disc(256,197,151,grad(15,52,15,359,'#fff55b','#ff4776','#f409ad'))
        for(let y=152;y<361;y+=18)fill(80,y,353,2+(y-140)*.045,'#441047')
        for(let j=0;j<21;j++){
          c.strokeStyle='#fd3ab7';c.lineWidth=2;c.beginPath()
          c.moveTo(256+(j-10)*7,308);c.lineTo(256+(j-10)*98,516);c.stroke()
        }
      }else if(i===1){
        for(let j=0;j<14;j++){
          c.strokeStyle=j%3?'#33b7fd':'#c5ffff';c.lineWidth=4
          c.beginPath();c.ellipse(256,210,166,58,j*.215,0,tau);c.stroke()
        }
        disc(256,210,32,'#acffff')
      }else if(i===2){
        for(let j=0;j<3;j++){
          c.beginPath()
          for(let k=0;k<3;k++){
            const a=k*tau/3-tau/4
            c.lineTo(256+Math.cos(a)*(206-58*j),241+Math.sin(a)*(206-58*j))
          }
          c.closePath();c.lineWidth=14;c.strokeStyle=j===0?'#ffebae':col;c.stroke()
        }
      }else{
        for(let j=0;j<37;j++){
          c.beginPath()
          for(let x=-6;x<=516;x+=2)c.lineTo(x,184+j*3+Math.sin(x*.013+j*.10)*89)
          c.strokeStyle=j%5===0?'#fff':'#f98cff';c.lineWidth=2;c.stroke()
        }
      }
      text(['E C L I P S E','A T O M','D E L T A','W A V E'][i],256,391,'italic 900 78px barlow, sans-serif','#ffffff',455)
      text(['日 蚀 计 划','量 子 引 擎','三 角 港','频 率 电 台'][i],256,469,'bold 34px sans-serif',col,394)
      for(let y=1;y<512;y+=4)fill(0,y,512,1,'#09031e62')
      c.restore()
    }
    const words=['夜航','追光','深蓝','电音','新港','极限','疾速','星潮','极光','光轨','飞驰','云端','闪电','空轨','信号','幻影']
    for(let i=0;i<16;i++){
      panel(i*128,1536,128,512)
      const col=['#e71d8a','#15e2ff','#b744ff','#ff7029'][i%4]
      fill(0,0,128,512,i%3?'#080d26':col)
      const ink=i%3?col:'#0b1738'
      fill(8,5,3,504,ink);fill(117,5,3,504,ink)
      for(let j=0;j<3;j++)fill(21+j*31,23,23,14,ink)
      c.shadowColor=ink;c.shadowBlur=i%3?12:0
      for(let j=0;j<2;j++)text(words[i][j],64,159+j*154,'900 116px "PingFang SC",sans-serif',ink,102)
      text(String(i+1).padStart(2,'0'),64,454,'italic 900 61px barlow,sans-serif','#eefaff',84)
      c.restore()
    }
  })
  map.anisotropy=4
  return map
}

// Static geometry is batched spatially. Opaque cladding and luminaires each
// need one instanced draw per visible sector, all the signage shares one more.
function fabric(){
  const side=T.DoubleSide
  const lit=new T.MeshBasicMaterial(),opaque=new T.MeshLambertMaterial()
  const screen=new T.MeshBasicMaterial({map:displayAtlas(),vertexColors:true,side})
  const flat=new T.MeshBasicMaterial({vertexColors:true,side})
  const haze=new T.MeshBasicMaterial({map:canvasTexture(128,128,c=>{
    const g=c.createRadialGradient(64,64,0,64,64,64)
    for(const [r,a] of [[0,1],[.19,.63],[.43,.24],[.75,.05],[1,0]])g.addColorStop(r,'rgba(255,255,255,'+a+')')
    c.fillStyle=g;c.fillRect(0,0,128,128)
  }),depthWrite:false,blending:T.AdditiveBlending,vertexColors:true,transparent:true,side})
  for(let m of [haze,screen,flat])m.userData.noShadow=true
  return {lit,opaque,screen,flat,haze,box:new T.BoxGeometry()}
}
function tile(scene,kit){
  const parent=new T.Group(),batch=new Batch(parent)
  const boxList=new Map([[kit.lit,[]],[kit.opaque,[]]])
  const add=(point,q,size,color,emission)=>{
    const matrix=new T.Matrix4().compose(point,q,size)
    boxList.get(emission?kit.lit:kit.opaque).push([matrix,emission?over(color,emission):new T.Color(color)])
  }
  const Y=V(0,1,0)
  const box=(p,w,h,d,angle,color,energy=0)=>add(p,new T.Quaternion().setFromAxisAngle(Y,angle),V(w,h,d),color,energy)
  const beam=(a,b,w,color,energy=0)=>{
    const dir=b.clone().sub(a),d=dir.length()
    if(d>.001)add(a.clone().lerp(b,.5),new T.Quaternion().setFromUnitVectors(Y,dir.normalize()),V(w,d,w),color,energy)
  }
  // Yaw 0 presents the front to the origin when facing north.
  const poster=(origin,yaw,w,h,crop,tint=1,mat=kit.screen)=>{
    const co=Math.cos(yaw),si=Math.sin(yaw)
    const p=(sx,sy)=>V(origin.x+sx*w*co*.5,origin.y+h*sy*.5,origin.z-sx*w*si*.5)
    const [x,y,a,b]=crop
    const value=typeof tint==='number'?over(0xffffff,tint):tint
    batch.quad(mat,p(-1,-1),p(1,-1),p(-1,1),p(1,1),(x+1)/2048,1-(y+b-1)/2048,(x+a-1)/2048,1-(y+1)/2048,value)
  }
  const aura=(origin,yaw,w,h,color,power=.28)=>poster(origin,yaw,w,h,[0,0,2048,2048],over(color,power),kit.haze)
  const finish=()=>{
    for(const [mat,items] of boxList)if(items.length){
      const mesh=new T.InstancedMesh(kit.box,mat,items.length)
      items.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color)})
      mesh.computeBoundingSphere();parent.add(mesh)
    }
    batch.finish();scene.add(parent)
    return parent
  }
  return {box,beam,poster,aura,batch,finish}
}

// Orthonormal coordinates on the local viaduct tangent.
function frame(o,yaw){
  const co=Math.cos(yaw),si=Math.sin(yaw)
  return (x,y,z)=>V(o.x+x*co+z*si,o.y+y,o.z-x*si+z*co)
}
function tower(draw,o,yaw,w,d,h,rng,tone,close=false){
  const {box,poster}=draw,pt=frame(o,yaw)
  const foot=-o.y-42
  const tile=Math.floor(rng()*4),accent=rng()<.54?tone:palette[Math.floor(rng()*5)]
  const intensity=(rng()*.62+.38)*(close?1.15:1)
  const column=(a,b,e,f)=>{
    const ns=Math.ceil((f-e)/130)
    for(let dir=0;dir<4;dir++){
      const width=dir%2?b:a,sign=dir===1||dir===0?1:-1
      const edgeX=dir%2?a*.5*sign:0,edgeZ=dir%2?0:b*.5*sign
      for(let i=0;i<ns;i++){
        const height=(f-e)/ns
        const at=pt(edgeX,e+(i+.5)*height,edgeZ)
        const u=tile*512
        poster(at,yaw+dir*tau/4,width,height,[u,0,Math.min(width*16,512),Math.min(1024,height*11)],intensity)
      }
    }
    box(pt(0,f,0),a+.68,1.05,b+.68,yaw,steel)
    if(close||rng()>.43)box(pt(0,f+.68,0),a+.35,.23,b+.35,yaw,accent,2.4)
  }
  column(w,d,foot,h)
  const tier=rng()>.25
  if(tier){
    column(w*.78,d*.79,h+1,h+12)
    box(pt(0,h+13,0),w*.42,3,d*.61,yaw,black)
  }
  for(let side of [-1,1]){
    const x=side*(w*.5+.05),z=(d*.5-.3)
    box(pt(x,h*.5,z),close?.61:.84,h,1.05,yaw,steel)
    box(pt(x+side*.34,h*.5,z+.03),.28,h*.89,.42,yaw,accent,1.9)
    if(close){
      box(pt(x,h*.5,-z),.55,h,.92,yaw,steel)
      box(pt(x+side*.28,h*.5,-z),.17,h*.82,.24,yaw,tone,1.2)
      const z2=(rng()-.5)*d*.52
      box(pt(x,h*.53,z2),.66,h*.94,1.04,yaw,black)
      box(pt(x+side*.37,h*.55,z2),.12,h*.87,.3,yaw,tone,1.45)
    }
  }
  if(rng()>.46){
    const top=h+(tier?14:1),a=rng()*23+8
    box(pt(.2,top+a*.5,-d*.27),.48,a,.48,yaw,steel)
    box(pt(.2,top+a,-d*.27),.53,1,.53,yaw,pink,4)
    box(pt(-2,top+a*.27,-d*.27),.46,a*.54,.46,yaw,steel)
  }
}

// Towers in the distance occupy a world grid. Keep an empty buffer around the
// spline rather than approximate clearance against just its control polygon.
function skyline(scene,track,kit){
  const rng=random(5407),land=[]
  for(let s=0;s<track.length;s+=13)land.push(track.pos(s))
  const far=[]
  for(let a=-2;a<6;a++)for(let b=-4;b<4;b++){
    const draw=tile(scene,kit)
    for(let i=0;i<5;i++)for(let j=0;j<5;j++){
      const x=(a*5+i+.21+.56*rng())*65,z=(b*5+j+.25+.47*rng())*65
      let nearest=1e6
      for(const p of land)nearest=Math.min(nearest,(x-p.x)**2+(z-p.z)**2)
      if(nearest<(x>930?146:76)**2||nearest>465*465)continue
      const h=38+rng()**1.9*220
      const tone=palette[Math.floor(rng()*5)]
      tower(draw,V(x,0,z),rng()>.27?0:tau/8,22+22*rng(),27+17*rng(),h,rng,tone)
    }
    if(draw.batch.maps.size)far.push([draw.finish(),(a+.5)*325,(b+.5)*325])
  }
  const water=new T.Mesh(new T.PlaneGeometry(3700,3200),new T.MeshBasicMaterial({color:0x0d142b}))
  water.position.set(500,-36,-110);water.rotation.x=-Math.PI/2;scene.add(water)
  return cam=>{
    for(const [group,x,z] of far)group.visible=(cam.position.x-x)**2+(cam.position.z-z)**2<875**2
  }
}

function market(draw,track,s,side,tone,rng,index){
  const {box,poster,aura}=draw,yaw=-track.yaw(s)
  const d=20+7*rng(),w=17+8*rng(),h=32+rng()**1.32*101
  const dist=16.8+rng()*4
  const center=track.pos(s,side*(dist+w*.5))
  tower(draw,center,yaw,w,d,h,rng,tone,true)
  const pt=frame(track.pos(s,side*dist),yaw),toward=yaw-side*tau/4
  // The 3D service collar below the glass tower carries a recessed display.
  box(pt(-side*.54,3.55,0),3,11,d+1,yaw,black)
  for(let y of [1.1,2,8.2,8.8,12.1]){
    box(pt(-side*1.16,y,0),2.51,.39,d+1.3,yaw,steel)
    if(y===8.2||y===1.1)box(pt(-side*2.52,y,0),.14,.12,d+1.1,yaw,tone,2.8)
  }
  for(let i=-3;i<=3;i++){
    const z=d*i/7
    box(pt(-side*2.07,5,z),.74,5.8,.49,yaw,steel)
    const x=-side*2.22
    box(pt(x,5.3,z+.4),.22,4.52,.1,yaw,white,1.2)
    box(pt(x,5.3,z+1.28),.21,4,1.46,yaw,tone,.12+rng()*.39)
    for(let y of [4.4,5.95])box(pt(x-side*.18,y,z+1.28),.2,.08,1.56,yaw,black)
  }
  const t=index%4
  if(index%3!==2){
    const angle=yaw-side*.54
    const height=Math.min(h-12,14+rng()*6)
    const width=Math.min(w-.4,height)
    const base=pt(side*(w*.5+.16),height/2+11,d*.5+.67)
    box(base,width+.83,height+.84,.48,angle,black)
    const rel=frame(base,angle)
    poster(rel(0,0,.29),angle,width,height,[t*512,1024,512,512],1.54)
    for(let dx of [-1,1])box(rel(dx*(width/2+.14),0,.23),.1,height,.11,angle,tone,2.65)
    aura(rel(0,0,.36),angle,width*1.65,height*1.6,tone,.22)
  }
  // Vertical ribbon blades readable head on at speed.
  const size=index%3===2?4.85:3.1
  const angle=yaw-side*.34,back=pt(-side*2.45,8.6+2*size,d*.5+1.95)
  const board=frame(back,angle)
  const id=(index+(side<0?7:0))%16
  box(back,size+.26,4*size+.4,.43,angle,black)
  poster(board(0,0,.29),angle,size,4*size,[128*id,1536,128,512],1.92)
  box(board(-side*size*.51,0,.24),.095,size*4,.15,angle,tone,2)
  aura(board(0,0,.5),angle,size*3.1,size*6.5,tone,.29)
  if(index%3!==0)poster(pt(-side*.44,18.5,0),toward,12.6,12.6,[512*((t+1)%4),1024,512,512],1.1)
}

// Floating roadway. This extends the supplied asphalt and curb outwards.
// All lights are behind the barriers and below the turn direction boards.
function approach(draw,track,kit,s,t,side,tone,n){
  const {batch}=draw
  function ribbon(a,b,h,k,color){
    batch.quad(kit.flat,track.pos(s,side*a,h),track.pos(s,side*b,k),
      track.pos(t,side*a,h),track.pos(t,side*b,k),0,0,1,1,color)
  }
  ribbon(8.85,11,-.05,-.05,0x151b2a)
  ribbon(9.31,9.31,-.04,.67,0x182038)
  ribbon(9.31,9.89,.67,.68,0x354a64)
  ribbon(9.29,9.29,.55,.65,over(tone,n%7===0?.38:3.5))
  ribbon(9.28,9.28,.12,.15,over(white,2.7))
  ribbon(10.96,10.96,.02,-1.46,0x151830)
  ribbon(10.96,10.96,-1.46,-1.8,over(tone,2.3))
  ribbon(10.96,8.88,-1.8,-3.5,0x252a43)
}

function streetLight(draw,track,s,side,tone){
  const yaw=-track.yaw(s),p=frame(track.pos(s,side*10),yaw)
  const {beam,box,aura}=draw
  const a=p(0,-.25,0),b=p(0,5.37,0),c=p(side*.76,6.81,0)
  beam(a,b,.27,steel);beam(b,c,.27,steel)
  box(p(-side*.14,2.94,.14),.076,3.9,.095,yaw,tone,3.6)
  box(p(side*.78,6.83,0),.59,.18,1.56,yaw,white,3.95)
  box(p(side*.8,7,0),.67,.12,1.62,yaw,black)
  aura(p(side*.74,6.82,.77),yaw,5.76,2.28,white,.6)
  aura(p(.08,4.04,.22),yaw,4.5,10,tone,.24)
}

function crossing(draw,track,s,h,tint){
  const {box,beam}=draw,a=-track.yaw(s)+.23,pt=frame(track.pos(s,0,h),a)
  box(pt(0,0,0),44,1.06,5,a,steel)
  box(pt(0,2.32,0),43.8,3.75,4.7,a,0x182039)
  for(const side of [-1,1]){
    box(pt(0,-.55,side*2.5),44,.21,.25,a,tint,2.2)
    box(pt(0,4.4,side*2.45),44,.23,.3,a,white,2.4)
    for(let i=-8;i<8;i++){
      box(pt((i+.5)*2.5,2.5,side*2.38),2.27,2.56,.17,a,tint,i%3?.58:1.4)
      beam(pt(i*2.5,.42,side*2.58),pt((i+1)*2.5,4.46,side*2.58),.25,black)
    }
  }
}

// A suspended kinetic display: a striped solar disc, travelling scan line,
// concentric dials and broken annuli. Geometry sits above the jump envelope.
function heliograph(scene,track,s,rad,colors,time){
  const face=new T.PlaneGeometry(rad*3.18,rad*3.18)
  const mat=new T.ShaderMaterial({
    uniforms:{beat:time,low:{value:new T.Color(colors[0])},high:{value:new T.Color(colors[1])}},
    side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      varying vec2 st;
      varying float distanceM;
      void main(){
        st=(uv-.5)*3.18;
        vec4 p=modelViewMatrix*vec4(position,1.);
        distanceM=-p.z;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec2 st;
      varying float distanceM;
      uniform vec3 high,low;
      uniform float beat;
      float stripe(float x,float width,float soften){
        return 1.-smoothstep(width,width+soften,abs(x));
      }
      void main(){
        float r=length(st);
        float a=atan(st.y,st.x);
        float e=.001+min(.02,fwidth(r));
        float shift=beat*.44;
        float pct=smoothstep(-.74,.72,st.y);
        vec3 ink=mix(low,high,pct);
        float gap=1.-smoothstep(-.76,.05,st.y);
        float bar=abs(fract(st.y*12.+.1)-.5);
        float bands=1.-smoothstep(.47-.32*gap,.50-.32*gap,bar);
        float mask=(1.-smoothstep(.80,.8+e,r))*bands;
        float tick=step(.92,cos(a*56.));
        float outer=stripe(r-.995,.004,e)+.35*stripe(r-.904,.002,e);
        outer+=stripe(r-.96,.012,e)*step(-.55,cos(a*5.+shift));
        outer+=stripe(r-.86,.021,e)*tick;
        float sweep=.46*stripe(st.y-sin(shift),.016,.046);
        vec3 rgb=ink*(1.25*mask*(1.+sweep)+.34*exp(-6.*abs(r-.75))+.17*(1.-smoothstep(.76,1.5,r)));
        rgb+=mix(low,high,pct*.8+.2)*outer*2.15;
        gl_FragColor=vec4(rgb,1.-smoothstep(230.,480.,distanceM));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const mesh=new T.Mesh(face,mat)
  mesh.position.copy(track.pos(s,0,20+rad));mesh.rotation.y=-track.yaw(s)
  scene.add(mesh)
}

function mast(draw,track,s,side,direction){
  const {box,beam}=draw
  const p=frame(track.pos(s),-track.yaw(s)),a=-track.yaw(s)
  const col=side===1?cyan:white
  const foot=p(side*11.7,-1,0),top=p(side*17.4,43,0)
  beam(foot,top,2.02,steel);beam(p(side*12.16,0,0),p(side*19.5,39,0),.91,black)
  beam(p(side*10.65,.2,.86),p(side*16.26,42,.86),.21,col,3.45)
  box(p(side*17.4,43,0),2.24,.25,2.12,a,pink,4.1)
  for(let i=0;i<9;i++){
    const d=10+8.9*i
    const start=p(side*(17.2-.29*i),42-i*2.2,.4)
    const end=track.pos(s+direction*d,side*10.78,0)
    beam(start,end,.113,i%3?0x79abc9:cyan,i%3?.52:2.8)
  }
  if(side===1){
    box(p(0,31,0),31,1.13,1.77,a,steel)
    box(p(0,30.49,.92),31,.28,.12,a,cyan,3.65)
  }
}

function corridor(draw,track,s,index){
  const {beam,box}=draw
  const yaw=-track.yaw(s),p=frame(track.pos(s),yaw)
  const shade=new T.Color(cyan).lerp(new T.Color(plum),.5+.47*Math.sin(index*.3))
  for(const side of [-1,1]){
    const edges=[[10.62,-1],[10.65,6.45],[8.45,13.15],[0,14.05]]
    for(let i=0;i<3;i++){
      const [x,y]=edges[i],[u,v]=edges[i+1]
      beam(p(side*x,y,0),p(side*u,v,0),1.08,steel)
      beam(p(side*x,y,.56),p(side*u,v,.56),.18,shade,2.24)
    }
    box(p(side*11.36,3.45,0),1.57,8.76,8.5,yaw,black)
    box(p(side*11.41,6.47,0),1.38,.23,8.6,yaw,index%2?pink:cyan,1.72)
    box(p(side*10.78,9.74,0),2.7,2.36,8.7,yaw,steel)
    box(p(side*9.24,9.48,0),.26,.25,8.7,yaw,white,2.44)
  }
}
function generators(draw,track,s,side){
  const {beam,box}=draw
  const yaw=-track.yaw(s),p=frame(track.pos(s,side*34),yaw)
  const h=29+13*Math.sin(s)
  for(let i=0;i<16;i++){
    const ring=(y,r,angle=i)=>p(Math.sin(angle*tau/16)*r,y,Math.cos(angle*tau/16)*r)
    const a=i*tau/16
    box(ring((h-34)/2,12),5.1,h+34,2.55,yaw+a,steel)
    beam(ring(2,13.46),ring(h-1,13.46),.38,gold,2.3)
    for(let [y,r] of [[1,13.6],[h*.48,13.6],[h-1,13.88],[h+3,10.1]]){
      beam(ring(y,r),ring(y,r,i+1),1.24,black)
      beam(ring(y,r+.66),ring(y,r+.66,i+1),.31,i%2?pink:gold,3.41)
    }
    beam(ring(h,13),ring(h+3,10),.93,steel)
    if(i%4===0){
      beam(ring(h,9),ring(h+18,9),2.52,steel)
      beam(ring(h+18,9),ring(h+18.5,9),2.54,pink,3.1)
    }
  }
}
function rail(draw,track,kit,s,t){
  for(const [x,y,u,v,tone] of [
    [-19,8,-14,8,0x24354b],[-14,8,-14,6.2,0x20263b],[-13.98,7.75,-13.98,7.48,over(cyan,2.8)],
    [-19,6.2,-14,6.2,0x141a30],[-18.99,8,-18.99,6.2,0x181e2b]
  ])draw.batch.quad(kit.flat,track.pos(s,x,y),track.pos(t,x,y),track.pos(s,u,v),track.pos(t,u,v),0,0,1,1,tone)
}
function train(scene,kit,track,start,end){
  const cars=[]
  for(let j=0;j<6;j++){
    const draw=tile(scene,kit),{box}=draw
    box(V(0,0,0),3.28,2.85,11.5,0,0x697d8d)
    box(V(0,1.52,0),2.55,.27,10.94,0,0x242c42)
    box(V(0,.42,-5.82),2.96,1.3,.21,0,black)
    box(V(0,.42,5.82),2.96,1.3,.21,0,black)
    for(let k=-1;k<=1;k+=2){
      box(V(k*1.68,.24,0),.19,1.24,11.49,0,black)
      box(V(k*1.71,-.65,0),.13,.17,11.49,0,pink,2.86)
      box(V(k*1.69,1.04,0),.15,.075,11.49,0,cyan,2.92)
      for(let x=0;x<7;x++)box(V(k*1.8,.29,-4.57+x*1.51),.07,.97,1.18,0,x%3===1?0x2f82cf:0x85caff,1.87)
      box(V(k*1.17,-.36,-5.8),.52,.11,.16,0,white,4.5)
      box(V(k*1.17,-.36,5.8),.52,.11,.16,0,pink,4.5)
    }
    cars.push(draw.finish())
  }
  return (s,t)=>{
    const span=end-start
    let at=end+56-mod(t*39-72,span+151)
    for(let car of cars){
      car.visible=at>=start&&at<=end&&Math.abs(s-at)<480
      if(car.visible){
        track.pos(at,-16.46,9.72,car.position)
        car.rotation.set(-Math.atan(track.slope(at)),Math.PI-track.yaw(at),0,'YXZ')
      }
      at+=11.92/(1+track.curve(at)*16.46)
    }
  }
}

function traffic(scene,track,kit){
  const craft=[]
  const rng=random(209)
  // The express air lanes have their own speed and a lateral offset to the
  // circuit. They run above the open water rather than through the city walls.
  for(let i=0;i<14;i++){
    const draw=tile(scene,kit),col=i%3===0?pink:cyan
    draw.box(V(0,0,0),2.26,.72,5.5,0,0x476180)
    draw.box(V(0,.49,.5),1.94,.53,3.6,0,black)
    draw.box(V(0,-.08,2.78),1.87,.18,.24,0,pink,4.5)
    for(let side of [-1,1]){
      draw.box(V(side*1.31,-.18,.3),.69,.69,4.3,0,0x24283a)
      draw.box(V(side*1.32,-.52,.29),.62,.09,4.26,0,col,2.85)
      draw.box(V(side*1.32,-.33,4.5),.14,.11,4.4,0,col,1.65)
      draw.box(V(side*.87,-.14,-2.83),.42,.22,.18,0,white,5)
    }
    const group=draw.finish()
    craft.push({group,delay:rng()*437,lane:i%2?1:-1,alt:16+i%6*4.3,pace:30+rng()*19})
  }
  return (s,t)=>{
    for(const {group,delay,lane,alt,pace} of craft){
      const d=1060+mod(delay+t*lane*pace,600)
      group.visible=Math.abs(s-d)<420
      if(!group.visible)continue
      track.pos(d,lane*4.42,alt,group.position)
      group.rotation.set(0,-track.yaw(d)+(lane<0?Math.PI:0),0)
    }
  }
}
export function buildNeon(scene,track,assets){
  const kit=fabric(),len=track.length,rng=random(6307),time={value:0}
  midnight(scene)
  const distant=skyline(scene,track,kit),chunks=[]
  const trainStart=942,trainEnd=1492
  const cells=17
  const draws=Array.from({length:cells},()=>tile(scene,kit))
  const at=s=>draws[Math.floor(mod(s,len)*cells/len)%cells]
  const shade=(s,side)=>{
    if(s<426||s>3000)return side<0?pink:cyan
    if(s<921)return side<0?plum:pink
    if(s<1772)return side<0?blue:cyan
    if(s<2230)return side<0?cyan:plum
    if(s<2590)return side<0?gold:pink
    return side<0?pink:blue
  }
  const count=Math.ceil(len/3.4)
  for(let i=0;i<count;i++){
    const s=len*i/count,t=len*(i+1)/count,draw=at(s)
    for(let side of [-1,1]){
      const tone=shade(s,side)
      approach(draw,track,kit,s,t,side,tone,i)
      if(i%6===2&&(s<1810||s>2130))streetLight(draw,track,s,side,tone)
    }
    if(s>trainStart-3&&s<trainEnd){
      rail(draw,track,kit,s,t)
      if(i%11===0)draw.box(track.pos(s,-16.52,-21),2.4,54,3,-track.yaw(s),steel)
    }
  }
  // Vary density: the high-speed viaduct and the harbor panorama open the
  // sightline between tall, close-packed streets and the power station.
  for(let side of [-1,1]){
    let index=side>0?0:5
    for(let s=side>0?13:32;s<len-4;s+=35.7,index++){
      if(s>911&&s<1586||s>1586&&s<1740&&side<0||s>2220&&s<2585&&side>0||s>2620&&s<2930)continue
      market(at(s),track,s,side,shade(s,side),rng,index)
    }
  }
  for(const [s,h,color] of [[301,19,cyan],[493,17,pink],[614,22,pink],[788,14,cyan],
    [1704,16,blue],[2177,14,plum],[2564,22,pink],[3198,18,cyan]])crossing(at(s),track,s,h,color)
  for(let s=1830,i=0;s<2110;s+=8,i++)corridor(at(s),track,s,i)
  for(let s=2250;s<2560;s+=52)generators(at(s),track,s,1)
  for(const [s,dir] of [[1096,1],[1241,-1],[2738,1],[2855,-1]]){
    for(const side of [-1,1])mast(at(s),track,s,side,dir)
  }
  heliograph(scene,track,185,32,[pink,gold],time)
  heliograph(scene,track,2890,51,[plum,cyan],time)
  for(let i=0;i<cells;i++)chunks.push([draws[i].finish(),(i+.5)*len/cells])
  const express=train(scene,kit,track,trainStart,trainEnd),drones=traffic(scene,track,kit)
  return (s,cam,eco,t)=>{
    s=mod(s,len)
    time.value=t
    distant(cam)
    for(let [part,center] of chunks)part.visible=Math.abs(mod(center-s+len*.5,len)-len*.5)<(eco?535:670)
    express(s,t);drones(s,t)
  }
}
