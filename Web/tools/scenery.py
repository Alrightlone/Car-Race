"""Blender 4.5 / bake a radiance panorama and reusable instanced scenery for WebGL.
blender -b -t 4 --factory-startup --python-exit-code 1 -P Web/tools/scenery.py -- path/to/lago_disola_4k.hdr
"""
from pathlib import Path
import bpy, sys
root=Path(__file__).resolve().parents[2]
out=root/'Web'/'assets'
art=root/'Assets'/'Resources'/'Art'
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
env=bpy.data.images.load(str(Path(sys.argv[-1]).resolve()))
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
scene.view_settings.exposure=0.20
scene.render.image_settings.file_format='JPEG'
scene.render.image_settings.quality=94
env.save_render(str(out/'lake.jpg'),scene=scene)
for name in ('Pine','Oak','Rock','Grass'):
    bpy.ops.import_scene.fbx(filepath=str(art/(name+'.fbx')))
    ob=bpy.context.selected_objects[0]
    print('Building',ob.name,ob.dimensions,ob.rotation_euler)
    # The runtime shares a single texture per material across all instances.
    for mat in ob.data.materials:
        mat.use_nodes=False
        mat.diffuse_color=(1,1,1,1)
        print(mat.name)
bpy.ops.export_scene.gltf(filepath=str(out/'forest.glb'),export_format='GLB',
    export_animations=False,export_materials='EXPORT',export_image_format='NONE',export_yup=True)
