"""Build the frozen sanctum's editable assets and export the runtime GLBs.

Run with the installed Blender executable:
  Blender -b --python-exit-code 1 --python tools/build-frozen-sanctum.py -- kit
  Blender -b --python-exit-code 1 --python tools/build-frozen-sanctum.py -- abbess
"""
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Quaternion, Vector

ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT / 'raw' / 'frozen-sanctum'
PROPS = ROOT / 'public' / 'assets' / 'props'
WORK.mkdir(parents=True, exist_ok=True)
TAU = 2 * math.pi
rng = random.Random(603)


def surface(name, colour, roughness=.58, metal=0, emission=0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*colour, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*colour, 1)
    shader.inputs['Roughness'].default_value = roughness
    shader.inputs['Metallic'].default_value = metal
    shader.inputs['Emission Color'].default_value = (*colour, 1)
    shader.inputs['Emission Strength'].default_value = emission
    return mat


def finish(obj, name, mat):
    obj.name = name
    obj.data.materials.append(mat)
    return obj


def box(name, p, dims, mat, bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=p)
    obj = bpy.context.object
    obj.scale = dims
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        mod = obj.modifiers.new('Chipped bevel', 'BEVEL')
        mod.width = bevel
        mod.segments = 1
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return finish(obj, name, mat)


def poly(name, vertices, faces, mat):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    return finish(obj, name, mat)


def tube(name, points, radius, mat, closed=False):
    data = bpy.data.curves.new(name, 'CURVE')
    data.dimensions = '3D'
    data.bevel_depth = radius
    data.bevel_resolution = 1
    spline = data.splines.new('POLY')
    spline.points.add(len(points) - 1)
    for p, xyz in zip(spline.points, points):
        p.co = (*xyz, 1)
    spline.use_cyclic_u = closed
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    select([obj])
    bpy.ops.object.convert(target='MESH')
    return finish(bpy.context.object, name, mat)


def select(objects):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]


def batches(objects):
    """Keep an editable material batch while limiting the number of WebGL draws."""
    groups = {}
    for obj in objects:
        groups.setdefault(obj.data.materials[0], []).append(obj)
    result = []
    for mat, group in groups.items():
        select(group)
        if len(group) > 1:
            bpy.ops.object.join()
        group[0].name = mat.name
        result.append(group[0])
    return result


def export(path, objects, animate=False):
    select(objects)
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB',
        use_selection=True, export_animations=animate, export_animation_mode='NLA_TRACKS',
        export_morph=False, export_yup=True)


def ring(name, radius, width, mat, at=(0, 0, 0), segments=64):
    x, y, z = at
    points = [(x + radius * math.cos(a * TAU / segments),
               y + radius * math.sin(a * TAU / segments), z) for a in range(segments)]
    return tube(name, points, width, mat, True)


def shard(name, p, length, radii, colours, lean=(0, 0)):
    """Facets carry their own ice tones so glancing light reads at game distance."""
    x, y, z = p
    sides = 5
    verts = [(x + radii[0] * math.cos(i * TAU / sides),
              y + radii[1] * math.sin(i * TAU / sides), z) for i in range(sides)]
    verts += [(x + lean[0] * .7 + radii[0] * .65 * math.cos(i * TAU / sides + .1),
               y + lean[1] * .7 + radii[1] * .65 * math.sin(i * TAU / sides + .1),
               z + length * .69) for i in range(sides)]
    verts.append((x + lean[0], y + lean[1], z + length))
    faces = [tuple(reversed(range(sides)))]
    for i in range(sides):
        j = (i + 1) % sides
        faces.extend([(i, j, j+sides, i+sides), (i+sides, j+sides, 2*sides)])
    obj = poly(name, verts, faces, colours[0])
    # Keep each shard one draw. Alternating normals give sharply lit faces.
    return obj


def arch_profile(width, rise, base, side, count=16):
    # Quarter elliptical curves meet at a pointed crown.
    return [Vector((side * width * math.cos(i * math.pi / (2*count)), 0,
                    base + rise * math.sin(i * math.pi / (2*count)) ** 1.35))
            for i in range(count+1)]


