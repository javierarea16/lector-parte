import sys; sys.path.insert(0,'/tmp/of'); import bpy
bpy.ops.wm.open_mainfile(filepath='/tmp/of/mundo.blend'); bpy.ops.object.select_all(action='DESELECT')
for o in bpy.data.objects:
    if o.type=='MESH':
        o.select_set(True)
        if not o.name.startswith('sala'):
            while o.data.uv_layers: o.data.uv_layers.remove(o.data.uv_layers[0])
        while len(o.data.materials)>1: o.data.materials.pop()
bpy.ops.export_scene.gltf(filepath='/tmp/of/sala.glb',use_selection=True,export_format='GLB',export_yup=True,export_materials='PLACEHOLDER',export_normals=False,export_animations=False)
