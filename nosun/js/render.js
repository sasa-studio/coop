// 畫面：場地沿用沙沙生存的場景美術（survive/js/scene.js），角色與妖怪用同一批圖；雲、天色、標題在 sky.js。
import * as K from './sky.js?v=2';
const TAU = Math.PI * 2, SC = window.SurviveScene, U = '../survive/assets/', INK = '#3B2D3E', C = 256;
const FILE = { slime: 'enemy_slime_v2', thief: 'enemy_thief_v2', hail: 'enemy_hail_v2', cloud: 'enemy_cloud_v2', swirl: 'enemy_swirl_v2', fog: 'enemy_fog_v2', heat: 'elite_heat_v2', eye: 'boss_eye_v2', sasa: 'char_sasa', mimi: 'char_mimi', shishi: 'char_shishi', g1: 'pickup_gem1', g5: 'pickup_gem3', heal: 'pickup_heal', seed: 'proj_seed', acorn: 'pickup_acorn', cloudB: 'elite_cloud_v2', t_forest: 'tile_forest', t_trail: 'tile_trail', t_roof: 'tile_roof' };
export const src = (k) => U + (FILE[k] || k) + '.webp', TSIZE = { forest: 600, trail: 640, roof: 768 };
const IM = {}; export const load = () => Promise.all(Object.keys(FILE).map((k) => new Promise((r) => { const i = new Image(); i.onload = i.onerror = r; i.src = src(k); IM[k] = i; })));
export const cv = document.getElementById('cv'), c = cv.getContext('2d');
export const V = { W: 0, H: 0, k: 1, ox: 0, oy: 0, dpr: 1, shake: 0, big: 1, u: 1, tier: 0 };
export function fit(A, box) { V.dpr = Math.min(2, devicePixelRatio || 1) * [1, 1, 0.8, 0.65][V.tier]; V.u = Math.max(1, Math.min(2, Math.min(innerWidth, innerHeight) / 720)); V.W = innerWidth; V.H = innerHeight; const w = Math.round(V.W * V.dpr), h = Math.round(V.H * V.dpr); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } V.k = Math.min(box.w / A.w, box.h / A.h); V.ox = box.x + (box.w - A.w * V.k) / 2; V.oy = box.y + (box.h - A.h * V.k) / 2; V.big = V.k < 0.8 ? Math.min(1.45, 0.74 / V.k) : 1.08; ground = null; }
export const toWorld = (x, y) => [(x - V.ox) / V.k, (y - V.oy) / V.k], toScreen = (x, y) => [x * V.k + V.ox, y * V.k + V.oy];

