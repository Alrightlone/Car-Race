// Usage: node tools/check-campus.mjs [route.json] [--verbose] [--camera] [--raw]
// Independently sweep the playable width against the published campus meshes.
// +X east, +Y up, +Z south. Validate both the original and close-up buildings.
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import assert from 'node:assert/strict'
import { Matrix4, Vector3, CylinderGeometry, Scene, Texture } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { facadeArchive } from '../campus/render/facades.js'
import { addBeds } from '../campus/render/planting.js'
import { Track } from '../src/track.js'
import { courseMarkers } from '../src/markers.js'
import { makeCorridor, propMargin } from '../src/corridor.js'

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
const low = camera ? 1.6 : .006
const high = camera ? 4.80 : 1.6
const raw = process.argv.includes('--raw')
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
const inside = makeCorridor(track)
const margin = maxWidth+1
let minY=Infinity, maxY=-Infinity
for(let i=0;i<count;i++) {
  const s=i*spacing, position=track.pos(s), w=track.halfWidth(s)-(camera ? .45 : 0)
  const {x,y,z}=position
  const angle=track.yaw(s)
  const dx=Math.sin(angle), dz=-Math.cos(angle)
  // Check the full painted shoulder against original campus meshes. Race
  // boards and barriers are allowed on that shoulder, outside wheel reach.
  const shoulder=w+(camera ? 0 : .54)
  const dzHalf=spacing*.5*(1+Math.abs(track.curve(s))*shoulder)+.018
  const sample={s,x,y,z,w,dx,dz,grade:track.slope(s),dzHalf,shoulder,
    rx:Math.abs(dz)*shoulder+Math.abs(dx)*dzHalf,rz:Math.abs(dx)*shoulder+Math.abs(dz)*dzHalf,
    hits:new Map(),base:[],shrubOffset:Infinity}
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
  const extent=label==='Trackside' ? t.w+(camera ? 0 : .24) : t.shoulder
  if(lo>t.dzHalf||hi< -t.dzHalf||Math.max(a.x,b.x,c.x)< -extent||Math.min(a.x,b.x,c.x)>extent)return
  // The painted guides and starting grid lie a few mm above the asphalt.
  const floor = label==='Trackside'&&!camera ? .04 : low
  if(label!=='RaceDeck'&&Math.max(a.y,b.y,c.y)>floor&&Math.min(a.y,b.y,c.y)<high) {
    let poly=clip(v,'y',1,floor)
    poly=clip(poly,'y',-1,-high)
    poly=clip(poly,'z',1,-t.dzHalf)
    poly=clip(poly,'z',-1,-t.dzHalf)
    if(poly.length){
      const left=Math.min(...poly.map(p=>p.x)),right=Math.max(...poly.map(p=>p.x))
      const edge=left>0?left:right<0?right:0
      if(Math.abs(edge)<extent&&(!t.hits.has(label)||Math.abs(edge)<Math.abs(t.hits.get(label))))t.hits.set(label,edge)
    }
  }
  // Intersect the road triangles with the exact cross-section plane.
  if(label!=='RaceDeck')return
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
  t.base.push({x0,x1,y,incline})
}

