"""Author and export the Silvermoon scenery and cast with Blender."""
import importlib.util
import math
from pathlib import Path
import random
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from forge_cast import Capture, bones, retarget, sole_landmarks, tint_material
from forge_finish import planar_uv, weather

loader = importlib.util.spec_from_file_location('forge', Path(__file__).with_name('build-forge.py'))
kit = importlib.util.module_from_spec(loader)
loader.loader.exec_module(kit)
src = kit.src
ROOT = kit.ROOT
RAW = ROOT / 'raw/moonshadow'
PROPS = ROOT / 'public/assets/props'
ACTORS = ROOT / 'public/assets/mx'
rng = random.Random(1848)
V = Vector
TAU = math.tau
RAW.mkdir(parents=True, exist_ok=True)

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0

def material(name, rgb, surface, metal=0, rough=.68, glow=0):
    m = src.surface(name, rgb, rough, metal, glow)
    if surface:
        weather(m, surface, rgb)
    return m

def palette():
    return {
        'stone': material('Moonwashed blue limestone', (.21,.255,.29), 'rock'),
        'dark': material('Water-stained basalt', (.069,.097,.114), 'rock'),
        'root': material('Soaked alder bark', (.13,.082,.052), 'wood'),
        'leaf': material('Silver underleaf', (.16,.27,.22), 'cloth', .09),
        'moss': material('Green oxidized growth', (.115,.20,.142), 'rock'),
        'silver': material('Chased silver', (.37,.46,.53), 'iron', .62, .34),
        'bronze': material('Cold oxidized bronze', (.27,.185,.092), 'brass', .58, .46),
        'cloth': material('Ink-stained wool', (.069,.114,.158), 'cloth'),
        'paper': material('Pressed rag-paper', (.55,.43,.27), 'paper'),
        'cyan': material('Milk-blue silver light', (.33,.77,.91), None, glow=1.5),
        'warm': material('Beeswax flame', (1,.48,.16), None, glow=2.1),
    }

def stone(name, p, size, m, tilt=0):
    ob = kit.cube(name, p, size, m, min(size)*.12)
    ob.rotation_euler.y = tilt
    ob.rotation_euler.z = rng.uniform(-.045,.045)
    return ob

def limb(name, points, radii, m):
    for a,b,r1,r2 in zip(points, points[1:], radii, radii[1:]):
        kit.rod(name,a,b,r1,m,tip=r2,n=9)

def tree(m):
    vertices,faces=[],[]
    main=[(0,0,-.14),(.10,.08,.65),(.01,.11,2.32),(-.38,.05,4.1),(-.24,.18,5.7),(-.58,.4,7.25)]
    limb('Forked wet alder',main,[.77,.58,.46,.33,.18,.03],m['root'])
    for index in range(7):
        a=index*TAU/7
        x,y=math.cos(a),math.sin(a)
        limb('Emergent root',[(0,0,.44),(x*.7,y*.7,.28),(x*1.2,y*1.2,.12),(x*1.78,y*1.78,.02)],[.28,.21,.10,.018],m['root'])
        tip=V((x*rng.uniform(1.65,2.7),y*rng.uniform(1.65,2.7),rng.uniform(5.4,7.5)))
        b=main[index%3+2]
        limb('Bent and split branch',[b,tip.lerp(V(b),.55)+V((0,0,.12)),tip],[.195,.12,.018],m['root'])
        for fork in range(3):
            end=tip+V((rng.uniform(-1,1),rng.uniform(-1,1),rng.uniform(-.23,.75)))
            limb('Twig',[tip.lerp(V(b),.32),tip.lerp(end,.32),end],[.061,.035,.006],m['root'])
            for _ in range(28):
                x,y,z=end+V((rng.uniform(-.83,.83),rng.uniform(-.76,.76),rng.uniform(-.5,.6)))
                l=rng.uniform(.16,.40)
                a=rng.uniform(0,TAU)
                dx,dy=math.cos(a)*l,math.sin(a)*l
                n=len(vertices)
                vertices.extend([(x-dx,y-dy,z),(x-dy*.42,y+dx*.42,z+.09),
                                 (x+dx,y+dy,z+.12),(x+dy*.45,y-dx*.45,z+.015)])
                faces.extend([(n,n+1,n+2),(n,n+2,n+3)])
    src.poly('Cutout silver leaves',vertices,faces,m['leaf'])

