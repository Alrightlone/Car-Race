"""Blender look development, reading the same coordinates and geometry as the Unity project.
Usage: Blender -b --factory-startup -P Art/Tools/showcase.py -- 40 rain 1600 12"""
from pathlib import Path
import bpy,sys,struct,json,math
import numpy as np
from mathutils import Vector as V, Euler, Matrix
root=Path(__file__).resolve().parents[2]
src=root/'Assets/Resources'
path=root/'Art/Checks'
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
s=float(args[0]) if args else 22
mode=args[1] if len(args)>1 else 'rain'
size=int(args[2]) if len(args)>2 else 1280
samples=int(args[3]) if len(args)>3 else 10
rain=mode=='rain'; snow=mode=='snow'
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
bpy.context.preferences.filepaths.save_version=0
scene.render.engine='CYCLES'
scene.cycles.samples=samples
scene.cycles.use_denoising=True
scene.cycles.max_bounces=4
scene.cycles.transparent_max_bounces=28
scene.render.resolution_percentage=100
scene.render.resolution_x=size
scene.render.resolution_y=round(size*9/16)
scene.render.image_settings.file_format='JPEG'
scene.render.image_settings.quality=96
scene.view_settings.look='AgX - Medium High Contrast'
scene.view_settings.exposure=-.35 if rain else -.3
scene.world=bpy.data.worlds.new('Stratus')
scene.world.use_nodes=True
t=scene.world.node_tree
def image(n):
    return bpy.data.images.load(str(src/'Textures'/n),check_existing=True)
env=t.nodes.new('ShaderNodeTexEnvironment')
env.image=image('Overcast.hdr' if snow or rain else 'Dawn.hdr')
t.links.new(env.outputs[0],t.nodes['Background'].inputs[0])
t.nodes['Background'].inputs['Strength'].default_value=.79 if rain else .92
def rgb(s):
    return tuple((int(s[i:i+2],16)/255)**2.2 for i in (0,2,4))+(1,)
def node(t,name):
    return t.nodes.new('ShaderNode'+name)
def tex(t,f,linear=False):
    a=node(t,'TexImage');a.image=image(f+'.jpg')
    if linear:a.image.colorspace_settings.name='Non-Color'
    return a.outputs[0]
def material(info):
    key=info['id']
    m=bpy.data.materials.new('Pass.'+key);m.use_nodes=True
    t=m.node_tree;link=t.links.new
    b=t.nodes.get('Principled BSDF').inputs
    b['Base Color'].default_value=rgb(info['color'])
    b['Roughness'].default_value=info['rough']
    b['Metallic'].default_value=info['metal']
    b['Emission Color'].default_value=rgb(info['color'])
    b['Emission Strength'].default_value=info['lit']
    matname={'Road':'Tarmac','Gravel':'Gravel','Hills':'Meadow','Peaks':'Cliff','Pavers':'Pavers'}.get(key)
    if key in ['Road','Hills','Gravel'] and snow:matname='Frost'
    if matname:
        mix=node(t,'MixRGB');mix.blend_type='MULTIPLY';mix.inputs[0].default_value=1
        link(tex(t,matname),mix.inputs[1])
        f=.38 if (rain and key=='Road') else .79 if not snow or key=='Road' else 1.8
        mix.inputs[2].default_value=(f,f,f,1)
        link(mix.outputs[0],b['Base Color'])
        normal=node(t,'NormalMap');normal.inputs[0].default_value=.22 if rain else .56
        link(tex(t,matname+'N',True),normal.inputs[1]);link(normal.outputs[0],b['Normal'])
        mult=node(t,'Math');mult.operation='MULTIPLY'
        link(tex(t,matname+'R',True),mult.inputs[0]);mult.inputs[1].default_value=.58 if rain else .95
        link(mult.outputs[0],b['Roughness'])
    if key in ['Road','Pavers','Gravel','Stripe','Yellow','Lake'] and (rain or key=='Lake'):
        noise=node(t,'TexNoise');noise.inputs['Scale'].default_value=.37 if key!='Lake' else 1.8
        noise.inputs['Detail'].default_value=5
        link(node(t,'TexCoord').outputs['Object'],noise.inputs[0])
        ramp=node(t,'ValToRGB')
        ramp.color_ramp.elements[0].position=.398;ramp.color_ramp.elements[0].color=(.028,.028,.028,1)
        ramp.color_ramp.elements[1].position=.614;ramp.color_ramp.elements[1].color=(.38,.38,.38,1)
        link(noise.outputs['Fac'],ramp.inputs[0])
        link(ramp.outputs[0],b['Coat Roughness'])
        b['Coat Weight'].default_value=1
        if key=='Lake':
            bump=node(t,'Bump');bump.inputs['Strength'].default_value=.19;bump.inputs['Distance'].default_value=.07
            link(noise.outputs['Fac'],bump.inputs['Height']);link(bump.outputs[0],b['Normal'])
    if key=='Hills' and not snow:
        rock=node(t,'MixRGB')
        link(mix.outputs[0],rock.inputs[1]);link(tex(t,'Cliff'),rock.inputs[2])
        sep=node(t,'SeparateXYZ');link(node(t,'NewGeometry').outputs['Normal'],sep.inputs[0])
        rng=node(t,'MapRange');rng.inputs['From Min'].default_value=.97;rng.inputs['From Max'].default_value=.59
        link(sep.outputs['Z'],rng.inputs[0]);link(rng.outputs[0],rock.inputs[0]);link(rock.outputs[0],b['Base Color'])
    return m
