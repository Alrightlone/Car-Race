"""Blender 4.5 build script for the Vesper GT's driver view.
Run in background with --factory-startup -P Art/Tools/cockpit.py.
The drafting frame here is vehicle-local (right, up, forward), in metres.
"""
import bpy, math
from mathutils import Matrix,Vector as V
from math import cos,sin,pi,radians
from pathlib import Path
from collections import defaultdict

root=Path(__file__).resolve().parents[2]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
D=-.35
SW=V((D,.724,.365))
P=V((D,.705,.585))
M=V((-.026,1.228,.339))
R=Matrix.Rotation(radians(18),3,'X')
T=Matrix.Rotation(radians(20),3,'X')
J=Matrix.Rotation(radians(11),3,'Y')@Matrix.Rotation(radians(-7),3,'X')
I=Matrix.Identity(3)
part='Dash'
batches=defaultdict(lambda:[[],[],[],[]])
materials={}
def mat(key,code,metal=0,rough=.5,glow=0):
    c=tuple((int(code[i:i+2],16)/255)**2.2 for i in (0,2,4))+(1.,)
    m=bpy.data.materials.new('Cab_'+key)
    m.diffuse_color=c
    m.use_nodes=True
    bs=m.node_tree.nodes.get('Principled BSDF').inputs
    bs['Base Color'].default_value=c
    bs['Roughness'].default_value=rough
    bs['Metallic'].default_value=metal
    if glow:
        bs['Emission Color'].default_value=c
        bs['Emission Strength'].default_value=glow
    materials[key]=m
mat('Hide','2a2d36',0,.48)
mat('Suede','171a1f',0,.73)
mat('Black','090b10',0,.61)
mat('Piano','101720',.35,.16)
mat('Titanium','737884',.81,.29)
mat('Steel','b6b9bb',.76,.23)
mat('Orange','f04b14',.28,.24)
mat('Stitch','ff713a',0,.51)
mat('White','b9dfef',0,.41,1)
mat('Mint','2ce2cf',0,.39,1.6)
mat('Red','ff3414',0,.36,1.3)
def xyz(p):
    x,y,z=p
    return (-x,-z,y)
def add(k,verts,faces,smooth=False):
    points,indices,mats,flags=batches[part]
    n=len(points)
    points.extend(xyz(p) for p in verts)
    for face in faces:
        indices.append(tuple(n+j for j in reversed(face)))
        mats.append(k)
        flags.append(smooth)
def space(a,b,n):return [a+(b-a)*i/n for i in range(n+1)]
def sweep(k,rows,caps=True,smooth=True,ring=False):
    rows=[list(l) for l in rows]
    n=len(rows[0]);h=len(rows)
    faces=[]
    for j in range(h-1+ring):
        a=j*n;b=(j+1)%h*n
        for i in range(n):
            l=(i+1)%n
            faces.append((a+i,a+l,b+l,b+i))
    verts=sum(rows,[])
    add(k,verts,faces,smooth)
    if caps and not ring:
        add(k,rows[0]+rows[-1],[tuple(reversed(range(n))),tuple(range(n,n*2))])
def tube(k,points,r,n=7,loop=False):
    pts=list(map(V,points))
    rows=[]
    for i,p in enumerate(pts):
        d=((pts[(i+1)%len(pts)] if loop or i+1<len(pts) else p)-(pts[i-1] if loop or i else p)).normalized()
        u=d.orthogonal().normalized() if i==0 else (u-u.dot(d)*d).normalized()
        v=d.cross(u)
        rad=r[i] if isinstance(r,list) else r
        rows.append([p+rad*(cos(a)*u+sin(a)*v) for a in space(0,2*pi,n)[:-1]])
    sweep(k,rows,ring=loop)
def rounded(w,h,r):
    r=min(w*.495,h*.495,r)
    return [(sx*(w/2-r)+r*cos(t),sy*(h/2-r)+r*sin(t)) for i,(sx,sy) in enumerate([(1,1),(-1,1),(-1,-1),(1,-1)]) for t in space(i*pi/2,(i+1)*pi/2,5)]
def frame(p,A,x,y,z):return V(p)+A@V((x,y,z))
def box(k,p,w,h,d,r=.004,A=I):
    b=min(r*.38,d*.26)
    rows=[[frame(p,A,x,y,z) for x,y in rounded(w-cut,h-cut,r)] for z,cut in [(-d/2,b),(-d/2+b,0),(d/2-b,0),(d/2,b)]]
    sweep(k,rows)
def plaque(k,p,points,d,A=I):
    sweep(k,[[frame(p,A,x,y,z) for x,y in points] for z in (-.5*d,.5*d)],True,False)
