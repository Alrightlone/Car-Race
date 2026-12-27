import * as T from 'three'
import {random,canvasTexture} from './assets.js'
import {clamp} from './track.js'
import {Batch} from './road.js'

// Fictional closed circuit on the plateau. X east, Z south, elevation in metres.
export const giza={
  name:'吉萨金字塔',id:'giza',width:7.6,
  points:[
    [0,0,0],[2,-124,0],[24,-215,0],[95,-268,0],[226,-263,0],[336,-301,1],
    [404,-397,4],[383,-534,8],[310,-650,8],[169,-695,4],[64,-683,1],[-56,-695,.1],
    [-222,-728,0],[-358,-676,.1],[-421,-570,3],[-386,-459,8],[-328,-350,10],
    [-328,-219,7],[-383,-92,2],[-360,51,0],[-245,161,0],[-115,180,0],[-25,117,0]
  ],
  sections:[[0,'金字塔大道'],[.069,'狮身人面像'],[.142,'东侧遗址'],[.206,'赤岩山口'],
    [.307,'日轮神殿'],[.386,'棕榈绿洲'],[.504,'列柱长廊'],[.594,'西部沙丘'],
    [.697,'观景高地'],[.782,'王陵峡谷'],[.892,'方尖碑弯道'],[.974,'金字塔大道']]
}

const TAU=Math.PI*2
const vec=(x,y,z)=>new T.Vector3(x,y,z)
function smooth(lo,hi,x){
  const t=clamp((x-lo)/(hi-lo))
  return t*t*(3-2*t)
}

