"""Westlake Yungu south gate. Run after landmarks.py with Blender 4.5 in background.
-- --check  also renders the architectural check from the main axis.
-- --review renders the check without modifying the exchange files.
"""
import bpy, sys, json, math, importlib.util
from pathlib import Path
from mathutils import Vector as V, Matrix
from math import pi,cos,sin,sqrt
here=Path(__file__).resolve().parent
root=here.parents[1]
art=root/'Assets'/'Resources'/'Art'
args=sys.argv[:]
# Reuse the primitive, mesh and UV helpers without exporting the other FBX models.
sys.argv=['blender','--','Library']
spec=importlib.util.spec_from_file_location("landmarks",here/'landmarks.py')
L=importlib.util.module_from_spec(spec)
spec.loader.exec_module(L)
sys.argv=args
box,beam,prism,pole,rows,pairs,geo,oval=L.box,L.beam,L.prism,L.pole,L.rows,L.pairs,L.geo,L.oval
r,pick=L.r,L.pick
L.rng.seed(199711)
X,Y,Z=L.X,L.Y,L.Z
steel,steelBlue,glass,slate,grass,iron=L.marble,L.azure,L.glass,L.slate,L.green,L.charcoal
signs=(-1,1)
extra=[]
def material(id,col,rough=.68,metal=0,lit=0):
    m=L.mat('Campus'+id,col,rough,metal,lit)
    extra.append(dict(id=m.name,color=col,rough=rough,metal=metal,lit=lit))
    return m
stone=material('Granite','e3e3dd',.47)
cool=material('Limestone','d9dcdb',.43)
pearl=material('Gneiss','eeedea',.41)
paving=material('Paving','c6c5c1',.67)
gold=material('Copper','d4853e',.31,.44,.11)
goldEdge=material('Bronze','8e4723',.45,.56)
lawn=material('Lawn','57813c')
border=material('Lime','a6b83a')
lime=material('Sprig','c6ce4c')
rose=material('Rose','ad4183')
petal=material('Petal','f7a3c7')
pink=material('Azalea','de619c')
blue=material('Glazing','628499',.16,.5)
pine=material('DeepLeaf','264c2f')
water=material('Water','4f8289',.1,.58)
def patch(m,a,b,c,d):
    geo(m,[a,b,c,d],[(0,1,2,3)])
def tube(m,a,b,size):
    pole(m,a,b,size,size,6)

