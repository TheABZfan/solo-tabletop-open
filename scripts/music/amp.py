"""Electric guitars, bass and rock drums for the power metal set: the clean recordings, a guitar amp and speaker, and the drum kit's
microphones mixed down. `python amp.py <downloads> <banks>` prepares the recordings once."""
import json, os, re, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
import soundfile as sf
from scipy.signal import butter, fftconvolve, lfilter, resample_poly, sosfilt
from scipy.ndimage import maximum_filter1d, uniform_filter1d

SR = 44100
SEMI = {'c': 0, 'd': 2, 'e': 4, 'f': 5, 'g': 7, 'a': 9, 'b': 11}


# ---------------------------------------------------------------- filters
def bi(kind, f, q=.707, db=0., fs=SR):
    """One equaliser band."""
    A, w = 10 ** (db / 40), 2 * np.pi * f / fs
    c, a = np.cos(w), np.sin(w) / (2 * q)
    if kind == 'peak':
        b0, b1, b2, a0, a1, a2 = 1 + a * A, -2 * c, 1 - a * A, 1 + a / A, -2 * c, 1 - a / A
    else:
        s = 2 * np.sqrt(A) * a
        k = 1 if kind == 'low' else -1
        b0, b1, b2 = A * ((A + 1) - k * (A - 1) * c + s), k * 2 * A * ((A - 1) - k * (A + 1) * c), A * ((A + 1) - k * (A - 1) * c - s)
        a0, a1, a2 = (A + 1) + k * (A - 1) * c + s, -k * 2 * ((A - 1) + k * (A + 1) * c), (A + 1) + k * (A - 1) * c - s
    return np.array([[b0 / a0, b1 / a0, b2 / a0, 1, a1 / a0, a2 / a0]])


def eq(x, *bands):
    for b in bands:
        x = sosfilt(bi(*b), x, axis=0)
    return x


def cut(x, f, kind, order=2, fs=SR):
    return sosfilt(butter(order, f, kind, fs=fs, output='sos'), x, axis=0)


def squash(x, thresh, ratio, attack=.004, release=.09):
    """A compressor on the level of the loudest side."""
    p = np.abs(x) if x.ndim == 1 else np.abs(x).max(1)
    p = maximum_filter1d(p, max(3, int(attack * SR)))
    e = np.maximum(uniform_filter1d(p, int(release * SR)), 1e-6)
    g = np.minimum(1, (e / thresh) ** (1 / ratio - 1)).astype('f4')
    return x * (g if x.ndim == 1 else g[:, None])


