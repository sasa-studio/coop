#!/usr/bin/env python3
"""把一位夥伴從 sasa-studio 搬進介紹頁（圖＋資料）。加新成員、換圖、補生日都跑這支。

用法（要先 pip install pillow numpy scipy）：
  python3 friends/tests/add_member.py ../sasa-studio mimi         # 一位
  python3 friends/tests/add_member.py ../sasa-studio --all        # members.json 裡的每一位都重做

做的事：
1. 從 assets/characters/<id>/ 做出 friends/art/<id>/ 的四個表情（820px，有高解析原稿就從原稿去背）和排隊用的小圖 mini.webp。
2. members.json 沒有這位就照 character.json 加一筆草稿（介紹、代表色、遊戲要自己補）；
   已經有的只更新 birthday 和 zodiac，手寫的介紹不會被蓋掉。
只讀 sasa-studio，不改那邊的檔案。做完跑 node friends/tests/check.mjs。
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as nd

HERE = Path(__file__).resolve().parent.parent
DATA = HERE / 'members.json'
SIZE = 820            # 介紹頁大圖的邊長（角色庫的成品是 512，放大在手機高解析螢幕上會糊）
FACES = {'normal': 'stand', 'laugh': 'laugh', 'sad': 'sad', 'surprised': 'surprised'}
SPECIAL = {'sasa': {'normal': 'hi2', 'laugh': 'great2', 'sad': 'cry2', 'surprised': 'wow2'}}


def cut(path):
    """洋紅底原稿去背：只清跟洋紅底相連的區域，粉紅腮紅不會被誤挖。"""
    a = np.asarray(Image.open(path).convert('RGB')).astype(float)
    m = np.minimum(a[..., 0], a[..., 2]) - a[..., 1]
    lab, n = nd.label(m > 8, structure=np.ones((3, 3)))
    peak = np.array(nd.maximum(m, lab, range(n + 1)))
    ok = peak > 200
    ok[0] = False
    al = np.where(ok[lab], 1 - np.clip(m / 240, 0, 1), 1.0)
    al[al < .08] = 0
    # 原稿角落的雜點：太小的碎塊拿掉（驚嘆線比這個大很多）
    lab2, n2 = nd.label(al > .3)
    area = np.bincount(lab2.ravel(), minlength=n2 + 1)
    keep = area > 150
    keep[0] = False
    al[~nd.binary_dilation(keep[lab2], iterations=3)] = 0
    magenta = np.array([255, 0, 255.])
    c = (a - (1 - al[..., None]) * magenta) / np.maximum(al[..., None], .08)
    return Image.fromarray(np.dstack([c.clip(0, 255), al * 255]).round().astype('uint8'), 'RGBA')


def solid_box(im):
    return im.getchannel('A').point(lambda v: 255 if v > 100 else 0).getbbox()


def make(folder, name):
    """回傳跟 512 成品同一個構圖的大圖：換表情時腳不會跳位置。原稿跟成品對不上就用成品。"""
    ref = Image.open(folder / 'expressions' / f'{name}.webp').convert('RGBA')
    src = sorted((folder / 'original').glob(f'*_{name}.png')) or sorted((folder / 'original').glob(f'*_{name}_v*.png'))
    if not src:
        return ref, '512 成品'
    big = cut(src[-1])
    rb, bb = solid_box(ref), solid_box(big)
    k = SIZE / ref.width
    w, h = round((rb[2] - rb[0]) * k), round((rb[3] - rb[1]) * k)
    out = Image.new('RGBA', (SIZE, round(ref.height * k)), (255, 255, 255, 0))
    out.paste(big.crop(bb).resize((w, h), Image.LANCZOS), (round(rb[0] * k), round(rb[1] * k)))
    a = np.asarray(out.getchannel('A')) > 128
    b = np.asarray(ref.getchannel('A').resize(out.size, Image.LANCZOS)) > 128
    iou = (a & b).sum() / (a | b).sum()
    if iou < .975:
        return ref, f'512 成品（原稿輪廓只有 {iou:.3f} 相符）'
    return out, f'原稿（{iou:.3f}）'


def add(studio, mid, members):
    folder = studio / 'assets' / 'characters' / mid
    card = json.loads((folder / 'character.json').read_text('utf-8'))
    if card.get('public') is False:
        # 這個 repo 是公開的：還沒登場的夥伴，連資料和圖都不能先放進來
        sys.exit(f"{mid} 還沒登場（character.json 的 public 是 false），登場當天改成 true 再加")
    dest = HERE / 'art' / mid
    dest.mkdir(parents=True, exist_ok=True)
    for face, name in {**FACES, **SPECIAL.get(mid, {})}.items():
        im, how = make(folder, name)
        im.save(dest / f'{face}.webp', quality=88, method=6)
        print(f'{mid} {face}: {im.width}px {how}')
        if face == 'normal':
            t = im.crop(solid_box(im))
            t.thumbnail((400, 300), Image.LANCZOS)
            t.save(dest / 'mini.webp', quality=86, method=6)
    old = next((m for m in members if m['id'] == mid), None)
    if old is None:
        old = {
            'id': mid, 'name': card['name'], 'species': card['species'], 'role': card.get('role', ''),
            'color': '#ffcf4a', 'sand': '#e8a92e',
            'intro': '（待補介紹）', 'traits': card['personality'][:3], 'lines': card['speech']['catchphrases'],
            'scale': card.get('scale', 1), 'birthday': None, 'zodiac': None, 'model': None, 'games': [],
        }
        members.append(old)
        print(f'{mid}: 加了一筆草稿，介紹、代表色、遊戲要自己補')
    for k in ('birthday', 'zodiac'):
        if card.get(k):
            old[k] = card[k]


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    data = json.loads(DATA.read_text('utf-8'))
    ids = [m['id'] for m in data['members']] if sys.argv[2] == '--all' else [sys.argv[2]]
    for i in ids:
        add(Path(sys.argv[1]), i, data['members'])
    DATA.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', 'utf-8')
