"""Forge foley and stereo room beds. Run with Blender to decode the credited source recordings."""
import array
import importlib.util
import json
import math
from pathlib import Path
import random
import wave
from functools import lru_cache

import aud
import numpy as np

spec = importlib.util.spec_from_file_location('foley',Path(__file__).with_name('make-abbess-foley.py'))
foley = importlib.util.module_from_spec(spec)
spec.loader.exec_module(foley)
root = foley.ROOT
(root/'episode7').mkdir(exist_ok=True)
path = root/'manifest.json'
manifest = json.loads(path.read_text())
rate = foley.RATE

@lru_cache(maxsize=None)
def recording(name):
    sound=aud.Sound(str(root/(name+'.mp3')))
    return sound.data().mean(axis=1),sound.specs[0]

def layer(c,key,at,source,length,pitch,level,fade=.015):
    signal,sr=recording(key)
    length=min(length,(len(signal)/sr-source)/pitch,(len(c.samples)/rate-at))
    if length<=0:return
    t=np.arange(round(length*rate))/rate
    values=np.interp((source+t*pitch)*sr,np.arange(len(signal)),signal)
    values-=values.mean()
    values*=level*np.minimum(1,t/fade)*np.minimum(1,(length-t)/.080)/max(np.max(np.abs(values)),.04)
    off=round(at*rate)
    c.samples[off:off+len(values)]=(np.asarray(c.samples[off:off+len(values)])+values).tolist()

def build(name, seconds, recipe, gain=.88, wet=.21):
    cue = foley.Cue(seconds,710+len(created))
    recipe(cue)
    file = f'episode7/foley-{name}.wav'
    cue.write(file)
    manifest['sfx']['fg_'+name] = {'files':[file],'gain':gain,'wet':wet,'pitch':.012}
    created.append(file)

def knocks(c,times=(.015,.30,.61)):
    for t in times:
        c.thud(t,.31,155)
        c.metal(t,.57,.5,347,bell=len(times)==2)

def vent(c):
    layer(c,'firebolt_0',.086,.14,.97,.71,.43,.055)
    c.metal(.016,.28,.26,420)
    c.scrape(.10,1.13,1.08,593,.074,.88)
    c.scrape(.27,.76,.36,1361,.18,1)
    c.thud(.12,.22,99)

def picked(c):
    layer(c,'rattle_1',.02,.13,.76,.83,.55)
    c.scrape(0,.51,.69,481,.035,1.27)
    c.metal(.14,.79,.38,565)
    c.thud(.29,.35,138)
    c.scrape(.36,.41,.33,267,.17,.93)

def beast(c):
    layer(c,'roar_1',.03,.12,.72,1.24,.69)
    for i,t in enumerate((.01,.052,.21,.27)):
        c.thud(t,.26+i*.039,158-i*9)
        c.scrape(t,.19,.49,763+i*151,.008,1.69)
    c.chant(.1,.56,.32,[79,113,153])

def monk(c):
    layer(c,'summon_0',.17,.30,1.03,.73,.46,.14)
    c.metal(.02,.29,.37,879)
    c.metal(.12,.54,.29,535)
    c.scrape(.18,1.1,.84,1013,.50,.31)
    c.chant(.25,.93,.49,[105,146,196],True)

def buckler(c):
    layer(c,'gate_0',.02,.47,.95,1.14,.51)
    c.scrape(0,.79,.8,134,.023,1.1)
    c.metal(.12,.77,.44,234)
    c.metal(.43,.7,.36,671)
    c.thud(.57,.44,96)

def howl(c):
    layer(c,'roar_0',.04,.46,1.49,.56,.59,.08)
    c.thud(.015,.53,59)
    c.scrape(.04,1.2,.71,163,.11,1.1)
    c.chant(.13,1.11,1.04,[68,89,122,177])
    c.metal(.42,1.1,.31,251,bell=True)