def entrance():
    # Splayed 22-panel stone portal. Outer 46.8 x 12.62, 35.3 m between piers.
    y0,y1,y2=-31.6,-25.0,-19.25
    x0,x1=22.93,17.65
    z0,z1=12.09,9.37
    for s in signs:
        # Full-depth tapered side return. A narrow recess marks the inspection booth.
        poly=[(s*23.4,y0,0),(s*x0,y0,0),(s*x1,y1,0),(s*x1,y2,0),(s*23.4,y2,0)]
        prism(stone,poly,Z*12.61)
        box(steel,s*17.615,-22.28,1.65,.125,4.62,1.11)
        box(L.smoke,s*17.53,-22.28,1.65,.057,4.39,1.01)
        box(steel,s*17.48,-22.28,1.07,.52,4.77,.094)
        for y in [-23.8,-22.28,-20.76]:box(steel,s*17.473,y,1.61,.05,.075,1.11)
        def side(t,z):return V((s*(x0+(x1-x0)*t-.003),y0+(y1-y0)*t-.006,z))
        for t in rows(0,1,5):
            beam(steel,side(t,0),side(t,z0+(z1-z0)*t),.026)
        for z in [2.18,4.47,6.76,9.05,11.22]:
            end=min(1,(z0-z)/(z0-z1))
            beam(steel,side(0,z),side(end,z),.022)
            box(steel,s*23.17,y0-.01,z,.46,.022,.022)
            box(steel,s*23.406,(y0+y2)/2,z,.022,y2-y0,.022)
            if z<z1:box(steel,17.647*s,(y1+y2)/2,z,.021,y2-y1,.021)
        for y in rows(y0+.07,y2-.08,6):
            box(steel,s*23.409,y,6.3,.017,.023,12.6)
        # Service gates, screens and readers.
        for k in range(4):
            x=(13.13+1.26*k)*s
            box(steel,x,-23.7,.59,.31,1.67,1.18)
            box(iron,x,-24.25,1.22,.319,.48,.068)
            box(blue,x,-24.57,.97,.22,.02,.24)
        box(steel,s*16.791,-25.49,1.61,.125,.125,3.22)
        box(iron,s*16.791,-25.61,3.21,.37,.48,.27)
        box(blue,s*16.791,-25.86,3.21,.28,.039,.196)
        for a in rows(23.52,83.5,160):
            box(steel,s*a,-25.4,1.39,.044,.081,2.54)
        for h in (.44,2.42):
            box(iron,s*53.48,-25.39,h,60.,.073,.074)
    # Solid tapered lintel, including the changing width of its underside.
    def face(t,u):
        return V((u*(x0+(x1-x0)*t),y0+(y1-y0)*t,z0+(z1-z0)*t))
    corners=[face(0,-1),face(0,1),face(1,1),face(1,-1)]
    top=[V((a.x,a.y,12.61)) for a in corners]
    geo(stone,corners+top,[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)])
    box(cool,0,(y1+y2)*.5,(z1+12.61)*.5,x1*2,y2-y1,12.61-z1)
    # Thin weathered seams run continuously around the folded reveals.
    for t in rows(0,1,6):
        beam(steel,face(t,-1)-Z*.012,face(t,1)-Z*.012,.026)
    for u in rows(-1,1,22):
        beam(steel,face(0,u)-Z*.012,face(1,u)-Z*.012,.024)
        box(steel,x0*u,y0-.007,12.355,.023,.021,.51)
        box(steel,x1*u,-22.12,z1-.004,.021,y2-y1,.017)
    for yy in (-23.14,-21.24):box(steel,0,yy,z1-.004,x1*2,.024,.018)
    for x in rows(-12.15,12.15,116):
        box(steel,x,-23.84,.81,.054,.105,1.49)
    for h in (.24,1.54): box(steel,0,-23.84,h,24.46,.12,.076)
    for s in signs:
        box(steel,12.25*s,-23.84,.848,.27,.34,1.65)

def lettering():
    # Brush paths use variable-width shoulders and pointed stroke endings.
    # This is custom vector geometry, no raster logo or typeface is embedded.
    def stroke(cx,arr,weight=1):
        for k,(a,b) in enumerate(pairs(arr)):
            x,z,d=a;u,v,e=b
            slope=V((v-z,0,u-x)).normalized()
            size=.0182
            A=V((cx+(x-50)*size,-44.704,1.48+(50-z)*size))
            B=V((cx+(u-50)*size,-44.704,1.48+(50-v)*size))
            m=slope*(d*size*.49*weight)
            n=slope*(e*size*.49*weight)
            # The bevel is narrow so that the copper face reads from a moving car.
            prism(goldEdge,[A-m,A+m,B+n,B-n],V((0,-.047,0)))
            prism(gold,[A-m*.92-Y*.044,A+m*.92-Y*.044,B+n*.92-Y*.044,B-n*.92-Y*.044],-Y*(.033+k*.0007))
            if k>0:
                # Recess the circular joins behind the brush stroke to avoid coplanar faces.
                pole(gold,A-Y*.048,A-Y*.073,d*size*.444*weight,n=12)
    def write(x,lines,weight=1):
        for a in lines:stroke(x,a,weight)
    write(-4.5,[
        [(9,28,3),(21,30,8),(53,22,8),(79,18,12),(91,20,3)],
        [(10,52,4),(17,54,11),(26,77,8),(31,81,3)],
        [(21,54,4),(65,41,8),(84,42,12),(77,55,10),(66,77,6)],
        [(31,30,5),(39,37,9),(42,54,8),(34,69,2)],
        [(57,28,5),(58,43,7),(54,55,9),(61,60,7),(72,55,2)],
        [(29,78,8),(48,72,10),(66,72,7),(72,75,2)]],1.15)
    write(-1.5,[
        [(12,12,3),(25,17,10),(28,21,3)],[(5,37,4),(14,43,11),(16,48,2)],
        [(6,74,2),(14,69,9),(23,48,6),(31,38,2)],[(30,37,3),(45,30,8),(59,27,1)],
        [(38,13,4),(44,20,9),(40,51,5)],[(30,56,3),(36,72,8),(37,77,2)],
        [(34,56,5),(51,48,7),(49,64,7),(39,69,6)],[(59,23,3),(80,11,9),(88,16,8),(85,70,8),(83,89,9),(72,80,1)],
        [(62,23,4),(65,40,7),(59,70,5),(49,83,1)],[(65,42,4),(78,35,9)],[(62,59,4),(76,51,8)]],.96)
    write(1.5,[
        [(4,54,2),(16,56,8),(47,48,10),(70,40,9),(87,42,11),(91,45,1)],
        [(46,12,2),(53,18,11),(49,48,8),(41,67,9),(24,79,6),(12,85,1)],
        [(51,52,2),(67,59,7),(82,71,12),(92,83,5),(79,80,2)]],1.12)
    write(4.5,[
        [(38,11,3),(24,20,8),(27,46,5)],[(25,30,6),(34,27,5)],[(27,41,5),(35,36,7)],
        [(65,16,3),(78,11,8),(77,25,7),(71,45,5)],[(66,26,5),(76,23,6)],[(64,39,5),(72,33,7)],
        [(39,12,3),(55,25,6)],[(57,9,5),(41,27,3)],[(42,27,3),(58,43,6)],[(56,24,4),(39,43,4)],
        [(14,43,3),(7,59,8),(8,64,1)],[(17,51,5),(59,43,6),(86,42,8),(93,47,5),(84,57,2)],
        [(33,60,5),(57,53,7),(64,55,5),(50,66,4),(56,75,6),(54,90,8),(47,96,7),(37,87,1)],
        [(19,78,2),(46,70,6),(76,65,8),(88,68,2)]],.97)

