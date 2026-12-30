"""風輪狐王：把四個姿勢與風車葉片（黑底、白底各一張截圖）切成 fox.webp，更新 atlas.json。
用法：python3 cut_fox.py 工作資料夾
piv＝風車軸心（四個姿勢用它對齊），head＝頭部範圍（葉片轉在身體前面、頭後面，所以頭要再畫一次）。"""
import sys, json, os
import numpy as np
from PIL import Image
src, out = sys.argv[1], os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets')
S = 0.76
POSE = {
    'idle': ((633, 347), [(0, 0), (600, 0), (634, 40), (636, 190), (608, 292), (545, 374), (590, 425), (0, 639)]),
    'spit': ((655, 347), [(0, 0), (625, 0), (652, 60), (650, 200), (612, 300), (545, 368), (590, 420), (0, 639)]),
    'charge': ((634, 321), [(0, 0), (580, 0), (626, 90), (626, 190), (600, 300), (535, 372), (590, 400), (0, 639)]),
    'dizzy': ((671, 348), [(0, 0), (600, 0), (800, 175), (805, 200), (690, 296), (560, 318), (590, 360), (0, 639)]),
}
def rgba(n):
    k, w = (np.asarray(Image.open(f'{src}/{n}_{c}.jpg').convert('RGB')).astype(np.int32) for c in 'kw')
    a = np.clip(255 - (w - k).mean(2), 0, 255); a = np.where(a < 26, 0, np.where(a > 240, 255, a)); c = np.clip(k * 255 / np.maximum(a, 1)[..., None], 0, 255); return np.dstack([c, a]).astype(np.uint8)
def shrink(p, s): return p.convert('RGBa').resize((round(p.width * s), round(p.height * s)), Image.LANCZOS).convert('RGBA')
fr, meta = [], {}
for n, (pv, head) in POSE.items():
    im = rgba(n)[:, :1150]; im[:, 1070:] = 0; im[:, :95] = 0; ys, xs = np.nonzero(im[..., 3] > 60); x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    fr.append((n, shrink(Image.fromarray(im[y0:y1, x0:x1]), S))); f = lambda p: [round((p[0] - x0) * S, 1), round((p[1] - y0) * S, 1)]; meta[n] = {'piv': f(pv), 'head': [f(p) for p in head]}
m = rgba('mill'); R = 299; c = np.zeros((R * 2, R * 2, 4), np.uint8); x, y = 316 - R, 320 - R; c[:] = m[y:y + R * 2, x:x + R * 2]; fr.append(('mill', shrink(Image.fromarray(c), 0.66)))
A = json.load(open(f'{out}/atlas.json')); W = max(fr[0][1].width + fr[1][1].width + 4, fr[2][1].width + fr[3][1].width + 4); h = max(fr[0][1].height, fr[1][1].height) + 4; h2 = max(fr[2][1].height, fr[3][1].height); mw = fr[4][1].width
im = Image.new('RGBA', (W + mw + 4, h + h2)); pos = {'idle': (0, 0), 'spit': (fr[0][1].width + 4, 0), 'charge': (0, h), 'dizzy': (fr[2][1].width + 4, h), 'mill': (W + 4, 0)}; A['fox'] = {}
for n, p in fr: im.paste(p, pos[n]); A['fox'][n] = [*pos[n], p.width, p.height]
A['fox_meta'] = meta; json.dump(A, open(f'{out}/atlas.json', 'w')); im.save(f'{out}/fox.webp', quality=90, method=6, alpha_quality=95); print(im.size, os.path.getsize(f'{out}/fox.webp') // 1024, 'KB'); bg = Image.new('RGBA', im.size, (60, 120, 90, 255)); bg.alpha_composite(im); bg.convert('RGB').save('/tmp/art2/chk.png')
