"""
Makes the knocks of the dice (src/renderer/src/audio/dice/*.ogg) from Kenney's recordings, which are CC0 (kenney.nl):
real plastic dice falling on a table, casino chips, and small knocks on wood, metal and glass.

    npm pack game-sound-effects@0.2.6      (it holds Kenney's packs)
    python3 scripts/dice-sounds/build.py <unpacked>/package/public/sounds

Each file is eight takes of one knock, SLOT seconds apart (DICE_SLOT in diceSounds.ts). What the die is made of and what
it falls on are kept apart, so any die can fall on any table and two dice can knock together with no table in it.
"""
import os, subprocess, sys
import numpy as np

SR = 44100
SLOT = 0.6
TAKES = 8
SRC = sys.argv[1]
OUT = os.path.join(os.path.dirname(__file__), '../../src/renderer/src/audio/dice')
rng = np.random.default_rng(7)


def load(name):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{SRC}/{name}.mp3', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(np.float64)


def band(x, lo=0.0, hi=1e9, soft=0.35):
    """Keep lo..hi Hz with gentle edges."""
    n = len(x) + 4096
    f = np.maximum(np.fft.rfftfreq(n, 1 / SR), 1)
    g = 1 / (1 + (lo / f) ** (2 / soft)) if lo else np.ones_like(f)
    if hi < SR / 2:
        g = g / (1 + (f / hi) ** (2 / soft))
    return np.fft.irfft(np.fft.rfft(x, n) * g, n)[: len(x)]


def pitch(x, k):
    """k times higher (and as much shorter), cleanly: stretched in the spectrum."""
    n = int(len(x) / k)
    X = np.fft.rfft(x)
    Y = np.zeros(n // 2 + 1, complex)
    m = min(len(X), len(Y))
    Y[:m] = X[:m]
    return np.fft.irfft(Y, n) * (n / len(x))


def trim(x, ms, fade=0.35):
    """From just before the blow, faded out by `ms`."""
    a = np.abs(x)
    start = max(0, int(np.argmax(a > 0.12 * a.max())) - 40)
    n = int(SR * ms / 1000)
    y = np.zeros(n)
    part = x[start : start + n]
    y[: len(part)] = part
    k = int(n * fade)
    y[-k:] *= np.cos(np.linspace(0, np.pi / 2, k)) ** 2
    y[:20] *= np.linspace(0, 1, 20)
    return y


def loud(x, peak=0.8):
    return x * peak / np.abs(x).max()


def mix(*parts):
    n = max(len(x) for x, _ in parts)
    y = np.zeros(n)
    for x, g in parts:
        y[: len(x)] += loud(x) * g
    return loud(y)


def cut(name, at, ms):
    return load(name)[int(at * SR / 1000) :][: int(ms * SR / 1000)]


# Single knocks out of recordings of real dice, by where they fall in each (milliseconds).
real = [('die-throw-1', 0), ('die-throw-1', 121), ('die-throw-2', 0), ('die-throw-2', 143), ('die-throw-2', 273), ('die-throw-3', 0), ('die-throw-3', 231), ('die-throw-4', 0)]
real = [cut(f'casino-audio/{n}', max(0, a), 80) for n, a in real]
chips = [load(f'casino-audio/chips-collide-{i}') for i in (1, 2, 3, 4)] + [load(f'casino-audio/chip-lay-{i}') for i in (1, 2)] + [load(f'casino-audio/chips-stack-{i}') for i in (1, 2)]
hit = lambda kind: [load(f'impact-sounds/{kind}_00{i % 5}') for i in range(TAKES)]
metal, wood, glass = hit('impactMetal_light'), hit('impactWood_light'), hit('impactGlass_light')
vary = lambda i, spread=0.06: 1 + spread * (((i * 5) % TAKES) / (TAKES - 1) * 2 - 1)

plastic = lambda i: trim(band(real[i], 650), 70)
sets = {
    # the die itself
    'plastic': lambda i: mix((plastic(i), 1), (trim(band(pitch(chips[i], 0.62 * vary(i)), 1200, 11000), 45), 0.55)),
    'metal': lambda i: mix((trim(band(pitch(metal[i], 1.25 * vary(i, 0.1)), 700), 420), 0.8), (trim(band(pitch(metal[(i + 3) % 8], 1.9 * vary(i)), 1500), 260), 0.4), (plastic(i), 0.35)),
    'wood': lambda i: mix((trim(band(pitch(wood[i], 2.3 * vary(i, 0.12)), 350, 8000), 90), 1), (trim(band(real[i], 700, 7000), 45), 0.5)),
    'glass': lambda i: mix((trim(band(pitch(glass[i], 2.0 * vary(i, 0.1)), 1100), 230), 0.8), (trim(band(pitch(chips[i], 0.95), 2500), 45), 0.4)),
    'stone': lambda i: mix((trim(band(pitch(chips[i], 0.42 * vary(i)), 600, 4800), 70), 1), (plastic(i), 0.4)),
    'bone': lambda i: mix((trim(band(real[(i + 3) % 8], 450, 8000), 60), 0.9), (trim(band(pitch(wood[i], 3.6 * vary(i)), 700, 9000), 50), 0.55)),
    # what it falls on
    'on-felt': lambda i: loud(trim(band(real[i], 60, 330), 110)),
    'on-wood': lambda i: mix((trim(band(real[i], 60, 900), 110), 1), (trim(band(wood[i], 80, 900), 130), 0.35)),
    'on-stone': lambda i: mix((trim(band(pitch(real[i], 1.7), 160, 1500), 60), 1), (trim(band(pitch(chips[i], 0.3), 300, 1800), 50), 0.4)),
}

# Liquid in a die: short swells cut from recordings of water being poured and stirred (OpenGameArt, CC0, in the same package).
water = [('pour-1', 60, 1.1), ('pour-1', 300, 1.15), ('water_flow-1', 380, 1.5), ('pour-2', 1500, 1.45), ('pour-1', 420, 1.25), ('water_flow-1', 940, 1.4), ('pour-2', 1000, 1.7), ('water_flow-1', 1600, 1.6)]


def swell(i):
    name, at, k = water[i]
    x = band(pitch(cut(f'opengameart/{name}', at, 520 * k), k), 380, 5200)
    n = int(SR * 0.4)
    y = np.zeros(n)
    y[: min(n, len(x))] = x[:n]
    t = np.linspace(0, 1, n)
    return loud(y * np.minimum(1, t / 0.18) ** 1.5 * np.cos(t * np.pi / 2) ** 1.3)


sets['slosh'] = swell

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for name, make in ((n, m) for n, m in sets.items() if n in (sys.argv[2:] or sets)):
        y = np.zeros(int(SR * SLOT * TAKES))
        for i in range(TAKES):
            x = make(i)
            # Alike in loudness as heard (energy over 30 ms), not in peak.
            x = x * 0.16 / np.sqrt((x[: int((0.3 if name == 'slosh' else 0.03) * SR)] ** 2).mean())
            x = x * min(1, 0.95 / np.abs(x).max())
            a = int(i * SLOT * SR)
            y[a : a + len(x)] = x
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libvorbis', '-q:a', '6', f'{OUT}/{name}.ogg'], input=y.astype(np.float32).tobytes(), check=True)
