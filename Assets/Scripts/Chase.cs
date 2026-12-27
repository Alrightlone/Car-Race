using System.Collections.Generic;
using UnityEngine;

[RequireComponent(typeof(Camera))]
public sealed class Chase : MonoBehaviour
{
    // The road has no collision mesh. Sample its ribbon so the camera stays
    // clear of the rails, lamp posts and outside trees even in a hairpin.
    const float CameraEdge = 5.12f;
    Camera lens;
    int previousView = -1;
    bool previousRear;
    float time, orbit, pan, distance, height, fov, tilt, bank;
    Circuit indexed;
    readonly List<Sight> sights = new List<Sight>();

    struct Sight
    {
        public Vector3 point;
        public float station, approach, full, release, end, lift, framing;
        public bool shop;
    }

    static Vector3 Flat(Vector3 v)
    {
        v.y = 0;
        return v.normalized;
    }
    static Vector3 Yaw(Vector3 v, float angle) => Quaternion.AngleAxis(angle, Vector3.up)*v;
    static float Angle(Vector3 from, Vector3 to) => Vector3.SignedAngle(from, to, Vector3.up);
    static float Degrees(float dy, float dx) => Mathf.Atan2(dy,dx)*Mathf.Rad2Deg;
    static float Ease(float a, float b, float x) => Mathf.SmoothStep(0,1,Mathf.InverseLerp(a,b,x));

    void Index(Circuit road)
    {
        indexed = road;
        sights.Clear();
        foreach (var p in road.props)
        {
            // Distances are relative to the nearest station, positive on approach.
            // The tower gets a longer pullback to take in its upper structure.
            Sight shot;
            switch (p.id)
            {
                case "Arc":
                    shot = new Sight {approach=124, full=82, release=54, end=9, lift=7, framing=62};
                    break;
                case "Eiffel":
                    shot = new Sight {approach=248, full=177, release=36, end=-9, lift=14, framing=71};
                    break;
                case "Westlake":
                    shot = new Sight {approach=154, full=82, release=9, end=-20, lift=4, framing=60};
                    break;
                case "Sydney":
                case "Colosseum":
                case "Giza":
                    shot=new Sight {approach=204,full=145,release=26,end=-12,lift=6,framing=64};
                    break;
                case "BigBen":
                case "Pagoda":
                case "Pisa":
                    shot=new Sight {approach=215,full=149,release=39,end=4,lift=p.id=="BigBen"?15:11,framing=69};
                    break;
                case "Hemudu":
                    shot = new Sight {approach=134, full=74, release=8, end=-20, lift=2, framing=58};
                    break;
                case "Shops":
                    shot = new Sight {approach=66, full=41, release=14, end=-9, lift=5, framing=63, shop=true};
                    break;
                default:
                    continue;
            }
            shot.point = p.Position;
            float best = float.PositiveInfinity;
            for (int i=0; i<road.points.Length; ++i)
            {
                float d = (p.Position-road.points[i]).sqrMagnitude;
                if (d >= best) continue;
                best=d;
                shot.station=i*road.step;
            }
            // Paired rows of shops face each other. Treat them as a single
            // cue so their opposite bearings cannot cancel one another.
            bool paired=false;
            if (shot.shop)
                foreach (var other in sights)
                    if (other.shop && Mathf.Abs(shot.station-other.station)<8) {paired=true;break;}
            if (!paired) sights.Add(shot);
        }
    }

