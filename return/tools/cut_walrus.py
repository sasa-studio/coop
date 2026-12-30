"""破冰海象王：四個姿勢＋冰柱、冰球切成 walrus.webp，小怪切成 floes.webp，更新 atlas.json。
用法：python3 cut_walrus.py 工作資料夾（idle、spit、charge、dizzy、ice、floe 各有 _k 黑底、_w 白底截圖）。piv＝腳底對齊點。"""
import sys, json, os
import numpy as np
from PIL import Image
src, out = sys.argv[1], os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets')
def rgba(n):
    k, w = (np.asarray(Image.open(f'{src}/{n}_{c}.jpg').convert('RGB')).astype(np.int32) for c in 'kw')
    a = np.clip(255 - (w - k).mean(2), 0, 255); a = np.where(a < 26, 0, np.where(a > 240, 255, a)); return np.dstack([np.clip(k * 255 / np.maximum(a, 1)[..., None], 0, 255), a]).astype(np.uint8)
def shrink(p, s): return p.convert('RGBa').resize((round(p.width * s), round(p.height * s)), Image.LANCZOS).convert('RGBA')
def crop(im, s, box=None):
    x0, y0, x1, y1 = box or (0, 0, im.shape[1], im.shape[0]); c = im[y0:y1, x0:x1]; m = c[..., 3] > 60; m &= np.convolve(m.sum(0) > 2, np.ones(3), 'same')[None, :] > 0; ys, xs = np.nonzero(m); a, b = xs.min(), ys.min(); return shrink(Image.fromarray(c[b:ys.max() + 1, a:xs.max() + 1]), s), x0 + a, y0 + b
def sheet(fr, name, wid):
    x = y = h = W = 0; pos = {}
    for n, p in fr:
        if x + p.width > wid: x, y, h = 0, y + h + 4, 0
        pos[n] = (x, y); x += p.width + 4; h = max(h, p.height); W = max(W, x)
    im = Image.new('RGBA', (W, y + h)); [im.paste(p, pos[n]) for n, p in fr]; im.save(f'{out}/{name}.webp', quality=90, method=6, alpha_quality=95); print(name, im.size, os.path.getsize(f'{out}/{name}.webp') // 1024, 'KB')
    bg = Image.new('RGBA', im.size, (120, 60, 60, 255)); bg.alpha_composite(im); bg.convert('RGB').save(f'/tmp/chk_{name}.png'); return {n: [*pos[n], p.width, p.height] for n, p in fr}
S = 0.76; fr, meta = [], {}
for n, pv, r in (('idle', (613, 565), (120, 1040)), ('spit', (595, 557), (60, 1020)), ('charge', (610, 557), (60, 1040)), ('dizzy', (606, 538), (30, 1030))):
    p, x, y = crop(rgba(n), S, (r[0], 30, r[1], 625)); fr.append((n, p)); meta[n] = {'piv': [round((pv[0] - x) * S, 1), round((pv[1] - y) * S, 1)]}
ice = rgba('ice')
for n, b, s in (('grow', (100, 180, 320, 310), 0.8), ('full', (450, 20, 680, 310), 0.8), ('broken', (810, 20, 1030, 310), 0.8), ('ball', (90, 370, 330, 600), 0.62), ('mint', (440, 370, 690, 600), 0.62), ('shards', (790, 360, 1050, 600), 0.62)): fr.append((n, crop(ice, s, b)[0]))
A = json.load(open(f'{out}/atlas.json')); A['walrus'] = sheet(fr, 'walrus', 1430); A['walrus_meta'] = meta
fl = rgba('floe'); A['floes'] = sheet([(n, crop(fl, 0.84, b)[0]) for n, b in (('snow', (200, 10, 460, 320)), ('snow_a', (200, 325, 460, 639)), ('hail', (620, 10, 940, 320)), ('hail_a', (620, 325, 940, 639)))], 'floes', 2000)
json.dump(A, open(f'{out}/atlas.json', 'w'))
