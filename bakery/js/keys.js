// 按鍵設定（老闆 12/30 試玩：「按鍵應該是可以自己設定的對吧」）：鍵盤左、鍵盤右、手把各自可改，存在這台裝置。
// 純資料與規則，不碰畫面（設定畫面在 keys_ui.js），tests/test.mjs 會測。
export const ACTIONS = [['up', '往上走'], ['down', '往下走'], ['left', '往左走'], ['right', '往右走'], ['grab', '拿／放'], ['act', '動作（揉、洗、丟）'], ['dash', '衝刺']];
const DEFAULTS = {
  kb1: { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], grab: ['KeyF', 'Space'], act: ['KeyG'], dash: ['ShiftLeft', 'KeyQ'] },
  kb2: { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], grab: ['KeyK', 'Enter', 'Numpad0'], act: ['KeyL', 'ShiftRight', 'NumpadDecimal'], dash: ['KeyJ', 'Slash', 'NumpadEnter'] },
};
const PAD_DEFAULT = { grab: 0, act: 2, dash: 1 };
const copy = (o) => JSON.parse(JSON.stringify(o));
// 目前的設定（輸入、提示小卡、大廳說明都讀這兩個，改了馬上生效）
export const KEYS = copy(DEFAULTS);
export const PAD = { ...PAD_DEFAULT };

// 不能拿來用的鍵：暫停、換廚師、瀏覽器自己的功能鍵
const RESERVED = new Set(['Escape', 'KeyP', 'Tab', 'MetaLeft', 'MetaRight', 'ContextMenu', 'CapsLock', 'NumLock', 'ScrollLock', 'PrintScreen']);
export const canUse = (code) => !!code && !RESERVED.has(code) && !/^F\d+$/.test(code) && !/^(Browser|Media|Audio|Launch|Lang)/.test(code);
const PAD_OK = new Set([0, 1, 2, 3, 6, 7]); // LB／RB 換廚師、選單鍵暫停、十字鍵走路，不給改

// 換一個鍵。這個鍵原本別人在用的話，兩個動作對調，永遠不會有兩個動作共用一個鍵，也不會有動作沒有鍵
export function setKey(who, act, code) {
  if (!KEYS[who] || !KEYS[who][act] || !canUse(code)) return null;
  const old = KEYS[who][act][0];
  let swapped = null;
  for (const w of Object.keys(KEYS)) for (const a of Object.keys(KEYS[w])) {
    if ((w === who && a === act) || !KEYS[w][a].includes(code)) continue;
    KEYS[w][a] = KEYS[w][a].filter((c) => c !== code);
    if (!KEYS[w][a].length) { KEYS[w][a] = [old]; swapped = { who: w, act: a }; }
  }
  KEYS[who][act] = [code];
  return { swapped };
}
export function setPad(act, btn) {
  if (!(act in PAD) || !PAD_OK.has(btn)) return null;
  const other = Object.keys(PAD).find((a) => a !== act && PAD[a] === btn);
  if (other) PAD[other] = PAD[act];
  PAD[act] = btn;
  return { swapped: other ? { who: 'pad', act: other } : null };
}
export function resetKeys() { Object.assign(KEYS, copy(DEFAULTS)); Object.assign(PAD, PAD_DEFAULT); }

// 存檔：沒改過就不存；讀回來有缺、重複或不能用的鍵，整份當作沒設定過
export const dumpKeys = () => (JSON.stringify([KEYS, PAD]) === JSON.stringify([DEFAULTS, PAD_DEFAULT]) ? undefined : copy({ kb: KEYS, pad: PAD }));
export function loadKeys(s) {
  resetKeys();
  if (!s || !s.kb) return false;
  const seen = new Set(), next = {};
  for (const w of Object.keys(DEFAULTS)) {
    next[w] = {};
    for (const a of Object.keys(DEFAULTS[w])) {
      const l = s.kb[w] && s.kb[w][a];
      if (!Array.isArray(l) || !l.length || !l.every((c) => typeof c === 'string' && canUse(c) && !seen.has(c) && seen.add(c))) return false;
      next[w][a] = [...l];
    }
  }
  const pad = Object.keys(PAD_DEFAULT).map((a) => s.pad && s.pad[a]);
  Object.assign(KEYS, next);
  if (pad.every((b) => PAD_OK.has(b)) && new Set(pad).size === pad.length) Object.keys(PAD_DEFAULT).forEach((a, i) => { PAD[a] = pad[i]; });
  return true;
}

const LABEL = { Space: '空白鍵', Enter: 'Enter', ShiftLeft: '左 Shift', ShiftRight: '右 Shift', ControlLeft: '左 Ctrl', ControlRight: '右 Ctrl', AltLeft: '左 Alt', AltRight: '右 Alt', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
  Backspace: '倒退鍵', Slash: '/', Backslash: '\\', Comma: ',', Period: '.', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', Backquote: '`',
  NumpadEnter: '數字 Enter', NumpadDecimal: '數字 .', NumpadAdd: '數字 +', NumpadSubtract: '數字 -', NumpadMultiply: '數字 *', NumpadDivide: '數字 /' };
export const keyLabel = (c) => LABEL[c] || (/^Key./.test(c) ? c.slice(3) : /^Digit/.test(c) ? c.slice(5) : /^Numpad\d/.test(c) ? '數字 ' + c.slice(6) : c);
const PAD_LABEL = { 0: 'A', 1: 'B', 2: 'X', 3: 'Y', 6: 'LT', 7: 'RT' };
export const padLabel = (b) => PAD_LABEL[b] || '按鈕 ' + b;

// 每位玩家看到的按鍵名稱：提示小卡、教學、大廳
export function keyNames(ctrl) {
  if (ctrl === 'touch') return { move: '左邊的搖桿', grab: '拿放', act: '動作', dash: '衝' };
  if (ctrl && ctrl.startsWith('pad')) return { move: '左搖桿', grab: padLabel(PAD.grab), act: padLabel(PAD.act), dash: padLabel(PAD.dash) };
  const k = KEYS[ctrl === 'kb2' ? 'kb2' : 'kb1'], m = ['up', 'left', 'down', 'right'].map((a) => k[a][0]);
  const move = m.join() === 'ArrowUp,ArrowLeft,ArrowDown,ArrowRight' ? '方向鍵' : m.map(keyLabel).join(m.every((c) => /^Key./.test(c)) ? '' : ' ');
  return { move, grab: keyLabel(k.grab[0]), act: keyLabel(k.act[0]), dash: keyLabel(k.dash[0]) };
}
export const hintOf = (ctrl) => { const n = keyNames(ctrl); return `${n.move} 走　${n.grab} 拿放　${n.act} 動作　${n.dash} 衝刺`; };
