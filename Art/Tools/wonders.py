"""Build the six additional landmarks for the fictional Mistline route.
Blender 4.5+   blender -b --factory-startup -P Art/Tools/wonders.py -- --check
Pass individual FBX names after -- for selective re-export. --review renders
a contact sheet without writing FBX. All street-facing elevations point -Y.
Uses the same palette and mesh helpers as landmarks.py.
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
import json
colors={item['id'][6:]:mat(item['id'][6:],item['color'],item['rough'],item['metal'],item['lit'])
        for item in json.loads((OUT.parent/'Palette.json').read_text())['items'] if item['id'].startswith('Build_')}
def paint(labels): return [colors[k] for k in labels.split()]
ivory,chalk,stucco,sill,shaded,marble,slate=paint('Ivory Cream Plaster Sandstone Relief Marble Slate')
charcoal,iron,bronze,gilt,glass,smoke,lit=paint('IronCharcoal IronBronze IronRim IronGold GlassAzure GlassSmoke LitBrass')
oak,bark,hay,reed,straw,jade,red,orange,azure,navy=paint('Oak Bark Rush Reeds Straw Jade Crimson Terracotta Verdigris Navy')
signs=(-1,1)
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
def preview(name,view,target,width):
    # Asset checks reuse the same light probe and surface maps as the track.
    scene=bpy.context.scene
    scene.render.engine='CYCLES'
    scene.cycles.samples=5
    scene.cycles.use_denoising=True
    scene.cycles.max_bounces=3
    scene.view_settings.look='AgX - Medium High Contrast'
    scene.view_settings.exposure=-.54
    scene.render.resolution_x=768
    scene.render.resolution_y=1048 if name in ('Pisa','BigBen','Pagoda') else 500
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
    ground='Meadow' if name=='Pagoda' else 'Gravel' if name=='Giza' else 'Pavers'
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
    print(name, [round(max(v[k] for vs,_ in materials.values() for v in vs)-min(v[k] for vs,_ in materials.values() for v in vs),2) for k in range(3)],tris,'triangles',len(materials),'materials',flush=True)
    if '--review' not in args:
        bpy.ops.export_scene.fbx(filepath=str(OUT/(name+'.fbx')),use_selection=True,axis_forward='-Z',axis_up='Y',
            apply_unit_scale=True,apply_scale_options='FBX_SCALE_UNITS',use_mesh_modifiers=True,
            object_types={'MESH'},add_leaf_bones=False,bake_anim=False,mesh_smooth_type='OFF',
            use_tspace=False,use_triangles=True,path_mode='AUTO')
    if checking: preview(name,view,target,width)

def span(m,coords,x0,x1,z0,z1,y0,y1):
    # Stone section in (lateral position, height). Positive depth faces the road.
    outer=[coords(x0,y1,z0),coords(x1,y1,z0),coords(x1,y1,z1),coords(x0,y1,z1)]
    inner=[coords(x0,y0,z0),coords(x1,y0,z0),coords(x1,y0,z1),coords(x0,y0,z1)]
    solid(m,outer,inner)

def solid(m,a,b):
    # Two corresponding four-corner patches.
    verts=a+b
    faces=[(0,1,2,3),(7,6,5,4),(1,0,4,5),(2,1,5,6),(3,2,6,7),(0,3,7,4)]
    if (a[1]-a[0]).cross(a[2]-a[0]).dot(a[0]-b[0])<0:
        faces=[f[::-1] for f in faces]
    geo(m,verts,faces)

def arcade(p, radius, z, top, back, front, rim, n=10, pale=False):
    # Radial voussoirs and the infill above a genuinely open arch.
    for t,u in pairs(rows(0,pi,n)):
        def patch(y,edge):
            def node(a):return p(cos(a)*edge,y,z+sin(a)*edge)
            return [node(t),node(u),p(cos(u)*edge,y,top),p(cos(t)*edge,y,top)]
        outer=radius+rim
        stone=pick([ivory,chalk,ivory]) if pale else pick([sill,stucco,stucco,chalk])
        def blockface(y):
            return [p(cos(a)*s,y,z+sin(a)*s) for a,s in
                [(t,radius),(u,radius),(u,outer),(t,outer)]]
        solid(stone,blockface(front+.066),blockface(back))
        solid(chalk if pale else sill,patch(front,outer),patch(back,outer))

def compass(a):
    return V((sin(a),-cos(a),0)),V((cos(a),sin(a),0))

def pisa():
    # Eight stacked drums lean about the base, with a nearly upright belfry.
    for z,w in [(0,11.44),(.26,10.91),(.48,10.52),(.63,10.15)]:
        pole(stucco,(0,0,z-.39),(0,0,z+.12),w,n=56)
    # A level footing closes the uphill edge of the leaning foundation.
    pole(stucco,(0,0,.71),(0,0,1.11),9.8,n=56)
    pole(chalk,(0,0,1.11),(0,0,1.29),9.66,n=56)
    pole(stucco,(0,0,1.29),(0,0,1.55),9.34,n=56)
    first={m:len(vs) for m,(vs,_) in materials.items()}
    pole(chalk,(0,0,.43),(0,0,11.5),8.26,n=48)
    for j in range(17):
        z=.95+.606*j
        pole(stucco,(0,0,z),(0,0,z+.118),8.29,n=48)
    for j in range(15):
        a=tau*j/15
        d,b=compass(a)
        def p(x,y,z):return d*(8.29+y)+b*x+Z*z
        span(smoke if j==0 else shaded,p,-.79,.79,1.,4.65,-.14,.073)
        if j!=0:
            block(ivory,p(0,.13,3.),(b+Z)*.52,d*.056,(b-Z)*.52)
            block(marble,p(0,.21,3.),(b+Z)*.32,d*.04,(b-Z)*.32)
        for t,u in pairs(rows(0,pi,10)):
            beam(ivory,p(1.8*cos(t),.16,7.51+1.8*sin(t)),p(1.8*cos(u),.16,7.51+1.8*sin(u)),.32)
        f=d*8.31+b*1.79
        pole(ivory,f+Z*.7,f+Z*7.54,.32,.245,8)
        for z in [1.,7.4]:pole(chalk,f+Z*(z-.17),f+Z*(z+.18),.47,n=8)
    for i in range(6):
        z=11.03+5.62*i
        pole(stucco,(0,0,z),(0,0,z+5.63),6.76,n=48)
        for dz in [1.36,2.67,4.02]:
            pole(sill,(0,0,z+dz),(0,0,z+dz+.22),6.79,n=48)
        for j in range(30):
            a=tau*j/30
            d,b=compass(a)
            def p(x,y,h):return d*(8.66+y)+b*x+Z*h
            pos=compass(a-pi/30)[0]*8.72
            pole(ivory,pos+Z*(z+.36),pos+Z*(z+4.12),.208,.17,8)
            box(chalk,pos.x,pos.y,z+.49,.52,.52,.29,a)
            box(chalk,pos.x,pos.y,z+3.94,.59,.59,.32,a)
            arcade(p,.718,z+4.09,z+5.34,-.34,.27,.197,6,True)
            if j%5==0: span(smoke,p,-.56,.56,z+.34,z+3.47,-2.12,-1.78)
        for dz,radius,h,m in [(0,9.23,.34,chalk),(.35,9.39,.12,ivory),(5.28,9.02,.24,ivory),(5.52,9.19,.16,stucco)]:
            pole(m,(0,0,z+dz),(0,0,z+dz+h),radius,n=60)
    z=44.75
    pole(ivory,(0,0,z),(0,0,z+.6),9.33,n=60)
    for i in range(56):
        d,_=compass(tau*i/56)
        a=d*8.95+Z*(z+.59)
        pole(stucco,a,a+Z*.92,.105,n=5)
    for k in range(56):
        a,b=[compass(tau*(k+i)/56)[0]*8.95 for i in (0,1)]
        beam(chalk,a+Z*(z+1.5),b+Z*(z+1.5),.23)
    for j in range(12):
        a=tau*j/12
        d,b=compass(a)
        def p(x,y,h):return d*(5.38+y)+b*x+Z*h
        span(stucco,p,1.,1.49,z+.44,z+7.78,-.69,.45)
        span(stucco,p,-1.49,-1.,z+.44,z+7.78,-.69,.45)
        arcade(p,1.,z+6.85,z+8.6,-.7,.43,.39,7,True)
        if j%2==0:
            pole(iron,p(0,-1,z+4.5),p(0,-1,z+6.71),.88,.39,10)
    for dz,w,h,m in [(8.47,6.26,.44,ivory),(8.91,6.43,.21,chalk),(9.12,6.12,.38,ivory),(9.50,5.94,.45,stucco),(9.95,6,.26,ivory)]:
        pole(m,(0,0,z+dz),(0,0,z+dz+h),w,n=48)
    for m,(vs,fs) in materials.items():
        for i in range(first.get(m,0),len(vs)):
            x,y,z=vs[i]
            vs[i]=(x+.089*min(z,45)+.032*max(0,z-45),y,z-.089*x)

def colosseum():
    # Elliptic double ambulatories, stepped-away upper ruin and weathered parapet.
    def point(t,offset,z):
        return V(((53+offset)*sin(t),-(41+offset)*cos(t),z))
    def strip(m,t,u,o,depth,h,th):
        def ring(q):return [point(a,b,q) for a,b in [(t,o),(u,o),(u,o+depth),(t,o+depth)]]
        solid(m,ring(h+th),ring(h))
    n=56
    def divisions(count):
        for j in range(count):yield j,(j-.5)*tau/count,(j+.5)*tau/count
    for j,t,u in divisions(n):
        strip(sill,t,u,-10.,11.4,-2.55,2.96)
        strip(chalk,t,u,-5.,6.68,.41,.21)
        strip(stucco,t,u,-2.,3.08,.62,.19)
        for k in range(3):
            strip(shaded,t,u,-22+k*3,3.02,-.6,2.37+2.42*k)
            strip(sill,t,u,-22+k*3,3.12,1.77+2.42*k,.34)
    for ring,count in [(0,n),(-7,48)]:
        for j,t,u in divisions(count):
            a=(t+u)*.5
            damage=abs((a-.82+pi)%tau-pi)
            tiers=3 if ring else (0 if damage<.62 else 1 if damage<.77 else 2 if damage<.96 else 3)
            p0=point(t,ring,0);p1=point(u,ring,0)
            d=(p1-p0).normalized()
            out=V((d.y,-d.x,0))
            center=(p0+p1)*.5
            half=(p1-p0).length*.5
            radius=.67*half
            def p(x,y,z):return center+x*d+y*out+z*Z
            for k in range(tiers):
                z=.77+8.18*k
                for s in signs:
                    span(pick([sill,sill,stucco,shaded]),p,*sorted([s*radius,s*(half+.045)]),z,z+6.22,-1.68,.02)
                if not ring:
                    pillar=p(-half,.012,z)
                    pole(stucco,pillar,pillar+Z*6.97,.335,.28,n=7)
                    for dz,w,ht in [(.31,.86,.47),(.63,.67,.16),(6.7,.67,.15),(6.94,.9,.33)]:
                        block(chalk,pillar+Z*dz,d*w*.5,out*w*.5,Z*ht*.5)
                arcade(p,radius,z+4.03,z+7.28,-1.69,0,half-radius,7)
                strip(stucco,t,u,ring-2.34,2.49,z+7.23,.76)
                strip(chalk,t,u,ring-2.1,2.59,z+7.72,.29)
                strip(shaded,t,u,ring-2,2.28,z+8.01,.17)
            if ring:
                strip(shaded,t,u,-13,4.54,5.35,8.4+r(0,3.8))
                strip(stucco,t,u,-8.8,1.87,25.22,r(.3,1.64))
            elif tiers==3 and damage>1.04:
                h=7.27 if damage>1.32 else r(.94,5.75)
                z=25.31
                strip(pick([sill,stucco,sill]),t,u,-1.9,1.95,z,h)
                if h>6:
                    strip(chalk,t,u,-1.95,2.34,z+h,.31)
                    strip(stucco,t,u,-1.84,2.16,z+h+.31,.69)
                    strip(ivory,t,u,-1.88,2.55,z+h+1,.235)
                    span(chalk,p,-half,-half+.5,z,z+h,-.12,.25)
                    if j%2==0:
                        span(shaded,p,-.93,.93,z+2.27,z+4.93,0,.149)
                        span(oak,p,-.68,.68,z+2.39,z+4.7,.122,.16)
                        span(chalk,p,-1.08,1.08,z+4.9,z+5.12,.07,.34)
                    for x in (-half*.6,0,half*.6):
                        span(stucco,p,x-.19,x+.19,z+5.62,z+6.38,.012,.62)
            else:
                for i in range(2):
                    strip(pick([sill,stucco,shaded]),t+i*(u-t)*.5,t+(i+1)*(u-t)*.5,-1.63,1.65,.76+tiers*8.18,r(.1,1.35))

export('Pisa',pisa,(9,-91,6),(1.9,0,26.9),47.3)
export('Colosseum',colosseum,(-23,-169,35),(0,0,15),130)

def taper(m,x,y,a,b,w,w2):
    def plate(z,s):
        return [V((x+u*s*.5,y+v*s*.5,z)) for u,v in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    solid(m,plate(a,w),plate(b,w2))

def clockface(d,b):
    def p(x,z,y=0):return d*(6.31+y)+b*x+Z*(54.42+z)
    # Slate recess, gilded frame, frosted face, concentric chapter rings.
    for m,radius,start,end in [(charcoal,4.92,-.32,.25),(gilt,4.71,.25,.37),
            (navy,4.56,.37,.405),(ivory,4.42,.405,.44)]:
        pole(m,p(0,0,start),p(0,0,end),radius,n=60)
    def dial(angle,radius,y):
        return p(radius*sin(angle),radius*cos(angle),y)
    for radius,thick,m in [(1.47,.065,bronze),(2.86,.054,navy),(3.01,.079,navy),
                            (4.05,.062,navy),(4.24,.031,bronze)]:
        for j in range(48):
            beam(m,dial(j*tau/48,radius,.473),dial((j+1)*tau/48,radius,.473),thick)
    for j in range(60):
        a=tau*j/60
        beam(navy,dial(a,4.39,.48),dial(a,4.12 if j%5==0 else 4.22,.48),.083)
        if not j%5:
            beam(bronze,dial(a,0,.457),dial(a,2.86,.457),.052)
            beam(navy,dial(a+.215,3.07,.494),dial(a+.215,4.05,.494),.057)
    for j,digits in enumerate(('XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI')):
        a=tau*j/12
        center=dial(a,3.52,.517)
        for i,c in enumerate(digits):
            def mark(x,z):
                return center+(b*cos(a)-Z*sin(a))*(x+(i-(len(digits)-1)/2)*.34)+(b*sin(a)+Z*cos(a))*z
            if c=='I':
                beam(navy,mark(0,-.361),mark(0,.361),.096)
                for s in signs:beam(navy,mark(-.096,s*.34),mark(.096,s*.34),.068)
            else:
                for s in signs:beam(navy,mark(.14*s,.359),mark(-.14*s if c=='X' else 0,-.359),.084)
    for a,length,w in [(-.934,2.56,.24),(1.048,3.67,.177)]:
        beam(navy,dial(a,-.67,.643),dial(a,length,.643),w)
        beam(navy,dial(a,.72,.65),dial(a,length*.63,.65),w*1.54)
        for sign in signs:
            beam(navy,dial(a,length,.66),dial(a+sign*.06,length-.48,.66),w*.72)
    pole(gilt,p(0,0,.55),p(0,0,.91),.31,n=16)
    for s in signs:
        for t in signs:
            q=p(4.43*s,4.3*t,.213)
            pole(gilt,q,q+d*.058,.48,n=10)
            pole(navy,q+d*.058,q+d*.1,.272,n=8)
            pole(gilt,q+d*.1,q+d*.146,.149,n=8)

def westminster():
    # Gothic ribs, alternating coursing and the panelled stonework of the shaft.
    box(shaded,0,0,-.49,15.1,15.1,1.91)
    box(sill,0,0,22.8,11.42,11.42,45.54)
    for z,w,h,m in [(.65,14.43,.42,stucco),(1.05,13.8,.44,sill),(8.41,12.55,.44,chalk),
                    (8.88,12.88,.46,sill),(42.3,12.55,.56,stucco),(42.91,13.07,.41,sill),
                    (43.39,13.58,.54,chalk),(44.07,13.99,.77,shaded),(44.67,14.28,.39,gilt),
                    (46.17,14.12,.45,sill),(46.8,14.74,.67,chalk),(47.63,13.47,1.02,stucco),
                    (48.31,13.25,.31,bronze),(48.77,13.89,.52,gilt),(60.,13.84,.4,gilt),
                    (60.45,13.63,.51,sill),(60.98,14.54,.53,stucco),(61.53,14.95,.57,gilt)]:
        box(m,0,0,z,w,w,h)
    box(navy,0,0,45.39,13.42,13.42,1.04)
    box(stucco,0,0,54.48,12.61,12.61,11.08)
    box(slate,0,0,64.6,12.15,12.15,5.76)
    for j in range(4):
        d,b=compass(j*tau/4)
        def page(x,y,z):return b*x+d*y+Z*z
        def blockpage(m,x,y,z,w,dep,h):block(m,page(x,y,z),b*w*.5,d*dep*.5,Z*h*.5)
        for x in rows(-4.31,4.31,6):
            blockpage(shaded,x,5.717,25.71,1.11,.19,31.04)
            blockpage(chalk,x-.63,5.87,25.58,.24,.41,32.65)
            for i in range(6):
                z=11.76+i*5.07
                blockpage(smoke,x,5.89,z,.69,.26,3.31)
                blockpage(bronze,x,6.05,z,.064,.084,3.31)
                for h in [-1.64,-.26,1.42]:
                    blockpage(stucco,x,6.06,z+h,.95,.12,.095)
                for s in signs:
                    beam(chalk,page(x+s*.48,6.04,z+1.67),page(x,6.04,z+2.22),.11)
        for x in rows(-4.24,4.24,4):
            blockpage(oak,x,5.85,4.16,1.14,.32,4.7)
            for s in signs:
                beam(stucco,page(x+s*.71,6.06,6.48),page(x,6.06,7.72),.27)
                blockpage(chalk,x+s*.72,5.99,4.26,.24,.39,4.84)
        for x in rows(-5.4,5.4,17):
            blockpage(gilt,x,6.77,45.36,.29,.2,.6)
            blockpage(stucco,x,6.06,64.01,.19,.47,4.87)
        for z in [62.41,64.18,65.85,66.72]:
            blockpage(gilt,0,6.09,z,11.96,.38,.17)
        for s in signs:
            blockpage(chalk,5.46*s,5.84,25.54,.85,.85,33.18)
            blockpage(stucco,5.86*s,5.72,5.17,1.25,1.09,8.3)
            blockpage(sill,5.76*s,6.4,54.42,.67,.67,11.31)
            blockpage(iron,5.78*s,6.82,54.42,.13,.25,11.26)
        clockface(d,b)
    for x in signs:
        for y in signs:
            for z,h,w,m in [(54,13.42,1.27,stucco),(61.04,.64,1.77,gilt),(64.26,5.85,.98,slate),(67.17,.62,1.14,gilt)]:
                box(m,6.17*x,6.17*y,z,w,w,h)
            taper(jade,6.17*x,6.17*y,67.3,72.38,1.24,.07)
            pole(gilt,(6.17*x,6.17*y,71.51),(6.17*x,6.17*y,73.81),.13,.064,6)
    taper(jade,0,0,67.13,78.02,13.4,6.44)
    for j in range(4):
        d,b=compass(j*tau/4)
        for x in rows(-1,1,8):
            beam(azure,(d+b*x)*6.74+Z*67.13,(d+b*x)*3.25+Z*78.1,.085)
        for x in (-.67,0,.67):
            a=(d+b*x)*5.92+Z*70.75
            block(navy,a,b*.44,d*.58,Z*.71)
            for s in signs:beam(gilt,a+.61*d+Z*.69+s*.52*b,a+.61*d+Z*1.36,.11)
    for z,w,h,m in [(67.35,13.7,.78,gilt),(77.78,7.56,.68,gilt),
                    (79.28,6.34,2.75,smoke),(80.66,6.93,.34,gilt),(81.12,7.47,.43,azure)]:
        box(m,0,0,z,w,w,h)
    for i in range(4):
        d,b=compass(i*tau/4)
        for x in rows(-3.12,3.12,7):
            pole(gilt,d*3.14+b*x+Z*77.9,d*3.14+b*x+Z*80.68,.102,n=6)
    taper(jade,0,0,81.17,91.14,7.19,.31)
    for x in signs:
        for y in signs:beam(bronze,(3.61*x,3.61*y,81.21),(.18*x,.18*y,91.11),.14)
    vase(gilt,0,0,90.74,[(0,.52),(.43,.34),(1.21,.44),(1.77,.26),(3.82,.026)],8)

export('BigBen',westminster,(47,-143,10),(0,0,43),72)

def pagoda():
    # Five progressively narrower roofs. Each of the four eaves turns upward
    # toward the corners. The rafter ends sit on woven sets of red brackets.
    for z,w,h,m in [(-.88,18,2.28,shaded),(.32,17.48,.28,stucco),(.56,16.32,.24,sill),
                    (.79,15.2,.24,chalk),(1.03,14.7,.25,sill),(1.34,13.28,.37,oak)]:
        box(m,0,0,z,w,w,h)
    for level in range(5):
        z=1.48+6.7*level
        e=10.46-.74*level
        core=e*.47
        box(oak,0,0,z+2.07,2*core,2*core,4.16)
        for dz,w,m,h in [(-.15,core+1.47,bark,.4),(.095,core+1.53,red,.19),
                         (3.51,core+.24,red,.35),(3.87,core+.58,chalk,.31),(4.1,core+.65,red,.24)]:
            box(m,0,0,z+dz,2*w,2*w,h)
        for face in range(4):
            d,b=compass(face*tau/4)
            def p(u,v,h):return d*v+b*u+Z*(z+h)
            def wall(m,u,v,h,w,l,ht):
                block(m,p(u,v,h),b*(w*.5),d*(l*.5),Z*(ht*.5))
            for j in range(5):
                x=(j-2)*core*.397
                wall(ivory,x,core+.043,1.89,core*.33,.125,2.48)
                wall(smoke,x,core+.13,1.86,core*.27,.125,1.94)
                for k in range(4):wall(oak,x+(k-1.5)*core*.062,core+.21,1.86,.051,.082,2.08)
                for h in [1.31,1.92,2.43]:wall(orange,x,core+.215,h,core*.298,.074,.056)
            for x in rows(-core,core,5):
                pole(red,p(x,core+.16,0),p(x,core+.16,3.68),.244,n=9)
                pole(bronze,p(x,core+.16,.14),p(x,core+.16,.43),.261,n=9)
                for i in range(3):
                    wall(red,x,core+.31+.47*i,3.97+.208*i,.48,.99,.59)
                    wall(orange,x,core+.54+.47*i,4.19+.19*i,1.05+.18*i,.32,.28)
                    wall(chalk,x,core+.59+.47*i,4.13+.19*i,.52,.28,.16)
            for h in [.29,.73,.92]:wall(red,0,core+1.42,h,2*core+3.55,.147,.146)
            for x in rows(-core-1.44,core+1.44,10):
                wall(red,x,core+1.42,.64,.14,.14,1.3)
                wall(gilt,x,core+1.42,1.28,.17,.17,.16)
            def roof(u,v,offset=0):
                w=e-(e-(.26 if level==4 else core*.85))*v
                return p(u*w,w,4.12+3.53*v**1.71+.92*abs(u)**4*(1-v)**.63+offset)
            for a,h in pairs(rows(-1,1,24)):
                for k,(v,w) in enumerate(pairs(rows(0,1,7))):
                    patch=lambda offset:[roof(a,v,offset),roof(h,v,offset),roof(h,w,offset),roof(a,w,offset)]
                    # UV order follows the face's local +X and -depth, yielding +Z.
                    geo(slate if k%3 else charcoal,patch(.14),[(0,1,2,3)])
                    geo(charcoal,patch(-.095),[(3,2,1,0)])
                beam(orange,roof(a,0,-.13),roof(h,0,-.13),.19,.28)
                beam(ivory,roof(a,0,-.265),roof(h,0,-.265),.09,.076)
                beam(red,roof(a,.012,-.28),roof(a,.66,-.57),.13,.17)
                if abs(a)>.98:
                    for v,w in pairs(rows(0,1,8)):
                        beam(marble,roof(a,v,.25),roof(a,w,.25),.28)
                    beam(slate,roof(a,.07,.22),roof(a,0,.64),.27)
                    pole(gilt,roof(a,0,-.26),roof(a,0,-.67),.068,.147,7)
                else:
                    for v,w in pairs(rows(0,1,4)):
                        beam(marble,roof(a,v,.164),roof(a,w,.164),.066)
    vase(gilt,0,0,35.21,[(0,.43),(.7,.88),(1.52,.43),(2.35,.51),(3.21,.28),(9.22,.142),(11.21,.044)],10)
    for i in range(9):
        z=38.57+.625*i
        w=1.29-i*.067
        pole(iron,(0,0,z),(0,0,z+.16),w,w*.52,n=15)
        pole(gilt,(0,0,z-.083),(0,0,z),w,n=15)
    oval(gilt,(0,0,44.7),(.37,.37,.48))
export('Pagoda',pagoda,(29,-76,5),(0,0,21),36.8)

def opera():
    # Broad sloping harbour podium. Lower apron, concert halls and office band.
    box(shaded,0,0,-1.5,113.8,65.8,4.32)
    box(stucco,0,0,.72,114,66,.3)
    box(sill,2,0,1.42,100,57.75,1.36)
    box(shaded,0,1,3.01,97.1,52,2.65)
    box(chalk,0,1,4.45,99,52.5,.42)
    box(smoke,0,1,5.99,95.5,49,2.77)
    box(stucco,0,1,7.45,98,50.33,.67)
    for s in signs:
        for x in rows(-46,46,52):
            pole(stucco,(x,1+s*24.63,4.44),(x,1+s*25.03,7.41),.106,n=6)
        for x in rows(-43,43,10):
            box(iron,x,1+s*25.18,3.21,6.79,.11,1.53)
            box(smoke,x,1+s*25.24,3.2,6.36,.09,1.27)
        for x in rows(-56,56,18):
            beam(charcoal,(x,s*31.92,.91),(x,s*31.92,1.62),.067)
        beam(charcoal,(-56,s*31.92,1.61),(56,s*31.92,1.61),.094)
    for i in range(16):
        box(stucco,-56+i*.57,0,.99+i*.215,.65,33,.28)
    for i in range(9):
        box(chalk,-21,-31.14+i*.68,1.08+i*.388,32.,.72,.41)
    def sail(x,y,length,width,height):
        z=7.68
        def shell(t,u):
            # The longitudinal ribs rise in arcs to a shared crown.
            a=abs(u)
            ridge=t*(2-t)
            ox=x+length*(t*(1-.43*a**1.39)-.098*a)
            oy=y+width*sin(u*pi*.5)*(.30+.72*t**.68)
            h=height*ridge*(1-a**1.45)
            return V((ox,oy,z+h))
        def curtain(u):
            return V((x+length*(.85-.34*abs(u)),y+width*sin(u*pi*.5)*1.01,z))
        for i,(a,b) in enumerate(pairs(rows(-1,1,18))):
            for j,(s,t) in enumerate(pairs(rows(0,1,10))):
                top=[shell(s,a),shell(t,a),shell(t,b),shell(s,b)]
                low=[v-Z*.29 for v in top]
                m=chalk if i in (1,16) else ivory
                # A curved tessellated shell with a recessed stone soffit.
                f=(0,1,2,3) if length>0 else (3,2,1,0)
                geo(m,top,[f])
                geo(stucco,low,[f[::-1]])
                if i==17:
                    beam(ivory,top[2],top[3],.31)
                if i==0:
                    beam(ivory,top[0],top[1],.31)
                if i==9:beam(ivory,top[0],top[1],.19)
            A,B,C,D=[shell(1,a),shell(1,b),curtain(b),curtain(a)]
            beam(ivory,A,B,.53)
            if i==17 or i==0:continue
            for k in range(4):
                v,w=k/4,(k+1)/4
                # Mirrored glass mullions fan toward the deck.
                post=[A.lerp(D,v),B.lerp(C,v),B.lerp(C,w),A.lerp(D,w)]
                geo(smoke,post,[(3,2,1,0) if length>0 else (0,1,2,3)])
                beam(iron,post[0],post[1],.091)
            beam(bronze,A,D,.108)
    for args in [(-44,11,23,11.7,15),(-32,11,28,13.2,27),(-16,11,34,13.6,38.5),
            (6,11,29,12.7,27.7),(43,11,-19,11.5,16.7),
            (-46,-12,21,10.9,12),(-34,-12,23,11.6,20.5),(-20,-12,29,12.2,26.8),
            (-1,-12,25,11.48,22.5),(31,-12,-17,10.96,14.4),(44,-12,-12,9.38,8.62)]:
        sail(*args)

def desert():
    # Stepped limestone courses leave an irregular silhouette at driving height.
    def pyramid(x,y,w,h,N,cap=0):
        for i in range(N-cap):
            a=w*(1-i/N);b=a-w*.45/N
            z=i*h/N
            m=pick([shaded,sill,sill,reed,sill])
            taper(m,x,y,z-.056,z+h/N,a,b)
            for k in range(4):
                d,t=compass(k*tau/4)
                def stone(u,v,z):return V((x,y,z))+d*v+t*u
                n=max(1,int(a/4.92))
                spans=[-a/2]+[(j+r(-.26,.26))*a/n-a/2 for j in range(1,n)]+[a/2]
                for A,B in pairs(spans):
                    start=stone((A+B)/2,a/2+r(-.13,.09),z+.49*h/N)
                    width=(B-A)*.497
                    tone=pick([sill,sill,sill,sill,sill,sill,sill,sill,stucco,shaded,reed])
                    # The facing blocks need only a front and a narrow exposed top.
                    v=width*t;dz=Z*(.472*h/N)
                    geo(tone,[start-v-dz,start+v-dz,start+v+dz,start-v+dz,
                           start-v+dz-d*.75,start+v+dz-d*.75],
                           [(0,1,2,3),(3,2,5,4)])
        if cap:taper(chalk,x,y,(N-cap)*h/N,h,w*cap/N,.44)
    box(shaded,0,0,-1.61,190,94.9,3.37)
    for x,y,w,h,n,cap in [(-53,3,75.6,48.5,41,0),(21.6,10.6,66.4,44.3,36,6),(73.1,13,34.31,22.06,22,0)]:
        pyramid(x,y,w,h,n,cap)
    for i in range(3):pyramid(54.03+i*13.1,-15.,11.14,7.39,8)
    for i in range(3):pyramid(-85.83+i*13.47,-41.36,10.23,6.82,7)
    # The small guardian lies between the causeway and the temple.
    x,y=-.23,-35
    def sandstone(x,y,z,w,d,h):box(pick([reed,hay,hay]),x,y,z,w,d,h)
    for s in signs:
        for i in range(3):sandstone(x+s*2.1,y-4.3,.29+i*.51,2.35-.19*i,12.13-.43*i,.57)
        oval(hay,(x+s*2.21,y+5.32,2.26),(2.56,3.91,2.21),10)
        for j in range(4):oval(reed,(x+s*2.09+.45*j-.66,y-10.35,.54),(.22,.74,.42),5)
    oval(hay,(x,y+2.76,2.22),(3.51,6.57,2.82),12)
    oval(hay,(x,y-1.15,4.71),(3.17,3.23,3.),12)
    oval(hay,(x,y-2.68,8.51),(2.11,1.82,2.96),12)
    oval(reed,(x,y-2.11,10.43),(2.67,2.24,1.05),10)
    for s in signs:
        prism(reed,[(x+s*1.45,y-3.8,9.88),(x+s*2.8,y-3.65,10.47),(x+s*3.26,y-3.39,6.77),(x+s*1.35,y-3.69,5.71)],(0,2.92,0))
        beam(bark,(x+s*.26,y-4.41,9.23),(x+s*1.33,y-4.09,9.32),.13)
    oval(sill,(x,y-4.49,8.86),(.39,.39,.69),6)
    for i in range(68):
        px,py=r(-93,93),r(-45,45)
        if abs(px)<7.6 and py<-29:continue
        for j in range(3):sandstone(px,py,.42+j*.66,r(3,7)-.86*j,r(2.8,4.9)-.65*j,.72)

export('Sydney',opera,(66,-163,23),(0,0,19),142)
export('Giza',desert,(35,-257,51),(0,0,14),239)

def sheet():
    sc=bpy.context.scene
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    sc.world=bpy.data.worlds.new('Paper')
    sc.world.color=(.046,.052,.056)
    sc.render.engine='CYCLES'
    sc.cycles.samples=1
    sc.cycles.use_denoising=False
    sc.view_settings.look='None'
    sc.view_settings.view_transform='Standard'
    sc.view_settings.exposure=0
    sc.render.resolution_x=2316
    sc.render.resolution_y=1556
    for k,name in enumerate(['Pisa','BigBen','Pagoda','Colosseum','Sydney','Giza']):
        path=review/(name+'.png')
        if not path.exists():continue
        mat=bpy.data.materials.new(name+' preview')
        mat.use_nodes=True
        tree=mat.node_tree
        img=tree.nodes.new('ShaderNodeTexImage')
        img.image=bpy.data.images.load(str(path))
        img.interpolation='Closest'
        emit=tree.nodes.new('ShaderNodeEmission')
        tree.links.new(img.outputs[0],emit.inputs[0])
        tree.links.new(emit.outputs[0],tree.nodes.get('Material Output').inputs[0])
        bpy.ops.mesh.primitive_plane_add(size=1,location=((k%3-1)*7.72,2.52 if k<3 else -5.26,0))
        obj=bpy.context.object
        obj.scale=(img.image.size[0]*.01,img.image.size[1]*.01,1)
        obj.data.materials.append(mat)
    bpy.ops.object.camera_add(location=(0,0,26))
    cam=sc.camera=bpy.context.object
    cam.data.type='ORTHO';cam.data.ortho_scale=23.16
    sc.render.image_settings.file_format='JPEG';sc.render.image_settings.quality=95
    sc.render.filepath=str(CHECK/'Wonders.jpg')
    bpy.ops.render.render(write_still=True)
if checking:
    sheet()
    tmp.cleanup()
