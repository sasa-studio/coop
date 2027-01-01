// 《颱風假》試玩雛型主程式：載入、主迴圈、鏡頭、外送、警察、介面
import { Quality, LEVELS } from './quality.js';
import * as THREE from 'three';
import { setOutlineResolution, toon, addOutline } from './toon.js';
import { buildCity, ColliderGrid, addressOf, inArcade, SIGNS } from './citydata.js';
import { buildCityMesh, groundY } from './citymesh.js';
import { StreetKit } from './streetkit.js';
import { Trees } from './trees.js';
import { lightState, weatherAt, makeJob, makeTaskJob, settle, enteredOnRed, phaseStart, navRoute, navNext, fineFor, startSpot } from './sim.js';
import { Story } from './story.js';
import { Scooter } from './scooter.js';
import { Traffic, Pedestrians, buildPolice } from './traffic.js';
import { WeatherFx } from './weather.js';
import { Extras, loadSave, writeSave } from './extras.js';
import { Sfx } from './audio.js';
import { parseVrm, poseForRide, saveVrm, loadSavedVrm, clearVrm } from './vrmrider.js';
import { Spring, Ease, pressBounce, tween } from './ease.js';
import { rng, clamp, damp, angleDiff } from './util.js';

const $ = (id) => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const loadBar = (k, msg) => { $('load-bar').style.width = Math.round(k * 100) + '%'; if (msg) $('load-msg').textContent = msg; };
const frame = () => new Promise((r) => requestAnimationFrame(() => r()));

const T = await (await fetch('data/tuning.json')).json();
const story = new Story(await (await fetch('data/text.json')).json());
loadBar(0.1, '正在畫街道…'); await frame();

// ---- 場景 ----
const canvas = $('view');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: Q.has('shot') }); }
catch (e) {
  // 沒有 WebGL（舊瀏覽器或關了硬體加速）：說清楚怎麼辦，不要卡在載入畫面
  document.querySelector('.load').innerHTML = '<b>颱風假</b><span>這個瀏覽器現在開不了 3D 畫面。<br>請換 Chrome、Edge 或 Safari 新版，<br>或打開瀏覽器設定裡的「硬體加速」。</span>';
  document.querySelector('.load span').style.textAlign = 'center';
  throw e;
}
const maxRatio = Math.min(window.devicePixelRatio || 1, matchMedia('(pointer: coarse)').matches ? 1.5 : 2);
renderer.setPixelRatio(maxRatio);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, 1, 0.3, 1200);
function resize() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix(); setOutlineResolution(w, h, renderer.getPixelRatio());
}
addEventListener('resize', resize); resize();

const city = buildCity(T.city);
const shopTypes = new Set(city.shops.map((s) => s.name));
const signTypes = new Set(city.lots.filter((l) => l.sign >= 0).map((l) => SIGNS[l.sign].t));
const grid = new ColliderGrid(city.colliders);
loadBar(0.3, '正在蓋樓…'); await frame();
const cm = buildCityMesh(city, scene);
const kit = new StreetKit(scene, city);
const trees = new Trees(scene, city);
loadBar(0.6, '機車發動中…'); await frame();
const wfx = new WeatherFx(scene, renderer, city);
const player = new Scooter(scene, T.scooter);
player.ground = (x, z) => groundY(city, x, z);   // 輪子貼地：馬路、人行道、碼頭高度不同
const traffic = new Traffic(scene, city, T.traffic);
const peds = new Pedestrians(scene, city, T.traffic.pedestrians);
const police = buildPolice(); police.visible = false; scene.add(police);
const sfx = new Sfx();
const save = loadSave();
const extras = new Extras(scene, city, save, grid);
loadBar(0.85, '看一下天氣預報…'); await frame();

// 出發點：舊城區的路上，靠右的機車道（之前放在中線另一邊，一開局就逆向）
const start = startSpot(city);
player.reset(start.x, start.z, start.h);   // 標題畫面另外擺在路邊（下面 TITLE），按出發才回到這裡

// ---- 目標標記：光柱＋跳動的圖示＋地上的圈 ----
function makeMarker(color) {
  const g = new THREE.Group();
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 40, 24, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }));
  beam.position.y = 20;
  const ring = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.8, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.25;
  const icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: iconTex(color), depthTest: false, transparent: true }));
  icon.scale.set(2.4, 2.4, 1); icon.position.y = 4.2; icon.renderOrder = 10;
  g.add(beam, ring, icon); g.userData = { icon, ring, beam }; g.visible = false; scene.add(g);
  return g;
}
function iconTex(color) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#3a2a1e'; g.beginPath(); g.arc(64, 58, 50, 0, 7); g.fill();
  g.fillStyle = color; g.beginPath(); g.arc(64, 54, 42, 0, 7); g.fill();
  g.beginPath(); g.moveTo(40, 92); g.lineTo(88, 92); g.lineTo(64, 124); g.closePath(); g.fillStyle = '#3a2a1e'; g.fill();
  g.fillStyle = '#fff'; g.fillRect(44, 40, 40, 30); g.fillStyle = color; g.fillRect(50, 46, 28, 6);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const markPick = makeMarker('#f08a3c'), markDrop = makeMarker('#3ec27a');
// 頭上的導航箭頭
const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.55, 3), toon('#ffd23f', {}, 0.3));
arrow.geometry.rotateX(Math.PI / 2); arrow.scale.set(1, 0.45, 1); addOutline(arrow, 0.9); scene.add(arrow);
// 機車濺水
const splash = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: '#e6f1f8', size: 0.18, transparent: true, opacity: 0.85, depthWrite: false }));
const SPN = 160, spPos = new Float32Array(SPN * 3), spVel = new Float32Array(SPN * 3), spLife = new Float32Array(SPN);
splash.geometry.setAttribute('position', new THREE.BufferAttribute(spPos, 3)); splash.frustumCulled = false; scene.add(splash);
let spI = 0;
function emitSplash(x, z, n, spd) { for (let k = 0; k < n; k++) { const i = spI++ % SPN; spPos.set([x, 0.3, z], i * 3); spVel.set([(Math.random() - 0.5) * 3, 2 + Math.random() * 2.5 + spd * 0.08, (Math.random() - 0.5) * 3], i * 3); spLife[i] = 0.6; } }

// ---- 狀態 ----
const G = {
  state: 'title', t: Q.has('phase') ? phaseStart(Math.max(0, T.weather.phases.findIndex((p) => p.id === Q.get('phase'))), T.weather) + 12 : 5,
  money: 0, ratings: [], job: null, jobCooldown: 2, rnd: rng(Date.now() & 0xffff),
  chase: null, lastWx: null, shake: new Spring(0, 260, 10), fov: new Spring(58, 90, 14), camYaw: start.h, shakeOn: true,
  intro: !Q.has('phase'), route: null,
  arcadeWarn: 0, paused: false, delivered: 0, offenses: 0, scareCd: 0,
};
G.tStart = G.t;   // 出發時的時間（標題畫面放著看，天氣照樣會走；按出發再回到這裡）
window.__game = { get quality() { return quality; }, setQuality, G, T, player, city, traffic, peds, extras, save, step, camera, toast, banner, trees, kit };   // step：自動測試用（不畫畫面、直接往前算）