def arch(m, broad=False):
    width=5.5 if broad else 3.8
    height=5.95 if broad else 4.4
    r=width/2
    base=height-r
    for side in [-1,1]:
        for i in range(4):
            stone('Stacked ashlar pier',(side*(r+.37),0,(i+.5)*base/4),(.8,1.02,base/4-.028),m['stone'],rng.uniform(-.03,.03))
        stone('Weathered plinth',(side*(r+.39),0,.19),(1.18,1.43,.38),m['dark'])
    for i in range(17):
        a=(i+.5)*math.pi/17
        p=(math.cos(a)*(r+.30),0,base+math.sin(a)*(r+.30))
        stone('Splayed voussoir',p,(.69,.94,.95*math.pi*(r+.30)/17),m['stone'] if i%5 else m['dark'],-a)
    for y in [-.55,.55]:
        kit.tube('Engraved voussoir border',[(math.cos(i*math.pi/32)*(r+.07),y,base+math.sin(i*math.pi/32)*(r+.07)) for i in range(33)],.035,m['bronze'])
    kit.oval('Silver keystone seal',(0,-.55,height+.31),(.24,.075,.32),m['bronze'])
    kit.oval('Inset lapis',(0,-.61,height+.31),(.10,.04,.14),m['cyan'])

def beacon(m,warm=False):
    stone('Shrine foundation',(0,0,.14),(1.45,1.28,.27),m['dark'])
    stone('Narrow shaft',(0,0,1.06),(.48,.49,1.67),m['stone'])
    kit.cylinder('Lamp foot',(0,0,1.95),.36,.19,m['bronze'],n=12)
    kit.oval('Beaten glass around flame',(0,0,2.24),(.21,.21,.32),m['warm' if warm else 'cyan'])
    for i in range(5):
        a=i*TAU/5
        limb('Bronze lantern rib',[(.34*math.cos(a),.34*math.sin(a),1.95),(.34*math.cos(a),.34*math.sin(a),2.39),(0,0,2.66)],[.037,.035,.025],m['bronze'])
    kit.cylinder('Pierced lantern roof',(0,0,2.63),.42,.30,m['bronze'],r2=.06,n=10)

def shelf(m):
    for side in [-1,1]:
        stone('Oak end panel',(side*1.04,0,1.05),(.14,.78,2.09),m['root'])
    for j in range(4):
        z=j*.47+.38
        stone('Oak shelf',(0,0,z),(2.12,.74,.10),m['root'])
        for i in range(6):
            x=-.83+i*.31
            stone('Waxed case file',(x,-.08,z+.14),(.20,.49,rng.uniform(.18,.28)),m['paper'],rng.uniform(-.17,.15))
            kit.oval('Seal on case file',(x,-.34,z+.145),(.049,.022,.042),m['bronze'],8,6)
    stone('Crown lip',(0,0,2.09),(2.34,.91,.19),m['stone'])
    stone('Archive backing',(0,.35,1.07),(2.1,.12,1.93),m['cloth'])

def prism(m):
    for z,r,h in [(.16,.64,.29),(.75,.43,.93),(1.29,.56,.19)]:
        kit.cylinder('Faceted prism mount',(0,0,z),r,h,m['stone'],n=8)
    kit.disc_ring('Index track',(0,0,1.41),.47,.035,m['bronze'],n=16)
    crystal=kit.cylinder('Moonstone prism',(0,0,1.72),.28,.64,m['cyan'],r2=.04,n=5)
    crystal.rotation_euler.y=.27
    for i in range(8):
        a=i*TAU/8
        kit.oval('Engraved index',(math.cos(a)*.43,math.sin(a)*.43,1.425),(.035,.035,.014),m['silver'],6,4)

def seal(m):
    kit.disc_ring('Thin silver outer oath-ring',(0,0,.022),4.48,.026,m['silver'],n=80)
    kit.disc_ring('Thin silver inner oath-ring',(0,0,.025),4.23,.022,m['bronze'],n=80)
    for i in range(12):
        a=i*TAU/12
        def p(r,d): return (math.cos(a+d)*r,math.sin(a+d)*r,.026)
        kit.tube('Inlaid oath letter',[p(4.10,-.033),p(3.91,0),p(4.10,.033),p(4.0,0)],.022,m['silver'])