let ground = null, props = [], glows = [];
function paint(stage, A) { // 整個畫面都鋪地，場地外面是一片雨雲
  const x0 = -V.ox / V.k, y0 = -V.oy / V.k, x1 = x0 + V.W / V.k, y1 = y0 + V.H / V.k, res = Math.min(2, V.k * V.dpr); ground = { stage, w: A.w, cv: document.createElement('canvas') }; ground.cv.width = cv.width; ground.cv.height = cv.height; const g = ground.cv.getContext('2d'), im = IM['t_' + stage], T = TSIZE[stage]; props = []; glows = [];
  for (let cx = Math.floor(x0 / C); cx * C < x1; cx++) for (let cy = Math.floor(y0 / C); cy * C < y1; cy++) {
    const q = document.createElement('canvas'); q.width = q.height = Math.ceil(C * res); const d = q.getContext('2d'); d.scale(q.width / C, q.width / C);
    const r = SC.paintChunk(d, stage, cx + 3, cy + 5, C, () => { if (!im?.naturalWidth) { d.fillStyle = '#3f6b52'; d.fillRect(0, 0, C, C); return true; } const ox = (((cx + 3) * C) % T + T) % T, oy = (((cy + 5) * C) % T + T) % T; for (let x = -ox; x < C; x += T) for (let y = -oy; y < C; y += T) d.drawImage(im, x, y, T + 0.5, T + 0.5); return true; });
    g.drawImage(q, (cx * C * V.k + V.ox) * V.dpr, (cy * C * V.k + V.oy) * V.dpr, C * V.k * V.dpr + 1, C * V.k * V.dpr + 1);
    if (r) { for (const p of r.props) { const x = p.x - 3 * C, y = p.y - 5 * C, in_ = x > 24 && y > 46 && x < A.w - 24 && y < A.h - 14; if (!in_ || (p.big && Math.min(x, A.w - x, y, A.h - y) > 90 || (Math.round(p.x) % 5 > 1))) continue; props.push({ ...p, x, y }); } for (const p of r.glows) glows.push({ ...p, x: p.x - 3 * C, y: p.y - 5 * C }); }
  }
  g.setTransform(V.k * V.dpr, 0, 0, V.k * V.dpr, V.ox * V.dpr, V.oy * V.dpr); K.farClouds(g, A, x0, y0, x1, y1);
}
// ---- 特效 ----
const P = [], TX = [], PUD = []; let zaps = [], flash = 0;
const burst = (x, y, n, col, sp = 160, r = 5) => { for (let i = 0; i < n && P.length < 260; i++) { const a = Math.random() * TAU, v = sp * (0.4 + Math.random() * 0.8); P.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, r: r * (0.5 + Math.random() * 0.8), t: 0, T: 0.35 + Math.random() * 0.3, col }); } };
// 水花：往外往上噴一圈，落下來
const splash = (x, y, big) => { for (let i = 0; i < 12 && P.length < 260; i++) { const a = i / 12 * TAU + Math.random() * 0.4, v = (120 + Math.random() * 90) * big; P.push({ x: x + Math.cos(a) * 16 * big, y: y + Math.sin(a) * 7 * big, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.4 - (150 + Math.random() * 130) * Math.sqrt(big), r: (3.4 + Math.random() * 3) * Math.sqrt(big), t: 0, T: 0.5 + Math.random() * 0.2, col: i % 3 ? '#CFE9FF' : '#8CC8F4', g: 900 }); } };
const ring = (x, y, R, col) => P.push({ ring: 1, x, y, R, col, t: 0, T: 0.4 }), text = (x, y, s, col, z = 24) => { TX.push({ x: x + (Math.random() - 0.5) * 18, y, s, col, z, t: 0 }); if (TX.length > 30) TX.shift(); };
let side = 1; // 傷害數字輪流放在他左右兩邊，不蓋住臉和對話
const COL = { slime: '#7CC7F2', thief: '#E9B872', hail: '#CFEFFF', cloud: '#C9C4E8', swirl: '#A9E4DA', fog: '#E3E6F2', heat: '#FF9A62', eye: '#B9A3FF' };
export function reset() { P.length = TX.length = PUD.length = 0; zaps = []; flash = 0; V.shake = 0; look.sq = 0; ground = null; }
export const look = { sq: 0, hop: 0 };
export function fx(e) {
  const k = e.k;
  if (k === 'land') { const big = e.mob === 'eye' ? 2.3 : e.mob === 'heat' ? 1.5 : 1; burst(e.x, e.y + 8, 7, COL[e.mob], 150); splash(e.x, e.y + 14, big); ring(e.x, e.y, 56 * big, COL[e.mob]); PUD.push({ x: e.x, y: e.y + 14, r: 46 * big, t: 0 }); if (PUD.length > 14) PUD.shift(); V.shake = Math.max(V.shake, e.mob === 'eye' ? 9 : e.mob === 'heat' ? 5 : 1.5); }
  else if (k === 'hurt') { side = -side; text(e.x + side * 54, e.y - 22, `${Math.max(1, Math.round(e.d))}`, '#FFE36E', 34); burst(e.x, e.y, 10, '#FFE9A0', 220); V.shake = Math.max(V.shake, 4 + e.d * 0.25); look.sq = 1; }
  else if (k === 'kill') { burst(e.x, e.y, 8, COL[e.mob], 170); }
  else if (k === 'steal') { const q = !e.heal && TX.find((o) => o.g && o.t < 0.5 && Math.hypot(o.x - e.x, o.y - e.y) < 110); if (q) { q.g += e.g; q.s = `雨水 +${q.g.toFixed(1)}`; q.t = Math.min(q.t, 0.12); } else { text(e.x, e.y - 16, e.heal ? '菇到手' : `雨水 +${e.g.toFixed(1)}`, '#9FE6FF', 21); if (!e.heal) TX[TX.length - 1].g = e.g; } burst(e.x, e.y, 6, '#9FE6FF', 120, 4); }
  else if (k === 'bolt') { zaps.push({ x: e.x, y: e.y, t: 0.22, s: Math.random() * 9 }); burst(e.x, e.y, 10, '#FFF3A8', 200); V.shake = Math.max(V.shake, 3); flash = 0.14; }
  else if (k === 'zap') { zaps.push({ x: e.x, y: e.y, t: 0.2, s: Math.random() * 9, his: 1 }); ring(e.x, e.y, 78, '#FFC46B'); }
  else if (k === 'heal') { text(e.x, e.y - 46, '補血', '#B8F5A6', 26); burst(e.x, e.y, 12, '#B8F5A6', 150); } else if (k === 'dash') burst(e.x, e.y + 14, 6, '#F4EBD8', 100); else if (k === 'fade') burst(e.x, e.y, 10, COL[e.mob], 90, 7); else if (k === 'level') { ring(e.x || 0, e.y || 0, 1, '#FFE9A0'); }
}
const spr = (k, x, foot, h, { sx = 1, sy = 1, rot = 0, fl = 1, a = 1, lit = 0 } = {}) => { const i = IM[k]; if (!i?.naturalWidth) return; const w = h * i.naturalWidth / i.naturalHeight; c.save(); c.globalAlpha *= a; c.translate(x, foot); if (rot) { c.translate(0, -h / 2); c.rotate(rot); c.translate(0, h / 2); } c.scale(sx * fl, sy); if (lit > 0) c.filter = 'brightness(1.7)'; c.drawImage(i, -w / 2, -h, w, h); c.restore(); };
// 擠成一團時，後排的畫暗一點，前後才分得開。先染好三階，不用每格算濾鏡
const DK = {}; const dim = (k, n) => { const q = k + n; if (DK[q]) return q; const i = IM[k]; if (!i?.naturalWidth) return k; const d = document.createElement('canvas'); d.width = d.naturalWidth = i.naturalWidth; d.height = d.naturalHeight = i.naturalHeight; const g = d.getContext('2d'); g.drawImage(i, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = `rgba(22,26,74,${n * 0.09})`; g.fillRect(0, 0, d.width, d.height); DK[q] = 1; IM[q] = d; return q; };
const shade = (x, y, r, a = 0.3) => { c.fillStyle = `rgba(16,20,44,${a})`; c.beginPath(); c.ellipse(x, y, r, r * 0.36, 0, 0, TAU); c.fill(); };
const puffs = {}; const puff = (col) => { if (puffs[col]) return puffs[col]; const q = document.createElement('canvas'); q.width = q.height = 128; const g = q.getContext('2d'), r = g.createRadialGradient(64, 64, 4, 64, 64, 64); r.addColorStop(0, `rgba(${col},.85)`); r.addColorStop(0.5, `rgba(${col},.45)`); r.addColorStop(1, `rgba(${col},0)`); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return puffs[col] = q; };
const blob = (col, x, y, r, a) => { c.globalAlpha = a; c.drawImage(puff(col), x - r, y - r * 0.8, r * 2, r * 1.6); c.globalAlpha = 1; };

const AURA = { slime: '90,170,255', thief: '255,190,110', hail: '150,220,255', cloud: '170,150,255', swirl: '110,230,210', fog: '200,210,240', heat: '255,120,50', eye: '160,120,255' };
function mob(m, t, B) {
  const x = m.x, f = m.y + m.r * 0.9, ph = t * 5 + m.id * 1.7, pop = m.t < 0.7 ? 1 + 0.5 * Math.exp(-m.t * 6.5) * Math.cos(m.t * 17) : 1, H = m.r * 2.75 * B, lit = m.hit > 0 ? 1 : 0; let sy = 1 + Math.sin(ph) * 0.06, sx = 1 / Math.sqrt(sy), dy = 0, rot = 0;
  if (m.k === 'slime') { const j = Math.abs(Math.sin(ph * 0.9)); dy = -j * 9; sy = 0.86 + j * 0.22; sx = 1 / Math.sqrt(sy); } else if (m.k === 'thief') { rot = Math.sin(ph * 2.4) * 0.12; dy = -Math.abs(Math.sin(ph * 2)) * 6; }
  else if (m.k === 'hail') { if (m.st === 'aim') { sx = 1.14; sy = 0.86; rot = Math.sin(t * 60) * 0.03; } else if (m.st === 'rush') { rot = t * 16; } else if (m.st === 'rest') { sy = 0.9; sx = 1.06; rot = Math.sin(t * 6) * 0.1; } }
  else if (m.k === 'cloud' || m.k === 'fog') dy = -14 - Math.sin(ph * 0.6) * 5; else if (m.k === 'swirl') { rot = Math.sin(t * 9) * 0.16; dy = -8; } else if (m.k === 'eye') dy = -16;
  const fade = m.life ? Math.min(1, m.life / 0.6) : 1; if (V.tier < 1) { c.globalCompositeOperation = 'screen'; blob(AURA[m.k], x, f - m.r * 0.6, m.r * (m.k === 'slime' ? 2.1 : 2.7) * B, (m.k === 'slime' ? 0.34 : 0.46) * fade * (1 + 0.15 * Math.sin(ph))); c.globalCompositeOperation = 'source-over'; } shade(x, f, m.r * 0.95 * B, 0.42 * fade); const dk = Math.round(m.dk || 0); spr(dk ? dim(m.k, dk) : m.k, x, f + dy, H, { sx: sx * pop, sy: sy / pop, rot, a: fade, lit, fl: m.vx > 4 && m.k !== 'hail' ? -1 : 1 });
  if (m.max && m.hp < m.max && m.k !== 'slime') { const w = m.r * 1.7, y = f - H + dy - 9; c.fillStyle = 'rgba(30,24,48,.75)'; c.beginPath(); c.roundRect(x - w / 2 - 2, y - 2, w + 4, 9, 5); c.fill(); c.fillStyle = '#8FD8FF'; c.beginPath(); c.roundRect(x - w / 2, y, w * Math.max(0.04, m.hp / m.max), 5, 3); c.fill(); }
}
function bubble(x, y, s, lim) { const z = 21 / Math.max(0.75, Math.min(1, V.k * 1.55)); c.font = `${z}px Huninn, "Noto Sans TC", "PingFang TC", sans-serif`; const w = c.measureText(s).width + z * 1.3, h = z * 1.85; x = Math.max(w / 2 + 6, Math.min(lim - w / 2 - 6, x)); const top = Math.max(6, y - h); c.fillStyle = '#FFFBF1'; c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.roundRect(x - w / 2, top, w, h, h * 0.42); c.fill(); c.stroke(); c.beginPath(); c.moveTo(x - 7, top + h - 2); c.lineTo(x, top + h + 9); c.lineTo(x + 7, top + h - 2); c.fill(); c.beginPath(); c.moveTo(x - 7, top + h); c.lineTo(x, top + h + 9); c.lineTo(x + 7, top + h); c.stroke(); c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, x, top + h / 2 + 1); }

