// 沙沙生存的場景美術：地面分層（路、草地、水窪）、站在地上的小植物與擺設、光線、標題大圖。
// 只管好看，不碰規則：沒有任何碰撞，擺設的位置只跟座標有關（四個人連線看到的一樣）。
// 這支沒載到時 index.html 會退回原本的畫法。
(() => {
  const TAU = Math.PI * 2, INK = '#3B2D3E';
  const rng = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const seed = (x, y, k) => (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(k, 83492791)) | 0;
  const pick = (r, a) => a[Math.floor(r() * a.length)];

  // ---------- 每個場景的顏色 ----------
  // tint：[混色方式, 顏色]，依序疊在地面圖上；dark：離玩家遠的地方暗下來的顏色；pool：玩家腳邊的亮光
  const LOOK = {
    forest: {
      id: 1, tint: [['soft-light', 'rgba(150,230,150,.55)'], ['screen', 'rgba(46,92,60,.55)']],
      grass: ['#3C6B4C', '#5C9A62', '#74B06C'], path: ['#4A4638', '#8D7A57', '#A8936A'], pathW: 62, blob: 0.8, pond: 0.24, water: ['#2C5C66', '#3F93A0', '#8FE0DC'],
      dark: '12,34,48', deep: 0.5, pool: '255,226,150', shaft: '255,240,180',
      props: [['grass', 7], ['fern', 3], ['flower', 1.6], ['shroom', 1.8], ['bigshroom', 0.5], ['rock', 1], ['stump', 0.35]],
    },
    trail: {
      id: 2, tint: [['soft-light', 'rgba(120,170,190,.5)'], ['screen', 'rgba(60,82,88,.35)']],
      grass: ['#48685C', '#6B9279', '#86AB8C'], path: ['#4B3A34', '#9A7655', '#B8926B'], pathW: 74, planks: true, blob: 0.7, pond: 0.3, water: ['#46687A', '#6FA0B4', '#CFEAF2'],
      dark: '30,48,66', deep: 0.36, pool: '255,232,180', shaft: null,
      props: [['grass', 6], ['lily', 3], ['fern', 2.5], ['rock', 2], ['lantern', 0.5]],
    },
    roof: {
      id: 3, tint: [['soft-light', 'rgba(110,120,210,.45)'], ['screen', 'rgba(52,48,84,.35)']],
      square: true, blob: 0, pond: 0.55, water: ['#3E4668', '#5F78A8', '#C8DCF6'],
      dark: '22,18,58', deep: 0.5, pool: '255,214,150', shaft: null,
      props: [['lamp', 0.7], ['screenbox', 0.35], ['vent', 0.55], ['antenna', 0.3], ['sandbag', 0.4], ['weed', 1.2]],
    },
    coast: {
      id: 4, tint: [['soft-light', 'rgba(90,200,220,.5)'], ['screen', 'rgba(26,70,84,.45)']],
      grass: ['#4C8C98', '#6FB4B8', '#93CFCB'], path: ['#7B6A55', '#D2B887', '#E6D0A2'], pathW: 150, foam: true, blob: 0, pond: 0.6, water: ['#1F6F84', '#3FB6C4', '#B9F3EC'],
      dark: '10,40,66', deep: 0.46, pool: '255,236,190', shaft: null,
      props: [['reed', 3], ['shell', 2], ['starfish', 0.8], ['driftwood', 0.5], ['rock', 1.2], ['buoy', 0.22]],
    },
  };

  // ---------- 路：一條條彎的線，任何一格都算得出來，所以區塊之間接得起來 ----------
  const HS = 860, VS = 1240;
  const hy = (x, k, id) => k * HS + 210 + 96 * Math.sin(x / 290 + k * 2.3 + id) + 46 * Math.sin(x / 121 + k * 5.1);
  const vx = (y, k, id) => k * VS + 560 + 104 * Math.sin(y / 330 + k * 1.7 + id) + 40 * Math.sin(y / 139 + k * 3.9);
  function lanes(x0, y0, x1, y1, id, pad) {
    const out = [];
    for (let k = Math.floor((y0 - 400) / HS); k <= Math.ceil((y1 + 200) / HS); k++) { const p = []; for (let x = Math.floor((x0 - pad) / 20) * 20; x <= x1 + pad; x += 20) p.push([x, hy(x, k, id)]); out.push({ p, h: true, k }); }
    for (let k = Math.floor((x0 - 800) / VS); k <= Math.ceil((x1 + 200) / VS); k++) { const p = []; for (let y = Math.floor((y0 - pad) / 20) * 20; y <= y1 + pad; y += 20) p.push([vx(y, k, id), y]); out.push({ p, h: false, k }); }
    return out;
  }
  function pathDist(x, y, id) {
    let d = 1e9;
    const a = Math.round((y - 210) / HS), b = Math.round((x - 560) / VS);
    for (let k = a - 1; k <= a + 1; k++) d = Math.min(d, Math.abs(y - hy(x, k, id)));
    for (let k = b - 1; k <= b + 1; k++) d = Math.min(d, Math.abs(x - vx(y, k, id)));
    return d;
  }
  const trace = (c, p) => { c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); };

  function paintPaths(c, L, x0, y0, x1, y1) {
    const ls = lanes(x0, y0, x1, y1, L.id, 120), [edge, mid, hi] = L.path, W = L.pathW;
    c.lineCap = 'round'; c.lineJoin = 'round';
    const pass = (col, w, dx = 0, dy = 0) => { c.save(); c.translate(dx, dy); c.strokeStyle = col; c.lineWidth = w; for (const l of ls) { trace(c, l.p); c.stroke(); } c.restore(); };
    if (L.planks) { // 木棧道：一片一片的木板，兩側有邊條
      pass('rgba(20,24,34,.35)', W + 10, 0, 9); pass(edge, W + 6); pass(mid, W);
      for (const l of ls) for (let i = 1; i < l.p.length; i++) {
        const [ax, ay] = l.p[i - 1], [bx, by] = l.p[i], n = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / n, ny = (bx - ax) / n, r = rng(seed(Math.round(l.h ? ax : ay), l.k, l.h ? 7 : 8)), h = W / 2 - 2;
        if (pathDist(ax, ay, L.id) > 1 && l.h === undefined) continue;
        c.strokeStyle = `rgba(255,226,180,${0.05 + r() * 0.2})`; c.lineWidth = 15; c.lineCap = 'butt'; const mx = (ax + bx) / 2, my = (ay + by) / 2;
        c.beginPath(); c.moveTo(mx - nx * h, my - ny * h); c.lineTo(mx + nx * h, my + ny * h); c.stroke();
        c.strokeStyle = 'rgba(70,46,40,.75)'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(ax - nx * h, ay - ny * h); c.lineTo(ax + nx * h, ay + ny * h); c.stroke();
        c.fillStyle = 'rgba(60,40,36,.8)'; for (const s of [-1, 1]) { c.beginPath(); c.arc(mx + nx * (h - 7) * s, my + ny * (h - 7) * s, 1.7, 0, TAU); c.fill(); }
      }
      return;
    }
    if (L.foam) { // 沙灘：濕沙邊、浪花線、乾沙
      pass('rgba(16,60,74,.4)', W + 26, 0, 5); pass('rgba(236,252,250,.75)', W + 17); pass('#8FA79A', W + 9); pass(edge, W + 2); pass('#B39C74', W - 3); pass(mid, W - 22); pass(hi, W - 74);
    } else { pass('rgba(18,30,30,.28)', W + 12, 0, 4); pass(edge, W + 4); pass(mid, W - 3); pass(hi, W - 26); }
    // 路面的小石子與腳印
    for (const l of ls) for (let i = 0; i < l.p.length; i++) {
      const [x, y] = l.p[i], r = rng(seed(Math.round(l.h ? x : y), l.k, l.h ? 3 : 4)), n = L.foam ? 3 : 2;
      for (let j = 0; j < n; j++) { const o = (r() - 0.5) * (W - 14), a = r(), s = 1.4 + r() * 3.2; c.fillStyle = a < 0.5 ? 'rgba(70,56,44,.35)' : 'rgba(255,244,214,.4)'; c.beginPath(); c.ellipse(l.h ? x + r() * 18 : x + o, l.h ? y + o : y + r() * 18, s, s * 0.62, 0, 0, TAU); c.fill(); }
      if (!L.foam && r() < 0.16) { c.fillStyle = 'rgba(66,52,42,.32)'; for (const s of [-1, 1]) { c.beginPath(); c.ellipse((l.h ? x + s * 6 : x + s * 7), y + (l.h ? s * 7 : s * 6), 4.6, 3.2, l.h ? 0 : 1.5, 0, TAU); c.fill(); } }
    }
  }
  // 一團一團的草地或水窪：幾個圓疊成一塊，先畫邊再填色
  function blobAt(gx, gy, k, cell, rMin, rMax, flat) {
    const r = rng(seed(gx, gy, k)), x = (gx + 0.2 + r() * 0.6) * cell, y = (gy + 0.2 + r() * 0.6) * cell, n = 4 + Math.floor(r() * 3), out = [];
    for (let i = 0; i < n; i++) { const a = i / n * TAU + r(), d = i ? rMax * (0.35 + r() * 0.55) : 0; out.push([x + Math.cos(a) * d * 1.25, y + Math.sin(a) * d * flat, (rMin + r() * (rMax - rMin))]); }
    return { x, y, c: out, roll: r() };
  }
  function blobs(x0, y0, x1, y1, k, cell, chance, rMin, rMax, flat) {
    const out = [], m = rMax * 3;
    for (let gx = Math.floor((x0 - m) / cell); gx <= Math.floor((x1 + m) / cell); gx++) for (let gy = Math.floor((y0 - m) / cell); gy <= Math.floor((y1 + m) / cell); gy++) { const b = blobAt(gx, gy, k, cell, rMin, rMax, flat); if (b.roll < chance) out.push(b); }
    return out;
  }
  const ring = (c, b, col, g, dx, dy, flat) => { c.fillStyle = col; c.beginPath(); for (const [x, y, r] of b.c) { const q = Math.max(1, r + g); c.moveTo(x + dx + q, y + dy); c.ellipse(x + dx, y + dy, q, q * flat, 0, 0, TAU); } c.fill(); };

  const ponds = (L, x0, y0, x1, y1) => blobs(x0, y0, x1, y1, L.id * 10 + 2, 540, L.pond, 20, 44, 0.6).filter((b) => L.square || pathDist(b.x, b.y, L.id) > L.pathW / 2 + 78);

  // ---------- 畫一塊地面，回傳這塊的光點與擺設 ----------
  function paintChunk(c, stage, cx, cy, S, tile) {
    const L = LOOK[stage]; if (!L) return null;
    const X = cx * S, Y = cy * S, r = rng(seed(cx, cy, L.id)), glows = [], props = [];
    if (!tile()) return null;
    for (const [op, col] of L.tint) { c.globalCompositeOperation = op; c.fillStyle = col; c.fillRect(0, 0, S, S); }
    c.globalCompositeOperation = 'source-over';
    c.save(); c.translate(-X, -Y);
    if (L.blob) for (const b of blobs(X, Y, X + S, Y + S, L.id * 10 + 1, 330, L.blob, 46, 88, 0.72)) {
      c.globalAlpha = 0.5; ring(c, b, L.grass[0], 7, 0, 5, 0.72); c.globalAlpha = 0.62; ring(c, b, L.grass[1], 0, 0, 0, 0.72); c.globalAlpha = 0.5; ring(c, b, L.grass[2], -20, -5, -7, 0.72); c.globalAlpha = 1;
    }
    if (L.square) paintDeck(c, L, X, Y, S);
    else paintPaths(c, L, X, Y, X + S, Y + S);
    const wet = ponds(L, X, Y, X + S, Y + S);
    for (const b of wet) {
      const [rim, mid, hi] = L.water;
      if (!L.square) ring(c, b, 'rgba(20,34,40,.35)', 8, 0, 3, 0.6);
      ring(c, b, rim, 4, 0, 0, 0.6); ring(c, b, mid, 0, 0, 2, 0.6);
      c.globalAlpha = 0.35; ring(c, b, hi, -15, 4, 7, 0.6); c.globalAlpha = 1;
      c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 3; c.lineCap = 'round'; const [px, py, pr] = b.c[0]; c.beginPath(); c.ellipse(px, py, pr * 0.7, pr * 0.36, 0, 3.5, 4.5); c.stroke(); c.beginPath(); c.ellipse(px, py, pr * 0.7, pr * 0.36, 0, 4.75, 4.95); c.stroke();
    }
    c.restore();
    // 擺設
    let sum = 0; for (const p of L.props) sum += p[1];
    const n = L.square ? 4 : 8;
    for (let i = 0; i < n; i++) {
      let q = r() * (L.square ? Math.max(sum, 5) : sum), k = null; for (const [name, w] of L.props) { q -= w; if (q < 0) { k = name; break; } }
      const x = X + r() * S, y = Y + r() * S, s1 = 0.85 + r() * 0.4, ph = r() * 6, v = Math.floor(r() * 3), fl = r() < 0.5 ? -1 : 1; if (!k) continue;
      const d = L.square ? 999 : pathDist(x, y, L.id), half = L.pathW ? L.pathW / 2 : 0, onSand = k === 'shell' || k === 'starfish' || k === 'driftwood';
      if (L.foam ? (onSand ? d > half - 24 : d < half + 16) : d < half + 12) continue;
      if (wet.some((b) => b.c.some(([bx, by, br]) => Math.hypot(x - bx, (y - by) / 0.6) < br + 12))) continue;
      const S0 = SPR[k]; if (!S0) continue; const s = k === 'bigshroom' ? s1 * 0.8 : s1;
      const big = k === 'bigshroom' || k === 'lantern' || k === 'lamp' || k === 'antenna' || k === 'screenbox' || k === 'vent' || k === 'stump' || k === 'buoy' || k === 'sandbag';
      if (Math.hypot(x, y) < 170 && big) continue; // 出生點附近留空
      if (big && props.some((o) => o.big)) continue;
      const clump = k === 'grass' ? 3 : k === 'flower' || k === 'lily' || k === 'shroom' ? 2 : 1;
      for (let j = 0; j < clump; j++) props.push({ k, v: (v + j) % 3, x: x + (j ? (r() - 0.5) * 46 : 0), y: y + (j ? (r() - 0.5) * 26 : 0), s: s * (j ? 0.82 : 1), ph: ph + j, fl: j % 2 ? -fl : fl, big, soft: S0.soft });
      if (S0.glow) glows.push({ x, y: y - S0.gy * s, col: S0.glow[v % S0.glow.length], r: S0.gr * s, ph, a: S0.ga || 0.3 });
    }
    props.sort((a, b) => a.y - b.y);
    return { glows, props };
  }

  // 屋頂：漆線、起降圈、排水溝（都照 512 的大格子對齊）
  function paintDeck(c, L, X, Y, S) {
    const B = 768;
    for (let gx = Math.floor((X - 200) / B); gx <= Math.floor((X + S + 200) / B); gx++) for (let gy = Math.floor((Y - 200) / B); gy <= Math.floor((Y + S + 200) / B); gy++) {
      const x = gx * B, y = gy * B, r = rng(seed(gx, gy, 77)), kind = r();
      // 警戒斜紋帶
      c.save(); c.beginPath(); c.rect(x, y + 118, B, 20); c.clip(); c.fillStyle = '#D9B04E'; c.fillRect(x, y + 118, B, 20); c.fillStyle = '#443C52'; for (let i = -30; i < B; i += 36) { c.beginPath(); c.moveTo(x + i, y + 138); c.lineTo(x + i + 18, y + 138); c.lineTo(x + i + 38, y + 118); c.lineTo(x + i + 20, y + 118); c.fill(); } c.restore();
      c.strokeStyle = 'rgba(38,32,52,.7)'; c.lineWidth = 3; c.beginPath(); c.moveTo(x, y + 118); c.lineTo(x + B, y + 118); c.moveTo(x, y + 138); c.lineTo(x + B, y + 138); c.stroke();
      c.strokeStyle = 'rgba(236,226,206,.42)'; c.lineWidth = 7; c.setLineDash([46, 30]); c.beginPath(); c.moveTo(x + 640, y); c.lineTo(x + 640, y + B); c.stroke(); c.setLineDash([]);
      if (kind < 0.55 || (gx === 0 && gy === 0)) { // 觀測圈：風向玫瑰
        const mx = x + 320, my = y + 460; c.globalAlpha = 0.62; c.strokeStyle = '#ECE2CE'; c.lineWidth = 10; c.beginPath(); c.arc(mx, my, 132, 0, TAU); c.stroke(); c.lineWidth = 3; c.beginPath(); c.arc(mx, my, 112, 0, TAU); c.stroke();
        for (let i = 0; i < 8; i++) { const a = i * TAU / 8, R = i % 2 ? 62 : 98; c.fillStyle = i % 2 ? '#8FA9D6' : '#ECE2CE'; c.beginPath(); c.moveTo(mx + Math.sin(a) * R, my - Math.cos(a) * R); c.lineTo(mx + Math.sin(a + 0.4) * 24, my - Math.cos(a + 0.4) * 24); c.lineTo(mx, my); c.fill(); c.fillStyle = i % 2 ? '#6F88B8' : '#BDB3A4'; c.beginPath(); c.moveTo(mx + Math.sin(a) * R, my - Math.cos(a) * R); c.lineTo(mx + Math.sin(a - 0.4) * 24, my - Math.cos(a - 0.4) * 24); c.lineTo(mx, my); c.fill(); }
        c.fillStyle = '#E8705F'; c.beginPath(); c.arc(mx, my, 12, 0, TAU); c.fill(); c.globalAlpha = 1;
      }
    }
  }

  // ---------- 小植物與擺設（畫一次存起來） ----------
  const ST = (c, fill, lw = 2.2, ink = INK) => { if (fill) { c.fillStyle = fill; c.fill(); } if (lw) { c.lineWidth = lw; c.strokeStyle = ink; c.lineJoin = 'round'; c.stroke(); } };
  const E = (c, x, y, rx, ry, fill, lw, rot = 0, ink) => { c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, TAU); ST(c, fill, lw, ink); };
  const RR = (c, x, y, w, h, r, fill, lw, ink) => { c.beginPath(); c.roundRect(x, y, w, h, r); ST(c, fill, lw, ink); };
  function blades(c, n, h, spread, cols, ink, w = 5) { // 一叢葉子：每片從底部彎出去
    const L = []; for (let i = 0; i < n; i++) { const u = n === 1 ? 0 : i / (n - 1) * 2 - 1; L.push([u, h * (1 - Math.abs(u) * 0.38) * (i % 2 ? 0.84 : 1)]); }
    const one = ([u, H]) => { const tx = u * spread, bx = u * spread * 0.28; c.beginPath(); c.moveTo(bx - w / 2, 0); c.quadraticCurveTo(bx + tx * 0.1 - w * 0.4, -H * 0.6, tx, -H); c.quadraticCurveTo(bx + tx * 0.3 + w * 0.6, -H * 0.5, bx + w / 2, 0); c.closePath(); };
    for (const l of L) { one(l); c.lineWidth = 4; c.strokeStyle = ink; c.lineJoin = 'round'; c.stroke(); }
    L.sort((a, b) => Math.abs(b[0]) - Math.abs(a[0])).forEach((l, i) => { one(l); c.fillStyle = cols[i % cols.length]; c.fill(); });
  }
  function shroom(c, x, y, R, col, spot, lw = 2.2) {
    c.beginPath(); c.moveTo(x - R * 0.34, y - R * 0.7); c.quadraticCurveTo(x - R * 0.24, y - R * 0.2, x - R * 0.42, y); c.quadraticCurveTo(x, y + R * 0.16, x + R * 0.42, y); c.quadraticCurveTo(x + R * 0.24, y - R * 0.2, x + R * 0.34, y - R * 0.7); ST(c, '#F6EBDD', lw);
    c.fillStyle = 'rgba(120,90,110,.25)'; c.beginPath(); c.ellipse(x, y - R * 0.68, R * 0.36, R * 0.18, 0, 0, TAU); c.fill();
    c.beginPath(); c.moveTo(x - R, y - R * 0.72); c.bezierCurveTo(x - R * 1.02, y - R * 1.9, x + R * 1.02, y - R * 1.9, x + R, y - R * 0.72); c.quadraticCurveTo(x, y - R * 0.38, x - R, y - R * 0.72); c.closePath(); ST(c, col, lw);
    c.save(); c.clip(); c.fillStyle = 'rgba(60,40,80,.18)'; c.beginPath(); c.ellipse(x + R * 0.25, y - R * 0.5, R * 1.1, R * 0.42, 0, 0, TAU); c.fill(); c.fillStyle = spot; for (const [a, b, q] of [[-0.45, -1.08, 0.2], [0.18, -1.32, 0.17], [0.55, -0.9, 0.15]]) { c.beginPath(); c.ellipse(x + a * R, y + b * R, q * R, q * R * 0.8, 0, 0, TAU); c.fill(); }
    c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = Math.max(1.5, R * 0.1); c.lineCap = 'round'; c.beginPath(); c.arc(x, y - R * 0.86, R * 0.78, 3.5, 4.1); c.stroke(); c.restore();
  }
  const GR = [['#4E8F5C', '#6DB26D', '#93CC7C'], ['#478560', '#62A873', '#86C488'], ['#5C9356', '#7DB565', '#A9D07C']];
  // w、h 是畫布大小（遊戲單位），gy 是光點離地多高、gr 光圈大小；soft 的會被踩過的人撥動
  const SPR = {
    grass: { w: 44, h: 34, soft: 1, d: (c, v) => blades(c, 7, 22 + v * 3, 15, GR[v], '#2B5140', 5) },
    fern: { w: 60, h: 42, soft: 1, d: (c, v) => { for (const [a, l] of [[-1.05, 25], [1.05, 25], [-0.5, 31], [0.5, 31], [0, 33]]) { c.save(); c.rotate(a); c.strokeStyle = '#23473C'; c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -l); c.stroke(); for (const p of [0, 1]) for (let s = 6; s < l; s += 5) for (const k of [-1, 1]) { const q = (1 - s / l) * 8 + 3; E(c, k * q * 0.6, -s, q * 0.72, 2.7, p ? GR[(v + 1) % 3][Math.abs(a) > 0.8 ? 0 : 1] : '#23473C', p ? 0 : 3, k * -0.5, '#23473C'); } c.restore(); } } },
    flower: { w: 44, h: 36, soft: 1, d: (c, v) => { blades(c, 5, 15, 13, GR[v], '#2B5140', 5); const col = ['#D9A5BC', '#D9BE74', '#ADA3D6'][v]; for (const [x, y, s] of [[-8, -19, 1], [7, -23, 1.1], [1, -13, 0.8]]) { c.strokeStyle = '#3F7A55'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(x * 0.4, -2); c.lineTo(x, y); c.stroke(); for (const p of [1, 0]) for (let i = 0; i < 5; i++) { const a = i * TAU / 5 - 1.57; E(c, x + Math.cos(a) * 3.8 * s, y + Math.sin(a) * 3.8 * s, 3 * s, 3 * s, p ? null : col, p ? 3.4 : 0); } E(c, x, y, 2.3 * s, 2.3 * s, '#F5A94F', 0); } } },
    lily: { w: 44, h: 46, soft: 1, d: (c, v) => { blades(c, 6, 20, 17, ['#4F8268', '#6B9E7C', '#8AB890'], '#294A42', 5); for (const [x, y] of v ? [[-7, -30], [9, -25]] : [[2, -33]]) { c.strokeStyle = '#4F8268'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, -4); c.quadraticCurveTo(x * 0.2, y * 0.6, x, y); c.stroke(); for (let i = -1; i <= 1; i++) { c.save(); c.translate(x, y + 3); c.rotate(i * 0.75 + Math.sign(x || 1) * 0.25); c.beginPath(); c.moveTo(-1.5, 3); c.quadraticCurveTo(-6, -7, 0, -13); c.quadraticCurveTo(6, -7, 1.5, 3); ST(c, i ? '#F1ECEE' : '#FFFFFF', 2); c.restore(); } E(c, x, y - 2, 1.8, 2.6, '#F2C14E', 0); } } },
    shroom: { w: 48, h: 38, glow: ['#8EE3D4', '#F4B6D2', '#F7E08A'], gy: 14, gr: 46, ga: 0.34, d: (c, v) => { const col = ['#5FB5AE', '#CF86A9', '#D0AC55'][v]; shroom(c, 9, 0, 8, col, '#fff', 2); shroom(c, -7, 2, 11.5, col, '#fff', 2.2); } },
    bigshroom: { w: 96, h: 92, big: 1, glow: ['#8EE3D4', '#F4B6D2', '#F7E08A'], gy: 44, gr: 100, ga: 0.26, d: (c, v) => { const col = ['#58C4BA', '#E88DB6', '#EDBB4C'][v]; shroom(c, 22, 1, 13, col, '#fff', 2.4); shroom(c, -6, 0, 32, col, '#FFFBEF', 3); shroom(c, -33, 4, 9, col, '#fff', 2.2); c.save(); c.translate(24, 4); blades(c, 5, 13, 11, GR[0], '#2B5140', 5); c.restore(); } },
    rock: { w: 54, h: 36, d: (c, v) => { const R = 15 + v * 3; c.beginPath(); c.moveTo(-R * 1.2, 0); c.quadraticCurveTo(-R * 1.25, -R * 0.9, -R * 0.4, -R * 1.15); c.quadraticCurveTo(R * 0.6, -R * 1.35, R, -R * 0.6); c.quadraticCurveTo(R * 1.35, 0, R * 0.9, 2); c.quadraticCurveTo(0, 5, -R * 1.2, 0); ST(c, '#8C97A0', 2.4); c.save(); c.clip(); E(c, R * 0.3, R * 0.1, R * 1.2, R * 0.55, 'rgba(50,48,76,.28)', 0); E(c, -R * 0.3, -R * 1.05, R * 0.75, R * 0.32, '#7FB277', 0, -0.15); E(c, R * 0.25, -R * 1.12, R * 0.4, R * 0.24, '#7FB277', 0); c.restore(); } },
    stump: { w: 66, h: 50, big: 1, d: (c) => { c.beginPath(); c.moveTo(-20, -24); c.quadraticCurveTo(-19, -8, -28, 1); c.quadraticCurveTo(0, 9, 28, 1); c.quadraticCurveTo(19, -8, 20, -24); ST(c, '#8B6547', 2.6); c.strokeStyle = 'rgba(70,44,36,.5)'; c.lineWidth = 2; for (const x of [-11, 1, 12]) { c.beginPath(); c.moveTo(x, -16); c.quadraticCurveTo(x - 1, -8, x * 1.2, 0); c.stroke(); } E(c, 0, -25, 21, 9, '#D9B27C', 2.6); E(c, 0, -25, 13, 5.4, null, 1.8, 0, '#A87F52'); E(c, 0, -25, 6, 2.4, null, 1.8, 0, '#A87F52'); shroom(c, 21, -2, 6.5, '#F2C95E', '#fff', 2); E(c, -15, -3, 8, 4, '#7FB277', 0); } },
    lantern: { w: 50, h: 84, big: 1, glow: ['#FFD28A'], gy: 50, gr: 150, ga: 0.5, d: (c) => { RR(c, -4, -62, 8, 63, 3, '#7A5A44', 2.6); RR(c, -4, -64, 24, 7, 3, '#8E6B50', 2.6); c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.moveTo(14, -57); c.lineTo(14, -51); c.stroke(); RR(c, 5, -51, 18, 21, 6, '#FFE3A1', 2.6); RR(c, 8.5, -48, 11, 15, 4, '#FFF7DA', 0); RR(c, 7, -54, 14, 5, 2, '#5D4660', 2); E(c, 0, 0, 10, 4, '#7FB277', 0); } },
    lamp: { w: 54, h: 80, big: 1, glow: ['#FFD28A', '#FFD28A', '#FFB07A'], gy: 54, gr: 175, ga: 0.55, d: (c) => { E(c, 0, -2, 13, 6, '#5A5474', 2.6); RR(c, -3.5, -52, 7, 50, 3, '#6E6888', 2.6); RR(c, -12, -72, 24, 22, 8, '#FFE3A1', 2.8); RR(c, -7, -68, 14, 14, 5, '#FFFAE2', 0); RR(c, -14, -76, 28, 7, 3.5, '#4E486A', 2.6); } },
    screenbox: { w: 70, h: 86, big: 1, d: (c) => { for (const x of [-19, 19]) RR(c, x - 3, -30, 6, 31, 2, '#C9C2B8', 2.4); RR(c, -25, -64, 50, 38, 5, '#F6F2E8', 2.8); c.strokeStyle = '#B5AFA6'; c.lineWidth = 2.6; for (let y = -57; y <= -33; y += 6) { c.beginPath(); c.moveTo(-19, y); c.lineTo(-2.5, y); c.moveTo(2.5, y); c.lineTo(19, y); c.stroke(); } c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -63); c.lineTo(0, -27); c.stroke(); c.beginPath(); c.moveTo(-31, -62); c.lineTo(0, -78); c.lineTo(31, -62); c.closePath(); ST(c, '#E8705F', 2.8); } },
    vent: { w: 66, h: 52, big: 1, d: (c) => { RR(c, -23, -26, 46, 28, 6, '#7D86A8', 2.8); c.strokeStyle = 'rgba(40,36,66,.55)'; c.lineWidth = 3; for (let x = -15; x <= 15; x += 7.5) { c.beginPath(); c.moveTo(x, -10); c.lineTo(x, -3); c.stroke(); } E(c, 0, -27, 24, 11, '#A9B3D0', 2.8); E(c, 0, -27, 17, 7.4, '#4A4A6C', 2); for (let i = 0; i < 4; i++) E(c, Math.cos(i * 1.57 + 0.5) * 7.5, -27 + Math.sin(i * 1.57 + 0.5) * 3.3, 6.4, 2.7, '#C9D2E8', 0, 0.5 + i * 1.57); E(c, 0, -27, 3, 1.7, INK, 0); } },
    antenna: { w: 60, h: 98, big: 1, glow: ['#FF8A7A'], gy: 90, gr: 60, ga: 0.6, d: (c) => { c.strokeStyle = INK; c.lineCap = 'round'; const ln = (p, w, col) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); }; for (const [w, col] of [[7, INK], [3.4, '#B9C2DA']]) { ln([[-17, 0], [0, -84]], w, col); ln([[17, 0], [0, -84]], w, col); ln([[-13, -20], [13, -20]], w, col); ln([[-9, -42], [9, -42]], w, col); ln([[-13, -20], [9, -42]], w, col); } E(c, 0, -87, 5, 5, '#FF7A68', 2.4); } },
    sandbag: { w: 70, h: 44, big: 1, d: (c) => { for (const [x, y] of [[-16, 0], [15, 0], [0, -13]]) { RR(c, x - 16, y - 15, 32, 16, 8, '#CDB48A', 2.6); c.strokeStyle = 'rgba(110,84,56,.6)'; c.lineWidth = 2; c.beginPath(); c.moveTo(x - 8, y - 9); c.lineTo(x + 6, y - 9); c.stroke(); } } },
    weed: { w: 36, h: 26, soft: 1, d: (c, v) => blades(c, 5, 14 + v * 2, 11, ['#6E9A84', '#8DB696', '#A9CBA0'], '#3B4660', 4) },
    reed: { w: 56, h: 52, soft: 1, d: (c, v) => { blades(c, 8, 36 + v * 3, 23, [['#5E9C86', '#86BE92', '#B4D69A'], ['#6B9F7A', '#93BF84', '#C6D88E'], ['#4F938C', '#74B49C', '#A2D0A6']][v], '#24505A', 6); } },
    shell: { w: 30, h: 24, d: (c, v) => { const col = ['#F7CDBE', '#FFF1D8', '#D8CBF0'][v]; c.beginPath(); c.moveTo(-3, 0); c.quadraticCurveTo(-14, -8, -8, -15); c.quadraticCurveTo(0, -21, 8, -15); c.quadraticCurveTo(14, -8, 3, 0); c.closePath(); ST(c, col, 2.2); c.strokeStyle = 'rgba(120,80,90,.5)'; c.lineWidth = 1.6; for (const x of [-6, 0, 6]) { c.beginPath(); c.moveTo(x * 0.25, -2); c.lineTo(x, -14); c.stroke(); } } },
    starfish: { w: 34, h: 30, d: (c, v) => { c.translate(0, -10); c.scale(1, 0.8); c.rotate(v); c.beginPath(); for (let i = 0; i < 10; i++) { const a = i * TAU / 10, R = i % 2 ? 5.5 : 13; c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * R, Math.sin(a) * R); } c.closePath(); c.lineWidth = 6; c.lineJoin = 'round'; c.strokeStyle = INK; c.stroke(); c.lineWidth = 2.4; c.strokeStyle = '#F08A6E'; c.stroke(); c.fillStyle = '#F08A6E'; c.fill(); for (let i = 0; i < 5; i++) E(c, Math.cos(i * TAU / 5) * 6, Math.sin(i * TAU / 5) * 6, 1.4, 1.4, '#FFD9C4', 0); } },
    driftwood: { w: 86, h: 40, d: (c) => { c.beginPath(); c.moveTo(-36, -3); c.quadraticCurveTo(-30, -14, -8, -12); c.lineTo(6, -26); c.lineTo(12, -23); c.lineTo(6, -11); c.quadraticCurveTo(24, -12, 37, -7); c.quadraticCurveTo(39, 1, 28, 2); c.quadraticCurveTo(0, 5, -32, 3); c.closePath(); ST(c, '#B79C7E', 2.4); c.strokeStyle = 'rgba(90,66,56,.45)'; c.lineWidth = 2; c.beginPath(); c.moveTo(-26, -4); c.quadraticCurveTo(0, -7, 26, -3); c.stroke(); } },
    buoy: { w: 50, h: 62, big: 1, d: (c) => { c.rotate(0.14); E(c, 0, -14, 17, 16, '#F2764F', 2.8); c.save(); c.beginPath(); c.ellipse(0, -14, 17, 16, 0, 0, TAU); c.clip(); c.fillStyle = '#FFF6E8'; c.fillRect(-20, -19, 40, 9); c.restore(); E(c, 0, -14, 17, 16, null, 2.8); RR(c, -3, -46, 6, 18, 3, '#6E6888', 2.4); c.beginPath(); c.moveTo(3, -46); c.lineTo(20, -40); c.lineTo(3, -33); c.closePath(); ST(c, '#FFD45E', 2.4); } },
  };
  const cache = new Map();
  function sprite(k, v, res) {
    const key = k + v + '@' + res; let s = cache.get(key); if (s) return s;
    const d = SPR[k], cv = document.createElement('canvas'), pad = 5; cv.width = Math.ceil((d.w + pad * 2) * res); cv.height = Math.ceil((d.h + pad * 2 + 6) * res);
    const c = cv.getContext('2d'); c.scale(res, res); c.translate(d.w / 2 + pad, d.h + pad); d.d(c, v);
    s = { cv, w: d.w + pad * 2, h: d.h + pad * 2 + 6, ax: d.w / 2 + pad, ay: d.h + pad }; cache.set(key, s); return s;
  }
  // walkers：會撥動草的人（座標陣列）
  function drawProps(c, chunks, t, walkers, res, view) {
    c.save();
    for (const ch of chunks) for (const p of ch.props || []) {
      if (p.x < view[0] - 50 || p.x > view[2] + 50 || p.y < view[1] - 6 || p.y > view[3] + 95) continue;
      const s = sprite(p.k, p.v, res), D = SPR[p.k];
      c.fillStyle = 'rgba(16,24,40,.26)'; c.beginPath(); c.ellipse(p.x + 3, p.y + 1, D.w * 0.34 * p.s, D.w * 0.12 * p.s, 0, 0, TAU); c.fill();
      let sk = 0;
      if (p.soft) { sk = Math.sin(t * 1.5 + p.ph + p.x * 0.01) * 0.09; for (const w of walkers) { const dx = p.x - w.x, dy = p.y - w.y - 14, d = Math.hypot(dx, dy * 1.5); if (d < 42) sk += (dx < 0 ? 1 : -1) * -0.62 * Math.pow(1 - d / 42, 0.7); } }
      c.save(); c.translate(p.x, p.y); c.transform(p.fl * p.s, 0, -sk * p.s, p.s, 0, 0); c.drawImage(s.cv, -s.ax, -s.ay, s.w, s.h); c.restore();
    }
    c.restore();
  }

  // ---------- 光線 ----------
  let puff = null; // 雲影：一團柔邊
  function cloudShadow() { if (puff) return puff; puff = document.createElement('canvas'); puff.width = puff.height = 128; const c = puff.getContext('2d'); for (const [x, y, r] of [[46, 66, 40], [78, 58, 44], [64, 78, 40]]) { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(255,255,255,.75)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); } c.globalCompositeOperation = 'source-in'; c.fillStyle = '#0E1C36'; c.fillRect(0, 0, 128, 128); return puff; }
  // 畫在角色底下：雲影慢慢飄、離玩家遠的地面暗下來 → 角色和怪物自己跳出來
  function groundLight(c, stage, camx, camy, hw, hh, px, py, t) {
    const L = LOOK[stage]; if (!L) return;
    const P = 1100, s = cloudShadow(); c.globalAlpha = 0.34;
    for (let gx = Math.floor((camx - hw - 800 - t * 16) / P); gx * P + t * 16 < camx + hw + 100; gx++) for (let gy = Math.floor((camy - hh - 700 - t * 7) / P); gy * P + t * 7 < camy + hh + 100; gy++) { const r = rng(seed(gx, gy, 91)); c.drawImage(s, gx * P + r() * 350 + t * 16, gy * P + r() * 350 + t * 7, 620 + r() * 260, 420 + r() * 180); }
    c.globalAlpha = 1;
    const R = Math.max(hw, hh) * 1.05, g = c.createRadialGradient(px, py, 70, px, py, R);
    g.addColorStop(0, `rgba(${L.dark},0)`); g.addColorStop(0.45, `rgba(${L.dark},${L.deep * 0.4})`); g.addColorStop(1, `rgba(${L.dark},${L.deep})`);
    c.fillStyle = g; c.fillRect(camx - hw - 4, camy - hh - 4, hw * 2 + 8, hh * 2 + 8);
    c.save(); c.globalCompositeOperation = 'soft-light'; const w = c.createRadialGradient(px, py + 14, 6, px, py + 14, 250); w.addColorStop(0, `rgba(${L.pool},.7)`); w.addColorStop(1, `rgba(${L.pool},0)`); c.fillStyle = w; c.fillRect(px - 250, py - 236, 500, 500); c.restore();
  }
  // 畫在最上面：斜斜的光束（只有森林）
  function airLight(c, stage, W, H, t) {
    const L = LOOK[stage]; if (!L || !L.shaft) return;
    c.save(); c.globalCompositeOperation = 'screen'; c.translate(W * 0.1, -H * 0.1); c.rotate(-0.42);
    for (let i = 0; i < 4; i++) { const w = W * (0.05 + (i % 3) * 0.035), x = W * (0.02 + i * 0.27) + Math.sin(t * 0.13 + i * 2) * W * 0.03, a = 0.12 + 0.05 * Math.sin(t * 0.5 + i * 1.7), g = c.createLinearGradient(0, 0, 0, H * 1.15); g.addColorStop(0, `rgba(${L.shaft},${a})`); g.addColorStop(1, `rgba(${L.shaft},0)`); c.fillStyle = g; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + w, 0); c.lineTo(x + w * 1.7, H * 1.15); c.lineTo(x - w * 0.5, H * 1.15); c.fill(); }
    c.restore();
  }

  // ---------- 標題大圖：黃昏的菇森，山坡上是氣象站 ----------
  // box：{ cx, foot, w, h } 角色站的那塊空地（由選單的位置算出來）
  let ttl = null;
  function titleBack(W, H, dpr, box) {
    const key = [W, H, dpr, Math.round(box.cx), Math.round(box.foot), Math.round(box.h)].join(); if (ttl && ttl.key === key) return ttl;
    const cv = document.createElement('canvas'); cv.width = Math.ceil(W * dpr); cv.height = Math.ceil(H * dpr); const c = cv.getContext('2d'); c.scale(dpr, dpr);
    const r = rng(1230), u = Math.max(0.55, Math.min(1.25, Math.min(H / 720, box.h / 210))), F = box.foot, hor = F - box.h * 0.62;
    const lin = (y0, y1, ...st) => { const g = c.createLinearGradient(0, y0, 0, y1); st.forEach(([o, col]) => g.addColorStop(o, col)); return g; };
    c.fillStyle = lin(0, hor + 10, [0, '#2B3566'], [0.42, '#6A5C96'], [0.74, '#D98A94'], [1, '#FFD39A']); c.fillRect(0, 0, W, H);
    // 星星
    for (let i = 0; i < 46; i++) { c.fillStyle = `rgba(255,250,226,${0.25 + r() * 0.6})`; const x = r() * W, y = r() * hor * 0.5, q = 0.7 + r() * 1.3; c.beginPath(); c.arc(x, y, q, 0, TAU); c.fill(); }
    // 夕陽的光
    const sx = box.cx + box.w * 0.2, sg = c.createRadialGradient(sx, hor, 8, sx, hor, 420 * u); sg.addColorStop(0, 'rgba(255,240,190,.95)'); sg.addColorStop(0.16, 'rgba(255,222,150,.6)'); sg.addColorStop(1, 'rgba(255,190,130,0)'); c.fillStyle = sg; c.fillRect(0, 0, W, H);
    // 雲：一長條一長條，底邊平、上面圓
    for (const [fx, fy, q, col] of [[0.1, 0.36, 1.1, 'rgba(255,214,196,.55)'], [0.46, 0.2, 0.8, 'rgba(214,180,214,.45)'], [0.8, 0.44, 1.2, 'rgba(255,220,190,.5)'], [0.66, 0.66, 0.7, 'rgba(255,236,206,.6)']]) { const x = fx * W, y = fy * hor, w = 96 * u * q; c.fillStyle = col; c.beginPath(); c.roundRect(x - w, y - 7 * u, w * 2, 14 * u * q, 9 * u); for (const [a, b, d] of [[-0.5, -8, 20], [-0.05, -16, 29], [0.45, -8, 19]]) { c.moveTo(x + a * w + d * u, y + b * u); c.arc(x + a * w, y + b * u * q, d * u * q, 0, TAU); } c.fill(); }
    // 遠山與遠方的樹線
    const hill = (base, amp, f, ph, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W + 12; x += 12) c.lineTo(x, base - amp * (0.5 + 0.5 * Math.sin(x / (f * u) + ph)) - amp * 0.25 * Math.sin(x / (f * 0.37 * u) + ph * 2)); c.lineTo(W, H); c.fill(); };
    hill(hor + 4 * u, 74 * u, 190, 0.6, '#A87A9C'); hill(hor + 12 * u, 46 * u, 130, 2.6, '#7C6490');
    const pine = (x, y, h, col, hi) => { for (const [k, w] of [[0, 0.21], [0.24, 0.29], [0.48, 0.36]]) { c.fillStyle = col; c.beginPath(); c.moveTo(x, y - h + k * h * 0.86); c.quadraticCurveTo(x + w * h * 0.5, y - h * (0.62 - k * 0.78), x + w * h, y - h * (0.46 - k * 0.78)); c.quadraticCurveTo(x, y - h * (0.36 - k * 0.78), x - w * h, y - h * (0.46 - k * 0.78)); c.quadraticCurveTo(x - w * h * 0.5, y - h * (0.62 - k * 0.78), x, y - h + k * h * 0.86); c.fill(); if (hi) { c.strokeStyle = hi; c.lineWidth = Math.max(1.4, h * 0.016); c.lineCap = 'round'; c.beginPath(); c.moveTo(x + 2, y - h + k * h * 0.86 + 3); c.quadraticCurveTo(x + w * h * 0.5, y - h * (0.62 - k * 0.78), x + w * h * 0.92, y - h * (0.47 - k * 0.78)); c.stroke(); } } c.fillStyle = col; c.fillRect(x - h * 0.035, y - h * 0.14, h * 0.07, h * 0.16); };
    for (let x = -10; x < W + 40; x += (17 + r() * 15) * u) pine(x, hor + 26 * u, (44 + r() * 38) * u, '#5E5784');
    // 山坡與氣象站
    const top = (x) => hor + 30 * u - 58 * u * Math.exp(-Math.pow((x - box.cx + box.w * 0.27) / (170 * u), 2)) + 7 * u * Math.sin(x / (70 * u));
    const slope = (dy, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W + 10; x += 10) c.lineTo(x, top(x) + dy); c.lineTo(W, H); c.fill(); };
    slope(0, '#F0C98A'); slope(3 * u, '#4F6E66'); slope(26 * u, '#446259');
    station(c, box.cx - box.w * 0.27, top(box.cx - box.w * 0.27) + 5 * u, u * 1.16);
    for (let x = -20; x < W + 60; x += (46 + r() * 60) * u) { if (Math.abs(x - (box.cx - box.w * 0.27)) < 120 * u || Math.abs(x - sx) < 70 * u) continue; pine(x, top(x) + 16 * u, (84 + r() * 56) * u, '#36504F', 'rgba(255,205,140,.4)'); }
    // 角色站的草地：後面亮、前面暗，中間一條小路往氣象站去
    const lawn = F - box.h * 0.36; c.fillStyle = '#2C4B45'; c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W + 10; x += 10) c.lineTo(x, lawn - 5 * u + 8 * u * Math.sin(x / (120 * u) + 1)); c.lineTo(W, H); c.fill();
    c.fillStyle = lin(lawn, H, [0, '#7FAE6C'], [0.3, '#4F8A62'], [0.72, '#2F6350'], [1, '#1F4543']); c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W + 10; x += 10) c.lineTo(x, lawn + 8 * u * Math.sin(x / (120 * u) + 1)); c.lineTo(W, H); c.fill();
    const px = box.cx - box.w * 0.1, road = (g) => { c.beginPath(); c.moveTo(px - 13 * u - g, lawn + 2); c.bezierCurveTo(px + 34 * u - g, F - 8 * u, px - 150 * u - g, F + 14 * u, px - 210 * u - g, H + 8); c.lineTo(px + 190 * u + g, H + 8); c.bezierCurveTo(px + 120 * u + g, F + 20 * u, px + 104 * u + g, F - 10 * u, px + 17 * u + g, lawn + 2); c.closePath(); };
    road(5 * u); c.fillStyle = 'rgba(38,58,50,.5)'; c.fill(); road(0); c.fillStyle = lin(lawn, H, [0, '#E9C58E'], [0.4, '#B8946A'], [1, '#6E5C56']); c.fill();
    c.save(); road(0); c.clip(); for (let i = 0; i < 46; i++) { const k = r(), x = px - 180 * u + r() * 350 * u, y = lawn + k * (H - lawn), q = (2 + k * 5) * u; c.fillStyle = r() < 0.5 ? 'rgba(80,58,52,.3)' : 'rgba(255,238,200,.3)'; c.beginPath(); c.ellipse(x, y, q, q * 0.5, 0, 0, TAU); c.fill(); } c.restore();
    // 草叢、花和會發光的菇：遠小近大；路上不放
    const put = []; for (let i = 0; i < W / (15 * u); i++) { const k = Math.pow(r(), 0.8), x = r() * W, y = lawn + 10 * u + k * (H - lawn - 4 * u), half = (24 + k * 150) * u; if (Math.abs(x - px + k * 10 * u) < half) continue; const q = r(); put.push([q < 0.6 ? 'grass' : q < 0.76 ? 'flower' : q < 0.88 ? 'shroom' : q < 0.96 ? 'fern' : 'bigshroom', x, y, (0.62 + k * 1.15) * u, Math.floor(r() * 3), k]); }
    for (const [fx, y, q, v] of [[-0.56, F - 4 * u, 1.5, 0], [0.57, F + 2 * u, 1.65, 1]]) put.push(['bigshroom', box.cx + fx * box.w, y, q * u, v, 0.6]);
    put.sort((a, b) => a[2] - b[2]); ttl = { key, cv, glows: [] };
    for (const [k, x, y, s, v] of put) { const D = SPR[k], sp = sprite(k, v, Math.min(3, dpr * 2)); c.fillStyle = 'rgba(16,34,40,.3)'; c.beginPath(); c.ellipse(x + 3 * s, y + s, D.w * 0.36 * s, D.w * 0.12 * s, 0, 0, TAU); c.fill(); c.drawImage(sp.cv, x - sp.ax * s, y - sp.ay * s, sp.w * s, sp.h * s); if (D.glow) ttl.glows.push([x, y - D.gy * s, D.gr * s * 1.1, D.glow[v % D.glow.length]]); }
    // 兩側的暗樹把視線框進來
    const v = c.createRadialGradient(box.cx, F - box.h * 0.4, box.w * 0.3, box.cx, F - box.h * 0.4, Math.max(W, H) * 0.85); v.addColorStop(0, 'rgba(26,24,56,0)'); v.addColorStop(1, 'rgba(26,24,56,.62)'); c.fillStyle = v; c.fillRect(0, 0, W, H);
    return ttl;
  }
  function station(c, x, y, u) { // 小屋、圓頂、風速塔、百葉箱
    c.save(); c.translate(x, y); c.scale(u, u);
    const P = (p, col, lw = 2.6) => { c.beginPath(); p.forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b))); c.closePath(); ST(c, col, lw); };
    c.lineCap = 'round'; for (const [w, col] of [[8, INK], [3.6, '#E9E2D6']]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(48, 0); c.lineTo(56, -104); c.lineTo(64, 0); c.moveTo(50, -28); c.lineTo(61, -50); c.moveTo(62, -28); c.lineTo(53, -50); c.moveTo(38, -104); c.lineTo(74, -104); c.stroke(); }
    E(c, 38, -108, 5, 4, '#F28F79', 2.2); E(c, 74, -108, 5, 4, '#F28F79', 2.2); E(c, 56, -112, 4, 4, '#FFE08A', 2.2);
    RR(c, -54, -46, 88, 47, 5, '#F5E3C8', 3); c.fillStyle = 'rgba(120,80,110,.25)'; c.fillRect(-52, -45, 26, 45); P([[-62, -44], [-10, -76], [42, -44]], '#C9665E', 3); c.strokeStyle = 'rgba(255,214,170,.8)'; c.lineWidth = 3; c.beginPath(); c.moveTo(-8, -70); c.lineTo(31, -47); c.stroke();
    E(c, -10, -76, 13, 13, '#E7EDF2', 2.6); RR(c, -19, -74, 18, 9, 2, '#C9665E', 0);
    for (const a of [-44, 10]) { RR(c, a, -36, 17, 16, 3, '#FFE9A0', 2.4); c.strokeStyle = INK; c.lineWidth = 1.8; c.beginPath(); c.moveTo(a + 8.5, -36); c.lineTo(a + 8.5, -20); c.moveTo(a, -28); c.lineTo(a + 17, -28); c.stroke(); }
    c.beginPath(); c.moveTo(-18, 1); c.lineTo(-18, -20); c.arc(-9, -20, 9, Math.PI, 0); c.lineTo(0, 1); c.closePath(); ST(c, '#8E5F4E', 2.4); E(c, -4, -10, 1.6, 1.6, '#FFE08A', 0);
    for (const a of [-88, -72]) RR(c, a, -14, 4, 15, 1, '#EFE8DC', 2); RR(c, -93, -36, 30, 23, 3, '#FFFAF0', 2.4); c.strokeStyle = '#B9AFA6'; c.lineWidth = 2; for (let q = -31; q < -15; q += 5) { c.beginPath(); c.moveTo(-88, q); c.lineTo(-68, q); c.stroke(); } P([[-97, -35], [-78, -47], [-59, -35]], '#6F8FC4', 2.4);
    const g = c.createRadialGradient(0, -26, 4, 0, -26, 90); g.addColorStop(0, 'rgba(255,214,130,.4)'); g.addColorStop(1, 'rgba(255,214,130,0)'); c.fillStyle = g; c.fillRect(-90, -116, 180, 180); c.restore();
  }
  // glow(col)：一團柔光的圖；cast(i, x, foot, h)：畫角色；imp(k, x, y, h)：畫天氣精靈
  function titleArt(c, W, H, dpr, t, box, n, glow, cast, imp) {
    const T = titleBack(W, H, dpr, box); c.drawImage(T.cv, 0, 0, W, H);
    c.save(); c.globalCompositeOperation = 'screen'; for (const [x, y, R, col] of T.glows) { c.globalAlpha = 0.34 + 0.1 * Math.sin(t * 1.4 + x); c.drawImage(glow(col), x - R, y - R, R * 2, R * 2); } c.restore();
    // 天氣精靈躲在後面探頭
    const q = box.h * 0.27; for (let i = 0; i < 4; i++) { const s = [-0.62, 0.4, 0.66, 0.02][i], y = box.foot - box.h * [0.92, 1.12, 0.78, 1.26][i] + Math.sin(t * 1.3 + i * 2) * 7; imp(i, box.cx + s * box.w * 0.86 + Math.sin(t * 0.5 + i) * 10, y, q); }
    // 後排四位、前排三位，沙沙站中間最前面
    const back = n - 3, hB = box.h * 0.68, hF = box.h * 0.7;
    for (let i = 0; i < back; i++) cast(3 + i, box.cx + [-0.405, -0.142, 0.142, 0.4][back === 4 ? i : 0] * box.w, box.foot - box.h * (i % 3 ? 0.36 : 0.2), hB);
    [1, 2, 0].forEach((k, i) => cast(k, box.cx + [-0.25, 0.25, 0][i] * box.w, box.foot + (k ? 0 : box.h * 0.05), k ? hF : box.h * 0.8));
    for (let i = 0; i < 16; i++) { const r = rng(i * 977 + 5), x = (r() * W + Math.sin(t * 0.4 + i) * 40), y = box.foot - box.h * 0.9 + r() * box.h * 1.3 + Math.sin(t * 0.7 + i * 3) * 16, a = 0.35 + 0.45 * Math.sin(t * 1.7 + i * 2.2); if (a < 0.05) continue; c.globalAlpha = a; c.drawImage(glow('#FFE9A0'), x - 9, y - 9, 18, 18); c.fillStyle = '#FFFBE0'; c.beginPath(); c.arc(x, y, 1.8, 0, TAU); c.fill(); } c.globalAlpha = 1;
  }

  window.SurviveScene = { titleArt, LOOK, paintChunk, drawProps, groundLight, airLight, sprite, SPR, shroom, blades, pathDist };
})();
