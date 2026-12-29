"""Turns the free recordings (see README.md) into tidy instrument banks for compose.py.

    python banks.py <folder with the downloaded libraries> <MuseScore_General_Full.sf2> <output folder>

Each pitched bank is <name>.npy (16-bit stereo, 44.1 kHz, all notes end to end) and <name>.json (one entry a note).
Notes are trimmed, tuned to the pitch actually heard, and brought to one loudness.
"""
import json, os, re, struct, subprocess, sys, tempfile
from concurrent.futures import ProcessPoolExecutor
import numpy as np, soundfile as sf

SR = 44100
SEMI = {'c': 0, 'd': 2, 'e': 4, 'f': 5, 'g': 7, 'a': 9, 'b': 11}
SSO = 'sso/Sonatina Symphonic Orchestra/Samples/'
V = 'VCSL/'
CH, ZI, SI, FI, SM = (V + x for x in ('Chordophones/Composite Chordophones/', 'Chordophones/Zithers/', 'Idiophones/Struck Idiophones/', 'Idiophones/Friction Idiophones/', 'Membranophones/Struck Membranophones/'))
AE = V + 'Aerophones/Edge-blown Aerophones/'

# name: (folder, pattern a file must match, seconds kept, sustained?)
PITCHED = {
    'violins': (SSO + '1st Violins', r'-sus-', 6, 1), 'violins_st': (SSO + '1st Violins', r'-stc-', 1.2, 0),
    'violins_pz': (SSO + '1st Violins', r'-piz-', 1.6, 0), 'violins_tr': (SSO + '1st Violins', r'-trm-', 6, 1),
    'violins2': (SSO + '2nd Violins', r'-sus-', 6, 1), 'violins2_st': (SSO + '2nd Violins', r'-stc-', 1.2, 0),
    'violas': (SSO + 'Violas', r'violas-sus-', 6, 1), 'violas_st': (SSO + 'Violas', r'violas-stc-', 1.2, 0),
    'violas_pz': (SSO + 'Violas', r'violas-piz-', 1.6, 0), 'violas_tr': (SSO + 'Violas', r'violas-trm-', 6, 1),
    'celli': (SSO + 'Celli', r'-sus-', 6, 1), 'celli_st': (SSO + 'Celli', r'-stc-', 1.4, 0), 'celli_pz': (SSO + 'Celli', r'-piz-', 2, 0),
    'celli_tr': (SSO + 'Celli', r'-trm-', 6, 1),
    'basses': (SSO + 'Basses', r'-sus-', 6, 1), 'basses_st': (SSO + 'Basses', r'-stc-', 1.4, 0), 'basses_pz': (SSO + 'Basses', r'-piz-', 2.2, 0),
    'fiddle': (SSO + 'Violin 2', r'arco_vib', 6, 1), 'fiddle_nv': (SSO + 'Violin 2', r'arco_non_vib', 5, 1), 'fiddle_sp': (SSO + 'Violin 2', r'spiccato', 1, 0),
    'viola': (SSO + 'Viola', r'-sus', 6, 1), 'cello': (SSO + 'Cello', r'^cello-[a-g]', 6, 1), 'cello_pz': (SSO + 'Cello', r'-piz-', 2, 0),
    'horns': (SSO + 'Horns', r'-sus-ff', 6, 1), 'horns_soft': (SSO + 'Horns', r'-sus-mp', 6, 1), 'horns_st': (SSO + 'Horns', r'-stc-', 1.2, 0),
    'horn': (SSO + 'Horn', r'.', 6, 1), 'trombones': (SSO + 'Trombones', r'-sus-', 6, 1), 'trombones_st': (SSO + 'Trombones', r'-stc-', 1.2, 0),
    'trumpets': (SSO + 'Trumpets', r'-sus-', 6, 1), 'trumpets_st': (SSO + 'Trumpets', r'-stc-', 1.2, 0), 'trumpet': (SSO + 'Trumpet', r'.', 6, 1),
    'tuba': (SSO + 'Tuba', r'-sus-', 6, 1), 'tuba_st': (SSO + 'Tuba', r'-stc-', 1.2, 0),
    'flute': (SSO + 'Flute 2', r'sus_vb_mf', 6, 1), 'flute_st': (SSO + 'Flute 2', r'stc_mf', 1, 0), 'altoflute': (SSO + 'Alto Flute', r'.', 6, 1),
    'piccolo': (SSO + 'Piccolo', r'.', 5, 1), 'oboe': (SSO + 'Oboe', r'.', 6, 1), 'coranglais': (SSO + 'Cor Anglais', r'.', 6, 1),
    'clarinet': (SSO + 'Clarinet', r'.', 6, 1), 'bassclarinet': (SSO + 'Bass Clarinet', r'.', 6, 1), 'bassoon': (SSO + 'Bassoon', r'.', 6, 1),
    'contrabassoon': (SSO + 'Contrabassoon', r'.', 6, 1),
    'women': (SSO + 'Chorus', r'-female-', 8, 1), 'men': (SSO + 'Chorus', r'-male-', 8, 1),
    'harp': (SSO + 'Harp', r'.', 5, 0), 'celesta': (SSO + 'Celeste', r'^celeste[-_].*[a-gA-G]#?\d', 4, 0), 'chimes': (SSO + 'Percussion', r'^chimes-', 7, 0),
    'folkharp': (CH + 'Folk Harp', r'v3', 5, 0), 'strumstick': (CH + 'Strumstick/Finger', r'vl3', 4, 0), 'zither': (ZI + 'Dan Tranh/Normal', r'_mf_|_f_', 5, 0),
    'psaltery': (ZI + 'Psaltery, Bowed and Plucked/LongBow', r'.', 6, 1), 'psaltery_pl': (ZI + 'Psaltery, Bowed and Plucked/Pluck', r'.', 4, 0),
    'harpsichord': (ZI + 'Harpsichord, French', r'(?i)^(?!.*rel).*[a-g]#?\d', 4, 0), 'piano': (ZI + 'Upright Piano, Knight', r'(?i)^(?!.*rel).*(mp|vl2|v2|_mf)', 6, 0),
    'recorder': (AE + 'Baroque Alto Recorder/SusVib', r'.', 6, 1), 'recorder_st': (AE + 'Baroque Alto Recorder/Staccato', r'.', 1, 0),
    'soprecorder': (AE + 'Baroque Soprano Recorder/Sustain', r'.', 6, 1), 'tenrecorder': (AE + 'Baroque Tenor Recorder/SusVib', r'.', 6, 1),
    'bassrecorder': (AE + 'Baroque Bass Recorder/SusVib', r'.', 6, 1), 'ocarina': (AE + 'Ocarina, Typical/Sustains/SusVib', r'.', 5, 1),
    'organ': (AE + 'Pipe Organ/Quiet', r'.', 8, 1), 'organ_full': (AE + 'Pipe Organ/Loud', r'.', 8, 1), 'portative': (AE + "Renaissance Organ/8'", r'.', 6, 1),
    'marimba': (SSO + 'Marimba', r'yarn[-_]mf', 2.5, 0), 'glock': (SI + 'Glockenspiel', r'soft', 4, 0), 'vibes': (SI + 'Vibraphone/Soft Mallets', r'.', 6, 0),
    'vibes_bow': (SI + 'Vibraphone/Bowed', r'.', 8, 1), 'xylo': (SI + 'Xylophone', r'(?i)[a-g]#?\d', 2, 0), 'handchimes': (SI + 'Hand Chimes', r'^sus', 7, 0),
    'balafon': (SI + 'Balafon/Traditional Mallet', r'.', 2, 0), 'glass': (FI + 'Wine Glasses/Sustains', r'.', 8, 1), 'kalimba': (V + 'Idiophones/Plucked Idiophones/Kalimba, Kenya', r'.', 3, 0),
    'banjo': ('ganjo/Common', r'.', 3, 0), 'accordion': ('button-accordion-HN', r'^Button', 6, 1), 'erhu': ('aliexpress-erhu/Samples/sus', r'.', 6, 1),
    'lyre': ('cithara-barbarica/Samples/finger', r'.', 5, 0), 'lyre_nail': ('cithara-barbarica/Samples/nail', r'.', 5, 0), 'upbass': ('karoryfer.sneakybass/Samples/pluck', r'_rr[12]', 3, 0),
    'timpani': (SSO + 'Percussion', r'^timpani-f-', 3, 0), 'timpani_roll': (SSO + 'Percussion', r'^timpani-roll-(?!crsc)', 6, 1),
}
# From the General MIDI bank: name: (program, bank, lowest, highest, sustained?)
GM = {
    'nylon': (24, 0, 40, 84, 0), 'steel': (25, 0, 40, 84, 0), 'mandolin': (25, 16, 52, 90, 0), 'dulcimer': (15, 0, 48, 90, 0), 'concertina': (23, 0, 48, 86, 1),
    'harmonica': (22, 0, 55, 88, 1), 'pipes': (109, 0, 50, 82, 1), 'shawm': (111, 0, 50, 84, 1), 'panflute': (75, 0, 55, 90, 1), 'whistle': (72, 0, 67, 98, 1),
    'lowwhistle': (77, 0, 50, 84, 1), 'koto': (107, 0, 48, 84, 0), 'sitar': (104, 0, 40, 76, 0), 'musicbox': (10, 0, 60, 96, 0), 'ooh': (53, 0, 48, 82, 1),
    'solovoice': (54, 0, 55, 84, 1), 'taiko_gm': (116, 0, 36, 60, 0),
}
# Bells and drums ring at pitches the detector can't name: trust the file names.
FIXED = {'chimes': 0, 'timpani': 0, 'timpani_roll': 19.6, 'taiko_gm': 0, 'kalimba': 12, 'glock': 12}
SHIFT = {'upbass': -12}
# Hits: name: (folder, pattern), quiet to loud where the file names say so.
P = SSO + 'Percussion'
HITS = {
    'bodhran_lo': (SM + 'Frame Drum', r'HDrumL_Hit_'), 'bodhran_mute': (SM + 'Frame Drum', r'HDrumL_HitMuted'), 'bodhran_hi': (SM + 'Frame Drum', r'HDrumS_Hit_'), 'bodhran_tap': (SM + 'Frame Drum', r'HDrumS_HitMuted'),
    'dum': (SM + 'Darbuka', r'_1_hit_vl2'), 'tek': (SM + 'Darbuka', r'_3_hit_vl2'), 'ka': (SM + 'Darbuka', r'_4_hit_vl1|_5_hit_vl1'), 'slap': (SM + 'Darbuka', r'_2_hit_vl2'),
    'bongo_hi': (SM + 'Bongos', r'BongoH_Hit1_v3'), 'bongo_lo': (SM + 'Bongos', r'BongoL_Hit1_v3'), 'conga': (SM + 'Conga', r'^Conga_HitN_v2'), 'tumba': (SM + 'Conga', r'Tumba_HitN_v2|Tumba_HitN_v3'),
    'cajon_lo': (SI + 'Cajon', r'hit1_f_'), 'cajon_hi': (SI + 'Cajon', r'hit3_f_|hit2_f_'), 'clap': (SI + 'Claps', r'^Clap'), 'tamb': (SI + 'Tambourine 1', r'Hit'),
    'wood': (SI + 'Woodblock', r'wood_click_f|wood_click_mp'),
    'wood_lo': (SI + 'Slit Drum', r'LogDrumLo'), 'wood_hi': (SI + 'Slit Drum', r'LogDrumHi'), 'claves': (SI + 'Claves', r'v2'), 'triangle': (SI + 'Triangles', r'Triangle1_Hit_'), 'fcymb': (P, r'finger_cymbal'),
    'sleigh': (SI + 'Sleigh Bells', r'Hit'), 'anvil': (SI + 'Anvil', r'v2|v3'), 'brake': (SI + 'Brake Drum', r'v2'), 'spoons': (P, r'castanets'),
    'snare': (P, r'^snare-(lh|rh)-(f|mf)'), 'snare_soft': (P, r'^snare-(lh|rh)-p'), 'rope': (SM + 'Snare Drum, Rope Tension/Hi', r'vl[34]'), 'rope_soft': (SM + 'Snare Drum, Rope Tension/Hi', r'vl[12]'),
    'bd': (SM + 'Bass Drum 1', r'v5|v7'), 'bd_soft': (SM + 'Bass Drum 1', r'v2|v3'), 'bigdrum': (SM + 'Bass Drum 2', r'hit_(f|ff|mf)'), 'tom_lo': (SM + 'Tom 2/Mallet', r'HitM_v[34]'), 'tom_hi': (SM + 'Tom 1/Mallet', r'HitM_v[34]'),
    'crash': (P, r'piatti'), 'cym_soft': (SI + 'Suspended Cymbal 1', r'hit_(mp|pp)'), 'cym_swell': (SI + 'Suspended Cymbal 1', r'cresc_(2s|1\.5s)'), 'cym_swell_long': (SI + 'Suspended Cymbal 1', r'cresc_4s'), 'cym_bow': (SI + 'Suspended Cymbal 1', r'bow_'),
    'gong': (SI + 'Gong 1', r'gong_(mf|p|f)\.'), 'tamtam': (P, r'^tamtam'), 'belltree': (P, r'bell_tree|bar_chimes'), 'hat': (SI + 'Hi-Hat Cymbal', r'HitC_v[34]'), 'timp_cresc': (P, r'timpani-roll-crsc-(a1|c2)'),
    'ratchet': (P, r'^ratchet'),
}


