"""Suara animasi bernyanyi "Paaa-nduuu~" - sintesis formant gaya Klatt (cascade), bukan rekaman.

Perbaikan dari versi pertama yang terdengar "tercekik":
  * sumber glotal Rosenberg (bukan deret sinus) + napas yang ikut siklus glotal -> lebih alami
  * formant disusun berantai (cascade) dengan bandwidth wajar dan transisi halus antarbunyi (koartikulasi)
  * nada dasar ala karakter animasi (G4 -> C5), bukan cicitan 800 Hz
  * konsonan lengkap: /p/ = tutup + letupan + aspirasi, /n/ = gumam nasal, /d/ = voice bar + letupan
Pemakaian: python sing.py out.wav [skala_saluran=1.17] [faktor_nada=1.0]
"""
import sys
import numpy as np
from scipy.io import wavfile
from scipy.signal import lfilter, butter

SR = 44100
SCALE = float(sys.argv[2]) if len(sys.argv) > 2 else 1.17
F0K = float(sys.argv[3]) if len(sys.argv) > 3 else 1.0
rng = np.random.default_rng(3)
BLOCK = 110                                    # ~2.5 ms: parameter diperbarui per blok

# --------- naskah bunyi: (durasi, bunyi, f0_awal, f0_akhir, amplitudo_suara, amplitudo_napas) ---------
A = (730, 1090, 2440, 3400)
U = (310, 870, 2240, 3300)
N = (280, 1500, 2500, 3400)                    # gumam nasal (F1 rendah)
D_LOCUS = (300, 1700, 2600, 3400)              # lokus /d/ untuk transisi F2
segments = [
    # dur   sound      f0a   f0b   voice asp
    (0.050, "sil",     330,  330,  0.0, 0.0),
    (0.010, "burst_p", 330,  330,  0.0, 0.0),
    (0.035, "asp",     330,  335,  0.0, 0.55),
    (0.420, "a",       335,  392,  1.0, 0.06),   # "Paaa" naik ke G4
    (0.090, "n",       392,  415,  0.55, 0.02),
    (0.030, "dbar",    415,  430,  0.25, 0.0),
    (0.008, "burst_d", 430,  440,  0.0, 0.0),
    (0.560, "u",       440,  523,  1.0, 0.05),   # "duuu~" naik ke C5 lalu bergetar
    (0.060, "sil",     523,  523,  0.0, 0.0),
]


def formants_for(seg_idx, x):
    """Target formant per bunyi, dengan transisi halus ke/dari tetangga (koartikulasi)."""
    name = segments[seg_idx][1]
    tgt = {"a": A, "u": U, "n": N, "asp": A, "burst_p": A, "dbar": D_LOCUS, "burst_d": D_LOCUS, "sil": A}[name]
    tgt = np.array(tgt, float)
    if name == "a":                                  # dari /p/ (labial: formant rendah) menuju /a/
        start = np.array((450, 900, 2300, 3300.0))
        k = min(1, x / 0.18)
        tgt = start + (tgt - start) * k
        end = np.array(N)                            # menjelang /n/
        if x > 0.85:
            tgt = tgt + (end - tgt) * ((x - 0.85) / 0.15)
    if name == "u":                                  # dari lokus /d/ menuju /u/
        start = np.array(D_LOCUS, float)
        k = min(1, x / 0.16)
        tgt = start + (np.array(U, float) - start) * (1 - (1 - k) ** 2)
    return tgt * SCALE


BW = np.array((90, 110, 160, 220.0))


def resonator_coeffs(f, bw):
    r = np.exp(-np.pi * bw / SR)
    b1 = 2 * r * np.cos(2 * np.pi * f / SR)
    b2 = -r * r
    a0 = 1 - b1 - b2
    return [a0], [1, -b1, -b2]


def glottal(f0, n_samples, open_q=0.6):
    """Pulsa Rosenberg per periode (turunannya), fase kontinu mengikuti kontur f0."""
    out = np.zeros(n_samples)
    phase = 0.0
    for i in range(n_samples):
        phase += f0[i] / SR
        if phase >= 1:
            phase -= 1
        p = phase
        if p < open_q * 0.66:
            v = 0.5 * (1 - np.cos(np.pi * p / (open_q * 0.66)))
        elif p < open_q:
            q = (p - open_q * 0.66) / (open_q * 0.34)
            v = np.cos(np.pi * q / 2)
        else:
            v = 0.0
        out[i] = v
    d = np.diff(out, prepend=0.0)                   # turunan aliran = sumber yang lebih "terang"
    return d * 40


