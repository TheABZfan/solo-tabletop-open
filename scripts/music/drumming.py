"""Pieces where the drums are the music: arenas, duels, rituals. Each is arranged by hand as a line of sections; the tune, if any, is a guest.
A line in tracks.txt with the style `drums` comes here; its other parts only describe it."""
import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt
import compose as C
from grooves import VEL
from player import SR, room
from theory import Key, plan, tune

# A drummer: the drum, where it stands (several places = several people hitting together, never quite at once), how loud.
BAND = {
    'big': ('bigdrum', (0.,), 1.), 'low': ('taiko_gm@36', (-.35, .35), 1.), 'mid': ('taiko_gm@46', (.6, -.6), .8), 'tomlo': ('tom_lo', (.3,), .85), 'tomhi': ('tom_hi', (-.3,), .85), 'rope': ('rope', (-.15, .2), .75),
    'stomp': ('cajon_lo', (-.7, -.2, .3, .75), .8), 'floor': ('bd_soft', (-.5, .5), .9), 'clap': ('clap', (-.8, -.4, 0., .45, .8), .8), 'steel': ('anvil', (.4,), .5), 'iron': ('brake', (-.45,), .5),
    'conga': ('conga', (.45,), .9), 'tumba': ('tumba', (.25,), 1.), 'bongohi': ('bongo_hi', (-.5,), .75), 'bongolo': ('bongo_lo', (-.35,), .8), 'loghi': ('wood_hi', (-.7,), .8), 'loglo': ('wood_lo', (.7,), .9), 'hand': ('bodhran_lo', (0.,), .9), 'handhi': ('bodhran_hi', (.1,), .7),
    'dum': ('dum', (.5,), 1.), 'tek': ('tek', (.5,), .8), 'ka': ('ka', (.6,), .7),
}
STEM = {'stomp': 'crowd', 'clap': 'crowd', 'floor': 'crowd', 'steel': 'metal', 'iron': 'metal', 'loghi': 'wood', 'loglo': 'wood', 'conga': 'hands', 'tumba': 'hands', 'bongohi': 'hands', 'bongolo': 'hands', 'hand': 'hands', 'handhi': 'hands', 'dum': 'right', 'tek': 'right', 'ka': 'right'}

SOLOS = ('XxxXxxX.xX.x', 'X.XxX.XxXrXr', 'XrxXrxXxxXxx', 'xXxxXxxXxxXX')


