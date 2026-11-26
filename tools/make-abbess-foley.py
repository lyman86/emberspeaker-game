"""Generate original, chapter-local Ithera Foley and spell stems using the standard library."""
import array
import json
import math
from pathlib import Path
import random
import wave

RATE = 24000
ROOT = Path(__file__).resolve().parents[1] / 'public' / 'audio'
TAU = math.tau

class Cue:
    def __init__(self, length, seed):
        self.samples = [0.0] * round(length * RATE)
        self.rng = random.Random(seed)

    def mix(self, start, length, sample):
        offset = round(start * RATE)
        for i in range(min(round(length * RATE), len(self.samples)-offset)):
            t=i/RATE
            env=max(0,min(1,(length-t)/.045))
            self.samples[offset+i] += env*sample(t,t/length)

    def scrape(self, start, length, amp, freq, attack=.024, tail=.3):
        # Differentiated pink noise for fabric, air and frost grit; a drifting resonator for the edge.
        n1=n2=phase=0
        def sample(t,u):
            nonlocal n1,n2,phase
            n1 += .38*(self.rng.uniform(-1,1)-n1)
            n2 += .045*(n1-n2)
            phase += TAU*(freq*(.62+1.55*u)+120*n2)/RATE
            env=min(1,t/attack)*(1-u)**tail
            return amp*env*(.76*(n1-n2)+.39*n2+.11*math.sin(phase)*(n2+.4))
        self.mix(start,length,sample)

    def metal(self, start, length, gain, freq, *, bell=False):
        modes = [(1,.82),(1.506,.34),(2.0,.41),(2.384,.23),(3.0,.17),(4.17,.09)] if bell else [
                 (1,.44),(1.41,.10),(2.13,.24),(2.78,.20),(4.68,.16),(6.21,.11)]
        def ring(t,u):
            decay = 3*notch
            return sum(vol*math.sin(TAU*freq*k*t+.06*math.sin(t*9+k))*
                       math.exp(-t*decay*(.7+k/2)) for k,vol in modes)
        notch=1.1 if bell else 3.2
        self.mix(start,length,lambda t,u: gain*min(1,t/.004)*ring(t,u))

    def thud(self, start, gain, freq=104):
        self.mix(start,.40,lambda t,u: gain*min(1,t/.004)*math.exp(-t*15)*
                 (math.sin(TAU*(freq*t-85*t*t))+.22*math.sin(TAU*2.3*freq*t)))
        self.scrape(start,.12,gain*.35,freq*5,.004,1.6)

    def chant(self, start, length, gain, notes, swell=False):
        # Differently voiced harmonic stacks, with changing vowel formants and offset phrasing.
        for voice,base in enumerate(notes):
            onset=voice*.049
            f1=490+voice*42
            ratios=[(h,math.exp(-((base*h-f1)/265)**2)/h**.52 +
                     .35*math.exp(-((base*h-1250)/330)**2)/h**.49) for h in range(1,13)]
            phase=[self.rng.uniform(0,TAU) for _ in ratios]
            vibrato=5.1+voice*.52
            def vowel(t,u):
                bend=.23*math.sin(TAU*vibrato*t)+.10*math.sin(t*2.4)
                phrase=(math.sin(math.pi*u*.57)**.9 if swell else min(1,t/.12)*(1-u)**1.15)
                opening=1+.24*math.sin(t*3.4+voice)
                tone=sum(amplitude*math.sin(TAU*base*h*t+phase[i]+bend*h)*
                         (opening if h>4 else 1) for i,(h,amplitude) in enumerate(ratios))
                return gain*phrase*tone/len(notes)
            self.mix(start+onset,max(.28,length-onset),vowel)
        self.scrape(start,length,gain*.37,326,.18,.43)

    def write(self, file):
        peak=max(map(abs,self.samples))
        scale=min(1.30,.92/max(peak,.001))
        data=array.array('h',(round(math.tanh(s*scale)*32767) for s in self.samples))
        with wave.open(str(ROOT/file),'wb') as output:
            output.setparams((1,2,RATE,0,'NONE','not compressed'))
            output.writeframes(data.tobytes())

def draw(c):
    c.scrape(0,.47,.30,560,.014,1.6)
    c.metal(.09,.57,.25,398)
    c.metal(.30,.60,.30,723)
    c.scrape(.67,.45,.24,773,.24,0.1)

def cut(c):
    c.scrape(0,.43,1.24,620,.035,.68)
    c.thud(.045,.57,97)
    c.metal(.05,.91,.36,527)
    c.scrape(.17,.37,.34,1140,.005,1.45)

def form(c):
    for i,(start,pitch) in enumerate([(0,842),(.29,1040),(.62,1329),(.97,1478),(1.29,1740)]):
        c.metal(start,.55,.28-(i%2)*.08,pitch)
        c.scrape(start,.23,.16,pitch,.09,1)
    c.scrape(.21,1.32,.15,1200,.87,.43)

def launch(c):
    for i in range(3):
        t=i*.072
        c.scrape(t,.24,.59-i*.12,1180+i*180,.014,1.1)
        c.metal(t+.018,.49,.18,1025+i*212)
        c.thud(t+.17,.23-i*.037,132-i*10)

def prayer(c):
    c.scrape(0,.52,.45,340,.19,1.1)
    c.chant(.24,1.96,.70,[129.8,196,258.8,260.7],True)
    c.metal(1.07,1.08,.11,324,bell=True)

