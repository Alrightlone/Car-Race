// A fictional road circuit inspired by the Shonan coastline. Metres, X east,
// Z south. The railway is beside the racing surface and never crosses it.
import * as T from 'three'
import {Batch} from './road.js'
import {canvasTexture,random} from './assets.js'
import {clamp} from './track.js'

export const kamakura={
  name:'镰仓海岸',id:'kamakura',width:7.2,
  points:[[0,0],[0,-142],[0,-306],[32,-425],[128,-482],[256,-445],[386,-474],
    [505,-432],[556,-319],[494,-192],[491,-82],[545,49],[494,164],[334,178],
    [230,226],[133,255],[36,209],[0,113]].map(([x,z])=>[x*1.12,z*1.12,0]),
  sections:[[0,'七里滨海岸'],[.10,'江之岛远眺'],[.176,'海角弯'],[.249,'小町商街'],
    [.368,'八幡宫参道'],[.477,'竹林坂'],[.584,'樱花回廊'],[.697,'长谷古街'],[.836,'渔港长弯'],[.947,'海滨电车道']]
}

const v=(x,y,z)=>new T.Vector3(x,y,z)
const ink=0x222729,wood=0x644337,cedar=0x492c24,scarlet=0xc92e16,porcelain=0xf7ead0
const letters=['江ノ島','湘南海岸','鎌倉','そば処','和菓子','しらす丼','七里ヶ浜','小町通り','茶 房','潮風珈琲','由比ヶ浜','甘 味','海の家','鎌倉行','団 子','海月旅館']
function signAtlas(){
  return canvasTexture(1024,1024,c=>{
    for(let i=0;i<letters.length;i++){
      const x=(i%2)*512,y=(i>>1)*128
      c.fillStyle=['#083f42','#064f86','#9e301e','#162d42','#faf1d6','#b73016','#143b60','#282622'][i%8]
      c.fillRect(x,y,512,128)
      c.fillStyle=i%8===4?'#3c2118':'#fff4db'
      c.fillRect(x+6,y+6,500,3);c.fillRect(x+6,y+119,500,3)
      c.textAlign='center';c.textBaseline='middle'
      c.font='800 82px "Hiragino Kaku Gothic ProN", "Yu Gothic", "PingFang SC", sans-serif'
      c.fillText(letters[i],x+256,y+64,466)
    }
  })
}

// Axis-aligned in the local frame of each shop or railway coach. One
// combined mesh per finish per district keeps thousands of parts affordable.
function kit(group,materials,pos=v(0,0,0),yaw=0){
  const {wall,glass,stone,sign,lit}=materials
  const b=new Batch(group)
  let origin=pos,cs=Math.cos(yaw),sn=Math.sin(yaw)
  function at(p,a=0){origin=p;cs=Math.cos(a);sn=Math.sin(a)}
  const p=(x,y,z)=>v(origin.x+cs*x+sn*z,origin.y+y,origin.z-sn*x+cs*z)
  function quad(a,d,e,f,tint,mat=wall){
    b.quad(mat,p(...a),p(...d),p(...e),p(...f),0,0,1,1,tint)
  }
  function box(x,y,z,w,h,l,tint,mat=wall){
    const a=x-w*.5,d=x+w*.5,e=z-l*.5,f=z+l*.5,t=y+h
    const A=p(a,y,e),B=p(d,y,e),C=p(a,y,f),D=p(d,y,f)
    const E=p(a,t,e),F=p(d,t,e),G=p(a,t,f),H=p(d,t,f)
    const add=(i,j,k,m)=>b.quad(mat,i,j,k,m,0,0,1,1,tint)
    add(C,D,G,H);add(B,A,F,E);add(A,C,E,G);add(D,B,H,F);add(G,H,E,F)
    if(y>0)add(A,B,C,D)
  }
  function rod(a,d,size,color,mat=wall){
    const A=p(...a),B=p(...d),dir=B.clone().sub(A).normalize()
    const x=dir.clone().cross(Math.abs(dir.y)<.96?v(0,1,0):v(1,0,0)).normalize().multiplyScalar(size*.5)
    const y=dir.clone().cross(x)
    const corners=[x.clone().add(y),y.clone().sub(x),x.clone().add(y).negate(),x.clone().sub(y)]
    for(let i=0;i<4;i++){
      let u=corners[i],w=corners[(i+1)%4]
      b.quad(mat,A.clone().add(u),A.clone().add(w),B.clone().add(u),B.clone().add(w),0,0,1,1,color)
    }
  }
  function label(x,y,z,w,h,i,flip=false){
    const u=(i%2)*.5+ .003,a=1-((i>>1)+1)*.125+.002
    b.quad(sign,p(x-w/2,y,z),p(x+w/2,y,z),p(x-w/2,y+h,z),p(x+w/2,y+h,z),flip?u+.494:u,a,flip?u:u+.494,a+.121)
  }
  function roof(w,l,y,rise=1.2,shade=0x384348){
    const span=w*.5,front=l*.5
    for(const side of [-1,1]){
      const z=side*front
      quad([-span,y,z],[span,y,z],[-span,y+rise,0],[span,y+rise,0],shade)
      box(0,y-.185,z,w+.17,.19,.18,shade)
      for(let i=1;i<6;i++){
        const a=i/6
        box(0,y+rise*a,z*(1-a),w,.045,.069,shade)
      }
      const x=side*span
      quad([x,y,-front],[x,y,front],[x,y+rise,0],[x,y+rise,0],cedar)
      rod([x,y,z],[x,y+rise,0],.125,ink)
      rod([x,y,-z],[x,y+rise,0],.125,ink)
    }
    box(0,y+rise-.045,0,w+.48,.23,.32,shade)
  }
  return {at,p,box,rod,quad,label,roof,glass,stone,lit,finish:()=>b.finish()}
}