// ---- 輸入 ----
const keys = new Set(), touch = { x: 0, y: 0, gas: false, brake: false };
addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if (e.repeat) return;
  if (G.state === 'play') {
    if (e.code === 'KeyH') horn();
    if (e.code === 'KeyT') skipWeather();
    if (e.code === 'Escape' || e.code === 'KeyP') setPause(!G.paused);
  } else if (G.state === 'title' && (e.code === 'Enter' || e.code === 'Space')) startGame();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
const kd = (...c) => c.some((k) => keys.has(k));
let padHornPrev = false;
function readInput() {
  let throttle = kd('KeyW', 'ArrowUp') ? 1 : 0, brake = kd('KeyS', 'ArrowDown', 'Space') ? 1 : 0;
  let steer = (kd('KeyA', 'ArrowLeft') ? 1 : 0) - (kd('KeyD', 'ArrowRight') ? 1 : 0);
  let boost = kd('ShiftLeft', 'ShiftRight');
  const pad = navigator.getGamepads ? [...navigator.getGamepads()].find((p) => p && p.connected) : null;
  if (pad) {
    const ax = pad.axes[0] || 0; if (Math.abs(ax) > 0.15) steer = -ax;
    const rt = pad.buttons[7] ? pad.buttons[7].value : 0, lt = pad.buttons[6] ? pad.buttons[6].value : 0;
    if (rt > 0.05 || (pad.buttons[0] && pad.buttons[0].pressed)) throttle = Math.max(throttle, rt || 1);
    if (lt > 0.05 || (pad.buttons[1] && pad.buttons[1].pressed)) brake = Math.max(brake, lt || 1);
    if (pad.buttons[5] && pad.buttons[5].pressed) boost = true;
    const hb = pad.buttons[2] && pad.buttons[2].pressed; if (hb && !padHornPrev) horn(); padHornPrev = hb;
  }
  if (document.body.classList.contains('touchmode')) {
    if (Math.abs(touch.x) > 0.08) steer = -touch.x;
    if (touch.gas || touch.y < -0.35) throttle = 1;
    if (touch.brake || (touch.y > 0.5 && !touch.gas)) brake = 1;
    boost = boost || touch.y < -0.85;
  }
  return { throttle, brake, steer, boost };
}
// 觸控：左邊搖桿、右邊油門／煞車／喇叭
if (matchMedia('(pointer: coarse)').matches) { document.body.classList.add('touchmode'); $('touch').classList.remove('hidden'); document.querySelector('#scr-title .note').innerHTML = '<span>左邊搖桿轉彎，右邊油門、煞車。</span><span>橫著拿比較好騎。</span>'; }
{
  const stick = $('stick'), knob = $('knob'); let sid = null, cx = 0, cy = 0;
  stick.addEventListener('pointerdown', (e) => { sid = e.pointerId; const r = stick.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; stick.setPointerCapture(sid); move(e); });
  const move = (e) => { if (e.pointerId !== sid) return; let dx = (e.clientX - cx) / 60, dy = (e.clientY - cy) / 60; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } touch.x = dx; touch.y = dy; knob.style.transform = `translate(${dx * 45}px, ${dy * 45}px)`; };
  stick.addEventListener('pointermove', move);
  const end = (e) => { if (e.pointerId !== sid) return; sid = null; touch.x = touch.y = 0; knob.style.transform = ''; };
  stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
  for (const b of document.querySelectorAll('.tb')) {
    const k = b.dataset.k;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.classList.add('on'); if (k === 'horn') horn(); else touch[k] = true; sfx.start(); });
    const up = () => { b.classList.remove('on'); if (k !== 'horn') touch[k] = false; };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
  }
}
for (const b of document.querySelectorAll('.btn')) pressBounce(b);

// ---- 介面 ----
// 直拿的手機上，提示泡泡排在左上那一欄（錢、訂單卡）下面：把那一欄的底邊記成 CSS 變數，
// 訂單卡出現、字換行變高，泡泡都會跟著往下，不會壓到卡片
{
  const tl = document.querySelector('.hud-tl');
  const mark = () => document.documentElement.style.setProperty('--tl-bottom', Math.round(tl.getBoundingClientRect().bottom) + 'px');
  if (tl && window.ResizeObserver) new ResizeObserver(mark).observe(tl);
  addEventListener('resize', mark);
}
// 提示泡泡。重要程度：送達結果、罰單（good／bad）＞玩法提示（info）＞店家與客人的閒聊（say）＞手機推播（push）
const TOAST_RANK = { push: 0, say: 1, info: 2, good: 3, bad: 3 };
let bannerUntil = 0;
// 最多疊幾則：小畫面（手機橫拿很矮、直拿很窄）兩則，三則會把前面的路跟紅綠燈整個蓋住；
// 大字報（天氣變了、罰單、求籤）正在畫面上時再少一則，泡泡才不會疊到大字上
const toastCap = () => (innerHeight < 520 || innerWidth < 480 ? 2 : 3) - (performance.now() < bannerUntil ? 1 : 0);
const worstToast = (box) => { let worst = box.firstChild; for (const c of box.children) if (+c.dataset.rank < +worst.dataset.rank) worst = c; return worst; };
function toast(text, cls = 'info', dur = 2.6, tries = 0) {
  const box = $('toasts'), rank = TOAST_RANK[cls] ?? 2;
  // 同一句話已經在畫面上就換掉舊的，不要疊好幾則一樣的（颱風天連續被東西打到會洗版）
  for (const c of [...box.children]) if (c.textContent === text) c.remove();
  if (box.children.length >= toastCap()) {
    // 滿了就讓位給重要的：送達結果、罰單馬上出來；比較不重要的等一下再說（等三次還沒位子才擠掉最舊的）
    const worst = worstToast(box);
    if (rank < 3 && rank <= +worst.dataset.rank && tries < 3) { setTimeout(() => toast(text, cls, dur, tries + 1), 1300); return; }
    worst.remove();
  }
  const el = document.createElement('div'); el.className = 'toast ' + cls; el.textContent = text; el.dataset.rank = rank;
  box.appendChild(el);
  tween(0.35, Ease.outBack, (k) => { el.style.transform = `translateY(${(1 - k) * -18}px) scale(${0.6 + 0.4 * k})`; el.style.opacity = Math.min(1, k * 2); });
  setTimeout(() => tween(0.3, Ease.inCubic, (k) => { el.style.opacity = 1 - k; el.style.transform = `scale(${1 - 0.2 * k})`; }).then(() => el.remove()), dur * 1000);
}
let bannerTimer = 0;
function banner(small, big, dur = 3.2) {
  const el = $('banner'); $('banner-small').textContent = small; $('banner-big').textContent = big; el.classList.remove('hidden');
  el.style.setProperty('--n', Math.max(4, [...big].length));   // 字多就縮小一點（style.css 的 .banner b）
  bannerUntil = performance.now() + dur * 1000 + 350;
  for (const box = $('toasts'); box.children.length > toastCap();) worstToast(box).remove();   // 讓位給大字
  tween(0.6, Ease.outElastic, (k) => { el.style.transform = `translate(-50%, -50%) scale(${0.3 + 0.7 * k}) rotate(${(1 - k) * -6}deg)`; el.style.opacity = Math.min(1, k * 3); });
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => tween(0.35, Ease.inBack, (k) => { el.style.transform = `translate(-50%, -50%) scale(${1 - 0.6 * k})`; el.style.opacity = 1 - k; }).then(() => el.classList.add('hidden')), dur * 1000);
}
const moneySpring = new Spring(1, 520, 14);
let moneyShown = 0;
function addMoney(n) { G.money += n; moneySpring.value = 1.35; moneySpring.kick(4); }
const WX_ICON = {
  morning: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5" fill="#f08a3c"/></svg>',
  shower: '<svg viewBox="0 0 24 24"><path d="M6 14a4 4 0 0 1 1-7.9A5 5 0 0 1 17 7a3.5 3.5 0 0 1 0 7z" fill="#5b6b78"/><path d="M8 17l-1 3M12 17l-1 3M16 17l-1 3" stroke="#2f7fa8" stroke-width="2" stroke-linecap="round"/></svg>',
  evening: '<svg viewBox="0 0 24 24"><circle cx="12" cy="15" r="5" fill="#f08a3c"/><path d="M3 15h18" stroke="#3a2a1e" stroke-width="2"/></svg>',
  pre: '<svg viewBox="0 0 24 24"><path d="M5 8c4-3 10-3 14 0M5 12c4-3 10-3 14 0M5 16c4-3 10-3 14 0" stroke="#3a2a1e" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
  typhoon: '<svg viewBox="0 0 24 24"><path d="M12 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0M12 3c-5 0-8 3-8 6M12 21c5 0 8-3 8-6" stroke="#e8574a" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg>',
  after: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5" fill="#ffd23f"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3" stroke="#f08a3c" stroke-width="2" stroke-linecap="round"/></svg>',
};

