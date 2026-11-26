"""Rebuild Ithera in Blender, keeping an editable rig and the web export."""
import importlib.util
import math
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Matrix, Quaternion, Vector

spec = importlib.util.spec_from_file_location('sanctum', Path(__file__).with_name('build-frozen-sanctum.py'))
kit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(kit)
bpy.ops.wm.open_mainfile(filepath=str(kit.WORK / 'abbess-sanctum.blend'))
rig = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
bones = rig.pose.bones
scene = bpy.context.scene
animation = rig.animation_data
bpy.context.preferences.filepaths.save_version = 0

for track in list(animation.nla_tracks):
    animation.nla_tracks.remove(track)
animation.action = None
for action in list(bpy.data.actions):
    bpy.data.actions.remove(action)
animation.use_nla = False
for bone in bones:
    bone.rotation_mode = 'QUATERNION'
    bone.matrix_basis = Matrix.Identity(4)

# Preserve the fitted armour and textured face. Cut away the old weapon from its material batches.
for obj in [o for o in scene.objects if o.type == 'MESH' and o.name != 'OldLady']:
    replaced = ['hand.R']
    if obj.data.materials[0].name in {'Blackened repoussé silver','Rimeglass'}:
        replaced += ['head','upper_arm.L','upper_arm.R']
    if obj.data.materials[0].name=='Rimeglass':
        replaced += ['chest']
    if obj.data.materials[0].name=='Worn electrum engraving':
        replaced += ['upper_arm.L','upper_arm.R']
    groups = {obj.vertex_groups[name].index for name in replaced if obj.vertex_groups.get(name)}
    indices = [v.index for v in obj.data.vertices if any(g.group in groups and g.weight > .99 for g in v.groups)]
    if not indices:
        continue
    mesh = bmesh.new()
    mesh.from_mesh(obj.data)
    mesh.verts.ensure_lookup_table()
    bmesh.ops.delete(mesh, geom=[mesh.verts[i] for i in indices], context='VERTS')
    mesh.to_mesh(obj.data)
    mesh.free()
    if not obj.data.polygons:
        bpy.data.objects.remove(obj, do_unlink=True)

def skin(obj, weights):
    obj.parent = rig
    groups = {}
    for i, influences in enumerate(weights):
        for name, amount in influences:
            if amount <= 0:
                continue
            if name not in groups:
                groups[name] = obj.vertex_groups.new(name=name)
            groups[name].add([i], amount, 'REPLACE')
    obj.modifiers.new('Abbess deformation', 'ARMATURE').object = rig
    return obj

def attach(obj, name):
    return skin(obj, [[(name, 1)]] * len(obj.data.vertices))

# Open the front of the cope and shorten the inner habit at the shin.
body = bpy.data.objects['OldLady']
for v in body.data.vertices:
    dominant = max(v.groups, key=lambda g: g.weight, default=None)
    if dominant and body.vertex_groups[dominant.group].name.startswith('shin.') and v.co.z < 46:
        front = max(0,min(1,(7-v.co.y)/16))
        blend = min(1,max(0,(58-v.co.z)/58))
        v.co.z += (21+9*front) * blend
        v.co.x *= 1-.21*blend
        v.co.y = 1+(v.co.y-1)*(1-.16*blend)
old = bpy.data.objects['Tapered choir mantle']
silk = old.data.materials[0]
bpy.data.objects.remove(old, do_unlink=True)
metal = bpy.data.materials.get('Blackened repoussé silver') or kit.surface('Blackened repoussé silver',(.14,.22,.26),.36,.77)
gold = bpy.data.materials['Worn electrum engraving']
frost = kit.surface('Sharpened rimeglass', (.22, .48, .64), .28, .55, .3)
leather = kit.surface('Oil-dark seals and hide', (.08, .031, .026), .79)
brocade = kit.surface('Faded oxblood brocade', (.135, .039, .053), .84, .05)
silk.diffuse_color = (.049,.075,.103,1)
silk.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value = silk.diffuse_color

