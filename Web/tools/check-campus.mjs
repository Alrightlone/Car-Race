// Usage: node tools/check-campus.mjs [route.json] [--verbose] [--camera]
// Independently sweep the playable width against the published campus meshes.
// +X east, +Y up, +Z south. Validate both the original and close-up buildings.
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import assert from 'node:assert/strict'
import { Matrix4, Vector3, CylinderGeometry } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { facadeArchive } from '../campus/render/facades.js'
import { addBeds } from '../campus/render/planting.js'
import { Track } from '../src/track.js'

const asset = name => new URL('../campus/' + name, import.meta.url)
const read = name => readFileSync(asset(name))
const filename = process.argv.slice(2).find(v => !v.startsWith('--')) || asset('route.json')
const route = JSON.parse(readFileSync(filename))
assert(route.widths.length === route.points.length && route.points.length >= 4)
assert(route.step > 0 && Math.abs(route.points.length * route.step - route.length) < .02)
const track = new Track({route})
const verbose = process.argv.includes('--verbose')
// The follow cameras stay 0.46 m inside the verge. --camera checks the
// upper corridor with a 1 cm margin. Roofs of all three cars fit under 1.6 m.
const camera = process.argv.includes('--camera')
const low = camera ? 1.6 : .14
const high = camera ? 4.6 : 1.6
for(const [i,p] of track.points.entries()){
  assert([p.x,p.y,p.z,route.widths[i]].every(Number.isFinite),'Non-numeric track sample '+i)
  const next=track.points[(i+1)%track.count]
  const d=Math.hypot(next.x-p.x,next.z-p.z)
  assert(Math.abs(d-track.step)<track.step*.1,'Uneven or open centreline at sample '+i)
}

// Nodes share the same transforms as in the renderer. Skip browser texture
// decoding while keeping vertex data, indices and all instance transforms.
const glb = read('campus.glb')
const end = 20 + glb.readUInt32LE(12)
const manifest = JSON.parse(glb.subarray(20, end))
for (const m of manifest.materials) delete m.pbrMetallicRoughness?.baseColorTexture
glb.fill(32,20,end)
glb.write(JSON.stringify(manifest),20)
const {scene} = await new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length),'')
scene.updateMatrixWorld(true)
// The inscription planter is made of small meshes outside the GLB.
addBeds(scene,{shared:{}})
const trees = JSON.parse(read('trees.json')).species
const trunk = new CylinderGeometry(.055,.119,1,7)

// Index section centres in a grid. A triangle searches only for sections
// within its bounds expanded by the widest half carriageway plus overlap.
const cell = 6
const key = (a,b) => 65536*a+b
const tile = v => Math.floor(v/cell)
const grid = new Map()
const samples = []
const count = Math.ceil(track.length/.4)
const spacing = track.length/count
const maxWidth = Math.max(...route.widths)
const minWidth = Math.min(...route.widths)
assert(minWidth > 1 && maxWidth <= 15)
const margin = maxWidth+1
let minY=Infinity, maxY=-Infinity
for(let i=0;i<count;i++) {
  const s=i*spacing, position=track.pos(s), w=track.halfWidth(s)-(camera ? .45 : 0)
  const {x,y,z}=position
  const angle=track.yaw(s)
  const dx=Math.sin(angle), dz=-Math.cos(angle)
  const dzHalf=spacing*.5*(1+Math.abs(track.curve(s))*w)+.018
  const sample={s,x,y,z,w,dx,dz,grade:track.slope(s),dzHalf,
    rx:Math.abs(dz)*w+Math.abs(dx)*dzHalf,rz:Math.abs(dx)*w+Math.abs(dz)*dzHalf,
    hits:new Map(),base:[]}
  samples.push(sample)
  const hash=key(tile(x),tile(z))
  if(!grid.has(hash))grid.set(hash,[])
  grid.get(hash).push(sample)
  minY=Math.min(minY,y)
  maxY=Math.max(maxY,y)
}

