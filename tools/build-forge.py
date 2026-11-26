"""Build chapter seven's editable Blender assets and separate runtime GLBs."""
import importlib.util
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Vector
from types import SimpleNamespace

sys.path.insert(0,str(Path(__file__).resolve().parent))
from forge_finish import weather,planar_uv

spec = importlib.util.spec_from_file_location('sanctum', Path(__file__).with_name('build-frozen-sanctum.py'))
src = importlib.util.module_from_spec(spec)
spec.loader.exec_module(src)
ROOT=src.ROOT
WORK=ROOT/'raw/forge'
WORK.mkdir(exist_ok=True)
bpy.context.preferences.filepaths.save_version=0
TAU=math.tau
V=Vector

def mat(name,rgb,m=0,r=.66,e=0):
    material=src.surface(name,rgb,r,m,e)
    if not e and name != 'Weathered skin':
        group=('wood' if 'oak' in name else 'paper' if 'parchment' in name else
               'cloth' if any(x in name.lower() for x in ('leather','cowhide','linen','canvas','cloth')) else
               'brass' if 'bronze' in name else 'iron' if m>.35 else 'rock')
        weather(material,group,rgb)
    return material

def cube(name,p,d,m,w=.023):
    return src.box(name,p,d,m,w)

def tube(name,pts,r,m,closed=False):
    return src.tube(name,pts,r,m,closed)

def cylinder(name,p,r,depth,m,axis=(0,0,1),r2=None,n=16):
    bpy.ops.mesh.primitive_cone_add(vertices=n,radius1=r,radius2=r if r2 is None else r2,depth=depth,location=p)
    o=bpy.context.object
    o.rotation_euler=Vector(axis).to_track_quat('Z','Y').to_euler()
    src.finish(o,name,m)
    for poly in o.data.polygons:
        poly.use_smooth=len(poly.vertices)==4
    return o

def disc_ring(name,p,r,w,m,axis='z',n=28):
    x,y,z=p
    return tube(name,[(x+r*math.cos(a*TAU/n),y+(0 if axis=='y' else r*math.sin(a*TAU/n)),z+(r*math.sin(a*TAU/n) if axis=='y' else 0)) for a in range(n)],w,m,True)

def oval(name,p,scale,m,n=16,rings=10):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=n,ring_count=rings,location=p)
    o=bpy.context.object
    o.scale=scale
    src.finish(o,name,m)
    for poly in o.data.polygons:poly.use_smooth=True
    return o

def rod(name,a,b,r,m,tip=None,n=12):
    a,b=V(a),V(b)
    return cylinder(name,(a+b)*.5,r,(b-a).length,m,b-a,r2=tip,n=n)

def profile(name,p,levels,scale,m,segments=36,bump=0):
    x,y,z=p
    verts=[]; faces=[]
    for j,(h,r) in enumerate(levels):
        for i in range(segments):
            a=TAU*i/segments
            rr=r*(1+bump*(math.sin(a*5+.2*j)+.27*math.sin(a*13)))
            verts.append((x+rr*math.cos(a)*scale[0],y+rr*math.sin(a)*scale[1],z+h))
            if j:
                a=(j-1)*segments+i
                b=(j-1)*segments+(i+1)%segments
                faces.append((a,b,b+segments,a+segments))
    faces.append(tuple(range(segments-1,-1,-1)))
    faces.append(tuple(range((len(levels)-1)*segments,len(levels)*segments)))
    o=src.poly(name,verts,faces,m)
    for face in o.data.polygons:face.use_smooth=len(face.vertices)==4
    return o

class Metals:
    def __init__(self):
        self.iron=mat('Oil-dark black iron',(.075,.066,.058),.64,.43)
        self.steel=mat('Hammered steel edge',(.28,.24,.20),.67,.41)
        self.bronze=mat('Oxide and worn bronze',(.31,.14,.069),.58,.42)
        self.ash=mat('Basalt pores',(.054,.047,.047),.07,.87)
        self.slag=mat('Vitrified crust',(.132,.073,.059),.16,.69)
        self.rock=mat('Firebricks',(.25,.105,.065),.03,.83)
        self.rag=mat('Soot-red worn leather',(.18,.059,.045),.03,.84)
        self.wood=mat('Dark split oak',(.117,.069,.034),.02,.85)
        self.heat=mat('Molten amber',(.94,.205,.034),.06,.5,.94)
        self.warm=mat('Furnace heart', (1.0,.44,.073),.06,.37,2.8)
        self.cold=mat('Porcelain cooling arrows',(.55,.68,.75),.32,.43,.38)
        self.wax=mat('Waxed parchment',(.55,.34,.15),.03,.84)

