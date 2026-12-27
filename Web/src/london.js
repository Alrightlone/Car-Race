import * as T from 'three'
import {canvasTexture, random} from './assets.js'
import {Batch} from './road.js'

// A fictional, compact riverside GP. The Thames crosses the circuit twice.
// The control points are east, south, height, in metres.
export const london = {
  id:'london',name:'伦敦街头',width:7.4,
  points:[[0,0,0],[0,-152,0],[0,-265,0],[21,-345,0],[103,-393,0],
    [224,-376,0],[324,-414,0],[431,-486,0],[542,-493,0],[635,-431,0],
    [665,-328,0],[665,-217,0],[665,56,0],[665,150,0],[625,246,0],
    [516,273,0],[391,223,0],[282,231,0],[158,306,0],[50,302,0],
    [-12,238,0],[-10,155,0],[0,83,0]],
  sections:[[0,'威斯敏斯特桥'],[.085,'议会广场'],[.164,'白厅大道'],[.269,'金融城'],
    [.392,'伦敦塔北岸'],[.458,'伦敦塔桥'],[.586,'泰晤士南岸'],[.709,'博罗集市'],
    [.803,'河畔商街'],[.905,'兰贝斯弯'],[.976,'威斯敏斯特桥']]
}

const PI=Math.PI,tau=2*PI
const v=(x,y,z)=>new T.Vector3(x,y,z)
const black=0x1a2026,stone=0xc7b198,pale=0xe1d2b8,iron=0x193b38,amber=0xffcd71
const white=0xe5edeb,glass=0x253b4c,red=0xcc1820,blue=0x15608c,slate=0x454854
const riverN=-184,riverS=49

