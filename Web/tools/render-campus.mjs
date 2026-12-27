// Re-render the garage backplates and inspect road lighting using the real scene.
// Run npm run build first. Use --save to write the four JPEGs into assets/.
import {chromium} from 'playwright-core'
import {build} from 'esbuild'
import {readFileSync,writeFileSync,mkdtempSync,unlinkSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {resolve,join} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const out=mkdtempSync(join(tmpdir(),'mistline-look-'))
const save=process.argv.includes('--save')
console.log('Output',out)
const program=`
import * as T from 'three'
import {loadAssets,loadCampus} from './src/assets.js'
import {Track} from './src/track.js'
import {campusScene} from './src/campus.js'
import {World} from './src/world.js'
import {Race} from './src/race.js'

async function inspect(){
  const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'})
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  const assets=await loadAssets(()=>{})
  const track=new Track({route:assets.campus})
  const campus=await campusScene(renderer,await loadCampus(true,()=>{}),true,track,assets.images)
  await document.fonts.ready
  const world=new World(renderer,track,assets,campus)
  const cam=world.cam
  const race=new Race(track)
  world.props(false)
  const saved=world.scene.children.filter(o=>o.visible&&o!==campus.group&&!o.isLight)
  saved.forEach(o=>o.visible=false)
  const shot=()=>renderer.domElement.toDataURL('image/jpeg',.962)
  window.photo=([x,y,z,tx,ty,tz,fov,weather='day',w=2304,h=1296])=>{
    renderer.setSize(w,h)
    cam.fov=fov;cam.aspect=w/h;cam.position.set(x,y,z);cam.lookAt(tx,ty,tz);cam.updateProjectionMatrix()
    campus.frame(cam,1,true,weather)
    campus.optics.water(renderer,world.scene,cam,true)
    world.post.draw(world.scene,cam,0,0,1,campus.kit.shared)
    return shot()
  }
  window.begin=()=>{
    renderer.setSize(innerWidth,innerHeight)
    saved.forEach(o=>o.visible=true)
    world.reset(race)
  }
  window.drive=([s,weather,view=0])=>{
    world.evening=weather==='dusk';world.after=weather==='after'
    for(const c of race.cars){
      c.s=s+(8-c.rank)*(s<0?4.2:8.1)
      c.v=s<0?0:26
    }
    world.render(race,.03,view,false,false,3)
    return shot()
  }
}
inspect()
`
const result=await build({stdin:{contents:program,resolveDir:process.cwd()},write:false,bundle:true,minify:true})
const html=readFileSync('../index.html','utf8')
const test=join(out,'frame.html')
writeFileSync(test,html.slice(0,html.lastIndexOf('<script>'))+'<script>'+result.outputFiles[0].text+'</script></body></html>')
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']})
const errors=[]
try{
  const page=await browser.newPage({viewport:{width:1440,height:810}})
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.log(m.text().slice(0,1000))}})
  page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
  await page.goto(pathToFileURL(test).href)
  await page.waitForFunction(()=>window.photo,null,{timeout:60000})
  const gate=[-9.55,1.37,533,-9.55,-5.4,490,28]
  const photos={gateDay:[...gate,'day'],gate:[...gate,'dusk'],gateAfter:[...gate,'after'],aerial:[376,324,591,0,0,65,57,'after',1680,920]}
  if(!save)Object.assign(photos,{
    entry:[-5.65,1.68,525.6,-5.65,4.9,487,53,'after',1440,810],
    gallery:[-114,1.85,-18.1,-110,9,55,61,'day',1440,810],
    field:[-20,1.68,39.5,56,9,-32,46,'after',1440,810],
    canal:[-28.3,1.8,316,60,6,302,54,'after',1440,810],
    campus:[-20,1.68,39.5,56,9,-32,46,'dusk',1440,810]
  })
  const emit=(name,uri)=>writeFileSync(join(out,name+'.jpg'),Buffer.from(uri.split(',')[1],'base64'))
  for(const [key,view] of Object.entries(photos)){
    emit(key,await page.evaluate(v=>window.photo(v),view))
    if(errors.length)break
  }
  if(!save&&!errors.length){
    await page.evaluate(()=>window.begin())
    for(const [s,sky,mode=0] of [[-33,'after'],[23,'day'],[23,'after'],[23,'dusk'],[137,'after'],[368,'after'],[665,'after'],[668,'dusk'],[812,'after'],[1180,'day'],[1360,'after'],[1860,'after'],[2270,'after',1]]){
      emit('race'+s+sky,await page.evaluate(v=>window.drive(v),[s,sky,mode]))
    }
  }
  assert.equal(errors.length,0,'WebGL program errors')
  if(save)for(const key of Object.keys(photos))writeFileSync(resolve('assets',key+'.jpg'),readFileSync(join(out,key+'.jpg')))
}finally{await browser.close();unlinkSync(test)}
