import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {locations} from '../src/destinations.js'
const url=process.env.GAME_URL||new URL('../../index.html',import.meta.url).href
const folder=process.env.SHOTS
if(folder)await mkdir(folder,{recursive:true})
const browser=await chromium.launch({headless:true,channel:'chrome',args:['--enable-webgl','--enable-unsafe-swiftshader']})
const errors=[]
try{
 const p=await browser.newPage({viewport:{width:1440,height:834}})
 p.setDefaultTimeout(105000)
 p.on('pageerror',e=>{errors.push(e.message);console.log('ERROR',e.message)})
 p.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.log(m.text().slice(0,740))}})
 const shot=async name=>{
   if(folder){await p.waitForTimeout(160);await p.screenshot({path:folder+'/'+name+'.jpg',quality:95})}
   if(name.endsWith('-drive')||name.endsWith('-turn')){
     // A WebGL NaN can make the entire road black without a console error.
     const image=await p.screenshot({type:'png'})
     const black=await p.evaluate(async png=>{
       const frame=await createImageBitmap(await (await fetch('data:image/png;base64,'+png)).blob())
       const canvas=document.createElement('canvas'); canvas.width=180;canvas.height=100
       const c=canvas.getContext('2d');c.drawImage(frame,0,0,180,100)
       const d=c.getImageData(0,0,180,100).data
       let count=0
       for(let i=0;i<d.length;i+=4)if(d[i]+d[i+1]+d[i+2]<3)count++
       return count/18000
     },image.toString('base64'))
     console.log(name,'black %',Math.round(black*1000)/10)
     assert.ok(black<.04,'Unexpected black area on '+name)
   }
 }
 const mode=m=>p.waitForFunction(m=>document.body.dataset.mode===m,m)
 const view=m=>p.waitForFunction(m=>document.body.dataset.view===String(m),m)
 const key=p.keyboard
 const response=await p.goto(url)
 console.log('Opened',response.status(),url)
 await p.waitForFunction(()=>document.body.dataset.ready==='yes')
 for(const i of [5,6,3,2,4,0,1,5]){
   const map=locations[i]
   await p.click('#routes')
   assert.equal(await p.locator('.route-card').count(),locations.length)
   if(i===3)await shot('tracks')
   await p.click('[data-setting="course"][data-val="'+i+'"]')
   await p.click('[data-setting="camera"][data-val="1"]')
   await p.locator('#lapInput').fill('4')
   await p.click('#save')
   await view(1)
   assert.equal(await p.locator('#trackName').innerText(),map.name)
   await shot(map.id+'-garage')
   const started=Date.now()
   await p.click('#start')
   // On slow captures the countdown may be over by the next automation call.
   await p.waitForFunction(()=>['countdown','race'].includes(document.body.dataset.mode)||document.querySelector('#dialogTitle')&&!document.querySelector('#overlay').hidden)
   const status=await p.evaluate(()=>[document.body.dataset.mode,document.querySelector('#dialogTitle')?.textContent,document.querySelector('#status').textContent])
   console.log('Loaded',map.id,Date.now()-started,'ms',status[0])
   assert.ok(['countdown','race'].includes(status[0]),JSON.stringify(status))
   await shot(map.id+'-grid')
   await key.down('w')
   await mode('race')
   await p.waitForFunction(()=>Number(document.querySelector('#speed').textContent)>64)
   await shot(map.id+'-drive')
   await key.down('e')
   await p.waitForTimeout(260)
   await shot(map.id+'-right')
   await key.up('e')
   await key.down('q')
   await p.waitForTimeout(400)
   await shot(map.id+'-left')
   await key.up('q')
   await key.down('a')
   await p.waitForTimeout(280)
   await key.up('a')
   await shot(map.id+'-turn')
   await key.down('b');await shot(map.id+'-behind');await key.up('b')
   await key.press('c');await view(3)
   await key.press('c');await view(2)
   await key.press('c');await view(0)
   await shot(map.id+'-chase')
   await key.press('v');await view(1)
   await key.up('w')
   console.log(map.name,'speed',await p.locator('#speed').innerText(),'rank',await p.locator('#place').innerText())
   await key.press('Escape');await p.click('#leave');await mode('garage')
   if(errors.length)break
 }
 assert.deepEqual(errors,[])
 console.log('PASS: 7 maps, return to Neon, mirrors, glances, steering and camera cycle')
}finally{await browser.close()}