// The sand heightfield shares the race datum at the track. Terrain sampling
// is local in space, not progress, to keep the far side of each turn intact.
function plateau(track,scene,images){
  const sectors=new Map()
  const cell=(x,z)=>Math.floor(x/42)*512+Math.floor(z/42)
  for(let s=0;s<track.length;s+=4){
    const p=track.pos(s)
    const yaw=track.yaw(s),grade=track.slope(s)
    p.gradeX=Math.sin(yaw)*grade;p.gradeZ=-Math.cos(yaw)*grade
    for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++){
      const key=cell(p.x+a*42,p.z+b*42)
      if(!sectors.has(key))sectors.set(key,[])
      sectors.get(key).push(p)
    }
  }
  function nearest(x,z){
    const points=sectors.get(cell(x,z))
    let d=1e6,node
    if(points)for(let p of points){
      const t=(p.x-x)**2+(p.z-z)**2
      if(t<d){d=t;node=p}
    }
    return [Math.sqrt(d),node]
  }
  function level(x,z){
    const [r,node]=nearest(x,z)
    const road=node?node.y-.163+clamp((x-node.x)*node.gradeX+(z-node.z)*node.gradeZ,-.18,.18):-.163
    if(r<15)return road
    const t=x*.027+z*.019+Math.sin(z*.042)*.48+Math.cos(x*.024)*.48
    const roll=(.5+.5*Math.sin(t))**2
    const dunes=roll*(10+6*Math.cos(.043*z))+.8*Math.sin(t*2.5)+2.8*Math.sin(x*.06+z*.036)
    const ridge=Math.hypot(Math.max(0,Math.abs(x)-409),Math.max(0,Math.abs(z+270)-455))
    const escarpment=27*smooth(25,200,ridge)*(1+.52*Math.cos(.028*x+.012*z)+.2*Math.cos(.066*z-.046*x))
    let y=1+dunes+escarpment+1.2*Math.cos(z*.22)*Math.sin(x*.27)
    // Leave a clear sightline to the pyramids from the southern approach.
    y*=.17+.83*smooth(69,142,Math.abs(x))
    const plaza=Math.max(Math.abs(x-58)-245,Math.abs(z+440)-146)
    y*=smooth(0,54,plaza)
    const lake=Math.hypot((x+36)/128,(z+610)/43)+.07*Math.sin(z*.09+x*.07)
    y-=smooth(1.32,.90,lake)*(y+3)
    return road+(y-road)*smooth(15,60,r)
  }
  const sand=new T.MeshLambertMaterial({color:0xf0c48d,side:T.FrontSide})
  sand.onBeforeCompile=program=>{
    program.uniforms.rockFace={value:images.Cliff}
    program.uniforms.granules={value:images.Gravel}
    program.vertexShader='varying vec3 sandPos; varying float cliffs;\n'+program.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      cliffs=1.-smoothstep(.64,.94,normal.y);
      sandPos=position;`)
    program.fragmentShader='varying vec3 sandPos;varying float cliffs;uniform sampler2D rockFace,granules;\n'+program.fragmentShader.replace('#include <map_fragment>',`
      vec2 xz=sandPos.xz;
      vec3 rocks=texture2D(rockFace,xz*.066).rgb;
      float rock=dot(rocks,vec3(.27,.61,.12));
      float grain=texture2D(granules,xz*.36).g;
      float cloud=texture2D(granules,xz*.009).r;
      float detail=1.-smoothstep(15.,110.,distance(cameraPosition,sandPos));
      float ripple=dot(xz,vec2(11.7,16.3))+.94*sin(xz.x*1.63+xz.y*1.27)+.66*sin(xz.y*1.56-xz.x*.86);
      float striation=.072*detail*(sin(ripple)+.48*sin(ripple*2.));
      float e=clamp(cloud*1.35+.78,.70,1.21);
      vec3 limestone=vec3(.49,.264,.143)*(.45+2.4*rock);
      vec3 quartz=diffuseColor.rgb*(.82+.76*grain+striation)*e;
      diffuseColor.rgb=mix(quartz,limestone,cliffs);
    `)
  }
  // Pieces are independently frustum-culled with a short range in eco mode.
  const ground=[]
  const edge=144,steps=36
  for(let tx=-6;tx<6;tx++)for(let tz=-8;tz<4;tz++){
    const x=tx*edge,z=tz*edge,g=new T.PlaneGeometry(edge,edge,steps,steps)
    g.rotateX(-Math.PI/2);g.translate(x+edge/2,0,z+edge/2)
    const pos=g.attributes.position
    for(let i=0;i<pos.count;i++)pos.setY(i,level(pos.getX(i),pos.getZ(i)))
    g.computeVertexNormals();g.computeBoundingSphere()
    const obj=new T.Mesh(g,sand);obj.receiveShadow=true;scene.add(obj)
    ground.push(obj)
  }
  const lake=new T.Mesh(new T.PlaneGeometry(322,125),new T.MeshStandardMaterial({
    color:0x249fa2,metalness:.31,roughness:.22,normalMap:images.TarmacN,normalScale:new T.Vector2(.72,.28)
  }))
  lake.rotation.x=-Math.PI/2;lake.position.set(-36,-1.31,-610)
  const uv=lake.geometry.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*17,uv.getY(i)*23)
  scene.add(lake)
  return {level,nearest,ground}
}

function weathered(images,base=0xe8ad71){
  const mat=new T.MeshLambertMaterial({color:base,side:T.DoubleSide})
  mat.onBeforeCompile=s=>{
    s.uniforms.stone={value:images.Cliff}
    s.vertexShader='varying vec3 limestone;varying vec3 face;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec4 p=vec4(position,1.);
      face=normal;
      #ifdef USE_INSTANCING
        p=instanceMatrix*p;
        face=mat3(instanceMatrix)*face;
      #endif
      limestone=(modelMatrix*p).xyz;
      face=normalize(mat3(modelMatrix)*face);
    `)
    s.fragmentShader='uniform sampler2D stone;varying vec3 limestone,face;\n'+s.fragmentShader.replace('#include <map_fragment>',`
      vec3 ap=abs(face);
      vec2 uv=ap.y>.75?limestone.xz:ap.x>ap.z?limestone.zy:limestone.xy;
      vec3 color0=texture2D(stone,uv*.103).rgb;
      vec3 color1=texture2D(stone,uv*.27).rgb;
      float grain=dot(color0+color1,vec3(.175,.228,.10));
      float seam=abs(fract(limestone.y*.932+.07*grain)-.5);
      float chip=.88+.12*smoothstep(.0,.025,seam);
      diffuseColor.rgb*=clamp(.45+grain*2.76,.41,1.31)*chip;
      float mineral=texture2D(stone,uv*.026).g;
      diffuseColor.rgb*=.75+.66*mineral;
      #ifndef USE_INSTANCING
        // Fine limestone courses sitting under each larger stepped ledge.
        vec2 brick=uv*vec2(.33,.725);
        brick.x+=.5*mod(floor(brick.y),2.);
        vec2 line=abs(fract(brick+.5)-.5);
        vec2 edge=1.-smoothstep(vec2(.003),fwidth(brick)*.74+vec2(.022),line);
        float d=distance(cameraPosition,limestone);
        diffuseColor.rgb*=1.-max(edge.x,edge.y)*.26*(1.-smoothstep(145.,512.,d));
        diffuseColor.rgb*=.74+.26*smoothstep(.0,.15,fract(limestone.y*.362));
      #endif
    `)
  }
  return mat
}

