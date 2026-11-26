"""Rebuild the editable Forge level scenes from the actual game maps and Blender kit."""
import json
import math
from pathlib import Path
import subprocess
import sys

import bpy
from mathutils import Vector

ROOT=Path(__file__).resolve().parents[1]
WORK=ROOT/'raw/forge'
props=WORK/'forge-environment.blend'
maps=json.loads(subprocess.check_output(['node','--input-type=module','-e',
    "import { LEVELS } from './src/game/maps.js'; console.log(JSON.stringify([LEVELS.smelter(),LEVELS.ironmine()]));"],cwd=ROOT))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
with bpy.data.libraries.load(str(props)) as (source,out):
    out.objects=[n for n in source.objects if not n.startswith(('Amber fill','Moon key','Frost rim','Sanctum review'))]
kit={o.name:o for o in out.objects if o and o.name.startswith('forge_') and not o.parent}

def collection(scene,name):
    c=bpy.data.collections.new(name)
    scene.collection.children.link(c)
    return c

def piece(origin,into,at,rot=0,size=(1,1,1)):
    def clone(o,parent):
        result=o.copy()
        result.parent=parent
        into.objects.link(result)
        for child in o.children:clone(child,result)
        return result
    result=clone(origin,None)
    result.location=at
    result.rotation_euler.z=rot
    result.scale=size
    return result

def actor(name,into,at,yaw,size):
    with bpy.data.libraries.load(str(WORK/(name+'.blend'))) as (source,out):
        out.objects=[n for n in source.objects if n=='ForgeRig' or n.startswith('Workshop Character')]
    for o in out.objects:
        if o:into.objects.link(o)
    rig=next(o for o in out.objects if o and o.type=='ARMATURE')
    rig.name=name+' · control rig'
    rig.location=at
    rig.rotation_euler.z=yaw
    rig.scale=(size,)*3
    return rig

def floor_material(name,asset,tint,roughness):
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*tint,1)
    m.use_nodes=True
    graph=m.node_tree;nodes=graph.nodes
    shader=nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value=roughness
    shader.inputs['Specular IOR Level'].default_value=.36
    folder=ROOT/'public/assets/pbr'/asset
    def texture(file,y,srgb):
        n=nodes.new('ShaderNodeTexImage');n.location=(-570,y)
        n.image=bpy.data.images.load(str(folder/(file+'.jpg')),check_existing=True)
        n.image.colorspace_settings.name='sRGB' if srgb else 'Non-Color'
        return n
    rgb=nodes.new('ShaderNodeMixRGB');rgb.blend_type='MULTIPLY';rgb.inputs[0].default_value=1
    rgb.inputs[2].default_value=(*tint,1)
    graph.links.new(texture('diff',190,True).outputs['Color'],rgb.inputs[1])
    graph.links.new(rgb.outputs[0],shader.inputs['Base Color'])
    normal=nodes.new('ShaderNodeNormalMap');normal.inputs['Strength'].default_value=.7
    graph.links.new(texture('nor',-80,False).outputs['Color'],normal.inputs['Color'])
    graph.links.new(normal.outputs[0],shader.inputs['Normal'])
    return m

def floor_mesh(into,tiles,local,m):
    vertices=[];faces=[]
    for x,z in tiles:
        vertices.extend(local(x*4+dx,z*4+dz) for dx,dz in ((0,0),(0,4),(4,4),(4,0)))
        p=len(vertices)-4;faces.append(tuple(range(p,p+4)))
    mesh=bpy.data.meshes.new('Walkable rock and slate slabs');mesh.from_pydata(vertices,[],faces)
    texture=mesh.uv_layers.new()
    uv=((0,0),(1.5,0),(1.5,1.5),(0,1.5))
    for face in mesh.polygons:
        for j,idx in enumerate(face.loop_indices):texture.data[idx].uv=uv[(j+face.index*7)%4]
    obj=bpy.data.objects.new(mesh.name,mesh);into.objects.link(obj);mesh.materials.append(m)

def point(scene,name,at,energy,color,radius):
    data=bpy.data.lights.new(name,'POINT');data.energy=energy;data.color=color;data.shadow_soft_size=radius
    obj=bpy.data.objects.new(name,data);scene.collection.objects.link(obj);obj.location=at

