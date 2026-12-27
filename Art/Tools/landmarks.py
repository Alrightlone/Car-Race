"""Blender 4.5+ • original architectural miniatures for the fictional circuit.
blender -b --factory-startup -P Art/Tools/landmarks.py -- [--check | --review] [Eiffel Arc Westlake Hemudu Shops]
--check exports FBX and renders a review sheet. --review renders only.
For other platforms, set CIRCUIT_FONT_CN, CIRCUIT_FONT_SERIF and
CIRCUIT_FONT_SANS to paths for local fonts supporting the appropriate glyphs.
Each FBX has a ground-level origin. Street facades face -Y. Units are metres.
"""
import bpy, random, sys, os, tempfile
from mathutils import Vector as V, Matrix
from math import sin,cos,pi
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'Assets'/'Resources'/'Art'
CHECK=ROOT/'Art'/'Checks'
OUT.mkdir(parents=True,exist_ok=True)
CHECK.mkdir(parents=True,exist_ok=True)
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
checking='--check' in args or '--review' in args
if checking:
    tmp=tempfile.TemporaryDirectory(prefix='circuits-')
    review=Path(tmp.name)
bpy.ops.wm.read_factory_settings(use_empty=True)
rng=random.Random(71)
r=rng.uniform
pick=rng.choice
tau=2*pi
X,Y,Z=(V(a) for a in [(1,0,0),(0,1,0),(0,0,1)])
def linear(c):
    return ((c+.055)/1.055)**2.4 if c>.04045 else c/12.92
def mat(name,col,rough=.7,metal=0,lit=0):
    m=bpy.data.materials.new('Build_'+name)
    rgb=[linear(x/255.) for x in bytes.fromhex(col)]+[1.]
    m.diffuse_color=rgb
    m.roughness=rough
    m.metallic=metal
    m.use_nodes=True
    bs=m.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=rgb
    bs.inputs['Metallic'].default_value=metal
    bs.inputs['Roughness'].default_value=rough
    if lit:
        bs.inputs['Emission Color'].default_value=rgb
        bs.inputs['Emission Strength'].default_value=lit
    return m
charcoal=mat('IronCharcoal','36383a',.38,.53)
iron=mat('IronBronze','887468',.47,.65)
bronze=mat('IronRim','af8d69',.43,.58)
ivory=mat('Ivory','e5dfcf')
chalk=mat('Cream','d7c9b0')
stucco=mat('Plaster','c1b299')
sill=mat('Sandstone','b5a78d')
shaded=mat('Relief','988a72')
marble=mat('Marble','788086')
slate=mat('Slate','545b64')
glass=mat('GlassAzure','4b6575',.14,.51)
smoke=mat('GlassSmoke','273943',.19,.44)
lit=mat('LitBrass','ffca82',.36,.1,1.1)
lamp=mat('LitAmber','ffe0a6',.24,.1,3.2)
gilt=mat('IronGold','e2b167',.36,.48)
green=mat('Holly','435634')
olive=mat('Olive','778245')
sage=mat('Sage','9c9c5e')
terracotta=mat('Terracotta','b06849')
maple=mat('Chestnut','94603e')
oak=mat('Oak','63412c')
bark=mat('Bark','442f20')
hay=mat('Rush','b78e51')
reed=mat('Reeds','947049')
straw=mat('Straw','cfad69')
jade=mat('Jade','1c504a')
crimson=mat('Crimson','8d2726')
navy=mat('Navy','263652')
azure=mat('Verdigris','6d8582')
materials={}
def geo(m,verts,faces):
    vs,fs=materials.setdefault(m,([],[]))
    i=len(vs)
    vs.extend(tuple(v) for v in verts)
    fs.extend(tuple(j+i for j in f) for f in faces)
def block(m,p,a,b,c):
    # Half axes in a right handed local basis
    p,a,b,c=map(V,(p,a,b,c))
    if a.cross(b).dot(c)<0: a=-a
    geo(m,[p-a-b-c,p+a-b-c,p+a+b-c,p-a+b-c,p-a-b+c,p+a-b+c,p+a+b+c,p-a+b+c],
        [(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)])
def box(m,x,y,z,w,d,h,angle=0):
    block(m,(x,y,z),(cos(angle)*w/2,sin(angle)*w/2,0),(-sin(angle)*d/2,cos(angle)*d/2,0),Z*h/2)
def beam(m,u,v,w,h=None):
    u,v=V(u),V(v)
    a=(v-u)*.5
    if a.length_squared<1e-10: return
    b=(Z if abs(a.z)<a.length*.999 else Y).cross(a).normalized()
    c=a.cross(b).normalized()
    block(m,(u+v)*.5,a,b*w*.5,c*(h or w)*.5)
def prism(m,poly,shift):
    poly=list(map(V,poly)); shift=V(shift)
    if (poly[1]-poly[0]).cross(poly[2]-poly[0]).dot(shift)<0: poly.reverse()
    n=len(poly)
    geo(m,poly+[p+shift for p in poly],[tuple(range(n-1,-1,-1)),tuple(range(n,n*2))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)])
def pole(m,u,v,r1,r2=None,n=8):
    u,v=V(u),V(v)
    if r2==None:r2=r1
    a=(v-u).normalized()
    b=(Z if abs(a.z)<.999 else Y).cross(a).normalized()
    c=a.cross(b).normalized()
    loop=[b*cos(t*tau/n)+c*sin(t*tau/n) for t in range(n)]
    geo(m,[u+r1*p for p in loop]+[v+r2*p for p in loop],[tuple(range(n-1,-1,-1)),tuple(range(n,n*2))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)])
def vase(m,x,y,z,profile,n=10):
    for (a,b),(c,d) in zip(profile,profile[1:]):pole(m,(x,y,z+a),(x,y,z+c),b,d,n)
def oval(m,p,dim,n=8):
    # Small leaf clusters, finials and high-relief details.
    s,t,h=dim
    verts=[(0,0,-h)]
    for a in [-.72,0,.72]:
        for i in range(n):
            b=tau*i/n
            verts.append((s*cos(a)*cos(b),t*cos(a)*sin(b),h*sin(a)))
    verts.append((0,0,h))
    faces=[]
    for i in range(n):
        j=(i+1)%n
        faces.extend([(0,j+1,i+1),(i+1,j+1,j+n+1,i+n+1),(i+n+1,j+n+1,j+2*n+1,i+2*n+1),(i+2*n+1,j+2*n+1,n*3+1)])
    geo(m,[V(p)+V(v) for v in verts],faces)
def rows(a,b,n):
    return [a+(b-a)*i/n for i in range(n+1)]
def pairs(points):
    return zip(points[:-1],points[1:])
