import * as T from 'three'

// Project the live scene into a low-resolution, linear HDR target. A mirrored
// camera basis and oblique near plane keep the road bed out of its own image.
// Oblique projection based on Eric Lengyel's clipping-plane construction.
const up=new T.Vector3(0,1,0)
export class PlanarView{
  constructor(){
    this.cam=new T.PerspectiveCamera()
    this.buffer=new T.WebGLRenderTarget(8,8,{type:T.HalfFloatType,stencilBuffer:false})
    this.matrix=new T.Matrix4()
    this.direction=new T.Vector3()
    this.plane=new T.Plane()
    this.clip=new T.Vector4()
    this.corner=new T.Vector4()
    this.normal=new T.Vector3()
    this.reverse=new T.Matrix4().makeScale(1,-1,1)
    this.reflect=new T.Matrix4()
    this.size=new T.Vector2()
  }
  take(renderer,scene,camera,point,normal=up,pixels=720){
    const {cam,plane,clip,corner,buffer,reflect}=this
    renderer.getDrawingBufferSize(this.size)
    const w=Math.max(4,Math.round(Math.min(this.size.x,pixels,pixels*camera.aspect)))
    buffer.setSize(w,Math.round(w/camera.aspect))
    camera.updateMatrixWorld()
    plane.setFromNormalAndCoplanarPoint(normal,point)
    if(plane.distanceToPoint(camera.position)<.07)return null
    const {x,y,z}=normal,c=-2*plane.constant
    reflect.set(1-2*x*x,-2*x*y,-2*x*z,c*x,
                -2*y*x,1-2*y*y,-2*y*z,c*y,
                -2*z*x,-2*z*y,1-2*z*z,c*z,
                0,0,0,1)
    cam.matrix.copy(reflect).multiply(camera.matrixWorld).multiply(this.reverse)
    cam.matrix.decompose(cam.position,cam.quaternion,cam.scale)
    cam.updateMatrixWorld()
    cam.aspect=camera.aspect
    cam.fov=camera.fov;cam.near=camera.near;cam.far=camera.far
    cam.projectionMatrix.copy(camera.projectionMatrix)
    plane.constant-=.012
    plane.applyMatrix4(cam.matrixWorldInverse)
    clip.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant)
    corner.set(Math.sign(clip.x),Math.sign(clip.y),1,1).applyMatrix4(camera.projectionMatrixInverse)
    const dot=clip.dot(corner)
    if(dot<=.0001)return null
    clip.multiplyScalar(2/dot)
    const e=cam.projectionMatrix.elements
    e[2]=clip.x;e[6]=clip.y;e[10]=clip.z+1;e[14]=clip.w
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
    this.matrix.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
    const target=renderer.getRenderTarget(),prev=renderer.shadowMap.autoUpdate
    try{
      renderer.shadowMap.autoUpdate=false
      renderer.setRenderTarget(buffer)
      renderer.render(scene,cam)
    }finally{
      renderer.setRenderTarget(target)
      renderer.shadowMap.autoUpdate=prev
    }
    return buffer.texture
  }
}

// One camera is shared between tarmac in the race and the canal in the tour.
// Faces outside the selected plane fade smoothly back to environment lighting.
export function sceneOptics(kit,basics){
  const mirror=new PlanarView(),u=kit.shared
  Object.assign(u,{
    canalMatrix:{value:mirror.matrix},canalLevel:{value:-3.2},canalMirror:{value:null},canalActive:{value:0},
    deckMatrix:{value:mirror.matrix},deckMirror:{value:null},deckActive:{value:0},
    virtualSun:{value:new T.Vector3()},wetness:{value:0},sunVec:{value:new T.Vector3(.922,1,.627).normalize()},
    driver:{value:new T.Vector3()},heading:{value:new T.Vector2()},beams:{value:0}
  })
  const p=new T.Vector3(),n=new T.Vector3(),m=new T.Matrix4(),frustum=new T.Frustum()
  const patches=[]
  for(const [id,height] of [[140,-3.2],[149,-.053],[176,-3.196]]){
    const mesh=basics.get(id)
    if(!mesh)continue
    const geo=mesh.geometry,idx=geo.index,pos=geo.getAttribute('position')
    mesh.updateWorldMatrix(true,false)
    for(let i=0;i<(idx?idx.count:pos.count);i+=3){
      const box=new T.Box3()
      for(let k=i;k<i+3;k++){
        p.fromBufferAttribute(pos,idx?idx.getX(k):k).applyMatrix4(mesh.matrixWorld)
        if(Math.abs(p.y-height)>.008)break
        box.expandByPoint(p)
        if(k===i+2)patches.push({box,height})
      }
    }
  }
  function reset(){
    u.canalMirror.value=u.deckMirror.value=null
    u.canalActive.value=u.deckActive.value=0
  }
  function water(renderer,scene,cam,hd){
    reset()
    if(!hd||cam.position.y>76)return
    cam.updateMatrixWorld()
    frustum.setFromProjectionMatrix(m.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
    let nearest=125,chosen
    for(let {box,height} of patches){
      if(cam.position.y<height+.1)continue
      const d=box.distanceToPoint(cam.position)
      if(d<nearest&&frustum.intersectsBox(box)){chosen=height;nearest=d}
    }
    // At ground-level clay paving can be closer than the ornamental pool.
    if(u.wetness.value>.01&&cam.position.y<6&&nearest>28)chosen=.056
    if(chosen==null)return
    u.canalLevel.value=chosen
    u.canalMirror.value=mirror.take(renderer,scene,cam,p.set(0,chosen,0),up,960)
    u.canalActive.value=+!!u.canalMirror.value
  }
  function asphalt(renderer,scene,cam,track,player,hd){
    reset()
    const s=player.s,angle=track.yaw(s)+player.heading
    track.pos(s,player.x,.62+(player.alt||0),u.driver.value)
    u.heading.value.set(Math.sin(angle),-Math.cos(angle))
    u.beams.value=u.sunset.value+.42*u.wetness.value
    if(!hd||u.wetness.value<.03)return
    const grade=track.slope(s),yaw=track.yaw(s)
    n.set(-Math.sin(yaw)*grade,1,Math.cos(yaw)*grade).normalize()
    track.pos(s,0,0,p)
    u.deckMirror.value=mirror.take(renderer,scene,cam,p,n,640)
    u.deckActive.value=+!!u.deckMirror.value
  }
  return {reset,water,asphalt,dispose:()=>mirror.buffer.dispose()}
}