def garden():
    box(paving,0,0,-.162,168,108,.54)
    # Paving grid, drainage and three bands of flowering plants.
    for x in rows(-83.64,83.64,102):box(steel,x,-43.1,.109,.013,21.76,.012)
    for y in rows(-53.9,-32.21,14):box(steel,0,y,.11,167.96,.011,.012)
    for s in signs:
        box(slate,s*26.9,-42,.119,.21,22.14,.016)
        for y in rows(-52.8,-31.15,68):
            box(steel,s*26.9,y,.123,.18,.12,.017)
        for x in rows(24.7,78.7,10):
            pole(steel,(s*x,-49.6,.09),(s*x,-49.6,.136),.134)
            pole(L.lamp,(s*x,-49.6,.134),(s*x,-49.6,.14),.084)
    def capsule(material,R,end,z,depth):
        poly=[]
        for t in range(48):
            u=(t+.5)*pi/24
            poly.append((R*cos(u)+(end if cos(u)>0 else -end), -43.18+R*sin(u),z))
        prism(material,poly,Z*depth)
    capsule(pearl,7.61,12.4,.101,.107)
    capsule(lawn,7.3,12.4,.18,.123)
    capsule(border,5.52,10.42,.294,.121)
    capsule(grass,3.85,9.38,.403,.134)
    def bud(m,x,y,z,s):
        geo(m,[(x+s,y,z),(x,y+s,z),(x-s,y,z),(x,y-s,z),(x+.22*s,y,z+s*.86),(x,y,z-.79*s)],
            [(0,1,4),(1,2,4),(2,3,4),(3,0,4),(1,0,5),(2,1,5),(3,2,5),(0,3,5)])
    for i in range(1720):
        x,y=r(-15.98,15.98),r(-5.52,5.52)
        if y*y+max(0,abs(x)-10.42)**2<5.52**2:
            bud(pick([lime,border,L.olive]),x,y-43.18,r(.398,.445),r(.057,.177))
    for i in range(1840):
        x,y=r(-13.22,13.22),r(-3.77,3.77)
        if abs(x)<8.32 and abs(y)<1.29:continue
        if y*y+max(0,abs(x)-9.38)**2<3.71**2:
            z=r(.545,.683)
            bud(pick([grass,rose,pine]),x,y-43.18,z-.035,r(.12,.22))
            bud(pick([petal,pink,pink,rose,petal]),x,y-43.18,z+.094,r(.059,.151))
    box(slate,0,-43.91,.663,15.67,1.29,.446)
    # Trapezoidal monument with a shallow overhang.
    prism(stone,[(-8.17,-44.69,.64),(8.17,-44.69,.64),(8.03,-44.69,2.414),(-8.03,-44.69,2.414)],Y*1.52)
    lettering()