def text(m,s,x,y,z,w,h,face='sans'):
    paths={'cn':'STHeiti Medium.ttc','sans':'Supplemental/Arial Bold.ttf','serif':'Supplemental/Times New Roman Bold.ttf','thin':'Supplemental/Arial.ttf'}
    font=os.environ.get('CIRCUIT_FONT_'+face.upper(),'/System/Library/Fonts/'+paths[face])
    c=bpy.data.curves.new('Lettering','FONT')
    if Path(font).exists(): c.font=bpy.data.fonts.load(font,check_existing=True)
    else: raise FileNotFoundError(f'Set CIRCUIT_FONT_{face.upper()} to a local font')
    c.body=s;c.align_x='CENTER';c.align_y='CENTER'
    c.resolution_u=3;c.fill_mode='FRONT';c.space_character=1.12
    obj=bpy.data.objects.new('Sign',c)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.update()
    mesh=obj.to_mesh()
    if not mesh.vertices: raise ValueError(s)
    xs=[v.co.x for v in mesh.vertices]; zs=[v.co.y for v in mesh.vertices]
    a=(max(xs)+min(xs))*.5; b=(max(zs)+min(zs))*.5
    sx=w/(max(xs)-min(xs)); sz=h/(max(zs)-min(zs))
    geo(m,[(x+(v.co.x-a)*sx,y,z+(v.co.y-b)*sz) for v in mesh.vertices],[list(p.vertices) for p in mesh.polygons])
    obj.to_mesh_clear()
    bpy.data.objects.remove(obj,do_unlink=True)
    bpy.data.curves.remove(c)
signs=(-1,1)

def eiffel():
    # Four tapered open box girders. Each bay carries its own crossed diagonals.
    for i in signs:
        for j in signs:
            x,y=i*26.5,j*26.5
            box(sill,x,y,.35,12.5,12.5,1.5)
            box(shaded,x,y,1.2,11.6,11.6,.34)
            box(stucco,x,y,2.,10.95,10.95,1.4)
            for s in signs:
                box(iron,x+4.75*s,y,2.95,1.36,10.7,.62)
            # (height, offset, leg width)
            frames=[(2.7,26.5,10.),(8,23.65,9.5),(13.5,20.95,9.1),(19,18.65,8.6),(24.5,16.35,8),(29.2,14.6,7.65),(34,12.85,7),(40,11,6.25),(46,9.35,5.65),(52,8.05,5.2),(59,6.85,4.8),(66,5.8,4.15),(73,5.,3.55),(80,4.3,3.),(87,3.65,2.55)]
            def ring(k):
                z,a,b=k
                return [V((i*a+u*b*.5,j*a+v*b*.5,z)) for u,v in [(-1,-1),(1,-1),(1,1),(-1,1)]]
            for low,high in pairs(frames):
                p,q=ring(low),ring(high)
                d=low[2]
                for k in range(4):
                    A,B,C,D=p[k],p[k-1],q[k-1],q[k]
                    beam(iron,A,D,d*.081)
                    beam(bronze,C,D,d*.043)
                    beam(iron,A,C,d*.038)
                    beam(iron,B,D,d*.038)
                    for v,t in [(A,D),(B,C)]:
                        beam(iron,v.lerp(t,.48),A.lerp(B,.5),d*.022)
                        beam(iron,v.lerp(t,.52),D.lerp(C,.5),d*.022)
                    beam(iron,A.lerp(D,.5),B.lerp(C,.5),d*.022)
    # Curved aprons, cross-frames and structural arches below the first deck.
    for k in range(4):
        rot=Matrix.Rotation(k*pi/2,3,'Z')
        def arch(t,base=0):
            z=2.6+sin(t)*(20.2+base)
            return rot@V(((21.9+base)*cos(t),-31.15+(z-2.6)*.5,z))
        for a,b in pairs(rows(.33,pi-.33,30)):
            A,B,C,D=arch(a),arch(b),arch(b,1.55),arch(a,1.55)
            beam(iron,A,B,.45);beam(bronze,C,D,.32);beam(iron,A,D,.18)
            beam(iron,B,D,.145)
            if abs(D.x if k%2==0 else D.y)<14.5:
                P=rot@V(((21.9+1.55)*cos(a),-18.65,28.65))
                beam(iron,D,P,.23)
                beam(iron,C,P,.18)
        for bottom,top,l,u,span in [(26.8,29.2,19.4,18.4,18),(56,59.4,10.1,9.55,12),(62,87,8.3,4.9,5),(87,139.5,4.9,2.65,11)]:
            for i,(z0,z1) in enumerate(pairs(rows(bottom,top,span if bottom>60 else 1))):
                w0=l+(u-l)*(z0-bottom)/(top-bottom)
                w1=l+(u-l)*(z1-bottom)/(top-bottom)
                n=span if bottom<60 else 1
                for a,b in pairs(rows(-1,1,n)):
                    A,B,C,D=[rot@V((p*w,-w,z)) for p,w,z in [(a,w0,z0),(b,w0,z0),(b,w1,z1),(a,w1,z1)]]
                    beam(iron,A,D,.4 if bottom>60 else .12);beam(iron,A,B,.21)
                    beam(iron,A,C,.17);beam(iron,B,D,.17)
                    if bottom>=87:
                        beam(iron,A.lerp(D,.5),B.lerp(C,.5),.17)
                        for v,t in [(A,D),(B,C)]:beam(bronze,v.lerp(t,.50),A.lerp(B,.5),.11)
        # Safety railing uprights silhouetted against the sky.
        for z,w,n in [(29.75,20.2,29),(60.05,10.7,16),(141.3,5,10)]:
            beam(iron,rot@V((-w,-w,z+1)),rot@V((w,-w,z+1)),.092)
            for x in rows(-w,w,n):
                beam(iron,rot@V((x,-w,z-.15)),rot@V((x,-w,z+1)),.071)
            for x in rows(-w+.35,w-.35,n):
                beam(lit,rot@V((x-.093,-w-.18,z-.43)),rot@V((x+.093,-w-.18,z-.43)),.14)
    for z,w in [(29.75,20.2),(60.05,10.7),(141.3,5.)]:
        box(iron,0,0,z-.4,2*w,2*w,.78)
        box(bronze,0,0,z-.1,2*w+.33,2*w+.33,.2)
        box(iron,0,0,z-.81,1.91*w,1.91*w,.24)
        box(smoke,0,0,z+1.28,1.56*w,1.56*w,2.56)
        box(iron,0,0,z+2.61,1.59*w,1.59*w,.14)
        for side in signs:
            for x in rows(-w*.78,w*.78,round(w*.93)):
                box(bronze,x,w*.78*side,z+1.24,.19,.15,2.55)
                box(bronze,w*.78*side,x,z+1.24,.15,.19,2.55)
    for i in signs:
        for j in signs:beam(charcoal,(i*2.5,j*2.5,62),(i*.8,j*.8,140),.52)
    vase(iron,0,0,144.,[(0,3.7),(1,3.5),(3,2),(6,.95),(15,.7),(21,.17)],12)
    for h,rad in [(146,2.9),(149,1.83),(151,1.48),(153,1.48),(159,.9)]:
        pole(bronze,(0,0,h),(0,0,h+.24),rad,n=12)
    pole(lamp,(0,0,164.7),(0,0,165.15),.23)

