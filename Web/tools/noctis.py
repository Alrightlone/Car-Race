"""NOCTIS X. Rebuild the standalone endurance prototype mesh with Blender 4.5.
blender -b --factory-startup --python-exit-code 1 -P Web/tools/noctis.py
Pass -- preview to write inspection stills to the system temporary directory.
Coordinates in the generator use X to the driver's left, Y aft and Z up.
The resulting glTF uses +X to the right, -Z forward and +Y up.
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

EXPORT.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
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

mat('Paint','292e35',.61,.249,.79)
mat('Accent','bc7347',.70,.254,.48)
mat('Titanium','474c53',.74,.292,.25)
mat('Glass','101e28',.35,.101,.64)
mat('Carbon','171b21',.29,.32,.34)
mat('Grille','08090b',.12,.61)
mat('Rubber','1b1d21',.02,.54)
mat('Alloy','45474b',.81,.285,.24)
mat('Steel','949392',.83,.276)
mat('Brake','d7641a',.45,.27,.28)
mat('LED','ffb553',.16,.18,emit=5.0)
mat('Amber','ff9e25',.23,.21,emit=1.85)
mat('Tail','ff0b08',.11,.19,.58,emit=3.6)
mat('Stop','ce0a07',.14,.18,.39,emit=.39)
for material in mats.values():
    material.use_backface_culling=True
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

def loft(mat,sections,smooth=False):
    """Closed profiles in successive transverse planes, starting at the front."""
    count=len(sections[0])
    patch(mat,range(count),sections,lambda i,s:s[i],closed=True,smooth=smooth)
    mesh(mat,sections[0],[tuple(reversed(range(count)))])
    mesh(mat,sections[-1],[tuple(range(count))])

def bilat(half):
    return half+[(-x,*rest) for x,*rest in half[::-1] if x>0]

def plate(mat,points,thick=.02):
    solid(mat,points,(0,0,-thick))

def flank(mat,points,thick=.02):
    solid(mat,points,(-thick,0,0))

def fascia(material,y,profile,depth=.02):
    solid(material,[(x,y,z) for x,z in profile],(0,depth,0))

# Structural tub. The floor rises past the rear axle into an exposed diffuser.
frames=[(-2.33,.282,.408,.152),(-2.182,.409,.464,.144),(-1.704,.503,.552,.132),
        (-1.054,.593,.646,.11),(-.66,.669,.702,.102),(-.198,.696,.724,.097),
        (.48,.697,.726,.101),(.997,.655,.737,.11),(1.546,.631,.761,.134),
        (1.911,.63,.774,.225),(2.223,.559,.783,.323)]
def tub(y,w,h,l):
    pts=[(0,y,h),(.33*w,y,h-.016),(.86*w,y,h-.079),(.973*w,y,h-.126),
         (w,y,.422*l+.578*h),(.933*w,y,l+.045),(.759*w,y,l),(0,y,l)]
    return bilat(pts)
loft('Paint',[tub(*f) for f in frames])
plate('Carbon',[(x,y,.134) for x,y in rect(0,-.164,1.18,3.887,.18,2)],.044)
# Front splitter with upswept copper tips and dorsal scuttle.
split=[(0,-2.398,.123),(.616,-2.381,.123),(.974,-2.298,.143),(1.067,-2.18,.152),
       (1.031,-1.977,.138),(.719,-1.847,.135),(.655,-1.611,.125),(0,-1.604,.125)]
plate('Carbon',bilat(split),.037)
hoodsections=[(-2.345,.264,.422),(-2.19,.377,.485),(-1.745,.479,.575),(-1.526,.502,.614),
              (-1.233,.523,.645),(-1.012,.544,.659)]
def hood(y,w,z):
    return bilat([(0,y,z),(.28*w,y,z-.006),(.45*w,y,z-.023),(.922*w,y,z-.054),
                  (w,y,z-.097),(w-.04,y,z-.125),(.44*w,y,z-.079),(0,y,z-.092)])
loft('Paint',[hood(*row) for row in hoodsections])
for mirror in (1,-1):
    strip('Titanium',split[:7],.007)
    strip('Accent',[(x,y-.003,z-.012) for x,y,z in split[1:5]],.007)
    strip('Grille',[(w*.452,y,z-.022) for y,w,z in hoodsections],.004,6)
    strip('Accent',[(w*.904,y,z-.051) for y,w,z in hoodsections],.005,5)
    # Inner shields keep debris from the front wheel wells off the glass.
    loft('Carbon',[[ (w,y,h),(.626,y,h+.084),(.669,y,h+.028),(.668,y,.17),(w,y,.153)]
        for y,w,h in [(-2.099,.369,.354),(-1.783,.436,.485),(-1.448,.453,.524),(-1.044,.479,.594)]])
    plate('Titanium',[(.44,-1.759,.503),(.571,-1.612,.577),(.586,-1.122,.688),(.472,-1.099,.594)],.032)
    # Triangulated inlets recessed behind the nose.
    fascia('Grille',-2.335,[(.016,.169),(.22,.161),(.272,.339),(.07,.379),(.016,.365)])
    for i in range(5):
        z=.187+.034*i
        strip('Alloy',[(.023,-2.341,z),(.217+.006*i,-2.341,z+.007)],.005,5)
    flank('Carbon',[(.262,-2.363,.119),(.333,-2.309,.36),(.57,-2.079,.458),
                    (.555,-1.748,.282),(.414,-1.935,.118)],.036)
    flank('Titanium',[(.339,-2.34,.126),(.458,-2.081,.282),(.513,-1.774,.192),(.503,-1.811,.115)],.014)
    # The bright spar bridges the open duct under the front lamps.
    plate('Paint',[(.216,-2.317,.397),(.335,-2.291,.412),(.789,-2.13,.482),
                   (.694,-1.893,.461),(.457,-1.894,.45)],.041)
    strip('Grille',[(.583,-2.216,.389),(.568,-2.076,.124)],.014,6)
    strip('Steel',[(.347,-2.206,.374),(.487,-2.275,.123)],.009,7)
mirror=1
# Pressurized wraparound canopy. Circumferential glass has continuous normals
# while the surrounding carbon cowl and roof fairing retain hard creases.
top=herm([(-1.582,.561),(-1.458,.604),(-1.218,.706),(-.86,.918),(-.405,1.178),
          (-.174,1.252),(.123,1.281),(.367,1.262),(.73,1.135),(1.134,.923),(1.465,.772)])
rail=herm([(-1.582,.203),(-1.419,.406),(-1.16,.542),(-.681,.623),(-.267,.64),
           (.307,.646),(.698,.603),(1.164,.489),(1.465,.243)])
def cap(a,t,raiseBy=0):
    y=t+sin(a)**2*(.47*ease((-t-.149)/1.407)-.402*ease((t-.3)/1.16))
    base=.576+.094*ease((t+1.24)/1.78)+.032*ease((t-.34)/.95)
    c=max(0,cos(a))
    return ((rail(t)+raiseBy)*sin(a),y,base+(top(t)-base+raiseBy)*c**.84)
patch('Glass',lin(-pi/2,pi/2,54),lin(-1.582,1.465,78),cap)
for mirror in (1,-1):
    strip('Carbon',[cap(1.527,t,.006) for t in lin(-1.504,1.338,45)],.033,8)
    strip('Accent',[cap(1.491,t,.01) for t in lin(-1.501,1.284,42)],.006)
    strip('Carbon',[cap(.93,t,.003) for t in lin(-1.459,.185,34)],.009)
    patch('Paint',lin(.88,1.564,10),lin(.27,1.427,30),
          lambda a,t:cap(a,t+(.302-.335*ease((a-.88)/.68))*ease((1.427-t)/.43),.017))
    strip('Titanium',[cap(a,.27+.302-.335*ease((a-.88)/.68),.023) for a in lin(.88,1.55,15)],.012)
    patch('Paint',lin(0,.881,19),lin(.537,1.465,21),lambda a,t:cap(a,t,.009))
    strip('Carbon',[cap(a,.537,.013) for a in lin(0,.881,15)],.015)
    for j in range(6):
        y=.703+j*.114
        patch('Carbon',lin(0,.782,12),[0,.9,1],lambda a,v:cap(a,y+.093*v,.023+.03*v))
        strip('Titanium',[cap(a,y+.092,.052) for a in lin(0,.782,13)],.004)
    # Flush rails and latch recesses accent the edge of the canopy.
    strip('Carbon',[cap(1.028,t,.009) for t in lin(.095,.317,5)],.016)
    strip('Steel',[cap(1.027,t,.024) for t in lin(.117,.272,4)],.004)
    # Angular lower strakes and deep intakes between the wheel pods.
    sill=[(.568,-1.043,.126),(.94,-.984,.146),(1.057,-.803,.147),(.957,-.394,.129),
          (.926,.246,.126),(1.101,.76,.152),(1.057,.96,.148),(.603,.94,.143)]
    plate('Carbon',sill,.052)
    strip('Accent',sill[1:7],.008)
    flank('Grille',[(.741,-.981,.143),(.78,-.81,.477),(.734,-.443,.636),(.724,.517,.679),
                    (.904,.944,.663),(.914,.921,.185),(.863,.226,.127)],.129)
    flank('Paint',[(.818,-.957,.204),(.966,-.848,.323),(.92,-.55,.49),(.753,.339,.627),
                   (.807,.525,.514),(.821,.121,.208)],.137)
    flank('Titanium',[(.8,-.812,.257),(.91,-.473,.48),(.825,.122,.402),(.826,.379,.317),
                    (.838,-.1,.282)],.08)
    plate('Paint',[(.581,-1.055,.623),(.767,-.886,.681),(.904,-.669,.584),
                   (.792,.29,.685),(.641,.645,.726),(.581,.237,.716)],.082)
    strip('Grille',[(.724,-.925,.695),(.741,-.397,.686),(.755,.145,.697),(.69,.6,.72)],.009)
    strip('Accent',[(.941,-.565,.512),(.828,.15,.6),(.801,.33,.622)],.005)
    flank('Carbon',[(.904,-.625,.175),(.953,-.535,.269),(.921,.132,.254),(.974,.644,.145)],.176)
    # Cooler aperture with five visible slats and a sharp flying buttress.
    flank('Grille',[(.934,.053,.277),(.899,.334,.568),(1.005,.664,.751),(1.066,.933,.315)],.142)
    for i in range(5):
        u=i/5
        strip('Alloy',[(.946+.025*u,.148+.308*u,.301+.282*u),(1.059,.796+.061*u,.341+.317*u)],.008,5)
    flank('Paint',[(.925,.07,.135),(.931,.162,.264),(1.038,.742,.369),
                  (1.085,.902,.291),(1.081,.926,.135)],.166)
    flank('Paint',[(.76,.167,.665),(.808,.546,.785),(.982,1.155,.887),(.949,.679,.63),
                   (.903,.446,.602)],.115)
    strip('Accent',[(.919,.403,.607),(.988,.662,.7),(1.057,.984,.807)],.008)
    # Small camera mirrors on swept stalks.
    solid('Carbon',[(.545,-.787,.67),(.66,-.72,.65),(.71,-.595,.663),
                  (.587,-.558,.664)],(0,0,.055))
    strip('Carbon',[(.612,-.7,.69),(.65,-.691,.748),(.776,-.614,.794),(.989,-.524,.865)],
                   [.037,.029,.022,.016],7)
    loft('Paint',[[(x,y,z) for x,z in [(c-w,h),(c+w,h),(c+w,h-d),(c-w,h-d)]]
        for y,c,w,h,d in [(-.66,1.019,.035,.899,.026),(-.579,1.032,.089,.924,.076),
                            (-.455,1.041,.092,.912,.061)]])
    fascia('Steel',-.45,[(.966,.862),(1.119,.862),(1.119,.899),(.957,.899)],-.012)
    strip('Amber',[(1.022,-.661,.89),(1.116,-.574,.892)],.004,5)
mirror=1

# Separate front and rear wheel pods, cut out to expose the full sidewall.
axles=[(-1.448,.368,.416), (1.414,.39,.438)]
for rear,(yc,radius,opening) in enumerate(axles):
    if rear:
        start,end=.589,2.206
        roof=herm([(start,.731),(.919,.815),(1.242,.914),(1.51,.941),(1.81,.915),(end,.834)])
        inner=herm([(start,.55),(.948,.56),(1.472,.521),(end,.494)])
        outer=herm([(start,.963),(.967,1.079),(1.455,1.109),(1.973,1.096),(end,1.044)])
    else:
        start,end=-2.242,-.687
        roof=herm([(start,.604),(-2.103,.682),(-1.891,.769),(-1.512,.884),(-1.274,.866),(-.979,.751),(end,.667)])
        inner=herm([(start,.525),(-1.685,.491),(-1.235,.511),(end,.58)])
        outer=herm([(start,.972),(-2.002,1.042),(-1.457,1.068),(-.998,1.044),(end,.957)])
    def crown(y):
        x=outer(y); w=inner(y); h=roof(y)
        return [(w,y,h-.123),(w+.078,y,h-.041),(x-.213,y,h),(x-.056,y,h-.031),(x,y,h-.084)]
    def skin(u,y,d=.0):
        left,y,z=crown(y)[1];right,y,z2=crown(y)[2]
        return (mix(left,right,u),y,mix(z,z2,u)+d)
    def edge(y,l):
        x=outer(y)
        return [(x-.002,y,l+.024),(x-.022,y,l),(inner(y)+.058,y,l+.011),(inner(y),y,l+.029)]
    arc=[(yc-opening*cos(u),radius+opening*sin(u)) for u in lin(0,pi,39)]
    lead=[(y,.154-.018*ease((y-start)/.185)) for y in lin(start,yc-opening-.055,10)]
    tail=[(y,.145+.028*ease((y-yc-opening)/.22)) for y in lin(yc+opening+.055,end,10)]
    states=lead+[(yc-opening-.017,.23)]+arc+[(yc+opening+.017,.23)]+tail
    for mirror in (1,-1):
        loft('Paint',[crown(y)+edge(y,z) for y,z in states])
        # Industrial exposed arch band and inset forked vents on the crest.
        strip('Carbon',[(outer(y)-.003,y,z+.009) for y,z in states[9:-9]],.013,6)
        strip('Titanium',[(outer(y)+.006,y,z+.022) for y,z in states[10:-10]],.007,5)
        strip('Grille',[(outer(y)-.212,y,roof(y)+.003) for y,z in states],.004,5)
        startslot=yc-.102 if rear else yc-.217
        patch('Grille',lin(.007,.935,7),lin(startslot,startslot+.367,16),
              lambda u,y:skin(u,y+.041*u,.004))
        for i in range(7):
            y=startslot+.011+.051*i
            patch('Titanium' if i==0 else 'Carbon',lin(.008,.95,5),[0,.85,1],
                lambda u,v:skin(u,y+.041*u+.036*v,.009+.016*v))
            strip('Alloy',[skin(u,y+.041*u+.036,.025) for u in (.034,.493,.939)],.0025,4)
        # Angular side reinforcement and visible cap screws.
        for y,z in arc[3::7]:
            egg('Steel',(outer(y)+.001,y,z+.047),(.003,.007,.007),7,4)
        if not rear:
            # Bright inset headlight blade with five amber position lamps.
            fascia('Grille',-2.252,[(.551,.473),(.586,.521),(.743,.574),(.917,.563),(.959,.519),
                                     (.941,.447),(.775,.454),(.611,.428)],.027)
            strip('Titanium',[(.548,-2.258,.47),(.586,-2.258,.526),(.743,-2.258,.58),(.923,-2.258,.57)],.008,6)
            strip('LED',[(.562,-2.263,.481),(.612,-2.263,.513),(.746,-2.263,.545),
                         (.876,-2.263,.542),(.943,-2.263,.519)],[.005,.011,.014,.013,.005],9)
            for i in range(5):
                x=.682+.05*i
                strip('Amber',[(x,-2.263,.468),(x+.021,-2.263,.497)],.006,6)
            strip('Amber',[(.97,-2.232,.495),(1.021,-2.096,.567)],.006)
            fascia('Grille',-2.249,[(.558,.188),(.608,.392),(.945,.41),(.947,.247),(.891,.173)],.024)
            for i in range(8):
                x=.605+i*.041
                strip('Titanium',[(x,-2.257,.195),(x+.021,-2.261,.39)],.007,5)
            # Bi-plane deflectors flanking the duct.
            for j in range(2):
                plate('Carbon',[(x,y,z+j*.082) for x,y,z in [
                  (.564,-2.308,.164),(.932,-2.312,.166),(1.082,-2.123,.239),
                  (1.088,-1.946,.278),(.964,-2.011,.236),(.761,-2.186,.199)]],.015)
            strip('Accent',[(.581,-2.315,.243),(.936,-2.315,.246),(1.086,-2.122,.318)],.005)
            flank('Titanium',[(1.034,-1.99,.324),(1.039,-1.998,.559),(1.011,-2.126,.574),
                              (1.008,-2.184,.373)],.05)
            # A split metallic flash tapers past the lamp into the raised fender.
            patch('Accent',[0,1],lin(-2.226,-1.732,13),
                  lambda u,y:skin(.428+(.22-.195*ease((y+2.226)/.492))*u,y,.005))
        else:
            # Projecting tail housings with a segmented blade per side.
            fascia('Carbon',2.227,[(.489,.704),(.568,.796),(.831,.848),(1.04,.778),
                                   (1.046,.604),(.801,.622),(.574,.577)],-.047)
            strip('Titanium',[(.516,2.232,.707),(.583,2.232,.786),(.831,2.232,.845),(1.02,2.232,.774)],.007)
            strip('Stop',[(.555,2.232,.68),(.822,2.232,.751),(1.024,2.232,.725)],.026,8)
            strip('Tail',[(.533,2.258,.668),(.815,2.258,.752),(1.024,2.258,.735)],[.006,.014,.013],8)
            strip('Tail',[(.683,2.251,.636),(.83,2.251,.681),(1.003,2.251,.665)],.0065,7)
            for j in range(9):
                x=.676+.036*j
                z=.652+.051*ease((x-.683)/.165)
                strip('Stop',[(x,2.239,z),(x+.013,2.24,z+.03)],.007,6)
            strip('Tail',[(1.04,2.213,.74),(1.068,2.081,.764)],.005,6)
            fascia('Grille',2.21,[(.535,.291),(.564,.553),(.88,.587),(1.023,.541),
                                    (.987,.347),(.778,.256)],-.013)
            for j in range(6):
                z=.313+j*.041
                strip('Alloy',[(.589,2.222,z),(.787,2.222,z+.021),(.956,2.222,z+.039)],.006,5)
            # Swept canted stabilisers and copper inset on the trailing edge.
            def blade(y,z):return (.867+.335*(z-.878)+.074*(y-1.69),y,z)
            contour=[(1.194,.912),(1.54,.983),(1.981,1.257),(2.241,1.283),
                     (2.117,1.082),(2.042,.872),(1.885,.852),(1.488,.876)]
            flank('Paint',[blade(y,z) for y,z in contour],.042)
            strip('Titanium',[blade(y,z) for y,z in contour[:4]],.008)
            strip('Accent',[blade(y,z) for y,z in contour[3:6]],.014)
            flank('Carbon',[(x+.008,y,z) for x,y,z in [
                blade(1.624,.995),blade(1.998,1.219),blade(2.155,1.231),blade(2.083,1.104)]],.014)
            for i in range(3):
                y=1.867+.067*i
                strip('Accent',[(x+.011,t,z) for x,t,z in
                    [blade(y,1.071+.014*i),blade(y+.072,1.144+.024*i)]],.009,6)
            strip('Carbon',[blade(y,roof(y)+.013) for y in lin(1.229,2.087,21)],.027,7)
            flank('Carbon',[(1.093,1.913,.678),(1.111,2.043,.37),(1.117,2.225,.209),
                            (1.092,2.249,.689),(1.081,2.043,.737)],.059)
            strip('Accent',[(1.099,2.239,.678),(1.12,2.224,.23)],.008)
mirror=1

# The rear assembly floats across two separate nozzle tunnels. A small upper
# element stiffens the deck without obstructing the stabilisers.
loft('Titanium',[bilat([(0,y,h),(.395,y,h-.014),(.61,y,h-.044),(.641,y,h-.144),
                        (.435,y,h-.18),(0,y,h-.154)])
                 for y,h in [(1.175,.807),(1.546,.834),(2.035,.846),(2.234,.802)]])
fascia('Grille',2.241,bilat([(0,.721),(.424,.731),(.569,.614),(.556,.366),(.369,.251),(0,.261)]),-.044)
strip('Stop',[(-.102,2.251,.759),(0,2.251,.763),(.102,2.251,.759)],.012,7)
strip('Tail',[(-.107,2.263,.759),(0,2.263,.763),(.107,2.263,.759)],.004,6)
for mirror in (1,-1):
    strip('Carbon',[(.079,1.338,.846),(.226,1.65,.853),(.39,1.922,.854),(.427,2.176,.81)],.022,7)
    for i in range(8):
        y=1.476+.071*i
        plate('Carbon',[(.051,y,.841),(.414,y+.051,.841),(.417,y+.094,.875),(.053,y+.045,.875)],.018)
    # Ceramic-coated hexagonal exhaust nozzles, scalloped inner and outer lips.
    def pipe(a,profile):
        r,y=profile
        return (.204+r*cos(a),y,.512+.891*r*sin(a))
    for m,stations in [('Carbon',[(.164,2.209),(.164,2.274),(.154,2.291)]),
                       ('Accent',[(.154,2.291),(.147,2.314),(.142,2.314)]),
                       ('Steel',[(.142,2.314),(.137,2.324),(.129,2.327),(.122,2.321)]),
                       ('Titanium',[(.122,2.321),(.11,2.284),(.105,2.28)]),
                       ('Grille',[(.105,2.28),(.1,2.243),(.001,2.242)])]:
        patch(m,lin(0,2*pi,6)[:-1],stations,pipe,True,False,True)
    for i in range(12):
        a=pi*(i+.5)/6
        strip('Alloy',[pipe(a,(.11,2.302)),pipe(a+.12,(.086,2.248))],.0035,4)
    for j in range(4):
        x=.372+.045*j
        strip('Titanium',[(x,2.254,.421),(x-.025,2.254,.635)],.008,5)
    # Low stepped diffuser wrapping around the exposed lower tire shoulders.
    plate('Carbon',[(0,1.673,.122),(.655,1.739,.121),(.986,2.222,.192),
          (1.044,2.33,.217),(.62,2.323,.288),(.501,2.37,.351),(0,2.374,.358)],.035)
    for i,x in enumerate([.052,.19,.361,.517,.656,.859,1.019]):
        h=[.357,.355,.344,.316,.278,.236,.205][i]
        y=2.393-.108*ease(i/6)
        flank('Carbon',[(x,1.51,.079),(x,y-.053,.073),(x,y,.127),(x,y,h+.052),
                       (x,2.145,h+.012),(x,1.824,.131)],.019)
        strip('Titanium' if i%3 else 'Accent',[(x-.009,y-.033,.097),(x-.009,y+.001,.134),(x-.009,y,h+.029)],.005)
    panel=[(.023,2.384,.269),(.049,2.384,.248),(.048,2.384,.173),(.023,2.384,.153)]
    strip('Stop',panel,.009)
    strip('Tail',[(.009,2.382,.17),(.009,2.382,.254)],.007)
    # Short trailing flap between the canted fins.
    flank('Carbon',[(.582,1.91,.797),(.654,2.107,.95),(.609,2.204,.962),(.563,2.18,.739)],.045)
    plate('Carbon',[(0,2.021,.901),(.743,2.056,.934),(.884,2.214,.979),(.745,2.309,.976),(0,2.326,.934)],.032)
    strip('Accent',[(.001,2.327,.923),(.744,2.31,.966),(.884,2.216,.975)],.0055)
mirror=1

# Forged, hollow-section aero wheels with three grooves cut into each tread.
for mirror in (1,-1):
    for rear,(Y,R,_) in enumerate(axles):
        part='Wheel'+('R' if rear else 'F')+('L' if mirror==1 else 'R')
        half=.191 if rear else .159
        X=(1.105 if rear else 1.061)-half
        origins[part]=V((X*mirror,Y,R))
        def hub(a,pr):
            x,r=pr
            return (X+x,Y+r*cos(a),R+r*sin(a))
        def profile(m,points,n=52,smooth=True):
            patch(m,lin(0,2*pi,n)[:-1],points,hub,False,smooth,True)
        def ring(m,x,r,d=.002):
            strip(m,[hub(a,(x,r)) for a in lin(0,2*pi,52)],d,5,True)
        tread=[(-half+.012,.268),(-half,.299),(-half,R-.035),(-half+.011,R-.009),(-half+.023,R-.001),(-half+.041,R)]
        for x in (-.069,0,.069):
            tread.extend([(x-.006,R),(x-.003,R-.008),(x+.002,R-.008),(x+.006,R)])
        tread.extend([(half-.039,R),(half-.018,R-.003),(half-.006,R-.012),
                     (half,R-.029),(half+.003,.303),(half,.275),(half-.006,.266)])
        profile('Rubber',tread,60)
        ring('Rubber',half+.003,.298)
        ring('Rubber',half+.001,R-.041,.0018)
        h=half-.008
        profile('Alloy',[(-half+.02,.274),(h-.012,.275),(h,.275),(h+.004,.269),(h+.003,.256),(h-.01,.253),(-half+.016,.248)])
        ring('Steel',h+.004,.264)
        profile('Steel',[(h-.092,.105),(h-.092,.219),(h-.065,.217),(h-.063,.207),(h-.063,.106)],40)
        profile('Alloy',[(h-.087,.119),(h-.053,.121),(h-.027,.09),(h-.009,.077),(h-.005,.051)],36)
        profile('Accent',[(h-.024,.047),(h+.001,.049),(h+.006,.042),(h+.004,.028),(h+.001,.003)],8,False)
        profile('Alloy',[(h+.004,.026),(h+.008,.026),(h+.008,.001)],12,False)
        for i in range(9):
            a=2*pi*i/9+.149
            outer=[(.068,-.289),(.151,-.135),(.245,.013),(.26,.018),(.267,.401),(.237,.453),(.169,.329),(.069,.15)]
            spoke=[hub(a+offset,(h-.033+.169*(r-.06),r)) for r,offset in outer]
            solid('Alloy',spoke,(-.021,0,0))
            strip('Steel',spoke[1:5],.003,5)
            foil=[hub(a+offset,(h-.028+.172*(r-.06),r)) for r,offset in [(.115,.05),(.241,.14),(.245,.373),(.209,.33)]]
            solid('Accent' if i%3==0 else 'Alloy',foil,(-.009,0,0))
            egg('Steel',hub(a,(h-.012,.066)),(.007,.01,.01),8,4)
            for j in range(3):
                b=a+.2*j
                strip('Alloy',[hub(b,(h-.061,.137)),hub(b+.07,(h-.061,.203))],.0024,4)
        part='Body'
        cal=[hub((pi if rear else 0)+a,(h-.038,r)) for a,r in [(-.456,.178),(-.364,.223),
               (-.279,.238),(.249,.238),(.404,.214),(.397,.184),(.313,.172),(-.28,.17)]]
        solid('Brake',cal,(-.083,0,0))
mirror=1

collection=scene.collection
def point(x,y,z):
    return V((-x,-y,z))
path=EXPORT/'car5.glb'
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
bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',use_selection=True,export_yup=True,
                          export_cameras=False,export_lights=False,export_animations=False,
                          export_texcoords=False,export_normals=True,export_tangents=False)
with path.open('rb') as f:
    magic,version,size,n,kind=struct.unpack('<4sIII4s',f.read(20))
    assert magic==b'glTF' and version==2 and size==path.stat().st_size and kind==b'JSON'
    doc=json.loads(f.read(n))
nodes={n['name']:n for n in doc['nodes']}
assert set(nodes)=={'Body','WheelFL','WheelFR','WheelRL','WheelRR'}
assert {'Car_Accent','Car_Glass','Car_Paint','Car_Stop','Car_Tail','Car_LED'} <= {m['name'] for m in doc['materials']}
assert nodes['WheelFL']['translation'][2]<0 and nodes['WheelFL']['translation'][0]<0
assert nodes['WheelRR']['translation'][2]>0 and nodes['WheelRR']['translation'][0]>0
assert not doc.get('images') and not doc.get('extensionsRequired')
primitives=[p for m in doc['meshes'] for p in m['primitives']]
triangles=sum(doc['accessors'][p['indices']]['count']//3 for p in primitives)
print(f'NOCTIS X: {len(primitives)} primitives, {triangles:,} triangles, {size/1e6:.2f} MB')
if 'preview' in sys.argv:
    scene.render.engine='CYCLES'
    scene.cycles.samples=4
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

    import tempfile
    for label,pos,focus,lens in [('Rear',(-4.77,-6.71,2.96),(.0,-.26,.552),55),
                                ('Front',(-4.72,6.15,2.41),(.0,.25,.57),53),
                                ('Chase',(0,-6.51,2.29),(0,-.88,.545),48),
                                ('Side',(-8.77,.19,1.71),(0,0,.57),56)]:
        cam.location=pos
        cam.data.lens=lens
        aim(cam,focus)
        scene.render.filepath=str(Path(tempfile.gettempdir())/('noctis-'+label+'.jpg'))
        bpy.ops.render.render(write_still=True)
