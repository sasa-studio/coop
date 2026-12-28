// 描圖：把反鋸齒的點陣圖變成乾淨的貝茲曲線。自己寫的，不用外部套件。
// 做法：每個像素拆成「兩個主色各佔多少」→ 用佔比找次像素精度的邊界（marching squares）→ 轉角保留、其餘擬合成平滑曲線。
// 疊放方式：面積大的顏色在下面，第 k 層畫「第 k 色以上的聯集」，所以相鄰色塊之間不會有白縫。

// 回傳 { a, b, t }：像素 = a 色 × (255−t) + b 色 × t
export function unmix(img, pal, dist) {
  const { data: d, w, h } = img, n = w * h, K = pal.length, a = new Uint8Array(n), b = new Uint8Array(n), t = new Uint8Array(n), pure = new Uint8Array(n);
  const cache = new Int32Array(1 << 18).fill(-1); // 最近主色＋距離
  const near = (j) => {
    const k = ((d[j] >> 2) << 12) | ((d[j + 1] >> 2) << 6) | (d[j + 2] >> 2); let v = cache[k];
    if (v < 0) { let bd = 1e9, bi = 0; for (let c = 0; c < K; c++) { const e = dist((d[j] & 252) + 2, (d[j + 1] & 252) + 2, (d[j + 2] & 252) + 2, c); if (e < bd) { bd = e; bi = c; } } v = bi | (Math.min(255, Math.round(bd * 2)) << 8); cache[k] = v; }
    return v;
  };
  for (let i = 0; i < n; i++) { const v = near(i * 4); a[i] = b[i] = v & 255; if (v >> 8 < 13) pure[i] = 1; }
  const seg = (j, p, q) => { // 像素到 p–q 連線的距離與位置
    const P = pal[p], Q = pal[q], x = Q[0] - P[0], y = Q[1] - P[1], z = Q[2] - P[2], u = d[j] - P[0], v = d[j + 1] - P[1], s = d[j + 2] - P[2], L = x * x + y * y + z * z || 1;
    let f = (u * x + v * y + s * z) / L; f = f < 0 ? 0 : f > 1 ? 1 : f;
    const e = Math.hypot(u - f * x, v - f * y, s - f * z);
    // JPEG 的彩度解析度只有一半，邊界位置改以亮度為主來算（兩色亮度差不多時才看彩度）
    const dy = 0.3 * x + 0.59 * y + 0.11 * z; if (Math.abs(dy) > 25) { f = (0.3 * u + 0.59 * v + 0.11 * s) / dy; f = f < 0 ? 0 : f > 1 ? 1 : f; }
    return [e, f];
  };
  // 邊界上偶然撞到別的主色的零星像素不算純色
  for (let y = 2, was = pure.slice(); y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
    const i = y * w + x; if (!was[i]) continue;
    let same = 0; for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { const k = i + v * w + u; if (was[k] && a[k] === a[i]) same++; }
    if (same < 7) pure[i] = 0;
  }
  const R = 3, cnt = new Uint16Array(K);
  const around = (i) => { // 附近 7×7 內有哪些純色
    const x = i % w, y = (i / w) | 0, out = [];
    for (let v = Math.max(0, y - R); v <= Math.min(h - 1, y + R); v++) for (let u = Math.max(0, x - R); u <= Math.min(w - 1, x + R); u++) { const k = v * w + u; if (pure[k] && !cnt[a[k]]++) out.push(a[k]); }
    for (const c of out) cnt[c] = 0;
    return out;
  };
  const put = (i, p, q, f) => { a[i] = p; b[i] = q; t[i] = Math.round(f * 255); };
  const best = (i, cs) => { if (cs.length > 5) { const o = i * 4, e = (c) => Math.hypot(d[o] - pal[c][0], d[o + 1] - pal[c][1], d[o + 2] - pal[c][2]); cs = cs.map((c) => [e(c), c]).sort((x, y) => x[0] - y[0]).slice(0, 5).map((x) => x[1]); } let bd = 1e9, r = null; for (let x = 0; x < cs.length; x++) for (let y = x + 1; y < cs.length; y++) { const [e, f] = seg(i * 4, cs[x], cs[y]); if (e < bd) { bd = e; r = [cs[x], cs[y], f, e]; } } return r; };
  // 細筆畫旁邊只有一種純色（底色）：先找筆畫中心（離底色最遠的點），猜它是哪個主色，再由附近的中心一起投票，
  // 這樣筆畫邊緣的半透明像素不會被誤認成別的顏色
  const solo = [], bgOf = new Map(), G = 8, gw = Math.ceil(w / G), gh = Math.ceil(h / G), votes = new Map();
  const vote = (i, q, m) => { const g = (((i / w) | 0) / G | 0) * gw + (((i % w) / G) | 0); let V = votes.get(g); if (!V) votes.set(g, V = new Float64Array(K)); V[q] += m; };
  for (let i = 0; i < n; i++) {
    if (pure[i]) { vote(i, a[i], 150); continue; }
    const cs = around(i);
    if (cs.length >= 2) { const r = best(i, cs); put(i, r[0], r[1], r[2]); } else if (cs.length) { solo.push(i); bgOf.set(i, cs[0]); }
  }
  const far = (i, c) => { const j = i * 4, P = pal[c]; return Math.hypot(d[j] - P[0], d[j + 1] - P[1], d[j + 2] - P[2]); };
  for (const i of solo) {
    const bg = bgOf.get(i), x = i % w, y = (i / w) | 0, m = far(i, bg); if (m < 45) continue;
    let peak = true; for (let v = Math.max(0, y - 2); v <= Math.min(h - 1, y + 2) && peak; v++) for (let u = Math.max(0, x - 2); u <= Math.min(w - 1, x + 2); u++) if (far(v * w + u, bg) > m + 2) { peak = false; break; }
    if (!peak) continue;
    let bd = 1e9, bq = -1; for (let q = 0; q < K; q++) if (q !== bg) { const [e, f] = seg(i * 4, bg, q), pen = e + (1 - f) * 25; if (f > 0.4 && pen < bd) { bd = pen; bq = q; } }
    if (bq < 0) continue;
    vote(i, bq, m * m / (4 + bd));
  }
  for (const i of solo) {
    const bg = bgOf.get(i), gx = ((i % w) / G) | 0, gy = (((i / w) | 0) / G) | 0; let bs = 0, bq = -1; const sum = new Float64Array(K);
    for (let r = 1; r <= 3 && bq < 0; r += 2) for (let v = Math.max(0, gy - r); v <= Math.min(gh - 1, gy + r); v++) for (let u = Math.max(0, gx - r); u <= Math.min(gw - 1, gx + r); u++) { const V = votes.get(v * gw + u); if (V) for (let q = 0; q < K; q++) { sum[q] += V[q]; if (q !== bg && sum[q] > bs) { bs = sum[q]; bq = q; } } }
    if (bq < 0) { put(i, bg, bg, 0); continue; } // 附近沒有筆畫：底色上的雜訊
    put(i, bg, bq, seg(i * 4, bg, bq)[1]);
  }
  return { a, b, t };
}