def arc():
    # Hollow masonry piers supporting one 18 m and two 9.5 m vaults.
    def vault(P,R,height,depth,crown,n,large):
        for a,b in pairs(rows(0,pi,n)):
            def pt(t,rad,off):return P(cos(t)*rad,off,height+sin(t)*rad)
            cut=[pt(t,R,-depth) for t in (a,b)]
            prism(chalk,cut+[P(R*cos(t),-depth,crown) for t in (b,a)],P(0,depth,0)-P(0,-depth,0))
            for side in signs:
                def band(mat,lo,hi,extr,gap=0):
                    poly=[pt(t,rad,depth*side) for t,rad in [(a+gap,lo),(b-gap,lo),(b-gap,hi),(a+gap,hi)]]
                    prism(mat,poly,P(0,extr*side,0)-P(0,0,0))
                band(sill,R-.02,R+1.78,.11)
                band(pick([chalk,chalk,stucco,ivory]),R,R+1.46,.34,.002)
                band(ivory,R+1.49,R+1.74,.47)
                band(stucco,R-.03,R+.31,.43)
            # Deeply recessed individual coffers along the inner barrel.
            for c,d in pairs(rows(-depth+.33,depth-.33,11 if large else 6)):
                sep=.014;l=.19
                poly=[pt(t,R-.04,k) for t,k in [(a+sep,c+l),(a+sep,d-l),(b-sep,d-l),(b-sep,c+l)]]
                inset=(pt((a+b)/2,R-.19,0)-pt((a+b)/2,R,0))
                prism(shaded,poly,inset*.31)
                prism(stucco,[q.lerp(pt((a+b)/2,R-.04,(c+d)*.5),.27)+inset*.31 for q in poly],inset*.65)
    vault(lambda u,v,z:V((u,v,z)),9,20,10.8,35.6,20,True)
    for side in signs:
        x=15*side
        for y in signs:
            box(chalk,x,y*7.775,17.66,12,6.05,35.88)
            for z,h,g,m in [(.34,1.12,.69,sill),(1.08,.41,.54,stucco),(1.36,.19,.34,ivory),(3.3,.27,.38,sill),(3.54,.22,.45,chalk),
                             (11.9,.45,.28,stucco),(12.26,.29,.45,ivory),(19.33,.37,.24,stucco),(19.72,.45,.48,ivory),(20.08,.21,.56,sill)]:
                box(m,x,y*7.775,z,12+2*g,6.05+2*g,h)
            for z in [2.25,4.95,6.3,7.65,9,10.35,13.55,15.04,16.53,18.02,21.35,22.76,24.17,25.58,26.99,28.4,29.81,31.22,32.63,34.04]:
                box(stucco,x,y*7.775,z,12.035,6.085,.046)
            # Narrow profiles and frames around large reliefs.
            for dx in signs:
                box(ivory,x+dx*5.38,y*10.86,11.42,.41,.27,15.6)
                box(stucco,x+dx*4.88,y*10.88,11.42,.19,.27,15.6)
                box(ivory,side*21.05,y*7.775+dx*2.58,23.24,.17,.24,20.9)
            box(shaded,x,y*10.88,11.42,9.2,.27,15.64)
            box(stucco,x,y*10.99,11.42,8.68,.21,15.21)
            box(sill,x,11.16*y,4.28,9.36,.87,1.29)
            box(ivory,x,11.25*y,5.03,9.5,1.25,.27)
            # Layered carved figures in the four bays.
            def relief(X0,z,u,dy,pose,flying=False):
                # Contrapposto groups on a shallow ground. Mantles fold around a raised knee.
                base=V((X0,dy*y,z))
                lean=r(-.41,.41)
                tilt=r(-.13,.13)
                def pt(a,b,c):return base+V(((a+lean*(c/3.2))*u,(b+tilt*(c-1.4))*y*u,c*u))
                robe=pick([chalk,ivory,stucco])
                def form(a,b,c,w,d,h,col):
                    oval(col,pt(a,b,c),(w*u,d*u,h*u),6)
                # Mantle, torso, shoulder, neck and face.
                pole(robe,pt(0,.03,1.49),pt(0,.06,2.36),u*.27,u*.391,7)
                form(.04,.094,2.33,.48,.35,.34,robe)
                form(-.045*pose,.136,2.79,.159,.18,.32,chalk)
                form(-.098*pose,.228,2.97,.224,.267,.298,chalk)
                form(-.105*pose,.142,3.124,.263,.268,.202,stucco)
                pole(ivory,pt(-.1*pose,.17,3.05),pt(-.12*pose,.186,3.129),.306*u,.256*u,8)
                pole(chalk,pt(-.163*pose,.42,2.955),pt(-.212*pose,.528,2.88),.073*u,.045*u,4)
                if not flying:
                    beam(stucco,pt(.15*pose,.13,3.13),pt(.033*pose,.123,3.46),u*.157)
                # Drapery carved as flutes tapering toward the waist.
                for k in range(8):
                    a=-1+k/3.5
                    b=.26+.17*cos(a*3)
                    pole(robe if k%2 else chalk,pt(.62*a+.25*pose,b,.56-.19*a*pose),
                         pt(.29*a,.18+.094*cos(a*3),1.93-.16*a*pose),.137*u,.062*u,5)
                for m in signs:
                    pos=m*pose
                    knee=pt(.35*m,.29+.24*pos,.84+.2*pos)
                    ankle=pt(.61*m,.22+.16*pos,.13+.13*pos)
                    pole(stucco,pt(.18*m,.06,1.42),knee,.225*u,.151*u,6)
                    pole(chalk,knee,ankle,.164*u,.082*u,5)
                    pole(chalk,ankle,ankle+V((-.18*pose*u,.21*y*u,0)),.108*u,.094*u,5)
                    elbow=pt(.778*m,.11,2.33+pos*.351)
                    hand=pt(1.05*m,.37,2.53+pos*.631)
                    pole(robe,pt(m*.282,.03,2.36),elbow,.181*u,.112*u,6)
                    pole(chalk,elbow,hand,.133*u,.075*u,6)
                    oval(chalk,hand,(.099*u,.091*u,.127*u),5)
                    if pos==1 and not flying:
                        pole(stucco,hand+V((-.23*m*u,0,-1.61*u)),hand+V((.31*m*u,0,1.62*u)),.042*u,.03*u,5)
                    if pos==-1 and (flying or rng.random()<.3):
                        pole(stucco,hand,hand+V((.47*m*u,0,1.55*u)),.079*u,.018*u,5)
            for k in range(6):
                oval(pick([sill,stucco]),(x+(k-2.5)*1.34,11.32*y,5.41),(.91,.46,r(.32,.77)),6)
            for k in range(4):relief(x+(k-1.5)*1.91,5.38,r(1.06,1.45),11.36,pick(signs))
            for k in range(3):relief(x+(k-1)*2.18,8.48,r(1.1,1.32),11.26,pick(signs))
            for s in signs:
                for k in range(12):
                    a=k/11
                    pole(pick([chalk,ivory]),(x+.23*s,y*11.29,14.95-a*2.15),
                         (x+s*(4.11-a*a*2.53),y*11.39,18.46-4.93*a),.29,.095,5)
            relief(x,11.86,1.738,11.49,side*y,True)
            # Medallions.
            for rad,off,d,m in [(3.29,10.81,.19,sill),(3.05,10.98,.28,ivory),(2.78,11.27,.13,stucco),(2.29,11.41,.09,chalk)]:
                pole(m,(x,y*off,24.4),(x,y*(off+d),24.4),rad,n=25)
            oval(ivory,(x,11.52*y,24.81),(.824,.31,1.29))
            oval(ivory,(x+.77*side,11.56*y,24.68),(.25,.21,.192))
            for k in range(7):
                t=.18+k*.43
                oval(chalk,(x-side*.794*cos(t),11.57*y,25.27+.71*sin(t)),(.27,.28,.21),5)
            for k in range(17):
                t=2.51+k*.284
                oval(chalk,(x+2.42*cos(t),11.48*y,24.4+2.42*sin(t)),(.26,.22,.24),5)
            oval(ivory,(x,11.49*y,23.32),(1.65,.31,.54))
            box(sill,x,10.89*y,31.91,10.87,.29,4.27)
            box(ivory,x,11.03*y,31.91,10.46,.27,3.89)
            for k in range(17):
                xpos=x+(k-8)*.57
                pole(stucco,(xpos,11.18*y,30.36),(xpos+r(-.36,.36),11.2*y,32.47+r(-.7,.7)),.31,.145,n=5)
                beam(chalk,(xpos,11.26*y,30.53),(xpos+r(-1.,1.),11.25*y,33.46),.13)
            # Shields on each spandrel.
            pole(stucco,(side*7.5,y*10.8,31.28),(side*7.5,y*11.18,31.28),1.97,n=12)
            pole(ivory,(side*7.5,y*11.19,31.28),(side*7.5,y*11.32,31.28),1.63,n=12)
        vault(lambda u,v,z:V((x+v,u,z)),4.75,12.4,6,35.6,12,False)
    # Crown and projecting stone cornices.
    box(chalk,0,0,41.86,42.,21.6,12.6)
    for h,depth,thick,m in [(35.28,.45,.44,stucco),(35.64,.67,.27,ivory),(36.2,.32,.36,sill),(37.1,.2,1.39,stucco),
        (38.1,.71,.25,chalk),(38.46,.89,.26,ivory),(39.,.62,.77,shaded),(39.53,1.12,.29,stucco),(39.97,1.52,.51,chalk),
        (40.36,1.63,.26,ivory),(41,.49,.28,sill),(41.28,.78,.21,ivory),(47.38,.31,.26,sill),(47.61,.52,.29,chalk),
        (47.92,.65,.24,stucco),(48.21,.81,.44,ivory),(48.57,.18,.19,shaded),(48.91,.11,.51,chalk),(49.36,.36,.41,ivory)]:
        box(m,0,0,h,42+2*depth,21.6+2*depth,thick)
    for k in range(4):
        w=21 if k%2==0 else 10.8
        d=10.8 if k%2==0 else 21
        def panel(m,a,b,z,w,t,h):
            x,y=[(a,-b),(b,a),(-a,b),(-b,-a)][k]
            box(m,x,y,z,w,t,h,k*pi/2)
        n=16 if k%2==0 else 8
        for a in rows(-w,w,n*4):
            panel(ivory,a,d+.82,39,.34,.74,.65)
            panel(chalk,a,d+.23,37.11,.32,.14,r(.43,1.1))
        for a in rows(-w+.42,w-.42,n):
            panel(stucco,a,d+.1,44.35,.42,.31,5.74)
            panel(ivory,a,d+.23,44.35,.25,.28,5.74)
        for a in rows(-w+1.69,w-1.69,n-1):
            panel(sill,a,d+.045,44.34,1.64,.12,3.67)
            panel(chalk,a,d+.16,44.34,1.38,.15,3.31)
            panel(ivory,a,d+.28,44.34,.88,.20,1.16)