// ---- 天氣事件（換階段時的通知） ----
function onPhase(w) {
  const msgs = {
    morning: ['早安浪港市', '晴朗早晨'],
    shower: ['手機推播：大雷雨即時訊息', '午後雷陣雨'],
    evening: ['雨停了，夕陽出來', '傍晚放晴'],
    pre: ['氣象署發布海上陸上颱風警報', '颱風前夜'],
    typhoon: ['浪港市宣布今天停班停課', '颱風假！'],
    after: ['颱風走了，大家出來收拾', '颱風過後'],
  };
  const m = msgs[w.id]; if (m) banner(m[0], m[1], w.id === 'typhoon' ? 4.2 : 3);
  if (w.id === 'shower') toast(`下雨天外送加成 ×${T.jobs.rainPay}，路很滑小心`, 'info', 3.4);
  if (w.id === 'pre') toast('店家開始拉鐵捲門，大家在搶泡麵', 'info', 3.4);
  if (w.id === 'typhoon') { toast(`颱風天外送加成 ×${T.jobs.typhoonPay}，追到飛走的招牌有獎金`, 'good', 4); }
}
function skipWeather() {
  const w = weatherAt(G.t, T.weather, G.intro);
  G.t += w.left + 0.01;
  toast('天氣快轉：' + w.next.name, 'info', 2);
}
function horn() { sfx.start(); sfx.horn(); }
function setPause(p) {
  G.paused = p; $('scr-pause').classList.toggle('hidden', !p);
  if (p) sfx.ctx && sfx.ctx.suspend(); else sfx.ctx && sfx.ctx.resume();
}
$('btn-pause').addEventListener('click', () => setPause(true));
document.addEventListener('visibilitychange', () => { if (document.hidden && G.state === 'play' && !G.paused) setPause(true); });
$('btn-resume').addEventListener('click', () => setPause(false));
$('btn-skip').addEventListener('click', () => { setPause(false); skipWeather(); });
$('btn-mute').addEventListener('click', (e) => { sfx.setMute(sfx.on); e.target.textContent = '聲音：' + (sfx.on ? '開' : '關'); });
$('btn-shake').addEventListener('click', (e) => { G.shakeOn = !G.shakeOn; e.target.textContent = '畫面震動：' + (G.shakeOn ? '開' : '關'); });

