// 流程：載入、操作、慢動作、事件變成畫面與聲音、介面。規則在 sim.js、畫面在 render.js。
import { makeGame, readStroke } from './sim.js?v=7';
import { makeShapes } from './shapes.js?v=7';
import { makeRender, C, starPath } from './render.js?v=7';
import { play, music, unlock, setSound, soundOn, rain, hush, air } from './audio.js?v=7';
import { tr, apply, isEn, setLang } from './i18n.js?v=7';
const $ = (s) => document.querySelector(s), T = new URLSearchParams(location.search), TEST = T.has('test'), touchDev = matchMedia('(pointer: coarse)').matches;
const KEY = 'sasa-return-v1'; let sv = { best: 0, wins: 0, shake: true, easy: false }; try { sv = { ...sv, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* 壞檔當沒玩過 */ } const save = () => { try { localStorage.setItem(KEY, JSON.stringify(sv)); } catch { /* 無痕 */ } };
let count = () => {}; if (!TEST) import('../../js/shop_count.js?v=1').then((m) => { count = m.hit; }).catch(() => {});
const load = (u) => new Promise((ok, no) => { const i = new Image(); i.onload = () => (i.decode ? i.decode().catch(() => {}) : Promise.resolve()).then(() => ok(i)); i.onerror = no; i.src = u; });
const V = '?v=7'; let D, IM, atlas, shapes, R, G = null, mode = 'title', arena = 'wide', deaths = 0, clock = 0, focus = 0, stop = 0, stroke = null, pid = null, sinceHud = 0, tired = false, level = 'whale', ptype = 'mouse', total = { caught: 0, best: 0 }, told = {}, cheer = 0;
const cv = $('#cv'), keys = new Set(), ptr = { x: 0, y: 0 };

async function boot() {
  apply(); const j = (u) => fetch(u + V).then((r) => { if (!r.ok) throw 0; return r.json(); });
  try { let net; IM = {}; [D, net, atlas] = await Promise.all([j('data/game.json'), j('data/shapes.json'), j('assets/atlas.json'), art('hero'), need('whale')]); shapes = makeShapes(net); } catch { $('#b-start').textContent = tr('畫面跑不出來，請重新整理'); return; }
  R = makeRender(cv, IM, atlas); R.setShake(sv.shake); R.level(D.levels[level]); face(); size(); R.warm(); document.fonts?.load('30px Huninn', '沙沙'); $('#b-start').disabled = false; document.body.dataset.ready = 1; title(); setTimeout(() => need('fox').then(() => need('walrus')).catch(() => {}), TEST ? 0 : 2500); requestAnimationFrame(loop);
}
// 每位大王的圖用到才載；標題先載第一位，其他的背景慢慢來
const art = (n, k = n) => (IM[k] ? Promise.resolve() : load(`assets/${n}.webp${V}`).then((i) => { IM[k] = i; })), ART = { whale: [['bg_wide', 'wide'], ['bg_tall', 'tall'], ['whale'], ['mobs']], fox: [['bg_fox_wide', 'fox_wide'], ['bg_fox_tall', 'fox_tall'], ['fox'], ['mobs'], ['dunes']], walrus: [['bg_walrus_wide', 'walrus_wide'], ['bg_walrus_tall', 'walrus_tall'], ['walrus'], ['mobs'], ['floes']] }, wait = {};
const need = (lv) => (wait[lv] ||= Promise.all(ART[lv].map((a) => art(...a))).catch((e) => { wait[lv] = null; throw e; }));
function setLevel(lv) { if (lv === level) return; level = lv; R.level(D.levels[lv]); arena = wantArena(); R.resize(innerWidth, innerHeight, D.arenas[D.levels[lv].arena + arena]); R.warm(); }
const wantArena = () => (innerHeight > innerWidth * 1.05 ? 'tall' : 'wide');
function size() { if (!R) return; // 還在載入時轉螢幕，等載完再排版
  const a = wantArena(), w = innerWidth, h = innerHeight; if (a !== arena || !G) { arena = a; if (G && G.over !== 'win' && mode !== 'title') { const o = G, back = { ups: o.ups, stage: o.stage, assist: deaths }; if (o.pick) back.stage = o.stage; G = makeGame(D, { arena, level, seed: Date.now() & 0xffff, ...back }); G.hero.hp = Math.max(4, o.hero.hp); G.charge = o.charge; stroke = null; } else if (!G || mode === 'title') demo(); else return R.resize(w, h, G.A); }
  R.resize(w, h, D.arenas[D.levels[level].arena + arena]);
}
function demo() { G = makeGame(D, { arena, level, seed: 3, stage: 1 }); G.enemies = []; }
function face() { const c = $('#face'), g = c.getContext('2d'), r = atlas.hero.idle; g.drawImage(IM.hero, r[0] + 70, r[1] - 4, 180, 180, 4, 6, 88, 88); }

// ── 流程 ──
const show = (id) => { for (const e of document.querySelectorAll('.sheet')) e.classList.toggle('on', e.id === id); document.body.classList.toggle('playing', !id); };
function title() { mode = 'title'; demo(); R.clear(); R.storm(0); music('title'); show('title'); }
async function start(st = 0, lv = level) { unlock(); if (mode === 'load') return; if (lv !== level) { mode = 'load'; try { await need(lv); } catch { mode = 'title'; say('畫面跑不出來，請重新整理'); return; } setLevel(lv); } if (lv !== 'whale') count('return' + lv); if (sv.runs) count('returnagain'); sv.runs = (sv.runs || 0) + 1; save(); count('return'); deaths = 0; clock = 0; total = { caught: 0, best: 0 }; told = {}; run({ stage: st }); }
function run(o) { mode = 'play'; stroke = null; pid = null; focus = D.draw.focus; stop = 0; cheer = 0; keys.clear(); R.clear(); if (o.level) setLevel(o.level); G = makeGame(D, { arena, level, seed: TEST ? 11 : Date.now() & 0xffff, assist: deaths, ...o }); show(null); hud(true); }
function pause(v) { if (v && mode === 'play') { mode = 'pause'; drop(); show('pause'); settings(); } else if (!v && mode === 'pause') { mode = 'play'; show(null); last = 0; } }
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function stats() { return [[tr('時間'), mmss(clock)], [tr('一圈最多收'), `${total.best}${isEn() ? '' : ' 顆'}`], [tr('丟回去'), `${total.caught}${isEn() ? '' : ' 顆'}`]].map(([a, b]) => `<div><small>${a}</small><b>${b}</b></div>`).join(''); }
function finish(win) {
  mode = 'end'; drop(); const e = $('#end'); e.dataset.win = win ? 1 : ''; const L = D.levels[level]; $('#end h2').textContent = tr(win ? L.win[0] : L.lose); let sub = tr(win ? L.win[1] : '再來一次會簡單一點，強化都還在');
  if (win) { count(level === 'whale' ? 'returnend' : `return${level}end`); sv.wins++; const b0 = bestOf(level); if (!b0 || clock < b0) { if (b0) sub = tr('新紀錄！'); (sv.bests ||= {})[level] = clock; } save(); } $('#end .sub').textContent = sub; $('#stats').innerHTML = stats(); $('#b-again').textContent = tr(win ? '再打一次' : '從這裡再試一次'); const nx = win && ORDER[ORDER.indexOf(level) + 1]; $('#b-next').hidden = !nx; if (nx) { $('#b-next').textContent = `${tr('下一位')}${isEn() ? ': ' : '：'}${tr(D.levels[nx].boss)}`; $('#b-next').dataset.lv = nx; } $('#b-again').classList.toggle('go', !nx); show('end'); $(nx ? '#b-next' : '#b-again').focus({ preventScroll: true });
}
const ORDER = ['whale', 'fox', 'walrus'], bestOf = (lv) => sv.bests?.[lv] || (lv === 'whale' ? sv.best : 0);
function levels() { mode = 'title'; const b = $('#kings'); b.innerHTML = ''; ORDER.forEach((lv, i) => { const e = document.createElement('button'), t = bestOf(lv); e.className = 'card king'; e.dataset.lv = lv; e.style.setProperty('--i', i); e.innerHTML = `<canvas width="400" height="240"></canvas><span><b>${tr(D.levels[lv].boss)}</b><small>${tr(D.levels[lv].place)}${t ? `・${tr('最佳')} ${mmss(t)}` : ''}</small></span>`; b.append(e); const g = e.firstChild.getContext('2d'); need(lv).then(() => portrait(g, lv)).catch(() => {}); e.onclick = () => { play('tap'); start(0, lv); }; }); show('levels'); }
function portrait(g, lv) { const bg = IM[D.levels[lv].arena + 'wide'], r = atlas[lv].idle, s = Math.min(330 / r[2], 205 / r[3]); g.save(); g.beginPath(); g.roundRect(0, 0, 400, 240, 30); g.clip(); g.drawImage(bg, bg.width * 0.3, 0, bg.width * 0.42, bg.width * 0.42 * 0.6, 0, 0, 400, 240); g.translate(200, 122); g.scale(s, s); g.drawImage(IM[lv], ...r, -r[2] / 2, -r[3] / 2, r[2], r[3]); if (lv === 'fox') { const m = atlas.fox.mill, p = atlas.fox_meta.idle, x = p.piv[0] - r[2] / 2, y = p.piv[1] - r[3] / 2; g.save(); g.translate(x, y); g.rotate(0.5); g.drawImage(IM.fox, ...m, -m[2] / 2, -m[3] / 2, m[2], m[3]); g.restore(); g.beginPath(); p.head.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](q[0] - r[2] / 2, q[1] - r[3] / 2)); g.closePath(); g.clip(); g.drawImage(IM.fox, ...r, -r[2] / 2, -r[3] / 2, r[2], r[3]); } g.restore(); }
function again() { if ($('#end').dataset.win) start(0); else { deaths++; run({ ups: G.ups, stage: G.stage }); } }

