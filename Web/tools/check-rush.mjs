// Real browser flows for the two new destinations and the three formats.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const root=new URL(process.env.GAME_URL||'../../index.html',import.meta.url)
const out=process.env.SHOTS
if(out)await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--enable-unsafe-swiftshader']})
const errors=[]
async function open(touch=false){
  const p=await browser.newPage({viewport:touch?{width:844,height:390}:{width:1440,height:840},hasTouch:touch,isMobile:touch})
  p.setDefaultTimeout(120000)
  p.on('pageerror',e=>errors.push(String(e)))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,550))})
  const url=new URL(root)
  for(const [k,v] of Object.entries({track:touch?'orbit':'neon',car:touch?'arc':'gallardo',paint:'stock',view:'chase',mode:'knockout'}))url.searchParams.set(k,v)
  await p.goto(url.href)
  await p.waitForFunction(()=>document.body.dataset.ready==='yes')
  assert.equal(await p.innerText('#formatTitle'),'淘汰赛')
  return p
}
async function shot(p,id){
  if(out)await p.screenshot({path:out+'/'+id+'.jpg',quality:94})
}
const mode=(p,m)=>p.waitForFunction(m=>document.body.dataset.mode===m,m)
try{
  const p=await open()
  assert.equal(await p.innerText('#trackName'),'霓虹夜城')
  await shot(p,'Neon')
  await p.click('#event')
  assert.equal(await p.locator('.route-card').count(),7)
  assert.equal(await p.locator('#config-format button').count(),3)
  await shot(p,'Selection')
  await p.click('[data-setting="difficulty"][data-val="0"]')
  await p.click('#save')
  await p.click('#start')
  await mode(p,'countdown')
  await shot(p,'Grid')
  // Act on visible timing prompts in the next frame, even on slower GPUs.
  await p.evaluate(()=>{
    window.seen=[]
    const send=(type,code)=>window.dispatchEvent(new KeyboardEvent(type,{code}))
    function watch(){
      const message=document.querySelector('#stuntText').innerText
      if(!window.seen.includes(message)){
        window.seen.push(message)
        if(message.includes('现在踩油门'))send('keydown','KeyW')
        if(message.includes('现在按空格')){
          send('keydown','Space')
          setTimeout(()=>send('keyup','Space'),75)
        }
      }
      if(document.body.dataset.mode!=='pause')requestAnimationFrame(watch)
    }
    watch()
  })
  await mode(p,'race')
  await p.waitForFunction(()=>window.seen.some(t=>t.includes('弹射起步')&&!t.includes('变绿')))
  await p.waitForFunction(()=>!document.querySelector('#flightMeter').hidden,undefined,{timeout:18000})
  await shot(p,'Jump')
  await p.waitForFunction(()=>window.seen.some(t=>t.includes('完美落地')),undefined,{timeout:10000})
  await shot(p,'Landing')
  await p.keyboard.up('w')
  await p.keyboard.press('Escape')
  await p.click('#retry')
  await mode(p,'countdown')
  await mode(p,'finish')
  assert.match(await p.innerText('#dialogTitle'),/遭淘汰/)
  assert.doesNotMatch(await p.innerText('#dialog'),/NaN|个人最佳|Infinity/)
  await shot(p,'Knockout')
  await p.click('#leave')
  await p.click('#routes')
  await p.click('[data-setting="course"][data-val="6"]')
  await p.click('[data-setting="format"][data-val="1"]')
  await p.click('#save')
  assert.equal(await p.innerText('#trackName'),'星环轨道')
  assert.equal(await p.innerText('#formatTitle'),'飞跃竞速')
  await p.keyboard.press('7')
  await p.waitForTimeout(500)
  await shot(p,'Orbit')
  await p.keyboard.press('v')
  await p.click('#start')
  await mode(p,'countdown')
  assert.ok(await p.isHidden('#gateHud'))
  await p.keyboard.down('w')
  await mode(p,'race')
  await shot(p,'OrbitDriver')
  await p.waitForFunction(()=>!document.querySelector('#flightMeter').hidden,undefined,{timeout:16000})
  await shot(p,'OrbitAir')
  await p.keyboard.up('w')
  await p.click('#pauseBtn');await p.click('#leave')
  await p.keyboard.press('x');await p.keyboard.press('x')
  assert.equal(await p.innerText('#formatTitle'),'经典竞速')
  await p.close()
  const m=await open(true)
  await m.tap('#routes')
  await shot(m,'MobileSettings')
  await m.tap('[data-setting="format"][data-val="1"]')
  await m.tap('#save')
  await shot(m,'MobileOrbit')
  await m.setViewportSize({width:390,height:844})
  await m.tap('#routes')
  await shot(m,'PortraitSettings')
  await m.tap('[data-setting="course"][data-val="5"]')
  await m.tap('#save')
  assert.equal(await m.innerText('#trackName'),'霓虹夜城')
  await m.close()
  assert.deepEqual(errors,[])
  console.log('PASS - Neon, Orbit, launch assist, perfect landing, knockout, format changes and touch')
}finally{
  if(errors.length)console.log(errors.slice(0,4))
  await browser.close()
}
