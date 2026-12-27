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
scene['Changes']='MISTLINE course layout: 2.482 km race-only surface with broad turns and 15 sector locations. CC BY-SA 4.0. See Web/campus/NOTICE.md.'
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
carbon=paint('Deck | 竞速路面',(.036,.055,.084))
def addmesh(name,v,f,m):
    data=bpy.data.meshes.new(name)
    data.from_pydata(v,[],f);data.update();data.materials.append(m)
    o=bpy.data.objects.new(name,data);overlay.objects.link(o)
    layer=data.color_attributes.new(name='Track paint',type='BYTE_COLOR',domain='CORNER')
    for col in layer.data:col.color=m.diffuse_color
    return o
for side in (-1,1):
    v=[];f=[]
    for i,p in enumerate(P):
        r=R[i]*side
        for w in [-.14,0]:
            v.append(p+r*(route['widths'][i]+w)+Vector((0,0,.019)))
        a=i*2;b=(a+2)%(n*2)
        face=[a,a+1,b+1,b]
        f.append(face if side>0 else face[::-1])
    addmesh('安全线 L' if side<0 else '安全线 R',v,f,lime)
v=[];f=[]
for i,p in enumerate(P):
    a=2*i;b=(a+2)%(2*n)
    for side in [-1,1]:v.append(p+side*R[i]*route['widths'][i])
    f.append((a,a+1,b+1,b))
deck=addmesh('云谷 GP • 比赛路面',v,f,carbon)
solid=deck.modifiers.new('Surface thickness','SOLIDIFY')
solid.thickness=.18
# The original scenery stays in the file. Place encroaching movable props
# in a separate collection so the unmodified layout can be inspected too.
obstacles=bpy.data.collections.new('原校园 • 赛时移开的树木和设施')
scene.collection.children.link(obstacles)
cell=10
grid={}
for i,p in enumerate(P):
    grid.setdefault((int(p.x//cell),int(p.y//cell)),[]).append(i)
def blocked(i,x,y,margin):
    j=(i+1)%n
    dx=P[j].x-P[i].x;dy=P[j].y-P[i].y
    dw=route['widths'][j]-route['widths'][i]
    r=route['widths'][i]+margin
    ax=x-P[i].x;ay=y-P[i].y
    t=max(0,min(1,(ax*dx+ay*dy+r*dw)/(dx*dx+dy*dy-dw*dw)))
    return (ax-dx*t)**2+(ay-dy*t)**2 <= (r+dw*t)**2
for ob in list(scene.objects):
    if ob.type!='MESH' or 'draft' not in ob.name:continue
    x,y,_=ob.matrix_world.translation
    a=int(x//cell);b=int(y//cell)
    margin=.65 if ob.name.startswith(('Bollard','Timber')) else 1.3
    if any(blocked(i,x,y,margin)
           for j in range(a-1,a+2) for k in range(b-1,b+2) for i in grid.get((j,k),[])):
        for c in list(ob.users_collection):c.objects.unlink(ob)
        obstacles.objects.link(ob)
obstacles.hide_viewport=obstacles.hide_render=True
print('Race-only hidden props',len(obstacles.objects))
curve=bpy.data.curves.new(f"{route['length']:.0f} m • Centreline",'CURVE')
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
