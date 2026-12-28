// 開冷門的畫：五種台灣的門、門後的房間與人，全部用 SVG 畫（沒有圖檔，放大也清楚）。
// 每扇門回傳 { kind, wall, leaves }：kind 決定怎麼開（swing 往內推、roll 往上捲、slide 往旁邊拉），開門動作在 style.css。

const rng = (seed) => { let s = (seed * 9301 + 49297) % 233280; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; };
const svg = (w, h, body, cls = '') => `<svg class="${cls}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">${body}</svg>`;
const rect = (x, y, w, h, fill, r = 0, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${more}/>`;
const line = (x1, y1, x2, y2, c, w = 2) => `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="${c}" stroke-width="${w}" stroke-linecap="round" fill="none"/>`;

// ---- 1 紅鐵門：雙開、上半截鏤空的直條、下半截壓花鐵板 ----
function redGate(side) {
  const m = side === 'l' ? '' : 'transform="translate(120 0) scale(-1 1)"';
  let bars = '';
  for (let i = 0; i < 6; i++) bars += rect(17 + i * 16, 22, 5, 88, '#8f1d25', 2.5);
  const lozenge = (cy) => `<path d="M60 ${cy - 34}L96 ${cy}L60 ${cy + 34}L24 ${cy}Z" fill="none" stroke="#8f1d25" stroke-width="5" stroke-linejoin="round"/><path d="M60 ${cy - 17}L78 ${cy}L60 ${cy + 17}L42 ${cy}Z" fill="#d5434a"/>`;
  return svg(120, 360, `<g ${m}>${rect(0, 0, 120, 360, '#bf2f37')}${rect(0, 0, 6, 360, '#a3252d')}${rect(114, 0, 6, 360, '#a3252d')}
    ${rect(12, 16, 96, 100, '#e7b9a4', 3)}${bars}${rect(12, 60, 96, 6, '#8f1d25', 2)}
    ${rect(12, 128, 96, 98, '#c93a42', 3)}${rect(12, 238, 96, 104, '#c93a42', 3)}${lozenge(177)}${lozenge(290)}
    ${side === 'l' ? `${rect(94, 186, 15, 34, '#e0b64c', 4)}<circle cx="101.5" cy="196" r="4.5" fill="#8a6a1e"/><path d="M101.5 199v9" stroke="#8a6a1e" stroke-width="3" stroke-linecap="round"/>`
    : `${rect(90, 178, 20, 6, '#7d1820', 3)}<circle cx="101" cy="204" r="10" fill="none" stroke="#e0b64c" stroke-width="5"/>`}
    ${side === 'l' ? rect(30, 246, 60, 10, '#7d1820', 3) : ''}</g>`);
}
// ---- 2 綠紗門：木框、紗網、下面一片綠木板 ----
function screenDoor() {
  let net = '';
  for (let x = 34; x < 210; x += 11) net += `<path d="M${x} 28V214" stroke="#5e8f78" stroke-width="1"/>`;
  for (let y = 36; y < 214; y += 11) net += `<path d="M28 ${y}H212" stroke="#5e8f78" stroke-width="1"/>`;
  return svg(240, 360, `${rect(0, 0, 240, 360, '#3c7d62')}${rect(26, 26, 188, 190, '#a9c8b4', 2)}${net}
    ${rect(114, 26, 12, 190, '#3c7d62')}${rect(26, 112, 188, 12, '#3c7d62')}
    ${rect(26, 240, 88, 94, '#326b53', 2)}${rect(126, 240, 88, 94, '#326b53', 2)}${rect(36, 250, 68, 74, '#468d70', 2)}${rect(136, 250, 68, 74, '#468d70', 2)}
    ${rect(0, 0, 240, 5, '#4f9a7c')}${rect(0, 0, 5, 360, '#4f9a7c')}
    ${rect(218, 176, 8, 46, '#d9d3c0', 4)}<path d="M28 196l26 18" stroke="#f0e9d6" stroke-width="9" stroke-linecap="square"/><path d="M52 190l-18 26" stroke="#f0e9d6" stroke-width="9" stroke-linecap="square"/>`);
}
// ---- 3 鐵捲門 ----
function shutter() {
  let s = '';
  for (let y = 0; y < 360; y += 15) s += rect(0, y, 240, 15, '#9aa7b3') + rect(0, y, 240, 4, '#b9c4cd') + rect(0, y + 12, 240, 3, '#74828f');
  return svg(240, 360, `${s}${rect(0, 338, 240, 22, '#66737f')}${rect(98, 344, 44, 8, '#3d4852', 4)}
    <g transform="rotate(-3 120 190)">${rect(56, 158, 128, 58, '#f3c63f', 3)}<text x="120" y="184" class="stk">內有冷門</text><text x="120" y="204" class="stk s">請大力拉</text></g>
    <g opacity=".5">${line(22, 262, 40, 262, '#5b6974', 2)}${line(196, 96, 216, 96, '#5b6974', 2)}${line(190, 292, 222, 292, '#5b6974', 2)}</g>`);
}
// ---- 4 海棠花玻璃木拉門：左右兩片 ----
function glassDoor(side) {
  let g = `<defs><pattern id="hai${side}" width="22" height="22" patternUnits="userSpaceOnUse">${rect(0, 0, 22, 22, '#c5dccf')}
    <g fill="#dcebe1"><ellipse cx="11" cy="5.5" rx="3.2" ry="4.4"/><ellipse cx="11" cy="16.5" rx="3.2" ry="4.4"/><ellipse cx="5.5" cy="11" rx="4.4" ry="3.2"/><ellipse cx="16.5" cy="11" rx="4.4" ry="3.2"/></g><circle cx="11" cy="11" r="1.8" fill="#a5c4b3"/><circle cx="0" cy="0" r="2" fill="#b1cdbd"/><circle cx="22" cy="22" r="2" fill="#b1cdbd"/><circle cx="22" cy="0" r="2" fill="#b1cdbd"/><circle cx="0" cy="22" r="2" fill="#b1cdbd"/></pattern></defs>`;
  g += rect(0, 0, 120, 360, '#7b4a2c') + rect(0, 0, 4, 360, '#925c39');
  for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) g += rect(12 + c * 50, 14 + r * 78, 46, 72, `url(#hai${side})`);
  g += rect(12, 254, 96, 92, '#6a3e23', 2) + rect(20, 262, 80, 76, '#85522f', 2) + line(20, 288, 100, 288, '#6a3e23', 2) + line(20, 313, 100, 313, '#6a3e23', 2);
  const hx = side === 'l' ? 101 : 9;
  g += rect(hx, 168, 10, 38, '#3f2413', 5) + rect(hx + 3, 172, 4, 30, '#c79a4b', 2);
  return svg(120, 360, g);
}
// ---- 5 冷凍庫門：不鏽鋼、大把手、溫度表 ----
function freezer() {
  let rivet = '';
  for (let y = 22; y < 350; y += 45) rivet += `<circle cx="14" cy="${y}" r="3.5" fill="#93a6b1"/><circle cx="226" cy="${y}" r="3.5" fill="#93a6b1"/>`;
  return svg(240, 360, `${rect(0, 0, 240, 360, '#b7c7d0')}${rect(7, 7, 226, 346, '#cfdce2', 6)}${rect(26, 26, 188, 308, '#dbe6eb', 10)}
    <path d="M44 330L150 30H190L84 330Z" fill="#e8f0f3"/><path d="M96 330L202 30H210L104 330Z" fill="#e8f0f3"/>${rivet}
    ${rect(66, 58, 108, 48, '#17333d', 6)}<text x="120" y="93" class="led">-18°C</text>
    ${rect(176, 168, 24, 66, '#8fa2ad', 7)}${rect(94, 190, 96, 20, '#4b5d68', 10)}${rect(94, 190, 96, 7, '#6d808b', 4)}<circle cx="188" cy="200" r="15" fill="#d8463f"/><circle cx="188" cy="200" r="6" fill="#f3b1a8"/>
    <path d="M26 334C40 316 52 326 66 318C82 308 92 326 110 322C128 316 140 330 158 324C176 316 196 328 214 316V334Z" fill="#f7fbfc"/>
    <path d="M26 26H214C206 40 196 34 186 40C170 50 160 34 142 38C122 44 108 34 92 40C70 50 52 34 26 44Z" fill="#f7fbfc"/>`);
}
export const DOORS_ART = [
  { kind: 'swing2', name: '紅鐵門', wall: 'tile', leaves: [redGate('l'), redGate('r')] },
  { kind: 'swing1', name: '綠紗門', wall: 'dado', leaves: [screenDoor()] },
  { kind: 'roll', name: '鐵捲門', wall: 'night', leaves: [shutter()] },
  { kind: 'slide', name: '花玻璃拉門', wall: 'terrazzo', leaves: [glassDoor('l'), glassDoor('r')] },
  { kind: 'swing1 heavy', name: '冷凍庫', wall: 'panel', leaves: [freezer()] },
];

// ---- 人：原點在腰部中間，往上畫 ----
const SKIN = ['#f0c39d', '#e3ad83', '#f6d2b3', '#cf9468'];
const HAIR = ['#2b2320', '#3b2c25', '#4d3427', '#1f2430', '#8c8a88'];
const CLOTH = ['#d8463f', '#2f6f8f', '#e8b23a', '#4b8a63', '#e98f6b', '#6b5a94', '#f2ede2', '#34506b'];
function person(x, y, k, seed, { wave = false, shock = false, delay = 0, hair = null } = {}) {
  const r = rng(seed + 3), pick = (a) => a[Math.floor(r() * a.length)];
  const skin = pick(SKIN), hc = pick(HAIR), top = pick(CLOTH), h = hair == null ? Math.floor(r() * 8) : hair, glasses = r() < 0.28, print = Math.floor(r() * 4);
  let back = '', front = '';
  if (h === 0) front = `<path d="M-18-78C-22-104-6-108 2-106C16-106 21-96 18-78C15-88 8-92-2-91C-10-90-15-87-18-78Z" fill="${hc}"/>`;
  if (h === 1) { back = `<path d="M-22-62C-24-106 24-106 22-62Z" fill="${hc}"/>`; front = `<path d="M-18-80C-18-106 18-106 18-80C8-86-8-86-18-80Z" fill="${hc}"/>`; }
  if (h === 2) { back = `<circle cx="0" cy="-106" r="9" fill="${hc}"/>`; front = `<path d="M-18-78C-20-104 20-104 18-78C12-90 2-94-2-94C-8-93-14-88-18-78Z" fill="${hc}"/>`; }
  if (h === 3) { const g = '#a7a3a0'; back = [[-17, -86], [-13, -98], [0, -103], [13, -98], [17, -86], [-19, -75], [19, -75]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="9" fill="${g}"/>`).join(''); front = [[-9, -93], [1, -96], [10, -92]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="7" fill="${g}"/>`).join(''); }
  if (h === 4) front = `<path d="M-19-84C-19-108 19-108 19-84Z" fill="${top === '#d8463f' ? '#34506b' : '#d8463f'}"/><path d="M-19-86H25C29-86 29-80 25-80H-19Z" fill="#1f2430"/>`;
  if (h === 5) { back = `<path d="M-20-88C-20-108 20-108 20-88C24-66 25-52 22-40H-22C-25-52-24-66-20-88Z" fill="${hc}"/>`; front = `<path d="M-18-76C-18-106 18-106 18-76C14-92 6-95-6-95C-12-92-16-86-18-76Z" fill="${hc}"/>`; }
  if (h === 6) front = `<path d="M-19-74C-21-84-19-90-15-92C-16-86-16-80-15-74Z" fill="${hc}"/><path d="M19-74C21-84 19-90 15-92C16-86 16-80 15-74Z" fill="${hc}"/><path d="M-6-69C-3-72 3-72 6-69" stroke="${hc}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`;
  if (h === 7) front = `<path d="M-18-80L-19-98L-11-95L-8-104L0-98L7-105L11-96L19-99L18-80C10-88-10-88-18-80Z" fill="${hc}"/>`;
  const face = shock
    ? '<circle cx="-7" cy="-79" r="4.2" fill="#fff"/><circle cx="7" cy="-79" r="4.2" fill="#fff"/><circle cx="-7" cy="-79" r="1.7" fill="#241b18"/><circle cx="7" cy="-79" r="1.7" fill="#241b18"/><ellipse cx="0" cy="-66" rx="3.2" ry="4.2" fill="#7c2d28"/>'
    : `<g class="eye"><circle cx="-6.5" cy="-78" r="1.9" fill="#241b18"/><circle cx="6.5" cy="-78" r="1.9" fill="#241b18"/></g><path d="M-4.5-69C-2-66 2-66 4.5-69" stroke="#8f4a3c" stroke-width="2" fill="none" stroke-linecap="round"/>`;
  const wear = print === 1 ? `<path d="M-23-30H23V-22H-23ZM-23-14H23V-6H-23Z" fill="#fff" opacity=".55"/>` : print === 2 ? `<path d="M-8-57L0-44L8-57" fill="${skin}"/>` : print === 3 ? `<path d="M0-56V0" stroke="#000" opacity=".18" stroke-width="2"/><circle cx="4" cy="-36" r="1.8" fill="#fff"/><circle cx="4" cy="-22" r="1.8" fill="#fff"/>` : '';
  const arm = wave ? `<g class="arm" style="animation-delay:${delay}s"><path d="M20-44L36-66" stroke="${top}" stroke-width="13" stroke-linecap="round"/><path d="M36-66L42-86" stroke="${skin}" stroke-width="9" stroke-linecap="round"/><circle cx="43" cy="-90" r="6.5" fill="${skin}"/></g>` : '';
  return `<g transform="translate(${x} ${y}) scale(${k})"><g class="person" style="animation-delay:${delay}s">${back}${arm}
    <path d="M-25 4V-36C-25-52-13-57 0-57C13-57 25-52 25-36V4Z" fill="${top}"/>${wear}
    ${rect(-6, -66, 12, 14, skin, 5)}<ellipse cx="0" cy="-79" rx="17.5" ry="19" fill="${skin}"/><circle cx="-17.5" cy="-77" r="3.6" fill="${skin}"/><circle cx="17.5" cy="-77" r="3.6" fill="${skin}"/>
    ${face}${front}${glasses && !shock ? '<g fill="none" stroke="#33383d" stroke-width="1.7"><circle cx="-7" cy="-78" r="5.5"/><circle cx="7" cy="-78" r="5.5"/><path d="M-1.5-78H1.5"/></g>' : ''}</g></g>`;
}
// 紅色塑膠椅（台灣每個地方都有的那種）
const stool = (x, y, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-22-46H22L30 0H20L15-32H-15L-20 0H-30Z" fill="#c23339"/><path d="M-25-52C-25-56 25-56 25-52L22-42H-22Z" fill="#e04a4d"/><ellipse cx="0" cy="-52" rx="24" ry="5" fill="#ef6a68"/><ellipse cx="0" cy="-52" rx="6" ry="1.8" fill="#c23339"/><path d="M-17-20H17" stroke="#c23339" stroke-width="5"/></g>`;
const lamp = (c) => `<path d="M120 0V34" stroke="#3a3330" stroke-width="2.5"/><path d="M96 52C98 36 142 36 144 52Z" fill="#3f7d5c"/><ellipse cx="120" cy="52" rx="24" ry="4" fill="${c}"/>`;
const aircon = `<g>${rect(138, 40, 84, 30, '#f7fafb', 5)}${rect(138, 60, 84, 10, '#dbe5ea', 4)}${rect(146, 63, 68, 3, '#8da3af', 1.5)}<circle cx="212" cy="50" r="2.2" fill="#3fbf7f"/>
  <g class="wind" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"><path d="M154 80C146 92 160 100 150 114"/><path d="M178 80C170 94 186 104 174 122"/><path d="M202 80C194 92 208 100 198 114"/></g></g>`;

// 門後的房間。tier 1～5：人越來越少、顏色越來越冷
const ROOM = [null,
  { wall: '#f0a04b', low: '#d97f34', floor: '#a85a2a' }, { wall: '#f2c368', low: '#dea445', floor: '#a8743a' },
  { wall: '#bcd0a2', low: '#94b083', floor: '#6d7d58' }, { wall: '#8fb8cf', low: '#6b9ab5', floor: '#4b7189' }, { wall: '#d3e8f0', low: '#b5d5e2', floor: '#8fb7c8' }];
export function room(tier, seed = 1) {
  const c = ROOM[tier], r = rng(seed);
  let g = rect(0, 0, 240, 360, c.wall) + rect(0, 196, 240, 84, c.low) + rect(0, 192, 240, 5, '#fff', 0, 'opacity=".45"') + rect(0, 280, 240, 80, c.floor);
  if (tier < 5) g += lamp('#fff3c4') + '<path d="M100 54L40 280H200L140 54Z" fill="#fff" opacity=".13"/>';
  const s = Math.floor(r() * 900);
  const P = (i, x, y, k, o = {}) => person(x, y, k, s + i * 37, { delay: (i % 5) * 0.09, ...o });
  if (tier === 1) {
    g += [[28, 226, 0.86], [76, 220, 0.86], [124, 226, 0.86], [172, 220, 0.86], [216, 226, 0.86]].map(([x, y, k], i) => P(i, x, y, k, { wave: i === 1 || i === 3, hair: i })).join('');
    g += [[50, 292, 1.08], [104, 286, 1.08], [160, 292, 1.08], [212, 288, 1.08]].map(([x, y, k], i) => P(i + 5, x, y, k, { wave: i === 0, hair: (i + 5) % 8 })).join('');
    g += [[78, 366, 1.3], [164, 366, 1.3]].map(([x, y, k], i) => P(i + 9, x, y, k, { wave: i === 1, hair: [1, 6][i] })).join('');
  } else if (tier === 2) {
    g += [[46, 262, 0.98], [120, 256, 0.98], [194, 262, 0.98]].map(([x, y, k], i) => P(i, x, y, k, { wave: i === 1, hair: [3, 7, 5][i] })).join('');
    g += [[60, 362, 1.25], [128, 356, 1.25], [198, 362, 1.25]].map(([x, y, k], i) => P(i + 3, x, y, k, { wave: i === 2, hair: [4, 2, 0][i] })).join('');
  } else if (tier === 3) {
    g += P(0, 52, 282, 1.12, { hair: 6 }) + P(1, 120, 270, 1.12, { hair: 3 }) + P(2, 188, 282, 1.12, { hair: 1, wave: true });
    g += `${rect(26, 280, 188, 13, '#e9dcc0', 4)}${rect(38, 293, 8, 60, '#8a6d49', 3)}${rect(194, 293, 8, 60, '#8a6d49', 3)}
      <path d="M104 262H136V272C136 281 104 281 104 272Z" fill="#7a3f2b"/><path d="M136 264L146 258" stroke="#7a3f2b" stroke-width="5" stroke-linecap="round"/>${rect(112, 256, 16, 6, '#94523a', 3)}
      ${[70, 88, 156, 172].map((x) => `<path d="M${x} 270H${x + 11}L${x + 9} 280H${x + 2}Z" fill="#fff"/>`).join('')}`;
  } else if (tier === 4) {
    g += stool(120, 326, 1.35) + P(0, 120, 268, 1.35, { shock: true, wave: false }) + `<path d="M92 268C92 258 148 258 148 268L152 290H142L136 278H104L98 290H88Z" fill="#34506b"/>
      <g class="shock" stroke="#fff" stroke-width="5" stroke-linecap="round"><path d="M70 122L58 108"/><path d="M120 104V88"/><path d="M170 122L182 108"/></g>`;
  } else {
    g += aircon + stool(104, 326, 1.35) + `<path d="M0 360V338C20 326 38 340 60 334C88 326 104 342 132 336C160 328 180 342 206 334C222 330 232 334 240 330V360Z" fill="#f6fbfd"/>`;
    for (let i = 0; i < 16; i++) g += `<circle class="snow" cx="${Math.round(r() * 236)}" cy="${Math.round(r() * 300)}" r="${(1.8 + r() * 2.4).toFixed(1)}" fill="#fff" style="animation-delay:${(-r() * 5).toFixed(2)}s"/>`;
  }
  return svg(240, 360, g, 'room');
}
// 沒推開：門後一片黑，貼一張紙條
export const darkRoom = () => svg(240, 360, rect(0, 0, 240, 360, '#1f2430'), 'room');