// Raised rocky outcrops, with cap and apron stones at different erosion depths.
function addSpurs(track,place,level,nearest,rng){
  function spur(x,z,r,h){
    if(nearest(x,z)[0]<r*1.5+11)return
    let y=level(x,z)-r*.23
    const yaw=rng()*6.28
    const split=1.8+rng()*1.2,depth=.91+rng()*.48
    const sheer=.47+rng()*.46
    const layers=3+Math.floor(rng()*3)
    const strata=[0xc68b5a,0xc99565,0xc69772,0xca915d,0xc4946e]
    const accent=strata[Math.floor(rng()*strata.length)]
    let ix=0,iz=0
    for(let j=0;j<layers;j++){
      const d=r*(1.44-sheer*j/layers),height=h*(.74+rng()*.71)/layers
      place('crag',x+ix,y+height*.26,z+iz,d*1.13,height*1.23,d*depth,yaw+rng()*.21,j%3===1?0xcf9263:accent)
      // Deep vertical fractures split the sedimentary masses into buttresses.
      if(j===0)for(let k=0;k<3;k++){
        const angle=yaw+split*k
        const bx=x+r*.69*Math.sin(angle),bz=z+r*.69*Math.cos(angle)
        if(nearest(bx,bz)[0]<10+r*.74)continue
        const size=h*(.26+rng()*.41)
        place('crag',bx,y+size*.24,bz,r*(.55+rng()*.38),size,r*.7,angle,accent)
      }
      y+=height*.78;ix+=(rng()-.5)*r*.21;iz+=(rng()-.5)*r*.21
    }
    for(let j=0;j<13;j++){
      const a=j*2.4,px=x+r*.96*Math.cos(a),pz=z+r*.96*Math.sin(a),k=r*(.05+rng()*.28)
      if(nearest(px,pz)[0]>11+k)place('boulder',px,level(px,pz)-.15,pz,k*1.4,k,k,a,0xc68958)
    }
  }
  for(let i=0;i<63;i++){
    const s=518+rng()*450
    const p=track.pos(s,(rng()>.7?-1:1)*(24+rng()*107))
    spur(p.x,p.z,6+rng()*14,8+rng()*41)
  }
  for(let i=0;i<57;i++){
    const p=track.pos(1600+rng()*775,27+rng()*124)
    spur(p.x,p.z,9+rng()*19,9+rng()*32)
  }
  for(let i=0;i<77;i++){
    const a=i*2.4
    spur(750*Math.cos(a),-241+713*Math.sin(a),21+rng()*35,21+rng()*63)
  }
}