# Make the crest follow the headcloth, with a low circlet and a chased three-point brow.
head = rig.data.bones['head'].head_local
crest = []
for i in range(37):
    a = (i/36-.5)*math.pi*1.8
    crest.append((math.sin(a)*14.9, head.y-math.cos(a)*13.3,
                  156.2+4.4*math.cos(a)+.52*math.cos(a*5)))
for offset in (0,1.65):
    attach(kit.tube('Hood circlet',[(x,y,z+offset) for x,y,z in crest],.62,metal if not offset else gold),'head')
for i in (-1,0,1):
    x=i*6
    y=head.y-13.6+1.1*abs(i)
    v=[(x-2.9,y,160),(x+2.9,y,160),(x+.5,y+1.9,169-3*abs(i)),(x,y-1.5,163.7)]
    attach(kit.poly('Crest finial',v,[(0,1,3),(1,2,3),(2,0,3),(0,2,1)],metal),'head')
    attach(kit.tube('Fine crest ridge',[v[3],v[2]],.28,gold),'head')
attach(kit.shard('Choir heart',(0,-27.8,117),13,(3.2,2.0),[frost],(0,-.85)),'chest')

# Concentric forged lames articulate with the upper arms without lifting over the face.
for side in (-1,1):
    joint = 'upper_arm.'+('R' if side<0 else 'L')
    for layer in range(3):
        reach = 24+layer*3.9
        path=[(side*(reach-6),-13+layer,130-layer*4.3),
              (side*(reach+1),-17+layer,129-layer*4.4),
              (side*(reach+7),-12+layer,128-layer*4.5),
              (side*(reach+7),-3-layer,126-layer*4.2),
              (side*(reach+4),2-layer,127-layer*4.3),
              (side*(reach-5),3-layer,128-layer*4.5)]
        peak=(side*(reach+.4),-7,135-layer*4.15)
        faces=[(i,(i+1)%6,6) if side>0 else (6,(i+1)%6,i) for i in range(6)]
        plate=kit.poly('Forged shoulder lame',path+[peak],faces,metal)
        kit.select([plate])
        bevel=plate.modifiers.new('Folded steel rim','SOLIDIFY')
        bevel.thickness=.67
        bpy.ops.object.modifier_apply(modifier=bevel.name)
        for p in plate.data.polygons:
            p.use_smooth = True
        attach(plate,joint)
        attach(kit.tube('Chased shoulder rim',path[1:5],.36,gold),joint)

def robe_point(angle, t):
    fold = math.cos(angle*12+.7*t) * (.6+1.6*t)
    return (math.sin(angle)*(19+13*t+fold),
            1+math.cos(angle)*(14+11*t+fold),
            89-(62+18*math.cos(angle))*t + 2.0*t*math.sin(angle*9))
def robe_weights(point, t):
    side = 'L' if point[0] > 10 else 'R' if point[0] < -10 else 'Back'
    root = max(0,1-3*t)
    tip = max(0,(t-.39)/.61)*(1-root)
    return [('hips',root),('Robe'+side+'0',1-root-tip),('Robe'+side+'1',tip)]

verts, faces, weights = [], [], []
for row in range(19):
    for col in range(65):
        t = row/18
        a = (col/64-.5)*(math.tau-1.23*t)
        p = robe_point(a,t)
        verts.append(p)
        weights.append(robe_weights(p,t))
        if row and col:
            i = row*65+col
            faces.append((i-66,i-1,i,i-65))
cope = skin(kit.poly('Split ceremonial cope', verts, faces, silk), weights)
silk.use_backface_culling = False
for face in cope.data.polygons:
    face.use_smooth = True

# Embroidered ribbons along the hem and two lined front panels.
panels=[]
for side in (-1, 1):
    verts, weights, faces = [], [], []
    for i in range(23):
        t = i/22
        edge = (math.pi-.615*t)*side
        for col in range(7):
            a = edge-side*(col*.045)
            x, y, z = robe_point(a,t)
            p = x+.42*math.sin(a), y+.5*math.cos(a), z+.12
            verts.append(p)
            weights.append(robe_weights(p,t))
            if i and col:
                j=i*7+col
                faces.append((j-8,j-1,j,j-7))
    panel = kit.poly('Woven orphrey',verts,faces,brocade)
    panel.data.materials.append(gold)
    for i,p in enumerate(panel.data.polygons):
        p.material_index = 1 if i%6 in (0,5) or i//6 in (0,21) else 0
        p.use_smooth = True
    if side > 0:
        # Both sides use the same outward winding.
        bm = bmesh.new()
        bm.from_mesh(panel.data)
        bmesh.ops.reverse_faces(bm, faces=list(bm.faces))
        bm.to_mesh(panel.data)
        bm.free()
    panels.append(skin(panel,weights))