def well(m):
    for i in range(24):
        a=i*TAU/24
        x,y=math.cos(a)*2.14,math.sin(a)*2.14
        ob=stone('Hand-cut curb mosaic',(x,y,.20),(.60,.47,.39),m['stone'])
        ob.rotation_euler.z=a+math.pi/2
    kit.cylinder('Shallow black moonwater',(0,0,.079),2.03,.10,m['dark'],n=64)
    kit.disc_ring('Silver moon reflected in well',(0,0,.14),1.12,.045,m['cyan'],n=70)
    for i in range(12):
        a=i*TAU/12
        kit.oval('Reflecting bits of mica',(1.19*math.cos(a),1.19*math.sin(a),.135),(.051,.051,.016),m['silver'],6,4)

def tribunal(m):
    for i in range(3):
        stone('Oath dais · worn tread',(0,.33+i*.49,.12+i*.15),(4.4-i*.32,1.65-i*.31,.21),m['stone'])
    stone('Petrified throne seat',(0,1.17,.89),(1.65,.98,.38),m['dark'])
    for side in [-1,1]:
        stone('Throne armrest',(side*.82,1.0,1.21),(.29,.91,.43),m['stone'])
        stone('Back of throne',(side*.75,1.68,2.03),(.25,.34,2.8),m['stone'])
        for j in range(3):
            z=.72+j*.44
            kit.tube('Carved tally on armrest',[(side*.94,.61,z),(side*.95,.79,z+.08),(side*.94,.91,z)],.017,m['bronze'])
    stone('Cleft seatback',(0,1.72,2.2),(1.45,.35,2.54),m['dark'],.022)
    for i in range(4):
        a=(i-1.5)*.29
        limb('Worn silver rays',[(0,1.51,2.59),(math.sin(a)*.55,1.51,2.59+math.cos(a)*.57)], [.033,.021],m['silver'])
    kit.disc_ring('Empty crown on the seatback',(0,1.50,2.48),.43,.045,m['bronze'],axis='y',n=25)
    kit.oval('Moonlight at the crown',(0,1.45,2.48),(.14,.08,.18),m['cyan'])
    for i in range(6):
        a=(i-2.5)*.58
        stone('Chipped tesserae',(a,-.61,.04),(.48,.45,.075),m['bronze'])

def mosaic(m):
    # Three engraved axes and a grated central spring, completely flush with the play surface.
    for r in [1.55,2.35,5.85,6.13,8.15]:
        kit.disc_ring('Hand-cut mosaic circumference',(0,0,.021),r,.025 if r>4 else .041,m['silver'] if r<3 else m['bronze'],n=92)
    for n in range(8):
        a=TAU*n/8
        def v(r,d=0):return (r*math.cos(a+d),r*math.sin(a+d),.026)
        for side in [-1,1]:
            kit.tube('Sevenfold summit inlay',[v(2.42,side*.051),v(4.5,side*.075),v(5.82,side*.11)],.027,m['bronze'])
        kit.tube('Diamond inlay around oath',[v(6.4),v(7.2,.095),v(8),v(7.2,-.095)],.028,m['silver'],True)
    kit.cylinder('Blue glass under grating',(0,0,.029),1.43,.04,m['dark'],n=52)
    for i in range(-5,6):
        x=i*.237;r=math.sqrt(1.39**2-x*x)
        kit.rod('Oxidized grate',(x,-r,.061),(x,r,.061),.026,m['bronze'],n=6)
    kit.disc_ring('Fine blue conduit',(0,0,.088),1.37,.021,m['cyan'],n=58)

def column(m):
    for z,w,h in [(.16,1.18,.3),(.38,.91,.16),(3.81,.90,.22),(4.02,1.04,.19)]:
        stone('Worked column crown and foot',(0,0,z),(w,w,h),m['stone'])
    kit.cylinder('Dark octagonal stone shaft',(0,0,2.08),.43,3.29,m['dark'],r2=.37,n=11)
    for i in range(6):
        a=i*TAU/6
        limb('Inlay in shaft flute',[(.404*math.cos(a),.404*math.sin(a),.62),(.363*math.cos(a),.363*math.sin(a),3.63)],[.022,.018],m['silver'])
    kit.disc_ring('Ring of witness', (0,0,2.89),.412,.061,m['bronze'],n=24)

