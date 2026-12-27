import * as T from 'three'

function quad(material){
  const scene=new T.Scene()
  scene.add(new T.Mesh(new T.PlaneGeometry(2,2),material))
  return scene
}
const vertexShader=`
  varying vec2 coord;
  void main(){
    coord=uv;
    gl_Position=vec4(position.xy,0.,1.);
  }`

// Wide highlights are gathered at a lower resolution than the race image.
// Alpha carries skylight visibility for light scattering between the leaves.
const gather=`
  uniform sampler2D frame,zMap;
  uniform vec2 pixel;
  varying vec2 coord;
  void main(){
    vec3 sum=vec3(0.);
    float lit=0.;
    for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
      vec2 uv=coord+vec2(float(i),float(j))*pixel*1.67;
      vec3 c=texture2D(frame,uv).rgb;
      float high=max(c.r,max(c.g,c.b));
      sum+=min(c,vec3(3.8))*smoothstep(.68,1.76,high);
      lit+=smoothstep(.99994,1.,texture2D(zMap,uv).r);
    }
    gl_FragColor=vec4(sum,lit)/9.;
  }`
const film=`
  uniform sampler2D frame,zMap,halo;
  uniform vec2 pixel,focus,clipRange,lightUv;
  uniform float strength,beat,campus,sunGlow,night;
  varying vec2 coord;

  vec3 cameraPoint(vec2 uv){
    float z=texture2D(zMap,uv).r;
    float d=clipRange.x/(1.-z*clipRange.y);
    return vec3((uv*2.-1.)*focus,-1.)*d;
  }
  float contactShade(){
    vec3 centre=cameraPoint(coord);
    vec3 n=cross(dFdx(centre),dFdy(centre));
    n*=inversesqrt(max(1.e-15,dot(n,n)));
    float radius=clamp(.077-.026*centre.z,.11,1.62);
    vec2 dx=vec2(1./focus)*clamp(.52*radius/max(.01,-centre.z),.001,.022);
    if(centre.z< -150.)return 1.;
    float occlusion=0.;
    // Opposing samples suppress false shading on large, obliquely viewed surfaces.
    for(int i=0;i<6;i++){
      float theta=float(i)*2.399963;
      vec2 delta=dx*vec2(cos(theta),sin(theta))*(.21+.144*float(i));
      for(int j=0;j<2;j++){
        vec3 diff=cameraPoint(coord+(j==0?delta:-delta))-centre;
        float r2=dot(diff,diff);
        float w=max(0.,1.-r2/(radius*radius));
        float bias=.007-.00023*centre.z;
        occlusion+=w*max(0.,(dot(diff,n)-bias)*inversesqrt(.0001+r2)-.08);
      }
    }
    return 1.-min(.44,occlusion*.152)*(1.-smoothstep(58.,143.,-centre.z));
  }
  void main(){
    vec2 d=coord-vec2(.5,.579);
    float motion=smoothstep(.19,.55,length(d*vec2(1.27,.82)));
    motion*=1.-smoothstep(.13,.33,abs(d.x))*(1.-smoothstep(.34,.57,coord.y));
    vec2 stepVec=strength*d*motion;
    vec3 col=texture2D(frame,coord).rgb;
    if(strength>.000005&&motion>.01){
      vec3 blur=col;
      for(int i=1;i<7;i++)blur+=texture2D(frame,coord-float(i)*stepVec).rgb;
      col=mix(col,blur/7.,.81);
    }
    float ao=contactShade();
    col*=mix(1.,ao,campus);
    vec3 bloom=texture2D(halo,coord).rgb*.18;
    for(int i=0;i<12;i++){
      float a=float(i)*2.4;
      float r=4.+float(i)*2.25;
      bloom+=texture2D(halo,coord+vec2(cos(a),sin(a))*pixel*r).rgb*.068;
    }
    col+=bloom*(.092+night*.14);
    if(sunGlow>.001){
      vec2 vec=lightUv-coord;
      float distanceToSun=length(vec*vec2(pixel.y/pixel.x,1.));
      float scatter=0.;
      for(int i=0;i<12;i++){
        float f=(float(i)+.5)/12.;
        scatter+=texture2D(halo,coord+vec*f*.82).a*(1.-f*.61);
      }
      float cone=exp(-distanceToSun*3.75);
      col+=sunGlow*vec3(1.,.59,.226)*cone*scatter*.041;
    }
    float l=dot(col,vec3(.219,.708,.073));
    col=mix(vec3(l),col,mix(1.08,1.01,campus));
    col=max(vec3(0.),col*mix(vec3(1.07,1.025,.993),vec3(1.01,1.015,1.018),campus)
       +vec3(.003,.007,.012)*(1.-smoothstep(.02,.22,l)));
    col*=1.-.29*dot(d,d);
    gl_FragColor=vec4(col,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor.rgb+=.009*(fract(52.982*fract(dot(gl_FragCoord.xy+beat,vec2(.06711,.00584))))-.5);
  }`

export class FinishPass {
  constructor(renderer){
    this.renderer=renderer
    this.target=new T.WebGLRenderTarget(1,1,{
      samples:4,type:T.HalfFloatType,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)
    })
    this.halo=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false})
    this.camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
    this.resolution=new T.Vector2()
    this.sun=new T.Vector3()
    const uniforms=this.uniforms={
      frame:{value:this.target.texture},pixel:{value:new T.Vector2()},strength:{value:0},beat:{value:0},
      zMap:{value:this.target.depthTexture},halo:{value:this.halo.texture},focus:{value:new T.Vector2()},
      clipRange:{value:new T.Vector2()},campus:{value:0},sunGlow:{value:0},night:{value:0},lightUv:{value:new T.Vector2()}
    }
    const pass=fragmentShader=>quad(new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,depthTest:false,depthWrite:false}))
    this.gather=pass(gather)
    this.scene=pass(film)
  }
  draw(scene,cam,speed,boost,t,shared=null){
    const r=this.renderer,u=this.uniforms
    const sz=r.getDrawingBufferSize(this.resolution)
    if(this.target.width!==sz.x||this.target.height!==sz.y){
      this.target.setSize(sz.x,sz.y)
      this.halo.setSize(Math.max(1,Math.floor(sz.x/5)),Math.max(1,Math.floor(sz.y/5)))
    }
    u.pixel.value.set(1/sz.x,1/sz.y)
    u.strength.value=.0033*speed*speed+.004*boost
    u.beat.value=t
    u.focus.value.set(1/cam.projectionMatrix.elements[0],1/cam.projectionMatrix.elements[5])
    u.clipRange.value.set(cam.near,1-cam.near/cam.far)
    u.campus.value=+!!shared
    u.night.value=shared?.sunset.value||0
    u.sunGlow.value=0
    if(shared){
      cam.updateMatrixWorld()
      this.sun.copy(shared.sunVec.value).transformDirection(cam.matrixWorldInverse)
      if(this.sun.z<-.5){
        this.sun.applyMatrix4(cam.projectionMatrix)
        u.lightUv.value.set(this.sun.x*.5+.5,this.sun.y*.5+.5)
        const edge=Math.max(Math.abs(this.sun.x),Math.abs(this.sun.y))
        u.sunGlow.value=(1-u.night.value)*(.24+.76*shared.wetness.value)*(1-T.MathUtils.smoothstep(edge,1,1.44))
      }
    }
    r.setRenderTarget(this.target)
    r.render(scene,cam)
    r.setRenderTarget(this.halo)
    r.render(this.gather,this.camera)
    r.setRenderTarget(null)
    r.render(this.scene,this.camera)
  }
}
