import * as T from 'three'

// The centre of the image stays sharp. The camera's peripheral blur grows
// with road speed, with a second impulse when boost opens.
export class FinishPass {
  constructor(renderer){
    this.renderer=renderer
    this.target=new T.WebGLRenderTarget(1,1,{samples:2,type:T.HalfFloatType})
    this.camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
    this.scene=new T.Scene()
    this.resolution=new T.Vector2()
    const material=new T.ShaderMaterial({
      uniforms:{frame:{value:this.target.texture},pixel:{value:new T.Vector2()},strength:{value:0},beat:{value:0}},
      vertexShader:`
        varying vec2 coord;
        void main(){
          coord=uv;
          gl_Position=vec4(position.xy,0.,1.);
        }`,
      fragmentShader:`
        uniform sampler2D frame;
        uniform vec2 pixel;
        uniform float strength;
        uniform float beat;
        varying vec2 coord;
        vec3 lightAt(vec2 uv){
          vec3 c=texture2D(frame,uv).rgb;
          return min(vec3(3.),max(c-vec3(.89),vec3(0.)));
        }
        void main(){
          vec2 d=coord-vec2(.5,.579);
          float motion=smoothstep(.19,.55,length(d*vec2(1.27,.82)));
          motion*=1.-smoothstep(.13,.33,abs(d.x))*(1.-smoothstep(.34,.57,coord.y));
          vec2 stepVec=strength*d*motion;
          vec3 col=texture2D(frame,coord).rgb;
          vec3 blur=col;
          for(int i=1;i<7;i++) blur+=texture2D(frame,coord-float(i)*stepVec).rgb;
          col=mix(col,blur/7.,.83);
          vec2 q=pixel*3.15;
          vec3 bloom=lightAt(coord+q)+lightAt(coord-q)+lightAt(coord+vec2(q.x,-q.y))+lightAt(coord-vec2(q.x,-q.y));
          q*=vec2(2.25,1.84);
          bloom+=.48*(lightAt(coord+q)+lightAt(coord-q)+lightAt(coord+vec2(q.x,-q.y))+lightAt(coord-vec2(q.x,-q.y)));
          col+=.033*bloom;
          float y=dot(col,vec3(.22,.71,.07));
          col=mix(vec3(y),col,1.08);
          col=max(vec3(0.),col*vec3(1.07,1.025,.993)+vec3(.004,.009,.014)*(1.-smoothstep(.02,.22,y)));
          col*=1.-.34*dot(d,d);
          gl_FragColor=vec4(col,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          float grain=fract(sin(dot(gl_FragCoord.xy+beat,vec2(39.3468,11.1351)))*43652.8243);
          gl_FragColor.rgb+=(grain-.5)*.011;
        }`,
      depthTest:false,depthWrite:false
    })
    this.uniforms=material.uniforms
    this.scene.add(new T.Mesh(new T.PlaneGeometry(2,2),material))
  }
  draw(scene,cam,speed,boost,t){
    const r=this.renderer
    const sz=r.getDrawingBufferSize(this.resolution)
    if(this.target.width!==sz.x||this.target.height!==sz.y)this.target.setSize(sz.x,sz.y)
    this.uniforms.pixel.value.set(1/sz.x,1/sz.y)
    this.uniforms.strength.value=.0036*speed*speed+.005*boost
    this.uniforms.beat.value=t
    r.setRenderTarget(this.target)
    r.render(scene,cam)
    r.setRenderTarget(null)
    r.render(this.scene,this.camera)
  }
}
