# Música original y efectos para el video de Supremesa (todo sintetizado aquí, sin muestras ajenas).
import numpy as np, wave

SR = 48000
DUR = 30.0
N = int(SR * DUR)
BPM = 112
BEAT = 60 / BPM
rng = np.random.default_rng(7)

def t_arr(n): return np.arange(n) / SR
def note(m): return 440.0 * 2 ** ((m - 69) / 12)

def env(n, a=0.005, d=0.1, s=0.0, r=0.05, hold=None):
    e = np.zeros(n); ai = max(1, int(a * SR)); di = max(1, int(d * SR)); ri = max(1, int(r * SR))
    e[:ai] = np.linspace(0, 1, ai)
    end = min(n, ai + di); e[ai:end] = np.linspace(1, s, end - ai)[: end - ai]
    if hold is not None:
        h = min(n, int(hold * SR)); e[end:h] = s
        rr = min(n, h + ri); e[h:rr] = np.linspace(s, 0, rr - h)
    else:
        e[end:] = s
    return e

def add(buf, sig, at, gain=1.0, pan=0.0):
    i = int(at * SR)
    if i >= N: return
    sig = sig[: N - i]
    l = np.cos((pan + 1) * np.pi / 4); r = np.sin((pan + 1) * np.pi / 4)
    buf[i:i + len(sig), 0] += sig * gain * l * 1.414
    buf[i:i + len(sig), 1] += sig * gain * r * 1.414

def lowpass(x, cutoff):
    a = np.exp(-2 * np.pi * cutoff / SR); y = np.zeros_like(x); p = 0.0
    for k in range(len(x)):
        p = (1 - a) * x[k] + a * p; y[k] = p
    return y

def saw(f, n, harm=10):
    t = t_arr(n); s = np.zeros(n)
    for h in range(1, harm + 1): s += np.sin(2 * np.pi * f * h * t) / h
    return s

music = np.zeros((N, 2)); sfx = np.zeros((N, 2))

# Progresión Am - F - C - G (una por compás)
prog = [(57, [57, 60, 64]), (53, [53, 57, 60]), (48, [55, 60, 64]), (55, [55, 59, 62])]
bar = BEAT * 4
DROP = 5.0

# Pad (todo el video; más filtrado en la intro)
nb = int(DUR / bar) + 1
for b in range(nb):
    root, ch = prog[b % 4]; at = b * bar; n = int(bar * SR) + int(0.3 * SR)
    pad = sum(saw(note(m + 12), n, 6) for m in ch) / 3
    pad *= env(n, a=0.25, d=0.2, s=0.8, r=0.3, hold=bar)
    pad = lowpass(pad, 900 if at < DROP else 2200)
    add(music, pad, at, 0.10, -0.3); add(music, pad, at + 0.012, 0.10, 0.3)

# Kick, palmada, hats y bajo desde el «drop»
def kick():
    n = int(0.35 * SR); t = t_arr(n)
    f = 45 + 110 * np.exp(-t * 28)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9)
def clap():
    n = int(0.22 * SR); x = rng.standard_normal(n) * np.exp(-t_arr(n) * 22)
    return x - lowpass(x, 900)
def hat():
    n = int(0.06 * SR); x = rng.standard_normal(n) * np.exp(-t_arr(n) * 70)
    return x - lowpass(x, 6000)

K, C, H = kick(), clap(), hat()
t = DROP
while t < 29.2:
    bi = int(round((t - DROP) / BEAT))
    add(music, K, t, 0.55)
    if bi % 4 in (1, 3): add(music, C, t, 0.22)
    add(music, H, t + BEAT / 2, 0.08, 0.4)
    if bi % 2 == 1: add(music, H, t + BEAT * 0.75, 0.05, -0.4)
    t += BEAT

# Intro: pulso suave de tensión (antes del drop)
t = 0.0
while t < DROP - 0.1:
    add(music, H * 0.6, t, 0.05, 0.2); t += BEAT / 2

