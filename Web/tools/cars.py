"""Blender 4.5 | track variants of the Mistline coachwork in Art/Tools/car.py.

blender -b --factory-startup --python-exit-code 1 -P Web/tools/cars.py
Append -- preview to also render six inspection images. The Blender file features
three separate editable collections. Each GLB has its tyre contact patch at Y=0
and its nose towards -Z. No texture, compression plugin or Blender add-on needed.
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
DESIGN = WEB / 'design'
EXPORT.mkdir(parents=True, exist_ok=True)
DESIGN.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
scene.unit_settings.system='METRIC'

def build(variant):
    nameplate = ('VESPER','STRADA','APEX')[variant]
    collection = bpy.data.collections.new(nameplate)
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
    mat('Paint',('f84217','f2f6fd','1765fd')[variant],.42,.215,.83)
    mat('Glass','17212f',.30,.106,.63)
    mat('Carbon','24272d',.38,.272,.32)
    mat('Accent',('f04a19','b22216','caff2b')[variant],.23,.29,.4)
    mat('Grille','0b0d12',.09,.46)
    mat('Rubber','27292d',0,.60)
    mat('Alloy',('565861','b69e7a','343943')[variant],.78,.23,.42)
    mat('Steel','787a7f',.77,.33)
    mat('Chrome','d5d9dc',.91,.145)
    mat('Brake',('ff210a','f12110','e7fb29')[variant],.34,.265,.32)
    mat('LED','d8eeff',.18,.16,emit=4.3)
    mat('Tail','ff0d0a',.17,.16,.52,emit=2.25)
    mat('Stop','b50809',.13,.17,.55,emit=.44)
    mat('Amber','ff9913',.17,.15,emit=.85)
    mat('Plate','eef0f1',.11,.33)
    for material in mats.values():
        material.use_backface_culling = True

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
    def shell(m, boundary, origin, minus=False, smooth=False):
        n=len(boundary)
        mesh(m, [origin]+boundary, [(0,i+1,(i+1)%n+1) for i in range(n)],smooth,minus)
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

    # Longitudinal styling stations, in metres. Both front and rear wheels
    # have actual wheelhouse cavities rather than tyres embedded in solid sides.
    FR=-1.39; RR=1.35
    aY=-2.23;bY=2.23
    width=herm([(aY,.87),(-2.13,.904),(-1.84,.94),(FR,.96),(-1,.937),(-.43,.887),(.12,.88),(.63,.92),(1.04,.963),(RR,.984),(1.74,.971),(2.09,.941),(bY,.918)])
    hood=herm([(aY,.492),(-2.13,.535),(-1.95,.568),(-1.5,.618),(-1.14,.677),(-.85,.718),(-.22,.737),(.69,.715),(1.15,.75),(1.62,.798),(2.02,.834),(2.16,.85),(bY,.873)])
    shoulder=herm([(aY,.553),(-2.11,.619),(-1.89,.719),(FR,.844),(-.92,.803),(-.21,.759),(.23,.77),(.85,.866),(RR,.922),(1.63,.919),(2.08,.885),(bY,.889)])
    if variant==1: # deeper front deck and higher rear haunches on the touring body
        hood=herm([(aY,.531),(-2.11,.625),(-1.58,.693),(-.95,.749),(-.31,.756),(.71,.754),(1.2,.781),(1.62,.845),(2.03,.883),(bY,.944)])
        shoulder=herm([(aY,.576),(-2.11,.655),(-1.89,.747),(FR,.849),(-.92,.819),(-.21,.78),(.23,.792),(.85,.871),(RR,.932),(1.68,.948),(2.18,.938),(bY,.931)])
    if variant==2: # shallow nose with an engine cover level with the tail
        hood=herm([(aY,.462),(-2.06,.51),(-1.51,.567),(-1.0,.681),(-.43,.72),(.71,.734),(1.24,.836),(1.64,.872),(2.06,.886),(bY,.896)])
    belt=herm([(aY,.453),(-2.08,.539),(-1.9,.641),(FR,.777),(-1,.747),(-.31,.71),(.26,.706),(.69,.743),(1.17,.81),(RR,.827),(1.91,.809),(bY,.794)])
    def station(p,y):
        return y+.225*abs(p)**3.6*ease((-y-1.82)/.41)-.152*abs(p)**3.5*ease((y-1.82)/.41)
    def top(p,y,h=0):
        r=abs(p)
        z=hood(y)
        arch=shoulder(y)
        if r<=.874:
            z=mix(z,arch,.085*(r/.874)**2+.915*ease((r-.454)/.42))
            z+=.016*ease((-y-.77)/.4)*ease((y+2.24)/.24)*ease((r-.34)/.12)*(1-ease((r-.474)/.092))
            z-=.019*ease((y-1.1)/.38)*ease((2.15-y)/.12)*ease((r-.455)/.09)*(1-ease((r-.573)/.09))
        else:
            v=(r-.874)/.126
            z=mix(arch,belt(y),1-sqrt(max(0,1-v*v)))
        return (p*width(y),station(p,y),z+h)
    def low(y):
        return .144+.024*ease((-y-.96)/.95)+.097*ease((y-1.2)/.84)
    def side(y,z,lift=0):
        v=max(0,belt(y)-z)
        door=ease((y+.992)/.31)*ease((.956-y)/.22)
        w=width(y)-.018*ease(v/.075)-.006*ease((v-.12)/.07)-.059*ease((v-.27)/.25)
        w-=door*(.049*ease((v-.068)/.231)+.055*ease((y+.18)/.84)*ease((v-.154)/.22))
        w+=door*.058*ease((.315-z)/.092)
        return (w+lift,station(1,y),z)
    arches=[(FR,.344,.382),(RR,.355,.394)]
    stations=[]; gaps=[]
    pos=aY
    for yc,ht,r in arches:
        stations.extend((y,low(y)) for y in lin(pos,yc-r-.027,round((yc-r-.027-pos)*23)))
        stations.append((yc-r-.009,.247))
        arc=[(yc-r*cos(u),ht+r*sin(u)) for u in lin(0,pi,33)]
        gaps.append([stations[-2],stations[-1]]+arc+[(yc+r+.009,.247),(yc+r+.027,low(yc+r+.027))])
        stations.extend(arc)
        stations.append((yc+r+.009,.247))
        pos=yc+r+.027
    stations.extend((y,low(y)) for y in lin(pos,bY,14))
    ygrid=[y for y,z in stations]
    pgrid=lin(0,.34,5)+lin(.374,.874,14)+[.901,.925,.945,.963,.978,.988,.995,.999,1.]
    sidegrid=[0,.027,.079,.153,.26,.39,.56,.67,.755,.86,.918,1]
    for mirror in (1,-1):
        patch('Paint',pgrid,ygrid,top)
        patch('Paint',sidegrid,stations,lambda s,a:side(a[0],mix(belt(a[0]),a[1],s)))
        for arc in gaps:
            edge=[side(y,z) for y,z in arc]
            strip('Paint',edge,.009,7)
            def inside(t,p):
                x,y,z=p
                return (mix(x,.616,t),y,min(z,top(mix(x,.616,t)/width(y),y)[2]-.014*t))
            patch('Grille',[0,.15,.68,.84,1],edge,inside)
            mesh('Grille',[inside(1,p) for p in edge],[tuple(reversed(range(len(edge))))])
            strip('Carbon',[(x-.012,y,z-.006) for x,y,z in edge],.009,6)
        # Side sill extension and a floating blade under the doors.
        sill=[(-.969,.815),(-.935,.888),(-.681,.88),(.32,.868),(.771,.923),(.914,.913),(.907,.71),(-.92,.71)]
        solid('Carbon',[(x,y,.112) for y,x in sill],(0,0,.052))
        strip('Paint',[(x,y,.165+.026*ease((y-.3)/.5)) for y,x in sill[:6]],.011,8)
        patch('Paint', [0,1], [(-.954,.18),(-.91,.195),(-.64,.194),(.22,.19),(.707,.255),(.902,.32)],lambda u,a:side(a[0],mix(.152,a[1],u),.005+.038*(1-u)),True)
        # Hood shut lines, heat extraction near the windshield.
        strip('Grille',[top(mix(.48,.652,ease((y+2.13)/1.18)),y,.001) for y in lin(-2.129,-.903,37)],.0025)
        strip('Grille',[top(p,-2.13+.026*(.48-p),.001) for p in lin(0,.48,21)],.0024)
        if variant!=1:
            for i in range(5):
                t=-1.573+i*.052
                patch('Carbon',lin(.32,.537,9),[0,1],lambda u,v:top(u,t-.23*(u-.32)+.036*v,.006+.009*v))
            for i in range(6):
                t=1.598+i*.055
                patch('Carbon',lin(.245,.585,13),[0,.15,.84,1],lambda u,v:top(u,t+.151*(u-.25)+.048*v,.006+.013*ease(v/.8)))
        if variant==2:
            for i in range(5):
                t=-1.305+i*.05
                patch('Carbon',lin(.732,.923,10),[0,.3,1],lambda u,v:top(u,t+.13*(u-.83)+.034*v,.004+.013*v))
            # Wide track sills and the interleaved yellow rocker stripe.
            solid('Carbon',[(x,y,.093) for y,x in [(-.96,.73),(-.945,.971),(.807,1.002),(.906,.966),(.91,.781)]],(0,0,.034))
            strip('Accent',[(.968,-.933,.13),(.992,.721,.13),(1.002,.86,.199)],.009)
            solid('Carbon',[(.97,.512,.1),(.993,.793,.101),(.998,.89,.265),(.982,.811,.275)],(-.117,0,0))
    mirror=1
    solid('Grille',[(x,y,.142) for x,y in rect(0,0,1.13,4.15,.072)],(0,0,.063))

    part='Body'
    crest=herm([(-1.24,.637),(-1.05,.783),(-.682,1.009),(-.39,1.174),(-.19,1.259),(.035,1.296),(.287,1.303),(.50,1.279),(.746,1.21),(1.234,.988),(1.53,.847),(1.709,.746)])
    rail=herm([(-1.24,.808),(-.83,.773),(-.25,.658),(.19,.65),(.54,.666),(1,.734),(1.709,.816)])
    if variant==1:
        crest=herm([(-1.24,.663),(-1.05,.813),(-.65,1.068),(-.281,1.294),(-.1,1.355),(.33,1.389),(.65,1.371),(.965,1.288),(1.386,1.069),(1.62,.916),(1.709,.802)])
        rail=herm([(-1.24,.786),(-.78,.751),(-.31,.682),(.33,.685),(.84,.715),(1.709,.826)])
    if variant==2:
        crest=herm([(-1.24,.597),(-1.0,.789),(-.607,1.006),(-.22,1.183),(.07,1.219),(.31,1.216),(.512,1.187),(.781,1.064),(1.16,.91),(1.709,.79)])
        rail=herm([(-1.24,.806),(-.71,.78),(-.21,.64),(.08,.607),(.41,.629),(.84,.715),(1.709,.81)])
    def canopy(p,t,h=0):
        # Swept windshield, double-curvature roof and fastback.
        y=t+p*p*(.238*ease((-.18-t)/1.06)-.442*ease((t-.18)/1.53))
        z=crest(t)-(.056+.022*ease((t-.5)/.61))*abs(p)**2.53
        return (rail(t)*p,y,z+h)
    def win(t,v,lift=0):
        x,y,z=canopy(1,t)
        r=.899+.018*ease((t-.26)/.85)
        under=top(r,y,-.027)
        return (mix(x,under[0],v)+lift+.014*sin(pi*v),y,mix(z,under[2],v))
    for mirror in [1,-1]:
        tgrid=lin(-1.24,-.215,22)+lin(-.176,.526,19)+lin(.574,1.709,26)
        for a,b,m in [(-1.24,-.21,'Glass'),(-.21,-.177,'Carbon'),(-.177,.55,'Carbon' if variant==1 else 'Paint'),(.55,.585,'Carbon'),(.585,1.709,'Glass')]:
            patch(m,lin(0,.906,15),lin(a,b,round((b-a)*19)+1),canopy)
        patch('Carbon',[.906,.927],tgrid,canopy)
        patch('Paint',lin(.927,1,4),tgrid,canopy)
        strip('Paint',[canopy(.994,t,-.007) for t in tgrid],.011,9)
        strip('Grille',[canopy(.928,t,.002) for t in tgrid],.0025)
        for a,b,m in [(-1.24,-1.025,'Paint'),(-1.025,-.972,'Carbon'),(-.972,.367,'Glass'),(.367,.433,'Carbon'),(.433,.937,'Glass'),(.937,.983,'Carbon'),(.983,1.709,'Paint')]:
            patch(m,lin(0,1,7),lin(a,b,round((b-a)*18)+1),lambda v,t:win(t,v))
        strip('Carbon',[win(t,.065,.002) for t in lin(-1.03,.98,34)],.012,7)
        strip('Carbon',[win(t,.89,.002) for t in lin(-1.03,.98,34)],.016,7)
        # Door shut lines follow the outer panels.
        seams=[top(.91,y,.003) for y in lin(-.825,.523,29)]+[top(p,.523,.003) for p in lin(.927,.999,9)]
        seams += [side(y,z,.002) for y,z in [(.523,.703),(.516,.685),(.489,.644),(.435,.573),(.374,.498),(.304,.413),(.258,.357),(.221,.314),(.167,.273),(.115,.258),(.027,.25),(-.22,.249),(-.49,.249),(-.676,.255),(-.728,.267),(-.754,.303),(-.786,.371),(-.811,.458),(-.819,.542),(-.82,.63),(-.825,.692),(-.825,.716)]]
        seams += [top(p,-.825,.002) for p in lin(1,.917,10)]
        strip('Grille',seams,.0031,6,True)
        strip('Carbon',[side(t,.658+.017*(t-.317),.006) for t in lin(.229,.384,5)],.0103,7)
        strip('Alloy',[side(t,.661+.017*(t-.317),.014) for t in lin(.243,.376,5)],.0045)
        # Scooped side air intake, radiator fins and a thin body-colour surround.
        def intake(u,v,off=0):
            y=mix(.299+.384*u,.812+.052*u,v)
            z=mix(.273,.662,u)+v*(.004+.009*u)
            return side(y,z,.018+.026*(1-u)*v+off)
        if variant!=1:
            patch('Grille',lin(0,1,13),lin(0,1,6),intake,True)
            strip('Paint' if variant==0 else 'Accent',[intake(u,0) for u in lin(0,1,22)],.012,7)
            strip('Carbon',[intake(u,1,.005) for u in lin(0,1,22)],.018,8)
            for i in range(1,8):
                strip('Alloy',[intake(i/8,v,.004) for v in lin(.066,.93,5)],.005)
        else:
            strip('Carbon',[side(t,.188+.051*ease((t-.15)/.72),.035) for t in lin(-.915,.876,29)],.018)
            strip('Accent',[side(t,.211+.051*ease((t-.15)/.72),.033) for t in lin(-.915,.876,29)],.006)
            strip('Chrome',[win(t,.92,.007) for t in lin(-1.03,.98,34)],.005)
        # Double stalk carbon mirrors.
        for y in (-.681,-.601):
            strip('Carbon',[(.798,y,.847),(.852,y-.005,.86),(.949,y+.021,.932)],[.024,.019,.013],8)
        egg('Carbon',(.979,-.629,.936),(.125,.089,.048),18,10)
        egg('Paint',(.982,-.63,.956),(.119,.089,.037),18,10)
        egg('Chrome',(.979,-.574,.941),(.106,.036,.037),20,9)
        strip('Amber',[(1.01,-.714,.938),(1.073,-.684,.938),(1.101,-.644,.938)],.0036)
        # Wiper blades.
        strip('Rubber',[canopy(p,-1.104-(p-.63)*.071,.01) for p in lin(.03,.829,19)],.006)
        strip('Carbon',[canopy(p,-1.104-.118*(p-.55),.017) for p in lin(.55,.825,7)],.004)
    mirror=1
    part='Body'
    def fascia(end,p,z,o=0):
        y=bY*end
        x=side(y,z)[0]
        return (x*p,station(p,y)+end*o,z)
    def band(end,m,xs,a,b,o=.004):
        patch(m,xs,[0,.3,.7,1],lambda x,v:fascia(end,x,mix(a(x),b(x),v),o),end>0)
    def ribs(end,start,stop,bottom,ceiling,dx=.041,dy=.034,offset=.011):
        # Short angled horizontal louvres.
        for z in lin(bottom+.011,ceiling-.012,round((ceiling-bottom)/dy)):
            strip('Steel',[fascia(end,p,z,offset) for p in lin(start,stop,round((stop-start)/dx))],.0045,5)
    def tail(p,z,o=.019):return fascia(1,p,z,o)
    def lead(p,z,o=.019):return fascia(-1,p,z,o)
    def grille(end,contour):
        m=fascia
        c=(sum(x for x,z in contour)/len(contour),sum(z for x,z in contour)/len(contour))
        def recess(i,v):
            return m(end,mix(c[0],contour[i][0],v),mix(c[1],contour[i][1],v),.006)
        indices=list(range(len(contour)))
        shell('Grille',[recess(i,.2) for i in indices],recess(0,0),end>0)
        patch('Grille',indices,lin(.2,1,4),recess,closed=True,flip=end<0)
        strip('Carbon',[m(end,x,z,.012) for x,z in contour],.014,7,True)
    for mirror in (1,-1):
        for end in (1,-1):
            y=end*bY
            patch('Paint',pgrid,lin(0,1,10),lambda p,v:fascia(end,p,mix(low(y),top(p,y)[2],v)),end>0)
        # Deep splitter and front apron.
        lip=[(.01,-1.859),(.872,-1.923),(.893,-2.054),(.82,-2.129),(.67,-2.212),(.44,-2.263),(-.005,-2.277)]
        solid('Carbon',[(x,y,.116) for x,y in lip],(0,0,.045))
        strip('Carbon',[(x,y,.16) for x,y in lip[1:]],.0135,7)
        if variant==0:
            grille(-1,[(.038,.177),(.229,.178),(.403,.186),(.533,.22),(.528,.253),(.461,.399),(.422,.417),(.24,.433),(.054,.439),(.027,.431),(.015,.395),(.013,.207)])
            ribs(-1,.043,.466,.20,.398,dy=.026)
            grille(-1,[(.61,.192),(.78,.193),(.907,.207),(.935,.241),(.935,.419),(.895,.435),(.657,.408),(.624,.375),(.586,.233)])
            ribs(-1,.651,.907,.221,.383,dy=.032,offset=.018)
            strip('Paint',[lead(.507,.413),lead(.536,.359),lead(.578,.196),lead(.668,.171)],.019,8)
            strip('Carbon',[lead(x,.225,.023) for x in lin(.628,.932,9)],.014,7)
        elif variant==1:
            band(-1,'Grille',lin(0,.628,20),lambda p:.181+.047*ease((p-.47)/.135),lambda p:.429-.205*ease((p-.396)/.225),.017)
            ribs(-1,0,.431,.206,.399,dx=.058,dy=.04,offset=.022)
            strip('Chrome',[lead(p,.429-.205*ease((p-.396)/.225),.024) for p in lin(0,.623,29)],.009)
            grille(-1,[(.642,.226),(.893,.206),(.94,.271),(.948,.409),(.863,.422),(.708,.375)])
            strip('LED',[lead(.831,z,.026) for z in lin(.25,.365,6)],.009)
        else:
            band(-1,'Grille',lin(0,.927,24),lambda p:.156, lambda p:.392-.07*ease((p-.356)/.22)+.092*ease((p-.698)/.186),.013)
            ribs(-1,0,.43,.183,.359,dx=.061,dy=.042,offset=.023)
            for p in (.48,.637,.834):
                strip('Carbon',[lead(p,.178,.03),lead(p+.076,.361,.03)],.027)
            strip('Accent',[(x,y-.011,.14) for x,y in lip[1:]],.009,6)
            for z in (.197,.272):
                solid('Carbon',[(x,y,z+.37*(y+2.215)) for x,y in [(.49,-2.214),(.71,-2.237),(.967,-2.049),(.998,-1.938),(.835,-1.918),(.768,-2.099)]],(0,0,.018))
        # Smoked headlamp housings and blade-shaped daytime running lights.
        def lamp(u,v,h=.006):
            p=mix(.523,.936,u)
            t=mix(-2.206+.076*u,-2.174+.226*u+.042*sin(pi*u),v)
            return top(p,t,h)
        patch('Carbon',lin(0,1,19),lin(0,1,8),lamp)
        if variant==0:
            strip('LED',[lamp(u,.135,.015) for u in lin(.055,.964,26)],.009,7)
            strip('LED',[lamp(.958,v,.014) for v in lin(.14,.861,13)],.006,7)
            strip('LED',[lamp(u,.767,.015) for u in lin(.369,.924,16)],.0058,7)
        if variant==1:
            for u in (.31,.59,.876):
                strip('LED',[lamp(u,v,.018) for v in lin(.096,.87,9)],.011)
            strip('LED',[lamp(u,.17,.015) for u in lin(.038,.877,16)],.008)
        if variant==2:
            for u in (.15,.39,.63):
                strip('LED',[lamp(u+.18*v,v,.016) for v in lin(.095,.903,9)],.01)
        for t in (.426,.64,.821):
            egg('Alloy',lamp(t,.468,.011),(.024,.023,.018),10,5)
            egg('Chrome',lamp(t,.38,.021),(.015,.012,.013),10,5)
        strip('Amber',[top(.966,y,.004) for y in lin(-2.041,-1.949,7)],.0059)
        # Each rear signature is built from a dim brake channel and hot running lights.
        P=lin(0,.974,37)
        def brow(p):return .782+.012*ease((p-.26)/.36)-.027*ease((p-.722)/.23)
        def chin(p):return .630+.028*ease((p-.26)/.354)+.052*ease((p-.76)/.214)
        if variant==0:
            band(1,'Carbon',P,chin,brow,.009)
            strip('Carbon',[tail(p,chin(p),.013) for p in P],.008)
            strip('Paint',[tail(p,brow(p),.01) for p in P],.01,8)
            strip('Stop',[tail(p,brow(p)-.031,.019) for p in P],.016,8)
            strip('Tail',[tail(p,brow(p)-.029,.032) for p in P],.0076,8)
            strip('Tail',[tail(p,brow(p)-.042,.032) for p in lin(.325,.954,24)],.003,6)
            strip('Tail',[tail(p,chin(p)+.013,.028) for p in lin(.522,.948,21)],.005,6)
            strip('Tail',[tail(p,z,.031) for p,z in [(.946,.738),(.959,.733),(.946,.721)]],.006,7)
            for p in lin(.605,.835,11):
                strip('Stop',[tail(p,.694,.022),tail(p+.032,.739,.023)],.008,6)
            strip('Chrome',[tail(p,.679) for p in lin(.32,.423,7)],.005)
        elif variant==1:
            for p in (.52,.786):
                contour=rect(p,.703,.252,.165,.061,8)
                grille(1,contour)
                strip('Stop',[tail(q,z,.021) for q,z in rect(p,.702,.196,.113,.041,6)],.021,7,True)
                strip('Tail',[tail(q,z,.046) for q,z in rect(p,.702,.21,.13,.048,6)],.008,7,True)
                strip('Chrome',[tail(q,.703,.04) for q in lin(p-.063,p+.063,8)],.009)
            strip('Chrome',[tail(q,.699,.021) for q in lin(.078,.391,8)],.008)
        else:
            band(1,'Carbon',P,lambda p:.597-.092*ease((p-.31)/.47),lambda p:.773+.051*ease((p-.451)/.37),.014)
            for u in (.392,.591,.79):
                for j in range(3):
                    p=u+.041*j
                    strip('Stop',[tail(p,.603,.027),tail(p+.096,.757,.027)],.018,6)
                    strip('Tail',[tail(p,.603,.05),tail(p+.096,.757,.05)],.009,6)
            strip('Tail',[tail(p,.735,.029) for p in lin(0,.38,12)],.007)
            strip('Steel',[tail(p,.624-.092*ease((p-.31)/.47),.026) for p in lin(0,.966,22)],.006)
        strip('Stop',[canopy(p,.611,.01) for p in lin(0,.37,9)],.011,7)
        # Integrated ducktail.
        strip('Carbon',[top(p,2.219,.008) for p in lin(0,.89,32)],.013,8)
        patch('Carbon',lin(0,.92,33),lin(0,1,5),lambda p,u:top(p,2.151+.074*u,.006+.016*u))
        strip('Grille',[top(.652,y,.002) for y in lin(1.44,2.162,20)],.0028)
        # Recessed vents, body-colour valances and carbon diffuser.
        if variant==0:
            grille(1,[(.413,.45),(.497,.434),(.71,.433),(.812,.451),(.908,.502),(.926,.559),(.93,.625),(.807,.61),(.603,.597),(.371,.571),(.378,.527)])
            ribs(1,.426,.844,.463,.568,dy=.021,offset=.021)
            strip('Brake',[tail(p,.596+.072*(p-.728),.026) for p in lin(.689,.885,9)],.008)
        if variant==1:
            strip('Brake',[tail(p,.479+.02*ease((p-.563)/.34),.019) for p in lin(.612,.925,12)],.009)
            strip('Carbon',[tail(p,.435+.017*ease((p-.564)/.27),.019) for p in lin(.612,.953,14)],.013)
        if variant==2:
            for p in (.32,.468,.719,.803):
                x,y,z=tail(p,.23,.053)
                solid('Carbon',[(x,1.795,.112),(x,y,.091),(x,y,.306),(x,2.03,.238)],(.014,0,0))
            strip('Accent',[tail(p,.39+.031*ease((p-.51)/.43),.041) for p in lin(.31,.937,23)],.008)
        band(1,'Carbon',lin(0,.966,29),lambda p:.222-.026*ease((p-.56)/.39),lambda p:.356+.055*ease((p-.2)/.45)+.041*ease((p-.759)/.208),.015)
        patch('Carbon',lin(0,.966,29),[0,.21,1],lambda p,u:(tail(p,.271)[0]-.029*u,tail(p,.267,.015)[1]-.451*u,.222-.026*ease((p-.56)/.39)-.101*u))
        for px in (.119,.254,.38,.895):
            x=tail(px,.262)[0]; yy=tail(px,.235,.032)[1]
            solid('Carbon',[(x,2.002,.113),(x,yy-.018,.114),(x,yy,.219),(x,yy,.33),(x,yy-.081,.303),(x,1.91,.158)],(.014,0,0))
        # Titanium rolled exhaust outlets.
        for px in ((.547,.725),(.712,),(.169,))[variant]:
            x=tail(px,.321)[0];yy=tail(px,.321,.053)[1]
            A=lin(0,2*pi,24)[:-1]
            def outlet(a,station):
                radius,off=station
                rx,ry=((1.,.89),(1.62,.96),(1.27,1.05))[variant]
                return (x+rx*radius*cos(a),yy+off-.276*px*radius*cos(a),.301+ry*radius*sin(a))
            patch('Steel',A,[(.069,-.11),(.067,-.008)],outlet,True,closed=True)
            patch('Chrome',A,[(.067,-.008),(.066,-.001),(.064,.002),(.061,.002),(.059,-.002)],outlet,True,closed=True)
            patch('Grille',A,[(.059,-.002),(.053,-.022),(.0001,-.024)],outlet,True,closed=True)
        # Front and rear brand signatures.
        strip('Chrome',[tail(x,z,.026) for x,z in [(0,.657),(.042,.704),(.015,.694)]],.0057,7)
        strip('Chrome',[top(p,y,.006) for p,y in [(0,-2.205),(.047,-2.154),(.015,-2.162)]],.0049)
        strip('Stop',[tail(p,.283,.041) for p in lin(0,.054 if variant==2 else .084,7)],.011)
    mirror=1
    # Swept, cambered airfoils on twin uprights. Endplate and trailing edge
    # treatment deliberately differ so each car reads from far behind.
    for mirror in (1,-1):
        if variant!=1:
            wide=variant==2
            span,height,chord=(.996,1.285,.321) if wide else (.905,1.104,.229)
            def wing(x,v,h=0):
                r=x/span
                return (x,1.982+.072*r*r+chord*v,height+.047*r*r+.039*v-.021*sin(pi*v)+h)
            span_grid=lin(0,span,19)
            v_grid=lin(0,1,9)
            patch('Carbon',span_grid,v_grid,wing)
            patch('Carbon',span_grid,v_grid,lambda x,v:wing(x,v,-.018-.012*sin(pi*v)),True)
            for v in (0,1):
                patch('Carbon',span_grid,[0,1],lambda x,t:wing(x,v,-.018*t),v==0)
                strip('Accent' if v and wide else 'Carbon',[wing(x,v,-.007) for x in span_grid],.011,7)
            p=.386 if wide else .49
            x,y,z=top(p,1.974,-.016)
            h=wing(x,.46)[2]
            solid('Carbon',[(x,y-.171,z),(x,y+.124,z),(x,y+.202,h-.011),(x,y+.085,h-.01),(x,y+.061,z+.085)],(.03,0,0))
            solid('Carbon',[(x-.027,y-.188,z-.031),(x+.057,y-.188,z-.031),(x+.057,y+.145,z+.006),(x-.027,y+.145,z+.006)],(0,0,.048))
            for u,w in [(.093,.076),(.15,h-z-.036)]:
                egg('Steel',(x+.032,y+u,z+w),(.005,.009,.009),8,4)
            sec=[(-.09,-.046),(.28,-.046),(1.06,-.009),(1.11,.148),(.883,.146),(.31,.105),(-.11,.085)]
            def fin(u,w):return (span-.004,2.054+chord*u,height+w)
            solid('Carbon',[fin(u,w) for u,w in sec],(.018,0,0))
            for i in range(3):
                u=.055+.193*i
                solid('Accent' if wide else 'Paint',[(span+.015,2.054+chord*(u+a),height+z) for a,z in [(0,-.018),(.12,-.017),(.319,.079),(.2,.072)]],(.001,0,0))
        if variant==2:
            # Roof intake and its longitudinal strakes.
            for i in range(6):
                t=.691+.13*i
                patch('Carbon',lin(0,.853,10),[0,.4,1],lambda u,v:canopy(u,t+.084*v,.013+.027*v))
            strip('Carbon',[canopy(.859,t,.024) for t in lin(.597,1.605,19)],.023)
            # NACA-style inlet with a recessed mesh face and a single fairing.
            def scoop(u,t):
                x=.177*u*(1-.501*ease(t))
                z=1.218+.079*(1-u**4)-.171*ease(t)
                return (x,-.043+.696*t+.034*u*u,z)
            patch('Carbon',lin(0,1,12),lin(0,1,17),scoop)
            patch('Carbon',[0,1],lin(0,1,17),lambda u,t:V(scoop(1,t))-V((.008*u,0,.051*u)))
            patch('Grille',lin(0,1,12),[0,1],lambda u,v:(scoop(u,0)[0],scoop(u,0)[1],mix(1.191,scoop(u,0)[2],v)))
            strip('Accent',[scoop(u,0) for u in lin(0,1,13)],.005)
            strip('Carbon',[scoop(1,t) for t in lin(0,1,21)],.008)
        if variant==1:
            strip('Paint',[top(p,2.219,.032) for p in lin(0,.922,24)],.024)
            patch('Paint',lin(0,.92,25),lin(0,1,6),lambda p,v:top(p,2.09+.131*v,.003+.042*ease(v)))
        # Racing livery follows the body surface in parameter space.
        if variant!=1:
            main='Carbon' if variant==0 else 'Plate'
            thin='Plate' if variant==0 else 'Accent'
            for m,u,v in [(main,.024,.17),(thin,.191,.21)]:
                patch(m,lin(u,v,4),lin(-2.227,-.961,32),lambda p,t:top(p,t,.004))
                patch(m,lin(u,v,4),lin(1.375,2.145,18),lambda p,t:top(p,t,.004))
                if variant==0:
                    patch(m,lin(u*1.39,v*1.39,4),lin(-.171,.547,18),lambda p,t:canopy(p,t,.004))
            # Number panel. Correct reading direction on both doors.
            patch('Carbon',lin(-.178,.178,9),lin(.334,.614,14),lambda u,z:side(-.219+u+.21*(z-.48),z,.005))
            digits={
                '1':[[(.09,.73),(.51,.99),(.51,.01)]],
                '2':[[(.01,.81),(.15,.98),(.88,.98),(.99,.82),(.99,.66),(.02,.09),(.02,.02),(.99,.02)]],
                '7':[[(0,.98),(1,.98),(.33,0)]],
                '9':[[(.03,.02),(.88,.02),(.99,.13),(.99,.87),(.86,.98),(.12,.98),(.01,.86),(.01,.58),(.12,.47),(.99,.47)]]}
            for i,digit in enumerate('27' if variant==0 else '19'):
                for line in digits[digit]:
                    pts=[]
                    for a,b in zip(line,line[1:]):
                        for t in (0,.333,.667):
                            x=(i*1.38+mix(a[0],b[0],t)-1.19)*.1
                            z=.392+.171*mix(a[1],b[1],t)
                            pts.append(side(-.219+x*mirror+.21*(z-.48),z,.013))
                    x,z=line[-1]
                    pts.append(side(-.219+(i*1.38+x-1.19)*.1*mirror+.21*(.392+.171*z-.48),.392+.171*z,.013))
                    strip('Plate' if variant==0 else 'Accent',pts,.013,6)
    mirror=1
    for m,w,h,d in [('Carbon',.534,.161,.013),('Grille',.494,.112,.023)]:
        solid(m,[(x,2.218,.503+z) for x,z in rect(0,0,w,h,.009)],(0,d,0))
    # Readable vector plate without a font or texture dependency.
    letters={'V':[[(0,1),(.5,0),(1,1)]],'E':[[(1,1),(0,1),(0,0),(1,0)],[(0,.5),(.89,.5)]],
             'S':[[(1,1),(.1,1),(0,.9),(0,.6),(.1,.5),(.9,.5),(1,.4),(1,.1),(.9,0),(0,0)]],
             'P':[[(0,0),(0,1),(.9,1),(1,.9),(1,.6),(.9,.5),(0,.5)]],
             'R':[[(0,0),(0,1),(.9,1),(1,.9),(1,.6),(.9,.5),(0,.5)],[(.47,.5),(1,0)]]}
    letters.update({'A':[[(0,0),(.45,1),(.55,1),(1,0)],[(.21,.39),(.79,.39)]],
                    'T':[[(0,1),(1,1)],[(.5,1),(.5,0)]],
                    'D':[[(0,0),(0,1),(.76,1),(1,.82),(1,.18),(.76,0),(0,0)]],
                    'X':[[(0,1),(1,0)],[(1,1),(0,0)]]})
    for i,ch in enumerate(nameplate):
        for seg in letters[ch]:
            strip('Plate',[((len(nameplate)-1)*.029+.019-.058*i-.038*x,2.245,.471+.064*z) for x,z in seg],.0056,7)
    for x in (-.218,.218):egg('Steel',(x,2.243,.503),(.007,.004,.007),10,5)
    # Forged split-Y wheel with a machined lip, vented rotor and swept caliper.
    for mirror in (1,-1):
        for F,(Y,R,_) in zip(('F','R'),arches):
            part='Wheel'+F+('L' if mirror==1 else 'R')
            rear=F=='R'; half=.149 if rear else .127
            X=(.955 if rear else .928)-half
            origins[part]=V((X*mirror,Y,R))
            def hub(a,p):
                x,r=p
                return (X+x,Y+r*cos(a),R+r*sin(a))
            def profile(m,stations,steps=44,flip=False):
                patch(m,lin(0,2*pi,steps)[:-1],stations,hub,flip,True,True)
            def ring(m,x,r,d,n=40):
                strip(m,[hub(a,(x,r)) for a in lin(0,2*pi,n)],d,5,True)
            profile('Rubber',[(-half+.011,.249),(-half,.301),(-half+.009,R-.016),(-half+.025,R-.003),(-half+.039,R),(-.036,R),(-.034,R-.006),(-.029,R),(.028,R),(.033,R-.006),(.036,R),(half-.036,R),(half-.019,R-.004),(half-.009,R-.016),(half,.301),(half,.276),(half-.01,.251)])
            ring('Rubber',half+.001,.297,.0018)
            h=half-.011
            profile('Alloy',[(-half+.01,.257),(h-.013,.261),(h,.262),(h+.004,.255),(h,.246),(-half+.018,.243)])
            profile('Chrome',[(h+.002,.258),(h+.005,.256),(h+.005,.251),(h+.002,.249)])
            profile('Steel',[(h-.095,.102),(h-.095,.198),(h-.082,.205),(h-.075,.205),(h-.074,.199),(h-.074,.094)],32)
            for a in lin(0,2*pi,16)[:-1]:
                strip('Alloy',[hub(a+.41*(r-.11),(h-.073,r)) for r in (.121,.195)],.0028,4)
            profile('Alloy',[(h-.098,.098),(h-.024,.094),(h-.021,.073),(h-.016,.069),(h-.006,.068),(h,.036),(h-.008,.001)],28)
            profile('Chrome',[(h-.002,.039),(h+.002,.035),(h,.033)],22)
            count=(5,6,10)[variant]
            for i in range(count):
                a=2*pi*i/count+.175
                for s in ([-1,1] if variant==0 else [1]):
                    spoke=[(.061,-.17),(.124,-.063),(.238,.025),(.256,.009),(.261,-.13),(.195,-.079),(.119,-.2),(.067,-.346)]
                    if variant==1:spoke=[(.06,-.311),(.147,-.273),(.251,-.144),(.26,.082),(.201,-.01),(.132,-.02),(.062,.207)]
                    if variant==2:spoke=[(.063,-.243),(.177,-.158),(.26,-.117),(.26,-.008),(.128,.034),(.063,.075)]
                    vs=[hub(a+s*(d+.292),(h-.025+.115*(r-.05),r)) for r,d in spoke]
                    solid('Alloy',vs,(-.026,0,0))
                    strip('Steel',vs[:4],.0028,5)
                if variant!=2 or i%2==0:
                    egg('Chrome',hub(a,(h-.002,.051)),(.008,.008,.008),7,4)
            # The brake caliper is chassis-mounted.
            part='Body'
            cal=[hub((pi if rear else 0)+a,(h-.041,r)) for a,r in [(-.421,.162),(-.379,.198),(-.29,.222),(.29,.222),(.39,.201),(.4,.167),(.24,.158),(-.28,.16)]]
            solid('Brake',cal,(-.065,0,0))
    mirror=1
    # Nonuniform longitudinal scaling would make tyres elliptical. Shift the
    # two complete axle groups while stretching only the centre of the shell.
    bpy.ops.object.select_all(action='DESELECT')
    def point(x,y,z):
        depth=(0,.123,-.047)[variant]
        width=(1,.987,1.042)[variant]
        return V((-x*width,-y-depth*(2*ease((y+.86)/1.73)-1),z))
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
    path=EXPORT / f'car{variant}.glb'
    bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',use_selection=True,export_yup=True,
                              export_cameras=False,export_lights=False,export_animations=False,
                              export_texcoords=False,export_normals=True,export_tangents=False)
    with path.open('rb') as f:
        magic,version,size,n,kind=struct.unpack('<4sIII4s',f.read(20))
        assert magic==b'glTF' and version==2 and size==path.stat().st_size and kind==b'JSON'
        doc=json.loads(f.read(n))
    nodes={n['name']:n for n in doc['nodes']}
    assert set(nodes)=={'Body','WheelFL','WheelFR','WheelRL','WheelRR'}
    assert {'Car_Glass','Car_Paint','Car_Stop','Car_Tail','Car_LED'} <= {m['name'] for m in doc['materials']}
    assert nodes['WheelFL']['translation'][2]<0 and nodes['WheelFL']['translation'][0]<0
    assert nodes['WheelRR']['translation'][2]>0 and nodes['WheelRR']['translation'][0]>0
    assert not doc.get('images') and not doc.get('extensionsRequired')
    primitives=[p for m in doc['meshes'] for p in m['primitives']]
    triangles=sum(doc['accessors'][p['indices']]['count']//3 for p in primitives)
    print(f'{nameplate}: {len(primitives)} primitives, {triangles:,} triangles, {size/1e6:.2f} MB')
    # Make names unique in the source project after each isolated game export.
    for item in collection.objects:
        item.name=nameplate+'_'+item.name
        item.data.name=item.name
        item.location.x+=(-3,0,3)[variant]
    for m in mats.values():
        m.name=nameplate+'_'+m.name
    return collection

collections=[build(i) for i in range(3)]
bpy.ops.object.select_all(action='DESELECT')
bpy.context.view_layer.update()
bpy.ops.wm.save_as_mainfile(filepath=str(DESIGN/'Grid.blend'),compress=True)

if 'preview' in sys.argv:
    scene.render.engine='CYCLES'
    scene.cycles.samples=6
    scene.cycles.use_denoising=True
    scene.cycles.max_bounces=3
    scene.render.resolution_percentage=100
    scene.render.resolution_x=1080
    scene.render.resolution_y=620
    scene.render.image_settings.file_format='JPEG'
    scene.render.image_settings.quality=95
    scene.view_settings.look='AgX - Medium High Contrast'
    scene.world=bpy.data.worlds.new('Preview')
    scene.world.use_nodes=True
    t=scene.world.node_tree
    env=t.nodes.new('ShaderNodeTexEnvironment')
    env.image=bpy.data.images.load(str(Path(bpy.utils.resource_path('LOCAL'))/'datafiles/studiolights/world/forest.exr'))
    t.links.new(env.outputs[0],t.nodes['Background'].inputs[0])
    t.nodes['Background'].inputs['Strength'].default_value=.77
    bpy.ops.mesh.primitive_plane_add(size=100,location=(0,0,-.002))
    floor=bpy.data.materials.new('Studio')
    floor.diffuse_color=(.061,.068,.071,1)
    floor.roughness=.32
    bpy.context.object.data.materials.append(floor)
    def aim(o,p):
        o.rotation_euler=(V(p)-o.location).to_track_quat('-Z','Y').to_euler()
    for pos,sz,energy in [((2,-2,5),(5,1.5),370),((-4,0,3),(.7,6),280),((2,5,3),(2,2),175)]:
        bpy.ops.object.light_add(type='AREA',location=pos)
        light=bpy.context.object
        light.data.energy=energy
        light.data.shape='RECTANGLE'
        light.data.size,light.data.size_y=sz
        aim(light,(0,0,.5))
    bpy.ops.object.camera_add()
    cam=scene.camera=bpy.context.object
    for i,car in enumerate(collections):
        for col in collections:
            col.hide_render=(car!=col)
        for o in car.objects:
            o.location.x-=(-3,0,3)[i]
        for label,pos,focus,lens in [('Rear',(-4.77,-6.71,2.96),(.0,-.26,.552),60),('Front',(-4.72,6.15,2.41),(.0,.25,.57),56)]:
            cam.location=pos
            cam.data.lens=lens
            aim(cam,focus)
            scene.render.filepath=str(DESIGN/f'{i}{label}.jpg')
            bpy.ops.render.render(write_still=True)