    void Tour(Circuit road, Vector3 origin, Vector3 forward, float s,
              ref float radius, ref float eye, ref float yaw, ref float look, ref float rise, ref float field)
    {
        if (indexed != road) Index(road);
        // Use a continuous crane move between landmarks. All rotations are
        // relative to the road tangent, so they also work across the lap seam.
        float wave = .5f + .5f*Mathf.Cos(time*.363f);
        radius = 7.15f + 3.9f*wave;
        eye = 1.57f + 3.16f*wave;
        yaw = 22*Mathf.Sin(.402f*time) + 4*Mathf.Sin(.83f*time);
        look = -.33f*yaw;
        field = 51 + 6*wave;
        float strength = 0, bearing = 0, lift = 0, framing = 0, total = 0;
        foreach (var site in sights)
        {
            float ahead = Mathf.Repeat(site.station-s+road.length*.5f,road.length)-road.length*.5f;
            if (ahead > site.approach || ahead < site.end) continue;
            float weight = Ease(site.approach,site.full,ahead)*Ease(site.end,site.release,ahead);
            float angle = Angle(forward,Flat(site.point-origin));
            if (site.shop) weight *= .84f;
            // Overlapping cues, e.g. the shopping street and Arc, dissolve
            // into each other over the shared stretch of road.
            strength=Mathf.Max(weight,strength);
            total+=weight;
            bearing+=weight*angle;
            lift+=weight*site.lift;
            framing+=weight*site.framing;
        }
        if (total <= 0) return;
        bearing/=total;
        framing/=total;
        lift/=total;
        float arc = Mathf.Clamp(.61f*bearing,-34,34);
        radius=Mathf.Lerp(radius,7.65f,strength);
        eye=Mathf.Lerp(eye,1.36f,strength);
        yaw=Mathf.Lerp(yaw,arc,strength);
        look=Mathf.Lerp(look,Mathf.Clamp(.72f*(bearing-arc),-25,25),strength);
        rise=lift*strength;
        field=Mathf.Lerp(field,framing,strength);
    }

    static Vector3 RoadFoot(Circuit road, float s, Vector3 wanted, float sign, float radius, Vector3 origin)
    {
        float t = s - sign*radius;
        for (int i=0; i<3; ++i)
            t += Vector3.Dot(wanted-road.Point(t),Flat(road.Forward(t)));
        Vector3 centre=road.Point(t);
        float offset=Vector3.Dot(wanted-centre, Vector3.Cross(Vector3.up,Flat(road.Forward(t))));
        offset=Mathf.Clamp(offset,-CameraEdge,CameraEdge);
        Vector3 foot=road.Position(t,offset);
        // When the desired orbit hits the outside of a bend, extend the arm
        // along the rail instead of shortening it into the rear bumper.
        Vector3 delta=foot-origin;
        delta.y=0;
        float shortfall=radius*.96f-delta.magnitude;
        if (shortfall > 0)
        {
            t-=sign*shortfall/Mathf.Max(.65f,1-road.Curve(t)*offset);
            foot=road.Position(t,offset);
        }
        return foot;
    }

