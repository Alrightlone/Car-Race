// Run with node Web/tools/check-hell.mjs. GAME_URL and SHOTS are optional.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {join} from 'node:path'

const base=new URL(process.env.GAME_URL||'../../index.html',import.meta.url)
const direct=new URL(base)
for(const [k,v] of Object.entries({difficulty:'hell',track:'yungu',mode:'rush',laps:3}))direct.searchParams.set(k,v)
const version=base.searchParams.get('v')
base.search='';base.hash=''
if(version)base.searchParams.set('v',version)
const folder=process.env.SHOTS
if(folder)await mkdir(folder,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--enable-unsafe-swiftshader']})
const errors=[]
const level=n=>'[data-setting="difficulty"][data-val="'+n+'"]'
const mode=(page,name)=>page.waitForFunction(m=>document.body.dataset.mode===m,name)
async function shot(page,name){
  if(folder)await page.screenshot({path:join(folder,'Hell-'+name+'.jpg'),quality:94})
}
async function navigate(page,url){
  await page.goto(url.href)
  await page.waitForFunction(()=>document.body.dataset.ready==='yes')
  await mode(page,'garage')
}
async function open(url,touch=false){
  const page=await browser.newPage({viewport:touch?{width:844,height:390}:{width:1440,height:840},isMobile:touch,hasTouch:touch})
  page.setDefaultTimeout(base.protocol==='file:'?35000:120000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{
    if(m.type()==='error'||/GL_INVALID|WebGL: INVALID|shader error|context lost/i.test(m.text()))errors.push(m.text().slice(0,700))
  })
  if(base.protocol==='file:')page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('Remote request '+r.url())})
  await navigate(page,url)
  return page
}
async function selected(page,n){
  const buttons=page.locator('[data-setting="difficulty"]')
  assert.equal(await buttons.count(),4)
  assert.equal(await buttons.nth(3).getAttribute('data-val'),'3')
  assert.match(await buttons.nth(3).innerText(),/地狱/)
  assert.equal(await page.locator('[data-setting="difficulty"].selected').count(),1)
  assert.match(await page.getAttribute(level(n),'class'),/\bselected\b/)
}
async function verifyGarage(page){
  assert.equal(await page.innerText('#trackName'),'云谷环线')
  assert.equal(await page.innerText('#formatTitle'),'飞跃竞速')
  assert.match(await page.innerText('#details'),/3\s*圈.*地狱/)
}

try{
  const p=await open(direct)
  await verifyGarage(p)
  await shot(p,'Garage')
  await p.click('#settings')
  await selected(p,3)
  assert.equal(await p.inputValue('#lapInput'),'3')
  await p.click(level(2))
  await selected(p,2)
  await p.click('#save')
  assert.match(await p.innerText('#details'),/3\s*圈.*专业/)
  await p.click('#settings')
  await p.click(level(3))
  await selected(p,3)
  await p.click('[data-setting="quality"][data-val="0"]')
  await p.click('[data-setting="camera"][data-val="1"]')
  await shot(p,'Settings')
  await p.click('#save')
  await verifyGarage(p)
  // New document in the same storage context, without URL overrides.
  await navigate(p,base)
  await verifyGarage(p)
  await p.click('#settings')
  await selected(p,3)
  await p.click('#save')
  console.log('PASS - direct link, four difficulty levels, Pro to Hell and persistence')

  await p.click('#start')
  await mode(p,'countdown')
  await p.keyboard.down('w')
  await mode(p,'race')
  await p.waitForFunction(()=>Number(document.querySelector('#speed').textContent)>65)
  await p.keyboard.up('w')
  assert.match(await p.innerText('#lap'),/1\s*\/\s*3\s*圈/)
  assert.doesNotMatch(await p.innerText('#hud'),/NaN|Infinity|undefined/)
  assert.equal(await p.getAttribute('body','data-view'),'1')
  await p.keyboard.press('v')
  assert.equal(await p.getAttribute('body','data-view'),'0')
  assert.ok(await p.isVisible('#hellBadge'))
  await shot(p,'Race')
  await p.keyboard.press('Escape')
  await mode(p,'pause')
  await p.click('#continue')
  await mode(p,'race')
  await p.click('#pauseBtn')
  await p.click('#retry')
  await mode(p,'countdown')
  assert.equal(await p.innerText('#speed'),'0')
  assert.match(await p.innerText('#lap'),/1\s*\/\s*3\s*圈/)
  await p.click('#pauseBtn')
  await p.click('#leave')
  await mode(p,'garage')
  await verifyGarage(p)
  await p.close()
  console.log('PASS - throttle, camera, pause, resume, restart and garage')

  const m=await open(base,true)
  await m.tap('#settings')
  await m.tap(level(3))
  await selected(m,3)
  await shot(m,'Touch')
  await m.tap('#save')
  assert.match(await m.innerText('#details'),/地狱/)
  await m.close()
  assert.deepEqual(errors,[])
  console.log('PASS - mobile Hell selection and no runtime errors')
}finally{
  if(errors.length)console.error(errors.slice(0,4))
  await browser.close()
}
