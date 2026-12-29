"""Power metal, for the biggest boss fights: two distorted guitars, bass, a drummer with two bass drums, solos, and choir, organ and
strings on top. Written a section at a time (metal.txt gives each track its sections); the same line always gives the same music."""
import json, os, re, subprocess, sys, time, zlib
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from scipy.signal import fftconvolve
from scipy.ndimage import uniform_filter1d
import amp as A
from player import SR, Banks, add, loudness, master, note, room
from theory import Key, near_tone, tune, voice

HERE = os.path.dirname(os.path.abspath(__file__))
SET, TARGET = 'metal', -15.
USE = 'the most exciting boss fights and last stands: power metal with electric guitars'

PLANS = {  # chords, a bar each
    'chorus': ['1 6 3 7 1 6 7 7', '6 7 1 1 6 7 3 5M', '1 6 3 7 4 1 6 5M', '6 3 7 1 6 3 4 5M', '1 7 6 7 1 7 6 5M', '6 7 1 3 6 7 5M 5M', '1 3 7 4 6 3 7 5M', '4 7 3 6 4 5M 1 1'],
    'verse': ['1 1 6 7 1 1 6 7', '1 1 1 1 6 6 7 7', '1 1 3 3 4 4 5M 5M', '1 1 7 7 6 6 5M 5M', '1 6 1 7 1 6 4 5M', '1 1 4 4 6 6 7 7'],
    'pre': ['4 4 5M 5M', '6 6 7 7', '4 6 7 5M', '6 7 5M 5M', '4 5M 6 7'],
    'solo': ['1 4 7 3 6 4 5M 1', '1 6 3 7 4 1 5M 5M', '1 1 6 6 4 4 5M 5M', '1 7 6 5M 1 7 6 5M', '4 7 3 6 4 5M 1 1', '1 5M 6 3 4 1 4 5M'],
    'theme': ['1 1 6 7 1 1 6 5M', '1 6 7 1 1 6 7 5M', '1 7 6 7 1 7 5M 1', '1 3 7 1 6 3 7 5M'],
    'break': ['1 1 2b 1 1 1 6 5M', '1 1 6 6 4 4 5M 5M', '1 1 1 7 6 6 5M 5M'],
}
DARK = {  # for the villain: the flat second and the sixth, and no way home
    'chorus': ['1 1 2b 2b 1 1 6 2b', '1 2b 1 6 1 2b 6 5M', '1 6 2b 1 1 6 2b 2b', '1 1 6 6 2b 2b 1 1'],
    'verse': ['1 1 1 1 2b 2b 1 1', '1 1 1 2b 1 1 1 6', '1 1 6 6 1 1 2b 2b'],
    'pre': ['2b 2b 6 2b', '6 6 2b 2b', '4 4 2b 2b'],
    'solo': ['1 1 2b 2b 1 1 6 6', '1 2b 1 2b 6 6 2b 2b', '1 1 6 6 4 4 2b 2b'],
    'theme': ['1 1 2b 1 1 1 6 2b', '1 2b 1 6 1 2b 1 1'],
    'break': ['1 1 1 1 2b 2b 2b 2b', '1 1 2b 2b 6 6 2b 2b'],
}
DARK_RIFF = [('m.m.A-----m.B---', 'm.m.A---C---B---'), ('A---m.m.B-C-----', 'A---m.m.C-B-A---'), ('m..mA-..m..mB-C-', 'm..mA-..C---B---'), ('A-----B-----C---', 'A-----B-m.m.mmmm')]
DARK_TOPS = [(1, 6, 3), (3, 1, 6), (6, 5, 1), (8, 7, 1), (1, 3, 6), (12, 11, 6)]  # half steps above the home note: flat second, tritone
DARK_CHUG = ['X-----m.m.m.m...', 'X---m.m.X-----m.', 'X-m.m.X-m.m.m.m.', 'X-------m.m.X---']
DARK_OPEN = ['X-----------X---', 'X-------------X-', 'X-----X---------', 'X-------X-------']
DARK_BEAT = {'drive': 'rock', 'gallop': 'stomp', 'double': 'halfdouble', 'skank': 'rock'}
MAJ = {'chorus': ['1 5 6 4 1 5 4 5', '6 4 1 5 6 4 5 5', '4 5 3 6 4 5 1 1', '1 5 6 3 4 1 4 5'], 'theme': ['1 1 4 5 1 1 4 5', '1 5 6 4 1 5 4 5']}

RIFF = {  # m a muted chug on the low string, A B C power chords, - ringing on, . silence
    4: [('m.mmm.mmm.mmA-B-', 'm.mmm.mmA---B-C-'), ('mmmmA-mmmmB-mmC-', 'mmmmA-mmB---C---'), ('A-mmmmB-mmmmC-mm', 'A-mmmmB-mmC-B-A-'), ('m.m.A-m.m.B-m.C-', 'm.m.A-m.B---C---'),
        ('mmmmmmmmmmmmA-B-', 'mmmmmmmmA-B-C---'), ('A-.mA-.mA-mmB-C-', 'A-.mA-.mB---C-mm'), ('A---m.mmB---m.mm', 'C---m.mmB-A-B-C-'), ('mmA-mmB-mmA-mmC-', 'mmA-mmB-C-B-A---')],
    6: [('m.mmmmm.mmmm', 'm.mmmmA-B-C-'), ('A-mmmmB-mmmm', 'A-mmmmB-C-B-'), ('mmmmA-mmmmB-', 'mmmmA-B---C-'), ('A---mmB---mm', 'C---mmB-A-B-')],
}
TOPS = [(7, 6, 5), (5, 6, 7), (2, 1, 7), (5, 4, 2), (7, 8, 9), (3, 4, 5), (2, 6, 5), (1, 5, 6)]  # scale steps for A B C above the pedal
CHUG = {4: ['X-mmm.mmm.mmm.mm', 'X-m.m.m.m.m.m.m.', 'X-mmmmmmmmmmmmmm', 'X--mX--mX-mmX-mm', 'X-mmX-mmX-mmX-mm'], 6: ['X-mmmmm.mmmm', 'X-m.m.X-m.m.', 'X-mmmmX-mmmm']}
OPEN = {4: ['X-------X---X---', 'X-----X-----X---', 'X-X-X-X-X-X-X-X-', 'X---X---X---X-X-'], 6: ['X-----X-----', 'X---X-X---X-', 'X-X-X-X-X-X-']}