// A processional avenue carved out of repeated stone drums. Instanced
// batches are split spatially for both shadow frusta and the rear camera.
function masonry(scene,images,track){
  const block=new T.BoxGeometry()
  const rock=new T.DodecahedronGeometry(.6,0)
  const positions=rock.attributes.position
  for(let i=0;i<positions.count;i++){
    const x=positions.getX(i),y=positions.getY(i),z=positions.getZ(i)
    positions.setXYZ(i,x*(1.07+y*.26),y*.87+.057*Math.sin(z*11+x*2),z+x*y*.28)
  }
  rock.computeVertexNormals()
  const crumble=new T.CylinderGeometry(.486,.548,1,11,2)
  for(let i=0;i<crumble.attributes.position.count;i++){
    const a=crumble.attributes.position,x=a.getX(i),z=a.getZ(i),y=a.getY(i)
    const scale=1+.14*Math.sin(x*17+z*4)+.051*Math.cos(z*21+y*3)
    a.setXYZ(i,x*scale+.044*Math.sin(y*5),y+.105*Math.sin(x*12+z*3)-.15*z,z*scale+.04*Math.cos(x*11+y))
  }
  crumble.computeVertexNormals()
  const geometry={
    block,crag:crumble,boulder:rock,spike:new T.CylinderGeometry(.03,.705,1,4,1).rotateY(Math.PI*.25),
    shaft:new T.CylinderGeometry(.412,.5,1,4,1).rotateY(Math.PI*.25),
    pillar:new T.CylinderGeometry(.47,.5,1,14),moulding:new T.CylinderGeometry(.52,.43,1,14),
    trunk:new T.CylinderGeometry(.32,.5,1,8),flag:block,gold:block
  }
  const sandstone=weathered(images,0xffffff)
  const metal=new T.MeshStandardMaterial({metalness:.73,roughness:.26})
  const paint=new T.MeshLambertMaterial()
  const bark=images.Bark?.clone()
  if(bark){bark.wrapS=bark.wrapT=T.RepeatWrapping;bark.repeat.set(1,6);bark.needsUpdate=true}
  const husk=new T.MeshLambertMaterial({map:bark||null,color:bark?0xffffff:0x976e3d})
  const obj=new T.Object3D(), color=new T.Color(),set=new Map(),chunks=[]
  function place(kind,x,y,z,w,h,d,yaw,tint,tilt=0){
    const tag=kind+':'+Math.floor(x/261)+':'+Math.floor(z/261)
    if(!set.has(tag))set.set(tag,{kind,items:[]})
    obj.position.set(x,y,z);obj.rotation.set(0,yaw,tilt,'YXZ');obj.scale.set(w,h,d)
    obj.updateMatrix()
    set.get(tag).items.push([obj.matrix.clone(),tint])
  }
  function bake(){
    for(const {kind,items} of set.values()){
      const mat=kind==='gold'?metal:kind==='trunk'?husk:kind==='flag'?paint:sandstone
      const mesh=new T.InstancedMesh(geometry[kind],mat,items.length)
      items.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,color.set(c))})
      mesh.receiveShadow=true;mesh.castShadow=true
      mesh.computeBoundingSphere();scene.add(mesh);chunks.push(mesh)
    }
    set.clear()
    return chunks
  }
  return {place,bake}
}

