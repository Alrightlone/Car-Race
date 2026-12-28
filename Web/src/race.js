import {HELL,difficulties,prepareHell,driveHell} from './hell.js'
import {attempt,resetFlight,runZones,checkCut,chooseZone,courseZones,gates} from './challenge.js'
// Road-relative dynamics. s is cumulative distance around the centreline;
// x, lateral speed, yaw and bend curvature are positive to the driver's right.
export const specs = [
  { name: 'Vesper GT', top: 314, accel: 2.9, grip: 92, launch: 11.7 },
  { name: 'Strada RS', top: 300, accel: 3.1, grip: 98, launch: 10.9 },
  { name: 'Apex R',    top: 328, accel: 2.7, grip: 88, launch: 12.2 },
  { name: 'Gallardo',  top: 325, accel: 3.0, grip: 94, launch: 11.0, slide: .31 },
  { name: '458 Italia', top: 325, accel: 3.4, grip: 97, launch: 9.65, slide: .45, response: 1.12 },
  { name: 'Noctis X',  top: 298, accel: 3.2, grip: 99, launch: 10.6, slide: .34, response: .90, mass: 1.32 },
  { name: 'Arc One',   top: 338, accel: 2.8, grip: 89, launch: 11.8, regen: .06 }
]

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))
const unit = n => clamp(n, 0, 1)
const mix = (a, b, t) => a + (b-a)*t
const approach = (n, target, step) => n + clamp(target-n, -step, step)
const edge = 5.15
const gearLimits = [0, .205, .325, .455, .59, .733, .877, 1.03]

// From pole to seventh. Heterogeneous cars, preferred lines, risk and launch timing.
const drivers = [
  ['Vega', 2, .98, -1.8, .24], ['Ito', 1, .95, 1.5, .19],
  ['Costa', 0, 1, -.7, .28], ['Chen', 2, .93, 2.6, .39],
  ['Rossi', 5, .91, -2.9, .31], ['Park', 0, .96, 1.1, .42],
  ['Nova', 6, .90, -1.4, .52]
]

function createCar(id, grid, model, difficulty, campus) {
  const [name, , pace, line, reaction] = drivers[grid] ?? ['YOU', 0, 1, 0, 0]
  const spec = specs[model]
  const x = (grid%2 ? 1 : -1) * (campus ? 2.25 : 2)
  return {
    id, model, name, spec, s: -4 - grid*4.2, x, v: 0, vx: 0, rank: grid+1,
    lap: 1, lapStart: 0, lapTimes: [], finishTime: null,
    gear: 1, rpm: 960, shift: 0, heading: 0, steer: 0, brake: 0, throttle: 0,
    boost: .46, boosting: false, slipstream: 0, drift: 0, skid: 0, impact: 0,
    grip: (campus ? .30 : .34)*spec.grip, top: spec.top/3.6, wall: 0,
    scrapeAt: -Infinity, passLap: 0, crossedAt: null, crossedLap: 0,
    out:0,alt:0,vy:0,pitch:0,pulse:0,compression:0,air:false,airTime:0,toLand:0,
    attempt:0,ignoreDrift:false,pressed:false,ramp:null,lastPad:-1,
    jumps:0,perfect:0,longest:0,pads:0,
    line, targetX: x, pace, reaction: reaction * [.6, .45, .3, .11][difficulty],
    nextPlan: 0, input: {throttle:0, brake:0, steer:0, drift:false, boost:false}
  }
}