class Drumming(C.Song):
    room = ('big', .34, -16, 'fight')
    levels = {'kit': 0, 'crowd': -4, 'hands': -1, 'metal': -10, 'wood': -6, 'left': 0, 'right': -1, 'tune': -5, 'tune2': -7, 'shout': -6, 'riff': -7, 'low': -8, 'air': -11, 'crash': -6}
    punch = ('kit', 'hands', 'left', 'right')

    def write(s):
        s.set, s.at, s.sections, s.trans = s.room, 0., [], 0
        if s.t['title'] == 'Gates of the Arena':  # the people in the stands are half of this one
            s.levels = {**s.levels, 'crowd': -1.5}
            s.stands = ('crowd',)  # and come back from the far side
        rng = s.rng
        s.ch = plan(s.key, 'epic', 0, rng)
        s.line = tune(s.key, s.ch, 'hero' if s.m == 4 else 'jig', s.m, rng, lift=0, tries=140)[0]
        {'Gates of the Arena': s.arena, 'Circle of Steel': s.duel, 'The Crowd Wants Blood': s.crowd}[s.t['title']]()
        s.at_end = s.at
        s.end = s.at + s.m

    def far_wall(s, x, stem):
        """A huge open arena: the sound comes back from the stands opposite, half a beat later (some fifty metres), again and again,
        each time from the other side, wider, duller and fainter, over a long roar of a tail."""
        out, back = x.copy(), x
        for k, g in enumerate((.78, .6, .45, .33, .23, .15)):
            back = sosfilt(butter(1, [140, 5200 - 600 * k], 'band', fs=SR, output='sos'), back, axis=0)
            i = int((k + 1) * .5 * s.beat * SR)
            side = np.array([1.35, .5] if k % 2 == 0 else [.5, 1.35])
            out[i:] += (back.mean(1)[:, None] * side * .6 + back * .4)[:-i].astype('f4') * g
        ir = room('cathedral')
        tail = np.stack([fftconvolve(sosfilt(butter(2, 180, 'high', fs=SR, output='sos'), x[:, c]), ir[:, c])[:len(x)] for c in (0, 1)], 1)
        i = int(.09 * SR)  # it takes a moment to reach the walls at all
        out[i:] += tail[:-i].astype('f4') * .5
        return out

    # ---------------------------------------------------------------- playing
    def go(s, bars, e):
        at = s.at
        s.at += bars * s.m
        s.sections.append((at, e))
        return at

    def strike(s, who, t, v, stem=None):
        name, seats, gain = BAND[who]
        drum, _, pitch = name.partition('@')
        for q, seat in enumerate(seats):
            late = 0 if q == 0 else abs(s.rng.normal(0, .014)) / s.beat
            s.ev.setdefault(stem or STEM.get(who, 'kit'), []).append((t + late, 99, drum, int(pitch or 0), float(np.clip(v * gain * s.rng.uniform(.88, 1.06), .05, 1)), {'pan': seat}))

    def play(s, at, bars, v0=1., v1=None, stem=None, **parts):
        """Patterns, one string a drummer: X x o loud, middling, soft, r a quick double stroke, | the next bar. The strength may grow from v0 to v1."""
        for who, row in parts.items():
            rows = row.replace(' ', '').split('|')
            for b in range(bars):
                pat = rows[b % len(rows)]
                st = s.m / len(pat)
                for q, c in enumerate(pat):
                    v = v0 + ((v1 if v1 is not None else v0) - v0) * (b + q / len(pat)) / bars
                    if c == 'r':
                        s.strike(who, at + b * s.m + q * st, .6 * v, stem)
                        s.strike(who, at + b * s.m + (q + .5) * st, .5 * v, stem)
                    elif c != '.':
                        s.strike(who, at + b * s.m + q * st, VEL[c] * v, stem)

    def roll(s, at, beats, v0, v1, who=('low', 'tomlo')):
        """Everyone rolls, growing."""
        n = int(beats * (4 if s.m == 4 else 2))
        for q in range(n):
            s.strike(who[q % len(who)], at + beats * q / n, v0 + (v1 - v0) * (q / n) ** 1.5)

    def fall(s, at, beats, v=.95):
        """A fill that tumbles from the high drums to the low ones."""
        n = int(beats * (4 if s.m == 4 else 2))
        for q in range(n):
            s.strike(('rope', 'tomhi', 'mid', 'tomlo', 'low')[min(4, q * 5 // n)], at + beats * q / n, v * (.75 + .25 * q / n) * (1 if q % 2 == 0 else .8))

    def boom(s, t, crash=True):
        for who in ('big', 'low', 'tomlo'):
            s.strike(who, t, 1.)
        if crash:
            s.hit('crash', 'crash', t, .85)

    def voices(s, at, bars, row, v=.9, names=(('men', 45), ('men', 52), ('men', 57))):
        """Short shouts from a hundred men."""
        r = s.key.tonic
        st = s.m / len(row)
        for b in range(bars):
            for q, c in enumerate(row):
                if c != '.':
                    for nm, near in names:
                        pcs = (r, (r + 7) % 12)
                        s.put('shout', nm, min((p for p in range(near - 6, near + 7) if p % 12 in pcs), key=lambda p: abs(p - near)), at + b * s.m + q * st, .45 if s.m == 4 else .9, VEL[c] * v)

    def sing(s, stem, players, at, v, a=0, z=8):
        for name, up in players:
            before = None
            for t, d, step in s.line:
                if a * s.m <= t < z * s.m:
                    p = s.key.midi(step, s.ch[int(t // s.m)][0]['scale'], 50) + up
                    short = C.SHORT.get(name, name) if d * s.beat < .28 else name
                    s.put(stem, short, p, at + t - a * s.m, d * .96, v * s.rng.uniform(.93, 1.03), legato=before is not None and before != p and short == name)
                    before = p

    def riff(s, at, bars, row, v=.85, steps=(0, 0, 1, 0, 3, 0, 1, 0), players=(('celli_st', 38), ('basses_st', 26), ('trombones_st', 38))):
        """A low figure on the home note, for weight under the drums."""
        st, k = s.m / len(row), 0
        for b in range(bars):
            for q, c in enumerate(row):
                if c != '.':
                    for nm, base in players:
                        s.put('riff', nm, s.key.midi(steps[k % len(steps)], s.key.steps, base), at + b * s.m + q * st, st * 1.2, VEL[c] * v)
                    k += 1

    def drone(s, at, bars, players, v):
        for nm, p in players:
            s.put('low', nm, p + (s.key.tonic - p) % 12, at, bars * s.m, v)

    def call(s, at, names=('horns', 'trombones'), v=.95, high=False):
        r = 50 + (s.key.tonic - 50) % 12
        for nm in names:
            for t, d, p in ((0, 1.5, r), (1.5, .5, r), (2, 2, r + 7)) if not high else ((0, 1.5, r + 7), (1.5, .5, r + 10), (2, 2, r + 12)):
                s.put('tune', nm, p - (12 if nm == 'trombones' else 0), at + t, d, v)

    # ---------------------------------------------------------------- 1. the gates open
    def arena(s):
        crowd = dict(stomp='X.....X.X.......', floor='X.....X.X.......', clap='....X.......X.X.')
        a = dict(big='X.....x.X.......|X.....x.X...x.x.', low='X..x..x.X..x..x.|X..x..x.X.xxX.xx', mid='....x..x....x.xx|....x..x..x.xxxx')
        b = dict(big='X...X.x.X...X...|X...X.x.X.x.X.x.', low='XooxooxoXooxoxxo|XooxooxoXoxxXxXx', mid='..x.X..x..x.X.xx|..x.X..xX.x.Xrxx', tomlo='..o...o...o...o.', tomhi='....x.......x..x', rope='o.ooX.ooo.ooX.or')
        hit = dict(big='X..X..X.X..X....|X.X.X...XX.XX...', low='X..X..X.X..X..xx|X.X.X.xxXX.XX.XX', mid='X..X..X.X..Xxxxx|X.X.X.xxXX.XXrrr', rope='X..X..X.X..X....|X.X.X...XX.XX...')
        at = s.go(4, .3)  # only the crowd, far off, then all around
        s.play(at, 4, .55, .85, **crowd)
        s.hit('air', 'gong', at, .7)
        at = s.go(4, .5)
        s.play(at, 4, .85, **crowd)
        s.play(at, 4, .75, .95, big='X...............|X.....X.X...x.x.', low='................|........X.xxX.xx')
        s.drone(at, 4, (('basses', 26), ('celli', 38)), .6)
        at = s.go(8, .7)
        s.play(at, 8, .85, .95, **a)
        s.play(at, 8, .8, **crowd)
        for q in (0, 4):
            s.call(at + (q + 2) * 4, high=q == 4)
        s.fall(at + 30, 2)
        at = s.go(8, .8)
        s.boom(at)
        s.play(at, 8, .95, **a, rope='o...X..oo...X.oo')
        s.riff(at, 8, 'X..x..x.X..x....')
        s.voices(at, 8, '............X.X.')
        s.fall(at + 30, 2)
        at = s.go(4, 1.)  # every drum together
        s.play(at, 4, 1., **hit)
        s.play(at, 4, .9, clap='....X.......X.X.', stomp='X.......X.......')
        at = s.go(8, .9)
        s.boom(at)
        s.play(at, 8, .95, **b)
        s.riff(at, 8, 'X.xxX.x.X.xxX.x.')
        s.sing('tune', (('horns', 0), ('trombones', 0)), at, .95)
        s.fall(at + 28, 4)
        at = s.go(4, .35)  # the crowd holds its breath
        s.boom(at)
        s.play(at, 4, .45, .8, floor='x...x...x...x...', stomp='x.......x.......', clap='............x...')
        s.play(at + 8, 2, .3, .6, rope='rrrrrrrrrrrrrrrr')
        s.drone(at, 4, (('basses', 26), ('celli_tr', 38)), .6)
        at = s.go(8, .8)  # two lines of drummers answer each other across the sand
        for q, (l, r) in enumerate((('X.xxX.xxX.X.X...', 'X.xxX.xxX.X.X...'), ('XrxxXrxxX..X..X.', 'XrxxXrxxX..XX.XX'), ('X.X.X.xxxxxxX...', 'XxxxX.X.XxxxX...'), ('XxxXxxXxXxXxXxXx', 'XrXrXrXrXxXxXXXX'))):
            s.play(at + q * 8, 1, 1., stem='left', tomlo=l, low=l)
            s.play(at + q * 8 + 4, 1, 1., stem='right', tomhi=r, mid=r)
        s.play(at, 8, .75, floor='X.......X.......', clap='....X.......X...')
        at = s.go(4, .9)
        s.roll(at, 16, .3, 1.)
        s.play(at, 4, .6, 1., big='X.......X.......|X...X...X...X...', clap='X...X...X...X...', stomp='X...X...X...X...')
        s.voices(at, 4, 'X.......X.......', 1.)
        s.hit('crash', 'cym_swell_long', at + 9, .9)
        for q in range(2):
            at = s.go(8, 1.)
            s.boom(at)
            s.boom(at + 16)
            s.play(at, 8, 1., **b)
            s.play(at, 8, .85, **crowd)
            s.riff(at, 8, 'X.xxX.x.X.xxX.x.', 1.)
            s.sing('tune', (('horns', 12), ('trombones', 0), ('trumpets', 12)) if q else (('horns', 12), ('trombones', 0)), at, 1.)
            s.voices(at, 8, 'X.......X...X.X.' if q else '............X.X.', 1.)
            s.fall(at + 28, 4)
        at = s.go(3, 1.)
        s.play(at, 2, 1., **hit)
        s.voices(at, 2, 'X..X..X.X..X....', 1.)
        s.boom(at + 8)
        s.hit('air', 'tamtam', at + 8, .9)
        s.voices(at + 8, 1, 'X...............', 1.)

    # ---------------------------------------------------------------- 2. two drummers, one circle
    def phrase(s, busy, n=16):
        w = np.tile([.95, .25, .55, .35], n // 4)
        row = ['X' if q % 4 == 0 and s.rng.random() < .6 else 'x' if s.rng.random() < .7 else 'o' for q in range(n)]
        return ''.join(c if s.rng.random() < min(1, w[q] * busy) else '.' for q, c in enumerate(row))

    def fighter(s, who, at, row, v=1.):
        """The heavy one, on the left, thinks in toms and bass drums; the quick one, on the right, in hand drums and doubles."""
        st = 4 / 16
        for q, c in enumerate(row):
            if c == '.':
                continue
            t, big = at + q * st, c == 'X'
            if who == 'left':
                s.strike('low' if big else 'tomlo' if q % 3 else 'tomhi', t, VEL[c] * v, 'left')
                if big and q % 8 == 0:
                    s.strike('big', t, v, 'left')
            else:
                s.strike('dum' if big else 'tek' if q % 2 == 0 else 'ka', t, VEL[c] * v, 'right')
                if big:
                    s.strike('bongolo', t, .8 * v, 'right')
                if c == 'x' and s.rng.random() < .3:
                    s.strike('ka', t + st / 2, .5 * v, 'right')

    def trade(s, at, bars, each, busy, v=1.):
        """They take turns, each phrase `each` bars long: one speaks, the other takes the words and twists the end."""
        n, k = int(16 * each), 0
        t = 0.
        while t < bars * 4 - .01:
            row = s.phrase(busy, n)
            s.fighter('left' if (k // 2) % 2 == 0 else 'right', at + t, row, v) if n >= 16 else s.long(('left', 'right')[(k // 2) % 2], at + t, row, v)
            half = n // 2
            back = row[:half] + s.phrase(min(1.9, busy * 1.25), max(4, n - half))[: n - half]
            s.long(('right', 'left')[(k // 2) % 2], at + t + each * 4, back, v)
            t += each * 8
            k += 2

    def long(s, who, at, row, v):
        s.fighter(who, at, row, v)

    def duel(s):
        low = (('basses', 26), ('cello', 38))
        pulse = 'x...o...x...o...'
        at = s.go(8, .3)  # circling: a heartbeat, and a blade tried against the air
        s.play(at, 8, .5, floor='x..x............')
        s.drone(at, 8, low, .5)
        for b, who, row in ((1, 'left', 'X.....x.X.......'), (3, 'right', 'X..xx.X.........'), (5, 'left', 'X..x..x.X.x.X...'), (7, 'right', 'X.xxX.xxX.xxxxxx')):
            s.fighter(who, at + 4 * b, row, .8)
        for b in (0, 4, 6):
            s.strike('steel', at + 4 * b, .55)
        at = s.go(8, .5)
        s.play(at, 8, .6, floor='X.......X.......', handhi=pulse)
        s.trade(at, 8, 1, 1.)
        s.riff(at, 8, 'x.....x.x.......', .6, players=(('celli_st', 38), ('basses_st', 26)))
        at = s.go(8, .65)
        s.boom(at, False)
        s.play(at, 8, .7, floor='X...x...X...x...', handhi='x.oox.oox.oox.oo', steel='................|............x...')
        s.sing('tune', (('cello', 0),), at, .9)
        s.riff(at, 8, 'X..x..x.X..x..x.', .7, players=(('celli_st', 38), ('basses_st', 26)))
        s.play(at, 8, .55, .75, stem='left', tomlo='x..o..x...x.o...')
        s.play(at, 8, .55, .75, stem='right', tek='..o..o..o..o..oo', dum='......x.......x.')
        at = s.go(8, .75)  # closer
        s.play(at, 8, .75, big='X.......X.......', handhi='x.oox.oox.oox.oo')
        s.trade(at, 8, .5, 1.25)
        s.play(at, 8, .9, steel='............X...|....X.......X...')
        s.riff(at, 8, 'X..x..x.X..x..x.', .8)
        at = s.go(8, .85)
        s.boom(at)
        s.play(at, 8, .85, big='X.....x.X.......', rope='o.ooX.ooo.ooX.oo')
        s.sing('tune', (('cello', 12), ('celli', 0)), at, .95)
        s.sing('tune2', (('violas', 12),), at + 16, .9, 4, 8)
        s.riff(at, 8, 'X.xxX.xxX.xxX.xx', .85)
        s.play(at, 8, .75, stem='left', tomlo='X..x..x.X.x.x.x.')
        s.play(at, 8, .75, stem='right', tek='..x.xx....x.xx.x', dum='X.......X..x....')
        at = s.go(4, .95)  # blow for blow
        s.trade(at, 4, .25, 1.7)
        s.play(at, 4, .8, big='X.......X.......', steel='X.......X.......|X...X...X...X...')
        s.roll(at + 12, 4, .4, 1.)
        at = s.go(2, .1)  # both freeze
        s.boom(at)
        s.strike('steel', at, 1.)
        s.play(at + 4, 1, .4, floor='x..x....x..x....')
        s.drone(at, 6, (('basses', 26), ('celli_tr', 38), ('violins_tr', 74)), .5)
        at = s.go(4, .4)
        s.fighter('left', at, 'X...............', .7)
        s.fighter('right', at + 4, 'X...............', .7)
        s.fighter('left', at + 8, 'X.....X.........', .8)
        s.fighter('right', at + 12, 'X.....X.X.xxxxxx', .9)
        s.play(at, 4, .4, .7, floor='x..x....x..x....')
        for q in range(3):  # and then neither of them waits for the other
            at = s.go(8, 1.)
            s.boom(at)
            s.boom(at + 16)
            for b in range(8):
                s.fighter('left', at + 4 * b, s.phrase(1.35 + .2 * q), .95)
                s.fighter('right', at + 4 * b, s.phrase(1.35 + .2 * q), .95)
            s.play(at, 8, 1., big='X.....X.X.....x.', rope='o.ooX.ooo.ooX.or', steel='....X.......X...', clap='....x.......x...')
            s.sing('tune', ((('cello', 12), ('celli', 0)), (('cello', 0), ('celli', 0), ('violas', 12)), (('cello', 12), ('celli', 12), ('horns', 0)))[q], at, 1.)
            s.riff(at, 8, 'X.xxX.xxX.xxX.xx', 1.)
        at = s.go(4, 1.)
        s.trade(at, 3, .25, 1.9)
        s.play(at, 3, .9, 1., big='X...X...X...X...', low='X...X...X...X...', steel='X.......X.......')
        s.fall(at + 12, 2.5)
        s.boom(at + 15)  # one of them doesn't get up
        s.strike('steel', at + 15, 1.)
        s.hit('air', 'tamtam', at + 15, .8)
        s.put('low', 'cello', 38, at + 15, 5, .8)

    # ---------------------------------------------------------------- 3. the crowd
    def crowd(s):
        bell = 'X.x.xx.x.x.x'
        hands = dict(tumba='X..x..X..xx.|X..x..X.xx.x', conga='..xx.x..xx.x|..xx.x..xxxx', bongohi='o.oxo.o.oxo.')
        kit = dict(big='X.....X.....|X.....X..x.x', low='X..x..X..x.x|X..x..X.xXxX', mid='..x..x..x.xx|..x..x.xx.Xr', tomlo='X...X...X...')
        clap = dict(clap='......X.....|......X..X.X', stomp='X...........|X.....X.....')
        at = s.go(4, .3)
        s.play(at, 4, .6, loghi=bell)
        s.play(at + 12, 2, .6, loglo='X..x..X..x..')
        at = s.go(4, .45)
        s.play(at, 4, .7, loghi=bell, loglo='X..x..X..x..')
        s.play(at, 4, .6, .9, tumba=hands['tumba'])
        s.play(at + 12, 2, .7, .9, conga=hands['conga'])
        at = s.go(8, .6)
        s.play(at, 8, .85, .95, **hands)
        s.play(at, 8, .7, loghi=bell, loglo='X..x..X..x..')
        s.play(at, 8, .6, .85, **clap)
        s.voices(at + 24, 4, '......X..X..', .8)
        s.fall(at + 45, 3)
        for q in range(2):
            at = s.go(8, .8)
            s.boom(at)
            s.play(at, 8, .9, **hands, **kit)
            s.play(at, 8, .75, loghi=bell, **clap)
            s.riff(at, 8, 'X..x..X..x.x', .8, (0, 0, 0, 0, 2, 0, 0, 0, 1, 0))
            if q:
                s.sing('tune', (('shawm', 12),), at, .95)
            else:
                s.voices(at, 8, '......X..X..', .85)
            s.fall(at + 45, 3)
        for q in range(2):  # each hand drum has its say, then they talk over each other
            at = s.go(8, .6)
            s.play(at, 8, .75, loghi=bell, loglo='X..x..X..x..', floor='X.....X.....')
            for b in range(8):
                for w in range(1 + q):
                    who = ('conga', 'bongohi', 'tumba', 'bongolo', 'handhi', 'conga', 'bongohi', 'tumba')[(b + 3 * w) % 8]
                    row = SOLOS[int(s.rng.integers(len(SOLOS)))]
                    s.play(at + 6 * b, 1, 1. - .2 * w, **{who: row, 'hand': ''.join('X' if c == 'X' else '.' for c in row)})
            s.voices(at, 8, '.........X.X' if q else '...........X', .8)
        for q in range(2):
            at = s.go(8, .9)
            s.boom(at)
            s.play(at, 8, .95, **hands, **kit, rope='o.oX.oo.oX.r')
            s.play(at, 8, .85, loghi=bell, **clap)
            s.riff(at, 8, 'X..x..X..x.x', .9, (0, 0, 0, 0, 2, 0, 0, 0, 1, 0))
            s.sing('tune', (('trumpets', 12), ('horns', 0)) if q else (('shawm', 12), ('trumpets', 12)), at, .95)
            s.voices(at, 8, '......X..X..', .95)
            s.fall(at + 42, 6)
        at = s.go(8, .7)  # the men shout, the drums answer
        for b in range(0, 8, 2):
            s.voices(at + 6 * b, 1, ('X..X..X.....', 'X..X..X.X.X.', 'X.X.X.X..X..', 'X..X..X..X..')[b // 2], 1.)
            s.play(at + 6 * b, 1, .8, stomp='X.....X.....', floor='X.....X.....')
            s.play(at + 6 * b + 6, 1, 1., low=('X..X..X.....', 'X..X..X.X.X.', 'X.X.X.X..X..', 'XxxXxxXxXxXx')[b // 2], tomlo=('X..X..XxxXxx', 'X..X..X.XxXx', 'X.X.X.XxxXxx', 'XxxXxxXxXxXx')[b // 2], tomhi=('......xxxXxx', '.......x.x.x', '......xxxXxx', 'XXXXXXXXXXXX')[b // 2])
        at = s.go(8, .4)  # down to feet and hands, faster in the blood than on the clock
        s.boom(at)
        s.play(at, 8, .5, .95, stomp='X...X...X...', floor='X...X...X...', clap='..X...X...X.')
        s.play(at + 12, 6, .5, .95, loghi=bell)
        s.play(at + 24, 4, .5, 1., tumba='X..x..X..xx.', conga='..xx.x..xx.x')
        s.voices(at + 24, 4, 'X..X..X..X..', 1.)
        s.roll(at + 36, 12, .3, 1., ('low', 'tomlo', 'tomhi'))
        s.hit('crash', 'cym_swell', at + 42, .9)
        for q in range(3):
            at = s.go(8, 1.)
            s.boom(at)
            s.boom(at + 24)
            s.play(at, 8, 1., **hands, **kit, rope='o.oX.oo.oX.r')
            s.play(at, 8, .95, loghi=bell, loglo='X..x..X..x..', **clap)
            s.riff(at, 8, 'X..x..X..x.x', 1., (0, 0, 0, 0, 2, 0, 0, 0, 1, 0))
            if q != 1:
                s.sing('tune', (('shawm', 12), ('trumpets', 12), ('horns', 0)), at, 1.)
                s.voices(at, 8, '......X..X..', 1.)
            else:  # the big drums take the tune away from them
                s.play(at, 8, 1., low='X.xX.xX.X.X.|XxXxXxX.X.X.', tomhi='X..X..X..XXX|XXX.XXX.XXXr')
                s.voices(at, 8, 'X.....X..X.X', 1.)
            s.fall(at + 42, 6)
        at = s.go(2, 1.)
        s.play(at, 1, 1., big='X..X..X.X.X.', low='X..X..X.X.X.', mid='X..X..X.X.X.', clap='X..X..X.X.X.')
        s.voices(at, 1, 'X..X..X.X.X.', 1.)
        s.boom(at + 6)
        s.voices(at + 6, 1, 'X...........', 1.)
