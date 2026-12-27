import * as T from 'three'
import {random} from './assets.js'

export function landscape(scene,track,assets){
  const tx=assets.images,random01=random()
  const grass=new T.MeshLambertMaterial({map:tx.Meadow,color:0x92ad76})
  grass.onBeforeCompile=s=>{
    s.uniforms.cliff={value:tx.Cliff}
    s.uniforms.lakeSky={value:tx.lake}
    s.vertexShader='varying vec3 hill; varying vec3 mountainPos;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n hill=normal; mountainPos=position;')
    s.fragmentShader='uniform sampler2D cliff,lakeSky; varying vec3 hill; varying vec3 mountainPos;\n'+s.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float rocks=1.-smoothstep(.65,.97,hill.y);
      
      vec3 blend=pow(abs(normalize(hill)),vec3(4.));
      blend/=max(.01,blend.x+blend.y+blend.z);
      vec3 stone=blend.x*texture2D(cliff,mountainPos.zy*.083).rgb+
                 blend.y*texture2D(cliff,mountainPos.xz*.083).rgb+
                 blend.z*texture2D(cliff,mountainPos.xy*.083).rgb;
      vec3 strata=texture2D(cliff,vMapUv*.146).rgb;
      diffuseColor.rgb=mix(diffuseColor.rgb*(.56+strata.r*4.),stone*vec3(.73,.79,.89),rocks)*(.76+strata.g*1.35);
    `).replace('#include <fog_fragment>',`
      #include <fog_fragment>
      vec3 ray=normalize(mountainPos-cameraPosition);
      float fade=smoothstep(170.,475.,length(mountainPos-cameraPosition));
      float a=atan(ray.x,-ray.z);
      float u=.776+.207*sin((a-.35)*1.56);
      float v=.493+asin(ray.y)/3.14159*1.01;
      float haze=exp(-max(ray.y+.006,.0)*4.);
      vec3 bg=mix(texture2D(lakeSky,vec2(u,v)).rgb*vec3(.79,.98,1.2),vec3(.62,.69,.78),haze*.25);
      bg=1.24*mix(bg,vec3(.6,.71,.81),.52*haze+.11);
      #ifdef TONE_MAPPING
        bg=toneMapping(bg);
      #endif
      bg=linearToOutputTexel(vec4(bg,1.)).rgb;
      gl_FragColor.rgb=mix(gl_FragColor.rgb,bg,fade*.93);
    `)
  }
  const index=[]
  let span=54,L=span+1
  for(let j=0;j<span;j++)for(let i=0;i<span;i++){
    let a=i+j*L
    index.push(a,a+1,a+L,a+L,a+1,a+L+1)
  }
  const tiles=[]
  for(let j=0;j<870;j+=span)for(let i=0;i<900;i+=span){
    let geo=new T.BufferGeometry(),pts=new Float32Array(L*L*3),uv=new Float32Array(L*L*2)
    for(let dz=0;dz<=span;dz++)for(let dx=0;dx<=span;dx++){
      let k=dx+dz*L,x=-670+3*(dx+i),z=940-3*(dz+j)
      pts[k*3]=x;pts[k*3+1]=track.ground(x,z);pts[k*3+2]=z
      uv[k*2]=x/8;uv[k*2+1]=-z/8
    }
    geo.setAttribute('position',new T.BufferAttribute(pts,3));geo.setAttribute('uv',new T.BufferAttribute(uv,2));geo.setIndex(index);geo.computeVertexNormals()
    let mesh=new T.Mesh(geo,grass);mesh.receiveShadow=true;scene.add(mesh)
    tiles.push([mesh,-670+3*(i+span*.5),940-3*(j+span*.5),770])
  }
  const water=new T.MeshStandardMaterial({color:0x225469,roughness:.21,metalness:.64,normalMap:tx.TarmacN,normalScale:new T.Vector2(.23,.08)})
  let plane=new T.PlaneGeometry(1250,900)
  const uv=plane.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*57,uv.getY(i)*148)
  let lake=new T.Mesh(plane,water);lake.rotation.x=-Math.PI/2;lake.position.set(464,6,-188);scene.add(lake)
  const batches=new Map(),tm=new T.Object3D()
  function add(kind,x,y,z,size,rot){
    if(y<5.5)return
    let key=kind+':'+Math.floor(x/64)+'_'+Math.floor(z/64)
    if(!batches.has(key))batches.set(key,{kind,list:[],x:Math.floor(x/64)*64+32,z:Math.floor(z/64)*64+32})
    tm.position.set(x,y,z)
    tm.rotation.set(0,rot*0.017453,0)
    tm.scale.set(size,size*(.93+.18*random01()),size)
    tm.updateMatrix()
    batches.get(key).list.push([tm.matrix.clone(),.68+random01()*.44])
  }
  for(let [type,x,y,z,s,a] of assets.route.trees){
    if(x>373&&x<658&&z< -461&&z> -537)continue
    add(type,x,y,z,s,a)
  }
  // Tree line at the lakeside grandstand, and clumps of boulders on the pass.
  for(let i=0;i<track.count;i++){
    let s=track.step*i
    for(let side of [-1,1]){
      if(s>714&&s<1000)continue
      if(random01()<.77){
        const p=track.pos(s,side*(7.6+random01()*2.2))
        add('Grass',p.x,track.ground(p.x,p.z),p.z,1.0+random01()*1.3,random01()*360)
      }
      if(i%3||s>3590&&s<3850)continue
      let dist=11.5+random01()*11
      if((s<195||s>5740)&&side===-1)dist+=20
      let p=track.pos(s,dist*side),y=track.ground(p.x,p.z)
      if(random01()<(s<240?.88:.37))add(random01()<.82?'Pine':'Oak',p.x,y-.18,p.z,.86+random01()*.67,random01()*360)
      if(y>35&&random01()<.5&&y>p.y+.5)add('Rock',p.x,y-.4,p.z,2+random01()*4,random01()*360)
    }
  }
  const materials={}
  for(let name of ['Bark','PineLeaf','OakLeaf','GrassBlade','RockStone']){
    let cut=/Leaf|Blade/.test(name),map=tx[name];map.flipY=false;map.needsUpdate=true
    materials[name]=new T.MeshLambertMaterial({map,side:cut?T.DoubleSide:T.FrontSide,alphaTest:cut?.38:0,color:cut?(name==='PineLeaf'?0xbfc7b3:0xcbd69a):0xc7cacf,emissive:cut?0x15211c:0x000000})
  }
  const template={}
  for(let n of assets.models.forest.children){
    let set=template[n.name]=[]
    n.traverse(child=>{
      if(child.isMesh)set.push({geo:child.geometry,mat:materials[child.material.name.split('.')[0]]})
    })
  }
  const color=new T.Color()
  for(let {kind,list,x,z} of batches.values()){
    const group=new T.Group()
    for(let {geo,mat} of template[kind]){
      const item=new T.InstancedMesh(geo,mat,list.length)
      item.castShadow=kind!=='Grass';item.receiveShadow=kind!=='Grass'
      list.forEach(([matrix,tint],i)=>{
        item.setMatrixAt(i,matrix)
        item.setColorAt(i,color.setRGB(tint,tint,tint))
      })
      group.add(item)
    }
    scene.add(group)
    tiles.push([group,x,z,kind==='Grass'?119:kind==='Rock'?240:320])
  }
  return (p,eco)=>{
    const factor=eco?.76:1
    for(let i=0;i<tiles.length;i++){
      let a=tiles[i]
      a[0].visible=(p.x-a[1])**2+(p.z-a[2])**2<(a[3]*factor)**2
    }
  }
}