def build_kit():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version=0
    m=Metals(); rng=random.Random(77)
    poses=[]
    def asset(name, at, build):
        before=set(bpy.context.scene.objects)
        build()
        objects=[o for o in bpy.context.scene.objects if o not in before and o.type=='MESH']
        bpy.context.view_layer.update()
        for o in objects:planar_uv(o,.54)
        root=bpy.data.objects.new(name,None)
        bpy.context.collection.objects.link(root)
        if name=='forge_bell':
            moving=[o for o in objects if o.name.startswith(('Cold cast','Repoussé','Suspended','Ringing','Heat fissure'))]
            fixed=src.batches([o for o in objects if o not in moving])
            moving=src.batches(moving)
            pivot=bpy.data.objects.new('BellSwing',None)
            bpy.context.collection.objects.link(pivot)
            pivot.parent=root;pivot.location.z=5.74
            for o in fixed:o.parent=root
            for o in moving:o.parent=pivot;o.location.z-=5.74
            src.export(src.PROPS/(name+'.glb'),[root,pivot,*fixed,*moving])
        else:
            mesh=src.batches(objects)
            for o in mesh:o.parent=root
            src.export(src.PROPS/(name+'.glb'),[root,*mesh])
        poses.append((root,at))
    def rail():
        for x in (-.74,.74):
            cube('Cold rolled rail',(x,0,.102),(.13,4,.18),m.iron)
            cube('Rail polished cap',(x,0,.191),(.21,4,.055),m.steel,.009)
        for yy in (-1.58,-.8,0,.8,1.59):
            cube('Cut hardwood sleeper',(0,yy,.052),(2.21,.27,.12),m.wood)
            for x in (-.74,.74):
                cube('Tie plate',(x,yy,.125),(.34,.27,.045),m.iron)
                for off in (-.13,.13):cylinder('Square spike',(x+off,yy,.156),.043,.051,m.steel,n=4)
    def cooling():
        for j in range(2):
            y=-1+j*2
            cube('Recessed tempered walkway plate',(0,y,.037),(4.08,1.94,.065),m.iron,.039)
            for x in (-1.94,1.94):
                for sign in (-1,1):
                    cylinder('Flush cooled rivet',(x,y+sign*.79,.082),.044,.022,m.steel,n=8)
        for x in (-2.18,2.18):
            cube('Sunken coolant conduit',(x,0,.069),(.16,4,.087),m.iron)
            for k in range(6):
                y=-1.62+k*.65
                cube('Oxidised white enamel safety inlay',(x,y,.117),(.078,.27,.024),m.cold,.006)
        for x in (-.98,.98):
            tube('Arrow inlay',[(x-.22,.12,.088),(x,-.13,.088),(x+.22,.12,.088)],.037,m.cold)
    def grate():
        cube('Cast vent bed',(0,0,.016),(2.34,1.55,.10),m.ash,.035)
        for a in (-.99,.99):
            cube('Vent frame',(a,0,.08),(.16,1.54,.13),m.bronze)
        for y in (-.69,-.46,-.23,0,.23,.46,.69):
            cube('Vent blade',(0,y,.11),(1.97,.105,.11),m.steel,.019)
        for y in (-.32,.29):
            cube('Visible bed of embers',(0,y,.049),(1.78,.066,.017),m.heat,.009)
    def valve():
        cylinder('Valve mounting flange',(0,0,.13),.49,.23,m.iron)
        cylinder('Riser pipe',(0,0,.62),.22,.98,m.slag)
        disc_ring('Collar bead',(0,0,.38),.245,.05,m.steel)
        cylinder('Pressure wheel shaft',(0,-.23,1.16),.094,.59,m.steel,(0,1,0))
        disc_ring('Cast six-spoke hand wheel',(0,-.43,1.16),.46,.058,m.bronze,'y')
        for i in range(6):
            a=i*TAU/6
            rod('Wheel spoke',(0,-.43,1.16),(.44*math.cos(a),-.43,1.16+.44*math.sin(a)),.031,m.bronze)
        cylinder('Ignition pressure face',(0,-.17,1.47),.17,.085,m.cold,(0,-1,0))
        rod('Gauge needle',(-.04,-.229,1.44),(.091,-.229,1.55),.017,m.iron)
    def support():
        for x in (-1.48,1.48):
            cube('Footing block',(x,0,.22),(.55,.72,.41),m.ash)
            cube('Riveted mine post',(x,0,2.0),(.29,.43,3.68),m.wood,.044)
            for z in (.47,2.75,3.3):
                cube('Iron saddle',(x,0,z),(.36,.47,.17),m.steel)
                cylinder('Square head bolt',(x,-.248,z),.061,.035,m.bronze,(0,-1,0),n=4)
            rod('Diagonal load brace',(x,0,2.58),(x*.50,0,3.56),.14,m.wood,n=4)
        cube('Soot-stained lintel',(0,0,3.76),(3.45,.58,.46),m.wood,.06)
        rod('Lamp hanging arm',(0,0,3.58),(0,-.32,3.27),.031,m.iron)
        cylinder('Lamp housing',(0,-.33,3.15),.16,.31,m.iron)
        cylinder('Lamp flame',(0,-.34,3.13),.105,.19,m.warm)
        cylinder('Lamp cap',(0,-.33,3.32),.174,.12,m.bronze,r2=.105)
    def cart():
        cube('Truck chassis',(0,0,.41),(1.59,2.36,.20),m.iron,.04)
        for x in (-.76,.76):
            for y in (-.76,.76):
                cylinder('Spoked wheel',(x,y,.32),.31,.15,m.steel,(1,0,0))
                cylinder('Axle nut',(x*1.14,y,.32),.13,.10,m.bronze,(1,0,0),n=8)
        points=[(-.61,-.98,.46),(.61,-.98,.46),(.61,.98,.46),(-.61,.98,.46),
                (-.83,-1.16,1.23),(.83,-1.16,1.23),(.83,1.16,1.23),(-.83,1.16,1.23)]
        src.poly('Unpainted haul tub',points,[(0,1,2,3),(4,5,1,0),(5,6,2,1),(6,7,3,2),(7,4,0,3)],m.iron)
        tube('Rolled rim',points[4:],.077,m.steel,True)
        for i in range(9):
            o=oval('Loads of clinker',(rng.uniform(-.58,.58),rng.uniform(-.86,.86),rng.uniform(.82,1.14)),(.24,.31,.19),m.slag if i%2 else m.ash,10,6)
            o.rotation_euler.z=rng.random()*TAU
        for side in (-1,1):
            for y in (-.86,0,.81):
                rod('External rivet strap',(side*.60,y,.52),(side*.83,y,1.18),.035,m.bronze)
    def lift():
        cube('Car cage base',(0,0,.09),(2.55,2.37,.19),m.iron,.065)
        for side in (-1,1):
            for y in (-1.01,1.01):
                x=side*1.12
                cube('Lift upright',(x,y,1.58),(.19,.19,2.88),m.steel,.019)
            for z in (1.02,1.96,2.82):
                cube('Cage railing',(side*1.12,0,z),(.13,2.14,.11),m.iron)
        for x in (-.83,-.42,0,.42,.83):
            cube('Chevron grip slats',(x,0,.23),(.09,2.16,.06),m.bronze)
        cube('Overhead pulley frame',(0,0,2.97),(2.65,2.29,.24),m.iron)
        cylinder('Head sheave',(0,0,3.31),.42,.18,m.steel,(1,0,0))
        rod('Black lift cable',(0,.22,3.58),(0,.22,4.5),.056,m.iron)
        for y in (-1,1):cylinder('Cage signal light',(1.18,y,2.49),.115,.30,m.warm)
    def ledg():
        for x in (-.47,.47):rod('Ledger lectern iron brace',(x,.37,.04),(x,-.1,1.3),.07,m.bronze,n=4)
        cube('Signed book table',(0,0,1.28),(1.55,1.02,.14),m.wood,.05)
        for side in (-1,1):
            o=cube('Curved sewn ledger',(side*.255,-.06,1.43),(.49,.70,.16),m.wax,.032)
            o.rotation_euler.y=-side*.092
            for i in range(7):cube('Incised ledger column',(side*.24,-.32+i*.074,1.518),(.30-.018*(i%3),.012,.009),m.ash,.002)
        cylinder('Dark red broken seal',(.37,.22,1.529),.082,.034,m.rag,n=12)
    def shift():
        cube('Broken refuge curb',(0,.28,.21),(2.5,.52,.42),m.ash)
        for x in (-1.0,1):
            cube('Refuge upright',(x,.40,1.04),(.21,.23,2.07),m.iron)
        cube('Raised refuge gate',(0,.40,1.95),(2.35,.21,.16),m.steel)
        for x in (-.53,0,.53):cube('Cut slag bar',(x,.43,1.37),(.13,.15,1.12),m.steel)
        for i in range(3):
            cube('Miner tally',(-.27+i*.27,.17,1.7),(.11,.025,.17),m.bronze,.009)
    def anvil():
        cube('Anvil grit foundation',(0,0,.11),(2.65,1.85,.24),m.rock,.067)
        cube('Anvil estate foot',(0,0,.40),(1.84,.93,.61),m.ash,.16)
        cube('Anvil block',(0,0,.97),(2.01,.73,.59),m.iron,.13)
        cube('Tempered face',(0,0,1.29),(2.28,.82,.19),m.steel,.043)
        rod('Sculpted anvil horn',(.91,0,1.19),(1.61,0,1.17),.251,m.iron,.03,n=9)
        for x in (-.63,0,.63):
            cube('Copper tally inset',(x,-.379,1.06),(.12,.027,.085),m.bronze,.011)
    def bell():
        for x in (-2.72,2.72):
            cube('Tall bell cage post',(x,.48,3.26),(.61,.72,6.52),m.iron,.065)
            for z in (1.4,4.0,6.25):cube('Frame straps',(x,.48,z),(.76,.84,.22),m.steel)
            rod('Upper bell cage diagonal',(x,.45,4.9),(x*.6,.45,6.12),.159,m.bronze,n=4)
        cube('Carved bell support',(0,.48,6.46),(6.48,.91,.58),m.iron,.085)
        profile('Cold cast bronze bell', (0,0,3.65),[(0,1.76),(.15,1.70),(.24,1.52),(.65,1.26),(1.38,.97),(1.84,.66),(2.02,.38)],(1,1),m.bronze,bump=.017)
        for z,r in ((3.69,1.76),(3.91,1.54),(4.25,1.28),(5.17,.87)):
            disc_ring('Repoussé bell rim',(0,0,z),r,.054,m.steel,n=48)
        rod('Suspended clapper',(0,0,5.40),(0,0,3.26),.115,m.iron)
        oval('Ringing clapper heel',(0,0,3.26),(.245,.245,.26),m.steel)
        tube('Heat fissure',[(.38,-.77,4.91),(.22,-.98,4.64),(.29,-1.14,4.34),(.09,-1.46,3.99),(.22,-1.70,3.74)],.036,m.heat)
        cube('Accessible counter-ringing stand',(0,-1.45,.49),(1.55,1.28,.98),m.rock,.085)
        cube('Chased plate on stand',(0,-1.45,1.035),(1.43,1.12,.14),m.bronze)
    def furnace():
        cube('Coke hearth foundation',(0,0,.46),(12.4,4.3,.93),m.slag,.19)
        for side in (-1,1):
            cube('Furnace shoulder',(side*4.35,.2,2.62),(3.05,3.89,5.18),m.rock,.16)
            cylinder('Exhaust tower',(side*3.34,1.2,6.3),1.30,10.2,m.iron,r2=1.03,n=24)
            for z in (2.05,4.86,8.12,10.72):disc_ring('Heavy flange',(side*3.34,1.2,z),1.31-(z/11)*.18,.084,m.bronze)
            tube('Downcomer',[(side*3.34,-.05,8.1),(side*5.6,-.05,7.2),(side*5.7,-.65,5.8),(side*5.7,-.65,1.08)],.24,m.steel)
            for i in range(12):
                a=TAU*i/12
                cylinder('Furnace flange bolt',(side*3.34+1.23*math.cos(a),1.2+1.23*math.sin(a),4.97),.071,.095,m.steel,n=6)
        cylinder('Central riveted furnace stack',(0,.29,5.03),3.14,8.18,m.iron,r2=2.44,n=36)
        for z,r in ((2.26,3.09),(4.59,2.88),(7.32,2.68),(9,2.43)):
            disc_ring('Belly iron band',(0,.29,z),r,.126,m.steel,n=48)
        cube('Mouth of hearth',(0,-2.48,2.15),(4.45,.61,3.51),m.ash,.17)
        cube('Hot iron-filled chamber',(0,-2.84,1.58),(3.51,.17,2.28),m.warm,.29)
        for x in (-1.72,-1.30,-.86,-.43,0,.43,.86,1.30,1.72):cube('Front slag shutters',(x,-3.05,1.62),(.17,.33,2.5),m.iron,.032)
        for i in range(13):
            a=i*math.pi/12
            o=cube('Firebrick voussoir',(2.32*math.cos(a),-2.81,2.22+1.68*math.sin(a)),(.48,.79,.65),m.rock,.078)
            o.rotation_euler.y=math.pi/2-a
        for x in (-1.6,-.8,0,.75,1.61):
            rod('Molten runs',(x,-2.92,.55),(x*.88,-3.65,.35),.074,m.heat)
        for side in (-1,1):
            tube('Braided molten pig iron return',[(side*5.25,-.42,1.3),(side*5.31,-1.52,1.31),(side*4.77,-3.07,1.32),(side*3.56,-3.74,1.31)],.26,m.iron)
            for i in range(4):
                cube('Coke cage grating',(side*4.52,-2.03,i*.54+1.50),(.89,.20,.14),m.steel,.04)
            for i in range(7):
                y=-1.4+i*.37
                rod('Scaffold cage strut',(side*2.64,y,5.17),(side*2.64,y,5.88),.045,m.bronze)
            cube('Scaffold platform',(side*2.46,0,5.08),(1.2,3.19,.23),m.iron)
    def mold():
        cube('Cast mold main body',(0,0,.66),(2.34,1.65,1.24),m.iron,.18)
        for side in (-1,1):
            cube('Burnished mold foot',(side*.90,0,.16),(.39,1.69,.29),m.steel,.051)
            for y in (-.59,.59):
                cylinder('Corner forge bolt',(side*.93,y,1.29),.102,.21,m.bronze,n=8)
            tube('Sheared lifting link',[(side*.60,-.31,1.13),(side*.60,-.28,1.57),
                 (side*.60,.32,1.57),(side*.60,.37,1.13)],.07,m.steel)
        for y in (-.68,.68):
            tube('Glow beneath seam',[(-1.04,y,.70),(-.48,y,.67),(0,y,.73),(.48,y,.71),(1.04,y,.70)],.035,m.heat)
        cube('Cracked runner',(0,0,1.22),(.32,1.0,.16),m.slag,.045)
    def cliff():
        # Split rock ledges stay inside the collision cell, with a full-depth dark backing.
        cube('Invisible between strata',(.0,.08,1.78),(3.91,3.87,3.52),m.ash,.24)
        for j in range(8):
            z=.19+j*.48
            for i in range(3):
                x=-1.29+i*1.29+(j%2-.5)*.19
                y=-1.71+rng.uniform(-.083,.19)
                o=profile('Exposed fractured strata',(x,y,z),[(0,.76),(.10,.93),(.31,.82),(.48,.61)],
                          (.75,.39),m.ash if (i+j)%4 else m.slag,8,.11)
                o.rotation_euler.y=0
        for i in range(7):
            x=-1.43+i*.45
            h=.12+rng.random()*.34
            profile('Broken crown rock',(x,-.37,3.46),[(0,.36),(.12,.37),(h,.18)],(1,2.1),m.ash,7,.10)
        path=[(-1.9,-1.95,2.79),(-1.07,-2.02,2.59),(-.49,-1.98,2.68),(.52,-2.01,2.43),(1.18,-2.01,2.49),(1.81,-1.91,2.20)]
        tube('Tarnished copper seam',path,.034,m.bronze)
        for i in range(4):
            x=-1.41+i*.86
            pts=[(x,-1.93,3.25),(x+.16,-1.97,2.94),(x+.21,-1.96,2.66)]
            tube('Water etched split',pts,.017,m.slag)
    def bulkhead():
        cube('Sooted foundation wall',(0,.15,1.75),(3.98,3.72,3.5),m.ash,.16)
        for j in range(6):
            for i in range(4):
                x=-1.49+i*.995
                o=cube('Rough faced refractory block',(x,-1.85,.27+j*.51),(.967,.39,.48),m.rock if (i+j)%5==0 else m.slag,.060)
                o.rotation_euler.y=(rng.random()-.5)*.043
        for x in (-1.72,1.72):
            cube('Banded iron buttress',(x,-1.91,1.81),(.29,.39,3.58),m.iron,.054)
            for z in (.41,1.12,2.93,3.39):
                cube('Riveted bolted gusset',(x,-1.98,z),(.37,.24,.22),m.steel,.028)
                cylinder('Gusset rivet',(x,-2.10,z),.047,.05,m.bronze,(0,-1,0),n=8)
        for z in (.13,3.56):
            cube('Rough dressed ashlar cap',(0,0,z),(3.93,3.87,.22),m.ash,.06)
        tube('Retaining feed pipe',[(-1.89,-1.95,2.73),(-.91,-1.97,2.73),(-.66,-1.95,2.53),(.68,-1.95,2.53),(.91,-1.98,2.73),(1.91,-1.95,2.73)],.086,m.bronze)
    def gantry():
        for side in (-1,1):
            x=side*6.45
            cube('Overhead crane footing',(x,.3,.37),(.95,.98,.74),m.ash,.10)
            cube('Cast tower upright',(x,.3,3.62),(.33,.51,6.4),m.iron,.055)
            for y in (-.34,.95):
                rod('Triangular brace',(x,y,4.9),(side*4.6,.28,6.43),.086,m.steel,n=6)
            for n in range(6):
                cube('Sawed maintenance steps',(x-.20,.62,1.32+n*.55),(.46,.27,.095),m.steel)
        for z,r in ((6.42,.15),(6.89,.20)):
            cube('Gantry double iron rail',(0,.31,z),(13.45,.61,r),m.iron,.054)
        for j in range(15):
            x=-6.25+j*.87
            rod('Gantry diagonal web',(x,.316,6.45),(x+.37,.316,6.89),.061,m.bronze,n=6)
        cube('Travelling lifting carriage',(0,.27,6.57),(1.65,.87,.58),m.steel,.10)
        for i in range(7):
            pts=[(.13*math.cos(k*TAU/12),.11*math.sin(k*TAU/12)*(i%2),5.94-i*.186+.139*math.sin(k*TAU/12)*(1-i%2)) for k in range(12)]
            tube('Weighted hanging link',pts,.032,m.iron,True)
        cylinder('Hot suspended hook cap',(0,.22,4.44),.135,.30,m.bronze)
        tube('Forged suspended hook',[(0,.22,4.38),(0,.22,4.20),(.07,.22,4.05),(.22,.22,4.03),(.27,.22,4.16)],.079,m.steel)
    def debris():
        for i in range(16):
            x=rng.uniform(-1.06,1.03);y=rng.uniform(-.83,.81);r=rng.uniform(.08,.36)
            profile('Cold broken casting',(x,y,.016),[(0,r),(.09,r*.91),(.16,r*.49)],(1,1.19),
                    (m.ash,m.slag,m.iron)[i%3],7,.16)
        for x in (-.39,.32):
            rod('Bent iron bar',(x,-.59,.12),(x+.07,.32,.16),.046,m.iron,n=5)
        for i in range(3):
            o=cube('Edge of refractory tile',(-.67+i*.46,-.48+i*.23,.12),(.38,.24,.124),m.rock,.041)
            o.rotation_euler.z=.76*i+.6
    def channel():
        cube('Blackened recessed slag bed',(0,0,.035),(.97,4,.09),m.ash,.032)
        for x in (-.48,.48):
            cube('Riveted runoff rim',(x,0,.114),(.16,4,.22),m.iron,.043)
            for y in (-1.43,0,1.46):cylinder('Countersunk anchor',(x,y,.219),.045,.032,m.bronze,n=6)
        for i in range(8):
            y=-1.76+i*.5;x=rng.uniform(-.25,.22)
            points=[(x,y,.072),(x-.12,y+.11,.08),(x+.055,y+.23,.086),(x+.135,y+.41,.065)]
            tube('Vein of hot slag between cinders',points,.019 if i%3 else .035,m.heat)
            profile('Spill hardened around the gutter',(x+.036,y,.043),[(0,.11),(.076,.15),(.131,.061)],(1,1.63),m.slag,7,.21)
        for y in (-1.47,.61,1.54):cube('Gutter rail',(0,y,.185),(1.04,.097,.11),m.steel,.02)
    def cistern():
        for x in (-.84,.84):
            cube('Refractory base',(x,0,.23),(.86,1.63,.48),m.slag,.1)
            cube('Saddled tank support',(x,0,.58),(.58,1.16,.60),m.iron,.077)
        cylinder('Riveted quench vessel',(0,0,1.4),.80,2.69,m.iron,(1,0,0),n=24)
        for x in (-1.30,-.66,.66,1.30):
            tube('Tank compression strap',[(x,.81*math.sin(i*TAU/28),1.4+.81*math.cos(i*TAU/28)) for i in range(28)],.066,m.steel,True)
            for i in range(8):
                a=i*TAU/8
                cylinder('Pressure vessel rivet',(x,.809*math.sin(a),1.4+.81*math.cos(a)),.048,.046,m.bronze,(0,math.sin(a),math.cos(a)),n=6)
        for s in (-1,1):
            tube('Quench feed line',[(.47*s,0,2.08),(.47*s,-.07,2.49),(.47*s,-.31,2.62),(.47*s,-.59,2.57),(.47*s,-.86,2.21)],.131,m.bronze)
            cylinder('Copper air bleed',(.47*s,-.87,2.21),.159,.15,m.iron)
        cube('Brazed pressure gauge block',(0,-.78,1.65),(.58,.24,.39),m.slag,.064)
        cylinder('Dirty opaque gauge',(0,-.918,1.72),.151,.055,m.cold,(0,-1,0),n=20)
        rod('Gauge indicator',(-.064,-.952,1.69),(.069,-.952,1.76),.015,m.iron,n=8)
    def splinter():
        profile('Black clinker core',(0,0,0),[(-.21,.12),(-.11,.23),(.11,.19),(.29,.10)],(1,.78),m.ash,9,.22)
        tube('Orange heat retained inside',[(-.2,-.044,-.10),(-.149,-.085,.045),(-.11,-.112,.125),(-.03,-.118,.18)],.018,m.heat)
    for args in [('forge_track',(-10,-4,0),rail),('forge_cool',(-4,-5,0),cooling),('forge_grate',(6,-7,0),grate),
                 ('forge_valve',(5,-4,0),valve),('forge_support',(-7,3,0),support),('forge_cart',(-10,0,0),cart),
                 ('forge_lift',(-10,6,0),lift),('forge_ledger',(10,-3,0),ledg),('forge_shift',(10,1,0),shift),
                 ('forge_mold',(8,1,0),mold),('forge_anvil',(1,-8,0),anvil),('forge_bell',(0,1,0),bell),('forge_furnace',(0,8,0),furnace),
                 ('forge_cliff',(-9,9,0),cliff),('forge_bulkhead',(9,10,0),bulkhead),
                 ('forge_gantry',(0,4,0),gantry),('forge_debris',(9,5,0),debris),('forge_splinter',(6,-3,0),splinter),
                 ('forge_channel',(4,-5,0),channel),('forge_cistern',(-6,8,0),cistern)]:
        asset(*args)
    for root,at in poses:root.location=at
    bpy.ops.file.pack_all()
    src.save_stage(WORK/'forge-environment.blend',(19,-26,18),(0,2,3.6),30)