// ---- 外送 ----
function newJob(w) {
  const task = (w.id === 'pre' || w.id === 'typhoon' || w.id === 'after') && G.rnd() < 0.6 ? story.nextTask(w.id, shopTypes, signTypes) : null;
  G.job = task ? makeTaskJob(city, G.rnd, player.x, player.z, task, T.jobs) : makeJob(city, G.rnd, player.x, player.z, w.id, T.jobs);
  const j = G.job;
  if (task && task.cat) {   // 送到那隻貓待的地方
    const c = extras.cats.find((q) => q.look.name === task.cat);
    if (c) { j.to = { x: c.x, z: c.z, addr: `${task.cat}的紙箱` }; j.dist = Math.abs(c.x - j.shop.x) + Math.abs(c.z - j.shop.z); j.time = Math.round(T.jobs.timeBase + j.dist * T.jobs.timePerMeter + 12); j.pay = Math.round((T.jobs.base + j.dist * T.jobs.perMeter) * j.mult); }
  }
  if (!j.shop.type) j.shop.type = j.item === '沙包' ? '' : j.shop.name;
  const sh = story.shop(j.shop.type);
  if (sh && j.shop.name !== '區公所沙包站') j.shop.name = sh.name;
  if (j.to.type === undefined) { const d = story.shop(j.to.addr); if (d) { j.to.type = j.to.addr; j.to.addr = d.name; } }
  j.left = j.time;
  player.heavy = false;
  $('job').classList.remove('hidden');
  sfx.pickup();
  if (task) {
    banner('互助任務', task.title, 3.2);
    toast(task.desc, 'good', 5);
  } else {
    toast(`新單：${j.item}　$${j.pay}${j.mult > 1 ? '（加成 ×' + j.mult + '）' : ''}`, 'info');
    const line = story.acceptLine(j.shop.type, w.id);
    if (line) setTimeout(() => toast(line, 'say', 3.4), 900);
  }
  if (!save.tutorial && G.delivered === 0) setTimeout(() => toast('跟著頭上的黃箭頭和地圖上的橘點去取餐', 'info', 4.5), 1500);
  tween(0.5, Ease.outBack, (k) => { $('job').style.transform = `translateX(${(1 - k) * -280}px)`; });
}
function updateJob(dt, w) {
  const j = G.job;
  if (!j) { G.jobCooldown -= dt; if (G.jobCooldown <= 0) newJob(w); markPick.visible = markDrop.visible = false; return null; }
  if (j.stage === 'drop') j.left -= dt;
  const tgt = j.stage === 'pickup' ? j.shop : j.to;
  markPick.visible = j.stage === 'pickup'; markDrop.visible = j.stage === 'drop';
  const mk = j.stage === 'pickup' ? markPick : markDrop;
  mk.position.set(tgt.x, 0.16, tgt.z);
  const d = Math.hypot(player.x - tgt.x, player.z - tgt.z);
  if (j.stage === 'pickup' && d < 22 && Math.abs(player.speed) > 9 && !j.slowHint) { j.slowHint = true; toast('快到了，放慢速度取餐', 'info', 2.4); }
  if (d < 3.4 && Math.abs(player.speed) < 9) {
    if (j.stage === 'pickup' && j.oneStop && j.hold) {
      // 扶住：停穩在門口才會累積，騎走就慢慢掉回去
      if (Math.abs(player.speed) < 1.5) { j.held += dt; if (!j.holdHint) { j.holdHint = true; toast('停穩扶住，別被風吹走', 'info', 2.4); } }
      else j.held = Math.max(0, j.held - dt * 2);
      if (j.held < j.hold) { $('job-detail').textContent = `扶住招牌　${Math.round(j.held / j.hold * 100)}%`; return tgt; }
    }
    if (j.stage === 'pickup' && j.oneStop) {
      sfx.ding(); story.done.add(j.task);
      banner(j.task, '颱風假，辛苦了', 4.2);
      const sl = story.thanksLine(j.shop.type); if (sl) toast(sl, 'say', 4);
      addMoney(60); G.job = null; G.jobCooldown = 6; markPick.visible = false;
      tween(0.35, Ease.inBack, (k) => { $('job').style.transform = `translateX(${k * -300}px)`; }).then(() => { if (!G.job) $('job').classList.add('hidden'); });
      return null;
    }
    if (j.stage === 'pickup') {
      j.stage = 'drop'; player.heavy = j.heavy; sfx.pickup();
      toast(j.item === '沙包' ? '沙包上車，好重！' : j.heavy ? `${j.item}上車，好重！送去 ${j.to.addr}` : j.fragile ? `老三上車了，騎慢一點，送去 ${j.to.addr}` : `${j.task ? '拿好了' : j.item + ' 取好了'}，送去 ${j.to.addr}`, 'good');
      const pl = !j.task && story.pickupLine(j.shop.type); if (pl) setTimeout(() => toast(pl, 'say', 3.2), 700);
      if (!save.tutorial) setTimeout(() => toast('跟著綠色光柱送過去，越快、越少碰撞，小費越多', 'info', 4.5), 1800);
    } else {
      const res = settle(j, j.left, T.jobs);
      if (extras.luck && res.onTime) { res.tip = Math.round(res.tip * T.jobs.luckTip) + 10; extras.luck = 0; }
      addMoney(res.pay + res.tip); G.ratings.push(res.stars); G.delivered++;
      sfx.ding();
      if (j.task) story.done.add(j.task);
      const cl = j.to.type ? story.thanksLine(j.to.type) : story.customerLine(res.onTime, w.id, G.rnd);
      if (cl) setTimeout(() => toast(j.to.type ? cl : `客人｜${cl}`, 'say', 3.4), 900);
      toast(`${res.onTime ? '送達' : '遲到了'}　+$${res.pay}${res.tip ? '　小費 $' + res.tip : ''}　${'★'.repeat(res.stars)}${'☆'.repeat(5 - res.stars)}`, res.onTime ? 'good' : 'bad', 3.2);
      G.job = null; G.jobCooldown = 2.2; player.heavy = false;
      save.delivered++; writeSave(save);
      if (!save.tutorial) { save.tutorial = true; writeSave(save); setTimeout(() => toast(document.body.classList.contains('touchmode') ? '暫停選單可以快轉天氣，去颱風天看看' : '按 T 可以快轉天氣，去颱風天看看', 'info', 4.5), 3400); setTimeout(() => toast('城市裡躲著 8 隻貓，慢慢騎過去就能摸', 'info', 4.5), 8200); }
      tween(0.35, Ease.inBack, (k) => { $('job').style.transform = `translateX(${k * -300}px)`; }).then(() => { if (!G.job) $('job').classList.add('hidden'); });
    }
  }
  // 介面
  $('job-step').textContent = j.stage === 'pickup' ? `去 ${j.shop.name} ${j.task ? (j.hold ? '收招牌' : '拿' + (j.item === j.task ? '東西' : j.item)) : '取' + (j.item === '沙包' ? '沙包' : '餐')}` : `送到 ${j.to.addr}`;
  $('job-detail').textContent = `${j.task || j.item}　·　還有 ${Math.round(d)} 公尺`;
  const s = Math.max(0, Math.ceil(j.left));
  $('job-timer').textContent = j.stage === 'pickup' ? '取貨中' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  $('job-timer').classList.toggle('hurry', j.stage === 'drop' && j.left < 12);
  $('job-pay').textContent = `$${j.pay}${j.mult > 1 ? ' ×' + j.mult : ''}`;
  $('job-intact').textContent = `餐點完整 ${Math.round(Math.max(0, 1 - j.bumps * T.jobs.bumpLoss) * 100)}%`;
  return tgt;
}

// ---- 警察 ----
function startChase(reason) {
  if (G.chase) return;
  // 在玩家後方的路上出現
  const [fx, fz] = player.fwd;
  let px = player.x - fx * 30, pz = player.z - fz * 30;
  const p = { x: px, z: pz }; grid.resolve(p, 1.4); grid.resolve(p, 1.4);
  G.chase = { x: p.x, z: p.z, h: player.h, v: 8, caught: 0, time: 0, stuck: 0 };
  police.visible = true; sfx.start(); sfx.siren(true);
  toast(reason + '，警察來了！', 'bad', 3);
  $('chase').classList.remove('hidden');
}
function updateChase(dt, t) {
  const c = G.chase; if (!c) return;
  c.time += dt;
  const dx = player.x - c.x, dz = player.z - c.z, d = Math.hypot(dx, dz);
  const want = Math.atan2(dx, dz);
  c.h += clamp(angleDiff(c.h, want), -2.6 * dt, 2.6 * dt);
  c.v = damp(c.v, Math.min(T.police.speed, d < 8 ? Math.max(3, d) : T.police.speed), 2, dt);
  const ox = c.x, oz = c.z;
  c.x += Math.sin(c.h) * c.v * dt; c.z += Math.cos(c.h) * c.v * dt;
  const p = { x: c.x, z: c.z }; const hit = grid.resolve(p, 1.3); c.x = p.x; c.z = p.z;
  if (hit && Math.hypot(c.x - ox, c.z - oz) < c.v * dt * 0.4) { c.stuck += dt; c.h += 1.6 * dt; } else c.stuck = Math.max(0, c.stuck - dt);
  police.position.set(c.x, damp(police.position.y, groundY(city, c.x, c.z), 14, dt), c.z); police.rotation.y = c.h;
  const blink = Math.sin(t * 18) > 0;
  police.userData.red.material.color.set(blink ? '#ff3b30' : '#4a1210'); police.userData.blue.material.color.set(blink ? '#10204a' : '#2f7bff');
  if (d < 3.0) c.caught += dt; else c.caught = Math.max(0, c.caught - dt * 0.5);
  $('chase-bar').style.width = Math.round(clamp(c.caught / T.police.catchTime, 0, 1) * 100) + '%';
  if (c.caught >= T.police.catchTime) {
    G.offenses++;
    const fine = fineFor(G.offenses, T.police), paid = G.offenses - (T.police.warnFirst || 0);
    sfx.bad();
    if (fine > 0) { addMoney(-fine); banner(paid > 1 ? `第 ${paid} 張罰單，罰得更重` : '違規被攔下', `罰款 $${fine}`, 2.4); }
    else { banner('違規被攔下', '這次先勸導', 2.6); toast(`下次再被攔到就開單，罰 $${fineFor(G.offenses + 1, T.police)}`, 'bad', 3.6); }
    endChase();
  } else if (d > T.police.escapeDist || c.time > T.police.chaseMax) {
    toast('甩掉警察了…下次乖乖等紅燈', 'info', 3);
    endChase();
  }
}
function endChase() { G.chase = null; police.visible = false; sfx.siren(false); $('chase').classList.add('hidden'); }

