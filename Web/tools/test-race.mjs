// Run with "npm test". For a single run, pass model / difficulty / test driver / laps.
// TRACE=1 node tools/test-race.mjs 0 1 1 2 logs the field every five simulated seconds.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Race, specs } from '../src/race.js'
import { Track } from '../src/track.js'

// Apply the same coordinate conversion and precision as the offline build.
const route = JSON.parse(readFileSync(new URL('../../Assets/Resources/Route.json',import.meta.url)))
const rounded = n => Math.round(1000*n)/1000
route.points = route.points.map(p => [rounded(p.x),rounded(p.y),-rounded(p.z)])
const track = new Track({route})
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

// Test driver 0 holds only the accelerator. Driver 1 reads the on-screen
// corner cue five times a second and uses keyboard steering. Driver 2 also
// takes the inside line, brakes late and uses boost on straights.
function check(index,diff,mode,laps=1) {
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
      cmd={throttle:1,steer:Math.abs(p.x)>2 ? -Math.sign(p.x) : 0,brake:braking ? 1 : 0}
    }
    if (mode===2 && i%12===0) {
      const target=race.road.at(plan,p.s+p.v*.23)
      const steer=track.curve(p.s)*p.v*p.v
      const line = Math.max(-3.5, Math.min(3.5, track.curve(p.s+25)*120))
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
      assert.ok(Math.abs(c.x)<5.16 && c.v>=0 && c.boost>=0 && c.boost<=1)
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
  const finish=race.time
  race.step(dt,{throttle:1})
  assert.equal(race.time,finish)
  assert.equal(p.finishTime,finish)
  console.log(specs[index].name, ['easy','normal','hard'][diff], ['full throttle','keyboard','pace'][mode],
    laps+'L', 'P'+p.rank, finish.toFixed(2)+'s', Math.round(peak*3.6)+'km/h',
    swaps+' lead changes',walls+' wall hits')
  return race
}

if (process.argv.length>2) check(...process.argv.slice(2).map(Number))
else {
  mechanics()
  for (const model of [0,1,2]) {
    const throttle=check(model,1,0)
    const keyboard=check(model,1,1)
    const pace=check(model,2,2)
    assert.ok(throttle.player.rank>1)
    assert.ok(keyboard.player.rank<=3 && keyboard.time<throttle.time)
    assert.ok(pace.player.rank<=4 && pace.time<keyboard.time)
  }
  assert.equal(check(0,0,1).player.rank,1)
  assert.ok(check(0,2,1).player.rank>1)
  check(0,1,1,2)
}
