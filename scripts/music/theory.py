"""Scales, chords and the tune writer. Pitches are kept as scale steps (0 = the key note, 7 = an octave up) until played."""
import numpy as np

KEYS = {'C': 0, 'Db': 1, 'C#': 1, 'D': 2, 'Eb': 3, 'E': 4, 'F': 5, 'F#': 6, 'Gb': 6, 'G': 7, 'Ab': 8, 'A': 9, 'Bb': 10, 'B': 11}
MODES = {
    'maj': [0, 2, 4, 5, 7, 9, 11], 'min': [0, 2, 3, 5, 7, 8, 10], 'dor': [0, 2, 3, 5, 7, 9, 10], 'mix': [0, 2, 4, 5, 7, 9, 10],
    'lyd': [0, 2, 4, 6, 7, 9, 11], 'phr': [0, 1, 3, 5, 7, 8, 10], 'phd': [0, 1, 4, 5, 7, 8, 10], 'hun': [0, 2, 3, 6, 7, 8, 11],
}
# Eight-bar chord plans by feel: "5M" is a major chord on the fifth step, "2b" the flat second, "4/5" two chords in one bar.
CHORDS = {
    'folkmaj': (['1 1 4 5 1 1 4/5 1', '1 4 1 5 1 4 5 1', '1 5 6 4 1 5 4/5 1', '1 1 2 5 1 4 5 1', '1 6 4 5 1 6 4/5 1', '1 4 5 4 1 4 5 1'],
                ['4 1 4 5 4 1 5 1', '6 4 1 5 6 4 5 1', '6 3 4 1 2 1 5 1', '5 5 1 1 4 1 5 1', '6 6 4 4 1 1 5 1', '4 5 6 4 1 4 5 1']),
    'folkmin': (['1 1 7 7 1 1 7 1', '1 4 7 1 1 4 7 1', '1 7 6 7 1 7 5M 1', '1 1 4 7 1 4 7 1', '1 3 7 1 1 3 7 1', '1 6 7 1 1 6 7 1'],
                ['3 7 1 7 3 7 5M 1', '6 7 1 1 6 7 5M 1', '4 1 7 1 4 1 7 1', '3 3 7 7 1 1 7 1', '6 3 7 1 6 3 7 1']),
    'mix': (['1 7 4 1 1 7 4 1', '1 1 7 7 4 4 7 1', '1 4 7 1 1 4 7 1', '1 7 1 4 1 7 4/7 1'], ['4 1 7 1 4 1 7 1', '7 4 1 1 7 4 5 1', '6 7 1 1 6 4 7 1']),
    'warm': (['1 3 4 1 4 1 2 5', '1 5 6 3 4 1 4 5', '1 4 1 6 4 1 5 1', '1 6 2 5 1 6 4 5', '1 2 4 1 6 2 5 1'], ['6 3 4 1 2 4 5 5', '4 5 3 6 2 4 5 5', '4 1 2 6 4 1 5 1', '6 5 4 1 4 1 2 5']),
    'epic': (['1 6 3 7 1 6 4 5M', '1 1 6 7 1 4 6 5M', '1 7 6 5M 1 7 6 5M', '1 6 4 5M 1 6 7 1', '1 3 7 4 1 3 6 5M', '1 1 3 3 4 4 6 7'],
             ['6 7 1 1 6 7 3 5M', '4 1 6 7 4 1 5M 5M', '6 3 7 1 6 3 4 5M', '3 7 4 6 3 7 5M 5M', '6 7 1 3 6 7 5M 1']),
    'sad': (['1 4 7 3 6 4 5M 1', '1 6 3 7 4 1 5M 1', '1 3 6 4 1 3 5M 1', '1 5 6 3 4 1 5M 1'], ['6 7 3 3 4 1 5M 5M', '3 7 4 1 6 3 5M 1', '6 3 4 1 6 7 5M 1']),
    'dread': (['1 1 1 1 2b 2b 1 1', '1 1 6 6 1 1 2b 1', '1 1 4 4 1 1 2b 1', '1 1 3 2b 1 1 6 1', '1 6 1 2b 1 6 4 1'], ['6 6 2b 2b 1 1 2b 1', '4 4 2b 1 4 4 2b 1', '6 5M 6 5M 4 2b 1 1']),
    'odd': (['1 1 4 4 1 1 5M 1', '1 2b 1 5M 1 4 5M 1', '1 6 4 5M 1 6 2b 5M', '1 7 6 5M 4 1 5M 1'], ['4 1 4 1 6 2b 5M 5M', '6 6 3 3 4 2b 5M 1', '3 6 4 5M 3 6 5M 1']),
    'exotic': (['1 1 2 1 1 1 7 1', '1 2 1 7 1 2 7 1', '1 1 1 2 1 7 2 1', '1 1 4 1 1 2 7 1'], ['4 4 1 1 2 2 7 1', '2 2 1 1 4 7 2 1', '4 1 2 1 4 1 7 1']),
    'wonder': (['1 1 2 2 1 1 2 1', '1 2 1 2 6 5 2 1', '1 5 2 1 1 5 2 1', '1 2 6 2 1 2 5 1'], ['6 2 1 1 6 2 5 5', '5 1 2 6 5 1 2 1', '6 5 2 1 6 5 2 2']),
    'hero': (['1 5 6 4 1 5 4 5', '1 4 6 5 1 4 5 1', '1 1 4 1 6 4 5 5', '1 6 4 5 1 6 4 5', '1 3 4 5 6 4 5 1'], ['6 4 1 5 6 4 5 5', '4 5 6 6 4 5 1 1', '4 5 3 6 4 2 5 5', '2 6 4 1 2 6 5 5']),
    'drone': (['1 1 1 1 1 1 1 1', '1 1 7 1 1 1 7 1', '1 1 1 4 1 1 7 1'], ['4 4 1 1 7 7 1 1', '7 7 1 1 4 7 1 1']),
}
AUTO = {'maj': 'folkmaj', 'min': 'folkmin', 'dor': 'folkmin', 'mix': 'mix', 'lyd': 'wonder', 'phr': 'dread', 'phd': 'exotic', 'hun': 'odd'}