kit.select(panels)
bpy.ops.object.join()

# The scythe is built around a weighted handle located inside the curled palm.
hand = bones['hand.R'].bone
palm = hand.head_local.lerp(hand.tail_local, .54) + Vector((.25, -.2, .45))
x,y,z = palm
parts = [kit.tube('Tapered ash haft',[(x,y,z-64),(x,y,z+71)],1.25,leather),
         kit.tube('Forged socket',[(x,y,z+51),(x,y,z+73)],2.25,metal),
         kit.tube('Chased ferrule',[(x,y,z-66),(x,y,z-58)],1.7,metal)]
parts.append(kit.tube('Leather spiral binding',[(x+1.42*math.cos(i*.29),y+1.42*math.sin(i*.29),z-13+i*.29)
                                              for i in range(96)],.28,gold))
blade_verts, blade_faces = [], []
for i in range(34):
    t=i/33
    px, pz = x-52*t, z+69+11*math.sin(t*math.pi*.93)-17*t*t
    width = max(.20,(13+8*math.sin(math.pi*t))*(1-t)**.7)
    thickness = 1.1*(1-.8*t)
    blade_verts.extend([(px,y,pz),(px,y-thickness,pz-width*.70),
                        (px,y,pz-width),(px,y+thickness,pz-width*.70)])
    if i:
        for j in range(4):
            a=4*(i-1)+j
            b=4*(i-1)+(j+1)%4
            blade_faces.append((a,b,b+4,a+4))
blade=kit.poly('Hollow-ground glacial blade',blade_verts,blade_faces,metal)
blade.data.materials.append(frost)
for i,face in enumerate(blade.data.polygons):
    face.material_index = 1 if i%4 in (1,2) else 0
    face.use_smooth = True
parts.append(blade)
for i, height in enumerate((53,58,64,70,-62)):
    parts.append(kit.tube('Cast scythe collar',[(x+2.39*math.cos(a*math.tau/16),y+2.39*math.sin(a*math.tau/16),z+height)
                     for a in range(16)],.41 if i!=4 else .28,gold,True))
# Small inlaid marks read at close range, while the narrow edge stays bright at gameplay distance.
for i in range(5):
    x1=x-5-i*6.2
    z1=z+63+math.sin(i*.39)*4
    parts.append(kit.tube('Blade inlay',[(x1+1.4,y-1.08,z1+2),(x1,y-1.25,z1),
                           (x1+1.4,y-1.12,z1-2),(x1+2.8,y-1.08,z1)],.20,gold,True))
for obj in parts:
    attach(obj,'hand.R')

# Stable sockets on the actual blade let the game draw a trail from the animated cutting edge.
kit.select([rig])
bpy.ops.object.mode_set(mode='EDIT')
for name,point in [('ScytheHeel',blade_verts[2]),('ScytheTip',blade_verts[-6])]:
    socket=rig.data.edit_bones.new(name)
    socket.parent=rig.data.edit_bones['hand.R']
    socket.head=point
    socket.tail=(point[0],point[1],point[2]+2)
bpy.ops.object.mode_set(mode='OBJECT')
bones = rig.pose.bones

V = Vector
Z = V((0,0,1))
eye_base = {b.name:b.bone.matrix_local.to_quaternion() for b in bones}
driven = set()

def rotate(name, angles):
    b = bones.get(name)
    if b:
        q = eye_base[name]
        b.rotation_quaternion = q.inverted() @ Euler(angles).to_quaternion() @ q
        driven.add(name)

def orient(bone, q, position=None):
    bone.matrix = Matrix.Translation(bone.head if position is None else position) @ q.to_matrix().to_4x4()
    driven.add(bone.name)
    bpy.context.view_layer.update()

