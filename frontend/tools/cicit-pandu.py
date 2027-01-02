"""Panggilan maskot "Pan-du!" tanpa kata: dua cicitan nada (seperti suara karakter di gim), bersih & lembut.
Pemakaian: python chirp.py out.wav [variant]  - variant: a (ceria), b (imut tinggi), c (lembut)."""
import sys
import numpy as np
from scipy.io import wavfile

SR = 44100
V = sys.argv[2] if len(sys.argv) > 2 else "a"
BASE = {"a": 1.0, "b": 1.19, "c": 0.84}[V]


def note(f_start, f_end, dur, bend="ease", vib=0.0, bright=0.25):
    n = int(dur * SR)
    x = np.linspace(0, 1, n)
    curve = (1 - (1 - x) ** 3) if bend == "ease" else x
    f = (f_start + (f_end - f_start) * curve) * BASE
    t = np.arange(n) / SR
    f = f * (1 + vib * np.sin(2 * np.pi * 9 * t) * x)         # getar kecil di ujung nada
    ph = 2 * np.pi * np.cumsum(f) / SR
    y = np.sin(ph) + bright * np.sin(2 * ph) + 0.08 * np.sin(3 * ph)
    a, r = int(0.008 * SR), int(min(0.09, dur * 0.55) * SR)
    e = np.ones(n)
    e[:a] = np.linspace(0, 1, a)
    e[-r:] = np.linspace(1, 0, r) ** 2
    e *= 0.85 + 0.15 * np.exp(-x * 8)                          # "pop" di awal
    return y * e


def gap(d):
    return np.zeros(int(d * SR))


y = np.concatenate([
    gap(0.02),
    note(700, 1050, 0.15, vib=0.0, bright=0.3) * 0.9,          # "Pan"  (naik cepat)
    gap(0.035),
    note(1180, 1580, 0.27, vib=0.025, bright=0.22),            # "du!"  (lebih tinggi, ceria, sedikit bergetar)
    gap(0.02),
])
# kilau kecil di akhir (seperti bintang di stiker)
n = int(0.18 * SR); t = np.arange(n) / SR
spark = (np.sin(2 * np.pi * 2637 * BASE * t) * 0.5 + np.sin(2 * np.pi * 3520 * BASE * t) * 0.3) * np.exp(-t * 22) * np.minimum(1, t / 0.006)
y = np.concatenate([y, np.zeros(n)])
y[-n - int(0.08 * SR):-int(0.08 * SR)] += spark * 0.35
# ruang kecil
out = y.copy()
for d, g in ((0.045, 0.22), (0.09, 0.1)):
    k = int(d * SR); out[k:] += g * y[:-k]
out = np.concatenate([out, np.zeros(int(0.1 * SR))])
out = out / np.max(np.abs(out)) * 0.8
wavfile.write(sys.argv[1], SR, (out * 32767).astype(np.int16))
print("ok", round(len(out) / SR, 2), "s")