// 主函式：pal 依面積由大到小排，pal[0] 是最底層。回傳 [{ c: 色號, rings: [segs...] }]
export function traceMix({ a, b, t }, w, h, K, { minArea = 3, tol = 0.3, clearZero = false, faint = null } = {}) {
  const PW = w + 4, PH = h + 4; // 外圍複製兩圈，最外圈當作 0，讓貼邊的色塊能封口、又超出頁面一點
  const at = (x, y) => Math.min(h - 1, Math.max(0, y - 2)) * w + Math.min(w - 1, Math.max(0, x - 2));
  const rim = (x, y) => x === 0 || y === 0 || x === PW - 1 || y === PH - 1;
  const val = (x, y, k) => { if (rim(x, y)) return 0; const i = at(x, y); return ((a[i] >= k ? 255 - t[i] : 0) + (b[i] >= k ? t[i] : 0)) / 255; };
  const top = new Uint8Array(w * h); for (let i = 0; i < top.length; i++) top[i] = t[i] > 127 ? b[i] : a[i];
  // 1. 找每一層有邊界經過的格子
  const cells = Array.from({ length: K }, () => []);
  for (let y = 0; y < PH - 1; y++) for (let x = 0; x < PW - 1; x++) {
    let mn = 255, mx = 0;
    for (let q = 0; q < 4; q++) { const X = x + (q & 1), Y = y + (q >> 1); if (rim(X, Y)) { mn = 0; continue; } const i = at(X, Y), lo = a[i] < b[i] ? a[i] : b[i], hi = a[i] > b[i] ? a[i] : b[i]; if (lo < mn) mn = lo; if (hi > mx) mx = hi; }
    for (let k = mn + 1; k <= mx; k++) cells[k].push(y * PW + x);
  }
  // 2. 由上往下加顏色並查集：某一塊聯集裡如果根本沒有第 k 色，第 k 層就不用畫它
  const uf = new Int32Array(w * h).fill(-1), stamp = new Uint8Array(w * h);
  const find = (i) => { while (uf[i] !== i) { uf[i] = uf[uf[i]]; i = uf[i]; } return i; };
  const by = Array.from({ length: K }, () => []); for (let i = 0; i < top.length; i++) by[top[i]].push(i);
  const layers = [];
  for (let k = K - 1; k >= 1; k--) {
    for (const i of by[k]) uf[i] = i;
    for (const i of by[k]) { const x = i % w, y = (i / w) | 0; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const X = x + u, Y = y + v; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const j = Y * w + X; if (uf[j] >= 0) { const p = find(i), q = find(j); if (p !== q) uf[q] = p; } } }
    for (const i of by[k]) stamp[find(i)] = k;
    const groups = new Map();
    for (const { pts, inside } of contours(cells[k], PW, (x, y) => val(x, y, k))) {
      if (Math.abs(area(pts)) < minArea * (faint && faint[k] ? 12 : 1)) continue;
      const i = at(inside[0], inside[1]); if (uf[i] < 0) continue;
      const r = find(i); if (stamp[r] !== k) continue;
      if (!groups.has(r)) groups.set(r, []);
      groups.get(r).push(fitRing(pts.map((p) => [p[0] - 1.5, p[1] - 1.5]), tol)); // 像素中心在 +0.5
    }
    layers.push([...groups.values()].map((rings) => ({ c: k, rings })));
  }
  const out = layers.reverse().flat();
  if (!clearZero) out.unshift({ c: 0, rings: [[['M', -1, -1], ['L', w + 1, -1], ['L', w + 1, h + 1], ['L', -1, h + 1], ['Z']]] });
  return out;
}
const area = (p) => { let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += (p[j][0] - p[i][0]) * (p[j][1] + p[i][1]); return s / 2; };

