import * as T from 'three'
import {makeCorridor} from './corridor.js'

// The three elevation views in the original Cycles atlas remain intact.
// Apply the same lighting to the shrubs derived from those shaders by
// loadFacades, whether loaded at startup or on switching to high quality.
function shadeCrown(mat,kit) {
  mat.uniforms.sunVec=kit.shared.sunVec
  mat.uniforms.wetness=kit.shared.wetness
  // Deferred understory shaders inherit both the species atlas and these
  // substitutions via the first tree shader.
  if(mat.vertexShader.includes('varying vec4 treeLight;'))return
  const extra='uniform vec3 sunVec; uniform float wetness; varying vec4 treeLight; varying vec2 breeze;\n'
  mat.vertexShader=extra+'uniform float time; uniform sampler2D lightAtlas;\n'+mat.vertexShader
    .replace('distanceToEye=distance(cameraPosition,middle);',`
      distanceToEye=distance(cameraPosition,middle);
      // Stable exposure probes and wind phase in world coordinates. A
      // building can put a whole tree into shade, independent of viewing side.
      vec3 key=sunVec;
      vec4 illumination=texture2D(lightAtlas,(middle.xz-middle.y*vec2(.922,.627))/1240.+.5);
      float sun=1.-smoothstep(middle.y+.37,middle.y+3.8,illumination.r*127.5);
      treeLight=vec4(dot(right,key),dot(eye,key),sun,float(centerHeight<.01));
      float phase=dot(origin.xz,vec2(.31,.21))+time*1.21;
      float sway=sin(phase)+.32*sin(phase*2.37+variation*6.28);
      float nearWind=1.-smoothstep(35.,135.,distanceToEye);
      breeze=nearWind*vec2(sway,sin(phase*1.83+2.5));
    `)
  mat.fragmentShader=extra+mat.fragmentShader
    .replace('vec2 st=(origin+clamp(xy,',`
        float flex=(1.-smoothstep(.18,.79,xy.y))+abs(xy.x-.5)*.55;
        vec2 flutter=vec2(.0036,.0018)*breeze*flex;
        vec2 st=(origin+clamp(xy+flutter,`)
    .replace('vec3 color=leaf.rgb*(.97+.27*variation)*vec3(.86,1.03,.94);',`
        // Smooth crown normals in billboard space give each side a
        // different key light. Compensate for mirrored tiles.
        float side=(xy.x-.5)*(variation>.47?-1.:1.);
        float shrub=treeLight.w;
        float height=clamp((.82-xy.y)*1.47,0.,1.);
        vec2 local=vec2(side*2.7,(mix(.375,.52,shrub)-xy.y)*2.45);
        float rim=clamp(dot(local,local),0.,1.);
        float key=treeLight.x*local.x+.69*local.y+treeLight.y*sqrt(1.-rim);
        float sun=treeLight.z*(1.-sunset);
        float back=clamp(-treeLight.y*1.36,0.,1.)*rim;
        float crown=mix(smoothstep(.27,.67,height),smoothstep(.06,.61,height),shrub);
        float luminance=dot(leaf.rgb,vec3(.22,.70,.08));
        float green=smoothstep(.005,.045,leaf.g-leaf.r);
        vec3 color=mix(leaf.rgb,vec3(luminance),green*.24);
        vec3 speciesTint=mix(vec3(.88,.92,1.025),vec3(1.21,.998,.81),variation);
        vec3 shade=vec3(.78,.88,1.07)*(.64+.22*crown);
        vec3 lit=vec3(1.23,1.04,.85)*(.20+.64*max(0.,key)+.19*back);
        color*=mix(vec3(1.),speciesTint,green)*(shade+sun*lit)*(1.-.094*wetness);
        color+=green*wetness*sun*pow(max(0.,key),8.)*vec3(.028,.034,.036);
        // Thin outer leaves transmit warm light even when the crown is
        // between the observer and the sun.
        color+=sun*back*green*vec3(.068,.079,.021)*(.45+luminance);
        color*=mix(.42,1.,1.-smoothstep(.69,.905,xy.y));
        color+=vec3(.004,.008,.009)*crown;
    `)
  mat.needsUpdate=true
}

function barkMaterial(kit,map) {
  // The mountain renderer uses a different V convention on its glTF meshes.
  const bark=map?.clone()
  if(bark) {
    bark.flipY=true
    bark.wrapS=bark.wrapT=T.RepeatWrapping
    bark.colorSpace=T.SRGBColorSpace
    bark.needsUpdate=true
  }
  return new T.ShaderMaterial({
    uniforms:{...kit.shared,barkMap:{value:bark}},
    vertexShader:`
      varying vec4 stem;
      varying vec3 worldPos;
      uniform vec3 sunVec;
      void main(){
        vec3 n=normalize(mat3(instanceMatrix)*normal);
        vec3 p=position;
        float base=1.-smoothstep(0.,.17,uv.y);
        p.xz*=1.+base*.52;
        worldPos=(instanceMatrix*vec4(p,1.)).xyz;
        float seed=fract(dot(instanceMatrix[3].xz,vec2(.348,.133)));
        float key=dot(n,sunVec);
        stem=vec4(uv.x+seed,(worldPos.y+seed)*.78,uv.y,key);
        gl_Position=projectionMatrix*viewMatrix*vec4(worldPos,1.);
      }
    `,
    fragmentShader:`
      varying vec4 stem;
      varying vec3 worldPos;
      uniform vec3 sunTint,mist;
      uniform float sunset,sightRange,wetness;
      uniform sampler2D barkMap;
      void main(){
        vec3 wood=${bark?'texture2D(barkMap,stem.xy).rgb':'vec3(.085,.064,.043)'};
        wood=mix(wood,vec3(.124,.091,.067),.38);
        vec3 bounce=vec3(.49,.57,.72);
        vec3 sun=vec3(1.16,.94,.71)*max(0.,stem.w)*(1.-sunset);
        vec3 rgb=wood*(bounce+sun)*sunTint*(.44+.56*smoothstep(0.,.16,stem.z))*(1.-.21*wetness);
        rgb=mix(rgb,mist,1.-exp(-pow(distance(cameraPosition,worldPos)/sightRange,1.64)));
        gl_FragColor=vec4(rgb,1.);
        #include <colorspace_fragment>
      }
    `
  })
}

