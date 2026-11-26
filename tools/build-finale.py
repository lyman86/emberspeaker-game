"""Author the final four episodes' landmarks and rigged rulers in Blender."""
import importlib.util
import math
from pathlib import Path
import random
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from forge_cast import bones, tint_material
from forge_finish import planar_uv

loader = importlib.util.spec_from_file_location('forge_kit', Path(__file__).with_name('build-forge.py'))
kit = importlib.util.module_from_spec(loader)
loader.loader.exec_module(kit)
ROOT = kit.ROOT
RAW = ROOT / 'raw/finale'
PROPS = ROOT / 'public/assets/props'
ACTORS = ROOT / 'public/assets/mx'
RAW.mkdir(parents=True, exist_ok=True)
(RAW / 'tints').mkdir(exist_ok=True)
V = Vector
RNG = random.Random(7112)
cylinder, ring, rod, oval, box = kit.cylinder, kit.disc_ring, kit.rod, kit.oval, kit.cube

COLORS = {
    9: ((.31,.174,.081),(.25,.68,.83),(.115,.165,.20)),
    10: ((.27,.095,.10),(.94,.11,.18),(.14,.058,.091)),
    11: ((.242,.176,.36),(.49,.32,.95),(.085,.083,.158)),
    12: ((.33,.227,.121),(1.,.44,.13),(.082,.075,.083)),
}

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0

def materials(ep):
    metal, energy, stone = COLORS[ep]
    return {
        'metal': kit.mat('Weathered chased bronze', metal, .69, .48),
        'edge': kit.mat('Knife-polished girdle', (.44,.35,.24), .77, .32),
        'iron': kit.mat('Forged black armor', (.099,.093,.092), .76, .39),
        'stone': kit.mat('Fractured ground stone', stone, .12, .87),
        'glow': kit.mat('Inlaid luminous seam', energy, .25, .31, 2.4),
        'cloth': kit.mat('Ash-dyed felt and leather', tuple(v*.66 for v in stone), .02, .85),
        'safe': kit.mat('Counter-ring enamel', (.18,.73,.40), .24, .35, .9),
    }

def stone_pedestal(m, size=1):
    box('Chamfered footing',(0,0,.085),(1.12*size,1.12*size,.17),m['stone'],.055)
    box('Beaten edge around plinth',(0,0,.22),(.96*size,.96*size,.12),m['metal'],.033)
    box('Dressed pedestal',(0,0,.57),(.62*size,.58*size,.61),m['stone'],.07)
    box('Raised control bed',(0,0,.89),(1.*size,.7*size,.16),m['iron'],.058)

def cog(m, p, radius, teeth=16):
    x,y,z = p
    cylinder('Spoked hub',p,.28*radius,.24,m['metal'],n=24)
    ring('Outer rolled gear rim',p,radius*.78,.10*radius,m['iron'],n=teeth*2)
    ring('Inlaid bright groove',(x,y,z+.075),radius*.72,.021*radius,m['glow'],n=teeth*2)
    for i in range(teeth):
        phi = math.tau*i/teeth
        q = (x+math.cos(phi)*radius*.9,y+math.sin(phi)*radius*.9,z)
        o=box('Chamfered ogive tooth',q,(radius*.27,radius*.17,.16),m['metal'],.022)
        o.rotation_euler.z=phi
        if i%2==0:
            rod('Tapered spokes',p,q,.095*radius,m['edge'],.065*radius,8)

def shard(m, xy, height, width, twist):
    x,y=xy
    tip=(x+twist*.64,y+twist*.27,height)
    rod('Faceted overgrown obsidian',(x,y,.05),(x+twist*.28,y,height*.64),width,m['stone'],width*.81,6)
    rod('Crystal termination',(x+twist*.28,y,height*.64),tip,width*.81,m['metal'],.02,6)
    rod('Exposed fracture seam',(x+width*.85,y,.44*height),tip,.025,m['glow'],.008,5)