def aim(bone, delta):
    orient(bone, (bone.tail-bone.head).rotation_difference(delta) @ bone.matrix.to_quaternion())

def reach(upper, lower, end, target, pole, orientation):
    a, b, c = (bones[name] for name in (upper,lower,end))
    root = a.head.copy()
    line = V(target)-root
    length = min(a.length+b.length-.12, max(abs(a.length-b.length)+.12,line.length))
    line.normalize()
    bend = V(pole)-line*V(pole).dot(line)
    bend.normalize()
    along = (length**2+a.length**2-b.length**2)/(2*length)
    joint = root+line*along+bend*math.sqrt(max(0,a.length**2-along**2))
    aim(a,joint-root)
    endpoint=root+line*length
    aim(b,endpoint-b.head)
    orient(c,orientation @ eye_base[end],endpoint)

def feet(walk, phase):
    for side, sign, offset in (('R',-1,0),('L',1,.5)):
        p=(phase+offset)%1
        stride=118
        ground=.60
        travel=stride*(p-ground/2)
        lift=0
        pitch=0
        if walk and p>=ground:
            swing=(p-ground)/(1-ground)
            travel=stride*(ground/2 + (1-ground)*swing - (swing*swing*(3-2*swing)))
            lift=10.0*math.sin(math.pi*swing)**1.25
            pitch=-.27*math.sin(math.tau*swing)
        rest=bones['foot.'+side].bone.head_local
        target=(sign*16.3,rest.y+(travel if walk else sign*5),rest.z+lift)
        reach('thigh.'+side,'shin.'+side,'foot.'+side,target,(.17*sign,-1,.02),Quaternion((1,0,0),pitch))

# Staff orientation (vector from ferrule to blade) and hand targets are explicit actor-space poses.
# Animating the hands as targets also keeps release poses independent of inherited shoulder rotation.
def pose(right=(-36,-22,101), staff=(-.16,.02,1), left=(30,-24,99), torso=(0,0,0),
         gaze=(0,0,0), hip=(0,0,-3.7), fingers=.15, twist=0, left_turn=(0,0,0), jaw=0):
    return right, staff, left, torso, gaze, hip, fingers, twist, left_turn, jaw

neutral=pose()
sweep_wind=pose((-45,13,109),(-.38,.64,.75),(29,-26,109),(.03,.02,-.49),(-.04,.01,.41),(-5,2,-7),.5,-.28)
sweep_edge=pose((-43,-11,112),(-.79,.28,.55),(30,-38,109),(.01,.12,-.69),(0,0,.58),(-3,2,-7),.62,-.4)
sweep_through=pose((14,-47,114),(.48,-.70,.52),(-7,-34,122),(.15,-.10,.77),(-.10,0,-.64),(4,-4,-9),.6,.65)
sweep_brake=pose((22,-44,94),(.72,-.40,.57),(-14,-31,112),(.21,-.16,.86),(-.10,0,-.69),(6,-6,-8),.45,.55)
lance_point=pose((-39,-18,92),(0,.05,1),(14,-58,128),(.14,0,-.32),(-.05,0,.21),(-2,-1,-5),.55,.09,(-.94,.08,-.52))
lance_ready=pose((-42,-17,105),(-.08,.10,1),(33,-30,119),(-.08,.04,.14),(.04,0,-.22),(-2,0,-3),.60,.02,(-.48,.1,.46))
sing_bow=pose((-23,-33,106),(-.08,.04,1),(3,-32,124),(.16,0,.05),(.22,0,-.15),(0,1,-5),.5,0,(.22,.1,-.60),.05)
sing_full=pose((-39,-31,111),(-.20,.08,.98),(29,-39,136),(-.13,0,-.09),(-.19,0,.05),(0,0,-2.5),.04,0,(-.48,-.1,.13),.27)
march_coil=pose((-29,-23,132),(-.83,.12,.55),(31,-28,116),(-.04,.16,-.35),(.03,-.1,.25),(-4,0,-6),.58,-.22)
march_open=pose((-51,-15,110),(-.62,-.12,.83),(45,-37,124),(.09,-.08,.23),(-.10,.04,-.13),(4,-4,-5),.12,.28,(.20,0,-.16))
storm_high=pose((-41,-17,173),(-.88,.22,.49),(21,-24,168),(-.15,-.12,-.1),(-.16,0,.12),(0,-2,-4),.18,.3,(-.63,0,-.2),.15)
storm_drop=pose((-29,-42,104),(.11,.30,.95),(26,-48,107),(.26,.06,.05),(-.13,0,-.07),(0,-4,-11),.10,-.12,(.31,0,-.24),.31)
mist_pull=pose((-34,-13,103),(-.42,.31,.86),(13,7,131),(-.07,-.14,.46),(.02,.08,-.39),
               (3,3,-6),.78,.13,(-.2,-.36,.89),.07)
