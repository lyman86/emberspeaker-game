"""Create Silvermoon Foley, and mix the English cast through the Silvermoon gate and hall."""
import argparse
import json
import sys
import wave
import zipfile
from pathlib import Path

import aud
import bpy
import numpy as np

parser=argparse.ArgumentParser()
parser.add_argument('cast',type=Path,help='Tim Rockk CC0 Demon Voice archive')
parser.add_argument('--voices-only',action='store_true')
args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
root=Path(__file__).resolve().parents[1]
audio=root/'public/audio'
raw=root/'raw/moonshadow'
src=raw/'voice'
src.mkdir(exist_ok=True)
out=audio/'episode8'
out.mkdir(exist_ok=True)
with zipfile.ZipFile(args.cast) as archive:
    for name in ('DL SILENCE.wav','DL TIME IS UP.wav','DL BE AFRAID.wav','DL NOT WELCOME.wav','DL DEMON FIGHT GRUNT 2.wav'):
        (src/name).write_bytes(archive.read(name))
rate=24000
rng=np.random.default_rng(2008)
manifest=json.loads((audio/'manifest.json').read_text())

def load(file):
    snd=aud.Sound(str(file))
    a=snd.data()
    if a.ndim==2:a=a.mean(axis=1)
    p=np.arange(round(len(a)*rate/snd.specs[0]))*snd.specs[0]/rate
    return np.interp(p,np.arange(len(a)),a)