// marching squares：把一層的邊界串成封閉折線
function contours(cells, PW, val) {
  const H = 0.5, next = new Map(), pos = new Map(), ins = new Map();
  // 邊的編號：水平邊 (x,y)-(x+1,y) = 2*id；垂直邊 (x,y)-(x,y+1) = 2*id+1
  const point = (id, x0, y0, v0, x1, y1, v1) => { if (!pos.has(id)) { const f = (H - v0) / (v1 - v0); pos.set(id, [x0 + (x1 - x0) * f, y0 + (y1 - y0) * f]); ins.set(id, v0 >= H ? [x0, y0] : [x1, y1]); } };
  for (const c of cells) {
    const x = c % PW, y = (c / PW) | 0, A = val(x, y), B = val(x + 1, y), C = val(x + 1, y + 1), D = val(x, y + 1);
    const m = (A >= H ? 1 : 0) | (B >= H ? 2 : 0) | (C >= H ? 4 : 0) | (D >= H ? 8 : 0); if (m === 0 || m === 15) continue;
    const T = 2 * c, Rr = 2 * (c + 1) + 1, Bt = 2 * (c + PW), Lf = 2 * c + 1;
    if ((m & 1) !== ((m >> 1) & 1)) point(T, x, y, A, x + 1, y, B);
    if (((m >> 1) & 1) !== ((m >> 2) & 1)) point(Rr, x + 1, y, B, x + 1, y + 1, C);
    if (((m >> 3) & 1) !== ((m >> 2) & 1)) point(Bt, x, y + 1, D, x + 1, y + 1, C);
    if ((m & 1) !== ((m >> 3) & 1)) point(Lf, x, y, A, x, y + 1, D);
    const mid = (A + B + C + D) / 4 >= H, go = (p, q) => next.set(p, q); // 內部在前進方向右側（y 向下）
    switch (m) {
      case 1: go(T, Lf); break; case 2: go(Rr, T); break; case 3: go(Rr, Lf); break; case 4: go(Bt, Rr); break;
      case 5: if (mid) { go(T, Rr); go(Bt, Lf); } else { go(T, Lf); go(Bt, Rr); } break;
      case 6: go(Bt, T); break; case 7: go(Bt, Lf); break; case 8: go(Lf, Bt); break; case 9: go(T, Bt); break;
      case 10: if (mid) { go(Lf, T); go(Rr, Bt); } else { go(Rr, T); go(Lf, Bt); } break;
      case 11: go(Rr, Bt); break; case 12: go(Lf, Rr); break; case 13: go(T, Rr); break; case 14: go(Lf, T); break;
    }
  }
  const out = [];
  for (const s of next.keys()) {
    if (!next.has(s)) continue;
    const pts = []; let e = s, ok = true;
    do { pts.push(pos.get(e)); const n = next.get(e); next.delete(e); if (n === undefined) { ok = false; break; } e = n; } while (e !== s);
    if (ok && pts.length > 2) out.push({ pts, inside: ins.get(s) });
  }
  return out;
}