def build_loot():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version=0
    m=Metals()
    scene=bpy.context.scene
    batches={}
    def asset(name,build):
        before=set(scene.objects);build()
        batches[name]=[o for o in scene.objects if o not in before]
    def glove():
        oval('Glove leather core',(0,0,.25),(.116,.074,.145),m.rag)
        cylinder('Heavy cuff',(0,0,.12),.115,.153,m.iron,r2=.103,n=16)
        for z in (.054,.179):disc_ring('Cuff binding',(0,0,z),.111,.016,m.bronze)
        for i,x in enumerate((-.08,-.026,.029,.078)):
            l=.103+(i%3)*.017
            a=(x,-.014,.328); b=(x*.94,-.033,.328+l)
            rod('Leather finger',a,b,.027,m.wood,.021,n=8)
            for j in range(3):
                oval('Independent steel scale',(x,-.035,.347+j*l*.26),(.023,.025,.024),m.steel,14,6)
        rod('Articulated thumb',(-.086,-.028,.215),(-.160,-.049,.325),.031,m.bronze,.025)
        disc_ring('Fine valve engraving',(0,-.075,.269),.062,.010,m.bronze,'y')
        cylinder('Recess in valve engraving',(0,-.08,.269),.033,.023,m.heat,(0,-1,0),n=12)
    def boots():
        for i,x in enumerate((-.115,.115)):
            y=.1*i
            cube('Reinforced leather sole',(x,y-.07,.058),(.163,.344,.074),m.ash,.026)
            oval('Capped toe and heel',(x,y-.125,.112),(.085,.158,.079),m.iron)
            profile('Folded leather boot shaft',(x,y+.039,0),[(.095,.078),(.158,.087),(.24,.072),(.366,.082),(.399,.093)],(1.05,.92),m.rag,24,.039)
            for z in (.234,.362):
                disc_ring('Boot lacing collars',(x,y+.039,z),.078,.012,m.bronze)
            for z in (.22,.28,.33):
                tube('Cold enamel seam',[(x-.044,y-.035,z+.018),(x,y-.046,z),(x+.047,y-.034,z+.018)],.008,m.cold)
    def ring():
        for r,z,t in ((.141,.20,.031),(.165,.225,.008),(.165,.174,.008)):
            disc_ring('Forged bronze ring band',(0,0,z),r,t,m.bronze,'z',48)
        cube('Worked signet shoulder',(0,-.136,.205),(.129,.085,.15),m.iron,.026)
        for x in (-.071,.071):
            tube('Clawed casting rim',[(x,-.112,.176),(x,-.178,.192),(x*.82,-.196,.239)],.014,m.steel)
        profile('Faceted core gem',(0,-.161,0),[(.155,.034),(.178,.079),(.252,.075),(.284,.043)],(.85,.55),m.heat,7,.023)
    asset('forgegauntlet',glove);asset('forgeboots',boots);asset('forgeoath',ring)
    output=ROOT/'public/assets/gear'
    output.mkdir(exist_ok=True)
    src.save_stage(WORK/'forge-loot.blend',(.82,-1.18,1.06),(0,0,.22),.71)
    scene.render.engine='CYCLES';scene.cycles.samples=18;scene.cycles.use_denoising=True
    scene.render.resolution_x=196;scene.render.resolution_y=196;scene.render.resolution_percentage=100
    scene.render.film_transparent=True
    scene.render.image_settings.color_mode='RGBA'
    for name,objects in batches.items():
        for k,group in batches.items():
            for o in group:o.hide_render=k!=name
        scene.render.filepath=str(output/(name+'.png'))
        bpy.ops.render.render(write_still=True)

if __name__=='__main__':
    recipe=sys.argv[-1] if '--' in sys.argv else 'all'
    if recipe in {'all','kit'}:build_kit()
    if recipe in {'all','loot'}:build_loot()
    if recipe in {'all','actors'}:
        from forge_cast import ACTORS,human,wolf
        api=SimpleNamespace(**globals())
        for name in ACTORS:human(name,api)
        wolf(api)