def preview(name,view,target,width):
    # Asset checks reuse the same light probe and surface maps as the track.
    scene=bpy.context.scene
    scene.render.engine='CYCLES'
    scene.cycles.samples=8
    scene.cycles.use_denoising=True
    scene.cycles.max_bounces=3
    scene.view_settings.look='AgX - Medium High Contrast'
    scene.view_settings.exposure=-.46
    scene.render.resolution_x=660 if name=='Eiffel' else 800
    scene.render.resolution_y=1212 if name=='Eiffel' else 600
    scene.render.resolution_percentage=100
    scene.render.image_settings.file_format='PNG'
    scene.world=bpy.data.worlds.new('Sky')
    scene.world.use_nodes=True
    world=scene.world.node_tree
    sky=world.nodes.get('Background')
    sky.inputs[0].default_value=(.52,.66,.87,1)
    sky.inputs[1].default_value=.72
    textures=OUT.parent/'Textures'
    if (textures/'Dawn.hdr').exists():
        env=world.nodes.new('ShaderNodeTexEnvironment')
        env.image=bpy.data.images.load(str(textures/'Dawn.hdr'),check_existing=True)
        world.links.new(env.outputs[0],sky.inputs[0])
    def tiled(tree,image,tile):
        coords=tree.nodes.new('ShaderNodeTexCoord')
        scale=tree.nodes.new('ShaderNodeVectorMath')
        scale.operation='SCALE';scale.inputs[3].default_value=1/tile
        tree.links.new(coords.outputs['Object'],scale.inputs[0])
        tex=tree.nodes.new('ShaderNodeTexImage')
        tex.image=bpy.data.images.load(str(textures/(image+'.jpg')),check_existing=True)
        tree.links.new(scale.outputs[0],tex.inputs[0])
        return tex.outputs[0]
    bpy.ops.mesh.primitive_plane_add(size=1800,location=(0,0,-.068))
    floor=marble.copy()
    ground='Meadow' if name=='Hemudu' else 'Pavers'
    if (textures/(ground+'.jpg')).exists():
        tree=floor.node_tree
        bs=tree.nodes.get('Principled BSDF')
        tree.links.new(tiled(tree,ground,3.1),bs.inputs[0])
        bs.inputs['Roughness'].default_value=.39 if ground=='Pavers' else .93
        bump=tree.nodes.new('ShaderNodeBump')
        bump.inputs['Distance'].default_value=.054;bump.inputs['Strength'].default_value=.53
        tree.links.new(tiled(tree,ground,3.1),bump.inputs['Height'])
        tree.links.new(bump.outputs[0],bs.inputs['Normal'])
    bpy.context.object.data.materials.append(floor)
    bpy.ops.object.light_add(type='SUN',location=(40,-40,58))
    sun=bpy.context.object
    sun.data.energy=3.9
    sun.data.angle=.055
    sun.data.color=(1.,.81,.63)
    sun.rotation_euler=V((-.76,.58,-.71)).to_track_quat('-Z','Y').to_euler()
    bpy.ops.object.camera_add(location=view)
    cam=bpy.context.object
    cam.rotation_euler=(V(target)-V(view)).to_track_quat('-Z','Y').to_euler()
    cam.data.sensor_fit='HORIZONTAL'
    cam.data.lens=(V(target)-V(view)).length*36./width
    scene.camera=cam
    scene.render.filepath=str(review/(name+'.png'))
    bpy.ops.render.render(write_still=True)

