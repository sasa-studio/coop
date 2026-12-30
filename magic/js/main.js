// 沙沙魔法陣：畫面、操作、流程。戰鬥規則在 sim.js，成長與掉寶在 hero.js，畫陣在 pad.js，數值在 data/game.json。
import '../../mini/compat.js';
import { Ease, Spring } from '../../js/feel.js';
import { makeShapes } from './shapes.js';
import { makeGrammar } from './grammar.js';
import { makeWorld, regionAt, LAIR, CAMP, SIZE } from './world.js';
import { createSim } from './sim.js';
import { createHero, newHero } from './hero.js';
import { createPad } from './pad.js';
import { createFx } from './fx.js';
import { createGround, drawProp, glow, sigil, sigilIcon, wand, hat, cape, gearArt, COL, INK, TAU } from './art.js';
import { play, music, unlock } from './audio.js';
import { createUi } from './ui.js';
import { hostRoom, joinRoom } from './net.js';

const $ = (s) => document.querySelector(s), here = (p) => new URL(p, import.meta.url).href, QS = new URLSearchParams(location.search), hyp = Math.hypot, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const FACES = { sasa: '沙沙', hulu: '呼嚕', mimi: '米米', guadi: '呱滴', gaga: '嘎嘎', shaishai: '曬曬', shishi: '石石' }, SAVE = 'sasa-magic-v1';
const count = (code) => { if (navigator.webdriver) return; import('../../mini/rally.js').then((m) => m.logPlay(code)).catch(() => {}); };
const cv = $('#cv'), c = cv.getContext('2d'), fx = createFx(matchMedia('(pointer:coarse)').matches ? 230 : 380), ART = {};
const cards = []; // 新陣圖的說明卡：等玩家畫完、連線時等身邊沒有怪才跳出來
let D, W, H, sim, pad, grammar, ui, ground, room = null, mode = 'title', me = 'me', vw = 1, vh = 1, dpr = 1, Z = 1, clock = 0, last = 0, slow = 1, stop = 0, saveT = 0, queued = null, boltT = 0, region = -1, bossE = null, target = null;
const cam = { x: CAMP.x, y: CAMP.y }, cds = {}, loot = [], look = new Map(), joy = { id: null, x: 0, y: 0, dx: 0, dy: 0 }, keys = new Set(), draw = { id: null }; let touch = matchMedia('(pointer:coarse)').matches;
const SG = {}, P = () => sim.S.players.get(me);

function resize() { vw = innerWidth; vh = innerHeight; dpr = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr); const z = clamp(Math.sqrt(vw * vh) / 730, 0.72, 1.5); if (!ground || Math.abs(z - Z) > 0.05) ground = createGround(ART, D, z * dpr); Z = z; if (pad) pad.moveDemo(...demoSpot()); }
const demoSpot = () => [vw * (vw > vh ? 0.62 : 0.55), vh * (vw > vh ? 0.5 : 0.52), Math.min(vw, vh) * 0.19];
const toWorld = (x, y) => [cam.x + (x - vw / 2) / Z, cam.y + (y - vh / 2) / Z];
function save() { if (mode === 'title' || !H) return; try { H.h.potions = Math.max(0, H.h.potions); localStorage.setItem(SAVE, JSON.stringify(H.h)); } catch { /* 無痕模式 */ } }
function load() { try { const h = JSON.parse(localStorage.getItem(SAVE)); return h && h.v === 1 ? { ...newHero(), ...h } : null; } catch { return null; } }
function msg(t) { const e = $('#msg'); e.textContent = t; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); }
function big(t, s = '') { const e = $('#big'); e.children[0].textContent = t; e.children[1].textContent = s; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); }
function feed(t) { const d = document.createElement('div'); d.textContent = t; $('#feed').prepend(d); setTimeout(() => d.remove(), 3000); while ($('#feed').children.length > 4) $('#feed').lastChild.remove(); }
function show(id) { for (const s of document.querySelectorAll('.sheet')) s.classList.toggle('on', s.id === id); }
function refresh() { const st = H.stats(); sim.setStats(me, st); grammar.know(Object.keys(H.h.sigils)); ui.hud(); sendLook(); }
const myLook = () => ({ face: H.h.face, wand: H.h.wear.wand ? [H.h.wear.wand.id, H.h.wear.wand.rar] : ['twig', 0], hat: H.h.wear.hat ? H.h.wear.hat.id : null, cape: H.h.wear.cape ? H.h.wear.cape.id : null, lv: H.h.lv });
function sendLook() { const p = P(); if (p) p.look = myLook(); if (room) room.look(myLook()); }

// ───── 放魔法 ─────
function tryCast(g, o) {
  const p = P(); if (!p || p.hp <= 0 || mode !== 'play') return;
  if (g.id === 'bolt') { if (boltT > 0) return; boltT = 0.17; return fire(g, o); }
  const left = cds[g.id] || 0; if (left > 0) { if (g.tier < 2) return tryCast(SG.bolt, o); if (left < 3) { queued = { g, o, t: left }; msg(`「${g.name}」充能好就會放出去`); } else { msg(`「${g.name}」還要充能 ${Math.ceil(left)} 秒`); } play('wait'); return; }
  fire(g, o);
}
function fire(g, o) {
  const p = P(), a = { q: o.q, dx: o.dx, dy: o.dy }; if (g.tier >= 2 && o.at) { const w = toWorld(...o.at); a.x = w[0]; a.y = w[1]; }
  sim.cast(me, g.id, a); if (g.cd) cds[g.id] = g.cd * p.st.cdMul; const v = viewOf(me); v.swing = 1; v.sq.kick(g.tier > 1 ? -5 : -2.5); if (o.dx) v.dir = Math.sign(o.dx) || v.dir;
  if (o.q > 0.72 && g.id !== 'bolt') fx.num(p.x, p.y - 84, '漂亮', '#ffe48a'); H.h.first[g.id] = (H.h.first[g.id] || 0) + 1; goals('sigil', g.id); if (!H.h.first.any) { H.h.first.any = 1; }
}
function dodge() { if (mode !== 'play') return; if (sim.dodge(me)) { play('dodge'); viewOf(me).sq.kick(6); } }
function potion() { const p = P(); if (mode !== 'play' || !p || p.hp <= 0) return; if (H.h.potions <= 0) return msg('藥水喝完了，回營地會補滿'); if (p.hp >= p.st.maxhp) return msg('現在血是滿的'); H.h.potions--; sim.heal(me, p.st.maxhp * D.player.potionHeal); play('life'); ui.hud(); }