def laboratories():
    # Blank stone gables on both sides of a glazed double-height bridge.
    for s in signs:
        for x,w,y0,H in [(8.29,6.05,14.9,10.99),(13.54,4.05,15.99,10.68),
                         (39.88,5.32,22.1,10.93),(44.78,3.91,23.72,10.8)]:
            d=41-y0
            y=41-d*.5
            box(blue,x*s,y,H*.482,w,d,H*.964)
            box(stone,x*s,y0+.146,H*.5,w+.18,.61,H)
            box(cool,x*s,y,H-.12,w+.23,d,.42)
            for h in (3.24,5.7,8.12):
                box(pearl,x*s,y,h,w+.39,d-.41,.28)
            for a in rows(x-w*.5,x+w*.5,4):
                box(paving,a*s,y0-.169,H*.5,.014,.014,H)
            for b in rows(.41,H-.38,8):
                box(paving,x*s,y0-.168,b,w+.12,.017,.015)
            for k in rows(y0+.62,40.4,16):
                box(stone,(x+s*.5*w)*s,k,H*.495,.31,.15,H*.99,.31)
            for m in rows(-w*.4,w*.4,9):
                box(steel,(x+m)*s,y,H+.143,.074,d*.92,.12)
        # Recessed vertical slot between paired end walls.
        box(L.smoke,11.415*s,20.75,5.28,.327,9.45,10.5)
        # Long side bars and zig-zag concrete fins.
        for x,y,w,d in [(28.03,34.6,17.76,14.84),(65.11,38.51,34.11,11.32)]:
            box(glass,x*s,y,5.12,w,d,10.24)
            for z in (3.2,5.64,8.1,10.34):
                box(cool,x*s,y,z,w+.63,d+.61,.281)
            for a in rows(x-w*.5,x+w*.5,round(w/.93)):
                box(stone,s*a,y-d*.5-.073,5.24,.112,.48,10.48,.57*s)
            box(paving,x*s,y,10.95,w*.94,d*.92,.95)
    box(blue,0,17.48,4.53,10.55,1.52,9.06)
    for z in (2.26,4.5,6.92,9.18):
        box(pearl,0,16.83,z,10.66,1.04,.314)
    for u in rows(-5.31,5.31,18):
        box(steel,u,16.656,4.55,.063,.085,9.101)
    for x in signs:
        beam(pearl,(0,16.378,8.84),(5.22*x,16.378,1.27),.181)
        box(L.smoke,3.53*x,16.52,1.04,2.47,.14,1.9)
    # Slender sculptural marker visible beyond the academic loop.
    prism(cool,[(-4.914,50.4,.1),(-3.29,50.4,.1),(-3.42,50.4,16.67),(-4.01,50.4,19.29),(-4.81,50.4,15.58)],Y*1.76)
    prism(pearl,[(-4.38,50.2,1.6),(-3.97,50.2,1.6),(-3.98,50.2,19.32)],Y*.172)
    for a,mat in [(-1.37,blue),(0,L.crimson),(1.37,L.gilt)]:
        h=7.73 if a else 8.33
        pole(steel,(a,7.42,.31),(a,7.42,h),.063,.041)
        for i in range(8):
            def wave(k,c):
                return V((a-.138*k,7.42+.116*sin(k*.99),h-.171-.52*c-.039*k-.069*sin(k*.86+.41*c)))
            points=[wave(i,0),wave(i+1,0),wave(i+1,1),wave(i,1)]
            geo(mat,points,[(0,1,2),(0,2,3),(2,1,0),(3,2,0)])
    box(cool,0,7.47,.31,6.14,2.61,.45)