function temples(track,place,level,rng){
  const stone=0xf4c991,trims=0xd9965c,lapis=0x164651,ochre=0xd18f34
  function column(s,d,h){
    const p=track.pos(s,d),base=level(p.x,p.z)-.48
    const part=(k,w,y,height,c)=>place(k,p.x,base+y+height*.5,p.z,w,height,w,-track.yaw(s),c)
    part('block',3.68,0,1,stone)
    part('pillar',3.14,.94,.61,trims)
    part('pillar',2.87,1.54,.27,stone)
    const rows=Math.max(2,Math.floor((h-2.6)/1.29)),dh=(h-2.7)/rows
    for(let j=0;j<rows;j++){
      part('pillar',2.41-j*.043,1.78+dh*j,dh-.026,rng()>.83?0xe8b574:stone)
    }
    if(h<8)return
    part('pillar',2.3,h-.96,.16,lapis)
    part('pillar',2.42,h-.82,.15,ochre)
    part('moulding',3.02,h-.68,1.21,trims)
    part('pillar',3.28,h+.5,.27,stone)
    part('block',3.3,h+.75,.43,stone)
  }
  function obelisk(s,x,scale){
    const p=track.pos(s,x),b=level(p.x,p.z)-.52,yaw=-track.yaw(s)
    function layer(key,w,y,h,c){
      place(key,p.x,b+scale*(y+h*.5),p.z,w*scale,h*scale,w*scale,yaw,c)
    }
    layer('block',5.4,0,1.1,stone)
    layer('block',4.75,1.09,.44,trims)
    layer('block',4.06,1.51,1.6,stone)
    layer('block',4.39,3.1,.32,lapis)
    layer('block',4.13,3.39,.4,ochre)
    layer('shaft',4.6,3.76,19.41,0xd49a69)
    layer('spike',2.77,23.14,2.89,0xfcc76b)
    for(let j=0;j<10;j++){
      const a=1.59-j*.029
      const x0=p.x+Math.sin(yaw)*a,z=p.z+Math.cos(yaw)*a
      place('flag',x0,b+(5+j*1.69)*scale,z,.68*scale,.124*scale,.22,yaw,0x895432)
      place('flag',x0,b+(5.52+j*1.69)*scale,z,.19*scale,.81*scale,.23,yaw,0x895432)
    }
  }
  for(const side of [-1,1]){
    for(let [s,dist,size] of [[82,14,.97],[973,14,1.22],[1648,16,.98],[2467,14,1.16],[2912,14,1]]){
      obelisk(s,side*dist,size)
    }
    for(let [start,count,extent] of [[111,12,14],[458,8,17],[1377,20,12.5],[2468,12,13.6],[2755,9,24]]){
      for(let j=0;j<count;j++){
        const s=start+j*9
        column(s,extent*side,rng()>.23?9+rng()*.63:3.57+rng()*4.8)
        if(j%2===0&&rng()>.24)column(s,side*(extent+6),4.5+rng()*7)
      }
    }
  }
  // A sandstone pylon straddles the far straight. The lowest lintel has
  // over nine metres of headroom even for the highest follow camera.
  for(const station of [1080,2655]){
    let y=-track.yaw(station)
    const stoneAt=(x,h,w,d,l,c,k='block')=>{
      const q=track.pos(station,x)
      place(k,q.x,q.y+h,q.z,w,d,l,y,c)
    }
    for(const side of [-1,1]){
      for(let j=0;j<14;j++)stoneAt(side*16,j*1.42-.32,12.21-j*.164,1.408,10.85-j*.19,j%4?stone:0xe6ae74)
      for(let j=0;j<3;j++)stoneAt(side*16,18.99+j*.39,11.23+j*.39,.41,9.07+j*.35,[lapis,ochre,trims][j])
      for(let j=0;j<5;j++)for(let k=0;k<2;k++){
        const q=track.pos(station-5.42+j*.1,side*(14+k*4))
        place('block',q.x,q.y+2.65+3*j,q.z,1.39,2.05,.37,y,trims)
      }
    }
    stoneAt(0,11.12,23.84,2.6,5.23,stone)
    stoneAt(0,12.73,24.18,.63,5.51,lapis)
    stoneAt(0,13.24,24.21,.42,5.87,ochre)
    stoneAt(0,13.94,24.37,1.04,6.52,trims)
    const centre=track.pos(station-3.48,0,12.71)
    place('gold',centre.x,centre.y,centre.z,9.2,.23,.12,y,0xffc529)
  }
}


