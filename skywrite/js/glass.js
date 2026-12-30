// 起霧的玻璃：手指畫過的地方霧會被抹掉，字寫完霧再慢慢回來。
const TAU = Math.PI * 2;
export function createGlass() {
  const fog = document.createElement('canvas'), tex = document.createElement('canvas'), back = document.createElement('canvas');
  const f = fog.getContext('2d'), t = tex.getContext('2d'), b = back.getContext('2d');
  let W = 0, H = 0, dpr = 1, refog = 0, drips = [];
  const rnd = (a, z) => a + Math.random() * (z - a);

  function layout(w, h, ratio, bg) {
    W = w; H = h; dpr = ratio;
    for (const c of [fog, tex, back]) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    for (const c of [f, t, b]) c.setTransform(dpr, 0, 0, dpr, 0, 0);
    // 玻璃後面：糊掉的巷子，壓暗，抹開的筆跡才看得清楚
    const tiny = document.createElement('canvas'); tiny.width = 24; tiny.height = 16;
    if (bg) tiny.getContext('2d').drawImage(bg, 0, bg.height * 0.45, bg.width, bg.width * 0.66, 0, 0, 24, 16);
    b.imageSmoothingEnabled = true; b.imageSmoothingQuality = 'high'; b.drawImage(tiny, 0, 0, w, h);
    b.fillStyle = 'rgba(22,52,68,.72)'; b.fillRect(0, 0, w, h);
    // 霧
    const g = t.createLinearGradient(0, 0, w * 0.4, h);
    g.addColorStop(0, '#c3d7de'); g.addColorStop(0.55, '#a9c3cd'); g.addColorStop(1, '#8fafbc');
    t.fillStyle = g; t.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      const x = rnd(0, w), y = rnd(0, h), r = rnd(30, 90), q = t.createRadialGradient(x, y, 0, x, y, r), c = i % 2 ? '255,255,255' : '96,135,150';
      q.addColorStop(0, `rgba(${c},.13)`); q.addColorStop(1, `rgba(${c},0)`); t.fillStyle = q; t.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < w * h / 520; i++) {
      const x = rnd(0, w), y = rnd(0, h), r = Math.pow(Math.random(), 3) * 2.6 + 0.5;
      t.fillStyle = 'rgba(70,112,130,.28)'; t.beginPath(); t.arc(x, y, r, 0, TAU); t.fill();
      t.fillStyle = 'rgba(255,255,255,.6)'; t.beginPath(); t.arc(x - r * 0.3, y - r * 0.35, r * 0.38, 0, TAU); t.fill();
    }
    full();
  }
  function full() { f.globalCompositeOperation = 'source-over'; f.globalAlpha = 1; f.clearRect(0, 0, W, H); f.drawImage(tex, 0, 0, W, H); refog = 0; drips = []; }
  function seg(a, c) {
    f.globalCompositeOperation = 'destination-out'; f.lineCap = f.lineJoin = 'round';
    const wide = Math.max(13, Math.min(W, H) * 0.066);
    for (const [w, al] of [[wide * 1.75, 0.22], [wide * 1.3, 0.35], [wide, 1]]) {
      f.lineWidth = w; f.strokeStyle = `rgba(0,0,0,${al})`; f.beginPath(); f.moveTo(a[0], a[1]); f.lineTo(c[0] + 0.01, c[1]); f.stroke();
    }
    f.globalCompositeOperation = 'source-over';
  }
  return {
    fog, tex, back, layout, full,
    down(p) { if (refog > 0) full(); seg(p, p); },
    move(a, c) { seg(a, c); },
    path(s, wide) { // 整筆一次畫完（結果圖用），邊緣才不會一節一節
      f.globalCompositeOperation = 'destination-out'; f.lineCap = f.lineJoin = 'round';
      for (const [k, al] of [[1.7, 0.25], [1.3, 0.35], [1, 1]]) { f.lineWidth = wide * k; f.strokeStyle = `rgba(0,0,0,${al})`; polyline(f, s); }
      f.globalCompositeOperation = 'source-over';
    },
    up(p) { if (Math.random() < 0.55 && drips.length < 7) drips.push({ x: p[0], y: p[1], v: 0, end: p[1] + rnd(16, H * 0.3), r: rnd(1.6, 3) }); },
    wipe() { refog = 0.55; drips = []; },
    step(dt) {
      if (refog > 0) {
        refog -= dt;
        if (refog <= 0) full(); else { f.globalAlpha = Math.min(1, dt * 7); f.drawImage(tex, 0, 0, W, H); f.globalAlpha = 1; }
      }
      for (const d of drips) if (d.y < d.end) {
        d.v += dt * 60; const y = Math.min(d.end, d.y + d.v * dt);
        f.globalCompositeOperation = 'destination-out'; f.lineCap = 'round'; f.lineWidth = d.r * 1.6; f.strokeStyle = 'rgba(0,0,0,.75)';
        f.beginPath(); f.moveTo(d.x, d.y); f.lineTo(d.x, y); f.stroke(); f.globalCompositeOperation = 'source-over'; d.y = y;
      }
    },
    drawDrips(c) { for (const d of drips) { c.fillStyle = 'rgba(225,245,250,.95)'; c.beginPath(); c.ellipse(d.x, d.y, d.r, d.r * 1.35, 0, 0, TAU); c.fill(); } },
  };
}
// 把字的筆畫放進一個方框（範本座標是 1024 見方）
export function fitGlyph(strokes, x, y, size) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const s of strokes) for (const p of s) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  const k = size / Math.max(x1 - x0, y1 - y0, 1), ox = x + (size - (x1 - x0) * k) / 2, oy = y + (size - (y1 - y0) * k) / 2;
  return strokes.map((s) => s.map((p) => [ox + (p[0] - x0) * k, oy + (p[1] - y0) * k]));
}
export function polyline(c, s, upto = 1) {
  let total = 0; for (let i = 1; i < s.length; i++) total += Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]);
  let left = total * upto, tip = s[0];
  c.beginPath(); c.moveTo(s[0][0], s[0][1]);
  for (let i = 1; i < s.length && left > 0; i++) {
    const d = Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]), u = d ? Math.min(1, left / d) : 1;
    tip = [s[i - 1][0] + (s[i][0] - s[i - 1][0]) * u, s[i - 1][1] + (s[i][1] - s[i - 1][1]) * u]; c.lineTo(tip[0], tip[1]); left -= d;
  }
  if (s.length === 1) c.lineTo(s[0][0] + 0.01, s[0][1]);
  c.stroke(); return tip;
}
