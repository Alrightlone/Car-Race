using UnityEngine;
using System;

[Serializable] public sealed class Circuit {
    [Serializable] public struct Region { public string name,label; public float at; }
    [Serializable] public struct Prop {
        public string id;
        public float x,y,z,yaw,scale;
        public Vector3 Position => new Vector3(x,y,z);
        public Quaternion Rotation => Quaternion.Euler(0,yaw,0);
    }
    public float length,step;
    public Vector3[] points;
    public Prop[] props;
    public Region[] sections;
    public float[] gates;
    public Vector3 Point(float s) {
        float f=Mathf.Repeat(s,length)/step;
        int i=Mathf.FloorToInt(f);
        return Vector3.Lerp(points[i%points.Length],points[(i+1)%points.Length],f-i);
    }
    public int RegionAt(float s) {
        for(int i=sections.Length-1;i>0;i--)if(s>=sections[i].at)return i;
        return 0;
    }
    public Vector3 Forward(float s) => (Point(s+2.7f)-Point(s-2.7f)).normalized;
    public Vector3 Position(float s,float dx) => Point(s)+Vector3.Cross(Vector3.up,Forward(s)).normalized*dx;
    public float Curve(float s) {
        Vector3 a=Forward(s-3), b=Forward(s+3);
        return (a.z*b.x-a.x*b.z)/6f;
    }
}
