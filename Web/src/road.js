import * as T from 'three'
import {canvasTexture} from './assets.js'

export function board(ink,bg,word,width=1024,height=128){
  const tex=canvasTexture(width,height,(c,w,h)=>{
    c.fillStyle=bg;c.fillRect(0,0,w,h)
    c.fillStyle=ink
    c.font='italic 900 '+h*.77+'px barlow, sans-serif'
    c.textAlign='center';c.textBaseline='middle'
    if(word==='flag'){
      c.save();c.translate(w*.5,h*.5);c.rotate(-Math.PI/2)
      c.font='italic 900 '+w*.75+'px barlow,sans-serif'
      c.fillText('MISTLINE',0,0,h*.88);c.restore()
    }else if(word==='turn'){
      c.beginPath();c.moveTo(.11*w,.1*h);c.lineTo(.56*w,.1*h);c.lineTo(.94*w,.5*h)
      c.lineTo(.56*w,.9*h);c.lineTo(.11*w,.9*h);c.lineTo(.49*w,.5*h);c.fill()
    }else if(word==='grid'){
      for(let i=0;i<24;i++)for(let j=0;j<3;j++)if((i+j)%2)c.fillRect(i*w/24,j*h/3,w/24+1,h/3+1)
    }else{
      c.fillText(word,w*.5,h*.48,w*.78)
      c.setTransform(1,0,-.4,1,h*.4,0)
      for(let x of [0,w-.9*h])for(let i=0;i<3;i++)c.fillRect(x+i*h*.21,0,h*.125,h)
    }
  })
  return new T.MeshStandardMaterial({map:tex,side:T.DoubleSide,roughness:.52})
}

export class Batch{
  constructor(group){this.group=group;this.maps=new Map()}
  quad(mat,a,b,c,d,u0=0,v0=0,u1=1,v1=1,tint=0xffffff){
    if(!this.maps.has(mat))this.maps.set(mat,{pos:[],uv:[],colors:[],index:[]})
    let {pos,uv,colors,index}=this.maps.get(mat),i=pos.length/3
    const color=new T.Color(tint)
    for(let p of [a,b,c,d]){
      pos.push(p.x,p.y,p.z)
      colors.push(color.r,color.g,color.b)
    }
    uv.push(u0,v0,u1,v0,u0,v1,u1,v1)
    index.push(i,i+1,i+2,i+2,i+1,i+3)
  }
  finish(){
    for(let [mat,b] of this.maps){
      let geo=new T.BufferGeometry()
      geo.setAttribute('position',new T.Float32BufferAttribute(b.pos,3))
      geo.setAttribute('uv',new T.Float32BufferAttribute(b.uv,2))
      geo.setAttribute('color',new T.Float32BufferAttribute(b.colors,3))
      geo.setIndex(b.index);geo.computeVertexNormals();geo.computeBoundingSphere()
      let mesh=new T.Mesh(geo,mat);mesh.receiveShadow=true;mesh.castShadow=!mat.userData.noShadow
      this.group.add(mesh)
    }
  }
}