def console(m, episode):
    stone_pedestal(m)
    if episode==9:
        cog(m,(0,0,1.03),.47,12)
        rod('Weighted release lever',(-.18,.05,1.03),(.26,.05,1.49),.045,m['edge'])
        oval('Wood grip',(.26,.05,1.49),(.095,.08,.08),m['cloth'])
    elif episode==10:
        kit.profile('Sealed witness urn',(0,0,1.01),[(0,.15),(.08,.23),(.38,.28),(.46,.19),(.60,.15)],(1.,1.),m['metal'],24)
        for h in [1.11,1.35,1.57]:
            ring('Engraved vessels bands',(0,0,h),.22,.017,m['edge'])
        oval('Wax seal',(0,-.252,1.35),(.10,.052,.11),m['glow'])
    elif episode==11:
        for i in range(5):
            a=i*math.tau/5
            rod('Pulled shard',(math.cos(a)*.31,math.sin(a)*.25,.99),(0,.08,1.63+(i%2)*.16),.10,m['metal'],.015,6)
        oval('Anchor core',(0,0,1.29),(.18,.17,.24),m['glow'],10,8)
    else:
        box('Graven register',(0,0,1.02),(.88,.63,.12),m['metal'],.047)
        for row in range(4):
            box('Letter inlay',(0,(row-1.5)*.12,1.09),(.64-row*.04,.017,.012),m['glow'],.004)

def beacon(m, episode):
    stone_pedestal(m, .72)
    rod('Staff with supporting bolts',(0,0,.80),(0,0,2.14),.18,m['metal'],.085,8)
    for a in range(4):
        q=a*math.tau/4
        rod('Lamp strut',(math.cos(q)*.20,math.sin(q)*.20,2.04),(math.cos(q)*.30,math.sin(q)*.30,2.57),.041,m['iron'],.027)
    ring('Lamp shoulder',(0,0,2.10),.28,.06,m['edge'])
    ring('Lamp roof band',(0,0,2.55),.32,.048,m['metal'])
    oval('Glass fire',(0,0,2.33),(.158,.158,.23),m['glow'])

def monument(m, ep):
    if ep==9:
        for x in [-1.55,1.55]:
            box('Load-bearing upright',(x,0,2.1),(.60,.75,4.28),m['iron'],.07)
        box('Exposed escapement lintel',(0,0,4.36),(3.84,.78,.37),m['edge'],.064)
        cog(m,(-.79,-.11,3.56),.92)
        cog(m,(.82,-.11,3.2),.83)
        rod('Pendulum shaft',(0,-.1,3.68),(0,-.1,1.42),.053,m['metal'])
        oval('Solid brass pendulum',(0,-.1,1.38),(.33,.14,.41),m['edge'])
    elif ep==10:
        for x in [-1.24,1.24]:
            box('Red limestone pilaster',(x,0,1.4),(.53,.62,2.8),m['stone'],.077)
            for h in (.22,1.08,2.74):box('Pilaster bronze band',(x,0,h),(.64,.68,.16),m['metal'],.027)
        for i in range(13):
            a=math.pi*i/12
            p=(1.27*math.cos(a),0,2.63+1.53*math.sin(a))
            o=box('Voussoir',p,(.48,.56,.40),m['stone'],.056)
            o.rotation_euler.y=math.pi/2-a
        ring('Blood moon medallion',(0,0,3.07),.58,.06,m['glow'],axis='y')
        oval('Convex glass',(0,0,3.07),(.49,.10,.51),m['metal'])
    elif ep==11:
        for i in range(8):
            phi=math.tau*i/8
            shard(m,(math.cos(phi)*1.2,math.sin(phi)*.82),RNG.uniform(2.,4.9),RNG.uniform(.28,.62),RNG.uniform(-.85,.85))
        shard(m,(0,0),5.9,.66,.42)
    else:
        for z in [0,.23,.50]:
            box('Basalt throne step',(0,0,z),(3.05-z*2,1.75-z,.22),m['stone'],.06)
        for x in [-.89,.89]:
            box('Lionless throne arm',(x,0,1.11),(.42,1.1,1.29),m['iron'],.093)
            rod('Broken tracery',(x,.43,1.6),(x,.44,3.85),.13,m['metal'],.06,10)
        box('High ashen throne back',(0,.41,2.79),(1.6,.30,3.42),m['stone'],.12)
        for i in range(3):
            ring('Seven bells engraving',(0,.22,3.55-i*.40),.32-i*.055,.019,m['glow'],axis='y')
        kit.profile('Grand black crown bell',(0,1.2,4.12),[(0,.89),(.17,.91),(.30,.69),(.91,.48),(1.0,.31),(1.12,.14)],(1,1),m['metal'],40)
        ring('Bell lip bright channel',(0,1.2,4.19),.89,.039,m['glow'])

