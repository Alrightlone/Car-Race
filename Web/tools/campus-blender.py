"""Blender 4.5 inspection scene for the Yungu course. Run from the repository.
blender -b --factory-startup --python-exit-code 1 -P Web/tools/campus-blender.py
The GLB remains in the original metre frame. Only overlay geometry is new.
"""
from pathlib import Path
import json, math, bpy
from mathutils import Vector
base=Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
scene.name='Yungu • MISTLINE'
bpy.context.preferences.filepaths.save_version=0
bpy.ops.import_scene.gltf(filepath=str(base/'campus/campus.glb'))
print('Campus meshes',len(bpy.data.meshes))
assert len(bpy.data.meshes)>=190
scene['Source']='Open Campus 3D · Yungu Campus | CC BY-SA 4.0 | © OpenStreetMap contributors ODbL 1.0'
scene['Model']='https://github.com/Tesla-SHT/westlake-yungu-3d/tree/06ec68f16b677fafffaa212f86143764e2c42039'
scene['Changes']='MISTLINE course layout: measured edge markers, 15 sector locations, 53.9 m removable crossing. CC BY-SA 4.0. See Web/campus/NOTICE.md.'
overlay=bpy.data.collections.new('MISTLINE • 云谷环线')
scene.collection.children.link(overlay)
inspection=bpy.data.collections.new('地标和机位')
scene.collection.children.link(inspection)
route=json.loads((base/'campus/route.json').read_text())
P=[Vector((x,-z,y)) for x,y,z in route['points']]
n=len(P)
R=[]
for i in range(n):
    t=P[(i+1)%n]-P[i-1]
    R.append(Vector((t.y,-t.x,0)).normalized())
def paint(name,rgb):
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*rgb,1.)
    return m
lime=paint('Circuit | 安全线',(.64,1.,.04))
carbon=paint('Deck | 临时路垫',(.036,.055,.084))
def addmesh(name,v,f,m):
    data=bpy.data.meshes.new(name)
    data.from_pydata(v,[],f);data.update();data.materials.append(m)
    o=bpy.data.objects.new(name,data);overlay.objects.link(o)
    return o
for side in (-1,1):
    v=[];f=[]
    for i,p in enumerate(P):
        r=R[i]*side
        for w in [-.14,0]:
            v.append(p+r*(route['widths'][i]+w)+Vector((0,0,.115)))
        a=i*2;b=(a+2)%(n*2)
        face=[a,a+1,b+1,b]
        f.append(face if side>0 else face[::-1])
    addmesh('安全线 L' if side<0 else '安全线 R',v,f,lime)
v=[];f=[]
for i,p in enumerate(P):
    if not (route['connection'][0]<=i*route['step']<=route['connection'][1]):continue
    a=len(v)
    for side in [-1,1]:v.append(p+side*R[i]*route['widths'][i]+Vector((0,0,.021)))
    if a:f.append((a-2,a-1,a+1,a))
addmesh('东岸 • 临时路垫',v,f,carbon)
curve=bpy.data.curves.new('2678 m • Centreline','CURVE')
curve.dimensions='3D';curve.path_duration=2880
curve.bevel_depth=.032;curve.materials.append(lime)
spline=curve.splines.new('POLY');spline.points.add(n-1)
for i,p in enumerate(P):spline.points[i].co=(*p.xy,p.z+.065,1)
spline.use_cyclic_u=True
obj=bpy.data.objects.new('赛道中心线 • Closed path',curve);overlay.objects.link(obj)
for i,st in enumerate(route['sections']):
    o=bpy.data.objects.new('%02d  %s  ·  %s m'%(i+1,st['name'],st['at']),None)
    o.empty_display_type='CIRCLE';o.empty_display_size=1.4;o.show_name=True
    o.location=P[round(st['at']/route['step'])]+Vector((0,0,.3));inspection.objects.link(o)
for name,eye,target in [('鸟瞰',(95,-730,870),(70,-88,0)),('学术环机位',(0,114,2.5),(27,109,2)),('南门',(-5.65,-527,1.7),(-5.65,-486,4.7))]:
    data=bpy.data.cameras.new(name)
    o=bpy.data.objects.new(name,data);inspection.objects.link(o)
    data.clip_end=5000;data.lens=32
    o.location=eye;o.rotation_euler=(Vector(target)-Vector(eye)).to_track_quat('-Z','Y').to_euler()
    if name=='鸟瞰':scene.camera=o
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            space=area.spaces.active
            space.shading.type='SOLID';space.shading.color_type='VERTEX'
            space.clip_end=6000
            space.region_3d.view_perspective='CAMERA'
bpy.ops.object.select_all(action='DESELECT')
overlay.objects.get('赛道中心线 • Closed path').select_set(True)
bpy.context.view_layer.objects.active=obj
bpy.ops.wm.save_as_mainfile(filepath=str(base/'design/Yungu.blend'),compress=True,relative_remap=True)