def project_uv(mesh):
    # Four metres per repeat. Each triangle uses the two axes facing its normal.
    import numpy as np
    coords=np.empty(len(mesh.vertices)*3,np.float32)
    mesh.vertices.foreach_get('co',coords)
    normal=np.empty(len(mesh.polygons)*3,np.float32)
    mesh.polygons.foreach_get('normal',normal)
    normal=normal.reshape(-1,3)
    totals=np.empty(len(mesh.polygons),np.int32)
    mesh.polygons.foreach_get('loop_total',totals)
    face=np.repeat(np.arange(len(totals)),totals)
    order=np.empty(len(mesh.loops),np.int32)
    mesh.loops.foreach_get('vertex_index',order)
    coords=coords.reshape(-1,3)[order]/4.
    axis=np.argmax(abs(normal),axis=1)
    sign=np.sign(normal[np.arange(len(normal)),axis])
    u=np.where(axis[face]==0,coords[:,1],coords[:,0])
    u*=np.where(axis[face]==1,-sign[face],sign[face])
    v=np.where(axis[face]==2,coords[:,1],coords[:,2])
    mesh.uv_layers.new(name='Facade').data.foreach_set('uv',np.column_stack((u,v)).ravel())

def export(name,func,view,target,width):
    if [s for s in args if s[0]!='-'] and name not in args: return
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    materials.clear()
    rng.seed(name)
    func()
    tris=0
    for m,(verts,faces) in materials.items():
        mesh=bpy.data.meshes.new(name+'_'+m.name)
        mesh.from_pydata(verts,[],faces)
        mesh.materials.append(m)
        mesh.validate(verbose=False)
        mesh.update()
        project_uv(mesh)
        tris+=sum(len(f)-2 for f in faces)
        obj=bpy.data.objects.new(mesh.name,mesh)
        bpy.context.collection.objects.link(obj)
        obj.select_set(True)
    print(name, tris,'triangles',len(materials),'materials',flush=True)
    if '--review' not in args:
        bpy.ops.export_scene.fbx(filepath=str(OUT/(name+'.fbx')),use_selection=True,axis_forward='-Z',axis_up='Y',
            apply_unit_scale=True,apply_scale_options='FBX_SCALE_UNITS',use_mesh_modifiers=True,
            object_types={'MESH'},add_leaf_bones=False,bake_anim=False,mesh_smooth_type='OFF',
            use_tspace=False,use_triangles=True,path_mode='AUTO')
    if checking: preview(name,view,target,width)

export('Eiffel',eiffel,(89,-174,26),(0,0,67),114)
export('Arc',arc,(38,-82,10),(0,0,24),97)

def lantern(x,y,h,modern):
    vase(charcoal,x,y,0,[(0,.18),(.15,.17),(.2,.13),(.95,.10),(1.05,.08),(h-.3,.057)],8)
    if modern:
        box(charcoal,x,y-.22,h-.31,.14,.61,.095)
        box(lamp,x,y-.32,h-.37,.096,.36,.038)
    else:
        vase(charcoal,x,y,h-.32,[(0,.07),(.23,.12),(.27,.21)],6)
        pole(lamp,(x,y,h-.07),(x,y,h+.36),.155,.215,6)
        for i in range(6):
            t=tau*i/6
            beam(charcoal,(x+.168*cos(t),y+.168*sin(t),h-.07),(x+.23*cos(t),y+.23*sin(t),h+.36),.026)
        vase(charcoal,x,y,h+.36,[(0,.26),(.075,.26),(.28,.066),(.42,.02)],6)

def westlake():
    # A curved glass forum, research wings, louvred air plant and elevated walkways.
    box(marble,0,0,-.24,106,58,.58)
    cream=chalk
    box(cream,0,-21,.065,37,15,.08)
    for side in signs:
        box(green,32*side,-17,.13,36,21,.22)
        box(olive,32*side,-17,.245,35.6,20.6,.046)
        box(ivory,32*side,-27.51,.21,36,.18,.24)
        box(ivory,14*side,-17,.21,.2,21,.24)
    def lab(x,y,w,d,n):
        H=4*n+.64
        box(smoke,x,y,H/2,w,d,H)
        box(ivory,x,y,H+.14,w+.89,d+.85,.51)
        box(marble,x,y,H+.35,w-.88,d-.88,.18)
        box(slate,x+2,y,H+1.69,w*.53,d*.52,2.7)
        for k in range(9):
            box(marble,x+2,y,H+.54+.29*k,w*.53+.24,d*.52+.25,.1)
        box(ivory,x+2,y,H+3.05,w*.53+.45,d*.52+.47,.26)
        for floor in range(n):
            z=4.*floor+.48
            box(ivory,x,y,z,w+.72,d+.79,.56)
            box(marble,x,y,z+.43,w+.31,d+.39,.28)
            for s in signs:
                m=round(w/2.4)
                for k in range(m):
                    a=x+w*((k+.5)/m-.5)
                    c=pick([glass,glass,glass,smoke,glass])
                    box(c,a,y+.5*s*d,z+2.23,w/m-.09,.09,3.2)
                    if s==-1 and rng.random()<.23:
                        box(azure,a,y-.5*d-.067,z+3.3,w/m-.11,.06,r(.52,1.07))
                if floor>0:
                    for k in range(1,5):
                        box(cream,x+s*(w*.5+.05),y,z+1+.58*k,.34,d+.23,.118)
        for s in signs:
            for a in rows(x-w/2,x+w/2,round(w/2.4)):
                box(cream,a,y+s*(d*.5+.18),H/2,.14,.53,H)
            for b in rows(y-d/2,y+d/2,round(d/2.4)):
                box(ivory,x+s*(w*.5+.11),b,H/2,.28,.29,H)
        # End stair cores interrupt the glass facades.
        xx=x+(1 if x>0 else -1)*(w*.5-3.9)
        box(cream,xx,y,H/2,5.9,d+1.,H)
        box(marble,xx,y-d*.5-.53,H/2,.57,.1,H-.63)
        for k in range(n*3):
            box(stucco,xx,y-d*.5-.5,k*4/3,5.91,.065,.052)
    lab(0,20,32,14,5)
    for side in signs:
        lab(34*side,16,34,20,7 if side==1 else 6)
        lab(38*side,-3,24,13,4)
        box(glass,side*23,1,10.2,12,7,3.76)
        for z in (8.14,12.22):
            box(ivory,side*23,1,z,13,7.54,.44)
        for a in range(10):
            box(cream,side*(17+a*1.2),-2.57,10.2,.13,.23,4.14)
    for a,b in pairs(rows(-1.56,1.56,26)):
        def pt(t,rad,z):return V((rad*sin(t),9.21-rad*cos(t),z))
        for k in range(4):
            z=4*k+.21
            beam(pick([glass,glass,smoke]),pt(a,20,z+2.19),pt(b,20,z+2.19),.36,3.9)
            beam(cream,pt(a,20,z+.37),pt(b,20,z+.37),1.09,.83)
            if k in [1,2]:
                beam(azure,pt(a,20.21,z+3.64),pt(b,20.21,z+3.64),.18,.65)
        beam(ivory,pt(a,20.33,0),pt(a,20.33,16.49),.19,.49)
        prism(ivory,[pt(a,21,16.2),pt(b,21,16.2),pt(b,6,16.2),pt(a,6,16.2)],Z*.63)
    box(ivory,0,11.6,16.51,42,5,.63)
    # The light stone campus portal and the circular lawn behind it.
    for side in signs:
        x=side*16
        box(ivory,x,-20.6,4.545,3.25,5.1,9.09)
        box(marble,x,-20.6,.37,3.31,5.17,.59)
        for k in range(1,7):
            box(stucco,x,-20.6,1.49*k,3.276,5.13,.034)
        box(marble,side*14.42,-20.6,4.91,.32,3.92,8.76)
        box(ivory,side*21.49,-19.62,1.81,7.8,3,3.61)
        box(glass,side*21.49,-19.62,2.36,7.95,3.11,1.98)
        box(ivory,side*21.49,-19.62,3.63,8.38,3.86,.39)
        for m in range(5):box(cream,side*(17.71+1.86*m),-21.18,2.36,.11,.09,2.11)
        for m in range(10):
            x=side*(19.7+3.36*m)
            box(green,x,-24.41,.76,3.42,1.67,1.17)
            oval(pick([green,olive]),(x,-24.37,1.13),(1.74,.92,r(.38,.86)),6)
            if m%3==0:lantern(x,-26.15,4.49,True)
        for m in range(7):
            x=side*(6.86+1.98*m)
            pole(marble,(x,-27.57,.04),(x,-27.57,1.05),.105)
            pole(lamp,(x,-27.57,.86),(x,-27.57,.98),.11)
    box(ivory,0,-20.6,10.27,35.25,5.1,2.36)
    box(cream,0,-20.6,11.47,35.35,5.19,.15)
    for x in rows(-16,16,16):
        box(stucco,x,-23.157,10.26,.038,.032,2.37)
    box(slate,0,-20.6,9.08,28.75,4.32,.12)
    box(lit,0,-22.02,8.99,28.75,.12,.086)
    pole(ivory,(0,-19.8,.12),(0,-19.8,.43),7.76,n=40)
    pole(green,(0,-19.8,.43),(0,-19.8,.58),7.56,n=40)
    for k in range(34):
        ang=k*tau/34
        oval(pick([olive,green]),(6.6*cos(ang),-19.8+6.51*sin(ang),.59),(.92,.91,r(.45,.76)),6)
    box(marble,0,-26.19,.37,12.25,2.62,.57)
    box(slate,0,-26.19,1.85,11.66,1.92,2.63)
    box(smoke,0,-27.16,1.84,11.23,.13,2.47)
    text(gilt,'西湖大学',0,-27.25,2.06,8.21,1.43,'cn')
    text(gilt,'WESTLAKE UNIVERSITY',0,-27.25,1.05,7.29,.37,'serif')
    for x in (-5.4,-3.8,-2.2,2.2,3.8,5.4):
        box(lit,x,-27.54,.42,.45,.09,.11)