function sea(scene,maps){
  const material=new T.ShaderMaterial({
    uniforms:{grain:{value:maps.TarmacN},time:{value:0}},
    vertexShader:`
      varying vec3 point;
      void main(){
        point=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
      }`,
    fragmentShader:`
      uniform sampler2D grain;
      uniform float time;
      varying vec3 point;
      void main(){
        vec2 q=point.xz;
        float depth=max(0.,-q.x-19.);
        vec3 ray=normalize(cameraPosition-point);
        float d=distance(cameraPosition,point);
        float f=1.-smoothstep(65.,400.,d);
        vec2 a=texture2D(grain,q*vec2(.084,.034)+vec2(-.063,.012)*time).rg-.5;
        vec2 b=texture2D(grain,q.yx*vec2(.125,.27)+vec2(.026,-.12)*time).rg-.5;
        float swell=depth*.79+q.y*.071+1.5*sin(q.y*.19)+.56*sin(q.x*.49+q.y*.38)+1.42*time;
        vec2 flock=texture2D(grain,q*vec2(.052,.038)+vec2(-.12,.013)*time).rg-.5;
        float rip=sin(q.x*1.13+q.y*.515-time*.62)+.77*sin(q.x*2.19-q.y*.95-time*.89);
        vec2 ripples=(a*1.67+b*1.04)*f+vec2(.074*sin(swell),.034*sin(q.y*.83-time));
        vec3 normal=normalize(vec3(ripples.x,1.,ripples.y));
        float fresnel=pow(1.-clamp(dot(normal,ray),0.,1.),4.);
        vec3 r=reflect(-ray,normal);
        float sun=pow(max(0.,dot(r,normalize(vec3(-.67,.56,-.67)))),138.);
        float shore=exp(-depth*.078);
        vec3 water=mix(vec3(.009,.124,.219),vec3(.042,.455,.492),shore);
        water=mix(water,vec3(.23,.52,.68),.34*fresnel);
        float breakers=smoothstep(.75,1.07,sin(swell)+flock.x*3.8+1.5*a.x+.46*b.y+.35*rip);
        float wash=(.27+.69*shore)*breakers*exp(-depth*.046);
        wash+=1.-smoothstep(1.3,4.6,depth+.71*sin(q.y*.95)+3.*a.y);
        water=mix(water,vec3(.88,.96,.94),clamp(wash*f,0.,1.));
        water+=sun*vec3(3.4,2.35,1.57)*f;
        water*=1.+(.066*rip+flock.y*.53)*f;
        water+=vec3(.48,.51,.5)*f*smoothstep(.72,1.16,.22*rip+7.*flock.x+.34*a.x);
        water=mix(water,vec3(.69,.795,.858),smoothstep(95.,1450.,d)*.9);
        gl_FragColor=vec4(water,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const ocean=new T.Mesh(new T.PlaneGeometry(3100,4100),material)
  ocean.rotation.x=-Math.PI/2;ocean.position.set(-1551,-1.89,-115)
  scene.add(ocean)
  return material.uniforms.time
}

function coastline(scene,materials,assets,rng){
  const ground=new T.MeshLambertMaterial({map:assets.images.Meadow,color:0x829367,side:T.DoubleSide})
  const sand=new T.MeshLambertMaterial({map:assets.images.Gravel,color:0xf2d298,side:T.DoubleSide})
  sand.emissive.setHex(0x956e46)
  sand.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float grit=dot(diffuseColor.rgb,vec3(.22,.62,.16));
      diffuseColor.rgb=vec3(.34,.264,.157)*(.69+grit*2.7);
    `)
  }
  const a=new Batch(scene)
  ground.userData.noShadow=sand.userData.noShadow=true
  // A narrow revetment, then a sloped wet-sand intertidal strip.
  a.quad(ground,v(-11.77,-.046,1400),v(2160,-.046,1400),v(-11.77,-.046,-1700),v(2160,-.046,-1700),0,0,324,466)
  function section(z,k){
    const line=[-11.77,-14.4,-18.3-1.12*Math.sin(.1*z),-25.3-1.32*Math.sin(.15*z),-28.4]
    return v(line[k],[-.046,-1.22,-1.44,-1.94,-2.64][k],z)
  }
  for(let z=-1350;z<1150;z+=4)for(let k=0;k<4;k++)
    a.quad(sand,section(z,k),section(z,k+1),section(z+4,k),section(z+4,k+1),
      k, z*.22,k+1,(z+4)*.22,k===3?0xb08f72:0xffe6bf)
  a.finish()
  const shore=kit(scene,materials),{box,rod}=shore
  for(let i=-390;i<137;i+=3){
    box(-11.68,-.45,i,.23,.62,3.01,0xb7b7b2)
    rod([-11.71,0,i],[-11.71,.77,i],.084,0x828c89)
    for(let h of [.36,.69])box(-11.71,h,i,.102,.076,3.01,0xdee5dc)
    if(i%15===0)box(-11.71,.76,i,.082,.085,.084,0xf28931)
  }
  shore.finish()
  // The headland, with stepped brows and a filigree light tower.
  const cliff=new T.MeshLambertMaterial({map:assets.images.Cliff,color:0x969388})
  const leaves=new T.MeshLambertMaterial({map:assets.images.Meadow,color:0x79ac64,emissive:0x1c321a})
  function head(x,y,z,rx,ry,rz,m){
    const mesh=new T.Mesh(new T.SphereGeometry(1,24,15),m)
    const geom=mesh.geometry,pt=geom.attributes.position
    for(let i=0;i<pt.count;i++){
      const j=pt.getX(i),l=pt.getY(i),k=pt.getZ(i)
      const roughness=.086*Math.sin(29*j+7*l)+.085*Math.sin(9*j+7*k)+.048*Math.cos(11*k-8*l)
      pt.setXYZ(i,j*(1+roughness),l*(1+.61*roughness),k*(1+roughness))
    }
    geom.computeVertexNormals()
    mesh.scale.set(rx,ry,rz);mesh.position.set(x,y,z);scene.add(mesh)
  }
  head(-147,-6,-395,99,36,99,cliff)
  head(-144,18,-396,78,17,75,leaves)
  for(let i=0;i<5;i++){
    const p=i*1.256
    head(-149+59*Math.sin(p),10,-398+59*Math.cos(p),33,15+rng()*6,33,leaves)
  }
  // Small white facades at the fishing village waterline.
  const tower=kit(scene,materials),island=random(418)
  for(let i=0;i<41;i++){
    const a=-.45+island()*2.36,r=86+island()*15,x=-147+r*Math.sin(a),z=-395+r*Math.cos(a)
    const h=3.5+island()*12
    tower.at(v(x,-2,z),a)
    tower.box(0,0,0,7.6,h,7.5,[0xc3b79d,0xebe1cd,0xbaad99][i%3])
    tower.roof(8,7.9,h,1.15)
    for(let j=0;j<3;j++)tower.box(0,h-1.7-j*2.6,3.78,6.38,1.03,.16,0x3f5261,materials.glass)
  }
  tower.at(v(-147,32,-396))
  tower.box(0,-3,0,2.7,38,2.7,0xc2d1d2)
  for(let i=0;i<14;i++){
    const p=i*2*Math.PI/14
    const ring=(r,h)=>[Math.sin(p)*r,h,Math.cos(p)*r]
    tower.rod(ring(8.4,0),ring(2.9,18),.39,0xf2f0dc)
    tower.rod(ring(2.9,18),ring(6.5,32),.36,0xfbfcf7)
  }
  for(let [r,h,w,col] of [[7,32,1.3,0xe9e7dc],[5.45,33.2,3.4,0x3d6479],[6.8,36.6,1.15,0xf4f0d9],[2,38,2.5,0x7b8384],[.14,40,8,0xf5f5f5]]){
    const deck=new T.Mesh(new T.CylinderGeometry(r,r,w,16),new T.MeshLambertMaterial({color:col}))
    deck.position.set(-147,32+h+w*.5,-396);scene.add(deck)
  }
  tower.finish()
  for(let i=0;i<7;i++){
    const boat=kit(scene,materials)
    boat.at(v(-53-i*26,-1.84,-140+i*79),rng()*3)
    boat.box(0,-.19,0,5.3,.67,2.18,0xe7d6b8)
    boat.rod([0,0,0],[0,8,0],.075,ink)
    boat.quad([.08,.83,0],[3.32,.83,0],[.08,7.91,0],[.08,7.91,0],i%2?0xf0ebe2:0xb65436)
    boat.quad([-.08,1.32,0],[-1.93,1.24,0],[-.08,6.3,0],[-.08,6.3,0],porcelain)
    boat.finish()
  }
}

