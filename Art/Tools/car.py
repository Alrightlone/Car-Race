"""VESPER GT. Build the road-going coupe with Blender 4.5, then export to Unity.
  blender -b --factory-startup --python-exit-code 1 -P Art/Tools/car.py
  Add -- preview to render the studio check. Local +X is the driver's left.
"""
from pathlib import Path
import sys
import bpy
from mathutils import Vector as V, Matrix
from math import sqrt, sin, cos, pi
from collections import defaultdict
from functools import lru_cache

ROOT = Path(__file__).resolve().parents[2]
EXPORT = ROOT/'Assets/Resources/Art'
EXPORT.mkdir(parents=True,exist_ok=True)
SHOT = ROOT/'Art/Checks'
SHOT.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
scene.unit_settings.system='METRIC'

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
mat('Paint','f3551d',.44,.22,.82)
mat('Glass','212d38',.18,.075,.52,trans=.64)
mat('Carbon','282932',.48,.235,.38)
mat('Grille','0b0c10',.13,.53)
mat('Rubber','26272b',0,.53)
mat('Alloy','51545b',.82,.215,.6)
mat('Steel','77767a',.81,.33)
mat('Chrome','d9dce2',.94,.145)
mat('Brake','db2110',.33,.285,.32)
mat('Interior','14161b',0,.66)
mat('Leather','3b3d43',0,.44)
mat('LED','e1f6ff',.18,.16,emit=4.8)
mat('Tail','ff130b',.17,.16,.52,emit=3.1)
mat('Stop','990808',.13,.17,.55,emit=.35)
mat('Amber','ff9b13',.17,.15,emit=1.4)
mat('Plate','dfe3e1',.12,.36)

# Batch independent parts into a handful of easily replaceable meshes.
class Batch:
    def __init__(self):
        self.v=[]; self.f=[];self.m=[]; self.s=[]
batches=defaultdict(Batch)
origins={}
part='Coachwork'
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
    if (v[1]-v[0]).cross(v[2]-v[0]).dot(V(d))<0:v.reverse()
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
    arc=[(yc-r*cos(u),ht+r*sin(u)) for u in lin(0,pi,40)]
    gaps.append([stations[-2],stations[-1]]+arc+[(yc+r+.009,.247),(yc+r+.027,low(yc+r+.027))])
    stations.extend(arc)
    stations.append((yc+r+.009,.247))
    pos=yc+r+.027
stations.extend((y,low(y)) for y in lin(pos,bY,14))
ygrid=[y for y,z in stations]
pgrid=lin(0,.34,5)+lin(.374,.874,17)+[.901,.925,.945,.963,.978,.988,.995,.999,1.]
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
    for i in range(6):
        t=-1.446+i*.043
        patch('Carbon',lin(.323,.531,8),[0,1],lambda u,v:top(u,t-.12*(u-.32)+.026*v,.004+.007*v))
    # Rear deck slats.
    for i in range(6):
        t=1.595+i*.055
        patch('Carbon',lin(.245,.585,13),[0,.15,.84,1],lambda u,v:top(u,t+.151*(u-.25)+.048*v,.006+.013*ease(v/.8)))
mirror=1
solid('Grille',[(x,y,.142) for x,y in rect(0,0,1.13,4.15,.072)],(0,0,.063))

