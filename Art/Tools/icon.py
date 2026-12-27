"""Render the original Vesper GT as a 1024 px RGBA application icon in Blender 4.5.
blender -b --factory-startup --python-exit-code 1 -P Art/Tools/icon.py
"""
import bpy
import numpy as np
from math import radians
from pathlib import Path
from mathutils import Vector, Quaternion

root=Path(__file__).resolve().parents[2]
bpy.ops.wm.open_mainfile(filepath=str(root/'Art/Car.blend'))
scene=bpy.context.scene
scene.render.engine='CYCLES'
scene.cycles.samples=17
scene.cycles.max_bounces=5
scene.cycles.use_denoising=True
scene.render.resolution_x=scene.render.resolution_y=1024
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'
scene.render.image_settings.color_mode='RGBA'
scene.render.filepath=str(root/'Art/MistlineIcon.png')
scene.view_settings.look='AgX - Medium High Contrast'
scene.view_settings.exposure=-.42
scene.render.film_transparent=True
for name,power,c in [('Car_LED',39,(.35,.77,1,1)),('Car_Amber',8,(1,.18,.01,1))]:
    bsdf=bpy.data.materials[name].node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Emission Strength'].default_value=power
    bsdf.inputs['Emission Color'].default_value=c
paint=bpy.data.materials['Car_Paint'].node_tree.nodes.get('Principled BSDF')
paint.inputs['Base Color'].default_value=(.97,.060,.008,1)
paint.inputs['Coat Weight'].default_value=.96
paint.inputs['Metallic'].default_value=.28
paint.inputs['Roughness'].default_value=.24
glass=bpy.data.materials['Car_Glass'].node_tree.nodes.get('Principled BSDF')
glass.inputs['Transmission Weight'].default_value=.08
glass.inputs['Coat Weight'].default_value=.42

# Recess the rear-view mirror into the tinted upper windscreen for this overhead shot.
canopy=bpy.data.objects['Canopy'].data
for v in canopy.vertices:
    x,y,z=v.co
    if abs(x)<.02 and -.493<y<-.466 and 1.172<z<1.19:
        v.co.z-=.056
canopy.update()

def point(o,at):
    o.rotation_euler=(Vector(at)-o.location).to_track_quat('-Z','Y').to_euler()

# Frame the car by its actual perspective silhouette, leaving space for the icon edge.
bpy.ops.object.camera_add(location=(1.79,-5.46,3.73))
cam=scene.camera=bpy.context.object
point(cam,(0,-.45,.66))
cam.rotation_euler=(cam.rotation_euler.to_quaternion()@Quaternion((0,0,1),radians(6))).to_euler()
bpy.context.view_layer.update()
projected=[]
for obj in scene.objects:
    if obj.type!='MESH':continue
    mat=np.array(cam.matrix_world.inverted()@obj.matrix_world,dtype=np.float64)
    pos=np.empty(len(obj.data.vertices)*3,dtype=np.float32)
    obj.data.vertices.foreach_get('co',pos)
    xyz=pos.reshape((-1,3))@mat[:3,:3].T+mat[:3,3]
    projected.append(xyz[:,:2]/-xyz[:,2:3])
verts=np.vstack(projected)
lo=verts.min(axis=0)
hi=verts.max(axis=0)
scale=.882/(hi-lo).max()
cam.data.lens=cam.data.sensor_width*scale
cam.data.shift_x,cam.data.shift_y=(lo+hi)*.5*scale
print('Car frame', (hi-lo)*scale, flush=True)

