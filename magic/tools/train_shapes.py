#!/usr/bin/env python3
"""訓練「一筆畫的形狀」小型神經網路（魔法陣用）。只要 numpy。
用法：python3 train_shapes.py <放 QuickDraw 檔案的資料夾> <輸出 shapes.json>
資料：Google Quick, Draw!（CC BY 4.0）https://github.com/googlecreativelab/quickdraw-dataset
  真人在手機、電腦上畫的一筆畫：circle triangle square star zigzag line hurricane squiggle…
  檔名是 <名稱>.nd（從 storage.googleapis.com/quickdraw_dataset/full/simplified/<名稱>.ndjson 下載前幾 MB）。
  尖角（∧ V）從真人畫的鋸齒線剪下來；愛心這份資料裡沒有，用公式加手抖產生。
"""
import json, sys, base64, math
import numpy as np
D, OUT = sys.argv[1], sys.argv[2]
C = ['line', 'caret', 'vee', 'zigzag', 'spiral', 'heart', 'ring', 'triangle', 'square', 'star', 'none']
N = 32
rng = np.random.default_rng(7)

def load(k, lim=99999):
    out = []
    for l in open(f'{D}/{k}.nd', errors='ignore'):
        try: d = json.loads(l)
        except Exception: continue
        if d['recognized'] and len(d['drawing']) == 1:
            s = np.array(d['drawing'][0], float).T
            if len(s) > 1: out.append(s)
        if len(out) >= lim: break
    return out
def resample(s, n=N):
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(s, axis=0).T))]
    if d[-1] <= 0: return np.repeat(s[:1], n, 0)
    t = np.linspace(0, d[-1], n)
    return np.c_[np.interp(t, d, s[:, 0]), np.interp(t, d, s[:, 1])]
def feat(s):
    p = resample(s); p = p - (p.min(0) + p.max(0)) / 2
    p = p / max(1e-6, (p.max(0) - p.min(0)).max())
    v = np.diff(p, axis=0); v = v / np.maximum(1e-6, np.hypot(*v.T))[:, None]
    return np.r_[p.ravel() * 2, v.ravel()].astype(np.float32)   # 64 + 62
def corners(z):
    """從鋸齒線剪出一個一個尖角：連續三個轉折點"""
    s = resample(z, 64); out = []; y = s[:, 1]
    ext = [0] + [i for i in range(2, 62) if (y[i] - y[i-1]) * (y[i+1] - y[i]) < 0 or (y[i] == y[i-1] and (y[i-1]-y[i-2])*(y[i+1]-y[i]) < 0)] + [63]
    for a, b, c in zip(ext, ext[1:], ext[2:]):
        if b - a < 4 or c - b < 4: continue
        h1, h2 = abs(y[b] - y[a]), abs(y[b] - y[c])
        if min(h1, h2) < 0.55 * max(h1, h2) or max(h1, h2) < 25: continue
        w = abs(s[c, 0] - s[a, 0])
        if w < 0.3 * max(h1, h2): continue
        out.append((s[a:c+1], 'caret' if y[b] < y[a] else 'vee'))
    return out
def winding(s):
    p = resample(s, 64); v = np.diff(p, axis=0); a = np.unwrap(np.arctan2(v[:, 1], v[:, 0])); return abs(a[-1] - a[0]) / (2 * math.pi)
def wobble(s, amt):
    """手抖：低頻扭曲＋一點點雜訊"""
    p = resample(s, 48); size = max(np.ptp(p[:, 0]), np.ptp(p[:, 1])); t = np.linspace(0, 1, 48)
    for ax in (0, 1):
        for f in (1, 2, 3, 5): p[:, ax] += size * amt * rng.normal() / f * np.sin(2 * math.pi * (f * t * .5 + rng.random()))
    return p + rng.normal(0, size * amt * .12, p.shape)
def heart():
    t = np.linspace(0, 2 * math.pi, 60); k = rng.uniform(.75, 1.25)
    x = 16 * np.sin(t) ** 3; y = -(13 * np.cos(t) - rng.uniform(3.5, 6.5) * np.cos(2 * t) - 2 * np.cos(3 * t) - np.cos(4 * t))
    s = np.c_[x * k, y]
    r = rng.random()
    if r < .3: s = np.roll(s[:-1], 30, 0); s = np.r_[s, s[:1]]          # 從下面的尖端開始
    if rng.random() < .5: s = s[::-1]
    cut = int(rng.integers(0, 6)); s = s[: len(s) - cut] if cut else s
    return wobble(s, rng.uniform(.01, .055))
def spiral():
    turns = rng.uniform(1.6, 3.6); t = np.linspace(0, 1, 90); a = t * turns * 2 * math.pi * rng.choice([-1, 1]) + rng.uniform(0, 6.28)
    r = rng.uniform(0, .18) + t ** rng.uniform(.7, 1.3); s = np.c_[np.cos(a) * r, np.sin(a) * r * rng.uniform(.7, 1.2)]
    if rng.random() < .5: s = s[::-1]
    return wobble(s, rng.uniform(.008, .035))
def corner(kind):
    w, h = rng.uniform(.5, 1.5), 1; up = kind == 'caret'
    s = np.array([[0, h if up else 0], [w * rng.uniform(.38, .62), 0 if up else h], [w, (h if up else 0) + rng.uniform(-.25, .25)]])
    return wobble(s, rng.uniform(.005, .04))

