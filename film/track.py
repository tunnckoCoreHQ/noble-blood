"""Plays, mixes and masters the track of the film from recorded CC0 samples.

python film/track.py <folder with the samples> <track.wav>     It needs numpy, scipy and soundfile.
A minor, 108 beats a minute, 24 bars. The README beside it says where the samples come from.
"""
import glob
import os
import sys

import numpy as np
import soundfile as sf
from scipy.signal import butter, resample_poly, sosfilt, sosfiltfilt

SR = 48000
BPM = 108.0
BEAT = 60.0 / BPM
STEP = BEAT / 4
BARS = 24
LENGTH = int(round(BARS * 4 * BEAT * SR))
SWING = 0.10  # a part of a step that each second 16th comes late
SRC = sys.argv[1]
rng = np.random.default_rng(7)


# ---- samples

def load(path):
    x, sr = sf.read(path, dtype="float64", always_2d=True)
    x = x[:, :2] if x.shape[1] > 1 else np.repeat(x, 2, axis=1)
    if sr != SR:
        g = np.gcd(sr, SR)
        x = resample_poly(x, SR // g, sr // g, axis=0)
    # A sample starts where the sound starts.
    env = np.abs(x).max(axis=1)
    start = max(0, int(np.argmax(env > env.max() * 0.03)) - 48)
    x = x[start:]
    return x / np.abs(x).max()


def pitch(x):
    """The frequency of a note, from its autocorrelation shortly after the attack."""
    m = x.mean(axis=1)[int(0.06 * SR):int(0.06 * SR) + 16384]
    m = sosfilt(butter(2, [30, 2000], "band", fs=SR, output="sos"), m)
    m = (m - m.mean()) * np.hanning(len(m))
    f = np.fft.rfft(m, 65536)
    ac = np.fft.irfft(np.abs(f) ** 2)
    lo, hi = SR // 1200, SR // 26
    part = ac[lo:hi]
    # The first peak that is nearly as high as the highest one, so that no octave is too low.
    top = part.max()
    k = next(i for i in range(1, len(part) - 1) if part[i] > 0.86 * top and part[i - 1] <= part[i] >= part[i + 1])
    a, b, c = part[k - 1:k + 2]
    return SR / (lo + k + 0.5 * (a - c) / (a - 2 * b + c))


def midi(f):
    return 69 + 12 * np.log2(f / 440.0)


class Notes:
    """Recorded notes. `play` takes the nearest one and moves its pitch."""

    def __init__(self, pattern, keep=2.5, sharp=0.0):
        self.notes = []
        for p in sorted(glob.glob(os.path.join(SRC, pattern))):
            x = load(p)[: int(keep * SR)]
            # The notes are in tune, and only the attack is a little sharp.
            self.notes.append((round(midi(pitch(x)) - 0.1) + sharp, x, os.path.basename(p)))
        assert self.notes, pattern
        self.turn = 0

    def play(self, note, seconds, release=0.03):
        near = min(abs(n[0] - note) for n in self.notes)
        pool = [n for n in self.notes if abs(n[0] - note) < near + 0.6]
        self.turn += 1
        base, x, _ = pool[self.turn % len(pool)]
        rate = 2 ** ((note - base) / 12)
        n = int(min(seconds + release, (len(x) - 2) / SR / rate) * SR)
        at = np.arange(n) * rate
        y = np.stack([np.interp(at, np.arange(len(x)), x[:, c]) for c in (0, 1)], axis=1)
        r = min(int(release * SR), n)
        y[n - r:] *= np.linspace(1, 0, r)[:, None] ** 1.5
        return y


# ---- filters

def band(x, kind, f, order=2):
    return sosfilt(butter(order, f, kind, fs=SR, output="sos"), x, axis=0)


def shelf(x, f, db, high=True):
    """A gentle shelf, as the sum of the dry signal and one filtered copy."""
    part = band(x, "high" if high else "low", f, 1)
    return x + part * (10 ** (db / 20) - 1)


def bell(x, f, db, q=1.0):
    a = 10 ** (db / 40)
    w = 2 * np.pi * f / SR
    al = np.sin(w) / (2 * q)
    sos = np.array([[1 + al * a, -2 * np.cos(w), 1 - al * a, 1 + al / a, -2 * np.cos(w), 1 - al / a]])
    return sosfilt(sos / sos[0, 3], x, axis=0)


def warm(x, drive):
    return np.tanh(x * drive) / np.tanh(drive)


# ---- the desk

class Bus:
    def __init__(self):
        self.x = np.zeros((LENGTH + 4 * SR, 2))

    def add(self, y, seconds, gain=1.0, pan=0.0):
        i = int(round(seconds * SR))
        if i < 0:
            y, i = y[-i:], 0
        n = min(len(y), len(self.x) - i)
        if n > 0:
            a = (pan + 1) * np.pi / 4
            self.x[i:i + n] += y[:n] * gain * np.array([np.cos(a), np.sin(a)]) * np.sqrt(2)


def when(bar, step, human=0.0):
    late = SWING * STEP if int(step) % 2 == 1 else 0.0
    return bar * 4 * BEAT + step * STEP + late + (rng.normal(0, human) if human else 0.0)


drums, low, guitar, brass, hand, fx = Bus(), Bus(), Bus(), Bus(), Bus(), Bus()

KIT = {}
for p in glob.glob(os.path.join(SRC, "gogodze/*/*/*.wav")):
    KIT[os.path.basename(p).split(" - ")[-1][:-4]] = load(p)
PERC = {os.path.basename(p)[:-4]: load(p) for p in glob.glob(os.path.join(SRC, "perc/*.wav"))}
BASS = Notes("bass/[a-g]*_fff_rr*.wav", sharp=0.15)
TRUMPET = Notes("brass/Sum_SHTrumpet_stac_*.wav", 1.2)
TRUMPET_LONG = Notes("brass/Sum_SHTrumpet_sus_*_v3_*.wav", 4.0)
BONE = Notes("brass/tenortbn_stac_*.wav", 1.2)
BONE_LONG = Notes("brass/tenortbn_sus_*_v[23]_*.wav", 4.0)
GUITAR = Notes("guitar/*[0-9]_s[0-9]_0[12].flac", 1.5)


def thump(f0=118.0, f1=47.0, long=0.24):
    """The low end under the recorded kick."""
    t = np.arange(int(long * 2 * SR)) / SR
    f = f1 + (f0 - f1) * np.exp(-t * 34)
    y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / long * 2.6) * np.minimum(1, t / 0.002)
    return np.repeat(y[:, None], 2, axis=1)


