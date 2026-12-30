"""會飛的大王：發條鐘鴞王、回音蝠王。四個姿勢＋零件＋小怪（黑底、白底各一張截圖）切成 webp，更新 atlas.json。
用法：python3 cut_flyers.py owl|bat|hippo|penguin|tanuki|bear|peacock|tiger|dragon 工作資料夾（idle、spit、charge、dizzy、pa、pb 各有 _k、_w）。piv＝身體中心，四個姿勢用它對齊。"""
import sys, json, os
import numpy as np
from PIL import Image
who, src, out = sys.argv[1], sys.argv[2], os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets')
def rgba(n):
    k, w = (np.asarray(Image.open(f'{src}/{n}_{c}.jpg').convert('RGB')).astype(np.int32) for c in 'kw')
    a = np.clip(255 - (w - k).mean(2), 0, 255); a = np.where(a < 26, 0, np.where(a > 240, 255, a)); return np.dstack([np.clip(k * 255 / np.maximum(a, 1)[..., None], 0, 255), a]).astype(np.uint8)
def shrink(p, s): return p.convert('RGBa').resize((round(p.width * s), round(p.height * s)), Image.LANCZOS).convert('RGBA')
def crop(im, s, b):
    x0, y0, x1, y1 = b; c = im[y0:y1, x0:x1]; m = c[..., 3] > 60; m &= np.convolve(m.sum(0) > 2, np.ones(3), 'same')[None, :] > 0; ys, xs = np.nonzero(m); a, t = xs.min(), ys.min(); return shrink(Image.fromarray(c[t:ys.max() + 1, a:xs.max() + 1]), s), x0 + a, y0 + t