def seal(m, episode):
    cylinder('Stone counterseal disc',(0,0,.015),1.28,.05,m['stone'],n=32)
    ring('Brass inset circumference',(0,0,.061),1.16,.052,m['edge'],n=32)
    ring('Inlaid resonant circle',(0,0,.063),.83,.023,m['safe'],n=32)
    marks=7 if episode==12 else 6
    for i in range(marks):
        a=i*math.tau/marks
        rod('Index mark',(math.cos(a)*.60,math.sin(a)*.60,.059),(math.cos(a)*1.07,math.sin(a)*1.07,.059),.027,m['safe'],.018,6)

def export_prop(ep, name, build, m, offset):
    old=set(bpy.context.scene.objects)
    build(m,ep)
    new=list(set(bpy.context.scene.objects)-old)
    for o in new:planar_uv(o, .89)
    results=kit.src.batches(new)
    kit.src.export(PROPS/f'finale_{ep}_{name}.glb', results)
    for o in results:
        o.location.x+=offset
        o.location.y+=(ep-9)*10

if '--actors-only' not in sys.argv:
    reset()
    for ep in COLORS:
        m=materials(ep)
        for i,(name,fn) in enumerate(dict(console=console,beacon=beacon,monument=monument,seal=seal).items()):
            export_prop(ep,name,fn,m,i*9)
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(RAW/'four-cities.blend'))

RULERS={
    'clockmaster':(9,'bram',(.84,.75,.55)),
    'camilla':(10,'vera',(.93,.51,.57)),
    'uriel':(11,'elite',(.64,.60,.93)),
    'ashenking':(12,'roland',(.62,.59,.56)),
}