def stage(scene,eye,look,scale):
    name='Isometric inspection camera'
    cam=bpy.data.objects.new(name,bpy.data.cameras.new(name))
    scene.collection.objects.link(cam);scene.camera=cam;cam.location=eye
    cam.rotation_euler=(Vector(look)-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.type='ORTHO';cam.data.ortho_scale=scale
    world=bpy.data.worlds.new(scene.name+' · late shift')
    world.use_nodes=True;world.node_tree.nodes.get('Background').inputs[0].default_value=(.22,.28,.36,1)
    world.node_tree.nodes.get('Background').inputs[1].default_value=.29;scene.world=world
    key=bpy.data.lights.new('Cool industrial skylight','AREA');key.energy=3800;key.shape='DISK';key.size=14
    key.color=(.68,.81,1)
    lamp=bpy.data.objects.new(key.name,key);scene.collection.objects.link(lamp);lamp.location=(1,-3,13)
    lamp.rotation_euler=(Vector(look)-lamp.location).to_track_quat('-Z','Y').to_euler()
    scene.render.engine='CYCLES';scene.cycles.samples=20;scene.cycles.use_denoising=True
    scene.render.resolution_x=1000;scene.render.resolution_y=650;scene.render.resolution_percentage=100
    scene.view_settings.view_transform='AgX'
    return cam

def assemble(spec):
    mine=spec['id']=='ironmine'
    scene=bpy.data.scenes.new('黑铁矿道 · Blackiron Mine' if mine else '熔炉大厅 · Forge Hall')
    stage_pieces=collection(scene,'布景 · Props')
    walls=collection(scene,'围墙 · Wall Modules')
    ground=collection(scene,'地面 · Walkable Grid')
    actors=collection(scene,'角色 · Armatures and Wardrobe')
    d=spec['def'];grid=d['g'];cx,cz=(70,124) if mine else (70,29)
    def local(x,z,height=0):return x-cx,cz-z,height
    def open_cell(x,z):return 0<=z<d['h'] and 0<=x<d['w'] and grid[z][x]!='#'
    tiles=[(x,z) for z,row in enumerate(grid) for x,v in enumerate(row) if v!='#']
    floor_mesh(ground,tiles,local,floor_material('Wet mine stone' if mine else 'Burnt slate floor',
               'brown_mud_rocks_01' if mine else 'slate_floor_03',(.57,.61,.66) if mine else (.68,.49,.36),.49 if mine else .72))
    for z,row in enumerate(grid):
        for x,v in enumerate(row):
            if v!='#' or not any(open_cell(x+a,z+b) for a in (-1,0,1) for b in (-1,0,1)):continue
            dx,dz=next(((a,b) for a,b in ((0,-1),(1,0),(0,1),(-1,0)) if open_cell(x+a,z+b)),(0,-1))
            scale=.36 if any(open_cell(x+a,z+b) for a,b in ((0,-1),(-1,0),(-1,-1))) else 1.15
            piece(kit[spec['wallModel']],walls,local(x*4+2,z*4+2),math.atan2(dx,dz),(1,1,scale))
    for p in d['props']:
        name=p['prop']
        if name not in kit:continue
        x,z=p['x']*4+2+p.get('ox',0),p['z']*4+2+p.get('oz',0)
        s=p.get('s',1)
        piece(kit[name],stage_pieces,local(x,z,p.get('oy',0)),p.get('rot',0),(s,s,s))
        if name=='forge_support':point(scene,'Amber mine lamp',local(x,z-.3,3.1),118,(1,.46,.18),1.25)
        if name=='forge_furnace':
            point(scene,'Open furnace mouth',local(x,z+4.7,2.0),2150,(1,.32,.095),1.4)
            point(scene,'Slag at forge front',local(x-1.7,z+7.4,.55),410,(1,.57,.24),.9)
    staged=(('forgeminer',66,125, .2,1.25),('slagbeast',73,124,-.5,1.54),
            ('boilermonk',75,119, .10,1.24),('slaggeneral',64,119,.6,1.27),
            ('forge_mara',62,122,.4,1.19),('lavagolem',70,30,0,2.32)) if mine else (
            ('forgeking',70,27,-.23,2.58),)
    king=None
    for name,x,z,yaw,size in staged:
        rig=actor(name,actors,local(x,z),yaw,size)
        if name=='forgeking':king=rig
    if king:
        for track in king.animation_data.nla_tracks:track.mute=track.name!='Furnace backwash'
        scene.frame_end=100;scene.frame_set(47)
        scene.timeline_markers.new('蓄力 · Charge',frame=1)
        scene.timeline_markers.new('炉口倒灌 · Backwash',frame=53)
        sound=scene.sequence_editor_create()
        for label,file,frame in [('Charge','flood_tell',1),('Backwash','flood_hit',53)]:
            sound.strips.new_sound(label,str(ROOT/'public/audio/episode7'/('foley-'+file+'.wav')),1,frame)
        point(scene,'Warm armour bounce',local(67,31,4),300,(1,.51,.26),1.9)
    cam=stage(scene,(14,-22,17) if mine else (12,-22,16),(0,.6,1.0) if mine else (0,3.3,3.1),28 if mine else 26)
    return scene,cam

hall,cam=assemble(maps[0])
mine,_=assemble(maps[1])
bpy.context.window.scene=hall
for scene in tuple(bpy.data.scenes):
    if scene not in (hall,mine):bpy.data.scenes.remove(scene)
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type!='VIEW_3D':continue
        space=area.spaces.active
        space.shading.color_type='MATERIAL'
        space.region_3d.view_perspective='CAMERA'
        space.region_3d.view_location=(0,3.3,3.1)
        space.region_3d.view_rotation=cam.rotation_euler.to_quaternion()
        space.region_3d.view_distance=23
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(WORK/'episode7-forge-cast.blend'),compress=True)
if '--render' in sys.argv:
    for scene,name in ((hall,'hall'),(mine,'mine')):
        bpy.context.window.scene=scene
        scene.render.filepath=str(ROOT/'deployment'/('forge3-blender-'+name+'.png'))
        bpy.ops.render.render(write_still=True)
