// Native Web Audio nodes keep mixing when a frame takes longer than expected.
// The only source material is combustion pulses and filtered random noise.
const clamp = x => Math.min(1, Math.max(0, x))
const rpmBase = 4200
const banks = [
  ['LRLLRLRR',17], ['LRLRLR',11], ['LRLRLRLRLR',6], ['LRLRLRLRLR',13],
  ['LRLRLRLR',8], ['LRRLRLLR',23], ['LRLRLR',5]
]
const rand = () => Math.random() * 2 - 1

function motor(ctx, model) {
  // 720 degrees in 960 samples at 4200 rpm. Model each exhaust bank's different
  // path length, cylinder imbalance and a small cycle-to-cycle firing jitter.
  const cycle = 960, n = 72 * cycle
  const buf = ctx.createBuffer(1, n, cycle * rpmBase / 120)
  const wave = buf.getChannelData(0)
  const [order, lag] = banks[model], spacing = cycle / order.length
  const pulse = new Float32Array(410)
  for (let i = 0; i < pulse.length; i++) {
    const pressure = Math.exp(-i / 49) - Math.exp(-i / 4)
    const reflected = Math.max(0, i - 32)
    const ring = Math.sin(i * .132) * Math.exp(-i / 27)
    pulse[i] = pressure + .12 * ring -
      .68 * (Math.exp(-reflected / 69) - Math.exp(-reflected / 10))
  }
  for (let offset = 0; offset < n; offset += cycle) {
    for (let j = 0; j < order.length; j++) {
      const side = order[j] === 'L' ? 1 : -1
      const delay = side * lag + 2.7 * rand()
      const t = Math.round(offset + j * spacing + delay)
      const strength = 1 + .29 * side + .26 * rand() + .16 * Math.cos(j * 3.7)
      for (let i = 0; i < pulse.length; i++) {
        wave[(t + i + n) % n] += pulse[i] * strength * (1 + .22 * rand())
      }
    }
  }
  const mean = wave.reduce((sum, x) => sum + x, 0) / n
  const rms = Math.sqrt(wave.reduce((sum, x) => sum + (x - mean) ** 2, 0) / n)
  for (let i = 0; i < n; i++) wave[i] = (wave[i] - mean) * (.2 / rms)
  if(model===6){
    // Harmonics of the rear electric motor, synchronised to the loop boundary.
    for(let i=0;i<n;i++)wave[i]+=.026*Math.sin(i*2*Math.PI*17/cycle)+.012*Math.sin(i*2*Math.PI*34/cycle)
  }
  return buf
}

function volume(ctx, out, value = 0) {
  const node = ctx.createGain()
  node.gain.value = value
  node.connect(out)
  return node
}

function filter(ctx, out, type, hz, q, db = 0) {
  const f = ctx.createBiquadFilter()
  f.type = type
  f.frequency.value = hz
  f.Q.value = q
  f.gain.value = db
  f.connect(out)
  return f
}

function slide(param, value, t, smooth = .03) {
  param.setTargetAtTime(value, t, smooth)
}

export class GameAudio {
  constructor() {
    this.muted = false
    this.motors = []
  }

