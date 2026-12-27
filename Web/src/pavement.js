import * as T from 'three'

// Fine aggregate, longitudinal wear and draining patches live in track metres.
// Nothing in this material changes friction or the collision surface.
export function asphalt(images,kit){
  const mat=new T.MeshStandardMaterial({
    map:images.Tarmac,normalMap:images.TarmacN,roughnessMap:images.TarmacR,
    normalScale:new T.Vector2(.55,.55),roughness:.86,metalness:.13,color:0xcbd4dd
  })
  mat.userData.noShadow=true
  mat.onBeforeCompile=s=>{
    const u=kit.shared
    s.uniforms.atlas=u.lightAtlas
    s.uniforms.night=u.sunset
    for(const key of ['wetness','sunVec','deckMatrix','deckMirror','deckActive','driver','heading','beams'])s.uniforms[key]=u[key]
    s.vertexShader='varying vec3 ground;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n ground=position;')
    s.fragmentShader=`
      uniform sampler2D atlas,deckMirror;
      float noiseCell(vec2 uv){
        vec3 cell=fract(uv.xyx*vec3(.1031,.1174,.1543));
        cell+=dot(cell,cell.yzx+33.33);
        return fract((cell.x+cell.y)*cell.z);
      }
      float asphaltNoise(vec2 p){
        vec2 k=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(noiseCell(k),noiseCell(k+vec2(1.,0.)),f.x),
                   mix(noiseCell(k+vec2(0.,1.)),noiseCell(k+1.),f.x),f.y);
      }
      uniform float wetness,night,deckActive,beams;
      uniform vec2 heading;
      uniform vec3 sunVec,driver;
      uniform mat4 deckMatrix;
      varying vec3 ground;
    `+s.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 metres=vMapUv*5.8;
      vec2 micro=texture2D(normalMap,vMapUv*1.33).rg-.5;
      float dust=texture2D(map,vMapUv*.22).r;
      float strip=abs(metres.x+sin(metres.y*.071)*.21);
      float groove=abs(strip-2.36)-.86;
      float rub=exp(-3.*groove*groove);
      float spots=texture2D(roughnessMap,metres*.049).g;
      float dirt=texture2D(roughnessMap,vMapUv*vec2(1.42,.29)).g;
      float pits=texture2D(roughnessMap,vMapUv).g;
      float breakup=clamp((spots-.83)*19.+(pits-.83)*8.,-.23,.23);
      vec2 roadCoord=metres*vec2(.34,.235);
      float patchy=.53*asphaltNoise(roadCoord)+.28*asphaltNoise(roadCoord*2.4)+.19*asphaltNoise(roadCoord*7.2);
      float shade=clamp(patchy+breakup*.55,0.,1.);
      float flecks=clamp((texture2D(map,vMapUv*.62).r-.014)*28.,-.36,.58);
      float damp=clamp(shade+.018*strip-.10*rub,0.,1.);
      float puddle=wetness*smoothstep(.40,.61,damp);
      float water=wetness*(.37+.20*damp)+puddle*.42;
      diffuseColor.rgb*=clamp((.83+1.91*dust)*(.89+.23*dirt-.23*rub-.15*smoothstep(5.2,7.1,strip)),.49,1.55);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.33,.43,.52),water);
      diffuseColor.rgb*=1.+flecks*.66;
      float seam=1.-smoothstep(.004,.017+fwidth(metres.x),abs(strip-3.6));
      diffuseColor.rgb*=1.-seam*.28;
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=mix(clamp(roughnessFactor,.42,.93),.13,water);
    `).replace('#include <opaque_fragment>',`
      vec2 uRoad=ground.xz/1240.+.5;
      vec4 lightField=texture2D(atlas,uRoad);
      float openSun=smoothstep(-.1,.65,ground.y+.45-lightField.r*127.5);
      float cover=clamp(lightField.a*.84+.8*(1.-lightField.g),0.,.72);
      outgoingLight*=mix(.57,1.,openSun)*(1.-cover*.65);
      outgoingLight+=night*lightField.b*vec3(.115,.061,.025);
      vec3 toCam=cameraPosition-ground;
      float viewDistance=length(toCam);
      vec3 dir=toCam/max(.01,viewDistance);
      float fresnel=pow(1.-clamp(dir.y,0.,1.),3.);
      if(wetness>.01){
        vec4 projection=deckMatrix*vec4(ground,1.);
        vec2 uv=projection.xy/max(.00001,projection.w)*.5+.5;
        vec2 delta=micro*vec2(.083,.155)*(1.08-.85*water);
        float edgeFade=smoothstep(.002,.047,min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y)));
        float zone=edgeFade*step(.005,projection.w)*(1.-smoothstep(65.,165.,viewDistance));
        // Keep reflected light streaks aligned with their source while a
        // coarse or rough surface breaks the image up at glancing angles.
        vec2 st=clamp(uv+delta,vec2(.002),vec2(.998));
        vec2 spread=vec2(.0018,.016)*(.15+1.-water);
        vec3 glossy=texture2D(deckMirror,st).rgb*.44;
        glossy+=.18*(texture2D(deckMirror,st-spread).rgb+texture2D(deckMirror,st+spread).rgb);
        glossy+=.10*(texture2D(deckMirror,st+spread*vec2(-2.,2.)).rgb+texture2D(deckMirror,st-spread*vec2(-2.,2.)).rgb);
        float mirrorWeight=water*(.13+.59*fresnel)*zone*deckActive;
        vec3 light=glossy*vec3(.89,.96,1.)*(1.+flecks*.45);
        outgoingLight=mix(outgoingLight,light,mirrorWeight);
        vec3 reflectEye=reflect(-dir,normalize(vec3(micro.x*.16,1.,micro.y*.07)));
        float glint=pow(max(.0,dot(reflectEye,sunVec)),80.);
        outgoingLight+=vec3(1.,.56,.18)*glint*openSun*water*(1.-night)*.68;
      }
      vec2 toSurface=ground.xz-driver.xz;
      float reach=dot(toSurface,heading);
      float across=dot(toSurface,vec2(-heading.y,heading.x));
      float lamps=exp(-pow(abs(abs(across)-.82)/max(.25,.11*reach+.25),2.));
      float cone=lamps*smoothstep(2.3,5.,reach)*(1.-smoothstep(8.,31.,reach));
      outgoingLight+=vec3(.083,.104,.132)*beams*cone*(.63+.83*pits);
      #include <opaque_fragment>
    `)
  }
  return mat
}