// ── 說話：上方一行字，同一種提示只講一次 ──
let sayT = 0; function say(s, t = 3.2) { const e = $('#say'); e.textContent = tr(s); e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); sayT = t; }
function once(k, s, t) { if (told[k]) return; told[k] = 1; say(s, t); }
let bigT = 0; function banner(a, t = 1.7) { const e = $('#big'); e.textContent = tr(a); e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); bigT = t; }

// ── 強化卡 ──
const ICON = {
  extra: (g) => { for (const [x, y, c] of [[-26, 14, '#ffc85a'], [0, -4, '#ffc85a'], [26, 14, '#ffc85a']]) dropIcon(g, x, y, 15, c); g.fillStyle = '#fff'; g.font = '900 34px Huninn, sans-serif'; g.fillText('+1', 0, -40); }, chain: (g) => { ringIcon(g, 40); boltIcon(g, 0, 0, 1.25); }, chill: (g) => { ringIcon(g, 42); g.strokeStyle = '#d8f4ff'; g.lineWidth = 7; g.lineCap = 'round'; for (let i = 0; i < 6; i++) { g.save(); g.rotate(i * Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -29); g.moveTo(-8, -26); g.lineTo(0, -18); g.lineTo(8, -26); g.stroke(); g.restore(); } },
  close: (g) => { const r = atlas.hero.idle; g.drawImage(IM.hero, r[0], r[1], r[2], r[3], -42, -34, 80, 76); g.strokeStyle = C.mint; g.lineWidth = 6; g.beginPath(); g.arc(0, 2, 50, 0, 7); g.stroke(); dropIcon(g, 40, -30, 12, '#ffc85a'); }, mirror: (g) => { g.strokeStyle = C.mint; g.lineWidth = 11; g.lineCap = 'round'; g.beginPath(); g.moveTo(-18, 46); g.lineTo(-18, -46); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 4; g.stroke(); dropIcon(g, 22, -18, 14, '#ff665d'); dropIcon(g, 26, 22, 16, '#ffc85a'); }, comet: (g) => { const r = atlas.hero.roll; g.drawImage(IM.hero, r[0], r[1], r[2], r[3], -20, -34, 72, 72); for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? C.gold : C.mint; starPath(g, -34 - (i % 2) * 14, -26 + i * 18, 10, i); g.fill(); } },
};
function dropIcon(g, x, y, r, c) { g.save(); g.translate(x, y); g.beginPath(); g.moveTo(0, -r * 1.9); g.quadraticCurveTo(r * 1.15, -r * 0.4, r, r * 0.25); g.arc(0, r * 0.25, r, 0, Math.PI); g.quadraticCurveTo(-r * 1.15, -r * 0.4, 0, -r * 1.9); g.closePath(); g.lineWidth = 7; g.strokeStyle = C.ink; g.lineJoin = 'round'; g.stroke(); g.fillStyle = c; g.fill(); g.restore(); }
function ringIcon(g, r) { g.lineWidth = 11; g.strokeStyle = C.mint; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); g.lineWidth = 3; g.strokeStyle = '#f1fffb'; g.stroke(); }
function boltIcon(g, x, y, s) { g.save(); g.translate(x, y); g.scale(s, s); g.beginPath(); [[6, -28], [-16, 4], [-2, 4], [-7, 28], [17, -6], [3, -6]].forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 8; g.strokeStyle = C.ink; g.stroke(); g.fillStyle = C.gold; g.fill(); g.restore(); }
function pick(list) { mode = 'pick'; drop(); const b = $('#cards'); b.innerHTML = ''; list.forEach((u, i) => { const e = document.createElement('button'); e.className = 'card'; e.style.setProperty('--i', i); e.dataset.id = u.id; e.innerHTML = `<canvas width="240" height="240"></canvas><span><b>${tr(u.name)}</b><small>${isEn() ? tr(u.text) : u.text.replace(/ (\d+) /, "\u00a0$1\u00a0")}</small></span><kbd>${i + 1}</kbd>`; const g = e.firstChild.getContext('2d'); g.scale(2, 2); g.translate(60, 60); g.textAlign = 'center'; g.textBaseline = 'middle'; ICON[u.id](g); e.onclick = () => choose(u.id); b.append(e); }); show('pick'); pickAt = performance.now(); }
let pickAt = 0; function choose(id) { if (mode !== 'pick' || performance.now() - pickAt < 450) return; play('pick'); mode = 'play'; show(null); last = 0; G.choose(id); ups(); }
function ups() { const e = $('#ups'); e.innerHTML = ''; for (const id in G.ups) { const c = document.createElement('canvas'); c.width = c.height = 72; const g = c.getContext('2d'); g.scale(0.58, 0.58); g.translate(62, 62); g.textAlign = 'center'; g.textBaseline = 'middle'; ICON[id](g); c.title = tr(D.upgrades.find((u) => u.id === id).name); e.append(c); } }