// Sample a periodic profile once, then integrate backwards from each apex to
// find the latest feasible braking point. The second pass covers the wrap.
class Road {
  constructor(track) {
    const n = this.n = Math.ceil(track.length/((track.gp??track.campus) ? 1 : 3))
    this.step = track.length/n
    this.bend = new Float32Array(n)
    this.hill = new Float32Array(n)
    for (let i=0; i<n; i++) {
      const s = i*this.step
      this.bend[i] = track.curve(s)
      this.hill[i] = track.slope(s)
    }
    // The campus has variable verge clearance, unlike the closed circuit.
    // Check the swept envelope of a 4.82 x 2.30 m car, including the extra
    // space that its front and rear need on the outside of a tight bend.
    if ((track.gp??track.campus)) {
      this.clearance = new Float32Array(n)
      for (let i=0; i<n; i++) {
        const s=i*this.step
        let width=Infinity, curvature=0
        for (let d=-3; d<=3; d+=.5) {
          width=Math.min(width,track.halfWidth(s+d))
          curvature=Math.max(curvature,Math.abs(track.curve(s+d)))
        }
        this.clearance[i]=width-1.18-3.8*curvature
      }
    }
  }
  wrap(i) {
    return (i%this.n + this.n)%this.n
  }
  at(values, s) {
    const pos = s/this.step
    const i = Math.floor(pos)
    const j = this.wrap(i)
    return mix(values[j], values[(j+1)%this.n], pos-i)
  }
  limit(s, heading=0) {
    const side=Math.abs(Math.sin(heading))
    if (!this.clearance) return edge-side*1.52
    return Math.max(0, this.at(this.clearance,s)+1.15*(1-Math.cos(heading))-2.41*side)
  }
  speeds(lateral, decel, top) {
    const curve = new Float32Array(this.n)
    let v = top
    for (let i=2*this.n-1; i>=0; i--) {
      const j = i%this.n
      v = Math.min(top, Math.sqrt(lateral/Math.max(.00001, Math.abs(this.bend[j]))),
        Math.sqrt(v*v + 2*this.step*(decel + 9.81*this.hill[j])))
      curve[j] = v
    }
    return curve
  }
}

export class Race {
  constructor(track, carIndex=0, difficulty=1, laps=1, format=0, strategy=0) {
    this.track = track
    this.gp = !!(track.gp??track.campus)
    this.destination = !!track.destination
    if(!Number.isInteger(difficulty)||!difficulties[difficulty])difficulty=1
    this.difficulty = difficulty
    this.laps = Number.isSafeInteger(laps) ? clamp(laps,1,999) : 1
    this.format=format
    this.strategy=strategy
    this.zones=format?courseZones(track):[]
    this.cutGates=format===2?gates(track,this.laps,this.zones):[]
    this.gateIndex=0
    this.qualifiedAt=-Infinity
    this.effect=null
    this.time = 0
    this.finished = false
    this.cleanPassAt = -Infinity
    this.cleanPasses = 0
    this.lastTouch = -Infinity
    this.road = new Road(track)
    this.player = createCar(0, 7, carIndex, difficulty, this.gp)
    this.cars = [this.player, ...drivers.map((d,i) => createCar(i+1,i,d[1],difficulty,this.gp))]
    this.order = this.cars.slice()
    const cornerPace = this.gp ? [.78, this.destination ? .835 : .85, .96] : [.805, .84, .95]
    this.launchPace = (this.gp ? [.83, .97, 1.06, 1] : [.83, .94, 1.04, 1])[difficulty]
    this.steeringAssist = this.gp ? [.57, .455, .455, .455][difficulty] : .63
    if (this.gp) {
      const novice = difficulty===0
      for (const c of this.cars) c.coast=this.road.speeds(c.grip*(novice ? .94 : 1.06),novice ? 17 : 21,c.top)
    }
    for (const car of this.cars.slice(1)) {
      if(difficulty===HELL){
        prepareHell(this,car)
        continue
      }
      const skill = car.pace * cornerPace[difficulty] * (format?[1,1.012,1.022][difficulty]:1)
      car.plan = this.road.speeds(car.grip * skill*skill, 16*skill, car.top*skill)
    }
    this.order.sort(byProgress)
  }

  // Loop-aware bumper gaps for traffic. Ranking always uses unwrapped s.
  gap(car, other) {
    const ds = other.s - car.s
    return ds - this.track.length*Math.round(ds/this.track.length)
  }

  // Count an overtake only after the rear bumper has cleared the rival.
  // Unwrapped distances exclude lapped cars. A contact spoils the whole
  // manoeuvre, even when it takes several seconds to pull ahead.
  scorePasses() {
    const p=this.player
    for (const c of this.cars) {
      if (c===p || c.out || c.finishTime!==null) continue
      const lead=p.s-c.s
      if (lead<=0) {
        c.crossedAt=null
      } else if (p.prevS<=c.prevS && p.lap===c.lap && c.passLap!==p.lap) {
        c.crossedAt=this.time
        c.crossedLap=p.lap
      }
      if (lead<5 || c.crossedAt===null) continue
      c.passLap=c.crossedLap
      if (this.lastTouch<c.crossedAt-1.25) {
        p.boost=unit(p.boost+.1)
        this.cleanPassAt=this.time
        this.cleanPasses++
      }
      c.crossedAt=null
    }
  }