def text(value,p,size,A=I,k='White',align='CENTER'):
    data=bpy.data.curves.new('Type','FONT')
    data.body=value;data.size=size;data.align_x=align;data.align_y='CENTER';data.space_character=1.14
    item=bpy.data.objects.new('Caption',data)
    scene.collection.objects.link(item)
    deps=bpy.context.evaluated_depsgraph_get()
    obj=item.evaluated_get(deps)
    chars=obj.to_mesh()
    add(k,[frame(p,A,v.co.x,v.co.y,0) for v in chars.vertices],[tuple(reversed(face.vertices[:])) for face in chars.polygons])
    obj.to_mesh_clear()
    bpy.data.objects.remove(item,do_unlink=True)
    bpy.data.curves.remove(data)
def rim(k,p,w,h,r,t,A):
    tube(k,[frame(p,A,x,y,0) for x,y in rounded(w,h,r)],t,7,True)
def stud(k,p,r,d,A=I):
    rows=[[frame(p,A,c*r*cos(a),c*r*sin(a),z*d) for a in space(0,2*pi,28)[:-1]] for z,c in [(-.5,.86),(-.36,.99),(.33,1),(.5,.96)]]
    sweep(k,rows)
def column(k,points,widths):
    tube(k,points,widths,12)
# Cowl, upper fascia, French seam, bronze wire and two banks of climate louvres.
def brow(x):
    return .758-.044*(abs(x)/.88)**2+.019*math.exp(-((x-D)/.246)**4)
def dash(x,dy,dz):
    return (x,brow(x)+dy,.473+dz+.108*(abs(x)/.88)**2+.155*max(0,min(1,(.247-abs(x-D))/.042)))
grid=space(-.92,.92,80)
profile=[(-.281,.34),(-.27,-.003),(-.212,-.028),(-.111,-.026),(-.103,-.019),(-.049,-.018),(-.023,-.014),(-.009,-.006),(0,.006),(.007,.034),(.011,.115),(.007,.259),(-.011,.448),(-.032,.544),(-.145,.55)]
sweep('Hide',[[dash(x,a,b) for a,b in profile] for x in grid])
for dy,dz,r,k in [(-.094,-.027,.009,'Titanium'),(-.086,-.029,.0026,'Mint'),(-.081,-.029,.002,'Piano'),(-.037,-.018,.0012,'Stitch'),(-.031,-.018,.0012,'Stitch'),(.005,.325,.0023,'Suede')]:
    tube(k,[dash(x,dy,dz) for x in grid],r)
for i in range(179):
    x=i*.009-.803
    tube('Stitch',[dash(x,-.027,-.017),dash(x+.005,-.027,-.017)],.00074,4)
for x,w in [(-.69,.183),(.32,.874)]:
    path=space(x-w/2,x+w/2,28)
    sweep('Black',[[dash(a,dy,dz) for dy,dz in [(-.106,-.039),(-.109,-.015),(-.038,-.013),(-.037,-.039)]] for a in path])
    for j in range(4):
        tube('Titanium' if j==0 else 'Hide',[dash(a,-.05-j*.014,-.043) for a in path],.0029)
    for i in range(round(w/.024)):
        a=path[0]+i*.024
        tube('Suede',[dash(a,-.043,-.043),dash(a,-.096,-.043)],.0023,4)
    for a in ([.176,.549] if x>0 else [x]):
        box('Steel',dash(a,-.066,-.049),.048,.011,.012,.004)
        box('Black',dash(a,-.066,-.056),.037,.006,.004,.001)
# Driver cluster and extended stitched visor.
def panel(x,y,z):return frame(P,T,x,y,z)
box('Suede',panel(0,-.012,.014),.462,.196,.18,.035,T)
box('Titanium',panel(0,0,-.067),.401,.142,.023,.022,T)
box('Piano',panel(0,0,-.074),.392,.133,.02,.02,T)
box('Black',panel(0,0,-.084),.371,.118,.007,.011,T)
rim('Hide',panel(0,0,-.087),.374,.121,.011,.002,T)
# Backplate is recessed into the visor. The emissive graphics sit on its face.
for x,label in [(-.147,'RPM'),(-.051,'KM/H'),(.062,'GEAR')]:
    text(label,panel(x,-.026,-.091),.011,T)
text('VESPER',panel(-.138,-.019,-.091),.012,T,'Mint')
def hood(x,shift):
    dy=.089-.048*(abs(x)/.231)**4
    return panel(x,dy,-.049-.052*math.cos(x*5.65))+V(shift)
