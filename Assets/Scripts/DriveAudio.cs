using System;
using System.Threading;
using UnityEngine;

/// <summary>Procedural, driver-relative mix. Attach to the player's car with a clip-free AudioSource.</summary>
[DisallowMultipleComponent, RequireComponent(typeof(AudioSource))]
public sealed class DriveAudio : MonoBehaviour
{
    // The game publishes controls at frame rate. Only the audio thread touches the
    // oscillators, filters, and envelopes. No allocations or Unity calls in the mixer.
    volatile float wantedSpeed, wantedRpm = 870f, wantedLoad, wantedSlip, wantedRain, wantedSnow;
    volatile int sampleRate;
    float pendingHit;

    public void SetState(float speedKmh, float rpm, float throttle, float slip, float rain, float snow)
    {
        wantedSpeed = Mathf.Clamp01(Mathf.Abs(speedKmh) / 270f);
        wantedRpm = Mathf.Clamp(rpm, 800f, 8100f);
        wantedLoad = Mathf.Clamp01(throttle);
        wantedSlip = Mathf.Clamp01(slip);
        wantedRain = Mathf.Clamp01(rain);
        wantedSnow = Mathf.Clamp01(snow);
    }

    public void Impact(float intensity)
    {
        float hit = Mathf.Clamp01(intensity);
        float prior;
        do {
            prior = Volatile.Read(ref pendingHit);
            if (prior >= hit) return;
        } while (Interlocked.CompareExchange(ref pendingHit, hit, prior) != prior);
    }

    void OnEnable()
    {
        var speaker = GetComponent<AudioSource>();
        speaker.spatialBlend = 0f;
        speaker.dopplerLevel = 0f;
        speaker.loop = true;
        speaker.playOnAwake = true;
        AudioSettings.OnAudioConfigurationChanged += RefreshDevice;
        RefreshDevice(false);
    }

    void OnDisable()
    {
        AudioSettings.OnAudioConfigurationChanged -= RefreshDevice;
        sampleRate = 0;
    }

    void RefreshDevice(bool changed)
    {
        sampleRate = AudioSettings.outputSampleRate;
    }

    // Unity calls this with interleaved channels, using the component as a generator.
    void OnAudioFilterRead(float[] data, int channels)
    {
        int hz = sampleRate;
        if (hz < 8000 || channels < 1) return;
        if (hz != rate) Configure(hz);
        float demand = wantedLoad, rev = wantedRpm, velocity = wantedSpeed;
        float drift = wantedSlip, wet = wantedRain, ice = wantedSnow;
        float hit = Interlocked.Exchange(ref pendingHit, 0f);
        if (hit > 0f) {
            dent = Math.Max(dent, hit);
            crack = Math.Max(crack, hit);
        }

        // A rapid lift or upshift briefly releases unburnt fuel in the exhaust.
        if (rpm > 3650f && (load - demand > .09f || rpm - rev > 320f)) {
            overrun = Math.Max(overrun, load * rpm / 8100f);
        }
        float scrubHz = 770f + 235f * speed + 151f * slip + 37f * Noise();
        left.squeal.Tune(rate, scrubHz, 14f);
        right.squeal.Tune(rate, scrubHz * 1.064f, 12f);

        for (int i = 0; i < data.Length; i += channels) {
            // Smooth the simulation steps without resetting audio phase as gears change.
            rpm += follow * (rev - rpm);
            speed += follow * (velocity - speed);
            load += follow * (demand - load);
            slip += follow * (drift - slip);
            rain += weather * (wet - rain);
            snow += weather * (ice - snow);
            float engine = Motor();
            float collision = Crash();
            float mid = engine + collision;
            float width = split * (.029f + load * .043f);
            float l = Surface(ref left) + width;
            float r = Surface(ref right) - width;
            float common = mid + .19f * (l + r);
            if (channels == 1) {
                data[i] = Limit(mid + .5f * (l + r));
            } else {
                data[i] = Limit(common + .62f * l);
                data[i + 1] = Limit(common + .62f * r);
                // Keep any dedicated subwoofer channel free of full-band noise.
                for (int c = 2; c < channels; c++)
                    data[i+c] = c == 3 && channels >= 6 ? 0f : Limit(common * .35f);
            }
        }
    }