function railway(scene,materials,assets){
  const k=kit(scene,materials)
  const {box,rod,quad}=k
  const rail=12.9
  const ballast=new T.MeshLambertMaterial({map:assets.images.Gravel,color:0xc9b99a})
  const strip=new T.Mesh(new T.PlaneGeometry(5.6,458),ballast)
  strip.rotation.x=-Math.PI/2;strip.position.set(rail,.001,-126)
  const uv=strip.geometry.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*3,uv.getY(i)*200)
  strip.receiveShadow=true;scene.add(strip)
  for(let z=-353;z<=98;z+=.7)box(rail,.01,z,2.17,.125,.24,0x6a5241)
  for(const dx of [-.62,.62])box(rail+dx,.135,-127,.115,.15,452,0x919292)
  for(let z=-350;z<98;z+=3.5){
    box(10.02,0,z,.085,1.07,.085,0x727a71)
    for(const h of [.45,.93])box(10.02,h,z,.074,.057,3.53,0xf2e6cb)
  }
  for(let z=-350;z<=98;z+=28){
    box(15.16,-.12,z,.22,8.7,.22,0x737579)
    box(15.16,.72,z,.225,.72,.225,0x23242a)
    box(15.16,.88,z,.232,.4,.232,0xc39d1a)
    box(13.35,6.05,z,4.68,.13,.11,0x787c7c)
    rod([15.16,7.52,z],[11.7,6.06,z],.073,0x615c55)
    box(12.9,5.51,z,.06,.57,.07,ink)
    if(z>=98)continue
    for(const [x,y,sag] of [[12.91,5.49,.042],[15.3,8.27,.51],[14.85,7.97,.55],[15.32,7.59,.36],[15.3,7.35,.29]]){
      const pt=f=>[x,y-Math.sin(Math.PI*f)*sag,z+f*28]
      for(let j=0;j<6;j++)rod(pt(j/6),pt((j+1)/6),.037,0x27282b)
    }
  }
  // Crossbucks are behind the pedestrian rail, clear of the race corridor.
  for(let z of [5,-91,-278]){
    for(let n=0;n<16;n++)box(9.68,.29*n,z,.123,.29,.123,n%2?ink:0xffbd14)
    for(let slope of [-1,1])for(let i=-3;i<3;i++)rod([9.68+i*.29,4.46+i*slope*.22,z],[9.68+(i+1)*.29,4.46+(i+1)*slope*.22,z],.177,i%2?ink:0xffb623)
    for(let dx of [-.33,.33]){
      box(9.68+dx,2.77,z,.54,.52,.32,ink)
      box(9.68+dx,2.89,z+.17,.283,.282,.065,dx<0?0xfe2209:0x690d0d,k.lit)
    }
  }
  for(const [z,f] of [[-351,1],[99,-1]]){
    k.at(v(rail,0,z),f===1?0:Math.PI)
    box(0,.02,-.2,6.64,5.92,.27,0x181a21)
    box(0,.05,-.43,6.64,5.92,.15,0xa49a84)
    box(0,3.41,-.6,4.87,.17,.42,0x484037)
    for(let i=-1;i<=1;i++)box(i*1.52,.48,-.555,1.42,2.77,.12,0x334953,k.glass)
    box(0,4.27,-.57,6.2,.17,1.57,ink)
    k.label(0,4.44,-.559,4.9,1.19,6,true)
    for(let side of [-1,1])box(side*2.57,-.2,0,.87,6.47,.54,0x9f9891)
    box(0,5.82,0,6.2,1.08,.8,0xaaa59f)
    box(0,6.87,0,6.64,.26,.98,0x5f676a)
  }
  k.finish()
  const train=new T.Group()
  const car=kit(train,materials)
  const green=0x095f46,cream=0xf5dfb1,grey=0x717e7a
  for(let c=0;c<3;c++){
    car.at(v(0,.287,-c*14.5))
    const {box,rod,label}=car
    box(0,.43,0,2.72,2.99,14.15,green)
    box(0,1.253,0,2.747,1.913,14.18,cream)
    box(0,.985,0,2.755,.109,14.19,0xedd597)
    box(0,3.39,0,2.755,.11,14.21,0x284035)
    box(0,3.5,0,2.45,.17,13.98,grey)
    for(let z of [-4.6,3.97]){
      box(0,.01,z,2.16,.54,2.6,0x1a2021)
      box(0,3.63,z,1.62,.29,3.19,0x8f9490)
      for(let j=-4;j<=4;j++)box(0,3.92,z+j*.31,1.39,.023,.118,0x687371)
    }
    for(let side of [-1,1]){
      for(let m=-5;m<=5;m++){
        const z=m*1.19,x=side*1.39,door=Math.abs(m)===3
        if(door){
          box(x,.52,z,.074,2.57,1.14,0x838980)
          box(x,.61,z,.079,2.4,1.06,green)
          box(x,1.66,z,.086,1.24,1.065,cream)
        }
        box(x,1.575,z,.10,1.34,1.036,0x313c3c)
        box(x,1.63,z,.112,1.224,.96,0x21445c,car.glass)
        box(x,2.52,z,.123,.043,.97,0x89958c)
        if(door)box(x,.566,z,.14,2.481,.054,0xaaa994)
      }
      box(0,.405,7.02,2.86,.22,.31,green)
      box(0,.045,7.12,.72,.37,.31,ink)
      box(side*.93,1.59,7.11,.82,1.37,.058,ink)
      box(side*.93,1.63,7.17,.73,1.28,.052,0x243e54,car.glass)
      box(side*.92,1.007,7.14,.351,.193,.069,0xfff2ba,car.lit)
      box(side*.92,1.21,7.14,.351,.102,.067,0xa73618)
    }
    box(0,.53,7.141,.95,2.54,.09,green)
    box(0,1.632,7.2,.803,1.194,.052,0x1a4050,car.glass)
    box(0,2.836,7.2,1.15,.418,.046,ink)
    label(0,2.87,7.241,1.12,.329,13)
    box(0,3.325,7.12,.38,.192,.081,0xfff5d0,car.lit)
    for(let side of [-1,1]){
      rod([side*.46,3.69,-1.97],[side*.46,4.45,-.54],.067,ink)
      rod([side*.46,4.45,-.54],[side*.46,5.19,-1.75],.067,ink)
    }
    box(0,5.135,-1.75,1.79,.055,.056,ink)
  }
  car.finish()
  train.position.set(rail,0,-11);scene.add(train)
  return t=>{
    // A train waits at the sea crossing on the grid and pulls out at lights-out.
    // It stops entirely between portals instead of teleporting through the road.
    train.position.set(rail,0,-11-275*(.5-.5*Math.cos(t*.139)))
  }
}