THUMP = thump()


def kick(at, g=1.0):
    drums.add(KIT["Kick (hard)"], at, 0.85 * g)
    drums.add(THUMP, at, 0.80 * g)
    KICKS.append(at)


def snare(at, g=1.0):
    drums.add(KIT["Snare (hard)"], at, 0.85 * g)
    drums.add(CLAP, at - 0.004, 0.30 * g)


def make_clap():
    """Four short bursts of noise, as hands do it. It thickens the snare."""
    n = int(0.3 * SR)
    t = np.arange(n) / SR
    y = np.zeros((n, 2))
    for k, d in enumerate((0.0, 0.009, 0.019, 0.030)):
        e = np.where(t >= d, np.exp(-(t - d) / (0.006 if k < 3 else 0.075)), 0)
        y += rng.standard_normal((n, 2)) * e[:, None]
    y = band(band(y, "high", 850), "low", 6500)
    return y / np.abs(y).max()


CLAP = make_clap()
KICKS = []


# ---- the parts. A bar has 16 steps.

def beat_bar(bar, kind, busy=1.0, fill=False):
    kicks = [(0, 1.0), (3, 0.8), (10, 0.95)] if kind == 0 else [(0, 1.0), (6, 0.85), (10, 0.95), (11, 0.7)]
    for st, g in kicks:
        if not (fill and st > 9):
            kick(when(bar, st), g)
    for st in (4, 12):
        if not (fill and st == 12):
            snare(when(bar, st))
    for st, g in ((7, 0.16), (9, 0.22), (15, 0.18)):
        drums.add(KIT["Snare (soft)"], when(bar, st, 0.002), g * busy)
    for st in range(16):
        if st == 14:
            y = KIT["Open Hat (medium)"][: int(0.19 * SR)].copy()
            y[-1200:] *= np.linspace(1, 0, 1200)[:, None]
            drums.add(y, when(bar, st), 0.34 * busy, 0.22)
        elif st % 2 == 0:
            drums.add(KIT["Closed Hat (hard)"], when(bar, st, 0.001), (0.42 if st % 4 == 2 else 0.33) * busy, 0.22)
        else:
            drums.add(KIT["Tight Hat (medium)"], when(bar, st, 0.002), 0.17 * busy, 0.22)
    if fill:
        for st, name in ((10, "High Tom (hard)"), (11, "High Tom (medium)"), (12, "Mid Tom (hard)"), (13, "Mid Tom (hard)"), (14, "Low Tom (hard)"), (15, "Low Tom (hard)")):
            drums.add(KIT[name], when(bar, st), 0.72, (13 - st) * 0.12)


