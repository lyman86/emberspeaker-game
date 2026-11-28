"""Re-cut the Forge cast in Blender around complete deform meshes and captured motion."""
import json
import math
import struct

import bpy
from mathutils import Matrix, Quaternion, Vector
import numpy as np


V=Vector
Q=Quaternion
M=Matrix
FWD=M.Rotation(math.pi/2,4,'X')
PREFIX='mixamorig:'
ACTORS={
    'forgeking':('necro_pc','ax_idle','m_walk','ax_hit','fall_back'),
    'forgeminer':('warrior_pc','idle_plain','m_walk','hit','fall_back'),
    'boilermonk':('mage','idle_plain','walk_back','hit','death'),
    'slaggeneral':('roland','ax_idle','ss_run','ss_hit','ss_death'),
    'forge_mara':('arissa','idle_plain',None,None,None),
    'lavagolem':('elite','m_idle','m_walk','hit','m_death'),
}
BOOST={'forgeking':1.09,'forgeminer':1.07,'boilermonk':.93,'slaggeneral':1.10,'forge_mara':1.,'lavagolem':1.12}
WORN={'forgeking':(.81,.66,.57),'forgeminer':(.86,.78,.68),'boilermonk':(.65,.68,.60),
      'slaggeneral':(.89,.78,.66),'forge_mara':(.86,.79,.67),'lavagolem':(.69,.53,.40)}

# Frames match the combat controller's sweep, impact and release markers.
KING_CLIPS={
    'Two blows':[(0,'ax_idle',.12),(10,'ax_horiz',.16),(23,'ax_horiz',.24),(28,'ax_horiz',.39),
                 (32,'ax_down',.24),(36,'ax_down',.43),(43,'ax_down',.59),(53,'ax_idle',.12)],
    'Deep strike':[(0,'ax_idle',.12),(14,'ax_down',.16),(28,'ax_down',.26),
                   (34,'ax_down',.43),(41,'ax_down',.60),(55,'ax_idle',.12)],
    'Open the rails':[(0,'ax_idle',.12),(18,'cast2h',.38),(31,'cast2h',.48),(36,'cast2h',.63),
                      (52,'cast2h',.77),(63,'ax_idle',.12)],
    'Drop the molds':[(0,'ax_idle',.12),(23,'raise',.20),(33,'raise',.57),(40,'ax_down',.43),
                      (46,'raise',.62),(50,'ax_down',.44),(62,'ax_idle',.12)],
    'Furnace backwash':[(0,'ax_idle',.12),(21,'ax_down',.19),(44,'raise',.65),(48,'raise',.73),
                        (53,'ax_down',.43),(64,'ax_down',.59),(82,'ax_down',.76),(100,'ax_idle',.12)],
}
FIST_CLIPS={
    'Two blows':[(0,'m_idle',.02),(17,'m_swipe',.20),(25,'m_swipe',.32),(28,'m_swipe',.52),
                 (39,'m_swipe',.71),(53,'m_idle',.02)],
    'Deep strike':[(0,'m_idle',.02),(12,'m_roar',.20),(28,'m_jump',.06),(34,'m_jump',.48),
                   (43,'m_jump',.61),(55,'m_idle',.02)],
}


def bones(rig):
    return {b.name.removeprefix(PREFIX):b for b in rig.pose.bones}


def native_bind(path):
    # Blender reorients some bones to point along their child. Retain the glTF rest axes as
    # a reference so captured global rotations transfer into the actual deform-bone basis.
    data=path.read_bytes()
    length=struct.unpack_from('<I',data,12)[0]
    doc=json.loads(data[20:20+length]);result={}
    def walk(index,parent):
        node=doc['nodes'][index];x,y,z,w=node.get('rotation',(0,0,0,1))
        a=M.LocRotScale(V(node.get('translation',(0,0,0))),Q((w,x,y,z)),V(node.get('scale',(1,1,1))))
        if 'matrix' in node:
            values=node['matrix'];a=M([values[i:i+4] for i in range(0,16,4)]).transposed()
        world=parent@a;key=node.get('name','')
        if key.startswith(PREFIX):result[key.removeprefix(PREFIX)]=(FWD@world@FWD.inverted()).to_quaternion()
        for c in node.get('children',[]):walk(c,world)
    for root in doc['scenes'][doc.get('scene',0)]['nodes']:walk(root,M.Identity(4))
    return result