BEATS = {  # sixteen (or twelve) steps: bass drums, snare, cymbal hand
    4: {'double': ('kkkkkkkkkkkkkkkk', '....S.......S...', 'x...x...x...x...'), 'drive': ('k.k.k.k.k.k.k.k.', '....S.......S...', 'x.x.x.x.x.x.x.x.'), 'gallop': ('k.kkk.kkk.kkk.kk', '....S.......S...', 'x...x...x...x...'),
        'skank': ('k.k.k.k.k.k.k.k.', '..S...S...S...S.', 'x...x...x...x...'), 'rock': ('k.....k.k.k.....', '....S.......S...', 'x.x.x.x.x.x.x.x.'), 'half': ('k..k......k.k...', '........S.......', 'x...x...x...x...'),
        'halfdouble': ('kkkkkkkkkkkkkkkk', '........S.......', 'x...x...x...x...'), 'stomp': ('k.....k.k.....k.', '....S.......S...', 'x...x...x...x...')},
    6: {'double': ('kkkkkkkkkkkk', '......S.....', 'x...x.x...x.'), 'drive': ('k.k.k.k.k.k.', '......S.....', 'x.x.x.x.x.x.'), 'gallop': ('k.kkkkk.kkkk', '......S.....', 'x.....x.....'),
        'skank': ('k.k.k.k.k.k.', '..S...S...S.', 'x.....x.....'), 'rock': ('k....kk.....', '......S.....', 'x.x.x.x.x.x.'), 'half': ('k.........k.', '......S.....', 'x.....x.....'), 'halfdouble': ('kkkkkkkkkkkk', '......S.....', 'x.....x.....')},
}
LEVEL = {'rhyL': -4.5, 'rhyR': -4.5, 'bass': -7, 'drums': -.5, 'lead': 0, 'lead2': -2.5, 'clean': -10, 'choir': -7, 'keys': -8.5, 'str': -9.5, 'brass': -7.5, 'folk': -1.5, 'bell': -10, 'cello': -6, 'hits': -7}
FOLK = ('fiddle', 'whistle', 'pipes', 'violins', 'trumpet', 'cello')


class Strings:
    """One recorded guitar or bass, played a note at a time."""
    def __init__(s, folder, name):
        j = json.load(open(f'{folder}/{name}.json'))
        s.data = np.load(f'{folder}/{name}.npy', mmap_mode='r')
        s.by = {}
        for q in j['notes']:
            s.by.setdefault(round(q[0]), []).append(q)
        s.keys = np.array(sorted(s.by))
        s.last = {}

    def take(s, rng, midi):
        k = s.keys[np.argmin(np.abs(s.keys - midi) + (s.keys > midi + .5) * .3)]
        g = s.by[k]
        i = int(rng.integers(len(g)))
        if len(g) > 1 and s.last.get(k) == i:
            i = (i + 1) % len(g)
        s.last[k] = i
        return g[i]

    def play(s, rng, midi, dur, v=1., mute=False, slide=0., vib=0., hammer=False, slack=0.):
        q = s.take(rng, midi)
        n = int((min(dur, .15) if mute else dur + .02) * SR)
        t = np.arange(n) / SR
        p = np.full(n, midi - q[0] + rng.normal(0, .03))
        if slide:  # up or down into the note
            p += slide * np.clip(1 - t / (.05 if abs(slide) > 3 else .11), 0, 1) ** 1.4
        if vib:
            p += vib * np.clip((t - .16) / .3, 0, 1) * np.sin(2 * np.pi * (5.6 + rng.normal(0, .2)) * t)
        if slack:  # a hard-picked low string starts a little sharp
            p += slack * np.exp(-t / .03)
        pos = np.cumsum(2 ** (p / 12)) + (.022 * SR if hammer else 0)
        pos = pos[pos < q[2] - 2]
        n = len(pos)
        x = np.asarray(s.data[q[1]: q[1] + min(q[2], int(pos[-1]) + 3)], 'f4') / 32767
        i = pos.astype('i8')
        y = x[i] + (x[i + 1] - x[i]) * (pos - i).astype('f4')
        t = t[:n].astype('f4')
        if mute:  # the hand on the strings: the pick, then a dull thud that dies at once
            dull = A.cut(y, 620, 'low', 2)
            y = y * np.exp(-t / .014) * 1.5 + dull * np.exp(-t / .032) * 1.4
        a = min(n, 260 if hammer else 24)
        y[:a] *= np.linspace(0, 1, a, dtype='f4')
        r = min(n, int((.012 if mute else .02) * SR))
        y[-r:] *= np.linspace(1, 0, r, dtype='f4')
        return y * v


def parse(path=os.path.join(HERE, 'metal.txt')):
    out = []
    for line in open(path, encoding='utf8'):
        if line.strip() and line[0] != '#':
            title, how, form, colours, tags = [q.strip() for q in line.split('|')]
            bpm, tonic, mode, *opts = how.split()
            out.append({'title': title, 'slug': re.sub(r'[^a-z0-9]+', '-', title.lower().replace("'", '')).strip('-'), 'bpm': int(bpm), 'key': (tonic, mode), 'opts': opts,
                        'metre': 6 if 'jig' in opts else 4, 'form': form.split(), 'colours': colours.split(), 'tags': tags.split(', ')})
    return out