# Bajo en corcheas
t = DROP
while t < 29.2:
    b = int((t - DROP) // bar); root = prog[b % 4][0] - 12
    n = int(BEAT / 2 * SR * 0.9); s = saw(note(root), n, 4)
    s = lowpass(s * env(n, a=0.004, d=0.18, s=0.35, r=0.03, hold=BEAT / 2 * 0.8), 500)
    add(music, s, t, 0.28); t += BEAT / 2

# Arpegio pluck desde la escena 3 (más energía)
t = 11.0
while t < 29.0:
    b = int((t - DROP) // bar); ch = prog[b % 4][1]
    k = int(round((t - 11.0) / (BEAT / 4)))
    m = ch[k % 3] + 24 + (12 if k % 8 == 7 else 0)
    n = int(0.18 * SR); s = (np.sin(2 * np.pi * note(m) * t_arr(n)) + 0.3 * np.sin(4 * np.pi * note(m) * t_arr(n))) * np.exp(-t_arr(n) * 18)
    add(music, s, t, 0.06, 0.5 if k % 2 else -0.5); t += BEAT / 4

# Final: acorde que se sostiene
n = int(1.6 * SR); fin = sum(saw(note(m + 12), n, 6) for m in [57, 60, 64, 69]) / 4
add(music, lowpass(fin * env(n, a=0.02, d=0.3, s=0.6, r=1.0, hold=0.5), 2500), 28.6, 0.16)

# ---------- Efectos ----------
def whoosh(d=0.6, up=True):
    n = int(d * SR); x = rng.standard_normal(n); tt = t_arr(n) / d
    shape = np.sin(np.pi * tt) ** 2
    y = np.zeros(n); p = 0.0
    for i in range(n):
        c = 300 + 5000 * (tt[i] if up else 1 - tt[i]); a = np.exp(-2 * np.pi * c / SR)
        p = (1 - a) * x[i] + a * p; y[i] = p
    return y * shape
def boom():
    n = int(1.2 * SR); tt = t_arr(n); f = 30 + 60 * np.exp(-tt * 6)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 3) + 0.2 * rng.standard_normal(n) * np.exp(-tt * 12)
def pop(f=1200):
    n = int(0.09 * SR); tt = t_arr(n)
    return np.sin(2 * np.pi * (f + 900 * np.exp(-tt * 60)) * tt) * np.exp(-tt * 45)
def bell(f=1568, d=1.4):
    n = int(d * SR); tt = t_arr(n)
    return sum(np.sin(2 * np.pi * f * h * tt) * np.exp(-tt * (3 + h * 2)) / h for h in (1, 2.76, 5.4))
def riser(d=2.0):
    n = int(d * SR); tt = t_arr(n) / d
    return np.sin(2 * np.pi * np.cumsum(200 + 1400 * tt ** 2) / SR) * tt ** 2 * 0.5 + rng.standard_normal(n) * tt ** 3 * 0.15

add(sfx, boom(), DROP - 0.02, 0.55)
for at in (10.95, 16.7, 22.15, 25.5): add(sfx, whoosh(0.55), at - 0.3, 0.18)
for at in (11.35, 12.0, 12.75): add(sfx, pop(1300), at, 0.22)
add(sfx, pop(900), 13.7, 0.25)
add(sfx, whoosh(0.7), 14.3, 0.15)
add(sfx, bell(1568), 15.45, 0.22); add(sfx, bell(2093, 1.0), 15.55, 0.12)
add(sfx, bell(2637, 0.6), 17.3, 0.12); add(sfx, bell(3136, 0.8), 17.42, 0.12)   # cobro
for at in (22.9, 24.1): add(sfx, pop(700), at, 0.2)
add(sfx, riser(1.6), 24.0, 0.18)
add(sfx, boom(), 25.55, 0.4)

def save(name, x):
    x = x / max(1e-9, np.abs(x).max()) * 0.89
    with wave.open(name, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((x * 32767).astype('<i2').tobytes())

save('musica.wav', music); save('sfx.wav', sfx)
print('ok')