  // Show the upcoming most urgent corner and its recommended entry speed.
  advice() {
    const p = this.player
    const r = this.road
    let speed = p.top, distance = 0, direction = 0, urgency = p.top*p.top
    const view = clamp(3.8*p.v, 95, 270)
    for (let d=0; d<view; d+=r.step) {
      const k = r.at(r.bend, p.s+d)
      const v2 = p.grip * .83/Math.max(.00001, Math.abs(k))
      const score = v2+2*12*d
      if (score < urgency) {
        urgency = score
        speed = Math.sqrt(v2)
        direction = Math.sign(k)
        distance = d
      }
    }
    return { speed: Math.round(speed*3.6), direction, distance: Math.round(distance) }
  }

  resetPlayer() {
    if (this.finished) return
    const p = this.player
    this.lastTouch=this.time
    // Pick a clear slot on the same cross-section, without gaining distance.
    const limit=this.road.limit(p.s)
    for (const x of [0, -2.4, 2.4, -4.8, 4.8, -limit, limit]) {
      if (Math.abs(x)>limit) continue
      if (this.cars.some(c => c!==p && !c.out && c.finishTime===null &&
        Math.abs(this.gap(p,c))<5.3 && Math.abs(c.x-x)<2.2)) continue
      p.x = x
      break
    }
    resetFlight(p)
    p.v = Math.min(8, p.v)
    p.vx = p.heading = p.impact = p.steer = p.drift = p.skid = p.wall = 0
    p.boosting = false
    p.gear = 1
    p.shift = p.brake = p.throttle = p.slipstream = 0
    p.rpm = 960 + p.v/p.top/gearLimits[1]*6920
  }

  // Commit to a passing line for a short time. Penalise both current and
  // projected occupancy so two drivers don't dive into the same gap.
  chooseLine(c) {
    const r = this.road
    const bend = r.at(r.bend,c.s+Math.max(10, c.v*.55))
    let span=4.24
    if (this.gp) {
      // Leave enough road for a pass after a bridge or sidewalk narrows.
      for (let t=0;t<=.9;t+=.15) span=Math.min(span, r.limit(c.s+c.v*t)-.12)
      span=Math.max(.1,span)
    }
    const ideal = this.gp ? span*clamp(c.line*.12 + bend*12,-.86,.86)
      : clamp(c.line*.68 + clamp(bend*170,-2.8,2.8),-3.9,3.9)
    const priority=chooseZone(this,c)
    let best = Infinity, line = c.targetX
    for (let j=-4; j<=4; j++) {
      const x = j*(span/4)
      let cost = Math.abs(x-ideal) + .34*Math.abs(x-c.x) + .35*Math.abs(x-c.targetX)
      if(priority!==null)cost+=2.65*Math.abs(x-priority)
      for (const other of this.cars) {
        if (c===other || other.out || other.finishTime!==null) continue
        const gap = this.gap(c,other)
        if (gap < -10 || gap > 36) continue
        const future = gap + (other.v-c.v)*1.15
        const separation = Math.min(Math.abs(x-other.x), Math.abs(x-other.x-other.vx*.38))
        if (separation < 2.7) {
          const penalty = 1 + (2.7-separation)*2
          if (Math.abs(gap)<6 || Math.abs(future)<6 || future*gap<0) cost += penalty*7
          else if (gap>0 && future<22 && other.v<c.v+2) cost += penalty*(22-future)/9
        }
        if (Math.abs(gap)<6 && (c.x-other.x)*(x-other.x)<0) cost += 80
      }
      if (cost<best) { best=cost; line=x }
    }
    c.targetX = line
    c.nextPlan = this.time+.18+.023*c.id
  }

