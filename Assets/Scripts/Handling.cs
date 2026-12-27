using System;

// Metres, seconds, radians. State is expressed in the road's moving frame.
// The keyboard uses a progressive rack and yaw damping. Analogue tour commands bypass the keyboard filter.
public sealed class Handling
{
    public float speed, lateral, heading, steering, roll, pitch, slide, rpm = 870;
    public float impact, throttle, brake, skid, distance;
    public int gear = 1;
    public double travelled;
    // 0 comfort, 1 balanced, 2 sport. Never change a human driver's lateral position directly.
    public int steeringMode;
    float rack, reverseWait, rebound;
    bool reverseInterlock;

    static readonly float[] limits = { 0, 18.2f, 28, 39, 51, 64, 79, 93 };
    static float Clip(float n, float l, float r) => Math.Max(l, Math.Min(r,n));
    static float Approach(float a, float b, float delta) => a + Clip(b-a,-delta,delta);
    public void Reset(float at) {
        reverseInterlock=false; rack=reverseWait=rebound=0;
        distance=at; steering=heading=lateral=speed=slide=roll=pitch=impact=skid=brake=throttle=0;
        rpm=870; gear=1;
    }
    public void Step(float dt, float length, float curvature, float slope,
                     float accelerator, float turn, bool handbrake, float rain, float snow, bool keyboard=true) {
        float abs=Math.Abs(speed);
        float grip=(1-.24f*rain-.45f*snow)*(Math.Abs(lateral)>4.75f?.78f:1);
        rebound=Math.Max(0,rebound-dt);
        float sensitivity=steeringMode==0?.98f:steeringMode==1?1.12f:1.32f;
        if(keyboard) {
            // Press begins with a fine adjustment. Crossing zero or releasing is quicker.
            float rate=(turn*rack<0?8.7f:turn==0?6.8f:(2.85f+Clip((18-abs)*.046f,0,.72f))*sensitivity);
            rack=Approach(rack,turn,dt*rate);
            float fine=steeringMode==0?.43f:steeringMode==1?.58f:.74f;
            steering=rack*(fine+(1-fine)*Math.Abs(rack));
        } else {
            steering=Approach(steering,turn,dt*(turn==0 || turn*steering<0?5.6f:3.35f));
            rack=steering;
        }
        if(accelerator>=0 || !keyboard) {reverseInterlock=false;reverseWait=0;}
        else if(speed>.26f)reverseInterlock=true;
        if(reverseInterlock && speed<=.26f && (reverseWait+=dt)<.40f) {
            speed=abs=0;accelerator=0;
        }

        throttle=Approach(throttle,Math.Abs(accelerator),dt*5);
        bool slowing=accelerator*speed<0 && abs>.26f;
        brake=handbrake?1:slowing?throttle:reverseInterlock&&reverseWait<.4f?1:0;
        if(gear<7 && abs>limits[gear]*.96f)gear++;
        else if(gear>1 && abs<limits[gear-1]*.83f)gear--;
        float power=9.8f/(1+abs*.024f);
        float acceleration=slowing? -Math.Sign(speed)*13.9f*grip*throttle :
          Math.Sign(accelerator)*throttle*Math.Min(power,11*grip);
        if(handbrake)acceleration=-Math.Sign(speed)*8f*grip;
        float dv=acceleration-9.81f*slope-.00073f*speed*abs;
        speed=Approach(speed+dv*dt,0,(.43f+(accelerator==0?1.35f:0))*dt);
        if(abs<.5f && accelerator==0 || handbrake && abs<.5f) speed=0;
        speed=Clip(speed,-11,83);
        float maxYaw=Math.Min(abs*.263f,12.8f*grip/Math.Max(3,abs));
        float yaw=steering*maxYaw*Math.Sign(speed)*(handbrake?1.47f:1);
        if(keyboard && !handbrake && abs>.05f) {
            float authority=Clip(abs/4,0,1);
            // Stabilise the heading relative to the road, never pull back to the lane centre.
            // Held inputs retain full lock on a hairpin. The driver can still miss the apex.
            float release=turn==0?1:0;
            float damping=(steeringMode==0?4.6f:steeringMode==1?3.65f:2.8f)*authority;
            float unwind=Clip(heading*damping,-maxYaw*.84f,maxYaw*.84f);
            float bias=Clip(curvature*speed,-maxYaw*.42f,maxYaw*.42f);
            float outHeading=heading*Math.Sign(yaw);
            float cut=Clip((outHeading-.055f)*3.8f,0,.92f);
            yaw*=1-cut;
            yaw+=release*(bias-unwind)+(1-release)*bias*(1-Math.Abs(steering))*.7f;
            if(turn*heading*speed<0)yaw-=unwind*.42f;
            if(rebound>0 && yaw*lateral*speed>0)yaw*=.12f;
            yaw=Clip(yaw,-maxYaw,maxYaw);
        }
        float load=yaw*speed;
        slide=Approach(slide, -load*(handbrake?.036f:keyboard?.0017f:.0057f)/grip, dt*(handbrake?1.9f:2.6f)*grip);
        float advance=speed*(float)Math.Cos(heading+slide)*dt/Math.Max(.63f,1-curvature*lateral);
        lateral+=speed*(float)Math.Sin(heading+slide)*dt;
        heading=Clip(heading+yaw*dt-curvature*advance,-1.25f,1.25f);
        pitch=Approach(pitch,Clip(-dv*.123f,-1.75f,2.1f),dt*8);
        roll=Approach(roll,load*.224f,dt*13);
        skid=Clip((Math.Abs(load)/grip-8.8f)*.22f+(handbrake?abs*.09f:0),0,1);
        float bound=5.13f-1.85f*Math.Abs((float)Math.Sin(heading));
        if(Math.Abs(lateral)>bound) {
            int side=Math.Sign(lateral);
            float severity=Clip(abs*Math.Abs((float)Math.Sin(heading+slide))/15f,.025f,1);
            if(rebound<=0) {
                impact=severity;
                speed*=.967f-.47f*severity;
            } else speed*=.998f;
            lateral=side*(bound-.065f);
            heading=-side*(.013f+.056f*severity)*(speed<0?-1:1);
            if(steering*side>0)rack=steering=0;
            rebound=.21f;
            slide=0;
        }
        distance=(distance+advance)%length;
        if(distance<0)distance+=length;
        travelled+=advance;
        rpm=Approach(rpm,Clip(870+abs/limits[gear]*7060+throttle*405,870,8100),dt*15000);
    }
}