part='Canopy'
crest=herm([(-1.24,.637),(-1.05,.783),(-.682,1.009),(-.39,1.174),(-.19,1.259),(.035,1.296),(.287,1.303),(.50,1.279),(.746,1.21),(1.234,.988),(1.53,.847),(1.709,.746)])
rail=herm([(-1.24,.808),(-.83,.773),(-.25,.658),(.19,.65),(.54,.666),(1,.734),(1.709,.816)])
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
    for a,b,m in [(-1.24,-.21,'Glass'),(-.21,-.177,'Carbon'),(-.177,.55,'Paint'),(.55,.585,'Carbon'),(.585,1.709,'Glass')]:
        patch(m,lin(0,.906,18),lin(a,b,round((b-a)*22)+1),canopy)
    patch('Carbon',[.906,.927],tgrid,canopy)
    patch('Paint',lin(.927,1,4),tgrid,canopy)
    strip('Paint',[canopy(.994,t,-.007) for t in tgrid],.011,9)
    strip('Grille',[canopy(.928,t,.002) for t in tgrid],.0025)
    for a,b,m in [(-1.24,-1.025,'Paint'),(-1.025,-.972,'Carbon'),(-.972,.367,'Glass'),(.367,.433,'Carbon'),(.433,.937,'Glass'),(.937,.983,'Carbon'),(.983,1.709,'Paint')]:
        patch(m,lin(0,1,9),lin(a,b,round((b-a)*23)+1),lambda v,t:win(t,v))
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
    patch('Grille',lin(0,1,13),lin(0,1,6),intake,True)
    strip('Paint',[intake(u,0) for u in lin(0,1,22)],.012,7)
    strip('Carbon',[intake(u,1,.005) for u in lin(0,1,22)],.018,8)
    for i in range(1,8):
        strip('Alloy',[intake(i/8,v,.004) for v in lin(.066,.93,5)],.005)
    # Double stalk carbon mirrors.
    for y in (-.681,-.601):
        strip('Carbon',[(.798,y,.847),(.852,y-.005,.86),(.949,y+.021,.932)],[.024,.019,.013],8)
    egg('Carbon',(.979,-.629,.936),(.125,.089,.048),24,13)
    egg('Paint',(.982,-.63,.956),(.119,.089,.037),24,12)
    egg('Chrome',(.979,-.574,.941),(.106,.036,.037),20,9)
    strip('Amber',[(1.01,-.714,.938),(1.073,-.684,.938),(1.101,-.644,.938)],.0036)
    # Bucket seats, contrast piping, headrests.
    egg('Interior',(.363,.214,.833),(.237,.106,.267),20,13,-.19)
    egg('Leather',(.363,.273,1.102),(.151,.091,.117),20,10,-.17)
    for dx in (-.181,.181):
        egg('Leather',(.363+dx,.147,.854),(.061,.097,.211),14,10,-.2)
        strip('Paint',[(.363+dx,.058,.768),(.363+dx,.087,.914),(.363+dx,.151,1.028)],.006)
    strip('Brake',[(.316,.088,.754),(.316,.124,.95),(.351,.153,1.073)],.018,7)
    # Wiper blades.
    strip('Rubber',[canopy(p,-1.104-(p-.63)*.071,.01) for p in lin(.03,.829,19)],.006)
    strip('Carbon',[canopy(p,-1.104-.118*(p-.55),.017) for p in lin(.55,.825,7)],.004)
mirror=1
egg('Interior',(0,-.726,.735),(.786,.336,.107),32)
egg('Leather',(0,-.668,.77),(.253,.22,.097))
egg('Interior',(.357,-.603,.848),(.206,.126,.071))
strip('Leather',[(.36+.151*cos(a),-.414+.042*sin(a),.871+.146*sin(a)) for a in lin(0,2*pi,33)],.017,8,True)
for a in (0,pi,1.5*pi):
    strip('Carbon',[(.36,-.414,.871),(.36+.151*cos(a),-.414+.042*sin(a),.871+.146*sin(a))],.016)
egg('Interior',(.36,-.414,.871),(.066,.048,.066))
strip('Carbon',[(0,-.478,1.182),(0,-.452,1.125)],.014)
egg('Carbon',(0,-.452,1.105),(.132,.025,.045))

part='Aero'
def fascia(end,p,z,o=0):
    y=bY*end
    x=side(y,z)[0]
    return (x*p,station(p,y)+end*o,z)
def band(end,m,xs,a,b,o=.004):
    patch(m,xs,[0,.3,.7,1],lambda x,v:fascia(end,x,mix(a(x),b(x),v),o),end>0)
