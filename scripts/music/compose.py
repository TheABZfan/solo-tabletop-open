"""Writes and records every track in tracks.txt with the instrument banks from banks.py.

    python compose.py <banks folder> <output folder> [set or "Title" ...] [--jobs 4]
    python compose.py manifest <output folder>        (writes music.json, which the app reads)

A track line says who plays; this file decides what they play: tunes and chords (theory.py), who enters when, drum patterns
(grooves.py), fills, build-ups, breaks and the ending. The same line always gives the same music.
"""
import json, os, re, subprocess, sys, time, zlib
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from grooves import G, VEL
from player import SR, PAN, Banks, ROOMS, add, loudness, master, note, room, soften
from theory import AUTO, Key, is_tone, near_tone, plan, tune, voice
from scipy.signal import fftconvolve

HERE = os.path.dirname(os.path.abspath(__file__))
# What each set sounds like: the room, how wet, target loudness, and the shapes its tracks may take (who is in, 0 to 1).
SETS = {
    'tavern': ('inn', .22, -17, 'folk'), 'town': ('air', .24, -18, 'easy'), 'court': ('hall', .3, -18, 'easy'), 'travel': ('air', .3, -17.5, 'journey'), 'exploration': ('hall', .36, -18, 'journey'),
    'mystery': ('hall', .4, -19, 'quiet'), 'tension': ('hall', .4, -18.5, 'dread'), 'skirmish': ('air', .24, -16.5, 'fight'), 'combat': ('hall', .28, -16, 'fight'),
    'boss': ('big', .32, -15.5, 'epic'), 'victory': ('hall', .28, -16.5, 'folk'), 'sorrow': ('hall', .42, -19, 'quiet'), 'rest': ('air', .3, -19, 'quiet'),
    'dungeon': ('cave', .5, -18.5, 'dread'), 'sacred': ('cathedral', .62, -18, 'rise'),
}
SHAPES = {
    'folk': [[.35, .6, .75, .85, .45, .8, .95, 1], [.5, .8, .6, .9, .35, .7, .9, 1], [.25, .5, .75, .9, .7, .4, .85, 1], [.7, .55, .8, .9, .5, .3, .85, 1]],
    'easy': [[.3, .5, .65, .75, .4, .7, .85, .6], [.45, .6, .8, .5, .7, .9, .75, .5], [.25, .45, .7, .85, .55, .35, .8, .65]],
    'journey': [[.2, .4, .6, .75, .45, .7, 1, .55], [.35, .55, .4, .7, .85, .5, 1, .7], [.15, .35, .55, .8, .5, .9, 1, .45]],
    'quiet': [[.15, .35, .5, .65, .4, .75, .55, .3], [.25, .4, .3, .6, .8, .5, .65, .35], [.2, .45, .6, .35, .55, .8, .6, .25]],
    'dread': [[.15, .3, .45, .6, .35, .7, .95, .5], [.25, .4, .3, .55, .8, .4, .65, 1], [.2, .5, .35, .65, .5, .85, .6, 1]],
    'fight': [[.45, .75, .85, .65, .95, .4, .8, 1], [.6, .8, .7, .95, .35, .65, .9, 1], [.8, .65, .9, .5, .8, .95, .45, 1]],
    'epic': [[.4, .7, .85, .95, .3, .55, .9, 1], [.25, .55, .85, 1, .6, .35, .85, 1], [.85, .7, .95, .5, .3, .7, .95, 1]],
    'rise': [[.15, .3, .45, .6, .75, .5, .9, 1], [.2, .4, .3, .6, .5, .8, 1, .7]],
}
FAST = {'reel', 'polka', 'jig', 'hornpipe', 'run', 'battle', 'hero', 'stroll'}
LEAD_RANGE = {  # where each tune-player sounds its best
    'fiddle': (62, 88), 'fiddle_nv': (62, 88), 'erhu': (62, 82), 'viola': (52, 76), 'cello': (43, 69), 'violins': (62, 91), 'celli': (43, 67), 'violas': (52, 76), 'basses': (28, 48),
    'whistle': (72, 93), 'lowwhistle': (60, 81), 'flute': (67, 91), 'piccolo': (76, 98), 'altoflute': (58, 82), 'panflute': (62, 84), 'recorder': (66, 88), 'soprecorder': (74, 94),
    'tenrecorder': (60, 82), 'bassrecorder': (53, 74), 'ocarina': (69, 84), 'oboe': (62, 83), 'coranglais': (55, 76), 'clarinet': (55, 82), 'bassclarinet': (40, 64),
    'bassoon': (41, 66), 'contrabassoon': (29, 50), 'horn': (50, 72), 'horns': (50, 70), 'horns_soft': (50, 70), 'trumpet': (58, 80), 'trumpets': (58, 80), 'trombones': (46, 67), 'tuba': (33, 53),
    'women': (67, 84), 'men': (46, 66), 'solovoice': (62, 82), 'ooh': (55, 78), 'accordion': (55, 79), 'concertina': (58, 84), 'harmonica': (62, 84), 'shawm': (60, 82), 'pipes': (62, 82),
    'banjo': (52, 72), 'nylon': (55, 79), 'steel': (52, 78), 'mandolin': (62, 86), 'lyre': (62, 82), 'lyre_nail': (62, 82), 'strumstick': (55, 80), 'zither': (55, 82), 'koto': (57, 82), 'sitar': (50, 74),
    'dulcimer': (60, 86), 'harp': (60, 86), 'folkharp': (58, 84), 'psaltery': (71, 90), 'psaltery_pl': (71, 90), 'harpsichord': (58, 82), 'piano': (60, 86), 'celesta': (72, 98), 'musicbox': (72, 94),
    'glock': (79, 103), 'xylo': (70, 94), 'marimba': (57, 82), 'balafon': (62, 86), 'kalimba': (60, 83), 'vibes': (60, 86), 'handchimes': (62, 90), 'glass': (72, 88), 'vibes_bow': (60, 84), 'portative': (60, 84), 'violins_pz': (62, 86),
}
# Loudness against the tune, in dB.
LEVEL = {'lead': 0, 'lead2': -1.5, 'harm': -6, 'counter': -5.5, 'chords': -8, 'chords2': -9.5, 'bass': -6, 'drums': -5, 'drums2': -8, 'pad': -10.5, 'pad2': -12, 'ost': -7, 'ost2': -9, 'extra': -7, 'bells': -10}
HEAVY = {'drums': -2.5, 'drums2': -6, 'pad': -8, 'pad2': -9, 'ost': -4.5, 'ost2': -7, 'bass': -4.5, 'extra': -4.5}
# Small percussion, in dB under the drums: a jingle set as loud as a drum is all you hear. No shakers or rattles: the player finds them grating.
SMALL = {'tamb': -7, 'sleigh': -7, 'hat': -4, 'fcymb': -4, 'spoons': -4, 'claves': -3}
SHORT = {'violins': 'violins_st', 'violins2': 'violins2_st', 'violas': 'violas_st', 'celli': 'celli_st', 'basses': 'basses_st', 'horns': 'horns_st', 'trombones': 'trombones_st', 'trumpets': 'trumpets_st', 'tuba': 'tuba_st'}
TREM = {'violins': 'violins_tr', 'violas': 'violas_tr', 'celli': 'celli_tr'}
PADS = {  # name: (instrument, centre, which note: 'r' root, 'f' fifth, 0.. chord voice)
    'strings': [('basses', 33, 'r'), ('celli', 45, 'r'), ('celli', 50, 'f'), ('violas', 60, 0), ('violins2', 66, 1), ('violins', 72, 2)],
    'low': [('basses', 33, 'r'), ('celli', 43, 'r'), ('celli', 48, 'f'), ('violas', 55, 1)], 'warm': [('celli', 45, 'r'), ('violas', 57, 0), ('violas', 60, 2), ('violins2', 64, 1)],
    'high': [('violins2', 74, 0), ('violins', 78, 1), ('violins', 81, 2)], 'soli': [('cello', 45, 'r'), ('viola', 58, 0), ('fiddle_nv', 66, 1)],
    'choir': [('men', 48, 'r'), ('men', 55, 'f'), ('men', 60, 1), ('women', 69, 0), ('women', 73, 1), ('women', 76, 2)], 'monks': [('men', 46, 'r'), ('men', 53, 'f')], 'men': [('men', 48, 'r'), ('men', 54, 'f'), ('men', 59, 1)],
    'ladies': [('women', 69, 0), ('women', 73, 1), ('women', 77, 2)], 'brass': [('tuba', 34, 'r'), ('trombones', 46, 'r'), ('trombones', 53, 'f'), ('horns', 58, 1), ('horns', 62, 2)],
    'horns': [('horns_soft', 50, 'r'), ('horns_soft', 57, 1), ('horns_soft', 62, 2)], 'lowbrass': [('tuba', 34, 'r'), ('trombones', 44, 'r'), ('trombones', 50, 'f')],
    'winds': [('bassoon', 45, 'r'), ('clarinet', 57, 0), ('clarinet', 62, 1), ('oboe', 66, 2)], 'consort': [('bassrecorder', 55, 'r'), ('tenrecorder', 64, 0), ('recorder', 70, 1)],
    'organ': [('organ', 38, 'r'), ('organ', 50, 'r'), ('organ', 60, 0), ('organ', 64, 1), ('organ', 67, 2)], 'greatorgan': [('organ_full', 28, 'r'), ('organ_full', 40, 'r'), ('organ_full', 60, 0), ('organ_full', 64, 1), ('organ_full', 67, 2)],
    'trem': [('celli_tr', 48, 'r'), ('violas_tr', 57, 0), ('violins_tr', 69, 1)], 'lowtrem': [('celli_tr', 40, 'r'), ('celli_tr', 46, 'f'), ('violas_tr', 53, 0)], 'hightrem': [('violins_tr', 76, 0), ('violins_tr', 80, 2)],
    'glass': [('glass', 78, 0), ('glass', 82, 1), ('vibes_bow', 64, 'r')], 'bowed': [('vibes_bow', 60, 'r'), ('vibes_bow', 67, 'f'), ('vibes_bow', 74, 1)], 'squeeze': [('accordion', 55, 'r'), ('accordion', 60, 1), ('accordion', 64, 2)],
    'portative': [('portative', 50, 'r'), ('portative', 60, 0), ('portative', 64, 1), ('portative', 67, 2)], 'quartet': [('cello', 43, 'r'), ('viola', 56, 0), ('fiddle_nv', 62, 1), ('fiddle', 67, 2)],
}
DRONES = {'drone': [('cello', 'r'), ('viola', 'f')], 'fiddrone': [('fiddle_nv', 'r'), ('fiddle_nv', 'f')], 'bassdrone': [('basses', 'r'), ('celli', 'r')], 'mendrone': [('men', 'r'), ('men', 'f')], 'pipedrone': [('portative', 'r'), ('portative', 'f')],
          'shrutidrone': [('accordion', 'r'), ('accordion', 'f')], 'organdrone': [('organ', 'r'), ('organ', 'f')]}
