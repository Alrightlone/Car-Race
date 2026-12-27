// Material additions for Open Campus 3D · Yungu Campus. Keep the source
// meshes, baked lighting and metre-scale site coordinates unmodified.
const declarations = /* glsl */ `
uniform sampler2D canalMirror;
uniform mat4 canalMatrix;
uniform float canalActive;
uniform float canalLevel;

float yardHash(vec2 p0) {
  vec2 g=floor(p0), f=fract(p0);
  f=f*f*(3.-2.*f);
  return mix(mix(noise2(g),noise2(g+vec2(1.,0.)),f.x),
             mix(noise2(g+vec2(0.,1.)),noise2(g+1.),f.x),f.y);
}
float yardLuma(vec3 rgb){return dot(rgb,vec3(.27,.60,.13));}

// The grass map is an albedo, not a normal map. Rotating successive scales
// separates local tuft detail from variation in moisture across each lawn.
vec3 yardGrass(vec2 point,vec3 original,float detailMix,vec3 viewDir,bool stadiumGrass) {
  vec2 rotated=mat2(.8,.6,-.6,.8)*point;
  float dry=yardHash(rotated*.065);
  float shade=yardHash(point*.29+vec2(3.4,7.3));
  vec3 grass=texture2D(turf,point*.277).rgb;
  float leaf=texture2D(turf,rotated*.91).g;
  float band=stadiumGrass?point.y*.402:dot(point,vec2(.938,.347))*.873;
  float direction=stadiumGrass?viewDir.z:dot(viewDir.xz,vec2(.938,.347));
  float rake=sin(band+.61*shade);
  float mowing=(.54+.46*abs(direction))*rake*(stadiumGrass?.068:.053);
  float contrast=clamp((yardLuma(grass)-.376)*2.8+(leaf-.38)*1.53,-.42,.52);
  vec3 wetGrass=original*vec3(.68,.89,1.23);
  vec3 sunGrass=original*vec3(.96,1.045,1.27);
  vec3 albedo=mix(wetGrass,sunGrass,.75*dry+.25*shade);
  albedo*=1.+mowing+(shade-.5)*.26+contrast*detailMix*1.32;
  float wear=smoothstep(.64,.95,dry*.74+shade*.26);
  albedo=mix(albedo,vec3(.224,.149,.072),wear*(stadiumGrass?.06:.22));
  return albedo*mix(1.,.89,wetness);
}

bool yardColour(vec3 rgb,vec3 key) {
  vec3 d=abs(rgb*255.-key);
  return max(d.x,max(d.y,d.z))<.65;
}

vec3 yardRubber(vec2 point,vec3 original,float detailMix) {
  float granules=texture2D(road,point*.61).g;
  float wear=yardHash(point*.21);
  float binder=clamp(1.+(granules-.275)*3.6,.72,1.34);
  return original*(.91+.15*wear)*mix(1.,binder,detailMix)*mix(1.,.76,wetness);
}
`

