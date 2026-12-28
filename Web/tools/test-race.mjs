import {difficultyIds} from '../src/hell.js'
import {locations,destinationTrack} from '../src/destinations.js'
// Run with "npm test". For a single run, pass model / difficulty / test driver / laps.
// TRACE=1 node tools/test-race.mjs 0 1 1 2 logs the field every five simulated seconds.
// Set CAMPUS=1 for an individual run on the Yungu circuit.
// Use difficulty 3 for Hell. Set DESTINATION=london, giza, kamakura, neon or orbit.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Race, specs } from '../src/race.js'
import { Track } from '../src/track.js'

// Apply the same coordinate conversion and precision as the offline build.
const route = JSON.parse(readFileSync(new URL('../../Assets/Resources/Route.json',import.meta.url)))
const rounded = n => Math.round(1000*n)/1000
route.points = route.points.map(p => [rounded(p.x),rounded(p.y),-rounded(p.z)])
const mountain = new Track({route})
const campus = new Track({route:JSON.parse(readFileSync(new URL('../campus/route.json',import.meta.url)))})
const dt = 1/120
const straight = {length: 20000, curve: () => 0, slope: () => 0}

function solo(index=0) {
  const race = new Race(straight,index)
  race.cars = [race.player]
  race.order = [race.player]
  race.player.x = 0
  return race
}

function advance(race, seconds, controls) {
  for (let i=0; i<Math.round(seconds/dt); i++) race.step(dt,controls)
}

function mechanics() {
  for (const [index,spec] of specs.entries()) {
    const race = solo(index)
    while (race.player.v<100/3.6 && race.time<5) race.step(dt,{throttle:1})
    assert.ok(Math.abs(spec.accel-race.time)<.05)
    console.log(spec.name, '0–100 km/h', race.time.toFixed(2), 's')
    advance(race,45,{throttle:1})
    assert.ok(Math.abs(race.player.v*3.6-spec.top)<1)
    assert.equal(race.player.gear,7)
    advance(race,6,{brake:1})
    assert.equal(race.player.v,0)
  }

  const race = solo()
  const p = race.player
  p.v = 45
  advance(race,.15,{steer:1})
  advance(race,1,{})
  assert.ok(p.x>.2 && p.x<.6, 'Keyboard taps allow fine steering')
  advance(race,.5,{steer:-1})
  advance(race,1,{})
  assert.ok(p.x<-1.6 && p.x>-2.8, 'Holding a key permits a lane change')

  const charge = p.boost
  advance(race,.5,{steer:1, drift:true, throttle:1})
  assert.ok(p.drift>.3 && p.skid>.8 && p.boost>charge+.02)
  advance(race,1,{boost:true, throttle:1})
  assert.ok(p.boosting && p.boost<charge-.05 && p.drift===0)
  const prevS = p.s
  race.resetPlayer()
  assert.equal(p.s,prevS)
  assert.ok(p.v<=8 && !p.boosting && p.x===0)

  const duel = new Race(straight)
  const [trailer,leader] = duel.cars
  duel.cars = duel.order = [leader,trailer]
  trailer.s = -10
  leader.s = 4
  trailer.x = leader.x = 0
  trailer.v = leader.v = 40
  advance(duel,.45,{throttle:1})
  assert.ok(trailer.slipstream>.7 && trailer.boost>.49)
  trailer.s = leader.s - 4.8
  trailer.x = leader.x
  trailer.v = leader.v + 15
  advance(duel,dt*2,{throttle:1})
  assert.ok(trailer.impact>.5 && leader.impact>.5)
  assert.ok(leader.s-trailer.s>4.6 && leader.v>trailer.v)
  leader.s = 1
  trailer.s = straight.length-2
  assert.equal(duel.gap(trailer,leader),3)
}