    // A four-stroke V8 fires every 90 crank degrees. The cross-plane bank order
    // makes pulses in each exhaust runner uneven even at constant engine speed.
    float phase, jitter, pressure, edge, runner, valve, baseline, split, bankDC;
    int cylinder;
    Band muffler, intake, pipe, block;
    float Motor()
    {
        float revs = rpm / 8100f;
        phase += rpm * (4f / 60f) * dt * (1f + jitter);
        if (phase >= 1f) {
            phase -= 1f;
            cylinder = (cylinder + 1) & 7;
            float side = ((0b01001011 >> cylinder) & 1) == 0 ? -1f : 1f;
            jitter = (.046f - .035f * revs) * Noise();
            float spark = 1f + .14f * Noise();
            if (rpm > 7990f && (cylinder == 2 || cylinder == 5)) spark *= .22f;
            if (overrun > .12f && Noise() > .91f) spark += 1.8f * overrun;
            pressure += spark;
            edge += spark;
            runner += side * spark;
            valve += side * spark;
        }
        pressure *= burn;
        edge *= attack;
        runner *= exhaust;
        valve *= attack;
        overrun *= release;
        float pulse = pressure - edge;
        baseline += dc * (pulse - baseline);
        bankDC += dc * (runner - valve - bankDC);
        split = runner - valve - bankDC;
        float motor = pulse - baseline;
        float turbulence = Noise() * (.055f + load * .24f) * (.42f + pulse);
        float low = muffler.Run(motor + .5f * split);
        float bark = pipe.Run(motor - .3f * split + turbulence);
        float breath = intake.Run(motor + turbulence);
        float throb = block.Run(split);
        float volume = .16f + .21f * load + .08f * revs;
        return volume * (.48f * motor + .21f * split + .58f * low + .29f * throb
            + (.42f + .49f * load) * bark + (.26f + .57f * load * revs) * breath);
    }

    struct Ear
    {
        public float bass, air, rumble, tread, spray, tap;
        public Band squeal, drop;
    }

    Ear left, right;
    float Surface(ref Ear ear)
    {
        float noise = Noise();
        ear.bass += dc * (noise - ear.bass);
        ear.air += gust * (noise - ear.air);
        ear.rumble += gravel * (noise - ear.rumble);
        ear.tread += rubber * (noise - ear.tread);
        ear.spray += mist * (noise - ear.spray);
        float wind = (ear.air - ear.bass) * (.51f * speed * speed + .12f * snow);
        float tyres = (ear.rumble - ear.bass) * (.61f * speed);
        float tread = ear.tread - ear.air;
        float hiss = ear.spray - ear.tread;
        tyres += tread * speed * (.13f + .17f * snow);
        float drift = ear.squeal.Run(noise);
        tyres += slip * ((1f - .77f * snow) * 1.28f * drift + .21f * tread);
        // Individual drops excite the roof, while wheel spray grows with road speed.
        if (Noise() > 1f - dt * (70f + speed * 115f))
            ear.tap = .32f + .59f * Noise();
        ear.tap *= drip;
        float shower = ear.drop.Run(ear.tap * noise) * .61f + hiss * (.047f + .118f * speed);
        return wind + tyres + rain * shower;
    }

    float dent, crack, overrun;
    Band chassis, rattle;
    float Crash()
    {
        if (dent < 1e-7f) return 0f;
        float n = Noise();
        float result = 5.3f * chassis.Run(dent * n) + rattle.Run(crack * n) + .27f * crack * n;
        dent *= crush;
        crack *= snap;
        return result;
    }

    // Unity may switch sample rates on a headset or HDMI hot-plug.
    int rate;
    float rpm = 870f, load, speed, slip, rain, snow;
    float dt, dc, follow, weather, burn, attack, exhaust, release;
    float gust, gravel, rubber, mist, drip, crush, snap;
    float Decay(float seconds) => (float)Math.Exp(-dt / seconds);
    float Lowpass(float hz) => (float)(1.0 - Math.Exp(-2.0 * Math.PI * hz * dt));

    void Configure(int hz)
    {
        rate = hz;
        dt = 1f / hz;
        dc = Lowpass(31f);
        follow = 1f - Decay(.017f);
        weather = 1f - Decay(.14f);
        attack = Decay(.00014f);
        burn = Decay(.0018f);
        exhaust = Decay(.0024f);
        release = Decay(.092f);
        gust = Lowpass(410f);
        gravel = Lowpass(195f);
        rubber = Lowpass(1670f);
        mist = Lowpass(5200f);
        drip = Decay(.006f);
        crush = Decay(.136f);
        snap = Decay(.036f);
        muffler.Tune(hz, 115f, 1.19f);
        block.Tune(hz, 73f, 1.32f);
        pipe.Tune(hz, 390f, 1.6f);
        intake.Tune(hz, 1020f, 1.9f);
        chassis.Tune(hz, 87f, 1.55f);
        rattle.Tune(hz, 1280f, 2.33f);
        left.drop.Tune(hz, 1790f, 3.8f);
        right.drop.Tune(hz, 2020f, 4.1f);
    }

    // Constant-peak biquad bandpass. Coefficients only change on block boundaries.
    struct Band
    {
        float b, a1, a2, z1, z2;
        public void Tune(int rate, float hz, float q)
        {
            double w = 2.0 * Math.PI * hz / rate;
            double a = Math.Sin(w) / (2.0 * q);
            b = (float)(a / (1.0 + a));
            a1 = (float)(-2.0 * Math.Cos(w) / (1.0 + a));
            a2 = (float)((1.0 - a) / (1.0 + a));
        }
        public float Run(float x)
        {
            float y = b * x + z1;
            z1 = z2 - a1 * y;
            z2 = -b * x - a2 * y;
            return y;
        }
    }

    uint seed = 0x72657673;
    float Noise()
    {
        seed ^= seed << 13;
        seed ^= seed >> 17;
        seed ^= seed << 5;
        return (seed >> 8) * (1f / 8388608f) - 1f;
    }

    static float Limit(float v) => v / (1f + Math.Abs(v));
}