# --------- bangun kontur per sampel ---------
total = sum(s[0] for s in segments)
n = int(total * SR)
f0 = np.zeros(n); av = np.zeros(n); aa = np.zeros(n); seg_of = np.zeros(n, int); xpos = np.zeros(n)
i0 = 0
for si, (dur, name, fa, fb, v, asp) in enumerate(segments):
    m = int(dur * SR)
    x = np.linspace(0, 1, m, endpoint=False)
    f0[i0:i0 + m] = fa + (fb - fa) * (1 - (1 - x) ** 2)
    av[i0:i0 + m] = v
    aa[i0:i0 + m] = asp
    seg_of[i0:i0 + m] = si
    xpos[i0:i0 + m] = x
    i0 += m
n = i0; f0 = f0[:n]; av = av[:n]; aa = aa[:n]; seg_of = seg_of[:n]; xpos = xpos[:n]

t = np.arange(n) / SR
# vibrato penyanyi: mulai setelah nada stabil di "duuu"
u_start = sum(s[0] for s in segments[:7])
vib_env = np.clip((t - u_start - 0.18) / 0.15, 0, 1)
f0 = f0 * (1 + 0.028 * np.sin(2 * np.pi * 5.6 * t) * vib_env)
f0 = f0 * (1 + 0.004 * rng.standard_normal(n).cumsum() / np.sqrt(np.arange(1, n + 1)))   # sedikit jitter
f0 *= F0K

# halus-kan amplitudo (tanpa klik)
def smooth(v, ms=12):
    k = int(SR * ms / 1000)
    w = np.hanning(2 * k + 1); w /= w.sum()
    return np.convolve(v, w, mode="same")
av = smooth(av, 14); aa = smooth(aa, 8)

src_v = glottal(f0, n)
# napas: noise yang ikut siklus glotal
noise = rng.standard_normal(n)
bn, an = butter(2, [400 / (SR / 2), 7000 / (SR / 2)], btype="band")
noise = lfilter(bn, an, noise)
src = av * src_v + aa * noise * 1.6

# --------- filter formant berantai, parameter berubah per blok ---------
y = np.zeros(n)
zis = [np.zeros(2) for _ in range(4)]
nas_zi = np.zeros(2)
for b0 in range(0, n, BLOCK):
    b1 = min(n, b0 + BLOCK)
    si = seg_of[b0]; x = xpos[b0]
    F = formants_for(si, x)
    seg = src[b0:b1]
    for k in range(4):
        bb, aa_ = resonator_coeffs(F[k], BW[k] * (1.6 if segments[si][1] == "n" and k == 0 else 1.0))
        seg, zis[k] = lfilter(bb, aa_, seg, zi=zis[k])
    y[b0:b1] = seg

# letupan /p/ dan /d/
def add_burst(start_s, dur, lo, hi, gain):
    i = int(start_s * SR); m = int(dur * SR)
    bb, ab = butter(2, [lo / (SR / 2), min(hi, 0.45 * SR) / (SR / 2)], btype="band")
    nz = lfilter(bb, ab, rng.standard_normal(m)) * np.exp(-np.linspace(0, 5, m))
    y[i:i + m] += gain * nz
starts = np.cumsum([0] + [s[0] for s in segments])
add_burst(starts[1], 0.012, 300, 2500, 0.9)     # p
add_burst(starts[6], 0.010, 2500, 6500, 0.55)   # d

# seimbangkan keras "duuu" dengan "Paaa" (vokal /u/ alami lebih pelan)
ia, ib = int(starts[3] * SR), int(starts[4] * SR)
iu, iv = int(starts[7] * SR), int(starts[8] * SR)
rms = lambda v: np.sqrt(np.mean(v ** 2)) + 1e-9
gain_u = min(2.2, 0.9 * rms(y[ia:ib]) / rms(y[iu:iv]))
ramp = np.ones(n); k = int(0.06 * SR)
ramp[int(starts[5] * SR):iu] = np.linspace(1, gain_u, iu - int(starts[5] * SR))
ramp[iu:] = gain_u
y *= ramp

# ekor: turunkan pelan di akhir "duuu"
fade = np.ones(n)
fe = int(0.22 * SR); end_u = int(starts[8] * SR)
fade[end_u - fe:end_u] = np.linspace(1, 0, fe) ** 1.4
fade[end_u:] = 0
y *= fade

# tilt & kecerahan, ruang kecil (seperti studio)
y = lfilter([1, -0.5], [1], y)
wet = np.zeros(n + int(0.3 * SR)); wet[:n] = y
for d, g in ((0.023, 0.16), (0.041, 0.12), (0.067, 0.08), (0.11, 0.05), (0.16, 0.03)):
    k = int(d * SR); wet[k:k + n] += g * y
y = wet
y = y / np.max(np.abs(y)) * 0.88
y = np.concatenate([np.zeros(int(0.02 * SR)), y])
wavfile.write(sys.argv[1], SR, (y * 32767).astype(np.int16))
print("ok", round(len(y) / SR, 2), "s")
