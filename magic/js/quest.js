// 冒險的畫面與流程：開場、對話、任務目標、村民、機關、傳送石、光點，還有「天氣停住了」的夜色和霧。任務規則在 story.js，圖在 places.js。
import { Ease, Spring } from '../../js/feel.js';
import { createStory } from './story.js?v=4';
import { PLACE, drawPond } from './places.js?v=4';
import { LAIR, CAMP, regionAt } from './world.js?v=4';
import { wear, sigil, glow, starPath, COL, ELEM, INK, TAU } from './art.js?v=4';
const $ = (s) => document.querySelector(s), hyp = Math.hypot, LIT = '#ffd98a';
export function createQuest(K) {
  const { D, W, fx, play, big, feed, FACES } = K, h = K.H.h, st = createStory(D, h), M = D.story, sq = {}, age = {}, mood = { night: 0, fog: 0, sun: 0 }; let near = null, lines = null, li = 0, after = null, clock = 0, intro = null, typed = 0, puff = null, dark = null, hush = 0, fresh = true;
  for (const n of M.npcs) sq[n.id] = new Spring(1, 300, 13); for (const n of M.nodes) if (h.nodes[n.id]) age[n.id] = 9;
  const step = () => st.step(), items = () => { const s = step(); return s && s.t === 'pick' ? s.items.map(([x, y], i) => ({ x, y, i })).filter((q) => !(h.q.got || {})[q.i]) : []; };
  const sat = (s) => s.t !== 'talk' && (s.t === 'lord' ? !!h.lords[s.id] : st.count(s) >= st.need(s));
  // 完成一步，已經做到的後面幾步也一起過
  function advance() {
    const e = st.next(); if (e.give) { if (e.give.coin) { h.coin += e.give.coin; feed(`拿到 ${e.give.coin} 顆松果`); } if (e.give.sp) { h.sp += e.give.sp; feed(`拿到 ${e.give.sp} 點技能點`); } if (e.give.sigil) K.got(e.give.sigil); }
    if (e.end) { hush = 6; play('win'); big(e.end.ri ? '霧散了' : '天亮了', e.end.name.replace('　', '：') + '　完成'); fx.light(0.8, '255,244,214'); const p = K.P(); fx.burst(p.x, p.y - 30, 26, 420, { k: 'star', s: 10, col: '#ffe48a' }); if (e.start) { const t = e.start; setTimeout(() => big(...t.name.split('　').concat('').slice(0, 2)), 3200); } }
    while (step() && sat(step())) return advance(); K.refresh(); K.save();
  }
  function check() { if (step() && sat(step())) { play('item'); feed('完成目標'); advance(); } else K.hud(); }
  function on(type, v) { st.on(type, v); if (step() && step().t !== 'talk') check(); }
  function cast(g, p) { const n = st.trigger(g.elem, p.x, p.y); if (n) { age[n.id] = 0; play(n.need === 'fire' ? 'full' : 'wind'); play('sigil'); fx.ring(n.x, n.y - 10, 150, COL[n.need], 0.7, 12); fx.burst(n.x, n.y - 80, 18, 260, { k: n.need === 'fire' ? 'star' : 'gust', s: 11, col: n.need === 'fire' ? '#ffd06a' : '#d9fff0' }); const same = M.nodes.filter((q) => q.k === n.k); feed(`${n.k === 'lampflower' ? '燈花亮了' : '風塔轉起來了'} ${same.filter((q) => h.nodes[q.id]).length}/${same.length}`); } on('cast', g.id); }
  // ── 對話 ──
  const who = (l, n) => (l === 'me' ? h.face : st.npcFace(n));
  function talk(L, n, done) { lines = L.map(([a, t]) => ({ f: who(a, n), t, npc: a === 'npc' })); li = -1; after = done; near = n; K.mode('talk'); document.body.classList.add('talking'); $('#talk').hidden = false; next(); }
  function next() { if (!lines) return; if (li >= 0 && typed < lines[li].t.length) { typed = 999; $('#talk p').textContent = lines[li].t; return; } li++; if (li >= lines.length) return close(); const l = lines[li]; typed = 0; $('#talk b').textContent = FACES[l.f]; $('#talk p').textContent = ''; $('#talk').classList.toggle('mine', !l.npc); const c = $('#talk canvas').getContext('2d'), im = K.ART['hero_' + l.f]; c.clearRect(0, 0, 240, 240); if (im) { c.save(); if (!l.npc) { c.translate(240, 0); c.scale(-1, 1); } { const g = /！|嗎|？/.test(l.t) ? 1 : 0; if (l.npc) c.drawImage(im, g * 240, 0, 240, 240, 0, 0, 240, 240); else { const k = K.look(); c.translate(120, 240); wear(c, im, l.f, g, 214, { hat: k.hat, cape: k.cape }); } } c.restore(); } const e = $('#talk canvas'); e.classList.remove('hop'); void e.offsetWidth; e.classList.add('hop'); play('tap'); if (l.npc && near) sq[near.id].kick(-5); }
  function close() { lines = null; $('#talk').hidden = true; document.body.classList.remove('talking'); K.mode('play'); const f = after; after = null; if (f) f(); }
  const quest = () => { const s = step(); return s && s.t === 'talk' ? s.at : null; };
  function press() { if (K.mode() !== 'play' || !near) return false; const s = step(); if (quest() === near.id) { talk(s.say, near, () => { play('item'); advance(); }); return true; } return false; }
  $('#b-talk').addEventListener('pointerdown', (e) => { e.preventDefault(); press(); });
  $('#talk').addEventListener('pointerdown', (e) => { e.preventDefault(); if (e.target.id === 'talk-skip') { li = lines.length; typed = 999; close(); } else next(); });
  // ── 開場 ──
  function opening(done) { K.mode('talk'); intro = { t: 0, i: 0, done }; $('#intro').hidden = false; $('#intro p').textContent = M.intro[0]; }
  function tapIntro(skip) { if (!intro || (!skip && intro.t < 0.35)) return; intro.i++; intro.t = 0; if (skip || intro.i >= M.intro.length) { const f = intro.done; intro = null; $('#intro').hidden = true; h.intro = 1; K.mode('play'); K.save(); f(); return; } play(intro.i === 2 ? 'boom' : 'tap'); const p = $('#intro p'); p.textContent = M.intro[intro.i]; p.classList.remove('on'); void p.offsetWidth; p.classList.add('on'); }
  $('#intro').addEventListener('pointerdown', (e) => { e.preventDefault(); tapIntro(e.target.id === 'intro-skip'); });
  function drawIntro(dt) {
    intro.t += dt; const e = $('#intro canvas'), w = (e.width = innerWidth * 2), H = (e.height = innerHeight * 2), c = e.getContext('2d'), i = intro.i, t = intro.t, g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#1b1740'); g.addColorStop(0.7, '#3d3a72'); g.addColorStop(1, '#6a5b8e'); c.fillStyle = g; c.fillRect(0, 0, w, H); const S = Math.min(w, H), cx = w / 2, cy = H * 0.36, R = S * 0.25;
    c.fillStyle = '#fff'; for (let k = 0; k < 70; k++) { c.globalAlpha = 0.3 + 0.5 * Math.abs(Math.sin(clock * 1.3 + k)); c.fillRect((k * 397) % w, (k * 173) % (H * 0.7), 3 + (k % 3), 3 + (k % 3)); } c.globalAlpha = 1;
    c.fillStyle = '#2a2550'; for (const [y, a, b] of [[0.78, 1.1, 40], [0.86, 2.3, 26]]) { c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= w; x += 20) c.lineTo(x, H * y + Math.sin(x / S * 4 * a + b) * S * 0.04 + Math.sin(x / S * 11 + b) * S * 0.012); c.lineTo(w, H); c.fill(); c.fillStyle = '#1d1a3c'; }
    const seq = ['ring', 'ring', 'triangle', 'tridown', 'star'], split = i < 2 ? 0 : i === 2 ? Ease.outBack(Math.min(1, t * 1.6)) * 0.16 : 0.16 + Ease.inCubic(Math.min(1, t / 1.5)) * (i > 3 ? 1 : 1); const fall = i > 3 ? 1.16 : split;
    if (i < 4) for (let q = 0; q < 4; q++) { const a = q * TAU / 4 + TAU / 8, dx = Math.cos(a), dy = Math.sin(a), f = Math.max(0, fall - 0.16), tx = [0.86, 0.14, 0.32, 0.68][q] * w, x = cx + dx * R * Math.min(fall, 0.16) * 1.4, y = cy + dy * R * Math.min(fall, 0.16) * 1.4, X = x + (tx - x) * f, Y = y + (H * 0.8 - y) * f, k = 1 - f * 0.82; c.save(); c.translate(X, Y); c.rotate(f * (q % 2 ? 2 : -2)); c.scale(k, k); glow(c, 0, 0, R * 1.5, ['#8fdcff', '#8ff0c8', '#ffe48a', '#d9c8ff'][q], i < 2 ? 0.16 : 0.34); c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, R * 1.7, a - TAU / 8, a + TAU / 8); c.closePath(); if (fall > 0) c.clip(); if (fall > 0 || !q) sigil(c, seq, R, i < 3 ? '#ffe9a8' : ['#8fdcff', '#8ff0c8', '#ffe48a', '#d9c8ff'][q], { spin: i < 2 ? clock * 0.25 : 0, grow: i ? 1 : Math.min(1, t / 1.6), lw: S * 0.008 }); c.restore(); }
    if (i === 2 && t < 0.4) { c.fillStyle = `rgba(255,250,230,${(0.4 - t) * 2})`; c.fillRect(0, 0, w, H); }
    if (i > 3) { const im = K.ART['hero_' + h.face], z = S * 0.42; if (im) { glow(c, cx, H * 0.62, z, '#ff9a4c', 0.4); c.drawImage(im, 480, 0, 240, 240, cx - z / 2, H * 0.68 - z * Ease.outBack(Math.min(1, t * 2)), z, z); } }
  }
  // ── 目標在哪 ──
  function target(p) {
    const s = step(); if (!s || !p) return null; const w = st.where(p); if (w) return w; if (s.t === 'lord') return LAIR[s.id]; const cl = (L) => L.sort((a, b) => hyp(a.x - p.x, a.y - p.y) - hyp(b.x - p.x, b.y - p.y))[0], up = (k) => !(K.sim().packs && K.sim().packs[k.id].wait > 0);
    if (s.t === 'elite') { const ri = s.ri === undefined ? st.chap().ri : s.ri; return cl(W.packs.filter((k) => k.camp && k.ri === ri && up(k))) || cl(W.packs.filter((k) => k.camp && k.ri === ri)); }
    return cl(W.packs.filter((k) => k.lv <= Math.min(2, h.lv) && up(k))) || null;
  }
  function goalText() { const s = step(), c = st.chap(); if (!s) return null; const n = st.need(s), k = s.t === 'lord' ? 0 : st.count(s); return [c.name.split('　')[0], s.goal + (n > 1 ? `（${Math.min(k, n)}/${n}）` : '')]; }
  // ── 每一幀 ──
  function update(dt, p, region) {
    clock += dt; hush -= dt; for (const k in sq) sq[k].step(dt); for (const k in age) age[k] += dt; if (intro) { drawIntro(dt); return; }
    if (lines) { p.safe = Math.max(p.safe, 0.4); if (typed < lines[li].t.length) { typed += dt * 34; $('#talk p').textContent = lines[li].t.slice(0, Math.ceil(typed)); } }
    else { near = null; let d0 = 92; for (const n of M.npcs) { const d = hyp(n.x - p.x, n.y - p.y); if (d < d0) { d0 = d; near = n; } } }
    const can = K.mode() === 'play' && near && quest() === near.id && p.hp > 0; if ($('#b-talk').hidden === !!can) { $('#b-talk').hidden = !can; if (can) $('#b-talk span').textContent = `跟${FACES[st.npcFace(near)]}說話`; }
    if (p.hp > 0 && K.mode() === 'play') {
      for (const q of items()) if (hyp(q.x - p.x, q.y - p.y) < 52) { play('item'); fx.burst(q.x, q.y - 20, 10, 190, { k: 'star', s: 8, col: LIT }); on('pick', q.i); break; }
      for (const q of W.shards) if (!h.shards[q.id] && hyp(q.x - p.x, q.y - p.y) < 50) { h.shards[q.id] = 1; const n = Object.keys(h.shards).length; play('full'); h.coin += 8; fx.burst(q.x, q.y - 24, 12, 210, { k: 'mote', s: 7, col: '#bfe9ff' }); if (n % 6) feed(`天氣光點 ${n}/${W.shards.length}，再 ${6 - n % 6} 個換技能點`); else { h.sp++; big('光點湊滿 6 個', '拿到 1 點技能點'); } K.refresh(); K.save(); }
      for (const w of M.way) if (!h.way[w.id] && hyp(w.x - p.x, w.y - p.y) < 115) { h.way[w.id] = 1; age[w.id] = 0; play('sigil'); fx.ring(w.x, w.y, 110, '#8fdcff', 0.7, 10); big(w.name, '傳送石亮了，打開地圖就能傳過來'); K.save(); }
    }
    const r = region === 9 ? 9 : regionAt(p.x, p.y), lamps = M.nodes.filter((n) => n.need === 'fire' && h.nodes[n.id]).length, tow = M.nodes.filter((n) => n.need === 'wind' && h.nodes[n.id]).length, k = fresh ? 1 : 1 - Math.exp(-dt * 1.3), T = { night: !st.cleared(0) ? (r === 9 ? 0.55 : r === 0 ? 1 - lamps * 0.17 : 0) : 0, fog: r === 1 && !st.cleared(1) ? 1 - tow * 0.2 : 0, sun: r === 0 || r === 9 ? (st.cleared(0) ? 1 : 0) : r === 1 && st.cleared(1) ? 1 : 0 }; for (const z in T) mood[z] += (T[z] - mood[z]) * k; fresh = false;
  }
  // ── 畫在世界裡 ──
  const NODE = Object.fromEntries(M.nodes.map((n) => [n.id, n]));
  function ground(c, on) { for (const o of M.ponds) if (on(o.x, o.y, o.r + 60)) drawPond(c, o, clock); }
  function prop(c, p) { if (!PLACE[p.k]) return false; if (p.node) { const n = NODE[p.node]; PLACE[p.k](c, p, !!h.nodes[p.node], clock, age[p.node] ?? 9); if (!h.nodes[p.node]) sign(c, n.x, n.y - 134 - (p.k === 'windtower' ? 86 : 0), n.need); } else PLACE[p.k](c, p); return true; }
  function sign(c, x, y, el) { const g = D.sigils.find((s) => s.id === (el === 'fire' ? 'fire1' : 'wind1')); c.save(); c.translate(x, y + Math.sin(clock * 3) * 4); c.fillStyle = '#fffaf1'; c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, 21, 0, TAU); c.fill(); c.stroke(); sigil(c, g.seq, 11, COL[el], { deco: false, glow: false, lw: 4, grow: Math.min(1, (clock % 2) / 1.2) }); c.restore(); }
  function list(L, on, c, hero, bubble, shadow) {
    const t = quest(), p = K.P(); for (const o of M.land) if (!o.r && on(o.x, o.y, 220)) L.push([o.y, () => PLACE[o.k](c, o)]);
    for (const o of M.way) if (on(o.x, o.y)) L.push([o.y, () => { shadow(o.x, o.y, 36); PLACE.way(c, o, !!h.way[o.id], clock); }]); for (const o of W.shards) if (!h.shards[o.id] && on(o.x, o.y)) L.push([o.y, () => { shadow(o.x, o.y, 9, 0.2); PLACE.shard(c, o, 1, clock); }]); for (const o of items()) if (on(o.x, o.y)) L.push([o.y, () => { shadow(o.x, o.y, 22); PLACE.crate(c, o, 1, clock); }]);
    for (const n of M.npcs) if (on(n.x, n.y)) L.push([n.y, () => { const cl = p && hyp(p.x - n.x, p.y - n.y) < 92, q = Math.max(0.6, Math.min(1.4, sq[n.id].value)), br = 1 + Math.sin(clock * 2.3 + n.x) * 0.02; shadow(n.x, n.y, 20); c.save(); c.translate(n.x, n.y); c.scale((p && p.x > n.x ? -1 : 1) * (2 - q), br * q); hero(c, st.npcFace(n), cl ? 1 : 0, 66); c.restore(); if (t === n.id) mark(c, n.x, n.y - 92); else if (cl && K.mode() === 'play' && hush <= 0) bubble(n.idle[st.cleared(n.id === 'station' || n.id === 'stall' ? 1 : 0) ? 1 : 0], n.x, n.y - 74); }]);
  }
  function mark(c, x, y) { c.save(); c.translate(x, y - Math.abs(Math.sin(clock * 3.2)) * 9); glow(c, 0, 0, 44, '#ffd23c', 0.6); c.fillStyle = '#ffd23c'; c.strokeStyle = INK; c.lineWidth = 3; c.lineJoin = 'round'; c.beginPath(); starPath(c, 0, 0, 16, 5, 0.52); c.fill(); c.stroke(); c.restore(); }
  // ── 天氣停住了：夜色與霧（畫面座標） ──
  function weather(c, vw, vh, X, Y, Z, p) {
    const [px, py] = [X(p.x), Y(p.y) - 20], big = Math.max(vw, vh);
    // 夜色：先在小畫布畫好「哪裡亮」，再整張乘上去，亮的地方顏色才不會洗白
    if (mood.night > 0.02) { const a = mood.night, k = 0.25, w = Math.ceil(vw * k), h2 = Math.ceil(vh * k); if (!dark) dark = document.createElement('canvas'); if (dark.width !== w || dark.height !== h2) { dark.width = w; dark.height = h2; } const q = dark.getContext('2d'), m = (v) => Math.round(255 + (v - 255) * a * 0.86); q.globalCompositeOperation = 'source-over'; q.fillStyle = `rgb(${m(74)},${m(82)},${m(168)})`; q.fillRect(0, 0, w, h2); q.globalCompositeOperation = 'lighter';
      const L = [[p.x, p.y - 20, 250, '#ffe9b8', 0.62], [CAMP.x, CAMP.y - 14, 400, '#ffc890', 1], [M.land[0].x, M.land[0].y - 130, 360, '#ffe0a0', 0.7]]; for (const n of M.nodes) if (n.need === 'fire' && h.nodes[n.id]) L.push([n.x, n.y - 60, 440, '#ffe0a0', 1]); for (const n of M.npcs) L.push([n.x, n.y - 30, 190, '#ffe9b8', 0.7]); for (const n of W.shards) if (!h.shards[n.id]) L.push([n.x, n.y - 24, 90, '#bfe9ff', 0.6]); for (const b of K.sim().S.bolts) L.push([b.x, b.y, 170, '#ffe9b8', 0.7]);
      for (const [x, y, r, col, u] of L) { const sx = X(x) * k, sy = Y(y) * k, z = r * Z * k; if (sx > -z && sx < w + z && sy > -z && sy < h2 + z) glow(q, sx, sy, z, col, u * a); } c.save(); c.globalCompositeOperation = 'multiply'; c.imageSmoothingEnabled = true; c.drawImage(dark, 0, 0, vw, vh); c.restore(); }
    if (mood.fog > 0.02) { const a = mood.fog, g = c.createRadialGradient(px, py, 120 * Z, px, py, Math.max(330 * Z, big * 0.52)); g.addColorStop(0, 'rgba(226,238,240,0)'); g.addColorStop(0.55, `rgba(222,235,238,${0.42 * a})`); g.addColorStop(1, `rgba(216,230,236,${0.9 * a})`); c.fillStyle = g; c.fillRect(0, 0, vw, vh); if (!puff) { puff = document.createElement('canvas'); puff.width = puff.height = 256; const q = puff.getContext('2d'), rg = q.createRadialGradient(128, 128, 0, 128, 128, 128); rg.addColorStop(0, 'rgba(240,248,250,.8)'); rg.addColorStop(1, 'rgba(240,248,250,0)'); q.fillStyle = rg; q.fillRect(0, 0, 256, 256); } c.save(); for (let i = 0; i < 7; i++) { const w = 460 * Z, x = ((i * 311 + clock * (16 + i * 4) - p.x * 0.35 * Z) % (vw + w) + vw + w) % (vw + w) - w / 2, y = ((i * 197 - p.y * 0.35 * Z) % (vh + 200) + vh + 200) % (vh + 200) - 100, d = Math.min(1, hyp(x - px, y - py) / (330 * Z)); c.globalAlpha = 0.5 * a * d * d; c.drawImage(puff, x - w / 2, y - w * 0.2, w, w * 0.4); } c.restore(); }
    if (mood.sun > 0.02) { const a = mood.sun; c.save(); c.globalCompositeOperation = 'soft-light'; c.fillStyle = `rgba(255,232,170,${0.34 * a})`; c.fillRect(0, 0, vw, vh); c.globalCompositeOperation = 'lighter'; c.translate(vw * 0.1, -20); c.rotate(-0.42); for (let i = 0; i < 4; i++) { const w = 60 + i * 26, x = i * vw * 0.3 + Math.sin(clock * 0.3 + i) * 18, g = c.createLinearGradient(0, 0, 0, vh * 1.2), k = 0.09 * a * (0.7 + 0.3 * Math.sin(clock * 0.6 + i * 2)); g.addColorStop(0, `rgba(255,240,190,${k})`); g.addColorStop(1, 'rgba(255,240,190,0)'); c.fillStyle = g; c.fillRect(x, 0, w, vh * 1.3); } c.restore(); }
  }
  // ── 任務頁 ──
  function page(b, el) { M.chapters.map((c, i) => [c, i]).reverse().forEach(([c, i]) => { if (i > h.q.c) { if (i < 2) b.append(el('h3', 'sz', c.name + '（還沒開始）')); return; } b.append(el('h3', 'sz', c.name + (st.done(c.id) ? '　✓' : ''))); const l = el('ol', 'qs'); c.steps.forEach((s, j) => { const old = i < h.q.c || j < h.q.s; if (!old && j > h.q.s) return; l.append(el('li', old ? 'ok' : 'now', old ? s.goal : goalText()[1])); }); b.append(l); }); b.append(el('p', 'hint', `天氣光點 ${Object.keys(h.shards).length}/${W.shards.length}，每 6 個換 1 點技能點。點過的傳送石可以在「地圖」傳送。`)); if (!step()) b.append(el('p', 'hint', '目前的故事都走完了。剩下兩塊碎片的故事之後會接著做。')); }
  return { st, on, cast, press, next, target: () => target(K.P()), goalText, update, ground, prop, list, weather, page, check, opening, tapIntro, mood, get talking() { return !!lines; }, get intro() { return !!intro; }, near: () => near, step,
    tapAt(x, y) { return near && quest() === near.id && hyp(near.x - x, near.y - 30 - y) < 50 && press(); },
    start(room) { const go = () => { const c = st.chap(); if (c) big(...c.name.split('　').concat('').slice(0, 2)); check(); }; if (!h.intro && !room) opening(go); else go(); },
    travel(id) { const w = M.way.find((q) => q.id === id), p = K.P(); if (!h.way[id] || p.hp <= 0) return false; if (K.sim().S.enemies.some((e) => e.aggro && hyp(e.x - p.x, e.y - p.y) < 600)) { K.msg('打完眼前的怪再傳送'); return false; } p.x = w.x; p.y = w.y + 46; fx.ring(p.x, p.y, 110, '#8fdcff', 0.6, 12); fx.burst(p.x, p.y - 20, 16, 240, { k: 'mote', s: 6, col: '#8fdcff' }); play('light'); return true; } };
}
