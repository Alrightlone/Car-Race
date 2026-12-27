import {chromium} from 'playwright-core'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
process.chdir(fileURLToPath(new URL("../",import.meta.url)))
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader','--disable-background-timer-throttling']})
const page=await browser.newPage({viewport:{width:1440,height:810}})
const errors=[]
const dir=process.env.SHOTS
if(dir)await mkdir(dir,{recursive:true})
page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,600))})
page.on('pageerror',msg=>errors.push(msg.message))
try{
  const now=Date.now()
  const url=new URL('../../index.html',import.meta.url)
  if(process.env.TRACK)url.searchParams.set('track',process.env.TRACK)
  url.searchParams.set('view','driver')
  await page.goto(url.href)
  await page.waitForFunction(()=>document.body.dataset.ready==='yes')
  console.log('Track',await page.locator('#trackName').innerText(), 'View', await page.locator('#currentSeat').innerText(), 'Ready ms',Date.now()-now)
  await page.click('#start')
  await page.keyboard.down('w')
  await page.waitForFunction(()=>document.body.dataset.mode==='race')
  await page.evaluate(()=>{
    window.segments=[];let now=performance.now(),count=0
    function tick(){
      const n=performance.now()
      count++
      if(n-now>2500){
        segments.push(+(count*1000/(n-now)).toFixed(2))
        now=n;count=0
      }
      if(document.body.dataset.mode==='race')requestAnimationFrame(tick)
    }tick()
  })
  for(let i=0;i<47;i++){
    await page.waitForTimeout(4500)
    let info=await page.evaluate(()=>[document.body.dataset.mode,...['timer','speed','place'].map(k=>document.getElementById(k).textContent),window.segments.at(-1)])
    console.log('state,time,km/h,rank,fps',...info)
    if(dir)await page.screenshot({path:dir+'/race'+String(i).padStart(2,'0')+'.jpg',quality:91})
    if(info[0]==='finish')break
  }
  assert.equal(await page.locator('body').getAttribute('data-mode'),'finish')
  await page.keyboard.up('w')
  const fps=await page.evaluate(()=>window.segments)
  console.log('Average sample fps',fps.reduce((a,b)=>a+b,0)/fps.length,'min',Math.min(...fps),'max',Math.max(...fps))
  console.log(await page.locator('#dialog').innerText())
  const finalTime=await page.locator('.finaltime').innerText()
  await page.locator('#leave').click()
  assert.equal(await page.locator('#best').innerText(),finalTime)
  await page.reload()
  await page.waitForFunction(()=>document.body.dataset.ready==='yes')
  assert.equal(await page.locator('#best').innerText(),finalTime)
  assert.deepEqual(errors,[])
  console.log('PASS - finish & personal best persistence, no browser errors.')
}finally{await browser.close()}