function vehicleTraits() {
  const field=new Race(campus).cars.slice(1)
  assert.equal(field.length,7)
  assert.ok(field.some(c=>c.spec.name==='Noctis X'))
  assert.ok(field.some(c=>c.spec.name==='Arc One'))
  const gallardo=solo(3), italia=solo(4), noctis=solo(5), arc=solo(6)
  for (const r of [gallardo,italia,noctis]) {
    r.player.v=45
    advance(r,.1,{steer:1,drift:true})
  }
  assert.ok(italia.player.steer>gallardo.player.steer && gallardo.player.steer>noctis.player.steer)
  for (const r of [gallardo,italia,noctis]) advance(r,.4,{steer:1,drift:true})
  assert.ok(italia.player.drift>noctis.player.drift && noctis.player.drift>gallardo.player.drift)

  const heavy=noctis.player, light=gallardo.player
  Object.assign(heavy,{s:0,x:0,v:40,heading:0,vx:0})
  Object.assign(light,{s:4.6,x:0,v:30,heading:0,vx:0})
  noctis.contact(heavy,light)
  assert.ok(40-heavy.v<light.v-30,'The heavier car should experience a smaller impulse response')
  assert.ok(Math.abs((40-heavy.v)*heavy.spec.mass-(light.v-30))<1e-8)

  const baseline=solo()
  for (const r of [arc,baseline]) {
    r.player.v=55
    advance(r,1,{brake:1})
  }
  assert.ok(Math.abs(arc.player.boost-baseline.player.boost-.06)<1e-8)
  arc.player.v=0
  const before=arc.player.boost
  advance(arc,1,{brake:1})
  assert.ok(Math.abs(arc.player.boost-before-.011)<1e-8,'A stopped hybrid gets only passive recharge')
}

function customLaps() {
  const tiny={...straight,length:90}
  for (const [input,expected] of [[undefined,1],[0,1],[-5,1],[1.5,1],[NaN,1],[Infinity,1],
    [Number.MAX_SAFE_INTEGER+1,1],[1000,999],[7,7],[123,123]]) {
    assert.equal(new Race(tiny,0,1,input).laps,expected)
  }
  // Run the full counter to 999 on a small synthetic loop, including the
  // last finish-line crossing. Longer tests below use real tracks with AI.
  const marathon=new Race(tiny,6,1,999)
  marathon.cars=[marathon.player]
  marathon.order=marathon.cars.slice()
  for (let i=0;i<1500/dt && !marathon.finished;i++) {
    marathon.step(dt,{throttle:1})
    assert.equal(marathon.player.lap,Math.min(marathon.player.lapTimes.length+1,999))
  }
  assert.equal(marathon.finished,true)
  assert.equal(marathon.player.lapTimes.length,999)
  assert.ok(Math.abs(marathon.player.lapTimes.reduce((a,b)=>a+b,0)-marathon.time)<1e-6)
}

function cleanPasses() {
  const road={...straight, campus:true, halfWidth:()=>6.6}
  function duel(track=road) {
    const r=new Race(track,0,1,2)
    r.cars=r.cars.slice(0,2)
    r.order=r.cars.slice()
    r.cars[1].reaction=Infinity
    return r
  }
  function lineUp(r,lap=1,otherLap=lap) {
    const [p,c]=r.cars
    for (const [car,lapNum,at,v,x] of [[p,lap,100,34,2.25],[c,otherLap,106,24,-2.25]]) {
      car.lap=lapNum
      car.s=(lapNum-1)*road.length+at
      Object.assign(car,{v,x,vx:0,wall:0,heading:0})
    }
  }
  const race=duel()
  const [p,c]=race.cars
  assert.equal(race.cleanPassAt,-Infinity)
  assert.equal(race.cleanPasses,0)
  assert.equal(p.x,2.25)
  assert.equal(c.x,-2.25)
  lineUp(race)
  const before=p.boost
  advance(race,.8,{})
  assert.ok(p.s>c.s && p.s<c.s+5)
  assert.equal(race.cleanPasses,0,'Side-by-side is not a completed overtake')
  advance(race,.6,{})
  assert.equal(race.cleanPasses,1)
  assert.ok(Math.abs(p.boost-before-.011*1.4-.1)<1e-7,'Only passive recharge and one 10% bonus')
  const stamp=race.cleanPassAt
  assert.ok(stamp>.8 && stamp<1.4)
  lineUp(race)
  advance(race,1.4,{})
  assert.equal(race.cleanPassAt,stamp,'Repassing the same rival on this lap does not count')
  lineUp(race,2,1)
  advance(race,1.4,{})
  assert.equal(race.cleanPasses,1,'A lapped rival does not count')
  lineUp(race,2)
  advance(race,1.4,{})
  assert.equal(race.cleanPasses,2,'Same rival on the next lap can count')
  const mountainDuel=duel(straight)
  lineUp(mountainDuel)
  advance(mountainDuel,1.4,{})
  assert.equal(mountainDuel.cleanPasses,0)
  const scrape=duel()
  const driver=scrape.player
  Object.assign(driver,{x:6,vx:.4,v:40})
  scrape.boundary(driver)
  assert.ok(driver.v>37 && driver.v<40,'A light brush costs less than 7.5%')
  lineUp(scrape)
  advance(scrape,2,{})
  assert.equal(scrape.cleanPasses,0,'A recent scrape invalidates the pass')
  const bump=duel()
  lineUp(bump)
  advance(bump,.8,{})
  bump.player.x=bump.cars[1].x+.1
  bump.contact(...bump.cars)
  bump.player.x=2.25
  advance(bump,2.6,{})
  assert.equal(bump.cleanPasses,0,'Contact while side-by-side invalidates the pass')
  assert.ok(bump.player.s>bump.cars[1].s+5)
}

