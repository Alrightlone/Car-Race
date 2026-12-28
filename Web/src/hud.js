import {HELL} from './hell.js'
import {airWindow,onApproach} from './challenge.js'
import {clamp} from './track.js'
const $=id=>document.getElementById(id)
const lime='#d1ff36'
export class HUD{
  constructor(track,px,time){
    this.track=track;this.px=px;this.time=time
    this.ctx=$('minimap').getContext('2d')
    let path=this.path=new Path2D()
    track.points.forEach((p,i)=>{
      if(i%4!==0)return
      const [x,y]=this.at(p)
      path.lineTo(x,y)
    })
    path.closePath()
    this.rpms=[]
    $('tach').replaceChildren()
    for(let i=0;i<25;i++){
      const b=document.createElement('i')
      $('tach').appendChild(b);this.rpms.push(b)
    }
  }
  at(p){
    let [x,y]=this.px(p)
    return [x*4.35+17,y*4.35+10]
  }
  reset(){
    this.order='';this.gapsAt=0;this.lastAdvisory=0;this.prior=''
    $('count').textContent=''
    $('hint').hidden=true
    $('guide').hidden=false
    $('draft').textContent=''
    $('clean').hidden=true
    $('leaderboard').innerHTML=''
  }
  map(race){
    const ctx=this.ctx
    ctx.clearRect(0,0,480,460)
    ctx.lineCap='round';ctx.lineJoin='round'
    ctx.lineWidth=15;ctx.strokeStyle='rgba(1,4,7,.62)';ctx.stroke(this.path)
    ctx.lineWidth=6;ctx.strokeStyle='#ffffffcb';ctx.stroke(this.path)
    let [x,y]=this.at(this.track.points[0])
    ctx.fillStyle='#fff';ctx.fillRect(x-13,y-4,26,8)
    for(const z of race.zones){
      const [a,b]=this.at(this.track.pos(z.s,z.x))
      ctx.fillStyle=z.kind==='ramp'?'#ffad38':'#47eaff'
      ctx.fillRect(a-5,b-5,10,10)
    }
    const gate=race.cutGates[race.gateIndex]
    if(gate){
      const [x,y]=this.at(this.track.pos(gate.s))
      ctx.strokeStyle='#ff4e52';ctx.lineWidth=6
      ctx.beginPath();ctx.arc(x,y,15,0,7);ctx.stroke()
    }
    for(let c of race.cars.slice().reverse()){
      if(c.out)continue
      const [a,b]=this.at(this.track.pos(c.s))
      ctx.beginPath()
      if(c===race.player){
        ctx.save();ctx.translate(a,b);ctx.rotate(this.track.yaw(c.s)+c.heading)
        ctx.moveTo(0,-20);ctx.lineTo(13,14);ctx.lineTo(0,9);ctx.lineTo(-13,14);ctx.closePath();ctx.restore()
        ctx.fillStyle=lime
      }else{
        ctx.arc(a,b,8.4,0,Math.PI*2)
        ctx.fillStyle=c.rank===1?'#ff8341':'white'
      }
      ctx.lineWidth=3.4;ctx.strokeStyle='#10161c';ctx.stroke();ctx.fill()
    }
  }
  challenge(race,mode,countdown){
    const p=race.player,gate=race.cutGates[race.gateIndex]
    const count=8-2*race.gateIndex
    $('fieldSize').textContent='/ '+count
    $('gateHud').hidden=!race.cutGates.length
    if(race.cutGates.length){
      const through=gate?.passed.has(0)
      $('gateHud').classList.toggle('danger',!!gate&&!through&&p.rank>gate.keep)
      $('cutGoal').textContent=gate?through?'已晋级':'前 '+gate.keep+' 晋级':'两车决胜'
      const gap=(gate?.s??race.laps*race.track.length)-p.s
      $('cutMeters').textContent=through?'还剩 '+(gate.keep-gate.passed.size)+' 席':gap<1000?Math.max(0,Math.ceil(gap))+' m':(gap/1000).toFixed(2)+' km'
    }
    const launch=mode==='countdown'&&countdown<=.55
    const box=$('stuntHud'),meter=$('flightMeter'),touch=document.querySelector('#touch [data-drive="Space"]')
    const ready=p.air&&p.toLand<=airWindow&&!p.attempt
    touch.classList.toggle('armed',!!ready)
    $('count').classList.toggle('launch',!!(race.format&&launch))
    meter.hidden=!p.air
    let label='',kind='info'
    const event=race.effect
    if(race.format){
      if(mode==='countdown'){
        label=launch?'现在踩油门！':'「1」变绿时踩油门 · 弹射起步'
        if(launch)kind='win'
      }else if(p.air){
        kind=p.attempt>0||ready?'win':p.attempt<0?'miss':'ramp'
        const press=matchMedia('(pointer:coarse)').matches?'点漂移键':'按空格'
        label=p.attempt===1?'落地加速已锁定':p.attempt===-1?'过早 · 下次等绿条亮起':ready?'现在'+press:'等绿条亮起 · '+press
        meter.style.setProperty('--window',100*(1-airWindow/p.flightDuration)+'%')
        meter.firstChild.style.left=100*clamp(1-p.toLand/p.flightDuration)+'%'
      }else if(p.ramp){
        kind='ramp';label='准备飞跃'
      }else if(event&&race.time-event.at<1.25){
        kind=event.kind==='pad'?'pad':event.kind==='land'?'ramp':'win'
        label=event.kind==='start'?'弹射起步':event.kind==='pad'?'冲刺加速':event.kind==='perfect'?'完美落地 · '+event.metres+' m  ＋16% 氮气':'飞跃 '+event.metres+' m'
      }else if(race.time-race.qualifiedAt<1.7){
        kind='win';label='晋级成功'
      }else{
        const z=onApproach(race,p)
        const gap=z&&z.s+(p.lap-1)*race.track.length-p.s
        if(z&&gap>4&&p.v>14){
          const left=z.x<0
          kind=z.kind
          label=kind==='ramp'?(left?'左侧跳台　右侧加速':'左侧加速　右侧跳台'):(left?'左侧冲刺带':'右侧冲刺带')
          label+=' · '+Math.round(gap)+' m'
        }
      }
    }
    box.hidden=!label
    if(label){box.dataset.kind=kind;$('stuntText').textContent=label}
    return !!label
  }
  draw(race,mode,countdown){
    const p=race.player
    let left=false,right=false
    if(document.body.dataset.view==='1'&&!document.body.classList.contains('rear')){
      for(let i=1;i<race.cars.length;i++){
        const c=race.cars[i],d=race.gap(p,c),x=c.x-p.x
        if(c.out||c.finishTime!=null||d>1.7||d< -6.4||Math.abs(x)>4.9||Math.abs(x)<1.2)continue
        if(x<0)left=true
        else right=true
      }
    }
    $('blindL').hidden=!left;$('blindR').hidden=!right
    $('sector').textContent=this.track.section(Math.max(0,p.s))
    $('attribution').hidden=!this.track.campus
    $('speed').textContent=Math.round(p.v*3.6)
    $('place').textContent=p.rank
    $('gearNum').textContent=p.gear
    $('timer').textContent=this.time(race.time)
    $('lap').textContent='第 '+p.lap+' / '+race.laps+' 圈'
    $('progress').style.width=clamp(p.s/this.track.length/race.laps)*100+'%'
    $('charge').style.width=Math.round(p.boost*100)+'%'
    $('nitro').classList.toggle('live',p.boosting)
    $('vignette').classList.toggle('pushing',p.boosting||p.pulse>0)
    $('vignette').style.setProperty('--impact',p.impact.toFixed(2))
    this.rpms.forEach((el,i)=>el.classList.toggle('on',i/25<p.rpm/8200))
    const live=race.order.filter(c=>!c.out)
    const leader=live.map(c=>c.id).join('')
    if(leader!==this.order){
      this.order=leader
      let start=clamp(p.rank-3,0,Math.max(0,live.length-5))
      $('leaderboard').innerHTML=live.slice(start,start+5).map(c=>'<div class="'+(c===p?'active':'')+'"><b>'+c.rank+'</b>'+c.name.toUpperCase()+'<small></small></div>').join('')
    }
    if(race.time>=this.gapsAt || this.refreshedOrder!==leader){
      this.refreshedOrder=leader;this.gapsAt=race.time+.14
      const first=clamp(p.rank-3,0,Math.max(0,live.length-5))
      document.querySelectorAll('#leaderboard small').forEach((el,i)=>{
        const c=live[first+i]
        if(c===p)return
        let m=Math.round(Math.abs(c.s-p.s))
        // Warn only about the driver fighting for our place, not lapped traffic.
        const chase=race.difficulty===HELL&&mode==='race'&&
          c.rank===p.rank+1&&c.finishTime===null&&m<25&&c.v>p.v+1
        el.parentElement.classList.toggle('closing',chase)
        el.textContent=c.finishTime?'FIN':(c.s>p.s?'+':'−')+(m>=1000?(m/1000).toFixed(1)+'k':m+'m')
      })
    }
    let word=mode==='countdown'?Math.max(1,Math.ceil(countdown)):race.time<.78?'GO!':''
    if(word!==this.prior){
      this.prior=word
      $('count').textContent=word
      $('count').classList.toggle('go',word==='GO!')
      if(word)$('count').animate([{transform:'translate(-50%,-50%) scale(1.4)',opacity:0},{transform:'translate(-50%,-50%) scale(1)',opacity:1}],{duration:145,easing:'ease-out'})
    }
    $('guide').hidden=race.time>4.5
    const alert=this.challenge(race,mode,countdown)
    const reward=!alert&&race.time-race.cleanPassAt<1.22
    $('clean').hidden=!reward
    $('draft').textContent=reward||alert?'':p.boosting?'氮气加速':Math.abs(p.drift)>.13?'漂移充能':p.slipstream>.25?'尾流充能':''
    if(race.time>=this.lastAdvisory){
      this.lastAdvisory=race.time+.095
      const a=race.advice(),urgent=p.v*p.v>(a.speed/3.6)**2+25*a.distance
      const show=!!a.direction&&a.speed<262&&p.v>10
      $('hint').hidden=!show
      if(show){
        $('hint').classList.toggle('brake',urgent)
        $('hint').firstChild.style.transform='scaleX('+a.direction+')'
        $('advice').innerHTML='<b>'+a.speed+' <small>KM/H</small></b>'+(urgent?'减速':a.distance>12?a.distance+' m':'入弯')
      }
    }
    this.map(race)
  }
}
