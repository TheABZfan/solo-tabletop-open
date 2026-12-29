"""Plays notes with the recorded instruments and mixes them in a room. The mix sets its own levels: each part is brought to a
set loudness against the tune, so no instrument is buried or shouts."""
import json, os
import numpy as np
from scipy.signal import butter, fftconvolve, lfilter, sosfilt
from scipy.ndimage import maximum_filter1d, uniform_filter1d

SR = 44100
PAN = {'violins': -.5, 'violins2': -.25, 'violas': .2, 'celli': .4, 'basses': .5, 'horns': -.35, 'horn': -.3, 'trombones': .35, 'trumpets': .15, 'trumpet': .15,
       'tuba': .3, 'harp': -.5, 'folkharp': -.35, 'women': -.15, 'men': .15, 'flute': -.12, 'piccolo': -.2, 'oboe': .1, 'clarinet': -.15, 'bassoon': .2,
       'fiddle': -.12, 'whistle': .15, 'banjo': .35, 'nylon': -.35, 'steel': -.4, 'mandolin': .42, 'accordion': .25, 'concertina': .28, 'dulcimer': -.3, 'upbass': .05,
       'celesta': .35, 'glock': .4, 'harpsichord': -.25, 'piano': -.1, 'marimba': .3, 'xylo': .35, 'lyre': -.3, 'lyre_nail': -.3, 'strumstick': .3, 'zither': -.3,
       'bodhran_hi': .1, 'tamb': .4, 'clap': -.2, 'spoons': .4, 'wood': .35, 'tom_hi': -.3, 'tom_lo': .3, 'rope': -.1,
       'hat': .3, 'triangle': .45, 'fcymb': -.4, 'tek': .2, 'ka': .3, 'anvil': .3, 'crash': -.2, 'cym_soft': .3, 'bongo_hi': .3, 'bongo_lo': .1, 'claves': -.4}


class Banks:
    def __init__(s, folder):
        s.dir, s.got = folder, {}

    def get(s, name):
        if name not in s.got:
            j = json.load(open(f'{s.dir}/{name}.json'))
            groups = {}
            for q in j['notes']:
                groups.setdefault(round(q[0]), []).append(q)
            s.got[name] = (np.load(f'{s.dir}/{name}.npy', mmap_mode='r'), groups, np.array(sorted(groups)), j.get('sustained', False))
        return s.got[name]

    def range(s, name):
        k = s.get(name)[2]
        return int(k[0]), int(k[-1])

    def sustained(s, name):
        return s.get(name)[3]


def soften(y, vel):
    """Quiet playing is duller as well as softer."""
    if vel > .9:
        return y
    c = np.exp(-2 * np.pi * min(900 * 2 ** (vel * 5), 20000) / SR)
    lp = lfilter(np.array([1 - c], 'f4'), np.array([1, -c], 'f4'), y, axis=0)
    return .25 * y + .75 * lp