mist_gather=pose((-39,-12,102),(-.36,.10,.93),(14,-31,138),(-.12,-.08,.22),(.02,.04,-.19),
                 (2,2,-5),.65,.25,(-.75,.14,-.35),.10)
mist_release=pose((-43,-20,96),(-.25,.26,.94),(17,-58,110),(.31,.02,-.31),(-.13,.05,.20),
                  (-2,-5,-8),.10,-.20,(-1.02,.12,-.45),.19)
stagger=pose((-37,2,106),(-.41,.28,.88),(39,-9,113),(-.22,-.09,-.15),(-.23,.05,.31),(1,5,-7),.3,-.15,jaw=.12)
fall=pose((-35,10,42),(-.82,.51,.24),(18,-34,39),(.86,.36,-.1),(.36,.24,.14),(0,8,-48),.22,.2,jaw=.10)

def blend(a,b,t):
    return tuple(tuple(x+(y-x)*t for x,y in zip(av,bv)) if isinstance(av,tuple) else av+(bv-av)*t
                 for av,bv in zip(a,b))

def apply(data, phase=0, walk=False, veil=0, vocal=0):
    for name in driven:
        bones[name].matrix_basis=Matrix.Identity(4)
    right,staff,left,torso,gaze,hip,fingers,twist,left_turn,jaw=data
    h=bones['hips']
    h.location=eye_base['hips'].inverted() @ V(hip)
    driven.add('hips')
    rotation=math.sin(math.tau*phase) if walk else 0
    rotate('hips',(0,.045*rotation,-.10*rotation))
    rotate('chest',torso)
    rotate('chest-1',(torso[0]*.27,torso[1]*.35,torso[2]*.21))
    rotate('head',gaze)
    rotate('DEF-jaw',(.10*math.sin(vocal)+jaw,0,0))
    for side,lag in (('L',.3),('R',-.9),('Back',1.2)):
        for segment in (0,1):
            wave=math.sin(phase*math.tau+lag-segment*.72)
            rotate(f'Mantle{side}{segment}',(.05*veil+.064*wave, .02*wave, -.044*wave+.025*veil))
            rotate(f'Robe{side}{segment}',(.047*veil+(.145 if walk else .028)*wave,
                                            .036*wave, .041*wave-.031*veil))
    bpy.context.view_layer.update()
    feet(walk,phase)
    axis=V(staff).normalized()
    weapon=Quaternion(axis,twist) @ Z.rotation_difference(axis)
    reach('upper_arm.R','forearm.R','hand.R',right,(-.88,.72,-.49),weapon)
    reach('upper_arm.L','forearm.L','hand.L',left,(.85,.72,-.62),Euler(left_turn).to_quaternion())
    for name in ('index','middle','ring','pinky'):
        for j in (1,2,3):
            # The joints curl toward the handle; the open hand articulates with each spell.
            rotate(f'f_{name}.{j:02}.R',((.33 if j==1 else .64),.025,0))
            rotate(f'f_{name}.{j:02}.L',((.07 if j==1 else .6)*fingers*(.30 if name=='index' else 1),0,0))
    rotate('thumb.02.R',(.24,.30,-.16))