// ---- 小地圖（先畫好整張城，每幀旋轉貼上） ----
const MAP_SCALE = 1.6;
const mapBase = (() => {
  const pad = 40, W = Math.ceil((city.size + pad * 2) * MAP_SCALE);
  const c = document.createElement('canvas'); c.width = c.height = W; const g = c.getContext('2d');
  const X = (x) => (x + pad) * MAP_SCALE;
  g.fillStyle = '#7d8187'; g.fillRect(0, 0, W, W);
  g.fillStyle = '#5aa3c9'; g.fillRect(0, X(city.shoreZ + 14), W, W);
  for (const b of city.blocks) {
    g.fillStyle = { park: '#8fbf6a', temple: '#f0b48a', market: '#f2d27a', port: '#b8b0a2' }[b.type] || '#ebe1cf';
    g.beginPath(); g.roundRect(X(b.x0), X(b.z0), (b.x1 - b.x0) * MAP_SCALE, (b.z1 - b.z0) * MAP_SCALE, 6); g.fill();
  }
  g.fillStyle = '#d9cbb5';
  for (const l of city.lots) g.fillRect(X(l.rect.x0) + 0.5, X(l.rect.z0) + 0.5, (l.rect.x1 - l.rect.x0) * MAP_SCALE - 1, (l.rect.z1 - l.rect.z0) * MAP_SCALE - 1);
  g.font = '900 20px "Huninn","PingFang TC",sans-serif'; g.textAlign = 'center'; g.fillStyle = '#3a2a1e';
  if (city.special.temple) g.fillText('廟', X(city.special.temple.x), X(city.special.temple.z) + 7);
  if (city.special.market) g.fillText('夜市', X((city.special.market.x0 + city.special.market.x1) / 2), X((city.special.market.z0 + city.special.market.z1) / 2) + 7);
  if (city.special.park) g.fillText('公園', X(city.special.park.x), X(city.special.park.z) + 7);
  return { c, X };
})();
const mm = $('minimap').getContext('2d');
function drawMinimap(tgt) {
  const S = 200, cx = S / 2, cy = S / 2;
  mm.save(); mm.clearRect(0, 0, S, S);
  mm.beginPath(); mm.arc(cx, cy, S / 2, 0, 7); mm.clip();
  mm.translate(cx, cy); mm.rotate(Math.PI + player.h);
  mm.drawImage(mapBase.c, -mapBase.X(player.x), -mapBase.X(player.z));
  const dot = (x, z, col, r) => { mm.fillStyle = '#3a2a1e'; mm.beginPath(); mm.arc(mapBase.X(x) - mapBase.X(player.x), mapBase.X(z) - mapBase.X(player.z), r + 3, 0, 7); mm.fill(); mm.fillStyle = col; mm.beginPath(); mm.arc(mapBase.X(x) - mapBase.X(player.x), mapBase.X(z) - mapBase.X(player.z), r, 0, 7); mm.fill(); };
  if (G.route && tgt) {
    mm.strokeStyle = 'rgba(58,42,30,0.9)'; mm.lineWidth = 9; mm.lineJoin = mm.lineCap = 'round';
    const line = () => { mm.beginPath(); G.route.forEach((p, i) => { const X = mapBase.X(p.x) - mapBase.X(player.x), Z = mapBase.X(p.z) - mapBase.X(player.z); if (i) mm.lineTo(X, Z); else mm.moveTo(0, 0); }); mm.stroke(); };
    line(); mm.strokeStyle = G.job && G.job.stage === 'pickup' ? '#f08a3c' : '#3ec27a'; mm.lineWidth = 5; line();
  }
  if (G.chase) dot(G.chase.x, G.chase.z, Math.sin(G.t * 16) > 0 ? '#ff3b30' : '#2f7bff', 6);
  mm.restore();
  // 目標在圈外時畫在邊上
  if (tgt) {
    const dx = (tgt.x - player.x) * MAP_SCALE, dz = (tgt.z - player.z) * MAP_SCALE;
    const a = Math.PI + player.h, rx = dx * Math.cos(a) - dz * Math.sin(a), rz = dx * Math.sin(a) + dz * Math.cos(a);
    const l = Math.hypot(rx, rz), k = Math.min(1, (S / 2 - 14) / (l || 1));
    mm.fillStyle = '#3a2a1e'; mm.beginPath(); mm.arc(cx + rx * k, cy + rz * k, 10, 0, 7); mm.fill();
    mm.fillStyle = G.job && G.job.stage === 'pickup' ? '#f08a3c' : '#3ec27a'; mm.beginPath(); mm.arc(cx + rx * k, cy + rz * k, 7, 0, 7); mm.fill();
  }
  // 玩家（永遠朝上）
  mm.fillStyle = '#fffaf0'; mm.strokeStyle = '#3a2a1e'; mm.lineWidth = 3;
  mm.beginPath(); mm.moveTo(cx, cy - 11); mm.lineTo(cx + 8, cy + 8); mm.lineTo(cx, cy + 4); mm.lineTo(cx - 8, cy + 8); mm.closePath(); mm.fill(); mm.stroke();
}