class Song:
    def __init__(s, t):
        s.t, s.rng, s.m = t, np.random.default_rng(zlib.crc32(t['title'].encode())), t['metre']
        s.beat = 60 / t['bpm'] / (3 if s.m == 6 else 1)
        s.key = Key(*t['key'])
        s.steps = 16 if s.m == 4 else 12
        s.st = s.m / s.steps
        s.dark = 'dark' in t['opts']
        s.major = t['key'][1] in ('maj', 'mix', 'lyd')
        s.low = 35 + (s.key.tonic - 35) % 12
        s.low = s.low if s.low <= 40 else 40  # C, D and the like are played with the strings tuned down
        if s.dark:
            s.low = 33 + (s.key.tonic - 33) % 12
        s.shift = 0
        s.gtr, s.leads, s.bass, s.drum, s.orch, s.clean = [], {'lead': [], 'lead2': []}, [], [], {}, []
        s.write()

    # ---------------------------------------------------------------- pitches
    def plan(s, kind):
        rows = (DARK if s.dark else MAJ if s.major and kind in MAJ else PLANS)[kind]
        row = rows[s.rng.integers(len(rows))]
        return [[s.key.chord(c) for c in bar.split('/')] for bar in row.split()]

    def root(s, ch, above=None):
        """The chord's root on the low strings."""
        lo = s.low if above is None else above
        return lo + (ch['root'] + s.shift - lo) % 12

    def pitch(s, step, ch, base):
        return s.key.midi(step, ch['scale'], base) + s.shift

    # ---------------------------------------------------------------- the band
    def chord(s, t, d, root, v=1., mute=False):
        """A power chord (or one muted string): root, fifth, octave."""
        s.gtr.append((t, d, [root] if mute else [root, root + 7, root + 12] if root < 47 else [root, root + 7], v, mute))

    def pattern(s, pat, at, root, tops, v=1.):
        i = 0
        while i < len(pat):
            c = pat[i]
            j = i + 1
            while c not in '.m' and j < len(pat) and pat[j] == '-':
                j += 1
            d = (j - i) * s.st
            if c == 'm':
                s.chord(at + i * s.st, s.st, root, v * (.92 if i % 4 else 1), True)
            elif c != '.':
                s.chord(at + i * s.st, d * .96, root if c == 'X' else tops['ABC'.index(c)], v)
            i = j

    def tops(s, r, tonic):
        return [tonic + (q if s.dark else 12 * (q // 7) + s.key.steps[q % 7]) for q in r['tops']]

    def riff(s, at, bars, r):
        """A riff on the home note; every fourth bar answers."""
        tonic = s.root(s.key.chord('1'))
        tops = s.tops(r, tonic)
        for b in range(bars):
            s.pattern(r['pat'][1 if b % 4 == 3 or (b % 2 and r['pair']) else 0], at + b * s.m, tonic, tops)
        s.bassline(at, [[s.key.chord('1')]] * bars, 'follow', r)

    def rhythm(s, at, chords, pats, v=1.):
        for b, bar in enumerate(chords):
            s.pattern(pats[b % len(pats)], at + b * s.m, s.root(bar[0]), None, v)

    def bassline(s, at, chords, how, r=None):
        for b, bar in enumerate(chords):
            root = s.root(bar[0]) - 12
            if how == 'follow':
                tops = s.tops(r, root)
                pat = r['pat'][1 if b % 4 == 3 or (b % 2 and r['pair']) else 0]
                i = 0
                while i < len(pat):
                    j = i + 1
                    while pat[i] not in '.m' and j < len(pat) and pat[j] == '-':
                        j += 1
                    if pat[i] != '.':
                        s.bass.append((at + b * s.m + i * s.st, (j - i) * s.st * .9, root if pat[i] == 'm' else tops['ABC'.index(pat[i])], .95))
                    i = j
            elif how == 'long':
                s.bass.append((at + b * s.m, s.m * .97, root, .9))
            else:
                k = s.steps // (2 if how == 'eighths' else 1)
                d = s.m / k
                for q in range(k):
                    n = root
                    if b + 1 < len(chords) and q >= k - (2 if how == 'eighths' else 4) and s.rng.random() < .5:  # walk into the next chord
                        n = root + 7 if q % 2 == 0 else root + 12
                    s.bass.append((at + b * s.m + q * d, d * .92, n, 1. if q % 4 == 0 else .86))

    def hit(s, name, t, v):
        s.drum.append((t, name, float(np.clip(v * s.rng.uniform(.93, 1.05), .1, 1))))

    def drums(s, at, bars, beat, cymbal='ride', fill=True, crash=True):
        beat = DARK_BEAT.get(beat, beat) if s.dark else beat
        k, sn, cy = BEATS[s.m][beat]
        for b in range(bars):
            last = fill and b == bars - 1
            small = b % 4 == 3 and not last
            stop = s.steps // 2 if last else s.steps
            for i in range(s.steps):
                t = at + b * s.m + i * s.st
                if k[i] == 'k' and (i < stop or beat in ('double', 'halfdouble')):
                    s.hit('kickR' if i % 2 == 0 else 'kickL', t, .95 if i % 4 == 0 else .84)
                if i >= stop:
                    continue
                if sn[i] == 'S':
                    s.hit('snare', t, 1.)
                elif small and i >= s.steps - 3 and beat not in ('half', 'halfdouble'):
                    s.hit('snare', t, .7 + .1 * (i % 3))
                if cy[i] == 'x' and not (i == 0 and crash and b % 4 == 0):
                    s.hit(cymbal if cymbal != 'crash' else ('crashL', 'crashR')[(i // 4) % 2], t, .85 if i % 4 == 0 else .62)
            if crash and b % 4 == 0:
                s.hit('crashL' if b % 8 == 0 else 'crashR', at + b * s.m, 1.)
                if b == 0:
                    s.hit('crashR', at, .9)
            if last:
                s.fill(at + b * s.m + stop * s.st, s.steps - stop)

    def fill(s, t, n):
        kind = s.rng.integers(4)
        for i in range(n):
            if kind == 0:
                h = ('snare', 'tom1', 'tom2', 'tom4')[min(3, i * 4 // n)]
            elif kind == 1:
                h = 'snare' if i % 4 < 2 else ('tom1', 'tom3')[i * 2 // n]
            elif kind == 2:
                h = 'snare' if i < n / 2 else 'tom4' if i % 2 else 'tom3'
            else:
                h = ('tom1', 'tom2', 'tom3', 'tom4')[i % 4] if i < n - 2 else 'snare'
            s.hit(h, t + i * s.st, .8 + .2 * i / n)

    # ---------------------------------------------------------------- tunes
    def lead(s, stem, notes, at, chords, oct_, harmony=0, wild=.5):
        """notes: [beat, length, step]. Slides, bends and shaking long notes, as a guitarist would."""
        prev, end = None, -9
        for q, (t, d, step) in enumerate(notes):
            ch = chords[min(len(chords) - 1, int(t // s.m))]
            ch = ch[int(len(ch) > 1 and t % s.m >= s.m / 2)]
            p = s.pitch(step + harmony, ch, oct_)
            while p > 90:
                p -= 12
            sec = d * s.beat
            joined = abs(t - end) < .02 and prev is not None and prev != p
            kw = {}
            if joined and sec < .2 and s.rng.random() < .55:
                kw['hammer'] = True
            elif sec > .42 and s.rng.random() < wild:
                kw['slide'] = -float(p - s.pitch(step + harmony - 1, ch, oct_))  # bend up a scale step
            elif joined and sec > .3 and s.rng.random() < .3:
                kw['slide'] = float(np.clip(prev - p, -5, 5))
            if sec > .3:
                kw['vib'] = (.34 if sec > .6 else .2) * (1.7 if s.dark else 1)
            s.leads[stem].append((at + t, d * (.98 if sec < 1 else 1.), p, .95, kw))
            prev, end = p, t + d

    def sing(s, stem, names, notes, at, chords, base, v=.85):
        """The same tune by another instrument or a choir."""
        for t, d, step in notes:
            ch = chords[min(len(chords) - 1, int(t // s.m))]
            ch = ch[int(len(ch) > 1 and t % s.m >= s.m / 2)]
            for name, lift in names:
                s.orch.setdefault(stem, []).append((at + t, d * .97, name, s.pitch(step, ch, base) + lift, v))

    def pad(s, stem, kind, at, chords, v=.7, stabs=None):
        prev = {}
        for b, bar in enumerate(chords):
            for h, ch in enumerate(bar):
                d = s.m / len(bar)
                pcs = [(p + s.shift) % 12 for p in ch['pcs']]
                r = (ch['root'] + s.shift) % 12
                for name, centre, n in {'choir': (('men', 55, 3), ('women', 71, 3)), 'men': (('men', 53, 3),), 'organ': (('organ_full', 60, 3), ('organ_full', 38, 0)), 'strings': (('violins', 74, 2), ('violas', 60, 2), ('celli', 45, 0)),
                                        'trem': (('violins_tr', 74, 2), ('violas_tr', 60, 2)), 'horns': (('horns', 57, 3), ('trombones', 46, 0)), 'brass': (('trumpets', 67, 2), ('horns', 57, 2), ('trombones', 46, 0))}[kind]:
                    ps = [centre - 6 + (r - centre + 6) % 12] if not n else voice(pcs, centre, prev.get((name, centre)), n)
                    if n:
                        prev[(name, centre)] = ps
                    for p in ps:
                        for i, c in enumerate(stabs or 'X'):
                            if c == 'X':
                                w = s.m / len(stabs or 'X')
                                s.orch.setdefault(stem, []).append((at + b * s.m + h * d + i * w, (d if not stabs else w * 1.3) * .99, name, p, v))

    def arps(s, stem, name, at, chords, base, how, v=.6):
        """Broken chords in sixteenths: harpsichord, piano, strings, a clean guitar."""
        shape = {'up': (0, 1, 2, 3, 4, 3, 2, 1), 'baroque': (0, 2, 1, 2, 3, 2, 1, 2), 'slow': (0, 2, 3, 4, 3, 2, 3, 2), 'pulse': (2, 2, 3, 2, 2, 3, 2, 3)}[how]
        n = s.steps if how != 'slow' else s.steps // 2
        for b, bar in enumerate(chords):
            pcs = sorted((p + s.shift) % 12 for p in bar[0]['pcs'])
            r = (bar[0]['root'] + s.shift) % 12
            low = base + (r - base) % 12
            pool = [p for p in range(low, low + 30) if p % 12 in pcs]
            for i in range(n):
                p = pool[shape[i % len(shape)]]
                e = (at + b * s.m + i * s.m / n, s.m / n * (.95 if how != 'slow' else 3), name, p, v * (1 if i % 4 == 0 else .82))
                if stem == 'clean':
                    s.clean.append((e[0], e[1], p, e[4]))
                else:
                    s.orch.setdefault(stem, []).append(e)

    def solo(s, chords, high=0):
        """Sixteen bars or so of showing off: [beat, length, step]. Two-bar ideas that hand over to each other, ending on a high note."""
        rng, out = s.rng, []
        n = len(chords)
        cur = 7 + high
        kinds = ['sing', 'run', 'arp', 'run', 'pedal', 'sing', 'tap', 'climb']
        if rng.random() < .5:
            kinds = ['run', 'sing', 'arp', 'pedal', 'sing', 'run', 'tap', 'climb']
        for k in range(0, n, 2):
            kind = kinds[(k // 2) % 8] if k + 2 < n else 'climb'
            for b in range(k, min(n, k + 2)):
                ch = chords[b][0]
                t0 = b * s.m
                x = s.st
                if kind == 'sing' or kind == 'climb' and b == n - 1:
                    cells = [(1.5, .5, 2), (3, .5, .5), (1, 1, 2), (.5, .5, 1, 2)][rng.integers(4)] if s.m == 4 else [(3, 3), (2, 1, 3), (5, 1)][rng.integers(3)]
                    if b == n - 1:
                        cells = (s.m,)
                    t = t0
                    for c in cells:
                        cur = near_tone(int(np.clip(cur + rng.integers(-2, 4), 6, 15 + high)) if c != s.m else 14 + high, ch, s.key, avoid=cur if c != s.m else None)
                        out.append([t, c, cur])
                        t += c
                elif kind in ('run', 'climb'):
                    seq = [(0, 1, 2, 3), (2, 1, 0, 1), (0, 1, 2, 0), (3, 2, 1, 0)][rng.integers(4)]
                    up = 1 if kind == 'climb' or cur < 9 + high else -1
                    if kind == 'climb':
                        seq = (0, 1, 2, 3)
                        cur = min(cur, 6 + high) if b == n - 2 else cur
                    a = near_tone(cur, ch, s.key)
                    for i in range(s.steps):
                        g, w = divmod(i, 4)
                        step = a + up * g * (1 if seq != (3, 2, 1, 0) else 2) + (seq[w] if up > 0 else -seq[w])
                        out.append([t0 + i * x, x, int(np.clip(step, 0, 17 + high))])
                    cur = out[-1][2] + up
                elif kind == 'arp':
                    tones = [q for q in range(0, 19 + high) if near_tone(q, ch, s.key) == q]
                    i0 = int(np.argmin([abs(q - max(3, cur - 6)) for q in tones]))
                    path = list(range(6)) + [4, 3, 2, 1] if s.m == 4 else list(range(4)) + [2, 1]
                    for i in range(s.steps):
                        out.append([t0 + i * x, x, tones[min(len(tones) - 1, i0 + path[i % len(path)])]])
                    cur = out[-1][2] + 2
                elif kind == 'pedal':
                    top = near_tone(int(np.clip(cur, 8, 12 + high)), ch, s.key)
                    walk = [0, -1, -2, -1, -3, -2, -4, -3] if b % 2 == 0 else [-4, -3, -2, -1, 0, -1, 0, 1]
                    for i in range(s.steps):
                        out.append([t0 + i * x, x, top + 2 if i % 2 else top + walk[(i // 2) % 8] - 1])
                    cur = top
                else:  # tapping: a chord hammered high up the neck
                    tones = [q for q in range(5, 19 + high) if near_tone(q, ch, s.key) == q]
                    a = int(np.argmin([abs(q - cur) for q in tones[:-2]]))
                    for i in range(s.steps):
                        out.append([t0 + i * x, x, tones[min(len(tones) - 1, a + (2, 0, 1, 0)[i % 4] if i % 8 < 4 else a + (2, 1, 0, 1)[i % 4])]])
                    cur = tones[a]
        return out

    # ---------------------------------------------------------------- the whole piece
    def write(s):
        t, rng, m = s.t, s.rng, s.m
        C = t['colours']
        pick = lambda q: q[rng.integers(len(q))]
        fast = t['bpm'] >= 168 if m == 4 else t['bpm'] >= 114
        folk = next((c for c in C if c in FOLK), None)
        riffs = [{'pat': pick(DARK_RIFF if s.dark else RIFF[m]), 'tops': pick(DARK_TOPS if s.dark else TOPS), 'pair': rng.random() < .5} for _ in range(2)]
        tunes = {}
        for kind, style, lift in (('chorus', 'hero', 1), ('verse', 'battle', 0), ('theme', 'jig' if m == 6 else pick(['reel', 'run', 'polka']) if folk else pick(['battle', 'run', 'reel']), 2)):
            ch = s.plan(kind)
            tunes[kind] = (ch, tune(s.key, ch, style, m, rng, lift=0 if s.dark else lift, tries=140)[0])
        ch, line = tunes['chorus']  # the big tune goes up an octave the second time, if the guitar has the frets
        s.high = 72 if max(s.pitch(q[2], ch[min(len(ch) - 1, int(q[0] // m))][0], 72) for q in line) <= 88 else 60
        if s.dark:
            s.high = 60
        chugs, opens = (DARK_CHUG, DARK_OPEN) if s.dark else (CHUG[m], OPEN[m])
        chug, open_ = [pick(chugs), pick(chugs)], [pick(opens), pick(opens)]
        at, seen, s.marks = 0., {}, []
        form = t['form']
        for i, sec in enumerate(form):
            n = seen.get(sec, 0)
            seen[sec] = n + 1
            s.marks.append((sec, at))
            at += m * s.section(sec, at, n, form[i + 1] if i + 1 < len(form) else None, dict(C=C, pick=pick, fast=fast, folk=folk, riffs=riffs, tunes=tunes, chug=chug, open=open_))
        s.end = at

    def section(s, sec, at, n, nxt, k):
        m, rng, C, pick = s.m, s.rng, k['C'], k['pick']
        s.shift = (1 if s.dark else 2) if sec == 'U' else s.shift
        verse, vline = k['tunes']['verse']
        chorus, cline = k['tunes']['chorus']
        theme, tline = k['tunes']['theme']
        choir, organ, folk = 'choir' in C, 'organ' in C, k['folk']
        run = 'double' if not k['fast'] else 'gallop'
        if s.dark and sec in 'IBPU':  # a bell tolls for the heroes
            for b in range(0, 8, 2):
                if sec != 'P' or b < 4:
                    s.orch.setdefault('bell', []).append((at + b * m, m * 2, 'chimes', 60 + (s.key.tonic + s.shift) % 12, .9))
        if sec in 'IQ':  # quiet: a clean guitar or keys, a singer of some kind, and a build-up into what follows
            ch = theme if sec == 'I' else chorus
            line = tline if sec == 'I' and s.t['bpm'] < 150 else cline
            if 'piano' in C or 'harpsichord' in C:
                s.arps('keys', 'piano' if 'piano' in C else 'harpsichord', at, ch, 48, 'slow' if 'piano' in C else 'baroque', .6)
            else:
                s.arps('clean', 'clean', at, ch, 50, 'slow', .8)
            if organ:
                s.pad('keys', 'organ', at, ch, .55)
            if sec == 'Q' or choir:
                s.pad('choir', 'choir' if choir else 'men', at, ch, .5)
            if sec == 'Q' or 'cello' in C:
                s.sing('cello', [('cello', 0)], line, at, ch, 46, .85)
            s.pad('str', 'trem', at + 4 * m, ch[4:], .6)
            for b in range(6, 8):  # the drummer comes in on the toms
                for i in range(s.steps):
                    if b == 7 or i % 2 == 0:
                        s.hit(('tom4', 'tom3', 'tom4', 'tom2')[i % 4] if b == 6 or i < s.steps / 2 else 'snare', at + b * m + i * s.st, .45 + .5 * ((b - 6) * s.steps + i) / (2 * s.steps))
            s.orch.setdefault('hits', []).append((at + 6 * m, 0, 'cym_swell', 0, .9))
            s.bassline(at + 4 * m, ch[4:], 'long')
            return 8
        if sec == 'O':  # a short burst before the riff
            ch = [[s.key.chord(c)] for c in pick(['1 6 7 1', '1 7 6 5M', '6 7 1 1'])  .split()]
            s.rhythm(at, ch, ['X---------------' if m == 4 else 'X-----------'])
            s.bassline(at, ch, 'long')
            s.drums(at, 4, 'half', 'crash')
            s.pad('choir', 'choir', at, ch, .85) if choir else s.pad('keys', 'organ', at, ch, .8)
            s.lead('lead', [[b * m, m * .98, near_tone(9 + b % 3, ch[b][0], s.key)] for b in range(4)], at, ch, 60, wild=1.)
            return 4
        if sec in 'RW':
            r = k['riffs'][sec == 'W']
            bars = 8 if n == 0 else 4
            s.riff(at, bars, r)
            s.drums(at, bars, pick(['drive', 'gallop', 'rock']) if n == 0 else run, 'hatopen' if n == 0 else 'crash')
            one = [[s.key.chord('1')]] * bars
            if 'brass' in C and n:
                s.pad('brass', 'horns', at, one, .8, 'X..X..X.' if m == 4 else 'X..X..')
            elif 'strings' in C:
                s.arps('str', 'violins_st', at, one, 62, 'pulse', .7)
            elif n and choir:
                s.pad('choir', 'choir', at, one, .8, 'X...X...' if m == 4 else 'X..X..')
            return bars
        if sec == 'T':  # the twin guitars' own tune (or a folk instrument with them)
            s.rhythm(at, theme, [k['chug'][0], k['chug'][1]])
            s.bassline(at, theme, 'eighths')
            s.drums(at, 8, 'skank' if n % 2 else 'drive' if not k['fast'] else 'gallop', 'ride')
            if folk and n % 2 == 0:
                s.sing('folk', [(folk, 0)], tline, at, theme, 60 if folk != 'cello' else 48, .95)
                if n:
                    s.lead('lead', tline, at, theme, 60, wild=.2)
            else:
                s.lead('lead', tline, at, theme, 60, wild=.2)
                s.lead('lead2', tline, at, theme, 60, 2, wild=.2)
            if 'harpsichord' in C:
                s.arps('keys', 'harpsichord', at, theme, 60, 'baroque', .8)
            return 8
        if sec == 'V':
            s.rhythm(at, verse, k['chug'])
            s.bassline(at, verse, 'eighths')
            s.drums(at, 8, 'drive' if n == 0 else 'gallop', 'hat' if n == 0 else 'ride')
            who = n % 2
            if choir and who == 0:
                s.sing('choir', [('men', 0), ('men', -12)], vline, at, verse, 55, .95)
            elif folk:
                s.sing('folk', [(folk, 0)], vline, at, verse, 60 if folk != 'cello' else 48, .95)
            elif 'brass' in C and who == 0:
                s.sing('brass', [('horns', 0), ('trombones', -12)], vline, at, verse, 55, .95)
            else:
                s.lead('lead', vline, at, verse, 52, wild=.4)
            if organ:
                s.pad('keys', 'organ', at, verse, .7)
            elif 'strings' in C:
                s.arps('str', 'violins_st', at, verse, 62, 'pulse', .7)
            return 8
        if sec == 'P':
            ch = s.plan('pre')
            s.rhythm(at, ch, [DARK_CHUG[2] if s.dark else OPEN[m][2]], .95)
            s.bassline(at, ch, 'sixteenths' if not k['fast'] else 'eighths')
            s.drums(at, 4, 'halfdouble', 'crash')
            s.pad('choir' if choir else 'str', 'choir' if choir else 'strings', at, ch, .85)
            up = [near_tone(5 + 2 * b if not s.dark else 6 - b, ch[b][0], s.key) for b in range(4)]
            s.lead('lead', [[b * m, m * .98, up[b]] for b in range(4)], at, ch, 60, wild=.9)
            return 4
        if sec in 'CU':
            for half in range(2):
                a = at + half * 8 * m
                s.rhythm(a, chorus, k['open'] if half == 0 or not k['fast'] else [k['open'][0], OPEN[m][2]])
                s.bassline(a, chorus, 'eighths')
                s.drums(a, 8, run if half == 0 and n == 0 and sec == 'C' else 'double', 'ride' if half == 0 else 'crash')
                high = s.high if half else 48 if s.dark else 60
                s.lead('lead', cline, a, chorus, high, wild=.55)
                if half or sec == 'U':
                    s.lead('lead2', cline, a, chorus, high, 2 if half and high == 60 else -2, wild=.55)
                if choir:
                    s.sing('choir', [('men', 0), ('men', -12)] if s.dark else [('women', 12), ('men', 0)], cline, a, chorus, 55, .95)
                    s.pad('choir', 'men', a, chorus, .55)
                if organ:
                    s.pad('keys', 'organ', a, chorus, .75)
                if 'brass' in C and (half or not choir):
                    s.sing('brass', [('trombones', -12), ('horns', 0)] if s.dark else [('trumpets', 0)], cline, a, chorus, 62, .9)
                if 'strings' in C:
                    s.pad('str', 'strings', a, chorus, .85)
                if 'harpsichord' in C or 'piano' in C:
                    s.arps('keys', 'harpsichord' if 'harpsichord' in C else 'piano', a, chorus, 60, 'baroque', .8)
                if folk and half:
                    s.sing('folk', [(folk, 0)], cline, a, chorus, 60 if folk != 'cello' else 48, .95)
            return 16
        if sec in 'SD':
            ch = s.plan('solo') + s.plan('solo')
            s.rhythm(at, ch[:8], k['chug'])
            s.rhythm(at + 8 * m, ch[8:], k['open'])
            s.bassline(at, ch, 'eighths')
            s.drums(at, 8, 'drive' if n == 0 else 'skank', 'ride')
            s.drums(at + 8 * m, 8, 'double', 'crash')
            line = s.solo(ch)
            if sec == 'S':
                s.lead('lead', line, at, ch, 57, wild=.75)
                tail = [q for q in line if q[0] >= 12 * m]  # the last four bars in harmony
                s.lead('lead2', tail, at, ch, 57, 2, wild=.4)
            else:  # a duel: two bars each, against the other guitar or whoever is there
                rival = folk or ('harpsichord' if 'harpsichord' in C else 'organ_full' if organ else None)
                for q in line:
                    mine = int(q[0] // (2 * m)) % 2 == 0 or q[0] >= 12 * m
                    if mine:
                        s.lead('lead', [q], at, ch, 57, wild=.7)
                    if not mine or q[0] >= 12 * m:
                        if rival:
                            s.sing('folk' if folk else 'keys', [(rival, 0)], [q], at, ch, 57 if rival != 'cello' else 45, 1.)
                        else:
                            s.lead('lead2', [q], at, ch, 57, 2 if q[0] >= 12 * m else 0, wild=.7)
            if organ or choir:
                s.pad('keys' if organ else 'choir', 'organ' if organ else 'choir', at + 8 * m, ch[8:], .6)
            return 16
        if sec == 'B':  # half speed, heavy
            ch = s.plan('break')
            pat = pick(['X-----mmX---mmmm', 'X--mm.mmX--mX-X-', 'X-------mmmmX---'] if m == 4 else ['X-----mmmmX-', 'X--mmmX---mm'])
            s.rhythm(at, ch, [pat, pat[:-4] + 'X-X-'])
            s.bassline(at, ch, 'long')
            s.drums(at, 4, 'half', 'china')
            s.drums(at + 4 * m, 4, 'halfdouble', 'china')
            s.pad('choir', 'choir' if choir else 'men', at, ch, .9, 'X...X...' if m == 4 else 'X..X..')
            s.pad('brass', 'horns', at + 4 * m, ch[4:], .8)
            return 8
        if sec == 'E':
            one = s.key.chord('1')
            r = s.root(one)
            for q, d in ((0, .5), (1.5, .5), (3, 5)) if m == 4 else ((0, 1), (3, 1), (6, 8)):
                up = 1 if s.dark and d < 3 else 0  # the villain leans on the flat second first
                s.chord(at + q, d * (1 if d > 3 else .9), r + up)
                s.bass.append((at + q, d, r - 12 + up, 1.))
                for h in ('kickR', 'snare' if d < 2 else 'kickL', 'crashL', 'crashR'):
                    s.hit(h, at + q, 1.)
                s.pad('choir', 'choir', at + q, [[one]], .9) if choir and d > 3 else None
                s.pad('keys', 'organ', at + q, [[one]], .8) if organ and d > 3 else None
            q = 3 if m == 4 else 6
            for i in range(10):
                s.hit(('tom1', 'tom2', 'tom3', 'tom4')[i % 4], at + q + (i + 2) * s.st, .7)
            s.lead('lead', [[q, 5 if m == 4 else 8, 7 if s.dark else 14]], at, [[one]], 57, wild=1.)
            s.lead('lead2', [[q, 5 if m == 4 else 8, 9]], at, [[one]], 57, wild=1.)
            return 3 if m == 4 else 2


# ---------------------------------------------------------------- sound
def strum(bank, rng, events, n, beat, tight, off=0.):
    """One guitarist's clean track of a rhythm part."""
    di = np.zeros(n, 'f4')
    for t, d, ps, v, mute in events:
        at = t * beat + .1 + rng.normal(0, tight)
        for i, p in enumerate(ps):
            y = bank.play(rng, p + off, d * beat, v * (1 if not i else .8), mute, slack=.25 if mute or p < 46 else .1)
            a = max(0, int((at + i * .004) * SR))
            y = y[: n - a]
            di[a: a + len(y)] += y
    return di


def solo_track(bank, rng, events, n, beat):
    di = np.zeros(n, 'f4')
    for t, d, p, v, kw in events:
        y = bank.play(rng, p, d * beat, v, **kw)
        a = max(0, int((t * beat + .1 + rng.normal(0, .003)) * SR))
        y = y[: n - a]
        di[a: a + len(y)] += y
    e = np.sqrt(np.maximum(uniform_filter1d(di ** 2, 2600), 0)) + 1e-4  # held notes keep singing
    return di * np.where(e > .004, (.09 / e) ** .6, 0).astype('f4')


def echo(x, beat, rng):
    """Repeats left and right and a hall, for a guitar that leads."""
    y = np.stack([x, x], 1) * .72
    d = int(beat * SR)
    for i, (k, g) in enumerate(((.75, .2), (1.5, .11), (2.25, .06))):
        a = int(d * k)
        y[a:, i % 2] += A.cut(x, 3200, 'low')[: len(x) - a] * g
    return y


def render(t, folder, out):
    t0 = time.time()
    s = Song(t)
    beat = s.beat
    n = int((s.end * beat + 4.5) * SR)
    rng = np.random.default_rng(5)
    banks = Banks(folder)
    m = folder + '/metal'
    green, black, bass = Strings(m, 'green'), Strings(m, 'black'), Strings(m, 'bass')
    stems, sends = {}, {}
    pan = lambda x, p: np.stack([x * np.sqrt((1 - p) / 2), x * np.sqrt((1 + p) / 2)], 1) * 1.2
    stems['rhyL'] = pan(A.amp(strum(green, np.random.default_rng(1), s.gtr, n, beat, .003, .06 * s.dark), .8, fuzz=s.dark), -.92)
    stems['rhyR'] = pan(A.amp(strum(black, np.random.default_rng(2), s.gtr, n, beat, .004, -.06 * s.dark), .8, fuzz=s.dark), .92)
    b = np.zeros(n, 'f4')
    for tb, d, p, v in s.bass:
        y = bass.play(rng, p if p >= 23 else p + 12, d * beat, v)
        a = max(0, int((tb * beat + .1 + rng.normal(0, .002)) * SR))
        b[a: a + len(y)] += y[: n - a]
    stems['bass'] = pan(A.bass_amp(b), 0)
    for k, bk, p in (('lead', black, -.12), ('lead2', green, .3)):
        if s.leads[k]:
            x = A.amp(solo_track(bk, np.random.default_rng(7 + p > 7), s.leads[k], n, beat), 1.25, True, s.dark)
            stems[k] = echo(x, beat, rng) * np.array([np.sqrt(1 - p), np.sqrt(1 + p)], 'f4')
    if s.clean:
        x = strum(green, rng, [(a, d, [p], v, False) for a, d, p, v in s.clean], n, beat, .004)
        x = A.eq(x, ('low', 200, .7, -4), ('high', 3000, .7, 5))
        w = .0022 + .0011 * np.sin(2 * np.pi * .7 * np.arange(n) / SR)  # a slow chorus
        j = np.clip(np.arange(n) - w * SR, 0, n - 1)
        stems['clean'] = np.stack([x, np.interp(j, np.arange(n), x)], 1).astype('f4')
    d = np.zeros((n, 2), 'f4')
    kit, last = {}, {}
    for tb, h, v in s.drum:
        if h not in kit:
            kit[h] = (np.load(f'{m}/{h}.npy', mmap_mode='r'), json.load(open(f'{m}/{h}.json')))
        data, idx = kit[h]
        i = int(np.clip(round((len(idx) - 1) * v + rng.integers(-2, 2)), 0, len(idx) - 1))
        i = i - 1 if last.get(h) == i and i else i
        last[h] = i
        y = np.asarray(data[idx[i][0]: idx[i][0] + idx[i][1]], 'f4') / 32767
        g = {'kickL': .95, 'kickR': 1., 'snare': 1.15, 'hat': .3, 'hatopen': .3, 'ride': .3, 'rideL': .3, 'bell': .35, 'crashL': .42, 'crashR': .42, 'china': .42}.get(h, .95)
        a = max(0, int((tb * beat + .1 + rng.normal(0, .0015)) * SR))
        y = y[: n - a]
        d[a: a + len(y)] += y * g * v ** 1.2
    d = d * .55 + A.squash(d, .12, 4) * .9  # the smashed copy under it gives the weight
    top = float(np.sqrt((d ** 2).mean())) * 4
    stems['drums'] = np.tanh(d / top) * top  # and the peaks are shaved, as on a record
    memo = {}
    for k, ev in s.orch.items():
        buf = np.zeros((n, 2), 'f4')
        for tb, dur, name, p, v in ev:
            if name == 'cym_swell':
                data, groups, *_ = banks.get(name)
                q = groups[0][0]
                y, run = np.asarray(data[q[1]: q[1] + q[2]], 'f4') / 32767, 0
            else:
                lo, hi = banks.range(name)
                while p < lo - 3:
                    p += 12
                while p > hi + 3:
                    p -= 12
                y, run = note(banks, rng, name, p, dur * beat, v, last=memo)
            add(buf, y, tb * beat + .1 - run + rng.normal(0, .004), 1., {'women': -.2, 'men': .2, 'violins': -.4, 'violins_st': -.4, 'violins_tr': -.4, 'violas': .3, 'violas_tr': .3, 'celli': .4, 'horns': -.35, 'trombones': .35, 'trumpets': .1}.get(name, 0))
        stems[k] = buf
    hall = room('big')
    dry, send, report = np.zeros((n, 2), 'f4'), np.zeros((n, 2), 'f4'), {}
    for k, x in stems.items():
        db = loudness(x, quick=True)
        if db < -90:
            continue
        report[k] = round(db, 1)
        x = x * 10 ** ((-20 + LEVEL[k] - db) / 20)
        if k in ('choir', 'keys', 'str', 'brass'):  # leave the bottom to the guitars and the drums
            x = A.cut(x, 170, 'high').astype('f4')
        dry += x
        send += x * {'drums': .1, 'rhyL': .06, 'rhyR': .06, 'bass': 0, 'lead': .28, 'lead2': .28, 'clean': .6}.get(k, .7)
        stems[k] = None
    send = A.cut(send, 200, 'high').astype('f4')
    w = np.stack([fftconvolve(send[:, c], hall[:, c])[:n] for c in (0, 1)], 1).astype('f4')
    x = dry + w * .42
    x = A.squash(x, np.sqrt((x ** 2).mean()) * 1.6, 1.8, .01, .15)
    top = float(np.sqrt((x ** 2).mean())) * 4.2
    x = master(np.tanh(x / top) * top, TARGET)
    f = int(1.5 * SR)
    x[-f:] *= np.linspace(1, 0, f)[:, None] ** 1.5
    path = f"{out}/{SET}/{t['slug']}.ogg"
    os.makedirs(os.path.dirname(path), exist_ok=True)
    p = subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'libopus', '-b:a', '160k', '-metadata', f"title={t['title']}", path], input=x.astype('f4').tobytes(), capture_output=True)
    if p.returncode:
        raise RuntimeError(p.stderr.decode()[:300])
    return {'title': t['title'], 'slug': t['slug'], 'seconds': round(n / SR, 1), 'lufs': round(loudness(x), 1), 'peak': round(float(np.abs(x).max()), 2), 'took': round(time.time() - t0, 1), 'stems': report, 'marks': [(a, round(b * beat, 1)) for a, b in s.marks]}


PACE = ((0, 'heavy'), (140, 'fast'), (160, 'very fast'), (176, 'furious'))
WORDS = {'choir': 'choir', 'organ': 'organ', 'strings': 'strings', 'brass': 'brass', 'violins': 'violins', 'pipes': 'bagpipes', 'whistle': 'tin whistle'}


def entry(t, seconds):
    """What the app and the GM see of a track."""
    if 'dark' in t['opts']:
        about = ['filthy detuned electric guitars'] + [WORDS.get(c, c) for c in t['colours']] + ['bass guitar', 'rock drums']
        return {'slug': t['slug'], 'title': t['title'], 'about': ', '.join(about), 'tags': ['slow and heavy', 'sinister', 'electric guitar', 'grunge', 'villain winning', 'evil triumphant'] + t['tags'], 'seconds': round(seconds)}
    speed = t['bpm'] * (1.35 if t['metre'] == 6 else 1)
    pace = [w for n, w in PACE if speed >= n][-1]
    about = ['electric guitars'] + [WORDS.get(c, c) for c in t['colours']] + ['bass guitar', 'double kick drums']
    return {'slug': t['slug'], 'title': t['title'], 'about': ', '.join(about), 'tags': list(dict.fromkeys([pace, 'intense', 'electric guitar', 'power metal'] + t['tags'])), 'seconds': round(seconds)}


if __name__ == '__main__':
    folder, out, only = sys.argv[1], sys.argv[2], sys.argv[3:]
    todo = [t for t in parse() if not only or t['title'] in only]
    with ProcessPoolExecutor(4) as ex:
        for f in [ex.submit(render, t, folder, out) for t in todo]:
            print(json.dumps(f.result()), flush=True)
