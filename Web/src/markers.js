import * as T from 'three'
import {canvasTexture} from './assets.js'
import {mod,clamp} from './track.js'
import {Batch,board} from './road.js'

const lime=0xd0ff38,chalk=0xfafaf2,black=0x151b22,red=0xea3024

// A removable race deck above the original scene. Vary the UVs in metres
// across its entire width, even when the racing surface opens up on straights.
function asphalt(images,kit){
  const mat=new T.MeshStandardMaterial({
    map:images.Tarmac,normalMap:images.TarmacN,roughnessMap:images.TarmacR,
    normalScale:new T.Vector2(.42,.42),roughness:.92,metalness:.12,color:0xd1d5dc
  })
  mat.userData.noShadow=true
  mat.onBeforeCompile=s=>{
    s.uniforms.atlas=kit.shared.lightAtlas
    s.uniforms.night=kit.shared.sunset
    s.vertexShader='varying vec3 ground;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n ground=position;')
    s.fragmentShader='uniform sampler2D atlas; uniform float night; varying vec3 ground;\n'+s.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 metres=vMapUv*5.8;
      float dust=texture2D(map,vMapUv*.18).r;
      float strip=abs(metres.x+sin(metres.y*.07)*.12);
      float groove=abs(strip-2.36)-.86;
      float rub=exp(-3.*groove*groove);
      diffuseColor.rgb*=(.84+1.86*dust)*(1.-.19*rub-.12*smoothstep(5.2,7.1,strip));
    `).replace('#include <opaque_fragment>',`
      vec2 u=ground.xz/1240.+.5;
      vec4 lightField=texture2D(atlas,u);
      float openSky=smoothstep(-.1,.6,ground.y+.45-lightField.r*127.5);
      outgoingLight*=mix(.56,1.,openSky)*(.7+.30*lightField.g);
      outgoingLight+=night*lightField.b*vec3(.145,.087,.044);
      #include <opaque_fragment>
    `)
  }
  return mat
}

function gantry(scene,track){
  const head=new T.Group()
  head.position.copy(track.pos(0));head.rotation.y=-track.yaw(0)
  const w=track.halfWidth(0)+.8
  const plate=canvasTexture(2048,196,(c,W,H)=>{
    c.fillStyle='#11191e';c.fillRect(0,0,W,H)
    c.fillStyle='#d2ff37';c.fillRect(0,H-9,W,9)
    c.fillStyle='#fff';c.textBaseline='middle';c.textAlign='center'
    c.font='italic 900 135px barlow,sans-serif';c.fillText('YUNGU',W*.39,H*.46)
    c.fillStyle='#d2ff37';c.fillText('GP',W*.556,H*.46)
    c.fillStyle='#fff';c.font='bold 73px "PingFang SC",sans-serif';c.fillText('云 谷 环 线',W*.718,H*.49)
    for(const x of [0,1630]){
      c.save();c.setTransform(1,0,-.47,1,x+75,0)
      for(let i=0;i<6;i++){
        c.fillStyle=['#d2ff37','#b8df30','#97b52d','#617329','#45512a','#2a3327'][x?5-i:i]
        c.fillRect(i*62,0,41,H-9)
      }
      c.restore()
    }
  })
  function box(x,y,z,a,b,d,color){
    const mesh=new T.Mesh(new T.BoxGeometry(a,b,d),new T.MeshStandardMaterial({color,metalness:.32,roughness:.52}))
    mesh.position.set(x,y,z);mesh.castShadow=true;head.add(mesh)
  }
  for(const side of [-1,1]){
    box(w*side,3.07,0,.37,6.84,.67,black)
    box(w*side,2.83,.35,.075,4.64,.027,lime)
    box(w*side,.38,0,.61,1.2,1.05,black)
  }
  box(0,6.19,0,2*w+.48,1.44,.72,black)
  const banner=new T.Mesh(new T.PlaneGeometry(2*w+.46,1.42),new T.MeshBasicMaterial({map:plate,toneMapped:false}))
  banner.position.set(0,6.19,.37);head.add(banner)
  const lights=[]
  for(let j=-2;j<3;j++){
    box(j*.63,5.18,0,.52,.63,.51,black)
    const lamp=new T.Mesh(new T.SphereGeometry(.193,12,8),new T.MeshBasicMaterial({color:0x151515}))
    lamp.position.set(j*.63,5.18,.27)
    head.add(lamp);lights.push(lamp)
  }
  scene.add(head)
  return lights
}

// Use the accumulated heading through a bend instead of instantaneous
// curvature to suppress tiny corrections and misplaced braking boards.
export function racingBends(track){
  const sampleStep=2
  const K=s=>{
    let k=0
    for(let d=-8;d<=8;d+=2)k+=track.curve(s+d)
    return k/9
  }
  const arcs=[]
  for(let s=0;s<track.length;s+=sampleStep){
    const k=K(s)
    if(Math.abs(k)<.0064)continue
    let prev=arcs.at(-1)
    if(!prev||prev.sign!==Math.sign(k)||s-prev.end>20){
      prev={start:s,sign:Math.sign(k),apex:s,peak:0,angle:0}
      arcs.push(prev)
    }
    prev.end=s
    prev.angle+=Math.abs(k)*sampleStep
    if(Math.abs(k)>prev.peak){prev.apex=s;prev.peak=Math.abs(k)}
  }
  const first=arcs[0],last=arcs.at(-1)
  if(arcs.length>1 && last.sign===first.sign && first.start+track.length-last.end<=20){
    first.start=last.start-track.length
    first.angle+=last.angle
    if(last.peak>first.peak){first.apex=last.apex-track.length;first.peak=last.peak}
    arcs.pop()
  }
  for(const arc of arcs)arc.apex=.46*arc.apex+.27*(arc.start+arc.end)
  return arcs.filter(arc=>arc.angle>.35)
}

export function courseMarkers(track,scene,assets,kit){
  const group=new T.Group()
  group.name='云谷 · 临时赛车场'
  scene.add(group)
  const lights=gantry(group,track)
  const chunks=[],turns=racingBends(track),step=track.step
  const surface=asphalt(assets.images,kit)
  const paint=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
  paint.userData.noShadow=true
  const metal=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.51,metalness:.38})
  const neon=new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true})
  neon.userData.noShadow=true
  const grid=board('#fcfcf5','#182027','grid')
  grid.userData.noShadow=true
  const arrow=board('#ceff36','#151b22','turn',256,256)
  const brand=board('#edf1f4','#151b22','MISTLINE')
  const timing=[100,50].map(n=>new T.MeshBasicMaterial({map:canvasTexture(224,150,(c,w,h)=>{
    c.fillStyle='#141a1f';c.fillRect(0,0,w,h);c.fillStyle='#fff';c.fillRect(5,5,w-10,h-10)
    c.font='italic 900 100px barlow,sans-serif';c.fillStyle='#10171b';c.textAlign='center';c.fillText(n,w*.5,112)
    c.fillStyle=n===50?'#ff5824':'#d2ff3a';c.fillRect(5,h-18,w-10,13)
  })}))
  const P=(s,x,h=0)=>track.pos(s,x,h)
  const width=s=>track.halfWidth(s)
  for(let beg=0;beg<track.count;beg+=150){
    const section=new T.Group(),batch=new Batch(section)
    const end=Math.min(track.count,beg+150)
    const horizontal=(mat,s,t,a,b,h,col)=>batch.quad(mat,P(s,a,h),P(s,b,h),P(t,a,h),P(t,b,h),0,0,1,1,col)
    const sign=(mat,s,x,y,w,h,flip=false)=>{
      const center=P(s,x,y),angle=track.yaw(s-4)-Math.sign(x)*.20
      const v=(i,j)=>new T.Vector3(center.x+Math.cos(angle)*w*.5*i,center.y+j*h,center.z+Math.sin(angle)*w*.5*i)
      batch.quad(mat,v(-1,0),v(1,0),v(-1,1),v(1,1),flip?1:0,0,flip?0:1,1)
      batch.quad(metal,P(s+.05,x-.042,-.2),P(s+.05,x+.042,-.2),P(s+.05,x-.042,y),P(s+.05,x+.042,y),0,0,1,1,black)
    }
    for(let i=beg;i<end;i++){
      const s=i*step,t=s+step,a=width(s),b=width(t),k=track.curve(s)
      const gridArea=s<35||s>track.length-60
      const deck=track.points[i].y>.32||s>1045&&s<1090||s>1880&&s<1940||s>2020&&s<2100||s>2180&&s<2225
      const corner=Math.abs(k)>.006
      batch.quad(surface,P(s,-a),P(s,a),P(t,-b),P(t,b),-a/5.8,s/5.8,a/5.8,t/5.8)
      for(const side of [-1,1]){
        const edge=(m,l,r,h1,h2,col)=>batch.quad(m,P(s,side*(a+l),h1),P(s,side*(a+r),h2),P(t,side*(b+l),h1),P(t,side*(b+r),h2),0,0,1,1,col)
        edge(paint,-.21,-.056,.008,.008,chalk)
        edge(paint,0,.54,.005,.005,corner?(Math.floor(s/2.75)%2?red:chalk):gridArea?lime:0x515b63)
        edge(metal,.54,.54,.004,deck?-2.8:-.38,0x35383d)
        if(deck||corner&&k*side<0||gridArea){
          const h=deck?.89:.62
          edge(metal,.56,.58,.045,h,0x697176)
          edge(metal,.58,.8,h,h,0xd4d5c9)
          edge(metal,.525,.525,.13,h-.07,gridArea?black:0x434b50)
          if(gridArea){
            const u=(i%12)/12,v=u+1/12
            batch.quad(brand,P(s,side*(a+.51),.08),P(t,side*(b+.51),.08),P(s,side*(a+.51),h-.035),P(t,side*(b+.51),h-.035),side>0?1-u:u,0,side>0?1-v:v,1)
          }else{
            edge(neon,.51,.51,h-.095,h-.052,i%8<5?lime:black)
          }
        }
        if(corner&&k*side<0&&i%16===0)sign(arrow,s,side*(a+.79),.72,.89,.84,side>0)
        if(!corner&&!gridArea&&i%34===0){
          const x=side*(a+.56)
          batch.quad(metal,P(s,x-.065,-.19),P(s,x+.065,-.19),P(s,x-.065,.66),P(s,x+.065,.66),0,0,1,1,black)
          batch.quad(neon,P(s-.02,x-.067,.46),P(s-.02,x+.067,.46),P(s-.02,x-.067,.61),P(s-.02,x+.067,.61),0,0,1,1,lime)
        }
      }
    }
    for(const corner of turns){
      if(corner.peak<.011)continue
      for(const [j,dist] of [100,50].entries()){
        const at=mod(corner.start-dist,track.length)
        if(at>=beg*step&&at<end*step&&Math.abs(track.curve(at))<.009)
          sign(timing[j],at,-corner.sign*(width(at)+.83),.85,1.04,.7)
      }
    }
    if(beg===0){
      const span=width(0)-.23
      horizontal(grid,0,1.58,-span,span,.025,0xffffff)
      for(let j=0;j<8;j++){
        const x=j%2?2.25:-2.25,s=-4-j*4.2+2.54
        horizontal(paint,s-.12,s,x-1.55,x+1.55,.018,chalk)
        for(const side of [-1,1])horizontal(paint,s-.99,s,x+side*1.49-.06,x+side*1.49+.06,.018,chalk)
      }
    }
    batch.finish()
    group.add(section)
    chunks.push([section,(beg+end)*.5*step])
  }
  const hints=guideArrows(track,group,turns)
  return {lights,update(player,enabled){
    for(let [part,at] of chunks)part.visible=Math.abs(mod(at-player.s+track.length*.5,track.length)-track.length*.5)<510
    hints(player,enabled)
  }}
}

// Dotted apex cues stay on the road, recede with distance and turn amber or
// red only when the current speed exceeds the available braking distance.
function guideArrows(track,group,bends){
  const count=Math.round(track.length/6.8)
  const geo=new T.BufferGeometry(),pos=[],indices=[],along=[],turnDistance=[],curvature=[]
  for(let i=0;i<count;i++){
    const s=i*track.length/count
    let nearest=null,delta=Infinity
    for(const b of bends){
      const d=mod(b.apex-s+track.length*.5,track.length)-track.length*.5
      if(Math.abs(d)<Math.abs(delta)){nearest=b;delta=d}
    }
    if(!nearest||nearest.peak<.009||delta>103||delta< -41)continue
    const inner=Math.exp(-((delta/34)**2))
    const x=nearest.sign*track.halfWidth(s)*(.93*inner-.46)
    const base=pos.length/3
    for(const [f,w] of [[.89,0],[-.24,-.51],[-.63,-.51],[.37,0],[-.63,.51],[-.24,.51]]){
      pos.push(...track.pos(s+f,x+w,.028).toArray())
      along.push(s);turnDistance.push(Math.max(0,delta-17));curvature.push(nearest.peak)
    }
    for(let j of [0,1,3,1,2,3,0,3,5,3,4,5])indices.push(base+j)
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  for(const [key,data] of Object.entries({along,turnDistance,curvature}))geo.setAttribute(key,new T.Float32BufferAttribute(data,1))
  geo.setIndex(indices)
  const mat=new T.ShaderMaterial({
    uniforms:{eye:{value:0},speedSq:{value:0},grip:{value:0},lengthM:{value:track.length}},
    side:T.DoubleSide,transparent:true,depthWrite:false,
    vertexShader:`
      uniform float eye,speedSq,grip,lengthM;
      attribute float along,turnDistance,curvature;
      varying float fade,risk;
      void main(){
        float ahead=mod(along-eye+10.,lengthM)-10.;
        fade=smoothstep(1.,10.,ahead)*(1.-smoothstep(68.,120.,ahead));
        risk=smoothstep(-170.,90.,speedSq-25.*turnDistance-grip*.83/curvature);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying float fade,risk;
      void main(){
        gl_FragColor=vec4(mix(vec3(.46,1.,.04),vec3(1.75,.075,.004),risk),fade*.78);
        #include <colorspace_fragment>
      }`
  })
  const arrows=new T.Mesh(geo,mat)
  group.add(arrows)
  return (p,enabled)=>{
    arrows.visible=enabled
    mat.uniforms.eye.value=p.s;mat.uniforms.speedSq.value=p.v*p.v;mat.uniforms.grip.value=p.grip
  }
}