// ---- 鏡頭 ----
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
function updateCamera(dt, impact) {
  if (G.state === 'title') { titleCamera(); return; }
  const sp = Math.abs(player.speed);
  if (player.speed > -1) G.camYaw += angleDiff(G.camYaw, player.h) * (1 - Math.exp(-4.2 * dt));
  const dist = 7.2 + sp * 0.2, h = 3.14 + sp * 0.06;
  const tx = player.x - Math.sin(G.camYaw) * dist, tz = player.z - Math.cos(G.camYaw) * dist;
  camPos.set(damp(camera.position.x, tx, 9, dt), damp(camera.position.y, h, 6, dt), damp(camera.position.z, tz, 9, dt));
  // 鏡頭不要鑽進樓裡、樹冠裡：往外推
  const p = { x: camPos.x, z: camPos.z }, inWall = grid.resolve(p, 0.6), inTree = trees.avoid(p, camPos.y);
  if (inWall || inTree) { camPos.x = damp(camPos.x, p.x, 20, dt); camPos.z = damp(camPos.z, p.z, 20, dt); }
  if (impact > 2 && G.shakeOn) G.shake.kick(Math.min(8, impact * 0.8));
  G.shake.step(dt);
  const sh = G.shake.value * 0.08;
  camera.position.set(camPos.x + Math.sin(G.t * 53) * sh, camPos.y + Math.cos(G.t * 47) * sh, camPos.z);
  camLook.set(player.x + Math.sin(player.h) * 4.5, 1.14, player.z + Math.cos(player.h) * 4.5);
  camera.lookAt(camLook);
  G.fov.target = 58 + clamp(sp - 10, 0, 12) * 0.8; G.fov.step(dt);
  camera.fov = G.fov.value; camera.updateProjectionMatrix();
}

// 標題畫面：騎士停在路邊，車頭斜斜朝外（正要騎出去），鏡頭從前方路緣看過去，
// 一進來就看到主角長什麼樣子、這是什麼遊戲。橫的畫面騎士在右邊、字在左邊；直的畫面騎士在上半部、字在下面。
// 鏡頭只待在路緣那一小條：再靠裡面是路燈、行道樹、路人走的地方，再靠外面是機車道。
// 位置挑在公園斜對面往東的路邊：騎士背後是公園的樹；這一段路緣在騎士後面 10 公尺、前面 6.5 公尺內
// 沒有行道樹和路燈（有的話，樹會擋在標題字後面、路燈會貼在鏡頭前）。換城市種子要重挑，自動試玩會檢查。
const TITLE = (() => {
  const fx = Math.sin(start.h), fz = Math.cos(start.h), rx = -fz, rz = fx;   // 路的方向（往東）、真正的右手邊（人行道那一側）
  return { fx, fz, rx, rz, x: city.P(4) + city.R / 2 + 9.5, z: city.P(3) + city.R / 2 - 0.7, h: start.h + 0.5 };
})();
// 標題那一欄一定要整個放進畫面，也不能蓋住騎士。手機瀏覽器扣掉網址列以後比螢幕矮很多
// （直拿常常只有 640～700 高、橫拿 320～350），放不下就整欄等比例縮小：
// 直的畫面最多佔下面 57%（上面留給騎士），橫的畫面不超過扣掉上下留邊以後的高度。
const titleBox = { el: document.querySelector('.title'), top: 0, fov: 0, dirty: true };
function fitTitle() {
  const el = titleBox.el, h = el.offsetHeight; titleBox.dirty = false;
  if (!h) return;   // 標題畫面收起來了
  const tall = innerWidth / innerHeight < 1.15, cs = getComputedStyle(el.parentElement), padT = parseFloat(cs.paddingTop) || 0, padB = parseFloat(cs.paddingBottom) || 0;
  const k = Math.min(1, (tall ? innerHeight * 0.57 : innerHeight - padT - padB) / h);
  el.style.transformOrigin = tall ? '50% 100%' : '0 50%';
  el.style.transform = k < 1 ? `scale(${k.toFixed(3)})` : '';
  let r = el.getBoundingClientRect();
  if (k < 1) {
    // 縮小以後擺回該在的位置：直的貼著下面的留邊，橫的上下置中
    // （放不下的時候瀏覽器是從上面開始排，不擺回去會掉出畫面下緣）
    const dy = tall ? innerHeight - padB - r.bottom : (innerHeight - r.height) / 2 - r.top;
    if (Math.abs(dy) > 0.5) { el.style.transform = `translateY(${dy.toFixed(1)}px) scale(${k.toFixed(3)})`; r = el.getBoundingClientRect(); }
  }
  titleBox.top = r.top;
}
addEventListener('resize', () => { titleBox.dirty = true; });
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { titleBox.dirty = true; });   // 字型載好以後那一欄的高度會變
if (window.ResizeObserver) new ResizeObserver(() => { titleBox.dirty = true; }).observe(titleBox.el);        // 換上自己的角色後多一排字，也要重排（騎士身高也會變）
// 騎士連車在鏡頭裡佔多大：把看得到的模型頂點都換到鏡頭座標，回傳左右、上下的斜率範圍（鏡頭要先擺好）。
// 用量的不用猜的：玩家換上自己的角色（.vrm）身高會不一樣。只在視窗大小變了的時候量一次。
const _m4 = new THREE.Matrix4(), _v3 = new THREE.Vector3();
function riderSpan() {
  const out = { tx0: Infinity, tx1: -Infinity, ty0: Infinity, ty1: -Infinity };
  const shown = (o) => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; };
  player.root.updateMatrixWorld(true); camera.updateMatrixWorld();
  player.root.traverse((o) => {
    const pos = o.isMesh && shown(o) && o.geometry.attributes.position; if (!pos) return;
    _m4.multiplyMatrices(camera.matrixWorldInverse, o.matrixWorld);
    for (let i = 0; i < pos.count; i++) {
      _v3.fromBufferAttribute(pos, i).applyMatrix4(_m4);
      const tx = _v3.x / -_v3.z, ty = _v3.y / -_v3.z;
      if (tx < out.tx0) out.tx0 = tx; if (tx > out.tx1) out.tx1 = tx; if (ty < out.ty0) out.ty0 = ty; if (ty > out.ty1) out.ty1 = ty;
    }
  });
  return out;
}
function titleCamera() {
  const { fx, fz, rx, rz } = TITLE, wide = camera.aspect >= 1.15;
  const place = (sway) => {   // sway 0＝正中間的位置（量大小用），1＝加上慢慢前後晃
    const along = (wide ? 4.3 : 6.1) + sway * Math.sin(G.t * 0.21) * 0.3, side = 1.05 + sway * Math.sin(G.t * 0.13) * 0.12;
    camera.position.set(player.x + fx * along + rx * side, 1.36 + sway * Math.sin(G.t * 0.29) * 0.07, player.z + fz * along + rz * side);
    camLook.set(player.x, 1.12, player.z); camera.lookAt(camLook);
  };
  if (titleBox.dirty || camera.fov !== titleBox.fov || !camera.view || !camera.view.enabled || camera.view.fullWidth !== innerWidth || camera.view.fullHeight !== innerHeight) {
    fitTitle();
    const W = innerWidth, H = innerHeight;
    if (wide) {
      // 橫的畫面：把「看的中心」移到右邊，左邊留給標題
      camera.fov = 38; camera.setViewOffset(W, H, -W * 0.21, -H * 0.02, W, H);
    } else {
      // 直的畫面：騎士擺在標題那一欄上面的空位正中間，大小剛好放得下（空位矮就拉廣一點，空位高就拉近一點）
      place(0);
      const sp = riderSpan(), free = Math.max(120, titleBox.top - 8);
      const wantH = Math.min(free * 0.9, W * 0.86 * (sp.ty1 - sp.ty0) / (sp.tx1 - sp.tx0));   // 騎士要畫多高：不超過空位，左右也要放得下
      const tanHalf = clamp(H * (sp.ty1 - sp.ty0) / (2 * wantH), Math.tan(15 * Math.PI / 180), Math.tan(35 * Math.PI / 180));
      const ppu = H / 2 / tanHalf;                 // 斜率 1 在畫面上是幾個畫素
      camera.fov = 2 * Math.atan(tanHalf) * 180 / Math.PI;
      camera.setViewOffset(W, H, ppu * (sp.tx0 + sp.tx1) / 2, H / 2 - ppu * (sp.ty0 + sp.ty1) / 2 - (8 + free / 2), W, H);
    }
    titleBox.fov = camera.fov;
  }
  place(1);
}
// 騎士轉頭看鏡頭，偶爾歪一下頭
const titleLook = () => ({ look: -0.66 + Math.sin(G.t * 0.21) * 0.05, tilt: Math.sin(G.t * 0.9) * 0.035 });