  driveAI(c, bend) {
    if(this.difficulty===HELL)return driveHell(this,c,bend)
    const cmd = c.input
    if (this.time<c.reaction) return cmd
    const r = this.road
    if (this.time>=c.nextPlan) this.chooseLine(c)
    const push = this.difficulty
    // The field can use its remaining safety margin when chasing a leader.
    const chase = unit((this.order[0].s-c.s-12)/90)
    const risk = 1 + .045*chase + .012*Math.sin(c.s*.012+c.id*23)
    let target = r.at(c.plan,c.s+c.v*.2)*risk
    if (this.gp) target=Math.min(target,r.at(c.plan,c.s)*risk+1.2)
    if(c.pulse>0)target=Math.min(c.top*1.10,target+8.5)
    let blocked = false
    for (const other of this.cars) {
      if (other===c || other.out || other.finishTime!==null) continue
      const ds = this.gap(c,other)
      if (ds<=0 || ds>35) continue
      const dx = c.x-other.x
      // On narrow campus streets a two-car pass requires tucking closer.
      if (Math.abs(dx)<(this.gp ? 2.03 : 2.15) &&
          Math.abs(dx+(c.vx-other.vx)*.28)<(this.gp ? 2.13 : 2.45)) {
        target = Math.min(target, other.v+(ds-(this.gp ? 5.35 : 6.4))*1.34)
        blocked ||= ds < 16
      }
    }
    const lateral = clamp((c.targetX-c.x)*1.85,-4.25,4.25)
    const turn = bend*c.v*c.v / Math.max(.6,1-bend*c.x)
    const excess = turn - clamp(turn,-this.steeringAssist*c.grip,this.steeringAssist*c.grip)
    cmd.steer = clamp((4.6*lateral+excess)/(.88*c.grip),-1,1)
    cmd.throttle = unit((target-c.v+1)*.68) *
      clamp((.84+.69*(c.pace-.88))*this.launchPace+.06*chase,0,1)
    cmd.brake = unit((c.v-target)*.43)
    if (cmd.brake>0) cmd.throttle = 0
    if (this.time<2.1) {
      cmd.throttle = 1
      cmd.brake = 0
    }
    cmd.boost = push>0 && !blocked && c.v>21 && target-c.v>5 &&
      c.boost > (c.boosting ? .02 : .38) && r.at(c.plan,c.s+70)>c.v+4
    return cmd
  }

  draft(c, dt) {
    let strength = 0
    for (const other of this.cars) {
      if (other===c || other.out || other.finishTime!==null || other.v<12) continue
      const ds = this.gap(c,other)
      if (ds<4 || ds>45) continue
      strength = Math.max(strength, unit((45-ds)/28)*unit(1.32-Math.abs(c.x-other.x)*.51))
    }
    c.slipstream = approach(c.slipstream, strength*unit((c.v-10)/13), dt*3.2)
  }

