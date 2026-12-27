// From the project root, run: dotnet run --project Tests/DriveCheck.csproj
// This is a headless driver of the real Handling class, with no Unity dependency.
// It supplies the same curvature and grade as the runtime Circuit on Route.json.
using System;
using System.IO;
using System.Linq;
using System.Numerics;
using System.Text.Json;
using static System.MathF;

static class DriveCheck
{
    sealed class Road
    {
        public readonly float length, step;
        public readonly float[] gates;
        readonly Vector3[] samples;

        public Road(string file)
        {
            using var doc = JsonDocument.Parse(File.ReadAllBytes(file));
            var json = doc.RootElement;
            length = json.GetProperty("length").GetSingle();
            step = json.GetProperty("step").GetSingle();
            gates = json.GetProperty("gates").EnumerateArray().Select(p => p.GetSingle()).ToArray();
            samples = json.GetProperty("points").EnumerateArray().Select(p =>
                new Vector3(p.GetProperty("x").GetSingle(), p.GetProperty("y").GetSingle(),
                            p.GetProperty("z").GetSingle())).ToArray();
            Check(Abs(samples.Length * step - length) < 0.01f, "spacing and loop length disagree");
            Check(gates.Length > 1 && gates[0] == 0 && gates[^1] < length, "invalid gates");
            for (int i = 1; i < gates.Length; ++i) Check(gates[i] > gates[i-1], "unordered gates");
            for (int i = 0; i < samples.Length; i++)
                Check(Abs(Vector3.Distance(samples[i], samples[(i+1)%samples.Length]) - step) < .05f,
                      $"uneven spacing or discontinuity at point {i}");
        }

        Vector3 Point(float s)
        {
            float f = (s - Floor(s/length)*length)/step;
            int i = (int)Floor(f);
            return Vector3.Lerp(samples[i % samples.Length], samples[(i+1) % samples.Length], f-i);
        }

        public Vector3 Forward(float s) => Vector3.Normalize(Point(s+2.7f)-Point(s-2.7f));

        public float Curve(float s)
        {
            Vector3 a = Forward(s-3), b = Forward(s+3);
            return (a.Z*b.X-a.X*b.Z)/6;
        }
    }

    static void Check(bool ok, string message)
    {
        if (!ok) throw new InvalidOperationException(message);
    }

    readonly record struct Weather(string name, float rain, float snow, float grip);

    // One continuous press from 100 km/h on level pavement. Begin off
    // throttle to include actuator response. The first sign change is rest.
    static double Brake(Road road, Weather w, float dt)
    {
        var car = new Handling { speed = 100/3.6f };
        int i = 0;
        for (; i*dt < 10 && car.speed > 0; ++i)
            car.Step(dt, road.length, 0, 0, -1, 0, false, w.rain, w.snow);
        Check(car.speed <= 0 && car.travelled > 20 && car.travelled < 90, "failure to brake");
        Console.WriteLine($"{w.name,5}  100-0 km/h: {car.travelled,5:F2} m in {i*dt:F2} s");
        return car.travelled;
    }

    static void RailAndReverse(Road road, float dt)
    {
        foreach (int side in new [] { -1, 1 })
        {
            var car = new Handling { speed = 30 };
            float before = 0;
            for (int i = 0; i*dt < 5 && car.impact == 0; i++)
            {
                before = car.speed;
                car.Step(dt, road.length, 0, 0, 1, side, false, 0, 0);
                Check(Abs(car.lateral) <= 5.13f, "rail tunnelling");
            }
            Check(car.impact > 0 && car.speed < before && car.heading * side < 0, "rail rebound");
            Console.WriteLine($"Rail {side,2}  {before*3.6f:F1} -> {car.speed*3.6f:F1} km/h, rebound {car.heading:F3} rad");
            car.Reset(0);
            Check(car.speed == 0 && car.heading == 0 && car.lateral == 0 && car.impact == 0,
                  "reset left residual velocity or impact");
        }
        var reverse = new Handling();
        for (int i = 0; i*dt < 3; i++)
            reverse.Step(dt, road.length, 0, 0, -1, 0, false, 0, 0);
        Check(reverse.speed < -1 && reverse.speed >= -11 && reverse.travelled < 0 &&
              Math.Abs(reverse.distance - road.length - reverse.travelled) < .1, "reverse wrap");
        Console.WriteLine($"Reverse {reverse.speed*3.6f:F1} km/h, {reverse.travelled:F2} m, chainage {reverse.distance:F2} m");
        for (int i = 0; i*dt < 3; i++)
            reverse.Step(dt, road.length, 0, 0, 0, 0, true, 0, 0);
        Check(reverse.speed == 0, "handbrake should stop a reversing car");
    }