hoodgrid=space(-.231,.231,46)
sweep('Suede',[[hood(a,p) for p in [(0,-.011,-.007),(0,-.002,-.015),(0,.007,-.007),(0,.011,.035),(0,-.002,.146),(0,-.024,.23),(0,-.043,.229),(0,-.026,.048)]] for a in hoodgrid])
tube('Stitch',[hood(a,(0,.001,-.014)) for a in hoodgrid],.0017)
# Physical center console with toggles and starter.
box('Suede',(0,.59,.426),.231,.14,.049,.015)
for i in range(-2,3):
    x=.039*i
    box('Titanium',(x,.62,.391),.03,.058,.025,.007)
    box('Piano',(x,.62,.378),.024,.051,.007,.005)
    box('Steel',(x,.624,.371),.021,.009,.014,.003)
    box('Red' if i==0 else 'White',(x,.604,.37),.007,.002,.002,.001)
text('V E S P E R   /   G T',(.336,.634,.436),.018,I,'Steel')
# Cowl vents and wipers; view-specific hood profile beyond the windshield.
for side in (-1,1):
    box('Black',(side*.345,.759,.869),.414,.013,.084,.004)
    for i in range(-11,12):
        box('Hide',(side*.345+i*.017,.766,.872),.006,.006,.074,.002)
    tube('Black',[(side*x,.753+.019*x,.965-.13*x*x) for x in space(.034,.675,19)],.0065)
    tube('Piano',[(side*.696,.728,.884),(side*.535,.779,.931),(side*.271,.77,.945)],.006)
# Vehicle roof rails, windshield pillars, door caps and speaker grilles.
for side in (-1,1):
    rail=[(side*x,y,z) for x,y,z in [(.868,.664,.887),(.815,.762,.85),(.753,.897,.651),(.682,1.092,.314),(.643,1.221,.074),(.617,1.268,-.137),(.622,1.264,-.4)]]
    column('Suede',rail,[.069,.065,.052,.046,.049,.056,.063])
    tube('Black',[(x-side*.042,y-.013,z+.007) for x,y,z in rail],.011)
    tube('Orange',[(x+side*.036,y+.014,z-.028) for x,y,z in rail],.0095)
    tube('Hide',[(x+side*.019,y+.02,z-.035) for x,y,z in rail],.014)
    tube('Stitch',[(x-side*.015,y+.005,z-.046) for x,y,z in rail],.0023)
    box('Hide',(side*.842,.635,.193),.142,.214,1.57,.047)
    tube('Suede',[(side*.793,.738,z) for z in [-.58,.28,.657,.833]],.017)
    tube('Titanium',[(side*.774,.702,z) for z in [-.58,.28,.657,.833]],.007)
    tube('Mint',[(side*.766,.694,z) for z in [-.58,.28,.657,.833]],.002)
    for k,r,z in [('Suede',.056,.656),('Titanium',.045,.646),('Black',.041,.638)]:
        stud(k,(side*.739,.794,z),r,.019)
    for i in range(-4,5):
        box('Hide',(side*.739,.794+i*.008,.626),.066-.005*abs(i),.002,.009,.001)
    # Exterior mirror housing with a blue anti-glare inset.
    tube('Piano',[(side*.82,.801,.628),(side*.936,.849,.641)],.023)
    box('Orange',(side*.963,.889,.661),.231,.105,.104,.041)
    box('Black',(side*.962,.888,.609),.223,.098,.024,.038)
    box('Piano',(side*.962,.888,.596),.196,.078,.009,.032)
    tube('White',[(side*1.032,.845,.591),(side*1.05,.858,.591)],.002)
# Roof lining and a frameless interior monitor.
sweep('Black',[[ (x,1.285-.055*x*x,.095),(x,1.297-.053*x*x,.077),(x,1.336,-.028),(x,1.345,-.62),(x,1.282,-.622)] for x in grid])
tube('Suede',[(x,1.282-.055*x*x,.08) for x in grid],.018)
tube('Black',[(-.028,1.231,.377),(-.028,1.285,.347),(-.028,1.319,.112),(-.028,1.318,0)],.015)
box('Black',M,.243,.078,.026,.017,J)
box('Piano',frame(M,J,0,0,-.012),.236,.072,.012,.014,J)
rim('Titanium',frame(M,J,0,0,-.018),.231,.066,.013,.0016,J)
box('Mint',frame(M,J,0,-.034,-.019),.008,.0015,.002,.0005,J)
# Front fenders are visible from the driver view even when the exterior is hidden.
def bonnet(x,z):
    crest=math.exp(-((abs(x)-.804)/.179)**2)
    y=.703-.125*(z-.87)+crest*.154*math.exp(-((z-1.45)/.579)**2)
    return (x,y,z-.143*x*x)