def arch(width, height, stone, bevelstone, trim):
    base = height * .53
    for side in (-1, 1):
        x = side * width
        for layer in range(9):
            h = base / 9
            box('Coursed ashlar', (x, 0, h*(layer+.5)),
                (1.1 + rng.uniform(-.08,.12), 1.2, h-.025), stone[layer%len(stone)], .065)
        for z, dx in [(.19, 1.7), (.43, 1.48), (base-.08, 1.48)]:
            box('Moulded pedestal', (x, 0, z), (dx, 1.52, .24), bevelstone, .07)
        for border in (-.33,.33):
            tube('Engaged column', [(x+border,-.67,.48),(x+border,-.67,base-.16)], .105, trim)
        profile = arch_profile(width, height-base, base, side)
        for i, (a,b) in enumerate(zip(profile,profile[1:])):
            centre = (a+b)*.5
            block = box('Bevelled voussoir', centre, (1.08,1.03,(b-a).length+.025), stone[i%len(stone)], .045)
            block.rotation_euler.y = math.atan2(b.x-a.x,b.z-a.z)
        for offset, mat, radius in [(-.40,bevelstone,.15),(.40,bevelstone,.15),(0,trim,.08)]:
            path=[(v.x+side*offset*(1-i/16),-.53,v.z+abs(offset)*i/16) for i,v in enumerate(profile)]
            tube('Carved arch ribs',path,radius,mat)
    box('Crown keystone', (0,-.02,height), (1.0,1.28,.62), bevelstone,.14)