// Sweep the corners of the largest vehicle envelope past all bridges and
// bends, including near-full drift and a car against either verge.
function checkCircuitClearance(track) {
  const race = new Race(track)
  const road = race.road
  let worst=Infinity, minRadius=Infinity
  for (const c of race.cars) assert.ok(Math.abs(c.x)<road.limit(c.s))
  for (let i=0;i<track.count;i++) {
    const s=i*track.step
    const k=track.curve(s)
    minRadius=Math.min(minRadius,1/Math.abs(k))
    for (const heading of [0,.3,-.3,.65,-.65]) {
      const yaw=track.yaw(s)+heading
      const limit=road.limit(s,heading)
      for (const x of [-limit,limit]) {
        const p=track.pos(s,x)
        for (const right of [-1.15,1.15]) for (const forward of [-2.41,2.41]) {
          const px=p.x+right*Math.cos(yaw)+forward*Math.sin(yaw)
          const pz=p.z+right*Math.sin(yaw)-forward*Math.cos(yaw)
          // Project each corner back onto the curving road centreline.
          let station=s, lateral=x
          for (let iter=0;iter<4;iter++) {
            const ctr=track.pos(station), a=track.yaw(station)
            const dx=px-ctr.x,dz=pz-ctr.z
            lateral=dx*Math.cos(a)+dz*Math.sin(a)
            station+=(dx*Math.sin(a)-dz*Math.cos(a))/Math.max(.5,1-track.curve(station)*lateral)
          }
          worst=Math.min(worst,track.halfWidth(station)-Math.abs(lateral))
        }
      }
    }
  }
  console.log(track.destination?.name||'Yungu','tightest bend',minRadius.toFixed(2),'m radius, minimum verge margin',worst.toFixed(3),'m')
  assert.ok(worst>=0)
}

function checkShoulder(track) {
  const race=new Race(track)
  const c=race.player
  const edge=race.road.limit(0)
  // Pin the test to a straight cross-section at the start. Both a shallow
  // graze and a heavy sideways hit should leave the car controllable.
  for (const [vx,retained] of [[.4,.97],[9,.75]]) {
    Object.assign(c,{s:0,x:edge+.02,v:50,vx,wall:0,scrapeAt:-Infinity})
    race.boundary(c)
    assert.ok(c.v>=50*retained && c.v<50 && c.vx<0)
  }
  // Measure the extra resistance continuously as the tyres approach a verge.
  const speedAt=x=>{
    const d=new Race(track)
    Object.assign(d.player,{s:0,x,v:50,throttle:1})
    d.integrate(d.player,{throttle:1},dt,0,0)
    return d.player.v
  }
  const speeds=[0,edge-1,edge-.6,edge-.1].map(speedAt)
  assert.equal(speeds[0],speeds[1])
  assert.ok(speeds[1]>speeds[2] && speeds[2]>speeds[3])
}