sweep('Orange',[[bonnet(x,z) for x in space(-.964,.964,48)]+[(.96,.381,z),(-.96,.381,z)] for z in space(.912,2.21,24)])
for side in (-1,1):
    tube('Suede',[(x,y+.001,z) for x,y,z in [bonnet(side*(.637-.12*(t-.906)),t) for t in space(.924,2.14,24)]],.003)

# Column and sculpted fixed paddle shifters.
def wheel(x,y,z):return frame(SW,R,x,y,z)
stud('Suede',wheel(0,0,.102),.042,.204,R)
for side in (-1,1):
    paddle=[(side*(x*.66+.061),y) for x,y in [(.064,-.063),(.099,-.074),(.115,-.025),(.114,.054),(.103,.086),(.087,.088),(.073,.074)]]
    plaque('Titanium',wheel(0,0,.049),paddle,.012,R)
    text('+' if side==1 else '−',wheel(.124*side,.066,.042),.022,R)
# Wheel mesh carries its own rotation pivot.
part='Yoke'
def grip(a,u=0):
    return wheel(.166*cos(a),max(.166*sin(a),-.147),u)
def toroid(k,a,b,r,n):
    section=[]
    for t in space(a,b,n):
        x=.166*cos(t);y=max(-.147,.166*sin(t))
        normal=V((cos(t),sin(t))) if y>-.147 else V((0,-1))
        thickness=r*(1+.18*abs(cos(t))**7)
        section.append([wheel(x+normal.x*cos(u)*thickness,y+normal.y*cos(u)*thickness,-sin(u)*thickness) for u in space(0,2*pi,16)[:-1]])
    sweep(k,section)
toroid('Hide',0,2*pi,.019,128)
for a in [0,pi]:
    toroid('Suede',a-.65,a+.65,.01965,30)
    for u in [a-.66,a+.66]:
        toroid('Titanium',u-.014,u+.014,.0201,3)
    for t in space(a-.57,a+.57,24):
        tube('Stitch',[wheel(.151*cos(u),.151*sin(u),-.0175) for u in (t,t+.017)],.00095,5)
for t in [pi/2]:
    toroid('Stitch',t-.049,t+.049,.0202,9)
for side in (-1,1):
    plaque('Titanium',SW,[(side*x,y) for x,y in [(.015,.026),(.147,.041),(.161,.026),(.154,-.011),(.039,-.044)]],.036,R)
    plaque('Piano',wheel(0,0,-.018),[(side*x,y) for x,y in [(.044,.028),(.129,.033),(.137,.013),(.122,-.019),(.042,-.037)]],.012,R)
    for j in range(3):
        box('Suede',wheel(.096*side,.024-.017*j,-.028),.033,.014,.011,.003,R)
        box('White',wheel(.096*side,.024-.017*j,-.034),.009,.0015,.002,.0005,R)
    stud('Orange' if side>0 else 'Mint',wheel(.122*side,.007,-.028),.009,.006,R)
    plaque('Titanium',SW,[(side*x,y) for x,y in [(.031,-.034),(.05,-.032),(.024,-.15),(.012,-.15)]],.018,R)
stud('Suede',wheel(0,0,-.021),.062,.039,R)
stud('Titanium',wheel(0,0,-.039),.046,.016,R)
stud('Piano',wheel(0,0,-.044),.043,.014,R)
for k in (-1,1):
    tube('Steel',[wheel(0,-.014,-.052),wheel(.021*k,.014,-.052),wheel(.008*k,.009,-.052)],.0027)
# Real-world FBX dimensions. Dash stays fixed, Yoke rotates about its own centre.
for name,(verts,faces,ids,smooth) in batches.items():
    origin=V(xyz(SW)) if name=='Yoke' else V((0,0,0))
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata([V(v)-origin for v in verts],[],faces)
    keys=sorted(set(ids))
    for key in keys:mesh.materials.append(materials[key])
    mesh.polygons.foreach_set('material_index',[keys.index(i) for i in ids])
    mesh.polygons.foreach_set('use_smooth',smooth)
    mesh.validate()
    mesh.update()
    obj=bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(obj)
    obj.location=origin
    print(name,len(verts),len(faces))
bpy.ops.export_scene.fbx(filepath=str(root/'Assets/Resources/Art/Cockpit.fbx'),object_types={'MESH'},apply_scale_options='FBX_SCALE_UNITS',axis_forward='-Z',axis_up='Y',bake_space_transform=True,mesh_smooth_type='OFF',use_triangles=True,bake_anim=False,add_leaf_bones=False,path_mode='STRIP')