mats={a['id']:material(a) for a in json.loads((src/'Palette.json').read_text())['items'] if '_' not in a['id']}
route=json.loads((src/'Route.json').read_text())
points=route['points']
def pt(val):
    f=val/route['step'];i=math.floor(f)
    def v(i):
        p=points[i%len(points)];return V([p['x'],p['z'],p['y']])
    return v(i).lerp(v(i+1),f-i)
forward=(pt(s+1)-pt(s-1)).normalized()
right=V([forward.y,-forward.x,0]).normalized()
origin=pt(s)+right*1.42
with (src/'Valley.bytes').open('rb') as f:
    assert f.read(4)==b'MLV1'
    while key:=f.read(1):
        name=f.read(key[0]).decode()
        n,j=struct.unpack('<ii',f.read(8))
        verts=np.frombuffer(f.read(n*12),'<f4').reshape(n,3)[:,[0,2,1]].copy()
        uv=np.frombuffer(f.read(n*8),'<f4').reshape(n,2)
        tris=np.frombuffer(f.read(j*4),'<i4').reshape(-1,3)[:,::-1].copy()
        if name not in ['Peaks','Lake'] and np.linalg.norm(verts.mean(axis=0)-origin)> (1200 if name=='Hills' else 540):continue
        me=bpy.data.meshes.new(name)
        me.vertices.add(n);me.vertices.foreach_set('co',verts.ravel())
        me.loops.add(j);me.loops.foreach_set('vertex_index',tris.ravel())
        me.polygons.add(j//3);me.polygons.foreach_set('loop_start',np.arange(j//3,dtype=np.int32)*3)
        me.update()
        me.uv_layers.new().data.foreach_set('uv',uv[tris.ravel()].ravel())
        if name in ['Hills','Road','Peaks','Gravel']:me.polygons.foreach_set('use_smooth',np.ones(j//3,dtype=bool))
        me.materials.append(mats[name])
        ob=bpy.data.objects.new(name,me);scene.collection.objects.link(ob)
print('Imported road',flush=True)
for key in ['Pine','Oak','Rock','Grass','Eiffel','Arc','Westlake','Shops','Hemudu']:
    model=src/'Art'/(key+'.fbx')
    if not model.exists(): continue
    old=set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=str(model),use_anim=False)
    items=[ob for ob in bpy.data.objects if ob not in old and ob.type=='MESH']
    coll=bpy.data.collections.new(key)
    for ob in items:
        for c in list(ob.users_collection):c.objects.unlink(ob)
        coll.objects.link(ob)
        for m in ob.data.materials:
            if not m or not m.use_nodes:continue
            t=m.node_tree
            b=t.nodes.get('Principled BSDF')
            if not b:continue
            if m.name.startswith('Build_Lit'):
                b.inputs['Emission Strength'].default_value=3.2
                b.inputs['Emission Color'].default_value=rgb('ffd89f')
            if m.name.startswith(('PineLeaf','OakLeaf','GrassBlade')):
                inp=b.inputs['Alpha']
                if inp.links:
                    a=node(t,'Math');a.operation='GREATER_THAN';a.inputs[1].default_value=.36
                    t.links.new(inp.links[0].from_socket,a.inputs[0]);t.links.new(a.outputs[0],inp)
                if b.inputs['Base Color'].links:
                    color=b.inputs['Base Color'].links[0].from_socket
                    t.links.new(color,b.inputs['Emission Color'])
                    b.inputs['Emission Strength'].default_value=.078
                    if snow:
                        layer=node(t,'MixRGB');layer.inputs[0].default_value=.47;layer.inputs[2].default_value=(.61,.73,.82,1)
                        t.links.new(color,layer.inputs[1]);t.links.new(layer.outputs[0],b.inputs['Base Color'])
    for p in route['props']:
        if p['id']!=key:continue
        at=V((p['x'],p['z'],p['y']))
        if (at-origin).length>dict(Grass=67,Rock=220,Pine=500,Oak=420).get(key,1100):continue
        ob=bpy.data.objects.new(key,None);ob.instance_type='COLLECTION';ob.instance_collection=coll
        ob.location=at;ob.rotation_euler.z=math.pi-math.radians(p['yaw']);ob.scale=(p['scale'],)*3
        scene.collection.objects.link(ob)
print('Imported scenery',flush=True)
with bpy.data.libraries.load(str(root/'Art/Car.blend'),link=False) as (incoming,loaded):
    loaded.objects=incoming.objects
for ob in loaded.objects:
    if ob.type!='MESH':continue
    scene.collection.objects.link(ob)
bpy.context.view_layer.update()
for ob in loaded.objects:
    if ob.type!='MESH':continue
    transform=Matrix.Translation(origin+V((0,0,.008)))@forward.to_track_quat('-Y','Z').to_matrix().to_4x4()
    if ob.name.startswith('Wheel'):assert ob.matrix_world.translation.length>1.5,ob.name
    ob.matrix_world=transform@ob.matrix_world
bpy.ops.object.light_add(type='SUN',location=(0,0,200))
sun=bpy.context.object
sun.rotation_euler=(.82,-.77,.4)
sun.data.energy=.37 if rain else .76 if snow else 2.8
sun.data.angle=.26 if rain else .042
sun.data.color=(1,.79,.61) if not rain else (.8,.87,1)
bpy.ops.object.camera_add()
cam=scene.camera=bpy.context.object
cam.data.clip_end=4600
cam.location=origin-forward*7.75+V((0,0,2.18))+right*(.74 if rain else -1.74)
aim=origin+forward*9+V((0,0,1.16))
cam.rotation_euler=(aim-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.lens=26.7
if 'tower' in args:
    cam.location=origin-forward*8.15+V((0,0,1.19))-right*1.55
    aim=origin+forward*9+V((0,0,5.38))+right*2.9
    cam.rotation_euler=(aim-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.lens=20.1
if 'campus' in args or 'ruins' in args:
    side=1 if 'campus' in args else -1
    cam.location=origin-forward*6.75+V((0,0,1.61))+right*(4.38*side)
    aim=origin+forward*4.7+V((0,0,1.84))-right*(7.92*side)
    cam.rotation_euler=(aim-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.lens=24
if rain or snow:
    r=np.random.default_rng(42)
    bpy.context.view_layer.update()
    mw=cam.matrix_world
    verts=[];faces=[]
    for idx in range(2050 if snow else 1650):
        d=r.uniform(1.5,42)**1.03
        a=V((r.uniform(-.74,.74)*d,r.uniform(-.42,.42)*d,-d))
        if (mw@a).z < origin.z-.25:continue
        if snow:
            wide=r.uniform(.002,.018)*(.55+.07*d)
            long=wide*r.uniform(1.07,2.03)
        else:
            wide=.00039*d
            long=r.uniform(.003,.012)*d
        wind=.21 if rain else r.normal(.15,.41)
        count=7 if snow else 4
        j=len(verts)
        for k in range(count):
            angle=math.pi*2*k/count
            verts.append(mw@(a+V((math.cos(angle)*wide+math.sin(angle)*long*wind,math.sin(angle)*long,0))))
        faces.append(tuple(range(j,j+count)))
    geo=bpy.data.meshes.new('Falling moisture');geo.from_pydata(verts,[],faces);geo.update()
    flakes=bpy.data.objects.new('Precipitation',geo);scene.collection.objects.link(flakes)
    flakes.visible_shadow=False;flakes.visible_glossy=False;flakes.visible_diffuse=False
    m=bpy.data.materials.new('Water drops');m.use_nodes=True
    t=m.node_tree
    e=node(t,'Emission');e.inputs[0].default_value=(.66,.81,1,1);e.inputs[1].default_value=1.3
    trans=node(t,'BsdfTransparent');mix=node(t,'MixShader');mix.inputs[0].default_value=.7 if snow else .14
    t.links.new(trans.outputs[0],mix.inputs[1]);t.links.new(e.outputs[0],mix.inputs[2])
    t.links.new(mix.outputs[0],t.nodes['Material Output'].inputs[0]);geo.materials.append(m)

# Depth haze and glare based on the rendered geometry.
scene.view_layers[0].use_pass_mist=True
ms=scene.world.mist_settings
ms.start=6;ms.depth=350 if rain else 200 if snow else 980;ms.falloff='LINEAR' if 'tower' in args else 'INVERSE_QUADRATIC'
scene.use_nodes=True;t=scene.node_tree;t.nodes.clear()
layers=t.nodes.new('CompositorNodeRLayers')
mix=t.nodes.new('CompositorNodeMixRGB')
mix.inputs[2].default_value=(.56,.69,.83,1) if rain else (.91,.95,1,1)
fac=t.nodes.new('CompositorNodeMath');fac.operation='MULTIPLY';fac.inputs[1].default_value=.82 if snow else .65
t.links.new(layers.outputs['Mist'],fac.inputs[0]);t.links.new(fac.outputs[0],mix.inputs[0]);t.links.new(layers.outputs['Image'],mix.inputs[1])
glow=t.nodes.new('CompositorNodeGlare');glow.glare_type='FOG_GLOW';glow.quality='HIGH'
t.links.new(mix.outputs[0],glow.inputs[0]);t.links.new(glow.outputs[0],t.nodes.new('CompositorNodeComposite').inputs[0])
scene.render.filepath=str(path/f'{mode}-{int(s)}.jpg')
if 'out' in args:scene.render.filepath=str(root/'Preview'/(args[args.index('out')+1]+'.jpg'))
if 'save' in args:
    bpy.ops.wm.save_as_mainfile(filepath=str(root/'Art/Mistline.blend'),compress=True,relative_remap=True)
bpy.ops.render.render(write_still=True)