function house(k,center,yaw,rng,shop){
  const {box,roof,quad,glass,label}=k
  k.at(center,yaw)
  const w=7.1+rng()*3.2,d=6.65+rng()*1.7,f=d*.5
  const floors=rng()<.78?2:3
  const wall=[0xf1e7cb,0xdec5a5,0xdddeda,0xc4d0cb,0xd69b78,0xe9dbcc][Math.floor(rng()*6)]
  const tile=[0x333d40,0x464b49,0x395365,0x53585a,0x774940][Math.floor(rng()*5)]
  box(0,-.26,0,w,.64,d,0x8e9291)
  box(0,.38,0,w,3.03*floors-.38,d,wall)
  for(let j=0;j<floors;j++){
    const y=3.03*j
    box(0,y+2.85,.045,w+.41,.157,d+.46,wood)
    for(let a of [-1,1]){
      const x=a*w*.24
      box(x,y+.42,f+.04,w*.407,1.992,.1,cedar)
      box(x,y+.51,f+.105,w*.386,1.80,.04,0x364750,glass)
      box(x,y+.53,f+.147,.072,1.84,.048,wood)
      box(x,y+1.98,f+.147,w*.386,.056,.065,wood)
      box(a*(w*.5+.028),y+1.19,.25,.06,1.1,2.4,0x3b4d55,glass)
      box(a*(w*.5+.028),y+1.12,.25,.26,.08,2.53,0x626057)
      box(a*w*.453,y,f+.146,.123,2.85,.132,wood)
    }
    if(j>0&&rng()>.43){
      box(0,y+.26,f+.5,w*.91,.14,.98,wood)
      box(0,y+1.25,f+.96,w*.924,.083,.085,ink)
      for(let n=-7;n<=7;n++)box(n*w*.064,y+.33,f+.96,.04,.94,.055,ink)
      box(w*.293,y+.38,f+.45,1.19,.67,.45,0xbec0b8)
      box(w*.293,y+.43,f+.69,.78,.51,.035,0x595d5d)
    }
  }
  roof(w+1.19,d+1,3.03*floors,1.45,tile)
  if(shop){
    let i=2+Math.floor(rng()*14)
    const fabric=[0x9b311b,0x245670,0xd7b584,0x20363d][i%4]
    box(0,2.38,f+.38,w+.02,.24,.85,tile)
    for(let j=-3;j<=3;j++)box(j*w*.125,1.86,f+.75,w*.119,.54,.055,fabric)
    label(0,2.647,f+.318,3.2,.79,i)
    for(let x of [-1,1])box(x*(w*.5-.21),.066,f+.8,.12,2.43,.11,cedar)
    for(let j=0;j<3;j++){
      box(-w*.31+.36*j,2.04,f+1,.281,.39,.276,0xef5329)
      box(-w*.31+.36*j,1.996,f+1,.21,.052,.21,ink)
    }
    if(rng()>.56){
      box(w*.407,.018,f+1.09,1.09,1.95,.7,0xbf2424)
      box(w*.407,.89,f+1.46,.94,.88,.035,porcelain,k.lit)
      for(let n=0;n<5;n++)box(w*.407+(n-2)*.18,1.29,f+1.49,.12,.324,.04,n%2?0x067fa8:scarlet)
      box(w*.407,.31,f+1.49,.764,.216,.04,ink)
    }
  }else{
    box(0,-.1,f+1,w*.77,.79,.235,0x939791)
    box(0,.69,f+1,w*.79,.085,.287,0x4a4c43)
  }
}