// ── 事件 → 畫面、聲音 ──
const ON = {
  capture(e) { const big = e.n >= 8 || e.big; play('capture', e.n); R.flash(e.pts, C.mint, e.n); R.burst(e.cx, e.cy, 6 + Math.min(8, e.n), C.gold, { v: 360, up: 60 }); { let x0 = 1e9, y0 = 1e9; for (const p of e.pts) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); } if (!e.turned && e.n > (e.ices || 0)) R.text(e.big ? tr('包起來，丟回去！') : `×${e.n}`, x0 + 6, Math.max(y0 - 4, 96), { size: e.big ? 40 : Math.min(58, 36 + e.n * 1.2), col: e.n >= 8 ? C.gold : '#eafffa' }); } if (big) { stop = 0.07; R.shake(5); } if (navigator.vibrate && ptype !== 'mouse') navigator.vibrate(big ? 26 : 12); if (G.st.id === 'intro' && level !== 'walrus') { if (G.caps === 1) say(level === 'fox' ? '就是這樣！再一次' : '接得好！再一次', 2.6); else say(ptype === 'mouse' && !touchDev ? 'WASD 走路，空白鍵翻滾' : '點一下地面，翻滾躲開', 3.4); } },
  lane() { play('chain'); once('lane', '快圈住路上的冰球，變成冰柱！', 3.4); }, pillar(e) { play('wall'); const h = G.hero; R.zap(e.x, e.y - 60, C.mint, [h.x + h.face * 58, h.y - 74]); R.ring(e.x, e.y, C.mint, 10, 90, 0.35, 9); R.burst(e.x, e.y - 40, 9, '#c9fff0', { v: 230, up: 110 }); }, ram(e) { play('ram'); R.shake(7); },
  skate(e) { if (Math.random() < 0.55) R.burst(e.x, e.y, 2, '#e9f8ff', { v: 190, up: 90, s: 'puff', r: 0.5, l: 0.7 }); R.shake(3); }, skid(e) { play('hail'); R.shake(8); R.burst(e.x, e.y, 14, '#e9f8ff', { v: 380, up: 120, s: 'puff', r: 0.6 }); }, shatter(e) { R.burst(e.x, e.y, 7, '#bfe6fa', { v: 220 }); },
  smash(e) { play('smash'); R.shake(20); R.white(0.35); stop = 0.16; R.burst(e.x, e.y - 70, 30, '#8ff0d8', { v: 620, up: 160, r: 1.4 }); R.burst(e.x, e.y - 70, 18, C.gold, { v: 520, up: 140 }); R.ring(e.x, e.y - 60, '#fff3c4', 30, 220, 0.4, 14, 1); R.text(tr('撞到了！'), e.x, e.y - 300, { size: 46, col: C.gold }); if (G.st.id === 'intro' && G.caps === 1) say('就是這樣！再一次', 2.6); else if (G.st.id === 'boss') once('smash', '暈了！快打', 2.2); },
  chain() { play('chain'); }, reverse(e) { play('reverse', e.n); stop = Math.max(stop, 0.1); R.shake(6); R.text(tr('整串還你！'), e.x, e.y - 118, { size: 38, col: C.gold }); }, spin(e) { play('dizzy'); R.shake(10); R.burst(e.x, e.y, 22, '#f3d3a0', { v: 460, up: 120, s: 'puff', r: 0.7 }); },
  puff(e) { for (const [x, y] of e.list.slice(0, 10)) R.burst(x, y, 3, '#f3d3a0', { v: 150 }); if (e.only && (told.lead = (told.lead || 0) + 1) < 4) say('要圈到最前面、有風車的那顆', 3.4); },
  empty(e) { play('empty'); R.flash(e.pts, C.mint, 0); }, nope(e) { play('nope'); say('紫色的收不了，畫一條線擋住'); }, dazed(e) { R.burst(e.x, e.y - 40, 5, C.gold, { v: 160 }); },
  hit(e) { play(e.big ? 'bighit' : 'hit', e.i); R.burst(e.x, e.y, e.big ? 26 : 5, C.gold, { v: e.big ? 520 : 250 }); if (e.big) { R.ring(e.x, e.y, '#fff3c4', 20, 130, 0.32, 9, 1); R.shake(e.boss ? 13 : 7); stop = 0.09; } else { R.ring(e.x, e.y, C.gold, 6, 46, 0.22, 7, 1); R.shake(2.4); } if (e.boss) R.text(String(e.dmg), G.boss.x + 20, G.boss.y - 175, { key: 'boss', n: e.dmg, size: 38, col: C.gold }); else R.text(String(e.dmg), e.x, e.y - 60, { key: 'm' + Math.round(e.x / 90), n: e.dmg, size: 32, col: C.gold }); },
  die(e) { play('die'); R.burst(e.x, e.y - 34, 12, '#f4ece6', { s: 'puff', v: 190, g: -30, r: 0.9 }); R.burst(e.x, e.y - 34, 10, C.gold, { v: 330 }); R.ring(e.x, e.y - 34, '#fff', 10, 100, 0.35, 9, 1); stop = Math.max(stop, 0.04); },
  fire(e) { play(e.kind === 'hail' || e.kind === 'hailrow' ? 'hail' : 'fire'); R.burst(e.x, e.y, 3, '#bfe0f2', { v: 130 }); if (G.boss) R.recoil(e.kind === 'spiral' || e.kind === 'stream' || e.kind === 'lesson' ? 0.4 : 1); if (e.kind === 'hail' || e.kind === 'hailrow') once('purple', '紫色的收不了，畫一條線擋住', 4); }, wind(e) { play('wind'); }, bigshot(e) { play('bigshot'); R.recoil(1.6); R.shake(6); R.ring(e.x, e.y, C.red, 20, 170, 0.5, 12, 1); once('big', '大水球！畫一個大圈整顆包起來', 4.5); },
  bolt(e) { play('bolt'); R.zap(e.x, e.y, '#c9a6ff'); R.ring(e.x, e.y, '#c9a6ff', 20, e.r * 1.2, 0.35, 12); R.burst(e.x, e.y, 10, '#c9a6ff', { v: 320 }); R.shake(6); R.white(0.1); }, strike(e) { setTimeout(() => { play('strike'); R.zap(e.x, e.y); }, e.d * 1000); }, thunder() { R.white(0.25); R.shake(9); },
  charged() { play('charged'); once('charge', '雷集滿了！畫一個三角形', 4); }, wall() { play('wall'); }, block(e) { play('block'); R.burst(e.x, e.y, 4, e.kind === 'purple' ? C.vio : C.mint, { v: 200 }); }, dash(e) { play('dash'); R.burst(e.x, e.y - 8, 6, '#9fc4d6', { v: 150, up: 60, s: 'dot' }); }, evade(e) { play('evade'); R.text(tr('閃過'), e.x, e.y - 130, { size: 28, col: '#eafffa' }); }, snag(e) { R.burst(e.x, e.y, 5, C.gold); }, chill(e) { R.ring(e.x, e.y, '#d8f4ff', 330, 420, 0.5, 3); }, boltwarn() { if (told.bolt) return; for (const b of G.bolts) b.warn += 1.1; once('bolt', '快離開黑紫色的圈！', 2.3); },
  ouch(e) { play('ouch'); R.shake(12); R.burst(e.x, e.y - 40, 14, '#8fd0f5', { v: 340, up: 120 }); stop = 0.08; $('#hurt').classList.remove('on'); void $('#hurt').offsetWidth; $('#hurt').classList.add('on'); drop(); if (navigator.vibrate && ptype !== 'mouse') navigator.vibrate(60); }, heal(e) { play('heal'); R.burst(e.x, e.y - 30, 8, '#ff9fab', { v: 180, up: 90 }); },
  arrive(e) { play('roar'); R.shake(8); R.ring(e.x, e.y + 60, '#dceefa', 60, 340, 0.6, 12); }, wake() { play('roar'); }, dizzy(e) { play('dizzy'); say('暈了！快打', 2.4); R.shake(16); R.white(0.4); R.burst(e.x, e.y, 34, '#8fd0f5', { v: 560, up: 160, r: 1.5 }); },
  spawn() { play('whoosh'); }, clear() { play('clear'); cheer = 1.2; }, flee() { play('whoosh'); },
  bossdown(e) { play('bighit'); play(e.last ? 'win' : 'clear'); R.shake(18); R.white(0.5); stop = 0.22; for (let i = 0; i < 3; i++) R.burst(e.x + (i - 1) * 90, e.y, 24, i % 2 ? '#8fd0f5' : C.gold, { v: 600, up: 200, r: 1.4, l: 1.5 }); if (e.last) { cheer = 99; R.storm(-1); music('title'); rain(-0.6); } },
  stage({ st }) { drop(); if (st.id === 'intro') { music(song('wave')); say(st.say, 6); R.storm(0); rain(0); } else if (st.id === 'boss') { music(song('boss')); R.storm(st.phase); rain(st.phase); banner(st.name, 2); if (st.phase === 0) count('returnboss'); } else if (st.name) { music(song('wave')); banner(st.name); } }, pick({ list }) { pick(list); }, lose() { play('lose'); R.shake(14); endIn = 1.5; }, win() { endIn = 0.4; },
};
let endIn = 0; const song = (m) => { air(D.levels[level].theme); return level === 'whale' ? m : m + level; };