def create_kit():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    stone=[surface('Ashlar '+str(i),c,.85) for i,c in enumerate(
        [(.13,.18,.21),(.21,.27,.31),(.16,.23,.26),(.25,.29,.31)])]
    mould=surface('Carved blue limestone',(.29,.38,.41),.76)
    bronze=surface('Weathered bronze',(.30,.20,.095),.40,.66)
    snow=surface('Powdered frost',(.72,.82,.86),.9)
    crystal=surface('Glacial crystal',(.10,.36,.54),.29,.15,.15)
    aura=surface('Moonlit ice',(.17,.53,.78),.34,.10,2.1)
    warm=surface('Honey glass',(.83,.35,.085),.31,.09,2.1)
    def asset(name, builder, offset):
        before=set(scene.objects)
        builder()
        group=batches([o for o in scene.objects if o not in before])
        export(PROPS/(name+'.glb'),group)
        for obj in group:obj.location+=Vector(offset)

    def apse():
        for x in (-9,-4.6,0,4.6,9):
            box('Stepped buttress',(x,.63,2.62),(1.05,1.3,5.24),stone[1],.09)
            box('Buttress cap',(x,.43,5.27),(1.3,1.67,.27),mould,.08)
        arch(4.75,9.35,stone,mould,bronze)
        for side in (-1,1):
            for i in range(6):
                x=side*(5.3+i*.55)
                h=5-i*.29+rng.uniform(-.2,.2)
                box('Broken apse masonry',(x,.32,h/2),(.56,.92,h),stone[i%4],.06)
                box('Snow cap',(x,.29,h+.04),(.59,1.02,.11),snow,.027)
        ctr=(0,.40,6.65)
        for radius in (2.10,1.84,1.49,.53):
            tube('Rose window tracery',[(ctr[0]+radius*math.cos(a*TAU/64),ctr[1],
                   ctr[2]+radius*math.sin(a*TAU/64)) for a in range(64)],.095,mould,True)
        for i in range(12):
            a=i*TAU/12
            v=(math.cos(a),math.sin(a))
            tube('Rose window lead',[(v[0]*.52,.39,6.65+v[1]*.52),
                                    (v[0]*2.11,.39,6.65+v[1]*2.11)],.04,bronze)
            vs=[(math.cos(a+d)*r,.42,6.65+math.sin(a+d)*r) for r,d in
                [(.55,0),(1.25,-.19),(1.80,0),(1.25,.19)]]
            poly('Luminous stained glass',vs,[(0,1,2,3),(3,2,1,0)],aura if i%3 else warm)
        for i in range(18):
            side=(-1)**i;x=side*(2.7+rng.random()*6.4)
            shard('Apse ice',(x,-.7+rng.random()*.5,.02),rng.uniform(.35,1.8),
                  (rng.uniform(.15,.38),.25),[crystal],(side*.28,-.2))

    def gate():
        arch(3.76,7.8,stone,mould,bronze)
        for side in (-1,1):
            for i in range(4):
                x=side*(3.60+i*.12)
                ob=shard('Hanging icicle',(0,0,0),.6+i*.23,(.10,.08),[crystal])
                ob.rotation_euler.x=math.pi;ob.location=(x,-.68,4.26-i*.18)
        tube('Bell chain',[(0,-.42,7.7),(0,-.42,6.5)],.055,bronze)
        bpy.ops.mesh.primitive_cone_add(vertices=16,radius1=.46,radius2=.22,depth=.57,location=(0,-.42,6.22))
        finish(bpy.context.object,'Silent bronze bell',bronze)

    def mosaic():
        for radius,width in [(4.0,.036),(7.45,.045),(12.4,.047),(13.1,.038),(17.1,.044)]:
            ring('Inlaid bronze borders',radius,width,bronze,at=(0,0,.025),segments=96)
        for i in range(24):
            a=i*TAU/24
            r=12.75
            verts=[(r*math.cos(a),r*math.sin(a),.029)]
            verts += [((r+d)*math.cos(a+da),(r+d)*math.sin(a+da),.029)
                      for d,da in [(1.62,0),(0,.049),(-1.62,0),(0,-.049)]]
            poly('Choir tesserae',verts,[(0,1,2),(0,2,3),(0,3,4),(0,4,1)],mould if i%2 else crystal)
        for i in range(8):
            a=i*TAU/8
            pts=[(r*math.cos(a+d),r*math.sin(a+d),.03) for r,d in [(4,0),(7.2,.13),(11.7,0),(7.2,-.13)]]
            tube('Eight-point choir inlay',pts,.024,bronze,True)

    def reliquary():
        for p,d,m in [((0,0,.16),(2.24,1.74,.32),stone[2]),((0,0,.86),(1.62,1.31,1.20),stone[1]),
                      ((0,0,1.49),(2.06,1.66,.24),mould),((0,0,1.68),(1.61,1.27,.14),bronze)]:
            box('Reliquary pedestal',p,d,m,.08)
        for x in (-.72,.72):
            for y in (-.56,.56):
                tube('Gilt ribs',[(x,y,.28),(x,y,1.51)],.07,bronze)
        for x in (-.49,.49):
            ob=box('Vellum folio',(x,-.04,1.86),(.94,.92,.15),snow,.024)
            ob.rotation_euler.y=x*.21
            for j in range(7):
                ob=box('Ink ruling',(x,-.34+j*.09,1.934),(.57,.012,.006),bronze)
                ob.rotation_euler.y=x*.21
        for x in (-.83,.83):
            shard('Frost rim',(x,.51,1.55),.62,(.13,.12),[crystal],(x*.11,.1))

    asset('sanctum_apse',apse,(0,10,0))
    asset('sanctum_gate',gate,(-14,0,0))
    asset('sanctum_mosaic',mosaic,(0,0,0))
    asset('sanctum_reliquary',reliquary,(10,0,0))
    # Model each effect in local coordinates. Named roots are shared by the in-game timelines.
    effect_nodes=[]
    def fx(name, builder, at):
        before=set(scene.objects)
        builder()
        nodes=batches([o for o in scene.objects if o not in before])
        empty=bpy.data.objects.new(name,None);scene.collection.objects.link(empty)
        for obj in nodes:obj.parent=empty
        effect_nodes.append((empty,nodes,at))
    def lance():
        shard('Long spear body',(0,0,-1.25),3.8,(.31,.31),[crystal],(.09,0))
        for i in range(4):
            a=i*TAU/4
            x,y=math.cos(a),math.sin(a)
            shard('Lance flutes',(x*.24,y*.24,-.88),2.46,(.08,.08),[aura],(-x*.15,-y*.15))
    def cleave():
        # Curved blade surface, with a thin brighter edge.
        for r,width,mat in [(.91,.21,crystal),(1.0,.055,aura)]:
            verts=[]
            for i in range(44):
                a=(i/43-.5)*math.pi*.90
                w=width*(.18+.82*math.sin(i/43*math.pi))
                verts.extend([((r+w)*math.sin(a),-(r+w)*math.cos(a),.17),
                              ((r-w)*math.sin(a),-(r-w)*math.cos(a),.045)])
            faces=[]
            for i in range(0,86,2):
                face=(i,i+1,i+3,i+2)
                faces.extend([face,tuple(reversed(face))])
            poly('Hollow scythe wake',verts,faces,mat)
    def reliquary_fx():
        shard('Ice reliquary',(0,0,0),3.05,(.59,.52),[crystal],(.13,0))
        for i in range(4):
            a=i*TAU/4
            x,y=math.cos(a)*.46,math.sin(a)*.46
            shard('Rising facets',(x,y,.04),1.45+(i%2)*.45,(.22,.19),[aura],(x*.3,y*.3))
        ring('Votive base',.78,.06,warm,(0,0,.08),32)
    def procession():
        # A ribbed lance with a crown of side fins distinct from the plain frost spear.
        shard('Funeral prow',(0,0,-1.55),4.2,(.43,.36),[crystal])
        for i in range(6):
            a=i*TAU/6
            x,y=math.cos(a),math.sin(a)
            shard('Procession crown',(x*.64,y*.64,-.95),2.5,(.19,.17),[aura],(-x*.32,-y*.32))
        ring('Turned procession seal',.65,.04,aura,(0,0,-.82),24)
    def whiteout():
        for i in range(15):
            a=i*TAU/15
            shard('Bound storm core',(math.cos(a)*.45,math.sin(a)*.45,0),
                  .65+(i%6)*.34,(.23,.21),[crystal if i%3 else aura],(.16*math.cos(a),.16*math.sin(a)))
        for r in (.73,1.16):
            ring('Storm prison',r,.028,aura,(0,0,.48),36)
    for spec in [('Lance',lance,(-8,-8,0)),('Cleave',cleave,(-4,-8,0)),
                 ('Requiem',reliquary_fx,(0,-8,0)),('Procession',procession,(4,-8,0)),('Whiteout',whiteout,(8,-8,0))]:
        fx(*spec)
    export(PROPS/'sanctum_rites.glb',[o for root,nodes,_ in effect_nodes for o in [root,*nodes]])
    for node,nodes,at in effect_nodes:node.location=at
    save_stage(WORK/'frozen-sanctum-kit.blend',(16,-22,17),(0,1,2),29)