    public void Tick(Transform car, Circuit road, Handling drive, int view, bool rear, float shake, bool snap)
    {
        if (!lens) lens=GetComponent<Camera>();
        snap |= previousView != view || rear != previousRear;
        previousView=view;
        previousRear=rear;
        float dt=Mathf.Min(.1f,Time.deltaTime);
        time+=dt;
        float fast=snap?1:1-Mathf.Exp(-13*dt);
        float slow=snap?1:1-Mathf.Exp(-5*dt);
        float speed=Mathf.InverseLerp(4,61,Mathf.Abs(drive.speed));
        float s=drive.distance;
        Vector3 origin=car.position;
        Vector3 forward=Flat(road.Forward(s));
        bool bonnet=view==1 && !rear;
        bool tour=view==3 && !rear;
        bool distant=view==2 && !rear;
        float sign=rear?-1:1;
        float bend=Angle(forward,Flat(road.Forward(s+sign*(10+speed*10))));
        float targetOrbit=Mathf.Clamp(.47f*drive.heading*Mathf.Rad2Deg-.19f*bend,-23,23);
        float targetPan=Mathf.Clamp(.27f*bend,-7,7);
        float targetDistance=(distant?10.5f:6.6f)+.44f*speed;
        float targetHeight=distant?4.28f:2.35f;
        float targetFov=(bonnet?61:distant?53:55)+speed*6;
        float targetTilt=0;
        if (tour) Tour(road,origin,forward,s,ref targetDistance,ref targetHeight,ref targetOrbit,
                       ref targetPan,ref targetTilt,ref targetFov);
        if(tour && s>=425 && s<=644) {
            float weight=Ease(425,491,s)*Ease(644,567,s);
            targetHeight=Mathf.Lerp(targetHeight,3.35f,weight);
            targetTilt=Mathf.Lerp(targetTilt,9.3f,weight);
            targetFov=Mathf.Lerp(targetFov,62,weight);
            targetOrbit=Mathf.Lerp(targetOrbit,27,weight);
            targetPan=Mathf.Lerp(targetPan,15,weight);
        }
        if(tour && s>745 && s<983) {
            float weight=Ease(745,810,s)*Ease(983,892,s);
            targetHeight=Mathf.Lerp(targetHeight,2.28f,weight);
            targetDistance=Mathf.Lerp(targetDistance,8.6f,weight);
            targetFov=Mathf.Lerp(targetFov,54,weight);
            targetOrbit=Mathf.Lerp(targetOrbit,-38,weight);
            targetPan=Mathf.Lerp(targetPan,-21,weight);
            targetTilt=Mathf.Lerp(targetTilt,7,weight);
        }
        if(tour && s>4830 && s<5060) {
            float w=Ease(4830,4925,s)*Ease(5060,4980,s);
            targetHeight=Mathf.Lerp(targetHeight,2.75f,w);
            targetFov=Mathf.Lerp(targetFov,64,w);
            targetTilt=Mathf.Lerp(targetTilt,10,w);
        }
        float aimRate=tour?slow:fast;
        orbit=Mathf.Lerp(orbit,targetOrbit,aimRate);
        pan=Mathf.Lerp(pan,targetPan,aimRate);
        height=Mathf.Lerp(height,targetHeight,slow);
        distance=Mathf.Lerp(distance,targetDistance,slow);
        fov=Mathf.Lerp(fov,targetFov,slow);
        tilt=Mathf.Lerp(tilt,targetTilt,slow);
        bank=Mathf.Lerp(bank,Mathf.Clamp(-drive.roll*.34f*sign,-1.45f,1.45f),fast);
        lens.fieldOfView=fov;

        Vector3 eye, direction;
        float pitch;
        if (bonnet)
        {
            // Keep the lens in front of the windscreen even under braking.
            eye=origin+car.forward*.88f+car.up*1.115f;
            direction=Flat(car.forward);
            pitch=Degrees(car.forward.y,1)-2.4f-drive.pitch*.29f;
        }
        else
        {
            Vector3 desired=origin-Yaw(forward,orbit)*(sign*distance);
            eye=RoadFoot(road,s,desired,sign,distance,origin)+Vector3.up*height;
            Vector3 toCar=origin-eye;
            float range=Vector3.ProjectOnPlane(toCar,Vector3.up).magnitude;
            float halfWidth=Degrees(Mathf.Tan(fov*.5f*Mathf.Deg2Rad)*lens.aspect,1);
            float maxPan=Mathf.Max(0,halfWidth-Degrees(2.3f,Mathf.Max(1,range-1.6f))-3);
            direction=Yaw(Flat(toCar),Mathf.Clamp(pan,-maxPan,maxPan));
            pitch=Degrees(toCar.y+(distant?1.97f:1.45f),range)+tilt-drive.pitch*.12f;
            // A low tracking shot may tilt up at a tall structure. Keep the
            // closest bumper inside the frame, allowing room for body roll.
            Vector3 bumper=toCar-car.forward*(sign*2.29f);
            float depth=Vector3.Dot(direction,bumper)-Mathf.Abs(Vector3.Dot(direction,car.right));
            float limit=Degrees(bumper.y-.065f,Mathf.Max(.8f,depth))+.5f*fov-3.5f;
            pitch=Mathf.Min(pitch,limit);
        }
        float impact=Mathf.Clamp01(shake);
        float jitter=impact*Mathf.Sin(time*67);
        eye+=Vector3.up*(.048f*jitter)+car.right*(impact*.036f*Mathf.Sin(time*91));
        Quaternion facing=Quaternion.LookRotation(direction,Vector3.up)*
            Quaternion.Euler(-pitch+.76f*jitter,.55f*impact*Mathf.Cos(time*54),bank+1.22f*jitter);
        transform.SetPositionAndRotation(eye,facing);
    }
}
