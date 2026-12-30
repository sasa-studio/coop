"""沙塵風車鎮小怪：黑底、白底各一張截圖切成 dunes.webp。用法：python3 cut_dunes.py 工作資料夾（要有 dune_k.jpg、dune_w.jpg）"""
import sys, json, os
import numpy as np
from PIL import Image
src, out = sys.argv[1], os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets')
k, w = (np.asarray(Image.open(f'{src}/dune_{c}.jpg').convert('RGB')).astype(np.int32) for c in 'kw')
a = np.clip(255 - (w - k).mean(2), 0, 255); a = np.where(a < 26, 0, np.where(a > 240, 255, a)); im = np.dstack([np.clip(k * 255 / np.maximum(a, 1)[..., None], 0, 255), a]).astype(np.uint8)
BOX = {'dust': (180, 0, 480, 310), 'dust_a': (180, 310, 480, 639), 'hail': (610, 0, 950, 320), 'hail_a': (610, 320, 950, 639)}; S = 0.84; fr = []
for n, (x0, y0, x1, y1) in BOX.items():
    c = im[y0:y1, x0:x1]; ys, xs = np.nonzero(c[..., 3] > 60); p = Image.fromarray(c[ys.min():ys.max() + 1, xs.min():xs.max() + 1]); fr.append((n, p.convert('RGBa').resize((round(p.width * S), round(p.height * S)), Image.LANCZOS).convert('RGBA')))
A = json.load(open(f'{out}/atlas.json')); A['dunes'] = {}; W = sum(p.width + 4 for _, p in fr); sh = Image.new('RGBA', (W, max(p.height for _, p in fr))); x = 0
for n, p in fr: sh.paste(p, (x, 0)); A['dunes'][n] = [x, 0, p.width, p.height]; x += p.width + 4
json.dump(A, open(f'{out}/atlas.json', 'w')); sh.save(f'{out}/dunes.webp', quality=90, method=6, alpha_quality=95); print(sh.size, A['dunes'], os.path.getsize(f'{out}/dunes.webp') // 1024, 'KB')