def ribs(end,start,stop,bottom,ceiling,dx=.041,dy=.034,offset=.011):
    # Short angled horizontal louvres.
    for z in lin(bottom+.011,ceiling-.012,round((ceiling-bottom)/dy)):
        strip('Alloy',[fascia(end,p,z,offset) for p in lin(start,stop,round((stop-start)/dx))],.0045,5)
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
    grille(-1,[(.038,.177),(.229,.178),(.403,.186),(.533,.22),(.528,.253),(.461,.399),(.422,.417),(.24,.433),(.054,.439),(.027,.431),(.015,.395),(.013,.207)])
    ribs(-1,.043,.466,.20,.398,dy=.026)
    grille(-1,[(.61,.192),(.78,.193),(.907,.207),(.935,.241),(.935,.419),(.895,.435),(.657,.408),(.624,.375),(.586,.233)])
    ribs(-1,.651,.907,.221,.383,dy=.032,offset=.018)
    strip('Paint',[lead(.507,.413),lead(.536,.359),lead(.578,.196),lead(.668,.171)],.019,8)
    strip('Carbon',[lead(x,.225,.023) for x in lin(.628,.932,9)],.014,7)
    # Smoked headlamp housings and blade-shaped daytime running lights.
    def lamp(u,v,h=.006):
        p=mix(.523,.936,u)
        t=mix(-2.206+.076*u,-2.174+.226*u+.042*sin(pi*u),v)
        return top(p,t,h)
    patch('Carbon',lin(0,1,19),lin(0,1,8),lamp)
    strip('LED',[lamp(u,.135,.015) for u in lin(.055,.964,26)],.009,7)
    strip('LED',[lamp(.958,v,.014) for v in lin(.14,.861,13)],.006,7)
    strip('LED',[lamp(u,.767,.015) for u in lin(.369,.924,16)],.0058,7)
    for t in (.489,.63,.775,.902):
        egg('Alloy',lamp(t,.468,.011),(.024,.023,.018),12,6)
        egg('Chrome',lamp(t,.38,.021),(.015,.012,.013),12,6)
    strip('Amber',[top(.966,y,.004) for y in lin(-2.041,-1.949,7)],.0059)
    # Piano-black taillight panel with continuous DRL bar.
    P=lin(0,.974,37)
    def brow(p):return .782+.012*ease((p-.26)/.36)-.027*ease((p-.722)/.23)
    def chin(p):return .630+.028*ease((p-.26)/.354)+.052*ease((p-.76)/.214)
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
    strip('Stop',[canopy(p,.611,.01) for p in lin(0,.37,9)],.009,7)
    # Integrated ducktail.
    strip('Carbon',[top(p,2.219,.008) for p in lin(0,.89,32)],.013,8)
    patch('Carbon',lin(0,.92,33),lin(0,1,5),lambda p,u:top(p,2.151+.074*u,.006+.016*u))
    strip('Grille',[top(.652,y,.002) for y in lin(1.44,2.162,20)],.0028)
    # Recessed vents, body-colour valances and carbon diffuser.
    grille(1,[(.413,.45),(.497,.434),(.71,.433),(.812,.451),(.908,.502),(.926,.559),(.93,.625),(.807,.61),(.603,.597),(.371,.571),(.378,.527)])
    ribs(1,.426,.844,.463,.568,dy=.021,offset=.021)
    strip('Brake',[tail(p,.596+.072*(p-.728),.026) for p in lin(.689,.885,9)],.008)
    band(1,'Carbon',lin(0,.966,29),lambda p:.222-.026*ease((p-.56)/.39),lambda p:.356+.055*ease((p-.2)/.45)+.041*ease((p-.759)/.208),.015)
    patch('Carbon',lin(0,.966,29),[0,.21,1],lambda p,u:(tail(p,.271)[0]-.029*u,tail(p,.267,.015)[1]-.451*u,.222-.026*ease((p-.56)/.39)-.101*u))
    for px in (.119,.254,.38,.895):
        x=tail(px,.262)[0]; yy=tail(px,.235,.032)[1]
        solid('Carbon',[(x,2.002,.113),(x,yy-.018,.114),(x,yy,.219),(x,yy,.33),(x,yy-.081,.303),(x,1.91,.158)],(.014,0,0))
    # Titanium rolled exhaust outlets.
    for px in (.547,.725):
        x=tail(px,.321)[0];yy=tail(px,.321,.046)[1]
        A=lin(0,2*pi,26)[:-1]
        def outlet(a,station):
            radius,off=station
            return (x+radius*cos(a),yy+off-.255*radius*cos(a),.311+.903*radius*sin(a))
        patch('Steel',A,[(.069,-.11),(.067,-.008)],outlet,True,closed=True)
        patch('Chrome',A,[(.067,-.008),(.066,-.001),(.064,.002),(.061,.002),(.059,-.002)],outlet,True,closed=True)
        patch('Grille',A,[(.059,-.002),(.053,-.022),(.0001,-.024)],outlet,True,closed=True)
    # Front and rear brand signatures.
    strip('Chrome',[tail(x,z,.026) for x,z in [(0,.657),(.042,.704),(.015,.694)]],.0057,7)
    strip('Chrome',[top(p,y,.006) for p,y in [(0,-2.205),(.047,-2.154),(.015,-2.162)]],.0049)
    strip('Stop',[tail(p,.289,.031) for p in lin(0,.084,7)],.011)