def academic_loop():
    # Curved, inclined glass with a continuous white shade at each floor.
    def p(t,u,z):
        return V(((69+u)*sin(t),2+(37+u)*cos(t),z))
    for a,b in pairs(rows(-1.49,1.49,102)):
        for floor,(z0,z1) in enumerate([(0,3.24),(3.24,5.81),(5.81,8.38),(8.38,10.89)]):
            u=0 if floor==0 else .726
            v=0 if floor==0 else -.538
            patch(pick([glass,blue,blue]),p(a,u,z0),p(b,u,z0),p(b,v,z1),p(a,v,z1))
            beam(steel,p(a,u-.052,z0),p(a,v-.052,z1),.065)
            lo=z1-.33
            hi=z1+.135
            poly=[p(a,-1.09,lo),p(a,3.24,lo),p(b,3.24,lo),p(b,-1.09,lo)]
            prism(pearl if floor%2==0 else stone,poly,Z*(hi-lo))
            patch(glass,p(b,2.96,z0),p(a,2.96,z0),p(a,2.96,z1),p(b,2.96,z1))
        beam(paving,p(a,.51,10.81),p(a,3.02,10.81),.092)
        if round(a*100)%3==0:beam(cool,p(a,.06,.07),p(a,.06,3.24),.35)
    # Water strips and slender footbridges leading into the research buildings.
    for s in signs:
        for a,b in pairs(rows(.19,1.23,32)):
            def pt(t,rad):return p(t*s,rad,.151)
            prism(water,[pt(a,-8.22),pt(a,-2.24),pt(b,-2.24),pt(b,-8.22)],Z*.043)
            for rad in (-8.27,-2.17):
                beam(cool,pt(a,rad),pt(b,rad),.24,.21)
        for a in [.37,1.05]:
            bridge=(pt(a,-2.24)-pt(a,-8.22)).normalized()
            beam(stone,pt(a,-1.53)+Z*.221,pt(a,-9.02)+Z*.221,3.25,.316)
            for sign in signs:
                off=Z.cross(bridge)*sign*1.49
                beam(steel,pt(a,-1.53)+off+Z*1.297,pt(a,-9.02)+off+Z*1.297,.059)
                for j in rows(-9.02,-1.53,11):
                    beam(steel,pt(a,j)+off+Z*.31,pt(a,j)+off+Z*1.297,.057)

def auditorium():
    # Rotation of each fin is fixed relative to the local radius.
    x,y=55.,-6.09
    for mat,z0,z1,radius in [(stone,.12,.42,16.22),(L.smoke,.39,9.,13.13),(cool,8.78,9.46,15.89),
                             (pearl,9.43,9.62,15.52),(stone,9.58,11.57,7.47),(paving,11.51,11.72,7.59)]:
        pole(mat,(x,y,z0),(x,y,z1),radius,n=60)
    for i in range(60):
        t=i*pi/30
        u=V((cos(t),sin(t),0))
        tang=Z.cross(u)
        base=V((x,y,.36))+u*14.41
        v=u*.965+tang*.26
        side=Z.cross(v)
        section=[base+v*1.344,base+side*.38-v*.686,base+side*.272-v*.982,base-v*1.049,base-side*.29-v*.94,base-side*.371-v*.68]
        prism(pearl,section,Z*8.517)
        beam(steel,V((x,y,.17))+u*13.16,V((x,y,8.85))+u*13.16,.074)
        # Mullion, double entrance, and stepped lawn forecourt.
        a=V((x,y,3.87))+u*13.18
        b=V((x,y,3.87))+V((cos(t+pi/30),sin(t+pi/30),0))*13.18
        beam(steel,a,b,.077)
    for j in range(3):
        box(cool,x,-22.33+j*.68,.175+.082*j,12.51-j*.5,1.12,.13)
    # Rectilinear academic exchange centre, with orange sun screens.
    box(glass,-54.,-3.58,5.24,38.32,23.2,10.32)
    for h in (2.86,5.34,7.82,10.39):
        box(pearl,-54,-3.58,h,39,23.96,.42)
    for x in rows(-72.97,-35.03,46):
        box(steel,x,-15.221,5.25,.08,.17,10.33)
        if x< -54:
            box(L.terracotta,x,-15.64,6.61,.11,.413,7.29,.61)
    for s in signs:
        xx=-54+s*18.36
        box(stone,xx,-3.58,5.34,1.29,24.41,10.68)
        beam(pearl,(xx,-15.7,10.21),(-54,-15.7,.48),.514,.689)
    for k in range(4):
        pole(steel,(-54,-1,10.61+.44*k),(-54,-1,10.83+.44*k),10.27-k*.96,n=40)
        pole(L.smoke,(-54,-1,10.81+.44*k),(-54,-1,11.05+.44*k),9.82-k*.96,n=40)

