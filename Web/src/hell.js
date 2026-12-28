// These drivers share the player physics. They use the existing launch
// bonus, then issue ordinary steering, throttle, brake and boost inputs.
import {launchBoost,onApproach} from './challenge.js'

const clamp=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x))
export const HELL=3
export const difficulties=['新手','标准','专业','地狱']
export const difficultyIds=['easy','normal','pro','hell']

export function prepareHell(race,c){
  const {road,gp}=race
  // Don't scale the straight-line limit by the cornering confidence. The
  // target includes the normal nitro headroom, not extra engine power.
  const precision=1-(1-c.pace)*.26
  c.plan=road.speeds(c.grip*(gp?1.055:1.012)*precision,gp?21:18.55*precision,c.top*1.14)
  c.launchReady=!!race.format
  // Vary the turn-in point and preferred side on a restart. A given strategy
  // is reproducible for testing and replay.
  c.style=((race.strategy*3+c.id*7)%11-5)/5
}

function linePlan(race,c){
  const r=race.road,v=c.v
  const look=c.s+Math.max(12,v*(.4+.055*c.style))
  let span=4.18
  if(race.gp){
    span=5.25
    for(let i=0;i<=6;i++)span=Math.min(span,r.limit(c.s+v*i*.14)-.6)
  }
  span=Math.max(.1,span)
  const bend=.25*r.at(r.bend,look-11)+.5*r.at(r.bend,look)+.25*r.at(r.bend,look+11)
  const apex=clamp(bend*(410+42*c.style)+c.line*.115,-span*.83,span*.83)

  // Split cars between the jump and the strip when there is traffic. A
  // short braking zone immediately after landing favours the flat line.
  const zone=onApproach(race,c)
  const distance=zone?zone.s+(c.lap-1)*race.track.length-c.s:Infinity
  const aiming=zone&&!c.air&&!c.ramp&&distance<Math.max(36,v*1.75)
  const jump=aiming&&zone.kind==='ramp'
  const fly=jump&&r.at(c.plan,c.s+distance+Math.min(v*1.22+17,115))>v-5+3*c.style
  const rivals=[]
  for(const other of race.cars){
    if(other===c||other.out||other.finishTime!==null)continue
    const gap=race.gap(c,other)
    if(gap< -11||gap>48)continue
    const closing=v-other.v
    // The faster we close, the earlier we must leave the slipstream.
    const change=clamp(10+.72*closing,9,29)
    rivals.push({other,gap,closing,change,side:other.x+other.vx*.28})
  }
  let best=Infinity,line=c.targetX
  for(let i=-5;i<=5;i++){
    const x=span*i*.2
    let cost=Math.abs(x-apex)+.26*Math.abs(x-c.x)+.46*Math.abs(x-c.targetX)
    if(aiming){
      const preferred=jump&&!fly?-zone.x:zone.x
      const safe=jump?Math.abs(x+preferred)+.55:Infinity
      cost+=3.4*Math.min(Math.abs(x-preferred),safe)
    }
    for(const {other,gap,closing,change,side} of rivals){
      const sep=Math.min(Math.abs(x-other.x),Math.abs(x-side))
      if(Math.abs(gap)<6.2&&(c.x-other.x)*(x-side)<0)cost+=90
      if(sep<2.55){
        const future=gap-closing*.94
        if(Math.abs(gap)<6.7||Math.abs(future)<6.5||gap*future<0)
          cost+=9+(2.55-sep)*9
        else if(gap>0&&gap<change+4)
          cost+=(change+4-gap)*(2.9-sep)*.82
      }
      if(gap>change+4&&gap<44&&!aiming&&Math.abs(bend)<.005)
        cost-=Math.max(0,3.3-1.8*Math.abs(side-x))
    }
    if(cost<best){best=cost;line=x}
  }
  c.targetX=line
  c.nextPlan=race.time+.087+.004*c.id
}

export function driveHell(race,c,bend){
  const {road:r,time}=race,cmd=c.input
  if(time<c.reaction)return cmd
  if(c.launchReady){
    launchBoost(c)
    c.launchReady=false
  }
  if(time>=c.nextPlan)linePlan(race,c)
  const v=c.v
  const arc=bend*v*v/Math.max(.6,1-bend*c.x)
  const assist=race.steeringAssist*c.grip
  const need=arc-clamp(arc,-assist,assist)
  const steer=(c.targetX-c.x)*11.8-c.vx*.82+need
  cmd.steer=clamp(steer/(.88*c.grip),-1,1)

  const finish=race.track.length*race.laps-c.s
  const gate=race.cutGates[race.gateIndex]
  const atRisk=gate&&!gate.passed.has(c.id)&&c.rank>=gate.keep-1
  const urgency=atRisk?Math.min(finish,gate.s-c.s):finish
  const sprint=urgency<Math.max(90,v*4.3+44)
  let blocked=false,passing=false
  const target=r.at(c.plan,c.s+v*.035)
  // GP already has an emergency brake assist. Avoid stacking another
  // early brake on top of it unless there is traffic or a risk of running wide.
  let brake=race.gp?0:clamp((v-target-.55)*.86)
  if(race.gp&&Math.abs(c.x)>r.limit(c.s)-1.5&&c.x*arc<0)
    brake=clamp((v-target)*.4)

  if(finish<v*.65)brake=0
  for(const other of race.cars){
    if(other===c||other.out||other.finishTime!==null)continue
    const ds=race.gap(c,other)
    if(ds<=0||ds>36||Math.abs(c.alt-other.alt)>1.38)continue
    const dx=c.x-other.x
    if(Math.abs(dx)<2.13&&Math.abs(dx+(c.vx-other.vx)*.26)<2.26){
      const safe=other.v+(ds-5.48)*1.53
      brake=Math.max(brake,clamp((v-safe)*.54))
      blocked ||= ds<13
    }else passing=true
  }
  cmd.brake=brake
  cmd.throttle=brake?0:1
  const soon=r.at(c.plan,c.s+Math.max(18,v*.65))
  const room=target>v+1.1&&soon>v+1.8
  // Bank a short burst for the last straight or the qualifying place,
  // but only near the line. No scripted gap closure or off-budget nitro.
  const save=!sprint&&urgency<v*9.5
  const reserve=save ? .59 : (sprint||passing ? .06 : .135+.035*c.style)
  const available=c.boost>(c.boosting ? (save ? .48 : .005) : reserve)
  const exit=sprint&&soon>v+1&&target>v-2
  cmd.boost=!brake&&!blocked&&v>10&&available&&
    (finish<v*2.1||exit||room||c.air&&c.vy>0)
  return cmd
}