  integrate(c, cmd, dt, bend, slope) {
    const brake = unit(cmd.brake || 0)
    const steer = clamp(cmd.steer || 0,-1,1)
    const throttle = brake>.2 ? 0 : unit(cmd.throttle || 0)
    c.throttle = approach(c.throttle,throttle,dt*10)
    c.steer = approach(c.steer,steer,dt*(steer===0 || steer*c.steer<0 ? 8.5 : 4.15)*(c.spec.response??1))
    c.pulse=Math.max(0,c.pulse-dt)
    if(!cmd.drift)c.ignoreDrift=false
    if(c.air){
      if(!c.id&&cmd.drift&&!c.pressed)attempt(c)
      if(c.id&&c.toLand<.21&&(c.jumps*3+c.id*7+this.strategy)%10<[1,4,8,10][this.difficulty])attempt(c)
    }
    c.pressed=!!cmd.drift
    const hand = cmd.drift && !c.ignoreDrift && !c.air && !c.ramp && c.v>8
    const slide = hand ? unit((c.v-8)/16)*clamp(c.steer*1.7 + bend*18,-1,1) : 0
    c.drift = approach(c.drift,slide*(c.spec.slide??.39),dt*(hand?1.25:.92))
    c.brake = hand ? Math.max(.65,brake) : brake
    c.impact = Math.max(0,c.impact-3.5*dt)
    c.wall = Math.max(0,c.wall-dt)
    c.boosting = !!cmd.boost && c.v>5 && c.wall<.1 && brake<.05 && !hand && c.boost>(c.boosting?0:.06)
    // Hybrid recovery only captures energy under foot braking at speed.
    const recovery=hand||c.air ? 0 : (c.spec.regen??0)*brake*unit((c.v-5)/25)
    c.boost = unit(c.boost+dt*(c.boosting ? -.222 : .011+.151*c.slipstream+.31*Math.abs(c.drift)+recovery))
    const v = c.v, ratio = v/c.top
    const gear = c.gear
    if (gear<7 && ratio>gearLimits[gear]*.97) c.gear++
    if (gear>1 && ratio<gearLimits[gear-1]*.87) c.gear--
    c.shift = gear!==c.gear ? .075 : Math.max(0,c.shift-dt)
    c.rpm = approach(c.rpm, clamp(960 + ratio/gearLimits[c.gear]*6920 + c.throttle*495,960,8200), dt*17000)

    // Model power fall-off, gear cuts, drafting, grade and tyre drag.
    const power = c.spec.launch*(1-ratio*.68-ratio*ratio*.32)
    let dv = power*c.throttle*unit(1-c.wall)*(c.shift>0 ? .25 : 1) - 18.8*brake - 9.81*slope
    dv -= 11*unit((v*v*Math.abs(bend)/c.grip-.91)*3)
    // GP bends use a braking assist only after missing the normal
    // braking point. The tyres still scrub and run wide if entry is too fast.
    if (this.gp) {
      const excess=Math.max(0,v-this.road.at(c.coast,c.s))
      dv-=Math.min(38,3.25*excess+.18*Math.max(0,v*v*Math.abs(bend)-c.grip))
    }
    // The wide destination circuits have a rough shoulder. Resistance grows
    // with both speed and tyre overlap, so a short brush costs very little
    // but riding the barrier all the way around a bend loses exit speed.
    if (this.destination) {
      const clearance=this.road.limit(c.s,c.heading)-Math.abs(c.x)
      const wide=this.track.destination.width>=8
      const shoulder=.92
      dv-=(wide?.52:.18)*v*unit((shoulder-clearance)/shoulder)
    }
    if(c.pulse>0)dv+=6.8
    dv += 1.64*c.slipstream + (c.boosting ? 8.5 : 0)
    dv -= (1-c.throttle)*(2.6+ratio*2.5) + Math.abs(c.drift)*3.5 + (hand?7.3:0)
    if (ratio>1 && !c.boosting) dv-= (ratio-1)*42
    // No tyre force or wheel braking in flight. Limited yaw control adjusts
    // the landing line, while momentum still carries the car across traffic.
    if(c.air)dv=-.83+(c.boosting?3.9:0)
    c.v = clamp(v+dv*dt, 0, c.top*1.14)

    // Heading stabilisation follows the road only while the automatic rack
    // has authority left. Tighter corners need braking and deliberate turn-in.
    // The constraint acts on acceleration, never on the player's lane choice.
    const radiusScale = Math.max(.6,1-bend*c.x)
    const arc = v*v*bend/radiusScale
    const grip = c.grip*(1+Math.abs(c.drift)*.35)
    const assist = clamp(arc,-c.grip*this.steeringAssist,c.grip*this.steeringAssist)
    const request = assist + c.steer*c.grip*.88 - c.vx*4.6
    const force = c.air?clamp(c.steer*3.6-c.vx*.5,-4,4):clamp(request, -grip,grip)
    const lateralLimit = Math.min(10,v*.41)
    c.vx = clamp(c.vx + (force-arc)*dt, -lateralLimit, lateralLimit)
    c.x += c.vx*dt
    c.s += Math.sqrt(Math.max(0,v*v-c.vx*c.vx))*dt/radiusScale
    c.skid = unit(Math.max(Math.abs(c.drift)*2.7,(Math.abs(force)/grip-.83)*5,brake*.58)*unit(v/16))
    c.heading = approach(c.heading,Math.atan2(c.vx,Math.max(5,v))+c.drift,dt*2.2)
    if(this.zones.length)runZones(this,c,dt)
    this.boundary(c)
  }

  boundary(c) {
    const limit = this.road.limit(c.s,c.heading)
    if (Math.abs(c.x)<=limit) return
    const side = Math.sign(c.x)
    c.x = side*limit
    if (c===this.player) this.lastTouch=this.time
    if (side*c.vx<=0) return
    // A glancing touch is cheap. A sideways hit or sustained wall ride
    // costs more speed, even when the first impact was only a scrape.
    const rubbing=this.time-c.scrapeAt<.6
    c.scrapeAt=this.time
    const force = unit(this.gp ? .038+Math.abs(c.vx)*.164+(rubbing ? .24 : 0) : .24+Math.abs(c.vx)*.08)
    if (!c.wall) {
      c.v *= 1-(this.destination ? .24 : .64)*force
      c.impact = Math.max(c.impact,force)
      c.wall = (this.destination ? 1.25 : this.gp ? 1.8 : 1.75)*force
    }
    // Keep the disturbed car near the verge rather than bouncing it from
    // side to side across a narrow road, leaving a line for cars behind.
    if (this.gp) c.heading*=.28
    c.vx = -side*(this.gp ? .42+force*1.9 : .48+force*2.3)
    c.drift *= .25
  }