def toll(c):
    c.thud(0,.47,72)
    c.metal(.015,2.95,.59,160,bell=True)
    c.metal(.86,2.16,.25,238,bell=True)
    c.chant(.08,3.02,.55,[130.8,162.9,197.4,259,296])
    c.metal(1.79,1.30,.21,320,bell=True)

def steps(c):
    c.scrape(.03,.98,.23,403,.16,.76)
    for i,t in enumerate((.19,.49,.75,1.04,1.32)):
        c.thud(t,.25+i*.041,92-i*4)
        c.metal(t+.054,.26,.11,385+i*117)
    c.chant(.66,1,.28,[98,145.2,195],True)

def march(c):
    c.thud(0,.54,81)
    for i,t in enumerate((.012,.094,.19,.29,.43,.52)):
        c.metal(t,1.16,.30-i*.019,279+i*93)
        c.scrape(t,.32,.35-i*.028,415+i*62,.01,1.32)
    c.chant(.13,1.71,.26,[97.9,116.7,146.5])

def hush(c):
    c.scrape(0,.74,.48,203,.12,1.47)
    c.chant(.51,1.89,.69,[86.7,130.7,173.9,207.2],True)
    c.scrape(1.40,.94,.39,527,.67,0.9)

def blast(c):
    c.thud(.018,.69,60)
    c.scrape(0,1.30,1.24,205,.064,.58)
    for i in range(6):
        t=.14+i*.16+c.rng.uniform(0,.05)
        c.metal(t,1.4,.24-i*.021,653+i*108)
    c.scrape(.82,4.19,.52,113,.20,.68)
    c.scrape(1.98,2.17,.35,363,.6,.86)
    c.chant(.19,3.55,.37,[65.4,97.4,131.5,154,196])

def mist_draw(c):
    c.scrape(0,.46,.53,285,.045,1.2)
    c.chant(.16,1.49,.54,[85.4,112.9,147,205.2],True)
    c.scrape(.41,1.21,.54,411,.75,.15)
    c.metal(.89,.76,.14,316)
    c.scrape(1.24,.40,.30,711,.29,.12)

def mist_wave(c):
    c.scrape(0,.86,1.42,218,.066,.58)
    c.thud(.023,.47,76)
    c.scrape(.14,1.25,.68,116,.37,.76)
    c.chant(.07,1.20,.27,[78.5,102.7,130.4,157])
    c.scrape(.54,.70,.36,511,.22,.82)

def boot(c, index):
    c.thud(.005,.77,120+index*13)
    c.scrape(.012,.23,.63,430+index*44,.006,1.49)
    for t in (.039,.074,.118):
        c.metal(t,.17,.05,950+c.rng.randrange(340))
    c.scrape(.10,.28,.39,219,.055,1.5)
    c.metal(.066,.22,.13,330+index*24)

def break_voice(c):
    c.scrape(0,.43,.78,1337,.004,1.15)
    c.metal(.025,.82,.41,578)
    c.chant(.031,.61,.46,[133,158,209])
    c.thud(.11,.42,116)

def rising(c):
    c.chant(0,1.55,.63,[107.8,147,220],True)
    c.metal(.52,1.14,.29,247,bell=True)
    c.scrape(.76,.89,.34,507,.1,.62)

def end(c):
    c.scrape(0,.75,.24,361,.042,1.33)
    c.chant(.03,1.75,.76,[115,127,173,198])
    c.metal(.56,2.95,.38,174,bell=True)
    c.thud(2.09,.57,98)
    c.scrape(2.12,.53,.56,804,.008,1.45)
    c.metal(2.20,1.31,.33,384)

if __name__ == '__main__':
    manifest_path=ROOT/'manifest.json'
    manifest=json.loads(manifest_path.read_text())
    layout=[
        ('scythe_draw',1.15,draw,.86,.22),('scythe_cut',1.05,cut,.97,.18),
        ('lances_form',1.55,form,.94,.23),('lances_launch',.96,launch,.99,.23),
        ('requiem_breath',2.20,prayer,.99,.27),('requiem_bell',3.25,toll,1,.31),
        ('procession_steps',1.70,steps,.88,.23),('procession_march',1.94,march,.99,.29),
        ('whiteout_hush',2.40,hush,.95,.24),('whiteout_burst',5.25,blast,1,.27),
        ('interrupt',.96,break_voice,.92,.19),('oath',1.83,rising,.86,.29),
        ('fall',3.60,end,.96,.32),
        ('mist_draw',1.65,mist_draw,.96,.25),('mist_wave',1.42,mist_wave,1,.24),
    ]
    for i,(name,duration,design,gain,wet) in enumerate(layout):
        cue=Cue(duration,620+i)
        design(cue)
        file=f'episode6/ithera-{name}.wav'
        cue.write(file)
        manifest['sfx'][f'wa_{name}']={'files':[file],'gain':gain,'wet':wet,'pitch':0}
    files=[]
    for i in range(3):
        cue=Cue(.41,651+i)
        boot(cue,i)
        file=f'episode6/ithera-boot-{i+1}.wav'
        cue.write(file)
        files.append(file)
    manifest['sfx']['wa_step']={'files':files,'gain':.79,'wet':.18,'pitch':.04}
    manifest_path.write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