// ---- 主迴圈 ----
let last = performance.now();
const lightFn = (it) => lightState(it, G.t, T.traffic);
const quality = new Quality(); let qLevel = LEVELS[0], qFrame = 0;
function setQuality(k) {
  qLevel = LEVELS[k]; renderer.setPixelRatio(Math.min(maxRatio, qLevel.ratio)); resize();
  const sh = wfx.sun.shadow; sh.mapSize.set(qLevel.shadow, qLevel.shadow); if (sh.map) { sh.map.dispose(); sh.map = null; }
  renderer.shadowMap.autoUpdate = qLevel.every === 1; renderer.shadowMap.needsUpdate = true;
}
function loop(now) {
  const qk = Q.has('fixed') || G.state !== 'play' || G.paused ? -1 : quality.feed(now - last); if (qk >= 0) setQuality(qk);
  if (qLevel.every > 1 && ++qFrame % qLevel.every === 0) renderer.shadowMap.needsUpdate = true;
  const dt = Q.has('fixed') ? 1 / 30 : Math.min(0.05, (now - last) / 1000); last = now;
  if (!G.paused) step(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}
function step(dt) {
  G.t += dt;
  const w = weatherAt(G.t, T.weather, G.intro);
  if (G.state === 'play') {
    const slots = [['weather', 4, 0], ['shop', 24, 0], ['police', 48, 0]];
    if (w.id === 'after') slots.push(['weather', 40, 1], ['shop', 58, 1]);
    for (const [slot, at, k] of slots) if (w.t > at) { const m = story.pushFor(w.index, k, slot); if (m) toast('手機推播　' + m, 'push', 3.6); }
  }
  if (G.state === 'play' && G.lastWx !== w.id) { if (G.lastWx !== null) onPhase(w); G.lastWx = w.id; }
  const wind = wfx.windAt(G.t, w);
  const sheltered = inArcade(city, player.x, player.z);
  let impact = 0, tgt = null;
  if (G.state === 'play') {
    const inp = readInput();
    const puddle = wfx.inPuddle(player.x, player.z);
    const ox = player.x, oz = player.z;
    const r = player.step(dt, inp, { wet: w.wet, rain: w.rain, windX: wind.x * (w.wind > 0.5 ? 1 : 0.3), windZ: wind.z * (w.wind > 0.5 ? 1 : 0.3), puddle, sheltered }, grid);
    impact = r.impact;
    // 撞車
    const p = { x: player.x, z: player.z }, hit = traffic.collidePlayer(p);
    if (hit) {
      player.x = p.x; player.z = p.z;
      const vn = player.vx * hit.nx + player.vz * hit.nz;
      if (vn < 0) { player.vx -= 1.4 * vn * hit.nx; player.vz -= 1.4 * vn * hit.nz; impact = Math.max(impact, -vn + 2); player.clampReverse(); }
      if (hit.v.honk <= 0) { hit.v.honk = 3; sfx.horn(); }
    }
    // 飛行物
    for (const d of wfx.debris) {
      if (d.life <= 0 || d.caught) continue;
      if (Math.hypot(d.x - player.x, d.z - player.z) < 1.6 && d.y < 2.6) {
        d.caught = true; d.life = 0; d.m.visible = false;
        if (d.k === 'sign') { addMoney(T.jobs.signBonus); sfx.ding(); toast(`抓到飛走的招牌！店家謝禮 $${T.jobs.signBonus}`, 'good'); }
        else { impact = Math.max(impact, 5); toast(d.k === 'umbrella' ? '被飛來的雨傘打到' : '被飛來的東西打到', 'bad', 1.6); }
      }
    }
    if (impact > 3.5) { sfx.bump(); if (G.job && G.job.stage === 'drop') { G.job.bumps += G.job.fragile ? 3 : 1; if (G.job.fragile) toast('老三晃了一下，慢一點', 'bad', 2); } }
    if (puddle && Math.abs(player.speed) > 5) emitSplash(player.x, player.z, 3, Math.abs(player.speed));
    // 闖紅燈、騎樓騎車
    if (!G.chase && Math.abs(player.speed) > T.police.redLightMinSpeed) {
      const it = enteredOnRed(city, lightFn, ox, oz, player.x, player.z);
      if (it) { if (G.rnd() < T.police.noticeChance) startChase('闖紅燈'); else toast('闖紅燈…好險沒被看到', 'bad', 2); }
    }
    if (sheltered && Math.abs(player.speed) > 3) {
      G.arcadeWarn -= dt;
      if (G.arcadeWarn <= 0) { G.arcadeWarn = 6; if (!G.chase && G.rnd() < 0.35) startChase('騎樓不能騎車'); else toast('騎樓是走路的地方！', 'bad', 2); }
    }
    const ev = extras.update(dt, G.t, player);
    if (ev && ev.cat) { sfx.ding(); toast(`摸到${ev.cat.look.name}了　貓 ${extras.catCount}/8`, 'good', 3); }
    if (ev && ev.fortune) { sfx.pickup(); banner(`廟口求籤　${ev.fortune.lv}`, ev.fortune.a, 3.2); toast(ev.fortune.b, 'good', 3.6); }
    $('collect').textContent = `貓 ${extras.catCount}/8　·　求籤 ${save.fortunes} 次`;
    tgt = updateJob(dt, w);
    updateChase(dt, G.t);
    sfx.update(player.speed, inp.throttle, w.rain, w.wind, wind.strength);
    // 介面數字
    $('speed').textContent = Math.round(Math.abs(player.speed) * 3.6);
    moneyShown = damp(moneyShown, G.money, 6, dt); moneySpring.step(dt);
    const cash = Math.round(moneyShown);
    $('money').textContent = Math.abs(cash); $('money').style.transform = `scale(${moneySpring.value.toFixed(3)})`;
    $('money').parentElement.classList.toggle('debt', cash < 0);
    const avg = G.ratings.length ? G.ratings.reduce((a, b) => a + b, 0) / G.ratings.length : 0;
    $('rating').textContent = G.ratings.length ? `評價 ${avg.toFixed(1)} ★　·　送了 ${G.delivered} 單` : '還沒有評價';
    $('where').textContent = addressOf(city, player.x, player.z);
    drawMinimap(tgt);
    // 導航箭頭
    if (tgt) {
      G.route = navRoute(city, player.x, player.z, tgt.x, tgt.z);
      const nx = navNext(G.route, player.x, player.z, 6);
      const a = Math.atan2(nx.x - player.x, nx.z - player.z);
      arrow.visible = Math.hypot(tgt.x - player.x, tgt.z - player.z) > 8;
      arrow.position.set(player.x + Math.sin(player.h) * 1.6, player.root.position.y + 2.39 + Math.sin(G.t * 4) * 0.08, player.z + Math.cos(player.h) * 1.6); arrow.rotation.y = a;
    } else { arrow.visible = false; G.route = null; }
  }
  // 天氣介面
  const wxEl = $('wx'); $('wx-name').textContent = w.name; $('wx-icon').innerHTML = WX_ICON[w.id];
  $('wx-next').textContent = `${Math.ceil(w.left)} 秒後 ${w.next.name}`;
  wxEl.classList.toggle('storm', w.id === 'typhoon' || w.id === 'pre');
  // 世界
  if (G.state === 'title') player.idle(dt, { wet: w.wet, rain: w.rain });
  player.sync(G.t, G.state === 'title' ? { wind: w.wind, night: w.night, rain: w.rain, ...titleLook() } : { wind: w.wind, night: w.night, rain: w.rain });
  traffic.update(dt, G.t, lightFn, player, w); traffic.render(player);
  G.scareCd = Math.max(0, G.scareCd - dt);
  if (peds.update(dt, G.t, w, G.state === 'play' ? player : null, player) && G.scareCd <= 0) { G.scareCd = 8; toast(['路人：騎慢一點啦！', '路人：嚇死我了！', '阿伯：人行道是走路的啦'][Math.floor(Math.random() * 3)], 'bad', 2); }
  cm.updateLights(lightFn);
  trees.update(G.t, wind, player);
  cm.setNight(w.night, w.wet);
  kit.update(player, w);
  cm.shutterUniform.value = damp(cm.shutterUniform.value, w.id === 'typhoon' ? 1 : w.id === 'pre' ? 0.55 : 0, 0.6, dt);
  wfx.update(dt, G.t, w, camera, player, wind, () => sfx.thunder());
  for (const m of [markPick, markDrop]) if (m.visible) { m.userData.icon.position.y = 4.2 + Math.abs(Math.sin(G.t * 3.2)) * 0.7; m.userData.ring.scale.setScalar(1 + Math.sin(G.t * 4) * 0.08); }
  // 濺水粒子
  for (let i = 0; i < SPN; i++) { if (spLife[i] <= 0) { spPos[i * 3 + 1] = -10; continue; } spLife[i] -= dt; spVel[i * 3 + 1] -= 12 * dt; for (let a = 0; a < 3; a++) spPos[i * 3 + a] += spVel[i * 3 + a] * dt; }
  splash.geometry.attributes.position.needsUpdate = true;
  updateCamera(dt, impact);
}

function startGame() {
  if (G.state !== 'title') return;
  sfx.start();
  G.state = 'play'; document.body.classList.add('playing');
  $('scr-title').classList.add('hidden'); $('hud').classList.remove('hidden');
  // 標題畫面放著看的時間不算進天氣：按出發一律從頭開始（不然看久一點，一出發就下雨、甚至直接颱風）
  G.t = G.tStart;
  player.reset(start.x, start.z, start.h);
  camera.clearViewOffset(); camera.fov = 58; camera.updateProjectionMatrix();
  camera.position.set(player.x - Math.sin(player.h) * 9, 5, player.z - Math.cos(player.h) * 9); G.camYaw = player.h;
  banner('浪港市　' + weatherAt(G.t, T.weather, G.intro).name, '開始跑單', 2.2);
  G.lastWx = weatherAt(G.t, T.weather, G.intro).id;
}
$('btn-start').addEventListener('click', startGame);
$('btn-rotate-ok').addEventListener('click', () => document.body.classList.add('rotate-ok'));

// ---- 用我自己的角色（.vrm，例如 VRoid Studio 匯出）----
async function useVrm(buf, { keep = true } = {}) {
  const msg = $('vrm-msg'); msg.textContent = '角色上車中…';
  try {
    const { vrm, meta } = await parseVrm(buf);
    player.setCustomRider(poseForRide(vrm), vrm);
    if (keep) await saveVrm(buf).catch(() => {});
    msg.textContent = '騎士：' + meta.name + (meta.author ? '（作者 ' + meta.author + '）' : '') + (meta.onlyAuthor ? '　這個角色的作者只允許本人使用' : '');
    $('btn-vrm-clear').classList.remove('hidden');
    window.__game && (window.__game.vrm = vrm);
  } catch (e) { msg.textContent = '讀不了這個檔案：' + (e.message || e); }
}
// 手機：進階功能收進右上角的「更多」，標題那一欄留給「出發」；移出那一欄也就不會跟著 fitTitle 縮到按不到
const vrmRow = document.querySelector('#scr-title .vrm-row');
if (vrmRow && document.body.classList.contains('touchmode')) {
  const box = document.createElement('div'), more = document.createElement('button');
  box.className = 'title-more'; more.className = 'btn small'; more.id = 'btn-more'; more.textContent = '更多'; more.setAttribute('aria-expanded', 'false');
  box.append(more, vrmRow); $('scr-title').append(box);
  more.addEventListener('click', () => more.setAttribute('aria-expanded', String(box.classList.toggle('open'))));
}
$('btn-vrm').addEventListener('click', () => $('vrm-file').click());
$('vrm-file').addEventListener('change', async (e) => { const f = e.target.files[0]; if (f) await useVrm(await f.arrayBuffer()); e.target.value = ''; });
$('btn-vrm-clear').addEventListener('click', async () => { player.setCustomRider(null); await clearVrm(); $('vrm-msg').textContent = ''; $('btn-vrm-clear').classList.add('hidden'); });
if (Q.get('vrm')) await useVrm(await (await fetch(Q.get('vrm'))).arrayBuffer(), { keep: false });
else { const saved = await loadSavedVrm(); if (saved) await useVrm(saved, { keep: false }); }

loadBar(1, '好了！');
player.reset(TITLE.x, TITLE.z, TITLE.h);
$('scr-load').classList.add('hidden'); $('scr-title').classList.remove('hidden');
if (Q.has('play')) startGame();
requestAnimationFrame(loop);
