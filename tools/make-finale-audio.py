"""Render English cue takes and score the final four episodes with Blender Audaspace."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import wave

import aud
import numpy as np

ROOT = Path(__file__).resolve().parents[1] / 'public/audio'
OUT = ROOT / 'finale'
OUT.mkdir(exist_ok=True)
RATE = 24000
RNG = np.random.default_rng(7012)
manifest = json.loads((ROOT / 'manifest.json').read_text())
VOICES = {
    'clockmaster': ('Daniel', 155, .87, {
        'rewind': 'I remember every step you took.',
        'midnight': 'Midnight. Let time stand still!',
    }),
    'camilla': ('Flo (English (UK))', 148, .86, {
        'blood_thread': 'You cannot outrun a debt of blood.',
        'blood_moon': 'Blood moon! Drown this city!',
    }),
    'uriel': ('Eddy (English (UK))', 152, .81, {
        'star_well': 'Even the stars must kneel.',
        'skyfall': 'Look up! Watch the heavens fall!',
    }),
    'ashenking': ('Daniel', 137, .73, {
        'royal_decree': 'Before your king, you will kneel!',
        'seventh_toll': 'The seventh toll. The living shall obey!',
    }),
}
# Material, individual overtones, strikes or pulses, and length.
ATTACKS = {
    9: {
        'rolling_gear': ('iron', (89, 153, 721), (.00, .09, .19, .32, .48), .98),
        'pendulum': ('iron', (67, 214, 505), (.00, .12), 1.16),
        'clamp': ('iron', (116, 303, 588), (.01, .07, .25), .83),
        'rewind': ('glass', (508, 723, 984), (.00, .086, .205), .78),
        'midnight': ('bell', (59, 181, 424), (.00, .16, .31), 1.31),
    },
    10: {
        'red_duet': ('blade', (134, 361, 809), (.00, .112), .67),
        'blood_thread': ('pulse', (43, 88, 208), (.00, .21), 1.05),
        'blood_orbs': ('pulse', (60, 128, 389), (.00, .14, .32), .99),
        'blood_guard': ('glass', (253, 522, 649), (.00, .13), .81),
        'blood_moon': ('tide', (28, 63, 172), (.00, .12, .43), 1.48),
    },
    11: {
        'feathers': ('blade', (292, 572, 1307), (.00, .045, .11, .18), .83),
        'star_well': ('tide', (28, 51, 118), (.00, .15), 1.07),
        'rift_scar': ('iron', (58, 111, 368), (.00, .12, .26), 1.12),
        'rift_anchors': ('glass', (315, 531, 1105), (.00, .14, .25), .75),
        'skyfall': ('tide', (35, 73, 148), (.00, .18, .31), 1.56),
    },
    12: {
        'royal_step': ('blade', (62, 192, 422), (.00, .10), .91),
        'royal_echoes': ('pulse', (95, 147, 295), (.00, .10, .22), .91),
        'royal_guard': ('iron', (49, 131, 369), (.00, .16, .33), 1.16),
        'royal_decree': ('bell', (47, 139, 287), (.00, .20), 1.39),
        'seventh_toll': ('bell', (32, 97, 293), (.00, .14, .33, .52), 1.67),
    },
}

def band(signal, lo, hi):
    f = np.fft.rfftfreq(len(signal), 1 / RATE)
    return np.fft.irfft(np.fft.rfft(signal) * (f / (f + lo))**2 / (1 + (f / hi)**4), len(signal))

def write(name, signal, peak, key=None, ambient=False):
    signal = np.tanh(signal)
    signal *= peak / max(.001, np.max(np.abs(signal)))
    assert np.isfinite(signal).all()
    signal[:120] *= np.linspace(0, 1, 120)
    signal[-240:] *= np.linspace(1, 0, 240)
    with wave.open(str(OUT / (name + '.wav')), 'wb') as stream:
        stream.setparams((1, 2, RATE, 0, 'NONE', 'not compressed'))
        stream.writeframes((signal * 32767).astype('<i2').tobytes())
    if key:
        path = 'finale/' + name + '.wav'
        if ambient:
            manifest['amb'][key] = {'file': path, 'gain': .43}
        else:
            manifest['sfx'][key] = {'files': [path], 'gain': .84, 'wet': .08, 'pitch': 0}

def times(seconds):
    return np.arange(round(seconds * RATE)) / RATE

def mix_at(target, src, delay, amount=1):
    i = round(delay * RATE)
    count = min(len(src), len(target) - i)
    if count > 0:
        target[i:i + count] += src[:count] * amount

def room(dry, length, wet):
    t = times(length)
    impulse = band(RNG.normal(size=len(t)), 145, 2400)
    impulse *= np.minimum(1, t * 11) * np.exp(-t * 2.3)
    impulse *= wet / max(.001, np.linalg.norm(impulse))
    size = 1 << (len(t) + len(dry) - 1).bit_length()
    sound = np.fft.irfft(np.fft.rfft(dry, size) * np.fft.rfft(impulse, size), size)[:len(t)]
    for delay, amount in ((.108, .23), (.203, .15), (.34, .105), (.51, .076)):
        mix_at(sound, band(dry, 110, 2800), delay, amount)
    mix_at(sound, dry, .012)
    return sound

with tempfile.TemporaryDirectory() as tmp:
    for boss, (voice, speed, pitch, lines) in ({} if "--foley-only" in sys.argv else VOICES).items():
        for attack, text in lines.items():
            file = Path(tmp) / 'voice.aiff'
            subprocess.run(['/usr/bin/say', '-v', voice, '-r', str(speed), '-o', str(file), text], check=True)
            sample = aud.Sound(str(file))
            signal = sample.data().reshape(-1)
            assert len(signal) > 9000, f'Voice unavailable: {voice}'
            indices = np.arange(round(len(signal) * RATE / sample.specs[0] / pitch)) * sample.specs[0] / RATE * pitch
            dry = np.interp(indices, np.arange(len(signal)), signal, right=0)
            dry = band(dry, 78, 6200)
            if boss == 'ashenking':
                layer = np.interp(np.arange(len(dry)) * .90, np.arange(len(dry)), dry, right=0)
                mix_at(dry, band(layer, 99, 1300), .020, .24)
            dry = np.tanh(2.8 * dry)
            key = f'bv_{boss}_{attack}'
            write(key, room(dry, len(dry) / RATE + 1.45, .25 if boss != 'ashenking' else .37), .78, key)
            file.unlink()

if "--boss-rework" not in sys.argv:
    for episode, name, pitch in ((9, 'gear', 237), (10, 'blood', 108), (11, 'rift', 166), (12, 'crown', 76)):
        for kind in ('step', 'notice', 'release', 'break'):
            t = times({'step': .44, 'notice': 1.3, 'release': 1.52, 'break': 1.12}[kind])
            noise = band(RNG.normal(size=len(t)), 100, 4400)
            bend = {'step': -180, 'notice': 180, 'release': -95, 'break': -240}[kind]
            phase = 2 * np.pi * (pitch * t + bend * t ** 2)
            tone = np.sin(phase) + .36 * np.sin(phase * 2.83) + .2 * np.sin(phase * 4.14)
            envelope = np.minimum(1, t * (8 if kind == 'notice' else 155)) * np.exp(-t * (3 if kind == 'notice' else 8))
            signal = .30 * tone * envelope + .48 * noise * envelope
            if kind == 'release':
                signal += .51 * np.sin(t * 2 * np.pi * 58) * np.minimum(1, t * 80) * np.exp(-t * 4.5)
            key = f'fa_{name}' if kind == 'step' else f'fa_{episode}_{kind}'
            write(key, room(signal, len(signal) / RATE, .17), .68, key)
        for boss in (False, True):
            length = 12 if boss else 14
            t = times(length)
            wind = band(RNG.normal(size=len(t)), 108, 480 + 65 * episode)
            root = (49, 55, 43.4, 36.75)[episode - 9]
            drone = .18 * np.sin(2 * np.pi * root * t) + .062 * np.sin(2 * np.pi * root * 1.5 * t + .64 * np.sin(t * .8))
            signal = drone * (.71 + .24 * np.sin(t * 1.1)) + .18 * wind
            period = (1.5 if boss else 3.5)
            for i, onset in enumerate(np.arange(0, length, period)):
                beat = times(1.36)
                bell = np.sin(2 * np.pi * root * (2.01 + .25 * (i % 3)) * beat)
                bell += .32 * np.sin(2 * np.pi * root * 4.39 * beat)
                tone = bell * np.minimum(1, beat * 40) * np.exp(-beat * 3.0)
                mix_at(signal, tone, onset, .32 if boss else .16)
            key = f'amb_finale_{episode}' + ('_boss' if boss else '')
            write(key, signal, .73, key, ambient=True)

    # The last bell and its two verdicts are distinguishable even with dialogue muted.
    for name, pitches, decay, hit in (
        ('sealed', (81, 121.5, 162, 216), 1.95, .06),
        ('released', (61, 91.5, 137.25, 205.87), 1.6, .19),
    ):
        t = times(2.42 if name in ('sealed', 'released') else 1.65)
        signal = hit * band(RNG.normal(size=len(t)), 65, 2240) * np.minimum(1,t*95) * np.exp(-t*10)
        for i, frequency in enumerate(pitches):
            note = np.sin(2*np.pi*(frequency*t + (1.5+i*.3)*np.sin(t*7))) * np.exp(-t * (decay+i*.15))
            mix_at(signal, note*np.minimum(1,t*60), i*(.05 if hit>.35 else .16), .48/(1+i*.7))
        key = 'fa_12_'+name
        write(key, room(signal,len(signal)/RATE,.23), .68, key)

def attack_foley(material, notes, strikes, length):
    signal = np.zeros(round(length * RATE))
    (attack, decay, noise_width, drift) = {
        'iron': (235, 11.4, 3300, -45), 'glass': (170, 7.6, 4700, 53),
        'blade': (62, 12.6, 7300, 175), 'pulse': (84, 6.4, 870, -21),
        'tide': (13, 2.9, 2000, -31), 'bell': (165, 3.9, 2100, -3),
    }[material]
    for i, start in enumerate(strikes):
        t = times(length - start)
        noise = band(RNG.normal(size=len(t)), 95 if material == 'tide' else 170, noise_width)
        env = np.minimum(1, attack*t)*np.exp(-t*decay)
        tone = sum(np.sin(2*np.pi*(note*t + drift*t*t + .14*i))*np.exp(-t*j*2.3)/(1+j*.82)
                   for j, note in enumerate(notes))
        mix_at(signal, (.33*tone + .46*noise)*env, start, 1/(1+.48*i))
    return room(signal, length, .40 if material in ('bell', 'tide') else .20)

for episode, attacks in ATTACKS.items():
    for attack, signature in attacks.items():
        key = f'fa_{episode}_{attack}'
        write(key, attack_foley(*signature), .69, key)

# These cue names belonged to the earlier shared moves.
old_keys = ['fa_12_'+move for move in ('rush', 'bars', 'burst', 'seal', 'eclipse')]
for boss in VOICES:
    old_keys.extend(f'bv_{boss}_{move}' for move in ('rush', 'bars', 'burst', 'seal', 'eclipse'))
for key in old_keys:
    manifest['sfx'].pop(key, None)
    (OUT / (key+'.wav')).unlink(missing_ok=True)

(ROOT / 'manifest.json').write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + '\n')
