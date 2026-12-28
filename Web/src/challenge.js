// Distances are metres down each centreline. Positive x is the driver's right.
// A launch and the opposing flat strip form one overtaking decision.
export const formats=['经典竞速','飞跃竞速','淘汰赛']
export const formatIds=['classic','rush','knockout']
const layouts={
  neon:{launch:[[78,1],[1082,-1],[2722,1]],pads:[[328,-1],[614,1],[842,-1],[1390,1],[1710,-1],[1970,1],[2230,-1],[2490,1],[3030,-1],[3220,1]]},
  orbit:{launch:[[94,1],[1900,-1],[2090,1],[3376,-1]],pads:[[412,-1],[715,1],[1030,-1],[1320,1],[1640,-1],[2330,-1],[2620,1],[2920,-1],[3180,1]]},
  yungu:{launch:[[222,1],[912,-1],[1295,1]],pads:[[65,-1],[618,1],[1510,-1],[1840,1],[2086,-1],[2350,1]]},
  valley:{launch:[[89,1],[780,-1],[4600,1]],pads:[[492,-1],[1140,1],[1550,-1],[1930,1],[2330,-1],[2750,1],[3130,-1],[3480,1],[4180,-1],[4950,-1],[5430,1],[5680,-1]]},
  giza:{launch:[[748,1],[1220,-1],[1350,1]],pads:[[54,1],[319,-1],[553,1],[1030,-1],[1700,1],[2078,-1],[2490,1],[2770,-1]]},
  london:{launch:[[88,1],[1184,-1],[1412,1]],pads:[[375,-1],[720,1],[928,-1],[1764,-1],[2060,1],[2345,-1],[2540,1]]},
  kamakura:{launch:[[98,1],[275,-1],[1850,1]],pads:[[543,1],[845,-1],[1208,1],[1534,-1],[2014,-1],[2370,1]]}
}
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x))
export const airWindow=.38
export function courseId(track){
  return track.destination?.id||(track.campus?'yungu':'valley')
}
export function courseZones(track){
  const layout=layouts[courseId(track)]
  if(!layout)return []
  const zones=[]
  function pad(s,side){
    zones.push({kind:'pad',s,x:side*2.65,width:3.5,length:13,height:0})
  }
  for(const [s,side] of layout.launch){
    zones.push({kind:'ramp',s,x:side*2.55,width:4.3,length:17,height:1.55})
    pad(s,-side)
  }
  for(const [s,side] of layout.pads)pad(s,side)
  return zones.sort((a,b)=>a.s-b.s)
}
export function gates(track,laps,zones){
  const L=track.length
  return [6,4,2].map((keep,i)=>{
    let s=L*laps*[.28,.54,.79][i]
    // Keep banners away from the starting gantry, the mountain snow shed,
    // and the take-off lips even for races lasting many laps.
    const allowed=d=>{
      const u=d%L
      if(u<58||u>L-65||(!track.gp&&u>3540&&u<3900))return false
      if(!track.gp&&[397,465,1095,1650,2262].some(i=>Math.abs(i*track.step-u)<9))return false
      if(courseId(track)==='kamakura'&&[952,986,1020].some(p=>Math.abs(p-u)<10))return false
      return zones.every(z=>Math.abs(z.s-u)>40)
    }
    for(let d=0;d<L/2;d+=6){
      if(allowed(s+d)){s+=d;break}
      if(allowed(s-d)){s-=d;break}
    }
    return {s,keep,passed:new Set()}
  })
}
export function checkCut(race){
  const gate=race.cutGates[race.gateIndex]
  if(!gate)return
  // Judge by interpolated crossing order, not the leaderboard when the first
  // car arrives. A driver who already qualified cannot lose the place again.
  const entrants=race.cars.filter(c=>!c.out&&c.s>=gate.s&&!gate.passed.has(c.id))
  const fraction=c=>(gate.s-c.prevS)/Math.max(.000001,c.s-c.prevS)
  entrants.sort((a,b)=>fraction(a)-fraction(b)||a.rank-b.rank)
  for(const c of entrants){
    gate.passed.add(c.id)
    if(c===race.player)race.qualifiedAt=race.time
    if(gate.passed.size===gate.keep)break
  }
  if(gate.passed.size<gate.keep)return
  race.gateIndex++
  for(const c of race.cars)if(!c.out&&!gate.passed.has(c.id)){
    c.out=race.gateIndex
    c.v=c.vx=0
    c.boosting=false
  }
  if(race.player.out)race.finished=true
}
export function onApproach(race,c){
  if(!race.zones.length)return null
  const at=c.s-(c.lap-1)*race.track.length
  for(const z of race.zones){
    if(z.s<at)continue
    if(z.s-at>Math.max(65,c.v*2.8))return null
    return z
  }
  return null
}
export function chooseZone(race,c){
  const z=onApproach(race,c)
  if(!z||c.air||c.ramp)return null
  // Alternate attempts by lap. Some drivers prefer the safer boost lane,
  // others gamble on the jump. Traffic penalties in chooseLine still apply.
  const roll=(c.id*7+c.lap*3+Math.floor(z.s/53)+race.strategy)%10
  if(race.difficulty<2&&roll>=[4,8][race.difficulty])return null
  if(z.kind==='ramp'&&(roll%3===1||c.v<19))return -z.x
  return z.x
}
export function burst(c,power,duration){
  c.pulse=Math.max(c.pulse,duration)
  c.v=Math.min(c.top*1.14,c.v+power)
}
export function launchBoost(c){
  burst(c,4.5,.8)
}
export function resetFlight(c){
  c.alt=c.vy=c.pitch=c.pulse=c.airTime=c.toLand=c.compression=0
  c.air=c.ignoreDrift=false
  c.ramp=null;c.attempt=0
}
export function attempt(c){
  if(!c.air||c.attempt)return
  c.attempt=c.toLand<=airWindow?1:-1
  c.ignoreDrift=true
}
function takeOff(race,c){
  const z=c.ramp
  c.ramp=null;c.air=true;c.attempt=0;c.airTime=0
  c.takeoff=c.s
  c.alt=z.height
  c.vy=clamp(c.v*2*z.height/z.length,3.8,10.6)
  c.gravity=courseId(race.track)==='orbit'?14.8:20.5
  c.toLand=(c.vy+Math.sqrt(c.vy*c.vy+2*c.gravity*c.alt))/c.gravity
  c.flightDuration=c.toLand
  c.vx*=.6;c.drift=0;c.skid=0
  c.jumps++
}
function landing(race,c){
  const clean=c.attempt===1&&c.wall<=0
  c.air=false;c.alt=c.vy=c.toLand=0;c.pitch=-.058;c.compression=1
  c.longest=Math.max(c.longest,c.s-c.takeoff)
  if(clean){
    c.perfect++
    burst(c,8.8,1.14)
    c.boost=Math.min(1,c.boost+.16)
  }else{
    c.v*=.975
    c.boost=Math.min(1,c.boost+.045)
  }
  if(!c.id)race.effect={kind:clean?'perfect':'land',metres:Math.round(c.s-c.takeoff),at:race.time}
}
export function runZones(race,c,dt){
  if(c.air){
    c.airTime+=dt
    c.toLand-=dt
    c.alt+=dt*(c.vy-.5*c.gravity*dt)
    c.vy-=dt*c.gravity
    const u=c.airTime/c.flightDuration
    c.pitch=.18*Math.cos(Math.min(1,u)*Math.PI)*(.94-.5*u)
    if(c.toLand<=0||c.alt<=0)landing(race,c)
    return
  }
  c.compression=Math.max(0,c.compression-dt*4.6)
  c.pitch*=Math.exp(-dt*14)
  const base=(c.lap-1)*race.track.length,at=c.s-base
  for(const z of race.zones){
    const d=at-z.s
    if(d<0)break
    if(d>z.length+2&&c.ramp!==z)continue
    const dx=c.x-z.x
    if(d<1.5&&c.prevS<base+z.s&&Math.abs(dx)<=z.width*.5){
      if(z.kind==='pad'){
        if(c.lastPad!==base+z.s){
          c.lastPad=base+z.s
          c.pads++;burst(c,4.1,.68)
          if(!c.id)race.effect={kind:'pad',at:race.time}
        }
      }else c.ramp=z
    }
    if(z===c.ramp){
      const t=clamp(d/z.length,0,1)
      c.alt=z.height*t*t
      c.pitch=Math.atan(2*z.height*t/z.length)
      // A shallow guide channel keeps the tyres clear of the vertical edges.
      c.x=z.x+clamp(dx,-1.24,1.24)
      c.vx*=Math.exp(-dt*8)
      if(t===1)takeOff(race,c)
    }else if(z.kind==='ramp'&&d<=z.length&&Math.abs(dx)<z.width*.5+.89){
      const side=Math.sign(dx)||1
      c.x=z.x+side*(z.width*.5+.89)
      if(c.vx*side<0)c.vx=0
    }
  }
}
