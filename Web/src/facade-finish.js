// MISTLINE material pass for Open Campus 3D. These extensions keep the
// author's material IDs, authored pier shadows and original building geometry.
// All dimensions below use the campus's metre coordinate system.
const surfaceFunctions = /* glsl */`
// Anti-aliased joints; the highlight and the recess occupy different lips.
float seal(float u, float halfWidth, float pixel) {
  float d=abs(fract(u+.5)-.5);
  return (1.-smoothstep(max(0.,halfWidth-.48*pixel),halfWidth+.55*pixel,d))
    *min(1.,2.*halfWidth/max(.0001,pixel));
}

// An inexpensive reflection ray through the campus light field. Each sample
// projects the ray to the same sun-space plane as the height atlas. This
// catches neighbouring roof lines, canopy and the ground at window level.
vec3 courtReflection(vec3 origin, vec3 ray, vec3 sky, float phase) {
  float field=0., trees=0.;
  // Skip the local overhang. Blend distant blockers over the glossy lobe;
  // one high sample on a curved pane should not turn the whole pane black.
  for(int i=0;i<4;i++){
    float dist=15.+10.*float(i)+4.55*float(i*i);
    vec3 q=origin+ray*dist;
    vec4 h=texture2D(lightAtlas,.5+(q.xz-vec2(.922,.627)*q.y)/1240.);
    float roof=smoothstep(4.2,9.,h.r*127.5)*smoothstep(-3.,4.,h.r*127.5-q.y);
    field+=roof*(.31-.04*float(i))*smoothstep(0.,2.,q.y);
    float leaves=h.a*(1.-smoothstep(6.,12.,q.y))*smoothstep(.2,2.8,q.y);
    trees=max(trees,leaves*(1.-.10*float(i)));
  }
  vec3 pavement=mix(vec3(.085,.097,.090),vec3(.23,.241,.225),phase)*sunTint;
  sky=mix(pavement,sky,smoothstep(-.19,.07,ray.y));
  vec3 distant=mix(vec3(.092,.150,.194),vec3(.25,.31,.37),phase)*sunTint;
  sky=mix(sky,distant,field*.64);
  sky=mix(sky,vec3(.047,.085,.062)*sunTint,trees*.87);
  return sky;
}
`

const glazing = /* glsl */`
      float bay=auditorium ? 1.71 : loop ? 1.55 : 1.82;
      float floorHeight=loop ? (p.y<6.05 ? 2.89 : 5.20) : auditorium ? 4.56 : 3.91;
      float floorOrigin=loop ? (p.y<6.05 ? .18 : 6.67) : auditorium ? .37 : .32;
      vec2 pane=vec2(axis/bay,(p.y-floorOrigin)/floorHeight);
      vec2 px=clamp(fwidth(pane),vec2(.0004),vec2(.48));
      vec2 roomCell=floor(pane/vec2(2.,1.));
      float room=noise2(roomCell);
      float variation=noise2(floor(pane)+vec2(27.1,113.7));
      float frame=max(seal(pane.x,.014,px.x),seal(pane.y,.012,px.y));
      float gasket=max(seal(pane.x,.026,px.x),seal(pane.y,.019,px.y));
      float glint=seal(pane.x-.014,.0038,px.x);
      float facing=clamp(dot(eye,normal),.04,1.);
      float fresnel=.118+.868*pow(1.-facing,4.);
      vec2 tangent=(loop || auditorium) ? normalize(vec2(-normal.z,normal.x)) :
        abs(normal.x)>abs(normal.z) ? vec2(0.,1.) : vec2(1.,0.);
      // Parallax shifts the lights, blinds and partition wall independently
      // behind the fixed outer pane. Room occupancy stays locked to the bay.
      vec2 stepIn=vec2(dot(eye.xz,tangent),eye.y)/(max(.24,facing)*vec2(bay,floorHeight));
      vec2 rear=pane-stepIn*2.25;
      vec2 deep=fract(rear);
      float roomDivider=seal(rear.x*.5,.026,.5*px.x);
      float reveal=smoothstep(.0,.10,deep.y)*(1.-smoothstep(.91,1.,deep.y));
      float ceiling=smoothstep(.68,.94,deep.y);
      float blindY=fract(pane.y-stepIn.y*.18);
      float blind=smoothstep(.58,1.,room)*smoothstep(.37,.40,blindY);
      float slat=seal(blindY*19.,.14,19.*px.y);
      float bar=seal(rear.y-.831,.013,px.y)*(1.-smoothstep(.27,.33,abs(deep.x-.5)));
      float phase=.52+.48*cos(5.3*r.x+7.6*r.z+.018*(p.x+p.z));
      vec3 ray=normalize(r+normal*(variation-.5)*.013);
      vec3 env=clouds(ray);
      if (meters<188.) {
        vec3 closeEnv=courtReflection(p,ray,env,phase);
        env=mix(env,closeEnv,1.-smoothstep(112.,188.,meters));
      }
      vec3 interiorRGB=mix(tint*vec3(.26,.48,.67),vec3(.038,.052,.072),ceiling);
      interiorRGB*=.62+.38*reveal+.17*room;
      interiorRGB*=1.-.61*roomDivider;
      interiorRGB+=vec3(.047,.041,.032)*blind*(.9-.42*slat);
      vec3 frameColor=vec3(.046,.062,.077)*(.61+.52*phase);
      base=mix(interiorRGB,frameColor,frame*.92);
      base*=1.-.46*(gasket-frame);
      float transmittance=1.-frame*.96;
      float glancingSky=smoothstep(-.13,.38,ray.y);
      float response=mix(.056,.155,glancingSky)+fresnel*.34;
      float sheen=(.84+.20*variation)*mix(.74,1.,sunlight);
      float sunGlare=pow(max(0.,dot(ray,sun)),312.)*(1.-sunset);
      facadeSpec+=env*vec3(.49,.795,1.12)*sheen*response*transmittance;
      facadeSpec+=vec3(1.,.83,.57)*sunGlare*transmittance*1.35;
      facadeSpec+=(.036+.082*glancingSky)*glint*sunTint;
      float occupied=auditorium?.78:mix(.076,.93,smoothstep(.42,.64,room));
      if(loop&&p.y<6.)occupied=.37+.38*room;
      float shade=(1.-roomDivider*.66)*(.52+.48*reveal)*(.92-.46*blind);
      float lamps=occupied*transmittance*(.27+.32*ceiling+1.42*bar)*shade;
      vec3 temperature=mix(vec3(1.18,.605,.266),vec3(.83,.902,1.),.66*variation*variation);
      facadeSpec+=temperature*lamps*(.029+.95*sunset);
      lit=.0;
`

