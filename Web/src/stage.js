import * as T from 'three'
import {Reflector} from 'three/addons/objects/Reflector.js'
import {garageCars} from './finishes.js'
import {vehicle} from './vehicles.js'

// Keep the original mountain panorama in the background. The same scene is
// captured at the car's position for specular reflections covering the body.
export function sky(image,studio){
  const mesh=new T.Mesh(new T.SphereGeometry(720,60,36),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{sky:{value:image},studio:{value:studio?1:0}},
    vertexShader:`
      varying vec3 dir;
      void main(){
        dir=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position.z=gl_Position.w;
      }`,
    fragmentShader:`
      uniform sampler2D sky;
      uniform float studio;
      varying vec3 dir;
      void main(){
        vec3 ray=normalize(dir);
        float angle=atan(ray.x,-ray.z);
        float u=fract(.699+angle*.15915494);
        float v=.5+asin(ray.y)/3.141593;
        v=mix(v,.526+(v-.5)*.86,studio);
        if(studio<.5){u=.776+.207*sin((angle-.35)*1.56);v=.493+(v-.5)*1.01;}
        vec3 col=texture2D(sky,vec2(u,v)).rgb;
        float haze=exp(-max(ray.y+.006,.0)*4.);
        vec3 sun=normalize(mix(vec3(.6,.37,-1.),vec3(.173,.104,-1.),studio));
        float a=1.-clamp(dot(sun,ray),0.,1.);
        vec3 gold=vec3(1.,.545,.235);
        col=mix(col*vec3(.79,.98,1.20),vec3(.62,.69,.78),.25*haze*(1.-studio));
        col+=gold*exp(-a*9.)*.21+gold*exp(-a*68.)*.26+gold*exp(-a*360.)*.32;
        col+=vec3(2.,1.6,.96)*exp(-a*5400.)+vec3(3.)*(1.-smoothstep(.00002,.000063,a));
        col=mix(col,vec3(.60,.71,.81),(.52*haze+.11)*(1.-studio));
        col*=mix(1.24,1.12,studio);
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  mesh.frustumCulled=false;mesh.renderOrder=900
  return mesh
}
export function cubeLighting(scene,renderer,origin,size=256){
  const rt=new T.WebGLCubeRenderTarget(size,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
  let cube=new T.CubeCamera(.08,900,rt)
  cube.position.copy(origin)
  cube.update(renderer,scene)
  scene.environment=rt.texture
  return rt
}
const floorShader={
  uniforms:{...Reflector.ReflectorShader.uniforms,campusMode:{value:0},glaze:{value:0},photo:{value:null},screenRes:{value:new T.Vector2()},albedo:{value:null},normals:{value:null},rough:{value:null}},
  vertexShader:`
    uniform mat4 textureMatrix;
    varying vec4 screen;
    varying vec2 p;
    void main(){
      p=position.xy;
      screen=textureMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
  fragmentShader:`
    uniform sampler2D tDiffuse,albedo,normals,rough,photo;
    uniform float campusMode,glaze;
    uniform vec2 screenRes;
    varying vec4 screen;
    varying vec2 p;
    void main(){
      vec2 uv=p*.21;
      vec2 bump=texture2D(normals,uv).xy-.5;
      float patchiness=texture2D(rough,uv*.36).r;
      float grit=texture2D(rough,uv).r;
      vec3 base=texture2D(albedo,uv).rgb;
      float wet=smoothstep(.30,.7,patchiness*.63+grit*.37);
      vec2 loc=screen.xy/screen.w;
      loc+=bump*vec2(.036,.097)*(.21+wet);
      vec3 refl=texture2D(tDiffuse,loc).rgb*.36;
      vec2 offs=vec2(.0014,.004)*(.65+grit);
      refl+=(texture2D(tDiffuse,loc+offs).rgb+texture2D(tDiffuse,loc-offs).rgb+
             texture2D(tDiffuse,loc+offs*vec2(-1.,2.)).rgb+texture2D(tDiffuse,loc-offs*vec2(-1.,2.)).rgb)*.16;
      float stripe=1.-smoothstep(.038,.044,abs(abs(p.x*.68+p.y*.733)-3.3));
      vec3 paint=mix(base*vec3(.35,.48,.64),vec3(.87,.81,.50),stripe*grit);
      vec3 col=paint*(.6+grit)+refl*mix(.5,.085,wet)*(.83+bump.x);
      if(campusMode>.5){
        vec2 st=gl_FragCoord.xy/screenRes;
        vec2 guv=vec2((st.x-.643)*min(1.,screenRes.x/screenRes.y*1.2)+.643,st.y);
        if(screenRes.x<screenRes.y*1.05)guv=vec2((st.x-.5)*.57+.643,min(.999,st.y+.114));
        vec3 back=texture2D(photo,guv).rgb;
        float floorMask=1.-smoothstep(.51,.613,st.y);
        float luma=dot(refl,vec3(.2126,.7152,.0722));
        float roughPatch=clamp(.52+5.5*(patchiness-.83)+3.7*(grit-.83)+bump.x*2.9,0.,1.);
        vec3 tarmac=back*vec3(.68,.77,.95)+base*vec3(.56,.63,.78);
        vec3 glossy=vec3(.88,.94,1.)*refl*(.18+glaze*(.40-.32*roughPatch));
        // Dark undercarriage, alternating smooth and exposed gravel.
        col=mix(back,tarmac*(.86-.14*glaze)+glossy,floorMask);
        col+=smoothstep(.81,1.,luma)*.028*vec3(1.,.88,.67);
      }
      gl_FragColor=vec4(col,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
}
export class Stage {
  constructor(renderer,assets,index){
    this.renderer=renderer
    let scene=this.scene=new T.Scene(),cam=this.cam=new T.PerspectiveCamera(31,1,.05,900)
    let img=assets.images
    scene.add(sky(img.lake,true))
    const block=(x,y,z,w,h,d,color,glow=0,rough=.55)=>{
      const mat=new T.MeshStandardMaterial({color,roughness:rough,metalness:.37,emissive:color,emissiveIntensity:glow})
      let mesh=new T.Mesh(new T.BoxGeometry(w,h,d),mat)
      mesh.position.set(x,y,z);scene.add(mesh);return mesh
    }
    // Mountain overlook with a cantilevered pit canopy and inset light bars.
    block(-9,4.58,1,24,.42,23,0x111921)
    block(-9,4.19,1,23.83,.39,22.6,0x1a2530)
    for(let j=0;j<8;j++){
      let x=-12+j*2
      block(x,3.955,1,.23,.09,22,0x171d22)
      block(x,3.9,1,.122,.025,21.99,0xe1f2ff,7)
    }
    for(const x of [-14,-9,-4.3]){
      block(x,2,-7.3,.81,4.4,1.22,0x25272a)
      block(x+.375,2,-6.68,.045,3.9,.02,0xffe5bc,3)
      block(x,1.98,-7.95,1.06,4.3,.2,0x111519)
    }
    block(-16.6,2.1,0,.3,4.4,20,0x141a1e)
    block(0,.17,-13,64,.55,.36,0x343c44)
    for(let i=-16;i<=16;i++){
      block(i*2,.65,-13,.064,.74,.08,0x1e2a36)
      if(i%3===0)block(i*2,.89,-12.94,.039,.13,.012,0xffbe6a,3)
    }
    for(let y of [.61,.82,1.02])block(0,y,-13,64,.044,.046,0x424b59)
    let direct=new T.DirectionalLight(0xffdbc0,2.8);direct.position.set(6,4,-6)
    let fill=new T.DirectionalLight(0xbfd6ff,1.55);fill.position.set(-6,4,5)
    let hemi=new T.HemisphereLight(0xeff5ff,0x8a776c,1.15)
    this.studioLights={direct,fill,hemi}
    scene.add(direct,fill,hemi)
    const studioCards=[
      block(1,2.15,7,8,1.7,.01,0xc5d2dd,1.15),
      block(-6,1.3,1,.1,.7,7,0x9ec3e9,1.45),
      block(5,1.9,1,.1,.6,7,0xffd6ae,2.1),
      block(0,-.08,0,48,.1,48,0x191e24)
    ]
    this.capture=cubeLighting(scene,renderer,new T.Vector3(0,.78,0),512)
    for(let o of studioCards)scene.remove(o)
    scene.environmentIntensity=1.04
    this.bay=scene.children.filter(child=>!child.isLight)
    this.previewsOfTracks=[img.preview0,img.preview1,img.preview2,img.preview3,img.preview4,img.preview5,img.preview6]
    this.gates=[img.gateDay,img.gate,img.gateAfter||img.gateDay]
    const backdrop=this.backdrop=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
      uniforms:{photo:{value:img.gate},aspect:{value:1}},
      vertexShader:'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,1.,1.);}',
      fragmentShader:`
        uniform sampler2D photo;uniform float aspect;varying vec2 st;
        void main(){
          vec2 at=vec2((st.x-.643)*min(1.,aspect*1.2)+.643,st.y);
          if(aspect<1.05)at=vec2((st.x-.5)*.57+.643,min(.999,st.y+.114));
          vec3 base=texture2D(photo,at).rgb;
          gl_FragColor=vec4(base,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      depthWrite:false
    }))
    backdrop.frustumCulled=false;backdrop.renderOrder=990
    scene.add(backdrop)
    this.floor=new Reflector(new T.PlaneGeometry(180,180),{textureWidth:1152,textureHeight:648,shader:floorShader,multisample:0})
    let u=this.floor.material.uniforms
    u.albedo.value=img.Tarmac;u.normals.value=img.TarmacN;u.rough.value=img.TarmacR
    this.floor.rotation.x=-Math.PI/2
    scene.add(this.floor)
    this.cars=garageCars.map((_,i)=>vehicle(assets,i))
    this.cars.forEach(c=>scene.add(c.root))
    this.offset=0;this.angle=0;this.time=0;this.index=index;this.select(index,true)
    this.previews=[]
    const booth=new T.Scene()
    booth.environment=scene.environment;booth.environmentIntensity=1.25
    booth.add(direct.clone(),fill.clone(),hemi.clone())
    const lens=new T.PerspectiveCamera(24,2.55,.05,45)
    lens.position.set(0,1.55,5.64);lens.lookAt(0,.55,0)
    let oldSize=renderer.getSize(new T.Vector2())
    renderer.setSize(408,160,false)
    for(let car of this.cars){
      let model=car.root.clone()
      model.visible=true;model.rotation.y=2.07
      booth.add(model);renderer.render(booth,lens)
      this.previews.push(renderer.domElement.toDataURL())
      booth.remove(model)
    }
    renderer.setSize(oldSize.x,oldSize.y,false)
  }
  circuit(campus,weather=0,destination){
    const photo=destination&&this.previewsOfTracks[{giza:2,london:3,kamakura:4,neon:5,orbit:6}[destination.id]]
    if(photo){campus=true;weather=destination.id==='london'?2:0}
    this.bay.forEach(m=>m.visible=!campus)
    this.backdrop.visible=campus
    this.floor.material.uniforms.glaze.value=campus&&weather!==0?1:.18
    const {direct,fill,hemi}=this.studioLights
    const sciFi=destination?.customSky
    if(sciFi)weather=destination.id==='neon'?1:0
    direct.color.set(sciFi?destination.sun:!campus?0xffdbc0:weather===1?0xffc694:weather===2?0xffb370:0xffe5bf)
    direct.intensity=sciFi?destination.energy:campus&&weather===2?4.1:2.8
    fill.color.setHex(sciFi?(weather?0xf543bc:0x79a1ff):0xbfd6ff)
    hemi.color.setHex(sciFi?destination.sky:0xeff5ff)
    this.scene.environmentIntensity=sciFi?(weather?.61:.88):1.04
    fill.intensity=campus&&weather===1?1.16:1.55
    hemi.intensity=campus&&weather===1?.93:1.15
    this.floor.material.uniforms.campusMode.value=+campus
    this.backdrop.material.uniforms.photo.value=this.floor.material.uniforms.photo.value=photo||this.gates[weather]
  }
  select(index,initial=false){
    this.cars.forEach((car,i)=>car.root.visible=index===i)
    if(!initial){this.offset=(index-this.index===1||this.index-index===this.cars.length-1?1:-1)*.32}
    this.angle=0;this.index=index
  }
  render(dt,w,h){
    const cam=this.cam
    this.backdrop.material.uniforms.aspect.value=w/h
    this.renderer.getDrawingBufferSize(this.floor.material.uniforms.screenRes.value)
    const slim=w/h<1.05
    let ratio=w/h
    let width=slim?.88:Math.min(.645,1.29/ratio)
    let distance=8.6
    cam.fov=2*Math.atan(4.98/(2*distance*width*ratio))*180/Math.PI
    cam.aspect=ratio
    cam.setViewOffset(w,h,w*(slim?0:-.144),h*(slim?-.014:.038),w,h)
    cam.position.set(0,1.32,distance)
    cam.lookAt(0,.64,0)
    cam.updateProjectionMatrix()
    this.time+=dt;this.offset*=Math.exp(-7*dt)
    let car=this.cars[this.index]
    car.root.rotation.y=2.365+Math.sin(this.time*.36)*.044+this.offset+this.angle
    car.root.position.x=.13+this.offset
    this.renderer.render(this.scene,cam)
  }
}
