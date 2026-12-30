"""把 GPT 畫的動作表切成遊戲用的小圖：python3 cut.py 工作資料夾
工作資料夾要有 sA_k/sA_w、sB_k/sB_w、whale_k/whale_w、mob_k/mob_w（同一張透明圖分別墊黑底、白底的截圖）與 bg_wide、bg_tall、key。
黑白兩張相減就是透明度，毛邊不會留白框。"""
import sys, json, os
import numpy as np
from PIL import Image
src, out = sys.argv[1], os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets')
def rgba(n):
    k = np.asarray(Image.open(f'{src}/{n}_k.png').convert('RGB')).astype(np.int32); w = np.asarray(Image.open(f'{src}/{n}_w.png').convert('RGB')).astype(np.int32)
    a = np.clip(255 - (w - k).mean(2), 0, 255); a = np.where(a < 20, 0, np.where(a > 246, 255, a)); c = np.clip(k * 255 / np.maximum(a, 1)[..., None], 0, 255)
    return np.dstack([c, a]).astype(np.uint8)
def biggest(m):
    # 只留最大的一塊（去掉零星雜點與隔壁格露出來的邊）；噴水與它靠近，先膨脹再找
    from collections import deque
    s = 4; h, w = m.shape; g = m[:h // s * s, :w // s * s].reshape(h // s, s, w // s, s).any((1, 3)); g2 = g.copy()
    for _ in range(5): g2[1:] |= g2[:-1].copy(); g2[:-1] |= g2[1:].copy(); g2[:, 1:] |= g2[:, :-1].copy(); g2[:, :-1] |= g2[:, 1:].copy()
    lab = np.zeros(g.shape, int); best = (0, 0); n = 0
    for y, x in zip(*np.nonzero(g2)):
        if lab[y, x]: continue
        n += 1; q = deque([(y, x)]); lab[y, x] = n; c = 0
        while q:
            a, b = q.popleft(); c += 1
            for i, j in ((a + 1, b), (a - 1, b), (a, b + 1), (a, b - 1)):
                if 0 <= i < g.shape[0] and 0 <= j < g.shape[1] and g2[i, j] and not lab[i, j]: lab[i, j] = n; q.append((i, j))
        best = max(best, (c, n))
    k = np.zeros(m.shape, bool); kk = np.kron(lab == best[1], np.ones((s, s), bool)); k[:kk.shape[0], :kk.shape[1]] = kk; return k
def cut(n, names, cols, scale, edges=None):
    im = rgba(n); H, W = im.shape[:2]; rows = len(names) // cols; r = []
    for i, nm in enumerate(names):
        c, rr = i % cols, i // cols; x0, x1, y0, y1 = (edges or [i * W // cols for i in range(cols + 1)])[c], (edges or [i * W // cols for i in range(cols + 1)])[c + 1], rr * H // rows, (rr + 1) * H // rows
        cell = im[y0:y1, x0:x1].copy(); cell[~biggest(cell[..., 3] > 40)] = 0
        ys, xs = np.nonzero(cell[..., 3] > 30); a, b, cc, d = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
        if a <= 1 or cc >= x1 - x0 - 1: print('注意：', nm, '碰到格子邊', a, cc)
        p = Image.fromarray(cell[b:d, a:cc]); p = p.convert('RGBa').resize((round(p.width * scale), round(p.height * scale)), Image.LANCZOS).convert('RGBA'); r.append((nm, p, ((x1 - x0) / 2 - a) * scale))
    return r
def pack(fr, file, atlas, q=90):
    P = 4; W = sum(p.width + P for _, p, _ in fr[: (len(fr) + 1) // 2]); W = max(W, sum(p.width + P for _, p, _ in fr[(len(fr) + 1) // 2 :])); h1 = max(p.height for _, p, _ in fr[: (len(fr) + 1) // 2]) + P; h2 = max([p.height for _, p, _ in fr[(len(fr) + 1) // 2 :]] or [0])
    im = Image.new('RGBA', (W, h1 + h2)); x = y = 0
    for i, (nm, p, ax) in enumerate(fr):
        if i == (len(fr) + 1) // 2: x, y = 0, h1
        im.paste(p, (x, y)); atlas[nm] = [x, y, p.width, p.height]; x += p.width + P
    im.save(f'{out}/{file}.webp', quality=q, method=6, alpha_quality=95); print(file, im.size, os.path.getsize(f'{out}/{file}.webp') // 1024, 'KB')
A = {**(json.load(open(f'{out}/atlas.json')) if os.path.exists(f'{out}/atlas.json') else {}), 'hero': {}, 'whale': {}, 'mobs': {}}
pack(cut('sA', ['idle', 'run1', 'run2', 'cast', 'throw', 'roll'], 3, 0.72) + cut('sB', ['bidle', 'brun1', 'brun2', 'hurt', 'down', 'win'], 3, 0.72), 'hero', A['hero'])
pack(cut('whale', ['idle', 'spit', 'charge', 'dizzy'], 2, 1), 'whale', A['whale'])
if os.path.exists(f'{src}/mob_k.png'): pack(cut('mob', ['puff', 'hail', 'thunder', 'puff_a', 'hail_a', 'thunder_a'], 3, 0.6, [0, 555, 1066, 1672]), 'mobs', A['mobs'])
json.dump(A, open(f'{out}/atlas.json', 'w'))
for n, q in (('bg_tall', 86), ('key', 84), ('key_tall', 84)):
    if os.path.exists(f'{src}/{n}.png'): Image.open(f'{src}/{n}.png').convert('RGB').save(f'{out}/{n}.webp', quality=q, method=6); print(n, os.path.getsize(f'{out}/{n}.webp') // 1024, 'KB')
print(A)
