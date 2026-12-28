import * as T from 'three'
import {campusScene} from './campus.js'
import {loadAssets,loadCampus,warmCampus} from './assets.js'
import {garageCars,finishes,palette} from './finishes.js'
import {Stage} from './stage.js'
import {locations,destinationTrack} from './destinations.js'
import {World} from './world.js'
import {Track,clamp} from './track.js'
import {formats,formatIds,attempt,launchBoost} from './challenge.js'
import {difficulties,difficultyIds,HELL} from './hell.js'
import {Race,specs} from './race.js'
import {Guide} from './guide.js'
import {HUD} from './hud.js'
import {GameAudio} from './audio.js'

const $=id=>document.getElementById(id)
const audio=new GameAudio()
let options={format:1,line:1,model:0,paint:0,course:0,evening:2,difficulty:1,laps:1,quality:matchMedia("(pointer:coarse)").matches?0:1,mute:false,camera:1}
function read(k){try{return JSON.parse(localStorage.getItem('mistline.v1.'+k))}catch{return null}}
function write(k,v){try{localStorage.setItem('mistline.v1.'+k,JSON.stringify(v))}catch{}}
Object.assign(options,read('config')||{})
const cameras=['跟车','驾驶席','远景','车头']
const shortcut=new URLSearchParams(location.search)
const difficultyId=difficultyIds.indexOf(shortcut.get('difficulty'))
if(difficultyId>=0)options.difficulty=difficultyId
if(!Number.isInteger(options.difficulty)||!difficulties[options.difficulty])options.difficulty=1
const requestedLaps=shortcut.get('laps')
if(/^[1-9]\d{0,2}$/.test(requestedLaps))options.laps=Number(requestedLaps)
const formatId=formatIds.indexOf(shortcut.get('mode'))
if(formatId>=0)options.format=formatId
if(!Number.isInteger(options.format)||!formats[options.format])options.format=1
const carId=garageCars.findIndex(c=>c.id===shortcut.get('car'))
const paintId=finishes.findIndex(c=>c.id===shortcut.get('paint'))
if(carId>=0)options.model=carId
if(paintId>=0)options.paint=paintId
if(!Number.isInteger(options.model)||!specs[options.model])options.model=0
if(!Number.isInteger(options.paint)||!finishes[options.paint])options.paint=0
if(!Number.isInteger(options.laps)||options.laps<1||options.laps>999)options.laps=1
const direct=locations.findIndex(loc=>loc.id===shortcut.get('track'))
if(direct>=0)options.course=direct
if(!locations[options.course])options.course=0
if(shortcut.get('view')==='driver')options.camera=1
if(shortcut.get('view')==='chase')options.camera=0
function persist(){write('config',options)}
function time(t){
  if(t==null)return '--:--.---'
  let ms=Math.round(t*1000),n=v=>String(v).padStart(2,'0')
  return n(Math.floor(ms/60000))+':'+n(Math.floor(ms/1000)%60)+'.'+String(ms%1000).padStart(3,'0')
}
const bestKey=()=>[['yungu-gp-best','best'][options.course]||locations[options.course].id+'-best',options.laps,options.difficulty,options.model].join('-')+(options.format?'-'+formatIds[options.format]:'')
let stage,world,renderer,track,assets,race,guide
function resize(){
  let scale=Math.min(devicePixelRatio, (options.quality?2070:1350)/innerWidth,(options.quality?1270:813)/innerHeight)
  renderer.setPixelRatio(scale);renderer.setSize(innerWidth,innerHeight,false)
}
function paintCar(style,quiet=false){
  options.paint=style
  stage.cars[options.model].setPaint(style)
  $('paintName').textContent=finishes[style].name
  Array.from($('paints').children).forEach((button,i)=>{
    const colors=palette(options.model,i)
    button.setAttribute('aria-pressed',i===style)
    button.style.setProperty('--base',colors.base)
    button.style.setProperty('--stripe',colors.second||colors.base)
    button.style.setProperty('--trim',i?colors.trim:colors.base)
  })
  if(!quiet){persist();audio.cue('select')}
}
function centerCard(smooth){
  const row=$('choices'),card=row.children[options.model]
  if(!card||!row.clientWidth)return
  row.scrollTo({left:card.offsetLeft+(card.offsetWidth-row.clientWidth)*.5,behavior:smooth?'smooth':'instant'})
}
function choose(n,quiet=false){
  n=(n+specs.length)%specs.length
  options.model=n;persist()
  if(!quiet){stage.select(n);audio.cue('select')}
  paintCar(options.paint,true)
  const spec=specs[n],parts=spec.name.toUpperCase().split(' ')
  $('carName').innerHTML=parts.length===1?parts[0]:parts[0]+' <i>'+parts[1]+'</i>'
  $('serial').textContent=String(n+1).padStart(2,'0')
  $('type').innerHTML=garageCars[n].type.split(' · ').join('<i></i>')
  $('top').textContent=spec.top;$('grip').textContent=spec.grip;$('accel').textContent=spec.accel.toFixed(1)
  document.querySelectorAll('.meter i').forEach((e,i)=>e.style.width=([spec.top/356,(5.5-spec.accel)/3.2,spec.grip/100][i]*100)+'%')
  document.querySelectorAll('.choice').forEach((e,i)=>e.setAttribute('aria-pressed',i===n))
  centerCard(!quiet)
  $('best').textContent=time(read(bestKey()))
  $('formatTitle').textContent=formats[options.format]
  document.body.dataset.difficulty=difficultyIds[options.difficulty]
  $('details').innerHTML=(track.length/1000).toFixed(2)+' KM　·　'+options.laps+' 圈　·　<span>'+difficulties[options.difficulty]+'</span>'
}

