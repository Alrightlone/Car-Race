import * as T from 'three'
import {loadAssets} from './assets.js'
import {Stage} from './stage.js'
import {World} from './world.js'
import {Track,clamp} from './track.js'
import {Race,specs} from './race.js'
import {HUD} from './hud.js'
import {GameAudio} from './audio.js'

const $=id=>document.getElementById(id)
const audio=new GameAudio()
let options={model:0,difficulty:1,laps:1,quality:1,mute:false,camera:0}
function read(k){try{return JSON.parse(localStorage.getItem('mistline.v1.'+k))}catch{return null}}
function write(k,v){try{localStorage.setItem('mistline.v1.'+k,JSON.stringify(v))}catch{}}
Object.assign(options,read('config')||{})
function persist(){write('config',options)}
function time(t){
  if(t==null)return '--:--.---'
  let ms=Math.round(t*1000),n=v=>String(v).padStart(2,'0')
  return n(Math.floor(ms/60000))+':'+n(Math.floor(ms/1000)%60)+'.'+String(ms%1000).padStart(3,'0')
}
const bestKey=()=>['best',options.laps,options.difficulty,options.model].join('-')
let stage,world,renderer,track,assets,race
function resize(){
  let scale=Math.min(devicePixelRatio, (options.quality?2070:1350)/innerWidth,(options.quality?1270:813)/innerHeight)
  renderer.setPixelRatio(scale);renderer.setSize(innerWidth,innerHeight,false)
}
function choose(n,quiet=false){
  n=(n+3)%3
  options.model=n;persist()
  if(!quiet){stage.select(n);audio.cue('select')}
  let spec=specs[n],parts=spec.name.toUpperCase().split(' ')
  $('carName').innerHTML=parts[0]+' <i>'+parts[1]+'</i>'
  $('serial').textContent='0'+(n+1)
  $('type').innerHTML=['均衡型<i></i>双涡轮 V8<i></i>后轮驱动','操控型<i></i>水平对置六缸<i></i>四轮驱动','极速型<i></i>自然吸气 V10<i></i>后轮驱动'][n]
  $('top').textContent=spec.top;$('grip').textContent=spec.grip;$('accel').textContent=spec.accel.toFixed(1)
  document.querySelectorAll('.meter i').forEach((e,i)=>e.style.width=([spec.top/356,(5.5-spec.accel)/3.2,spec.grip/100][i]*100)+'%')
  document.querySelectorAll('.choice').forEach((e,i)=>e.setAttribute('aria-pressed',i===n))
  $('best').textContent=time(read(bestKey()))
  $('details').textContent='5.83 KM　·　'+options.laps+' 圈　·　'+['新手','标准','专业'][options.difficulty]
}
const px=p=>[(p.x+45)/13.95,(p.z+1005)/13.95+3]
function garage(){
  $('outline').querySelector('path').setAttribute('d','M'+track.points.filter((_,i)=>i%6===0).map(p=>px(p).join(',')).join('L')+'Z')
  specs.forEach((spec,i)=>{
    const b=document.createElement('button')
    b.className='choice';b.innerHTML='<img alt="" src="'+stage.previews[i]+'"><b>'+spec.name.toUpperCase()+'</b><svg><use href="#check"/></svg>'
    b.onclick=()=>{b.blur();choose(i)}
    $('choices').appendChild(b)
  })
  choose(options.model,true)
}
let mode='garage',prior='race',modal='',hud
let countdown=0,acc=0,prev=0,lastRender=0,drag=null
const keys=new Set(),fixed=1/120
const active=()=>mode==='race'||mode==='countdown'
const input=()=>({
  throttle:+(keys.has('KeyW')||keys.has('ArrowUp')),
  brake:+(keys.has('KeyS')||keys.has('ArrowDown')),
  steer:+(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft')),
  drift:keys.has('Space'),boost:keys.has('ShiftLeft')||keys.has('ShiftRight')
})
function setMode(m){
  mode=m;document.body.dataset.mode=m
  $('garage').hidden=m!=='garage'
  $('hud').hidden=!active()
  lastRender=prev=0
}
function release(){
  keys.clear();drag=null
  document.querySelectorAll('#touch button').forEach(b=>b.classList.remove('down'))
}
function hidePanel(){
  $('overlay').hidden=true;modal=''
  if(document.activeElement instanceof HTMLElement)document.activeElement.blur()
}
function panel(name,heading,body,close=true){
  modal=name
  $('overlay').hidden=false
  $('dismiss').hidden=!close
  $('dialog').innerHTML='<h2 id="dialogTitle">'+heading+'</h2>'+body
}
function dismiss(){
  if(modal==='pause')resume()
  else if(modal==='finish')back()
  else if(modal==='help'&&mode==='pause')pausedPanel()
  else hidePanel()
}
function toggleSound(){
  options.mute=!options.mute;updateAudio()
}
function updateAudio(){
  $('soundBtn').firstChild.firstChild.setAttribute('href',options.mute?'#mute':'#sound')
  $('soundBtn').title=options.mute?'打开声音 (M)':'关闭声音 (M)'
  audio.setMuted(options.mute);persist()
  if(modal==='pause')$('muteNow').textContent=options.mute?'开启声音':'静音'
}
async function fullscreen(){
  try{
    if(document.fullscreenElement)await document.exitFullscreen()
    else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen()
    else if(document.documentElement.webkitRequestFullscreen)document.documentElement.webkitRequestFullscreen()
  }catch(e){console.warn(e)}
}
function changeCamera(){
  options.camera=(options.camera+1)%3
  persist()
}
function back(){
  release();hidePanel();setMode('garage')
  choose(options.model,true);race=null;resize()
  stage.render(0,innerWidth,innerHeight)
  audio.update(null,mode,0)
}
const nextFrame=()=>new Promise(r=>requestAnimationFrame(r))
async function start(){
  if(mode==='loading')return
  release();hidePanel();audio.cue('confirm')
  setMode('loading')
  $('loading').hidden=false
  $('bar').firstChild.style.width='100%'
  $('status').textContent='准备发车 · 8 辆赛车'
  await nextFrame();await nextFrame()
  try{
    if(!world)world=new World(renderer,track,assets)
    race=new Race(track,options.model,options.difficulty,options.laps)
    world.reset(race);hud.reset()
    world.render(race,0,options.camera,false,!options.quality,3)
    acc=0;countdown=3;audio.cue('tick')
    setMode('countdown');hud.draw(race,mode,countdown)
    $('loading').hidden=true
    if(document.hidden)pause()
  }catch(e){fail(e)}
}
function help(){
  const rows=[
    ['加速 / 刹车','W','S','↑','↓'],['左转 / 右转','A','D','←','→'],['手刹漂移','空格'],['氮气加速','Shift'],
    ['切换视角 / 按住后视','C','B'],['回到路中','R'],['暂停 / 继续','Esc','P'],['静音 / 全屏','M','F']
  ]
  panel('help','操作说明',rows.map(([s,...keys])=>'<div class="row">'+s+'<span>'+keys.map(k=>'<kbd>'+k+'</kbd>').join('')+'</span></div>').join('')+
    '<p class="note">从第八位发车，抢先冲过终点。跟紧前车可借尾流充能，漂移也能补充氮气。弯道提示变红时先刹车，出弯再加速。</p><button id="ok" class="primary">知道了</button>')
  $('ok').onclick=dismiss
}
function settings(){
  const choices=[['difficulty','对手难度',['新手','标准','专业']],['laps','比赛圈数',['1 圈','2 圈','3 圈']],['camera','起跑视角',['跟车','车头','远景']],['quality','画质',['流畅','高清']]]
  let temp={...options}
  panel('settings','赛事设置',choices.map(([k,name,c])=>'<div class="option"><p>'+name+'</p><div>'+c.map((word,i)=>{
    const val=k==='laps'?i+1:i
    return '<button data-setting="'+k+'" data-val="'+val+'" class="'+(val===temp[k]?'selected':'')+'">'+word+'</button>'
  }).join('')+'</div></div>').join('')+'<p class="note">雾岭环线全长 5.83 公里。你将与 7 名 AI 车手同场竞速，个人最佳成绩按车型、难度和圈数分别保存。</p><button class="primary" id="save">确认设置</button>')
  document.querySelectorAll('[data-setting]').forEach(b=>b.onclick=()=>{
    temp[b.dataset.setting]=Number(b.dataset.val)
    for(let btn of b.parentNode.children)btn.classList.toggle('selected',btn===b)
    audio.cue('select')
  })
  $('save').onclick=()=>{
    temp.mute=options.mute;options=temp;choose(options.model,true)
    resize();hidePanel();audio.cue('confirm')
  }
}
function pause(){
  if(!active())return
  release();prior=mode;setMode('pause');audio.update(race,mode,0)
  pausedPanel()
}
function pausedPanel(){
  panel('pause','比赛暂停','<div class="row">第 '+race.player.rank+' 名　·　第 '+race.player.lap+' / '+race.laps+' 圈<span>'+time(race.time)+'</span></div><button class="primary" id="continue">继续比赛</button><button class="alt" id="retry">重新发车</button><button class="alt" id="pauseHelp">操作说明</button><button class="alt" id="muteNow">'+(options.mute?'开启声音':'静音')+'</button><button class="alt" id="leave">返回选车</button>')
  $('continue').onclick=resume;$('pauseHelp').onclick=help;$('retry').onclick=start;$('leave').onclick=back;$('muteNow').onclick=toggleSound
}
function resume(){
  hidePanel();release();setMode(prior)
}
function finish(){
  release();setMode('finish');audio.update(race,mode,0);audio.cue('finish')
  const p=race.player,key=bestKey(),best=read(key),record=!best||p.finishTime<best
  if(record)write(key,p.finishTime)
  const rows=race.order.map(c=>{
    let info=c.finishTime===null?'距终点 '+Math.max(1,Math.round(track.length*race.laps-c.s))+' m':time(c.finishTime)
    return '<div class="row '+(c===p?'mine':'')+'"><b>'+c.rank+'　'+(c===p?'你':c.name.toUpperCase())+'</b><span>'+info+'</span></div>'
  })
  panel('finish',p.rank===1?'冠军！':'完赛 · 第 '+p.rank+' 名','<b class="finaltime">'+time(p.finishTime)+'</b><p class="note">'+(record?'刷新个人最佳':'个人最佳　'+time(best))+'　·　最快圈　'+time(Math.min(...p.lapTimes))+'</p>'+rows.join('')+'<button id="retry" class="primary">再赛一场</button><button id="leave" class="alt">返回选车</button>',false)
  $('retry').onclick=start;$('leave').onclick=back
}
function events(){
  addEventListener('resize',resize)
  addEventListener('blur',()=>{release();pause()})
  document.addEventListener('visibilitychange',()=>{if(document.hidden){release();pause()}})
  document.addEventListener('fullscreenchange',()=>{
    $('fullscreen').firstChild.firstChild.setAttribute('href',document.fullscreenElement?'#small':'#full')
    resize()
  })
  let tabbing=false
  addEventListener('pointerdown',()=>{tabbing=false;audio.unlock()},true)
  $('helpBtn').onclick=help;$('dismiss').onclick=dismiss
  $('overlay').onclick=e=>{if(e.target===$('overlay')&&modal!=='finish')dismiss()}
  $('settings').onclick=$('event').onclick=settings
  $('fullscreen').onclick=fullscreen;$('soundBtn').onclick=toggleSound
  $('start').onclick=start;$('pauseBtn').onclick=pause;$('camBtn').onclick=changeCamera
  $('view').onpointerdown=e=>{
    if(mode!=='garage'||modal)return
    drag={id:e.pointerId,x:e.clientX,a:stage.angle}
    $('view').setPointerCapture(e.pointerId)
  }
  $('view').onpointermove=e=>{
    if(drag?.id===e.pointerId)stage.angle=drag.a+(e.clientX-drag.x)/innerWidth*6.28
  }
  $('view').onlostpointercapture=()=>drag=null
  for(const btn of document.querySelectorAll('[data-drive]')){
    btn.onpointerdown=e=>{btn.setPointerCapture(e.pointerId);keys.add(btn.dataset.drive);btn.classList.add('down')}
    btn.onlostpointercapture=btn.onpointerup=btn.onpointercancel=()=>{btn.classList.remove('down');keys.delete(btn.dataset.drive)}
    btn.oncontextmenu=e=>e.preventDefault()
  }
  addEventListener('keydown',e=>{
    if(e.metaKey||e.ctrlKey||e.altKey)return
    const code=e.code
    if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(code))e.preventDefault()
    if(code==='Tab')tabbing=true
    if(e.repeat)return
    audio.unlock()
    if(code==='KeyM')return toggleSound()
    if(code==='KeyF')return fullscreen()
    if(code==='Escape'||code==='KeyP'){
      if(modal)dismiss()
      else if(active())pause()
      return
    }
    if(code==='Enter'||code==='NumpadEnter'){
      e.preventDefault()
      if(tabbing && document.activeElement instanceof HTMLButtonElement && document.activeElement.matches(':focus-visible') && (!modal||$('overlay').contains(document.activeElement)))return document.activeElement.click()
      if(modal==='settings')$('save').click()
      else if(modal==='pause')resume()
      else if(modal==='help')dismiss()
      else if(modal==='finish'||mode==='garage')start()
      return
    }
    if(modal)return
    if(mode==='garage'){
      if(code==='ArrowLeft'||code==='KeyA')choose(options.model-1)
      if(code==='ArrowRight'||code==='KeyD')choose(options.model+1)
      if(/^Digit[123]$/.test(code))choose(+code.slice(-1)-1)
    }else if(active()||mode==='loading'){
      if(code==='KeyC')changeCamera()
      if(code==='KeyR'&&mode==='race')race.resetPlayer()
      keys.add(code)
    }
  })
  addEventListener('keyup',e=>keys.delete(e.code))
}
function animate(now){
  const dt=prev?clamp((now-prev)/1000,0,.1):0
  prev=now
  if(mode==='garage'&&(drag||now-lastRender>=31)&&!document.hidden){
    stage.render(lastRender?(now-lastRender)/1000:0,innerWidth,innerHeight)
    lastRender=now
  }else if(active()){
    const cmd=input()
    if(mode==='countdown'){
      const last=Math.ceil(countdown)
      countdown-=dt
      if(countdown<=0){setMode('race');audio.cue('go')}
      else if(Math.ceil(countdown)!==last)audio.cue('tick')
    }else{
      acc+=dt
      while(acc>=fixed&&!race.finished){
        race.step(fixed,cmd)
        acc-=fixed
      }
    }
    world.render(race,dt,options.camera,keys.has('KeyB'),!options.quality,countdown)
    hud.draw(race,mode,countdown)
    audio.update(race,mode,dt,cmd.throttle)
    if(race.finished)finish()
  }
  requestAnimationFrame(animate)
}
function fail(e){
  console.error(e)
  $('loading').hidden=false
  $('status').textContent='无法启动 3D 画面。请使用支持 WebGL 2 的新版浏览器并开启硬件加速。'+(e?.message||'')
}
async function boot(){
  renderer=new T.WebGLRenderer({canvas:$('view'),alpha:true,antialias:true,powerPreference:'high-performance'})
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
  assets=await loadAssets(v=>$('bar').firstChild.style.width=v*88+'%')
  await document.fonts.ready
  track=new Track(assets)
  stage=new Stage(renderer,assets,options.model);resize()
  garage();updateAudio()
  hud=new HUD(track,px,time)
  stage.render(.02,innerWidth,innerHeight)
  $('view').addEventListener('webglcontextlost',()=>fail(new Error('图形上下文已丢失，请重新载入。')))
  events()
  $('loading').hidden=true;document.body.dataset.ready='yes'
  requestAnimationFrame(animate)
}
boot().catch(fail)