// Slit the leaf cards between the pinnae; an unbroken central rachis keeps
// their silhouette readable at middle distance when the texture is minified.
function bladeTexture(){
  const width=96,height=256,buf=new Uint8Array(width*height*4)
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
    const x=i/width*2-1,v=j/height,k=(j*width+i)*4
    const vein=28*v-Math.abs(x)*1.68+.071*Math.cos(v*45)+.048*Math.sin(55*x)
    const t=vein-Math.floor(vein)
    const open=Math.abs(x)>.047&&(t>.9-.33*Math.abs(x)||Math.abs(x)>.86+.14*Math.sin(v*191))
    const light=(1.-.32*Math.abs(x))*(.93+.18*Math.cos(v*8))*(1-.23*t)
    buf[k]=Math.min(255,248*light);buf[k+1]=Math.min(255,255*light)
    buf[k+2]=Math.min(255,205*light);buf[k+3]=open?0:255
  }
  const texture=new T.DataTexture(buf,width,height)
  texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter
  texture.generateMipmaps=true;texture.needsUpdate=true
  return texture
}

// Poles are always outside the shoulder. The cloth trails away from traffic.
function pennants(scene,track,place,level){
  const atlas=canvasTexture(512,512,(c,w,h)=>{
    const fill=(x,y,a,b,color)=>{c.fillStyle=color;c.fillRect(x,y,a,b)}
    function stroke(points,color,size){
      c.strokeStyle=color;c.lineWidth=size;c.beginPath()
      for(let [x,y] of points)c.lineTo(x,y)
      c.stroke()
    }
    fill(0,0,w,h,'#143a40')
    fill(256,0,256,h,'#eee0bd')
    for(let i=0;i<2;i++){
      const x=256*i,color=i?'#143a40':'#ebc075'
      fill(x+7,0,8,h,color)
      fill(x+240,0,8,h,color)
      fill(x,0,256,13,color)
      fill(x,h-36,256,18,color)
      fill(x,h-13,256,6,'#d74729')
      c.textAlign='center';c.fillStyle=color
      c.font='italic 900 86px barlow,sans-serif';c.fillText('GIZA',x+127,238,202)
      c.font='italic 700 34px barlow,sans-serif';c.fillText('MISTLINE',x+127,285)
      c.beginPath();c.arc(x+128,60,21,0,TAU);c.fill()
      stroke([[x+44,150],[x+114,81],[x+183,150],[x+44,150]],color,7)
      stroke([[x+120,150],[x+169,103],[x+218,150],[x+119,150]],color,7)
      for(let j=0;j<3;j++)stroke([[x+49,325+j*36],[x+128,364+j*36],[x+207,325+j*36]],color,14)
    }
  })
  const clock={value:0},mat=new T.MeshLambertMaterial({map:atlas,side:T.DoubleSide})
  mat.userData.noShadow=true
  mat.onBeforeCompile=s=>{
    s.uniforms.windClock=clock
    s.vertexShader='uniform float windClock;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float gust=windClock*1.9+position.x*.5+position.z*.7;
      transformed.z+=(1.-uv.y)*(.18*sin(gust+uv.y*5.)+.07*cos(uv.y*11.+gust*1.4));`)
  }
  const posts=new Batch(scene)
  for(let [first,number] of [[-60,8],[284,6],[1144,6],[1541,6],[2302,7],[2666,6]]){
    for(let i=0;i<number;i++)for(let side of [-1,1]){
      const s=first+18*i,q=track.pos(s,10.82*side)
      const y=level(q.x,q.z)
      place('gold',q.x,y+3,q.z,.073,6.36,.073,0,0x3f3733)
      place('gold',q.x,y+6.22,q.z,.162,.164,.162,0,0xfab842)
      const at=(x,v)=>track.pos(s,side*(10.82+x),2.34+3.55*v)
      const k=(i%2)*.5
      for(let j=0;j<7;j++){
        const l=j/7,r=(j+1)/7
        posts.quad(mat,at(.08,l),at(1.72,l),at(.08,r),at(1.72,r),side>0?k:k+.5,l,side>0?k+.5:k,r)
      }
    }
  }
  posts.finish()
  return clock
}

function oases(scene,track,place,level,nearest,rng){
  const group=new T.Group(),fronds=new Batch(group)
  const leaf=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true,map:bladeTexture(),alphaTest:.4})
  function palm(x,z,h){
    const y=level(x,z)-.31
    if(y< -1.6||nearest(x,z)[0]<11)return
    const a=rng()*TAU
    place('trunk',x,y+h/2,z,.074*h,h,.074*h,a,0xfad6ae)
    for(let j=0;j<15;j++){
      let phi=j*2.4+a
      const dir=vec(Math.cos(phi),0,Math.sin(phi))
      const cross=vec(-dir.z,0,dir.x)
      const ratio=j/14,w=h*(.27+.176*ratio)*(.8+rng()*.33)
      const center=t=>vec(x,y+h+t*h*(.46-.36*ratio-.34*t),z).addScaledVector(dir,t*w)
      const col=[0x667334,0x526527,0x427135,0x687631,0x3f5927][j%5]
      for(let k=0;k<6;k++){
        let t=k/6,u=(k+1)/6
        const edge=(v,d)=>center(v).addScaledVector(cross,d*h*(.009+.051*Math.sin(v*Math.PI)))
        fronds.quad(leaf,edge(t,-1),edge(t,1),edge(u,-1),edge(u,1),0,t,1,u,col)
      }
    }
  }
  for(let i=0;i<81;i++){
    const a=i*2.40
    palm(-36+(137+rng()*14)*Math.sin(a),-610+(45+rng()*12)*Math.cos(a),6+rng()*8)
  }
  for(let s of [56,196,356,511,849,1277,1540,2021,2239,2420,2751,2860])for(let sign of [-1,1]){
    if(rng()<.34)continue
    for(let i=0;i<5;i++){
      const p=track.pos(s+rng()*29,(12.25+rng()*11)*sign)
      palm(p.x,p.z,7+rng()*9)
    }
  }
  fronds.finish();scene.add(group)
}

export function buildGiza(scene,track,assets){
  const rng=random(19288),{images,models}=assets
  const {ground,level,nearest}=plateau(track,scene,images)
  const {place,bake}=masonry(scene,images,track)
  addSpurs(track,place,level,nearest,rng)
  temples(track,place,level,rng)
  oases(scene,track,place,level,nearest,rng)
  for(let i=0;i<2450;i++){
    const q=track.pos(track.length*rng(),(rng()>.5?-1:1)*(9.56+24*rng()**2))
    const size=.093+1.84*rng()**3
    if(nearest(q.x,q.z)[0]<9.47+size)continue
    place('boulder',q.x,level(q.x,q.z)-.16*size,q.z,size,.61*size,.86*size,TAU*rng(),i%3?0xd4b181:0xc48853)
  }
  const complex=models.Giza.clone()
  const b=new T.Box3().setFromObject(complex)
  const scale=444/(b.max.x-b.min.x)
  const colors=[0xf5ca8e,0xe3b078,0xecc892,0xd49c5c,0xffdfb0,0xedb970,0xbe894d]
  const finishes=new Map()
  complex.traverse(o=>{
    if(!o.isMesh)return
    const name=o.material.name
    if(!finishes.has(name)){
      const tone=/Cream/.test(name)?0xffe6c1:/Relief/.test(name)?0xbc895c:/Sandstone/.test(name)?0xefbc7d:colors[finishes.size%colors.length]
      finishes.set(name,weathered(images,tone))
    }
    o.material=finishes.get(name)
    o.castShadow=true;o.receiveShadow=true
  })
  complex.scale.multiplyScalar(scale)
  complex.rotation.y-=.19
  complex.position.set(58,.06-(b.min.y+3.37)*scale,-440)
  scene.add(complex)
  const clock=pennants(scene,track,place,level)
  const meshes=bake()
  return (s,cam,eco,t=0)=>{
    clock.value=t
    const p=cam.position
    for(let tile of ground)tile.visible=tile.geometry.boundingSphere.center.distanceToSquared(p)<(eco?616:977)**2
    for(let mesh of meshes){
      const sphere=mesh.boundingSphere
      const d=p.distanceTo(sphere.center)-sphere.radius
      mesh.visible=d<(eco?399:822)
      mesh.castShadow=d<100&& !eco
    }
  }
}