function shrine(k,pos,yaw,size){
  const {box,rod}=k
  k.at(pos,yaw)
  const beam=(x,y,z,w,h,d,tint)=>box(x*size,y*size,z*size,w*size,h*size,d*size,tint)
  for(let side of [-1,1]){
    beam(9.94*side,-.13,0,.94,10.21,.95,scarlet)
    beam(9.94*side,-.14,0,1.12,1.37,1.12,ink)
    beam(9.94*side,1.17,0,1.19,.2,1.19,0x79726a)
    beam(9.94*side,9.53,0,1.4,.38,1.36,ink)
    for(let n=0;n<4;n++){
      const f=(j,y)=>[side*(10.7+j)*size,(y+j*j*.05)*size,0]
      rod(f(n,10.15),f(n+1,10.15),.64*size,scarlet)
      rod(f(n,10.62),f(n+1,10.62),.39*size,ink)
    }
  }
  beam(0,7.58,0,25.7,.71,.58,scarlet)
  beam(0,9.79,0,21.7,.69,.79,scarlet)
  beam(0,10.44,0,21.7,.41,1.16,ink)
  beam(0,8.19,0,1.15,1.75,.72,0xd4a14a)
  beam(0,8.27,.39,.97,1.58,.11,0x193331)
  for(let i=0;i<18;i++){
    const pt=n=>[(n-9)*size,(7.54-.71*Math.sin(n*Math.PI/18))*size,.29]
    rod(pt(i),pt(i+1),.106*size,0xe8cf98)
    if(i%2)beam(i-9,pt(i)[1]/size-.46,.29,.12,.46,.15,porcelain)
  }
}