def king(c):
    layer(c,'roar_1',.07,.06,1.48,.64,.63,.055)
    c.thud(.015,.56,62)
    c.chant(.033,1.34,.87,[82.5,124,166,197])
    c.metal(.09,1.31,.46,133,bell=True)
    c.scrape(.07,1.09,.60,220,.19,.64)

def stomp(c):
    c.thud(0,1.08,109)
    c.scrape(.016,.38,.57,256,.007,1.9)
    c.metal(.12,.31,.29,277)

def death(c):
    c.chant(.01,.68,.66,[97,122,159])
    c.thud(.48,.8,62)
    c.thud(.67,.43,85)
    c.metal(.55,1.27,.44,177,bell=True)
    c.scrape(.55,.63,.58,562,.01,1.48)

def counter(c):
    c.thud(.01,.42,72)
    c.metal(.02,3.69,.72,159,bell=True)
    for i,t in enumerate((.88,1.0,1.12,1.27,1.40)):
        c.metal(t,3.84-t,.43+i*.024,159*(1+i*.25),bell=True)
    c.chant(.88,2.6,.31,[107,149,217,295])

def charge(c,kind):
    if kind in ('hammer','sweep'):
        layer(c,'gate_0',.02,.54,.88,.80 if kind=='hammer' else .56,.42,.10)
        c.scrape(0,.98,.70,385,.033,.69)
        c.metal(.39,.7,.34,409)
    elif kind=='rails':
        layer(c,'fireball_0',.73,.23,.73,.78,.46,.16)
        for i,t in enumerate((.015,.37,.76)):
            c.scrape(t,.55,.54,240+250*i,.15,.68)
            c.metal(t,.49,.16,380+88*i)
    elif kind=='molds':
        layer(c,'gate_0',.11,1.28,1.38,.79,.66,.045)
        for i,t in enumerate((.16,.68)):
            c.metal(t,.83,.47,594-204*i)
            c.scrape(t,.52,.30,644+i*120,.03,.83)
    elif kind in ('ram','crush'):
        layer(c,'swing_1',.71,.03,.62,.60,.43,.08)
        for i,t in enumerate((.12,.36,.73)):
            c.thud(t,.32+i*.095,103-i*13)
            c.metal(t,.58,.30,479-i*43)
        c.scrape(.54,.78,.57,492,.29,.65)
    else:
        layer(c,'amb_fire',.08,1.1,2.07,1.39,.45,.42)
        layer(c,'bell_1',1.18,.24,.92,.62,.37,.17)
        c.scrape(0,2.19,.86,158,.82,.1)
        c.chant(.25,1.85,.79,[64,81,113,164],True)
        c.metal(1.21,.93,.38,218,bell=True)

def impact(c,kind):
    if kind=='rails':
        layer(c,'firebolt_0',.01,.05,.93,1.14,.66)
        c.scrape(0,.82,1.18,839,.038,.64)
        c.metal(.11,.73,.34,582)
    elif kind=='flood':
        layer(c,'fireball_1',0,.10,.79,.64,.73)
        c.thud(.014,.87,68)
        c.scrape(0,.8,1.40,196,.047,.64)
        c.scrape(.06,.77,.62,902,.083,1.28)
    elif kind=='molds':
        layer(c,'meteorhit_0',0,.06,.95,.74,.49)
        layer(c,'gate_0',.07,2.49,.81,1.29,.31)
        c.thud(.027,.77,95)
        c.metal(.018,1.1,.58,447)
        c.scrape(.037,.47,.62,666,.008,1.44)
    else:
        layer(c,'swing_0',0,.01,.38,.68 if kind=='crush' else .93,.53)
        layer(c,'hit_1',.043,.004,.62,.61 if kind=='crush' else .87,.42)
        c.scrape(0,.4,.95,444,.03,.66)
        c.thud(.049,.8 if kind=='crush' else .64,72 if kind=='crush' else 104)
        c.metal(.09,.99,.46,232 if kind=='ram' else 327)
        c.scrape(.18,.42,.54,1063,.008,1.66)