# The riff that you remember. Step, semitones over the root, length in steps, force.
RIFF_A = [(0, 0, 2.4, 1.0), (3, 0, 0.8, 0.8), (6, 3, 1.5, 0.9), (8, 5, 1.6, 0.9), (10, 6, 0.8, 0.85), (11, 7, 2.2, 1.0), (14, 10, 0.8, 0.85), (15, 12, 0.9, 0.95)]
RIFF_B = [(0, 0, 2.4, 1.0), (3, 0, 0.8, 0.8), (6, 10, 1.4, 0.95), (8, 7, 1.6, 0.9), (10, 5, 0.8, 0.85), (11, 3, 1.8, 0.95), (14, -2, 0.8, 0.9), (15, -1, 0.9, 0.9)]


def riff(bar, root, which, until=16):
    for st, up, long, g in RIFF_A if which == 0 else RIFF_B:
        if st < until:
            low.add(BASS.play(root + up, long * STEP * 0.94, 0.025), when(bar, st), g)


def scratch(bar, notes, g=1.0):
    """The short chords of the guitar between the beats."""
    for st, long, force in ((2, 0.5, 0.8), (3, 0.4, 0.45), (5, 0.5, 0.6), (7, 1.3, 1.0), (10, 0.5, 0.75), (12, 0.35, 0.4), (13, 1.1, 0.95)):
        at = when(bar, st, 0.002)
        for k, n in enumerate(notes):
            guitar.add(GUITAR.play(n, long * STEP, 0.02), at + k * 0.004, 0.34 * g * force, 0.0)


def stab(at, notes, long=0.16, g=1.0, held=False):
    """Brass: the two low notes on trombones, the others on trumpets, a little apart."""
    for k, n in enumerate(sorted(notes)):
        bone = k < 2
        inst = (BONE_LONG if bone else TRUMPET_LONG) if held else (BONE if bone else TRUMPET)
        for d, side in ((0.0, -1), (0.011, 1)):
            brass.add(inst.play(n, long, 0.05), at + d + rng.uniform(0, 0.004), 0.30 * g, side * (0.25 + 0.12 * k))


def hands(bar, g=1.0):
    for st, name, f, pan in ((0, "Conga-HitN_v3", 0.5, -0.4), (3, "Quinto-HitN_v2", 0.45, -0.25), (6, "Quinto-HitN_v3", 0.55, -0.25), (7, "Quinto-Tap1_v1", 0.3, -0.25), (10, "Conga-HitN_v3", 0.5, -0.4), (11, "Conga-HitN_v2", 0.4, -0.4), (14, "Quinto-HitN_v3", 0.5, -0.25)):
        hand.add(PERC[f"{name}_rr{1 + bar % 2}_Sum"], when(bar, st, 0.002), f * g, pan)
    for st in (4, 12):
        hand.add(PERC["Tamb1-Hit_v2_rr1_Sum"], when(bar, st), 0.38 * g, 0.35)


def bell_line(bar, g=1.0):
    for st, f in ((0, 1.0), (3, 0.6), (6, 0.8), (8, 1.0), (11, 0.6), (14, 0.8)):
        hand.add(PERC[f"Cowbell1_Hit_v3_rr{1 + st % 2}_Sum"][: int(0.16 * SR)], when(bar, st), 0.20 * f * g, 0.45)