export('Westlake',westlake,(7,-53,3.7),(0,-18,8.5),48)

def hemudu():
    # Split logs, timber piles, woven panels, transverse rafters and layered reed thatch.
    def house(x,y,w,d,h):
        eave=h+2.98
        ridge=eave+d*.46
        beam(bark,(x-w*.5-1.37,y,ridge),(x+w*.5+1.37,y,ridge),.31)
        for side in signs:
            v=y+side*(d*.5+.17)
            beam(oak,(x-w*.5-.68,v,h-.27),(x+w*.5+.68,v,h-.27),.24,.35)
            beam(oak,(x-w*.5-.68,v,eave),(x+w*.5+.68,v,eave),.19,.27)
            for k in range(3):
                box(oak,x+side*w*.5,y,h+.41+k*.95,.19,d,.155)
            for a in rows(-d*.5,d*.5,round(d/.28)):
                box(pick([oak,maple,maple,reed]),x+side*w*.5,y+a,h+1.51,.14,.255,2.98+.1*r(-1,1))
            prism(reed,[(x+side*w*.5,y-d*.5,eave),(x+side*w*.5,y+d*.5,eave),(x+side*w*.5,y,ridge)],X*side*.08)
            for k in range(-5,6):
                pole(bark,(x+side*(w*.5+.17),y+k*d/11,eave-.09),(x+side*(w*.5+.17),y+k*d/11,eave+(ridge-eave)*(1-abs(k)/6)),.068,n=5)
            # Long walls with a central doorway and a shadowed narrow ventilation slit.
            for i in rows(x-w*.5,x+w*.5,round(w/.28)):
                if abs(i-x)<.96 and side==-1:continue
                box(pick([oak,maple,maple,reed]),i,y+side*d*.5,h+.98,.269,.12,1.84+r(-.12,.12))
                if 2.45<abs(i-x)<4.28:continue
                box(pick([oak,maple]),i,y+side*d*.5,h+2.37,.26,.096,1.06)
            for i in range(4):
                if i==3:box(oak,x,v,h+.4+i*.74,w,.16,.129)
                else:
                    for s in signs:
                        span=w*.5-.85
                        box(oak,x+s*(.86+span*.5),v,h+.49+i*.69,span,.16,.126)
            for a in rows(x-w*.5,x+w*.5,round(w/2.3)):
                if abs(a-x)<.81:continue
                pole(oak,(a,v,-.52),(a+.035,v,eave+.16),r(.145,.205),.127,7)
                for z in (h-.27,eave-.27):
                    pole(reed,(a,v,z),(a,v,z+.21),.185,n=8)
            for a,b in pairs(rows(x-w*.5,x+w*.5,round(w/2.3))):
                beam(oak,(a,v,.23),(b,v,h-.18),.125)
            for a in rows(x-w*.5-.85,x+w*.5+.85,round(w/1.65)+2):
                pole(maple,(a,y+side*(d*.5+1.07),eave-.78),(a,y-side*.78,ridge+.95),.11,.093,n=6)
            for k in range(6):
                t0=k/6;t1=(k+1.39)/6
                def roof(t):return V((x,y+t*side*(d*.5+.96),ridge+.24-.53*t*(d+1.62)-.086*t))
                q=roof(t0);p=roof(t1)
                beam(pick([hay,hay,reed]),q,p,w+1.83,.39)
                # Irregular straw overhangs, broken into small hand-tied bundles.
                for a in rows(x-w*.5-.91,x+w*.5+.91,round(4.64*w)):
                    off=V((a-x,0,.188+r(-.037,.067)))
                    beam(pick([straw,hay,hay,reed]),q+off,p+off+V((.061,side*r(.04,.32),r(-.31,.23))),r(.079,.229),r(.075,.169))
            for dx in signs:
                a=x+dx*(w*.5+.84)
                pole(oak,(a,y+side*(d*.5+1.39),eave-.97),(a,y-side*.91,ridge+1.31),.123,.102,7)
                pole(bark,(a,y+side*(d*.5+1.24),eave-.75),(a,y-side*.86,ridge+1.37),.079,.088,7)
            if side==-1:
                for dx in signs:
                    xx=x+dx*(w*.25+.74)
                    box(oak,xx,v-1.15,h+.91,w*.5-1.46,.13,.1)
                    for a in rows(-1,1,4):
                        xpos=xx+a*(w*.25-.73)
                        pole(bark,(xpos,v-1.15,-.31),(xpos,v-1.15,h+1.06),.093,n=6)
        for a in rows(x-w*.5-.15,x+w*.5+.15,round(w/.36)):
            box(pick([maple,oak]),a,y-.64,h,.34,d+1.79,.17)
        beam(reed,(x-w*.5-1.18,y,ridge+.37),(x+w*.5+1.18,y,ridge+.37),.47,.36)
        for dx in signs:
            pole(bark,(x+dx*.85,y-d*.5-1.47,h+.1),(x+dx*.85,y-d*.5-4.81,-.09),.132,n=7)
        for k in range(11):
            box(pick([maple,oak]),x,y-d*.5-1.71-.289*k,h*(1-(k+.3)/11),1.94,.34,.119)
    house(-9.61,3.31,22.6,8.46,2.24)
    house(13.37,8.27,16.3,7.42,1.85)
    # Raised boardwalk.
    for dx in rows(-23,23,123):
        box(pick([maple,oak,oak]),dx,-7.21,.27,.35,2.48,.12)
    for side in signs:
        y=-7.21+side*1.1
        box(bark,0,y,.13,46,.19,.27)
        for dx in rows(-23,23,23):
            if abs(dx+9.61)<1.25 or abs(dx-13.37)<1.26 or abs(dx)<3.4:continue
            pole(oak,(dx,y,-.27),(dx,y,1.33),.092,.069,6)
            if abs(dx+8.61)<2.22 or abs(dx-12.37)<2.22 or abs(dx-1)<3.8 or dx==23: continue
            beam(maple,(dx,y,1.19),(dx+2,y,1.19),.113)
    for k in range(15): box(pick([maple,oak]),13.37,-6.07+.38*k,.27,2.39,.351,.139)
    # Reed stands, fired clay storage vessels, and the interpretive monument.
    for i in range(102):
        x=r(-24,24);y=r(-16,-9) if i<75 else r(-5.27,-2.12)
        if abs(x)<6.75 or abs(abs(x)-11)<1.75:continue
        h=r(.38,1.18)
        for k in range(7):
            a=k*tau/7
            X0=x+cos(a)*.19;Y0=y+sin(a)*.19
            pole(pick([green,olive,sage]),(X0,Y0,-.16),(X0+cos(a)*.45,Y0+sin(a)*.45,r(.6,1.3)*h),.096,.012,4)
    for k in range(10):
        x=pick([r(-18.35,-14.62),r(5.58,8.87)])
        y=r(-4.72,-2.81)
        vase(pick([terracotta,oak]),x,y,0,[(0,.29),(.21,.39),(.73,.44),(.88,.25),(.96,.22),(1.,.27)],10)
    box(shaded,0,-13.5,.19,12.31,1.91,.54)
    box(bark,0,-13.5,1.84,11.92,1.25,2.81)
    for s in signs:
        box(oak,5.63*s,-13.5,1.94,.47,1.43,3.28)
        box(maple,5.63*s,-13.5,3.53,.62,1.58,.23)
    box(oak,0,-13.5,3.29,11.52,1.38,.24)
    text(straw,'余姚河姆渡遗址',0,-14.16,2.11,9.21,1.12,'cn')
    text(straw,'HEMUDU ARCHAEOLOGICAL SITE',0,-14.16,1.05,8.67,.34)