const hardscape = /* glsl */ `
    if (lawn) {
      base=yardGrass(p.xz,base,detail,eye,false);
    } else if (!water && p.y<3.) {
      // The source palette distinguishes markings, rubber, soil and tarmac
      // from the granite paving even when they occupy the same geometry.
      bool rubber=yardColour(tint,vec3(118.,24.,15.));
      bool paintLine=yardColour(tint,vec3(202.,198.,177.))||yardColour(tint,vec3(212.,130.,22.));
      bool tarmac=yardColour(tint,vec3(21.,20.,22.));
      if(rubber) {
        base=yardRubber(p.xz,base,detail);
      } else if(tarmac||paintLine){
        vec3 grain=texture2D(road,p.xz*.26).rgb;
        float patina=yardHash(p.xz*.19);
        float level=clamp((yardLuma(grain)-.273)*3.1,-.28,.41);
        base*=(1.+level*detail)*(.90+.15*patina)*mix(1.,.73,wetness);
        if(!paintLine){
          base*=.83;
          yardShine=.028+.13*wetness*patina;
        }
      } else if(up>.6){
        // Stagger courses by half a block. Calculate derivatives on the
        // continuous tile coordinates to avoid seams at staggered rows.
        vec2 cell=p.xz/vec2(1.15,.575);
        vec2 footprint=clamp(fwidth(cell),vec2(.00015),vec2(2.));
        cell.x+=.5*mod(floor(cell.y),2.);
        vec2 delta=fract(cell+.5)-.5;
        vec2 dist=abs(delta);
        vec2 gap=vec2(.004,.0068);
        vec2 seam=(1.-smoothstep(gap,gap+footprint*.74,dist))*min(vec2(1.),gap*2./footprint);
        float mortar=max(seam.x,seam.y);
        vec2 bevel=(1.-smoothstep(gap,gap+vec2(.012,.024)+footprint*.46,dist))*(1.-seam);
        bevel*=min(vec2(1.),vec2(.019,.034)/footprint)*sign(delta);
        float quarry=noise2(floor(cell));
        float detailGrain=texture2D(granite,p.xz*.97).r;
        float slab=yardLuma(texture2D(paving,p.xz*.257).rgb);
        float stain=yardHash(p.xz*.22);
        float chipped=clamp(.94+1.31*(slab-.49)+1.5*(detailGrain-.307),.62,1.34);
        float damp=wetness*smoothstep(.13,.83,.67*stain+.27*quarry+.06*detailGrain);
        float edge=dot(bevel,vec2(-.14,-.09))-.53*mortar;
        float blockVariation=(quarry-.5)*.154*(1.-smoothstep(.15,1.,max(footprint.x,footprint.y)));
        base*=mix(.94,chipped+edge+blockVariation,detail)*(.91+.13*stain)*mix(1.,.69,damp);
        base*=mix(vec3(.987,1.,1.016),vec3(1.019,1.,.963),quarry);
        yardShine=(.034+.24*damp)*(1.-mortar);
      } else {
        // Stone fascia on the kerb, retaining-wall and stair risers.
        vec2 wall=abs(normal.x)>abs(normal.z)?p.zy:p.xy;
        float rock=texture2D(granite,wall*.54).r;
        float cut=abs(fract(wall.x*.83+.5)-.5);
        float joint=(1.-smoothstep(.002,.009+fwidth(wall.x),cut))/(1.+47.*fwidth(wall.x));
        base*=mix(.92,.90+(rock-.306)*1.84-joint*.39,detail);
      }
    }
`

const sports = /* glsl */ `
  if(surface==0&&!canopy&&up>.91&&p.y>-.02&&p.y<.32){
    bool pitch=yardColour(tint,vec3(22.,51.,11.))||yardColour(tint,vec3(32.,71.,13.));
    bool court=yardColour(tint,vec3(118.,24.,15.))||yardColour(tint,vec3(23.,57.,108.))
            ||yardColour(tint,vec3(11.,85.,114.))||yardColour(tint,vec3(56.,79.,66.));
    if(pitch)base=yardGrass(p.xz,tint,detail,eye,true);
    if(court)base=yardRubber(p.xz,tint,detail);
  }
`