// Clip a triangle to the slab between consecutive cross sections. Sideways
// coordinates of the resulting polygon show where an actual obstruction
// intrudes, including thin posts that vertex-only tests would miss.
function clip(poly,axis,sign,threshold) {
  const result=[]
  let a=poly.at(-1)
  for(const b of poly) {
    const da=sign*a[axis]-threshold, db=sign*b[axis]-threshold
    if((da>=0)!==(db>=0))result.push(a.clone().lerp(b,da/(da-db)))
    if(db>=0)result.push(b)
    a=b
  }
  return result
}
const v=[new Vector3(),new Vector3(),new Vector3()]
const world=new Array(3)
function section(t,label) {
  // x = lateral, y = above road grade, z = longitudinal.
  for(let i=0;i<3;i++) {
    const x=world[i].x-t.x,z=world[i].z-t.z
    const along=x*t.dx+z*t.dz
    v[i].set(-x*t.dz+z*t.dx,world[i].y-t.y-along*t.grade,along)
  }
  const [a,b,c]=v
  const lo=Math.min(a.z,b.z,c.z),hi=Math.max(a.z,b.z,c.z)
  if(lo>t.dzHalf||hi< -t.dzHalf||Math.max(a.x,b.x,c.x)< -t.w||Math.min(a.x,b.x,c.x)>t.w)return
  if(Math.max(a.y,b.y,c.y)>low&&Math.min(a.y,b.y,c.y)<high) {
    let poly=clip(v,'y',1,low)
    poly=clip(poly,'y',-1,-high)
    poly=clip(poly,'z',1,-t.dzHalf)
    poly=clip(poly,'z',-1,-t.dzHalf)
    if(poly.length){
      const left=Math.min(...poly.map(p=>p.x)),right=Math.max(...poly.map(p=>p.x))
      const edge=left>0?left:right<0?right:0
      if(Math.abs(edge)<t.w&&(!t.hits.has(label)||Math.abs(edge)<Math.abs(t.hits.get(label))))t.hits.set(label,edge)
    }
  }
  // Intersect road-level triangles with the exact cross-section plane.
  if(lo>0||hi<0||Math.min(a.y,b.y,c.y)>.14||Math.max(a.y,b.y,c.y)<-.16)return
  const cuts=[]
  for(let i=0;i<3;i++){
    const u=v[i],p=v[(i+1)%3]
    if(u.z===0)cuts.push(u)
    if(u.z*p.z<0)cuts.push(u.clone().lerp(p,u.z/(u.z-p.z)))
  }
  if(cuts.length!==2)return
  let [l,r]=cuts
  if(l.x>r.x)[l,r]=[r,l]
  if(r.x-l.x<1e-6||r.x< -t.w||l.x>t.w)return
  const incline=(r.y-l.y)/(r.x-l.x)
  if(Math.abs(incline)>.25)return
  const x0=Math.max(-t.w,l.x), x1=Math.min(t.w,r.x)
  const y=l.y-incline*l.x
  t.base.push({x0,x1,y,incline,label})
}

let polygons=0, checked=0, instances=0
function testGeometry(geo,matrix,label){
  const index=geo.index?.array
  const attrib=geo.getAttribute('position')
  const vertices=Array.from({length:attrib.count},(_,i)=>new Vector3().fromBufferAttribute(attrib,i).applyMatrix4(matrix))
  const n=index?.length||vertices.length
  for(let j=0;j<n;j+=3){
    polygons++
    for(let k=0;k<3;k++)world[k]=vertices[index?index[j+k]:j+k]
    const [a,b,c]=world
    if(Math.min(a.y,b.y,c.y)>maxY+high+.05||Math.max(a.y,b.y,c.y)<minY-.22)continue
    const x0=Math.min(a.x,b.x,c.x),x1=Math.max(a.x,b.x,c.x)
    const z0=Math.min(a.z,b.z,c.z),z1=Math.max(a.z,b.z,c.z)
    const right=tile(x1+margin),south=tile(z1+margin)
    for(let ix=tile(x0-margin);ix<=right;ix++)for(let iz=tile(z0-margin);iz<=south;iz++){
      const nearby=grid.get(key(ix,iz))
      if(!nearby)continue
      for(const t of nearby){
        if(x1<t.x-t.rx||x0>t.x+t.rx||z1<t.z-t.rz||z0>t.z+t.rz)continue
        checked++
        section(t,label)
      }
    }
  }
}
scene.traverse(mesh=>{
  if(!mesh.isMesh)return
  const label=mesh.name.split('_|_')[0]
  if(!mesh.isInstancedMesh){testGeometry(mesh.geometry,mesh.matrixWorld,label);return}
  const tree=trees.find(e=>mesh.name.startsWith(e.name.replaceAll(' ','_')))
  const matrix=new Matrix4()
  for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,matrix)
    matrix.premultiply(mesh.matrixWorld)
    if(tree){
      const h=tree.center*.68
      matrix.multiply(new Matrix4().makeScale(1,h,1).setPosition(0,h*.5,0))
    }
    instances++
    testGeometry(tree?trunk:mesh.geometry,matrix,label+'#'+i)
  }
})
const archive=facadeArchive(gunzipSync(read('architecture.gz')))
for(const entry of archive.doc.entries){
  if(entry.offset[1]>maxY+high+.05||entry.offset[1]+entry.span[1]<minY-.22)continue
  testGeometry(archive.unpack(entry),new Matrix4(),'HD '+entry.label.split(' | ')[0])
}