def record(name, end, sample):
    act = bpy.data.actions.new(name)
    animation.action=act
    rotations={}
    for frame in range(end+1):
        sample(frame)
        for name_bone in sorted(driven):
            b=bones[name_bone]
            q=b.rotation_quaternion.copy()
            if name_bone in rotations:
                q.make_compatible(rotations[name_bone])
            b.rotation_quaternion=q
            rotations[name_bone]=q
            b.keyframe_insert('rotation_quaternion',frame=frame,group=name_bone)
        for name_bone in ('hips','foot.R','foot.L'):
            bones[name_bone].keyframe_insert('location',frame=frame,group=name_bone)
    slot=animation.action_slot
    for curve in act.layers[0].strips[0].channelbag(slot).fcurves:
        for key in curve.keyframe_points:
            key.interpolation='LINEAR'
    animation.action=None
    track=animation.nla_tracks.new()
    track.name=name
    strip=track.strips.new(name,0,act)
    strip.action_slot=slot

def idle(frame):
    x=frame/96*math.tau
    apply(pose(torso=(-.018+.021*math.sin(x),0,0),gaze=(0,.023*math.cos(x),.026*math.sin(x)),
               hip=(0,0,-3.7+.6*math.sin(x))),frame/96)

def walk(frame):
    p=frame/32
    s,c=math.sin(math.tau*p),math.cos(math.tau*p)
    apply(pose((-37,-21+6*s,102+1.6*c),(-.21,.14+.16*s,1),(30,-23-12*s,97+2*c),
               (.067,.046*s,.12*s),(0,-.035*s,-.095*s),
               (2.5*s,0,-10.5-1.65*math.cos(math.tau*p*2)),.28,.12),
          p,True,.5)

def performance(name, keys, *, vocal=False, gust=1):
    def sample(frame):
        for i,(end,last) in enumerate(keys[1:],1):
            if frame<=end:
                start,first=keys[i-1]
                t=(frame-start)/(end-start)
                data=blend(first,last,t*t*(3-2*t))
                apply(data,frame/58,veil=gust*math.sin(math.pi*frame/keys[-1][0]),vocal=frame*.68 if vocal else 0)
                break
    record(name,keys[-1][0],sample)

record('Idle',96,idle)
record('Walk',32,walk)
performance('Scythe sweep',[(0,neutral),(9,sweep_wind),(25,sweep_edge),(28,sweep_through),(32,sweep_brake),(35,neutral)],gust=2)
performance('Lance command',[(0,neutral),(13,lance_ready),(31,lance_ready),(37,lance_point),(42,lance_point),(46,neutral)])
performance('Sing requiem',[(0,neutral),(18,sing_bow),(38,sing_bow),(53,sing_full),(67,sing_full),(72,sing_bow)],vocal=True)
performance('Send procession',[(0,neutral),(18,march_coil),(32,march_coil),(41,march_open),(49,march_open),(54,neutral)],gust=1.5)
performance('Invoke whiteout',[(0,neutral),(23,sing_bow),(45,storm_high),(53,storm_high),(58,storm_drop),(67,storm_drop),(83,sing_bow)],vocal=True,gust=3)
performance('Release black mist',[(0,neutral),(16,mist_pull),(34,mist_gather),
                                  (40,mist_release),(47,mist_release),(57,neutral)],gust=2.2)
performance('Hit',[(0,neutral),(4,stagger),(10,stagger),(23,neutral)],gust=1.8)
performance('Death',[(0,neutral),(12,stagger),(29,storm_drop),(53,fall),(74,fall)],gust=1.4)

animation.use_nla=True
# Open the editable scene with the neutral pose and each source piece individually selectable.
for track in animation.nla_tracks:
    track.mute = track.name!='Idle'
kit.select([rig])
scene.frame_start=0
scene.frame_end=96
scene.frame_set(0)
bpy.ops.wm.save_as_mainfile(filepath=str(kit.WORK/'abbess-performance.blend'),compress=True)
for track in animation.nla_tracks:
    track.mute = False
body=bpy.data.objects['OldLady']
accents=[o for o in scene.objects if o.type=='MESH' and o!=body]
kit.select(accents)
bpy.ops.object.join()
accents[0].name='Abbess regalia'
kit.export(kit.WORK/'abbess-performance.glb',[rig,body,accents[0]],True)