  // Rounded bumpers, mass-weighted impulse and position correction. Separating
  // velocities only get positional correction, so contacts cannot add energy.
  contact(a,b) {
    const gap = this.gap(a,b)
    if (Math.abs(gap)>5.1||Math.abs(a.alt-b.alt)>1.38) return
    const dx = b.x-a.x
    const width = 1.99 + .85*(Math.abs(a.heading)+Math.abs(b.heading))
    if (Math.abs(dx)>=width) return
    const length = 4.68
    const overlapX = width-Math.abs(dx), overlapS = length-Math.abs(gap)
    if (overlapS<=0) return
    const radius = .49
    let nx = 0, ns = 0, depth
    if (overlapX<radius && overlapS<radius) {
      nx = Math.sign(dx)*(radius-overlapX)
      ns = Math.sign(gap)*(radius-overlapS)
      const d = Math.hypot(nx,ns)
      if (d>=radius) return
      depth = radius-d
      nx/=d
      ns/=d
    } else if (overlapS<overlapX) {
      ns = Math.sign(gap)||1
      depth = overlapS
    } else {
      nx = Math.sign(dx)||1
      depth = overlapX
    }
    if (a===this.player || b===this.player) this.lastTouch=this.time
    const massA=a.spec.mass??1, massB=b.spec.mass??1
    const moveA=massB/(massA+massB), moveB=1-moveA
    a.s-=ns*depth*moveA
    b.s+=ns*depth*moveB
    a.x-=nx*depth*moveA
    b.x+=nx*depth*moveB
    this.boundary(a)
    this.boundary(b)
    const approachSpeed = (a.vx-b.vx)*nx + (a.v-b.v)*ns
    if (approachSpeed<=0) return
    const impulse = approachSpeed*1.12
    a.vx-=nx*impulse*moveA
    b.vx+=nx*impulse*moveB
    a.v = Math.max(0,a.v-ns*impulse*moveA)
    b.v = Math.max(0,b.v+ns*impulse*moveB)
    const hit = unit(approachSpeed/13)
    a.impact = Math.max(a.impact,hit)
    b.impact = Math.max(b.impact,hit)
  }

  step(dt, input={}) {
    if (this.finished) return
    const r = this.road
    for (const c of this.cars) {
      if(c.out)continue
      c.prevS = c.s
      if (c.finishTime!==null) {
        c.s+=c.v*dt
        if (this.gp) this.boundary(c)
        continue
      }
      const bend = r.at(r.bend,c.s)
      this.draft(c,dt)
      const cmd = c===this.player ? input : this.driveAI(c,bend)
      this.integrate(c,cmd,dt,bend,r.at(r.hill,c.s))
    }
    for (let pass=0; pass<2; pass++) {
      for (let i=0; i<this.cars.length; i++) {
        const a = this.cars[i]
        if (a.out||a.finishTime!==null) continue
        for (let j=i+1; j<this.cars.length; j++) {
          const b = this.cars[j]
          if (!b.out&&b.finishTime===null) this.contact(a,b)
        }
      }
    }
    if (this.gp||this.format) this.scorePasses()
    if(this.cutGates.length)checkCut(this)
    for (const c of this.cars) {
      const line = this.track.length*c.lap
      if (c.out||c.finishTime!==null || c.s<line) continue
      const crossing = this.time+dt*unit((line-c.prevS)/(c.s-c.prevS))
      c.lapTimes.push(crossing-c.lapStart)
      if (c.lap===this.laps) c.finishTime=crossing
      else { c.lap++; c.lapStart=crossing }
    }
    this.order.sort(byProgress)
    for (let i=0; i<this.order.length; i++) this.order[i].rank = i+1
    this.time+=dt
    if (this.player.finishTime!==null) {
      this.time = this.player.finishTime
      this.finished = true
    }
  }
}

function byProgress(a,b) {
  if(a.out!==b.out)return (b.out||4)-(a.out||4)
  if (a.finishTime!==null || b.finishTime!==null) {
    return (a.finishTime ?? Infinity)-(b.finishTime ?? Infinity)
  }
  return b.s-a.s
}
