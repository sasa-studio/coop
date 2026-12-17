// 收集要素與小互動：城市裡的貓（騎過去慢慢停下來就能摸）、廟口求籤。進度存在瀏覽器裡。
import * as THREE from 'three';
import { toon, addOutline } from './toon.js';
import { Spring, Ease } from './ease.js';
import { rng, angleDiff } from './util.js';

const SAVE_KEY = 'typhoon-save-v1';
export function loadSave() {
  try { return Object.assign({ cats: [], fortunes: 0, best: 0, delivered: 0, tutorial: false }, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); }
  catch { return { cats: [], fortunes: 0, best: 0, delivered: 0, tutorial: false }; }
}
export function writeSave(s) { try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch { /* 無痕模式存不了就算了 */ } }

// 籤詩（原創，短短兩句，跟天氣有關）
export const FORTUNES = [
  { lv: '上上籤', a: '雨過天青路自平', b: '下一單小費多三成' },
  { lv: '上籤', a: '順風騎車不費油', b: '下一單小費多三成' },
  { lv: '中籤', a: '紅燈停時好看雲', b: '慢慢騎，客人等得起' },
  { lv: '上籤', a: '騎樓燈下逢舊識', b: '下一單小費多三成' },
  { lv: '中籤', a: '颱風過後街更亮', b: '收拾好了再出發' },
  { lv: '上上籤', a: '港口燈塔照歸人', b: '下一單小費多三成' },
  { lv: '中籤', a: '水窪雖淺莫猛衝', b: '濺到路人要道歉' },
  { lv: '上籤', a: '一碗熱湯送到家', b: '下一單小費多三成' },
];

const CAT_LOOKS = [
  { name: '橘子', body: '#f2a24a', belly: '#fff3dc' },
  { name: '黑糖', body: '#3d3636', belly: '#f4f1ea' },
  { name: '三花', body: '#f4f1ea', belly: '#e8a05a' },
  { name: '芝麻', body: '#8c8580', belly: '#e9e2d6' },
  { name: '奶茶', body: '#d8b48a', belly: '#fff3dc' },
  { name: '虎斑', body: '#b9824a', belly: '#f1e2c8' },
  { name: '白白', body: '#fbf8f2', belly: '#f7d6d6' },
  { name: '煤球', body: '#2b2626', belly: '#3d3636' },
];

function buildCat(look) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), toon(look.body)); body.scale.set(0.9, 0.8, 1.3); body.position.y = 0.3; addOutline(body, 0.8);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), toon(look.belly)); belly.position.set(0, 0.24, 0.12); belly.scale.set(0.9, 0.7, 1.1);
  const head = new THREE.Group(); head.position.set(0, 0.58, 0.28);
  const hd = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), toon(look.body)); hd.scale.set(1.1, 0.95, 1); addOutline(hd, 0.8);
  const earG = new THREE.ConeGeometry(0.08, 0.16, 4);
  for (const s of [-1, 1]) { const e = new THREE.Mesh(earG, toon(look.body)); e.position.set(s * 0.12, 0.18, 0); e.rotation.z = -s * 0.25; addOutline(e, 0.7); head.add(e); }
  const eyeG = new THREE.SphereGeometry(0.028, 8, 6), eyeM = new THREE.MeshBasicMaterial({ color: '#2a2222' });
  for (const s of [-1, 1]) { const e = new THREE.Mesh(eyeG, eyeM); e.position.set(s * 0.08, 0.02, 0.18); head.add(e); }
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), new THREE.MeshBasicMaterial({ color: '#e88a8a' })); nose.position.set(0, -0.04, 0.2); head.add(nose);
  head.add(hd);
  const tail = new THREE.Group(); tail.position.set(0, 0.38, -0.32);
  const tm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.5, 8), toon(look.body)); tm.position.y = 0.25; addOutline(tm, 0.7); tail.add(tm); tail.rotation.x = -0.5;
  g.add(body, belly, head, tail);
  g.userData = { head, tail, body };
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

function heartTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#3a2a1e'; g.beginPath(); g.moveTo(32, 58); g.bezierCurveTo(-8, 30, 12, 0, 32, 18); g.bezierCurveTo(52, 0, 72, 30, 32, 58); g.fill();
  g.fillStyle = '#ff6f8a'; g.beginPath(); g.moveTo(32, 50); g.bezierCurveTo(2, 28, 16, 8, 32, 24); g.bezierCurveTo(48, 8, 62, 28, 32, 50); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Extras {
  constructor(scene, city, save) {
    this.city = city; this.save = save;
    const r = rng(city.cfg.seed + 11);
    // 貓的位置：廟埕、夜市、公園、幾個騎樓下、港口
    const spots = [];
    const T = city.special.temple; if (T) spots.push([T.x + 6, T.z + 8, 0]);
    const M = city.special.market; if (M) spots.push([M.x0 + 6, M.z0 + 10, 1]);
    const P = city.special.park; if (P) spots.push([P.x + 8, P.z + 6.5, 2]);
    const arc = city.lots.filter((l) => l.arcadeRect);
    while (spots.length < 7) { const l = r.pick(arc); const a = l.arcadeRect; spots.push([(a.x0 + a.x1) / 2, (a.z0 + a.z1) / 2, 0]); }
    spots.push([city.size * 0.62, city.shoreZ + 2, 0]);
    this.cats = spots.map((s, i) => {
      const m = buildCat(CAT_LOOKS[i]); m.position.set(s[0], 0.17, s[1]); m.rotation.y = r() * Math.PI * 2; scene.add(m);
      return { i, m, x: s[0], z: s[1], look: CAT_LOOKS[i], got: save.cats.includes(i), ph: r() * 6, pop: new Spring(1, 300, 10) };
    });
    this.heart = new THREE.Sprite(new THREE.SpriteMaterial({ map: heartTexture(), transparent: true, depthTest: false }));
    this.heart.scale.set(0.9, 0.9, 1); this.heart.visible = false; this.heart.renderOrder = 11; scene.add(this.heart);
    this.heartT = 0;
    this.fortuneCd = 0; this.luck = 0;
  }
  get catCount() { return this.cats.filter((c) => c.got).length; }

  // 回傳事件：{ cat } 或 { fortune }
  update(dt, t, player) {
    const sp = Math.abs(player.speed);
    let ev = null;
    for (const c of this.cats) {
      const u = c.m.userData;
      u.tail.rotation.z = Math.sin(t * 2.2 + c.ph) * 0.4;
      u.body.scale.y = 0.8 + Math.sin(t * 2 + c.ph) * 0.02;
      const d = Math.hypot(player.x - c.x, player.z - c.z);
      // 玩家靠近時轉頭看
      const look = d < 8 ? angleDiff(c.m.rotation.y, Math.atan2(player.x - c.x, player.z - c.z)) : Math.sin(t * 0.5 + c.ph) * 0.3;
      u.head.rotation.y = Math.max(-1, Math.min(1, look));
      // 騎太快衝過去，貓會嚇到縮一下
      if (d < 3 && sp > 7) { c.pop.value = 0.75; }
      c.pop.step(dt); const s = c.pop.value; c.m.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s));
      if (d < 2.4 && sp < 3.5 && !c.got) {
        c.got = true; this.save.cats.push(c.i); writeSave(this.save);
        c.pop.value = 1.35; c.pop.kick(3);
        this.heart.visible = true; this.heart.position.set(c.x, 1.4, c.z); this.heartT = 1.4;
        ev = { cat: c };
      }
    }
    if (this.heartT > 0) {
      this.heartT -= dt; const k = 1 - this.heartT / 1.4;
      this.heart.position.y = 1.2 + Ease.outCubic(k) * 1.2; this.heart.material.opacity = 1 - Ease.inCubic(k);
      if (this.heartT <= 0) this.heart.visible = false;
    }
    // 廟口求籤：在香爐前停下來
    this.fortuneCd = Math.max(0, this.fortuneCd - dt);
    const B = this.city.special.burner;
    if (B && this.fortuneCd <= 0 && sp < 1.2 && Math.hypot(player.x - B.x, player.z - B.z) < 4.2) {
      const f = FORTUNES[Math.floor(Math.random() * FORTUNES.length)];
      this.fortuneCd = 90; this.save.fortunes++; writeSave(this.save);
      if (f.b.includes('小費')) this.luck = 1;
      ev = { fortune: f };
    }
    return ev;
  }
}