const tracks=[],worlds=[]
const skies=['晴日','蓝调夜景','雨后暖阳']
function setLight(){
  stage.circuit(track.campus,options.evening,track.destination)
  $('cycleSky').hidden=!track.campus
  $('skyName').textContent=skies[options.evening]
  $('cycleSky').querySelector('use').setAttribute('href',['#clearSky','#lateSky','#wetSky'][options.evening])
}
function cycleSky(){
  if(!track.campus||modal||mode==='loading')return
  if(mode==='tour'){guide.cycle();return}
  if(!active()&&mode!=='garage')return
  options.evening=[2,0,1][options.evening]
  if(world&&world.track===track){
    world.evening=options.evening===1;world.after=options.evening===2
  }
  setLight();persist();audio.cue('select')
}
function setCourse(){
  track=tracks[options.course]
  setLight()
  $('trackName').textContent=locations[options.course].name
  $('edition').textContent=locations[options.course].location
  syncSeat()
  document.body.dataset.campus=String(track.campus)
  $('visit').hidden=!track.campus
  if(track.campus&&document.body.dataset.ready==='yes')warmCampus()
  hud=new HUD(track,track.map,time)
  const px=track.map
  $('outline').querySelector('path').setAttribute('d','M'+track.points.filter((_,i)=>i%6===0).map(p=>px(p).join(',')).join('L')+'Z')
 }
