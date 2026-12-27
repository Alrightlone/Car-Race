"""Build car3.glb with Blender 4.5. See design/Lamborghini-Credits.md for source files.

    blender -b --factory-startup --python-exit-code 1 -P Web/tools/lamborghini.py -- SOURCE_DIR

Lamborghini Gallardo 2010 by Artem P (https://sketchfab.com/temp0.crazy)
https://sketchfab.com/3d-models/lamborghini-gallardo-2010-ff0eb2242d0e42eb8b7034b4db639e56
Adapted under https://creativecommons.org/licenses/by/4.0/
"""
import json
import math
from pathlib import Path
import struct
import sys
import tempfile

import bpy
import numpy as np
from mathutils import Matrix, Vector

SOURCE = Path(sys.argv[sys.argv.index('--') + 1]).resolve()
OUTPUT = Path(__file__).resolve().parents[1] / 'assets' / 'car3.glb'
CREDIT = 'Lamborghini Gallardo 2010 by Artem P, CC BY 4.0. Adapted for MISTLINE. See Lamborghini-Credits.md.'
bpy.ops.wm.read_factory_settings(use_empty=True)


def import_source():
    # Discard old shaders before import so we only load the handful of maps we use.
    doc = json.loads((SOURCE / 'scene.gltf').read_text())
    assert doc['asset']['extras']['source'].endswith('ff0eb2242d0e42eb8b7034b4db639e56')
    doc['materials'] = [{'name': m['name']} for m in doc['materials']]
    for field in ('images', 'textures', 'samplers', 'extensionsUsed', 'extensionsRequired'):
        doc.pop(field, None)
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder) / 'geometry.gltf'
        path.write_text(json.dumps(doc))
        (path.parent / 'scene.bin').write_bytes((SOURCE / 'scene.bin').read_bytes())
        bpy.ops.import_scene.gltf(filepath=str(path), import_shading='NORMALS')
    return [o for o in bpy.context.scene.objects if o.type == 'MESH']


def texture(material, file, socket='Base Color', size=None, grid=False):
    path = SOURCE / 'textures' / (file + '.png')
    image = bpy.data.images.load(str(path))
    if size:
        image.scale(*size)
    if grid:
        # Bake the perforated mask onto a recessed black backing. This keeps
        # the grilles opaque and avoids sorting with the lenses and windows.
        pixels = np.empty(len(image.pixels), dtype=np.float32)
        image.pixels.foreach_get(pixels)
        rgba = pixels.reshape(-1, 4)
        rgba[:, :3] = .014 + .316 * rgba[:, 3:]
        rgba[:, 3] = 1
        image.pixels.foreach_set(pixels)
    if grid or size:
        image.pack()
    tree = material.node_tree
    tex = tree.nodes.new('ShaderNodeTexImage')
    tex.image = image
    tree.links.new(tex.outputs['Color'], tree.nodes['Principled BSDF'].inputs[socket])


def finish(name, rgb, metal, rough, emission=0, alpha=1):
    mat = bpy.data.materials.new('Car_' + name)
    mat.use_nodes = True
    mat.use_backface_culling = True
    inputs = mat.node_tree.nodes['Principled BSDF'].inputs
    inputs['Base Color'].default_value = (*rgb, 1)
    inputs['Roughness'].default_value = rough
    inputs['Metallic'].default_value = metal
    if alpha != 1:
        inputs['Alpha'].default_value = alpha
        mat.surface_render_method = 'BLENDED'
    if emission:
        inputs['Emission Color'].default_value = (*rgb, 1)
        inputs['Emission Strength'].default_value = emission
    return mat