export('Hemudu',hemudu,(-11,-47,6.5),(-2,-5.2,4.1),52)

def shops():
    # One 42 m street wall with separate late-19th-century townhouses.
    box(marble,0,0,-.16,42,14,.47)
    box(stucco,0,-5.25,.09,42,3.46,.14)
    box(chalk,0,-6.91,.13,42,.19,.24)
    for x in rows(-20,20,40):
        box(sill,x,-5.31,.16,.017,2.99,.015)
    def planter(x,y,h):
        vase(terracotta,x,y,.16,[(0,.24),(.51,.35),(.61,.36)],8)
        pole(oak,(x,y,.73),(x,y,h+.53),.064,n=6)
        oval(green,(x,y,h+.62),(.43,.44,.61))
        oval(olive,(x-.12,y-.12,h+.89),(.31,.31,.34))
    def dining(x,y):
        vase(charcoal,x,y,.15,[(0,.24),(.06,.14),(.13,.041),(.68,.041),(.74,.38)],6)
        pole(ivory,(x,y,.89),(x,y,.943),.417,n=12)
        for s in signs:
            u=x+s*.718
            for a in signs:
                for b in signs:
                    beam(charcoal,(u+.19*a,y+.19*b,.14),(u+.14*a,y+.14*b,.58),.036)
                beam(charcoal,(u+s*.14,y+a*.17,.48),(u+s*.22,y+a*.22,.99),.031)
            box(maple,u,y,.58,.43,.42,.07)
            box(maple,u+s*.211,y,.935,.076,.46,.24)
    def balcony(x,z,span,depth):
        v=-3.69-depth
        box(chalk,x,-3.72-depth*.5,z,span+.15,depth+.21,.178)
        box(charcoal,x,v,z+.94,span,.058,.067)
        box(charcoal,x,v,z+.28,span,.046,.049)
        for u in rows(x-span*.5,x+span*.5,round(span/.225)):
            box(charcoal,u,v,z+.51,.033,.035,.86)
        for s in signs:
            box(charcoal,x+s*.5*span,v+depth*.5,z+.94,.046,depth,.052)
    def window(x,z,shutter):
        box(shaded,x,-3.653,z,1.51,.153,2.45)
        box(pick([glass,smoke,smoke,glass,azure]),x,-3.746,z,1.31,.061,2.19)
        box(cream,x,-3.806,z,.062,.082,2.24)
        box(cream,x,-3.78,z+.61,1.32,.096,.066)
        box(cream,x,-3.806,z+1.24,1.85,.36,.174)
        box(sill,x,-3.76,z-1.19,1.63,.28,.14)
        for s in signs:
            box(cream,x+s*.712,-3.753,z,.107,.174,2.34)
            if shutter:
                box(shutter,x+s*.942,-3.729,z,.41,.117,2.26)
                for k in (-1,0,1):box(slate,x+s*.942,-3.81,z+.83*k,.36,.05,.055)
    cream=ivory
    for i,(label,n,skin,shop,shutter) in enumerate([
        ('CAFÉ DU PARC',3,chalk,crimson,azure),('FLEURISTE',4,stucco,jade,None),
        ('LIBRAIRIE',3,ivory,navy,jade),('BOULANGERIE',2,chalk,terracotta,smoke),('ATELIER',3,stucco,charcoal,None)]):
        x=(i-2)*8.36
        H=4.39+n*3.1
        box(skin,x,1.57,H*.5,8.348,10.46,H)
        box(cream,x,1.57,4.19,8.36,10.83,.27)
        # Natural slate mansard, dormers and chimneys.
        box(sill,x,1.57,H-.16,8.37,10.92,.21)
        box(cream,x,1.57,H+.06,8.39,11.17,.22)
        prism(slate,[(x-4.17,-3.79,H+.18),(x-4.17,-2.86,H+2.43),(x-4.17,5.81,H+2.43),(x-4.17,6.97,H+.18)],X*8.34)
        box(charcoal,x,1.51,H+2.48,8.32,8.74,.12)
        for side in signs:
            xx=x+side*3.25
            box(sill,xx,2*side+.8,H+2.67,.9,1.5,2.34)
            box(skin,xx,2*side+.8,H+3.76,1.12,1.68,.19)
            for p in range(3):
                pole(terracotta,(xx,2*side+.29+.51*p,H+3.86),(xx,2*side+.29+.51*p,H+4.44),.183,.151,7)
        for u in (x-2.62,x,x+2.62):
            box(marble,u,-3.41,H+1.03,1.36,.71,1.68)
            box(smoke,u,-3.798,H+1.04,1.04,.096,1.39)
            box(cream,u,-3.857,H+1.04,.054,.061,1.4)
            box(charcoal,u,-3.48,H+1.94,1.61,1.02,.15)
            prism(marble,[(u-.86,-3.99,H+2.),(u,-3.99,H+2.52),(u+.86,-3.99,H+2.)],Y*1.03)
        for k in range(n):
            z=5.95+k*3.1
            for u in (x-2.61,x,x+2.61):window(u,z,shutter)
            box(sill,x,-3.689,z-1.417,8.32,.16,.067)
            if k==0 or (k==n-1 and n>2):balcony(x,z-1.166,7.51,.88)
            else:balcony(x,z-1.16,1.81,.37)
            for s in signs:
                # Repeated side and rear casements.
                for u in (-1.3,1.51,4.32):
                    box(glass,x+s*4.178,u,z,.082,1.29,2.05)
                    box(cream,x+s*4.23,u,z-1.07,.147,1.44,.105)
                box(smoke,x+1.96*s,6.811,z,1.45,.068,2.11)
                box(cream,x+1.96*s,6.886,z-1.1,1.64,.196,.12)
                for m in range(4):
                    box(cream,x+s*3.97,-3.722,z-1.18+.77*m,.38,.19,.693)
        pole(azure,(x+4.083,-3.978,.17),(x+4.083,-3.978,H+.26),.071,n=6)
        # Glazed displays, brass pulls, awnings, fascia lettering and projecting signs.
        box(shop,x,-3.785,2.05,8.11,.35,3.94)
        for s in signs:
            u=x+2.14*s
            box(pick([smoke,glass]),u,-4.,1.82,2.93,.133,2.4)
            box(charcoal,u,-4.081,1.82,.063,.043,2.41)
            box(lit,u,-4.071,2.91,2.76,.052,.111)
            box(gilt,u,-4.08,.54,3.04,.097,.072)
            box(shop,x+s*3.807,-3.982,1.87,.35,.48,3.49)
            box(cream,x+s*3.807,-3.982,.28,.45,.51,.26)
            box(shop,x+s*.73,-4.082,1.76,.135,.287,3.14)
            box(gilt,x+s*.45,-4.126,1.46,.044,.06,.42)
        box(smoke,x,-3.987,1.54,1.25,.128,2.73)
        box(shop,x,-4.036,3.64,7.86,.4,.883)
        box(gilt,x,-4.23,4.02,7.79,.07,.044)
        box(gilt,x,-4.23,3.24,7.79,.07,.044)
        text(lit,label,x,-4.257,3.669,5.47 if len(label)>9 else 4.47,.478,'serif' if i in (0,2,3) else 'sans')
        if i!=2:
            for k in range(19):
                u=x+(k-9)*.38
                c=ivory if k%2 and i!=4 else shop
                beam(c,(u,-4.09,3.18),(u,-5.45,2.69),.381,.071)
                box(c,u,-5.45,2.58,.378,.073,.212)
        if i in (2,4):
            box(charcoal,x-3.43,-4.88,3.47,.069,1.58,.07)
            pole(shop,(x-3.51,-5.33,2.86),(x-3.33,-5.33,2.86),.56,n=15)
            for a in signs:
                pole(gilt,(x-3.43+a*.11,-5.33,2.86),(x-3.43+a*.124,-5.33,2.86),.451,n=15)
                pole(shop,(x-3.43+a*.129,-5.33,2.86),(x-3.43+a*.146,-5.33,2.86),.391,n=15)
        if i in (0,3):
            for s in signs:dining(x+2.21*s,-5.74)
        else:
            for s in signs:planter(x+3.26*s,-4.882,1.13)
        if i==1:
            for j in range(8):
                u=x+(-1 if j<4 else 1)*(1.25+.49*(j%4))
                vase(terracotta,u,-4.88,.18,[(0,.16),(.44,.24)],6)
                oval(green,(u,-4.88,.794),(.32,.34,.36),6)
                for k in range(4):
                    oval(pick([crimson,ivory,gilt]),(u+r(-.16,.16),-5+r(-.09,.11),r(.89,1.23)),(.095,.095,.09),4)
        if i%2==0:lantern(x-3.58,-6.48,4.04,False)