mirror=1
for m,w,h,d in [('Carbon',.534,.161,.013),('Plate',.494,.112,.023)]:
    solid(m,[(x,2.218,.503+z) for x,z in rect(0,0,w,h,.009)],(0,d,0))
# Readable vector plate without a font or texture dependency.
letters={'V':[[(0,1),(.5,0),(1,1)]],'E':[[(1,1),(0,1),(0,0),(1,0)],[(0,.5),(.89,.5)]],
         'S':[[(1,1),(.1,1),(0,.9),(0,.6),(.1,.5),(.9,.5),(1,.4),(1,.1),(.9,0),(0,0)]],
         'P':[[(0,0),(0,1),(.9,1),(1,.9),(1,.6),(.9,.5),(0,.5)]],
         'R':[[(0,0),(0,1),(.9,1),(1,.9),(1,.6),(.9,.5),(0,.5)],[(.47,.5),(1,0)]]}
for i,ch in enumerate("VESPER"):
    for seg in letters[ch]:
        strip('Grille',[(.159-.056*i-.038*x,2.244,.471+.064*z) for x,z in seg],.0058,7)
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
        def profile(m,stations,steps=52,flip=False):
            patch(m,lin(0,2*pi,steps)[:-1],stations,hub,flip,True,True)
        def ring(m,x,r,d,n=48):
            strip(m,[hub(a,(x,r)) for a in lin(0,2*pi,n)],d,5,True)
        # Sidewalls, circumferential tread and bead.
        profile('Rubber',[(-half+.011,.249),(-half+.002,.279),(-half,.301),(-half+.009,R-.016),(-half+.022,R-.003),(-half+.036,R),(-.039,R),(-.036,R-.006),(-.031,R-.006),(-.028,R),(.028,R),(.031,R-.006),(.036,R-.006),(.039,R),(half-.036,R),(half-.022,R-.003),(half-.009,R-.016),(half,.301),(half+.001,.286),(half-.003,.268),(half-.013,.251)])
        for r in (.282,.306):
            ring('Rubber',half+.001,r,.0017)
        h=half-.011
        profile('Alloy',[(-half+.01,.257),(h-.013,.261),(h,.262),(h+.004,.255),(h,.246),(h-.01,.245),(-half+.018,.243)])
        profile('Chrome',[(h+.002,.258),(h+.005,.256),(h+.005,.251),(h+.002,.249)])
        profile('Steel',[(h-.095,.102),(h-.095,.198),(h-.082,.205),(h-.075,.205),(h-.074,.199),(h-.074,.094)])
        for r in (.129,.149,.17,.186,.196):
            ring('Alloy',h-.074,r,.001)
        for a in lin(0,2*pi,18)[:-1]:
            strip('Alloy',[hub(a+.41*(r-.11),(h-.073,r)) for r in (.121,.195)],.0024,4)
        profile('Alloy',[(h-.098,.098),(h-.024,.094),(h-.021,.073),(h-.016,.069),(h-.006,.068),(h,.036),(h-.008,.001)],32)
        profile('Chrome',[(h-.002,.039),(h+.002,.035),(h,.033)],28)
        for i in range(5):
            a=2*pi*i/5+.175
            for s in [-1,1]:
                spoke=[(.061,-.17),(.124,-.063),(.238,.025),(.256,.009),(.261,-.13),(.195,-.079),(.119,-.2),(.067,-.346)]
                vs=[]
                for r,d in spoke:
                    vs.append(hub(a+s*(d+.292),(h-.025+.115*(r-.05),r)))
                solid('Alloy',vs,(-.026,0,0))
                strip('Steel',vs[:4],.003,5)
            egg('Chrome',hub(a,(h-.002,.051)),(.008,.008,.008),8,5)
        # The brake caliper is chassis-mounted.
        part='Coachwork'
        cal=[hub((pi if rear else 0)+a,(h-.041,r)) for a,r in [(-.421,.162),(-.379,.198),(-.29,.222),(.29,.222),(.39,.201),(.4,.167),(.24,.158),(-.28,.16)]]
        solid('Brake',cal,(-.065,0,0))