objects = import_source()
paint = finish('Paint', (.47, .94, .012), .48, .19)
accent = finish('Accent', (.011, .014, .017), .32, .33)
glass = finish('Glass', (.009, .019, .035), .48, .085)
chrome = finish('Chrome', (.63, .67, .72), .9, .18)
rubber = finish('Rubber', (.009, .01, .012), .02, .72)
alloy = finish('Alloy', (.115, .135, .16), .86, .23)
clear = finish('Lens', (.27, .34, .42), .28, .09, alpha=.13)
red = finish('Ruby', (.38, .003, .001), .17, .14, alpha=.32)
stop = finish('Stop', (.53, .002, .001), .21, .18, .25)
led = finish('LED', (.74, .89, 1), .14, .21, 4)
tail = finish('Tail', (1, .035, .008), .05, .39, 3)
amber = finish('Amber', (.85, .16, .005), .36, .23)
logo = finish('Badge', (1, 1, 1), .44, .22)
engine = finish('Engine', (1, 1, 1), .36, .42)
grid = finish('Grille', (1, 1, 1), .18, .49)
rear_grid = finish('RearGrille', (1, 1, 1), .18, .49)
texture(logo, 'bull_logo_baseColor', size=(128, 128))
texture(engine, 'engine_baseColor', size=(512, 256))
texture(tail, 'light_glow_back_emissive', 'Emission Color')
texture(tail, 'light_glow_back_baseColor', size=(256, 256))
texture(grid, 'grid_baseColor', grid=True)
texture(rear_grid, 'grid_back_baseColor', size=(512, 512), grid=True)
replacements = {
    'paint': paint, 'paint_sec': accent, 'mirror': chrome, 'plastic_black': accent,
    'metal_black': accent, 'glass': glass, 'rubber': rubber, 'glass_engine': clear,
    'glass_red': red, 'glass_trans': clear, 'headlight_plastic': accent,
    'chrome_light_reflective': chrome, 'Chrome': chrome, 'emission_1': led,
    'glass_lens': led, 'glass_yellow': amber, 'light_inner_back': accent,
    'light_glow_back': tail, 'grid_back': rear_grid, 'grid': grid, 'bull_logo': logo,
    'engine': engine, 'Chrome_exhaust_inner': accent, 'black': rubber,
    'tire': rubber, 'material': alloy,
}


def bounds_center(obj):
    return obj.matrix_world @ (sum((Vector(p) for p in obj.bound_box), Vector()) / 8)


def wheel_id(center):
    return 'Wheel' + ('F' if center.y > 0 else 'R') + ('L' if center.x < 0 else 'R')


def part(name, vertices, faces, material, group):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.materials.append(material)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    group.append(obj)
    return obj


def brakes(origin, wheel, body):
    # Lightweight drilled rotor and a fixed four-piston caliper. Keep the
    # caliper in the body batch so only the rotor spins with the wheel.
    sign = 1 if origin.x > 0 else -1
    def ring(x, radius, angle):
        return origin + Vector((x * sign, radius * math.cos(angle), radius * math.sin(angle)))
    def arc(x, radius):
        return [ring(x, radius, i * math.tau / 64) for i in range(64)]
    verts = arc(-.011, .181) + arc(.015, .181) + arc(.015, .075) + arc(.024, .065)
    faces = [(i + j, i + (j+1)%64, i + (j+1)%64 + 64, i + j + 64)
             for i in (0, 64, 128) for j in range(64)]
    faces.append(tuple(range(192, 256)))
    if sign < 0:
        faces = [f[::-1] for f in faces]
    part('Rotor', verts, faces, chrome, wheel)
    verts, faces = [], []
    for index in range(32):
        for row in range(3):
            angle = (index + .19 * row) * math.tau / 32
            center = ring(.0155, .126 + row * .02, angle)
            start = len(verts)
            verts.extend(center + ring(0, .0037, i * math.tau / 6) - origin for i in range(6))
            faces.append(tuple(range(start, start+6))[::sign])
    part('Drill', verts, faces, rubber, wheel)
    angles = [2.13 + .1*i for i in range(13)]
    verts = [ring(x, r, a) for x, r in [(-.041, .132), (.042, .132), (.042, .198), (-.041, .198)]
             for a in angles]
    faces = [(i+j, i+j+1, (i+13)%52+j+1, (i+13)%52+j) for i in range(0, 52, 13) for j in range(12)]
    faces.extend([(0, 13, 26, 39), (51, 38, 25, 12)])
    caliper = part('Caliper', verts, faces, amber, body)
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(caliper.data)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(caliper.data)
    bm.free()


