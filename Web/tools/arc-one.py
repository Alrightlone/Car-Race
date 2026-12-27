"""Arc One, a fictional active-aero hybrid for MISTLINE.
Build with Blender 4.5 --background --factory-startup --python-exit-code 1 -P Web/tools/arc-one.py
An optional '-- proof' renders temporary front, rear and side QA views.
The batched construction helpers and tyre profile are shared in design
with cars.py. Stations are measured rearward from vehicle centre.
"""
import json
import struct
from pathlib import Path
import sys
import bpy
from mathutils import Vector as V, Matrix
from math import sqrt, sin, cos, pi
from collections import defaultdict
from functools import lru_cache

WEB = Path(__file__).resolve().parents[1]
EXPORT = WEB / 'assets'
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.unit_settings.system='METRIC'

def build():
    collection=bpy.data.collections.new("ARC ONE")
    scene.collection.children.link(collection)
    mats={}
    def srgb(h):
        return tuple((int(h[i:i+2],16)/255)**2.2 for i in (0,2,4)) + (1.,)
    def mat(k, h, metal=0., rough=.4, coat=0., emit=0., trans=0.):
        m=bpy.data.materials.new('Car_'+k)
        m.diffuse_color=srgb(h)
        m.metallic=metal
        m.roughness=rough
        m.use_nodes=True
        n=m.node_tree.nodes.get('Principled BSDF').inputs
        n['Base Color'].default_value=srgb(h)
        n['Metallic'].default_value=metal
        n['Roughness'].default_value=rough
        n['Coat Weight'].default_value=coat
        n['Coat Roughness'].default_value=.075
        n['Transmission Weight'].default_value=trans
        if emit:
            n['Emission Color'].default_value=srgb(h)
            n['Emission Strength'].default_value=emit
        mats[k]=m
    mat('Paint','b10b23',.52,.18,.92)
    mat('Glass','101c2b',.42,.08,.75)
    mat('Carbon','232732',.39,.28,.33)
    mat('Accent','f6b33c',.76,.215,.51)
    mat('Grille','090b10',.05,.45)
    mat('Rubber','22252a',0,.65)
    mat('Alloy','353640',.72,.2,.64)
    mat('Steel','6f7481',.82,.26)
    mat('Chrome','efe7d6',.93,.13)
    mat('Brake','f54218',.32,.25,.56)
    mat('LED','c8ffff',.2,.15,emit=4.6)
    mat('Energy','13cfe9',.13,.18,emit=2.8)
    mat('Tail','ff1c08',.11,.19,.36,emit=2.75)
    mat('Stop','d10f0a',.17,.16,.41,emit=.42)
    for material in mats.values():
        material.use_backface_culling = False

    # Batch independent parts into a handful of easily replaceable meshes.
    class Batch:
        def __init__(self):
            self.v=[]; self.f=[];self.m=[]; self.s=[]
    batches=defaultdict(Batch)
    origins={}
    part='Body'
    mirror=1
    def mesh(m,verts,faces,smooth=False, flip=False):
        b=batches[part]
        i=len(b.v)
        b.v.extend((x*mirror,y,z) for x,y,z in verts)
        rev=flip^(mirror<0)
        for p in faces:
            if m:
                b.f.append(tuple(i+j for j in (p[::-1] if rev else p)))
                b.m.append(m)
                b.s.append(smooth)
    def lin(a,b,n):
        return [a+(b-a)*i/n for i in range(n+1)]
    def patch(m, us, vs, fn, flip=False, smooth=True, closed=False):
        # outward normal du x dv
        vs=list(vs); us=list(us);w=len(us)
        verts=[fn(u,v) for v in vs for u in us]
        faces=[]
        for i in range(len(vs)-1):
            for j in range(w if closed else w-1):
                a=i*w+j;b=i*w+(j+1)%w
                faces.append((a,b,b+w,a+w))
        mesh(m,verts,faces,smooth,flip)
    def strip(m,pts,r,n=6,loop=False):
        pts=list(map(V,pts))
        if loop and (pts[-1]-pts[0]).length<1.e-5: pts.pop()
        dirs=[((pts[(i+1)%len(pts)] if loop or i+1<len(pts) else p)-(pts[i-1] if loop or i else p)).normalized() for i,p in enumerate(pts)]
        U=dirs[0].orthogonal().normalized()
        verts=[];faces=[]
        for i,(p,d) in enumerate(zip(pts,dirs)):
            U=(U-d*U.dot(d)).normalized(); W=d.cross(U)
            R=r[i] if isinstance(r,list) else r
            for j in range(n):
                a=2*pi*j/n
                verts.append(p+R*(cos(a)*U+sin(a)*W))
                if i+1<len(pts) or loop:
                    x=i*n+j; y=i*n+(j+1)%n; size=len(pts)*n
                    faces.append((x,y,(y+n)%size,(x+n)%size))
        mesh(m,verts,faces,True)
        if not loop: mesh(m,verts[:n]+verts[-n:],[tuple(reversed(range(n))),tuple(range(n,2*n))])
    def solid(m,pts,d):
        v=list(map(V,pts))
        # Use the whole boundary for concave spoke and aero profiles.
        if sum(q.cross(v[(i+1)%len(v)]).dot(V(d)) for i,q in enumerate(v))<0:
            v.reverse()
        n=len(v);p=[q+V(d) for q in v]
        mesh(m,v+p,[tuple(reversed(range(n))),tuple(range(n,n*2))]+
             [(i,(i+1)%n,(i+1)%n+n,n+i) for i in range(n)])
    def egg(m,p,r,angles=20,steps=10,angle=0):
        T=Matrix.Rotation(angle,3,'X')
        def at(a,b):
            return V(p)+T@V((r[0]*cos(a)*cos(b),r[1]*sin(a)*cos(b),r[2]*sin(b)))
        ring=lin(0,2*pi,angles)[:-1]
        latitudes=lin(-pi/2,pi/2,steps)[1:-1]
        points=[at(a,b) for b in latitudes for a in ring]
        south=len(points)
        points.extend([at(0,-pi/2),at(0,pi/2)])
        faces=[]
        for j in range(angles):
            k=(j+1)%angles
            faces.append((south,k,j))
            for start in range(0,south-angles,angles):
                faces.append((start+j,start+k,start+k+angles,start+j+angles))
            faces.append((south+1,south-angles+j,south-angles+k))
        mesh(m,points,faces,True)
    def rect(x,y,w,h,r=.01,n=3):
        return [(x+sx*(.5*w-r)+r*cos(t),y+sy*(.5*h-r)+r*sin(t)) for i,(sx,sy) in enumerate([(1,1),(-1,1),(-1,-1),(1,-1)]) for t in lin(i*pi/2,(i+1)*pi/2,n)]
    def clamp(x):
        return max(0.,min(1.,x))
    def ease(x):
        t=clamp(x)
        return t*t*(3.-2.*t)
    def mix(a,b,x):return a+(b-a)*x
    def herm(keys):
        """C1 cross sections specified at the styling stations."""
        keys=tuple(keys)
        grad=[(b[1]-a[1])/(b[0]-a[0]) for a,b in zip(keys,keys[1:])]
        slopes=[grad[0]]+[0 if a*b<0 else .5*(a+b) for a,b in zip(grad,grad[1:])]+[grad[-1]]
        @lru_cache(maxsize=4096)
        def val(t):
            if t<=keys[0][0]:return keys[0][1]
            for i in range(len(keys)-1):
                x,y=keys[i];X,Y=keys[i+1]
                if t<=X:
                    v=(t-x)/(X-x)
                    return mix(y,Y,ease(v))+(X-x)*(slopes[i]*(1-v)-slopes[i+1]*v)*v*(1-v)
            return keys[-1][1]
        return val

    # Plan and elevation: broad shoulders around a narrow, deeply cut waist.
    nose,tail=-2.30,2.245
    front,rear=-1.421,1.398
    arches=[(front,.356,.399),(rear,.375,.422)]
    w=herm([(nose,.865),(-2.05,.931),(-1.7,.977),(front,1.013),(-1.,.998),(-.57,.948),(-.17,.911),(.32,.907),(.84,.982),(rear,1.046),(1.89,1.024),(tail,.945)])
    central=herm([(nose,.488),(-2.06,.508),(-1.55,.525),(-1.1,.558),(-.48,.575),(.37,.565),(1.19,.624),(1.6,.69),(2.06,.769),(tail,.781)])
    hump=herm([(nose,.561),(-2.12,.621),(-1.89,.728),(front,.85),(-.96,.774),(-.49,.697),(-.12,.661),(.39,.7),(.9,.812),(rear,.918),(1.73,.925),(tail,.819)])
    flank=herm([(nose,.475),(-2.03,.584),(-1.765,.716),(front,.802),(-1.12,.758),(-.58,.624),(.16,.594),(.72,.681),(1.1,.772),(rear,.843),(1.83,.827),(tail,.708)])
    half=herm([(nose,.13),(-1.7,.152),(-.76,.136),(.56,.12),(1.5,.158),(tail,.208)])
    def length(t,r):
        # Keep the station spacing positive even at the widest part of the
        # front fenders, where a symmetric ease curve would fold the skin.
        a=clamp((-t-1.787)/.513)
        return t+.35*r*r*a*a*(2.-a)-.173*r*r*ease((t-1.87)/.375)
    def bonnet(p,t,d=0.):
        k=abs(p);u=clamp(k/.823)
        crown=mix(central(t),hump(t),.082*u*u+.918*ease((u-.36)/.64))
        if k>.823:
            a=(k-.823)/.177
            crown=mix(hump(t),flank(t),1-sqrt(max(0.,1-a*a)))
        # Flow channels from the upper nose into the wings.
        crown+=.046*ease((-t-.37)/1.4)*(1-ease((k-.10)/.263))
        crown-=.031*ease((-t-.53)/.49)*ease((t+2.27)/.4)*sin(pi*clamp((k-.235)/.37))**2
        return (w(t)*p,length(t,k),crown+d)
    def side(t,z,h=0.):
        a=clamp((flank(t)-z)/max(.12,flank(t)-half(t)))
        door=ease((t+.995)/.35)*ease((.979-t)/.345)
        shape=w(t)-.053*ease(a*.99)-.026*ease(a*3)
        shape-=door*(.068+.096*ease((t+.55)/1.1))*sin(pi*a*.96)**.8
        shape+=.043*ease((a-.77)/.23)
        return shape+h,length(t,1.),z
    runs=[];cuts=[]
    start=nose
    for t,z,r in arches:
        runs+= [(q,half(q)) for q in lin(start,t-r-.029,18)]
        partA=[(t-r-.006,.246)]+[(t-r*cos(u),z+r*sin(u)) for u in lin(0,pi,35)]+[(t+r+.006,.241)]
        cuts.append([runs[-1]]+partA+[(t+r+.029,half(t+r+.029))])
        runs+=partA;start=t+r+.029
    runs+=[(t,half(t)) for t in lin(start,tail,18)]
    lengths=[q[0] for q in runs]
    for mirror in (1,-1):
        patch('Paint',lin(0,.823,17)+[.858,.889,.918,.944,.965,.982,.995,1],lengths,bonnet)
        patch('Paint',lin(0,1,11),runs,lambda s,p:side(p[0],mix(flank(p[0]),p[1],s)))
        for ids in cuts:
            edge=[side(y,z) for y,z in ids]
            def lining(t,p):
                x,y,z=p
                return (mix(x,.612,t),y,min(z,bonnet(mix(x,.612,t)/w(y),y)[2]-.018*t))
            patch('Grille',[0,.38,.71,1],edge,lining)
            mesh('Grille',[lining(1,p) for p in edge],[tuple(reversed(range(len(edge))))])
            strip('Carbon',[(x-.009,y,z-.006) for x,y,z in edge],.014,6)
            strip('Paint',edge,.008,6)
        # Gold ribbon flowing around each floating front wheel pod.
        def knife(u,v):
            y=-2.3+1.69*v
            x=.28+.376*ease(v)+.161*sin(v*pi)
            width=.161*(1-v)**.68+.009
            return bonnet(x+u*width,y,.004)
        patch('Accent',lin(0,1,6),lin(0,1,43),knife)
        strip('Grille',[knife(.0,v) for v in lin(0,1,38)],.0033)
        def scoop(u,v,h=.0):
            y=-1.909+.406*v+.102*u
            x=.104+.148*v+(.025+.191*ease(v))*u
            return bonnet(x,y,.006+h)
        patch('Grille',lin(0,1,10),lin(0,1,21),scoop)
        for i in range(4):
            v=.254+.181*i
            patch('Carbon',lin(0,1,11),[0,.5,1],lambda u,q:scoop(u,v+.13*q,.003+.013*q))
        strip('Carbon',[scoop(1,v,.005) for v in lin(0,1,23)],.008)
        strip('Accent',[scoop(0,v,.002) for v in lin(0,1,23)],.004)
        # Ventilation slots on the front haunch and central deck
        for i in range(4):
            t=-1.418+i*.061
            patch('Carbon',lin(.775,.928,8),lin(0,1,4),lambda q,a:bonnet(q,t+.119*(q-.854)+a*.035,.007+.011*a))
        for i in range(8):
            t=1.626+.06*i
            patch('Carbon',lin(0,.44,11),lin(0,1,4),lambda q,a:bonnet(q,t+.15*(q-.34)+a*.043,.011+.026*a))
        strip('Accent',[bonnet(.462,y,.005) for y in lin(1.56,2.202,18)],.0078)
        # Aero bridge along the lower door, black throat and gold upper edge.
        def gill(u,v,d=0):
            t=mix(-.24+.753*u,.866+.047*u,v)
            z=mix(.212+v*.02,.39+v*.248,u)
            return side(t,z,.032+d)
        patch('Grille',lin(0,1,15),lin(0,1,18),gill,True)
        for i in range(1,6):
            strip('Carbon',[gill(i/6,v,.006) for v in lin(.07,.97,14)],.006)
        def flying(u,v,d=.0):
            y=mix(-.98,.966,v)
            z=.153+ease((v-.46)/.54)*.554
            x=.93+.062*(1-abs(.44-v))-.022*cos(pi*v)
            return (x-.070*u+d,y-.146*u*sin(v*pi),z+.046*u)
        patch('Accent',lin(0,1,4),lin(0,1,39),flying,True)
        strip('Accent',[flying(0,v) for v in lin(0,1,37)],.012)
        strip('Carbon',[flying(1,v) for v in lin(0,1,37)],.015)
        strip('Energy',[flying(.8,v,.007) for v in lin(.08,.81,31)],.0037)
        sill=[(-.995,.801),(-.931,.968),(-.5,.999),(.73,1.026),(.966,.95),(.967,.693),(-.996,.723)]
        solid('Carbon',[(x,t,.089) for t,x in sill],(0,0,.062))
        strip('Accent',[(x,t,.121) for t,x in sill[1:5]],.0058)
        strip('Grille',[side(-.92+.182*v,.177+.46*v,.005) for v in lin(0,1,27)],.0031)
        strip('Grille',[side(.073+.262*v,.184+.394*v,.005) for v in lin(0,1,24)],.0031)
        strip('Steel',[side(t,.547,.009) for t in lin(.052,.216,13)],.0056)
    mirror=1
    solid('Grille',[(x,y,.108) for x,y in rect(0,0,1.24,4.23,.09)],(0,0,.059))

    # Panoramic bubble with a compound-curvature windscreen, centre roof
    # stripe and glass panel ahead of the ram-air tunnel.
    ridge=herm([(-1.59,.464),(-1.35,.581),(-.88,.886),(-.443,1.097),(-.121,1.211),(.161,1.245),(.455,1.184),(.82,1.067),(1.16,.911),(1.447,.755),(1.78,.63)])
    rail=herm([(-1.59,.558),(-1.21,.698),(-.68,.675),(-.285,.59),(.161,.579),(.76,.644),(1.252,.702),(1.78,.74)])
    def visor(p,t,h=0):
        x=rail(t)*p
        y=t+p*p*(.457*ease((-t-.084)/1.36)-.444*ease((t-.23)/1.55))
        z=ridge(t)-(.137+.061*ease((-t-.055)/1.26))*abs(p)**2.7
        return (x,y,z+h)
    def window(t,u,h=0):
        x,y,z=visor(1,t)
        low=bonnet(.884,y,-.025)
        return mix(x,low[0],u)+.017*sin(pi*u)+h,y,mix(z,low[2],u)
    for mirror in [1,-1]:
        patch('Glass',lin(0,1,21),lin(-1.55,1.78,67),visor)
        patch('Glass',lin(0,1,12),lin(-1.51,1.675,49),lambda u,t:window(t,u))
        strip('Carbon',[visor(1,t) for t in lin(-1.44,1.563,48)],.019)
        strip('Accent',[visor(.976,t,.012) for t in lin(-1.23,1.34,45)],.0063)
        strip('Paint',[window(t,.883,.006) for t in lin(-1.153,1.29,51)],.022)
        for t in (-.412,.571):
            strip('Carbon',[window(t+.12*u,u,.007) for u in lin(0,1,17)],.019)
        # Floating crimson roof arch and exposed gold ram-air vanes.
        patch('Paint',lin(.67,1,8),lin(-.17,.533,16),lambda x,t:visor(x,t+.115*(1-x),.008))
        patch('Accent',lin(0,.054,3),lin(-.188,1.575,28),lambda x,t:visor(x,t,.009))
        strip('Carbon',[visor(x,-.140+.052*x*x,.003) for x in lin(.041,1,20)],.0063)
        def buttress(u,v,h=0):
            a,b,c=visor(.881,.102+.985*v)
            x=mix(a,.771,v)+.109*sin(pi*v*.51)*u+.03*u
            y=.147+v*1.902
            z=mix(c,.869,v)-.101*u+.057*sin(pi*v)
            return x,y,z+h
        patch('Paint',lin(0,1,5),lin(0,1,37),buttress)
        strip('Paint',[buttress(1,v) for v in lin(0,1,33)],.025)
        strip('Accent',[buttress(.02,v) for v in lin(0,1,33)],.011)
        # Aerodynamic rear-view stalks
        strip('Carbon',[(.776,-.584,.676),(.868,-.614,.762),(.953,-.638,.798)],.019)
        egg('Carbon',(1.013,-.638,.818),(.109,.107,.046),24,8)
        egg('Accent',(1.013,-.649,.828),(.111,.106,.04),24,8)
        egg('Glass',(1.013,-.557,.818),(.093,.029,.035),18,7)
        strip('Energy',[(.957,-.734,.821),(1.048,-.744,.82),(1.094,-.695,.82)],.0035)
    # Split headlight bezels, LED blades, wheel tunnels and projected nose.
    def face(t,p,z,h=0):
        retreat=.017*(1-ease((z-.23)/.18))
        x,y,_=bonnet(p,t)
        return x,y+(-1 if t<0 else 1)*(h-retreat),z
    for mirror in [1,-1]:
        for t,lo,hi in [(nose,.131,.213),(tail,.155,.267)]:
            lower=lambda p:mix(lo,hi,p*p)
            patch('Paint',lin(0,1,43),lin(0,1,14),
                  lambda p,q:face(t,p,mix(lower(p),bonnet(p,t)[2],q)),t>0)
        def inlet(u,v,d=0):
            p=.199+.126*v+u*(.717-.084*v)
            z=.185+v*(.237+.028*u)+.011*sin(pi*u)
            return face(nose,p,z,.009+d)
        patch('Grille',lin(0,1,31),lin(0,1,8),inlet)
        for j in range(13):
            strip('Carbon',[inlet((j+.75)/14,v,.005) for v in lin(.04,.938,5)],.004)
        for u in [.022,.53,1]:
            strip('Accent' if u==.53 else 'Carbon',[inlet(u,v,.014) for v in lin(0,1,14)],.0118,6)
        for v in [0,1]:
            strip('Carbon',[inlet(u,v,.013) for u in lin(0,1,27)],.0095,6)
        def light(u,v,h=0):
            p=(.359+.607*u)+v*.024
            t=nose+.047*u+.106*v*(.29+.71*u)
            return bonnet(p,t,.006+h)
        patch('Grille',lin(0,1,31),[0,.2,.7,1],light)
        strip('LED',[light(u,.097,.0065) for u in lin(0,1,28)],.0087,8)
        strip('Energy',[light(u,.843,.005) for u in lin(.11,.976,21)],.0054,6)
        for i in range(6):
            strip('LED',[light(.613+.053*i+.041*a,.29+.36*a,.0055) for a in lin(0,1,5)],.0044)
        strip('Energy',[face(nose,p,.473+.036*p,.008) for p in lin(.192,.921,29)],.0052)
        # Carbon splitter and corner dive planes
        patch('Carbon',lin(0,1,39),[0,.25,1],lambda p,v:(p*.956,-2.36+.349*p*p+.255*v,.088+.043*v+.034*p**3))
        strip('Accent',[(p*.956,-2.36+.349*p*p,.088+.034*p**3) for p in lin(0,1,39)],.006)
        for k in range(2):
            pts=[(.708,-2.151,.131),(.995,-1.976,.205),(.999,-1.84,.273),(.856,-1.863,.212)]
            solid('Carbon',[(x,y+.02*k,z+.071*k) for x,y,z in pts],(0,0,.023))
        # Deep rear fascia, animated central brake strip, split blade tails
        def gutter(p,u,d=0):
            q=.096*u+.164*(1-u)+p*(.815+.042*u)
            h=.323+.191*p**3+.385*u-.025*p*u-.087*p*p*u
            return face(tail,q,h,.01+d)
        patch('Grille',lin(0,1,30),lin(0,1,8),gutter,True)
        for k in range(1,7):
            strip('Carbon',[gutter(p,k/8,.005) for p in lin(.02,.94,26)],.0036,5)
        strip('Accent',[gutter(p,0,.016) for p in lin(0,1,30)],.012)
        strip('Tail',[gutter(p,1,.017) for p in lin(0,1,34)],.012,9)
        strip('Tail',[gutter(p,.836,.018) for p in lin(.325,.993,22)],.0056,7)
        for j in range(8):
            strip('Stop',[gutter(.55+j*.049+.036*u,.52+.193*u,.012) for u in lin(0,1,4)],.007)
        strip('Stop',[face(tail,p,.756,.018) for p in lin(0,.422,16)],.007)
        # Twin aerofoil horns, continuation of the roof arch
        def aero(x,f,h=0.):
            z=.859+.206*x**2+.036*f-.022*sin(pi*f)
            y=1.816+.155*x+.258*f
            return .233+.789*x,y,z+h
        ug=lin(0,1,25)
        patch('Accent',ug,lin(0,1,6),aero)
        patch('Carbon',ug,lin(0,1,5),lambda x,f:aero(x,f,-.031),True)
        for f in [0,1]:
            strip('Carbon',[aero(x,f,-.017) for x in ug],.018)
        strip('Tail',[aero(x,1.036,-.015) for x in ug],.005)
        for q in [.24,.76]:
            p=aero(q,.25)
            solid('Carbon',[(p[0],p[1]+a,p[2]+z) for a,z in [(-.098,-.162),(-.036,-.004),(.076,-.004),(.137,-.179)]],(.024,0,0))
        solid('Paint',[(1.015,1.81,.927),(1.015,2.01,1.081),(1.015,2.23,1.108),(1.015,2.23,.995),(1.015,2.005,.898)],(.024,0,0))
        # Venturi lower diffuser and strakes.
        patch('Carbon',lin(0,1,21),lin(0,1,6),lambda p,v:(.932*p,1.921+.419*v-.161*p*p,.113+.106*p**3+.085*v))
        for q in [.23,.418,.618,.811]:
            solid('Carbon',[(q,y-.15*q*q,z+.072*q) for y,z in [(1.902,.113),(2.312,.083),(2.359,.181),(2.247,.273),(1.925,.283)]],(.022,0,0))
        strip('Accent',[(.932*p,2.336-.161*p*p,.20+.106*p**3) for p in lin(0,1,21)],.007)
    mirror=1
    # Coaxial front intake impeller and central rear turbine nozzle.
    for sign in [-1,1]:
        back=sign>0
        H=.386 if back else .312
        Y=tail if back else nose
        radius=.193 if back else .168
        def radial(a,r,h):
            return (r*cos(a),Y+sign*h,H+r*sin(a))
        for m,u,r,h in [('Carbon',1,.015,.038),('Accent',.953,.011,.045),('Grille',.83,.019,.04),('Energy',.82,.009,.059),('Chrome',.674,.007,.052)]:
            strip(m,[radial(a,radius*u,h+(.027 if back else 0)) for a in lin(0,2*pi,49)],r,8,True)
        patch('Grille',lin(0,2*pi,48)[:-1],[(.002,.023),(radius*.96,.024),(radius,.051+(.03 if back else 0))],
              lambda a,p:radial(a,*p),not back,True,True)
        for j in range(17):
            a=2*pi*j/17
            blade=[radial(a+q,radius*w,h) for q,w,h in [(0,.167,.052),(.087,.636,.045),(.29,.698,.043),(.165,.18,.044)]]
            solid('Steel',blade,(0,.004*sign,0))
        egg('Carbon',(0,Y+sign*.048,H),(radius*.276,.023,radius*.276),28,10)
        strip('Energy',[radial(a,radius*.265,.062) for a in lin(0,2*pi,32)],.005,6,True)
        if not back:egg('LED',(0,Y+sign*.069,H),(.02,.005,.02),20,8)
    # Turbine-style forged aero wheels: optically light tips, dark rotor.
    for mirror in [1,-1]:
        for F,(Y,R,_) in zip(('F','R'),arches):
            part='Wheel'+F+('L' if mirror==1 else 'R')
            is_rear=F=='R'
            half=.163 if is_rear else .143
            X=(1.009 if is_rear else .969)-half
            origins[part]=V((X*mirror,Y,R))
            def hub(a,p):
                x,r=p
                return (X+x,Y+r*cos(a),R+r*sin(a))
            def profile(m,stations,steps=52):
                patch(m,lin(0,2*pi,steps)[:-1],stations,hub,False,True,True)
            def ring(m,x,r,d,n=46):
                strip(m,[hub(a,(x,r)) for a in lin(0,2*pi,n)],d,5,True)
            profile('Rubber',[(-half+.011,.249),(-half,.301),(-half+.009,R-.016),(-half+.025,R-.003),(-half+.039,R),(-.036,R),(-.034,R-.006),(-.029,R),(.028,R),(.033,R-.006),(.036,R),(half-.036,R),(half-.019,R-.004),(half-.009,R-.016),(half,.301),(half,.276),(half-.01,.251)])
            ring('Rubber',half+.001,.304,.002)
            h=half-.007
            profile('Alloy',[(-half+.01,.267),(h-.013,.271),(h,.272),(h+.004,.265),(h,.256),(-half+.018,.253)])
            profile('Chrome',[(h+.002,.268),(h+.005,.266),(h+.005,.261),(h+.002,.259)])
            profile('Steel',[(h-.095,.102),(h-.095,.216),(h-.082,.222),(h-.075,.222),(h-.074,.211),(h-.074,.051)],36)
            profile('Alloy',[(h-.098,.098),(h-.024,.094),(h-.021,.076),(h-.016,.069),(h-.006,.068),(h,.036),(h-.008,.001)],32)
            ring('Accent',h+.004,.244,.004)
            ring('Accent',h+.004,.05,.006)
            for i in range(13):
                a=2*pi*i/13
                spoke=[(.057,-.067),(.168,.130),(.256,.253),(.261,.366),(.215,.346),(.083,.137)]
                vs=[hub(a+d,(h-.021+.108*(r-.05),r)) for r,d in spoke]
                solid('Alloy',vs,(-.028,0,0))
                strip('Accent',vs[:4],.0048,6)
                strip('Chrome',vs[3:6],.0034,5)
                for m in range(3):
                    egg('Alloy',hub(a+.174*m,(h-.073,.125+m*.034)),(.003,.005,.005),6,4)
            for i in range(6):
                egg('Chrome',hub(pi*i/3,(h-.012,.068)),(.008,.008,.008),8,4)
            part='Body'
            cal=[hub((pi if is_rear else 0)+a,(h-.041,r)) for a,r in [(-.421,.162),(-.379,.198),(-.29,.222),(.29,.222),(.39,.201),(.4,.167),(.24,.158),(-.28,.16)]]
            solid('Brake',cal,(-.065,0,0))
    mirror=1
    def point(x,y,z):return V((-x,-y,z))
    for name,b in batches.items():
        data=bpy.data.meshes.new(name)
        origin=point(*origins[name]) if name in origins else V((0,0,0))
        data.from_pydata([point(*xyz)-origin for xyz in b.v],[],b.f)
        keys=sorted(set(b.m))
        for k in keys:
            data.materials.append(mats[k])
        data.polygons.foreach_set('material_index',[keys.index(k) for k in b.m])
        data.polygons.foreach_set('use_smooth',b.s)
        data.validate()
        data.update()
        item=bpy.data.objects.new(name,data)
        collection.objects.link(item)
        item.location=origin
        item.select_set(True)
    bpy.context.view_layer.update()
    path=EXPORT / 'car6.glb'
    bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',use_selection=True,export_yup=True,
                              export_cameras=False,export_lights=False,export_animations=False,
                              export_texcoords=False,export_normals=True,export_tangents=False)
    with path.open('rb') as f:
        magic,version,size,n,kind=struct.unpack('<4sIII4s',f.read(20))
        assert magic==b'glTF' and version==2 and size==path.stat().st_size and kind==b'JSON'
        doc=json.loads(f.read(n))
    nodes={n['name']:n for n in doc['nodes']}
    assert set(nodes)=={'Body','WheelFL','WheelFR','WheelRL','WheelRR'}
    assert {'Car_Glass','Car_Paint','Car_Accent','Car_Stop','Car_Tail','Car_LED','Car_Energy'} <= {m['name'] for m in doc['materials']}
    assert nodes['WheelFL']['translation'][2]<0 and nodes['WheelFL']['translation'][0]<0
    assert nodes['WheelRR']['translation'][2]>0 and nodes['WheelRR']['translation'][0]>0
    assert not doc.get('images') and not doc.get('extensionsRequired')
    primitives=[p for m in doc['meshes'] for p in m['primitives']]
    triangles=sum(doc['accessors'][p['indices']]['count']//3 for p in primitives)
    print(f'ARC ONE: {len(primitives)} primitives, {triangles:,} triangles, {size/1e6:.2f} MB')
    corners=[item.matrix_world@V(b) for item in collection.objects for b in item.bound_box]
    print('bounds',[[round(op(v[i] for v in corners),3) for i in range(3)] for op in [min,max]])
    assert len(primitives)<=40 and triangles<140000

build()

if 'proof' in sys.argv:
    scene.render.engine='CYCLES'
    scene.cycles.samples=6
    scene.cycles.use_denoising=True
    scene.cycles.max_bounces=3
    scene.render.resolution_percentage=100
    scene.render.resolution_x=1100
    scene.render.resolution_y=630
    scene.render.image_settings.file_format='JPEG'
    scene.render.image_settings.quality=95
    scene.view_settings.look='AgX - Medium High Contrast'
    scene.view_settings.exposure=-.48
    scene.world=bpy.data.worlds.new('Preview')
    scene.world.use_nodes=True
    t=scene.world.node_tree
    env=t.nodes.new('ShaderNodeTexEnvironment')
    env.image=bpy.data.images.load(str(Path(bpy.utils.resource_path('LOCAL'))/'datafiles/studiolights/world/forest.exr'))
    t.links.new(env.outputs[0],t.nodes['Background'].inputs['Color'])
    t.nodes['Background'].inputs['Strength'].default_value=.77
    bpy.ops.mesh.primitive_plane_add(size=100)
    floor=bpy.data.materials.new('Studio')
    floor.diffuse_color=(.061,.068,.071,1)
    floor.roughness=.32
    bpy.context.object.data.materials.append(floor)
    def aim(o,p):
        o.rotation_euler=(V(p)-o.location).to_track_quat('-Z','Y').to_euler()
    for pos,sz,energy in [((2,-2,5),(5,1.5),370),((-4,0,3),(.7,6),280),((2,5,3),(5,.45),250)]:
        bpy.ops.object.light_add(type='AREA',location=pos)
        light=bpy.context.object
        light.data.energy=energy
        light.data.shape='RECTANGLE'
        light.data.size,light.data.size_y=sz
        aim(light,(0,0,.5))
    bpy.ops.object.camera_add()
    cam=scene.camera=bpy.context.object
    for label,pos,focus,lens in [('Rear',(-4.77,-6.71,2.56),(.0,-.26,.552),60),('Front',(-4.72,6.15,2.11),(.0,.25,.57),56),('Side',(-7,-.25,1.56),(.0,0,.56),47)]:
        cam.location=pos
        cam.data.lens=lens
        aim(cam,focus)
        scene.render.filepath='/tmp/arc'+label+'.jpg'
        bpy.ops.render.render(write_still=True)