export function road(scene,track,assets){
  const img=assets.images
  let roadMat=new T.MeshStandardMaterial({map:img.Tarmac,normalMap:img.TarmacN,normalScale:new T.Vector2(.54,.54),roughnessMap:img.TarmacR,color:0xd8e0f6,roughness:.88,metalness:.16})
  roadMat.userData.noShadow=true
  roadMat.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 coord=vMapUv*5.75;
      float dust=texture2D(map,vMapUv*.22).r;
      float groove=pow(abs(cos(coord.x*1.77+sin(coord.y*.115)*.16)),5.);
      float worn=1.-.16*groove-.25*smoothstep(4.9,5.94,abs(coord.x));
      diffuseColor.rgb*=worn*(.77+2.6*dust);
    `)
  }
  const lineMat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  const metal=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.48,metalness:.56})
  const concrete=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  const light=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
  light.userData.noShadow=true
  lineMat.userData.noShadow=true
  const shoulder=new T.MeshLambertMaterial({map:img.Gravel,color:0x968d81})
  const logo=board('#fbfcff','#14191e','MISTLINE'),yellow=board('#111518','#ceff2c','MISTLINE')
  const turn=board('#d7ff31','#10151a','turn',256,256)
  const flag=[board('#10151a','#d5ff32','flag',128,640),board('#fff','#10151a','flag',128,640)]
  const grid=board('#fbfcf9','#17191b','grid')
  grid.userData.noShadow=true
  const black=0x23262c,ivory=0xeae9dc,lime=0xcfff27,red=0xe1301e
  const step=track.step,chunks=[]
  const point=(s,x,h)=>track.pos(s,x,h)
  for(let start=0;start<track.count;start+=54){
    const g=new T.Group(),batch=new Batch(g)
    const panel=(m,s,x,w,y,h,tint=0xffffff,mirror=false,angle=0)=>{
      const a=point(s,x,y),b=angle-track.yaw(s),dx=Math.cos(b)*w*.5,dz=-Math.sin(b)*w*.5
      let v=(i,j)=>new T.Vector3(a.x+dx*i,a.y+j*h,a.z+dz*i)
      batch.quad(m,v(-1,0),v(1,0),v(-1,1),v(1,1),mirror?1:0,0,mirror?0:1,1,tint)
    }
    function band(m,s0,s1,x0,x1,y0,y1,tint=0xffffff,u=0,v=0,right=1,top=1){
      batch.quad(m,point(s0,x0,y0),point(s0,x1,y1),point(s1,x0,y0),point(s1,x1,y1),u,v,right,top,tint)
    }
    function span(a,b,thick,tint){
      const z=b.clone().sub(a).normalize()
      const x=z.clone().cross(new T.Vector3(0,1,0)).normalize().multiplyScalar(thick*.5)
      const y=z.clone().cross(x)
      const v=(p,u,t)=>p.clone().addScaledVector(x,u).addScaledVector(y,t)
      const corners=[[-1,-1],[1,-1],[1,1],[-1,1]]
      for(let i=0;i<4;i++){
        const c=corners[i],d=corners[(i+1)%4]
        batch.quad(metal,v(a,...c),v(a,...d),v(b,...c),v(b,...d),0,0,1,1,tint)
      }
    }
    function box(s,x,y,w,h,d,tint,m=metal){
      let l=x-w*.5,r=x+w*.5,a=s-d*.5,b=s+d*.5,t=y+h
      band(m,a,b,l,r,t,t,tint)
      band(m,a,b,l,l,y,t,tint);band(m,a,b,r,r,t,y,tint)
      for(let u of [a,b])batch.quad(m,point(u,l,y),point(u,r,y),point(u,l,t),point(u,r,t),0,0,1,1,tint)
    }
    for(let i=start;i<Math.min(start+54,track.count);i++){
      let s=i*step,t=s+step,bend=track.curve(s)
      band(roadMat,s,t,-6,6,0,0,0xffffff,-6/5.75,s/5.75,6/5.75,t/5.75)
      if(i%6===0)band(lineMat,s,s+3.55,-.057,.057,.009,.009,0xe1decb)
      if(i===0){
        band(grid,0,1.5,-5.9,5.9,.018,.018)
        for(let j=0;j<8;j++){
          let mark=-4.0-j*4.2+2.55,x=j%2?2:-2
          band(lineMat,mark-.16,mark,x-1.45,x+1.45,.018,.018,ivory)
          for(let side of [-1,1])band(lineMat,mark-1.05,mark,x+side*1.38-.07,x+side*1.38+.07,.018,.018,ivory)
        }
      }
      const viaduct=i>=363&&i<=500
      const arcade=i>=1801&&i<=1924
      if(arcade){
        // Concrete avalanche gallery. The valley side is open between the piers.
        if(i%12<10)band(concrete,s,t,-7.5,7.5,6.38,6.38,0x475366)
        else{
          band(concrete,s,t,-7.5,-3.45,6.38,6.38,0x475366)
          band(concrete,s,t,3.45,7.5,6.38,6.38,0x475366)
        }
        band(concrete,s,t,-7.5,-7.5,-.55,6.38,0x858694)
        band(concrete,s,t,-7.31,-7.31,1.66,2.02,0x24313b)
        band(light,s,t,-7.295,-7.295,1.75,1.84,0xeea455)
        if((i-1801)%4===0){
          box(s,0,5.89,15.7,.55,.89,0x626c77,concrete)
          for(let side of [-1,1]){
            box(s,side*7.25,-.52,.92,6.6,1.15,0x92959a,concrete)
            span(point(s,side*7.12,3.22),point(s,side*5.1,6.12),.52,0x7a828a)
            box(s,side*4.3,5.856,2.22,.08,.24,0xfff6d7,light)
            box(s,side*6.72,1.13,.08,1.76,.201,0xffd26f,light)
          }
        }
      }
      if(viaduct){
        for(const side of [-1,1]){
          band(concrete,s,t,side*6.89,side*6.89,.05,1.13,0xbbb5aa)
          band(metal,s,t,side*6.83,side*7.24,1.13,1.13,0xd2d2ca)
          band(light,s,t,side*6.812,side*6.812,.87,.971,0xffd47a)
        }
        if(i===397||i===465){
          for(let side of [-1,1]){
            const foot=point(s,side*8,-2)
            const tip=point(s,side*3.5,31.5)
            span(foot,tip,1.56,0xe4e5dc)
            span(point(s,side*7.91,-2),point(s,side*3.4,31.5),1.1,0xa7afba)
            for(let direction of [-1,1])for(let cable=1;cable<=7;cable++){
              let top=point(s,side*(3.63+cable*.261),31-cable*1.81)
              span(top,point(s+direction*cable*9,side*7.18,.7),.084,0xfffbeb)
            }
          }
          for(let h of [28,12])span(point(s,-6+h*.059,h),point(s,6-h*.059,h),1.46,0xdee3e3)
        }
      }
      for(let side of [-1,1]){
        let x=side*5.53
        band(lineMat,s,t,x-.092,x+.092,.011,.011,ivory)
        band(shoulder,s,t,side*6.99-1.08,side*6.99+1.08,-.034,-.034,0xffffff,0,s/3,1,t/3)
        band(shoulder,s,t,side*8,side*9.6,-.034,-.52)
        if(Math.abs(bend)>.005||s<140||s>track.length-55){
          let paint=i%4<2?ivory:red
          band(lineMat,s,t,side*5.67,side*6.18,.003,.093,paint)
          band(lineMat,s,t,side*6.18,side*6.38,.093,.044,paint)
        }
        let pits=s<168||s>track.length-64,branded=(i%168<24)
        if(pits||branded){
          band(concrete,s,t,side*6.24,side*6.34,-.29,1.06,0x8d9092)
          band(concrete,s,t,side*6.34,side*6.82,1.06,1.06,0xddddce)
          band(lineMat,s,t,side*6.217,side*6.24,.067,.168,black)
          let ad=(Math.floor(i/8)%2===0)?logo:yellow
          let u0=i%4/4,u1=u0+.25
          batch.quad(ad,point(s,side*6.19,.194),point(t,side*6.19,.194),point(s,side*6.19,.994),point(t,side*6.19,.994),side===-1?u0:1-u0,0,side===-1?u1:1-u1,1)
        }else{
          for(let h of [.35,.63]){
            band(metal,s,t,side*6.29,side*6.22,h,h+.104,0xa4afb5)
            band(metal,s,t,side*6.22,side*6.29,h+.104,h+.25,0xdadbd6)
          }
          if(i%2===0)box(s,side*6.395,-.4,.157,1.29,.16,0x555f6a)
          if(i%8===0){
            box(s,side*6.46,.8,.125,.46,.132,ivory,concrete)
            panel(light,s-.08,side*6.46,.117,1.07,.102,side===1?0xff5620:0xffdd95)
          }
        }
        if(i%6===0&&bend*side<-.008){
          box(s,side*6.79,.17,.106,1.43,.12,0x4f5559)
          panel(turn,s-.15,side*6.79,1.07,1.16,1.07,0xffffff,side===1,side*-.25)
        }
        if((pits&&i%6===0)||(!arcade&&!viaduct&&!pits&&i%53===0)){
          let x=side*7.43
          box(s,x,-.48,.069,5.93,.069,0x252c33)
          panel(flag[Math.floor(i/6)%2],s-.05,x+side*.49,.98,1.35,4.05,0xffffff,false,side*-.31)
        }
        if(i%20===0&&(pits||s>4350&&s<4990)){
          box(s,side*7.1,-.5,.116,8.61,.116,0x5d6063)
          box(s,side*5.96,8.08,2.45,.104,.16,0x656669)
          box(s,side*4.61,8,.79,.17,.41,black)
          box(s,side*4.61,7.97,.72,.04,.404,0xfff6dc,light)
        }
      }
      // Pit lane and glass-fronted team suites along the start straight.
      if((s<148||s>track.length-42)&&i%5===0){
        box(s,-14.95,-.42,12.55,5,9.99,0xb2b2ae,concrete)
        box(s,-14.6,4.52,13.58,.4,10.01,0x262b32)
        box(s,-14.6,4.92,11.82,3.35,9.99,0x364550)
        for(let k=-2;k<=2;k++){
          box(s+k*1.997,-8.58,4.91,.18,3.4,.1,0x75787e)
          box(s+k*1.997,-8.576,.07,.135,3.64,1.85,0x333439)
        }
        box(s,-14.6,8.24,13.6,.26,10.01,0xedeadf)
        box(s,-8.46,3.72,.5,.77,9.93,i%15===0?lime:0x35363a)
        box(s,-8.31,.01,.8,3.72,.67,0xd0d2d2,concrete)
        box(s,-7.72,4.63,.02,.061,10.01,0xfffee9,light)
      }
      if(i===0||i===1095||i===1650||i===2262){
        for(let side of [-1,1]){
          box(s,side*6.94,-.5,.64,7.7,1.02,black)
          box(s-.54,side*6.94,.91,.35,5.79,.09,lime,light)
          box(s,side*6.94,6.88,1.1,.45,1.36,black)
        }
        box(s,0,5.44,14.52,1.75,1.17,black)
        panel(i===0?logo:yellow,s-.61,0,14.41,5.52,1.59)
        box(s-.6,0,5.42,14.46,.082,.1,lime,light)
        for(let k=-2;k<=2;k++)box(s,k*.643,4.91,.54,.52,.31,black)
      }
    }
    batch.finish();scene.add(g)
    chunks.push([g,track.pos((start+27)*step)])
  }
  return pos=>{
    for(let [group,anchor] of chunks)group.visible=anchor.distanceToSquared(pos)<460*460
  }
}