AM, D9, F9, E7 = (57, 64, 67, 72), (54, 60, 64, 69), (57, 63, 67, 72), (56, 62, 67, 71)
GTR = {"a": (60, 64, 67), "d": (60, 64, 66), "f": (60, 63, 69), "e": (59, 62, 67)}
A1, D2, F1, E1 = 33, 38, 29, 28

# The hook of the brass: step, the notes, length in steps.
HOOK_A = [(0, (57, 64, 72, 76), 1.4), (3, (57, 64, 72, 76), 0.7), (6, (57, 62, 69, 74), 0.9), (8, (57, 60, 67, 72), 0.9), (11, (57, 64, 69, 76), 3.0)]
HOOK_B = [(0, (57, 64, 72, 79), 1.4), (3, (57, 64, 72, 76), 0.7), (6, (57, 62, 69, 74), 0.9), (8, (55, 60, 67, 72), 0.9), (10, (55, 62, 67, 74), 0.7), (11, (57, 64, 69, 72), 3.0)]


def hook(bar, which, g=1.0, up=0):
    for st, notes, long in HOOK_A if which == 0 else HOOK_B:
        stab(when(bar, st), [n + up for n in notes], long * STEP, g, held=long > 2)


def crash(at, g=0.55):
    drums.add(PERC["cymbal-crash1_ff_rr1"][: int(2.2 * SR)], at, g, -0.2)


def play():
    # Bars 0 and 1: all of it at once, with a call of the court.
    for bar in range(0, 12):
        harmony = "a" if bar in (0, 1, 2, 3, 4, 5, 8, 9) else "d" if bar in (6, 7) else "f" if bar == 10 else "e"
        root = {"a": A1, "d": D2, "f": F1, "e": E1}[harmony]
        beat_bar(bar, bar % 2, fill=bar in (3, 7, 9))
        riff(bar, root, 0 if harmony in "fe" else bar % 2)
        scratch(bar, GTR[harmony], 0.0 if bar < 1 else 1.0)
        if bar >= 4:
            hands(bar)
    crash(0.0, 0.45)
    stab(when(0, 4), (57, 64, 72, 76), 0.20, 1.1)
    for st, notes in ((10, (57, 64, 69, 72)), (11, (57, 64, 69, 72)), (12, (57, 64, 72, 76))):
        stab(when(0, st), notes, 0.09 if st < 12 else 0.34, 1.0, held=st == 12)
    for st in (6, 7, 14):
        stab(when(1, st), AM, 0.10, 0.85)
    for bar in (2, 4, 6, 8, 10):
        crash(when(bar, 0), 0.36)
    for bar in (3, 5):
        for st in (7, 10):
            stab(when(bar, st), AM, 0.11, 0.85)
    for bar in (6, 7):
        stab(when(bar, 0), D9, 0.13, 0.95)
        stab(when(bar, 6), D9, 0.13, 0.85)
        stab(when(bar, 11), D9, 0.42, 0.85, held=True)
    # The whole family comes with its own tune.
    hook(8, 0, 0.95)
    hook(9, 1, 0.95)
    stab(when(10, 0), F9, 0.5, 0.9, held=True)
    stab(when(10, 10), F9, 0.12, 0.9)
    stab(when(11, 0), E7, 0.5, 0.9, held=True)
    stab(when(11, 10), E7, 0.12, 0.9)

    # Bars 12 and 13: the build, over one low note.
    crash(when(12, 0), 0.36)
    for bar in (12, 13):
        last = 12 if bar == 13 else 16
        for st in range(0, last, 2):
            low.add(BASS.play(E1 + (12 if st % 4 == 2 else 0), STEP * 1.2, 0.02), when(bar, st), 0.9)
        for st in range(0, last, 4):
            kick(when(bar, st), 0.95)
        for st in range(0, last, 2 if bar == 12 else 1):
            force = (st + 16 * (bar - 12)) / 28
            drums.add(KIT["Snare (hard)"], bar * 4 * BEAT + st * STEP, 0.26 + 0.52 * force)
            drums.add(CLAP, bar * 4 * BEAT + st * STEP, 0.08 + 0.2 * force)
        for st in range(0, last):
            drums.add(KIT["Closed Hat (hard)"], when(bar, st), 0.30, 0.22)
        scratch(bar, GTR["e"], 0.85 if bar == 12 else 0.0)
    for k, st in enumerate((0, 4, 8, 11)):
        up = (0, 1, 3, 4)[k]
        stab(when(13, st), [n + up for n in E7], 0.18, 0.8 + 0.1 * k)

    # Bars 14 to 21: the drop, with the hook on top.
    for bar in range(14, 23):
        harmony = "d" if bar in (16, 17) else "a"
        beat_bar(bar, bar % 2, 1.1, fill=bar in (17, 20))
        riff(bar, {"a": A1, "d": D2}[harmony], bar % 2)
        scratch(bar, GTR[harmony])
        hands(bar, 1.1)
        bell_line(bar)
    low.add(np.repeat((np.sin(2 * np.pi * 55 * np.arange(int(1.0 * SR)) / SR) * np.exp(-np.arange(int(1.0 * SR)) / SR * 3.2))[:, None], 2, 1), when(14, 0), 0.9)
    crash(when(14, 0), 0.62)
    hook(14, 0, 1.1)
    hook(15, 1, 1.1)
    crash(when(16, 0), 0.4)
    for bar in (16, 17):
        stab(when(bar, 0), D9, 0.13, 0.95)
        stab(when(bar, 6), D9, 0.13, 0.9)
        stab(when(bar, 11), D9, 0.42, 0.9, held=True)
    crash(when(18, 0), 0.4)
    for bar in (18, 19, 20):
        stab(when(bar, 7), AM, 0.11, 0.9)
        stab(when(bar, 10), AM, 0.11, 0.9)
    # The second line of code.
    stab(when(19, 8), (57, 64, 72, 76), 0.34, 1.05, held=True)
    crash(when(21, 0), 0.6)
    hook(21, 0, 1.1)
    hook(22, 1, 1.1)
    # The last bar: one chord, and the blood has stopped.
    end = when(23, 0)
    kick(end)
    snare(end)
    crash(end, 0.62)
    low.add(BASS.play(A1, 1.9, 0.5), end, 1.0)
    stab(end, (57, 64, 72, 76), 1.25, 1.15, held=True)
    for n in (57, 60, 64, 67, 72):
        guitar.add(GUITAR.play(n, 1.4, 0.4), end + (n - 57) * 0.002, 0.3)


