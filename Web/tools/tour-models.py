"""Export this project's authored landmark meshes and instrumented cockpit to WebGL.
blender -b --factory-startup --python-exit-code 1 -P Web/tools/tour-models.py
"""
from pathlib import Path
import bpy, json, math
from mathutils import Matrix,Vector

base=Path(__file__).resolve().parents[1]
source=base.parent/'Assets/Resources'
out=base/'assets'
palette={x['id']:x for x in json.loads((source/'Palette.json').read_text())['items']}
def export(name):
    bpy.context.view_layer.update()
    scene=bpy.context.scene
    corners=[ob.matrix_world@Vector(pt) for ob in scene.objects if ob.type=='MESH' for pt in ob.bound_box]
    print(name,'Blender bounds',[[round(op(v[i] for v in corners),3) for i in range(3)] for op in [min,max]])
    for mat in bpy.data.materials:
        if mat.name not in palette:continue
        spec=palette[mat.name]
        rgb=[int(spec['color'][j:j+2],16)/255 for j in (0,2,4)]
        col=tuple(((c+.055)/1.055)**2.4 if c>.04045 else c/12.92 for c in rgb)+(1.,)
        mat.diffuse_color=col; mat.use_nodes=True
        bs=mat.node_tree.nodes.get('Principled BSDF').inputs
        bs['Base Color'].default_value=col
        bs['Metallic'].default_value=spec['metal']
        bs['Roughness'].default_value=spec['rough']
        if spec['lit']:
            bs['Emission Color'].default_value=col
            bs['Emission Strength'].default_value=spec['lit']
    bpy.ops.export_scene.gltf(filepath=str(out/(name+'.glb')),export_format='GLB',export_yup=True,export_animations=False,export_image_format='NONE')
for name in ['Giza','BigBen','Pagoda']:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=str(source/'Art'/(name+'.fbx')),use_anim=False)
    export(name)
# Reuse the local parametric build without overwriting the Unity FBX. Labels are
# generated on the LCD at runtime for the three individual performance profiles.
original=base.parent/'Art/Tools/cockpit.py'
code=original.read_text().split('bpy.ops.export_scene.fbx(')[0]
code=code.replace('    text(label,panel(x,-.026,-.091),.011,T)','    pass').replace("text('VESPER',panel(-.138,-.019,-.091),.012,T,'Mint')","")
code=code.replace('V E S P E R   /   G T','M I S T L I N E')
exec(compile(code,str(original),'exec'),{'__file__':str(original)})
flipped=Matrix.Rotation(math.pi,4,'Z')
for obj in bpy.context.scene.objects:
    obj.data.transform(flipped)
    obj.location=flipped@obj.location
    print(obj.name,obj.location[:])
export('Cockpit')