// ---------- 折線 → 曲線 ----------
const sub = (p, q) => [p[0] - q[0], p[1] - q[1]], len = (v) => Math.hypot(v[0], v[1]), dot = (p, q) => p[0] * q[0] + p[1] * q[1];
const unit = (v) => { const l = len(v) || 1; return [v[0] / l, v[1] / l]; };
export function fitRing(raw, tol) {
  // 去掉幾乎重疊的點，再做一次很輕的平滑（只動 0.1 像素等級的鋸齒）
  let p = raw.filter((q, i) => len(sub(q, raw[(i + 1) % raw.length])) > 0.05); if (p.length < 4) p = raw;
  const n = p.length; if (n < 4) return [['M', ...p[0]], ...p.slice(1).map((q) => ['L', ...q]), ['Z']];
  const span = 2.6, walk = (i, dir) => { let s = 0, j = i, c = 0; while (s < span && c++ < n) { const k = (j + dir + n) % n; s += len(sub(p[k], p[j])); j = k; } return j; };
  // 轉角：前後各看 2.6 像素，轉超過 48 度而且是附近最尖的
  const turn = p.map((q, i) => { const u = unit(sub(q, p[walk(i, -1)])), v = unit(sub(p[walk(i, 1)], q)); return Math.acos(Math.max(-1, Math.min(1, dot(u, v)))); });
  const corner = [];
  for (let i = 0; i < n; i++) { if (turn[i] < 0.84) continue; const a = walk(i, -1), b = walk(i, 1); let top = true; for (let j = a; ; j = (j + 1) % n) { if (turn[j] > turn[i] || (turn[j] === turn[i] && j < i)) { top = false; break; } if (j === b) break; } if (top) corner.push(i); }
  const hold = new Set(corner); let s = p;
  for (let k = 0; k < 3; k++) { const z = s; s = z.map((q, i) => (hold.has(i) ? q : [(z[(i + n - 1) % n][0] + 2 * q[0] + z[(i + 1) % n][0]) / 4, (z[(i + n - 1) % n][1] + 2 * q[1] + z[(i + 1) % n][1]) / 4])); }
  // 尖角會被反鋸齒磨圓：用兩側直線的交點補回來（最多補 1.2 像素）
  for (const i of corner) {
    const a1 = p[walk(i, -1)], b1 = p[walk(i, 1)], a0 = p[walk(walk(i, -1), -1)], b0 = p[walk(walk(i, 1), 1)], u = sub(a1, a0), v = sub(b1, b0), D = u[0] * v[1] - u[1] * v[0];
    if (Math.abs(D) < 1e-3 * len(u) * len(v) || !D) continue;
    const e = sub(b1, a1), f = (e[0] * v[1] - e[1] * v[0]) / D, X = [a1[0] + u[0] * f, a1[1] + u[1] * f], m = sub(X, p[i]);
    if (f > 0 && len(m) < 1.2) s[i] = X;
  }
  const starts = corner.length ? corner : [0], out = [['M', ...s[starts[0]]]];
  for (let c = 0; c < starts.length; c++) {
    const i0 = starts[c], i1 = starts[(c + 1) % starts.length], run = [s[i0]];
    for (let j = (i0 + 1) % n; j !== i1; j = (j + 1) % n) run.push(s[j]);
    run.push(s[i1]);
    let t0, t1;
    if (!corner.length) { t0 = unit(sub(s[2 % n], s[n - 2])); t1 = [-t0[0], -t0[1]]; } // 沒有轉角的圈：接點兩側切線一致
    fit(run, t0 || tangent(run, 1), t1 || tangent(run, -1), tol, out, 0);
  }
  out.push(['Z']);
  return out;
}
function tangent(q, dir) { const n = q.length, o = dir > 0 ? q[0] : q[n - 1]; let i = 1, s = 0; for (; i < n - 1; i++) { s = len(sub(dir > 0 ? q[i] : q[n - 1 - i], o)); if (s > 1.8) break; } return unit(sub(dir > 0 ? q[Math.min(i, n - 1)] : q[Math.max(0, n - 1 - i)], o)); }
const bez = (b, t) => { const u = 1 - t, A = u * u * u, B = 3 * u * u * t, C = 3 * u * t * t, D = t * t * t; return [A * b[0][0] + B * b[1][0] + C * b[2][0] + D * b[3][0], A * b[0][1] + B * b[1][1] + C * b[2][1] + D * b[3][1]]; };
// Schneider 曲線擬合
function fit(q, t0, t1, tol, out, depth) {
  const n = q.length, P = q[0], Q = q[n - 1], chord = sub(Q, P), L = len(chord);
  // 夠直就用直線
  if (L > 0) { let m = 0; for (const r of q) m = Math.max(m, Math.abs((r[0] - P[0]) * chord[1] - (r[1] - P[1]) * chord[0]) / L); if (m < tol * 0.45) { out.push(['L', ...Q]); return; } }
  if (n < 3) { out.push(['L', ...Q]); return; }
  const u = [0]; for (let i = 1; i < n; i++) u.push(u[i - 1] + len(sub(q[i], q[i - 1]))); const T = u[n - 1] || 1; for (let i = 0; i < n; i++) u[i] /= T;
  let b, err, at;
  for (let it = 0; it < 5; it++) {
    let c00 = 0, c01 = 0, c11 = 0, x0 = 0, x1 = 0;
    for (let i = 0; i < n; i++) {
      const t = u[i], v = 1 - t, B1 = 3 * v * v * t, B2 = 3 * v * t * t, B0 = v * v * v, B3 = t * t * t, a = [t0[0] * B1, t0[1] * B1], c = [t1[0] * B2, t1[1] * B2];
      const r = [q[i][0] - (P[0] * (B0 + B1) + Q[0] * (B2 + B3)), q[i][1] - (P[1] * (B0 + B1) + Q[1] * (B2 + B3))];
      c00 += dot(a, a); c01 += dot(a, c); c11 += dot(c, c); x0 += dot(a, r); x1 += dot(c, r);
    }
    const D = c00 * c11 - c01 * c01; let a0 = D ? (x0 * c11 - x1 * c01) / D : 0, a1 = D ? (c00 * x1 - c01 * x0) / D : 0;
    if (a0 < 1e-3 * T || a1 < 1e-3 * T || a0 > 3 * T || a1 > 3 * T) a0 = a1 = L / 3 || T / 3;
    b = [P, [P[0] + t0[0] * a0, P[1] + t0[1] * a0], [Q[0] + t1[0] * a1, Q[1] + t1[1] * a1], Q];
    err = 0; at = n >> 1;
    for (let i = 1; i < n - 1; i++) { const e = len(sub(bez(b, u[i]), q[i])); if (e > err) { err = e; at = i; } }
    if (err < tol || err > tol * 12) break;
    for (let i = 1; i < n - 1; i++) { // 牛頓法修正參數
      const t = u[i], v = 1 - t, r = sub(bez(b, t), q[i]);
      const d1 = [0, 1].map((k) => 3 * (v * v * (b[1][k] - b[0][k]) + 2 * v * t * (b[2][k] - b[1][k]) + t * t * (b[3][k] - b[2][k]))), d2 = [0, 1].map((k) => 6 * (v * (b[2][k] - 2 * b[1][k] + b[0][k]) + t * (b[3][k] - 2 * b[2][k] + b[1][k])));
      const den = dot(d1, d1) + dot(r, d2); if (Math.abs(den) > 1e-9) u[i] = Math.max(0, Math.min(1, t - dot(r, d1) / den));
    }
  }
  if (err < tol || depth > 24) { out.push(['C', ...b[1], ...b[2], ...b[3]]); return; }
  at = Math.max(1, Math.min(n - 2, at));
  const lo = Math.max(0, at - 3), hi = Math.min(n - 1, at + 3), m = unit(sub(q[lo], q[hi])); // 中間點切線，兩段共用所以平滑
  fit(q.slice(0, at + 1), t0, m, tol, out, depth + 1);
  fit(q.slice(at), [-m[0], -m[1]], t1, tol, out, depth + 1);
}