def blade(m, length=1.15, hook=False):
    outline=[(-.056,0,0),(-.073,0,length*.25),(-.06,0,length*.87),(0,0,length),( .06,0,length*.87),(.073,0,length*.25),(.056,0,0)]
    if hook:
        outline=[(-.054,0,0),(-.109,0,length*.73),(-.012,0,length),( .116,0,length*.94),(.05,0,length*.73),(.037,0,length*.12),(.058,0,0)]
    for side in [-1,1]:
        pts=outline+[(0,side*.033,length*.43)]
        src.poly('Forged edge and fullered steel',pts,[(i,(i+1)%7,7) if side<0 else ((i+1)%7,i,7) for i in range(7)],m['silver'])
    kit.tube('Cold channel in blade', [(0,-.033,.07),(0,-.038,length*.40),(0,-.015,length*.79)],.008,m['cyan'])
    kit.rod('Leather bound handle',(0,0,-.24),(0,0,.04),.037,m['root'],n=10)
    kit.tube('Split repoussé guard',[(-.188,0,.05),(-.092,0,.013),(0,0,0),(.092,0,.013),(.188,0,.058)],.027,m['bronze'])
    for i in range(8):
        kit.disc_ring('Leather binding',(0,0,-.232+i*.027),.038,.006,m['cloth'],n=10)
    kit.oval('Counterweight',(0,0,-.255),(.050,.049,.058),m['bronze'])

def build_prop(name, build, m, offset):
    existing=set(bpy.context.scene.objects)
    build(m)
    objects=list(set(bpy.context.scene.objects)-existing)
    for o in objects:
        planar_uv(o, 1.35)
    objects=src.batches(objects)
    src.export(PROPS/f'moon_{name}.glb', objects)
    for o in objects:
        o.location.x+=offset
    return objects

def scenery():
    reset()
    m=palette()
    for i,(name,build) in enumerate({
        'alder':tree,'gate':lambda m:arch(m,True),'arch':arch,'lamp':beacon,
        'lamp_warm':lambda m:beacon(m,True),'archive':shelf,'prism':prism,'seal':seal,
        'well':well,'column':column,'tribunal':tribunal,'mosaic':mosaic
    }.items()):
        build_prop(name,build,m,(i%5)*12)
        for o in bpy.context.selected_objects:
            o.location.y+=(i//5)*9
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(RAW/'silvermoon-architecture.blend'))

ROLES={
    'oathroland':('roland',(.58,.72,.88),'long'),
    'moonelf':('arissa',(.57,.74,.68),'sabre'),
    'moonshade':('vera',(.54,.63,.81),'dagger'),
    'moonwitch':('mage',(.69,.67,1),'staff'),
    'moonwarden':('elite',(.55,.70,.65),'roots'),
    'moontwin_l':('roland',(.55,.61,.73),'sabre'),
    'moontwin_r':('vera',(.70,.63,1.0),'staff'),
    'atila':('arissa',(.82,.77,.63),'record'),
    'moonwitness':('warrior_pc',(.67,.74,.61),'record'),
}

ROLAND_CLIPS = {
 'base': ('roland','idle_plain','m_walk','ss_hit','ss_death'), 'stride': 34,
 'clips': {
  'Kneel': [(0,'idle_plain',.12),(12,'ss_power',.21),(26,'ss_power',.30),
            (33,'ss_slash',.48),(39,'ss_slash',.66),(55,'idle_plain',.12)],
  'Return blade': [(0,'idle_plain',.12),(14,'ss_slash',.24),(30,'ss_slash',.48),
                   (37,'ss_slash',.68),(43,'ss_power',.28),(46,'ss_slash',.56),(60,'idle_plain',.12)],
  'Hold the oath': [(0,'idle_plain',.12),(22,'ss_cast',.25),(40,'ss_cast',.46),
                    (56,'ss_cast',.67),(66,'ss_cast',.86),(80,'idle_plain',.12)],
  'Pass judgment': [(0,'idle_plain',.12),(22,'ss_powerup',.51),(40,'ss_power',.51),
                    (54,'ss_powerup',.65),(64,'ss_slash',.59),(79,'idle_plain',.12)],
 },
}

