import * as T from 'three'
import {random} from './assets.js'

// The surroundings are approximate, as in the upstream campus. Replace the
// flat-colour distant blocks without modifying the surveyed campus footprint.
export function districtFinish(root,kit){
  const skyline=root.getObjectByName('周边城市 · 估算')
  if(!skyline)return
  const city=new T.ShaderMaterial({
    uniforms:{...kit.shared},
    vertexShader:`
      varying vec3 world,face,loc,dims;
      varying float seed;
      void main(){
        world=(instanceMatrix*vec4(position,1.)).xyz;
        face=normalize(mat3(instanceMatrix)*normal);
        dims=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
        loc=(position+.5)*dims;
        seed=fract(dot(instanceMatrix[3].xz,vec2(.3371,.1051)));
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:`
      varying vec3 world,face,loc,dims;
      varying float seed;
      uniform vec3 sunVec,mist,sunTint;
      uniform float sunset,wetness;
      float rand(vec2 q){return fract(sin(dot(q,vec2(12.9898,78.233)))*43758.54);}
      void main(){
        vec3 v=cameraPosition-world;
        float d=length(v);
        vec3 eye=v/max(.01,d);
        float bright=max(0.,dot(face,sunVec));
        vec3 facade=mix(vec3(.41,.374,.30),vec3(.38,.436,.49),seed);
        vec3 ambient=vec3(.38,.45,.58);
        vec3 direct=mix(vec3(1.,.87,.77),vec3(1.33,.84,.42),wetness);
        vec3 wall=facade*(ambient+direct*bright)*sunTint;
        if(abs(face.y)<.5){
          float side=step(abs(face.x),abs(face.z));
          float w=mix(dims.z,dims.x,side);
          float x=mix(loc.z,loc.x,side);
          float pitch=w/max(2.,floor(w/(2.68+seed*.64)));
          vec2 k=vec2(x/pitch,loc.y/3.26);
          vec2 room=floor(k);
          vec2 uv=fract(k);
          float l=rand(room+seed),flatType=step(.65,seed);
          vec2 halfSpan=mix(vec2(.34,.295),vec2(.452,.408),flatType);
          vec2 foot=min(.32*vec2(1.),fwidth(k));
          vec2 mask=1.-smoothstep(halfSpan-foot*.44,halfSpan+foot*.59,abs(uv-.5));
          float pane=mask.x*mask.y*smoothstep(.86,1.35,min(x,w-x))*smoothstep(.82,1.35,dims.y-loc.y);
          vec3 r=reflect(-eye,face);
          vec3 glass=mix(vec3(.018,.053,.077),vec3(.183,.253,.332),smoothstep(-.15,.64,r.y));
          float balcony=step(.39,fract(room.x/4.+seed))*(1.-flatType);
          float rim=1.-smoothstep(.015,.078+foot.y,abs(uv.y-.184));
          float panel=smoothstep(.41,.49,abs(uv.x-.5));
          wall*=.91+.09*rand(vec2(room.x,seed))-.24*panel+.14*rim*balcony;
          glass*=sunTint*(.70+.43*l);
          glass+=sunset*smoothstep(.66,.78,l)*vec3(1.04,.65,.291)*(.42+.58*rand(room-11.4));
          wall=mix(wall,glass,pane);
          wall*=.61+.39*smoothstep(.0,10.,loc.y);
          wall*=1.-.25*(1.-smoothstep(.09,.45,abs(dims.y-loc.y-1.25)));
        }
        float fog=1.-exp(-d*.00245);
        vec3 air=mix(mist,vec3(.426,.55,.667)*sunTint,.28);
        gl_FragColor=vec4(mix(wall,air,fog),1.);
        #include <colorspace_fragment>
      }`
  })
  skyline.material=city
  const land=root.getObjectByName('远景地形')
  if(land){
    const m=land.material
    m.uniforms.turf=kit.shared.turf
    m.fragmentShader='uniform sampler2D turf;\n'+m.fragmentShader.replace('float asphalt=texture2D(lights,uv).r;',`
      float grain=texture2D(turf,p.xz*.18).g;
      float moss=texture2D(turf,p.xz*.024).r;
      rgb*=clamp(.48+.89*grain+.74*moss,.61,1.22);
      float asphalt=texture2D(lights,uv).r;`)
  }
  const rng=random(327),matrix=new T.Matrix4(),crown=[],trunks=root.getObjectByName('Trunks')
  // Small utility penthouses break the skyline in the adjacent district.
  const roof=new T.InstancedMesh(new T.BoxGeometry(1,1,1),city,skyline.count)
  roof.count=0
  const rot=new T.Quaternion(),scale=new T.Vector3(),pos=new T.Vector3()
  for(let i=0;i<skyline.count;i++){
    skyline.getMatrixAt(i,matrix)
    matrix.decompose(pos,rot,scale)
    if(scale.y<16||Math.hypot(pos.x,pos.z)>1420)continue
    pos.y+=scale.y*.5+.93
    scale.set(scale.x*(.27+rng()*.36),2.15,scale.z*.48)
    roof.setMatrixAt(roof.count++,matrix.compose(pos,rot,scale))
  }
  roof.computeBoundingSphere();root.add(roof)
  root.traverse(o=>{
    if(o.isInstancedMesh&&o.material.uniforms?.species&&!crown.some(c=>c.material===o.material))crown.push(o)
  })
  if(!crown.length||!trunks)return
  // A narrow planting belt outside the model boundary prevents the distant
  // terrain texture from meeting the urban road with a hard, bare edge.
  for(let zone=0;zone<4;zone++){
    const mats=crown.filter(c=>/Camphor|Plane|Elm|Zelkova/.test(c.name))
    if(!mats.length)break
    const stems=[]
    for(let tree of mats){
      const count=22
      let batch=new T.InstancedMesh(tree.geometry,tree.material,count)
      const h=tree.material.uniforms.centerHeight.value*.68
      for(let i=0;i<count;i++){
        const x=566+rng()*29,z=-87+zone*151+rng()*151
        const size=.8+rng()*.74
        matrix.makeScale(size,size,size).setPosition(x,-.85,z)
        batch.setMatrixAt(i,matrix)
        stems.push(new T.Matrix4().makeScale(size,size*h,size).setPosition(x,-.85+size*h*.5,z))
      }
      batch.renderOrder=5
      batch.computeBoundingSphere();batch.boundingSphere.radius+=10
      root.add(batch)
    }
    let wood=new T.InstancedMesh(trunks.geometry,trunks.material,stems.length)
    stems.forEach((m,i)=>wood.setMatrixAt(i,m))
    root.add(wood)
  }
}