def landscaping():
    trees=[]
    for s in signs:
        box(lawn,s*56.48,-36.4,.14,54.94,28.71,.064)
        box(lawn,s*43.7,2.29,.135,57.9,35.18,.04)
        box(lawn,s*15.9,-8.27,.146,10.52,22.12,.043)
        for xx in rows(26.92,79.47,8):
            trees.append((xx*s,r(-24.13,-20.82),r(.67,.98)))
        for j in range(5):
            trees.append(((15.54+r(0,1.17))*s,-16.52+j*6.49,r(.58,.85)))
        for j in range(4):
            trees.append(((31.83+r(0,1.83))*s,-17.89+j*6.79,r(.84,1.02)))
        for xx in rows(25.01,82.21,31):
            oval(pick([pine,grass]),(xx*s,-26.4,.46),(1.32,1.09,r(.53,.97)),6)
        for xx in rows(29.39,82.11,13):
            box(stone,xx*s,-43.86,.28,3.381,1.62,.411)
            oval(pick([pine,grass]),(xx*s,-43.86,.581),(1.66,.74,r(.49,.84)),7)
        for y in (-15.4,-9.32,-3.24,2.84,8.92):
            pole(steel,(s*10.48,y,.16),(s*10.48,y,4.19),.051,.039)
            pole(steel,(s*10.48,y,4.14),(s*10.48,y,4.42),.025,.268)
            pole(L.lamp,(s*10.48,y,4.42),(s*10.48,y,4.46),.257)
    # Linked copies preserve the game's existing bark, leaf cutouts and leaf normals.
    old=set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=str(art/'Oak.fbx'),use_anim=False)
    original=[o for o in bpy.data.objects if o not in old and o.type=='MESH']
    for o in original:
        world=o.matrix_world.copy()
        for k,(x,y,scale) in enumerate(trees):
            linked=o.copy()
            linked.name=f'Yungu_Oak_{k:02d}'
            bpy.context.scene.collection.objects.link(linked)
            linked.matrix_world=Matrix.Translation((x,y,.14))@Matrix.Rotation(r(0,6.28),4,'Z')@Matrix.Diagonal((scale,scale,scale,1.))@world
        bpy.data.objects.remove(o,do_unlink=True)

def build():
    entrance()
    garden()
    # The real axis is several times longer than this plot. Reduce the distant
    # blocks in elevation so their apparent size at the gate remains familiar.
    offsets={m:len(v) for m,(v,_) in L.materials.items()}
    laboratories()
    academic_loop()
    for m,(vs,fs) in L.materials.items():
        for i in range(offsets.get(m,0),len(vs)):
            x,y,z=vs[i]
            vs[i]=(x*.84 if abs(x)<16.21 else x,y,z*.765)
    auditorium()
    landscaping()
    tris=0
    for m,(verts,faces) in L.materials.items():
        mesh=bpy.data.meshes.new('Yungu_'+m.name)
        mesh.from_pydata(verts,[],faces)
        mesh.validate(verbose=False);mesh.update()
        L.project_uv(mesh)
        mesh.materials.append(m)
        tris+=sum(len(f)-2 for f in faces)
        obj=bpy.data.objects.new(mesh.name,mesh)
        bpy.context.collection.objects.link(obj)
    print('CAMPUS',tris,'triangles excluding linked trees,',len(L.materials),'architectural materials',flush=True)
    if '--review' not in args:
        (art.parent/'CampusPalette.json').write_text(json.dumps(dict(items=extra),indent=1))
        bpy.ops.export_scene.fbx(filepath=str(art/'Westlake.fbx'),axis_forward='-Z',axis_up='Y',
            apply_unit_scale=True,apply_scale_options='FBX_SCALE_UNITS',use_mesh_modifiers=True,
            object_types={'MESH'},add_leaf_bones=False,bake_anim=False,mesh_smooth_type='OFF',
            use_tspace=False,use_triangles=True,path_mode='RELATIVE')