real = {c: [] for c in C}
for k, c in [('line', 'line'), ('circle', 'ring'), ('triangle', 'triangle'), ('square', 'square'), ('star', 'star'), ('zigzag', 'zigzag')]: real[c] = load(k)
for z in real['zigzag'][:9000]:
    for s, c in corners(z): real[c].append(s)
real['ring'] = [s for s in real['ring'] if winding(s) < 1.7]
real['spiral'] = [s for s in load('hurricane') + load('squiggle') if 1.7 < winding(s) < 6 and winding(s) > .8 * np.abs(np.diff(np.unwrap(np.arctan2(*np.diff(resample(s, 64), axis=0).T[::-1])))).sum() / 6.283]
real['none'] = [s for k in ('snake', 'moon', 'leaf', 'cloud', 'fish', 'potato') for s in load(k, 1500)] + [s for s in load('squiggle', 5000) if winding(s) < 1.2]
real['none'] = [s for s in real['none'] if np.hypot(*(s[0]-s[-1])) > .0]
print({c: len(v) for c, v in real.items()})
# 真人資料切開：最後 15% 完全不參加訓練
tr, te = {}, {}
for c, v in real.items():
    v = [v[i] for i in rng.permutation(len(v))][:9000]; k = int(len(v) * .85); tr[c], te[c] = v[:k], v[k:]
te['heart'] = [heart() for _ in range(600)]
def augment(s):
    a = rng.normal(0, .13); m = np.array([[math.cos(a), -math.sin(a)], [math.sin(a), math.cos(a)]])
    s = (s * np.array([rng.uniform(.75, 1.33), 1])) @ m.T
    if rng.random() < .35: s = s[::-1]
    return s
def batch(n):
    X, Y = np.empty((n, 126), np.float32), rng.integers(0, len(C), n)
    for i, y in enumerate(Y):
        c = C[y]
        if c == 'heart': s = heart()
        elif c == 'spiral' and (rng.random() < .6 or not tr[c]): s = spiral()
        elif c in ('caret', 'vee') and rng.random() < .4: s = corner(c)
        else: s = tr[c][rng.integers(len(tr[c]))]
        X[i] = feat(augment(s))
    return X, Y
print('產生訓練資料'); X, Y = batch(110000)
sz = [126, 56, 32, len(C)]; W = [rng.normal(0, math.sqrt(2 / a), (a, b)).astype(np.float32) for a, b in zip(sz, sz[1:])]; B = [np.zeros(b, np.float32) for b in sz[1:]]
P = W + B; M = [np.zeros_like(p) for p in P]; V = [np.zeros_like(p) for p in P]; t = 0
def fwd(x, keep=False):
    h = [x]
    for i in range(3): x = x @ W[i] + B[i]; x = np.maximum(x, 0) if i < 2 else x; h.append(x)
    return h if keep else x
EP = 30
for ep in range(EP):
    lr = .0022 * .5 * (1 + math.cos(math.pi * ep / EP)) + 2e-5; o = rng.permutation(len(X)); L = 0
    for b in range(0, len(o), 256):
        i = o[b:b+256]; h = fwd(X[i] + rng.normal(0, .01, X[i].shape).astype(np.float32), True); z = h[3] - h[3].max(1, keepdims=True); p = np.exp(z); p /= p.sum(1, keepdims=True)
        q = np.full_like(p, .03 / len(C)); q[np.arange(len(i)), Y[i]] += .97; L += -(q * np.log(p + 1e-9)).sum(); g = (p - q) / len(i); G = [None] * 6
        for k in (2, 1, 0):
            G[k] = h[k].T @ g + 1e-5 * W[k]; G[3 + k] = g.sum(0)
            if k: g = (g @ W[k].T) * (h[k] > 0)
        t += 1
        for k in range(6): M[k] = .9 * M[k] + .1 * G[k]; V[k] = .999 * V[k] + .001 * G[k] ** 2; P[k] -= (lr * (M[k] / (1 - .9 ** t)) / (np.sqrt(V[k] / (1 - .999 ** t)) + 1e-8)).astype(np.float32)
    if ep % 5 == 4: print(ep + 1, round(L / len(o), 4))
# 存檔：8 位元整數
out = {'classes': C, 'n': N, 'sizes': sz, 'layers': []}
for i in range(3):
    s = float(np.abs(W[i]).max() / 127); w = np.round(W[i] / s).astype(np.int8); W[i] = w.astype(np.float32) * s
    out['layers'].append({'s': s, 'w': base64.b64encode(w.tobytes()).decode(), 'b': [round(float(x), 4) for x in B[i]]})
json.dump(out, open(OUT, 'w'))
print('沒看過的真人資料：'); tot = []
for y, c in enumerate(C):
    S = te[c]
    if not S: continue
    z = fwd(np.stack([feat(s) for s in S])); p = np.exp(z - z.max(1, keepdims=True)); p /= p.sum(1, keepdims=True); a = p.argmax(1); ok = (a == y).mean()
    if c != 'none': tot.append(ok)
    print(f'  {c:9s} {len(S):5d} 筆  對 {ok*100:5.1f}%  認成別的（不含認不出）{((a!=y)&(a!=len(C)-1)).mean()*100:4.1f}%  ', {C[k]: int((a == k).sum()) for k in range(len(C)) if k != y and (a == k).sum() > len(S) * .01})
print('平均', round(float(np.mean(tot)) * 100, 1))
json.dump({c: [[[round(float(a)), round(float(b))] for a, b in (s if c != 'heart' else s * 6)] for s in v[:150]] for c, v in te.items()}, open(OUT.replace('shapes.json', 'heldout.json'), 'w'), separators=(',', ':'))