// aim：{k, x, y, ok}＝正在瞄準要丟的地方
export function draw(S, t, dt, aim, idle) {
  const A = S.A, h = S.hero, D = S.D, st = S.L.stage, B = V.big; if (!ground || ground.stage !== st || ground.w !== A.w) paint(st, A);
  V.shake *= Math.exp(-dt * 9); look.sq = Math.max(0, look.sq - dt * 4.5); const sx0 = Math.sin(t * 71) * V.shake, sy0 = Math.cos(t * 57) * V.shake;
  c.setTransform(1, 0, 0, 1, 0, 0); const dawn = idle ? 0 : K.dawnOf(S.t, D.time); c.drawImage(K.tint(ground, dawn), 0, 0); const kd = V.k * V.dpr; c.setTransform(kd, 0, 0, kd, (V.ox + sx0) * V.dpr, (V.oy + sy0) * V.dpr);
  const x0 = -V.ox / V.k, y0 = -V.oy / V.k, x1 = x0 + V.W / V.k, y1 = y0 + V.H / V.k; SC.groundLight(c, st, (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, h.x, h.y, t);
  for (const g of glows) { c.save(); c.globalCompositeOperation = 'screen'; blob('255,226,160', g.x, g.y, g.r, g.a * 0.7); c.restore(); }
  K.ringClouds(c, A, t, dawn);
  for (const q of PUD) { q.t += dt; const u = q.t / 1.6; if (u >= 1) continue; const e = 1 - Math.pow(1 - Math.min(1, u * 4), 3); c.globalAlpha = (1 - u) * 0.6; c.fillStyle = '#4C86B8'; c.beginPath(); c.ellipse(q.x, q.y, q.r * e, q.r * 0.42 * e, 0, 0, TAU); c.fill(); c.strokeStyle = '#CFE9FF'; c.lineWidth = 3; c.beginPath(); c.ellipse(q.x, q.y, q.r * (0.3 + u * 0.9), q.r * 0.42 * (0.3 + u * 0.9), 0, 0, TAU); c.stroke(); } c.globalAlpha = 1; for (let i = PUD.length - 1; i >= 0; i--) if (PUD[i].t > 1.6) PUD.splice(i, 1);
  // 地上的提示
  for (const m of S.mobs) if (m.k === 'heat') { blob('255,140,70', m.x, m.y, D.mobs.heat.aura * 1.25, 0.6 + Math.sin(t * 5) * 0.08); c.strokeStyle = 'rgba(255,196,120,.6)'; c.lineWidth = 3; c.setLineDash([12, 10]); c.lineDashOffset = -t * 30; c.beginPath(); c.arc(m.x, m.y, D.mobs.heat.aura, 0, TAU); c.stroke(); c.setLineDash([]); }
    else if (m.k === 'swirl' || m.k === 'eye') { const R = D.mobs[m.k].reach, fa = Math.min(1, m.life); c.lineCap = 'round'; for (let i = 0; i < 9; i++) { const u = 1 - ((t * 0.8 + i / 9) % 1), a = i * 2.4 + u * 4; c.strokeStyle = m.k === 'eye' ? `rgba(206,190,255,${(1 - u) * 0.75 * fa})` : `rgba(206,255,246,${(1 - u) * 0.75 * fa})`; c.lineWidth = 3 + (1 - u) * 3; c.beginPath(); c.arc(m.x, m.y, 24 + u * (R - 24), a, a + 0.75); c.stroke(); } }
    else if (m.k === 'hail' && m.st === 'aim') { const u = 1 - m.st_t / D.mobs.hail.aim, len = D.mobs.hail.rush * D.mobs.hail.rushT; c.save(); c.translate(m.x, m.y); c.rotate(Math.atan2(m.ay, m.ax)); c.fillStyle = `rgba(190,236,255,${0.16 + u * 0.2})`; c.beginPath(); c.roundRect(0, -m.r, len, m.r * 2, m.r); c.fill(); c.fillStyle = 'rgba(230,250,255,.55)'; c.beginPath(); c.roundRect(0, -m.r, Math.max(m.r * 2, len * u), m.r * 2, m.r); c.fill(); c.restore(); }
  for (const k of S.marks) { const u = 1 - k.t / k.T; c.fillStyle = 'rgba(255,232,120,.2)'; c.strokeStyle = '#FFE98A'; c.lineWidth = 4; c.beginPath(); c.ellipse(k.x, k.y, k.r, k.r * 0.86, 0, 0, TAU); c.fill(); c.stroke(); c.fillStyle = 'rgba(255,240,160,.42)'; c.beginPath(); c.ellipse(k.x, k.y, k.r * u, k.r * 0.86 * u, 0, 0, TAU); c.fill(); }
  for (const q of S.heals) { if (!q.on) { const u = 1 - q.t / D.hero.healWarn; blob('170,245,150', q.x, q.y, 50, 0.5 + Math.sin(t * 8) * 0.2); spr('heal', q.x, q.y + 12, 18 + 20 * u); } else { blob('170,245,150', q.x, q.y, 64, 0.65); c.strokeStyle = 'rgba(200,255,180,.8)'; c.lineWidth = 3; c.beginPath(); c.ellipse(q.x, q.y + 12, 30 + Math.sin(t * 4) * 4, 13, 0, 0, TAU); c.stroke(); spr('heal', q.x, q.y + 20 + Math.sin(t * 3) * 3, 52 * B); } }
  for (const g of S.gems) { const y = g.y + Math.sin(t * 4 + g.x) * 3; shade(g.x, g.y + 12, 9, 0.25); const s = Math.min(1, g.t / 0.2); spr(g.v >= 5 ? 'g5' : 'g1', g.x, y + 13, (g.v >= 5 ? 40 : 27) * B * (0.4 + 0.6 * s)); }
  // 站著的東西照前後畫
  const L = [...S.mobs.filter((m) => m.k !== 'fog').map((m) => [m.y + m.r * 0.9, 0, m]), [h.y + 20, 1]]; L.sort((a, b) => a[0] - b[0]);
  for (const [, k, m] of L) if (!k && m.k !== 'eye') { let n = 0; for (const [, j, o] of L) if (!j && o !== m && o.y > m.y + 5 && o.y - m.y < m.r * 2.6 && Math.abs(o.x - m.x) < m.r * 1.5 && ++n > 2) break; m.dk = (m.dk || 0) + (n - (m.dk || 0)) * Math.min(1, dt * 7); }
  const inA = (p) => p.x > x0 && p.x < x1 && p.y > y0; SC.drawProps(c, [{ props: props.filter(inA) }], t, [h], 2, [x0, y0, x1, y1]);
  for (const [, k, m] of L) if (!k) mob(m, t, B); hero(S, t, B); // 他一定在最上面，被圍住也找得到
  for (const s of S.shots) spr('seed', s.x, s.y + 11, 22 * B, { rot: s.a + Math.PI / 2 });
  for (const m of S.mobs) if (m.k === 'fog') { const R = D.mobs.fog.reach, a = Math.min(1, m.t / 0.6, m.life / 0.8); for (let i = 0; i < 8; i++) { const q = i / 8 * TAU + t * 0.16; blob('228,232,246', m.x + Math.cos(q) * R * 0.5, m.y + Math.sin(q * 1.0) * R * 0.45, R * 0.72, 0.5 * a); } mob(m, t, B); }
  if (S.L.stage === 'forest' && dawn > 0.1 && !V.tier) { c.save(); c.globalAlpha = dawn; c.setTransform(V.dpr, 0, 0, V.dpr, 0, 0); SC.airLight(c, st, V.W, V.H, t); c.restore(); }
  for (const f of S.falls) { const u = 1 - f.t / D.land, M = D.mobs[f.k], e = u * u, H = M.r * 2.75 * B * (f.k === 'slime' ? 1.35 : 1); shade(f.x, f.y + M.r * 0.9, M.r * (0.4 + 0.75 * e) * 1.2, 0.2 + 0.25 * e); c.strokeStyle = `rgba(255,255,255,${0.7 - u * 0.4})`; c.lineWidth = 3; c.beginPath(); c.ellipse(f.x, f.y + M.r * 0.6, M.r * (2.4 - 1.3 * u), M.r * (1.2 - 0.6 * u), 0, 0, TAU); c.stroke(); spr(f.k, f.x, f.y + M.r * 0.9 - (1 - e) * 420, H, { sx: 0.88, sy: 1.14, a: Math.min(1, u * 4) }); }
  for (const z of zaps) { z.t -= dt; c.strokeStyle = z.his ? '#FFD08A' : '#FFF6B8'; c.lineWidth = 7 * Math.max(0.1, z.t / 0.2); c.lineJoin = 'round'; c.beginPath(); let y = z.y, x = z.x; c.moveTo(x, y); for (let i = 0; i < 7; i++) { y -= 60; x = z.x + Math.sin(i * 4.3 + z.s) * 26; c.lineTo(x, y); } c.stroke(); c.strokeStyle = '#fff'; c.lineWidth *= 0.4; c.stroke(); } zaps = zaps.filter((z) => z.t > 0);
  for (const p of P) { p.t += dt; const u = p.t / p.T; if (u >= 1) continue; c.globalAlpha = 1 - u; if (p.ring) { c.strokeStyle = p.col; c.lineWidth = 6 * (1 - u); c.beginPath(); c.ellipse(p.x, p.y, p.R * (0.3 + 0.9 * u), p.R * (0.3 + 0.9 * u) * 0.6, 0, 0, TAU); c.stroke(); } else { p.vx *= 0.95; p.vy = p.vy * 0.95 + (p.g || 300) * dt; p.x += p.vx * dt; p.y += p.vy * dt; c.fillStyle = p.col; c.beginPath(); c.arc(p.x, p.y, p.r * (1 - u * 0.6), 0, TAU); c.fill(); } } c.globalAlpha = 1; for (let i = P.length - 1; i >= 0; i--) if (P[i].t >= P[i].T) P.splice(i, 1);
  // 瞄準：不能丟的圈、落點
  if (aim) {
    const M = D.mobs[aim.k]; c.strokeStyle = 'rgba(255,196,186,.85)'; c.fillStyle = 'rgba(255,150,140,.1)'; c.lineWidth = 3; c.setLineDash([10, 9]); c.beginPath(); c.arc(h.x, h.y, D.safe, 0, TAU); c.fill(); c.stroke(); c.setLineDash([]);
    if (aim.x != null) { const r = M.aura || M.reach || (aim.k === 'cloud' ? 0 : 0); if (r) { c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 2.5; c.setLineDash([4, 8]); c.beginPath(); c.arc(aim.x, aim.y, r, 0, TAU); c.stroke(); c.setLineDash([]); } if (aim.k === 'hail') { c.strokeStyle = 'rgba(210,244,255,.7)'; c.lineWidth = 4; c.setLineDash([10, 8]); c.beginPath(); c.moveTo(aim.x, aim.y); c.lineTo(h.x, h.y); c.stroke(); c.setLineDash([]); } c.fillStyle = aim.ok ? 'rgba(255,255,255,.3)' : 'rgba(255,120,110,.35)'; c.beginPath(); c.ellipse(aim.x, aim.y + 8, M.r * 1.5, M.r * 0.8, 0, 0, TAU); c.fill(); spr(aim.k, aim.x, aim.y + M.r, M.r * 2.75 * B, { a: aim.ok ? 0.75 : 0.35 }); }
  }
  if (h.sayT > S.t && !S.over && h.say && !idle) bubble(h.x, h.y - 78 * B, h.say, A.w);
  for (const q of TX) { q.t += dt; const u = q.t / 0.9; if (u >= 1) continue; const z = q.z / Math.max(0.6, Math.min(1, V.k * 1.5)) * (q.t < 0.12 ? 0.6 + q.t / 0.12 * 0.6 : 1.2 - Math.min(0.2, (q.t - 0.12) * 1.5)); c.globalAlpha = Math.min(1, (1 - u) * 2.2); c.font = `${z}px Huninn, "Noto Sans TC", "PingFang TC", sans-serif`; c.textAlign = 'center'; c.lineJoin = 'round'; c.lineWidth = z * 0.24; c.strokeStyle = INK; const y = q.y - 46 * (1 - Math.pow(1 - u, 3)); c.strokeText(q.s, q.x, y); c.fillStyle = q.col; c.fillText(q.s, q.x, y); } c.globalAlpha = 1; for (let i = TX.length - 1; i >= 0; i--) if (TX[i].t > 0.9) TX.splice(i, 1);
  // 天氣：雨隨時間變大；最後一分鐘天色由夜轉橙，最後二十秒雨也停了＝玩家快來不及了
  c.setTransform(V.dpr, 0, 0, V.dpr, 0, 0); const left = D.time - S.t, stop = Math.max(0, Math.min(1, (22 - left) / 22)); c.fillStyle = `rgba(${Math.round(20 + 235 * dawn)},${Math.round(26 + 124 * dawn)},${Math.round(78 - 6 * dawn)},0.15)`; c.fillRect(0, 0, V.W, V.H);
  K.rain(c, V.W, V.H, t, (0.5 + 0.65 * Math.min(1, S.t / 90)) * (1 - stop), V.u);
  if (flash > 0) { flash -= dt; c.fillStyle = `rgba(255,252,220,${Math.max(0, flash) * 1.4})`; c.fillRect(0, 0, V.W, V.H); }
}
function hero(S, t, B) {
  const h = S.hero, mv = Math.hypot(h.vx, h.vy) > 25, H = 74 * B, foot = h.y + 26; let sx = 1, sy = 1, dy = 0, rot = 0; const id = S.L.id;
  if (S.over === 'win') { rot = Math.PI / 2 * Math.min(1, look.hop * 3); sy = 1 + Math.sin(t * 2.4) * 0.03; } else if (h.dashT > 0) { rot = (1 - h.dashT / 0.2) * TAU * h.face; } else if (mv) { const p = (t * 4.4) % 1, j = Math.sin(p * Math.PI), l = Math.max(0, 1 - p / 0.18); dy = -j * 11; sy = 1 + j * 0.07 - l * 0.13; sx = 1 / Math.sqrt(sy); } else { sy = 1 + Math.sin(t * 3) * 0.025; sx = 1 / Math.sqrt(sy); }
  if (look.sq > 0) { sx *= 1 + look.sq * 0.25 * Math.sin(look.sq * 9); sy *= 1 - look.sq * 0.2 * Math.sin(look.sq * 9); }
  blob('255,240,190', h.x, h.y + 8, 78 * B, 0.42); shade(h.x, foot, 24 * B); if (!S.over) { const R = 36 * B; for (const [w, col] of [[8, 'rgba(38,26,52,.75)'], [3.6, '#FFE27A']]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.ellipse(h.x, foot, R, R * 0.42, 0, 0, TAU); c.stroke(); } } if (!S.over && S.up_('ring')) { const n = 1 + S.up_('ring'); for (let i = 0; i < n; i++) { const a = h.spin + i / n * TAU; spr('acorn', h.x + Math.cos(a) * 66, h.y + Math.sin(a) * 66 + 14, 28 * B, { rot: a * 2 }); } }
  spr(id, h.x, foot + dy, H, { sx, sy, rot, fl: h.face, lit: S.t - h.lastHurt < 0.09 ? 1 : 0 });
  if (!S.over) { const w = 62, y = foot - H - 14 + Math.min(0, dy * 0.4); c.fillStyle = 'rgba(30,24,48,.8)'; c.beginPath(); c.roundRect(h.x - w / 2 - 3, y - 3, w + 6, 13, 7); c.fill(); const u = h.hp / h.max; c.fillStyle = u > 0.5 ? '#8BE07A' : u > 0.25 ? '#FFD15C' : '#FF7A66'; c.beginPath(); c.roundRect(h.x - w / 2, y, Math.max(3, w * u), 7, 4); c.fill(); }
}
// ---- 標題 ---- B＝沙沙站的地方，M＝雲裡探頭的妖怪
export function drawTitle(t, dt, B, M) { c.setTransform(V.dpr, 0, 0, V.dpr, 0, 0); K.title(c, V.W, V.H, V.dpr, t, B, M, spr, 'sasa'); }