def sheet(fr, name, wid):
    x = y = h = W = 0; pos = {}
    for n, p in fr:
        if x + p.width > wid: x, y, h = 0, y + h + 4, 0
        pos[n] = (x, y); x += p.width + 4; h = max(h, p.height); W = max(W, x)
    im = Image.new('RGBA', (W, y + h)); [im.paste(p, pos[n]) for n, p in fr]; im.save(f'{out}/{name}.webp', quality=90, method=6, alpha_quality=95); print(name, im.size, os.path.getsize(f'{out}/{name}.webp') // 1024, 'KB')
    bg = Image.new('RGBA', im.size, (90, 130, 90, 255)); bg.alpha_composite(im); bg.convert('RGB').save(f'/tmp/chk_{name}.png'); return {n: [*pos[n], p.width, p.height] for n, p in fr}
S = 0.72
CFG = {
    'owl': {'pose': {'idle': (525, 330, 100, 1090), 'spit': (575, 330, 40, 1110), 'charge': (510, 355, 180, 930), 'dizzy': (492, 350, 140, 880)}, 'top': 30,
            'parts': [('gear', 'pa', (560, 170, 820, 420), 0.5), ('key', 'pb', (90, 170, 490, 500), 0.62)], 'mobs': ('birds', [('cuckoo', (540, 110, 1000, 520)), ('cuckoo_a', (1070, 110, 1530, 520))], 0.62)},
    'bat': {'pose': {'idle': (515, 345, 80, 1080), 'spit': (566, 340, 50, 1070), 'charge': (496, 360, 150, 910), 'dizzy': (520, 330, 110, 950)}, 'top': 15,
            'parts': [('gem', 'pa', (170, 40, 450, 470), 0.5), ('gem_on', 'pa', (690, 40, 980, 470), 0.5), ('gem_off', 'pa', (1210, 40, 1510, 490), 0.5)], 'mobs': ('batlings', [('chirp', (140, 105, 750, 520)), ('chirp_a', (925, 105, 1520, 520))], 0.56)},
    # 河馬王站在地上：piv＝肚子底下
    'hippo': {'pose': {'idle': (460, 655, 20, 900), 'spit': (460, 655, 5, 900), 'charge': (460, 655, 15, 900), 'dizzy': (460, 655, 25, 900)}, 'top': 40, 'bot': 672,
              'parts': [('b1', 'pa', (140, 128, 272, 262), 0.9), ('b2', 'pa', (428, 72, 662, 312), 0.75), ('b3', 'pa', (782, 8, 1126, 357), 0.7), ('bg', 'pa', (202, 345, 528, 677), 0.74), ('pop', 'pa', (664, 360, 1025, 650), 0.6)], 'mobs': ('otters', [('otter', (105, 130, 530, 580)), ('otter_a', (708, 130, 1155, 582))], 0.58)},
    'penguin': {'pose': {'idle': (430, 672, 90, 840), 'spit': (430, 672, 25, 840), 'charge': (430, 672, 160, 840), 'dizzy': (430, 672, 110, 840)}, 'top': 12, 'bot': 690, 'hat': {'dizzy': (520, 57, 0.33), None: (447, 45, 0)},
                'parts': [('magR', 'pa', (222, 30, 548, 345), 0.5), ('magB', 'pa', (685, 30, 1012, 345), 0.5), ('red', 'pa', (48, 358, 372, 686), 0.42), ('blue', 'pa', (453, 358, 778, 686), 0.42), ('mgold', 'pa', (856, 358, 1182, 686), 0.42)], 'mobs': ('seals', [('seal', (90, 165, 555, 565)), ('seal_a', (705, 165, 1175, 565))], 0.56)},
    'tanuki': {'pose': {n: (420, 668, 20, 930) for n in ('idle', 'spit', 'charge', 'dizzy')}, 'top': 20, 'bot': 692,
               'parts': [('fw0', 'pa', (165, 68, 372, 325), 0.5), ('fw1', 'pa', (500, 0, 728, 325), 0.5), ('fwg', 'pa', (795, 68, 1072, 325), 0.5), ('bl1', 'pa', (175, 330, 560, 690), 0.8), ('bl2', 'pa', (665, 330, 1060, 690), 0.8)], 'mid': {'fw0': (268, 226), 'fw1': (601, 226), 'fwg': (935, 226)}, 'mobs': ('cubs', [('cub', (0, 110, 590, 612)), ('cub_a', (640, 110, 1205, 612))], 0.48)},
    'bear': {'pose': {n: (415, 668, 15, 830) for n in ('idle', 'spit', 'charge', 'dizzy')}, 'top': 2, 'bot': 692,
             'parts': [('honey', 'pa', (90, 70, 322, 306), 0.5), ('pot0', 'pa', (50, 335, 380, 670), 0.5), ('pot1', 'pa', (445, 335, 772, 670), 0.5), ('pot2', 'pa', (838, 325, 1182, 670), 0.5), ('jar', 'pa', (340, 50, 812, 310), 0.62), ('goo', 'pa', (830, 100, 1204, 280), 0.56)], 'mid': {'honey': (205, 188), 'jar': (688, 180), 'pot0': (214, 520), 'pot1': (609, 520), 'pot2': (1010, 520)}, 'mobs': ('bees', [('bee', (90, 130, 590, 625)), ('bee_a', (670, 80, 1180, 625))], 0.5)},
    'peacock': {'pose': {n: (288, 668, 5, 930) for n in ('idle', 'spit', 'charge', 'dizzy')}, 'top': 8, 'bot': 692,
                'parts': [('pr', 'pa', (10, 75, 400, 275), 0.42), ('pm', 'pa', (415, 70, 812, 280), 0.42), ('pg', 'pa', (815, 75, 1220, 270), 0.42), ('hex', 'pa', (95, 355, 340, 640), 0.4), ('glass', 'pa', (455, 295, 775, 670), 0.8), ('rose', 'pa', (850, 330, 1190, 650), 0.4)], 'mid': {'pr': (225, 175), 'pm': (640, 175), 'pg': (1070, 175), 'glass': (616, 655)}, 'mobs': ('chicks', [('chick', (100, 100, 560, 620)), ('chick_a', (660, 100, 1190, 620))], 0.5)},
    'tiger': {'pose': {n: (420, 672, 5, 850) for n in ('idle', 'spit', 'charge', 'dizzy')}, 'top': 4, 'bot': 692,
              'parts': [('tr', 'pa', (100, 60, 350, 312), 0.5), ('tg', 'pa', (470, 45, 765, 318), 0.5), ('zap', 'pa', (840, 95, 1145, 272), 0.5), ('hand', 'pa', (485, 350, 735, 672), 0.5), ('cloud', 'pa', (840, 365, 1155, 645), 0.55)], 'mid': {'tr': (228, 187), 'tg': (615, 187), 'zap': (1010, 184), 'hand': (628, 460), 'cloud': (996, 480)}, 'mobs': ('drummers', [('drummer', (110, 140, 530, 620)), ('drummer_a', (670, 140, 1135, 620))], 0.55)},
    'dragon': {'pose': {n: (405, 675, 40, 885) for n in ('idle', 'spit', 'charge', 'dizzy')}, 'top': 2, 'bot': 692,
               'parts': [('o0', 'pa', (170, 85, 412, 332), 0.5), ('o1', 'pa', (495, 85, 738, 332), 0.5), ('o2', 'pa', (820, 85, 1062, 332), 0.5), ('o3', 'pa', (170, 365, 412, 615), 0.5), ('rb', 'pa', (495, 365, 738, 615), 0.62), ('off', 'pa', (820, 365, 1062, 615), 0.5)], 'mid': {'o0': (290, 208), 'o1': (615, 208), 'o2': (941, 208), 'o3': (290, 490), 'rb': (615, 490), 'off': (941, 490)}, 'mobs': ('draglings', [('dragling', (90, 140, 520, 620)), ('dragling_a', (635, 140, 1125, 620))], 0.55)},
}[who]
fr, meta = [], {}
for n, (px, py, x0, x1) in CFG['pose'].items():
    p, x, y = crop(rgba(n), S, (x0, CFG['top'], x1, CFG.get('bot', 655))); fr.append((n, p)); meta[n] = {'piv': [round((px - x) * S, 1), round((py - y) * S, 1)]}
    if 'hat' in CFG: hx, hy, ha = CFG['hat'].get(n, CFG['hat'][None]); meta[n]['hat'] = [round((hx - x) * S, 1), round((hy - y) * S, 1), ha]
cache = {n: rgba(n) for n in ('pa', 'pb')}
for n, f, b, s in CFG['parts']:
    p, x, y = crop(cache[f], s, b); fr.append((n, p))
    if n in CFG.get('mid', {}): cx, cy = CFG['mid'][n]; meta[n] = [round((cx - x) * s, 1), round((cy - y) * s, 1)]  # 球心，畫的時候三種煙火球才會一樣大
A = json.load(open(f'{out}/atlas.json')); A[who] = sheet(fr, who, 1440); A[who + '_meta'] = meta
mn, ml, ms = CFG['mobs']; A[mn] = sheet([(n, crop(cache['pb'], ms, b)[0]) for n, b in ml], mn, 2000)
json.dump(A, open(f'{out}/atlas.json', 'w'))
