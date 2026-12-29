"""The long pieces, arranged by hand instead of by the shapes in compose.py: a story in movements built on another track's tunes.
A line in tracks.txt with the style `suite` comes here; its other parts only describe it."""
import numpy as np
import compose as C
from theory import Key

FROM = {'Requiem for Seven Dark Cellos': 'Seven Dark Cellos'}
SEVEN = [(38, -.55), (45, .5), (50, -.3), (54, .3), (59, -.75), (63, .75), (67, 0.)]  # where each cello plays, and where it sits


class Suite(C.Song):
    """Seven cellos gather around one, ride into the fight, lose, mourn, and rise with everybody."""
    room = ('big', .42, -16.5, 'epic')
    levels = {'alone': -1.5, 'solo': -.5, 'ride': .5, 'tutti': 1.5, 'tutti2': -1, 'voices': -1, 'choir': -7.5, 'seven': -3, 'pad': -6.5, 'organ': -8.5, 'harp': -7, 'counter': -4.5, 'ost': -6, 'ost2': -8, 'bass': -5, 'drums': -3, 'drums2': -6.5, 'extra': -5, 'bells': -10}

    def write(s):
        s.set = s.room
        src = next(t for t in C.parse() if t['title'] == FROM[s.t['title']])
        song = C.Song(src, s.banks)
        s.key = song.key
        s.tunes = song.tunes[:3]
        s.trans, s.tempo, s.sections, s.at = 0, [], [], 0.
        A, B, D = 0, 1, 2
        # 1. One cello, alone in the dark.
        at = s.go(8, 56, 58, .3)
        s.solo(A, at, .3)
        s.put('pad', 'celli', 38, at, 16, .3)
        s.pad('pad', 'warm', at + 16, s.bars(A, 4, 8), .42, .3, 4)
        # 2. The others join it, one a bar.
        at = s.go(8, 60, 70, .45)
        s.solo(D, at, .45, 12)
        s.seven(D, at, lambda b: b + 1, .4, .72)
        # 3. The blood rises.
        at = s.go(4, 76, 118, .6)
        dm = [[(s.key.chord(c), 4.)] for c in ('1', '6', '4', '5M')]
        for b in range(4):  # each bar more urgent than the last
            v = (.6, .72, .86, 1.)[b]
            s.chords('ost2', 'celli_pz:tick', at + 4 * b, dm[b:b + 1], v, .5, 0)
            s.ostinato('ost', 'celli_st:race' if b > 1 else 'celli_st:pulse', at + 4 * b, dm[b:b + 1], v, .6, 0)
            s.pad('pad', 'lowtrem', at + 4 * b, dm[b:b + 1], v, .6, 1)
            s.put('drums2', 'timpani', 50 if b < 3 else 45, at + 4 * b, 2, .5 * v + .3)
        s.hit('extra', 'cym_swell', at + 11.2, .9)
        s.put('extra', 'timpani_roll', 45, at + 12, 4, .8)
        # 4. The fight, as they first played it.
        for i, (k, e) in enumerate(((A, .72), (A, .84), (B, .82), (A, .93))):
            at = s.go(8, 118, 118, e)
            cb, dyn = s.bars(k), .55 + .45 * e
            s.tune(k, at, 'solo' if i in (0, 2) else 'ride', [('cello', 12)] if i in (0, 2) else [('celli', 12), ('cello', 0)], .88)
            s.chords('ost2', 'celli_pz:tick', at, cb, dyn, e, i)
            s.bass('celli_st:drive', at, cb, dyn, e)
            s.ostinato('ost', 'celli_st:race', at, cb, dyn, e, i)
            if i:
                s.ostinato('ost2', 'violas_st:drive', at, cb, dyn, e, i)
                s.counter('viola', at, cb, dyn)
            s.pad('pad', 'lowtrem' if i < 2 else 'strings', at, cb, dyn, e, 8)
            s.drums('drums', 'taiko', at, cb, dyn, e, 8, i % 2 == 1)
            s.extras(['stabs', 'swell', 'crash'] if i == 3 else ['swell'], at, cb, dyn, e, 8, i, 1. if i % 2 else 0, False)
        # 5. More of them than there are of us.
        for i, (k, e) in enumerate(((D, .92), (B, 1.))):
            at = s.go(8, 122, 126, e)
            cb = s.bars(k)
            s.tune(k, at, 'ride', [('violins', 24), ('celli', 12), ('horns', 12)] if i else [('trombones', 0), ('celli', 12), ('violas', 12)], .95)
            s.bass('basses_st:drive', at, cb, 1., e)
            s.ostinato('ost', 'celli_st:race', at, cb, 1., e, i)
            s.ostinato('ost2', 'violins2_st:race', at, cb, .95, e, i)
            s.pad('pad', 'brass', at, cb, .95, e, 8)
            s.drums('drums', 'taiko', at, cb, 1., e, 8, i == 0)
            s.drums('drums2', 'timp', at, cb, 1., e, 8, False)
            s.extras(['stabs', 'swell', 'crash', 'roll'], at, cb, 1., e, 8, i, 1., False)
        end = s.at  # cut off in the middle of a breath
        for nm, p in (('basses_st', 33), ('celli_st', 45), ('trombones_st', 45), ('timpani', 45)):
            s.put('extra', nm, p, end, 1, 1.)
        s.hit('extra', 'crash', end, .9)
        s.hit('bells', 'tamtam', end, .9)
        s.go(1, 58, 54, 0)
        # 6. What it cost.
        at = s.go(8, 50, 54, .35)
        cb = s.bars(B)
        s.solo(B, at, .42, 12)
        s.chords('harp', 'harp:arp', at, cb, .55, .4, 0)
        s.pad('pad', 'warm', at + 8, cb[2:], .45, .4, 6)
        at = s.go(8, 54, 58, .5)
        cb = s.bars(A)
        s.tune(A, at, 'voices', [('women', 24)], .62)
        s.counter('cello', at, cb, .75)
        s.chords('harp', 'harp:arp', at, cb, .7, .5, 1)
        s.pad('choir', 'men', at, cb, .55, .5, 8)
        s.pad('pad', 'low', at, cb, .55, .5, 8)
        # 7. They stand up again.
        at = s.go(8, 60, 84, .7)
        cb = s.bars(D)
        for h, names in enumerate(([('celli', 12)], [('celli', 12), ('violas', 12), ('violins', 24), ('horns', 12)])):
            s.tune(D, at + 16 * h, 'tutti', names, .6 + .3 * h, bars=(4 * h, 4 * h + 4))
        s.seven(D, at, lambda b: 7, .5, .95, sigh=False)
        for b in range(8):
            v = .4 + .55 * b / 7
            s.put('bass', 'basses', s.root(cb[b][0][0], 33), at + 4 * b, 4, v)
            for q in ((0,) if b < 4 else (0, 2) if b < 6 else (0, 1, 2, 3)):
                s.put('drums2', 'timpani', s.root(cb[b][0][0], 48), at + 4 * b + q, 2, v)
        s.pad('organ', 'organ', at + 16, cb[4:], .8, .8, 4)
        s.pad('choir', 'choir', at + 16, cb[4:], .8, .8, 4)
        s.put('extra', 'timpani_roll', 45, at + 28, 4, .9)
        s.hit('extra', 'cym_swell_long', at + 27, .9)
        # 8. The same tune at half the speed, over cellos at full tilt, with everyone in the world behind it.
        for i, k in enumerate((A, B, A)):
            s.trans = 2 if i == 2 else 0
            at = s.go(16, 112 if i < 2 else 114, 112 if i < 2 else 104, 1.)
            cb = [b for b in s.bars(k) for _ in (0, 1)]
            v = (.8, .88, 1.)[i]  # still climbing
            if i == 1:  # the last two bars lean into the higher key
                cb[14:] = [[({**c, 'root': (c['root'] + 2) % 12, 'pcs': [(p + 2) % 12 for p in c['pcs']]}, d) for c, d in b] for b in cb[14:]]
            s.tune(k, at, 'tutti', [('violins', 24), ('violins2', 12), ('celli', 12)] + ([('trumpets', 12)] if i else []), v, stretch=2, late=2 if i == 1 else 0)
            s.tune(k, at, 'tutti2', [('horns', 12), ('trombones', 0)], v, stretch=2, late=2 if i == 1 else 0)
            s.tune(k, at, 'voices', [('women', 24), ('men', 12)], v, stretch=2, late=2 if i == 1 else 0)
            s.pad('choir', 'men', at, cb, v, 1., 16)
            s.pad('organ', 'greatorgan' if i else 'organ', at, cb, v, 1., 16)
            s.pad('pad', 'brass' if i else 'strings', at, cb, v, 1., 16)
            s.bass('basses_st:drive', at, cb, v, 1.)
            s.ostinato('ost', 'celli_st:race', at, cb, v, 1., 9)
            s.ostinato('ost2', 'violas_st:drive', at, cb, v, 1., 9)
            if i:
                s.counter('cello' if i == 1 else 'trumpets', at, cb, 1.)
            for h in (0, 1):
                s.drums('drums', 'taiko', at + 32 * h, cb[8 * h:8 * h + 8], v, 1., 8, h == 1)
                s.drums('drums2', 'timp', at + 32 * h, cb[8 * h:8 * h + 8], v, 1., 8, False)
                s.extras(['crash', 'swell', 'bells'] + (['runs', 'roll'] if h else []), at + 32 * h, cb[8 * h:8 * h + 8], 1., 1., 8, i, 1., False)
        # 9. And then they leave, one by one, until it is alone again.
        end = s.at
        s.put('extra', 'timpani', 52, end, 3, .9)
        s.hit('extra', 'crash', end, .7)
        s.hit('bells', 'tamtam', end, .6)
        at = s.go(8, 62, 50, .3)
        s.solo(A, at, .42)
        s.seven(A, at, lambda b: max(1, 7 - b), .7, .35)
        s.put('bells', 'chimes', 64, at, 6, .5)
        s.put('bells', 'chimes', 64, at + 16, 6, .4)
        at = s.go(3, 46, 40, .3)  # in the major, at last
        for nm, p, v in (('celli', 40, .5), ('celli', 47, .42), ('violas', 56, .4), ('violins2', 64, .34), ('violins', 80, .26)):
            s.put('pad', nm, p, at, 10, v)
        for nm, p in (('men', 52), ('men', 59), ('women', 68), ('women', 71), ('women', 76)):
            s.put('choir', nm, p, at + 2, 8, .36)
        s.put('alone', 'cello', 52, at, 9.5, .5, legato=True, vib=.4)
        s.chords('harp', 'harp:arp', at + 1, [[({'root': 4, 'pcs': [4, 8, 11], 'scale': []}, 4.)]], .5, .3, 0)
        s.at_end = s.at - 2
        s.end = s.at

    # ---------------------------------------------------------------- helpers
    def go(s, bars, bpm, to, e):
        """The next stretch of music: its first beat. The tempo glides from one speed to the other."""
        at = s.at
        s.at += bars * 4
        s.tempo += [(at, bpm), (s.at - .01, to)]
        s.sections.append((at, e))
        return at

    def bars(s, k, a=0, z=8):
        move = lambda c: {**c, 'root': (c['root'] + s.trans) % 12, 'pcs': [(p + s.trans) % 12 for p in c['pcs']]}
        return [[(move(c), 4. / len(bar)) for c in bar] for bar in s.tunes[k][0][a:z]]

    def notes(s, k, up=0, stretch=1, bars=(0, 8), late=0):
        """A tune as [beat, length, pitch, step, scale]. `late` beats before its end it moves up a tone."""
        ch, line = s.tunes[k]
        out = []
        for t, d, step in line:
            if bars[0] * 4 <= t < bars[1] * 4:
                sc = ch[int(t // 4)][0]['scale']
                out.append([(t - bars[0] * 4) * stretch, d * stretch, s.key.midi(step, sc, 50) + up + s.trans + (2 if late and t >= 28 else 0), step, sc])
        return out

    def solo(s, k, at, e, up=0):
        """The first cello: slides, small ornaments, a wide warm vibrato on the long notes."""
        s.perform('alone', 'cello', s.notes(k, up), at, e, 0, 'air', 0)
        for j, (t, d, name, p, v, kw) in enumerate(s.ev['alone']):
            if t >= at and d >= 1:
                s.ev['alone'][j] = (t, d, name, p, v, {**kw, 'vib': .45})

    def tune(s, k, at, stem, players, v, stretch=1, bars=(0, 8), late=0):
        ns = s.notes(k, 0, stretch, bars, late)
        top = max(n[2] for n in ns)
        for name, up in players:
            before = None
            for t, d, p, *_ in ns:
                arc = .9 + .1 * np.sin(np.pi * (t % (16 * stretch)) / (16 * stretch)) + .008 * (p - top + 5)
                s.put(stem, name, p + up, at + t, d, float(np.clip(v * arc, .2, 1)), legato=before is not None and before != p)
                before = p

    def seven(s, k, at, how_many, v0, v1, sigh=True):
        """The cellos behind the first one, each holding its own line; how_many(bar) of them play."""
        cb, cur = s.bars(k), [None] * 7
        for b, bar in enumerate(cb):
            c, v = bar[0][0], v0 + (v1 - v0) * b / 7
            taken = set()
            for j, (near, pan) in enumerate(SEVEN[: how_many(b)]):
                goal = cur[j] or near
                want = [c['root']] if j == 0 else c['pcs']
                pool = [p for p in range(36, 73) if p % 12 in want and p not in taken] 
                p = min(pool, key=lambda q: abs(q - goal) + .5 * abs(q - near))
                taken.add(p)
                q = p + 2 if sigh and b % 2 and j in (3, 5) and (p + 2 - s.key.tonic - s.trans) % 12 in c['scale'] else p  # a sigh: from the note above, late
                if q != p:
                    s.put('seven', 'cello', q, at + 4 * b, 1, v, legato=cur[j] is not None, pan=pan)
                    s.put('seven', 'cello', p, at + 4 * b + 1, 3, v, legato=True, pan=pan)
                else:
                    s.put('seven', 'cello', p, at + 4 * b, 4, v, legato=cur[j] is not None, pan=pan)
                cur[j] = p

    def clock(s):
        g = np.arange(0, s.end + 24, .125)
        bpm = np.interp(g, [q[0] for q in s.tempo], [q[1] for q in s.tempo])
        T = np.concatenate([[0], np.cumsum(60 / bpm[:-1] * .125)])
        return lambda b: float(np.interp(b, g, T))