def actor(name):
    reset()
    source,tone,role=ROLES[name]
    bpy.ops.import_scene.gltf(filepath=str(ACTORS/f'{source}.glb'))
    rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
    parts=[o for o in bpy.context.scene.objects if o.type=='MESH' and any(mod.type=='ARMATURE' for mod in o.modifiers)]
    for o in list(parts):
        if 'Weapons' in o.name or (role=='staff' and 'eyes_ring' in o.name.lower()):
            parts.remove(o)
            bpy.data.objects.remove(o,do_unlink=True)
    parents=[]
    current=rig.parent
    while current:
        parents.append(current)
        current=current.parent
    for o in list(bpy.context.scene.objects):
        if o not in parts and o!=rig and o not in parents:
            bpy.data.objects.remove(o,do_unlink=True)
    (RAW/'tints').mkdir(exist_ok=True)
    for o in parts:
        tint_material(o,tone,RAW/'tints')
    joints=bones(rig)
    m=palette()
    all_pieces=[]
    def attach(joint, build, p, turn=0):
        previous=set(bpy.context.scene.objects)
        build()
        created=list(set(bpy.context.scene.objects)-previous)
        for o in created:
            planar_uv(o,.63)
        grouped=src.batches(created)
        bone=joints[joint]
        bpy.context.view_layer.update()
        for o in grouped:
            o.rotation_euler.y+=turn
            o.location+=rig.matrix_world@bone.bone.head_local+p
        bpy.context.view_layer.update()
        for o in grouped:
            world=o.matrix_world.copy()
            o.parent=rig
            o.parent_type='BONE'
            o.parent_bone=bone.name
            o.matrix_world=world
        all_pieces.extend(grouped)
    if role in ('long','sabre','dagger'):
        attach('RightHand',lambda:blade(m, {'long':1.14,'sabre':.78,'dagger':.52}[role],role=='dagger'),V((0,-.018,-.04)),.08)
    if role=='dagger':
        attach('LeftHand',lambda:blade(m,.49,True),V((0,-.016,-.06)),-.12)
    if role=='staff':
        def staff():
            limb('Curved yew staff',[(.02,0,-.56),(0,0,0),(.02,0,.52),(.09,0,.72)],[.033,.043,.038,.027],m['root'])
            kit.disc_ring('Crescent armillary',(.10,0,.75),.18,.021,m['bronze'],axis='y',n=26)
            kit.oval('Suspended moonstone',(.10,0,.75),(.043,.040,.077),m['cyan'])
        attach('RightHand',staff,V((0,-.035,-.01)))
        attach('Spine2',lambda:kit.disc_ring('Copper halo against the back',(0,0,.20),.27,.024,m['bronze'],axis='y'),V((0,.16,0)))
    if role=='roots':
        def roots():
            for i in range(7):
                a=i*TAU/7
                x=math.cos(a)*.29
                limb('Woodgrown shoulder harness',[(0,0,0),(x,.17,.12),(x*1.25,.28,.37),(x*1.72,.24,.52-i*.03)],[.095,.08,.055,.01],m['root'])
        attach('Spine2',roots,V((0,.13,0)))
    if role in ('record','long'):
        attach('Spine2',lambda:kit.cube('Wrapped testimony case',(0,0,.02),(.26,.09,.34),m['cloth'],.035),V((0,.22,.02)))
    if role=='long':
        def badge():
            kit.disc_ring('Split signet ring',(0,0,0),.038,.011,m['bronze'],n=14)
            kit.oval('Roland’s fractured wax seal',(.034,0,.005),(.020,.026,.017),m['cyan'],10,7)
        attach('LeftHand',badge,V((.014,-.017,-.025)))
    if name=='oathroland':
        bpy.context.scene.render.fps=24
        soles=sole_landmarks(rig,parts)
        ref=Capture(ACTORS/'anims.glb')
        retarget(name,rig,ref,ACTORS/f'{source}.glb',soles,extra=ROLAND_CLIPS)
        ref.close()
        bpy.context.scene.frame_set(0)
    src.export(ACTORS/f'{name}.glb',[rig,*parts,*all_pieces,*parents],name=='oathroland')
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(RAW/f'{name}.blend'))