# ---- the sounds of the pictures

def noise(seconds):
    return rng.standard_normal((int(seconds * SR), 2))


def splash(at, g=1.0):
    """A wet hit: a soft burst that closes, a low body, and three small drops."""
    n = noise(0.5)
    t = np.arange(len(n)) / SR
    y = band(n, "low", 2600) * np.exp(-t / 0.045)[:, None] + band(n, "band", [500, 1500]) * (np.exp(-t / 0.12) * (0.5 + 0.5 * np.sin(2 * np.pi * 23 * t)))[:, None]
    fx.add(y / np.abs(y).max(), at, 0.55 * g)
    fx.add(thump(190, 60, 0.16), at, 0.55 * g)
    for k, d in enumerate((0.13, 0.21, 0.34)):
        plink(at + d, 520 + 260 * k, 0.16 * g, (-0.5, 0.5, 0.1)[k])


def plink(at, f=700.0, g=0.3, pan=0.0):
    t = np.arange(int(0.14 * SR)) / SR
    y = np.sin(2 * np.pi * np.cumsum(f * (1 + 1.4 * np.clip(t / 0.05, 0, 1) ** 2)) / SR) * np.exp(-t / 0.028) * np.minimum(1, t / 0.002)
    fx.add(np.repeat(y[:, None], 2, 1), at, g, pan)


def swoosh(peak, before, after, lo, hi, g=0.5, side=0.0):
    """Air that rises to `peak`. `side` is where it goes: 1 is from left to right."""
    n = noise(before + after)
    t = np.arange(len(n)) / SR - before
    env = np.where(t < 0, np.exp(t / before * 3.6), np.exp(-t / after * 5.0))
    a = band(n, "band", [lo, hi]) * env[:, None]
    walk = np.clip(t / (before + after) * 2 * side, -1, 1)
    a[:, 0] *= np.sqrt((1 - walk) / 2 + 0.15)
    a[:, 1] *= np.sqrt((1 + walk) / 2 + 0.15)
    fx.add(a / np.abs(a).max(), peak - before, g)