class Key:
    def __init__(s, tonic, mode):
        s.tonic, s.mode, s.steps = KEYS[tonic], mode, MODES[mode]

    def chord(s, tok):
        """One chord: root, tones (pitch classes, absolute) and the scale to use over it."""
        deg = int(tok[0]) - 1
        st = list(s.steps)
        if tok == '2b':
            st[1] = 1
            tones = [1, 5, 8]
        elif tok == '5M':
            if s.mode in ('min', 'dor', 'phr'):
                st[6] = 11
            tones = [7, 11, 2]
        else:
            tones = [(s.steps[(deg + k) % 7]) for k in (0, 2, 4)]
            if (tones[2] - tones[0]) % 12 == 6:  # a diminished chord sounds like a mistake here: borrow the plain fifth
                tones[2] = (tones[0] + 7) % 12
        return {'root': (tones[0] + s.tonic) % 12, 'pcs': [(t + s.tonic) % 12 for t in tones], 'scale': st}

    def midi(s, step, scale, base):
        """The note `step` scale steps above the key note nearest above `base`."""
        o, d = divmod(int(step), 7)
        return base + (s.tonic - base) % 12 + 12 * o + scale[d]


def plan(key, feel, part, rng):
    row = CHORDS[feel][part % 2]
    out = []
    for bar in row[rng.integers(len(row))].split():
        out.append([key.chord(t) for t in bar.split('/')])
    return out


# Rhythms: bars built from cells. A cell lists note lengths in beats (negative = silence).
def _pick(rng, table):
    cells, w = zip(*table)
    return cells[rng.choice(len(cells), p=np.array(w) / sum(w))]