// ───── 操作 ─────
const inJoy = (x, y) => { const s = document.body.classList.contains('swap') ? vw - x : x; return s < Math.min(vw * 0.42, 260) && y > vh * 0.46; };
cv.addEventListener('pointerdown', (e) => { e.preventDefault(); unlock(); if (mode !== 'play') return; touch = e.pointerType !== 'mouse'; if (e.button === 2) return dodge(); const x = e.clientX, y = e.clientY; try { cv.setPointerCapture(e.pointerId); } catch { /* 舊瀏覽器 */ } if (touch && joy.id === null && inJoy(x, y) && !(pad.comp && hyp(x - pad.comp.cx, y - pad.comp.cy) < pad.comp.R * 1.25)) { Object.assign(joy, { id: e.pointerId, x, y, dx: 0, dy: 0 }); return; } if (draw.id !== null) return; draw.id = e.pointerId; pad.down([x, y]); });
cv.addEventListener('pointermove', (e) => { if (e.pointerId === joy.id) { let dx = e.clientX - joy.x, dy = e.clientY - joy.y; const d = hyp(dx, dy), M = 46; if (d > M * 1.5) { joy.x += dx / d * (d - M * 1.5); joy.y += dy / d * (d - M * 1.5); dx = e.clientX - joy.x; dy = e.clientY - joy.y; } const k = hyp(dx, dy); joy.dx = k < 7 ? 0 : dx / Math.max(M, k); joy.dy = k < 7 ? 0 : dy / Math.max(M, k); return; } if (e.pointerId !== draw.id) return; const L = e.getCoalescedEvents ? e.getCoalescedEvents() : []; for (const q of L.length ? L : [e]) pad.move([q.clientX, q.clientY]); });
const up = (e) => { if (e.pointerId === joy.id) { joy.id = null; joy.dx = joy.dy = 0; } if (e.pointerId === draw.id) { draw.id = null; if (mode === 'play') pad.up(); else pad.clear(); } };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); for (const t of ['touchstart', 'touchmove']) cv.addEventListener(t, (e) => e.preventDefault(), { passive: false }); addEventListener('contextmenu', (e) => e.preventDefault());
const KEY = { KeyW: 'u', ArrowUp: 'u', KeyS: 'd', ArrowDown: 'd', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' };
addEventListener('keydown', (e) => { if (e.target.tagName === 'INPUT') return; if (KEY[e.code]) { keys.add(KEY[e.code]); touch = false; if (mode === 'play') e.preventDefault(); } if (e.repeat) return; if (e.code === 'Space' && mode === 'play') { e.preventDefault(); dodge(); } if (e.code === 'KeyQ' || e.code === 'KeyE') potion(); if (e.code === 'KeyB' || e.code === 'Escape' || e.code === 'Tab') { if (mode === 'play') { e.preventDefault(); openPanel(); } else if (mode === 'panel') closePanel(); } });
addEventListener('keyup', (e) => keys.delete(KEY[e.code])); addEventListener('blur', () => { keys.clear(); });
$('#b-dodge').addEventListener('pointerdown', (e) => { e.preventDefault(); unlock(); dodge(); }); $('#b-pot').addEventListener('pointerdown', (e) => { e.preventDefault(); potion(); });
function openPanel(t) { if (mode !== 'play') return; mode = 'panel'; pad.clear(); joy.id = null; joy.dx = joy.dy = 0; keys.clear(); play('tap'); ui.open(t); show('panel'); }
function closePanel() { mode = 'play'; last = 0; show(''); play('tap'); refresh(); save(); }
$('#b-menu').onclick = () => openPanel(); $('#mini').onclick = () => openPanel('map'); $('#b-close').onclick = closePanel;

// ───── 任務 ─────
function goals(kind, v) { const g = D.goals[H.h.goal]; if (!g) return; let ok = false; if (g.id === 'kill') ok = H.h.kills >= g.n; if (g.id === 'level') ok = H.h.lv >= g.n; if (g.id === 'sigil') ok = (H.h.first[g.want] || 0) > 0; if (g.id === 'lord') ok = !!H.h.lords[g.want]; if (!ok) return; H.h.goal++; feed('完成目標'); play('item'); goals(); ui.hud(); }
function goalAt() { const g = D.goals[H.h.goal]; if (!g) return null; if (g.id === 'lord') return LAIR[g.want]; if (g.id === 'sigil' && !H.h.sigils[g.want]) return g.want === 'fire2' ? LAIR.kslime : null; if (H.h.kills < 12) { const p = P(); let b = null, bd = 1e9; for (const k of W.packs) { if (k.lv > 2 || (sim.packs && sim.packs[k.id].wait > 0)) continue; const d = hyp(k.x - p.x, k.y - p.y); if (d < bd) { bd = d; b = k; } } return b; } return null; }

// ───── 發生的事 ─────
const viewOf = (id) => { if (!look.has(id)) look.set(id, { sq: new Spring(1, 320, 14), dir: 1, swing: 0, walk: 0, x: 0, y: 0, born: clock }); return look.get(id); };
function got(id) { const r = H.learn(id), g = SG[id]; if (r.coin) return feed(`「${g.name}」已經滿級，換成 ${r.coin} 顆松果`); if (r.isNew) { play('sigil'); refresh(); feed(`拿到新的魔法陣：${g.name}`); cards.push(g); } else { play('item'); feed(`${g.name} 升到 ${r.lv} 級`); refresh(); } }
function pick(l) { if (l.t === 'coin') { H.h.coin += l.n; play('coin'); fx.num(l.x, l.y - 20, '+' + l.n, '#ffd98a'); } if (l.t === 'heal') { sim.heal(me, P().st.maxhp * 0.18); play('life'); } if (l.t === 'sigil') got(l.sid); if (l.t === 'gear') { const on = H.take(l.it); play('item'); feed((on ? '穿上' : '撿到') + `${D.rarity[l.it.rar].name}的${l.it.name}`); refresh(); if (!on && H.score(l.it) > H.score(H.h.wear[l.it.slot])) ui.dot('gear', true); } ui.hud(); }
function drop(L, x, y) { L.forEach((d, i) => { const a = i / L.length * TAU + 0.6, k = L.length > 1 ? 46 : 14; loot.push({ ...d, x, y, tx: x + Math.cos(a) * k, ty: y + Math.sin(a) * k * 0.8, sx: x, sy: y, a: 0, id: Math.random() }); }); while (loot.length > 60) loot.shift(); }
function onEv(v) {
  const e = v.e, mine = v.id === me, p = v.id !== undefined && sim.S.players.get(v.id), near = (x, y, r = 900) => hyp(x - cam.x, y - cam.y) < r;
  switch (v.type) {
    case 'spawn': look.delete('e' + e.id); break;
    case 'hit': if (!near(e.x, e.y)) break; viewOf('e' + e.id).sq.kick(v.dot ? -2 : -6); if (!v.dot) play(v.crit ? 'crit' : 'hit'); fx.num(e.x, e.y - e.size * 0.75, String(v.n), v.crit ? '#ffd23c' : v.elem ? COL[v.elem] : '#fff', v.crit); if (!v.dot) fx.burst(e.x, e.y - e.size * 0.35, v.crit ? 6 : 3, 170, { k: 'spark', s: 8, col: v.elem ? COL[v.elem] : '#fff' }); if (v.crit && !room) stop = 0.035; break;
    case 'kill': {
      const s = e.size; play('die'); fx.burst(v.x, v.y - s * 0.4, e.lord ? 26 : 9, e.lord ? 420 : 170, { k: 'puff', col: '#fffaf1', s: s * 0.1 }); fx.burst(v.x, v.y - s * 0.4, e.lord ? 24 : 4, e.lord ? 480 : 210, { k: 'star', col: '#ffd23c', s: 8, g: 300, up: 80 }); look.delete('e' + e.id); if (!near(v.x, v.y, 1000)) break;
      const n = H.gain(e.xp); if (e.lord || e.elite) fx.num(v.x, v.y - s - 6, `+${Math.round(e.xp)} 經驗`, '#aee6ff'); drop(H.loot(e, regionAt(v.x, v.y)), v.x, v.y);
      if (e.lord) { H.h.lords[e.kind] = (H.h.lords[e.kind] || 0) + 1; play('win'); fx.kick(16); fx.light(0.6); big(`打倒${e.b.name}`, e.world ? '世界王倒下了，天氣放晴' : '大王掉了好東西'); if (!room) stop = 0.16; if (e.world) count('magicend'); }
      if (n) { play('level'); big(`升到 ${H.h.lv} 級`, '拿到 1 點技能點，打開背包就能用'); const q = P(); fx.ring(q.x, q.y, 130, '#ffe48a', 0.6, 14); fx.burst(q.x, q.y - 30, 14, 240, { k: 'star', s: 9, col: '#ffe48a' }); refresh(); sim.heal(me, 9999); ui.dot('skill', true); } goals(); ui.hud(); save(); break;
    }
    case 'cast': { const g = SG[v.sigil]; if (!near(v.x, v.y)) break; play(g.id === 'bolt' ? 'bolt' : g.elem); if (g.tier > 1) play('big_cast'); if (!mine && p) { viewOf(v.id).swing = 1; } if (g.tier > 1) fx.circle(g, v.x, v.y, v.r); if (v.again) fx.num(p.x, p.y - 84, '殘影', '#d9c8ff'); if (g.id === 'wind1') { fx.wind(p.x, p.y - 10, v.r); fx.kick(4); } if (g.id === 'meteor') { fx.fall(v.x, v.y, g.delay, true, '#ff8a4c'); } if (g.tier === 3) { fx.light(0.35, '255,240,200'); fx.kick(6); } break; }
    case 'heal': if (p) { fx.num(p.x, p.y - 70, '+' + v.n, '#8fe39a'); if (v.n > 3) fx.burst(p.x, p.y - 30, 4, 70, { k: 'heart', s: 8, col: '#ff9fb8', up: 60 }); } break;
    case 'shield': fx.ring(p.x, p.y - 20, 60, '#9fdcff', 0.5, 9); break;
    case 'block': play('block'); fx.burst(p.x, p.y - 24, 4, 140, { k: 'spark', s: 8, col: '#bfe9ff' }); break;
    case 'zap': fx.zig(v.x, v.y, v.x2, v.y2, 7, '#ffe680'); break;
    case 'boom': if (near(v.x, v.y)) { fx.boom(v.x, v.y, v.r, v.elem, v.small, v.big); play(v.big ? 'big' : v.elem === 'ice' ? 'ice' : 'boom'); fx.kick(v.big ? 16 : v.small ? 3 : 7); if (v.big) fx.light(0.6, '255,190,120'); } break;
    case 'strike': if (near(v.x, v.y)) { fx.strike(v.x, v.y, v.big, v.foe); play('strike'); fx.kick(4); if (v.big) fx.light(0.12); } break;
    case 'star': fx.fall(v.x, v.y, 0.32, false, '#ffe48a'); break;
    case 'slam': fx.ring(v.x, v.y, v.r, '#ff9a7a', 0.4, 12); fx.burst(v.x, v.y, 12, v.r * 2.2, { k: 'puff', s: 8, col: '#e8dcc8' }); play('boom'); fx.kick(6); break;
    case 'puff': fx.burst(v.x, v.y, 3, 60, { k: 'smoke', s: 6, col: '#fff' }); break;
    case 'poof': fx.burst(e.x, e.y - 20, 6, 120, { k: 'puff', s: 7, col: '#fffaf1' }); break;
    case 'dash': viewOf('e' + e.id).sq.kick(5); break; case 'cast_e': viewOf('e' + e.id).sq.kick(-4); break; case 'wind': if (near(e.x, e.y, 500)) play('warn'); break;
    case 'shot': viewOf('e' + e.id).sq.kick(4); break;
    case 'ouch': fx.num(p.x, p.y - 66, '-' + v.n, '#ff8a7a', mine); viewOf(v.id).sq.kick(-8); if (mine) { play('ouch'); fx.kick(9); fx.light(0.4, '228,87,61'); try { navigator.vibrate && navigator.vibrate(45); } catch { /* 不支援 */ } } break;
    case 'evade': if (mine) { play('evade'); fx.num(p.x, p.y - 72, '閃過', '#bff5d8'); } break;
    case 'dodge': fx.burst(v.x, v.y - 6, 5, 90, { k: 'puff', s: 6, col: '#fffaf1' }); if (!mine && p) viewOf(v.id).sq.kick(6); break;
    case 'down': if (mine) { play('down'); const l = Math.round(H.h.coin * 0.1); H.h.coin -= l; big('倒下了', l ? `掉了 ${l} 顆松果，裝備和陣圖都還在` : '裝備和陣圖都還在，馬上回營地'); pad.clear(); } break;
    case 'back': if (mine) { H.h.potions = D.player.potions; msg('回到營地了，血和藥水都補滿'); cam.x = CAMP.x; cam.y = CAMP.y; } break;
    case 'lordWake': if (near(e.x, e.y, 700)) { bossE = e.id; big(e.b.name, `${e.lv} 級${e.world ? '　世界王' : '　區域大王'}`); play('roar'); fx.kick(10); } break;
    case 'rage': big(v.ph > 1 ? '快撐不住了' : `${e.b.name}生氣了`); play('roar'); fx.kick(9); break;
    case 'leash': if (e.id === bossE) bossE = null; break;
  }
}

// ───── 每一幀 ─────
function update(dt) {
  const p = P(); if (!p) return; boltT -= dt; for (const k in cds) if (cds[k] > 0) { cds[k] -= dt; if (cds[k] <= 0) ui.ready(k); }
  if (queued) { queued.t -= dt; if ((cds[queued.g.id] || 0) <= 0) { const q = queued; queued = null; fire(q.g, q.o); } }
  let mx = joy.dx + (keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0), my = joy.dy + (keys.has('d') ? 1 : 0) - (keys.has('u') ? 1 : 0); const m = hyp(mx, my); if (m > 1) { mx /= m; my /= m; } if (mode !== 'play' || p.hp <= 0) mx = my = 0; p.mx = mx; p.my = my;
  const paused = mode === 'panel' && !room; if (!paused) { const want = room ? 1 : pad.drawing ? D.drawSlow : 1; slow += (want - slow) * (1 - Math.exp(-dt * 14)); if (stop > 0) stop -= dt; else sim.step(dt * slow); }
  const evs = sim.drain(); if (room) { room.tick(dt, evs); if (room.lost && room.lost()) return alone(); } for (const v of evs) onEv(v);
  if (cards.length && mode === 'play' && p.hp > 0 && !pad.drawing && draw.id === null && !(room && sim.S.enemies.some((e) => e.aggro && hyp(e.x - p.x, e.y - p.y) < 520))) ui.newSigil(cards.shift());
  // 掉落物：彈出來、靠近就吸過來
  for (const l of loot) { l.a += dt; if (l.a < 0.45) { const u = l.a / 0.45; l.x = l.sx + (l.tx - l.sx) * Ease.outCubic(u); l.y = l.sy + (l.ty - l.sy) * Ease.outCubic(u); l.h = Math.sin(u * Math.PI) * 46; continue; } l.h = 0; const d = hyp(p.x - l.x, p.y - l.y); if (p.hp > 0 && (d < 175 || l.t === 'sigil') && l.a > (l.t === 'sigil' ? 1.1 : 0.65)) l.pull = Math.min(1, (l.pull || 0) + dt * 2.4); if (l.pull) { const s = (170 + 900 * Ease.inCubic(l.pull)) * dt; l.x += (p.x - l.x) / (d || 1) * Math.min(d, s); l.y += (p.y - l.y) / (d || 1) * Math.min(d, s); if (d < 24) { l.gone = true; pick(l); } } } for (let i = loot.length; i--;) if (loot[i].gone || (loot[i].a > 90 && loot[i].t !== 'sigil')) loot.splice(i, 1);
  for (const q of W.chests) if (!H.h.chests[q.id] && p.hp > 0 && hyp(q.x - p.x, q.y - p.y) < 58) { H.h.chests[q.id] = 1; const lv = D.regions[q.ri].lv[0] + 2, pool = D.regions[q.ri].sigils; const un = pool.filter((x) => !H.h.sigils[x]); drop([{ t: 'coin', n: 25 + lv * 6 }, { t: 'gear', it: H.makeGear(lv, 0.3, 1) }, { t: 'heal' }, ...(un.length ? [{ t: 'sigil', sid: un[0] }] : [{ t: 'gear', it: H.makeGear(lv, 0.3, 1) }])], q.x, q.y); play('win'); feed(`寶箱 ${Object.keys(H.h.chests).length}/${W.chests.length}`); fx.burst(q.x, q.y - 20, 14, 230, { k: 'star', s: 9, col: '#ffd23c' }); save(); }
  if (hyp(p.x - CAMP.x, p.y - CAMP.y) < CAMP.r && H.h.potions < D.player.potions) { H.h.potions = D.player.potions; msg('在營地休息，藥水補滿了'); ui.hud(); }
  const r = hyp(p.x - CAMP.x, p.y - CAMP.y) < CAMP.r ? 9 : regionAt(p.x, p.y); if (r !== region && mode === 'play') { region = r; if (r === 9) big('朋友營地', '這裡很安全，血會慢慢補滿'); else big(D.regions[r].name, `建議 ${D.regions[r].lv[0]}～${D.regions[r].lv[1]} 級`); }
  const b = sim.S.enemies.find((e) => e.id === bossE && e.hp > 0 && hyp(e.x - p.x, e.y - p.y) < 900); if (!b) bossE = (sim.S.enemies.find((e) => e.lord && e.aggro && hyp(e.x - p.x, e.y - p.y) < 800) || {}).id || null; music(b ? 'boss' : region === 9 ? 'camp' : 'field'); ui.boss(b);
  const tx = p.x + p.mx * 40, ty = p.y + p.my * 30 - 10, k = 1 - Math.exp(-dt * 6); cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k; const hw = vw / 2 / Z, hh = vh / 2 / Z; cam.x = clamp(cam.x, hw - 60, SIZE - hw + 60); cam.y = clamp(cam.y, hh - 120, SIZE - hh + 120);
  H.h.time += dt; saveT += dt; if (saveT > 12) { saveT = 0; save(); } target = goalAt(); ui.tick(p, cds, target);
}

// 房主離開：不中斷，原地變成自己一個人玩
function alone() { const p = P(); room.close(); room = null; sim = createSim(D, W); me = 'me'; look.clear(); const q = sim.addPlayer(me, H.stats(), { x: p.x, y: p.y }); q.hp = Math.max(1, p.hp); q.safe = 3; refresh(); big('房主離開了', '接下來是你自己的冒險'); }
// 房主切到別的分頁時畫面會停，用計時器接手，朋友那邊才不會卡住
let bg = null; function keepAlive() { if (bg || !room || !room.host) return; try { bg = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),50)']))); bg.onmessage = () => { const n = performance.now(); if (!room || n - last < 200) return; while (n - last > 50) { last += 50; update(0.05); } }; } catch { /* 沒有也能玩 */ } }

// ───── 畫 ─────
const tint = (im, x, y, w, h, a) => { c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = a; c.drawImage(im, x, y, w, h); c.restore(); };
function shadow(x, y, r, a = 0.28) { c.fillStyle = `rgba(20,14,28,${a})`; c.beginPath(); c.ellipse(x, y, r, r * 0.34, 0, 0, TAU); c.fill(); }
export function drawPlayer(p, L, t, big2) {
  const v = viewOf(p.id), im = ART['char_' + L.face]; if (!im) return; const mv = hyp(p.mx || 0, p.my || 0), roll = p.dodge > 0 ? (1 - p.dodge / D.player.dodge.time) : 0, hop = mv > 0.1 ? Math.abs(Math.sin(v.walk)) : 0, down = p.hp <= 0, H0 = 62, w = H0 * im.width / im.height, q = clamp(v.sq.value, 0.6, 1.45), br = Math.sin(t * 2.6) * 0.012; if (Math.abs(p.mx) > 0.15 && !pad?.drawing) v.dir = Math.sign(p.mx);
  shadow(p.x, p.y, 20); if (p.id !== me && !big2) { c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 2; c.beginPath(); c.ellipse(p.x, p.y, 23, 9, 0, 0, TAU); c.stroke(); }
  c.save(); c.translate(p.x, p.y - hop * 7); if (p.safe > 0 && p.dodge <= 0 && !down) c.globalAlpha = 0.55 + 0.45 * Math.sin(t * 34); if (down) { c.translate(0, -8); c.rotate(1.45); } if (roll) { c.translate(0, -28); c.rotate(roll * TAU * (p.fx < 0 ? -1 : 1)); c.translate(0, 28); }
  c.rotate((p.mx || 0) * 0.07 * (mv > 0.1 ? 1 : 0)); c.scale(2 - q - br, q + br); const sway = -(p.mx || 0) * 9 + Math.sin(t * 3 + p.x * 0.01) * 1.6;
  if (L.cape) cape(c, L.cape, sway); c.drawImage(im, -w / 2, -H0, w, H0); if (L.hat) { c.save(); c.translate(0, -H0 * ({ gaga: 0.88, guadi: 0.86, shaishai: 0.88 }[L.face] || 0.87)); c.rotate(-0.05); c.scale(0.86, 0.86); hat(c, L.hat); c.restore(); }
  const s = v.swing, a = 0.5 + Math.sin(t * 2.4) * 0.05 - (s > 0 ? Math.sin(Ease.outCubic(1 - s) * Math.PI) * 1.5 - 0.1 : 0); c.save(); c.scale(v.dir, 1); c.translate(w * 0.42, -20); c.rotate(a); c.scale(0.82, 0.82); wand(c, L.wand[0], L.wand[1]); c.fillStyle = '#fff'; c.restore(); c.restore();
  if (p.shield > 0) { c.save(); c.globalAlpha = 0.5 + 0.12 * Math.sin(t * 5); glow(c, p.x, p.y - 28, 56, '#9fdcff', 0.5); c.strokeStyle = '#c8efff'; c.lineWidth = 3; c.beginPath(); c.ellipse(p.x, p.y - 28, 34, 40, 0, 0, TAU); c.stroke(); c.restore(); }
  if (p.id !== me && !big2) { bar(p.x, p.y - 80, 46, p.hp / p.st.maxhp, '#7fd38a'); label(`${FACES[L.face]} ${L.lv || ''}`, p.x, p.y - 92, 13); }
}
function label(s, x, y, px, col = '#fff') { c.font = `${px}px Huninn, "PingFang TC", "Noto Sans TC", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 4; c.strokeStyle = INK; c.strokeText(s, x, y); c.fillStyle = col; c.fillText(s, x, y); }
function bar(x, y, w, u, col) { c.fillStyle = INK; c.beginPath(); c.roundRect(x - w / 2 - 2, y - 4, w + 4, 9, 4.5); c.fill(); c.fillStyle = '#5a4750'; c.beginPath(); c.roundRect(x - w / 2, y - 2, w, 5, 2.5); c.fill(); c.fillStyle = col; c.beginPath(); c.roundRect(x - w / 2, y - 2, Math.max(2, w * clamp(u, 0, 1)), 5, 2.5); c.fill(); }
function drawEnemy(e) {
  const v = viewOf('e' + e.id), im = ART[e.lord && !e.b.art.startsWith('elite') ? e.b.art : (e.elite || e.lord ? e.b.art.replace(/^/, e.b.art.startsWith('elite') ? '' : 'elite_') : 'enemy_' + e.b.art)]; if (!im) return; const s = e.size * Ease.outBack(Math.min(1, (clock - v.born) * 3)), cold = e.freeze > 0, fly = ['fog', 'cloud', 'typhoon', 'kcloud', 'swirl'].includes(e.kind), hop = cold ? 0 : e.st === 'idle' && !(e.wx || e.wy) ? 0.1 : Math.abs(Math.sin(clock * (e.lord ? 2.4 : 5) + e.id)), lift = fly ? s * 0.12 + Math.sin(clock * 2.6 + e.id) * s * 0.04 : hop * s * 0.12, q = clamp(v.sq.value, 0.55, 1.5), wd = e.st === 'wind' ? 1 - clamp(e.tm / e.b.wind, 0, 1) : 0;
  shadow(e.x, e.y, s * 0.34 * (1 - lift / s * 0.8)); if (e.elite) glow(c, e.x, e.y - s * 0.4, s * 0.8, '#ffb43c', 0.3); if (e.world) glow(c, e.x, e.y - s * 0.4, s * 0.8, '#8f7cf0', 0.4);
  c.save(); c.translate(e.x + (wd ? Math.sin(clock * 55) * 2.4 * wd : 0), e.y - lift); c.scale((e.dir < 0 ? -1 : 1) * (2 - q + wd * 0.13), q * (1 - wd * 0.15) * (cold ? 1 : 0.97 + hop * 0.05)); if (e.st === 'dash') c.rotate(0.16); c.drawImage(im, -s / 2, -s * 0.95, s, s); if (e.flash > 0) tint(im, -s / 2, -s * 0.95, s, s, e.lord ? 0.28 : 0.7); if (wd > 0) tint(im, -s / 2, -s * 0.95, s, s, wd * 0.3);
  if (cold) { c.globalAlpha = 0.6; c.fillStyle = '#bfeaf8'; c.strokeStyle = '#4d8fb0'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(-s * 0.44, 0); c.lineTo(-s * 0.48, -s * 0.7); c.lineTo(-s * 0.22, -s * 0.98); c.lineTo(s * 0.3, -s * 0.95); c.lineTo(s * 0.48, -s * 0.6); c.lineTo(s * 0.42, 0); c.closePath(); c.fill(); c.stroke(); } else if (e.slow > 0) { c.globalAlpha = 0.9; c.fillStyle = '#d6f6ff'; for (let i = 0; i < 3; i++) { c.beginPath(); c.arc((i - 1) * s * 0.26, -s * (0.1 + ((clock * 0.8 + i * 0.4) % 1) * 0.5), 2.6, 0, TAU); c.fill(); } } c.restore();
  if (e.burn > 0 && Math.random() < 0.3) fx.add({ k: 'flame', x: e.x + (Math.random() - 0.5) * s * 0.5, y: e.y - s * 0.2, vy: -60, s: 9, life: 0.4 });
  if (e.st === 'wind') { const y = e.y - s - 20; c.save(); c.translate(e.x, y); const k = 1 + 0.25 * Math.sin(clock * 18); c.scale(k, k); c.fillStyle = '#ff5a48'; c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.roundRect(-4, -12, 8, 15, 4); c.fill(); c.stroke(); c.beginPath(); c.arc(0, 9, 4.4, 0, TAU); c.fill(); c.stroke(); c.restore(); }
  else if (!e.lord && (e.hp < e.max || e.aggro)) { bar(e.x, e.y - s - 7, e.elite ? 62 : 42, e.hp / e.max, e.elite ? '#ffb43c' : '#ff7a62'); label((e.elite ? '強 ' : '') + e.lv, e.x - (e.elite ? 46 : 32), e.y - s - 6, 12, e.lv > H.h.lv + 2 ? '#ff9a8a' : '#fff'); }
}
function drawFields() {
  for (const f of sim.S.fields) {
    if (f.k === 'warn') { const u = clamp(f.t / f.dur, 0, 1); c.save(); c.translate(f.x, f.y); c.scale(1, 0.78); c.fillStyle = 'rgba(255,76,60,.2)'; c.beginPath(); c.arc(0, 0, f.r, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,90,70,.34)'; c.beginPath(); c.arc(0, 0, f.r * Ease.inOutCubic(u), 0, TAU); c.fill(); c.lineWidth = 3.5; c.strokeStyle = 'rgba(255,214,200,.95)'; c.beginPath(); c.arc(0, 0, f.r, 0, TAU); c.stroke(); c.restore(); }
    else if (f.k === 'line') { const u = clamp(f.t / f.dur, 0, 1); c.save(); c.translate(f.x, f.y); c.rotate(f.a); c.fillStyle = 'rgba(255,76,60,.22)'; c.beginPath(); c.roundRect(-f.r * 0.4, -f.r, f.len + f.r, f.r * 2, f.r * 0.6); c.fill(); c.fillStyle = 'rgba(255,90,70,.34)'; c.beginPath(); c.roundRect(-f.r * 0.4, -f.r, (f.len + f.r) * Ease.inOutCubic(u), f.r * 2, f.r * 0.6); c.fill(); c.strokeStyle = 'rgba(255,214,200,.9)'; c.lineWidth = 3; c.beginPath(); c.roundRect(-f.r * 0.4, -f.r, f.len + f.r, f.r * 2, f.r * 0.6); c.stroke(); c.restore(); }
    else { const R2 = () => { const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * f.r; return [f.x + Math.cos(a) * d, f.y + Math.sin(a) * d * 0.75]; }; const n = room ? 1 : slow;
      if (f.k === 'fire') { glow(c, f.x, f.y, f.r * 1.3, '#ff8a4c', 0.4); for (let i = 0; i < 2; i++) if (Math.random() < 0.8 * n) { const [x, y] = R2(); fx.add({ k: 'flame', x, y, vy: -70, s: 17, life: 0.55 }); } }
      if (f.k === 'heal') { glow(c, f.x, f.y, f.r * 1.2, '#ff9fb8', 0.35); if (Math.random() < 0.14 * n) { const [x, y] = R2(); fx.add({ k: 'heart', x, y, vy: -46, s: 9, life: 0.9, col: '#ff9fb8', drag: 0.5 }); } }
      if (f.k === 'blizzard') { c.fillStyle = 'rgba(214,240,255,.17)'; c.beginPath(); c.ellipse(f.x, f.y, f.r, f.r * 0.75, 0, 0, TAU); c.fill(); for (let i = 0; i < 3; i++) if (Math.random() < 0.9 * n) { const [x, y] = R2(); fx.add({ k: Math.random() < 0.25 ? 'shard' : 'snow', x: x + 90, y: y - 130, vx: -190, vy: 270, s: 3.6, col: '#e8faff', life: 0.55, drag: 0.1 }); } } } }
}
function drawTornado(f) { for (let i = 0; i < 9; i++) { const u = i / 8, w = 14 + u * f.r * 0.62, x = f.x + Math.sin(clock * 6 + i * 0.8) * (5 + u * 11), y = f.y - u * 128; c.strokeStyle = i % 2 ? '#d9fff0' : '#8fe0c4'; c.lineWidth = 8; c.globalAlpha = 0.9; c.beginPath(); c.ellipse(x, y, w, w * 0.28, 0, clock * 9 + i, clock * 9 + i + 4.6); c.stroke(); c.strokeStyle = '#3d8a78'; c.lineWidth = 1.6; c.beginPath(); c.ellipse(x, y + 4, w, w * 0.28, 0, clock * 9 + i, clock * 9 + i + 4.6); c.stroke(); } c.globalAlpha = 1; if (Math.random() < 0.5) fx.add({ k: 'gust', x: f.x + (Math.random() - 0.5) * f.r, y: f.y - Math.random() * 90, s: 12, col: '#d9fff0', life: 0.3 }); }
function drawLoot(l) { const y = l.y - (l.h || 0) - (l.a > 0.45 ? Math.sin(clock * 3 + l.id * 9) * 3 + 4 : 0); shadow(l.x, l.y, 11, 0.24); if (l.t === 'coin' || l.t === 'heal') { const im = ART['pickup_' + (l.t === 'coin' ? 'acorn' : 'heal')]; if (im) c.drawImage(im, l.x - 15, y - 28, 30, 30); return; } const col = l.t === 'sigil' ? COL[SG[l.sid].elem] : D.rarity[l.it.rar].col; glow(c, l.x, y - 14, 46, col, 0.7); if (l.t === 'gear' && l.it.rar > 1) { const g = c.createLinearGradient(0, y - 130, 0, y); g.addColorStop(0, col + '00'); g.addColorStop(1, col + 'aa'); c.fillStyle = g; c.fillRect(l.x - 6, y - 130, 12, 125); }
  c.save(); c.translate(l.x, y - 16); if (l.t === 'sigil') { c.rotate(Math.sin(clock * 2) * 0.08); c.fillStyle = '#fff3d6'; c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.roundRect(-18, -21, 36, 42, 6); c.fill(); c.stroke(); c.drawImage(sigilIcon(SG[l.sid], 60), -14, -14, 28, 28); } else gearArt(c, l.it, 42, ART); c.restore(); }
function world(dt) {
  const s = Z * dpr, sh = fx.shake; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#28233f'; c.fillRect(0, 0, cv.width, cv.height); c.setTransform(s, 0, 0, s, cv.width / 2 - cam.x * s + Math.sin(clock * 91) * sh * dpr * 0.6, cv.height / 2 - cam.y * s + Math.cos(clock * 77) * sh * dpr * 0.6); const x0 = cam.x - vw / 2 / Z, x1 = cam.x + vw / 2 / Z, y0 = cam.y - vh / 2 / Z, y1 = cam.y + vh / 2 / Z;
  ground(c, x0, y0, x1, y1); fx.ground(c, clock); drawFields(); const L = [], on = (x, y, m = 150) => x > x0 - m && x < x1 + m && y > y0 - m && y < y1 + m * 1.3;
  for (const p of W.props) if (on(p.x, p.y, 90)) L.push([p.y, () => { shadow(p.x, p.y, p.r * 1.12, 0.26); drawProp(c, p.k, p.v, p.x, p.y, p.s); }]);
  for (const [k, v, x, y, q] of CAMPSET) if (on(x, y)) L.push([y, () => { shadow(x, y, k === 'tent' ? 62 : 16, 0.25); drawProp(c, k, v, x, y, q); if (k === 'lamp') glow(c, x, y - 66 * q, 95, '#ffd98a', 0.5 + 0.05 * Math.sin(clock * 7 + x)); }]);
  if (on(CAMP.x, CAMP.y, 300)) { L.push([CAMP.y, () => campfire(CAMP.x, CAMP.y)]); for (const n of NPC) L.push([n.y, () => { const im = ART['char_' + n.f]; if (!im || H.h.face === n.f) return; shadow(n.x, n.y, 20); const br = 1 + Math.sin(clock * 2.3 + n.x) * 0.02, w = 60 * im.width / im.height; c.drawImage(im, n.x - w / 2, n.y - 60 * br, w, 60 * br); const p = P(); if (p && hyp(p.x - n.x, p.y - n.y) < 74) bubble(n.t, n.x, n.y - 74); }]); }
  for (const q of W.chests) if (!H.h.chests[q.id] && on(q.x, q.y)) L.push([q.y, () => { shadow(q.x, q.y, 26); glow(c, q.x, q.y - 20, 70 + Math.sin(clock * 3) * 6, '#ffd23c', 0.45); c.drawImage(ART.pickup_chest, q.x - 30, q.y - 52, 60, 60); }]);
  for (const e of sim.S.enemies) if (on(e.x, e.y, 260)) L.push([e.y, () => drawEnemy(e)]); for (const p of sim.S.players.values()) if (on(p.x, p.y)) L.push([p.y, () => drawPlayer(p, p.look || { face: 'sasa', wand: ['twig', 0] }, clock)]); for (const l of loot) if (on(l.x, l.y)) L.push([l.y, () => drawLoot(l)]); for (const f of sim.S.fields) if (f.k === 'wind') L.push([f.y, () => drawTornado(f)]);
  L.sort((a, b) => a[0] - b[0]); for (const q of L) q[1]();
  for (const b of sim.S.bolts) { const a = Math.atan2(b.vy, b.vx), col = COL[b.elem]; glow(c, b.x, b.y, b.k === 'bolt' ? 34 : 60, col, 0.85); c.save(); c.translate(b.x, b.y); c.rotate(a); if (b.k === 'bolt') { c.fillStyle = '#fff8d8'; c.strokeStyle = '#e0a23c'; c.lineWidth = 2; c.beginPath(); c.ellipse(-5, 0, 14, 5, 0, 0, TAU); c.fill(); c.stroke(); } if (b.k === 'ice') { c.fillStyle = '#d6f6ff'; c.strokeStyle = '#3d7fa0'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(26, 0); c.lineTo(-6, 9); c.lineTo(-20, 0); c.lineTo(-6, -9); c.closePath(); c.fill(); c.stroke(); } if (b.k === 'fire') { const k = 1 + Math.sin(clock * 40) * 0.08; c.scale(k, k); c.fillStyle = '#e4573d'; c.beginPath(); c.moveTo(-34, 0); c.quadraticCurveTo(-4, -20, 12, -11); c.quadraticCurveTo(22, 0, 12, 11); c.quadraticCurveTo(-4, 20, -34, 0); c.fill(); c.fillStyle = '#ffb04a'; c.beginPath(); c.arc(3, 0, 11, 0, TAU); c.fill(); c.fillStyle = '#fff0b0'; c.beginPath(); c.arc(6, 0, 6, 0, TAU); c.fill(); } c.restore(); if (b.k !== 'bolt' && Math.random() < 0.6) fx.add({ k: b.k === 'fire' ? 'flame' : 'shard', x: b.x, y: b.y, s: 9, col: '#d6f6ff', life: 0.3 }); }
  for (const b of sim.S.shots) { const im = ART['ebullet_' + b.art], r = b.r * 2.9; glow(c, b.x, b.y, r * 0.8, '#ff5a48', 0.4); if (im) { c.save(); c.translate(b.x, b.y); c.rotate(b.art === 'wind' ? Math.atan2(b.vy, b.vx) + Math.PI : clock * 7); c.drawImage(im, -r / 2, -r / 2, r, r); c.restore(); } }
  fx.air(c); fx.nums(c);
  // 夜裡的光：四周暗、玩家身邊亮
  c.setTransform(dpr, 0, 0, dpr, 0, 0); const p = P(); if (p) { const x = (p.x - cam.x) * Z + vw / 2, y = (p.y - cam.y) * Z + vh / 2 - 20, R = Math.max(vw, vh) * 0.78, g = c.createRadialGradient(x, y, R * 0.28, x, y, R); g.addColorStop(0, 'rgba(24,18,46,0)'); g.addColorStop(1, 'rgba(24,18,46,.5)'); c.fillStyle = g; c.fillRect(0, 0, vw, vh); if (p.hp / p.st.maxhp < 0.3 && p.hp > 0) { const a = 0.2 + 0.1 * Math.sin(clock * 6), h = c.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.35, vw / 2, vh / 2, Math.max(vw, vh) * 0.7); h.addColorStop(0, 'rgba(228,60,50,0)'); h.addColorStop(1, `rgba(228,60,50,${a})`); c.fillStyle = h; c.fillRect(0, 0, vw, vh); } }
  if (fx.flash > 0) { c.fillStyle = `rgba(${fx.flashCol},${fx.flash * 0.6})`; c.fillRect(0, 0, vw, vh); }
}
const CAMPSET = [['tent', 0, CAMP.x - 125, CAMP.y - 105, 1.05], ['tent', 1, CAMP.x + 125, CAMP.y - 105, 1.05], ['lamp', 0, CAMP.x - 205, CAMP.y + 60, 1], ['lamp', 0, CAMP.x + 205, CAMP.y + 60, 1], ['lamp', 0, CAMP.x, CAMP.y - 180, 1]];
const NPC = [{ f: 'hulu', x: CAMP.x - 95, y: CAMP.y + 8, t: '打開背包，松果可以強化裝備' }, { f: 'mimi', x: CAMP.x + 95, y: CAMP.y + 14, t: '先畫圈，再畫裡面的圖' }, { f: 'guadi', x: CAMP.x + 36, y: CAMP.y - 72, t: '怪頭上出現驚嘆號就快閃' }];
function campfire(x, y) { shadow(x, y, 30); glow(c, x, y - 14, 170 + Math.sin(clock * 9) * 8, '#ff9a4c', 0.5); c.lineCap = 'round'; for (const a of [0.35, -0.35]) { c.save(); c.translate(x, y - 3); c.rotate(a); c.strokeStyle = INK; c.lineWidth = 14; c.beginPath(); c.moveTo(-21, 0); c.lineTo(21, 0); c.stroke(); c.strokeStyle = '#a9794f'; c.lineWidth = 8; c.stroke(); c.restore(); } for (const [w, col, k] of [[17, '#e4573d', 1], [12, '#ff9a45', 0.76], [7, '#ffe07a', 0.5]]) { const h = (42 + Math.sin(clock * 11) * 4) * k; c.fillStyle = col; c.beginPath(); c.moveTo(x + Math.sin(clock * 7) * 3, y - 6 - h); c.quadraticCurveTo(x + w * 1.3, y - 14, x, y - 4); c.quadraticCurveTo(x - w * 1.3, y - 14, x + Math.sin(clock * 7) * 3, y - 6 - h); c.fill(); } }
function bubble(t, x, y) { c.font = '15px Huninn, "PingFang TC", "Noto Sans TC", sans-serif'; const w = c.measureText(t).width + 22; c.fillStyle = '#fffaf1'; c.strokeStyle = INK; c.lineWidth = 2.6; c.beginPath(); c.roundRect(x - w / 2, y - 27, w, 29, 12); c.fill(); c.stroke(); c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, x, y - 12); }
function overlay() {
  const p = P(); if (mode !== 'play') return; pad.draw(c);
  if (target && p) { const dx = target.x - p.x, dy = target.y - p.y, d = hyp(dx, dy); if (d > 260) { const a = Math.atan2(dy, dx), r = Math.min(vw, vh) * 0.3, x = (p.x - cam.x) * Z + vw / 2 + Math.cos(a) * r, y = (p.y - cam.y) * Z + vh / 2 - 20 + Math.sin(a) * r, k = 1 + Math.sin(clock * 4) * 0.08; c.save(); c.translate(x, y); c.globalAlpha = pad.drawing ? 0.25 : 0.9; c.save(); c.rotate(a); c.scale(k, k); c.fillStyle = '#ffd23c'; c.strokeStyle = INK; c.lineWidth = 3; c.lineJoin = 'round'; c.beginPath(); c.moveTo(15, 0); c.lineTo(-9, 11); c.lineTo(-4, 0); c.lineTo(-9, -11); c.closePath(); c.fill(); c.stroke(); c.restore(); label(`${Math.round(d / 32)} 步`, 0, 23, 12); c.restore(); } }
  if (touch) { const h = joy.id === null, sw = document.body.classList.contains('swap'), x = h ? (sw ? vw - 86 : 86) : joy.x, y = h ? vh - 92 : joy.y; c.save(); c.globalAlpha = h ? 0.4 : 0.8; c.fillStyle = 'rgba(40,35,63,.45)'; c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.beginPath(); c.arc(x, y, 46, 0, TAU); c.fill(); c.stroke(); c.fillStyle = '#fffaf1'; c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.arc(x + joy.dx * 34, y + joy.dy * 34, 21, 0, TAU); c.fill(); c.stroke(); c.restore(); }
}
// 開頭畫面：三個魔法陣輪流畫出來、放出來
const demo = { t: 0, i: 0 };
function titleDemo(dt) { const e = $('#demo'), x = e.getContext('2d'), L = ['fire2', 'zap2', 'star3', 'ice3'], g = SG[L[demo.i % 4]]; demo.t += dt; if (demo.t > 2.7) { demo.t = 0; demo.i++; } x.setTransform(1, 0, 0, 1, 0, 0); if (ART.tile_forest) { x.drawImage(ART.tile_forest, 0, 0, 640, 300, 0, 0, 640, 300); } x.fillStyle = 'rgba(30,22,54,.34)'; x.fillRect(0, 0, 640, 300); const im = ART['char_' + H.h.face], b = 1 + Math.sin(clock * 2.6) * 0.012, sw = demo.t > 1.6 ? Math.max(0, 1 - (demo.t - 1.6) * 2.4) : 0; x.save(); x.translate(150, 262); x.fillStyle = 'rgba(20,14,28,.3)'; x.beginPath(); x.ellipse(0, 0, 62, 17, 0, 0, TAU); x.fill(); x.scale(3.1, 3.1 * b); cape(x, 'red', Math.sin(clock * 2) * 2); if (im) { const w = 62 * im.width / im.height; x.drawImage(im, -w / 2, -62, w, 62); } x.save(); x.translate(0, -54); x.scale(0.86, 0.86); hat(x, 'wizard'); x.restore(); x.translate(24, -20); x.rotate(0.5 - Math.sin((1 - sw) * Math.PI) * (sw ? 1.4 : 0)); x.scale(0.85, 0.85); wand(x, 'star', 3); x.restore();
  const u = Math.min(1, demo.t / 1.45), z = demo.t > 1.6 ? Ease.outCubic(Math.min(1, (demo.t - 1.6) / 0.9)) : 0; x.save(); x.translate(440, 150); x.globalAlpha = 1 - Ease.inCubic(z); const k = 1 + z * 0.4; x.scale(k, k); glow(x, 0, 0, 150, COL[g.elem], 0.25 + z * 0.7); sigil(x, g.seq, 88, COL[g.elem], { grow: u, spin: clock * 0.7, lw: 5 }); x.restore(); }
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016); last = now; clock += dt; if (mode === 'title') { titleDemo(dt); cam.x += dt * 14; if (cam.x > 3600) cam.x = 1200; world(dt); return; }
  update(dt); pad.step(dt); fx.step(mode === 'panel' && !room ? 0 : dt * (room ? 1 : slow)); for (const v of look.values()) { v.sq.step(dt); v.swing = Math.max(0, v.swing - dt * 3.6); } for (const p of sim.S.players.values()) if (hyp(p.mx || 0, p.my || 0) > 0.1) viewOf(p.id).walk += dt * 11; world(dt); overlay(); fps(dt);
}
// 手機太慢就自動降解析度
let slowN = 0; function fps(dt) { if (dt > 0.03) slowN += dt; else slowN = Math.max(0, slowN - dt * 0.6); if (slowN > 3 && dpr > 1 && !navigator.webdriver) { slowN = 0; dpr = Math.max(1, dpr - 0.5); cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr); } }

// ───── 開始 ─────
function begin(r) {
  unlock(); play('tap'); mode = 'play'; show(''); $('#hud').hidden = false; last = 0; loot.length = cards.length = 0; fx.clear(); look.clear(); region = -1;
  if (r && r.guest) { room = r; sim = r.sim; me = r.id; } else { sim = createSim(D, W); me = 'me'; room = r || null; if (room) { room.attach(sim, me); keepAlive(); } }
  sim.addPlayer(me, H.stats()); H.h.potions = D.player.potions; cam.x = CAMP.x; cam.y = CAMP.y + 60; pad.clear(); refresh(); save(); count('magic'); goals(); if (!H.h.kills) setTimeout(() => msg(touch ? '左邊拖著走，其他地方用手指揮一下就會攻擊' : 'WASD 走路，按住滑鼠揮一下就會攻擊，空白鍵閃躲'), 2300);
}
async function boot() {
  const get = (p) => fetch(here(p)).then((r) => r.json()), [d, net] = await Promise.all([get('../data/game.json?v=1'), get('../data/shapes.json?v=1')]); D = d; for (const g of D.sigils) SG[g.id] = g; W = makeWorld(D);
  const names = [...Object.keys(FACES).map((f) => 'char_' + f), ...['slime', 'heat', 'swirl', 'thief', 'fog', 'hail', 'cloud'].map((n) => `enemy_${n}_v2`), ...['slime', 'heat', 'swirl', 'fog', 'hail', 'cloud'].map((n) => `elite_${n}_v2`), 'boss_frost', 'boss_eye_v2', 'boss_monkey_v2', ...['acorn', 'bolt', 'hail', 'wind'].map((n) => 'ebullet_' + n), 'pickup_acorn', 'pickup_heal', 'pickup_chest', 'icon_clover', 'icon_feather', 'icon_shell', ...D.regions.map((r) => 'tile_' + r.tile)];
  const img = (n) => new Promise((ok) => { const i = new Image(); i.onload = () => { ART[n.replace('_v2', '')] = i; ok(); }; i.onerror = () => ok(); i.src = here(`../../survive/assets/${n}.webp`); }); const all = Promise.all(names.map(img));
  H = createHero(D, load() || newHero()); grammar = makeGrammar(D.sigils, makeShapes(net)); pad = createPad(grammar, { cast: tryCast, tap: (p) => { const q = P(), w = toWorld(...p); tryCast(SG.bolt, { q: 0.5, dx: w[0] - q.x, dy: w[1] - q.y }); }, msg, step: () => {}, read: (ok) => { H.h.drawn = (H.h.drawn || 0) + 1; if (ok) H.h.drawnOk = (H.h.drawnOk || 0) + 1; } });
  ui = createUi({ D, W, SG, ART, FACES, hero: () => H, sim: () => sim, me: () => me, refresh, play, save, feed, show, mode: (m) => { if (m) { mode = m; last = 0; } return mode; }, teach: (g) => { pad.teach(g, ...demoSpot()); }, demo: () => pad.demo, home: () => { const p = P(); if (p.hp <= 0) return; p.x = CAMP.x; p.y = CAMP.y + 60; fx.ring(p.x, p.y, 90, '#ffe48a'); closePanel(); }, room: () => room, wipe: () => { try { localStorage.removeItem(SAVE); } catch { /* 無痕 */ } mode = 'title'; location.reload(); } });
  await all; ART.elite_thief = ART.enemy_thief; sim = createSim(D, W); cam.x = 1700; cam.y = 3300; resize(); $('#how').textContent = touch ? '左邊拖著走，右邊用手指畫。會自動存檔。' : 'WASD 走路，滑鼠畫魔法陣，空白鍵閃躲，B 打開背包。會自動存檔。'; ui.title(); requestAnimationFrame(frame); document.body.dataset.ready = '1';
  const code = (/room=([A-Za-z0-9]{4})/.exec(location.hash + location.search) || [])[1]; if (code) ui.room('join', code);
}
$('#b-start').onclick = () => begin(); ['host', 'join'].forEach((k) => ($('#b-' + k).onclick = () => { unlock(); play('tap'); ui.room(k); }));
document.addEventListener('visibilitychange', () => { if (document.hidden) { save(); keys.clear(); } }); addEventListener('pagehide', save); let rz = 0; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(resize, 100); });
export const startRoom = async (kind, code, on) => { on.hello = () => ({ st: H.stats(), look: myLook() }); const r = kind === 'host' ? await hostRoom(code, { D, on }) : await joinRoom(code, { D, on, W }); begin(r); return r; };
boot().then(() => { if (!navigator.webdriver) import('../../mini/visit.js').then((m) => m.countVisit('magic')).catch(() => {}); });
if (QS.has('test')) window.__m = { get sim() { return sim; }, get H() { return H; }, get mode() { return mode; }, get pad() { return pad; }, get cam() { return cam; }, get Z() { return Z; }, get W() { return W; }, get D() { return D; }, cds, loot, cards, P, refresh, ui: () => ui, LAIR, CAMP, got, big, fx, begin, room: () => room };