STRUM = {4: ['D...D.U.D.U.D.U.', 'D..UD.U.D..UD.U.', 'D...D.U...U.D.U.', 'D...D...D.U.D.U.'], 3: ['D...D.U.D.U.', 'D...D...D...', 'D...D.D.D.U.'], 6: ['D.UD.U', 'D.UDDU', 'D..D.U']}
PICK = {4: ['0.2.1.2.0.3.1.2.', '0.1.2.3.2.1.2.1.', '0.2.3.2.1.2.3.2.', '0...2.1.3...2.1.'], 3: ['0.2.1.3.1.2.', '0.1.2.3.2.1.', '0...2.3.2.1.'], 6: ['012321', '021323', '0.2131']}
ROLL = {4: ['0.23.2130.231.23', '0.2.03120.2.0312', '03120312031203.2', '0.3.0.320.3.0.32'], 3: ['0.23.2130.23', '0.2.03120.32'], 6: ['023123', '032132']}
OST = {4: ['X.xxX.xxX.xxX.xx', 'X.x.X.x.X.x.X.x.', 'X..x..x.X..x..x.', 'X.xxX.x.X.xxX.x.', 'X..X..X.X..X..x.'], 3: ['X.x.X.x.X.x.', 'X.xxX.x.X.x.', 'X..x..X.x.x.'], 6: ['XxxXxx', 'X.xX.x', 'XxxX.x']}


def parse(path=os.path.join(HERE, 'tracks.txt')):
    out, cur = [], None
    for line in open(path, encoding='utf8'):
        line = line.strip()
        if not line or line[0] == '#':
            continue
        if line.startswith('=='):
            f = [q.strip() for q in line[2:].split('|')]
            cur = {'set': f[0], 'use': f[1], 'secs': int(f[2])}
            continue
        title, how, *parts = [q.strip() for q in line.split('|')]
        tags = next((p[2:].split(', ') for p in parts if p.startswith('T ')), [])
        parts = [p for p in parts if not p.startswith('T ')]
        bpm, tonic, mode, metre, style, *more = how.split()
        t = {'title': title, 'set': cur['set'], 'use': cur['use'], 'secs': cur['secs'], 'bpm': float(bpm), 'key': (tonic, mode), 'metre': int(metre), 'style': style, 'opts': more, 'tags': tags, 'parts': {p.split()[0]: re.split(r'[,\s]+', p)[1:] for p in parts}}
        t['slug'] = re.sub(r'[^a-z0-9]+', '-', title.lower().replace("'", '')).strip('-')
        out.append(t)
    return out