  unlock() {
    if (this.disabled) return
    try {
      if (!this.ctx) {
        const Context = window.AudioContext || window.webkitAudioContext
        const ctx = this.ctx = new Context({ latencyHint: 'interactive' })
        this.master = volume(ctx, ctx.destination, this.muted ? 0 : .72)
        const mix = this.mix = ctx.createDynamicsCompressor()
        mix.threshold.value = -10
        mix.knee.value = 9
        mix.ratio.value = 6
        mix.attack.value = .003
        mix.release.value = .13
        mix.connect(this.master)
        this.noise = ctx.createBuffer(2, ctx.sampleRate * 2, ctx.sampleRate)
        for (let channel = 0; channel < 2; channel++) {
          const data = this.noise.getChannelData(channel)
          for (let i = 0; i < data.length; i++) data[i] = rand()
        }
      }
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {})
    } catch {
      // A blocked or absent Web Audio API must never prevent a start.
      this.disabled = true
      this.ctx = null
    }
  }

  setMuted(muted) {
    this.muted = muted
    if (this.ctx) slide(this.master.gain, muted ? 0 : .72, this.ctx.currentTime, .008)
  }

  // One-shots for the timing lights, menu and transients on track.
  tone(out, at, hz, endHz, peak, length, noiseQ) {
    const ctx = this.ctx
    const gain = volume(ctx, out)
    gain.gain.setValueAtTime(0, at)
    gain.gain.linearRampToValueAtTime(peak, at + .005)
    gain.gain.exponentialRampToValueAtTime(.0001, at + length)
    const node = noiseQ ? ctx.createBufferSource() : ctx.createOscillator()
    const pitch = noiseQ ? filter(ctx, gain, 'bandpass', hz, noiseQ) : node
    if (noiseQ) node.buffer = this.noise
    pitch.frequency.setValueAtTime(hz, at)
    pitch.frequency.exponentialRampToValueAtTime(endHz, at + length)
    node.connect(noiseQ ? pitch : gain)
    node.start(at, noiseQ ? Math.random() : 0)
    node.stop(at + length)
  }

  cue(name) {
    if (!this.ctx || this.muted) return
    const t = this.ctx.currentTime
    const note = (delay, hz, duration, gain = .2) =>
      this.tone(this.mix, t + delay, hz, hz, gain, duration)
    switch (name) {
      case 'select':
        this.tone(this.mix, t, 980, 560, .115, .065)
        this.tone(this.mix, t, 3900, 1000, .26, .038, 1)
        break
      case 'confirm':
        this.tone(this.mix, t, 185, 50, .33, .24)
        note(0, 494, .15)
        note(.058, 740, .2)
        break
      case 'tick':
        note(0, 660, .26, .31)
        note(0, 1320, .15, .075)
        break
      case 'go':
        note(0, 988, .65, .34)
        note(0, 1976, .42, .07)
        this.tone(this.mix, t, 145, 46, .35, .38)
        break
      case 'out':
        this.tone(this.mix,t,360,73,.25,.64)
        this.tone(this.mix,t+.09,221,53,.24,.71)
        break
      case 'finish':
        this.tone(this.mix, t, 140, 50, .38, .62)
        ;[370, 494, 554, 740, 988].forEach((hz, i) => {
          note(i * .095, hz, .85, .175)
          note(i * .095, hz / 2, 1.1, .095)
        })
    }
  }

  build(race) {
    const ctx = this.ctx
    const bus = this.bus = volume(ctx, this.mix)
    this.sources = []
    const loop = (buffer, out) => {
      const src = ctx.createBufferSource()
      src.buffer = buffer
      src.loop = true
      src.connect(out)
      src.start(ctx.currentTime, Math.random() * buffer.duration)
      this.sources.push(src)
      return src.playbackRate
    }
    const hiss = (hz, q) => {
      const level = volume(ctx, bus)
      const band = filter(ctx, level, 'bandpass', hz, q)
      loop(this.noise, band)
      return { level: level.gain, hz: band.frequency }
    }
    this.road = hiss(215, .81)
    this.wind = hiss(530, .68)
    this.scrub = hiss(920, 12)
    this.boost = hiss(1950, .74)
    this.turbulence = hiss(780, .92)

    const block = filter(ctx, bus, 'highpass', 42, -3)
    const body = filter(ctx, block, 'peaking', 119, 1.25, 3)
    const intake = filter(ctx, body, 'peaking', 830, 1.35, 2.8)
    this.voices = race.cars.map(car => {
      const main = car === race.player
      const model = car.model ?? 0
      const buffer = this.motors[model] ??= motor(ctx, model)
      const pan = !main && ctx.createStereoPanner ? ctx.createStereoPanner() : null
      if (pan) pan.connect(bus)
      const level = volume(ctx, main ? intake : pan || bus)
      const low = filter(ctx, level, 'lowpass', 760, -3)
      const rate = loop(buffer, low)
      rate.value = .24
      return { rate, level: level.gain, cutoff: low.frequency, pan: pan?.pan }
    })
    this.race = race
    this.elapsed = 0
    this.hit = this.lastHit = this.lastShift = 0
    this.lastEffect=null
    this.airborne=false
    this.qualified=-Infinity
    this.lastLoad = 0
    this.lastGear = race.player.gear
    this.boosting = false
  }

  update(race, mode, dt, throttle = 0) {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    const countdown = mode === 'countdown'
    const active = (countdown || mode === 'race') && race
    if (this.bus && (mode === 'garage' || race !== this.race || mode === 'finish')) {
      slide(this.bus.gain, 0, t, .045)
      for (const source of this.sources) source.stop(t + .26)
      this.bus = this.race = this.sources = this.voices = null
    }
    if (!active) {
      if (this.bus && !this.paused) slide(this.bus.gain, 0, t, .032)
      this.paused = true
      return
    }
    if (!this.bus) this.build(race)
    this.paused = false
    this.elapsed += dt
    const p = race.player
    const speed = clamp(Math.abs(p.v) / 78)
    const skid = clamp(p.skid || Math.abs(p.drift) * 3)
    const load = clamp(countdown ? throttle : p.throttle)
    const player = this.voices[0]
    // Launch control cuts ignition on the grid. During takeoff the clutch
    // slips briefly instead of instantly pulling the engine back to idle.
    const limiter = countdown ? Math.max(0, Math.sin(36 * this.elapsed)) : 0
    const launch = clamp(1 - p.v / 12) * load
    const rev = countdown ? 1050 + load * (3620 - limiter * 780)
      : p.rpm + launch * 1910
    const torque = load * (1 - .70 * limiter) * (p.shift > 0 ? .23 : 1)
    const overdrive = p.boosting||p.pulse>0 ? 1 : 0
    if(p.air&&!this.airborne)this.tone(this.bus,t,440,3500,.68,.5,1.36)
    this.airborne=p.air
    if(this.lastEffect!==race.effect&&race.effect){
      const kind=race.effect.kind
      this.lastEffect=race.effect
      if(kind==='land'||kind==='perfect'){
        this.tone(this.bus,t,121,38,.53,.3)
        this.tone(this.bus,t,1500,215,1.22,.24,.8)
      }
      if(kind!=='land'){
        this.tone(this.bus,t,530,2500,.62,.51,1.15)
        this.tone(this.bus,t,355,kind==='perfect'?1060:625,.12,.27)
        if(kind==='perfect')this.tone(this.bus,t+.125,812,1530,.12,.38)
      }
    }
    if(race.qualifiedAt>this.qualified){
      this.qualified=race.qualifiedAt
      this.tone(this.bus,t,523,523,.19,.22)
      this.tone(this.bus,t+.105,784,784,.19,.28)
    }
    slide(this.bus.gain, countdown ? .67 : .88, t, .07)
    slide(player.rate, rev / rpmBase * (1 + .007 * rand()), t, .026)
    slide(player.cutoff, 890 + 2160 * torque + .17 * rev, t)
    slide(player.level, .169 + .245 * torque + .13 * rev / 8200 + .043 * overdrive, t, .019)
    slide(this.turbulence.level, .20 * torque * rev / 8200, t)
    slide(this.wind.level, .50 * speed * speed, t)
    slide(this.road.level, p.air?0:.45 * speed + .41 * skid, t)
    slide(this.scrub.level, p.air?0:2.25 * skid * clamp(speed * 8), t, .055)
    slide(this.scrub.hz, 740 + 300 * speed + 95 * skid + 45 * rand(), t)
    slide(this.boost.level, .37 * overdrive, t, .06)
    slide(this.boost.hz, 910 + speed * 1700, t, .12)

    // Rival exhaust: occluded with distance, panned by bearing, Doppler
    // from relative closing speed. Wrap on the circuit even across laps.
    const length = race.track.length
    for (let i = 1; i < race.cars.length; i++) {
      const car = race.cars[i], voice = this.voices[i]
      if(car.out){slide(voice.level,0,t,.05);continue}
      let ds = car.s - p.s
      ds -= Math.round(ds / length) * length
      const dx = car.x - p.x
      const distance = Math.hypot(ds, dx, 1.8)
      const near = clamp(1 - distance / 85) / (1 + distance * .124)
      slide(voice.level, near * .44, t, .045)
      if (near < .005) continue
      const closing = (p.v - car.v) * ds / distance
      const gridRev = 3200 * Math.max(0, Math.sin(6 * this.elapsed + i * 2.4)) ** 2
      const rpm = countdown ? 1200 + gridRev : car.rpm
      slide(voice.rate, rpm / rpmBase * 343 / (343 - closing), t)
      slide(voice.cutoff, 460 + 2240 * near, t)
      if (voice.pan) slide(voice.pan, dx / distance, t)
    }
    if (p.impact > this.hit + .03 && t - this.lastHit > .12) {
      const amount = .36 + .64 * clamp(p.impact)
      this.tone(this.bus, t, 155, 46, .68 * amount, .34)
      this.tone(this.bus, t, 460, 82, 2.2 * amount, .43, .73)
      this.tone(this.bus, t, 4500, 620, .82 * amount, .19, .74)
      this.lastHit = t
    }
    if ((p.gear > this.lastGear || (this.lastLoad >= .8 && load < .8 && rev > 4150))
      && t - this.lastShift > .22) {
      this.tone(this.bus, t, 330, 89, 1.35, .19, 1)
      this.tone(this.bus, t + .044, 1900, 540, .44, .16, 1.24)
      this.lastShift = t
    }
    if (p.boosting && !this.boosting) {
      this.tone(this.bus, t, 113, 49, .39, .47)
      this.tone(this.bus, t, 490, 3100, .95, .63, .92)
    } else if (!p.boosting && this.boosting) {
      this.tone(this.bus, t, 3250, 550, .58, .37, 1.6)
    }
    this.boosting = p.boosting
    this.lastLoad = load
    this.lastGear = p.gear
    this.hit = p.impact
  }
}