mirror=1
for name,b in batches.items():
    data=bpy.data.meshes.new(name)
    origin=origins.get(name,V((0,0,0)))
    data.from_pydata([V(x)-origin for x in b.v],[],b.f)
    keys=sorted(set(b.m))
    for k in keys:
        data.materials.append(mats[k])
    data.polygons.foreach_set('material_index',[keys.index(k) for k in b.m])
    data.polygons.foreach_set('use_smooth',b.s)
    data.validate()
    data.update()
    item=bpy.data.objects.new(name,data)
    scene.collection.objects.link(item)
    item.location=origin
    print(name,len(b.v),'vertices /',sum(len(p)-2 for p in b.f),'triangles')
bpy.context.view_layer.update()
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'Art/Car.blend'),compress=True)
bpy.ops.export_scene.fbx(filepath=str(EXPORT/'Car.fbx'),object_types={'MESH'},
    apply_scale_options='FBX_SCALE_UNITS',axis_forward='-Z',axis_up='Y',
    bake_space_transform=True,mesh_smooth_type='OFF',use_triangles=True,bake_anim=False,
    add_leaf_bones=False,path_mode='STRIP')
if 'preview' not in sys.argv:
    sys.exit(0)
# Studio illumination is deliberately excluded from the game assets.
scene.render.engine='CYCLES'
scene.cycles.samples=8
scene.cycles.use_denoising=True
scene.cycles.max_bounces=4
scene.render.resolution_percentage=100
scene.render.resolution_x=1200
scene.render.resolution_y=730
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
mat('Studio','434449',.09,.344)
bpy.ops.mesh.primitive_plane_add(size=100,location=(0,0,-.002))
bpy.context.object.data.materials.append(mats['Studio'])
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
for label,pos,focus,lens in [('Car',(4.77,6.71,2.96),(.0,.26,.552),60),('CarFront',(4.72,-6.15,2.41),(.0,-.25,.57),59),('CarBack',(0,6.28,2.11),(0,1.57,.773),49)]:
    cam.location=pos
    cam.data.lens=lens
    aim(cam,focus)
    scene.render.filepath=str(SHOT/(label+'.jpg'))
    bpy.ops.render.render(write_still=True)