def ruler(name, ep, base, tint, role=None):
    reset()
    bpy.ops.import_scene.gltf(filepath=str(ACTORS/f'{base}.glb'))
    rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
    parents=[]
    current=rig.parent
    while current:
        parents.append(current)
        current=current.parent
    parts=[o for o in bpy.context.scene.objects if o.type=='MESH' and 'Weapons' not in o.name and any(mod.type=='ARMATURE' for mod in o.modifiers)]
    for o in list(bpy.context.scene.objects):
        if o is not rig and o not in parents and o not in parts:
            bpy.data.objects.remove(o,do_unlink=True)
    for o in parts:tint_material(o,tint,RAW/'tints')
    m=materials(ep)
    joints=bones(rig)
    extras=[]
    def attach(joint, build, shift):
        if joint not in joints:return
        old=set(bpy.context.scene.objects)
        build()
        created=list(set(bpy.context.scene.objects)-old)
        for o in created:planar_uv(o,.55)
        group=kit.src.batches(created)
        bone=joints[joint]
        bpy.context.view_layer.update()
        for o in group:o.location+=rig.matrix_world@bone.bone.head_local+V(shift)
        bpy.context.view_layer.update()
        for o in group:
            world=o.matrix_world.copy()
            o.parent=rig
            o.parent_type='BONE'
            o.parent_bone=bone.name
            o.matrix_world=world
        extras.extend(group)
    def crown():
        if role:
            if role=='ward':
                oval('Layered half helm',(0,-.055,.025),(.144,.12,.096),m['iron'])
                for x in [-.058,.058]:rod('Eye slit',(x,-.159,.019),(x*1.25,-.126,.018),.013,m['glow'],.008,7)
            elif role=='crush':
                for side in [-1,1]:
                    rod('Riveted brow spike',(side*.14,0,.015),(side*.239,.035,.17),.065,m['iron'],.012,6)
            elif role=='blade':
                kit.tube('Low swept helmet',[(x,-.093,z) for x,z in [(-.13,-.026),(-.074,.053),(0,.096),(.074,.053),(.13,-.026)]],.025,m['metal'])
            else:
                ring('Caster fillet',(0,-.035,.061),.126,.022,m['edge'],n=22)
                oval('Set focus jewel',(0,-.144,.075),(.037,.026,.060),m['glow'])
            return
        count = 7 if ep==12 else 5
        rad=.22 if ep==11 else .147
        ring('Broken circlet band',(0,0,.03),rad,.024,m['edge'])
        for i in range(count):
            a=i*math.tau/count
            end=(math.cos(a)*(rad+.036),math.sin(a)*(rad+.036),.18+(i%3)*.037)
            rod('Forged crown splinter',(math.cos(a)*rad,math.sin(a)*rad,.015),end,.038,m['metal'],.006,5)
            oval('Glowing jewel',tuple(q*.97 for q in end),(.017,.017,.030),m['glow'],9,6)
    def spine():
        if role:
            strength={'blade':.69,'ward':.94,'ranged':.72,'crush':1.22}[role]
            for x in [-.22,.22]:
                oval('Overlapping leather shoulder cap',(x,.03,.13),(.16*strength,.105,.098*strength),m['iron'])
                for j in range(2):
                    rod('Bone or brass seam',(x+.055*j,-.075,.155),(x-.03+.035*j,.035,.195),.018,m['metal'],.009,6)
            oval('Belt or breast fastener',(0,-.13,-.06),(.068,.042,.065),m['metal'])
            return
        if ep in (11,12):
            for side in [-1,1]:
                for j in range(6):
                    x=side*(.27+j*.09)
                    bottom=(x,.18,.30-j*.12)
                    tip=(side*(.90+j*.10),.29,1.10-j*.31)
                    rod('Split layered mantle',bottom,tip,.075,m['iron'],.010,5)
                    rod('Ember kerf on mantle',V(bottom)+V((0,-.043,.038)),tip,.012,m['glow'],.002,5)
        else:
            for x in [-.21,.21]:
                oval('Hammered decorated pauldron',(x,.01,.19),(.182,.13,.105),m['metal'])
                ring('Shoulder seal',(x,-.10,.19),.068,.015,m['glow'],axis='y')
            if ep==9:cog(m,(0,.19,0),.25,10)
    def weapon():
        if role:
            length=.56 if role=='blade' else .77 if role=='ranged' else .49
            rod('Embossed short shaft',(0,0,-.24),(0,0,length),.03,m['iron'],.024,8)
            if role=='ranged':
                ring('Spell focus hook',(0,0,length),.113,.025,m['metal'],axis='y',n=20)
                oval('Spark cage',(0,0,length),(.044,.032,.056),m['glow'])
            else:
                rod('Hardened cutting face',(0,0,.05),(0,0,length),.10 if role=='crush' else .065,m['edge'],.007,4)
            return
        if ep==9:
            rod('Wrapped crank grip',(0,0,-.23),(0,0,.54),.039,m['iron'])
            cog(m,(0,.02,.60),.30,12)
        elif ep==10:
            rod('Blood conductor wand',(0,0,-.36),(0,0,.64),.036,m['iron'])
            ring('Pendant blood moon',(0,0,.73),.195,.037,m['metal'],axis='y')
            oval('Suspended red moon',(0,0,.73),(.103,.061,.112),m['glow'])
        else:
            length=1.44 if ep==12 else .88
            rod('Wrapped sword handle',(0,0,-.28),(0,0,.14),.040,m['cloth'])
            rod('Double edged blade',(0,0,.09),(0,0,length),.125,m['iron'],.008,4)
            for side in [-1,1]:
                rod('Luminous edge',(.080*side,0,.12),(0,0,length),.015,m['glow'],.003,5)
                rod('Broken quillon',(0,0,.04),(.27*side,0,.16),.046,m['edge'],.014,7)
    bpy.context.view_layer.update()
    attach('Head',crown,(0,0,.11 if role else .18))
    attach('Spine2',spine,(0,.07,0))
    attach('RightHand',weapon,(0,-.023,-.05))
    kit.src.export(ACTORS/f'{name}.glb',[rig,*parents,*parts,*extras])
    bpy.ops.file.pack_all()
    if not role:bpy.ops.wm.save_as_mainfile(filepath=str(RAW/f'{name}.blend'))

if '--actors-only' not in sys.argv:
    for name,(episode,base,tint) in RULERS.items():
        ruler(name,episode,base,tint)
CASTS = {
 9: [('clockdoll','vera'),('gearfoot','warrior'),('copperframe','elite'),('clockadept','mage')],
 10: [('nosfer','rogue'),('bloodthrall','arissa'),('bloodblade','roland'),('bloodwitch','vera')],
 11: [('riftbeast','elite'),('riftfiend','rogue'),('riftogre','elite'),('riftbinder','mage')],
 12: [('crownghost','vera'),('crownknight','roland'),('bellsworn','elite'),('bellsmith','mage')],
}
for ep, cast in CASTS.items():
    for i, (name, base) in enumerate(cast):
        tint = ((.82,.80,.60),(.92,.61,.58),(.65,.60,.96),(.64,.60,.56))[ep-9]
        ruler(name,ep,base,tint,['blade','ward','crush','ranged'][i])

