// Render actual route/garage artwork and fixed camera review frames with Three.
import {chromium} from 'playwright-core'
import {build} from 'esbuild'
import {readFileSync,writeFileSync,mkdirSync,unlinkSync,mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const out=resolve(process.env.SHOTS||mkdtempSync(join(tmpdir(),'mistline-tracks-')))
console.log('Output',out)
mkdirSync(out,{recursive:true})
const html=readFileSync('../index.html','utf8')
const shots=[
  [],[0,380,2600],[0,75,180,300,545,880,1300,1570,1900,2100,2380,2750],
  [0,84,183,420,830,1150,1340,1480,1670,1940,2240,2430],
  [0,145,360,650,940,1120,1280,1500,1740,1900,2130,2440],
  [0,76,350,720,1050,1420,1990,2460,2875,3190],
  [0,92,418,808,1260,1680,1960,2420,3100,3430]
]
const program=`
import * as T from 'three'
import {loadAssets} from './src/assets.js'
import {locations,destinationTrack} from './src/destinations.js'
import {World} from './src/world.js'
import {Race} from './src/race.js'
import {Track} from './src/track.js'
async function init(){
 const a=await loadAssets(()=>{})
 await loadAssets(()=>{},'valley',a)
 const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'})
 r.toneMapping=T.ACESFilmicToneMapping
 r.shadowMap.enabled=true;r.shadowMap.type=T.PCFShadowMap
 r.setSize(innerWidth,innerHeight)
 await document.fonts.ready
 window.setup=async index=>{
   const loc=locations[index]
   if(index>1&&window.SITE[loc.id])await loadAssets(()=>{},loc.id,a)
   const t=index===1?new Track(a):destinationTrack(loc)
   const w=new World(r,t,a)
   const race=new Race(t,0,1,1,1)
   w.showLine=true
   w.reset(race)
   window.shoot=(s,mode,x=0,h=0,yaw=0,tilt=0,view=48)=>{
     race.cars.forEach(c=>{c.s=s-4-(c.rank-1)*4.2+33.4;c.v=0})
     if(mode===5){
       const player=race.player
       // Approach the lip with the actual integrator, so the pitch, wheels,
       // shadow and the follow camera all agree on the airborne position.
       const ramp=race.zones.find(z=>z.kind==='ramp')
       Object.assign(player,{s:ramp.s-1,x:ramp.x,v:50})
       for(let i=0;i<98;i++){
         player.prevS=player.s
         race.integrate(player,{throttle:1},1/120,t.curve(player.s),t.slope(player.s))
       }
       mode=0
     }
     w.render(race,.016,mode,false,false,3)
     if(mode===4){
       for(const c of w.cars)c.root.visible=false
       w.stunts({player:{s},time:1,zones:[],cutGates:[]},false)
       const cam=w.cam
       t.pos(s,x,h,cam.position)
       cam.rotation.set(tilt*Math.PI/180,-t.yaw(s)-yaw*Math.PI/180,0,'YXZ')
       cam.fov=view;cam.updateProjectionMatrix()
       w.surroundings?.update(s,cam,false,1)
       w.surroundings?.optics.asphalt(r,w.scene,cam,t,race.player,false)
       w.post.draw(w.scene,cam,0,0,1,w.surroundings?.kit.shared)
     }
     return r.domElement.toDataURL('image/jpeg',.935)
   }
 }
}
init()
`
const result=await build({stdin:{contents:program,resolveDir:process.cwd()},write:false,bundle:true,minify:true})
const pagePath=join(out,'inspection-'+process.pid+'.html')
writeFileSync(pagePath,html.slice(0,html.lastIndexOf('<script>'))+'<script>'+result.outputFiles[0].text+'</script></body></html>')
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist']})
const errors=[]
try{
 for(const i of (process.argv.length>2?process.argv.slice(2).map(Number):[2,3,4,5,6,1])){
  const p=await browser.newPage({viewport:{width:1360,height:766}})
  p.setDefaultTimeout(60000)
  p.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.log(m.text().slice(0,750))}})
  p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
  await p.goto(pathToFileURL(pagePath).href);await p.waitForFunction(()=>window.setup)
  await p.evaluate(i=>window.setup(i),i)
  const shot=async(name,args)=>{
    const uri=await p.evaluate(args=>window.shoot(...args),args)
    writeFileSync(join(out,i+'-'+name+'.jpg'),Buffer.from(uri.split(',')[1],'base64'))
  }
  await shot('cabin',[-33.4,1])
  await shot('grid',[-33.4,0])
  await shot('near',[50,1])
  if(i>=5){
    await shot('jump',[i===5?99:115,5])
    await shot('aerial',[i===5?210:94,4,0,3.5,0,-4,60])
  }
  for(let s of shots[i])await shot(String(s).padStart(4,'0'),[s,2])
  await shot('plate',[25,4,0,2,0,0,44])
  await shot('wide',[18,4,0,6,0,-9,49])
  await shot('hero',[34,4,0,6.5,0,-12,50])
  await shot('card',[29,4,0,10,0,-3,55])
  await p.close()
  console.log('Inspected',i)
 }
 assert.equal(errors.length,0)
}finally{await browser.close();unlinkSync(pagePath)}