// ── 畫圈 ──
function drop() { stroke = null; pid = null; hush(false); }
function down(e) { unlock(); if (mode !== 'play' || G.over) return; ptype = e.pointerType || 'mouse'; [ptr.x, ptr.y] = R.toWorld(e.clientX, e.clientY); if (e.button === 2) { roll(true); return; } if (e.button > 0 || pid != null) return; pid = e.pointerId; try { cv.setPointerCapture(pid); } catch { /* 模擬事件 */ } stroke = [[ptr.x, ptr.y]]; stroke.t = performance.now(); e.preventDefault(); }
function move(e) { [ptr.x, ptr.y] = R.toWorld(e.clientX, e.clientY); if (e.pointerId !== pid || !stroke) return; const l = e.getCoalescedEvents?.() || [e]; for (const q of l.length ? l : [e]) { const p = R.toWorld(q.clientX, q.clientY), z = stroke.at(-1); if (Math.hypot(p[0] - z[0], p[1] - z[1]) > 5) { stroke.push(p); stroke.len = (stroke.len || 0) + Math.hypot(p[0] - z[0], p[1] - z[1]); if (Math.floor(stroke.len / 60) !== stroke.tick) { stroke.tick = Math.floor(stroke.len / 60); if (stroke.len > 50) play('pen', stroke.tick); } } } if (stroke.length > 700) stroke.splice(1, 1); }
function up(e) {
  if (e.pointerId !== pid || !stroke) return; const s = stroke; drop(); if (mode !== 'play' || G.over) return; const r = readStroke(s, D.draw, shapes);
  if (r.kind === 'tap') { if (sv.easy && G.bullets.some((b) => b.kind !== 'purple' && Math.hypot(b.x - s[0][0], b.y - s[0][1]) < 170)) return G.capture(circle(s[0], G.bullets.some((b) => b.kind === 'big') ? 135 : 150)); if (performance.now() - s.t < 420) { play('tap'); R.ring(s[0][0], s[0][1], C.mint, 6, 44, 0.3, 6); G.goTo(...s[0]); } return; }
  if (r.kind === 'line') { if (!G.wall(r.pts)) play('nope'); return; } G.capture(r.pts, r.tri);
}
const circle = ([x, y], r) => Array.from({ length: 28 }, (_, i) => [x + Math.cos(i / 28 * 6.283) * r, y + Math.sin(i / 28 * 6.283) * r]);
const dir = () => [(keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0), (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0)];
function roll(mouse) { let [x, y] = dir(); if (!x && !y && mouse) { x = ptr.x - G.hero.x; y = ptr.y - G.hero.y; } G.dash(x, y); }