def squeak(at, seconds, g=0.2, side=1.0):
    """The rubber of the squeegee on wet glass."""
    t = np.arange(int(seconds * SR)) / SR
    u = t / seconds
    f = 620 + 520 * u + 60 * np.sin(2 * np.pi * 7 * t) + 120 * np.sin(np.pi * u)
    ph = 2 * np.pi * np.cumsum(f) / SR
    grip = 0.62 + 0.38 * np.sin(2 * np.pi * (38 + 20 * u) * t)
    y = (np.sin(ph) + 0.45 * np.sin(2 * ph) + 0.2 * np.sin(3 * ph)) * grip * np.sin(np.pi * np.clip(u, 0, 1)) ** 0.6
    y = np.stack([y * np.sqrt((1 - side * (2 * u - 1)) / 2 + 0.05), y * np.sqrt((1 + side * (2 * u - 1)) / 2 + 0.05)], 1)
    fx.add(band(y, "low", 3600), at, g)


def sounds():
    at = lambda b: b * BEAT
    # The drop falls and hits on the second beat.
    t = np.arange(int(0.5 * SR)) / SR
    y = np.sin(2 * np.pi * np.cumsum(1500 * np.exp(-t * 2.4)) / SR) * np.minimum(1, t / 0.02) * np.minimum(1, (0.5 - t) / 0.02)
    fx.add(np.repeat(y[:, None], 2, 1), at(1) - 0.51, 0.13)
    splash(at(1), 1.0)
    swoosh(at(8), 0.5, 0.25, 160, 1800, 0.42)
    squeak(at(16) - 0.60, 0.66, 0.17)
    swoosh(at(16) - 0.05, 0.55, 0.2, 700, 5200, 0.30, 1)
    swoosh(at(16) + 0.30, 0.3, 0.3, 300, 3800, 0.42, 1)
    for k in range(5):
        swoosh(at(24) - 0.20 + 0.04 * k, 0.16, 0.1, 500, 5000, 0.20, 1)
    swoosh(at(24) + 0.30, 0.3, 0.3, 300, 3800, 0.42, 1)
    swoosh(at(32), 0.6, 0.35, 120, 1400, 0.50)
    for k in range(5):
        plink(at(32) + 0.14 + 0.07 * k, 420 + 90 * k, 0.24, (k - 2) * 0.3)
    swoosh(at(40), 0.5, 0.3, 140, 1600, 0.46)
    fx.add(PERC["Triangle3-Hit_v1_rr1_Sum"], at(40) + 0.24, 0.30, 0.3)
    plink(at(46), 380, 0.34, 0.4)
    squeak(at(48) - 0.60, 0.66, 0.17, -1)
    swoosh(at(48) - 0.05, 0.55, 0.2, 700, 5200, 0.30, -1)
    # The blood runs down in the build, then a held breath.
    n = noise(at(55) - at(50))
    u = np.arange(len(n)) / len(n)
    rise = band(n, "band", [900, 7000]) * (u ** 2.2)[:, None]
    fx.add(rise / np.abs(rise).max(), at(50), 0.42)
    swoosh(at(56) - 0.01, 0.50, 0.03, 300, 6000, 0.40)
    plink(at(55) + 0.20, 620, 0.30)
    splash(at(56), 1.5)
    fx.add(PERC["BDrumNewhit_v7_rr1_Sum"], at(56), 0.75)
    for k in range(8):
        plink(at(64) - 0.50 + 0.055 * k, 900 + 60 * k, 0.12, k / 4 - 1)
    splash(at(72) - 0.10, 0.9)
    swoosh(at(78) - 0.02, 0.22, 0.2, 500, 5000, 0.40, 1)
    squeak(at(84) - 0.60, 0.66, 0.17)
    swoosh(at(84) - 0.05, 0.55, 0.2, 700, 5200, 0.30, 1)
    fx.add(PERC["Triangle3-Hit_v2_rr1_Sum"], at(92), 0.30, 0.2)


# ---- the mix

def rms(x):
    return np.sqrt(np.mean(x ** 2))


