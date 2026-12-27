// Run directly with node Web/tools/test-challenge.mjs. No renderer is required.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Race} from '../src/race.js'
import {Track} from '../src/track.js'
import {airWindow,checkCut,courseId,courseZones,gates} from '../src/challenge.js'
import {locations,destinationTrack} from '../src/destinations.js'

const read=path=>JSON.parse(readFileSync(new URL(path,import.meta.url)))
const valley=read('../../Assets/Resources/Route.json')
valley.points=valley.points.map(({x,y,z})=>[x,y,-z].map(n=>Math.round(n*1000)/1000))
const tracks=[new Track({route:read('../campus/route.json')}),new Track({route:valley}),
  ...locations.slice(2).map(destinationTrack)]
const dt=1/120
const gas={throttle:1}
const tap={...gas,drift:true}

// Start just before the leading edge. Drive through the normal physics step
// so the tests also catch missed triggers, incorrect input edges and rewards.
function enter(track,zone){
  const r=new Race(track,0,1,2,1)
  r.cars=r.order=[r.player]
  Object.assign(r.player,{s:zone.s-.1,x:zone.x,v:40})
  r.step(dt,gas)
  return r
}
function launch(track,z){
  const r=enter(track,z),p=r.player
  assert.ok(p.ramp)
  for(let i=0;i<120&&!p.air;i++){
    assert.ok(Math.abs(p.alt-z.height*((p.s-z.s)/z.length)**2)<1e-6)
    r.step(dt,gas)
  }
  assert.ok(p.air&&p.alt===z.height&&p.vy>0&&p.toLand>airWindow)
  assert.equal(p.jumps,1)
  return r
}
function land(r,perfect){
  const p=r.player,v=p.v,boost=p.boost
  let peak=p.alt
  for(let i=0;i<240&&p.air;i++){
    r.step(dt,p.toLand<=airWindow?tap:gas)
    peak=Math.max(peak,p.alt)
  }
  assert.ok(!p.air&&p.alt===0&&peak>2&&p.longest>25)
  assert.equal(p.perfect,+perfect)
  assert.equal(r.effect.kind,perfect?'perfect':'land')
  assert.equal(r.effect.metres,Math.round(p.longest))
  if(perfect){
    assert.ok(p.v>v+4&&p.boost>=boost+.15&&p.pulse>0)
    r.step(dt,tap)
    assert.equal(p.brake,0,'Holding the landing button must not apply the handbrake')
  }else assert.ok(p.v<v&&p.pulse===0)
}
function boostStrip(track,z){
  const r=enter(track,z),p=r.player
  assert.ok(p.v>43&&p.pulse>0&&p.pads===1&&r.effect.kind==='pad')
  // Contact can nudge a car back across the trigger. Only a new lap rearms it.
  p.s=z.s-.1
  r.step(dt,gas)
  assert.equal(p.pads,1)
  p.s=track.length+z.s-.1;p.lap=2
  r.step(dt,gas)
  assert.equal(p.pads,2)
}

function timingAndContact(track){
  const z=courseZones(track).find(z=>z.kind==='ramp')
  const early=launch(track,z)
  early.step(dt,tap)
  assert.equal(early.player.attempt,-1)
  land(early,false) // even another press inside the window cannot repair it
  const r=launch(track,z),p=r.player
  const other={...p,s:p.s+4,v:p.v-15,alt:0,air:false}
  const station=p.s
  r.contact(p,other)
  assert.equal(p.s,station)
  assert.equal(p.impact,0)
  r.resetPlayer()
  assert.equal(p.s,station)
  assert.ok(!p.air&&!p.ramp&&p.alt===0&&p.vy===0&&p.toLand===0&&p.pulse===0)
  Object.assign(other,{x:p.x,v:0})
  r.contact(p,other)
  assert.ok(p.impact>0&&p.s<station,'Same overlap on the ground must cause contact')
}

function photoFinish(track){
  const r=new Race(track,0,0,1,2),gate=r.cutGates[0]
  const place=(car,before,after)=>Object.assign(car,{prevS:gate.s-before,s:gate.s+after})
  for(const c of r.cars.slice(1,6))place(c,.1,.1)
  checkCut(r)
  assert.equal(gate.passed.size,5)
  assert.equal(r.gateIndex,0)
  // A qualified rival gets knocked back. The next two cars cross 25% and
  // 50% through one tick. Car 6 ends farther ahead but crossed second.
  r.cars[1].s=gate.s-1
  place(r.player,.05,.15)
  place(r.cars[6],.3,.3)
  checkCut(r)
  assert.equal(r.gateIndex,1)
  assert.deepEqual(r.cars.map(c=>c.out),[0,0,0,0,0,0,1,1])
  assert.equal(gate.passed.size,6)
}

function knockout(track,idle=false){
  const r=new Race(track,0,0,1,2),p=r.player
  let cmd={}
  for(let i=0;i<240/dt&&!r.finished;i++){
    // A novice reads the corner hint at 5 Hz, using only digital controls.
    if(!idle&&i%24===0){
      const a=r.advice()
      cmd={throttle:1,steer:Math.abs(p.x)>1.2?-Math.sign(p.x):0,
        brake:p.v*p.v>(a.speed/3.6)**2+25*a.distance?1:0}
    }
    r.step(dt,cmd)
  }
  assert.ok(r.finished)
  if(idle){
    assert.equal(p.out,1)
    assert.equal(p.finishTime,null)
    assert.equal(r.gateIndex,1)
    const end=r.time
    r.step(dt,gas)
    assert.equal(r.time,end)
    return
  }
  assert.ok(!p.out&&p.finishTime>0&&p.rank<=2)
  assert.deepEqual(r.cutGates.map(g=>g.passed.size),[6,4,2])
  assert.deepEqual(r.order.map(c=>c.out),[0,0,3,3,2,2,1,1])
  assert.ok(r.cars.slice(1).some(c=>c.jumps)&&r.cars.slice(1).some(c=>c.pads))
  console.log(courseId(track),r.zones.length,'zones, knockout P'+p.rank,p.finishTime.toFixed(2)+'s')
}

assert.equal(tracks.length,7)
for(const track of tracks){
  const classic=new Race(track),zones=courseZones(track)
  assert.equal(classic.zones.length+classic.cutGates.length,0)
  assert.ok(zones.some(z=>z.kind==='ramp')&&zones.some(z=>z.kind==='pad'))
  for(const z of zones){
    assert.ok(z.s>0&&z.s+z.length<track.length)
    assert.ok(Math.abs(z.x)+z.width/2<track.halfWidth(z.s))
    if(z.kind==='ramp')land(launch(track,z),true)
    else boostStrip(track,z)
  }
  for(const laps of [1,2,3,4,999]){
    let last=0
    for(const g of gates(track,laps,zones)){
      assert.ok(g.s>last&&g.s<track.length*laps)
      assert.ok(zones.every(z=>Math.abs(g.s%track.length-z.s)>40))
      last=g.s
    }
  }
  knockout(track)
}
timingAndContact(tracks[0])
photoFinish(tracks[0])
knockout(tracks[0],true)
console.log('PASS - seven circuits, landing window, pad rearming, reset, contact and knockout order')