function ranges(scene,assets,rng){
  const shape=new T.PlaneGeometry(2550,2190,123,108)
  shape.rotateX(-Math.PI/2)
  const pos=shape.attributes.position,uv=shape.attributes.uv
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i)+1220,z=pos.getZ(i)-85
    const border=Math.max(x-720,-z-657,z-400)
    const foothill=Math.max(0,1-Math.hypot((x-247)/171,(z+136)/238))*69
    const rough=1+.2*Math.cos(x*.046-z*.02)+.07*Math.sin(x*.087+z*.115)+.08*rng()
    const h=Math.max(foothill,clamp(border*.0039)*clamp((x-16)/267)*(93+48*Math.cos(z*.014)+38*Math.sin(x*.017)))
    pos.setXYZ(i,x,h*rough-4,z);uv.setXY(i,x/26,z/26)
  }
  shape.computeVertexNormals()
  scene.add(new T.Mesh(shape,new T.MeshLambertMaterial({map:assets.images.Meadow,color:0x517360,side:T.DoubleSide})))
  // Snowline and erosion channels on the distant volcanic silhouette.
  const conical=new T.CylinderGeometry(28,477,244,144,32,true)
  const colors=[],p=conical.attributes.position
  for(let i=0;i<p.count;i++){
    let x=p.getX(i),z=p.getZ(i),y=p.getY(i)
    const a=Math.atan2(z,x),h=(122-y)/244
    const jag=5*Math.sin(27*a+1.33*h)+3*Math.sin(91*a+h*2.51)+1.3*Math.sin(a*139)
    const r=(28+447*h**1.39+jag*(.28+h*2))/Math.hypot(x,z)
    p.setXYZ(i,x*r,y+.38*jag,z*r)
    colors.push(...new T.Color().lerpColors(new T.Color(0x476286),new T.Color(0xfffaf1),clamp((y-52+jag*4+17*Math.sin(7*a)+rng()*12)/11)).toArray())
  }
  conical.setAttribute('color',new T.Float32BufferAttribute(colors,3));conical.computeVertexNormals()
  const fuji=new T.Mesh(conical,new T.MeshLambertMaterial({vertexColors:true,fog:false,emissive:0x778b95,side:T.DoubleSide}))
  fuji.position.set(-272,78,-1230);scene.add(fuji)
}