const canal = /* glsl */ `
  if(yardShine>0.){
    if(wetness>.01&&canalActive>.5&&abs(p.y-canalLevel)<.16&&up>.8){
      vec4 rc=canalMatrix*vec4(p.x,canalLevel,p.z,1.);
      vec2 uv=rc.xy/max(.001,rc.w)*.5+.5;
      vec2 d=min(uv,1.-uv);
      vec2 distortion=vec2(texture2D(granite,p.xz*.85).rg-.36);
      uv+=distortion*vec2(.046,.079);
      vec2 spread=vec2(.001,.004);
      vec3 bounceColor=texture2D(canalMirror,uv).rgb*.46+
        .27*(texture2D(canalMirror,uv+spread).rgb+texture2D(canalMirror,uv-spread).rgb);
      float frost=yardHash(p.xz*.56);
      float amount=smoothstep(.0,.013,min(d.x,d.y))*(1.-smoothstep(39.,108.,meters));
      float reflection=wetness*clamp(yardShine*5.6,.12,1.)*(.16+.53*glancing)*(.68+.38*frost);
      result=mix(result*.89,bounceColor*vec3(.76,.84,.91),reflection*amount);
    }
    float sheen=.064+.77*glancing;
    float highlight=pow(max(0.,dot(r,sun)),62.);
    vec3 skyTint=mix(mist,vec3(.10,.15,.23),sunset);
    result+=yardShine*(sheen*skyTint*(.27+.73*sunlight)+
            1.03*highlight*sunlight*vec3(1.,.88,.65)*(1.-sunset));
  }
  if(water){
    // The landscape has a canal at -3.20m and a separate shallow pool at
    // -0.053m. Sample only the water plane represented by the current camera.
    float attenuation=1.-smoothstep(35.,170.,meters);
    bool basin=p.y>-.9;
    vec2 q=p.xz;
    float wind=.65+.42*yardHash(q*.08+time*.018);
    vec2 swell=vec2(sin(dot(q,vec2(.91,2.22))+time*.97),
                    sin(dot(q,vec2(1.72,-.68))-time*.73));
    float capA=texture2D(road,q*vec2(.14,.49)+vec2(.019,.053)*time).g-.275;
    float capB=texture2D(road,q.yx*vec2(.22,.78)-vec2(.039,.04)*time).r-.268;
    vec2 cap=vec2(capA,capB);
    vec2 slopes=wind*(.010*swell+attenuation*cap*.68)*(basin?.32:1.);
    vec3 rippleNormal=normalize(vec3(slopes.x,1.,slopes.y));
    vec3 wetRay=reflect(-eye,rippleNormal);
    vec3 skyColour=clouds(wetRay);
    vec3 reflected=skyColour;
    if(abs(p.y-canalLevel)<.09&&canalActive>.5){
      vec4 clipCanal=canalMatrix*vec4(p,1.);
      vec2 st=clipCanal.xy/max(clipCanal.w,.001)*.5+.5;
      st+=slopes*vec2(.073,.184)*(.43+.57*attenuation);
      vec2 edge=min(st,1.-st);
      float safe=smoothstep(.002,.046,min(edge.x,edge.y))*step(.0001,clipCanal.w);
      vec3 sceneSample=texture2D(canalMirror,clamp(st,.001,.999)).rgb;
      reflected=mix(skyColour,sceneSample,safe);
    }
    float grazing=pow(clamp(1.-dot(eye,rippleNormal),0.,1.),4.);
    float fresnel=basin?.28+.60*grazing:.21+.72*grazing;
    float shimmer=pow(max(0.,dot(wetRay,sun)),365.);
    float glitter=pow(max(0.,dot(wetRay,sun)),52.);
    vec3 waterBody=mix(vec3(.018,.082,.085),vec3(.035,.145,.154),.36+.43*wind);
    waterBody*=sunTint*(.44+.56*sunlight)*(.76+.24*shadow);
    result=mix(waterBody,reflected*vec3(.82,.95,.97),fresnel);
    result+=vec3(1.,.91,.72)*sunlight*(1.-winter)*(1.-sunset)*(3.4*shimmer+.19*glitter);
    result+=vec3(.76,.42,.154)*sunset*localLight*(.044+.07*glancing);
  }
`

export function upgradeGrounds(shader) {
  const src=shader.fragmentShader
  if (!src.includes('uniform bool stoneName;') || src.includes('float yardHash(')) return
  const start=src.indexOf('    if (lawn) {')
  const end=src.indexOf('    snowFactor=smoothstep(.37',start)
  const water=src.indexOf('  if (water) {')
  const mist=src.indexOf('  float amount=',water)
  if(start<0||end<start||water<end||mist<water) throw Error('Yungu material layout changed')
  shader.fragmentShader=(src.slice(0,start)+hardscape+src.slice(end,water)+canal+src.slice(mist))
    .replace('void main() {',declarations+'\nvoid main() {\n  float yardShine=0.;')
    .replace('  if (winter>.001 && snowFactor',sports+'\n  if (winter>.001 && snowFactor')
  shader.needsUpdate=true
}