class Capture:
    def __init__(self,file):
        scene=bpy.context.scene;before=set(scene.objects)
        bpy.ops.import_scene.gltf(filepath=str(file))
        self.objects=set(scene.objects)-before
        self.joints={o.name.removeprefix(PREFIX):o for o in self.objects if o.name.startswith(PREFIX)}
        self.tracks={}
        for o in self.joints.values():
            if not o.animation_data:continue
            for track in o.animation_data.nla_tracks:
                track.mute=True
                strip=track.strips[0];a=strip.action
                self.tracks.setdefault(a.name,[]).append((o,a,strip.action_slot))
        self.active=None
        self.cache={}

    def sample(self,name,fraction):
        key=(name,round(fraction,5))
        if key in self.cache:return self.cache[key]
        if name!=self.active:
            for o,_,_ in self.tracks.get(self.active,()):o.animation_data.action=None
            for o,action,slot in self.tracks[name]:
                o.animation_data.action=action;o.animation_data.action_slot=slot
            self.active=name
        first,last=self.tracks[name][0][1].frame_range
        frame=first+(last-first)*fraction
        bpy.context.scene.frame_set(math.floor(frame),subframe=frame%1)
        pose={key:o.matrix_world.to_quaternion() for key,o in self.joints.items()}
        ankle=min(self.joints[n].matrix_world.translation.z for n in ('RightFoot','LeftFoot'))
        origin=self.joints['Hips'].matrix_world.translation.copy()
        self.cache[key]=(pose,origin,ankle)
        return self.cache[key]

    def close(self):
        for o in self.objects:bpy.data.objects.remove(o,do_unlink=True)