def read(p):
    x, sr = sf.read(p, dtype='float32', always_2d=True)
    x = np.repeat(x, 2, 1) if x.shape[1] == 1 else x[:, :2]
    if sr != SR:
        t = np.arange(0, len(x) - 1, sr / SR)
        x = np.stack([np.interp(t, np.arange(len(x)), x[:, c]) for c in (0, 1)], 1).astype('f4')
    return x


def trim(x, secs, sustained):
    m = np.abs(x).max(1)
    if not m.max():
        return x[:100]
    i = int(np.argmax(m > (0.05 if sustained else 0.12) * m.max()))
    x = x[max(0, i - (400 if sustained else 90)):][:int(secs * SR)].copy()
    n = min(len(x), int((0.12 if sustained else 0.25) * SR))
    x[-n:] *= np.linspace(1, 0, n)[:, None] ** 1.5
    return x


def level(x, win):
    w = int(win * SR)
    p = np.convolve((x ** 2).mean(1), np.ones(w) / w, 'valid')[:: w // 4] if len(x) > w else np.array([(x ** 2).mean()])
    return float(np.sqrt(p.max()) + 1e-9)


def pitch(x, want):
    """(clearness, midi heard, octave offset) near `want` or an octave or two away, or None: autocorrelation over the steady part."""
    y = x.mean(1)[SR // 8: SR // 8 + 24000]
    if len(y) < 6000:
        y = x.mean(1)
    y = y - y.mean()
    n = 1 << int(np.ceil(np.log2(2 * len(y))))
    a = np.fft.irfft(np.abs(np.fft.rfft(y, n)) ** 2)[: len(y)]
    a = a / (a[0] + 1e-12) / np.linspace(1, 0.2, len(y))
    found = []
    for o in (24, 12, 0, -12, -24):
        T = SR / (440 * 2 ** ((want + o - 69) / 12))
        lo, hi = int(T / 1.045), int(T * 1.045) + 2
        if lo < 6 or hi >= len(a) - 1:
            continue
        k = lo + int(np.argmax(a[lo:hi]))
        d = a[k - 1] - 2 * a[k] + a[k + 1]
        f = k + (float(np.clip(0.5 * (a[k - 1] - a[k + 1]) / d, -1, 1)) if d else 0)
        found.append((a[k], 69 + 12 * np.log2(SR / f / 440), o))
    if not found or max(found)[0] < 0.6:
        return None
    # a tone also repeats at twice its period, so the true pitch is the highest one that is nearly as clear as the best
    return next(q for q in found if q[0] > 0.86 * max(found)[0])


def tuned(x, near):
    """The pitch near `near` whose first eight harmonics are the strongest: slower, but not fooled by low plucked strings."""
    n = 1 << 18
    y = x[2500:50000].mean(1)
    sp = np.sqrt(np.abs(np.fft.rfft(y * np.hanning(len(y)), n)))
    c = near + np.arange(-1.6, 1.6, .025)
    hz = 440 * 2 ** ((c - 69) / 12)
    return float(c[int(np.argmax(sum(sp[np.minimum((k * hz * n / SR).astype(int), len(sp) - 1)] for k in range(1, 9))))])


def attack(x):
    """Seconds until a note has properly started, so it can be begun early and land on the beat."""
    e = np.sqrt(np.convolve((x[: SR // 2] ** 2).mean(1), np.ones(600) / 600, 'same'))
    return round(float(np.argmax(e > 0.5 * e.max()) / SR), 3)


def note_of(f):
    f = re.sub(r'\.(wav|flac)$', '', f)
    m = [k for k in re.finditer(r'(?:^|[-_ ])([A-Ga-g])(#|b)?(-?\d)(?=$|[-_ .])', f)]
    if not m:
        return None
    k = m[-1]
    return SEMI[k[1].lower()] + {'#': 1, 'b': -1, None: 0}[k[2]] + 12 * (int(k[3]) + 1)


def save(out, name, items, sustained):
    """items: (nominal midi, samples)."""
    heard = [(n, x, pitch(x, n)) for n, x in items]
    offs = [h[1] - n for n, _, h in heard if h]
    shift = FIXED[name] if name in FIXED else SHIFT[name] if name in SHIFT else 12 * round(float(np.median(offs)) / 12) if offs else 0
    data, idx, at = [], [], 0
    for n, x, h in sorted(heard, key=lambda q: q[0]):
        true = n + shift
        if h and abs(h[1] - true) < 1.6:  # some second takes are really the next note up
            true = h[1]
        elif h and abs((h[1] - true + 6) % 12 - 6) < 1.6:  # octave slip of the detector: keep only the fine tuning
            true += (h[1] - true + 6) % 12 - 6
        if name not in FIXED and len(x) > 8000:
            t = tuned(x, true)
            true = t if abs(t - true) > 0.35 else true
        x = np.clip(x * (0.12 / level(x, 0.2)), -0.99, 0.99)
        if name == 'timpani':  # each drum's own ring
            sp = np.abs(np.fft.rfft(x[6000:90000].mean(1), 1 << 18))
            lo, hi = (int(440 * 2 ** ((n + 19.5 + k - 69) / 12) * (1 << 18) / SR) for k in (-1.6, 1.6))
            true = 69 + 12 * np.log2((lo + int(np.argmax(sp[lo:hi]))) * SR / (1 << 18) / 440)
        data.append((x * 32767).astype('i2'))
        idx.append([round(float(true), 3), at, len(x), attack(x)])
        at += len(x)
    np.save(f'{out}/{name}.npy', np.concatenate(data))
    json.dump({'sustained': bool(sustained), 'notes': idx}, open(f'{out}/{name}.json', 'w'))
    return f'{name}: {len(idx)} notes {idx[0][0]:.0f}-{idx[-1][0]:.0f} shift {shift} spread {np.std([o - shift for o in offs]) if offs else -1:.2f} unheard {sum(1 for h in heard if not h[2])}'


def files(root, folder, pat):
    d = os.path.join(root, folder)
    return sorted(os.path.join(p, f) for p, _, fs in os.walk(d) for f in fs if re.search(pat, f) and f.lower().endswith(('.wav', '.flac'))) if os.path.isdir(d) else []


def do_pitched(a):
    root, out, name = a
    folder, pat, secs, sus = PITCHED[name]
    items = [(note_of(os.path.basename(f)), f) for f in files(root, folder, pat)]
    items = [(n, trim(read(f), secs, sus)) for n, f in items if n is not None]
    items = [(n, x) for n, x in items if len(x) > 2000]
    return save(out, name, items, sus) if items else f'{name}: NOTHING FOUND'


def vlq(n):
    b = [n & 127]
    while n := n >> 7:
        b.insert(0, n & 127 | 128)
    return bytes(b)


def do_gm(a):
    sf2, out, name = a
    prog, bank, lo, hi, sus = GM[name]
    notes = list(range(lo, hi + 1, 2))
    step, hold = 5.0, 4.0 if sus else 3.0  # seconds; 480 ticks = 0.5 s
    ev = b'\x00\xb0\x00' + bytes([bank]) + b'\x00\xb0\x20\x00' + b'\x00\xc0' + bytes([prog])
    gap = 0
    for n in notes:
        ev += vlq(gap) + bytes([0x90, n, 96]) + vlq(int(hold * 960)) + bytes([0x80, n, 0])
        gap = int((step - hold) * 960)
    ev += vlq(960) + b'\xff\x2f\x00'
    with tempfile.TemporaryDirectory() as t:
        open(t + '/a.mid', 'wb').write(b'MThd' + struct.pack('>IHHH', 6, 0, 1, 480) + b'MTrk' + struct.pack('>I', len(ev)) + ev)
        subprocess.run(['fluidsynth', '-q', '-ni', '-R', '0', '-C', '0', '-g', '0.6', '-r', str(SR), '-F', t + '/a.wav', sf2, t + '/a.mid'], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        x = read(t + '/a.wav')
    return save(out, name, [(n, trim(x[int(i * step * SR): int((i * step + step - 0.05) * SR)], 4.6 if not sus else 3.95, sus)) for i, n in enumerate(notes)], sus)


def do_hits(a):
    root, out, name = a
    folder, pat = HITS[name]
    data, idx, at = [], [], 0
    for f in files(root, folder, pat):
        x = trim(read(f), 9 if name in ('gong', 'tamtam', 'cym_bow') else 5, False) if 'swell' not in name and 'cresc' not in name else read(f)[: 8 * SR]
        x = np.clip(x * (0.16 / level(x, 0.06)), -0.99, 0.99)
        data.append((x * 32767).astype('i2')); idx.append([0, at, len(x)]); at += len(x)
    if not idx:
        return f'{name}: NOTHING FOUND'
    np.save(f'{out}/{name}.npy', np.concatenate(data))
    json.dump({'hit': True, 'notes': idx}, open(f'{out}/{name}.json', 'w'))
    return f'{name}: {len(idx)} hits'


if __name__ == '__main__':
    root, sf2, out = sys.argv[1:4]
    os.makedirs(out, exist_ok=True)
    only = sys.argv[4:]  # names, to redo just those
    todo = [(f, r, n) for f, r, ns in ((do_pitched, root, PITCHED), (do_gm, sf2, GM), (do_hits, root, HITS)) for n in ns if not only or n in only]
    with ProcessPoolExecutor(4) as ex:
        jobs = [ex.submit(f, (r, out, n)) for f, r, n in todo]
        for j in jobs:
            try:
                print(j.result())
            except Exception as e:  # say which one, and carry on with the rest
                print('FAILED', repr(e))