class Song:
    def __init__(s, t, banks):
        s.t, s.banks = t, banks
        s.rng = np.random.default_rng(zlib.crc32((t['set'] + t['title']).encode()))
        s.m = t['metre']
        s.beat = 60 / t['bpm'] / (3 if s.m == 6 else 1)  # 6/8 counts quavers; the tempo is the dotted beat
        s.set = SETS[t['set']]
        s.heavy = t['set'] in ('combat', 'boss')
        s.key = Key(*t['key'])
        s.ev = {}
        s.write()

    # --- putting notes down (times in beats)
    def put(s, stem, name, midi, t, d, v, **k):
        lo, hi = s.banks.range(name)
        while midi < lo - 4:
            midi += 12
        while midi > hi + 4:
            midi -= 12
        s.ev.setdefault(stem, []).append((t, d, name, float(midi), v, k))

    def hit(s, stem, name, t, v, midi=None):
        s.ev.setdefault(stem, []).append((t, 99, name, midi or 0, v, {}))

    def root(s, ch, near):
        return min((m for m in range(near - 6, near + 7) if m % 12 == ch['root']), key=lambda m: abs(m - near))

    def fifth(s, ch, near):
        return min((m for m in range(near - 6, near + 7) if m % 12 == ch['pcs'][2]), key=lambda m: abs(m - near))

    # --- the whole piece
    def write(s):
        t, rng, m = s.t, s.rng, s.m
        o = dict(q.split('=') if '=' in q else (q, True) for q in t['opts'])
        feel = o.get('chords') or AUTO[t['key'][1]]
        bar_s = m * s.beat
        total = t['secs'] * rng.uniform(.92, 1.1)
        folk = SETS[t['set']][3] in ('folk', 'easy') or t['style'] in ('reel', 'jig', 'polka', 'hornpipe')
        n = max(4, round(total / (8 * bar_s)))
        shape = SHAPES[s.set[3]][rng.integers(len(SHAPES[s.set[3]]))]
        energy = np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(shape)), shape)
        energy[-1] = shape[-1]
        if s.set[3] == 'dread':
            energy = np.maximum(energy, .32)  # any lower and nobody plays: the tune, the held chords and the drums all start above it
        kinds = 2 if n <= 6 else 3 if n <= 11 else 4
        order = {4: 'ABCA', 5: 'AABCA', 6: 'AABACA', 7: 'AABACBA', 8: 'AABACABA', 9: 'AABBACABA', 10: 'AABBACCABA', 11: 'AABBACCAABB'}.get(n) or ('AABB' + ('CCDD' if n >= 14 else 'CC') + 'AABBCCDD' * 4)[: n - 2] + 'AB'
        order = [ord(c) - 65 for c in order]
        order = [k if k < kinds else k % kinds for k in order]
        tunes, seed = [], None
        for k in range(kinds):
            f = feel
            ch = plan(s.key, f, k, rng)
            line, used = tune(s.key, ch, t['style'], m, rng, lift=[0, 2, 1, 3][k], seed_rhythm=seed if k == 2 else None)
            seed = seed or used
            tunes.append((ch, line))
        s.tunes = tunes
        intro = 0 if shape[0] > .7 else int(rng.choice([2, 4], p=[.4, .6])) if bar_s > 2.4 else 4
        if bar_s * 4 > 14:
            intro = min(intro, 2)
        s.lift_at = n - 2 if 'lift' in t['parts'].get('X', []) and n > 5 else 99
        s.sections = []
        at = 0.0
        if intro:
            s.section(-1, at, tunes[0][0][:intro], None, max(.15, min(.5, shape[0])), intro, first=True)
            at += intro * m
        for i, k in enumerate(order):
            ch, line = tunes[k]
            s.trans = (2 if s.set[3] != 'epic' else 1) if i >= s.lift_at else 0
            prev = order[:i].count(k)
            s.section(i, at, ch, line, float(energy[i]), 8, last=i == n - 1, again=prev, nxt=float(energy[i + 1]) if i + 1 < n else 0, tuneno=k)
            at += 8 * m
        s.ending(at, tunes[0][0][0][0])
        s.end = at + m * (1.5 if m == 4 else 2)
        s.at_end = at

    def section(s, i, at, chords, line, e, bars, first=False, last=False, again=0, nxt=0., tuneno=0):
        t, rng, m = s.t, s.rng, s.m
        s.trans = getattr(s, 'trans', 0) if i >= 0 else 0
        P = t['parts']
        dyn = .55 + .45 * e
        s.sections.append((at, e))
        cb = s.plain = [[(c, m / len(bar)) for c in bar] for bar in chords]
        if s.trans:
            cb = [[({**c, 'root': (c['root'] + s.trans) % 12, 'pcs': [(p + s.trans) % 12 for p in c['pcs']]}, d) for c, d in bar] for bar in cb]
        fill = not last and bars == 8 or first
        # chords
        for j, tok in enumerate(P.get('C', [])):
            if e >= (.0, .5, .75)[min(j, 2)] or (first and j == rng.integers(len(P['C']))):
                s.chords(('chords', 'chords2', 'chords2')[min(j, 2)], tok, at, cb, dyn, e, again)
        for j, tok in enumerate(P.get('B', [])):
            if e >= .35 + .35 * j and not (first and rng.random() < .5):
                s.bass(tok, at, cb, dyn, e)
        for j, tok in enumerate(P.get('P', [])):
            if e >= (.0 if not P.get('C') and not P.get('O') and j == 0 else (.3, .7, .85)[min(j, 2)]) or first and j == 0 and (tok in DRONES or not P.get('C')):
                s.pad(('pad', 'pad2', 'pad2')[min(j, 2)], tok, at, cb, dyn, e, bars)
        for j, tok in enumerate(P.get('O', [])):
            if e >= (.3, .62, .8)[min(j, 2)] or first and j == 0:
                s.ostinato(('ost', 'ost2', 'ost2')[min(j, 2)], tok, at, cb, dyn, e, i)
        for j, tok in enumerate(P.get('D', [])):
            if e >= (.42 if s.set[3] not in ('dread',) else .3, .72, .9)[min(j, 2)] or first and j == 0 and rng.random() < .45:
                s.drums(('drums', 'drums2', 'drums2')[min(j, 2)], tok, at, cb, dyn, e, bars, fill and nxt > .4)
        X = P.get('X', [])
        if first and 'calls' in X:
            s.calls(at, cb, dyn)
        if line is not None:
            s.melody(line, at, cb, e, i, again, tuneno, last)
            if P.get('K') and e >= .55 and not (tuneno == 1 and e < .8):
                s.counter(P['K'][(i // 2) % len(P['K'])], at, cb, dyn)
        s.extras(X, at, cb, dyn, e, bars, i, nxt, first)

    # --- who plays the tune
    def melody(s, line, at, cb, e, i, again, tuneno, last):
        rng, P, style = s.rng, s.t['parts'], s.t['style']
        leads = P.get('L')
        if not leads or (e < .28 and s.set[3] in ('dread',)) or (s.set[3] in ('fight', 'epic') and e < .42 and rng.random() < .5):
            return
        pick = leads[i % len(leads)] if tuneno != 1 or len(leads) == 1 else leads[(i + 1) % len(leads)]
        names = pick.split('+')
        if e >= .93 and len(leads) > 1:
            names = list(dict.fromkeys(names + leads[(leads.index(pick) + 1) % len(leads)].split('+')))[:3]
        scale = [cb[int(n[0] // s.m)][int(len(cb[int(n[0] // s.m)]) > 1 and n[0] % s.m >= s.m / 2)][0]['scale'] for n in line]
        steps = [n[2] for n in line]
        for w, name in enumerate(names):
            lo, hi = LEAD_RANGE.get(name, s.banks.range(name))
            base = 0
            mid = np.mean([s.key.midi(p, sc, 48) for p, sc in zip(steps, scale)])
            goal = (lo + hi) / 2 + (2 if again and e > .8 else 0)
            octs = 12 * round((goal - mid) / 12)
            stem = 'lead' if w == 0 else 'lead2'
            notes = []
            for n, sc in zip(line, scale):
                p = s.key.midi(n[2], sc, 48) + octs + s.trans
                while p > hi + 2:
                    p -= 12
                while p < lo - 2:
                    p += 12
                notes.append([n[0], n[1], p, n[2], sc])
            s.perform(stem, name, notes, at, e, again + w, style, w)
            if w == 0 and e > .72 and len(names) == 1 and s.banks.sustained(name) and s.set[3] not in ('dread',) and (again or e > .85) and style not in ('sneak', 'sparse', 'ornate'):
                har = []
                for q, n in zip(notes, line):  # a second voice a third or so below
                    c = s.plain[int(n[0] // s.m)][0][0]
                    z = near_tone(n[2] - 2, c, s.key) if n[1] >= 1 else n[2] - 2
                    z = n[2] - 3 if z >= n[2] else z
                    d = s.key.midi(z, q[4], 48) - s.key.midi(n[2], q[4], 48)
                    har.append([q[0], q[1], q[2] + d, z, q[4]])
                s.perform('harm', name, har, at, e * .9, 0, style, 1)

    def perform(s, stem, name, notes, at, e, again, style, w):
        rng, sus = s.rng, s.banks.sustained(name)
        bow = name in ('fiddle', 'fiddle_nv', 'erhu', 'viola', 'cello', 'violins')
        pipe = name in ('whistle', 'lowwhistle', 'flute', 'panflute', 'recorder', 'soprecorder', 'tenrecorder', 'pipes', 'shawm', 'clarinet', 'oboe', 'coranglais', 'ocarina', 'altoflute')
        slow = style in ('air', 'ornate', 'chant', 'sparse')
        prev_end, top = -9, max(n[2] for n in notes)
        for k, (t, d, p, step, sc) in enumerate(notes):
            v = .62 + .3 * e + .1 * (p - top + 6) / 12 + (.07 if t % s.m == 0 else 0) + rng.normal(0, .03)
            v = float(np.clip(v, .3, 1))
            length = d
            nxt = notes[k + 1][0] if k + 1 < len(notes) else 99
            joined = sus and abs(t - prev_end) < .01 and (slow or (bow and k % 3 != 0) or rng.random() < .35) and notes[k - 1][2] != p
            if sus and not slow and d * s.beat < .5 and rng.random() < .3:
                length = d * .7
            if style == 'sneak':
                length = d * .55
            kw = {}
            sec = d * s.beat
            if name in ('erhu', 'shawm', 'coranglais', 'solovoice') and sec > .7 and rng.random() < .5 or bow and style in ('ornate', 'air') and sec > .9 and rng.random() < .25:
                kw['slide'] = -float(rng.choice([1, 2])) * (.8 if bow else .6)
            if sus and sec > .6 and name in ('whistle', 'lowwhistle', 'panflute', 'fiddle_nv', 'psaltery', 'shawm', 'ocarina', 'portative'):
                kw['vib'] = .5
            grace = 0
            if (bow or pipe or name in ('accordion', 'concertina')) and style in ('reel', 'jig', 'air', 'ornate', 'polka', 'hornpipe', 'waltz') and sec > .16 and rng.random() < (.16 if again == 0 else .3) * (1 if t % 1 == 0 else .4):
                up = s.key.midi(step + 1, sc, 48) - s.key.midi(step, sc, 48)
                grace = min(.055 / s.beat, d * .3)
                s.put(stem, name, p + up, at + t, grace, v * .85, legato=joined)
                joined = True
            if style == 'ornate' and sec > .9 and rng.random() < .5:  # a turn at the end of a held note
                q = min(.13 / s.beat, d / 6)
                up = s.key.midi(step + 1, sc, 48) - s.key.midi(step, sc, 48)
                s.put(stem, name, p, at + t + grace, d - 2 * q - grace, v, legato=joined, **kw)
                s.put(stem, name, p + up, at + t + d - 2 * q, q, v * .8, legato=True)
                s.put(stem, name, p, at + t + d - q, q, v * .8, legato=True)
            elif again and not slow and d >= 1 and style in ('reel', 'jig', 'polka', 'hornpipe', 'run') and nxt - t <= d + .01 and rng.random() < .35 and s.m != 3:  # fill a long note the second time round
                up = s.key.midi(step + 1, sc, 48) - s.key.midi(step, sc, 48)
                a = d / 2 if s.m == 4 else 1
                s.put(stem, name, p, at + t + grace, a - grace, v, legato=joined)
                s.put(stem, name, p + up, at + t + a, (d - a) / 2, v * .85, legato=True)
                s.put(stem, name, p, at + t + a + (d - a) / 2, (d - a) / 2, v * .85, legato=True)
            else:
                if not sus and slow is False and sec > .55 and name in ('mandolin', 'dulcimer', 'balafon', 'marimba', 'xylo') and rng.random() < .6:  # roll the long ones
                    r = max(2, round(sec / .085))
                    for z in range(r):
                        s.put(stem, name, p, at + t + d * z / r, .4, v * (.95 if z == 0 else .55 + .25 * z / r))
                else:
                    ring = max(length, 1.5 / s.beat * .6) if not sus else length
                    use = SHORT[name] if name in SHORT and sec < .3 else name
                    if use == 'fiddle' and sec < .16 and rng.random() < .3:
                        use = 'fiddle_sp'
                    s.put(stem, use, p, at + t + grace, ring - grace, v, legato=joined and use == name, **kw)
            prev_end = t + d

    def counter(s, name, at, cb, dyn):
        """A slower line under or over the tune, moving by the smallest steps the chords allow."""
        lo, hi = LEAD_RANGE.get(name, s.banks.range(name))
        cur = (lo + hi) // 2 + int(s.rng.integers(-3, 4))
        t, last = at, -1
        for bar in cb:
            parts = bar if len(bar) > 1 else ([(bar[0][0], s.m / 2)] * 2 if s.m != 3 and s.rng.random() < .55 else bar)
            for c, d in parts:
                pool = [q for q in range(cur - 6, cur + 7) if q % 12 in c['pcs'] and lo <= q <= hi and q != last] or [cur]
                cur = min(pool, key=lambda q: abs(q - cur) + s.rng.random() * 3 - (1 if q % 12 == c['pcs'][1] else 0))
                s.put('counter', name, cur, t, d if s.banks.sustained(name) else d + 1, .62 * dyn + .15, legato=last >= 0 and s.banks.sustained(name))
                last = cur
                t += d

    # --- accompaniment
    def chords(s, stem, tok, at, cb, dyn, e, again):
        name, _, pat = tok.partition(':')
        pat = pat or 'strum'
        rng, m = s.rng, s.m
        lo, hi = s.banks.range(name)
        sus = s.banks.sustained(name)
        centre = {'banjo': 60, 'nylon': 55, 'steel': 55, 'mandolin': 67, 'lyre': 70, 'lyre_nail': 70, 'harp': 60, 'folkharp': 60, 'celesta': 79, 'glock': 88, 'harpsichord': 62, 'piano': 60, 'accordion': 62, 'concertina': 65,
                  'violins_pz': 70, 'violas_pz': 60, 'celli_pz': 50, 'marimba': 62, 'dulcimer': 67, 'musicbox': 79, 'kalimba': 70, 'handchimes': 74, 'vibes': 67, 'zither': 62, 'koto': 62, 'psaltery_pl': 78, 'strumstick': 62}.get(name, int(np.clip(62, lo + 6, hi - 6)))
        rows = {'strum': STRUM, 'pick': PICK, 'roll': ROLL}.get(pat)
        row = rows[m][rng.integers(len(rows[m]))] if rows else None
        prev, t = None, at
        for bi, bar in enumerate(cb):
            pos = 0.0
            for c, d in bar:
                four = pat in ('pick', 'roll', 'arp', 'bell', 'alberti')
                v3 = voice(c['pcs'], centre, prev, 3)
                prev = v3
                v4 = sorted(set([s.root(c, centre - 9)] + v3)) if pat in ('strum', 'pick', 'block', 'arp') else v3
                if row:
                    step = m / len(row)
                    for q, ch in enumerate(row):
                        tq = q * step
                        if ch == '.' or not pos <= tq < pos + d - 1e-6:
                            continue
                        if pat == 'strum':
                            notes = v4 if ch == 'D' else v4[-3:][::-1]
                            if e < .4 and ch == 'U':
                                continue
                            g = (.72 if ch == 'D' else .5) * dyn * (1.12 if q == 0 else 1)
                            gap = .011 / s.beat
                            for z, p in enumerate(notes):
                                s.put(stem, name, p, t + tq + z * gap, step * (4 if sus else 6), g * rng.uniform(.85, 1.05) * (1 - .05 * z))
                        else:
                            z = int(ch)
                            seq = v4 if pat == 'pick' else v3 + [v3[0] + 12]
                            p = (seq + [seq[0] + 12])[min(z, len(seq))]
                            s.put(stem, name, p, t + tq, 2.2 / s.beat * .5, (.72 if q % 4 == 0 else .5) * dyn * rng.uniform(.9, 1.1))
                elif pat == 'chop':  # off-beats
                    beats = [1, 3] if m == 4 else [1, 2] if m == 3 else [2, 5]
                    if m == 4 and s.t['style'] in ('polka', 'reel') and s.t['bpm'] < 150:
                        beats = [.5, 1.5, 2.5, 3.5]
                    for b in beats:
                        if pos <= b < pos + d:
                            for z, p in enumerate(v3):
                                s.put(stem, name, p, t + b + z * .004, .3, .6 * dyn * rng.uniform(.9, 1.1))
                elif pat == 'arp':
                    seq = [s.root(c, centre - 14), v3[0], v3[1], v3[2], v3[0] + 12, v3[1] + 12]
                    seq = seq + seq[-2:0:-1]
                    st = 1 if m == 6 else .5 if s.beat < 1.05 else .25
                    for q in range(int(round(d / st))):
                        s.put(stem, name, seq[q % len(seq)], t + pos + q * st, 2.5 / s.beat, (.62 if q == 0 else .45) * dyn * rng.uniform(.88, 1.1))
                elif pat == 'alberti':
                    seq = [v3[0], v3[2], v3[1], v3[2]]
                    st = 1 if m == 6 else .5
                    for q in range(int(round(d / st))):
                        s.put(stem, name, seq[q % 4], t + pos + q * st, st * 1.1, (.6 if q % 4 == 0 else .45) * dyn)
                elif pat == 'tick':
                    st = 1 if m == 6 else .5
                    for q in range(int(round(d / st))):
                        s.put(stem, name, v3[[0, 2, 1, 2, 0, 1, 2, 1][(q + bi) % 8]], t + pos + q * st, .35, (.66 if q % 4 == 0 else .46) * dyn * rng.uniform(.9, 1.1))
                elif pat == 'block':
                    for z, p in enumerate(v4):
                        s.put(stem, name, p, t + pos + z * .012 / s.beat, d if sus else d + 2, .55 * dyn)
                    if not sus and e > .55 and d >= 3:
                        for z, p in enumerate(v3):
                            s.put(stem, name, p, t + pos + (2 if m == 4 else m - 1) + z * .01, 2, .4 * dyn)
                elif pat == 'bell':
                    for q in range(max(1, int(d // (1 if m != 6 else 1.5)))):
                        if rng.random() < .35 + .4 * e:
                            s.put(stem, name, v3[rng.integers(3)] + int(rng.choice([0, 12], p=[.7, .3])), t + pos + q * (1 if m != 6 else 1.5) + (.5 if rng.random() < .3 else 0), 4, rng.uniform(.4, .65) * dyn)
                elif pat == 'pluck':
                    if rng.random() < .8:
                        s.put(stem, name, s.root(c, centre - 7), t + pos, 4, .6 * dyn)
                    for b in ([1.5, 2, 3] if m == 4 else [1, 2] if m == 3 else [2, 3, 5]):
                        if pos <= b < pos + d and rng.random() < .25 + .4 * e:
                            s.put(stem, name, v3[rng.integers(3)], t + b, 3, rng.uniform(.4, .62) * dyn)
                elif pat == 'stab':
                    for b in ([0, 1.5, 3] if m == 4 else [0, 2] if m == 3 else [0, 3]):
                        if pos <= b < pos + d:
                            for p in v3:
                                s.put(stem, name, p, t + b, .3, .7 * dyn)
                pos += d
            t += m

    def bass(s, tok, at, cb, dyn, e):
        name, _, pat = tok.partition(':')
        pat = pat or 'one'
        m, rng, t = s.m, s.rng, at
        near = {'upbass': 35, 'tuba': 36, 'cello_pz': 43, 'celli_pz': 43, 'basses_pz': 34, 'basses': 32, 'basses_st': 32, 'bassoon': 42, 'contrabassoon': 32, 'bassclarinet': 42, 'nylon': 45, 'celli': 40, 'celli_st': 40, 'piano': 38, 'trombones': 44, 'organ': 38, 'marimba': 42, 'harp': 40, 'cello': 40}.get(name, 38)
        for bi, bar in enumerate(cb):
            pos = 0.0
            nextroot = s.root(cb[(bi + 1) % len(cb)][0][0], near)
            for c, d in bar:
                r, f = s.root(c, near), s.fifth(c, near)
                th = min((q for q in range(near - 7, near + 9) if q % 12 == c['pcs'][1]), key=lambda q: abs(q - r - 4))
                h = lambda b, p, l, v: s.put('bass', name, p, t + pos + b, l, v * dyn * rng.uniform(.93, 1.05))
                if pat == 'two':
                    if m == 4:
                        h(0, r, 1.6, .85)
                        if d > 2:
                            h(2, f, 1.4, .7)
                            if e > .7 and rng.random() < .4:
                                h(3.5, nextroot + int(rng.choice([-2, 2])), .5, .55)
                    elif m == 3:
                        h(0, r if bi % 2 == 0 else f, 2, .85)
                    else:
                        h(0, r, 2, .85)
                        if d > 3:
                            h(3, f, 2, .7)
                elif pat == 'walk':
                    line = [r, th, f, th] if rng.random() < .5 else [r, r + (2 if r + 2 != f else 0), th, f]
                    n = int(d) if m != 6 else 2
                    for q in range(n):
                        p = line[q % 4] if q < n - 1 or n < 3 else nextroot + int(rng.choice([-1, 1, 2, -2]))
                        h(q * (1 if m != 6 else 3), p, .95 if m != 6 else 2, .8 if q % 2 == 0 else .66)
                elif pat in ('drive', 'gallop'):
                    row = 'X.x.x.X.x.x.X.x.' if pat == 'drive' and m == 4 else 'X.xxX.xxX.xxX.xx' if m == 4 else 'X.x.x.x.X.x.' if m == 3 else 'XxxXxx' if pat == 'drive' else 'X.xX.x'
                    st = m / len(row)
                    for q, ch in enumerate(row):
                        if ch != '.' and pos <= q * st < pos + d:
                            s.put('bass', name, r, t + q * st, st * 1.5, VEL[ch] * dyn)
                elif pat == 'pulse':
                    for q in range(int(d if m != 6 else d / 3)):
                        h(q * (1 if m != 6 else 3), r, .8, .8 if q == 0 else .6)
                elif pat == 'oom':
                    for q, b in enumerate([0, 2] if m == 4 else [0] if m == 3 else [0, 3]):
                        if pos <= b < pos + d:
                            s.put('bass', name, r if q == 0 else f, t + b, .6, .8 * dyn)
                elif pat == 'slow':
                    if bi % 2 == 0 or r != getattr(s, '_lastr', None):
                        h(0, r, d + (m if bi % 2 == 0 and bi + 1 < len(cb) and cb[bi + 1][0][0]['root'] == c['root'] else 0), .7)
                    s._lastr = r
                else:
                    h(0, r, d, .75)
                pos += d
            t += m

    def pad(s, stem, tok, at, cb, dyn, e, bars):
        name, _, how = tok.partition(':')
        if name in DRONES:
            t = at
            while t < at + bars * s.m - .01:
                d = min(2 * s.m, at + bars * s.m - t)
                c = {'root': (s.key.tonic + s.trans) % 12, 'pcs': [0, 0, (s.key.tonic + 7 + s.trans) % 12]}
                for nm, w in DRONES[name]:
                    near = {'fiddle_nv': 57, 'cello': 40, 'viola': 52, 'men': 48, 'basses': 32, 'celli': 40, 'portative': 48, 'accordion': 52, 'organ': 40}[nm]
                    s.put(stem, nm, s.root(c, near) if w == 'r' else s.root(c, near) + 7, t, d, .5 * dyn + .12)
                t += d
            return
        band = PADS.get(name) or [(name, 0, 0), (name, 0, 1), (name, 0, 2)]
        prev, t = None, at
        for bi, bar in enumerate(cb):
            pos = 0.
            for c, d in bar:
                same = bi and len(bar) == 1 and cb[bi - 1][-1][0]['root'] == c['root'] and d * s.beat < 2.2 and how == ''
                v = voice(c['pcs'], 64, prev, 3)
                prev = v
                for nm, near, w in band:
                    if w == 'r':
                        p = s.root(c, near)
                    elif w == 'f':
                        p = s.fifth(c, near)
                    else:
                        near = near or int(np.clip(64, *[q + z for q, z in zip(s.banks.range(nm), (6, -6))]))
                        p = min((q for q in range(near - 9, near + 10) if q % 12 == v[w] % 12), key=lambda q: abs(q - near))
                    if how == 'hits' or (how == 'pulse'):
                        row = {4: 'X..X..X.', 3: 'X..X..', 6: 'X..X..'}[s.m] if how == 'hits' else {4: 'XxXx', 3: 'Xxx', 6: 'X.xX.x'}[s.m]
                        st = s.m / len(row)
                        for q, ch in enumerate(row):
                            if ch != '.' and pos <= q * st < pos + d:
                                s.put(stem, SHORT.get(nm, nm), p, t + q * st, st * 1.6, VEL[ch] * dyn)
                    elif how == 'hymn' and s.m == 4 and d == 4:
                        for q, dd in ((0, 2), (2, 1), (3, 1)) if bi % 2 == 0 else ((0, 2), (2, 2)):
                            s.put(stem, nm, p, t + q, dd, .6 * dyn, legato=q > 0)
                    elif not same:
                        hold = d
                        if how == '' and len(bar) == 1:
                            k = bi + 1
                            while k < len(cb) and len(cb[k]) == 1 and cb[k][0][0]['root'] == c['root'] and cb[k][0][1] * s.beat < 2.2 and hold * s.beat < 4.5:
                                hold += s.m
                                k += 1
                        s.put(stem, nm, p, t + pos, hold, .6 * dyn, legato=bi > 0)
                pos += d
            t += s.m

    def ostinato(s, stem, tok, at, cb, dyn, e, i):
        name, _, pat = tok.partition(':')
        pat = pat or 'drive'
        m, rng = s.m, s.rng
        near = {'celli_st': 46, 'basses_st': 34, 'violas_st': 57, 'violins_st': 69, 'violins2_st': 64, 'violins_pz': 69, 'violas_pz': 58, 'celli_pz': 46, 'trombones_st': 46, 'horns_st': 55, 'fiddle_sp': 67, 'marimba': 57, 'piano': 45, 'harp': 60, 'xylo': 76, 'bassoon': 45, 'bassclarinet': 43, 'nylon': 50, 'dulcimer': 62, 'lyre_nail': 66, 'harpsichord': 57}.get(name, 57)
        if not hasattr(s, '_ost'):
            s._ost = {}
        if tok not in s._ost:
            rows = OST[m]
            row = rows[rng.integers(len(rows))]
            if pat == 'race':
                row = 'XxxxXxxxXxxxXxxx' if m == 4 else 'XxxxXxxxXxxx' if m == 3 else 'XxxxxxXxxxxx'
            elif pat == 'gallop':
                row = 'X.xxX.xxX.xxX.xx' if m == 4 else 'X.xxX.xxX.xx' if m == 3 else 'X.xX.x'
            elif pat == 'pulse':
                row = 'XxXx' if m == 4 else 'Xxx' if m == 3 else 'X..x..'
            elif pat in ('creep', 'tick'):
                row = 'X.x.x.x.x.x.x.x.' if m == 4 else 'X.x.x.' if m == 3 else 'XxxXxx'
            fig = {'race': [0, 1, 2, 1, 3, 2, 1, 2], 'tick': [0, 2, 1, 2, 3, 2, 1, 2], 'creep': [0, 0, 'n', 0, 0, 1, 'n', 0]}.get(pat) or [[0, 0, 1, 0, 0, 2, 0, 1], [0, 0, 0, 1, 0, 0, 2, 1], [0, 3, 2, 3, 0, 3, 1, 3], [0, 0, 2, 1, 0, 0, 1, 2]][rng.integers(4)]
            s._ost[tok] = (row, fig)
        row, fig = s._ost[tok]
        st, t = m / len(row), at
        for bar in cb:
            pos, k = 0., 0
            for c, d in bar:
                r = s.root(c, near)
                pool = sorted(q for q in range(r, r + 13) if q % 12 in c['pcs'])
                for q, ch in enumerate(row):
                    if ch == '.' or not pos <= q * st < pos + d:
                        continue
                    z = fig[k % len(fig)]
                    p = r + 1 if z == 'n' else pool[min(z, len(pool) - 1)]
                    s.put(stem, name, p, t + q * st, st * .9, (VEL[ch] + (.12 if q == 0 else 0)) * dyn * rng.uniform(.9, 1.05))
                    k += 1
                pos += d
            t += m

    # --- drums and colour
    def drums(s, stem, tok, at, cb, dyn, e, bars, fill):
        name, _, force = tok.partition(':')
        rng, m = s.rng, s.m
        kit = G[name].get(m) or G['frame'][m]
        for h, light, full in kit:
            row = full if (e > .62 and force != 'light') or force == 'full' else light
            if not row:
                continue
            opts = row.split('|')
            for b in range(bars):
                pat = opts[b % len(opts)]
                st = m / len(pat)
                cut = m * .5 if fill and b == bars - 1 and full else 99
                for q, ch in enumerate(pat):
                    if ch != '.' and q * st < cut and not (ch == 'o' and rng.random() < .08):
                        s.drum(stem, h, at + b * m + q * st, VEL[ch] * dyn * rng.uniform(.88, 1.06), cb[min(b, len(cb) - 1)][0][0])
        if fill and e > .4 and name not in ('heart', 'low', 'clock', 'sleigh', 'far', 'clop'):
            two = [q[0] for q in kit if q[2]][:3]
            t0 = at + (bars - 1) * m + m * .5
            n = {4: 8, 3: 6, 6: 6}[m]
            st = m * .5 / n
            for q in range(n):
                if q % 2 == 0 or rng.random() < .6 + .3 * e:
                    s.drum(stem, two[(q // 2 + (rng.random() < .3)) % len(two)], t0 + q * st, (.4 + .5 * q / n) * dyn, cb[-1][0][0])

    def drum(s, stem, h, t, v, chord):
        h, _, p = h.partition('@')
        s.hit(stem, h, t, float(np.clip(v, .05, 1)), (s.root(chord, 48) if p == 'r' else int(p)) if p else None)

    def calls(s, at, cb, dyn):
        r = s.root(cb[0][0][0], 53)
        f = r + 7
        for t, d, p in ((0, 1.5, r), (1.5, .5, r), (2, 2, f)) if s.m == 4 else ((0, 2, r), (2, 1, f)) if s.m == 3 else ((0, 2, r), (2, 1, r), (3, 3, f)):
            s.put('extra', 'horns', p, at + s.m + t, d, .8)

    def extras(s, X, at, cb, dyn, e, bars, i, nxt, first):
        rng, m, end = s.rng, s.m, at + bars * s.m
        rise = nxt > e + .08 or nxt > .9
        c0 = cb[0][0][0]
        if e > .8:
            if 'crash' in X:
                s.hit('extra', 'crash', at, .8)
                s.hit('drums', 'bigdrum', at, 1.)
            if 'gong' in X:
                s.hit('bells', 'tamtam', at, .7)
        elif 'gong' in X and (first or i % 2 == 0):
            s.hit('bells', 'gong', at, .6)
        if 'swell' in X and rise:
            secs = 1.9
            s.hit('extra', 'cym_swell', max(0, end - secs / s.beat), .7)
        if 'roll' in X and rise:
            d = min(2., m)
            s.put('extra', 'timpani_roll', s.root(cb[-1][-1][0], 48), end - d, d, .8)
        if 'runs' in X and rise and bars == 8:  # the strings rush up into the next section
            sc = cb[-1][-1][0]['scale']
            n = 8
            top = s.key.midi(7, sc, 62)
            for q in range(n):
                p = s.key.midi(q, sc, 62) + s.trans
                s.put('extra', 'violins_st', p, end - (n - q) * (.25 if m != 6 else .5), .25, .5 + .05 * q)
                s.put('extra', 'violins2_st', p - 12, end - (n - q) * (.25 if m != 6 else .5), .25, .4 + .05 * q)
        if 'bells' in X and (e > .55 or first):
            for b in range(0, bars, 4 if e < .85 else 2):
                s.put('bells', 'chimes', s.root(cb[b][0][0], 64), at + b * m, 5, .6 * dyn)
        if 'toll' in X:
            s.put('bells', 'chimes', s.root(c0, 54), at, 6, .7)
        if 'belltree' in X and (rise or first):
            s.hit('bells', 'belltree', at, .6)
        if 'gliss' in X and rise:
            sc = cb[-1][-1][0]['scale']
            for q in range(18):
                s.put('extra', 'harp', s.key.midi(q, sc, 46) + s.trans, end - (18 - q) * .06 / s.beat, 3, .35 + .025 * q)
        if 'triangle' in X and e > .5:
            for b in range(bars):
                s.hit('bells', 'triangle', at + b * m + (m / 2 if b % 2 else 0), .5 * dyn)
        if 'claps' in X and e > .8:
            for b in range(bars):
                for q in ((1, 3) if m == 4 else (1, 2) if m == 3 else (3,)):
                    s.hit('drums2', 'clap', at + b * m + q, .8)
        if 'stabs' in X and e > .72:
            row = [(0, 1.), (1.5, .7), (3, .85)] if m == 4 else [(0, 1.), (1.5, .8)] if m == 3 else [(0, 1.), (3, .8)]
            for b in range(0, bars, 2):
                c = cb[b][0][0]
                for q, v in row:
                    for nm, near in (('trombones_st', 46), ('trombones_st', 53), ('horns_st', 58), ('trumpets_st', 65)):
                        s.put('extra', nm, min((p for p in range(near - 6, near + 7) if p % 12 in c['pcs']), key=lambda p: abs(p - near)), at + b * m + q, .5, v * dyn)
        if 'answers' in X and e > .5:  # horns reply in the gaps
            for b in range(1, bars, 2):
                r = s.root(cb[b][-1][0], 55)
                for q, (dt, d) in enumerate([(m / 2, m / 4), (m * .75, m / 4)]):
                    s.put('extra', 'horns' if e > .75 else 'horns_soft', r if q == 0 else r + 7, at + b * m + dt, d, .7 * dyn)
        if 'bow' in X and (first or rng.random() < .6):
            s.hit('bells', 'cym_bow', at + rng.integers(0, 3) * m, .5)
        if 'drips' in X:
            for _ in range(int(2 + 5 * rng.random())):
                s.put('bells', str(rng.choice(['marimba', 'vibes', 'celesta'])), int(rng.choice([74, 79, 81, 86])) // 12 * 12 + int(rng.choice(c0['pcs'])), at + rng.random() * bars * m, 2, rng.uniform(.25, .5))
        if 'sparkle' in X and e > .4:
            for b in range(0, bars):
                if rng.random() < .6:
                    c = cb[b][0][0]
                    for q in range(3):
                        s.put('bells', 'celesta', 84 + (c['pcs'][q] - 84) % 12, at + b * m + 1 + q * .25, 2, .45 * dyn)
        if 'snap' in X and rng.random() < .7:
            for p in s_low(cb[-1][-1][0], s.key.tonic):
                s.put('extra', 'celli_pz', p, at + int(rng.integers(3, max(4, bars))) * m + m / 2, 1, 1.)
        if 'chant' in X and e > .7:  # the choir hammers short chords
            row = {4: 'X.xX..X.', 3: 'X.X.x.', 6: 'X.xX..'}[m]
            st = m / len(row)
            for b in range(bars):
                c = cb[b][0][0]
                for q, ch in enumerate(row):
                    if ch != '.':
                        for nm, near in (('men', 50), ('men', 57), ('men', 62), ('women', 69), ('women', 74)):
                            s.put('pad2', nm, min((p for p in range(near - 6, near + 7) if p % 12 in c['pcs']), key=lambda p: abs(p - near)), at + b * m + q * st, st * 1.4, VEL[ch] * dyn)

    def ending(s, at, c):
        P, m = s.t['parts'], s.m
        c = {**c, 'root': (c['root'] + s.trans) % 12, 'pcs': [(p + s.trans) % 12 for p in c['pcs']]}
        hold = 1.6 * m if m != 4 else 5
        names = [q.split(':')[0] for q in P.get('C', [])[:1]]
        for name in names:
            for z, p in enumerate(voice(c['pcs'], 62, None, 3)):
                s.put('chords', name, p, at + z * .02, hold, .7)
        for tok in P.get('P', [])[:2]:
            nm = tok.split(':')[0]
            for inst, near, w in PADS.get(nm, []):
                s.put('pad', inst, s.root(c, near) if w == 'r' else s.fifth(c, near) if w == 'f' else min((p for p in range(near - 6, near + 7) if p % 12 == c['pcs'][w]), key=lambda p: abs(p - near)), at, hold, .7)
        if P.get('B'):
            s.put('bass', P['B'][0].split(':')[0], s.root(c, 36), at, hold, .8)
        if P.get('L'):
            name = P['L'][0].split('+')[0]
            lo, hi = LEAD_RANGE.get(name, s.banks.range(name))
            s.put('lead', name, s.root(c, (lo + hi) // 2), at, hold, .7)
        if P.get('D') and s.sections[-1][1] > .6 and s.set[3] != 'dread':
            for h, _, full in (G[P['D'][0].split(':')[0]].get(m) or G['frame'][m])[:2]:
                s.drum('drums', h, at, .9, c)
        if s.heavy:
            for nm, near in (('basses_st', 32), ('celli_st', 44), ('trombones', 46), ('horns', 57), ('timpani', 48)):
                s.put('extra', nm, s.root(c, near), at, 3, .9)
            s.hit('extra', 'crash', at, .8)

    # --- time: swing, a little breathing, slowing into the last bar
    def clock(s):
        slow = s.t['style'] in ('air', 'ornate', 'chant', 'sparse', 'waltz') or s.set[3] in ('quiet', 'rise')
        g = np.arange(0, s.end + 24, .25)
        bpb = np.full(len(g), s.beat)
        if slow:
            bpb *= 1 + .025 * np.sin(2 * np.pi * g / (s.m * 4) - 1.2)
        for q in range(len(g)):
            if g[q] >= s.at_end - s.m * 1.5:
                bpb[q] *= 1 + (.22 if slow or not s.heavy else .07) * min(1, (g[q] - s.at_end + s.m * 1.5) / (s.m * 1.5))
        T = np.concatenate([[0], np.cumsum(bpb[:-1] * .25)])
        sw = {'hornpipe': .0, 'stroll': .07}.get(s.t['style'], 0) if s.m != 6 else 0
        if 'swing' in s.t['opts']:
            sw = .13

        def f(b):
            if sw and abs(b % 1 - .5) < .01:
                b += sw
            return float(np.interp(b, g, T))
        return f


def s_low(c, tonic):
    return [36 + (c['root'] - 36) % 12, 43 + (c['pcs'][2] - 43) % 12]


def render(t, banks, out):
    t0 = time.time()
    if t['style'] == 'suite':  # the long pieces
        from suite import Suite
        s = Suite(t, banks)
    elif t['style'] == 'drums':  # the drums in front
        from drumming import Drumming
        s = Drumming(t, banks)
    else:
        s = Song(t, banks)
    rng = np.random.default_rng(1)
    clock = s.clock()
    rname, wet, target, _ = s.set
    tail = ROOMS[rname][0] * 1.1 + 1.2
    n = int((clock(s.end) + tail + 1.0) * SR)
    dry = np.zeros((n, 2), 'f4')
    send = np.zeros((n, 2), 'f4')
    report = {}
    lead_db = None
    last = {}
    for stem in sorted(s.ev, key=lambda q: q != 'lead'):
        buf = np.zeros((n, 2), 'f4')
        small = np.zeros((n, 2), 'f4')  # what is taken off again once the group's loudness is set
        for tb, d, name, midi, v, k in s.ev[stem]:
            seat = k.get('pan')
            k = {a: b for a, b in k.items() if a != 'pan'}
            tt = max(0, clock(tb) + .15 + rng.normal(0, .004 if stem.startswith(('drum', 'ost', 'bass')) else .007))
            if d == 99:
                data, groups, keys, _ = banks.get(name)
                if midi:
                    y, run = note(banks, rng, name, midi, 99, v, last=last)
                else:
                    g = groups[0]
                    i = rng.integers(len(g))
                    if len(g) > 1 and last.get(name) == i:
                        i = (i + 1) % len(g)
                    last[name] = i
                    y, run = soften(np.asarray(data[g[i][1]: g[i][1] + g[i][2]], 'f4') / 32767, v) * v ** 1.3, 0
            else:
                y, run = note(banks, rng, name, midi, max(.03, clock(tb + d) - clock(tb)), v, last=last, **k)
            pan = PAN.get(name, PAN.get(name.rsplit('_', 1)[0], 0)) * .8 + (.22 if stem in ('lead2', 'harm') else 0) if seat is None else seat
            add(buf, y, tt - run, 1., pan)
            if name in SMALL:
                add(small, y, tt - run, 1 - 10 ** (SMALL[name] / 20), pan)
        if stem in getattr(s, 'punch', ()):  # hold the peaks down, so that the drums can be loud
            from amp import eq, squash
            buf = eq(buf, ('low', 95, .7, -4), ('peak', 280, .8, -3), ('peak', 1800, .7, 5), ('high', 4000, .7, 10)).astype('f4')  # more stick, less rumble
            buf = buf + squash(buf, float(np.sqrt((buf ** 2).mean())) * 1.5, 4, .003, .08) * 1.2
            top = float(np.sqrt((buf ** 2).mean())) * 5
            buf = np.tanh(buf / top) * top
        db = loudness(buf, quick=True)
        if db < -90:
            continue
        lv = {**LEVEL, **(HEAVY if s.heavy or t['set'] == 'skirmish' and stem.startswith('drum') else {}), **getattr(s, 'levels', {})}[stem]
        if stem == 'lead' and 'L' in t['parts']:
            lead_db = db
        gain = 10 ** ((-20 + lv - db) / 20)
        report[stem] = round(db, 1)
        buf = (buf - small) * gain
        if stem in getattr(s, 'stands', ()):
            buf = s.far_wall(buf, stem)
        dry += buf
        send += buf * {'drums': .55, 'drums2': .6, 'bass': .45, 'pad': 1.25, 'pad2': 1.25, 'bells': 1.5, 'lead': 1.0, 'extra': 1.1}.get(stem, .9)
    ir = room(rname)
    w = np.stack([fftconvolve(send[:, c], ir[:, c])[:n] for c in (0, 1)], 1).astype('f4')
    x = master(dry + wet * w, target)
    f = int(1.2 * SR)
    x[-f:] *= np.linspace(1, 0, f)[:, None] ** 1.5
    path = f"{out}/{t['set']}/{t['slug']}.ogg"
    os.makedirs(os.path.dirname(path), exist_ok=True)
    p = subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'libopus', '-b:a', '128k', '-metadata', f"title={t['title']}", path], input=x.astype('f4').tobytes(), capture_output=True)
    if p.returncode:
        raise RuntimeError(p.stderr.decode()[:300])
    env = np.sqrt((x[: n // SR * SR].reshape(-1, SR * 2) ** 2).mean(1))
    quiet = int((env[2:-6] < 10 ** (-48 / 20)).sum())
    return {'title': t['title'], 'set': t['set'], 'slug': t['slug'], 'seconds': round(n / SR, 1), 'lufs': round(loudness(x), 1), 'peak': round(float(np.abs(x).max()), 2), 'silent': quiet, 'notes': sum(map(len, s.ev.values())), 'took': round(time.time() - t0, 1), 'stems': report}


PLAIN = {'fiddle_nv': 'fiddle', 'fiddle_sp': 'fiddle', 'nylon': 'guitar', 'steel': 'guitar', 'lyre_nail': 'lyre', 'strumstick': 'lute', 'upbass': 'double bass', 'whistle': 'tin whistle', 'lowwhistle': 'low whistle',
         'altoflute': 'flute', 'panflute': 'pan pipes', 'recorder': 'recorder', 'soprecorder': 'recorder', 'tenrecorder': 'recorder', 'bassrecorder': 'recorder', 'coranglais': 'cor anglais', 'bassclarinet': 'bass clarinet',
         'contrabassoon': 'low bassoon', 'horn': 'horns', 'horns_soft': 'horns', 'women': "women's choir", 'men': "men's choir", 'solovoice': 'solo voice', 'ooh': 'humming voices', 'accordion': 'squeezebox', 'pipes': 'bagpipes',
         'erhu': 'two-string fiddle', 'folkharp': 'folk harp', 'dulcimer': 'hammered dulcimer', 'glock': 'chimes', 'xylo': 'xylophone', 'musicbox': 'music box', 'handchimes': 'handbells', 'glass': 'glass harmonica', 'vibes': 'vibraphone',
         'vibes_bow': 'vibraphone', 'celli': 'cellos', 'trumpet': 'trumpet', 'portative': 'small organ', 'balafon': 'marimba', 'koto': 'zither', 'violins_pz': 'plucked strings', 'violas_pz': 'plucked strings', 'celli_pz': 'plucked cellos'}
DRUMS = {'bodhran': 'hand drum', 'frame': 'frame drum', 'darbuka': 'desert hand drums', 'saidi': 'desert hand drums', 'stomp': 'stomps and claps', 'cajon': 'box drum', 'spoons': 'spoons', 'tamb': 'tambourine', 'march': 'field drum',
         'war': 'war drums', 'taiko': 'war drums', 'gallop': 'war drums', 'toms': 'deep drums', 'tribal': 'hand drums', 'conga': 'hand drums', 'wood': 'wooden percussion', 'anvil': 'anvils', 'metal': 'metal percussion', 'timp': 'kettledrums',
         'timpslow': 'kettledrums', 'snare': 'snare drum', 'castanets': 'castanets', 'sleigh': 'sleigh bells'}


def about(t):
    """Who plays, in plain words."""
    P, names = t['parts'], []
    for tok in ['+'.join(P.get('L', []))] + P.get('C', [])[:2]:
        names += [PLAIN.get(n, n) for n in tok.split(':')[0].split('+') if n]
    names += [w for k, w in (('choir', 'choir'), ('ladies', "women's choir"), ('monks', "men's choir"), ('greatorgan', 'great organ'), ('organ', 'organ'), ('brass', 'brass'), ('strings', 'strings')) if k in [p.split(':')[0] for p in P.get('P', [])]]
    names += [DRUMS[d.split(':')[0]] for d in P.get('D', []) if d.split(':')[0] in DRUMS][:2]
    return ', '.join(list(dict.fromkeys(names))[:7])


def pace(t):
    b = t['bpm']
    speed = 'very slow' if b < 64 else 'slow' if b < 82 else 'steady' if b < 106 else 'brisk' if b < 126 else 'fast' if b < 138 else 'frantic'
    return [speed, {'skirmish': 'light fight', 'combat': 'hard fight', 'boss': 'huge'}.get(t['set'], 'very quiet' if SETS[t['set']][3] == 'quiet' else 'dark' if SETS[t['set']][3] == 'dread' else 'full' if 'crash' in t['parts'].get('X', []) else 'gentle' if 'D' not in t['parts'] else 'lively' if b >= 100 else 'easy')]


def seconds(f):
    return float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], capture_output=True, text=True, check=True).stdout)


def manifest(out):
    """music.json: what the app reads. Only tracks whose file is there."""
    sets = {}
    for t in parse():
        f = f"{out}/{t['set']}/{t['slug']}.ogg"
        if not os.path.exists(f):
            print('missing', t['set'], t['title'])
            continue
        s = sets.setdefault(t['set'], {'name': t['set'], 'use': t['use'], 'tracks': []})
        s['tracks'].append({'slug': t['slug'], 'title': t['title'], 'about': about(t), 'tags': pace(t) + t['tags'], 'seconds': round(seconds(f))})
    import metal  # the power metal set has a composer of its own
    for t in metal.parse():
        f = f"{out}/{metal.SET}/{t['slug']}.ogg"
        if not os.path.exists(f):
            print('missing', metal.SET, t['title'])
            continue
        s = sets.setdefault(metal.SET, {'name': metal.SET, 'use': metal.USE, 'tracks': []})
        s['tracks'].append(metal.entry(t, seconds(f)))
    order = sorted(sets.values(), key=lambda s: list(sets).index('boss' if s['name'] == metal.SET and 'boss' in sets else s['name']))  # beside the boss music
    json.dump({'schemaVersion': 1, 'sets': order}, open(f'{out}/music.json', 'w', encoding='utf8'), indent=1, ensure_ascii=False)


_banks = None


def work(a):
    global _banks
    t, folder, out = a
    _banks = _banks or Banks(folder)
    try:
        return render(t, _banks, out)
    except Exception as e:
        import traceback
        return {'title': t['title'], 'set': t['set'], 'error': repr(e), 'where': traceback.format_exc()[-700:]}


if __name__ == '__main__':
    args = sys.argv[1:]
    jobs = int(args.pop(args.index('--jobs') + 1)) if '--jobs' in args else 4
    args = [a for a in args if a != '--jobs']
    if args[0] == 'manifest':
        sys.exit(manifest(args[1]))
    folder, out, only = args[0], args[1], args[2:]
    todo = [t for t in parse() if not only or t['set'] in only or t['title'] in only]
    with ProcessPoolExecutor(jobs) as ex:
        for r in ex.map(work, [(t, folder, out) for t in todo]):
            print(json.dumps(r), flush=True)