BEAT = {  # styles made beat by beat
    'reel': [((.5, .5), 3), ((.25,) * 4, 3), ((.5, .25, .25), 4), ((.25, .25, .5), 2), ((1,), .7)],
    'polka': [((.5, .5), 5), ((1,), 2), ((.25, .25, .5), 2), ((.5, .25, .25), 2)],
    'hornpipe': [((.75, .25), 5), ((.5, .5), 2), ((1,), 1.5), ((.25, .25, .5), 1)],
    'run': [((.25,) * 4, 5), ((.5, .25, .25), 3), ((.5, .5), 2)],
}
BAR = {
    ('jig', 6): [((1,) * 6, 5), ((2, 1, 1, 1, 1), 3), ((2, 1, 2, 1), 4), ((1, 1, 1, 2, 1), 3), ((3, 1, 1, 1), 1), ((1, 1, 1, 3), 1)],
    ('air', 4): [((2, 1, 1), 3), ((3, 1), 2), ((1.5, .5, 2), 3), ((1, 1, 2), 2), ((2, 2), 2), ((1.5, .5, 1, 1), 2), ((1, .5, .5, 2), 2), ((4,), .4)],
    ('air', 3): [((2, 1), 4), ((1, 1, 1), 2), ((1.5, .5, 1), 3), ((1, .5, .5, 1), 2), ((3,), .5)],
    ('air', 6): [((3, 3), 2), ((2, 1, 3), 3), ((2, 1, 2, 1), 3), ((3, 2, 1), 3), ((5, 1), 1), ((1, 1, 1, 3), 2)],
    ('waltz', 3): [((1, 1, 1), 3), ((2, 1), 3), ((1, .5, .5, 1), 3), ((1.5, .5, 1), 3), ((.5, .5, .5, .5, 1), 2), ((1, 1, .5, .5), 2)],
    ('stroll', 4): [((1, .5, .5, 1, 1), 3), ((1.5, .5, 1, 1), 3), ((.5, .5, 1, .5, .5, 1), 3), ((1, 1, 2), 1), ((1, 1, .5, .5, 1), 2), ((.5, 1, .5, 1, 1), 2)],
    ('stroll', 3): [((1, .5, .5, 1), 3), ((1.5, .5, 1), 3), ((2, 1), 2), ((.5, .5, 1, 1), 2)],
    ('stroll', 6): [((2, 1, 2, 1), 4), ((2, 1, 1, 1, 1), 3), ((3, 2, 1), 2), ((3, 1, 1, 1), 2)],
    ('hero', 4): [((1.5, .5, 2), 4), ((3, 1), 2), ((1, 1, 2), 3), ((.75, .25, 1, 2), 3), ((2, 1, 1), 3), ((2, 1.5, .5), 2), ((2, 2), 1)],
    ('hero', 3): [((2, 1), 4), ((1.5, .5, 1), 4), ((1, 1, 1), 2), ((3,), 1)],
    ('hero', 6): [((3, 2, 1), 3), ((2, 1, 3), 4), ((3, 3), 1), ((2, 1, 2, 1), 3), ((3, 1, 1, 1), 2)],
    ('battle', 4): [((1.5, 1.5, 1), 4), ((1, .5, .5, 2), 3), ((1.5, .5, 1, 1), 3), ((3, .5, .5), 2), ((.5, .5, 1, 2), 3), ((2, .5, .5, 1), 2)],
    ('battle', 3): [((1.5, .5, 1), 4), ((1, .5, .5, 1), 3), ((2, .5, .5), 2)],
    ('battle', 6): [((2, 1, 1, 1, 1), 3), ((3, 1, 1, 1), 3), ((2, 1, 3), 3), ((1, 1, 1, 3), 2)],
    ('sneak', 4): [((.5, -.5, .5, -.5, 1, -1), 3), ((.5, .5, -.5, .5, 1, -1), 3), ((.5, .5, .5, .5, 1, -1), 3), ((-.5, .5, .5, .5, .5, .5, 1), 2), ((1, -.5, .5, 1, -1), 2)],
    ('sneak', 3): [((1, .5, .5, -1), 3), ((.5, -.5, .5, .5, 1), 3), ((1, 1, -1), 2), ((-.5, .5, .5, .5, 1), 2)],
    ('sneak', 6): [((2, 1, 1, -1, 1), 3), ((1, -1, 1, 1, -1, 1), 3), ((1, 1, 1, 2, -1), 3)],
    ('sparse', 4): [((-1, 1.5, 1.5), 3), ((2, -2), 3), ((-2, 1, 1), 3), ((3, -1), 2), ((1, 3), 2), ((1.5, .5, -2), 2)],
    ('sparse', 3): [((2, -1), 3), ((-1, 1, 1), 3), ((3,), 2), ((1, 2), 2)],
    ('sparse', 6): [((3, -3), 3), ((-3, 2, 1), 3), ((2, 1, -3), 2), ((6,), 1)],
    ('chant', 4): [((1, 1, 1, 1), 4), ((2, 1, 1), 3), ((1, 1, 2), 3), ((1, .5, .5, 2), 2), ((3, 1), 1)],
    ('chant', 3): [((1, 1, 1), 3), ((2, 1), 3)],
    ('ornate', 4): [((1.5, .25, .25, 1, 1), 3), ((.5, .25, .25, 1, 2), 3), ((2, .5, .25, .25, 1), 3), ((3, .5, .5), 2), ((1, .75, .25, 1.5, .5), 2)],
    ('ornate', 3): [((1.5, .25, .25, 1), 3), ((2, .5, .5), 3)],
    ('ornate', 6): [((2, .5, .5, 2, 1), 3), ((3, 1, 1, 1), 3), ((4, .5, .5, 1), 2)],
}
LEAPY = {'reel': .4, 'polka': .35, 'jig': .3, 'hornpipe': .35, 'run': .15, 'sneak': .35, 'battle': .3, 'hero': .4, 'chant': .05, 'ornate': .05, 'air': .22, 'waltz': .3, 'stroll': .3, 'sparse': .4}
WIDE = {'chant': 5, 'sparse': 9, 'ornate': 8, 'air': 10, 'hero': 10}


