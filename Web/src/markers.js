import * as T from 'three'
import {canvasTexture} from './assets.js'
import {mod} from './track.js'

// The campus keeps its original roads, bridge decks and paving. Only the
// marker ribbons and a short, removable mat across the lawn are added here.
export function courseMarkers(track,scene,assets){
  const group=new T.Group()
  scene.add(group)
  const B=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
  const lines={positions:[],colors:[],indices:[]}
  function q(a,b,c,d,tint){
    const base=lines.positions.length/3,col=new T.Color(tint)
    for(const p of [a,b,c,d]){lines.positions.push(p.x,p.y,p.z);lines.colors.push(col.r,col.g,col.b)}
    lines.indices.push(base,base+1,base+2,base+2,base+1,base+3)
  }
  const P=(s,x,h=.042)=>track.pos(s,x,h)
  const w=s=>track.halfWidth(s)-.08
  const stripe=(s,t,l,r,color,height=.042)=>q(P(s,l,height),P(s,r,height),P(t,l,height),P(t,r,height),color)
  const startMat=canvasTexture(512,128,(ctx,W,H)=>{
    ctx.fillStyle='#17202a';ctx.fillRect(0,0,W,H)
    ctx.fillStyle='#d5ff3b';ctx.font='italic 900 81px barlow';ctx.textAlign='center';ctx.fillText('YUNGU',256,92)
  })
  const turnMat=canvasTexture(192,170,ctx=>{
    ctx.fillStyle='#111820';ctx.fillRect(0,0,192,170)
    ctx.fillStyle='#dbff58';ctx.beginPath()
    for(let [x,y] of [[29,13],[100,13],[165,85],[100,157],[29,157],[93,85]])ctx.lineTo(x,y)
    ctx.fill()
  })
  const signs=[]
  const turn=new T.MeshBasicMaterial({map:turnMat})
  const tag=new T.MeshBasicMaterial({map:startMat})
  function panel(s,x,y,width,height,mat,dir){
    const mesh=new T.Mesh(new T.PlaneGeometry(width,height),mat)
    track.pos(s,x,y,mesh.position)
    mesh.rotation.y=-track.yaw(s-2)+dir*.18
    if(dir<0)mesh.rotation.z=Math.PI
    group.add(mesh)
    signs.push([s,mesh])
  }
  const lime=0xd2f343,white=0xf2f0e7,black=0x1c2630
  for(let i=0;i<track.count;i++){
    const s=i*track.step,t=s+track.step,k=track.curve(s)
    for(let side of [-1,1]){
      const a=w(s)*side,b=w(t)*side
      const edge=(u,x,h)=>{
        const p=P(u,x,h)
        p.y=Math.max(p.y,.109+h)
        return p
      }
      const band=(lo,hi,h,col)=>q(edge(s,a+lo*side,h),edge(s,a+hi*side,h),edge(t,b+lo*side,h),edge(t,b+hi*side,h),col)
      const bend=Math.abs(k)>.018, tip=k*side>0
      band(-.115,.085,.04,black)
      band(-.084,.055,.047,bend||s<23||s>track.length-40?lime:white)
      if(bend)band(.1,.41,.051,Math.floor(s/1.8)%2?black:tip?lime:white)
      if(i%34===0){
        const L=w(s)*side
        q(P(s,L-.082*side,.07),P(s,L+.09*side,.07),P(s,L-.082*side,.47),P(s,L+.09*side,.47),black)
        q(P(s-.013,L-.07*side,.35),P(s-.013,L+.074*side,.35),P(s-.013,L-.07*side,.46),P(s-.013,L+.074*side,.46),lime)
      }
      if(!tip&&Math.abs(k)>.018&&i%10===0)panel(s,side*(w(s)+.24),1.06,.83,.74,turn,-side)
      if(i===0||i===track.count-55){
        panel(s,side*(w(s)+.65),1.81,1.68,.42,tag,0)
        const dx=side*(w(s)+.68)
        q(P(s,dx-.035),P(s,dx+.035),P(s,dx-.035,1.61),P(s,dx+.035,1.61),black)
      }
    }
    if(Math.abs(track.curve(s+6))>.012&&i%12===0){
      for(let side of [-1,1]){
        const tip=P(s+.64,0,.054)
        const foot=P(s-.55,.47*side,.054),inset=P(s-.28,.47*side,.054)
        q(P(s+.32,0,.054),tip,foot,inset,lime)
      }
    }
  }
  for(let col=0;col<18;col++)for(let row=0;row<3;row++){
    let x=w(0)*(col/9-1)
    stripe(row*.34,row*.34+.34,x,x+w(0)/9,(row+col)%2?white:black,.057)
  }
  for(let i=0;i<8;i++){
    const c=i%2?1.6:-1.6,s=-4-i*4.2+2.54
    stripe(s-.095,s,c-1.15,c+1.15,white,.056)
    for(let side of [-1,1])stripe(s-.68,s,c+side*1.11-.044,c+side*1.11+.044,white,.056)
  }
  if(track.connection){
    const [from,to]=track.connection
    const top=[],uv=[],ids=[]
    for(let j=0;j<=Math.ceil(to-from);j++){
      const s=Math.min(to,from+j),width=w(s)+.075
      for(let side of [-1,1]){
        top.push(...P(s,width*side,.021).toArray());uv.push(side*1.05,s*.3)
      }
      let n=j*2
      if(j)ids.push(n-2,n-1,n,n,n-1,n+1)
      if(j%3===0)stripe(s,s+.035,-width,width,0x3e4853,.028)
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(top,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.setIndex(ids);geo.computeVertexNormals()
    const deck=new T.Mesh(geo,new T.MeshStandardMaterial({map:assets.images.Tarmac,roughness:.67,color:0xadbccd,side:T.DoubleSide}))
    deck.receiveShadow=true
    group.add(deck)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(lines.positions,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(lines.colors,3))
  geo.setIndex(lines.indices)
  group.add(new T.Mesh(geo,B))
  return s=>{
    for(let [d,m] of signs)m.visible=mod(d-s+20,track.length)<165
  }
}
