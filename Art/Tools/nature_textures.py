"""Generate the original alpha-cutout boughs and grass for nature.py.
Run once with python3 + Pillow. The maps are committed, so exporting the models
again in Blender does not need Pillow or a network connection.
"""
import math
from pathlib import Path
import random
from PIL import Image, ImageDraw

ART = Path(__file__).resolve().parents[2] / 'Assets/Resources/Art'
ART.mkdir(parents=True, exist_ok=True)
rand = random.uniform
cos, sin, pi = math.cos, math.sin, math.pi

def tint(rgb, exposure=1.):
    return tuple(int(max(0, min(255, x*exposure))) for x in rgb)

def point(p, a, length):
    return p[0] + cos(a) * length, p[1] + sin(a) * length

class Sprig:
    # All botanical dimensions are in 1/1024ths of the UV island.
    def __init__(self):
        self.field = Image.new("RGBA", (2048, 2048))
        self.pen = ImageDraw.Draw(self.field)
    def line(self, points, rgb, width=1):
        self.pen.line([(2*x, 2048-2*y) for x,y in points],fill=rgb,width=max(1, round(width*2)),joint="curve")
    def fill(self, points, rgb):
        self.pen.polygon([(2*x, 2048-2*y) for x,y in points], fill=rgb)
    def save(self, name, size=1024):
        tex = self.field.resize((size, size), Image.Resampling.LANCZOS)
        tex.save(ART / (name+'.png'))
        h = tex.getchannel('A').histogram()
        print(name, "alpha coverage", sum(h[92:])/(size*size))

def fir():
    random.seed(21245)
    s = Sprig()
    def main(t):
        return 512+sin(t*10)*8+sin(t*19)*4, t*905
    def needles(start, angle, length, shade):
        end = point(start, angle, length)
        s.line([start,end],tint((82,77,55),shade),1.8)
        for k in range(int(length*.68)):
            t = rand(0,1)
            pos = point(start, angle, length*t)
            ang = angle+rand(-1.2,1.2)*(1.0-0.45*t)
            l = rand(11,30)*(1.1-0.42*t)
            c = tint((73+rand(-13,17),101,72),shade*rand(.6,1.21)*(.92+.28*t))
            p = point(pos,angle+pi/2,rand(.8,2.))
            s.fill([pos,p,point(pos,ang,l)],c)
    def spray(start,angle,length,shade):
        curvature = (pi/2-angle)*rand(.13,.42)
        def pos(t):
            return point(start, angle+curvature*t, length*t)
        for i in range(14):
            s.line([pos(i/14), pos((i+1)/14)], tint((87,72,52),shade), 5.8-i*.28)
        for i in range(21):
            t = .05 + .90*(i+rand(0,.5))/21
            a = angle+curvature*t+(-1)**i*rand(.49,1.2)
            needles(pos(t), a, rand(80,154)*(1-.48*t), shade*rand(.73,1.32))
        needles(pos(.9), angle+curvature, 60, shade*1.20)
    for i in range(50):
        s.line([main(i/50), main((i+1)/50)], (78,59,43), 18-i*.28)
    for i in range(34):
        t = (i+rand(.0,.67))/36
        a = pi*.5+(-1)**i*rand(.81,1.46)*(.96-.32*t)
        length = rand(350,455)*(1.-t**1.9)
        spray(main(t), a, length, (.70+.45*t)*rand(.86,1.13))
    for i in range(33):
        t = rand(.1,.93)
        needles(main(t),rand(.12,2.93),rand(45,130), rand(.83,1.23))
    s.save('PineLeaf')

def oak():
    random.seed(3902)
    s = Sprig()
    shoots = []
    def twig(p,a,l,width,depth):
        bend = rand(-.22,.22)
        def at(t):
            return point(p, a+bend*t, l*t)
        for i in range(4):
            s.line([at(i*.25),at((i+1)*.25)], (77,63,39), width*(1-i*.095))
        if depth:
            for i in range(3):
                t = (.42,.72,1.)[i]
                angle = a + bend*t + (1,-1,0)[i]*rand(.55,1.15)
                twig(at(t),angle,l*rand(.49,.66),width*.53,depth-1)
        else:
            shoots.append((at(.7),a+bend,rand(.67,1.23)))
    trunk = [(512,4),(523,252),(494,485),(510,618)]
    for i in range(3):
        s.line(trunk[i:i+2], (71,55,39), 22-i*5)
    for side in (-1,1):
        for y, length in [(120,240),(278,248),(430,218),(563,167)]:
            twig((520 if y<400 else 505,y+rand(-25,25)),
                 (pi*.5+side*rand(.68,1.38)), length, 10, 3)
    twig((510,618),pi*.5,145,8,3)
    random.shuffle(shoots)
    for (x,y),a,sh in shoots:
        if y<85 or x<95 or x>929 or y>930 or random.random()<.12: continue
        for i in range(12):
            ang=a+rand(-1.81,1.81)
            l=rand(30,63)
            h=rand(.105,.37)*l
            p=point((x,y),ang,rand(1,31))
            s.line([(x,y),p],(88,81,50),1.25)
            verts=[p]
            c = tint((rand(73,115),122,rand(40,66)), sh*(.85+y*.00026)*rand(.60,1.16))
            for side in [-1,1]:
                for rel in [.15,.28,.38,.49,.60,.69,.80,.89]:
                    pos = point(p,ang,l*rel)
                    offset = h*sin(pi*rel)**.78*rand(.55,1.2)
                    verts.append(point(pos,ang+side*pi*.5,offset))
                tip=point(p,ang,l)
                s.fill([*verts,tip],tint(c,rand(.82,1.18)))
                verts=[p]
            s.line([p,point(p,ang,.86*l)],tint(c,1.28),1.15)
    s.save('OakLeaf')

def grass():
    random.seed(3770)
    s=Sprig()
    for i in range(390):
        x=rand(229,795)
        y=rand(0,72)
        reach=rand(-175,175)+(x-512)*.11
        height=rand(285,825)*(1-.48*abs(reach/230))
        reed = random.random()<.056
        if reed:
            height*=1.26
            reach*=.74
        h=rand(3,13) if not reed else 3
        a=rand(-59,59)
        def stem(t):
            return x+a*t+reach*t*t,y+height*(1.45*t-.45*t*t)
        dry=random.random()<.18 or reed
        base= ((166,145,78) if dry else (rand(82,114),135,rand(40,64)))
        shade=rand(.55,1.18)
        for k in range(18):
            t=k/18
            v=stem(t)
            u=stem((k+1)/18)
            c=tint(base,shade*(.41+.71*t))
            w=h*(1-t**1.5)
            w1=h*(1-((k+1)/18)**1.5)
            s.fill([(v[0]-w,v[1]),v,u,(u[0]-w1,u[1])],c)
            s.fill([(v[0]+w,v[1]),v,u,(u[0]+w1,u[1])],tint(c,.75))
        if reed:
            for j in range(26):
                t=rand(.78,.99)
                b=stem(t)
                e=stem(t+.045)
                col=tint((195,175,115),rand(.75,1.08))
                s.line([b,(e[0]+rand(-12,12),e[1])],col,rand(.5,3.1))
    s.save("GrassBlade",512)

if __name__=='__main__':
    fir()
    oak()
    grass()
