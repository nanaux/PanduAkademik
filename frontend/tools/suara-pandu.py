"""Suara panda kecil menyebut "Pan-du!" - sintesis formant (tanpa rekaman manusia, tanpa TTS).

Saluran suara makhluk kecil = formant lebih tinggi (x1.4) dan nada dasar tinggi (~550-850 Hz),
dengan getaran (vibrato) kecil dan kontur nada naik di akhir supaya terdengar ceria.
"""
import sys
import numpy as np
from scipy.signal import lfilter, butter
from scipy.io import wavfile

SR = 44100
rng = np.random.default_rng(7)
SCALE = float(sys.argv[2]) if len(sys.argv) > 2 else 1.4      # ukuran "saluran suara" (lebih besar = lebih imut/kecil)
F0K = float(sys.argv[3]) if len(sys.argv) > 3 else 1.0


def resonator(x, f, bw):
    r = np.exp(-np.pi * bw / SR)
    c = -r * r
    b = 2 * r * np.cos(2 * np.pi * f / SR)
    a0 = 1 - b - c
    return lfilter([a0], [1, -b, -c], x)


def source(f0_curve):
    """Sumber suara glotal: deret harmonik terbatas pita, fase kontinu, dengan vibrato."""
    n = len(f0_curve)
    t = np.arange(n) / SR
    vib = 1 + 0.018 * np.sin(2 * np.pi * 7.5 * t)
    f0 = f0_curve * vib
    phase = 2 * np.pi * np.cumsum(f0) / SR
    out = np.zeros(n)
    for k in range(1, 26):
        amp = 1.0 / (k ** 1.15)
        mask = (k * f0) < SR * 0.45
        out += amp * np.sin(k * phase) * mask
    out += 0.015 * rng.standard_normal(n)       # sedikit napas
    return out


def vowel(f0_from, f0_to, dur, formants, f0_shape="lin", env=(0.02, 0.06)):
    n = int(dur * SR)
    x = np.linspace(0, 1, n)
    if f0_shape == "lin":
        f0 = f0_from + (f0_to - f0_from) * x
    else:  # naik lalu sedikit turun (ceria)
        f0 = f0_from + (f0_to - f0_from) * np.sin(np.pi * 0.62 * x) / np.sin(np.pi * 0.62)
    src = source(f0 * F0K)
    y = np.zeros(n)
    for f, bw, g in formants:
        y += g * resonator(src, f * SCALE, bw * SCALE)
    a, r = int(env[0] * SR), int(env[1] * SR)
    e = np.ones(n)
    e[:a] = np.linspace(0, 1, a) ** 1.5
    e[-r:] = np.linspace(1, 0, r) ** 1.3
    return y * e


def burst(dur, lo, hi, gain):
    n = int(dur * SR)
    b, a = butter(2, [lo / (SR / 2), min(hi, SR * 0.45) / (SR / 2)], btype="band")
    nz = lfilter(b, a, rng.standard_normal(n))
    e = np.exp(-np.linspace(0, 6, n))
    return gain * nz * e


def silence(dur):
    return np.zeros(int(dur * SR))


def nasal(f0, dur):
    n = int(dur * SR)
    src = source(np.full(n, f0 * F0K))
    y = resonator(src, 280 * SCALE, 90) * 1.0 + resonator(src, 1300 * SCALE, 300) * 0.12
    e = np.ones(n)
    e[:int(0.012 * SR)] = np.linspace(0.4, 1, int(0.012 * SR))
    e[-int(0.02 * SR):] = np.linspace(1, 0.2, int(0.02 * SR))
    return y * e * 0.55


A = [(800, 90, 1.0), (1300, 110, 0.55), (2600, 160, 0.22), (3400, 220, 0.08)]   # /a/
U = [(330, 70, 1.0), (850, 90, 0.30), (2300, 160, 0.06)]                          # /u/

va = vowel(560, 660, 0.17, A, env=(0.012, 0.03))
vu = vowel(620, 880, 0.30, U, f0_shape="arc", env=(0.01, 0.12))
rms = lambda v: np.sqrt(np.mean(v ** 2))
vu = vu * (rms(va) * 0.85 / rms(vu))            # "du" sama jelasnya dengan "Pan"
parts = [
    burst(0.012, 400, 2200, 0.25),                 # p
    silence(0.006),
    va,                                            # a
    nasal(650, 0.06),                              # n
    silence(0.018),
    burst(0.010, 2500, 6000, 0.18),                # d
    vu,                                            # u (naik ceria)
]
y = np.concatenate(parts)
# kecerahan: sedikit penekanan frekuensi tinggi + ruang kecil
y = lfilter([1, -0.6], [1], y)
rev = np.zeros_like(y)
for d, g in ((0.031, 0.18), (0.047, 0.12), (0.071, 0.07)):
    k = int(d * SR)
    rev[k:] += g * y[:-k]
y = y + rev
y = np.concatenate([silence(0.03), y, silence(0.12)])
y = y / np.max(np.abs(y)) * 0.89
wavfile.write(sys.argv[1], SR, (y * 32767).astype(np.int16))
print("ok", len(y) / SR, "s")