function woodland(scene,assets,tiles,positions){
  const img=assets.images,parts={},mats={}
  for(const key of ['Bark','OakLeaf','PineLeaf','RockStone']){
    let cut=key.endsWith('Leaf'),tex=img[key].clone()
    tex.flipY=false;tex.needsUpdate=true
    mats[key]=new T.MeshLambertMaterial({map:tex,side:cut?T.DoubleSide:T.FrontSide,alphaTest:cut?.35:0,emissive:cut?0x1c2416:0x030305})
  }
  const blossom=new T.MeshLambertMaterial({map:mats.OakLeaf.map,side:T.DoubleSide,alphaTest:.36,emissive:0x321721})
  blossom.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float g=clamp(diffuseColor.g*3.2+.22,.15,1.);
      diffuseColor.rgb=vec3(.98,.515,.633)*g;
    `)
  }
  for(const mesh of assets.models.forest.children){
    parts[mesh.name]=[]
    mesh.traverse(o=>{if(o.isMesh)parts[mesh.name].push([o.geometry,o.material.name.split('.')[0]])})
  }
  for(const [key,list] of positions){
    const name=key.split('/')[0],g=new T.Group()
    for(const [geo,mat] of parts[name==='Sakura'?'Oak':name]){
      const mesh=new T.InstancedMesh(geo,name==='Sakura'&&mat==='OakLeaf'?blossom:mats[mat],list.length)
      mesh.castShadow=true;mesh.receiveShadow=true
      list.forEach(({matrix,col},i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,col)})
      g.add(mesh)
    }
    scene.add(g)
    tiles.push([g,list[0].point,235])
  }
}

export function buildKamakura(scene,track,assets){
  const rng=random(9082),L=track.length
  const materials={
    wall:new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),
    glass:new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.19,metalness:.63}),
    stone:new T.MeshLambertMaterial({map:assets.images.Cliff,side:T.DoubleSide}),
    sign:new T.MeshBasicMaterial({map:signAtlas(),side:T.DoubleSide}),
    lit:new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
  }
  materials.wall.onBeforeCompile=s=>{
    s.vertexShader='varying vec3 blockPoint;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n blockPoint=(modelMatrix*vec4(position,1.)).xyz;')
    s.fragmentShader='varying vec3 blockPoint;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float y=blockPoint.y;
      float lightness=dot(diffuseColor.rgb,vec3(.281,.589,.13));
      float mortar=.5-abs(fract(y*5.3)-.5);
      float pixels=max(.004,fwidth(y)*5.3);
      float cut=(1.-smoothstep(.015,.03+pixels,mortar))*min(1.,.035/pixels);
      float broad=fract(sin(dot(floor(blockPoint*vec3(.135,5.3,.135)),vec3(79.8,238.1,19.42)))*532.32);
      float shade=mix(.65,1.,smoothstep(.0,1.34,y));
      diffuseColor.rgb*=shade*(1.+(.05*(broad-.5)-.43*cut)*smoothstep(.21,.58,lightness));
    `)
  }
  materials.sign.userData.noShadow=materials.lit.userData.noShadow=true
  const tiles=[],groups=new Map(),time=sea(scene,assets.images)
  coastline(scene,materials,assets,rng)
  ranges(scene,assets,rng)
  const cars=railway(scene,materials,assets)
  function tree(type,point,size){
    const key=type+'/'+Math.floor(point.x/80)+'/'+Math.floor(point.z/80)
    if(!groups.has(key))groups.set(key,[])
    const matrix=new T.Matrix4().makeRotationY(rng()*Math.PI*2)
    matrix.scale(v(size,size*(.89+rng()*.22),size)).setPosition(point)
    groups.get(key).push({matrix,col:new T.Color().setScalar(.68+rng()*.41),point})
  }
  const P=(s,x,y=0)=>track.pos(s,x,y)
  for(let s=0;s<L;s+=130){
    const g=new T.Group(),k=kit(g,materials)
    const end=Math.min(s+130,L)
    for(let side of [-1,1]){
      const face=at=>-track.yaw(at)-side*Math.PI/2
      for(let a=s;a<end;a+=3.25){
        const b=Math.min(a+3.25,end)
        const outside=(a<432||a>L-206)&&side<0, rail=(a<364||a>L-126)&&side>0
        if(!outside){
          k.at(P(a,side*9.22,-.078),-track.yaw(a))
          k.box(0,0,-1.625,rail?1.23:1.85,.159,3.3,0xa9a99e)
        }
        if(outside||rail)continue
        if(a%13<3.25){
          const lane=a>950&&a<1720
          let offset=side*(14.8+rng()*2.5)
          if(lane&&side===-1&&a>1011&&a<1131)continue
          if(lane){
            tree(a>1320||rng()>.6?'Sakura':'Pine',P(a,side*14.96,-.12),.76+rng()*.42)
            if(a%26<3.25)tree('Pine',P(a,side*(22+rng()*5),-.12),.91+rng()*.68)
            tree('Rock',P(a,side*(11+rng()*3),-.31),1+rng()*1.2)
          }else if(rng()<.28||a>2120&&a<2380){
            tree(rng()<.27?'Sakura':'Oak',P(a,side*15.17,-.14),.8+rng()*.45)
          }else house(k,P(a,offset),face(a),rng,a>594&&a<938||a>1755&&a<2099)
        }
        if(side===1&&a%26<3.25&&a>503&&a<L-239){
          k.at(P(a,10.12),-track.yaw(a))
          k.box(0,-.15,0,.2,8.21,.2,0x747c7b)
          k.box(0,7.69,0,1.86,.129,.15,0x524d43)
          for(let ht of [6.7,7.56,7.85]){
            for(let j=0;j<6;j++){
              const pt=n=>P(a+26*n/6,10.12+(ht-7.1)*.66,ht-.53*Math.sin(n*Math.PI/6))
              k.at(v(0,0,0))
              k.rod(pt(j).toArray(),pt(j+1).toArray(),.035,ink)
            }
          }
        }
      }
    }
    k.finish()
    scene.add(g);tiles.push([g,P(s+65,0),333])
  }
  const station=kit(scene,materials)
  for(let z=-343;z<99;z+=14.3) {
    house(station,v(21.12+rng()*2,0,z),-Math.PI*.5,rng,rng()<.48)
    tree(rng()<.24?'Sakura':'Pine',v(28.33,-.16,z),.83+rng()*.49)
  }
  for(let i=0;i<3;i++)shrine(station,P(952+i*34,0),-track.yaw(952+i*34),1)
  const temple=assets.models.Pagoda.clone()
  temple.position.copy(P(1080,-35));temple.rotation.y=-track.yaw(1080)+Math.PI/2
  temple.scale.setScalar(.97)
  temple.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true}})
  scene.add(temple)
  tiles.push([temple,temple.position,530])
  station.at(temple.position,temple.rotation.y)
  for(let x of [-18,18]){
    station.box(x,0,6,11.4,3.19,9.3,porcelain)
    station.box(x,2.87,6,11.9,.24,9.6,cedar)
    for(let j=-2;j<=2;j++)station.box(x+j*2.55,0,10.71,.165,3.4,.168,scarlet)
    station.at(P(1080,-35).add(v(x*Math.cos(temple.rotation.y)+6*Math.sin(temple.rotation.y),0,6*Math.cos(temple.rotation.y)-x*Math.sin(temple.rotation.y))),temple.rotation.y)
    station.roof(13.65,11.3,3.2,2.22)
    station.at(temple.position,temple.rotation.y)
  }
  for(let i=0;i<41;i++){
    const p=932+i*5.15
    for(const side of [-1,1]){
      station.at(P(p,side*8.82),-track.yaw(p))
      station.box(0,0,0,.23,1.83,.23,ink)
      station.box(0,1.49,0,.51,.58,.51,0xffb34d,materials.lit)
      for(let a of [-1,1])for(let b of [-1,1])station.box(a*.24,1.47,b*.24,.038,.64,.038,cedar)
      station.box(0,1.42,0,.57,.08,.57,cedar)
      station.box(0,2.07,0,.63,.14,.63,ink)
    }
  }
  station.finish()
  woodland(scene,assets,tiles,groups)
  return (s,cam,eco,t)=>{
    time.value=t;cars(t)
    const pos=cam?.position??P(s,0)
    for(let [obj,p,r] of tiles)obj.visible=pos.distanceToSquared(p)<r*r*(eco?.71:1)
  }
}
