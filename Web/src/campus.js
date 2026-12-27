import {lawnDetail} from './details.js'
import {districtFinish} from './district-finish.js'
import {upgradeGrounds} from './grounds.js'
import {upgradeFacades} from './facade-finish.js'
import {enhanceBotany} from './botany.js'
import {sceneOptics} from './optics.js'
import {lightCampus} from './atmosphere.js'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {surfaceKit} from '../campus/render/materials.js'
import {grove} from '../campus/render/grove.js'
import {addBeds} from '../campus/render/planting.js'
import {addDistrict} from '../campus/render/district.js'
import {addLamps} from '../campus/render/lamps.js'
import {localLight} from '../campus/render/sunlight.js'
import {loadFacades} from '../campus/render/facades.js'
import {useCampusAssets,readGrid,asset} from '../campus/render/media.js'
import {makeCorridor,propMargin} from './corridor.js'

// Order each batch once, keeping the full set for sightseeing. The race
// uses the clear prefix. The trunk and its matching tree card use the
// same footprint; per-plant atlas IDs follow the same permutation.
function prepareRaceProps(root,lamps,track){
  const inside=makeCorridor(track)
  const batches=new Map(),m=new T.Matrix4()
  const locations=lamps.geometry.getAttribute('position'),lights=[]
  for(let i=0;i<locations.count;i++){
    if(!inside(locations.getX(i),locations.getZ(i),1.3))lights.push(i)
  }
  const lightsOnly=new T.Uint32BufferAttribute(lights,1)
  return active=>{
    lamps.geometry.setIndex(active?lightsOnly:null)
    if(active)root.traverse(mesh=>{
      if(!mesh.isInstancedMesh||batches.has(mesh))return
      const pad=propMargin(mesh.name)
      if(pad==null)return
      let next=0
      const kind=mesh.geometry.getAttribute('plantKind')
      const swap=new T.Matrix4()
      for(let i=0;i<mesh.count;i++){
        mesh.getMatrixAt(i,m)
        if(inside(m.elements[12],m.elements[14],pad))continue
        if(next!==i){
          mesh.getMatrixAt(next,swap)
          mesh.setMatrixAt(i,swap);mesh.setMatrixAt(next,m)
          if(kind){
            const id=kind.getX(next)
            kind.setX(next,kind.getX(i));kind.setX(i,id)
          }
        }
        next++
      }
      if(next!==mesh.count){
        mesh.instanceMatrix.needsUpdate=true
        if(kind)kind.needsUpdate=true
      }
      batches.set(mesh,[mesh.count,next])
    })
    for(const [mesh,counts] of batches)mesh.count=counts[+active]
  }
}

// Preserve the original campus model's transforms. Subdivide instance sets for
// street-level frustum culling without moving a single tree or facade bay.
function blocks(root){
  const sets=[],m=new T.Matrix4()
  root.traverse(obj=>{if(obj.isInstancedMesh)sets.push(obj)})
  for(const source of sets){
    let groups=new Map()
    for(let i=0;i<source.count;i++){
      source.getMatrixAt(i,m)
      const cell=Math.floor(m.elements[12]/140)+':'+Math.floor(m.elements[14]/140)
      if(!groups.has(cell))groups.set(cell,[])
      groups.get(cell).push(i)
    }
    for(const ids of groups.values()){
      const batch=new T.InstancedMesh(source.geometry,source.material,ids.length)
      batch.name=source.name;batch.matrix.copy(source.matrix);batch.matrixAutoUpdate=false
      ids.forEach((id,i)=>{source.getMatrixAt(id,m);batch.setMatrixAt(i,m)})
      batch.computeBoundingSphere()
      source.parent.add(batch)
    }
    source.removeFromParent();source.dispose()
  }
}
export async function campusScene(renderer,resources,hd=true,track,images){
  useCampusAssets(resources)
  const loader=new GLTFLoader()
  const [kit,model]=await Promise.all([
    surfaceKit(renderer),
    resources?readGrid('campus.glb').then(bytes=>loader.parseAsync(bytes.buffer,'')):loader.loadAsync(asset('campus.glb'))
  ])
  const root=model.scene,base=new Map()
  root.traverse(o=>{
    if(!o.isMesh)return
    const id=model.parser.associations.get(o)?.nodes
    if(id!=null)base.set(id,o)
    kit.apply(o)
    o.geometry.computeBoundingSphere()
    o.updateMatrix();o.matrixAutoUpdate=false
  })
  const optics=sceneOptics(kit,base)
  const lightingModel=lightCampus(kit)
  const painted=new Set()
  function prepare(){
    root.traverse(o=>{
      const mat=o.material
      if(!mat?.uniforms?.lightAtlas||!mat.fragmentShader?.includes('uniform bool stoneName;')||painted.has(mat))return
      painted.add(mat)
      mat.customProgramCacheKey=()=> 'mistline-campus-finish'
      mat.onBeforeCompile=shader=>{
        upgradeFacades(shader,root)
        upgradeGrounds(shader)
        lightingModel.patch(shader)
        const u=kit.shared
        Object.assign(shader.uniforms,{canalMirror:u.canalMirror,canalMatrix:u.canalMatrix,canalActive:u.canalActive,canalLevel:u.canalLevel})
      }
    })
  }
  blocks(root)
  const [trees,lamps]=await Promise.all([grove(kit),addLamps(root,kit),addDistrict(root,kit)])
  trees.substitute(root)
  const beds=addBeds(root,kit)
  const group=new T.Group()
  const sky=kit.sky
  // Also cover the low-far-plane camera used for moving paint reflections.
  sky.material.vertexShader=sky.material.vertexShader.replace('vec4(mat3(viewMatrix)*position,1.);','vec4(mat3(viewMatrix)*position,1.); gl_Position.z=gl_Position.w;')
  group.add(root,sky)
  let detailed,lighting,hasLight=false
  async function detail(){
    if(!detailed)detailed=await loadFacades(root,base,kit)
    if(!lighting&&renderer.capabilities.maxTextureSize>=4096)lighting=await localLight(root,[])
    prepare()
  }
  if(hd)await detail()
  else prepare()
  const flora=enhanceBotany(root,kit,track,images)
  districtFinish(root,kit)
  const tufts=lawnDetail(group,base,kit)
  function frame(camera,t,quality,weather='day',racing=false){
    kit.shared.time.value=t
    optics.reset()
    lightingModel.set(weather,camera.position.y)
    flora(camera,t,quality,racing)
    tufts(camera,quality,racing)
    lamps.visible=weather==='dusk'
    beds.visible=camera.position.distanceToSquared(beds.boundingSphere.center)<220**2
    if(detailed)detailed(camera,quality,true)
    if(lighting&&quality!==hasLight){lighting(quality);hasLight=quality}
  }
  return {group,kit,root,frame,detail,optics,prepareRace:track=>prepareRaceProps(root,lamps,track)}
}
