#!/usr/bin/env python3
"""把 sasa-studio 的 512px 表情圖搬進 mini/art/ 給結果卡和分享預覽圖用。

用法：python3 mini/tests/import_face.py <sasa-studio 的 expressions/某張.webp> <mini/art/sasa_某張_512.webp>

為什麼不能直接複製：原圖是洋紅底去背來的，手臂和身體之間這種被白邊包住的小縫，去背後變成透明的小洞，
洞的邊緣還留一圈洋紅細線。貼圖縮很小看不出來，放大印在結果卡上就是一塊髒點。
這支會把「被包在圖裡面的透明小洞」補成白色（跟貼圖白邊同色），並把洞邊的洋紅殘色清掉。
只寫新檔，來源圖不動。
"""
import sys
from collections import deque
from PIL import Image


def clean(im, max_hole=6000):
    im = im.convert('RGBA')
    w, h = im.size
    px = im.load()
    clear = [[px[x, y][3] < 128 for x in range(w)] for y in range(h)]
    seen = [[False] * w for _ in range(h)]

    def flood(sx, sy):
        comp, q = [], deque([(sx, sy)])
        seen[sy][sx] = True
        while q:
            x, y = q.popleft()
            comp.append((x, y))
            for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if 0 <= nx < w and 0 <= ny < h and clear[ny][nx] and not seen[ny][nx]:
                    seen[ny][nx] = True
                    q.append((nx, ny))
        return comp

    # 從四邊灌進去的是真正的背景，不動
    for x in range(w):
        for y in (0, h - 1):
            if clear[y][x] and not seen[y][x]:
                flood(x, y)
    for y in range(h):
        for x in (0, w - 1):
            if clear[y][x] and not seen[y][x]:
                flood(x, y)
    holes = 0
    for y in range(h):
        for x in range(w):
            if clear[y][x] and not seen[y][x]:
                comp = flood(x, y)
                if len(comp) > max_hole:
                    continue
                holes += 1
                for cx, cy in comp:
                    px[cx, cy] = (255, 255, 255, 255)
                # 洞邊 4px 內的半透明與洋紅殘色一起清成白色
                xs = [c[0] for c in comp]
                ys = [c[1] for c in comp]
                near = set(comp)
                for yy in range(max(0, min(ys) - 4), min(h, max(ys) + 5)):
                    for xx in range(max(0, min(xs) - 4), min(w, max(xs) + 5)):
                        if (xx, yy) in near:
                            continue
                        if not any((xx + dx, yy + dy) in near for dx in range(-4, 5) for dy in range(-4, 5)):
                            continue
                        r, g, b, a = px[xx, yy]
                        pink = r - g > 10 and b - g > 6 and min(r, b) > 140
                        if a < 250 or pink:
                            px[xx, yy] = (255, 255, 255, 255)
    return im, holes


if __name__ == '__main__':
    src, dst = sys.argv[1], sys.argv[2]
    out, holes = clean(Image.open(src))
    out.save(dst, 'WEBP', quality=95, method=6)
    print(f'{dst}: 補了 {holes} 個小洞')