def save_stage(path, position, look, scale):
    scene=bpy.context.scene
    scene.world=scene.world or bpy.data.worlds.new('Sanctum dusk')
    scene.world.color=(.21,.21,.21)
    for name,at,power,color,size in [('Moon key',(8,-8,17),4400,(.65,.85,1),9),
            ('Amber fill',(-8,-4,10),2700,(1,.68,.40),8),
            ('Frost rim',(0,8,15),4000,(.28,.55,1),7)]:
        lamp=bpy.data.lights.new(name,'AREA');lamp.energy=power;lamp.color=color;lamp.size=size
        obj=bpy.data.objects.new(name,lamp);scene.collection.objects.link(obj);obj.location=at
        obj.rotation_euler=(Vector(look)-obj.location).to_track_quat('-Z','Y').to_euler()
    cam=bpy.data.objects.new('Sanctum review camera',bpy.data.cameras.new('Review'))
    scene.collection.objects.link(cam);scene.camera=cam;cam.location=position
    cam.rotation_euler=(Vector(look)-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.type='ORTHO';cam.data.ortho_scale=scale
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                space=area.spaces.active
                space.shading.color_type='MATERIAL'
                space.region_3d.view_location=look
                space.region_3d.view_rotation=cam.rotation_euler.to_quaternion()
                space.region_3d.view_distance=scale
    bpy.ops.wm.save_as_mainfile(filepath=str(path),compress=True)


def create_abbess():
    bpy.ops.wm.open_mainfile(filepath=str(ROOT/'raw/character-redesign/abbess-rigged.blend'))
    rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
    old=bpy.data.objects.get('Forged oath crown')
    if old:bpy.data.objects.remove(old,do_unlink=True)
    old=bpy.data.objects.get('Frozen oath stone')
    if old:bpy.data.objects.remove(old,do_unlink=True)
    silk=surface('Sanctum midnight velvet',(.037,.065,.095),.88)
    steel=surface('Blackened repoussé silver',(.14,.22,.26),.36,.77)
    trim=surface('Worn electrum engraving',(.46,.35,.19),.39,.74)
    ice=surface('Rimeglass',(.13,.43,.61),.29,.29,.34)
    frost=surface('Frozen blade edge',(.40,.68,.79),.32,.28,.72)
    pieces=[]
    def attach(group,bone):
        for obj in group:
            world=obj.matrix_world.copy()
            obj.parent=rig;obj.matrix_world=world
            v=obj.vertex_groups.new(name=bone)
            v.add(list(range(len(obj.data.vertices))),1,'REPLACE')
            mod=obj.modifiers.new('Armature weight','ARMATURE');mod.object=rig
            pieces.append(obj)

    # Fitted rigid armour plates follow the shoulders; the veil keeps its original skin.
    for side in (-1,1):
        bone='upper_arm.'+('R' if side<0 else 'L')
        x=side*19
        verts=[(x-11,-14,119),(x-11,2,120),(x,6,132),(x+11,2,119),
               (x+11,-14,119),(x,-16,127),(x,-4,137)]
        ob=poly('Gothic shoulder reliquary',verts,[(i,(i+1)%6,6) for i in range(6)],steel)
        select([ob]);solid=ob.modifiers.new('Forged plate thickness','SOLIDIFY');solid.thickness=1.1
        bpy.ops.object.modifier_apply(modifier=solid.name)
        detail=tube('Raised shoulder edge',verts[:6],.68,trim,True)
        attach(batches([ob,detail]),bone)

    # Layered pleats are one continuous skirt surface, weighted to the existing robe bones.
    verts=[];faces=[];rows=14;cols=64
    for j in range(rows+1):
        t=j/rows
        for i in range(cols+1):
            a=(i/cols-.5)*TAU
            r=1.4+math.sin(a*15+.9*t)*(.45+1.3*t)
            x=math.sin(a)*(19+8*t+r)
            y=2+math.cos(a)*(12.7+8.8*t+r)
            z=88-84*t+3.5*t*math.sin(a*5)
            verts.append((x,y,z))
    for j in range(rows):
        for i in range(cols):
            n=j*(cols+1)+i
            faces.append((n,n+cols+1,n+cols+2,n+1))
    robe=poly('Tapered choir mantle',verts,faces,silk)
    for face in robe.data.polygons:face.use_smooth=True
    robe.parent=rig
    mod=robe.modifiers.new('Robe skin','ARMATURE');mod.object=rig
    groups={n:robe.vertex_groups.new(name=n) for n in
            ['hips',*(f'Robe{s}{i}' for s in ('L','R','Back') for i in (0,1))]}
    for i,(x,y,z) in enumerate(verts):
        t=i//(cols+1)/rows
        side='L' if x>9 else 'R' if x<-9 else 'Back'
        root=max(0,1-t*3)
        tip=max(0,(t-.45)/.55)*(1-root)
        for name,weight in [('hips',root),('Robe'+side+'0',1-root-tip),('Robe'+side+'1',tip)]:
            if weight>0:groups[name].add([i],weight,'REPLACE')

    head=rig.data.bones['head'].head_local
    circlet=tube('Forged choir tiara',[(15*math.cos(i*TAU/60),head.y+13*math.sin(i*TAU/60),161.4)
                 for i in range(60)],1.28,steel,True)
    crowns=[circlet]
    for i in range(5):
        x=(i-2)*5.2;y=head.y-13+abs(i-2)*.62;h=13-abs(i-2)*3.5
        vs=[(x-2.1,y,161),(x,y-1.1,161+h),(x+2.1,y,161),(x,y+1.7,163)]
        crowns.append(poly('Cut steel crown leaf',vs,[(0,1,2),(0,3,1),(1,3,2),(2,3,0)],ice if i==2 else steel))
    attach(batches(crowns),'head')
    medallion=shard('Votive heart',(0,-27.8,117),13,(3.6,2.2),[ice],(0,-.85))
    frame=tube('Hammered pectoral setting',[(0,-28,115),(-5.8,-28,123),(0,-28,134),(5.8,-28,123)],
               .83,trim,True)
    attach(batches([frame,medallion]),'chest')

    hand=rig.data.bones['hand.R'].head_local
    x,y,z=hand.x-2.8,hand.y-2.8,hand.z
    staff=tube('Blackened scythe haft',[(x,y,z-80),(x,y,z+65)],1.58,steel)
    grip=[tube('Bound silver grip',[(x+1.66*math.cos(a*TAU/12),y+1.66*math.sin(a*TAU/12),z+h)
          for a in range(12)],.34,trim,True) for h in range(-9,10,3)]
    blade=[];blade_edge=[]
    for i in range(25):
        t=i/24
        px=x-41*t;pz=z+63+math.sin(t*math.pi*.94)*8-14*t*t
        width=(.53+.47*math.sin(math.pi*t))*(10*(1-t)**.65+1)
        blade.extend([(px,y-1.55,pz),(px,y-1.62,pz-width)])
        blade_edge.extend([(px,y-1.64,pz-width*.83),(px,y-1.63,pz-width)])
    faces=[]
    for i in range(0,48,2):
        f=(i,i+1,i+3,i+2);faces.extend([f,tuple(reversed(f))])
    attach(batches([staff,*grip,poly('Forged scythe',blade,faces,steel),
                    poly('Glacial cutting edge',blade_edge,faces,frost)]),'hand.R')

    # All forged pieces share the same armature, so regroup by material across bones.
    # Blender preserves each vertex group when joining the pieces.
    bpy.context.view_layer.update()
    batches(pieces)

    # Independent authored windups. Frame 36 is the pose used by the release event.
    styles={
        'Scythe sweep': {'upper_arm.R':(.40,-.86,-1.05),'forearm.R':(-.50,.12,-.53),
                         'chest':(-.12,.03,-.39),'head':(.06,0,.20),'upper_arm.L':(-.10,-.10,-.12)},
        'Lance command': {'upper_arm.L':(-1.16,.12,.18),'forearm.L':(-.69,0,0),
                          'chest':(-.08,0,.21),'head':(.09,0,-.12),'upper_arm.R':(-.11,.19,.10)},
        'Sing requiem': {'upper_arm.L':(-.84,-.35,.35),'forearm.L':(-1.04,0,.10),
                         'upper_arm.R':(-.54,.21,-.24),'forearm.R':(-.77,0,0),'head':(-.22,0,0)},
        'Send procession': {'upper_arm.L':(-.95,.43,.89),'forearm.L':(-.31,0,.15),
                             'upper_arm.R':(-.62,-.28,-.36),'chest':(-.10,.03,.31),'head':(-.04,0,-.20)},
        'Invoke whiteout': {'upper_arm.L':(-1.17,-.37,.56),'forearm.L':(-.78,0,.15),
                            'upper_arm.R':(-.95,.34,-.38),'forearm.R':(-.9,0,-.12),
                            'chest':(-.26,0,0),'head':(-.32,0,0)},
    }
    ad=rig.animation_data
    for title,joints in styles.items():
        act=bpy.data.actions.new(title);ad.action=act
        for frame,amount in [(0,0),(8,.13),(15,.35),(24,.71),(32,.88),(36,1),(41,.94),(51,.72),(64,.38),(72,0)]:
            for bone in rig.pose.bones:
                bone.rotation_mode='XYZ';bone.rotation_euler=(0,0,0);bone.location=(0,0,0)
                angles=joints.get(bone.name,(0,0,0))
                if bone.name.startswith(('Mantle','Robe')):
                    phase=frame/72*TAU+(.75 if bone.name.endswith('1') else 0)
                    angles=(math.sin(phase)*.11,0,math.sin(phase+.4)*.06)
                basis=bone.bone.matrix_local.to_quaternion()
                q=Quaternion((1,0,0),angles[0]*amount)@Quaternion((0,1,0),angles[1]*amount)@Quaternion((0,0,1),angles[2]*amount)
                bone.rotation_euler=(basis.inverted()@q@basis).to_euler()
                bone.keyframe_insert('rotation_euler',frame=frame)
                bone.keyframe_insert('location',frame=frame)
        slot=ad.action_slot
        ad.action=None
        track=ad.nla_tracks.new();track.name=title
        strip=track.strips.new(title,0,act)
        if slot:strip.action_slot=slot
    bpy.context.scene.frame_set(0)
    meshes=[o for o in bpy.context.scene.objects if o.type=='MESH']
    export(WORK/'abbess-sanctum.glb',[rig,*meshes],True)
    bpy.ops.wm.save_as_mainfile(filepath=str(WORK/'abbess-sanctum.blend'),compress=True)


if __name__=='__main__':
    {'kit':create_kit,'abbess':create_abbess}[sys.argv[-1]]()