// Round the tiny octahedra's normals instead of increasing their triangle
// budget. Their existing planting pattern and the inscription stay in place.
function bloom(mat){
  mat.vertexShader=mat.vertexShader.replace('vec3 n=normalize(mat3(instanceMatrix)*normal);',`
    vec3 n=normalize(position);
    float seed=fract(dot(instanceMatrix[3].xz,vec2(6.59,18.31)));
  `).replace('rgb=instanceColor*','rgb=instanceColor*(.81+.41*seed)*')
  mat.fragmentShader=mat.fragmentShader.replace('vec3 base=mix(rgb,',`
    vec3 head=rgb*vec3(1.05,.93,.99)*(.64+.79*snow);
    vec3 base=mix(head,`)
  mat.needsUpdate=true
}

// An instanced, soft contact footprint adds detail below the 30 cm atlas
// texel size. Only trees planted on the flat lawns need it. Roof gardens,
// slopes and shorelines already receive their own baked occlusion.
function treeContacts(root,kit,track) {
  const inside=track?.widths?makeCorridor(track):()=>false
  const clear=[],closed=[],m=new T.Matrix4()
  root.traverse(o=>{
    if(!o.isInstancedMesh||!o.material.uniforms?.species)return
    for(let i=0;i<o.count;i++){
      o.getMatrixAt(i,m)
      const e=m.elements,x=e[12],y=e[13],z=e[14]
      if(Math.abs(y+.01)>.015)continue
      const size=Math.min(1.9,1.5*Math.hypot(e[0],e[1],e[2]))
      const group=inside(x,z,1.3)?closed:clear
      group.push(new T.Matrix4().makeScale(size,1,size).setPosition(x,.013,z))
    }
  })
  if(!clear.length)return ()=>{}
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.FrontSide,
    uniforms:{sunVec:kit.shared.sunVec},
    vertexShader:`
      uniform vec3 sunVec;
      varying vec2 uvRoot;
      varying float fade;
      void main(){
        vec3 center=instanceMatrix[3].xyz;
        float d=distance(center,cameraPosition);
        fade=1.-smoothstep(29.,76.,d);
        uvRoot=position.xy;
        vec2 axis=normalize(sunVec.xz);
        vec2 p=axis*position.x+vec2(axis.y,-axis.x)*position.y;
        vec4 world=instanceMatrix*vec4(p.x,0.,p.y,1.);
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader:`
      varying vec2 uvRoot;
      varying float fade;
      void main(){
        float r2=dot(uvRoot,uvRoot);
        float contact=.52*exp(-r2*29.)+.21*exp(-r2*4.4);
        vec2 shadowOffset=(uvRoot+vec2(.22,.0))*vec2(1.,3.8);
        contact+=.16*exp(-dot(shadowOffset,shadowOffset)*6.);
        gl_FragColor=vec4(.012,.009,.006,contact*fade);
        #include <colorspace_fragment>
      }`
  })
  const spots=new T.InstancedMesh(new T.PlaneGeometry(2,2),material,clear.length+closed.length)
  spots.name='Canopy base contact'
  clear.concat(closed).forEach((matrix,i)=>spots.setMatrixAt(i,matrix))
  spots.computeBoundingSphere()
  root.add(spots)
  return (cam,hd,racing)=>{
    spots.count=racing?clear.length:clear.length+closed.length
    spots.visible=hd&&cam.position.y<76
  }
}

export function enhanceBotany(root,kit,track,images) {
  kit.shared.sunVec??={value:new T.Vector3(.922,1,.627).normalize()}
  kit.shared.wetness??={value:0}
  const bark=barkMaterial(kit,images?.Bark)
  function update(o){
    if(!o.isInstancedMesh)return
    if(o.name==='Trunks')o.material=bark
    else if(o.material?.uniforms?.forest)shadeCrown(o.material,kit)
    else if(o.name==='南门花坛')bloom(o.material)
  }
  root.traverse(update)
  const contacts=treeContacts(root,kit,track)
  let count=root.children.length
  return (camera,t,hd,racing)=>{
    contacts(camera,hd,racing)
    // Deferred high-detail geometry appends new understory groups.
    if(count!==root.children.length){
      for(let i=count;i<root.children.length;i++)update(root.children[i])
      count=root.children.length
    }
  }
}
