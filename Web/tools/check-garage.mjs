// Run from Web with Chrome installed. GAME_URL overrides the offline build.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const url=new URL(process.env.GAME_URL||'../../index.html',import.meta.url)
if(!url.searchParams.has('track'))url.searchParams.set('track','valley')
const folder=process.env.SHOTS
if(folder)await mkdir(folder,{recursive:true})
const cars=['Vesper GT','Strada RS','Apex R','Gallardo','458 Italia','Noctis X','Arc One']
const paints=['stock','shadow','westlake','reactor','wind','storm']
const browser=await chromium.launch({headless:true,channel:'chrome',args:['--enable-webgl','--enable-unsafe-swiftshader']})
const errors=[]
async function openGame(touch=false){
  const p=await browser.newPage({isMobile:touch,hasTouch:touch,viewport:touch?{width:844,height:390}:{width:1280,height:760}})
  p.setDefaultTimeout(url.protocol==='file:'?35000:120000)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{
    if(m.type()==='error'||/GL_INVALID|WebGL: INVALID|context lost|shader error/i.test(m.text()))errors.push(m.text().slice(0,800))
  })
  await p.goto(url.href)
  await p.waitForFunction(()=>document.body.dataset.ready==='yes')
  assert.equal(await p.locator('.choice').count(),cars.length)
  assert.equal(await p.locator('#paints button').count(),paints.length)
  return p
}
async function shot(p,name,sample=false){
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  if(!folder&&!sample)return
  return p.screenshot({type:'jpeg',quality:94,path:folder?folder+'/'+name+'.jpg':undefined})
}
async function selected(p,selector,index){
  const buttons=p.locator(selector)
  assert.equal(await p.locator(selector+'[aria-pressed="true"]').count(),1)
  assert.equal(await buttons.nth(index).getAttribute('aria-pressed'),'true',selector+' index '+index)
  if(selector==='.choice'){
    const title=(await p.locator('#carName').textContent()).replace(/\s/g,'').toUpperCase()
    assert.ok(title.includes(cars[index].replace(/\s/g,'').toUpperCase()),'Unexpected model '+title)
  }else{
    const label=await buttons.nth(index).getAttribute('aria-label')
    assert.equal(await p.locator('#paintName').textContent(),label)
    if(index===2)assert.equal(label,'西湖大学')
  }
}
async function choose(p,i){
  await p.keyboard.press(String(i+1))
  await selected(p,'.choice',i)
}
async function paint(p,i){
  await p.locator('#paints button').nth(i).click()
  await selected(p,'#paints button',i)
}
// Sample the car itself, excluding buttons. Reading a screenshot also works
// when WebGL clears the drawing buffer after presentation.
async function checkPaints(p){
  await choose(p,3)
  await p.waitForTimeout(475) // let the car slide into position
  let stock
  for(const [i,name] of paints.entries()){
    await paint(p,i)
    const jpeg=await shot(p,'paint-'+name,true)
    const rgb=await p.evaluate(async data=>{
      const image=new Image()
      image.src='data:image/jpeg;base64,'+data
      await image.decode()
      const ctx=document.createElement('canvas').getContext('2d')
      ctx.drawImage(image,image.width*.39,image.height*.37,image.width*.49,image.height*.23,0,0,80,30)
      const px=ctx.getImageData(0,0,80,30).data,sum=[0,0,0]
      for(let j=0;j<px.length;j+=4)for(let k=0;k<3;k++)sum[k]+=px[j+k]
      return sum.map(n=>Math.round(n/(80*30)))
    },jpeg.toString('base64'))
    if(!i)stock=rgb
    else assert.ok(rgb.some((v,k)=>Math.abs(v-stock[k])>4),name+' looks like stock '+rgb)
    console.log('Gallardo',name,'RGB',rgb)
  }
}
async function checkLaps(p){
  const input=p.locator('#lapInput'),save=p.locator('#save')
  await p.click('#settings')
  await p.click('#config-laps [data-setting="laps"][data-val="2"]')
  await save.click()
  assert.match(await p.locator('#details').innerText(),/\b2\s*圈/)
  await p.click('#settings')
  for(const invalid of ['','0','1000','2.5']){
    await input.fill(invalid)
    await save.click()
    assert.ok(await input.isVisible(),'Accepted invalid lap count '+JSON.stringify(invalid))
    assert.equal(await input.getAttribute('aria-invalid'),'true')
    assert.match(await p.locator('#details').textContent(),/\b2\s*圈/)
  }
  for(const [value,limit] of [['1','#less'],['999','#more']]){
    await input.fill(value)
    assert.equal(await input.getAttribute('aria-invalid'),'false')
    assert.ok(await p.isDisabled(limit))
  }
  await p.click('[data-setting="quality"][data-val="0"]')
  await p.click('[data-setting="camera"][data-val="0"]')
  await input.fill('12')
  await shot(p,'laps-12')
  await save.click()
  assert.match(await p.locator('#details').innerText(),/\b12\s*圈/)
}
async function races(p){
  const mode=m=>p.waitForFunction(m=>document.body.dataset.mode===m,m)
  const track=await p.locator('#trackName').innerText()
  let lastStyle
  for(const [i,style] of [[3,2],[4,4],[5,1],[6,3]]){
    await choose(p,i)
    if(lastStyle!==undefined)await selected(p,'#paints button',lastStyle)
    await paint(p,style)
    lastStyle=style
    assert.equal(await p.locator('#trackName').innerText(),track)
    await p.keyboard.press('Enter')
    await mode('countdown')
    assert.match(await p.locator('#lap').innerText(),/1\s*\/\s*12\s*圈/)
    for(const [view,label] of [['0','chase'],['1','driver']]){
      if(view==='1')await p.keyboard.press('v')
      assert.equal(await p.getAttribute('body','data-view'),view)
      await shot(p,'car-'+(i+1)+'-'+label)
    }
    if(i===3){
      await p.keyboard.down('w')
      await mode('race')
      await p.waitForFunction(()=>Number(document.querySelector('#speed').textContent)>35)
      await shot(p,'accelerate')
      await p.keyboard.up('w')
    }
    await p.keyboard.press('v')
    await p.keyboard.press('Escape')
    await mode('pause')
    await p.click('#leave')
    await mode('garage')
    await selected(p,'.choice',i)
    await selected(p,'#paints button',style)
    console.log('PASS',cars[i],track,paints[style])
  }
}
try{
  const p=await openGame()
  for(const i of cars.keys()){
    await choose(p,i)
    if(folder)await p.waitForTimeout(500)
    await shot(p,'garage-'+(i+1))
  }
  await checkPaints(p)
  await checkLaps(p)
  await races(p)
  const saved=await p.evaluate(()=>JSON.parse(localStorage.getItem('mistline.v1.config')))
  assert.equal(saved.paint,3);assert.equal(saved.model,6);assert.equal(saved.laps,12)
  await p.close()
  const mobile=await openGame(true)
  await mobile.locator('.choice').last().tap()
  await selected(mobile,'.choice',6)
  await mobile.locator('#paints button').nth(2).tap()
  await selected(mobile,'#paints button',2)
  await shot(mobile,'garage-mobile')
  await mobile.setViewportSize({width:390,height:844})
  await mobile.tap('#nextCar')
  await selected(mobile,'.choice',0)
  await mobile.tap('#previousCar')
  await selected(mobile,'.choice',6)
  await mobile.waitForTimeout(500)
  await shot(mobile,'portrait')
  await mobile.tap('#settings')
  await mobile.locator('#lapInput').fill('999')
  await shot(mobile,'portrait-settings')
  await mobile.tap('#save')
  assert.match(await mobile.locator('#details').innerText(),/999 圈/)
  await mobile.close()
  assert.deepEqual(errors,[])
  console.log('PASS - 7 cars, 6 paints, lap validation, 4 grids, both cameras, acceleration and touch')
}finally{
  await browser.close()
  if(errors.length)console.error(errors.slice(0,5))
}