// Build a tiled atlas of brick and limestone terraces; recess, blinds, stone
// jambs and the pub/shop fronts are drawn at the facade's own texel density.
function cityAtlas(){
  const rand=random(847)
  const tex=canvasTexture(2048,2048,(c,w,h)=>{
    const panel=(x,y,a,b,k)=>{c.fillStyle=k;c.fillRect(x,y,a,b)}
    const solid=(x,y,s,k,font,max=500)=>{
      c.fillStyle=k;c.font=font;c.textAlign='center';c.textBaseline='middle'
      c.fillText(s,x,y,max)
    }
    for(let tile=0;tile<8;tile++){
      c.save();c.translate(tile%4*512,Math.floor(tile/4)*768)
      const brick=tile<4
      const shade=['#7c4434','#a16448','#68594f','#904e3b','#d3c7ac','#b3a594','#979797','#c5b9a5'][tile]
      panel(0,0,512,768,shade)
      const brickw=brick?14:66,brickh=brick?5:23
      for(let y=0;y<768;y+=brickh)for(let x=(y/brickh)%2?-brickw*.5:0;x<512;x+=brickw){
        const a=rand()*.19
        panel(x,y,brickw-.5,brickh-.75,(rand()>.47?'rgba(42,20,10,':'rgba(247,227,209,')+a+')')
      }
      for(let j=0;j<4;j++){
        const y=31+145*j
        for(let a=0;a<5;a++){
          let x=24+100*a
          const lit=rand()>.76
          panel(x-6,y-6,72,118,'#26190f33')
          panel(x-3,y,66,104,brick?'#a38e76':'#cdc3b0')
          panel(x,y+1,60,98,'#1b2026')
          const shade=c.createLinearGradient(0,y,0,y+87)
          shade.addColorStop(0,lit?'#ac7243':'#6c828f')
          shade.addColorStop(.36,lit?'#ffdf9c':'#445563')
          shade.addColorStop(1,lit?'#8b5733':'#1e2630')
          panel(x+4,y+6,52,88,shade)
          panel(x+4,y+6,52,4+rand()*22,'#141a2375')
          const trim=brick?'#daceb9':'#575254'
          panel(x+28,y+4,3,92,trim)
          for(let z of [31,50,73])panel(x+4,y+z,52,z===50?4:2,trim)
          panel(x-7,y+104,74,4,'#e0d3bb');panel(x-6,y+108,74,3,'#40352c')
          panel(x-5,y-7,70,6,brick?'#bfaa89':'#e3d4c3')
          if(!brick)panel(x-2,y-11,65,4,'#cab7a3')
        }
        panel(0,y+132,512,3,brick?'#442c2888':'#3a2b2277')
        panel(0,y+129,512,3,brick?'#cea98599':'#ffeed588')
      }
      let shop=['#142f2d','#722325','#252e41','#272326','#564432','#354235','#6c3034','#1f323c'][tile]
      panel(0,594,512,174,shop)
      panel(2,596,510,4,'#e5ccb1')
      panel(2,645,510,3,'#bd9062')
      let word=['THE    FOX   &   HARE','K I N G S L E Y','MAYFAIR   BOOKS','THE   RIVERSIDE','B A K E H O U S E','GREENWICH   TEA','L A N T E R N','MERIDIAN    BANK'][tile]
      solid(256,622,word,'#ffeabd','bold 31px Georgia,serif',468)
      for(let j=0;j<5;j++){
        let x=15+j*100
        panel(x,657,83,103,j===2?'#181c23':'#a8734b')
        panel(x+3,662,77,85,rand()>.23?'#604738':'#2a3034')
        for(let k=0;k<5;k++)panel(x+6+15*k,690+rand()*13,8,32,rand()>.5?'#9a6b41':'#7f674e')
        panel(x+4,674,75,2,'#efd7a0')
        panel(x+4,657,77,18,'#dbad74bb')
        panel(x+40,658,3,90,'#2f2524')
        panel(x+3,749,77,3,'#e6ad64')
        if(j===2)panel(x+60,705,3,13,'#ffe8a1')
      }
      c.restore()
    }
    // Union flag with counterchanged diagonal crosses.
    c.save();c.translate(0,1536);c.beginPath();c.rect(0,0,512,288);c.clip()
    panel(0,0,512,288,'#132959')
    for(let k of [1,-1]){
      for(let j=0;j<2;j++){
        c.lineWidth=j?19:57;c.strokeStyle=j?'#d31c34':'#f5f0e7'
        c.beginPath();c.moveTo(0,k>0?0:288);c.lineTo(512,k>0?288:0);c.stroke()
      }
    }
    for(let b of [86,52]){
      let col=b===86?'#f5f0e7':'#d31c34'
      panel(0,144-b/2,512,b,col);panel(256-b/2,0,b,288,col)
    }
    c.restore()
    for(let j=0;j<4;j++){
      const x=512*j
      panel(x,1826,512,110,'#efece1')
      solid(x+259,1863,['WESTMINSTER','WHITEHALL','TOWER BRIDGE','SOUTH BANK'][j],'#141919','bold 47px Arial',475)
      solid(x+259,1911,['CITY   OF   WESTMINSTER    SW1','CITY   OF   WESTMINSTER    SW1','CITY   OF   LONDON    EC3','LONDON    SE1'][j],'#a02e30','bold 22px Arial',440)
      panel(x,1939,512,108,'#191d1c')
      solid(x+259,1992,['148   White City','  15   Tower Hill','  11   Waterloo','  12   Oxford Circus'][j],'#ffe1a1','bold 48px Arial',488)
    }
    c.save();c.translate(518,1536)
    panel(0,0,510,288,'#ab1b28')
    panel(17,14,473,260,'#dfdbce')
    solid(255,140,'TELEPHONE','#352827','bold 74px Georgia',439)
    c.restore()
    panel(1032,1536,1016,286,'#0a3459')
    solid(1537,1678,'T H A M E S    •    L O N D O N','#ffdea1','bold 72px Georgia',917)
  })
  const mat=new T.MeshLambertMaterial({map:tex,emissiveMap:tex,emissive:0x6b6258,side:T.DoubleSide})
  mat.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
      // Street-facing window panes catch the lighter opposite side of the street.
      float pane=smoothstep(.032,.105,diffuseColor.b-diffuseColor.r);
      float glancing=pow(clamp(1.-abs(dot(normal,normalize(vViewPosition))),0.,1.),3.);
      outgoingLight+=vec3(.051,.079,.097)*pane*glancing;
      #include <opaque_fragment>
    `)
  }
  return mat
}

function resources(){
  const stoneMat=new T.MeshLambertMaterial({color:0xffffff})
  const screenMat=new T.MeshStandardMaterial({metalness:.62,roughness:.23,envMapIntensity:1.65})
  const lights=new T.MeshBasicMaterial({color:0xffffff})
  const atlas=cityAtlas()
  const shape={
    wall:[new T.BoxGeometry(),stoneMat],window:[new T.BoxGeometry(),screenMat],
    tube:[new T.CylinderGeometry(1,1,1,9),stoneMat],tip:[new T.ConeGeometry(1,1,4),stoneMat],
    cone:[new T.ConeGeometry(1,1,12),stoneMat],sphere:[new T.SphereGeometry(1,10,7),stoneMat],
    glow:[new T.BoxGeometry(),lights],light:[new T.SphereGeometry(1,8,6),lights]
  }
  return {shape,atlas}
}

// One compact instance set per shape per spatial tile. Local horizontal
// directions are street right (+x) and street rear (+z).
function tile(parent,kit,origin=v(0,0,0),yaw=0){
  const group=new T.Group(),draws={},batch=new Batch(group),M=new T.Matrix4()
  const c=Math.cos(yaw),s=Math.sin(yaw)
  const point=(x,y,z)=>v(origin.x+c*x+s*z,origin.y+y,origin.z-s*x+c*z)
  const push=(key,m,col)=>(draws[key]??=[]).push([m.clone(),col])
  const put=(key,x,y,z,w,h,d,col,angle=0)=>{
    M.makeRotationY(yaw+angle).scale(v(w,h,d)).setPosition(point(x,y,z))
    push(key,M,col)
  }
  const box=(x,y,z,w,h,d,col,kind='wall',angle=0)=>put(kind,x,y,z,w,h,d,col,angle)
  const beam=(a,b,r,col,kind='wall',w=r)=>{
    const u=point(...a),e=point(...b),dir=e.clone().sub(u)
    const length=dir.length()
    if(length<.001)return
    const q=new T.Quaternion().setFromUnitVectors(v(0,1,0),dir.normalize())
    M.compose(u.lerp(e,.5),q,v(r,length,w))
    push(kind,M,col)
  }
  const face=(x,y,z,w,h,angle,rect)=>{
    let [u,a,width,height]=rect
    const p=(side,up)=>point(x+side*.5*w*Math.cos(angle),y+up*.5*h,z-side*.5*w*Math.sin(angle))
    batch.quad(kit.atlas,p(-1,-1),p(1,-1),p(-1,1),p(1,1),
      (u+2)/2048,1-(a+height-2)/2048,(u+width-2)/2048,1-(a+2)/2048)
  }
  function finish(){
    for(const [key,items] of Object.entries(draws)){
      const [geo,mat]=kit.shape[key],mesh=new T.InstancedMesh(geo,mat,items.length)
      items.forEach(([m,col],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,new T.Color(col))})
      mesh.castShadow=['wall','tube','tip','cone'].includes(key)
      mesh.receiveShadow=mesh.castShadow
      mesh.computeBoundingSphere()
      group.add(mesh)
    }
    batch.finish();parent.add(group)
    return group
  }
  return {put,box,beam,face,point,batch,finish}
}

function banks(scene,img){
  const earth=new T.MeshStandardMaterial({map:img.Tarmac,color:0x686a70,roughness:.82})
  for(const [a,b] of [[-3000,riverN],[riverS,3000]]){
    let plane=new T.PlaneGeometry(5700,b-a)
    const uv=plane.attributes.uv
    for(let i=0;i<4;i++)uv.setXY(i,uv.getX(i)*490,uv.getY(i)*(b-a)/9)
    const ground=new T.Mesh(plane,earth)
    ground.rotation.x=-PI/2
    ground.position.set(280,-.075,(a+b)/2)
    ground.receiveShadow=true;scene.add(ground)
  }
  const water=new T.ShaderMaterial({
    uniforms:{ripples:{value:img.TarmacN},beat:{value:0}},
    vertexShader:`
      varying vec3 worldPoint;
      void main(){
        worldPoint=position;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 worldPoint;
      uniform float beat;
      uniform sampler2D ripples;
      void main(){
        vec2 uv=worldPoint.xz*vec2(.025,.104);
        vec2 n=texture2D(ripples,uv+beat*vec2(.023,.034)).rg-.5;
        n+=texture2D(ripples,uv*vec2(-.56,1.41)-beat*vec2(.031,.02)).gr-.5;
        n*=2.44;
        n.x+=.046*sin(worldPoint.x*.25+worldPoint.z*.835+beat*.71);
        n.y+=.052*sin(worldPoint.z*.83+worldPoint.x*.164-beat*1.3);
        vec3 dir=normalize(cameraPosition-worldPoint);
        vec3 normal=normalize(vec3(n.x*.535,1.,n.y*.833));
        vec3 refl=reflect(-dir,normal);
        float spark=pow(max(dot(refl,normalize(vec3(.62,.54,.34))),0.),95.);
        float grazing=pow(1.-clamp(dot(dir,normal),0.,1.),3.);
        vec3 col=mix(vec3(.023,.085,.112),vec3(.36,.424,.464),.13+.51*grazing);
        float horizon=sin(worldPoint.x*.463+worldPoint.z*.095+n.x*3.4);
        col*=.77+.21*horizon+.47*n.y;
        col+=spark*vec3(1.48,.921,.44);
        col=mix(col,vec3(.47,.558,.59),smoothstep(160.,690.,distance(cameraPosition,worldPoint)));
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  let plane=new T.PlaneGeometry(5700,riverS-riverN)
  plane.rotateX(-PI/2);plane.translate(280,-6.1,(riverN+riverS)/2)
  scene.add(new T.Mesh(plane,water))
  return water.uniforms.beat
}

function parliament(scene,kit,assets){
  const tower=assets.models.BigBen.clone()
  const bounds=new T.Box3().setFromObject(tower)
  const size=bounds.getSize(v()),center=bounds.getCenter(v())
  const scale=86/Math.max(.001,size.y)
  const base=new T.Group()
  tower.position.add(v(-center.x,-bounds.min.y,-center.z))
  tower.traverse(o=>{
    if(!o.isMesh)return
    o.receiveShadow=true
    if(/LitBrass|IronGold/.test(o.material.name)){
      o.material=o.material.clone()
      o.material.emissive.set(0xffc067);o.material.emissiveIntensity=.68
    }
  })
  base.add(tower);base.scale.setScalar(scale);base.position.set(-59,-.05,-217)
  base.rotation.y=-.28;scene.add(base)
  const t=tile(scene,kit)
  const {box,put,beam}=t
  const ochre=0xb58a57,cream=0xd9bb88,rust=0x816142
  function colonnade(x,n,dx,z){
    const width=n*dx
    box(x,11,z-13,width,23,25,ochre)
    box(x,22,z-12,width+1,2,25,slate)
    for(let i=0;i<n;i++){
      const u=x-width/2+(i+.5)*dx
      box(u,12,z-.21,dx*.83,19,.8,rust)
      for(let y of [4.5,10.5,16.55]){
        box(u,y,z+.22,dx*.63,4.74,.33,0x453d32)
        for(let j=-1;j<=1;j++){
          box(u+j*.79,y,z+.43,.49,3.92,.12,(i+j)%6===1?0xcc8e48:0x273442)
          put('tip',u+j*.79,y+2.21,z+.45,.48,.86,.5,0x30343c,PI/4)
        }
        beam([u-1.06,y+2.31,z+.46],[u,y+3.41,z+.46],.15,cream)
        beam([u+1.06,y+2.31,z+.46],[u,y+3.41,z+.46],.15,cream)
      }
      box(u+dx*.5,11,z+.4,.45,24,1.36,cream)
      put('tip',u+dx*.5,25,z+.43,.81,4,.81,ochre,PI/4)
      if(i%5===1)box(u+dx*.5,11,z+.76,1,25,1.21,ochre)
    }
    for(let h of [1.46,2.1,7.45,13.44,19.43,21,22.54])box(x,h,z+.46,width,.37,.85,cream)
  }
  colonnade(-169,42,4.6,-196)
  colonnade(-46,8,4.5,-216)
  for(const [x,z,h] of [[-246,-212,49],[-150,-207,35],[-84,-213,31],[-29,-227,31]]){
    box(x,h/2,z,16,h,16,ochre)
    for(let k=-2;k<=2;k++){
      box(x+k*2.32,h*.56,z+8.2,1.36,h*.7,.4,0x34383a)
      box(x+k*2.32+.76,h*.56,z+8.38,.31,h*.74,.8,cream)
    }
    for(let y=3;y<h;y+=6)box(x,y,z,16.56,.47,17.24,cream)
    for(let a of [-7.25,7.25])for(let b of [-7.25,7.25]){
      box(x+a,h*.5,z+b,2.2,h+5,2.2,cream)
      put('tip',x+a,h+5,z+b,2,8,2,ochre,PI/4)
    }
    put('tip',x,h+4,z,10.2,9,10.2,0x496261,PI/4)
    box(x,h,z,17.4,1.1,17.4,cream)
    if(h>45){beam([x,h+8,z],[x,h+21,z],.18,white);t.face(x+2.83,h+18,z,5.65,3.1,0,[0,1536,512,288])}
  }
  // Bunting and city wayfinding on Westminster Bridge.
  for(let side of [-1,1]){
    for(let z=-179;z<50;z+=18){
      const x=side*10.32
      box(x,3.65,z,.11,7.58,.11,iron)
      for(let y of [.2,1.35,5.4,6.7])put('tube',x,y,z,.15,.18,.15,amber)
      for(let k of [-1,0,1]){
        const top=6.98+(k===0?.58:0)
        beam([x,5.38,z],[x+k*.6,top-.33,z],.072,iron)
        put('light',x+k*.6,top,z,.21,.36,.21,0xffdd97)
        put('tip',x+k*.6,top+.45,z,.29,.34,.29,iron,PI/4)
      }
      box(x+side*.81,5.6,z,1.92,.04,.06,iron)
      t.face(x+side*.91,5.07,z,1.87,1.06,side*.38,[0,1536,512,288])
    }
  }
  for(let [x,z] of [[-24,-227],[-76,-213],[-138,-207]]){
    for(let i=0;i<5;i++)for(let y of [5,11,17,23]){
      box(x+.13,y,z-4.96+2.46*i,.23,4,1.49,0x313f4a)
      box(x+.27,y,z-4.96+2.46*i,.14,4,.132,cream)
    }
  }
  t.finish()
  return base
}

function ferris(scene,kit){
  const frame=new T.Group(),center=v(94,51,-208)
  const t=tile(frame,kit)
  const {beam,box}=t
  const R=47.5
  for(let side of [-1,1]){
    beam([0,0,side*.75],[side*10,-50,-20],1.52,white)
    beam([0,0,side*2],[side*19,-51,3],1.3,white)
  }
  box(0,-50.8,0,43,2,42,stone)
  beam([0,0,-7],[0,0,7],4,white)
  t.finish()
  const wheel=new T.Group(),el=tile(wheel,kit)
  const at=(i,r,z)=>[r*Math.cos(tau*i/96),r*Math.sin(tau*i/96),z]
  for(let i=0;i<96;i++){
    for(const dz of [-1.5,1.5]){
      el.beam(at(i,R,dz),at(i+1,R,dz),.43,white)
      el.beam(at(i,R,dz),at(i+.5,R-2.5,0),.21,white)
      el.beam(at(i+.5,R-2.5,0),at(i+1,R,dz),.21,white)
    }
    el.beam(at(i,R-2.5,0),at(i+1,R-2.5,0),.32,white)
    if(i%2===0)el.beam(at(i,1.9,i%4===0?2:-2),at(i,R-2.5,0),.093,0xc7cdd5)
    if(i%3===0){
      let [x,y]=at(i,R+1.15,0)
      el.put('sphere',x,y,0,2.3,1.62,2.31,0x303d4b)
      el.put('sphere',x,y,-.12,2.12,1.44,2.51,0x70869b)
      el.put('tube',x,y,0,2.28,.24,2.41,white)
      el.put('light',x,y,2.35,.17,.17,.17,0xffb361)
    }
  }
  el.finish()
  frame.add(wheel);frame.position.copy(center);frame.rotation.y=-.46;scene.add(frame)
  return wheel
}

function towerBridge(scene,kit){
  const t=tile(scene,kit,v(665,0,0)),{put,box,face,beam}=t
  const towers=[-144,9]
  for(const z of towers){
    box(0,-4.74,z,48,6.7,19,0x6f7372)
    for(let side of [-1,1]){
      let x=side*14.6
      box(x,14.8,z,10.2,42.1,15.75,0xa59e90)
      box(x,38,z,9.1,7.9,14.4,pale)
      put('tip',x,45.11,z,7.62,9.7,11.46,0x455764,PI/4)
      beam([x,49,z],[x,55.8,z],.12,amber)
      face(x-.12,54,z-1.56,3.16,1.71,PI*.5,[0,1536,512,288])
      for(let b of [-1,1]){
        for(let y of [4.8,11.3,18.5,26.1,33.5,38.9]){
          for(let j of [-1,0,1]){
            const dx=x+j*1.84
            box(dx,y,z+7.92*b,1.03,3.93,.33,0x293d50)
            box(dx,y,z+8.08*b,.088,4.17,.165,pale)
            box(dx,y+.75,z+8.15*b,1.03,.12,.12,stone)
            box(dx,y-2.08,z+8.1*b,1.48,.22,.36,white)
            put('tip',dx,y+2.24,z+7.98*b,.72,1.24,.43,0x293947,PI/4)
          }
          box(x-side*5.17,y,z+b*2.97,.28,4.13,1.94,glass)
          box(x-side*5.38,y,z+b*2.97,.16,4.21,.15,pale)
          box(x-side*5.46,y+.6,z+b*2.97,.24,.22,2.03,pale)
        }
        for(let dx of [-4.45,4.45]){
          const xx=x+dx,zz=z+b*6.93
          put('tube',xx,18,zz,1.02,44,1.02,stone)
          for(let h of [3,9,15.8,23,30,36,39.94,41.32])put('tube',xx,h,zz,1.29,.35,1.29,pale)
          put('cone',xx,44.75,zz,1.56,7,1.56,slate)
          put('sphere',xx,48.42,zz,.33,.33,.33,amber)
        }
      }
      for(const y of [1.8,8.53,15.1,22,29.7,35.68,41.1])
        box(x,y,z,10.8,.43,16.24,pale)
      for(let h=3;h<32;h+=1.55)box(x,h,z,10.42,.087,16.07,0x726e67)
      for(let b of [-1,1])beam([side*9.25,6.2,z+b*5.9],[side*3.5,12.61,z+b*5.9],.91,pale)
    }
    box(0,13.35,z,21,3.9,14.46,stone)
    for(let h of [11.54,15.35,33.33])box(0,h,z,21,.34,15.82,pale)
    for(let side of [-1,1]){
      for(let x=-9;x<=9;x+=2){
        box(x,13.28,z+side*7.3,1.56,2.43,.44,0x344655)
        box(x,13.28,z+side*7.55,.13,2.68,.18,pale)
      }
      box(0,31.3,z+side*6.75,21,3,.85,glass)
      for(let j=-9;j<9;j+=2)beam([j,29.74,z+side*7.34],[j+2,32.9,z+side*7.34],.27,white)
    }
    face(0,13.33,z-7.81,10.2,2.69,PI,[1032,1536,1012,285])
  }
  // Parallel high-level walkways above the bascules and blue suspension chains.
  for(let side of [-1,1]){
    let x=side*10.58
    for(let y of [29.1,33.55])box(x,y,-67.5,5.46,.68,139,blue)
    box(x,31.3,-67.5,4.62,4.1,139,0x536479)
    for(let i=0;i<28;i++){
      const z=-137+i*5
      for(let k of [-1,1])beam([x-2.41*side,31.24+k*1.97,z],[x-2.41*side,31.24-k*1.97,z+5],.26,white)
    }
    for(let [a,b,internal] of [[-241,-144,false],[-144,9,true],[9,106,false]]){
      const chain=u=>[x+(internal?0:side*(a<0?1-u:u)*1.16),internal?6.24+22.71*(2*u-1)**2:1.5+27.45*(a<0?u:1-u)**2,a+(b-a)*u]
      for(let i=0;i<32;i++){
        let p=chain(i/32),q=chain((i+1)/32)
        beam(p,q,.77,blue,undefined,1.04)
        beam([p[0],p[1]+.72,p[2]],[q[0],q[1]+.72,q[2]],.23,white)
        if(i%2===1)beam([p[0],.64,p[2]],p,.15,0xb9c8ce)
      }
    }
  }
  t.finish()
}

function redBus(scene,kit,origin,yaw,id){
  const t=tile(scene,kit,origin,yaw),{box,face,beam}=t
  box(0,2.24,0,2.49,4.13,10.75,red)
  box(0,.24,0,2.31,.33,10.81,black)
  box(0,4.33,0,2.41,.14,10.57,0xb91b21)
  for(let side of [-1,1]){
    for(let y of [1.58,3.51]){
      box(0,y,5.38*side,2.36,1.07,.12,glass,'window')
      box(0,y,5.46*side,.07,1.05,.09,black)
      for(let j=-3;j<=3;j++)box(side*1.25,y,j*1.45,.055,1.1,1.32,glass,'window')
    }
    for(let z of [-3.28,3.28]){
      beam([side*.99,.49,z],[side*1.32,.49,z],.5,black,'tube')
      beam([side*1.07,.49,z],[side*1.34,.49,z],.29,0x808080,'tube')
    }
    box(side*.94,.71,-5.44,.26,.17,.1,white,'glow')
    box(side*.94,.71,5.44,.19,.31,.1,0xff5719,'glow')
    box(0,.55,side*5.41,.59,.17,.09,amber)
    face(0,2.53,side*5.45,2.19,.48,side===1?0:PI,[512*id,1939,512,108])
    face(side*1.28,2.53,0,5.66,.67,side*PI/2,[1032,1536,1012,286])
    box(side*1.37,1.95,-5.23,.17,.43,.14,black)
  }
  return t.finish()
}

function streets(scene,kit,track){
  const draw=[],rng=random(584),dark=0x353b43
  const curb=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  curb.userData.noShadow=true
  curb.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 paving;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n paving=position;')
    shader.fragmentShader='varying vec3 paving;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 u=paving.xz/vec2(.83,.48);
      vec2 aa=max(fwidth(u),vec2(.002));
      u.x+=.5*mod(floor(u.y),2.);
      vec2 e=abs(fract(u+.5)-.5);
      vec2 seam=(1.-smoothstep(vec2(.004),vec2(.004)+aa*.74,e))*min(vec2(1.),.009/aa);
      float stain=fract(sin(dot(floor(u),vec2(17.653,7.917)))*73436.727);
      diffuseColor.rgb*=.85+.14*stain-.4*max(seam.x,seam.y);
    `)
  }
  const span=track.length/Math.ceil(track.length/117)
  const slots=[234,259,412,495,729,825,1110,1194,1556,1765,1880,2050,2235,2503]
  const segmentLength=17
  const P=(s,x,h=0)=>track.pos(s,x,h)
  for(let start=0;start<track.length-.1;start+=span){
    const t=tile(scene,kit),{box,batch,put,beam}=t
    for(let j=0;j<48;j++){
      const a=start+span*j/48,b=start+span*(j+1)/48
      let z=P(a,0).z
      const bridge=z>=riverN-1&&z<riverS+3
      for(let k of [-1,1]){
        const right=k*(bridge?11.15:56)
        const side=k*8.45
        const y=bridge?.06:.105
        if(bridge)batch.quad(curb,P(a,k*7.3,-.045),P(a,side,-.045),P(b,k*7.3,-.045),P(b,side,-.045),0,0,1,1,0x424648)
        batch.quad(curb,P(a,side,y),P(a,right,y),P(b,side,y),P(b,right,y),0,0,1,1,bridge?0x82877f:0x767476)
        batch.quad(curb,P(a,side,-.15),P(a,side,y),P(b,side,-.15),P(b,side,y),0,0,1,1,pale)
        batch.quad(curb,P(a,side,y+.015),P(a,side+k*.34,y+.015),P(b,side,y+.015),P(b,side+k*.34,y+.015),0,0,1,1,j%2?0xc6c4bc:0xbab7af)
        batch.quad(curb,P(a,side+k*.36,y+.009),P(a,side+k*.39,y+.009),P(b,side+k*.36,y+.009),P(b,side+k*.39,y+.009),0,0,1,1,dark)
        if(bridge){
          const rail=k*10.9
          for(let h of [.19,.49,1.17])batch.quad(curb,P(a,rail,h-.09),P(a,rail,h+.07),P(b,rail,h-.09),P(b,rail,h+.07),0,0,1,1,h>1?amber:(a<500||a>2100?iron:blue))
          batch.quad(curb,P(a,right,-1.48),P(a,right,y),P(b,right,-1.48),P(b,right,y),0,0,1,1,dark)
          const near=P(a,rail,.22),far=P(b,rail,1.09)
          beam(near.toArray(),far.toArray(),.06,iron)
          beam([near.x,1.09,near.z],[far.x,.22,far.z],.06,iron)
          box(near.x,.65,near.z,.12,1.29,.12,iron)
        }else if(j%7===0){
          const p=P(a,k*9.62)
          put('tube',p.x,2.89,p.z,.085,5.77,.085,black)
          put('tube',p.x,.76,p.z,.16,1.5,.16,iron)
          put('tube',p.x,5.75,p.z,.24,.12,.24,amber)
          put('light',p.x,6.11,p.z,.216,.37,.216,0xffcd82)
          put('tip',p.x,6.6,p.z,.39,.39,.39,iron,PI/4)
          if((j+Math.floor(start/span))%3===0){
            const p1=P(a,k*10.86,5.41)
            beam([p.x,5.41,p.z],p1.toArray(),.053,iron)
            t.face((p.x+p1.x)/2,5.025,(p.z+p1.z)/2,1.25,.72,-track.yaw(a),[0,1536,512,288])
          }
        }
      }
    }
    for(let d=start+8;d<start+span;d+=segmentLength){
      for(let k of [-1,1]){
        const z=P(d,0).z
        // The opening toward Westminster and the wheel remains unobstructed.
        if(z>=riverN-21&&z<=riverS+17||d<306||d>track.length-96)continue
        if(d>=1110&&d<=1235||d>=1510&&d<=1580)continue
        let p=P(d,k*(16.45+rng()*1.51))
        let theta=-track.yaw(d)-k*PI/2
        const front=(x,y,c)=>v(p.x+Math.cos(theta)*x+Math.sin(theta)*c,y,p.z-Math.sin(theta)*x+Math.cos(theta)*c)
        const hu=(x,y,f,w,h,dep,col,key='wall')=>{
          const a=front(x,y,f)
          box(a.x,y,a.z,w,h,dep,col,key,theta)
        }
        const id=(d>692&&d<1040?4:0)+(Math.floor(d/17)+(k>0?2:0))%4
        const height=19.5+rng()*3.3
        const tone=id>3?0xb9b1a1:[0x734232,0xa36544,0x574541,0x883d2a][id]
        const high=d>719&&d<1008?9+rng()*37:0
        const stride=17.42
        hu(0,height*.5,-9,stride,height,17.97,tone)
        t.face(p.x,height*.5+.14,p.z,stride,height,theta,[512*(id%4),768*Math.floor(id/4),512,768])
        for(let q of [-1,1]){
          let sideWall=front(q*stride*.5,height*.5,-9)
          t.face(sideWall.x,sideWall.y,sideWall.z,17.93,height,theta+q*PI/2,[512*(id%4),768*Math.floor(id/4),512,768])
        }
        let rearWall=front(0,height*.5,-18)
        t.face(rearWall.x,rearWall.y,rearWall.z,stride,height,theta+PI,[512*(id%4),768*Math.floor(id/4),512,768])
        for(let x of [-8.39,8.39])hu(x,height*.5,.15,.4,height,.43,id>3?pale:0xa89079)
        for(let y of [.28,.655,.847,1.006])hu(0,height*y,.24,stride,.21,.66,y===.28?dark:stone)
        hu(0,height+.44,-8,stride+.14,.49,17.93,slate)
        for(let k of [-1,1])hu(6.3*k,height+1.37,-5.33,1.14,2.71,2.35,tone)
        if(high){
          hu(0,height+high/2,-12,16.5,high,17,0x435564,'window')
          for(let y=0;y<high;y+=3.71)hu(0,height+y,-12,16.82,.44,17.4,0x9da2a7)
          for(let x=-8;x<=8;x+=4)hu(x,height+high*.5,-3.35,.21,high,.26,0xb3b5b8)
        }
        for(let x of [-5.48,-1.74,1.74,5.48])hu(x,height*.079,.27,.17,height*.156,.44,dark)
        if(id%2){
          const cloth=id===1||id===7?0x54222b:0x28493e
          for(let i=0;i<2;i++){
            const a=i?5.12:-5.12
            hu(a,height*.151,.67,6.47,.17,1.48,cloth)
            hu(a,height*.15-.18,1.39,6.53,.38,.05,cloth)
            hu(a,height*.15-.29,1.43,6.53,.043,.035,stone)
          }
        }
        if(Math.floor(d/17)%3===0){
          const rim=id<4?black:0x333f4a
          hu(0,height*.248,.58,16.76,.22,1.11,rim)
          hu(0,height*.248+.76,1.03,16.7,.056,.06,rim)
          for(let i=0;i<45;i++)hu(-8.2+i*.37,height*.248+.43,1.04,.028,.68,.03,rim)
        }
        if(rng()<.47){
          const loc=front(5,height*.237,.62)
          t.face(loc.x,loc.y,loc.z,3.02,.62,theta,[512*(d<580?0:d<1060?1:d<1710?2:3),1826,512,110])
        }
        if(rng()<.3){
          const b=front(-3.8,.12,3.94)
          box(b.x,1.34,b.z,1.14,2.52,1.14,red,'wall',theta)
          put('tip',b.x,2.78,b.z,.91,.46,.91,red,theta+PI/4)
          for(let angle of [theta,theta+k*PI/2]){
            const d=(s,y,a)=>v(b.x+Math.sin(angle)*s+Math.cos(angle)*a,y,b.z+Math.cos(angle)*s-Math.sin(angle)*a)
            let p1=d(.58,1.34,0)
            box(p1.x,1.34,p1.z,.88,1.7,.035,glass,'window',angle)
            for(let x of [-.15,.15]){
              p1=d(.61,1.34,x);box(p1.x,1.34,p1.z,.04,1.7,.03,red,'wall',angle)
            }
            for(let j=0;j<7;j++){
              p1=d(.61,.57+j*.248,0);box(p1.x,p1.y,p1.z,.88,.037,.03,red,'wall',angle)
            }
            p1=d(.58,2.39,0);t.face(p1.x,p1.y,p1.z,1,.24,angle,[518,1536,510,288])
          }
        }
      }
    }
    draw.push([t.finish(),P(start+span*.5,0)])
  }
  for(let i=0;i<slots.length;i++){
    let d=slots[i]
    let origin=P(d,(i%2===0?-1:1)*11.5,.15)
    draw.push([redBus(scene,kit,origin,-track.yaw(d)+(i%2?PI:0),i%4),origin])
  }
  return draw
}

function skyline(scene,kit){
  const t=tile(scene,kit),{box,put}=t
  const rng=random(188)
  for(let side of [-1,1]){
    const z=side<0?riverN:riverS
    for(let x=-1200;x<1750;x+=26){
      const margin=Math.min(Math.abs(x),Math.abs(x-665))
      box(x,-3.38,z,26.05,6.46,1.8,0x817f74)
      if(margin<35)continue
      box(x,.31,z,26.08,1,1,0x6d675f)
      if((side<0&&x<170)||margin<75)continue
      const h=rng()*26+15
      const base=z+side*36
      box(x,h*.5-.1,base,24.3,h,31,0x93897d)
      let id=(Math.floor(x*.023)+45)%4
      for(let y=0;y<2;y++){
        const w=12.15
        for(let k of [-1,1]){
          t.face(x+k*w/2,y*h*.5+h*.25,base-side*15.61,w,h*.5,side>0?PI:0,[512*id,768,512,599])
          t.face(x+k*12.22,y*h*.5+h*.25,base,31,h*.5,k*PI*.5,[512*id,768,512,599])
        }
        box(x,(y+1)*h*.5,base,25,.51,32,0xc1c4c0)
      }
      box(x+3,h+1.2,base,14,3,14,slate)
    }
  }
  for(let i=0;i<180;i++){
    const a=i*2.399963,r=740+rng()*340
    const x=320+Math.cos(a)*r,z=-115+Math.sin(a)*r
    if(z>-212&&z<79)continue
    const h=20+Math.pow(rng(),1.66)*124,w=23+rng()*24
    box(x,h*.5-1,z,w,h,w,rng()>.5?0x778089:0x5b6b77)
    for(let j=4;j<h;j+=4.2)box(x,j,z,w+.4,1.6,w+.4,0x45525d)
  }
  // Southern glass spire and tapered commercial towers.
  for(let j=0;j<44;j++){
    const w=42-39*j/44
    box(438+j*.18,j*4.28+2,108,w,4.23,w,0x8ca5b8,'window',.24)
    box(438+j*.18,j*4.28+4,108,w+.32,.28,w+.32,white,'wall',.24)
  }
  for(let j=0;j<35;j++){
    const r=8.3+8.3*Math.sin(.43+j*.078)
    put('tube',553,j*3.6+1.79,-612,r,3.58,r,0x657788,j*.142)
    put('tube',553,j*3.6,-612,r+.1,.34,r+.1,white,j*.142)
  }
  t.finish()
}

// The river is visible through the bridge rails at street level. Small
// moving launches, passenger boats and mooring dolphins give it scale.
function embankment(scene,kit,assets,track){
  const rng=random(300)
  const t=tile(scene,kit)
  const boats=[]
  for(const [x,z,side] of [[54,-127,1],[-79,-88,-1],[510,-100,-1],[780,-42,1],[356,-157,1]]){
    const boat=new T.Group(),b=tile(boat,kit)
    b.box(0,.52,0,30,1.1,5.5,0x263344)
    b.box(0,1.07,0,30,.14,5.63,red)
    b.box(.9,1.93,0,25,1.8,5.16,0xeae4cb)
    b.box(0,2.94,0,28,.27,5.62,white)
    b.box(6,3.96,0,7,1.92,4.53,0xeee9dc)
    b.box(6,4.23,0,7.1,.91,4.63,glass)
    b.box(6,5,0,7.65,.16,5,blue)
    b.put('tube',-6,4.18,0,.63,2.4,.63,red)
    b.put('tube',-6,5.4,0,.7,.45,.7,black)
    b.beam([7,4.76,0],[7,7.32,0],.084,black)
    for(let k of [-1,1]){
      for(let a=-11;a<13;a+=2)b.box(a,2.2,2.6*k,1.8,.95,.11,0x183246)
      b.box(0,3.7,2.64*k,26,.07,.08,white)
      for(let a=-13;a<14;a+=2)b.box(a,3.28,2.64*k,.06,.91,.08,white)
    }
    b.finish()
    boat.position.set(x,-6,z);boat.rotation.y=side===1?0:PI
    boats.push([boat,x,z,side]);scene.add(boat)
  }
  for(let x=-255;x<=911;x+=7){
    if(Math.min(Math.abs(x),Math.abs(x-665))<15)continue
    const z=riverN+1.3
    t.box(x,-3.11,z,.91,6.24,.83,0x6b594a)
    t.box(x,.06,z,1.14,.56,1.12,0xbcb4a5)
    t.box(x,.21,z,7.26,.137,.13,iron)
  }
  for(let x of [-103,-44,74,136,484,537,625,749]){
    t.box(x,-4.98,-178,19,1.25,8,iron)
    for(let i=-1;i<=1;i++)t.put('tube',x+i*8,-3.96,-173,.22,4.21,.22,black)
  }
  const rows=[]
  for(const [s,x] of [[195,13.4],[207,14.7],[223,13.4],[237,16],[262,15.54],[283,13.53],[222,-17],[280,-13.9],[1166,15],[1164,-15],[1187,-16],[1190,17],[1214,-15],[1214,15],[1582,14],[1577,-16],[1597,-13.8],[2544,-15],[2544,14],[2563,14],[2583,14],[2590,-14]]){
    const p=track.pos(s,x,.15)
    t.put('tube',p.x,.46,p.z,2.14,.72,2.14,0x66685e)
    t.put('tube',p.x,.83,p.z,2.28,.24,2.28,stone)
    t.put('tube',p.x,.962,p.z,1.99,.04,1.99,0x44372d)
    rows.push([p.x,p.z,.78+rng()*.31])
  }
  for(let x=-290;x<865;x+=8.2+rng()*4){
    if(Math.min(Math.abs(x),Math.abs(x-665))<22)continue
    rows.push([x,-188-rng()*4,.45+rng()*.37])
    rows.push([x,54+rng()*4,.61+rng()*.56])
  }
  const crowns=[]
  const oak=assets.models.forest?.getObjectByName('Oak')
  if(oak&&assets.images.OakLeaf&&assets.images.Bark){
    const mats={}
    for(let [name,color] of [['Bark',0x988c84],['OakLeaf',0x9da374]]){
      let map=assets.images[name].clone();map.flipY=false;map.needsUpdate=true
      mats[name]=new T.MeshLambertMaterial({map,color,side:name==='Bark'?T.FrontSide:T.DoubleSide,alphaTest:name==='Bark'?0:.39})
    }
    const ranges=new Map()
    for(let [x,z,s] of rows){
      const key=Math.floor(x/92)+'_'+Math.floor(z/63)
      if(!ranges.has(key))ranges.set(key,[])
      const matrix=new T.Matrix4().makeRotationY(rng()*tau).scale(v(s,s,s)).setPosition(x,.28,z)
      ranges.get(key).push(matrix)
    }
    for(const trees of ranges.values())oak.traverse(o=>{
      if(!o.isMesh)return
      const type=o.material.name.split('.')[0]
      const group=new T.InstancedMesh(o.geometry,mats[type],trees.length)
      trees.forEach((m,i)=>group.setMatrixAt(i,m))
      group.computeBoundingSphere()
      crowns.push(group)
      group.castShadow=true;group.receiveShadow=true
      scene.add(group)
    })
  }
  t.finish()
  return (time,cam,eco)=>{
    const limit=(eco?203:388)**2
    for(let tree of crowns)tree.visible=tree.boundingSphere.center.distanceToSquared(cam.position)<limit
    boats.forEach(([obj,x,z,d])=>{
      obj.position.x=x+Math.sin(time*.103)*d*18
      obj.position.y=-6.05+.08*Math.sin(time*.89+x)
      obj.rotation.z=.014*Math.cos(time*1.2+z)
    })
  }
}

export function buildLondon(scene,track,assets){
  const kit=resources()
  const time=banks(scene,assets.images)
  const ben=parliament(scene,kit,assets)
  const wheel=ferris(scene,kit)
  towerBridge(scene,kit)
  skyline(scene,kit)
  const boats=embankment(scene,kit,assets,track)
  const sectors=streets(scene,kit,track)
  return (s,cam,eco,t=0)=>{
    time.value=t
    boats(t,cam,eco)
    wheel.rotation.z=t*.022
    const eye=cam.position
    ben.visible=ben.position.distanceToSquared(eye)<690**2
    for(const [group,center] of sectors)group.visible=eye.distanceToSquared(center)<(eco?340:490)**2
  }
}