def note(banks, rng, name, midi, dur, vel, legato=False, slide=0., vib=0., last={}):
    """(samples, seconds of run-up before the beat)."""
    data, groups, keys, sustained = banks.get(name)
    k = keys[np.argmin(np.abs(keys - midi) + (keys < midi) * .1)]
    g = groups[k]
    i = rng.integers(len(g))
    if len(g) > 1 and last.get((name, k)) == i:
        i = (i + 1) % len(g)
    last[(name, k)] = i
    q = g[i]
    ratio = 2 ** ((midi - q[0] + rng.normal(0, .025)) / 12)
    att = q[3] if len(q) > 3 else 0
    if sustained:
        fast = dur < .35
        rel = .07 if fast else .13 if dur < .8 else .22 if dur < 2 else .5
        skip = min(att, .5) * (.95 if legato else .85 if fast else .45)
        run = min(max(0, att - skip) + .004, .14)
        n = int((dur + rel + run) * SR)
        fade = .045 if legato else .018 if fast else .03
    else:
        rel, skip, run = .35, 0, min(att, .08)
        n = int(min((dur + rel) if vel > 0 else dur, q[2] / SR / ratio) * SR) if dur < 90 else int(q[2] / ratio)
        fade = 0
    pos = np.arange(n, dtype='f8') * ratio
    if slide:
        m = min(n, int(.16 * SR))
        bend = np.zeros(n)
        bend[:m] = slide * (1 - np.linspace(0, 1, m)) ** 1.6
        pos = np.cumsum(ratio * 2 ** (bend / 12)) - ratio
    if vib and n > SR * .45:
        t = np.arange(n) / SR
        pos = pos + ratio * SR * .0011 * vib * np.clip((t - .25) / .5, 0, 1) * np.sin(2 * np.pi * 5.3 * t + rng.random() * 6) / 5.3 * 2.2
    pos = np.maximum(pos + skip * SR, 0)
    size = q[2]
    end = size - 2 - (0 if not sustained else int(.13 * SR))  # keep clear of the fade at the end of the stored note
    if sustained and pos[-1] > end:  # held longer than the recording: go round its steady middle, cross-faded
        a, z = int(max(skip * SR, size * .4)), end
        x = np.asarray(data[q[1]: q[1] + size], dtype='f4') / 32767
        f = min((z - a) // 3, 9000)
        loop = x[a:z].copy()
        w = np.linspace(0, 1, f)[:, None]
        loop[-f:] = loop[-f:] * np.cos(w * np.pi / 2) + x[a - f:a] * np.sin(w * np.pi / 2) if a >= f else loop[-f:]
        times = int(np.ceil((pos[-1] - z) / (z - a))) + 1
        x = np.concatenate([x[:a]] + [loop] * (times + 1))
    else:
        pos = pos[pos < size - 2]
        x = np.asarray(data[q[1]: q[1] + min(size, int(pos[-1]) + 3)], dtype='f4') / 32767
    ip = pos.astype('i8')
    fr = (pos - ip)[:, None].astype('f4')
    y = x[ip] * (1 - fr) + x[np.minimum(ip + 1, len(x) - 1)] * fr
    n = len(y)
    if fade:
        m = min(n, int(fade * SR))
        y[:m] *= np.linspace(0, 1, m, dtype='f4')[:, None]
    m = min(n, int(rel * SR))
    if sustained or dur + rel < q[2] / SR / ratio:
        y[-m:] *= (np.cos(np.linspace(0, np.pi / 2, m, dtype='f4')) ** 2)[:, None]
    if sustained and dur > 1.2:  # long notes breathe
        y *= np.interp(np.arange(n), [0, n * .45, n], [.82, 1.08, .8]).astype('f4')[:, None]
    return soften(y, vel) * float(vel), run


def loudness(x, quick=False):
    """Loudness in dB of the parts that are actually playing (BS.1770 weighting, near enough at 44.1 kHz)."""
    if quick:  # good enough to set one part against another
        n = int(.4 * SR / 3)
        x = x[: len(x) // 3 * 3].reshape(-1, 3, 2).mean(1)
        y = np.diff(x, axis=0, prepend=0) * 1.6 + x * .75  # treble counts for more
        p = (y[: len(y) // n * n].reshape(-1, n, 2) ** 2).mean(1).sum(1)
        p = p[p > 1e-7]
        return -99. if not len(p) else float(10 * np.log10(p[p > .1 * p.mean()].mean()))
    b, a = [1.5308, -2.6509, 1.1690], [1, -1.6636, .7125]
    y = lfilter(b, a, x[::1], axis=0)
    y = sosfilt(butter(2, 38, 'high', fs=SR, output='sos'), y, axis=0)
    n = int(.4 * SR)
    p = (y[: len(y) // n * n].reshape(-1, n, x.shape[1]) ** 2).mean(1).sum(1)
    if not len(p) or p.max() <= 1e-9:
        return -99.
    p = p[p > 1e-7]
    p = p[p > .1 * p.mean()]
    return float(-.691 + 10 * np.log10(p.mean()))


ROOMS = {'room': (.55, .012, 5500), 'inn': (.8, .015, 5000), 'air': (1.3, .02, 4500), 'hall': (2.1, .025, 5200), 'big': (2.8, .03, 5000), 'cave': (3.6, .045, 3200), 'cathedral': (5.0, .04, 4200)}


def room(name):
    """A stereo echo: a few early reflections, then a tail whose treble dies first."""
    rt, pre, top = ROOMS[name]
    rng = np.random.default_rng(3)
    n = int(rt * 1.25 * SR)
    t = np.arange(n) / SR
    ir = np.zeros((n, 2))
    for lo, hi, k in ((120, 500, 1.1), (500, 1800, 1.0), (1800, top, .6), (top, 11000, .3)):
        ir += sosfilt(butter(2, [lo, hi], 'band', fs=SR, output='sos'), rng.normal(size=(n, 2)), axis=0) * np.exp(-6.9 * t / (rt * k))[:, None] * (.75 if lo >= top else 1)
    ir *= np.minimum(1, t / max(.01, pre))[:, None]
    ir = np.concatenate([np.zeros((int(pre * SR), 2)), ir])
    for _ in range(9):
        i = int((.006 + rng.random() * (.03 + pre)) * SR)
        ir[i] += rng.choice([-1, 1], 2) * rng.uniform(.5, 1.2, 2) * np.abs(ir).max() * 2.2
    return (ir / np.sqrt((ir ** 2).sum(0))).astype('f4')


def add(buf, y, t, gain, pan):
    i = int(t * SR)
    if i < 0:
        y, i = y[-i:], 0
    y = y[: len(buf) - i]
    if len(y):
        buf[i: i + len(y)] += y * np.array([np.sqrt(1 - pan), np.sqrt(1 + pan)], 'f4') * gain


def master(x, target):
    x = sosfilt(butter(2, 32, 'high', fs=SR, output='sos'), x, axis=0)
    for _ in range(2):
        x = x * 10 ** ((target - loudness(x)) / 20)
        peak = np.abs(x).max(1)
        g = np.minimum(1, .84 / np.maximum(maximum_filter1d(peak, 441), 1e-6))  # look ahead 5 ms, then ease back
        g = uniform_filter1d(np.minimum(g, uniform_filter1d(g, 6000)), 300)
        x = x * g[:, None]
    return np.clip(x, -.89, .89).astype('f4')