def squeeze(x, threshold, ratio, attack, release):
    """A compressor. The gain moves in blocks of 1 ms."""
    n = SR // 1000
    m = len(x) // n
    level = np.sqrt((x[: m * n] ** 2).max(axis=1).reshape(m, n).max(axis=1)) + 0.0
    db = 20 * np.log10(np.maximum(np.sqrt((x[: m * n] ** 2).mean(axis=1).reshape(m, n).mean(axis=1)), 1e-6))
    want = np.minimum(0, (threshold - db) * (1 - 1 / ratio))
    g = np.zeros(m)
    a, r = np.exp(-1 / attack), np.exp(-1 / release)
    now = 0.0
    for i in range(m):
        k = a if want[i] < now else r
        now = k * now + (1 - k) * want[i]
        g[i] = now
    gain = np.interp(np.arange(len(x)), np.arange(m) * n, g)
    return x * (10 ** (gain / 20))[:, None]


def room(x, seconds, wet, seed):
    """A short room, from noise that dies away."""
    r = np.random.default_rng(seed)
    n = int(seconds * SR)
    ir = r.standard_normal((n, 2)) * np.exp(-np.arange(n) / n * 6.5)[:, None]
    ir = band(band(ir, "high", 260), "low", 6500)
    ir /= np.sqrt((ir ** 2).sum(axis=0))
    size = 1 << int(np.ceil(np.log2(len(x) + n)))
    y = np.fft.irfft(np.fft.rfft(x, size, axis=0) * np.fft.rfft(ir, size, axis=0), size, axis=0)[: len(x)]
    return x + y * wet


def lufs_blocks(x, seconds, hop):
    """K-weighted loudness in blocks, by ITU-R BS.1770."""
    a = np.array([[1.53512485958697, -2.69169618940638, 1.19839281085285, 1.0, -1.69065929318241, 0.73248077421585]])
    b = np.array([[1.0, -2.0, 1.0, 1.0, -1.99004745483398, 0.99007225036621]])
    y = sosfilt(b, sosfilt(a, x, axis=0), axis=0) ** 2
    c = np.vstack([np.zeros(2), np.cumsum(y, axis=0)])
    n, h = int(seconds * SR), int(hop * SR)
    i = np.arange(0, len(x) - n + 1, h)
    return -0.691 + 10 * np.log10(np.maximum(((c[i + n] - c[i]) / n).sum(axis=1), 1e-10))


def loudness(x):
    b = lufs_blocks(x, 0.4, 0.1)
    b = b[b > -70]
    mean = lambda v: 10 * np.log10(np.mean(10 ** (v / 10)))
    return mean(b[b > mean(b) - 10])


def spread(x):
    """The loudness range, by EBU Tech 3342."""
    b = lufs_blocks(x, 3.0, 0.1)
    mean = 10 * np.log10(np.mean(10 ** (b / 10)))
    b = b[b > mean - 20]
    return np.percentile(b, 95) - np.percentile(b, 10)


def peak(x):
    return 20 * np.log10(np.abs(resample_poly(x, 4, 1, axis=0)).max())


def limit(x, ceiling):
    """A limiter that looks 3 ms ahead."""
    level = np.maximum(np.abs(x).max(axis=1), np.abs(resample_poly(x, 4, 1, axis=0)).max(axis=1).reshape(-1, 4).max(axis=1))
    need = np.minimum(1.0, ceiling / np.maximum(level, 1e-9))
    n = int(0.003 * SR)
    from scipy.ndimage import minimum_filter1d, uniform_filter1d
    g = minimum_filter1d(need, 2 * n + 1)
    # It lets go slowly.
    k = np.exp(-1 / (0.06 * SR / 48))
    small = g[::48].copy()
    for i in range(1, len(small)):
        small[i] = min(small[i], small[i - 1] * k + small[i] * (1 - k))
    g = np.minimum(g, np.interp(np.arange(len(g)), np.arange(len(small)) * 48, small))
    g = uniform_filter1d(g, n)
    return x * g[:, None]


