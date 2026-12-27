import * as T from 'three'
import {Batch} from './road.js'
import {canvasTexture} from './assets.js'
import {mod,clamp} from './track.js'

const steel=0x435061,graphite=0x161b25,crimson=0xaf112f
const amber=new T.Color(3.5,.59,.016),ice=new T.Color(.012,2.2,2.55),ruby=new T.Color(3.7,.018,.099)
const both=T.DoubleSide

// Paint is authored in deck space. The metal ribs and lights follow the actual
// take-off curve rather than projecting a flat decal onto a sloped surface.
function deckMaterial(jump,clock){
  const tex=canvasTexture(512,1536,(c,w,h)=>{
    const hot=jump?'#ff8012':'#00daef',pale=jump?'#fff186':'#a8ffff'
    const rect=(x,y,a,b,color)=>{c.fillStyle=color;c.fillRect(x,y,a,b)}
    rect(0,0,w,h,'#101a27')
    for(let i=0;i<12;i++){
      const y=i*128
      rect(0,y+2,w,124,i%2?'#253042':'#202838')
      rect(0,y+2,w,3,'#536174')
      rect(0,y+4,w,2,'#11141b')
      for(let x of [8,w-19])rect(x,y+12,11,103,hot)
      for(let x of [30,w-36])for(let j=0;j<4;j++)rect(x,y+7+j*30,6,17,'#899099')
    }
    // Three broad arrows remain readable under extreme foreshortening.
    c.lineJoin='miter'
    for(let y of [102,532,962]){
      c.beginPath();c.moveTo(52,y+244);c.lineTo(w/2,y);c.lineTo(w-52,y+244)
      for(const [color,width] of [['#0d111a',154],[hot,119],[pale,39]]){
        c.lineWidth=width;c.strokeStyle=color;c.stroke()
      }
    }
    rect(0,h-200,w,200,'#0c111c')
    rect(0,h-32,w,20,hot)
    c.textAlign='center';c.textBaseline='middle';c.fillStyle='#ffffff'
    c.font='italic 900 149px barlow,sans-serif'
    c.fillText(jump?'JUMP':'BOOST',w/2,h-126,w-84)
  })
  tex.anisotropy=8
  const deck=new T.MeshStandardMaterial({
    map:tex,roughness:.48,metalness:.36,emissive:0xffffff,emissiveMap:tex,
    polygonOffset:true,polygonOffsetUnits:-2,polygonOffsetFactor:-.3
  })
  deck.userData.noShadow=!jump
  deck.onBeforeCompile=shader=>{
    shader.uniforms.stuntTime=clock
    shader.fragmentShader='uniform float stuntTime;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      float spark=sin(6.283185*(vEmissiveMapUv.y-stuntTime*1.5));
      totalEmissiveRadiance*=.96+2.15*pow(.5+.5*spark,5.);
    `)
  }
  return deck
}

// An open marker, visible on the approach only, keeps the racing line and
// opponents visible from the low driver's eye position.
function wayfinder(jump){
  const group=new T.Group(),batch=new Batch(group)
  const mat=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:both})
  mat.userData.noShadow=true
  mat.forceSinglePass=true
  // Shape as well as colour distinguishes a jump from its bypass lane.
  if(jump){
    for(let side of [-1,1])for(let y of [0,.48]){
      const wing=(size,z,tint)=>{
        const v=(x,h)=>new T.Vector3(x*side,h+y,z)
        batch.quad(mat,v(0,.35-size),v(.78,-size),v(0,.35+size),v(.78,size),0,0,1,1,tint)
      }
      wing(.19,0,0x050b17)
      wing(.12,.01,amber)
    }
  }else{
    const bolt=(d,z,tint)=>{
      const v=(x,h)=>new T.Vector3(x,h,z)
      const band=(a,b,c,d)=>batch.quad(mat,a,b,c,d,0,0,1,1,tint)
      band(v(-.43-d,.57+d),v(.09+d,.57+d),v(-.08-d,1.2+d),v(.54+d,1.2+d))
      band(v(-.59-d,.27-d),v(.32+d,.27-d),v(-.43-d,.57+d),v(.61+d,.57+d))
      band(v(-.43-d,-.39-d),v(-.4-d,-.39-d),v(-.12-d,.27-d),v(.32+d,.27-d))
    }
    bolt(.085,0,0x050b17)
    bolt(0,.01,ice)
  }
  batch.finish()
  return group.children[0]
}

function section(track,z,materials){
  const {s,x,length,width}=z,h=z.height||0,jump=z.kind==='ramp'
  const group=new T.Group(),batch=new Batch(group)
  const {metal,lights}=materials
  const tint=jump?amber:ice
  const point=(t,u,dy=0)=>track.pos(s+length*t,x+width*.5*u,.016+h*t*t+dy)
  const foot=(t,u)=>track.pos(s+length*t,x+width*.5*u,-.035)
  // Include every road sample so that seams in a valley crest cannot cut
  // through the plate. Extra subdivisions keep its quadratic profile smooth.
  const rows=[0,1]
  for(let i=Math.floor(s/track.step)+1;i*track.step<s+length;i++)rows.push((i*track.step-s)/length)
  for(let i=1,n=Math.ceil(length/.65);i<n;i++)rows.push(i/n)
  rows.sort((a,b)=>a-b)
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1],b=rows[i]
    if(b-a<1e-6)continue
    const band=(mat,l,r,y1,y2,tint)=>batch.quad(mat,point(a,l,y1),point(a,r,y2),point(b,l,y1),point(b,r,y2),0,a,1,b,tint)
    band(materials[z.kind],-.855,.855,0,0)
    for(let side of [-1,1]){
      const metalColor=jump?0xc05212:0x056378
      band(metal,.855*side,.91*side,0,.026,steel)
      band(lights,.91*side,.962*side,.026,.026,tint)
      band(metal,.962*side,side,.026,0,metalColor)
      batch.quad(metal,point(a,side),point(b,side),foot(a,side),foot(b,side),0,0,1,1,graphite)
      if(jump){
        // Slightly inset the backing wall so the external armour can sit
        // just proud of it without coplanar flicker.
        const v=(t,u)=>point(t,side*(1+.008/width),-u*(.025+h*t*t))
        for(const [y1,y2,col] of [[.05,.18,metalColor],[.34,.78,Math.floor(a*15)%2?steel:0x263245],[.83,.96,steel]]){
          batch.quad(metal,v(a,y1),v(b,y1),v(a,y2),v(b,y2),0,0,1,1,col)
        }
      }
    }
  }
  if(jump){
    // Boxed launch lip, with a light slit visible from the rear camera too.
    batch.quad(metal,foot(1,-1),foot(1,1),point(1,-1),point(1,1),0,0,1,1,graphite)
    const bar=(x,y)=>track.pos(s+length+.012,x*width*.5+z.x,h+y)
    batch.quad(lights,bar(-.93,-.17),bar(.93,-.17),bar(-.93,-.05),bar(.93,-.05),0,0,1,1,amber)
    const start=1-.24/length
    batch.quad(lights,point(start,-1,.03),point(start,1,.03),point(1,-1,.03),point(1,1,.03),0,0,1,1,amber)
  }
  batch.finish()
  const marker=wayfinder(jump),anchor=track.pos(s,x,1.6)
  marker.position.copy(anchor);marker.rotation.y=-track.yaw(s)
  group.name=jump?'Launch ramp':'Boost strip'
  group.add(marker)
  return {s,group,marker,level:anchor.y}
}

function gateFace(keep,index){
  return canvasTexture(1536,192,(c,w,h)=>{
    c.fillStyle='#10131d';c.fillRect(0,0,w,h)
    c.fillStyle='#fa0038';c.fillRect(0,0,w,10);c.fillRect(0,h-10,w,10)
    for(const side of [-1,1]){
      c.save();c.translate(side<0?0:w,0);c.scale(-side,1)
      for(let i=0;i<3;i++){
        c.strokeStyle=['#7d1230','#dd1542','#ff4164'][i];c.lineWidth=34
        c.beginPath();c.moveTo(12+i*56,0);c.lineTo(66+i*56,h/2);c.lineTo(12+i*56,h);c.stroke()
      }
      c.restore()
    }
    c.textAlign='center';c.textBaseline='middle'
    c.font='italic 900 68px barlow,sans-serif';c.fillStyle='#ff4464'
    c.fillText('GATE 0'+(index+1),344,94,259)
    c.fillText('TOP '+keep,w-344,94,247)
    c.font='bold 107px "PingFang SC","Microsoft YaHei",sans-serif';c.fillStyle='#fff'
    c.fillText('前 '+keep+' 晋级',w/2,98,520)
  })
}

function gate(track,cut,index,materials,zones){
  const {s,keep}=cut,group=new T.Group(),batch=new Batch(group)
  const {metal,lights}=materials
  const at=mod(s,track.length)
  const valley=!track.gp,underRoof=valley&&at/track.step>1800&&at/track.step<1926
  const span=track.halfWidth(s)+.21
  const jumpNearby=zones.some(z=>z.kind==='ramp'&&mod(s-z.s,track.length)<190)
  const top=underRoof?5.5:jumpNearby?11.5:7.32
  const v=(x,y,z)=>track.pos(s-z,x,y)
  const box=(cx,cy,cz,w,h,d,col,mat=metal)=>{
    const p=(i,j,k)=>v(cx+i*w/2,cy+j*h/2,cz+k*d/2)
    for(const a of [-1,1]){
      batch.quad(mat,p(-1,-1,a),p(1,-1,a),p(-1,1,a),p(1,1,a),0,0,1,1,col)
      batch.quad(mat,p(-1,a,-1),p(1,a,-1),p(-1,a,1),p(1,a,1),0,0,1,1,col)
      batch.quad(mat,p(a,-1,-1),p(a,-1,1),p(a,1,-1),p(a,1,1),0,0,1,1,col)
    }
  }
  for(const side of [-1,1]){
    const x=span*side
    box(x,top*.5,0,.35,top+.25,.8,graphite)
    box(x,top*.5,.414,.31,top,.048,crimson)
    box(x,top*.49,.45,.136,top*.93,.053,ruby,lights)
    for(let i=0;i<4;i++)box(x,.72+i*.29,.49,.39,.084,.091,steel)
    box(x,top-.18,0,.41,.62,1.04,steel)
    box(x,top-.18,.528,.32,.14,.042,ruby,lights)
  }
  if(!underRoof){
    const face=new T.MeshBasicMaterial({map:gateFace(keep,index),toneMapped:false})
    face.userData.noShadow=true
    const width=span+.17,h=width*.25
    box(0,top+h*.5,0,width*2+.06,h+.1,1.04,graphite)
    box(0,top-.055,0,width*2,.085,1.08,ruby,lights)
    batch.quad(face,v(-width,top,.55),v(width,top,.55),v(-width,top+h,.55),v(width,top+h,.55))
  }
  const line=span-.22
  for(const offset of [0,.46])batch.quad(lights,v(-line,.035,offset),v(line,.035,offset),v(-line,.035,offset+.15),v(line,.035,offset+.15),0,0,1,1,ruby)
  batch.finish()
  group.name='Knockout '+(index+1)
  return group
}

// Generated once for each course. Retries reuse every mesh and texture. A lap
// change can move the cut points, so only the three gantries need replacing.
export function stuntScene(scene,track){
  const group=new T.Group()
  group.name='Sprint equipment'
  scene.add(group)
  const clock={value:0}
  const materials={
    metal:new T.MeshStandardMaterial({vertexColors:true,metalness:.48,roughness:.41,side:both}),
    lights:new T.MeshBasicMaterial({vertexColors:true,side:both})
  }
  materials.lights.userData.noShadow=true
  let sections=[],gates=[],lastRace,lastLayout
  return (race,eco)=>{
    const zones=race.zones||[],cuts=race.cutGates||[]
    const s=race.player.s
    clock.value=race.time
    if(race!==lastRace){
      if(zones.length&&!sections.length){
        for(const z of zones){
          materials[z.kind]??=deckMaterial(z.kind==='ramp',clock)
          const item=section(track,z,materials)
          group.add(item.group);sections.push(item)
        }
      }
      const layout=cuts.map(c=>c.s+'-'+c.keep).join(',')
      if(layout!==lastLayout){
        for(const g of gates){
          group.remove(g)
          g.traverse(o=>{
            if(!o.isMesh)return
            o.geometry.dispose()
            if(o.material.map){o.material.map.dispose();o.material.dispose()}
          })
        }
        gates=cuts.map((c,i)=>gate(track,c,i,materials,zones))
        for(const g of gates)group.add(g)
        lastLayout=layout
      }
      lastRace=race
    }
    for(const item of sections){
      const ahead=mod(item.s-s+track.length*.5,track.length)-track.length*.5
      item.group.visible=zones.length>0&&ahead> -128&&ahead<(eco?240:390)
      const marker=item.marker
      marker.visible=ahead>14&&ahead<170
      if(marker.visible){
        marker.position.y=item.level+.1*Math.sin(race.time*4)
        marker.material.opacity=.95*clamp((ahead-14)/13)*clamp((170-ahead)/36)
      }
    }
    for(let i=0;i<gates.length;i++){
      const d=cuts[i].s-s
      gates[i].visible=i===race.gateIndex&&d<430&&d> -24
    }
  }
}