def excerpt(key,seconds,pitch=1):
    a=load(audio/manifest['sfx'][key]['files'][0])
    active=np.flatnonzero(np.abs(a)>.07*np.max(np.abs(a)))
    a=a[max(0,active[0]-rate//55):]
    return np.interp(np.arange(round(rate*seconds))*pitch,np.arange(len(a)),a,right=0)

def band(x,lo,hi):
    f=np.fft.rfftfreq(len(x),1/rate)
    response=(f/(f+lo))**2/(1+(f/hi)**4)
    return np.fft.irfft(np.fft.rfft(x)*response,n=len(x))

def env(t,up,down):
    return np.minimum(1,t/up)*np.exp(-t*down)

def put(target,src,t):
    a=round(t*rate);n=min(len(src),len(target)-a)
    if n>0:target[a:a+n]+=src[:n]

def save(path,data,peak=.72):
    data=np.asarray(data);assert np.isfinite(data).all()
    data=np.tanh(data*1.15)
    data*=peak/max(.01,np.max(np.abs(data)))
    data[:144]*=np.linspace(0,1,144)
    data[-288:]*=np.linspace(1,0,288)
    with wave.open(str(path),'wb') as f:
        f.setparams((1,2,rate,0,'NONE','not compressed'));f.writeframes((data*32767).astype('<i2').tobytes())

def hall(signal,seconds,late):
    t=np.arange(round(seconds*rate))/rate
    ir=band(rng.normal(0,1,len(t)),100,2090)
    ir*=np.clip((t-.09)*7,0,1)*np.exp(-(np.maximum(0,t-.09))*6.908/3.9)
    ir/=np.linalg.norm(ir)
    lim=len(t)+len(signal)-1;n=1<<(lim-1).bit_length()
    tail=np.fft.irfft(np.fft.rfft(signal,n=n)*np.fft.rfft(ir,n=n),n=n)[:len(t)]*.46
    for i,(delay,amp) in enumerate(((.113,.28),(.198,.23),(.337,.195),(.522,.14),(.687,.07))):
        put(tail,band(signal,100,3300-i*405)*amp,delay)
    tail*=1-.76*np.exp(-((t-late)/.19)**2)
    return tail

# Each recording starts with a recognizable local material, followed by tuned body resonance.
def foley(name,seconds,key,pitch,f0,f1,resonance):
    t=np.arange(round(seconds*rate))/rate
    metal=np.sin(2*np.pi*(f0*t+(f1-f0)/(2*seconds)*t*t))
    metal+=.29*np.sin(2*np.pi*f0*2.73*t)+.17*np.sin(2*np.pi*f0*4.17*t)
    wind=band(rng.normal(0,1,len(t)),180.,3210)
    sample=excerpt(key,seconds,pitch)
    y=.62*sample+.24*metal*env(t,.022,resonance)+.43*wind*env(t,.036,4.0)
    save(out/f'{name}.wav',y,.68)
    manifest['sfx']['ms_'+name]={'files':[f'episode8/{name}.wav'],'gain':.8,'wet':.12,'pitch':.045}

for spec in (
 ('signal',1.12,'gate',1.79,528,682,2.4),('echo',2.56,'bell',.78,113,107,1.6),
 ('step',.31,'hit',1.49,117,79,14.),('elf',.64,'swing',1.10,365,821,5.2),
 ('shade',.82,'e_claw',1.43,563,139,3.9),('witch',1.12,'summon',1.35,301,499,2.65),
 ('warden',1.13,'gate',.67,58,44,3.9),('twin',1.20,'bell',1.29,378,295,1.91),
 ('blade',1.42,'swing',.83,884,324,3.4),('break',1.37,'glass',.86,385,98,3.9),
 ('prayer',2.35,'summon',.63,121,79,1.9),('impact',.83,'meteorhit',1.13,102,49,7.4),
 ('return',.81,'swing',1.56,815,295,3.7),('trial',1.76,'gate',.78,180,57,2.2),
):
    if spec[2] not in manifest['sfx']:
        spec=(*spec[:2],'hit',*spec[3:])
    if not args.voices_only:foley(*spec)

def line(key,filename,cue,windup,trigger,pitch,take,room):
    spoken=load(src/filename)[:round(rate*take)]
    # Take only the first performance when the source contains multiple takes.
    active=np.flatnonzero(np.abs(spoken)>.075*np.max(np.abs(spoken)))
    phrase=spoken[max(0,active[0]-720):active[-1]+900]
    phrase=np.interp(np.arange(0,len(phrase),pitch),np.arange(len(phrase)),phrase)
    mid=band(phrase,83,5400)
    body=mid+.29*band(phrase,143,570)+.43*band(phrase,950,4200)
    body=np.tanh(body/max(np.max(np.abs(body)),.02)*1.95)
    tail=min(980,len(body));body[-tail:]*=np.linspace(1,0,tail)
    body*=.71/max(np.max(np.abs(body)),.02)
    seconds=windup+2.29
    signal=np.zeros(round(seconds*rate))
    put(signal,body,trigger)
    breath=load(src/'DL DEMON FIGHT GRUNT 2.wav')
    put(signal,band(breath,140,1700)[:round(.28*rate)]*.09,.016)
    warning=load(out/f'{cue}.wav')[:round((windup-.1)*rate)]
    warning[-1200:]*=np.linspace(1,0,1200)
    put(signal,warning*.19,0)
    echoes=hall(signal[:round((trigger+len(body)/rate)*rate)],seconds,windup+.04)
    path=f'boss-cues/{key}_room.wav'
    save(audio/path,signal+echoes*room,.88)
    manifest['sfx']['bv_'+key]={'files':[path],'gain':1.12,'wet':0,'pitch':.008}
    return filename,audio/path

paths=[
 line('oathroland_edict','DL SILENCE.wav','blade',1.36,.10,.91,1.38,1.0),
 line('oathroland_verdict','DL TIME IS UP.wav','return',1.25,.10,.96,1.19,1.0),
 line('moontwin_l_blade','DL NOT WELCOME.wav','twin',1.18,.08,.89,2.07,.73),
 line('moontwin_r_binding','DL BE AFRAID.wav','twin',1.18,.08,1.10,1.17,.89),
]
manifest['sfx'].pop('bv_oathroland_oath',None)

for mood in (() if args.voices_only else ('woods','city','hall')):
    length=12.8
    t=np.arange(round(length*rate))/rate
    raw=noise=rng.normal(0,1,len(t))
    wind=band(noise,15,520 if mood=='woods' else 283)*(.73+.22*np.sin(t*np.pi*2/length))
    musical=np.sin(t*2*np.pi*(28.125 if mood=='hall' else 42.1875))*.013
    water=band(rng.normal(0,1,len(t)),430,1430)*(.040 if mood=='woods' else .017)
    result=.35*wind+musical+water
    for at in rng.uniform(1,11,8 if mood!='hall' else 4):
        d=np.arange(round(.74*rate))/rate
        chirp=np.sin(d*2*np.pi*(950 if mood=='woods' else 250))
        put(result,.019*chirp*env(d,.021,8.2),at)
    for f in (.08,.15):
        span=int(rate*f);w=np.linspace(0,1,span)
        change=(result[:span]*w+result[-span:]*(1-w))
        result[:span]=change;result[-span:]=change[::-1]
    save(out/f'{mood}.wav',result,.38)
    manifest['amb']['amb_moon_'+mood]={'file':f'episode8/{mood}.wav','gain':.44}

(audio/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
# The editable Blender timeline carries the source performances beside each processed cue.
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene;scene.render.fps=24;scene.frame_end=576
editor=scene.sequence_editor_create()
for i,(source,mix) in enumerate(paths):
    start=1+i*144
    editor.strips.new_sound('Garage voice reference · '+source,str(src/source),1,start).mute=True
    editor.strips.new_sound('Silvermoon combat voice mix',str(mix),2,start)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.file.pack_all()
folder=root/'raw/moonshadow'
bpy.ops.wm.save_as_mainfile(filepath=str(folder/'silvermoon-audio.blend'))