const issues = new Map(), surfaces = new Map()
let maxDelta=0,missing=0,blocking=0,centerRoad=0,highCurbs=0
let nearestShrub=Infinity, uncoveredLawn=0, coveredLawn=0, maxMatDelta=0
function report(t,reason,x,offset=0){
  const groups=issues.get(reason)??[]
  const prev=groups.at(-1)
  const effect=t.w-Math.abs(x)
  if(!prev||t.s-prev.last>1.1)groups.push({first:t.s,last:t.s,t,x,effect,offset})
  else {
    prev.last=t.s
    if(prev.effect<effect)Object.assign(prev,{t,x,effect,offset})
  }
  issues.set(reason,groups)
}
// HD planting uses camera-facing transparent sprites. Check their base
// positions separately, without treating the transparent pixels as walls.
const plants = read('understory.bin')
for(let i=0;i<plants.length;i+=24){
  const x=plants.readFloatLE(i),y=plants.readFloatLE(i+4),z=plants.readFloatLE(i+8)
  for(let ix=tile(x-margin);ix<=tile(x+margin);ix++)for(let iz=tile(z-margin);iz<=tile(z+margin);iz++){
    const nearby=grid.get(key(ix,iz))
    if(!nearby)continue
    for(const t of nearby){
      if(y>t.y+2||y<t.y-1)continue
      const distance=Math.hypot(x-t.x,z-t.z)
      nearestShrub=Math.min(nearestShrub,distance-t.w)
      if(distance<t.w)report(t,'shrub centre',-(x-t.x)*t.dz+(z-t.z)*t.dx)
    }
  }
}
for(const t of samples){
  if(t.hits.size)blocking++
  for(const [label,x] of t.hits)report(t,'collision '+label,x)
  // The raised race mat spans part of a sidewalk and a low granite kerb.
  // Compare each to the unmodified original surface, separately from tarmac.
  const span=track.connection
  const onMat=span&&t.s>=span[0]&&t.s<=span[1]
  let gap=false,curb=false
  const n=Math.ceil((t.w-.12)/.3)
  for(let i=-n;i<=n;i++){
    const x=i/n*(t.w-.12)
    let best=-Infinity,name='none'
    for(const part of t.base){
      const y=part.y+x*part.incline
      if(x>=part.x0&&x<=part.x1&&y>best&&y<=.14){best=y;name=part.label}
    }
    if(i===0){
      surfaces.set(name,(surfaces.get(name)||0)+spacing)
      if(/Asphalt|Road_bridge|Way_markings/.test(name))centerRoad+=spacing
    }
    if(best<-.16){gap=true;report(t,'no ground within 16 cm',x);continue}
    if(i===0){
      if(onMat)maxMatDelta=Math.max(maxMatDelta,Math.abs(best))
      else maxDelta=Math.max(maxDelta,Math.abs(best))
    }
    if(Math.abs(best)>.085){
      if(/Raised_granite_curbs/.test(name))curb=true
      if(verbose||(!onMat&&(name!=='Raised_granite_curbs'||Math.abs(x)<1.15)))report(t,'level '+name,x,best)
    }
    if(i===0&&/Terrain|lawns|garden|Graded/.test(name)){
      if(onMat)coveredLawn+=spacing
      else {
        uncoveredLawn+=spacing
        report(t,'centre on '+name,x)
      }
    }
  }
  if(gap)missing++
  if(curb)highCurbs++
}
console.log('Campus mesh check', {mode:camera?'camera':'vehicle',length:track.length,halfWidth:[minWidth,maxWidth],samples:count,polygons,instances,checked,
  asphaltAndRoadBridgesPct:+(100*centerRoad/track.length).toFixed(2),maxCentreDeltaOutsideMatCm:+(100*maxDelta).toFixed(1),
  maxCentreDeltaBeneathMatCm:+(100*maxMatDelta).toFixed(1),
  lawnInsideTemporaryMatM:+coveredLawn.toFixed(2),lawnWithoutMatM:+uncoveredLawn.toFixed(2),
  blockedSections:blocking,unsupportedSections:missing,edgeCurbSections:highCurbs,shrubCentreMarginM:+nearestShrub.toFixed(2)})
console.log('Centreline surface metres',Object.fromEntries([...surfaces].map(([name,n])=>[name,Math.round(n)])))
for(const [reason,groups] of issues) {
  for(const {first,last,t,x,offset} of groups){
    console.log(reason,'s',first.toFixed(1)+'..'+last.toFixed(1),'x/z',[t.x-x*t.dz,t.z+x*t.dx].map(v=>v.toFixed(2)).join('/'),
      'offset',x.toFixed(2),'half-width',t.w.toFixed(2),offset?'height Δ '+offset.toFixed(3):'')
  }
}
if(verbose)for(const t of samples)if(t.hits.size)console.log(t.s.toFixed(2),t.x.toFixed(2),t.z.toFixed(2),[...t.hits])
// Kerb heights outside the centre line are diagnostic. Ground is sampled
// every 30 cm or less across the route, up to 12 cm from each edge.
if(blocking||missing||uncoveredLawn)process.exitCode=1
