#!/usr/bin/env python3
"""
Music bed for the build-history film, synthesised from scratch (numpy/scipy,
no samples): felt piano and music box over a warm pad, in D-flat major.

Each print landing in the film gets a chord change and a music-box note
(times from film-events.json, written by film.mjs). The pad opens up while
the prints deal into the contact sheet and resolves to the tonic as the live
site grows in, then everything fades under the end card.

  python3 scripts/build-history/film-music.py <film-events.json> <out.wav>
"""
import json
import sys

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, fftconvolve, sosfilt

SR = 48000
rng = np.random.default_rng(7)

ev = json.load(open(sys.argv[1]))
out = sys.argv[2]
DUR = float(ev["duration"])
P = ev["phases"]
N = int(DUR * SR) + SR
L = np.zeros(N)
R = np.zeros(N)


def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def smooth(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def add(sig, t0, gain=1.0, pan=0.0):
    i = int(t0 * SR)
    if i >= N:
        return
    sig = sig[: N - i]
    a = np.sqrt((1 - pan) / 2)
    b = np.sqrt((1 + pan) / 2)
    L[i : i + len(sig)] += sig * gain * a
    R[i : i + len(sig)] += sig * gain * b


# ---------- voices ----------
def felt_piano(m, vel=0.5, length=4.0):
    t = np.arange(int(length * SR)) / SR
    f0 = hz(m)
    B = 0.00018
    s = np.zeros_like(t)
    # lower notes ring longer; felt hammer = soft top partials
    base = 0.9 + 0.012 * max(0, m - 48) * 9
    for k in range(1, 11):
        fk = k * f0 * np.sqrt(1 + B * k * k)
        if fk > 9000:
            break
        amp = (1 / k ** 1.4) * np.exp(-(k - 1) * (0.55 - 0.25 * vel))
        dec = base * (0.55 + 0.32 * k)
        s += amp * np.exp(-dec * t) * np.sin(2 * np.pi * fk * t + rng.uniform(0, 6.28))
    att = np.minimum(1, t / 0.007)
    s *= att * att
    # felt thump
    th = rng.normal(0, 1, len(t)) * np.exp(-t / 0.004) * 0.05
    th = sosfilt(butter(2, 900, "low", fs=SR, output="sos"), th)
    s = s + th
    rel = np.clip((length - t) / 0.4, 0, 1)
    return s * rel * vel


def music_box(m, vel=0.4, length=3.2):
    t = np.arange(int(length * SR)) / SR
    f0 = hz(m)
    s = (
        np.sin(2 * np.pi * f0 * t) * np.exp(-1.25 * t)
        + 0.22 * np.sin(2 * np.pi * 2.0 * f0 * t) * np.exp(-2.6 * t)
        + 0.07 * np.sin(2 * np.pi * 5.35 * f0 * t) * np.exp(-7.0 * t)
    )
    att = np.minimum(1, t / 0.002)
    return s * att * vel


def pad(notes, t0, t1, bright_fn, gain_fn, att=1.6, rel=2.2):
    """Additive detuned-saw pad; brightness and gain follow the film."""
    n0 = int(t0 * SR)
    n1 = min(N, int((t1 + rel) * SR))
    t = np.arange(n0, n1) / SR
    env = smooth((t - t0) / att) * (1 - smooth((t - t1) / rel))
    br = bright_fn(t)
    g = gain_fn(t)
    outL = np.zeros_like(t)
    outR = np.zeros_like(t)
    for vi, m in enumerate(notes):
        f0 = hz(m)
        for d, pan in ((-5.0, -0.6), (0.0, 0.0), (5.0, 0.6)):
            f = f0 * 2 ** (d / 1200)
            vib = 1 + 0.0012 * np.sin(2 * np.pi * (0.17 + 0.03 * vi) * t + vi)
            ph = 2 * np.pi * np.cumsum(np.full_like(t, f) * vib) / SR + rng.uniform(0, 6.28)
            v = np.zeros_like(t)
            for k in range(1, 13):
                if k * f > 7000:
                    break
                v += (1 / k) * np.exp(-(k - 1) / br) * np.sin(k * ph)
            a = np.sqrt((1 - pan) / 2)
            b = np.sqrt((1 + pan) / 2)
            outL += v * a
            outR += v * b
    sc = 0.5 * env * g / (len(notes) * 3)
    L[n0:n1] += outL * sc
    R[n0:n1] += outR * sc


# ---------- harmony (D-flat major) ----------
CH = {
    "I": [49, 56, 60, 63, 65],  # Dbmaj9
    "vi": [46, 53, 56, 60, 61],  # Bbm9
    "IV": [42, 49, 53, 58, 60],  # Gbmaj7 (add 9 feel)
    "V": [44, 51, 54, 58, 61],  # Ab sus (Gb, Bb, Db on top)
    "Iwide": [37, 49, 56, 60, 65, 68],
}
ROOT = {"I": 37, "vi": 34, "IV": 30, "V": 32, "Iwide": 37}

prints = ev["prints"]
pt = [p["t"] for p in prints]
scrub = P["scrubStart"]
fan = P["fanStart"]
sheet = P["sheet"]
grow = P["growStart"]
live = P["live"]
pan_down = P["panDown"]
pan_up = P["panUp"]
facts = P["facts"]
endc = P["endCard"]

# chord plan: (start, chord)
plan = [(0.0, "I")]
cyc = ["I", "vi", "IV", "V"]
for i, t in enumerate(pt):
    plan.append((t, cyc[i % 4]))
plan += [
    (fan, "IV"),
    (sheet, "V"),
    (live - 0.6, "Iwide"),
    (pan_down + 1.0, "vi"),
    (pan_up, "IV"),
    (facts - 0.4, "I"),
]
plan.sort()
# merge identical consecutive chords
merged = []
for t, c in plan:
    if merged and merged[-1][1] == c:
        continue
    merged.append((t, c))
plan = merged


def chord_at(t):
    c = plan[0][1]
    for s, n in plan:
        if t >= s:
            c = n
    return c


# brightness: closed early, opens through the contact sheet, peaks on the live site
def bright(t):
    b = 1.6 + 0.9 * smooth((t - scrub) / 6)
    b += 3.4 * smooth((t - fan) / (live - fan)) * (1 - smooth((t - live - 1.5) / 6))
    return b + 0.6 * smooth((t - facts) / 3) * (1 - smooth((t - endc) / 2))


def pad_gain(t):
    g = 0.75 + 0.25 * smooth((t - 1.0) / 3)
    g *= 1 + 0.55 * smooth((t - fan) / (live - fan)) * (1 - smooth((t - live - 1.0) / 5))
    return g


for i, (s, c) in enumerate(plan):
    e = plan[i + 1][0] if i + 1 < len(plan) else DUR
    pad(CH[c], max(0, s - 0.25), e, bright, pad_gain, att=1.4 if s > 0 else 2.5)
    # soft sub on the root, only once the build is moving
    if s >= scrub - 0.5:
        n0 = int(s * SR)
        n1 = min(N, int((e + 1.5) * SR))
        tt = np.arange(n1 - n0) / SR
        env = smooth(tt / 1.2) * (1 - smooth((tt - (e - s)) / 1.5))
        sub = np.sin(2 * np.pi * hz(ROOT[c] + 12) * tt) * env * 0.07
        L[n0:n1] += sub
        R[n0:n1] += sub

# ---------- piano ----------
# opening: three slow notes under the title card
for t, m, v in [(0.35, 68, 0.32), (1.1, 65, 0.28), (1.85, 61, 0.3), (3.4, 60, 0.22), (4.3, 56, 0.2)]:
    add(felt_piano(m, v, 5.0), t, 0.9, pan=0.1)

# the build: gentle eighth-note figure from the scrub start to the contact sheet
beat = 60 / 66
eighth = beat / 2
pattern = [0, 2, 4, 3, 1, 3, 4, 2]
t = scrub - 0.2
i = 0
while t < sheet + 0.2:
    c = chord_at(t + 0.05)
    tones = sorted(set(m + 12 for m in CH[c][1:]))
    m = tones[pattern[i % 8] % len(tones)]
    accent = 1.0 if i % 8 == 0 else (0.8 if i % 2 == 0 else 0.62)
    ramp = 0.55 + 0.45 * smooth((t - scrub) / 4)
    lift = 1 + 0.25 * smooth((t - fan) / 3)
    jitter = rng.normal(0, 0.006)
    add(felt_piano(m, 0.26 * accent * ramp * lift, 3.0), t + jitter, 1.0, pan=(m - 66) / 30)
    t += eighth * (1 - 0.12 * smooth((t - fan) / 3))  # leans forward into the sheet
    i += 1

# contact sheet: suspended, rising arpeggio while the pencil loop draws
arp = [56, 61, 63, 66, 68, 73, 75, 78]
for k, m in enumerate(arp):
    add(felt_piano(m, 0.2 + 0.02 * k, 4.0), sheet + 0.35 + k * 0.36, 1.0, pan=-0.3 + 0.08 * k)

# the live site: resolution chord, low to high, then the melody
for k, m in enumerate([37, 49, 56, 60, 65, 68, 72]):
    add(felt_piano(m, 0.42 - 0.03 * k, 6.5), live - 0.6 + k * 0.045, 1.0, pan=(m - 60) / 40)
melody = [(0.0, 77, 0.3), (1.2, 75, 0.26), (2.0, 72, 0.26), (3.1, 73, 0.28), (4.4, 68, 0.24),
          (5.6, 70, 0.24), (6.6, 72, 0.26), (8.4, 68, 0.22)]
for dt, m, v in melody:
    add(felt_piano(m, v, 4.5), live + 1.0 + dt, 0.95, pan=0.15)
# facts row rolling in: three soft notes, one per number
for k, m in enumerate([72, 75, 80]):
    add(felt_piano(m, 0.2, 4.0), facts + 0.25 + k * 0.42, 0.9, pan=0.2 * (k - 1))
# end card: the tonic, very soft
for k, m in enumerate([49, 61, 65, 68]):
    add(felt_piano(m, 0.22, 5.0), endc + 0.1 + k * 0.06, 0.8)

# ---------- music box: one note per print, climbing the scale ----------
scale = [73, 75, 77, 80, 82, 84, 85, 87]
for k, t in enumerate(pt):
    add(music_box(scale[k % len(scale)], 0.16, 3.0), t, 1.0, pan=-0.35 + 0.1 * k)
# the pick: a two-note sparkle as the pencil loop closes
add(music_box(92, 0.11, 3.0), sheet + 2.6, 1.0, pan=0.4)
add(music_box(89, 0.09, 3.0), sheet + 2.85, 1.0, pan=0.5)
# the live mark
add(music_box(85, 0.12, 3.0), facts - 0.6, 1.0, pan=0.45)

# ---------- room ----------
def ir(seed, length=3.4, t60=3.0):
    r = np.random.default_rng(seed)
    t = np.arange(int(length * SR)) / SR
    n = r.normal(0, 1, len(t)) * np.exp(-6.9 * t / t60)
    n = sosfilt(butter(2, 4200, "low", fs=SR, output="sos"), n)
    n[: int(0.022 * SR)] = 0
    return n / np.sqrt(np.sum(n ** 2))


dry = np.stack([L, R])
hp = butter(2, 160, "high", fs=SR, output="sos")
wetL = fftconvolve(sosfilt(hp, L), ir(11))[:N]
wetR = fftconvolve(sosfilt(hp, R), ir(12))[:N]
mix = dry * 0.78 + np.stack([wetL, wetR]) * 0.42
# warm tilt
mix = sosfilt(butter(1, 9000, "low", fs=SR, output="sos"), mix, axis=1)
mix = sosfilt(butter(1, 30, "high", fs=SR, output="sos"), mix, axis=1)

# ---------- master ----------
n = int(DUR * SR)
mix = mix[:, :n]
t = np.arange(n) / SR
fade = np.minimum(1, t / 0.25) * (1 - smooth((t - (DUR - 3.2)) / 3.2))
mix *= fade
mix /= np.max(np.abs(mix)) + 1e-9
mix = np.tanh(mix * 1.15) / np.tanh(1.15) * 0.84  # about -1.5 dBFS peak, gentle
wavfile.write(out, SR, (mix.T * 32767).astype(np.int16))
print(out, f"{DUR:.2f}s", "chords:", [(round(s, 2), c) for s, c in plan])
