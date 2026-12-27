"""Round trip the delivered FBX files through Blender and check the static diorama."""
import bpy,json,pathlib,math
from mathutils import Vector
root=pathlib.Path(__file__).resolve().parents[1]
src=root/'Assets/Resources'
palette={c['id'] for c in json.loads((src/'Palette.json').read_text())['items']}
palette.update(c['id'] for c in json.loads((src/'CampusPalette.json').read_text())['items'])
palette.update(['Bark','RockStone','PineLeaf','OakLeaf','GrassBlade'])
def check():
    files=list((src/'Art').glob('*.fbx'))
    assert len(files)==17
    for model in sorted(files):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.fbx(filepath=str(model),use_anim=False)
        objects=[o for o in bpy.data.objects if o.type=='MESH']
        assert objects
        triangles=0
        for o in objects:
            triangles+=sum(len(p.vertices)-2 for p in o.data.polygons)
            for m in o.data.materials:
                assert (model.stem=='Cockpit' and m.name.startswith('Cab_')) or m.name.split('.')[0] in palette,(o.name,m.name)
        if model.stem=='Car':
            assert len([o for o in objects if o.name.startswith('Wheel')])==4
            for ob in objects:
                if ob.name.startswith('Wheel'):assert 1.51<ob.matrix_world.translation.length<1.72
        print(model.stem,triangles)
    bpy.ops.wm.open_mainfile(filepath=str(root/'Art/Mistline.blend'))
    bpy.context.view_layer.update()
    for im in bpy.data.images:
        if im.source=='FILE' and not im.packed_file and im.users>0:
            assert pathlib.Path(bpy.path.abspath(im.filepath)).is_file(), im.filepath
    body=bpy.data.objects['Coachwork'].matrix_world.translation
    for wheel in ['WheelFL','WheelFR','WheelRL','WheelRR']:
        assert 1.51<(bpy.data.objects[wheel].matrix_world.translation-body).length<1.72
    print('Asset validation passed.')
check()
