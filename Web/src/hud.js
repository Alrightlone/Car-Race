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
    for(let c of race.cars.slice().reverse()){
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
  draw(race,mode,countdown){
    const p=race.player
    let left=false,right=false
    if(document.body.dataset.view==='1'&&!document.body.classList.contains('rear')){
      for(let i=1;i<race.cars.length;i++){
        const c=race.cars[i],d=race.gap(p,c),x=c.x-p.x
        if(c.finishTime!=null||d>1.7||d< -6.4||Math.abs(x)>4.9||Math.abs(x)<1.2)continue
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
    $('vignette').classList.toggle('pushing',p.boosting)
    $('vignette').style.setProperty('--impact',p.impact.toFixed(2))
    this.rpms.forEach((el,i)=>el.classList.toggle('on',i/25<p.rpm/8200))
    const leader=race.order.map(c=>c.id).join('')
    if(leader!==this.order){
      this.order=leader
      let start=clamp(p.rank-3,0,3)
      $('leaderboard').innerHTML=race.order.slice(start,start+5).map(c=>'<div class="'+(c===p?'active':'')+'"><b>'+c.rank+'</b>'+c.name.toUpperCase()+'<small></small></div>').join('')
    }
    if(race.time>=this.gapsAt || this.refreshedOrder!==leader){
      this.refreshedOrder=leader;this.gapsAt=race.time+.14
      const first=clamp(p.rank-3,0,3)
      document.querySelectorAll('#leaderboard small').forEach((el,i)=>{
        const c=race.order[first+i]
        if(c===p)return
        let m=Math.round(Math.abs(c.s-p.s))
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
    const reward=race.time-race.cleanPassAt<1.22
    $('clean').hidden=!reward
    $('draft').textContent=reward?'':p.boosting?'氮气加速':Math.abs(p.drift)>.13?'漂移充能':p.slipstream>.25?'尾流充能':''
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