function garage(){
  setCourse()
  $('totalCars').textContent=String(specs.length).padStart(2,'0')
  $('previousCar').onclick=()=>choose(options.model-1)
  $('nextCar').onclick=()=>choose(options.model+1)
  finishes.forEach((finish,i)=>{
    const b=document.createElement('button')
    b.title=finish.name;b.setAttribute('aria-label',finish.name)
    b.innerHTML='<i></i><span>'+finish.short+'</span>'
    b.onclick=()=>{b.blur();paintCar(i)}
    $('paints').appendChild(b)
  })
  specs.forEach((spec,i)=>{
    const b=document.createElement('button')
    b.title=spec.name+' · '+garageCars[i].type+' ('+(i+1)+')'
    b.className='choice';b.innerHTML='<img alt="" src="'+stage.previews[i]+'"><b>'+spec.name.toUpperCase()+'</b><svg><use href="#check"/></svg>'
    b.onclick=()=>{b.blur();choose(i)}
    $('choices').appendChild(b)
  })
  choose(options.model,true)
}
let mode='garage',prior='race',modal='',hud
let launchPress=Infinity
let countdown=0,acc=0,prev=0,lastRender=0,drag=null,lookFinger=null
const keys=new Set(),fixed=1/120
const active=()=>mode==='race'||mode==='countdown'
const input=()=>({
  throttle:+(keys.has('KeyW')||keys.has('ArrowUp')),
  brake:+(keys.has('KeyS')||keys.has('ArrowDown')),
  steer:+(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft')),
  drift:keys.has('Space'),boost:keys.has('ShiftLeft')||keys.has('ShiftRight')
})
function setMode(m){
  if(mode==='tour'&&m!=='tour')guide.close()
  mode=m;document.body.dataset.mode=m
  $('tour').hidden=m!=='tour'
  $('garage').hidden=m!=='garage'
  $('hud').hidden=!active()
  lastRender=prev=0
}
function release(){
  keys.clear();drag=null;lookFinger=null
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
function syncSeat(){
  document.body.dataset.view=String(options.camera)
  $('currentSeat').textContent=cameras[options.camera]
}
function changeCamera(quick=false){
  options.camera=quick?(options.camera===1?0:1):[1,3,0,2][options.camera]
  syncSeat();persist()
}
function changeTrack(delta){
  options.course=(options.course+delta+tracks.length)%tracks.length
  setCourse();choose(options.model,true);audio.cue('select')
}
function back(){
  release();hidePanel();setMode('garage')
  choose(options.model,true);race=null;resize()
  stage.render(0,innerWidth,innerHeight)
  audio.update(null,mode,0)
}
const nextFrame=()=>new Promise(r=>requestAnimationFrame(r))
async function start(origin){
  if(mode==='loading')return
  document.body.classList.remove('rear')
  release();hidePanel();audio.cue('confirm')
  setMode('loading')
  $('loading').hidden=false

  const loadingImage=assets.images['preview'+options.course]||assets.images.aerial
  $('loadcampus').style.backgroundImage='url("'+loadingImage.image.src+'")'
  $('bar').firstChild.style.width='4%'
  $('status').textContent='准备发车 · 8 辆赛车'
  await nextFrame();await nextFrame()
  try{

    if(world&&world.track!==track){
      if(world.campus){guide=null;$('stations').replaceChildren();$('routeVis').onclick=$('toggleTime').onclick=null}
      worlds[tracks.indexOf(world.track)]=null
      world.dispose()
    }
    world=worlds[options.course]
    if(track.campus){
      const hd=!!options.quality
      $('status').textContent='载入西湖大学 · 云谷校区'
      const files=await loadCampus(hd,v=>{
        $('status').textContent='载入云谷校区　'+Math.round(v*100)+'%'
        $('bar').firstChild.style.width=4+v*77+'%'
      })
      $('status').textContent='准备发车 · 学术环'
      $('bar').firstChild.style.width='89%'
      await nextFrame()
      if(!world)world=new World(renderer,track,assets,await campusScene(renderer,files,hd,track,assets.images))
      else if(hd)await world.campus.detail()
      world.evening=options.evening===1;world.after=options.evening===2
      world.showLine=!!options.line
    }else if(!world){
      const loc=locations[options.course]
      $('status').textContent='准备发车 · '+loc.name
      if(!assets.heights)await loadAssets(v=>$('bar').firstChild.style.width=5+v*42+'%','valley',assets)
      if(track.destination&&window.SITE[loc.id]&&!assets[loc.id+'Ready']){
        await loadAssets(v=>$('bar').firstChild.style.width=47+v*48+'%',loc.id,assets)
        assets[loc.id+'Ready']=true
      }
      track.heights=assets.heights
      world=new World(renderer,track,assets)
    }
    world.showLine=!!options.line
    worlds[options.course]=world
    if(origin==='tour'&&track.campus){
      guide??=new Guide(world)
      guide.hd=!!options.quality;guide.open()
      setMode('tour');guide.draw(0)
      $('loading').hidden=true
      return
    }
    $('bar').firstChild.style.width='100%'
    launchPress=Infinity
    race=new Race(track,options.model,options.difficulty,options.laps,options.format,Math.floor(Math.random()*10))
    world.reset(race,options.paint);hud.reset()
    world.render(race,0,options.camera,false,!options.quality,3)
    acc=0;countdown=3;audio.cue('tick')
    setMode('countdown');hud.draw(race,mode,countdown)
    $('loading').hidden=true
    if(document.hidden)pause()
  }catch(e){
    console.error(e);$('loading').hidden=true;back()
    panel('retry-load','赛道加载中断','<p class="note">请检查连接，或在设置中选择流畅画质再试。</p><button id="retry" class="primary">重新载入</button><button class="alt" id="loadSettings">赛事设置</button>')
    $('retry').onclick=start;$('loadSettings').onclick=settings
  }
}
function help(){
  const rows=[
    ['车库选车 / 切换涂装','1–7','Z'],['车库切换赛制','X'],['加速 / 刹车','W','S','↑','↓'],['左转 / 右转','A','D','←','→'],['漂移 / 空中锁定落地加速','空格'],['氮气加速','Shift'],
    ['切换视角 / 按住后视','C','B'],['驾驶席 / 跟车','V'],['按住向左 / 右看','Q','E'],['过弯引导线','G'],['回到路中','R'],['暂停 / 继续','Esc','P'],['切换校园光景','T'],['静音 / 全屏','M','F']
  ]
  panel('help','操作说明',rows.map(([s,...keys])=>'<div class="row">'+s+'<span>'+keys.map(k=>'<kbd>'+k+'</kbd>').join('')+'</span></div>').join('')+
    '<p class="note">飞跃竞速和淘汰赛中，倒计时「1」变绿时按住油门可弹射起步。走橙色跳台，落地前绿条亮起时点一次空格或触屏漂移键，可获得瞬间加速和 16% 氮气。青色加速带直接提速。淘汰赛每过一道红门淘汰两名，最后两车决胜。</p><p class="note">驾驶席拖动前窗可环视。尾流和漂移都可充能。在飞跃竞速、淘汰赛及雾岭以外的经典竞速中，无碰撞超车并领先 5 米可补充 10% 氮气，每名对手每圈一次。引导箭头变红时减速，出弯后再加速。</p><button id="ok" class="primary">知道了</button>')
  $('ok').onclick=dismiss
}
function settings(){
  const choices=[['course','赛道',locations.map(loc=>loc.name)],['format','赛制',formats],['evening','校园光景',skies],['difficulty','对手难度',difficulties],['laps','比赛圈数',['1 圈','2 圈','3 圈']],['camera','起跑视角',cameras],['line','过弯引导线',['关闭','开启']],['quality','画质',['流畅','高清']]]
  let temp={...options}
  panel('settings','赛事设置','<div id="raceConfig">'+choices.map(([k,name,c])=>'<div class="option" id="config-'+k+'"><p>'+name+'</p><div>'+c.map((word,i)=>{
    const val=k==='laps'?i+1:i
    if(k==='course'){
      const pic=assets.images['preview'+i]||assets.images.aerial
      return '<button data-setting="course" data-val="'+i+'" class="route-card '+(i===temp.course?'selected':'')+'"><img alt="" src="'+pic.image.src+'"><span>'+locations[i].code+'</span><b>'+word+'</b><small>'+(tracks[i].length/1000).toFixed(2)+' KM</small><svg><use href="#check"/></svg></button>'
    }
    return '<button data-setting="'+k+'" data-val="'+val+'" class="'+(val===temp[k]?'selected':'')+'">'+word+'</button>'
  }).join('')+'</div></div>').join('')+'</div><p class="note" id="courseInfo"></p><button class="primary" id="save">确认设置</button>')
  $('config-format').insertAdjacentHTML('beforeend','<small id="formatHelp"></small>')
  const levels=$('config-difficulty')
  const hellButton=levels.querySelector('[data-val="'+HELL+'"]')
  hellButton.classList.add('inferno')
  levels.querySelector('p').insertAdjacentHTML('beforeend','<span id="hellInfo" hidden></span>')
  hellButton.setAttribute('aria-describedby','hellInfo')
  const lapRow=$('config-laps')
  lapRow.querySelector('p').innerHTML='<label for="lapInput">比赛圈数</label> <span id="lapHelp">自定义 1–999 圈</span>'
  lapRow.lastElementChild.insertAdjacentHTML('beforeend',`
    <div class="stepper">
      <button id="less" aria-label="减少一圈">−</button>
      <input id="lapInput" type="number" min="1" max="999" step="1" inputmode="numeric" required aria-label="自定义圈数" aria-describedby="lapHelp" value="${temp.laps}">
      <button id="more" aria-label="增加一圈">+</button>
    </div>`)
  const field=$('lapInput')
  function syncLaps(){
    const valid=field.validity.valid&&Number.isInteger(field.valueAsNumber)
    temp.laps=valid?field.valueAsNumber:null
    field.setAttribute('aria-invalid',!valid)
    $('lapHelp').textContent=valid?'自定义 1–999 圈':'请输入 1–999 的整数'
    $('less').disabled=temp.laps===1
    $('more').disabled=temp.laps===999
    for(let b of lapRow.querySelectorAll('[data-val]'))b.classList.toggle('selected',Number(b.dataset.val)===temp.laps)
    describe()
  }
  field.oninput=syncLaps
  field.onfocus=()=>field.select()
  function adjust(delta){
    field.value=clamp((temp.laps??options.laps)+delta,1,999)
    syncLaps();audio.cue('select')
  }
  $('less').onclick=()=>adjust(-1)
  $('more').onclick=()=>adjust(1)
  function describe(){
    const circuit=tracks[temp.course]
    $('hellInfo').hidden=temp.difficulty!==HELL
    $('hellInfo').textContent=temp.format?'弹射起步 · 贴身反超 · 冲刺抢位':'极限制动 · 贴身反超 · 冲刺抢位'
    for(const button of levels.querySelectorAll('button')){
      button.setAttribute('aria-pressed',Number(button.dataset.val)===temp.difficulty)
    }
    $('formatHelp').textContent=[
      '无跳台和加速带。把握刹车点，利用尾流和氮气抢位。',
      '橙色跳台飞跃，绿条亮起时轻点空格或漂移键加速落地。青色加速带直接提速。',
      '跳台和加速带开放。三道红门依次取前 6、4、2 名，剩下两车冲线决胜。'
    ][temp.format]
    $('config-line').hidden=!circuit.gp
    $('config-evening').hidden=!circuit.campus
    const loc=locations[temp.course]
    const distance=temp.laps?'　·　全程 '+(circuit.length*temp.laps/1000).toFixed(2)+' km':''
    $('courseInfo').textContent=loc.tag+'　·　'+loc.detail+'　·　8 车同场'+distance
  }
  syncLaps()
  document.querySelectorAll('[data-setting]').forEach(b=>b.onclick=()=>{
    if(b.dataset.setting==='laps'){
      field.value=b.dataset.val;syncLaps()
    }else{
      temp[b.dataset.setting]=Number(b.dataset.val);describe()
      for(let btn of b.parentNode.children)btn.classList.toggle('selected',btn===b)
    }
    audio.cue('select')
  })
  $('save').onclick=()=>{
    syncLaps()
    if(!temp.laps){field.focus();return}
    temp.mute=options.mute;options=temp;setCourse();choose(options.model,true)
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
  const p=race.player,key=bestKey(),best=read(key)
  release();setMode('finish');audio.update(race,mode,0);audio.cue(p.out?'out':'finish')
  const record=!p.out&&p.finishTime!==null&&(!best||p.finishTime<best)
  if(record)write(key,p.finishTime)
  const rows=race.order.map(c=>{
    const info=c.out?'第 '+c.out+' 道门淘汰':c.finishTime===null?'距终点 '+Math.max(1,Math.round(track.length*race.laps-c.s))+' m':time(c.finishTime)
    return '<div class="row '+(c===p?'mine':'')+'"><b>'+c.rank+'　'+(c===p?'你':c.name.toUpperCase())+'</b><span>'+info+'</span></div>'
  })
  const note=p.out?'第 '+p.out+' 道门仅前 '+race.cutGates[p.out-1].keep+' 名晋级':
    (record?'刷新个人最佳':'个人最佳　'+time(best))+'　·　最快圈　'+time(Math.min(...p.lapTimes))
  const title=p.out?'遭淘汰 · 第 '+p.rank+' 名':p.rank===1?'冠军！':'完赛 · 第 '+p.rank+' 名'
  const result=p.out?'<b class="knocked">已跑 '+(Math.max(0,p.s)/1000).toFixed(2)+' KM</b>':'<b class="finaltime">'+time(p.finishTime)+'</b>'
  const stats=race.format?'<p class="note">完美落地 '+p.perfect+' / '+p.jumps+'　·　最远飞跃 '+Math.round(p.longest)+' m　·　加速带 '+p.pads+' 次</p>':''
  let margin=''
  if(race.difficulty===HELL&&!p.out){
    const rival=race.order[p.rank===1?1:0]
    const delta=rival.finishTime===null
      ?Math.max(0,track.length*race.laps-rival.s).toFixed(1)+' m'
      :Math.abs(p.finishTime-rival.finishTime).toFixed(3)+' s'
    margin='<p class="duelMargin">'+(p.rank===1?'领先亚军':'落后冠军')+' '+rival.name.toUpperCase()+'　'+delta+'</p>'
  }
  panel('finish',(race.difficulty===HELL?'地狱 · ':'')+title,result+margin+'<p class="note">'+note+(track.gp||race.format?'　·　干净超车 '+race.cleanPasses+' 次':'')+'</p>'+stats+rows.join('')+'<button id="retry" class="primary">再赛一场</button><button id="leave" class="alt">返回选车</button>',false)
  $('retry').onclick=start;$('leave').onclick=back
}
function press(code){
  if(!keys.has(code)){
    if(mode==='countdown'&&!keys.has('KeyW')&&!keys.has('ArrowUp')&&(code==='KeyW'||code==='ArrowUp'))launchPress=countdown
    if(mode==='race'&&code==='Space')attempt(race.player)
  }
  keys.add(code)
}
function events(){
  addEventListener('resize',()=>{resize();centerCard(false)})
  addEventListener('blur',()=>{release();pause()})
  document.addEventListener('visibilitychange',()=>{if(document.hidden){release();pause()}})
  document.addEventListener('fullscreenchange',()=>{
    $('fullscreen').firstChild.firstChild.setAttribute('href',document.fullscreenElement?'#small':'#full')
    resize()
  })
  let tabbing=false
  addEventListener('pointerdown',()=>{tabbing=false;audio.unlock()},true)
  $('cycleSky').onclick=cycleSky
  $('routes').onclick=settings
  $('seat').onclick=()=>{changeCamera();audio.cue('select')}
  $('visit').onclick=()=>start('tour')
  $('tourStart').onclick=start;$('tourBack').onclick=back
  $('view').onwheel=e=>{
    if(mode!=='tour')return
    e.preventDefault()
    guide.zoom=clamp(guide.zoom*Math.exp(e.deltaY*.0014),.18,1.65)
  }
  $('credits').onclick=()=>{
    panel('credits','素材署名',`<h3>赛车</h3>
    <p class="note"><a href="https://sketchfab.com/3d-models/lamborghini-gallardo-2010-ff0eb2242d0e42eb8b7034b4db639e56" target="_blank" rel="noopener">Lamborghini Gallardo 2010</a> · Artem P<br>
    <a href="https://threejs.org/examples/webgl_materials_car.html" target="_blank" rel="noopener">Ferrari 458 Italia</a> · vicent091036，经 Three.js 示例提供。</p>
    <p class="note">两款模型按 <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a> 使用。经 Blender 优化网格、材质、轮组和灯光。驾驶舱通用，性能为游戏设定。车款与主题涂装均为非官方制作。</p>
    <h3>云谷校区</h3><p class="note">校园模型来自 <a href="https://github.com/Tesla-SHT/westlake-yungu-3d" target="_blank" rel="noopener">Open Campus 3D · Yungu Campus</a>，由 Tesla-SHT 发布。建筑和水系保留原模型布局。比赛时临时加宽路面、跨越水岸并隐藏占道绿化与设施。全景中可查看校园原貌。</p>
    <p class="note">校园场景与渲染图按 <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a> 共享。地图 © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>，ODbL 1.0。Contains modified Copernicus Sentinel data 2026. Terrain from Mapzen / Tilezen.</p>
    <p class="note">校园为非官方重建，尺寸含估算。仅作虚拟游戏，未经学校背书。<a href="https://github.com/Alrightlone/Car-Race/tree/main/Web/campus" target="_blank" rel="noopener">素材与授权</a></p><button class="primary" id="ok">返回车库</button>`)
    $('ok').onclick=dismiss
  }
  $('helpBtn').onclick=help;$('dismiss').onclick=dismiss
  $('overlay').onclick=e=>{if(e.target===$('overlay')&&modal!=='finish')dismiss()}
  $('settings').onclick=$('event').onclick=settings
  $('fullscreen').onclick=fullscreen;$('soundBtn').onclick=toggleSound
  $('start').onclick=start;$('pauseBtn').onclick=pause;$('camBtn').onclick=()=>changeCamera()
  $('view').onpointerdown=e=>{
    if(mode==='tour')return guide.down(e)
    if(active()&&options.camera===1){
      lookFinger={id:e.pointerId,origin:e.clientX,amount:0}
      $('view').setPointerCapture(e.pointerId)
      return
    }
    if(mode!=='garage'||modal)return
    drag={id:e.pointerId,x:e.clientX,a:stage.angle}
    $('view').setPointerCapture(e.pointerId)
  }
  $('view').onpointermove=e=>{
    if(mode==='tour')return guide.move(e)
    if(lookFinger?.id===e.pointerId){
      lookFinger.amount=clamp((lookFinger.origin-e.clientX)/(innerWidth*.22),-1,1)
    }
    if(drag?.id===e.pointerId)stage.angle=drag.a+(e.clientX-drag.x)/innerWidth*6.28
  }
  $('view').onlostpointercapture=e=>{drag=null;if(lookFinger?.id===e.pointerId)lookFinger=null;if(guide)guide.up(e)}
  for(const btn of document.querySelectorAll('[data-drive]')){
    btn.onpointerdown=e=>{btn.setPointerCapture(e.pointerId);press(btn.dataset.drive);btn.classList.add('down')}
    btn.onlostpointercapture=btn.onpointerup=btn.onpointercancel=()=>{btn.classList.remove('down');keys.delete(btn.dataset.drive)}
    btn.oncontextmenu=e=>e.preventDefault()
  }
  addEventListener('keydown',e=>{
    if(e.metaKey||e.ctrlKey||e.altKey)return
    const code=e.code
    if(e.target instanceof HTMLInputElement){
      if(code==='Escape')dismiss()
      if(code==='Enter'||code==='NumpadEnter'){e.preventDefault();if(!e.repeat)$('save').click()}
      return
    }
    if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(code))e.preventDefault()
    if(code==='Tab')tabbing=true
    if(e.repeat)return
    audio.unlock()
    if(code==='KeyT')return cycleSky()
    if(mode==='tour'){
      if(code==='Escape')back()
      if(code==='ArrowLeft')guide.select(guide.i-1)
      if(code==='ArrowRight')guide.select(guide.i+1)
      if(code==='Enter'){e.preventDefault();start()}
      return
    }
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
      else if(modal==='help'||modal==='credits')dismiss()
      else if(modal==='finish'||mode==='garage')start()
      return
    }
    if(modal)return
    if(code==='KeyV'&&(mode==='garage'||active()))return changeCamera(true)
    if(mode==='garage'){
      if(code==='KeyC')changeCamera()
      if(code==='BracketLeft')changeTrack(-1)
      if(code==='BracketRight')changeTrack(1)
      if(code==='ArrowLeft'||code==='KeyA')choose(options.model-1)
      if(code==='ArrowRight'||code==='KeyD')choose(options.model+1)
      if(/^Digit[1-7]$/.test(code))choose(+code.slice(-1)-1)
      if(code==='KeyX'){options.format=(options.format+1)%formats.length;choose(options.model,true);audio.cue('select')}
      if(code==='KeyZ')paintCar((options.paint+1)%finishes.length)
    }else if(active()||mode==='loading'){
      if(code==='KeyC')changeCamera()
      if(code==='KeyG'&&track.gp&&active()){
        options.line=1-options.line
        world.showLine=!!options.line
        persist()
      }
      if(code==='KeyR'&&mode==='race')race.resetPlayer()
      press(code)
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
  }else if(mode==='tour'&&now-lastRender>=30){
    guide.draw(lastRender?(now-lastRender)*.001:0);lastRender=now
  }else if(active()){
    const cmd=input()
    if(mode==='countdown'){
      const last=Math.ceil(countdown)
      countdown-=dt
      if(countdown<=0){
        setMode('race');audio.cue('go')
        if(race.format&&cmd.throttle&&launchPress<=.55){
          launchBoost(race.player)
          race.effect={kind:'start',at:0}
        }
      }
      else if(Math.ceil(countdown)!==last)audio.cue('tick')
    }else{
      acc+=dt
      while(acc>=fixed&&!race.finished){
        race.step(fixed,cmd)
        acc-=fixed
      }
    }
    const rear=keys.has('KeyB'),glance=lookFinger?.amount??(Number(keys.has('KeyE'))-Number(keys.has('KeyQ')))
    document.body.classList.toggle('rear',rear)
    world.render(race,dt,options.camera,rear,!options.quality,countdown,glance)
    hud.draw(race,mode,countdown)
    audio.update(race,mode,dt,cmd.throttle)
    if(race.finished)finish()
  }
  requestAnimationFrame(animate)
}
function fail(e){
  console.error(e)
  $('loading').hidden=false
  $('status').textContent='无法载入游戏，请检查连接和浏览器的 WebGL 2 支持。'+(e?.message||'')
  const retry=document.createElement('button');retry.className='primary';retry.textContent='重新载入';retry.onclick=()=>location.reload();$('loading').append(retry)
}
async function boot(){
  renderer=new T.WebGLRenderer({canvas:$('view'),alpha:true,antialias:true,powerPreference:'high-performance'})
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
  assets=await loadAssets(v=>$('bar').firstChild.style.width=v*88+'%')
  await document.fonts.ready
  tracks.push(new Track({route:assets.campus}),new Track(assets),...locations.slice(2).map(destinationTrack))
  stage=new Stage(renderer,assets,options.model);resize()
  garage();updateAudio()
  stage.render(.02,innerWidth,innerHeight)
  $('view').addEventListener('webglcontextlost',()=>fail(new Error('图形上下文已丢失，请重新载入。')))
  events()
  if(track.campus)warmCampus()
  $('loading').hidden=true;document.body.dataset.ready='yes'
  requestAnimationFrame(animate)
}
boot().catch(fail)