    // Follow the centreline using only throttle/brake and steering inputs.
    // Plan braking before each bend from curvature samples ahead of the car.
    static void Lap(Road road, Weather w, float dt, bool tour)
    {
        var car = new Handling();
        int frame = 0, next = 1;
        float peakOffset = 0, peakSpeed = 0;
        while (frame*dt < 720)
        {
            float s = car.distance, v = car.speed, v2 = v*v;
            // Match Mistline.Guide during the 100 Hz run, and challenge
            // the steering response with a higher speed cap at 50/120 Hz.
            float target2 = tour ? 32*32 : 48*48;
            for (int d = 0; d <= (tour ? 184 : 240); d += 4)
            {
                float curve = Abs(road.Curve(s+d));
                float safe2 = 8.7f*w.grip / Max(.0001f, curve);
                target2 = Min(target2, safe2 + 2*8*w.grip*Max(0, d-6));
            }
            float throttle = v > Sqrt(target2)+.5f ? -1 : v < Sqrt(target2)-.5f ? 1 : 0;
            float look = Max(6, v*.54f);
            float bend = road.Curve(s+.11f*v);
            float heading = .0057f*bend*v2/w.grip;
            float turn = bend + 2*(heading-car.heading)/look - 2*car.lateral/(look*look);
            turn = Math.Clamp(turn*Max(v2/(12.8f*w.grip), 1/.263f), -1, 1);
            car.Step(dt, road.length, road.Curve(s), road.Forward(s).Y,
                     throttle, turn, false, w.rain, w.snow, false);
            ++frame;
            Check(car.impact == 0 && car.distance >= 0 && car.distance < road.length &&
                  (car.speed > 0 || frame*dt < .15f) && float.IsFinite(car.rpm), $"invalid motion at {s:F1} m");
            peakOffset = Max(peakOffset, Abs(car.lateral));
            peakSpeed = Max(peakSpeed, car.speed);
            if (next < road.gates.Length && car.distance >= road.gates[next]) ++next;
            if (car.distance < s)
            {
                Check(next == road.gates.Length && Math.Abs(car.travelled-road.length) < 2,
                      "premature wrap or missing gate");
                Console.WriteLine($"{w.name,5}  lap {frame*dt:F2} s, {next} gates, max offset {peakOffset:F2} m, top {peakSpeed*3.6f:F1} km/h, no impacts");
                return;
            }
        }
        throw new InvalidOperationException("lap timed out");
    }

    static void TapTest(Road road) {
        foreach(int kmh in new[]{50,100,160})foreach(int press in new[]{10,18,26,40}) {
            var car=new Handling{speed=kmh/3.6f};
            float peak=0,angle=0; int hits=0;
            for(int i=0;i<400;i++){
                car.Step(.01f,road.length,0,0,0,i<press?1:0,false,0,0);
                peak=Max(peak,Abs(car.lateral));
                if(i==press+50)angle=Abs(car.heading*180/PI);
                if(car.impact>0)hits++;
                car.impact=0;
            }
            Check(hits==0 && peak<1.4f && angle<1.1f,"Default steering did not settle");
            if(press==18) Check(peak>.05f && peak<.28f,"180ms tap must give a small, visible correction");
            Console.WriteLine($"Tap {kmh} km/h {press*10}ms: max offset {peak:F3} m in 4s, angle after 0.5s {angle:F2} deg, hits {hits}");
        }
    }

    static void ResponseChecks(Road road) {
        foreach(int side in new[]{-1,1})foreach(float grip in new[]{1f,.76f,.55f}) {
            float last=0;
            for(int mode=0;mode<3;mode++) {
                var car=new Handling{speed=100/3.6f,steeringMode=mode};
                for(int frame=0;frame<420;frame++) {
                    car.Step(.01f,road.length,0,0,1,frame<18?side:0,false,grip==.76f?1:0,grip==.55f?1:0);
                    Check(car.impact==0,"tap contacted a rail");
                }
                Check(car.lateral*side>last && Abs(car.lateral)<.72f && Abs(car.heading)<.001f,"invalid steering preset");
                last=Abs(car.lateral);
            }
        }
        var stop=new Handling{speed=12};
        for(int i=0;i<200 && stop.speed>0;i++)stop.Step(.01f,road.length,0,0,-1,0,false,0,0);
        for(int i=0;i<30;i++)stop.Step(.01f,road.length,0,0,-1,0,false,0,0);
        Check(stop.speed==0,"entered reverse prematurely");
        for(int i=0;i<45;i++)stop.Step(.01f,road.length,0,0,-1,0,false,0,0);
        Check(stop.speed<0,"reverse did not engage");
        Console.WriteLine("Three steering settings, left/right throttle taps on all weather types and brake interlock passed.");
    }
    static void Main(string[] args)
    {
        var road = new Road(args.Length > 0 ? args[0] : "Assets/Resources/Route.json");
        TapTest(road);
        ResponseChecks(road);
        Weather[] scenarios = { new("clear",0,0,1), new("rain",1,0,.76f), new("snow",0,1,.55f) };
        foreach (int hz in new [] {50, 100, 120})
        {
            float dt = 1f/hz;
            Console.WriteLine($"--- {road.length:F1} m at {hz} Hz ({(hz==100?"tour":"stress")}) ---");
            double[] stops = scenarios.Select(weather => Brake(road, weather, dt)).ToArray();
            Check(stops[0] < stops[1] && stops[1] < stops[2], "bad wet or snowy grip");
            RailAndReverse(road, dt);
            foreach (var w in scenarios) Lap(road, w, dt, hz==100);
        }
    }
}
