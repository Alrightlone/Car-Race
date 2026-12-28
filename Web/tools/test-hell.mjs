// Run the same attack-minded driver against both tiers. It stays on the
// throttle on GP circuits, cuts the apex and releases nitro on corner exit.
// This reproduces long unopposed leads that a cautious braking test misses.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Race,specs} from '../src/race.js'
import {HELL} from '../src/hell.js'
import {Track} from '../src/track.js'
import {launchBoost,onApproach,courseId,formatIds} from '../src/challenge.js'
import {locations,destinationTrack} from '../src/destinations.js'

const read=name=>JSON.parse(readFileSync(new URL(name,import.meta.url)))
const mountain=read('../../Assets/Resources/Route.json')
mountain.points=mountain.points.map(({x,y,z})=>[x,y,-z].map(n=>Math.round(n*1000)/1000))
const tracks=[new Track({route:read('../campus/route.json')}),new Track({route:mountain}),
  ...locations.slice(2).map(destinationTrack)]
const dt=1/120
const clamp=(x,l,h)=>Math.min(h,Math.max(l,x))

function drive(r,plan){
  const p=r.player,t=r.track,road=r.road
  const bend=t.curve(p.s),arc=bend*p.v*p.v/Math.max(.6,1-p.x*bend)
  const assist=r.steeringAssist*p.grip
  let line=clamp(t.curve(p.s+16)*290,-2.45,2.45)
  const z=onApproach(r,p)
  if(z&&!p.ramp&&!p.air&&z.s-(p.s-(p.lap-1)*t.length)<p.v*1.42)line=z.x
  const target=road.at(plan,p.s)
  return {throttle:1,brake:+(!t.gp&&p.v>target+3.1),
    steer:clamp(((line-p.x)*8.8-p.vx*.6+(arc-clamp(arc,-assist,assist)))/(.88*p.grip),-1,1),
    boost:p.v>9&&target>p.v+1&&road.at(plan,p.s+42)>p.v-1,drift:p.air&&p.toLand<.33}
}

function run(track,difficulty,format,laps,model=6,strategy=1){
  const race=new Race(track,model,difficulty,laps,format,strategy)
  const p=race.player
  const plan=race.road.speeds(.89*p.grip,15,p.top)
  if(format)launchBoost(p)
  let cmd,maxLead=0,leadTicks=0,samples=0,leadChanges=0,wasLeading=false
  for(let i=0;!race.finished&&i<240*120*laps;i++){
    if(i%6===0)cmd=drive(race,plan)
    race.step(dt,cmd)
    if(i%12)continue
    for(const c of race.cars){
      assert.ok(Number.isFinite(c.s+c.v+c.x+c.vx+c.steer+c.boost+c.pitch))
      assert.ok(c.boost>=0&&c.boost<=1&&c.v>=0)
      assert.equal(c.spec,specs[c.model])
      assert.equal(c.top,c.spec.top/3.6)
      assert.equal(c.grip,(track.gp?.30:.34)*c.spec.grip)
      assert.equal(race.order[c.rank-1],c)
    }
    if(p.s<0||p.out)continue
    const rival=race.order.find(c=>c.id&&!c.out)
    if(rival.finishTime!==null)continue
    const gap=p.s-rival.s
    maxLead=Math.max(maxLead,gap)
    leadTicks+=+(gap>0);samples++
    if(wasLeading&&gap<=0)leadChanges++
    wasLeading=gap>0
  }
  assert.ok(race.finished)
  assert.ok(p.out?format===2&&p.finishTime===null:p.lapTimes.length===laps&&p.finishTime>0)
  if(format===2)assert.ok(p.out||race.gateIndex===3)
  if(difficulty===HELL){
    assert.ok(race.cars.slice(1).every(c=>c.s>0&&Number.isFinite(c.reaction)))
    if(format){
      assert.ok(race.cars.slice(1).some(c=>c.perfect>0))
      assert.ok(race.cars.slice(1).some(c=>c.pads>0))
    }
  }
  return {maxLead,share:leadTicks/samples,leadChanges,rank:p.rank,out:p.out}
}

// With no rivals present, identical commands must produce identical motion.
const solo=[2,HELL].map(d=>{
  const r=new Race(tracks[0],6,d,2,1)
  r.cars=r.order=[r.player]
  return r
})
for(let i=0;i<120*15;i++){
  for(const r of solo)r.step(dt,{throttle:1,boost:i>240&&i<450,steer:Math.sin(i*.009)})
  const [a,b]=solo.map(r=>r.player)
  for(const k of ['s','x','v','vx','boost','lap','gear','alt'])assert.equal(a[k],b[k])
}

let totalPasses=0,won=0,beaten=0
for(const track of tracks){
  for(const format of [0,1]){
    const pro=run(track,2,format,3),hell=run(track,HELL,format,3)
    totalPasses+=hell.leadChanges
    if(hell.rank===1)won++
    else beaten++
    console.log(courseId(track),formatIds[format],'peak lead (m)',Math.round(pro.maxLead),'->',Math.round(hell.maxLead),
      'time ahead',Math.round(pro.share*100)+'% ->',Math.round(hell.share*100)+'%','P'+hell.rank)
    assert.ok(hell.maxLead<100,'Runaway lead on '+courseId(track))
    if(pro.maxLead>150)assert.ok(hell.maxLead<pro.maxLead*.45)
  }
  const cut=run(track,HELL,2,2)
  console.log(courseId(track),'knockout',cut.out?'cut '+cut.out:'finish','P'+cut.rank)
}
assert.ok(totalPasses>10&&won&&beaten)
console.log('PASS: same player physics, all seven tracks, three formats, '+won+' wins and '+beaten+' losses for test driver, '+totalPasses+' lead losses')