// ── 每一格 ──
let last = 0, slowN = 0, bad = 0;
function loop(now) {
  requestAnimationFrame(loop); const raw = last ? (now - last) / 1000 : 0.016; last = now; const dt = Math.min(raw, 0.05);
  if (mode !== 'pause') { slowN++; if (raw > 0.026) bad++; if (slowN >= 150) { if (bad > 95) R.setLow(); slowN = bad = 0; } }
  let scale = 1; const drawing = mode === 'play' && stroke && (stroke.len || 0) > 26;
  if (drawing) { focus = Math.max(0, focus - dt); if (focus > 0) scale = D.draw.slow; tired = focus <= 0; } else { focus = Math.min(D.draw.focus, focus + dt * D.draw.regen); tired = false; } hush(drawing && !tired);
  // 第一次玩：水滴靠近時先放慢，讓人有時間看示範
  let hint = null; if (mode === 'play' && level === 'walrus' && G.st.id === 'intro' && G.caps < 2 && G.lane && !G.lane.run && !G.over) { const b = G.bullets.find((q) => q.kind === 'ice' && G.onLane(q.x, q.y + 20)); if (b && G.lane.t > 0.9) { if (!stroke) hint = { x: b.x, y: b.y, r: 82, solo: true }; if (!drawing && !G.caps && !G.pillars.length) scale = 0.14; } } else if (mode === 'play' && G.st.id === 'intro' && G.caps < 2 && !G.over) { const near = G.bullets.filter((b) => (level === 'fox' ? b.lead && b.age > 0.35 : b.age > 0.55) && b.x > 60 && b.x < G.A.w - 60); if (near.length > (level === 'fox' ? 0 : 3)) { let x = 0, y = 0; near.forEach((b) => { x += b.x; y += b.y; }); x /= near.length; y /= near.length; const r = level === 'fox' ? 84 : Math.min(230, Math.max(125, ...near.map((b) => Math.hypot(b.x - x, b.y - y) + 42))); if (!stroke) hint = { x, y, r }; if (!drawing && G.caps < 1 && near.some((b) => Math.hypot(b.x - G.hero.x, b.y - G.hero.y) < 420)) scale = 0.16; } }
  if (stop > 0) { stop -= dt; scale = 0.02; }
  if (mode === 'play' || mode === 'end' || (mode === 'pick' && false)) { const [mx, my] = mode === 'play' ? dir() : [0, 0], t = dt * scale, n = Math.max(1, Math.ceil(t / 0.0167)); if (mode === 'play' && !G.over) clock += dt; for (let i = 0; i < n; i++) G.step(t / n, { mx, my }); total.caught = Math.max(total.caught, 0); }
  const ev = G.ev.splice(0); for (const e of ev) { if (e.k === 'capture') { total.caught += e.n; total.best = Math.max(total.best, e.n); } if (mode !== 'title') ON[e.k]?.(e); }
  if (endIn > 0 && mode === 'play') { endIn -= dt; if (endIn <= 0) finish(G.over === 'win'); }
  cheer = Math.max(0, cheer - dt); G.cheer = cheer > 0; G.drawing = drawing;
  let preview = null; if (drawing && stroke) { const r = readStroke(stroke, D.draw); if (r.kind === 'loop') preview = r.pts; }
  R.frame(G, mode === 'pause' ? 0 : dt * (stop > 0 ? 0.15 : 1), { stroke: drawing && stroke ? stroke : null, preview, tired, hint, slow: scale < 0.9 ? 0.35 : 1 });
  if (sayT > 0 && (sayT -= dt) <= 0) $('#say').classList.remove('on'); if (bigT > 0 && (bigT -= dt) <= 0) $('#big').classList.remove('on'); hud();
}
let h0 = ''; function hud(force) {
  if (mode === 'title') return; const h = G.hero, id = [h.hp, h.max, Math.floor(G.charge * 20), G.boss ? Math.ceil(G.boss.hp) : 0, G.st.id, Math.round(focus * 20)].join(); if (id === h0 && !force) return; h0 = id;
  const n = Math.ceil(h.max / 2); let s = ''; for (let i = 0; i < n; i++) { const v = Math.max(0, Math.min(2, h.hp - i * 2)); s += `<i class="h${v}"><svg viewBox="0 0 32 30"><use href="#ht"/></svg></i>`; } const e = $('#hp'); if (e.dataset.s !== s) { e.innerHTML = s; e.dataset.s = s; } $('#me').classList.toggle('low', h.hp <= 3);
  document.querySelectorAll('#ch i').forEach((c, i) => { const v = Math.max(0, Math.min(1, G.charge - i)); c.style.setProperty('--v', v); c.classList.toggle('full', v >= 1); }); $('#fo').style.setProperty('--v', focus / D.draw.focus); $('#fo').classList.toggle('on', focus < D.draw.focus - 0.02);
  const b = G.st.id === 'boss' && G.boss; $('#boss').classList.toggle('on', !!b); if (b) { $('#boss b').textContent = tr(D.levels[level].boss); $('#boss s').style.setProperty('--v', b.hp / b.max); $('#boss u').style.setProperty('--v', b.hp / b.max); document.querySelectorAll('#boss em i').forEach((p, i) => p.classList.toggle('off', i < G.st.phase)); } if (force) ups();
}
function settings() { for (const [id, v] of [['#s-sound', soundOn()], ['#s-shake', sv.shake], ['#s-easy', sv.easy]]) { const e = $(id); e.setAttribute('aria-pressed', v); e.querySelector('b').textContent = tr(v ? '開' : '關'); } }