let polygons=0, checked=0, instances=0, retiredProps=0, retiredShrubs=0
function testGeometry(geo,matrix,label){
  const index=geo.index?.array
  const attrib=geo.getAttribute('position')
  const vertices=Array.from({length:attrib.count},(_,i)=>new Vector3().fromBufferAttribute(attrib,i).applyMatrix4(matrix))
  const n=index?.length||vertices.length
  for(let j=0;j<n;j+=3){
    polygons++
    for(let k=0;k<3;k++)world[k]=vertices[index?index[j+k]:j+k]
    const [a,b,c]=world
    if(label==='RaceDeck'){
      const area=(b.z-a.z)*(c.x-a.x)-(b.x-a.x)*(c.z-a.z)
      assert(area>0,'Folded asphalt near '+a.x+','+a.z)
      for(const p of world)assert(inside(p.x,p.z,.025),'Scenery filter misses painted edge')
    }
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
  const pad=propMargin(mesh.name)
  for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,matrix)
    matrix.premultiply(mesh.matrixWorld)
    if(!raw&&pad!==null&&inside(matrix.elements[12],matrix.elements[14],pad)){retiredProps++;continue}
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

// Use the same race geometry as the browser, skipping the drawing of text.
const course=new Scene()
const tarmac=new Texture()
const context={fillRect(){},fillText(){},save(){},restore(){},setTransform(){},
  beginPath(){},moveTo(){},lineTo(){},fill(){},translate(){},rotate(){}}
const previousDocument=globalThis.document
globalThis.document={createElement:()=>({getContext:()=>context})}
try {
  courseMarkers(track,course,{images:{Tarmac:tarmac,TarmacN:null,TarmacR:null}},{shared:{}})
} finally {
  if(previousDocument===undefined)delete globalThis.document
  else globalThis.document=previousDocument
}
course.updateMatrixWorld(true)
let roadTriangles=0
course.traverse(mesh=>{
  if(!mesh.isMesh)return
  const deck=mesh.material.map===tarmac
  if(deck)roadTriangles+=mesh.geometry.index.count/3
  testGeometry(mesh.geometry,mesh.matrixWorld,deck?'RaceDeck':'Trackside')
})
assert(roadTriangles>=track.count*2,'Incomplete asphalt mesh')

const issues = new Map()
let maxDelta=0,missing=0,blocking=0,nearestShrub=Infinity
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
  if(!raw&&inside(x,z,propMargin('花境与低矮灌木'))){retiredShrubs++;continue}
  for(let ix=tile(x-margin);ix<=tile(x+margin);ix++)for(let iz=tile(z-margin);iz<=tile(z+margin);iz++){
    const nearby=grid.get(key(ix,iz))
    if(!nearby)continue
    for(const t of nearby){
      if(y>t.y+2||y<t.y-1)continue
      const distance=Math.hypot(x-t.x,z-t.z)
      nearestShrub=Math.min(nearestShrub,distance-t.w)
      if(distance<t.w&&Math.abs((x-t.x)*t.dx+(z-t.z)*t.dz)<t.dzHalf){
        const offset=-(x-t.x)*t.dz+(z-t.z)*t.dx
        if(Math.abs(offset)<Math.abs(t.shrubOffset))t.shrubOffset=offset
      }
    }
  }
}
for(const t of samples){
  if(Number.isFinite(t.shrubOffset))report(t,'shrub centre',t.shrubOffset)
  if(t.hits.size)blocking++
  for(const [label,x] of t.hits)report(t,'collision '+label,x)
  // Check the full-width asphalt, independently of the original campus
  // paths and bridge decks. Keep probes 12 cm inside the asphalt edge.
  let gap=false
  const n=Math.ceil((t.w-.12)/.3)
  for(let i=-n;i<=n;i++){
    const x=i/n*(t.w-.12)
    let delta=Infinity
    for(const part of t.base){
      if(x>=part.x0&&x<=part.x1)delta=Math.min(delta,Math.abs(part.y+x*part.incline))
    }
    if(!Number.isFinite(delta)){gap=true;report(t,'no road surface',x);continue}
    maxDelta=Math.max(maxDelta,delta)
    if(delta>.018){gap=true;report(t,'road surface mismatch',x,delta)}
  }
  if(gap)missing++
}
console.log('Campus mesh check', {mode:camera?'camera':'vehicle',raw,length:track.length,
  halfWidth:[minWidth,maxWidth],samples:count,polygons,instances,retiredProps,retiredShrubs,checked,
  maxDeckErrorCm:+(100*maxDelta).toFixed(2),blockedSections:blocking,unsupportedSections:missing,
  shrubCentreMarginM:+nearestShrub.toFixed(2)})
for(const [reason,groups] of issues) {
  for(const {first,last,t,x,offset} of groups){
    console.log(reason,'s',first.toFixed(1)+'..'+last.toFixed(1),'x/z',[t.x-x*t.dz,t.z+x*t.dx].map(v=>v.toFixed(2)).join('/'),
      'offset',x.toFixed(2),'half-width',t.w.toFixed(2),offset?'height Δ '+offset.toFixed(3):'')
  }
}
if(verbose)for(const t of samples)if(t.hits.size)console.log(t.s.toFixed(2),t.x.toFixed(2),t.z.toFixed(2),[...t.hits])
if(blocking||missing||nearestShrub<0)process.exitCode=1
