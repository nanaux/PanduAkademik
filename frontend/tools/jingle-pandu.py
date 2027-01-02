"""Jingle pembuka Pandu: 3 nada lonceng/marimba lembut (C6 - E6 - G6, lalu C7 tipis), ±1,2 detik.
Bunyi lonceng = sinus dengan harmonik tak-selaras yang meluruh cepat -> enak didengar, tidak menusuk."""
import sys
import numpy as np
from scipy.io import wavfile

SR = 44100
OUT = sys.argv[1]
KIND = sys.argv[2] if len(sys.argv) > 2 else "bell"


def tone(freq, dur, gain=1.0):
    n = int(dur * SR); t = np.arange(n) / SR
    if KIND == "marimba":
        parts = [(1, 1.0, 5.5), (3.9, 0.35, 14), (9.2, 0.08, 30)]
    else:  # bell / celesta
        parts = [(1, 1.0, 3.2), (2.0, 0.28, 6), (3.0, 0.12, 9), (4.2, 0.05, 14)]
    y = sum(a * np.sin(2 * np.pi * freq * m * t) * np.exp(-t * d) for m, a, d in parts)
    att = int(0.004 * SR)
    y[:att] *= np.linspace(0, 1, att)
    return y * gain


notes = [(1046.5, 0.00, 0.9), (1318.5, 0.13, 0.85), (1568.0, 0.26, 0.9), (2093.0, 0.42, 0.45)]
total = int(1.35 * SR)
y = np.zeros(total)
for f, start, g in notes:
    s = tone(f, 0.9, g); i = int(start * SR)
    y[i:i + len(s)] += s[:total - i]
# ruang lembut
wet = y.copy()
for d, g in ((0.037, 0.25), (0.071, 0.15), (0.11, 0.08)):
    k = int(d * SR); wet[k:] += g * y[:-k]
fade = int(0.25 * SR); wet[-fade:] *= np.linspace(1, 0, fade)
wet = wet / np.max(np.abs(wet)) * 0.7
wavfile.write(OUT, SR, (wet * 32767).astype(np.int16))
print("ok")