def bar_rhythm(style, metre, rng):
    if style in BEAT and metre != 6:
        out = []
        for _ in range(metre):
            out += _pick(rng, BEAT[style])
        return tuple(out)
    if (style, metre) not in BAR:
        style = {'jig': 'waltz', 'waltz': 'stroll', 'reel': 'jig', 'run': 'jig', 'polka': 'jig', 'hornpipe': 'jig'}.get(style, 'stroll')
    return _pick(rng, BAR[(style, metre)])


def is_tone(step, chord, key):
    o, d = divmod(int(step), 7)
    return (chord['scale'][d] + key.tonic) % 12 in chord['pcs']


def near_tone(step, chord, key, avoid=None):
    for k in (0, 1, -1, 2, -2, 3, -3):
        if step + k != avoid and is_tone(step + k, chord, key):
            return int(step + k)
    return int(step)


def _walk(a, b, n, leap, rng):
    """n in-between notes from step a to step b that sound like a tune."""
    best = None
    for _ in range(14):
        cur, path, prev, cost = a, [], 0, 0.0
        for i in range(n):
            left = n - i + 1
            want = (b - cur) / left
            opts = [-2, -1, 1, 2] if rng.random() < leap else [-1, 1]
            d = min(opts, key=lambda q: abs(q - want) + rng.random() * 1.7 + (0.4 if prev and q * prev < 0 else 0))
            cur += d
            path.append(cur)
            prev = d
        last = abs(b - cur)
        cost = (last - 1) * 1.2 if last else 1.0
        cost += rng.random() * .5
        if best is None or cost < best[0]:
            best = (cost, path)
    return best[1]