const cladding=/* glsl */`
    if (!glass && !lettering && !lamp && !water && !lawn && abs(normal.y)<.89) {
      // Use the surveyed circular axes for the colonnade, academic ring and
      // titanium beacon. This avoids a seam through a rounded corner.
      bool pier=auditorium && p.y<11.62 && length(p.xz-vec2(54.608,-23.55))>36.1;
      vec2 wall=facade;
      if (beacon) wall.x=atan(p.x+36.1,-p.z-200.6)*6.9;
      bool bright=tint.r>.285 && tint.g>.24;
      if(bright || portal || stoneName || beacon){
        float mineral=texture2D(granite,wall*vec2(.28,.225)).r;
        float fine=texture2D(paving,wall*vec2(.32,.41)).r;
        vec2 slab=(wall-vec2(.02,.33))/vec2(1.64,1.03);
        if(beacon)slab=wall/vec2(1.273,1.52);
        if(portal)slab=wall/vec2(1.495,1.15);
        vec2 px=clamp(fwidth(slab),vec2(.0002),vec2(.36));
        float jointX=seal(slab.x,.0038,px.x);
        float jointY=seal(slab.y,.0057,px.y);
        float lip=seal(slab.y-.008,.0043,px.y);
        float panel=stoneName || pier ? 0. : 1.;
        float graniteVar=(mineral-.5)*.32+(fine-.5)*.106;
        float stoneBlock=(noise2(floor(slab))-.5)*.071;
        float streak=texture2D(granite,wall*vec2(.81,.029)).r;
        float skirt=exp(-max(.0,p.y-.08)*1.75);
        float softShadow=skirt*(.17+.17*streak);
        base*=1.+detail*(graniteVar+(streak-.5)*.095+panel*stoneBlock);
        base*=1.-softShadow;
        base*=1.+detail*panel*(.18*lip-.38*max(jointX,jointY));
        float brushed=beacon ? .21 : .044;
        float catchlight=pow(max(.0,dot(r,sun)),beacon?33.:14.);
        facadeSpec+=sunTint*brushed*(.23*glancing+catchlight*(.61+.64*mineral));
        if(beacon){
          facadeSpec+=clouds(r)*(.114+.22*glancing)*sunTint;
          base*=.915+.08*mineral;
        }
        if(pier){
          float bond=exp(-abs(p.y-11.33)*2.35);
          base*=1.-.34*bond;
          facadeSpec+=vec3(.022,.021,.016)*up*sunTint;
        }
      }
    }
    if(lettering){
      facadeSpec+=vec3(.36,.21,.078)*(.13+.85*pow(max(.0,dot(r,sun)),28.)+.32*glancing);
    }
`

export function upgradeFacades(shader) {
  const src=shader?.fragmentShader
  if(!src || src.includes('courtReflection(') || !src.includes('    if (glass) {')) return
  // The high detail archive also supplies a second glazing overlay. Keep
  // its surface-type test and other finishes, but avoid drawing two grids.
  let fragment=src.replace(/    if \(abs\(kind-1\.\)<\.1\) \{[\s\S]*?\n    \}\n    if \(abs\(kind-2\./,
    '    if (abs(kind-2.')
  fragment=fragment.replace('void main() {',surfaceFunctions+'\nvoid main() {')
    .replace('  vec3 base=tint;', '  vec3 base=tint;\n  vec3 facadeSpec=vec3(0.);')
    .replace(/    if \(glass\) \{[\s\S]*?    \} else if \(lettering\)/,
      '    if (glass) {\n'+glazing+'    } else if (lettering)')
    .replace('    snowFactor=smoothstep(.53,.88,up)*.87;', cladding+'    snowFactor=smoothstep(.53,.88,up)*.87;')
    .replace('  if (beacon && p.y>5.) {','  result+=facadeSpec;\n  if (beacon && p.y>5.) {')
  shader.fragmentShader=fragment
  shader.needsUpdate=true
}