created=[]
for name,length,recipe in [('knocks',1.27,knocks),('signal',1.21,lambda c:knocks(c,(.02,.39))),('vent',1.31,vent),('miner',.94,picked),
                           ('beast',.83,beast),('monk',1.36,monk),('general',1.22,buckler),
                           ('golem',1.61,howl),('king',1.61,king),('step',.49,stomp),
                           ('die',1.85,death),('counter',3.93,counter),
                           ('anvil',1.46,lambda c:(c.thud(.02,.5,95),c.metal(.01,1.44,.74,398,bell=True)))]:
    build(name,length,recipe)
for kind,dur in [('hammer',1.15),('rails',1.5),('molds',1.65),('crush',1.4),('flood',2.2),('ram',1.28),('sweep',1)]:
    build(kind+'_tell',dur,lambda c,k=kind:charge(c,k))
    build(kind+'_hit',.81 if kind=='flood' else 1.12,lambda c,k=kind:impact(c,k),.94)
for name,duration,recipe in [
    ('phase',1.8,lambda c:(vent(c),layer(c,'bell_1',.28,.07,1.45,.67,.65),c.thud(.12,.34,62))),
    ('hammer_slam',1.24,lambda c:(impact(c,'crush'),layer(c,'meteorhit_0',.021,.06,1.12,.70,.54),c.metal(.04,.86,.34,197))),
    ('mold_slam',1.15,lambda c:(impact(c,'molds'),c.metal(.06,.87,.51,241,bell=True),c.scrape(.17,.54,.53,747))),
    ('miner_hit',.73,lambda c:(layer(c,'swing_0',0,.01,.43,1.38,.66),c.metal(.12,.59,.51,768),c.thud(.125,.30,141))),
    ('beast_hit',.84,lambda c:(layer(c,'e_claw_1',0,.03,.56,.81,.70),c.thud(.04,.59,92),c.scrape(.13,.53,.49,381))),
    ('monk_hit',.94,lambda c:(layer(c,'firebolt_0',0,.09,.77,1.37,.65),c.scrape(.02,.80,.87,961,.016,1.13))),
    ('general_hit',.92,lambda c:(layer(c,'gate_0',.02,2.56,.78,1.33,.69),c.thud(.06,.50,105),c.metal(.11,.76,.58,325))),
]:build(name,duration,recipe,.93)

# Overlap the recorded room tone across the loop, with decorrelated stereo reflections.
sr=16000
for j,name in enumerate(('mine','hall')):
    dur=9
    rng=random.Random(779+j)
    partials=[(rng.randrange(21,1300)/dur,rng.random()*math.tau,.044/(1+i*.21)) for i in range(25)]
    other,sr_source=recording('amb_cave' if j==0 else 'amb_fire')
    tx=np.arange(sr*(dur+1))/sr
    source=np.interp((.19+tx*(.76 if j else .88))*sr_source,np.arange(len(other)),other,period=len(other))
    mix=np.linspace(0,1,sr,endpoint=False)
    source[:sr]=source[-sr:]*(1-mix)+source[:sr]*mix
    source=source[:sr*dur];source=(source-source.mean())/max(np.max(np.abs(source)),.05)
    channels=[np.roll(source,d) for d in (-67,71)]
    data=array.array('h')
    for i in range(sr*dur):
        x=i/sr
        for index,ch in enumerate((-1,1)):
            drift=.75+.19*math.sin(math.tau*(j+1)*x/dur+ch*.4)
            v=sum(vol*math.sin(math.tau*f*x+phase+f*.005*ch) for f,phase,vol in partials)*drift
            v+=.053*math.sin(math.tau*(38+j*11)*x)*(.59+.41*math.sin(math.tau*x/dur))
            v+=.23*source[i]+.09*channels[index][i]
            data.append(round(max(-1,min(1,v))*32767))
    file=f'episode7/foley-room-{name}.wav'
    with wave.open(str(root/file),'wb') as out:
        out.setparams((2,2,sr,0,'NONE','not compressed'));out.writeframes(data.tobytes())
    manifest['amb']['amb_forge_'+name]={'file':file,'gain':.52}
path.write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