# Source faces +Z. Blender exports +Y as glTF -Z, so rotate pi around up.
# Match the 4.345 m production body and centre the overhangs, not the axles.
scale = 4.345 / (3.313 + 3.328)
transform = Matrix.Diagonal((-scale, -scale, scale, 1))
transform.translation.y = .0075 * scale
batches = {'Body': []}
centers = {'Body': Vector()}
for obj in objects:
    src = obj.data.materials[0].name
    if src in {'interior', 'dashbard', 'brake_disk', 'caliper', 'exhaust_grid'}:
        continue
    if obj.name.startswith(('b_spoiler_light_inner', 'b_bumper_light_inner')):
        continue
    material = replacements[src]
    if src == 'glass_red' and not obj.name.startswith('b_light_'):
        material = stop
    if obj.name.startswith('b_light_inner_Chrome'):
        material = accent
    if obj.name.startswith('f_light_inner_glass_trans'):
        # Six small running-light lenses per headlamp, behind the outer glazing.
        material = led
    if obj.name.startswith('axis'):
        material = alloy
    obj.data.materials[0] = material
    while len(obj.data.uv_layers) > (1 if material in (tail, logo, engine, grid, rear_grid) else 0):
        obj.data.uv_layers.remove(obj.data.uv_layers[-1])
    world = obj.matrix_world.copy()
    obj.parent = None
    obj.matrix_world = transform @ world
    group = 'Body'
    if obj.name.startswith(('tire_', 'bolts', 'rim_', 'wheel_bull', 'axis')):
        center = bounds_center(obj)
        group = wheel_id(center)
        if src == 'tire':
            centers[group] = center
    batches.setdefault(group, []).append(obj)

for name, group in batches.items():
    if name != 'Body':
        brakes(centers[name], group, batches['Body'])

exports = []
for name, group in batches.items():
    bpy.ops.object.select_all(action='DESELECT')
    target = bpy.data.objects.new(name, bpy.data.meshes.new(name))
    bpy.context.scene.collection.objects.link(target)
    target.location = centers[name]
    target.select_set(True)
    bpy.context.view_layer.objects.active = target
    for obj in group:
        obj.select_set(True)
    bpy.context.view_layer.update()
    bpy.ops.object.join()
    exports.append(target)

bpy.ops.object.select_all(action='DESELECT')
for obj in exports:
    obj.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(OUTPUT), export_format='GLB', use_selection=True,
                          export_yup=True, export_copyright=CREDIT, export_animations=False,
                          export_normals=True, export_tangents=False, export_texcoords=True)
with OUTPUT.open('rb') as f:
    magic, version, size, length, kind = struct.unpack('<4sIII4s', f.read(20))
    doc = json.loads(f.read(length))
assert magic == b'glTF' and kind == b'JSON' and version == 2 and size == OUTPUT.stat().st_size
assert not doc.get('extensionsRequired') and all('bufferView' in i for i in doc['images'])
nodes = {n['name']: n for n in doc['nodes']}
assert set(nodes) == {'Body', 'WheelFL', 'WheelFR', 'WheelRL', 'WheelRR'}
for name, node in nodes.items():
    if name == 'Body':
        continue
    x, y, z = node['translation']
    assert (x < 0) == name.endswith('L') and (z < 0) == (name[5] == 'F') and .3 < y < .34
assert {'Car_' + name for name in ('Glass', 'Paint', 'Accent', 'LED', 'Tail', 'Stop')} <= {
    m['name'] for m in doc['materials']}
parts = [p for m in doc['meshes'] for p in m['primitives']]
triangles = sum(doc['accessors'][p['indices']]['count'] // 3 for p in parts)
print(f'Gallardo: {len(parts)} primitives, {triangles:,} triangles, {size / 1e6:.2f} MB')