def _cab():
    """A 4x12 speaker with a microphone close to the cone, as a short filter: thump at 110 Hz, a dip in the low mids, bite around 3 kHz, nothing above 6."""
    n = 1 << 14
    f = np.fft.rfftfreq(n, 1 / SR)
    pts = [(20, -40), (60, -14), (85, -2), (115, 3), (200, 0), (420, -4.5), (700, -3.5), (1100, -1), (1700, 1.5), (2400, 4), (3100, 5.5), (3900, 3), (4700, 1), (5400, -5), (6500, -15), (8000, -26), (11000, -42), (22050, -70)]
    db = np.interp(np.log(np.maximum(f, 20)), np.log([p[0] for p in pts]), [p[1] for p in pts])
    rng = np.random.default_rng(12)
    r = np.interp(np.log(np.maximum(f, 20)), np.linspace(np.log(20), np.log(22050), 90), rng.normal(0, 1.3, 90))  # small bumps, as real speakers have
    m = np.log(10 ** ((db + r) / 20))
    c = np.fft.irfft(m)
    c[1:n // 2] *= 2
    c[n // 2 + 1:] = 0
    ir = np.fft.irfft(np.exp(np.fft.rfft(c)))[:2400]
    return (ir * np.linspace(1, 0, 2400) ** .5).astype('f4')


CAB = None


def amp(x, drive=1., lead=False, fuzz=False):
    """A high-gain guitar amp on one clean guitar track: tightened low end, three valve stages, the speaker. `fuzz` is the filthy one."""
    global CAB
    CAB = _cab() if CAB is None else CAB
    if fuzz:  # a torn-speaker pedal in front: lopsided clipping, loose lows, a wash of octaves
        y = resample_poly(eq(cut(x, 48, 'high'), ('peak', 500, .6, 5)), 4, 1).astype('f4') * 26 * drive
        y = np.where(y > 0, np.tanh(y), np.tanh(y * .55) * .8) + .16 * np.abs(np.tanh(y * .7))
        y = resample_poly(cut(y, 6500, 'low', 1, SR * 4), 1, 4).astype('f4')
        x = cut(y, 55, 'high') * .1 + x * .3
    x = cut(x, 95 if not lead else 150, 'high')
    x = eq(x, ('peak', 800, .6, 7 if not lead else 9), ('high', 2200, .7, 7))  # the green pedal in front, and bright pickups
    y = resample_poly(x, 4, 1).astype('f4')
    fs = SR * 4
    y = np.tanh(y * 5 * drive)
    y = cut(y, 220 if lead else 90 if fuzz else 160, 'high', 1, fs)
    y = np.tanh(y * (7 if not lead else 8) + .18) - np.tanh(.18)
    y = cut(cut(y, 70, 'high', 1, fs), 9500, 'low', 1, fs)
    y = np.tanh(y * 3.2 - .12) + np.tanh(.12)
    y = resample_poly(y, 1, 4).astype('f4')
    y = eq(y, ('low', 200, .7, 1 if not lead else 0), ('peak', 420, .8, -4 if not lead else 0), ('peak', 1500, .8, 1.5 if not lead else 2.5), ('high', 2600, .7, 7 if not lead else 4))
    y = fftconvolve(y, CAB)[: len(x)]
    if fuzz:  # fat and dirty in the middle rather than bright
        y = eq(y, ('peak', 230, .7, 3), ('peak', 750, .7, 4), ('high', 3200, .7, -4))
    if not lead:  # palm mutes thump, but must not boom
        low = cut(y, 260, 'low', 2)
        y = y - low + squash(low, max(1e-6, float(np.sqrt((low ** 2).mean()))) * .7, 5, .004, .05)
    return cut(y, 75 if not lead else 140, 'high', 4).astype('f4')


def bass_amp(x):
    """Clean lows under gritty mids."""
    low = squash(cut(cut(x, 240, 'low', 4), 38, 'high', 2), .12, 5) * 1.0
    grit = cut(np.tanh(cut(x, 240, 'high', 2) * 16), 4200, 'low', 4) * .085
    y = low + eq(grit, ('peak', 900, .8, 3), ('peak', 2600, 1., 3))
    return y.astype('f4')


# ---------------------------------------------------------------- preparing the recordings
def _read(f):
    x, sr = sf.read(f, dtype='f4', always_2d=True)
    x = x.mean(1)
    return x if sr == SR else resample_poly(x, SR, sr).astype('f4')


def _note(f):
    m = re.search(r'(?:^|_)([a-g])(b?)(\d)_', os.path.basename(f))
    return SEMI[m[1]] - (1 if m[2] else 0) + 12 * int(m[3])


def _hz(x, near):
    """The real pitch near a note, from its first eight harmonics."""
    n = 1 << 18
    y = x[3000:60000]
    sp = np.sqrt(np.abs(np.fft.rfft(y * np.hanning(len(y)), n)))
    c = near + np.arange(-1.2, 1.2, .01)
    hz = 440 * 2 ** ((c - 69) / 12)
    return float(c[int(np.argmax(sum(sp[np.minimum((k * hz * n / SR).astype(int), len(sp) - 1)] for k in range(1, 9))))])


def _strings(a):
    out, name, fs, secs = a
    data, idx, at = [], [], 0
    for f in sorted(fs):
        try:
            x = cut(_read(f), 35, 'high')
        except sf.LibsndfileError:  # one or two files in the library are broken
            continue
        e = np.abs(x)
        i = int(np.argmax(e > .1 * e.max()))
        x = x[max(0, i - 60): i + int(secs * SR)].copy()
        x[:40] *= np.linspace(0, 1, 40)
        m = min(len(x), 4000)
        x[-m:] *= np.linspace(1, 0, m)
        x *= .1 / (np.sqrt((x[2000:14000] ** 2).mean()) + 1e-9)
        n = _note(f)
        n = _hz(x, n) if len(x) > 30000 else n
        data.append((np.clip(x, -1, 1) * 32767).astype('i2'))
        idx.append([round(n, 3), at, len(x)])
        at += len(x)
    np.save(f'{out}/{name}.npy', np.concatenate(data))
    json.dump({'notes': idx}, open(f'{out}/{name}.json', 'w'))
    d = [q[0] - round(q[0]) for q in idx]
    return f'{name}: {len(idx)} notes {idx and min(q[0] for q in idx):.1f}-{max(q[0] for q in idx):.1f}, off by {np.mean(d):.2f} +- {np.std(d):.2f}'


KIT = {  # hit: (folder, its own microphones with levels and sides, seconds kept)
    'kickL': ('KdrumL', {'KdrumL': (1, 0)}, .5), 'kickR': ('KdrumR', {'KdrumR': (1, 0)}, .5),
    'snare': ('Snare', {'Snare_top': (1, 0), 'Snare_bottom': (-.45, 0)}, .9),
    'tom1': ('Tom1', {'Tom1': (1, -.45)}, 1.3), 'tom2': ('Tom2', {'Tom2': (1, -.15)}, 1.3), 'tom3': ('Tom3', {'Tom3': (1, .2)}, 1.4), 'tom4': ('Tom4', {'Tom4': (1, .5)}, 1.6),
    'hat': ('HihatClosed', {'Hihat': (.8, -.4)}, .5), 'hatopen': ('HihatOpen', {'Hihat': (.8, -.4)}, 1.4),
    'rideL': ('RideL', {'RideL': (.7, -.5)}, 2.5), 'ride': ('RideR', {'RideR': (.7, .5)}, 2.5), 'bell': ('RideRBell', {'RideR': (.7, .5)}, 2.),
    'crashL': ('CrashL', {}, 4.), 'crashR': ('CrashR', {}, 4.), 'china': ('China', {}, 3.),
}


def _drum(a):
    root, out, name = a
    folder, own, secs = KIT[name]
    d = f'{root}/DrumGizmo.MuldjordKit/DrumGizmo/MuldjordKit/Samples/{folder}'
    hits = sorted({int(f.split('-')[0]) for f in os.listdir(d) if f.endswith('.flac')})
    got = []
    n = int(secs * SR)

    def mic(k, m):
        f = f'{d}/{k}-{folder}-{m}.flac'
        if not os.path.exists(f):
            return np.zeros(n, 'f4')
        x = _read(f)[:n + 4000]
        return np.pad(x, (0, max(0, n + 4000 - len(x))))
    for k in hits:
        oh, amb = [np.stack([mic(k, m + 'L'), mic(k, m + 'R')], 1) for m in ('OH', 'Amb')]
        close = {m: mic(k, m) for m in own}
        ref = next(iter(close.values())) if close else oh.max(1)
        e = np.abs(ref)
        i = max(0, int(np.argmax(e > .12 * e.max())) - 40)
        got.append((float(np.sqrt((ref[i:i + 6000] ** 2).mean())), oh[i:i + n], amb[i:i + n], {m: x[i:i + n] for m, x in close.items()}))
    got.sort(key=lambda q: q[0])
    got = got[len(got) // 3:]  # the hard hits; soft ones are only needed for nuance
    data, idx, at = [], [], 0
    for lev, oh, amb, close in got:
        y = np.zeros((n, 2), 'f4')
        for m, x in close.items():
            g, pan = own[m]
            if name.startswith('kick'):
                x = eq(cut(x, 38, 'high'), ('peak', 62, 1.1, 6), ('peak', 320, .7, -11), ('peak', 3800, .8, 15), ('high', 7000, .7, 5)) * np.exp(-np.maximum(0, np.arange(len(x)) / SR - .1) * 14)
            elif name == 'snare':
                x = eq(cut(x, 110, 'high'), ('peak', 210, 1., 4), ('peak', 600, .9, -5), ('peak', 4500, .7, 5), ('high', 8000, .7, 3)) * np.exp(-np.maximum(0, np.arange(len(x)) / SR - .16) * 9)
            elif name.startswith('tom'):
                x = eq(cut(x, 55, 'high'), ('peak', 110, .9, 5), ('peak', 450, .8, -8), ('peak', 4200, .8, 7)) * np.exp(-np.maximum(0, np.arange(len(x)) / SR - .35) * 6)
            else:
                x = cut(x, 400, 'high')
            y += (x * g)[: n, None] * np.array([np.sqrt(1 - pan), np.sqrt(1 + pan)], 'f4')
        peak = np.abs(y).max()
        if close and name in ('kickL', 'kickR', 'snare', 'tom1', 'tom2', 'tom3', 'tom4'):
            room = cut(oh, 250 if not name.startswith('kick') else 900, 'high')
            y = y / peak + room / (np.abs(room).max() + 1e-9) * (.28 if name == 'snare' else .16 if name.startswith('tom') else .05)
            a = cut(amb, 180, 'high')
            y += a / (np.abs(a).max() + 1e-9) * (.22 if name == 'snare' else .14 if name.startswith('tom') else .03)
        else:
            o = eq(cut(oh, 350, 'high', 2), ('high', 7000, .7, 2))
            y = (y / peak * .7 if close else 0) + o / (np.abs(o).max() + 1e-9)
        y = y / np.abs(y).max() * .9 * (.75 + .25 * lev / got[-1][0])
        m = min(n, int(.12 * SR))
        y[-m:] *= np.linspace(1, 0, m)[:, None]
        data.append((y * 32767).astype('i2'))
        idx.append([at, n])
        at += n
    np.save(f'{out}/{name}.npy', np.concatenate(data))
    json.dump(idx, open(f'{out}/{name}.json', 'w'))
    return f'{name}: {len(idx)} of {len(hits)} hits'


if __name__ == '__main__':
    root, out = sys.argv[1], sys.argv[2] + '/metal'
    os.makedirs(out, exist_ok=True)
    g = f'{root}/karoryfer.black-and-green-guitars/Samples'
    jobs = [(out, c, [f'{g}/{c}/ord/{f}' for f in os.listdir(f'{g}/{c}/ord') if re.search(r'_(f|mf)_', f)], 5.) for c in ('green', 'black')]
    b = f'{root}/karoryfer.growlybass/sustain'
    jobs.append((out, 'bass', [f'{b}/{f}' for f in os.listdir(b) if re.search(r'_ff?_', f)], 3.))
    with ProcessPoolExecutor(4) as ex:
        for r in list(ex.map(_drum, [(root, out, k) for k in KIT])) + list(ex.map(_strings, jobs)):
            print(r)