def tint_material(obj,tint,directory):
    for mat in obj.data.materials:
        if not mat or not mat.use_nodes:continue
        shader=next((n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
        if not shader:continue
        slot=shader.inputs['Base Color']
        if not slot.is_linked:continue
        im=slot.links[0].from_node
        if im.type!='TEX_IMAGE' or not im.image:continue
        image=im.image
        w,h=image.size
        name='dyed_'+image.name.split('.')[0]+'.png'
        if name in bpy.data.images:
            im.image=bpy.data.images[name];continue
        if min(w,h)==0:continue
        raw=np.empty(w*h*4,dtype=np.float32);image.pixels.foreach_get(raw);p=raw.reshape(-1,4)
        c=p[:,:3].copy()
        l=c@np.array([.25,.62,.13],dtype=np.float32)
        p[:,:3]=np.maximum(c*.72+l[:,None]*.28,0)*np.array(tint,dtype=np.float32)
        dyed=bpy.data.images.new(name,width=w,height=h,alpha=True)
        dyed.pixels.foreach_set(raw);dyed.file_format='PNG';dyed.filepath_raw=str(directory/name);dyed.save()
        im.image=dyed


def add_bone(rig,name,parent,head,tail):
    b=rig.data.edit_bones.new(name);b.head=head;b.tail=tail
    b.parent=rig.data.edit_bones[parent];b.use_deform=True


def local_hand(rig,bone,axis,pole,damping=1):
    aim=V(axis).normalized()
    q=V((0,1,0)).rotation_difference(aim)
    if pole:
        # Align the hammer edge while allowing a few degrees of wrist roll.
        q=Q(aim,pole)@q
    b=rig.pose.bones[bone]
    desired=q.to_matrix().to_4x4();desired.translation=b.head
    value=rig.convert_space(pose_bone=b,matrix=desired,from_space='POSE',to_space='LOCAL').to_quaternion()
    b.rotation_quaternion=b.rotation_quaternion.slerp(value,damping)


def plant_chain(upper,lower,goal):
    shoulder=upper.head.copy()
    delta=goal-shoulder
    if delta.length<.01:return
    d=max(abs(upper.length-lower.length)+.005,min(delta.length,upper.length+lower.length-.005))
    axis=delta.normalized()
    bend=(lower.head-shoulder)-axis*(lower.head-shoulder).dot(axis)
    if bend.length<.01:bend=V((0,0,-1))+axis*axis.z
    bend.normalize()
    h=(d*d+upper.length**2-lower.length**2)/(2*d)
    elbow=shoulder+axis*h+bend*math.sqrt(max(0,upper.length**2-h*h))
    handpos=shoulder+axis*d
    for b,target in ((upper,elbow),(lower,handpos)):
        m=b.matrix.copy();q=(b.tail-b.head).normalized().rotation_difference((target-b.head).normalized())
        desired=(q.to_matrix()@m.to_3x3()).to_4x4();desired.translation=m.translation
        b.matrix=desired
        bpy.context.view_layer.update()

def left_grip(rig,front,amount):
    bpy.context.view_layer.update()
    upper,lower,palm=(rig.pose.bones[PREFIX+n] for n in ('LeftArm','LeftForeArm','LeftHand'))
    plant_chain(upper,lower,palm.head.lerp(front,amount))


def outfit(kind,api,rig,parts):
    src=api.src;m=api.Metals()
    joint=bones(rig)
    hip=joint['Hips'].bone.head_local
    brow=joint['Head'].bone.head_local
    shoulder=joint['Spine2'].bone.head_local
    skin=api.mat('Warm ash-stained cloth',(.18,.12,.079),.02,.88)
    coal=api.mat('Soot-black canvas',(.064,.050,.041),0,.89)
    red=api.mat('Faded oxblood canvas',(.176,.039,.031),0,.86)
    olive=api.mat('Damp olive cloth',(.089,.105,.066),0,.86)

    def weighted(o,bone):
        group=o.vertex_groups.new(name=bone)
        group.add(range(len(o.data.vertices)),1,'REPLACE')
        api.planar_uv(o,2.9)
        o.modifiers.new('Garment skin','ARMATURE').object=rig
        o.parent=rig
        parts.append(o)
        return o

    def piece(bone,f,*a,**kw):return weighted(f(*a,**kw),bone)
    def cloth(label,rows,mats,bone,flex=None):
        cols=len(rows[0]);n=len(rows)
        faces=[(j*cols+i,j*cols+i+1,(j+1)*cols+i+1,(j+1)*cols+i) for j in range(n-1)
               for i in range(cols-1) if j<n-2 or (i%7!=3)]
        o=piece(bone,src.poly,label,[point for row in rows for point in row],faces,mats)
        for p in o.data.polygons:p.use_smooth=True
        if flex:
            top=o.vertex_groups[bone];lower=o.vertex_groups.new(name=flex)
            for j in range(1,n):
                t=(j/(n-1))**1.35;i=list(range(j*cols,(j+1)*cols))
                top.add(i,1-t,'REPLACE');lower.add(i,t,'REPLACE')
        shell=o.modifiers.new('Thick edge of heavy fabric','SOLIDIFY')
        shell.thickness=.009
        bpy.context.view_layer.objects.active=o;bpy.ops.object.modifier_apply(modifier=shell.name)
        return o

    def hood(material,wide=.155):
        # Leave the sculpted brow, nose and jaw visible within an asymmetric cloth opening.
        rows=[]
        for j in range(10):
            v=j/9;rx=wide*(1.10-.89*v**2);ry=.161*(1-.93*v**2)
            gap=.64*(1-v**2)+.10
            row=[]
            for i in range(25):
                a=gap+i/24*(math.tau-2*gap)
                w=.012*math.sin(a*5+v*2)+.005*math.cos(a*9-v*3)
                row.append((brow.x+(rx+w)*math.sin(a)+.025*v,
                            brow.y+.035-(ry+w)*math.cos(a),brow.z-.16+.39*v+.017*math.sin(a+v)**2))
            rows.append(row)
        cloth('Weighted hood with raised hem',rows,material,PREFIX+'Head')
        for index in (0,-1):
            piece(PREFIX+'Head',api.tube,'Rolled seam',[row[index] for row in rows],.012,skin)

    def apron(material,long,front=True,width=.27):
        rows=[]
        direction=-1 if front else 1
        for j in range(15):
            v=j/14
            rows.append([(hip.x+(i/24-.5)*2*width*(.75+.31*v),
                         hip.y+direction*(.188+.125*v)+.024*math.sin(i*.6+v*2)*(v+.3),
                         hip.z+.074-v*long+v**5*(.055*math.sin(i*.82)+.037*math.cos(i*.48)))
                         for i in range(25)])
        cloth('Folded waistcloth' if front else 'Coat tails',rows,material,PREFIX+'Hips','Hem1' if front else 'Hem-1')
        piece(PREFIX+'Hips',api.tube,'Worn waistband',rows[0],.014,m.wood)

    def cape():
        rows=[]
        for j in range(19):
            v=j/18
            rows.append([(shoulder.x+(i/27-.5)*(.62+.095*v)+.08*v*v,
                          shoulder.y+.13+.22*v+.038*math.sin(i*.69-v*2)*(.5+v),
                          shoulder.z+.09-v*.94+v**5*(.080*math.sin(i*.62)+.12*(i/27)**3))
                          for i in range(28)])
        cloth('Coal-red cloak with hand-torn hem',rows,red,PREFIX+'Spine2','Mantle')
        for side in (-1,1):
            x=shoulder.x+side*.23
            piece(PREFIX+'Spine2',api.cylinder,'Worn bronze cloak fastening',
                  (x,shoulder.y-.117,shoulder.z+.048),.045,.033,m.bronze,(0,-1,0),n=14)

    def robe_body():
        rows=[]
        for j in range(14):
            v=j/13
            rx=.176+.134*math.sin(math.pi*v)**1.3
            ry=.135+.096*math.sin(math.pi*v)
            z=shoulder.z+.236-v*(shoulder.z-hip.z+.246)
            rows.append([(shoulder.x+(rx+.020*math.cos(a*7-v))*math.sin(a),
                          shoulder.y-(ry+.014*math.cos(a*8+v))*math.cos(a),z-.008*math.cos(a*3))
                         for a in (i*math.tau/28 for i in range(29))])
        o=cloth('Fitted charcoal cassock',rows,coal,PREFIX+'Spine2')
        g=o.vertex_groups[PREFIX+'Spine2']; w=o.vertex_groups.new(name=PREFIX+'Hips')
        for vert in o.data.vertices:
            p=max(0,min(1,(shoulder.z-vert.co.z)/max(.15,shoulder.z-hip.z)))
            if p>0:g.add([vert.index],1-p,'REPLACE');w.add([vert.index],p,'REPLACE')
        for i in (2,26):
            piece(PREFIX+'Spine2',api.tube,'Edge of sewn shoulder panel',[row[i] for row in rows[:5]],.009,skin)

    def handle(bone,p,length,is_hammer=False):
        x,y,z=p
        lo=(x,y,z-length*.37);hi=(x,y,z+length*.63)
        piece(bone,api.rod,'Split ashwood haft',lo,hi,.031 if is_hammer else .025,m.wood,n=12)
        piece(bone,api.rod,'Black leather binding',(x,y,z-.12),(x,y,z+.10),.044 if is_hammer else .033,m.rag,n=12)
        for i in range(11):
            z2=z-.15+i*.025
            piece(bone,api.disc_ring,'Grip cord',(x,y,z2),.043 if is_hammer else .033,.005,m.wood,n=10)
        return hi

    if kind=='forgeking':
        cape()
        apron(red,.62,width=.24)
        # Thin uneven crown sits behind his face.
        z=brow.z+.18
        for i in range(15):
            a=i*math.tau/15;r=.125
            x=brow.x+r*math.sin(a);y=brow.y+.004-r*.88*math.cos(a)
            if i%2==0:piece(PREFIX+'Head',api.rod,'Forged crown tine',(x,y,z),(x*1.13,y+.018,z+.044+(i%3)*.019),.016,m.bronze,.002,n=5)
        piece(PREFIX+'Head',api.tube,'Low iron crown band',[(brow.x+.132*math.sin(i*math.tau/32),brow.y-.115*math.cos(i*math.tau/32),z) for i in range(32)],.012,m.iron,True)
        p=rig.pose.bones['HammerHandle'].bone.head_local
        x,y,z=handle('HammerHandle',p,1.43,True)
        piece('HammerHandle',api.cube,'Flattened rectangular hammer eye',(x,y,z),(.41,.30,.30),m.iron,.037)
        piece('HammerHandle',api.cube,'Worn broad impact face',(x-.254,y,z),(.154,.355,.35),m.steel,.025)
        piece('HammerHandle',api.cube,'Broad forging peen',(x+.255,y,z),(.14,.221,.248),m.iron,.037)
        for sign in (-1,1):
            piece('HammerHandle',api.tube,'Furnace cut engraved along hammer',[(x-.19,y+sign*.154,z+.041),(x-.06,y+sign*.169,z+.029),(x+.05,y+sign*.159,z-.022),(x+.17,y+sign*.144,z-.04)],.007,m.heat)
    elif kind=='forgeminer':
        apron(coal,.35,width=.205)
        hand=joint['RightHand'].bone.head_local+V((-.038,-.016,0))
        x,y,z=handle(PREFIX+'RightHand',hand,.94)
        piece(PREFIX+'RightHand',api.tube,'Forged mining pick taper',[(x-.27,y,z-.10),(x-.17,y,z+.02),(x,y,z+.054),(x+.18,y,z+.025),(x+.25,y,z-.055)],.025,m.steel)
        p=brow+V((.035,-.123,.145))
        piece(PREFIX+'Head',api.cylinder,'Oil lamp worn on the brow',p,.047,.050,m.iron,(0,-1,0),n=12)
        piece(PREFIX+'Head',api.cylinder,'Recessed wick',p+V((0,-.031,0)),.020,.013,m.warm,(0,-1,0),n=10)
    elif kind=='boilermonk':
        hood(coal,.188)
        robe_body()
        apron(olive,.76,width=.285);apron(coal,.80,False,.35)
        x,y,z=shoulder
        piece(PREFIX+'Spine2',api.cylinder,'Suspended copper vapor canister',(x+.13,y+.23,z-.17),.113,.53,m.bronze,n=20)
        for i in (-1,1):
            piece(PREFIX+'Spine2',api.disc_ring,'Canister binding',(x+.13,y+.23,z-.17+i*.17),.123,.017,m.iron)
        piece(PREFIX+'Spine2',api.tube,'Handoff to incense nozzle',[(x+.13,y+.23,z+.08),(x+.19,y+.17,z+.20),(x+.27,y+.02,z+.10),(x+.23,y-.17,z-.05)],.024,m.bronze)
    elif kind=='slaggeneral':
        apron(red,.48,width=.18)
        hand=joint['RightHand'].bone.head_local+V((-.032,-.014,0))
        x,y,z=handle(PREFIX+'RightHand',hand,.79)
        piece(PREFIX+'RightHand',api.cube,'Furnace guard broad cleaver',(x,y,z+.052),(.217,.057,.31),m.iron,.020)
        piece(PREFIX+'RightHand',api.rod,'Ground edge',(x-.109,y,z-.083),(x-.112,y,z+.192),.016,m.steel,n=6)
        pos=joint['LeftForeArm'].bone.head_local
        x,y,z=pos.x+.14,pos.y-.111,pos.z
        path=[(x-.23,y,z+.258),(x+.13,y,z+.283),(x+.31,y,z+.097),(x+.19,y,z-.17),(x+.005,y,z-.32),(x-.22,y,z-.13)]
        shield=piece(PREFIX+'LeftForeArm',src.poly,'Heat-blued ward shield',path,[tuple(range(len(path)))],m.iron)
        shell=shield.modifiers.new('Steel thickness','SOLIDIFY');shell.thickness=.044
        bpy.context.view_layer.objects.active=shield;bpy.ops.object.modifier_apply(modifier=shell.name)
        piece(PREFIX+'LeftForeArm',api.tube,'Hand-worn shield edge',path,.014,m.bronze,True)
        piece(PREFIX+'LeftForeArm',api.oval,'Dished shield grip boss',(x+.030,y-.026,z+.005),(.07,.048,.081),m.steel)
    elif kind=='forge_mara':
        hood(olive,.154)
        apron(skin,.32,width=.195)
    else:
        # Embedded fissures follow anatomy. Continuous muscle provides the visible silhouette.
        x,y,z=shoulder
        for side in (-1,1):
            p=joint[('Left' if side>0 else 'Right')+'Shoulder'].bone.head_local
            b=PREFIX+('Left' if side>0 else 'Right')+'Shoulder'
            for i in range(3):
                offset=.035*i
                points=[(p.x+side*offset,y-.17,z-.12-i*.05),(p.x+side*(.08+offset),y-.191,z-.19-i*.069),
                        (p.x+side*(.07+offset),y-.20,z-.25-i*.042)]
                piece(b,api.tube,'Fine hot fissure along exposed stone',points,.008,m.heat)


def blend_samples(a,b,t):
    aq,ap,ac=a;bq,bp,bc=b
    return {k:aq[k].slerp(bq[k],t) for k in aq},ap.lerp(bp,t),ac+(bc-ac)*t


def sole_landmarks(rig,body):
    bottom=[]
    inverse={b.name:b.matrix_local.inverted() for b in rig.data.bones}
    for obj in body:
        transform=rig.matrix_world.inverted()@obj.matrix_world
        groups=[g.name for g in obj.vertex_groups]
        for vert in obj.data.vertices:
            at=transform@vert.co
            if at.z>.24:continue
            weights=sorted(((g.weight,groups[g.group]) for g in vert.groups if groups[g.group] in inverse),reverse=True)[:4]
            if not weights:continue
            total=sum(w for w,_ in weights)
            if total<1e-6:continue
            bottom.append((at.z,[(name,w/total,inverse[name]@at) for w,name in weights]))
    return [data for _,data in sorted(bottom,key=lambda item:item[0])[:100]]


def retarget(kind,rig,ref,body_file,soles,*,extra=None):
    scene=bpy.context.scene
    deck=rig.animation_data_create();deck.action=None
    j=bones(rig);native=native_bind(body_file)
    rest={key:b.bone.matrix_local for key,b in j.items()}
    offsets={key:native[key].inverted()@rest[key].to_quaternion() for key in j if key in native}
    relative={}
    for key,b in j.items():
        parent=b.parent
        rq=rest[key].to_quaternion()
        relative[key]=(parent.bone.matrix_local.to_quaternion().inverted()@rq) if parent else rq

    def place(capture,frame,total,action):
        pose,origin,ankle=capture;seen={}
        for key,b in j.items():
            up=seen.get(b.parent.name.removeprefix(PREFIX),Q()) if b.parent else Q()
            current=pose[key]@offsets[key] if key in offsets and key in pose else up@relative[key]
            b.rotation_mode='QUATERNION'
            b.rotation_quaternion=(up@relative[key]).inverted()@current
            b.location=(0,0,0)
            seen[key]=current
        swivel=math.sin(frame/max(total,1)*math.tau)
        for b in ('Hem1','Hem-1','Mantle'):
            if b in j:j[b].rotation_quaternion=Q((1,0,0),swivel*(.12 if b=='Mantle' else .17))
        h=j['Hips']
        ratio=h.bone.head_local.z/.998
        lift=(origin.z-.998)*ratio
        lean=V((origin.x*(.72 if action=='Death' else .62),0 if action=='Walk' else max(-.31,min(.34,origin.y*.76)),lift))
        hip_local=h.bone.matrix_local.to_3x3().inverted()
        h.location=hip_local@lean
        bpy.context.view_layer.update()
        if extra and 'pose' in extra and action in extra['clips']:
            extra['pose'](rig,j,action,frame)
        if soles and action!='Death':
            lowest=min(sum((rig.pose.bones[name].matrix@p).z*w for name,w,p in foot) for foot in soles)
            desired=max(0,ankle-.13)*ratio if action=='Walk' else 0
            h.location+=hip_local@V((0,0,desired-lowest))
        if kind=='forgeking':
            bpy.context.view_layer.update()
            if action=='Two blows':
                directions=[(0,(-.28,-.09,.95)),(23,(-.81,.33,.53)),(28,(.80,-.58,.07)),(32,(-.25,.30,.92)),(36,(.14,-.59,-.69)),(53,(-.28,-.09,.95))]
            elif action in ('Deep strike','Drop the molds','Furnace backwash'):
                f={'Deep strike':34,'Drop the molds':40,'Furnace backwash':53}[action]
                directions=[(0,(-.28,-.09,.95)),(f-6,(-.27,.23,.94)),(f,(.11,-.59,-.76)),(total,(-.28,-.09,.95))]
            else:directions=[(0,(-.30,-.19,.85)),(total,(-.30,-.19,.85))]
            shaft=V(directions[-1][1])
            for (a,start),(b,end) in zip(directions,directions[1:]):
                if frame<=b:
                    u=(frame-a)/max(1,b-a);shaft=V(start).lerp(V(end),u*u*(3-2*u));break
            local_hand(rig,'HammerHandle',shaft,-.35)
            grip=rig.pose.bones['HammerGrip']
            if action in KING_CLIPS:
                bpy.context.view_layer.update()
                amount=.76 if action not in ('Open the rails','Furnace backwash') else .49
                left_grip(rig,grip.head.copy(),amount)
        bpy.context.view_layer.update()

    def record(name,count,sample):
        # Capture before recording on the target so frame_set never overwrites a pose we just made.
        frames=[sample(f) for f in range(count+1)]
        action=bpy.data.actions.new(name);deck.action=action;previous={}
        for f,pose in enumerate(frames):
            place(pose,f,count,name)
            for key,b in j.items():
                q=b.rotation_quaternion.copy()
                if key in previous:q.make_compatible(previous[key])
                previous[key]=q;b.rotation_quaternion=q
                b.keyframe_insert('rotation_quaternion',frame=f,group=b.name)
                if key=='Hips':b.keyframe_insert('location',frame=f,group=b.name)
        slot=deck.action_slot
        for c in action.layers[0].strips[0].channelbag(slot).fcurves:
            for p in c.keyframe_points:p.interpolation='LINEAR'
        deck.action=None
        track=deck.nla_tracks.new();track.name=name
        strip=track.strips.new(name,0,action);strip.action_slot=slot;strip.influence=1
        track.mute=True

    _,idle,walking,hit,death=extra['base'] if extra else ACTORS[kind]
    def simple(name,clip,duration,a=0,b=1,back=False):
        record(name,duration,lambda f:ref.sample(clip,(b if back else a)+(a-b if back else b-a)*f/duration))

    simple('Idle',idle,48)
    if walking:
        simple('Walk',walking,extra['stride'] if extra else {'slaggeneral':21,'boilermonk':28}.get(kind,29),back=kind=='boilermonk')
        simple('Hit',hit,19,0,.64)
        simple('Death',death,55)
    if extra:
        recipes=extra['clips']
    elif kind in ('boilermonk','forgeminer','slaggeneral'):
        clip,fraction={'boilermonk':('cast2h',.61),'forgeminer':('ax_down',.40),'slaggeneral':('ss_slash',.46)}[kind]
        recipes={'Attack':[(0,idle,.04),(14,clip,.24),(23,clip,fraction),(34,idle,.04)]}
    else:recipes=KING_CLIPS if kind=='forgeking' else FIST_CLIPS if kind=='lavagolem' else {}
    for name,frames in recipes.items():
        def frame(f):
            for (t0,a,fa),(t1,b,fb) in zip(frames,frames[1:]):
                if f>t1:continue
                t=(f-t0)/(t1-t0)
                if a==b:return ref.sample(a,fa+(fb-fa)*t)
                return blend_samples(ref.sample(a,fa),ref.sample(b,fb),t*t*(3-2*t))
            return ref.sample(frames[-1][1],frames[-1][2])
        record(name,frames[-1][0],frame)
    for track in deck.nla_tracks:track.mute=track.name!='Idle'


def human(kind,api):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version=0
    scene=bpy.context.scene;scene.render.fps=24
    body=api.ROOT/'public/assets/mx'/(ACTORS[kind][0]+'.glb')
    bpy.ops.import_scene.gltf(filepath=str(body))
    rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
    rig.name='ForgeRig'
    parts=[o for o in scene.objects if o.type=='MESH' and any(m.type=='ARMATURE' for m in o.modifiers)]
    if kind=='forge_mara':
        for o in list(parts):
            if 'Weapons' in o.name:parts.remove(o);bpy.data.objects.remove(o,do_unlink=True)
    if kind=='boilermonk':
        for o in list(parts):
            if 'shoulder' in o.name.lower() or 'Eyes_ring' in o.name:
                parts.remove(o);bpy.data.objects.remove(o,do_unlink=True)
    for o in list(scene.objects):
        if o not in parts and o!=rig:bpy.data.objects.remove(o,do_unlink=True)
    work=api.WORK/'surface-textures'
    for o in parts:tint_material(o,WORN[kind],work)
    j=bones(rig)
    hip=j['Hips'].bone.head_local.copy()
    wrist=j['RightHand'].bone.head_local.copy()+V((-.060,-.012,0))
    back=j['Spine2'].bone.head_local.copy()
    api.src.select([rig]);bpy.ops.object.mode_set(mode='EDIT')
    for n,s in [('Hem1',-1),('Hem-1',1)]:
        p=hip+V((0,.143*s,.076));add_bone(rig,n,PREFIX+'Hips',p,p+V((0,.08*s,-.67)))
    if kind=='forgeking':
        p=back+V((0,.145,.08));add_bone(rig,'Mantle',PREFIX+'Spine2',p,p+V((0,.12,-.84)))
        add_bone(rig,'HammerHandle',PREFIX+'RightHand',wrist,wrist+V((0,0,.25)))
        for n,x,z in [('HammerFace',-.33,.91),('HammerPeen',.31,.89),('HammerGrip',0,-.27)]:
            p=wrist+V((x,0,z));add_bone(rig,n,'HammerHandle',p,p+V((0,0,.07)))
    bpy.ops.object.mode_set(mode='OBJECT')
    soles=sole_landmarks(rig,parts)
    outfit(kind,api,rig,parts)
    target=max(parts,key=lambda o:len(o.data.vertices))
    api.src.select(parts);bpy.context.view_layer.objects.active=target;bpy.ops.object.join()
    target.name='Workshop Character · '+kind
    ref=Capture(api.ROOT/'public/assets/mx/anims.glb')
    retarget(kind,rig,ref,body,soles)
    ref.close()
    scene.frame_set(0)
    rig.scale=(BOOST[kind],)*3
    bpy.context.view_layer.update()
    api.src.export(api.ROOT/'public/assets/mx'/(kind+'.glb'),[rig,target],True)
    scene.frame_end=100 if kind=='forgeking' else 55
    if kind=='forgeking':
        for frame,label in [(28,'Sweep'),(34,'Crush'),(36,'Second hammer impact'),(53,'Furnace backwash')]:
            scene.timeline_markers.new(label,frame=frame)
    bpy.ops.file.pack_all()
    api.src.save_stage(api.WORK/(kind+'.blend'),(2.45,-4.8,2.55),(0,-.06,.99),2.85)


def wolf(api):
    bpy.ops.wm.open_mainfile(filepath=str(api.WORK/'character-references/tomek-wolf-complete.blend'))
    bpy.context.preferences.filepaths.save_version=0
    scene=bpy.context.scene
    scene.render.fps=24
    rig=bpy.data.objects['wolf_armature'];rig.name='ForgeRig'
    mesh=bpy.data.objects['wolf_female'];mesh.name='Workshop Character · slagbeast'
    for obj in list(scene.objects):
        if obj not in (rig,mesh):bpy.data.objects.remove(obj,do_unlink=True)
    deck=rig.animation_data_create()
    for track in list(deck.nla_tracks):deck.nla_tracks.remove(track)
    m=api.Metals()
    hue=api.mat('Cinder-grey animal hide',(.080,.061,.048),0,.83)
    mesh.data.materials.clear();mesh.data.materials.append(hue)
    tile=next(n for n in hue.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    atlas=next(n for n in hue.node_tree.nodes if n.type=='TEX_IMAGE' and n.image.colorspace_settings.name=='sRGB')
    atlas.image=bpy.data.images['wolf_female.png']
    tint_material(mesh,(.46,.36,.31),api.WORK/'surface-textures')
    tile.inputs['Roughness'].default_value=.91
    sub=mesh.modifiers.new('Rounded hocks and muzzle','SUBSURF');sub.levels=1
    bpy.context.view_layer.objects.active=mesh;bpy.ops.object.modifier_apply(modifier=sub.name)
    for p in mesh.data.polygons:p.use_smooth=True

    ornaments=[]
    def fit(obj,bone):
        g=obj.vertex_groups.new(name=bone);g.add(range(len(obj.data.vertices)),1,'REPLACE')
        api.planar_uv(obj,4)
        obj.parent=rig;obj.modifiers.new('Muscle attachments','ARMATURE').object=rig;ornaments.append(obj)

    # Small irregular volcanic growths follow the back, with gaps for the spine to bend.
    for i,(x,y,z) in enumerate([(-.066,-.28,.56),(.075,-.22,.585),(-.021,-.12,.595),
                                 (.051,.015,.555),(-.070,.084,.53),(.049,.185,.54),(-.015,.26,.49)]):
        r=.048+(i%3)*.011
        p=api.profile('Shallow black clinker growth',(x,y,z),
            [(-.055,r*1.16),(0,r*1.02),(.059,r*.57),(.080,r*.23)],(1,1.34),m.slag,7,.20)
        fit(p,'Bone.008' if i<4 else 'Bone')
        if i in (0,2,3,5):
            fit(api.tube('Fissure in cooled wolf mane',[(x+r*.47,y-.019,z+.052),(x+r*.75,y,z+.031),
                (x+r*.61,y+.031,z+.003)],.0045,m.heat),'Bone.008' if i<4 else 'Bone')
    for sign in (-1,1):
        fit(api.oval('Smoldering wolf eye',(sign*.095,-.50,.605),(.020,.025,.012),m.heat,9,6),'head')
    api.src.select([mesh,*ornaments]);bpy.ops.object.join()

    names={'Idle':('wolf_idle',24,0,1),'Walk':('wolf_run',24,0,1),'Hit':('wolf_land',18,.24,.86),'Death':('wolf_die',59,0,1)}
    attack=[(0,'wolf_idle',.16),(10,'wolf_jump',.27),(16,'wolf_jump',.72),
            (20,'wolf_land',.36),(25,'wolf_attack01',.50),(32,'wolf_attack01',.72),(37,'wolf_idle',.16)]
    cache={}
    source={a.name:a for a in bpy.data.actions if a.name.startswith('wolf_')}
    def grab(name,fraction):
        k=(name,round(fraction,6))
        if k not in cache:
            act=source[name];deck.action=act;deck.action_slot=act.slots[0]
            lo,hi=act.frame_range;f=lo+(hi-lo)*fraction;scene.frame_set(math.floor(f),subframe=f%1)
            cache[k]={b.name:(b.location.copy(),b.matrix_basis.to_quaternion()) for b in rig.pose.bones}
        return cache[k]
    samples={name:[grab(clip,a+(b-a)*f/count) for f in range(count+1)]
             for name,(clip,count,a,b) in names.items()}
    def strike_pose(f):
        for (i,a,x),(j,b,y) in zip(attack,attack[1:]):
            if f>j:continue
            t=(f-i)/(j-i)
            if a==b:return grab(a,x+(y-x)*t)
            u=grab(a,x);v=grab(b,y);t=t*t*(3-2*t)
            return {name:(loc.lerp(v[name][0],t),rot.slerp(v[name][1],t)) for name,(loc,rot) in u.items()}
        return grab('wolf_idle',.16)
    samples['Attack']=[strike_pose(f) for f in range(38)]
    rig.animation_data_clear()
    deck=rig.animation_data_create()
    rename={'Bone.014':'LeftFoot','Bone.015':'RightFoot','Bone.020':'LeftFootRear','Bone.021':'RightFootRear'}
    for old,new in rename.items():rig.data.bones[old].name=new
    root=rig.pose.bones['Bone'];root_to_world=root.bone.matrix_local.to_3x3()
    for name,steps in samples.items():
        action=bpy.data.actions.new(name);deck.action=action;previous={}
        for frame,pose in enumerate(steps):
            for old,(position,q) in pose.items():
                b=rig.pose.bones[rename.get(old,old)]
                if old in previous:q=q.copy();q.make_compatible(previous[old])
                previous[old]=q
                b.rotation_mode='QUATERNION';b.rotation_quaternion=q
                if b==root:
                    lift=(root_to_world@position).z
                    if name=='Attack':lift=max(0,lift)*.60
                    position=root_to_world.inverted()@V((0,0,lift))
                b.location=position
                b.keyframe_insert('rotation_quaternion',frame=frame,group=b.name)
                b.keyframe_insert('location',frame=frame,group=b.name)
        slot=deck.action_slot
        deck.action=None
        track=deck.nla_tracks.new();track.name=name
        strip=track.strips.new(name,0,action);strip.action_slot=slot;strip.influence=1
        track.mute=True
    next(t for t in deck.nla_tracks if t.name=='Idle').mute=False
    rig.scale=(1.21,)*3
    scene.frame_set(0)
    api.src.export(api.ROOT/'public/assets/mx/slagbeast.glb',[rig,mesh],True)
    scene.frame_end=59
    for image in list(bpy.data.images):
        if image.source=='FILE' and not image.size[0]:bpy.data.images.remove(image)
    bpy.ops.file.pack_all()
    api.src.save_stage(api.WORK/'slagbeast.blend',(2.4,-4.4,2.25),(0,-.05,.49),2.6)