def loot():
    reset()
    m=palette()
    scene=bpy.context.scene
    scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=16
    scene.cycles.use_denoising=True;scene.render.resolution_x=196;scene.render.resolution_y=196
    scene.render.film_transparent=True
    scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGBA'
    belongings=[]

    def bracer():
        kit.cylinder('Bracer leather lining',(0,0,0),.35,.65,m['cloth'],r2=.27,n=20)
        for z,r in [(-.29,.35),(.28,.27)]:
            kit.disc_ring('Reinforced chased rim',(0,0,z),r,.035,m['bronze'],n=36)
        for i in range(5):
            x=(i-2)*.10
            stone('Forged lamella',(x,-.33,(i%2)*.064),(.122,.072,.48),m['silver'],x*.46)
        kit.tube('Fractured sigil',[(-.18,-.38,-.07),(-.08,-.40,.04),(.02,-.40,-.04),(.18,-.38,.12)],.024,m['cyan'])

    def boots():
        for side in [-1,1]:
            x=side*.29;y=side*.16
            kit.oval('Worn welt and rounded toe',(x,y-.19,.12),(.201,.40,.121),m['cloth'])
            kit.oval('Tanned leather foot',(x,y-.18,.20),(.187,.365,.139),m['root'])
            kit.cylinder('Rolled gaiter',(x,y,.42),.188,.50,m['root'],r2=.166,n=18)
            kit.disc_ring('Top cuff',(x,y,.66),.17,.035,m['silver'],n=28)
            for k in range(4):
                z=.31+k*.085
                kit.tube('Fastener laces',[(x-.095,y-.155,z),(x,y-.207,z+.029),(x+.095,y-.155,z+.04)],.015,m['bronze'])

    def band():
        p=(0,0,.15)
        kit.disc_ring('Witness band',p,.34,.061,m['bronze'],axis='y',n=48)
        kit.disc_ring('Silver beading',(0,-.035,.15),.355,.017,m['silver'],axis='y',n=38)
        kit.oval('Inset cabochon case',(.02,-.045,.487),(.24,.134,.16),m['silver'])
        kit.oval('Opaque moonstone',(.02,-.141,.512),(.131,.076,.097),m['cyan'],12,9)
        for side in [-1,1]:
            kit.oval('Silver prong',(side*.15+.02,-.132,.514),(.039,.047,.065),m['bronze'],10,7)

    def mantle():
        kit.oval('Layered silver mantle',(0,0,.1),(.31,.136,.38),m['cloth'],22,16)
        kit.oval('Riveted breast panel',(0,-.096,.19),(.262,.086,.255),m['silver'])
        for side in [-1,1]:
            kit.oval('Articulated embossed pauldron',(side*.28,.005,.29),(.171,.17,.103),m['silver'],16,10)
            for j in range(4):
                z=.19-j*.066
                kit.tube('Scalloped shoulder trim',[(side*.13,-.15,z),(side*.23,-.14,z+.027),(side*.36,-.10,z+.055)],.023,m['bronze'])
            kit.tube('Gold-stitch collar',[(0,-.158,.31),(side*.15,-.144,.393),(side*.29,-.113,.388)],.024,m['bronze'])
        kit.oval('Seal at the centre of the collar',(0,-.188,.30),(.064,.032,.059),m['cyan'])
    path=RAW/'silvermoon-loot.blend'
    art=ROOT/'public/assets/gear'
    for i,(name,builder) in enumerate({
        'oathwrap':bracer,'branchboots':boots,'witnessband':band,'silvermantle':mantle,
    }.items()):
        before=set(scene.objects)
        builder()
        mesh=[o for o in set(scene.objects)-before if o.type=='MESH']
        for obj in mesh:planar_uv(obj,.55)
        belongings.extend(mesh)
        bpy.context.view_layer.update()
        for o in belongings:
            o.hide_render=o not in mesh
        if i==0:
            cam=bpy.data.objects.new('Inventory portrait camera',bpy.data.cameras.new('Inventory portrait'))
            scene.collection.objects.link(cam);scene.camera=cam;cam.data.type='ORTHO'
            scene.world=bpy.data.worlds.new('Neutral portrait fill');scene.world.color=(.10,.10,.14)
            for label,p,power,color,size in [
                ('Cold diffuse key',(1.1,-1.4,2.4),101,(.64,.82,1),2.1),
                ('Warm reflector',(-1.8,-.8,.65),51,(1,.69,.39),1.8),
                ('Pearl rim',(0,1.2,1.8),92,(.56,.72,1),1.2),
            ]:
                data=bpy.data.lights.new(label,'AREA');data.energy=power;data.color=color;data.size=size
                light=bpy.data.objects.new(label,data);scene.collection.objects.link(light);light.location=p
                light.rotation_euler=(V((0,0,.18))-light.location).to_track_quat('-Z','Y').to_euler()
        cam.location=(.94,-2.55,1.27)
        cam.data.ortho_scale=1.23 if name!='witnessband' else 1.20
        cam.rotation_euler=(V((0,0,.32 if name=='branchboots' else .17 if name!='oathwrap' else 0))-cam.location).to_track_quat('-Z','Y').to_euler()
        scene.render.filepath=str(art/f'{name}.png')
        bpy.ops.render.render(write_still=True)
        for ob in mesh:ob.location.x+=1.5*i
    for ob in belongings:ob.hide_render=False
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(path),compress=True)

if __name__=='__main__':
    selection=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else ['scenery',*ROLES,'loot']
    for name in selection:
        print('MOONSHADOW', name, flush=True)
        if name=='scenery':scenery()
        elif name=='loot':loot()
        else:actor(name)