def preview():
    scene=bpy.context.scene
    scene.render.engine='CYCLES'
    scene.cycles.samples=6 if '--quick' in args else 18
    scene.cycles.use_denoising=True
    scene.cycles.max_bounces=3;scene.cycles.transparent_max_bounces=24
    scene.render.resolution_x=1840;scene.render.resolution_y=1035
    scene.render.resolution_percentage=50 if '--quick' in args else 100
    scene.render.image_settings.file_format='JPEG';scene.render.image_settings.quality=98
    scene.view_settings.look='AgX - Medium High Contrast';scene.view_settings.exposure=-.36
    scene.world=bpy.data.worlds.new('Yungu sky')
    scene.world.use_nodes=True
    t=scene.world.node_tree
    sky=t.nodes.new('ShaderNodeTexSky')
    sky.sky_type='NISHITA'
    sky.sun_elevation=.72;sky.sun_rotation=.58;sky.air_density=1.13;sky.dust_density=.24
    sky.sun_disc=False
    t.links.new(sky.outputs[0],t.nodes['Background'].inputs[0]);t.nodes['Background'].inputs[1].default_value=.176
    bpy.ops.object.light_add(type='SUN',location=(20,-30,50))
    sun=bpy.context.object;sun.data.energy=3.26;sun.data.angle=.087
    sun.rotation_euler=V((-.08,.56,-.89)).to_track_quat('-Z','Y').to_euler()
    sun.data.color=(1.,.946,.87)
    for mat in (stone,cool,pearl,paving,lawn):
        t=mat.node_tree
        b=t.nodes.get('Principled BSDF')
        n=t.nodes.new('ShaderNodeTexNoise')
        n.inputs['Scale'].default_value=16 if mat!=lawn else 4
        n.inputs['Detail'].default_value=4
        t.links.new(t.nodes.new('ShaderNodeTexCoord').outputs['Object'],n.inputs[0])
        bump=t.nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.35
        bump.inputs['Distance'].default_value=.009
        t.links.new(n.outputs['Fac'],bump.inputs['Height'])
        t.links.new(bump.outputs[0],b.inputs['Normal'])
    leaf=bpy.data.materials.get('OakLeaf')
    if leaf:
        b=leaf.node_tree.nodes.get('Principled BSDF')
        if b.inputs[0].is_linked:
            leaf.node_tree.links.new(b.inputs[0].links[0].from_socket,b.inputs['Emission Color'])
            b.inputs['Emission Strength'].default_value=.24
    bpy.ops.mesh.primitive_plane_add(size=1000,location=(0,0,-.047))
    bpy.context.object.data.materials.append(paving)
    # Extend the joint pattern across the neutral foreground of this studio check.
    for x in rows(-30.6,30.6,38):
        bpy.ops.mesh.primitive_cube_add(size=1,location=(x,-69.11,-.041))
        bpy.context.object.scale=(.013,30.2,.011)
        bpy.context.object.data.materials.append(steel)
    for y in rows(-82.26,-54.34,18):
        bpy.ops.mesh.primitive_cube_add(size=1,location=(0,y,-.04))
        bpy.context.object.scale=(64,.013,.011)
        bpy.context.object.data.materials.append(steel)
    bpy.ops.object.camera_add(location=(0,-84,3.26))
    cam=scene.camera=bpy.context.object;cam.data.lens=30.5
    cam.rotation_euler=(V((0,-31.6,6.05))-cam.location).to_track_quat('-Z','Y').to_euler()
    scene.render.filepath=str(root/'Art/Checks/Westlake.jpg')
    bpy.ops.render.render(write_still=True)

build()
if '--check' in args or '--review' in args:preview()