// ── 綁定 ──
cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', (e) => { if (e.pointerId === pid) drop(); }); cv.addEventListener('contextmenu', (e) => e.preventDefault()); document.addEventListener('touchmove', (e) => { if (mode === 'play') e.preventDefault(); }, { passive: false });
addEventListener('keydown', (e) => { const k = e.key.toLowerCase(); if (k === 'escape' || k === 'p') { if (!$('#wish').hidden) return void ($('#wish').hidden = true); return pause(mode === 'play'); } if (mode === 'pick' && /^[1-3]$/.test(k) && G.pick?.[k - 1]) return choose(G.pick[k - 1].id); if (mode !== 'play') return; if (k === ' ' || k === 'shift') { e.preventDefault(); if (!e.repeat) roll(false); return; } if (/^arrow/.test(k)) e.preventDefault(); keys.add(k); }); addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase())); addEventListener('blur', () => { keys.clear(); drop(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); }); let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(size, 80); });
const tap = (s, f) => $(s).addEventListener('click', () => { unlock(); play('tap'); f(); });
tap('#b-start', () => (sv.wins ? levels() : start(0, 'whale'))); tap('#b-kings', levels); tap('#b-lback', title); tap('#b-next', () => start(0, $('#b-next').dataset.lv)); tap('#b-again', again); tap('#b-title', title); tap('#b-title2', title); tap('#b-pause', () => pause(true)); tap('#b-resume', () => pause(false)); tap('#b-restart', () => start()); tap('#b-lang', () => { setLang(!isEn()); how(); });
tap('#s-sound', () => { setSound(!soundOn()); settings(); }); tap('#s-shake', () => { sv.shake = !sv.shake; R.setShake(sv.shake); save(); settings(); }); tap('#s-easy', () => { sv.easy = !sv.easy; save(); settings(); });
for (const b of document.querySelectorAll('.b-wish')) b.addEventListener('click', () => { play('tap'); count('returnwish'); $('#wish').hidden = false; }); tap('#b-wishx', () => { $('#wish').hidden = true; });
tap('#b-share', async () => { const url = 'https://sasa-games.web.app/return/', text = `${tr('沙沙魔法陣')}：${tr('這招還你！')}`; try { if (navigator.share) return await navigator.share({ title: text, url }); await navigator.clipboard.writeText(url); $('#b-share').textContent = tr('已複製連結'); } catch { /* 取消分享 */ } });
function how() { $('#how').dataset.t = touchDev ? '手指畫圈・點一下地面翻滾過去' : '左鍵拖曳畫圈・WASD 走路・右鍵或空白鍵翻滾'; apply(); } how();
if (TEST) window.__r = { get G() { return G; }, get mode() { return mode; }, get R() { return R; }, run, start, finish, get D() { return D; }, get level() { return level; }, need, levels, get clock() { return clock; }, get focus() { return focus; }, setMode: (m) => { mode = m; } };
boot();