# Nighttime runway. Parallel embedded lights reflect across the wet floor.
scene.world=bpy.data.worlds.new('Cobalt')
scene.world.use_nodes=True
t=scene.world.node_tree
env=t.nodes.new('ShaderNodeTexEnvironment')
env.image=bpy.data.images.load(str(Path(bpy.utils.resource_path('LOCAL'))/'datafiles/studiolights/world/studio.exr'))
mix=t.nodes.new('ShaderNodeMixRGB')
mix.blend_type='MULTIPLY'
mix.inputs[0].default_value=1
mix.inputs[2].default_value=(.44,.65,1.,1)
t.links.new(env.outputs[0],mix.inputs[1])
t.links.new(mix.outputs[0],t.nodes['Background'].inputs[0])
t.nodes['Background'].inputs['Strength'].default_value=.36
def plane(name,pos,x,y,color,metal,rough,emission):
    bpy.ops.mesh.primitive_plane_add(size=2,location=pos)
    o=bpy.context.object
    o.scale=(x,y,1)
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    shader=m.node_tree.nodes.get('Principled BSDF').inputs
    shader['Base Color'].default_value=color
    shader['Metallic'].default_value=metal
    shader['Roughness'].default_value=rough
    shader['Emission Color'].default_value=color
    shader['Emission Strength'].default_value=emission
    o.data.materials.append(m)
    return o

plane('Night road',(0,0,-.004),45,45,(.005,.023,.079,1),.38,.275,.23)
for side in (-1,1):
    for p,w,v in [(1.37,.017,1.7),(1.47,.004,.6),(1.75,.044,.44),(2.04,.014,1.1)]:
        plane('Lane',(side*p,0,0),w,42,(.025,.49,1,1),.32,.31,v)
def panel(location,focus,power,width,height,color):
    bpy.ops.object.light_add(type='AREA',location=location)
    lamp=bpy.context.object
    point(lamp,focus)
    lamp.data.shape='RECTANGLE'
    lamp.data.size=width
    lamp.data.size_y=height
    lamp.data.energy=power
    lamp.data.color=color

panel((1.3,-3.2,5.5),(0,-.88,.34),545,3.4,1.2,(1,.84,.70))
panel((4.6,-.5,2),(0,0,.55),610,.58,4.3,(1,.46,.26))
panel((-4.7,1.3,1.83),(0,0,.82),730,.41,5.4,(.13,.61,1))
panel((0,4.33,2.2),(0,.9,.37),175,3.65,.33,(.025,.34,1))
panel((0,-5.4,.75),(0,-1.3,.4),145,1.45,.58,(.71,.76,1))
for side in (-1,1):
    panel((.695*side,-2.22,.55),(.92*side,-3.3,0),23,.27,.065,(.24,.72,1))

# One compositing pass for light bloom, a fine edge highlight and continuous corners.
scene.use_nodes=True
tree=scene.node_tree
tree.nodes.clear()
def node(kind):return tree.nodes.new('CompositorNode'+kind)
def link(a,b):tree.links.new(a,b)
src=node('RLayers')
glow=node('Glare')
glow.glare_type='FOG_GLOW'
glow.quality='HIGH'
glow.inputs['Threshold'].default_value=1.65
glow.inputs['Strength'].default_value=.82
glow.inputs['Size'].default_value=.27
link(src.outputs['Image'],glow.inputs[0])
# Blend between a circle and the outer tangent on each corner.
n=1024
x,y=np.meshgrid(np.arange(n,dtype=np.float32)+.5-n/2,np.arange(n,dtype=np.float32)+.5-n/2)
edge=np.maximum(abs(x)-183,0)**2.9+np.maximum(abs(y)-183,0)**2.9
inside=315-edge**(1./2.9)
def mask(name,v):
    m=bpy.data.images.new(name,width=n,height=n,alpha=True,float_buffer=True)
    pixels=np.stack((v,v,v,np.ones_like(v)),axis=-1)
    m.pixels.foreach_set(pixels.astype('f').ravel())
    m.update()
    nd=node('Image')
    nd.image=m
    return nd.outputs[0]
shine=node('MixRGB')
shine.blend_type='ADD'
shine.inputs[0].default_value=1
link(glow.outputs[0],shine.inputs[1])
link(mask('Rim',np.exp(-.62*(inside-1.05)**2)*(.059+.000077*y)),shine.inputs[2])
alpha=node('SetAlpha')
alpha.mode='APPLY'
link(shine.outputs[0],alpha.inputs[0])
link(mask('Corner',np.clip(.5+inside,0,1)),alpha.inputs[1])
out=node('Composite')
link(alpha.outputs[0],out.inputs[0])
bpy.ops.render.render(write_still=True)
