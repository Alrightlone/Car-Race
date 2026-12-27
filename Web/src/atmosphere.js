// Linear-light atmosphere shared by glazing, vegetation, sky and water.
// Use the original HDR-derived campus panorama as the cloud layer.
export function lightCampus(kit){
  const uniforms=kit.shared
  const declarations='uniform float wetness; uniform vec3 sunVec;\n'
  const colour=`
    // Reconstruct a soft solar aureole and a brighter core than a display
    // texture can carry. The overcast layer takes on warm light near the sun.
    float facing=clamp(dot(sunVec,d),0.,1.);
    float cosine=1.-facing;
    float height=clamp(d.y,0.,1.);
    float gold=wetness*(1.-sunset);
    float air=exp(-height*4.);
    vec3 clearSky=color*vec3(.75,.99,1.24)*1.45;
    vec3 lateSky=mix(clearSky*vec3(.66,.76,.94),vec3(1.12,.54,.19),air*.51);
    float cloudWhite=smoothstep(.28,.85,color.r);
    lateSky+=cloudWhite*(.19+.56*air)*vec3(1.14,.72,.34);
    vec3 sky=mix(clearSky,lateSky,gold);
    sky+=mix(vec3(1.,.92,.76),vec3(1.,.57,.26),gold)*
      (.22*exp(-cosine*7.)+(.38+gold)*exp(-cosine*37.)
       +2.7*exp(-cosine*270.)+18.*exp(-cosine*5800.));
    float horizon=1.-smoothstep(-.037,.082,d.y);
    sky=mix(sky,mist,horizon*.67);
    vec3 blue=color*vec3(.58,.78,1.1)+vec3(.014,.025,.064)*air;
    return mix(sky,mix(blue,mist,horizon*.6),sunset);
  `
  function patch(shader){
    if(!shader.fragmentShader.includes('vec3 clouds('))return
    shader.fragmentShader=declarations+shader.fragmentShader
      .replace(/float horizon=1\.-smoothstep\(-\.051,\.115,d\.y\);\s*return mix\(color,mist,horizon\*\.82\);/,colour)
      .replace('vec3 sun=normalize(vec3(.922,1.,.627));','vec3 sun=sunVec;')
      .replace('vec3 diffuseLight=mix(ambient+direct*sunlight,',`
        float after=wetness*(1.-sunset);
        ambient*=mix(vec3(.76,.84,.93),vec3(.75,.81,.97),after);
        direct*=mix(vec3(1.31,1.23,1.10),vec3(2.18,1.48,.91),after);
        vec3 diffuseLight=mix(ambient+direct*sunlight,`)
      .replace('result=mix(result,mist,amount);',`
        if(lettering&&sunset<.5){
          vec3 bronze=vec3(.38,.135,.031)*(.54+.42*sunlight+.23*glancing);
          result=bronze+vec3(.55,.37,.12)*pow(max(dot(sun,r),0.),16.);
        }
        if(stoneName)result*=vec3(.91,1.,1.08);
        vec3 toSky=-eye;
        float alongSun=pow(max(.0,dot(sunVec,toSky)),5.)*(1.-sunset);
        float mistLayer=1.-exp(-max(0.,meters-12.)*.0008);
        vec3 aerial=mix(mist,vec3(1.18,.73,.37),alongSun*wetness*.8);
        vec3 daylight=mix(vec3(1.),vec3(1.12,1.,.93),wetness*(1.-sunset));
        result*=daylight;
        result+=vec3(.56,.29,.093)*alongSun*mistLayer*wetness;
        float distanceFade=1.-(1.-amount)*(1.-.37*mistLayer);
        result=mix(result,aerial,distanceFade);`)
    Object.assign(shader.uniforms,{wetness:uniforms.wetness,sunVec:uniforms.sunVec})
  }
  patch(kit.sky.material)
  function set(weather,y){
    const late=weather==='after',dusk=weather==='dusk',key=dusk?'dusk':'day'
    kit.setWeather(key)
    kit.atmosphereAt(key,y)
    uniforms.wetness.value=late?1:dusk?.79:0
    uniforms.sunVec.value.set(...late?[.94,.37,.39]:[.922,1,.627]).normalize()
    if(late){
      uniforms.mist.value.setRGB(.63,.51,.422)
      uniforms.skyRotation.value=2.18
      uniforms.sunTint.value.set(1.02,.97,.91)
    } else if(dusk){
      uniforms.sunTint.value.set(.17,.27,.57)
      uniforms.mist.value.setRGB(.103,.154,.318)
    }else{
      uniforms.mist.value.setRGB(.562,.703,.861)
    }
    uniforms.sightRange.value*=y>160?1.64:1.14
  }
  return {patch,set}
}