def tune(key, chords, style, metre, rng, lift=0, seed_rhythm=None, tries=60):
    """An 8-bar tune as [start beat, length, step], built like a song: idea, answer, idea again, close."""
    strong = 1.0 if style in BEAT and metre == 4 else {4: 2.0, 3: 3.0, 6: 3.0}[metre]
    best = None
    for _ in range(tries):
        r1 = seed_rhythm[0] if seed_rhythm else bar_rhythm(style, metre, rng)
        r2, r3, r4 = (bar_rhythm(style, metre, rng) for _ in range(3))
        half = (metre * .5, metre * .5) if metre != 3 else (2, 1)
        end = {4: (3, -1), 3: (3,), 6: (5, -1)}[metre] if style != 'sparse' else {4: (4,), 3: (3,), 6: (6,)}[metre]
        if style in ('reel', 'polka', 'jig', 'hornpipe', 'run', 'stroll', 'battle') and metre != 3:
            half = {4: (1, 1, 2), 6: (2, 1, 3)}[metre]
            end = {4: (1, 1, 2), 6: (2, 1, 3)}[metre] if rng.random() < .5 else end
        bars = [r1, r2, r1 if rng.random() < .6 else r3, half, r1, r2, r3 if rng.random() < .6 else r4, end]
        top = 4 + int(rng.integers(0, 3)) + lift
        shape = [0 + lift, 2 + lift, top, 2 + lift, 1 + lift, 3 + lift, top - 1, 0]
        notes, firsts = [], {}
        cur = near_tone(int(rng.choice([0, 2, 4])) + lift, chords[0][0], key)
        t = 0.0
        anchors = []  # (index in notes)
        for b, cells in enumerate(bars):
            at = 0.0
            for c in cells:
                if c > 0:
                    ch = chords[b][int(at >= metre / 2) if len(chords[b]) > 1 else 0]
                    notes.append([t + at, c, None, b, at, ch])
                at += abs(c)
            t += metre
        # the notes that must fit the chord: on strong beats, long ones, first and last
        idx = [i for i, q in enumerate(notes) if q[4] % strong == 0 or q[1] >= (1.5 if metre != 6 else 2) or i in (0, len(notes) - 1)]
        for i in idx:
            _, d, _, b, at, ch = notes[i]
            if i == len(notes) - 1:
                want = 0 if cur < 4 else 7
                notes[i][2] = want
                cur = want
                continue
            if b in (4, 5) and (b - 4, at) in firsts and rng.random() < .9:
                p = near_tone(firsts[(b - 4, at)], ch, key)
            else:
                goal = shape[b] + rng.normal(0, 1.1)
                if b == 3 and at >= metre / 2:
                    goal = 4 if abs(cur - 4) < abs(cur - 1) else 1
                p = near_tone(int(round(cur + np.clip(goal - cur, -4, 4) * .75)), ch, key, avoid=cur if rng.random() < .75 else None)
            notes[i][2] = p
            firsts[(b, at)] = p
            cur = p
        fills = {}
        for i, j in zip(idx, idx[1:]):
            n = j - i - 1
            if n > 0:
                b, at = notes[i][3], notes[i][4]
                a, z = notes[i][2], notes[j][2]
                k = (b, at, n)
                if b in (4, 5) and (b - 4, at, n) in fills:
                    path = [a + q for q in fills[(b - 4, at, n)]]
                    if abs(path[-1] - z) > 3 or path[-1] == z:
                        path = _walk(a, z, n, LEAPY[style], rng)
                else:
                    path = _walk(a, z, n, LEAPY[style], rng)
                fills[k] = [p - a for p in path]
                for q, p in enumerate(path):
                    notes[i + 1 + q][2] = p
        s = [n[2] for n in notes]
        iv = np.diff(s)
        cost = 1.5 * sum(max(0, abs(x) - 4) for x in iv) + .7 * sum(x == 0 for x in iv) + 2 * max(0, max(s) - min(s) - WIDE.get(style, 11))
        cost += .8 * sum(abs(a) > 2 and a * b > 0 and abs(b) > 1 for a, b in zip(iv, iv[1:]))  # a jump should turn back
        cost += 1.0 * (s.count(max(s)) - 1) + 1.5 * max(0, 5 - len(set(s)))
        cost += sum((1.0 if n[1] < 1.5 else 2.5) for n in notes if n[1] >= (1 if metre != 6 else 1.5) and not is_tone(n[2], n[5], key))
        cost += 1.2 * sum(tuple(s[i:i + 2]) == tuple(s[i + 2:i + 4]) == tuple(s[i + 4:i + 6]) for i in range(len(s) - 5))
        cost += max(0, 3 - len({tuple(x) for x in bars})) * 1.0
        if best is None or cost < best[0]:
            best = (cost, [[n[0], n[1], n[2]] for n in notes], (r1, r2))
    return best[1], best[2]


def voice(pcs, centre, prev, n=3, spread=False):
    """n notes of a chord around `centre`, moving as little as possible from the last chord."""
    pool = [m for m in range(centre - 11, centre + 13) if m % 12 in pcs]
    best = None
    for i in range(len(pool)):
        v = pool[i::2][:n] if spread else pool[i:i + n]
        if len(v) < n:
            break
        cost = abs(np.mean(v) - centre) * .6
        if prev:
            cost += sum(min(abs(a - b) for b in prev) for a in v)
        if best is None or cost < best[0]:
            best = (cost, v)
    return best[1] if best else pool[:n]