export('Shops',shops,(14,-35,3.7),(1.65,-2,8.67),51)


def review_sheet():
    # Render five unmodified panels on an orthographic Blender contact sheet.
    scene=bpy.context.scene
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    scene.world=bpy.data.worlds.new('Paper');scene.world.color=(.92,.92,.92)
    scene.view_settings.look='None';scene.view_settings.view_transform='Standard';scene.view_settings.exposure=0
    scene.cycles.samples=1;scene.cycles.use_denoising=False
    scene.render.resolution_x=2284;scene.render.resolution_y=1212
    panel={'Eiffel':(330,606),'Arc':(1072,912),'Westlake':(1884,912),
           'Shops':(1072,300),'Hemudu':(1884,300)}
    for key,(x,y) in panel.items():
        frame=review/(key+'.png')
        if not frame.exists():continue
        surface=bpy.data.materials.new('Review '+key);surface.use_nodes=True
        tree=surface.node_tree
        source=tree.nodes.new('ShaderNodeTexImage');source.image=bpy.data.images.load(str(frame))
        source.interpolation='Closest'
        emit=tree.nodes.new('ShaderNodeEmission')
        tree.links.new(source.outputs[0],emit.inputs[0])
        tree.links.new(emit.outputs[0],tree.nodes.get('Material Output').inputs[0])
        bpy.ops.mesh.primitive_plane_add(size=1,location=(x*.01,y*.01,0))
        ob=bpy.context.object
        ob.scale=(source.image.size[0]*.01,source.image.size[1]*.01,1)
        ob.data.materials.append(surface)
    bpy.ops.object.camera_add(location=(11.42,6.06,25))
    cam=scene.camera=bpy.context.object
    cam.data.type='ORTHO';cam.data.ortho_scale=22.84
    scene.render.image_settings.file_format='JPEG';scene.render.image_settings.quality=96
    scene.render.filepath=str(CHECK/'Buildings.jpg')
    bpy.ops.render.render(write_still=True)
if checking:
    if len(list(review.glob('*.png')))==5:review_sheet()
    else:
        import shutil
        for frame in review.glob('*.png'):shutil.copy(frame,CHECK/frame.name)
    tmp.cleanup()