// Test driver 0 holds only the accelerator. Driver 1 reads the on-screen
// corner cue five times a second and uses keyboard steering. Driver 2 also
// takes the inside line, brakes late and uses boost on straights.
function check(index,diff,mode,laps=1,track=mountain) {
  const race = new Race(track,index,diff,laps), p=race.player
  assert.equal(p.rank,8)
  assert.equal(race.order[7],p)
  const plan = race.road.speeds(.89*p.grip,15,p.top)
  let peak=0, swaps=0, lead=1, walls=0
  let cmd={throttle:1}
  for (let i=0; !race.finished && i<320*120*laps; i++) {
    if (mode===1 && i%24===0) {
      const a=race.advice()
      const braking = p.v*p.v > (a.speed/3.6)**2 + 25*a.distance
      const lane = track.gp ? 1.2 : 2
      cmd={throttle:1,steer:Math.abs(p.x)>lane ? -Math.sign(p.x) : 0,brake:braking ? 1 : 0}
    }
    if (mode===2 && i%12===0) {
      const target=race.road.at(plan,p.s+p.v*.23)
      const steer=track.curve(p.s)*p.v*p.v
      const offset = track.gp ? 1.15 : 3.5
      const line = Math.max(-offset, Math.min(offset, track.curve(p.s+25)*120))
      const turn = (line-p.x)*.22 - p.vx*.025 + Math.sign(steer)*Math.max(0,Math.abs(steer)/p.grip-.72)
      cmd={
        throttle:1, brake:p.v>target+.5 ? 1 : 0, steer:turn,
        boost:target-p.v>5 && race.road.at(plan,p.s+52)>p.v
      }
    }
    const previous = p.wall
    race.step(dt,cmd)
    if (p.wall>previous) walls++
    peak=Math.max(peak,p.v)
    if (race.order[0].id!==lead) {
      lead=race.order[0].id
      swaps++
    }
    for (const c of race.cars) {
      assert.ok(Number.isFinite(c.s+c.x+c.v+c.heading+c.boost+c.rpm))
      assert.ok(c.v>=0 && c.boost>=0 && c.boost<=1)
      if (track.gp) {
        const width=1.15*Math.cos(c.heading)+2.41*Math.abs(Math.sin(c.heading))
        assert.ok(Math.abs(c.x)+width<=track.halfWidth(c.s),
          'Outside route at '+c.s.toFixed(1)+' m')
      } else assert.ok(Math.abs(c.x)<5.16)
      assert.equal(race.order[c.rank-1],c)
    }
    if (process.env.TRACE && i%600===0) {
      console.log(race.time.toFixed(1),'s',race.cars.map(c=>Math.round(c.s)), 'km/h',
        race.cars.map(c=>Math.round(c.v*3.6)),'lane',race.cars.map(c=>c.x.toFixed(1)))
    }
  }
  assert.equal(race.finished,true)
  assert.equal(p.lap,laps)
  assert.equal(p.lapTimes.length,laps)
  assert.ok(Math.abs(p.lapTimes.reduce((a,b)=>a+b)-p.finishTime)<1e-6)
  const finishers=race.order.filter(c=>c.finishTime!==null)
  assert.equal(finishers[0].rank,1)
  assert.equal(finishers[0].finishTime,Math.min(...finishers.map(c=>c.finishTime)))
  assert.equal(p.rank,1+finishers.filter(c=>c.finishTime<p.finishTime).length)
  for (const c of finishers) {
    assert.equal(c.lapTimes.length,laps)
    assert.ok(c.lapTimes.every(t=>t>0))
  }
  const finish=race.time
  race.step(dt,{throttle:1})
  assert.equal(race.time,finish)
  assert.equal(p.finishTime,finish)
  console.log(track.destination?.name||(track.gp?'Yungu':'Mountain'), specs[index].name, difficultyIds[diff], ['full throttle','keyboard','pace'][mode],
    laps+'L', 'P'+p.rank, finish.toFixed(2)+'s', Math.round(peak*3.6)+'km/h',
    swaps+' lead changes',walls+' wall hits',race.cleanPasses+' clean passes')
  assert.ok(race.cleanPasses<=(track.gp?7*laps:0))
  return race
}

if (process.argv.length>2) {
  const [model,diff,driver,laps=1]=process.argv.slice(2).map(Number)
  const id=process.env.DESTINATION
  const location=locations.slice(2).find(d=>d.id===id)
  if (id && !location) throw new Error('Unknown destination '+id)
  check(model,diff,driver,laps,location ? destinationTrack(location) : process.env.CAMPUS ? campus : mountain)
}
else {
  mechanics()
  vehicleTraits()
  customLaps()
  cleanPasses()
  checkCircuitClearance(campus)
  for (const track of [mountain,campus,...locations.slice(2).map(destinationTrack)]) {
    if(track.destination){
      assert.ok(track.length>2200)
      assert.ok(Math.min(...track.widths)>=6)
      assert.ok(Math.max(...track.curves.map(Math.abs))<1/50)
      checkCircuitClearance(track)
      checkShoulder(track)
    }
    for (const model of specs.keys()) {
      const throttle=check(model,1,0,1,track)
      const keyboard=check(model,1,1,1,track)
      const pace=check(model,2,2,1,track)
      assert.ok(throttle.player.rank>1)
      assert.ok(keyboard.player.rank<=3 && keyboard.time<throttle.time)
      assert.ok(pace.player.rank<=4 && pace.time<keyboard.time)
    }
    assert.equal(check(0,0,1,1,track).player.rank,1)
    assert.ok(check(0,2,1,1,track).player.rank>1)
    check(0,1,1,2,track)
  }
  check(3,1,1,5,campus)
  check(4,1,1,7,destinationTrack(locations.find(d=>d.id==='london')))
}