def main():
    play()
    sounds()
    t = np.arange(len(low.x)) / SR
    duck = np.ones(len(t))
    for k in KICKS:
        i = int(k * SR)
        n = int(0.13 * SR)
        n = min(n, len(duck) - i)
        duck[i:i + n] = np.minimum(duck[i:i + n], 0.55 + 0.45 * np.linspace(0, 1, n) ** 1.4)

    d = drums.x
    d = bell(shelf(d, 6500, 2.0), 330, -2.5, 1.0)
    d = d + 0.45 * warm(squeeze(d, -30, 6, 4, 90), 2.2)
    d = room(d, 0.32, 0.10, 1)
    b = low.x.mean(axis=1, keepdims=True).repeat(2, axis=1)
    b = band(b, "high", 34)
    b = squeeze(b, -20, 4, 6, 110)
    # A second bass with teeth, so that a phone plays the riff too.
    teeth = band(band(warm(b / (np.abs(b).max() + 1e-9), 6.0), "high", 420), "low", 3200)
    b = bell(b, 95, 2.0, 0.9) * duck[:, None] + teeth * 0.16
    g = band(guitar.x, "high", 330)
    # The wah opens on each half bar.
    sweep = 0.5 - 0.5 * np.cos(2 * np.pi * t / (2 * BEAT))
    wah = band(g, "band", [500, 1100]) * (1 - sweep)[:, None] + band(g, "band", [1100, 2600]) * sweep[:, None]
    g = warm(0.45 * g + 0.9 * wah, 1.6)
    # Two guitars, left and right.
    late = int(0.013 * SR)
    g = np.stack([g[:, 0], np.concatenate([np.zeros(late), g[:-late, 1]])], 1)
    h = band(brass.x, "high", 170)
    h = bell(shelf(h, 5000, 2.5), 900, -1.5, 0.8)
    h = room(warm(h, 1.3), 0.9, 0.16, 2)
    p = room(band(hand.x, "high", 180), 0.4, 0.10, 3)
    f = room(fx.x, 0.7, 0.12, 4)

    # Each part gets its level from its loudness while the drop plays.
    parts = {"drums": (d, -16.0), "bass": (b, -17.5), "guitar": (g, -26.0), "brass": (h, -20.5), "hands": (p, -27.5)}
    a, z = int(56 * BEAT * SR), int(64 * BEAT * SR)
    mix = np.zeros_like(d)
    for name, (x, want) in parts.items():
        have = loudness(x[a:z])
        mix += x * 10 ** ((want - have) / 20)
        print(f"{name:7} {have:6.1f} -> {want}")
    mix += f * 0.34
    mix = mix[:LENGTH]
    # The last chord dies away with the picture.
    n = int(1.1 * SR)
    mix[-n:] *= (np.cos(np.linspace(0, np.pi, n)) * 0.5 + 0.5)[:, None]

    mix = band(mix, "high", 30)
    mix = squeeze(mix, -21, 1.8, 20, 160)
    # Louder in small steps until the limited track has the loudness that we want.
    gain = 10 ** ((-14 - loudness(mix)) / 20)
    for _ in range(6):
        y = limit(warm(mix * gain, 1.05) if np.abs(mix * gain).max() < 1 else np.tanh(mix * gain), 10 ** (-1.4 / 20))
        off = -14.0 - loudness(y)
        if abs(off) < 0.05:
            break
        gain *= 10 ** (off / 20)
    print(f"loudness {loudness(y):.2f} LUFS, range {spread(y):.2f} LU, true peak {peak(y):.2f} dB, {len(y) / SR:.2f} s")
    sf.write(sys.argv[2], y, SR, subtype="PCM_24")

    power = np.abs(np.fft.rfft(y.mean(axis=1))) ** 2
    fr = np.fft.rfftfreq(len(y), 1 / SR)
    for c in (31.5, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000):
        in_band = power[(fr >= c / 2 ** 0.5) & (fr < c * 2 ** 0.5)].sum()
        print(f"{c:7.0f} Hz {10 * np.log10(in_band / power.sum()):6.1f} dB")
    for name, first in (("open", 0), ("what", 8), ("speed", 16), ("speed 2", 24), ("family", 32), ("tea", 40), ("build", 48), ("drop", 56), ("proof", 64), ("pick", 72), ("crown", 84)):
        i = int(first * BEAT * SR)
        print(f"{name:8} {loudness(y[i:i + int(8 * BEAT * SR)]):6.1f} LUFS")


if __name__ == "__main__":
    main()
