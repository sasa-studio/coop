// 輸入：同一個鍵盤兩個人（1P 沙沙 WASD、2P 呼嚕 方向鍵），加上手把（第 1 支給 1P、第 2 支給 2P）。
// 單人模式：兩組鍵都控制目前的角色，Tab（手把 LB／RB／Y）切換角色。
import { BTN } from './sim.js';

const KEYS = [
  { L: ['KeyA'], R: ['KeyD'], J: ['KeyW', 'Space'], A: ['KeyS', 'KeyF'] },
  { L: ['ArrowLeft'], R: ['ArrowRight'], J: ['ArrowUp'], A: ['ArrowDown', 'Slash', 'Numpad0', 'Enter'] },
];
const GAME_KEYS = new Set(['KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyF', 'Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Slash', 'Numpad0', 'Tab', 'Escape', 'Enter']);

export class Input {
  constructor() {
    this.down = new Set();
    this.tap = new Set();       // 按下後至少要被規則讀到一格：很快的點按（按下放開不到 1/60 秒）也不會被吃掉
    this.pressed = [];          // 這一幀新按下的鍵（給選單用）
    this.padPrev = [0, 0];
    this.padPressed = [0, 0];   // 這一幀手把新按下的「選單」鍵：1＝確認 2＝返回 4＝切換 8＝暫停
    addEventListener('keydown', (e) => {
      if (GAME_KEYS.has(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.push(e.code);
      this.down.add(e.code);
      this.tap.add(e.code);
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('blur', () => { this.down.clear(); this.tap.clear(); this.touchPtr.clear(); this.touch = 0; });
    // 觸控按鈕（手機）：每根手指各自記在哪顆按鈕上，手指滑到別顆也跟著換（左右來回滑不用放開）
    this.touch = 0; this.touchTap = 0; this.touchPtr = new Map();
  }

  // 綁定畫面上的觸控按鈕：pad 裡的每顆按鈕有 data-bit（BTN 的位元）
  bindTouch(pad) {
    const bitAt = (x, y) => { const el = document.elementFromPoint(x, y); const b = el && el.closest && el.closest('[data-bit]'); return b && pad.contains(b) ? +b.dataset.bit : 0; };
    const update = () => {
      let v = 0; for (const b of this.touchPtr.values()) v |= b;
      this.touchTap |= v & ~this.touch; this.touch = v;
      pad.querySelectorAll('[data-bit]').forEach((el) => el.classList.toggle('down', (v & +el.dataset.bit) !== 0));
    };
    pad.addEventListener('pointerdown', (e) => { e.preventDefault(); try { pad.setPointerCapture(e.pointerId); } catch (_) { /* 無妨 */ } this.touchPtr.set(e.pointerId, bitAt(e.clientX, e.clientY)); update(); });
    pad.addEventListener('pointermove', (e) => { if (!this.touchPtr.has(e.pointerId)) return; this.touchPtr.set(e.pointerId, bitAt(e.clientX, e.clientY)); update(); });
    const end = (e) => { this.touchPtr.delete(e.pointerId); update(); };
    pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end); pad.addEventListener('lostpointercapture', end);
  }
  touchBits() { return this.touch | this.touchTap; }

  keyBits(set) {
    let b = 0;
    for (const k of set.L) if (this.down.has(k) || this.tap.has(k)) b |= BTN.L;
    for (const k of set.R) if (this.down.has(k) || this.tap.has(k)) b |= BTN.R;
    for (const k of set.J) if (this.down.has(k) || this.tap.has(k)) b |= BTN.J;
    for (const k of set.A) if (this.down.has(k) || this.tap.has(k)) b |= BTN.A;
    return b;
  }

  pads() {
    const list = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
    return list.slice(0, 2);
  }

  padBits(pad) {
    if (!pad) return 0;
    const b = (i) => pad.buttons[i] && pad.buttons[i].pressed, ax = pad.axes[0] || 0;
    let v = 0;
    if (ax < -0.35 || b(14)) v |= BTN.L;
    if (ax > 0.35 || b(15)) v |= BTN.R;
    if (b(0)) v |= BTN.J;
    if (b(1) || b(2)) v |= BTN.A;
    return v;
  }
  padMenu(pad) {
    if (!pad) return 0;
    const b = (i) => pad.buttons[i] && pad.buttons[i].pressed;
    return (b(0) ? 1 : 0) | (b(1) ? 2 : 0) | (b(3) || b(4) || b(5) ? 4 : 0) | (b(9) ? 8 : 0);
  }

  // 每幀開頭呼叫一次
  poll() {
    const pads = this.pads();
    for (let i = 0; i < 2; i++) {
      const m = this.padMenu(pads[i]);
      this.padPressed[i] = m & ~this.padPrev[i];
      this.padPrev[i] = m;
    }
    this.padsConnected = pads.length;
  }
  endFrame() { this.pressed.length = 0; }

  // 兩位玩家這一格的按鍵（solo＝單人模式，active＝目前操作的角色）
  bits(solo, active) {
    const pads = this.pads();
    const k0 = this.keyBits(KEYS[0]), k1 = this.keyBits(KEYS[1]);
    const p0 = this.padBits(pads[0]), p1 = this.padBits(pads[1]);
    const t = this.touchBits();
    if (solo) {
      const all = k0 | k1 | p0 | p1 | t;
      return active === 0 ? [all, 0] : [0, all];
    }
    return [k0 | p0 | t, k1 | p1];
  }

  // 規則走完一格後呼叫：點按已經被讀到了，之後就照實際按住的狀態
  consumeTaps() { this.tap.clear(); this.touchTap = 0; }

  // 選單用：某位玩家這一幀有沒有按「跳／確認」
  joinPressed(i) {
    const keys = i === 0 ? ['KeyW', 'Space', 'KeyS'] : ['ArrowUp', 'Enter', 'ArrowDown'];
    return this.pressed.some((k) => keys.includes(k)) || (this.padPressed[i] & 1) !== 0;
  }
  any(...codes) { return this.pressed.some((k) => codes.includes(k)); }
  confirm() { return this.any('Enter', 'Space', 'KeyW', 'ArrowUp') || ((this.padPressed[0] | this.padPressed[1]) & 1) !== 0; }
  swap() { return this.any('Tab') || ((this.padPressed[0] | this.padPressed[1]) & 4) !== 0; }
  pause() { return this.any('Escape', 'KeyP') || ((this.padPressed[0] | this.padPressed[1]) & 8) !== 0; }
}
