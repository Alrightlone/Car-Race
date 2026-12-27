"""Three.js r180 Ferrari 458 Italia by vicent091036, CC BY 4.0.
Blender 4.5.3: blender -b --factory-startup -P Web/tools/italia.py -- path/to/ferrari.glb
Source: https://raw.githubusercontent.com/mrdoob/three.js/r180/examples/models/gltf/ferrari.glb
"""
import bpy,sys
from mathutils import Vector,Matrix
from pathlib import Path
from collections import defaultdict
source=Path(sys.argv[-1]).resolve()
target=Path(__file__).resolve().parents[1]/'assets/car4.glb'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(source))
scene=bpy.context.scene
bpy.context.view_layer.update()
val={}
def material(k,tone,metal=.0,roughness=.48,strength=0):
    mat=bpy.data.materials.new('Car_'+k)
    col=tuple((int(tone[i:i+2],16)/255)**2.2 for i in (0,2,4))+(1,)
    mat.use_nodes=True
    shader=mat.node_tree.nodes.get('Principled BSDF').inputs
    mat.diffuse_color=shader['Base Color'].default_value=col
    shader['Metallic'].default_value=metal
    shader['Roughness'].default_value=roughness
    if strength:
        shader['Emission Color'].default_value=col
        shader['Emission Strength'].default_value=strength
    val[k]=mat
material('Paint','ef1018',.42,.18)
material('Accent','33181a',.11,.42)
material('Alloy','b5b8bb',.82,.23)
material('Carbon','16181b',.38,.33)
material('Steel','5b5e62',.74,.43)
material('Chrome','b7c2c9',.86,.13)
material('Black','0c0e11',.12,.5)
material('Glass','142332',.4,.12)
for key,color,opacity in [('Lens','6f7c8e',.15),('Ruby','b21b19',.28)]:
    material(key,color,.18,.10)
    mat=val[key]
    mat.node_tree.nodes.get('Principled BSDF').inputs['Alpha'].default_value=opacity
    mat.surface_render_method='BLENDED'
    mat.use_backface_culling=True
material('Rubber','25262a',0,.58)
material('Indicator','ef6213',.18,.19,.62)
material('Tail','e71106',.32,.19,1.52)
material('Stop','9e0807',.3,.23,.13)
material('LED','e4f6ff',.32,.08,2.9)
material('Badge','ffc51f',.22,.23)
material('Interior','16161c',.05,.58)
material('Caliper','f0b418',.32,.34)
matByName=dict(body='Paint',grills='Black',glass='Glass',lights_red='Tail',plastic_gray='Black',metal='Steel',
  lights='LED',leds='LED',leather='Interior',interior_light='Carbon',chrome='Chrome',carpet='Interior',
  carbon_fibre_trim='Carbon',brakes='Stop',interior_dark='Interior',blue='Glass',wipers='Rubber',
  yellow_trim='Badge',trim='Accent',wheel='Alloy',tire='Rubber',centre='Badge',brake='Steel',nuts='Chrome')
def bound(obj):
    vertices=[obj.matrix_world@Vector(c) for c in obj.bound_box]
    return [[min(vec[i] for vec in vertices) for i in range(3)],[max(vec[i] for vec in vertices) for i in range(3)]]
wheels={ob.name:ob for ob in scene.objects if ob.name in ('wheel_fl','wheel_fr','wheel_rl','wheel_rr')}
assert len(wheels)==4,tuple(wheels.keys())
groups={}
for key,obj in wheels.items():
    print('WHEEL',key,tuple(obj.matrix_world.translation))
    groups[key]=('Wheel'+key[-2:].upper(),obj.matrix_world.translation.copy())
groups['body']=('Body',Vector((0,0,0)))
models=defaultdict(list)
others=[]
for o in list(scene.objects):
    if o.type!='MESH':
        others.append(o); continue
    name=o.name.split('.')[0]
    if name=='carpet':
        others.append(o);continue
    parent=o.parent
    while parent and parent.name not in wheels:parent=parent.parent
    key=parent.name if parent else 'body'
    mat=matByName.get(name,'Alloy' if name.startswith('rim') else 'Carbon')
    m=o.matrix_world.copy()
    if name in ('leds','lights','lights_red','brakes','body','glass','tire'):
        print('BOUNDS',name,[[round(a,3) for a in row] for row in bound(o)])
    o.parent=None;o.matrix_world=Matrix.Identity(4)
    o.data=o.data.copy()
    o.data.transform(Matrix.Translation(-groups[key][1])@m)
    o.data.materials.clear()
    o.data.materials.append(val[mat])
    if name=='glass':
        # The source uses one material for glazing and both lighting covers.
        o.data.materials.append(val['Lens'])
        o.data.materials.append(val['Ruby'])
        for poly in o.data.polygons:
            if poly.center.y>1.25:poly.material_index=1
            elif poly.center.y< -1.67 and poly.center.z>.6:poly.material_index=2
    if name=='lights_red':
        # A red cover on top of a separate, animated inner brake assembly.
        o.data.materials.append(val['Ruby'])
        o.data.materials.append(val['Carbon'])
        for poly in o.data.polygons:
            if poly.center.y>-.5:poly.material_index=2
            elif poly.center.z>.74:poly.material_index=1
    models[key].append(o)
for o in others:
    bpy.data.objects.remove(o,do_unlink=True)
for key,items in models.items():
    bpy.ops.object.select_all(action='DESELECT')
    for item in items:item.select_set(True)
    bpy.context.view_layer.objects.active=items[0]
    bpy.ops.object.join()
    obj=bpy.context.object
    obj.name=groups[key][0]
    obj.location=groups[key][1]
    bpy.context.view_layer.update()
    print('PART',obj.name,len(obj.data.polygons))
bpy.ops.export_scene.gltf(filepath=str(target),export_format='GLB',export_yup=True,export_animations=False,export_texcoords=False,export_image_format='NONE',export_copyright='Ferrari 458 Italia by vicent091036, CC BY 4.0. Converted and adapted for Mistline.')
