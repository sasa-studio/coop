// 畫面：貼紙風（粗深咖啡外框、平塗、圓角），角色是已驗收的紙偶零件。
// 任何動作都用彈簧或緩動（Sasa.Feel 規範），不用線性；規則狀態只讀不改。
import { Ease, Spring } from './feel.js';
import { ShopView } from './shop_render.js';

export const VW = 1280, VH = 720;
const INK = '#3a2a1e', PAPER = '#fffaf0', CREAM = '#fff6e4', YELLOW = '#ffd66b', PINK = '#f7a8b8', MINT = '#9ad8b4', BLUE = '#8ec5e8', WOOD = '#d9a066', WOOD_D = '#b97a3e';
const INK_BG = '#9b7f66';   // 背景用的淡墨：前景粗深、背景細淡，拉開前後層次
const SAND = '#efcf98', SAND_TOP = '#fbe5b6', SAND_D = '#ddb779';
const CH_COLOR = { a: YELLOW, b: MINT, c: PINK, d: BLUE };
const CH_SHAPE = { a: 'circle', b: 'tri', c: 'square', d: 'diamond' };
const TERRAIN_PX = 72;   // 地形預先畫好的解析度（每格像素）
// 擠壓伸長的幅度上限（1 ± 這個數）：分件紙偶、整張立繪、跟別人或牆黏在一起時
const SQ_RIG = 0.26, SQ_WHOLE = 0.17, SQ_TIGHT = 0.07;
// 軟上限：靠近 1 時幾乎照原值，越遠越難再變形，永遠不超過 1 ± lim（彈簧照樣彈，只是幅度收斂）
export const softSquash = (v, lim) => 1 + lim * Math.tanh((v - 1) / lim);
const overlapArea = (ax, ay, aw, ah, bx, by, bw, bh) => Math.max(0, Math.min(ax + aw, bx + bw) - Math.max(ax, bx)) * Math.max(0, Math.min(ay + ah, by + bh) - Math.max(ay, by));
// 腳邊揚起的塵土：跟著各世界的地面顏色（雪原是雪花白，不再是沙色）
const DUST = { town: '243,220,174', farm: '240,214,170', pond: '226,216,196', snow: '250,252,255', valley: '230,224,206', street: '238,218,200' };
const TILE_M = 12;       // 機關格小圖四周留的邊（鼓出去的邊和外框畫得下）

// 固定種子的亂數：背景每次長一樣
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
// 依格子座標算出固定的 0～1（地形細節每次長一樣，重畫也不會跳）
function hash2(c, r, k = 0) { let n = (Math.imul(c | 0, 374761393) + Math.imul(r | 0, 668265263) + Math.imul(k | 0, 1274126177)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }
const themeOf = (id) => ({ 2: 'farm', 3: 'pond', 4: 'snow', 5: 'valley', 6: 'street' }[Number(String(id).split('-')[0])] || 'town');

// 每個世界的地形材質（碰撞與格線都不變，只換畫法）。
// ground＝連到地圖底的地面；block＝懸空的平台、從上面垂下來的岩壁（看起來是一整塊岩石／砌石，不是飄在空中的土）
// cap＝[頂面顏色, 頂面下緣的線, 厚度（格）, 起伏（格）, 邊緣樣式]；pit＝無底坑往下變暗的顏色
const TERRAIN = {
  town: {   // 沙丘鎮：沙地；懸空的是砂岩砌塊
    ground: { kind: 'sand', fill: SAND, shade: SAND_D, cap: [SAND_TOP, 'rgba(58,42,30,.18)', 0.2, 0.06, 'wave'] },
    block: { kind: 'ashlar', fill: '#e6bd84', shade: 'rgba(150,100,52,.34)', under: '#d3a56b', light: '#f3d6a6', cap: [SAND_TOP, 'rgba(58,42,30,.18)', 0.18, 0.05, 'wave'] },
    pit: [58, 42, 30],
  },
  farm: {   // 穀倉田：紅褐色的田土＋金色麥稈；懸空的是石砌的岩台（跟淺色的軟沙一眼分得開）
    ground: { kind: 'soil', fill: '#cf9a73', shade: '#b37d58', light: '#f3dfb4', cap: ['#f6d877', 'rgba(150,104,40,.45)', 0.24, 0.1, 'straw'] },
    block: { kind: 'ashlar', fill: '#dccdb6', shade: 'rgba(120,96,70,.38)', under: '#c4b39a', light: '#efe5d3', cap: ['#f6d877', 'rgba(150,104,40,.45)', 0.24, 0.1, 'straw'] },
    pit: [70, 44, 30],
  },
  pond: {   // 荷花池：濕濕的泥土＋青苔；懸空的是長青苔的石頭
    ground: { kind: 'mud', fill: '#bda388', shade: '#a1876d', light: '#ddd6c6', cap: ['#7cc487', 'rgba(40,104,70,.5)', 0.28, 0.1, 'moss'] },
    block: { kind: 'rock', fill: '#c2c9b6', shade: '#a2ab97', under: '#a7b09c', light: '#dbe1d0', cap: ['#7cc487', 'rgba(40,104,70,.5)', 0.28, 0.1, 'moss'] },
    pit: [36, 58, 62],
  },
  snow: {   // 雪原：凍得發藍的岩地＋厚厚的積雪；懸空的是顏色深一點的岩塊（跟亮亮的冰格分得開）
    ground: { kind: 'slate', fill: '#b9c8de', shade: '#9db0cd', light: '#dbe6f4', cap: ['#fdfeff', 'rgba(96,136,180,.45)', 0.4, 0.13, 'drip'] },
    block: { kind: 'rock', fill: '#a7b8d3', shade: '#8a9fc0', under: '#8fa3c3', light: '#cbd8ec', cap: ['#fdfeff', 'rgba(96,136,180,.45)', 0.4, 0.13, 'drip'] },
    pit: [44, 60, 96],
  },
  valley: {   // 風之山谷：暖色的砂岩岩壁（跟荷花池偏綠的石頭、遠景偏灰的山分得開），草皮底下一層土
    ground: { kind: 'rock', fill: '#d9c6a2', shade: '#b9a37f', light: '#ecdfc4', soil: '#b98f66', cap: ['#93d26f', 'rgba(46,104,48,.55)', 0.28, 0.13, 'blade'] },
    block: { kind: 'rock', fill: '#cdb893', shade: '#ac9670', under: '#b39d78', light: '#e4d5b6', soil: '#b98f66', cap: ['#93d26f', 'rgba(46,104,48,.55)', 0.28, 0.13, 'blade'] },
    pit: [46, 66, 74],
  },
  street: {   // 老街：紅磚（原樣）
    ground: { kind: 'brick', fill: '#e3a283', cap: ['#ece2d2', 'rgba(58,42,30,.18)', 0.22, 0.06, 'wave'] },
    block: { kind: 'brick', fill: '#e3a283', cap: ['#ece2d2', 'rgba(58,42,30,.18)', 0.22, 0.06, 'wave'] },
    pit: [58, 42, 30],
  },
};

export class Renderer {
  constructor(canvas, art, visuals) {
    this.cv = canvas; this.cx = canvas.getContext('2d'); this.art = art;
    this.rigs = visuals.rigs; this.heights = visuals.height;
    this.cam = { x: new Spring(0, 60, 14), y: new Spring(0, 60, 14), s: new Spring(58, 40, 13) };
    this.time = 0; this.shake = 0; this.parts = []; this.texts = []; this.flyers = [];
    this.hud = { gold: new Spring(1, 500, 16), bottles: [0, 0, 0].map(() => new Spring(0, 260, 13)), banner: 0 };
    this.reduceShake = false;
    this.resize();
    // 粉圓體是網路字型，會比第一幀晚到：到了以後，預先畫好的招牌（老街背景）和量過寬度的看板要照新字型重來
    if (typeof document !== 'undefined' && document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', () => this.fontsChanged());
  }
  fontsChanged() {
    this.signLay = null;
    if (this.level && this.bg && this.theme === 'street') { const keep = this.bg.clouds; this.bakeBackground(this.level.id); this.bg.clouds = keep; }
  }

  resize() {
    const r = Math.min(innerWidth / VW, innerHeight / VH), dpr = Math.min(2, devicePixelRatio || 1);
    this.cv.style.width = VW * r + 'px'; this.cv.style.height = VH * r + 'px';
    this.cv.width = Math.round(VW * r * dpr); this.cv.height = Math.round(VH * r * dpr); this.px = r * dpr;
    // 畫面縮得很小（手機）時，字要放大才看得清楚：顯示寬 900px 以下等比放大，最多 1.9 倍
    this.ts = Math.max(1, Math.min(1.9, 900 / (VW * r)));
  }

  // ---------- 換關：預先畫好地形與背景 ----------
  setLevel(sim, level) {
    this.sim = sim; this.level = level;
    this.fx = [0, 1].map(() => ({
      sq: new Spring(1, 420, 13), tilt: new Spring(0, 260, 14), wall: new Spring(0, 300, 18), flip: new Spring(1, 320, 30), face: 0, walk: 0, poseT: 0, pose: '', spin: 0,
      bones: null, blink: 0, bubbleWob: new Spring(1, 200, 6), tag: new Spring(0, 260, 16), visible: 1, laughT: 0,
      lim: new Spring(SQ_WHOLE, 260, 32), tagLift: new Spring(0, 300, 32), nearT: 0,
    }));
    this.signLay = null; this.signRects = [];
    this.fallCount = [0, 0];
    this.gateOpen = sim.gates.map(() => new Spring(0, 160, 15));
    this.bridgeK = sim.bridges.map(() => 0);
    this.liftK = sim.lifts.map(() => new Spring(1, 420, 14));
    this.plateK = sim.plates.map(() => new Spring(0, 600, 22));
    this.switchK = sim.switches.map(() => new Spring(0, 200, 10));
    this.wheelA = sim.wheels.map(() => 0); this.wheelV = sim.wheels.map(() => 0);
    this.flagK = sim.flags.map(() => new Spring(0, 140, 9));
    this.doorK = [new Spring(0, 300, 16), new Spring(0, 300, 16)];
    this.bottleT = sim.bottles.map(() => 0);
    this.parts = []; this.texts = []; this.flyers = [];
    this.hud.bottles.forEach((s) => { s.value = 0; s.target = 0; s.velocity = 0; });
    this.hud.banner = 0;
    this.shopV = sim.shop ? new ShopView(this, sim) : null;
    this.waterSpans = null; this.ripples = []; this.windSpans = null;
    this.theme = themeOf(level.id);
    this.terrainFor = null; this.bakeTerrain();
    this.bakeBackground(level.id);
    const [a, b] = sim.players;
    this.cam.x.value = this.cam.x.target = (a.x + b.x) / 2; this.cam.y.value = this.cam.y.target = Math.min(a.y, b.y) - 3;
    this.cam.s.value = this.cam.s.target = 72;
    if (sim.shop) { this.updateCamera(0); for (const k of ['x', 'y', 's']) this.cam[k].value = this.cam[k].target; }
  }

  solidAt(c, r) { const t = this.sim.tileAt(c, r); return t === '#' || t === 'x'; }

  // 地形分塊：連在一起的岩地算一塊。連到地圖底＝地面（ground）；沒連到底的＝懸空的平台或從上面垂下來的岩壁（block）
  labelTerrain() {
    const sim = this.sim, C = sim.cols, N = sim.rows, id = new Int16Array(C * N).fill(-1), ground = [];
    for (let i0 = 0; i0 < C * N; i0++) {
      if (sim.tiles[i0] !== '#' || id[i0] >= 0) continue;
      const k = ground.length, st = [i0]; let bottom = false;
      id[i0] = k;
      while (st.length) {
        const i = st.pop(), c = i % C, r = (i - c) / C;
        if (r === N - 1) bottom = true;
        for (const j of [c > 0 ? i - 1 : -1, c < C - 1 ? i + 1 : -1, r > 0 ? i - C : -1, r < N - 1 ? i + C : -1]) if (j >= 0 && sim.tiles[j] === '#' && id[j] < 0) { id[j] = k; st.push(j); }
      }
      ground.push(bottom);
    }
    return (c, r) => ground[id[Math.max(0, Math.min(N - 1, r)) * C + c]] !== false;
  }

  // 換關時畫一次：實心岩地＋單向木板＋無底坑的暗影，整關不會變。
  // 會變的機關格（裂磚、軟沙、雪堆、冰）不畫在這裡，每幀另外貼小圖（drawTiles），碎掉、挖開都不用重畫整張。
  bakeTerrain(force = false) {
    const sim = this.sim;
    if (this.terrain && this.terrainFor === sim && !force) return;
    const P = TERRAIN_PX, pad = P, N = sim.rows, C = sim.cols, th = TERRAIN[this.theme] || TERRAIN.town, isGround = this.labelTerrain();
    // 最上面一列有岩地（從畫面外垂下來的岩壁）：往上多畫幾列，鏡頭拉高時才不會看到岩壁憑空斷掉
    let topRows = 0; for (let c = 0; c < C; c++) if (sim.tiles[c] === '#') { topRows = 6; break; }
    const top = topRows * P, mk = () => { const cv = document.createElement('canvas'); cv.width = C * P + pad * 2; cv.height = top + (N + 2) * P + pad; return [cv, cv.getContext('2d')]; };
    const tile = (c, r) => sim.tiles[Math.max(0, Math.min(N - 1, r)) * C + c];
    const hard = (c, r) => c < 0 || c >= C || tile(c, r) === '#';
    // 冰格不會消失，跟岩地貼在一起時當成同一塊（中間不畫外框、不留圓角缺口）
    const shut = (c, r) => hard(c, r) || tile(c, r) === 'i';
    const each = (fn) => {
      for (let r = -topRows; r < N + 2; r++) for (let c = 0; c < C; c++) {
        if (!hard(c, r)) continue;
        fn(c, r, pad + c * P, top + r * P, r > -topRows && !shut(c, r - 1), r < N - 1 && !shut(c, r + 1), c > 0 && !shut(c - 1, r), c < C - 1 && !shut(c + 1, r));
      }
    };
    // 形狀：凸角才圓（上下左右鄰格是空的）
    const [mask, m] = mk(), rad = P * 0.22;
    m.fillStyle = '#000';
    each((c, r, x, y, up, dn, lf, rt) => { m.beginPath(); m.roundRect(x - 0.5, y - 0.5, P + 1, P + 1, [up && lf ? rad : 0, up && rt ? rad : 0, dn && rt ? rad : 0, dn && lf ? rad : 0]); m.fill(); });
    // 外框：把形狀往 16 個方向偏移疊起來再染成深咖啡 → 粗細一致、轉角圓
    const [out, o] = mk(), lw = P * 0.075;
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; o.drawImage(mask, Math.cos(a) * lw, Math.sin(a) * lw); }
    o.globalCompositeOperation = 'source-in'; o.fillStyle = INK; o.fillRect(0, 0, out.width, out.height); o.globalCompositeOperation = 'source-over';
    // 材質：先整塊鋪底色，再畫花紋與頂面（都只留在形狀裡面，用遮罩裁掉）
    const [det, d] = mk();
    const matAt = (c, r) => (isGround(c, r) ? th.ground : th.block);
    each((c, r, x, y) => { d.fillStyle = matAt(c, r).fill; d.fillRect(x - 0.5, y - 0.5, P + 1, P + 1); });
    each((c, r, x, y, up, dn) => this.terrainTile(d, matAt(c, r), x, y, P, c, r, up, dn));
    each((c, r, x, y, up) => { if (up && r < N) this.terrainCap(d, matAt(c, r), x, y, P, c, sim.tileAt(c, r - 1) === '~'); });
    d.globalCompositeOperation = 'destination-in'; d.drawImage(mask, 0, 0);
    o.drawImage(det, 0, 0);
    mask.width = mask.height = det.width = det.height = 0;   // 用完就放掉（手機記憶體小）
    // 頂面上的小點綴（草叢、蘆葦、麥稈）：畫在形狀外面，避開有機關的那幾欄
    const busy = new Set();
    for (const q of [...sim.plates, ...sim.switches, ...sim.flags, ...sim.gates, ...sim.wheels, ...sim.bridges, ...sim.lifts, ...sim.stations, ...(sim.door ? [sim.door] : []), ...(this.level.signs || []), ...(this.level.marks || [])]) for (let k = -1; k <= (q.w || 1); k++) busy.add(Math.floor(q.x) + k);
    each((c, r, x, y, up) => { if (up && r >= 0 && r < N && sim.tileAt(c, r - 1) === '.' && !busy.has(c)) this.terrainTuft(o, x, y, P, c, r); });
    // 無底坑：往下漸暗，一看就知道會掉下去（連續的坑一次畫，才不會一格一條接縫）
    const [pr, pg, pb] = th.pit, y0 = top + (N - 3) * P;
    for (let c = 0; c < C; c++) {
      if (this.solidAt(c, N - 1)) continue;
      let c1 = c; while (c1 + 1 < C && !this.solidAt(c1 + 1, N - 1)) c1++;
      const g = o.createLinearGradient(0, y0, 0, y0 + 5 * P);
      g.addColorStop(0, `rgba(${pr},${pg},${pb},0)`); g.addColorStop(0.45, `rgba(${pr},${pg},${pb},.45)`); g.addColorStop(1, `rgba(${pr},${pg},${pb},.8)`);
      o.save(); o.globalCompositeOperation = 'destination-over'; o.fillStyle = g; o.fillRect(pad + c * P - 2, y0, (c1 - c + 1) * P + 4, 5 * P); o.restore();
      c = c1;
    }
    // 單向木板
    for (let r = 0; r < N; r++) for (let c = 0; c < C; c++) if (sim.tileAt(c, r) === '-') this.drawPlank(o, pad + c * P, top + r * P, P, !this.isPlank(c - 1, r), !this.isPlank(c + 1, r));
    this.terrain = out; this.terrainPad = pad; this.terrainTop = top; this.terrainFor = sim;
  }
  isPlank(c, r) { return this.sim.tileAt(c, r) === '-'; }

  // 一格岩地裡面的花紋（底色已經鋪好）。每個世界一種：沙地、田土、濕土、凍岩、岩壁、砌石、紅磚
  terrainTile(d, mat, x, y, P, c, r, up, dn) {
    const h = (k) => hash2(c, r, k);
    d.lineCap = 'round'; d.lineJoin = 'round';
    switch (mat.kind) {
      case 'sand':   // 沙地：橫向的小石子
        d.fillStyle = mat.shade;
        for (let k = 0; k < 3; k++) { d.beginPath(); d.ellipse(x + h(k) * P, y + (up ? 0.4 : 0.1) * P + h(k + 3) * P * 0.55, P * (0.06 + h(k + 6) * 0.05), P * 0.035, 0, 0, 7); d.fill(); }
        break;
      case 'soil':   // 田土：一道道長長的犁溝＋零星的穀粒
        d.strokeStyle = mat.shade; d.lineWidth = P * 0.05;
        if (h(0) < 0.7) { const px = x + (0.05 + h(1) * 0.35) * P, py = y + P * ((up ? 0.56 : 0.3) + 0.3 * h(2)), len = P * (0.34 + 0.3 * h(4)); d.beginPath(); d.moveTo(px, py); d.quadraticCurveTo(px + len / 2, py + P * 0.045, px + len, py); d.stroke(); }
        if (h(7) < 0.4) { d.fillStyle = mat.light; d.beginPath(); d.ellipse(x + (0.15 + h(8) * 0.7) * P, y + ((up ? 0.5 : 0.15) + h(9) * 0.4) * P, P * 0.05, P * 0.032, h(10) * 3, 0, 7); d.fill(); }
        break;
      case 'mud':   // 濕土：深色的水漬＋圓圓的鵝卵石
        d.fillStyle = mat.shade; d.beginPath(); d.ellipse(x + (0.2 + h(0) * 0.6) * P, y + ((up ? 0.5 : 0.3) + h(1) * 0.4) * P, P * (0.13 + h(2) * 0.1), P * 0.045, 0, 0, 7); d.fill();
        if (h(3) < 0.5) { const rx = P * (0.07 + h(6) * 0.05); d.fillStyle = mat.light; d.beginPath(); d.ellipse(x + (0.15 + h(4) * 0.7) * P, y + (0.5 + h(5) * 0.38) * P, rx, rx * 0.72, 0, 0, 7); d.fill(); }
        break;
      case 'slate': {   // 凍岩：稜稜角角的折線裂紋（整列接起來）＋幾塊淺色的碎冰
        const zig = (q) => y + P * (0.62 + 0.09 * (hash2(c * 4 + q, r, 31) - 0.5) + ((c * 4 + q) & 1 ? 0.05 : -0.05));
        d.strokeStyle = mat.shade; d.lineWidth = P * 0.045;
        if (h(0) < 0.55) {
          d.beginPath(); for (let q = 0; q <= 4; q++) q ? d.lineTo(x + q / 4 * P, zig(q)) : d.moveTo(x, zig(0)); d.stroke();
          if (h(1) < 0.45) { const q = 1 + Math.floor(h(2) * 3); d.beginPath(); d.moveTo(x + q / 4 * P, zig(q)); d.lineTo(x + (q / 4 + 0.07) * P, zig(q) + P * 0.2); d.stroke(); }
        }
        if (h(4) < 0.26) { const px = x + (0.18 + h(5) * 0.64) * P, py = y + ((up ? 0.6 : 0.2) + h(6) * 0.22) * P, s2 = P * (0.07 + h(7) * 0.04); d.fillStyle = mat.light; d.beginPath(); d.moveTo(px, py - s2 * 1.3); d.lineTo(px + s2, py); d.lineTo(px, py + s2 * 1.3); d.lineTo(px - s2, py); d.closePath(); d.fill(); }
        break; }
      case 'rock': {   // 岩壁：一層層的橫紋（整列連起來）＋短短的直裂縫＋淺色的反光
        const wave = (X) => y + P * (0.6 + 0.07 * Math.sin(X * 2.3 + r * 1.9));
        d.strokeStyle = mat.shade; d.lineWidth = P * 0.045;
        if (h(0) < 0.7) {
          d.beginPath(); for (let k = 0; k <= 4; k++) k ? d.lineTo(x + k / 4 * P, wave(c + k / 4)) : d.moveTo(x, wave(c)); d.stroke();
          if (h(1) < 0.4) { const u = 0.2 + h(2) * 0.6; d.beginPath(); d.moveTo(x + u * P, wave(c + u)); d.lineTo(x + (u + 0.04) * P, wave(c + u) + P * 0.24); d.stroke(); }
        }
        if (h(3) < 0.3) { d.fillStyle = mat.light; d.beginPath(); d.roundRect(x + (0.12 + h(4) * 0.5) * P, y + ((up ? 0.4 : 0.16) + h(5) * 0.2) * P, P * (0.16 + h(6) * 0.12), P * 0.07, P * 0.035); d.fill(); }
        break; }
      case 'ashlar':   // 砌石：一格一層、兩格一塊，上下層錯開
        d.strokeStyle = mat.shade; d.lineWidth = P * 0.05;
        d.beginPath(); if (!dn) { d.moveTo(x, y + P); d.lineTo(x + P, y + P); }
        if (((c + (r & 1)) & 1) === 0) { d.moveTo(x, y + P * (up ? 0.34 : 0.1)); d.lineTo(x, y + P * 0.9); }
        d.stroke();
        if (h(0) < 0.4) { d.fillStyle = mat.light; d.beginPath(); d.roundRect(x + (0.16 + h(1) * 0.5) * P, y + ((up ? 0.42 : 0.2) + h(2) * 0.3) * P, P * 0.2, P * 0.07, P * 0.035); d.fill(); }
        break;
      case 'brick': {   // 老街紅磚：每格兩層磚、上下錯開半塊，灰縫用淡米色
        d.strokeStyle = 'rgba(250,232,210,.75)'; d.lineWidth = P * 0.05; d.lineCap = 'butt';
        const off = (r & 1) * 0.5;
        d.beginPath(); d.moveTo(x, y + P * 0.5); d.lineTo(x + P, y + P * 0.5); d.moveTo(x, y + P); d.lineTo(x + P, y + P);
        d.moveTo(x + P * off, y); d.lineTo(x + P * off, y + P * 0.5); d.moveTo(x + P * (0.5 - off), y + P * 0.5); d.lineTo(x + P * (0.5 - off), y + P);
        d.stroke();
        d.fillStyle = 'rgba(160,70,50,.18)';
        for (let k = 0; k < 2; k++) { d.beginPath(); d.roundRect(x + h(k) * P * 0.6, y + k * P * 0.5 + P * 0.12, P * 0.3, P * 0.22, P * 0.05); d.fill(); }
        break; }
    }
    // 懸空的岩塊：底部一道深一階的邊，看得出厚度
    if (dn && mat.under) {
      d.fillStyle = mat.under; d.beginPath(); d.moveTo(x - 1, y + P + 1);
      for (let k = 0; k <= 4; k++) d.lineTo(x + k / 4 * P + (k === 0 ? -1 : k === 4 ? 1 : 0), y + P * (0.83 + 0.025 * Math.sin((c + k / 4) * 3.1)));
      d.lineTo(x + P + 1, y + P + 1); d.closePath(); d.fill();
    }
  }

  // 頂面：站得上去的那一層（沙、麥稈、青苔、積雪、草皮）。下緣的起伏用「世界座標」算，格子之間接得起來
  terrainCap(d, mat, x, y, P, c, wet) {
    const [col, edge, thick, amp, style] = mat.cap, zig = style === 'blade' || style === 'straw', n = zig ? 10 : 12, pts = [];
    for (let k = 0; k <= n; k++) {
      const X = c + k / n;
      if (zig) pts.push(k % 2 ? thick + amp * (0.5 + 0.5 * hash2(c * 16 + k, 3, style === 'blade' ? 1 : 2)) : thick - amp * 0.3);   // 一撮一撮往下尖
      else if (style === 'drip') pts.push(thick + amp * Math.abs(Math.sin(X * Math.PI * 1.5)) * (0.6 + 0.4 * Math.sin(X * 2.1 + 1)));   // 積雪：圓圓地垂下來
      else if (style === 'moss') pts.push(thick + amp * Math.abs(Math.sin(X * Math.PI * 2.5)) * (0.55 + 0.45 * Math.sin(X * 1.3 + 2)));   // 青苔：一小球一小球
      else pts.push(thick + amp * (0.6 * Math.sin(X * 2.6) + 0.4 * Math.sin(X * 5.3 + 1.3)));
    }
    const px = (k) => x + k / n * P + (k === 0 ? -1 : k === n ? 1 : 0);
    if (mat.soil) {   // 草皮底下一層土
      d.fillStyle = mat.soil; d.beginPath(); d.moveTo(x - 1, y - 1); d.lineTo(x + P + 1, y - 1);
      for (let k = 4; k >= 0; k--) d.lineTo(x + k / 4 * P + (k === 0 ? -1 : k === 4 ? 1 : 0), y + P * (thick + 0.2 + 0.04 * Math.sin((c + k / 4) * 3.7)));
      d.closePath(); d.fill();
    }
    d.fillStyle = col; d.beginPath(); d.moveTo(x - 1, y - 1); d.lineTo(x + P + 1, y - 1);
    for (let k = n; k >= 0; k--) d.lineTo(px(k), y + P * pts[k]);
    d.closePath(); d.fill();
    d.strokeStyle = edge; d.lineWidth = P * 0.03; d.lineCap = 'round'; d.lineJoin = 'round';
    d.beginPath(); pts.forEach((t, k) => (k ? d.lineTo(px(k), y + P * t) : d.moveTo(px(k), y + P * t))); d.stroke();
    // 頂面亮邊：站得上去的邊緣一眼看得出來（Gemini #27 建議；12/7 審稿加粗、用暖白）。水底的池底不畫
    if (wet) return;
    d.strokeStyle = 'rgba(255,253,247,.92)'; d.lineWidth = P * 0.09; d.lineCap = 'butt';
    d.beginPath(); d.moveTo(x - 1, y + P * 0.075); d.lineTo(x + P + 1, y + P * 0.075); d.stroke();
  }

  // 頂面上的小點綴：山谷的草叢、荷花池的蘆葦、穀倉田的麥稈（很小、很疏，不擋路也不會被當成機關）
  terrainTuft(o, x, y, P, c, r) {
    const h = (k) => hash2(c, r, 20 + k), th = this.theme;
    if (th !== 'valley' && th !== 'pond' && th !== 'farm') return;
    if (h(0) > (th === 'valley' ? 0.3 : 0.2)) return;
    const bx = x + (0.25 + h(1) * 0.5) * P, by = y + P * 0.04;
    o.save(); o.lineJoin = 'round'; o.lineCap = 'round'; o.strokeStyle = INK; o.lineWidth = P * 0.045;
    if (th === 'valley') {   // 三片草葉
      o.fillStyle = '#93d26f'; o.beginPath(); o.moveTo(bx - P * 0.16, by);
      for (const [dx, dy, w] of [[-0.17, -0.2, 0.05], [0.0, -0.32, 0.06], [0.18, -0.22, 0.05]]) { o.quadraticCurveTo(bx + (dx - w) * P, by + dy * P * 0.5, bx + dx * P, by + dy * P); o.quadraticCurveTo(bx + (dx + w * 0.4) * P, by + dy * P * 0.5, bx + (dx + w * 1.6) * P, by); }
      o.closePath(); o.fill(); o.stroke();
      if (h(2) < 0.35) { o.fillStyle = h(3) < 0.5 ? '#fff6d8' : '#ffd66b'; o.beginPath(); o.arc(bx + P * 0.02, by - P * 0.36, P * 0.06, 0, 7); o.fill(); o.stroke(); }
    } else if (th === 'pond') {   // 兩根蘆葦
      for (const [dx, hh] of [[-0.06, 0.5 + h(2) * 0.2], [0.09, 0.34 + h(3) * 0.15]]) {
        const tx = bx + dx * P + P * 0.03, ty = by - hh * P;
        o.strokeStyle = INK; o.lineWidth = P * 0.085; o.beginPath(); o.moveTo(bx + dx * P, by); o.lineTo(tx, ty + P * 0.1); o.stroke();
        o.strokeStyle = '#7cc487'; o.lineWidth = P * 0.035; o.beginPath(); o.moveTo(bx + dx * P, by); o.lineTo(tx, ty + P * 0.1); o.stroke();
        o.strokeStyle = INK; o.lineWidth = P * 0.04; o.fillStyle = '#a8724a'; o.beginPath(); o.ellipse(tx, ty, P * 0.045, P * 0.11, 0.06, 0, 7); o.fill(); o.stroke();
      }
    } else {   // 三根麥稈
      for (const [dx, hh, a] of [[-0.1, 0.36, -0.25], [0.02, 0.46, 0.05], [0.13, 0.34, 0.3]]) {
        const tx = bx + dx * P + a * P * 0.25, ty = by - hh * P;
        o.strokeStyle = INK; o.lineWidth = P * 0.08; o.beginPath(); o.moveTo(bx + dx * P * 0.4, by); o.lineTo(tx, ty + P * 0.08); o.stroke();
        o.strokeStyle = '#e9c65e'; o.lineWidth = P * 0.03; o.beginPath(); o.moveTo(bx + dx * P * 0.4, by); o.lineTo(tx, ty + P * 0.08); o.stroke();
        o.strokeStyle = INK; o.lineWidth = P * 0.04; o.fillStyle = '#f6d877'; o.beginPath(); o.ellipse(tx, ty, P * 0.045, P * 0.1, a, 0, 7); o.fill(); o.stroke();
      }
    }
    o.restore();
  }

  // 機關格（裂磚、軟沙、雪堆、冰）：每種樣子先畫成一張小圖，每幀把看得到的格子貼上去
  tileSprite(key, paint) {
    const cache = this.tileSprites || (this.tileSprites = {});
    if (!cache[key]) { const cv = document.createElement('canvas'); cv.width = cv.height = TERRAIN_PX + TILE_M * 2; paint(cv.getContext('2d'), TILE_M, TILE_M, TERRAIN_PX); cache[key] = cv; }
    return cache[key];
  }
  drawTiles(c) {
    const sim = this.sim, S = this.cam.s.value, k = S / TERRAIN_PX, m = TILE_M * k, size = (TERRAIN_PX + TILE_M * 2) * k, [ox, oy] = this.toScreen(0, 0);
    const c0 = Math.max(0, Math.floor(-ox / S) - 1), c1 = Math.min(sim.cols - 1, Math.floor((VW - ox) / S) + 1), r0 = Math.max(0, Math.floor(-oy / S) - 1), r1 = Math.min(sim.rows - 1, Math.floor((VH - oy) / S) + 1);
    for (let r = r0; r <= r1; r++) for (let cc = c0; cc <= c1; cc++) {
      const t = sim.tiles[r * sim.cols + cc]; let img = null;
      if (t === 'x') img = this.tileSprite('x', (o, x, y, P) => this.drawCrackTile(o, x, y, P));
      else if (t === 's') { const v = (cc * 7 + r * 3) % 4; img = this.tileSprite('s' + v, (o, x, y, P) => this.drawSoftTile(o, x, y, P, v)); }
      else if (t === 'w') { const up = sim.tileAt(cc, r - 1) !== 'w', v = (cc * 5 + r * 3) % 3; img = this.tileSprite('w' + (up ? 'u' : 'm') + v, (o, x, y, P) => this.drawSnowTile(o, x, y, P, v, up)); }
      else if (t === 'i') { const open = (q) => q !== 'i' && q !== '#', a = open(sim.tileAt(cc - 1, r)), b = open(sim.tileAt(cc + 1, r)); img = this.tileSprite('i' + (a ? 1 : 0) + (b ? 1 : 0), (o, x, y, P) => this.drawIceTile(o, x, y, P, a, b)); }
      if (img) c.drawImage(img, ox + cc * S - m, oy + r * S - m, size, size);
    }
  }

  // 雪堆：圓鼓鼓的白雪團，帶一點淺藍陰影，一看就知道「軟的、撞得開」（只有棉棉衝刺撞得開）
  drawSnowTile(o, x, y, P, v, up) {
    const R = rng(v * 17 + 13);
    o.save(); o.strokeStyle = INK; o.lineWidth = P * 0.06; o.lineJoin = 'round';
    o.fillStyle = '#ffffff';
    o.beginPath();
    const k = P * 0.06;
    o.moveTo(x + P * 0.06, y + P * (up ? 0.18 : 0.04));
    if (up) { o.quadraticCurveTo(x + P * 0.28, y - k, x + P * 0.5, y + P * 0.1); o.quadraticCurveTo(x + P * 0.72, y - k, x + P * 0.94, y + P * 0.18); }
    else o.lineTo(x + P * 0.94, y + P * 0.04);
    o.quadraticCurveTo(x + P + k, y + P * 0.5, x + P * 0.94, y + P * 0.96);
    o.lineTo(x + P * 0.06, y + P * 0.96);
    o.quadraticCurveTo(x - k, y + P * 0.5, x + P * 0.06, y + P * (up ? 0.18 : 0.04));
    o.closePath(); o.fill(); o.stroke();
    // 淺藍陰影與亮點
    o.fillStyle = 'rgba(150,190,230,.35)';
    o.beginPath(); o.ellipse(x + P * 0.55, y + P * 0.78, P * 0.36, P * 0.14, 0, 0, 7); o.fill();
    o.fillStyle = '#dbe9f6';
    for (let i = 0; i < 3; i++) { o.beginPath(); o.arc(x + P * (0.22 + R() * 0.56), y + P * (0.35 + R() * 0.35), P * (0.04 + R() * 0.03), 0, 7); o.fill(); }
    o.restore();
  }

  // 冰：淺藍亮面＋兩道斜斜的反光，地面一看就知道會滑
  drawIceTile(o, x, y, P, capL, capR) {
    o.save(); o.strokeStyle = INK; o.lineWidth = P * 0.06; o.lineJoin = 'round';
    const g = o.createLinearGradient(0, y, 0, y + P);
    g.addColorStop(0, '#d8f1ff'); g.addColorStop(1, '#9fd2f0');
    o.fillStyle = g;
    o.beginPath(); o.roundRect(x - (capL ? 0 : 1), y, P + (capL ? 0 : 1) + (capR ? 0 : 1), P, [capL ? P * 0.16 : 0, capR ? P * 0.16 : 0, 0, 0]); o.fill(); o.stroke();
    o.strokeStyle = 'rgba(255,255,255,.95)'; o.lineWidth = P * 0.07; o.lineCap = 'round';
    o.beginPath(); o.moveTo(x + P * 0.18, y + P * 0.55); o.lineTo(x + P * 0.42, y + P * 0.22); o.stroke();
    o.beginPath(); o.moveTo(x + P * 0.5, y + P * 0.55); o.lineTo(x + P * 0.62, y + P * 0.38); o.stroke();
    o.restore();
  }

  // 軟沙：鬆鬆的淺色沙包，表面有爪痕，一看就知道「挖得動」，跟硬的岩地不一樣
  drawSoftTile(o, x, y, P, v) {
    const R = rng(v * 31 + 7);
    o.save();
    o.fillStyle = '#f7e1ad'; o.strokeStyle = INK; o.lineWidth = P * 0.06; o.lineJoin = 'round';
    o.beginPath();
    // 鼓鼓的邊（不是直角方塊）
    const k = P * 0.05;
    o.moveTo(x + P * 0.08, y + P * 0.12);
    o.quadraticCurveTo(x + P * 0.5, y - k, x + P * 0.92, y + P * 0.12);
    o.quadraticCurveTo(x + P + k, y + P * 0.5, x + P * 0.92, y + P * 0.9);
    o.quadraticCurveTo(x + P * 0.5, y + P + k, x + P * 0.08, y + P * 0.9);
    o.quadraticCurveTo(x - k, y + P * 0.5, x + P * 0.08, y + P * 0.12);
    o.closePath(); o.fill(); o.stroke();
    o.fillStyle = '#e8c27e';
    for (let i = 0; i < 5; i++) { o.beginPath(); o.arc(x + P * (0.2 + R() * 0.6), y + P * (0.25 + R() * 0.55), P * (0.035 + R() * 0.03), 0, 7); o.fill(); }
    // 三道爪痕
    o.strokeStyle = 'rgba(122,82,46,.55)'; o.lineWidth = P * 0.05; o.lineCap = 'round';
    for (let i = 0; i < 3; i++) { const sx = x + P * (0.36 + i * 0.12); o.beginPath(); o.moveTo(sx, y + P * 0.34); o.lineTo(sx - P * 0.06, y + P * 0.6); o.stroke(); }
    o.restore();
  }

  // 滾輪：米米在裡面跑就轉，旁邊的燈條顯示還剩多少電
  drawWheels(c, dt) {
    const sim = this.sim;
    sim.wheels.forEach((w, k) => {
      const runner = sim.players.find((p) => p.spin && p.wheel === k);
      this.wheelV[k] += ((runner ? 9 * runner.face : 0) - this.wheelV[k]) * Math.min(1, dt * (runner ? 6 : 1.5));
      this.wheelA[k] += this.wheelV[k] * dt;
      const [cx, cy, , , S] = this.rectS(w.x + 1, w.y + 0.05, 0, 0), R = S * 0.98, col = CH_COLOR[w.ch] || YELLOW;
      c.save(); c.lineJoin = 'round';
      // 支架
      c.strokeStyle = INK; c.fillStyle = WOOD_D; c.lineWidth = S * 0.07;
      c.beginPath(); c.moveTo(cx - R * 0.75, cy + R * 0.95); c.lineTo(cx, cy); c.lineTo(cx + R * 0.75, cy + R * 0.95); c.stroke();
      c.beginPath(); c.roundRect(cx - R * 0.95, cy + R * 0.88, R * 1.9, S * 0.14, S * 0.06); c.fill(); c.stroke();
      // 輪框＋輻條（會轉）
      c.translate(cx, cy);
      c.strokeStyle = INK; c.lineWidth = S * 0.16; c.beginPath(); c.arc(0, 0, R, 0, 7); c.stroke();
      c.strokeStyle = '#f2cf86'; c.lineWidth = S * 0.08; c.stroke();
      c.rotate(this.wheelA[k]);
      c.strokeStyle = 'rgba(58,42,30,.55)'; c.lineWidth = S * 0.045;
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; c.beginPath(); c.moveTo(Math.cos(a) * R * 0.2, Math.sin(a) * R * 0.2); c.lineTo(Math.cos(a) * R * 0.92, Math.sin(a) * R * 0.92); c.stroke(); }
      c.fillStyle = col; c.strokeStyle = INK; c.lineWidth = S * 0.05; c.beginPath(); c.arc(0, 0, S * 0.16, 0, 7); c.fill(); c.stroke();
      c.restore();
      // 電量燈條（頻道顏色）：滿＝跑夠了，慢慢掉完機關就關
      const fill = w.charge / this.sim.T.wheelMax, bx = cx + R + S * 0.25, by = cy - R * 0.6, bh = R * 1.5, bw = S * 0.26;
      c.fillStyle = PAPER; c.strokeStyle = INK; c.lineWidth = S * 0.05;
      c.beginPath(); c.roundRect(bx, by, bw, bh, bw / 2); c.fill(); c.stroke();
      if (fill > 0) { c.fillStyle = col; c.beginPath(); c.roundRect(bx + S * 0.04, by + bh - (bh - S * 0.08) * fill - S * 0.04, bw - S * 0.08, (bh - S * 0.08) * fill, bw / 2); c.fill(); }
      if (w.on) { c.fillStyle = col; c.globalAlpha = 0.35 + 0.25 * Math.sin(this.time * 10); c.beginPath(); c.arc(bx + bw / 2, by - S * 0.22, S * 0.16, 0, 7); c.fill(); c.globalAlpha = 1; }
      c.fillStyle = w.on ? col : '#d8c8b0'; c.beginPath(); c.arc(bx + bw / 2, by - S * 0.22, S * 0.11, 0, 7); c.fill(); c.stroke();
    });
  }

  drawCrackTile(o, x, y, P) {
    o.save();
    o.fillStyle = '#e8c48a'; o.strokeStyle = INK; o.lineWidth = P * 0.07; o.lineJoin = 'round';
    o.beginPath(); o.roundRect(x + P * 0.04, y + P * 0.04, P * 0.92, P * 0.92, P * 0.14); o.fill(); o.stroke();
    // 裂痕加粗＋橘紅應力線：一眼看出「會碎」（12/7 Gemini 審稿）
    o.strokeStyle = '#4a2e1b'; o.lineWidth = P * 0.075; o.lineCap = 'round';
    o.beginPath(); o.moveTo(x + P * 0.3, y + P * 0.12); o.lineTo(x + P * 0.45, y + P * 0.42); o.lineTo(x + P * 0.32, y + P * 0.62); o.lineTo(x + P * 0.5, y + P * 0.86);
    o.moveTo(x + P * 0.45, y + P * 0.42); o.lineTo(x + P * 0.72, y + P * 0.5); o.stroke();
    o.strokeStyle = '#e06d3b'; o.lineWidth = P * 0.04;
    o.beginPath(); o.moveTo(x + P * 0.72, y + P * 0.5); o.lineTo(x + P * 0.84, y + P * 0.36); o.moveTo(x + P * 0.32, y + P * 0.62); o.lineTo(x + P * 0.16, y + P * 0.7); o.stroke();
    o.restore();
  }
  drawPlank(o, x, y, P, capL, capR) {
    o.save();
    o.fillStyle = WOOD; o.strokeStyle = INK; o.lineWidth = P * 0.07;
    o.beginPath(); o.roundRect(x - (capL ? 0 : 1), y, P + (capL ? 0 : 1) + (capR ? 0 : 1), P * 0.32, [capL ? P * 0.12 : 0, capR ? P * 0.12 : 0, capR ? P * 0.12 : 0, capL ? P * 0.12 : 0]); o.fill(); o.stroke();
    o.restore();
  }

  bakeBackground(seed) {
    const R = rng([...String(seed)].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7));
    const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
    // 遠：沙丘
    const [dunes, d] = mk(2400, 360);
    d.lineWidth = 3; d.strokeStyle = INK_BG; d.lineJoin = 'round';
    for (const [col, base, amp, f] of [['#f8e2b4', 200, 50, 0.004], ['#f3d39b', 260, 40, 0.006]]) {
      d.fillStyle = col; d.beginPath(); d.moveTo(0, 360);
      for (let x = 0; x <= 2400; x += 20) d.lineTo(x, base - amp * (Math.sin(x * f * Math.PI * 2 / (f * 2400) * 2) * 0.6 + Math.sin(x * f * 3) * 0.4));
      d.lineTo(2400, 360); d.closePath(); d.fill(); d.stroke();
    }
    this.theme = themeOf(seed);
    // 第一世界依關卡換時段（稽查 P2-03：11 關背景都一樣）：1-1～1-4 早上、1-5～1-8 黃昏、1-9 起燈節夜
    const lvN = Number(String(seed).split('-')[1]) || 1;
    this.tod = this.theme === 'farm' ? 'dusk' : this.theme === 'pond' || this.theme === 'snow' || this.theme === 'valley' || this.theme === 'street' ? 'day' : lvN <= 4 ? 'day' : lvN <= 8 ? 'dusk' : 'night';
    this.stars = Array.from({ length: 40 }, () => [R() * VW, R() * VH * 0.5, 1 + R() * 2, R() * 6]);
    if (this.theme === 'farm') { this.bakeFarm(R, mk, dunes); return; }
    if (this.theme === 'pond') { this.bakePond(R, mk, dunes); return; }
    if (this.theme === 'snow') { this.bakeSnow(R, mk); return; }
    if (this.theme === 'valley') { this.bakeValley(R, mk); return; }
    if (this.theme === 'street') { this.bakeStreet(R, mk); return; }
    // 中：沙丘鎮的房子與鐘樓
    const [town, t] = mk(3300, 420);
    t.lineWidth = 3.5; t.strokeStyle = INK_BG; t.lineJoin = 'round';
    const roofs = ['#f2bcc6', '#b3d4ea', '#b9e0c8', '#f3caa0', '#fbe19a'];
    let x = 30;
    while (x < 3200) {
      if (x > 1800 && x < 2000) { this.drawClockTower(t, 1900, 420); x = 2020; continue; }
      const w = 90 + R() * 70, h = 90 + R() * 110, y = 420 - h;
      t.fillStyle = R() < 0.5 ? CREAM : '#f6e2c3'; t.beginPath(); t.roundRect(x, y, w, h + 10, 12); t.fill(); t.stroke();
      t.fillStyle = roofs[Math.floor(R() * roofs.length)];
      t.beginPath(); t.moveTo(x - 12, y + 6); t.quadraticCurveTo(x + w / 2, y - 60 - R() * 20, x + w + 12, y + 6); t.closePath(); t.fill(); t.stroke();
      t.fillStyle = '#ffe7a3';
      for (let k = 0; k < Math.floor(w / 45); k++) { t.beginPath(); t.roundRect(x + 18 + k * 42, y + 26, 22, 28, 8); t.fill(); t.stroke(); }
      t.fillStyle = WOOD_D; t.beginPath(); t.roundRect(x + w / 2 - 14, 420 - 46, 28, 46, [14, 14, 0, 0]); t.fill(); t.stroke();
      x += w + 30 + R() * 50;
    }
    // 近：燈節燈籠串
    const [near, n] = mk(1800, 300);
    for (let k = 0; k < 4; k++) {
      const x0 = k * 450 + 40, x1 = x0 + 380, y0 = 60;
      n.strokeStyle = INK; n.lineWidth = 4;
      n.beginPath(); n.moveTo(x0, y0); n.quadraticCurveTo((x0 + x1) / 2, y0 + 70, x1, y0); n.stroke();
      for (let j = 1; j < 7; j++) {
        const u = j / 7, lx = x0 + (x1 - x0) * u, ly = y0 + 70 * 2 * u * (1 - u) + 10;
        n.fillStyle = j % 2 ? '#ff8a73' : YELLOW; n.beginPath(); n.ellipse(lx, ly + 14, 15, 18, 0, 0, 7); n.fill(); n.stroke();
        n.fillStyle = INK; n.fillRect(lx - 7, ly - 6, 14, 6); n.fillRect(lx - 5, ly + 31, 10, 5);
      }
    }
    this.bg = { floor: ['#f3d39b', null], dunes, town, near, clouds: Array.from({ length: 7 }, (_, i) => ({ x: R() * 3000, y: 40 + R() * 160, s: 0.6 + R() * 0.7, v: 6 + R() * 10, k: i })) };
  }

  // 第二世界：米米家的穀倉田（傍晚暖色）。中景＝麥田、穀倉、筒倉、大風車；近景＝三角彩旗
  bakeFarm(R, mk, dunes) {
    const [town, t] = mk(3300, 420);
    t.lineWidth = 3.5; t.strokeStyle = INK_BG; t.lineJoin = 'round';
    // 麥田：兩層起伏
    for (const [col, base, amp] of [['#f6d27e', 330, 26], ['#eec061', 372, 18]]) {
      t.fillStyle = col; t.beginPath(); t.moveTo(0, 420);
      for (let x = 0; x <= 3300; x += 30) t.lineTo(x, base - amp * Math.sin(x * 0.004 + base));
      t.lineTo(3300, 420); t.closePath(); t.fill(); t.stroke();
    }
    let x = 60;
    while (x < 3200) {
      const kind = R();
      if (kind < 0.35) {   // 紅穀倉
        const w = 150 + R() * 40, h = 120 + R() * 30, y = 360 - h;
        t.fillStyle = '#e98a7a'; t.beginPath(); t.roundRect(x, y, w, h + 20, 10); t.fill(); t.stroke();
        t.fillStyle = '#f6e2c3'; t.beginPath(); t.moveTo(x - 14, y + 8); t.lineTo(x + w / 2, y - 60); t.lineTo(x + w + 14, y + 8); t.closePath(); t.fill(); t.stroke();
        t.fillStyle = CREAM; t.beginPath(); t.roundRect(x + w / 2 - 30, y + h - 54, 60, 74, [10, 10, 0, 0]); t.fill(); t.stroke();
        t.beginPath(); t.moveTo(x + w / 2 - 30, y + h - 54); t.lineTo(x + w / 2 + 30, y + h + 20); t.moveTo(x + w / 2 + 30, y + h - 54); t.lineTo(x + w / 2 - 30, y + h + 20); t.stroke();
        t.fillStyle = '#ffe7a3'; t.beginPath(); t.arc(x + w / 2, y - 14, 14, 0, 7); t.fill(); t.stroke();
        x += w + 60 + R() * 60;
      } else if (kind < 0.6) {   // 筒倉
        const w = 70, h = 170 + R() * 40, y = 360 - h;
        t.fillStyle = '#b3d4ea'; t.beginPath(); t.roundRect(x, y, w, h + 20, [35, 35, 6, 6]); t.fill(); t.stroke();
        for (let k = 1; k < 4; k++) { t.beginPath(); t.moveTo(x, y + h * k / 4 + 10); t.lineTo(x + w, y + h * k / 4 + 10); t.stroke(); }
        x += w + 50 + R() * 50;
      } else if (kind < 0.75) {   // 風車
        const cx = x + 50, cy = 180;
        t.fillStyle = CREAM; t.beginPath(); t.moveTo(cx - 34, 360); t.lineTo(cx - 18, cy); t.lineTo(cx + 18, cy); t.lineTo(cx + 34, 360); t.closePath(); t.fill(); t.stroke();
        t.fillStyle = '#f2bcc6';
        for (let k = 0; k < 4; k++) { t.save(); t.translate(cx, cy); t.rotate(k * Math.PI / 2 + 0.3); t.beginPath(); t.roundRect(-10, -96, 20, 86, 8); t.fill(); t.stroke(); t.restore(); }
        t.fillStyle = YELLOW; t.beginPath(); t.arc(cx, cy, 12, 0, 7); t.fill(); t.stroke();
        x += 150 + R() * 60;
      } else {   // 向日葵一叢
        for (let k = 0; k < 3; k++) {
          const fx = x + k * 34, fy = 290 - R() * 40;
          t.strokeStyle = '#7fae6a'; t.lineWidth = 5; t.beginPath(); t.moveTo(fx, 380); t.lineTo(fx, fy); t.stroke();
          t.strokeStyle = INK_BG; t.lineWidth = 3;
          t.fillStyle = YELLOW; for (let a = 0; a < 8; a++) { t.beginPath(); t.ellipse(fx + Math.cos(a * 0.785) * 14, fy + Math.sin(a * 0.785) * 14, 9, 6, a * 0.785, 0, 7); t.fill(); t.stroke(); }
          t.fillStyle = '#a8703f'; t.beginPath(); t.arc(fx, fy, 10, 0, 7); t.fill(); t.stroke();
        }
        x += 160 + R() * 40;
      }
    }
    // 近：三角彩旗
    const [near, n] = mk(1800, 300);
    const flagCols = ['#ff8a73', YELLOW, '#9ed7b5', '#b3d4ea', '#f2bcc6'];
    for (let k = 0; k < 4; k++) {
      const x0 = k * 450 + 40, x1 = x0 + 380, y0 = 50;
      n.strokeStyle = INK; n.lineWidth = 4;
      n.beginPath(); n.moveTo(x0, y0); n.quadraticCurveTo((x0 + x1) / 2, y0 + 60, x1, y0); n.stroke();
      for (let j = 1; j < 9; j++) {
        const u = j / 9, lx = x0 + (x1 - x0) * u, ly = y0 + 60 * 2 * u * (1 - u) + 2;
        n.fillStyle = flagCols[(j + k) % flagCols.length]; n.lineWidth = 3;
        n.beginPath(); n.moveTo(lx - 14, ly); n.lineTo(lx + 14, ly); n.lineTo(lx, ly + 30); n.closePath(); n.fill(); n.stroke();
      }
    }
    this.bg = { floor: ['#f3d39b', '#eec061'], dunes, town, near, clouds: Array.from({ length: 7 }, (_, i) => ({ x: R() * 3000, y: 40 + R() * 160, s: 0.6 + R() * 0.7, v: 6 + R() * 10, k: i })) };
  }

  // 第三世界：呱滴住的荷花池（早晨清爽的綠）。中景＝柳樹、涼亭、竹林；近景＝垂下來的柳條
  // 第四世界：棉棉的雪原。遠景＝雪山；中景＝積雪的松樹、小木屋、雪人；近景＝屋簷的冰柱
  bakeSnow(R, mk) {
    const [dunes, d] = mk(2400, 360);
    d.lineWidth = 3; d.strokeStyle = INK_BG; d.lineJoin = 'round';
    for (const [col, base, amp] of [['#e7f0f8', 150, 90], ['#d6e6f3', 230, 60]]) {
      d.fillStyle = col; d.beginPath(); d.moveTo(0, 360);
      for (let x = 0; x <= 2400; x += 40) d.lineTo(x, base + amp * (0.5 - Math.abs(((x / 300) % 2) - 1)) + 12 * Math.sin(x * 0.01));
      d.lineTo(2400, 360); d.closePath(); d.fill(); d.stroke();
    }
    const [town, t] = mk(3300, 420);
    t.lineWidth = 3.5; t.strokeStyle = INK_BG; t.lineJoin = 'round';
    for (const [col, base, amp] of [['#f4f8fc', 330, 22], ['#e9f1f8', 372, 14]]) {
      t.fillStyle = col; t.beginPath(); t.moveTo(0, 420);
      for (let x = 0; x <= 3300; x += 30) t.lineTo(x, base - amp * Math.sin(x * 0.004 + base));
      t.lineTo(3300, 420); t.closePath(); t.fill(); t.stroke();
    }
    const pine = (cx, base, h) => {
      t.fillStyle = '#9b7552'; t.beginPath(); t.roundRect(cx - 8, base - 30, 16, 40, 4); t.fill(); t.stroke();
      for (let k = 0; k < 3; k++) {
        const w = h * (0.55 - k * 0.12), y = base - 26 - k * h * 0.26;
        t.fillStyle = '#7fbf9a'; t.beginPath(); t.moveTo(cx - w, y); t.lineTo(cx, y - h * 0.38); t.lineTo(cx + w, y); t.closePath(); t.fill(); t.stroke();
        t.fillStyle = '#ffffff'; t.beginPath(); t.moveTo(cx - w * 0.45, y - h * 0.21); t.lineTo(cx, y - h * 0.38); t.lineTo(cx + w * 0.45, y - h * 0.21); t.quadraticCurveTo(cx, y - h * 0.15, cx - w * 0.45, y - h * 0.21); t.fill(); t.stroke();
      }
    };
    let x = 60;
    while (x < 3200) {
      const kind = R();
      if (kind < 0.45) { const n = 1 + Math.floor(R() * 3); for (let k = 0; k < n; k++) pine(x + k * 70, 380, 150 + R() * 70); x += n * 70 + 60 + R() * 60; }
      else if (kind < 0.7) {   // 小木屋，屋頂積雪、窗戶亮著
        const w = 150, h = 100, y = 380 - h;
        t.fillStyle = '#d99c6c'; t.beginPath(); t.roundRect(x, y, w, h + 10, 8); t.fill(); t.stroke();
        t.fillStyle = '#ffffff'; t.beginPath(); t.moveTo(x - 18, y + 10); t.lineTo(x + w / 2, y - 56); t.lineTo(x + w + 18, y + 10); t.quadraticCurveTo(x + w / 2, y + 24, x - 18, y + 10); t.fill(); t.stroke();
        t.fillStyle = '#ffe9a0'; t.beginPath(); t.roundRect(x + 24, y + 34, 34, 30, 5); t.fill(); t.stroke();
        t.fillStyle = '#b07848'; t.beginPath(); t.roundRect(x + 92, y + 40, 34, h - 30, [12, 12, 0, 0]); t.fill(); t.stroke();
        x += w + 90 + R() * 60;
      } else {   // 雪人
        const cx = x + 40;
        t.fillStyle = '#ffffff';
        t.beginPath(); t.arc(cx, 350, 38, 0, 7); t.fill(); t.stroke();
        t.beginPath(); t.arc(cx, 290, 26, 0, 7); t.fill(); t.stroke();
        t.fillStyle = INK_BG; for (const ex of [-9, 9]) { t.beginPath(); t.arc(cx + ex, 284, 3.5, 0, 7); t.fill(); }
        t.fillStyle = '#f29a5c'; t.beginPath(); t.moveTo(cx, 292); t.lineTo(cx + 18, 296); t.lineTo(cx, 299); t.closePath(); t.fill(); t.stroke();
        t.fillStyle = '#e77f8a'; t.beginPath(); t.roundRect(cx - 28, 308, 56, 10, 5); t.fill(); t.stroke();
        x += 150 + R() * 60;
      }
    }
    // 近：從畫面上緣垂下來的冰柱
    const [near, n] = mk(1800, 300);
    n.lineJoin = 'round';
    for (let k = 0; k < 14; k++) {
      const x0 = k * 130 + R() * 50, len = 30 + R() * 60;
      n.fillStyle = '#e3f4ff'; n.strokeStyle = INK; n.lineWidth = 3;
      n.beginPath(); n.moveTo(x0 - 10, -4); n.lineTo(x0 + 10, -4); n.lineTo(x0 + 1, len); n.closePath(); n.fill(); n.stroke();
      n.strokeStyle = '#ffffff'; n.lineWidth = 2.5; n.beginPath(); n.moveTo(x0 - 3, 4); n.lineTo(x0 - 1, len * 0.6); n.stroke();
    }
    this.flakes = Array.from({ length: 60 }, () => [R() * VW, R() * VH, 2 + R() * 3, 18 + R() * 30, R() * 6]);
    this.bg = { floor: ['#d6e6f3', '#e9f1f8'], dunes, town, near, clouds: Array.from({ length: 6 }, (_, i) => ({ x: R() * 3000, y: 40 + R() * 160, s: 0.6 + R() * 0.7, v: 4 + R() * 8, k: i })) };
  }

  // 第五世界：嘎嘎的風之山谷。遠景＝一層一層的高山和山腰的雲霧；中景＝一座座峭壁（頂上有樹、小屋、瀑布、吊橋），腳下是雲海；近景＝垂下來的藤葉
  bakeValley(R, mk) {
    const [dunes, d] = mk(2400, 360);
    d.lineWidth = 3; d.strokeStyle = INK_BG; d.lineJoin = 'round';
    // 一座山：兩邊微微內凹的尖峰，左半邊一塊亮面（平塗一階）。畫三次（左右各偏一張寬），貼成長條才接得起來
    const peak = (x0, top, w, col, lit) => {
      for (const x of [x0 - 2400, x0, x0 + 2400]) {
        d.fillStyle = col; d.beginPath(); d.moveTo(x - w, 372); d.quadraticCurveTo(x - w * 0.42, top + (372 - top) * 0.55, x - 10, top + 6); d.quadraticCurveTo(x, top - 6, x + 10, top + 6); d.quadraticCurveTo(x + w * 0.42, top + (372 - top) * 0.55, x + w, 372); d.closePath(); d.fill(); d.stroke();
        d.fillStyle = lit; d.beginPath(); d.moveTo(x - 4, top + 14); d.quadraticCurveTo(x - w * 0.3, top + (372 - top) * 0.5, x - w * 0.62, 340); d.lineTo(x - w * 0.3, 340); d.quadraticCurveTo(x - w * 0.12, top + (372 - top) * 0.5, x - 4, top + 14); d.closePath(); d.fill();
      }
    };
    for (const [x, top, w] of [[260, 70, 300], [820, 24, 380], [1350, 96, 300], [1830, 40, 360], [2260, 110, 260]]) peak(x, top, w, '#c3ddec', '#d6e9f3');
    // 山腰的雲霧：一條一條圓頭的白帶
    d.fillStyle = 'rgba(255,255,255,.82)';
    for (const [x, y, w] of [[120, 178, 230], [640, 150, 300], [1120, 186, 240], [1640, 160, 320], [2130, 190, 220]]) for (const xx of [x - 2400, x, x + 2400]) { d.beginPath(); d.roundRect(xx, y, w, 22, 11); d.fill(); d.beginPath(); d.roundRect(xx + w * 0.3, y + 16, w * 0.9, 18, 9); d.fill(); }
    for (const [x, top, w] of [[40, 190, 280], [470, 150, 330], [980, 200, 300], [1480, 140, 350], [2010, 185, 310]]) peak(x, top, w, '#a4d3bf', '#b9dfcd');
    d.fillStyle = '#a4d3bf'; d.fillRect(0, 352, 2400, 8);
    const [town, t] = mk(3300, 600);
    t.lineWidth = 3.5; t.strokeStyle = INK_BG; t.lineJoin = 'round'; t.lineCap = 'round';
    // 後面一道長滿樹的山稜（樹冠一球一球）
    t.fillStyle = '#b4dea6'; t.beginPath(); t.moveTo(-10, 430);
    for (let x = -10; x <= 3310; x += 22) t.lineTo(x, 236 + 34 * Math.sin(x * 0.0042 + 1) + 14 * Math.sin(x * 0.011) - 9 * Math.abs(Math.sin(x * 0.045)));
    t.lineTo(3310, 430); t.closePath(); t.fill(); t.stroke();
    const tree = (cx, base, h) => {   // 圓圓的闊葉樹
      t.fillStyle = '#b08458'; t.beginPath(); t.roundRect(cx - 6, base - h * 0.5, 12, h * 0.5 + 6, 4); t.fill(); t.stroke();
      t.fillStyle = '#86c77e';
      t.beginPath(); t.arc(cx - h * 0.18, base - h * 0.55, h * 0.24, 0, 7); t.arc(cx + h * 0.2, base - h * 0.58, h * 0.22, 0, 7); t.fill(); t.stroke();
      t.beginPath(); t.arc(cx, base - h * 0.78, h * 0.28, 0, 7); t.fill(); t.stroke();
      t.fillStyle = 'rgba(255,255,255,.35)'; t.beginPath(); t.arc(cx - h * 0.08, base - h * 0.88, h * 0.09, 0, 7); t.fill();
    };
    const pine = (cx, base, h) => {   // 尖尖的杉樹
      t.fillStyle = '#b08458'; t.beginPath(); t.roundRect(cx - 5, base - h * 0.2, 10, h * 0.2 + 6, 3); t.fill(); t.stroke();
      t.fillStyle = '#6fb58a';
      for (let k = 0; k < 3; k++) { const w = h * (0.3 - k * 0.07), y = base - h * (0.16 + k * 0.26); t.beginPath(); t.moveTo(cx - w, y); t.lineTo(cx, y - h * 0.36); t.lineTo(cx + w, y); t.closePath(); t.fill(); t.stroke(); }
    };
    // 峭壁：上窄下寬的岩柱，右邊一道暗面、幾條岩層線，頂上草皮
    const tops = [];
    let x = 30;
    while (x < 3180) {
      const w = 150 + R() * 130, top = 78 + R() * 120;
      t.fillStyle = '#d9cfbc'; t.beginPath(); t.moveTo(x - 16, 430); t.lineTo(x + 6, top + 26); t.quadraticCurveTo(x + 8, top + 4, x + 30, top + 4); t.lineTo(x + w - 30, top + 4); t.quadraticCurveTo(x + w - 8, top + 4, x + w - 6, top + 26); t.lineTo(x + w + 16, 430); t.closePath(); t.fill(); t.stroke();
      t.fillStyle = '#c9bea9'; t.beginPath(); t.moveTo(x + w * 0.74, top + 8); t.lineTo(x + w - 30, top + 6); t.quadraticCurveTo(x + w - 9, top + 6, x + w - 8, top + 26); t.lineTo(x + w + 13, 428); t.lineTo(x + w * 0.66, 428); t.closePath(); t.fill();
      t.save(); t.strokeStyle = 'rgba(155,127,102,.55)'; t.lineWidth = 3;
      for (let k = 0; k < 4; k++) { const yy = top + 60 + k * 62 + R() * 20, x0 = x + 14 + R() * w * 0.4, len = 30 + R() * w * 0.35; if (yy > 330) break; t.beginPath(); t.moveTo(x0, yy); t.quadraticCurveTo(x0 + len / 2, yy + 6, x0 + len, yy - 2); t.stroke(); }
      t.restore();
      // 瀑布：從崖頂直直落進雲海
      const fall = R() < 0.32;
      if (fall) { const fx = x + w * (0.25 + R() * 0.2); t.fillStyle = '#dff3fb'; t.beginPath(); t.roundRect(fx, top + 10, 20, 430 - top, [10, 10, 0, 0]); t.fill(); t.stroke(); t.save(); t.strokeStyle = '#ffffff'; t.lineWidth = 3; for (const dx of [6, 13]) { t.beginPath(); t.moveTo(fx + dx, top + 26 + dx); t.lineTo(fx + dx, top + 90 + dx * 3); t.stroke(); } t.restore(); }
      // 草皮：蓋住崖頂、邊緣圓圓地垂下來
      t.fillStyle = '#a6db8a'; t.beginPath(); t.moveTo(x + 2, top + 22); t.quadraticCurveTo(x + 4, top - 6, x + 30, top - 6); t.lineTo(x + w - 30, top - 6); t.quadraticCurveTo(x + w - 4, top - 6, x + w - 2, top + 22);
      const n = Math.max(3, Math.round(w / 34)); for (let k = n; k > 0; k--) { const xa = x + 2 + (w - 4) * k / n, xb = x + 2 + (w - 4) * (k - 1) / n; t.quadraticCurveTo((xa + xb) / 2, top + 34 + (k % 2) * 6, xb, top + 20); }
      t.closePath(); t.fill(); t.stroke();
      // 崖頂：樹、杉樹或紅瓦小屋
      const kind = R();
      if (kind < 0.4) { tree(x + w * 0.36, top - 2, 84 + R() * 30); if (w > 200) pine(x + w * 0.72, top - 2, 70 + R() * 24); }
      else if (kind < 0.75) { pine(x + w * 0.3, top - 2, 84 + R() * 30); pine(x + w * 0.56, top - 2, 60 + R() * 24); }
      else {
        const hx = x + w * 0.5 - 44, hy = top - 60;
        t.fillStyle = '#f4e4c6'; t.beginPath(); t.roundRect(hx, hy, 88, 58, 5); t.fill(); t.stroke();
        t.fillStyle = '#d9735a'; t.beginPath(); t.moveTo(hx - 14, hy + 6); t.quadraticCurveTo(hx + 44, hy - 30, hx + 102, hy + 6); t.lineTo(hx + 94, hy + 14); t.lineTo(hx - 6, hy + 14); t.closePath(); t.fill(); t.stroke();
        t.fillStyle = '#ffe9a0'; t.beginPath(); t.roundRect(hx + 12, hy + 24, 22, 20, 4); t.fill(); t.stroke();
        t.fillStyle = '#a8724a'; t.beginPath(); t.roundRect(hx + 52, hy + 24, 22, 34, [9, 9, 0, 0]); t.fill(); t.stroke();
      }
      tops.push([x, w, top]);
      x += w + 60 + R() * 150;
    }
    // 吊橋：高度差不多的兩座峭壁之間拉一條（下垂的繩子＋一片片橋板）
    for (let k = 0; k + 1 < tops.length; k++) {
      const [xa, wa, ta] = tops[k], [xb, , tb] = tops[k + 1], x0 = xa + wa - 10, x1 = xb + 10;
      if (Math.abs(ta - tb) > 46 || x1 - x0 > 190 || R() < 0.3) continue;
      const pt = (u) => [x0 + (x1 - x0) * u, ta + (tb - ta) * u + 10 + 36 * 4 * u * (1 - u)];
      t.save(); t.lineWidth = 3;
      t.beginPath(); for (let j = 0; j <= 12; j++) { const [px, py] = pt(j / 12); j ? t.lineTo(px, py - 16) : t.moveTo(px, py - 16); } t.stroke();
      t.fillStyle = '#d9a066';
      for (let j = 1; j < 12; j++) { const [px, py] = pt(j / 12); t.beginPath(); t.moveTo(px, py - 16); t.lineTo(px, py); t.stroke(); t.beginPath(); t.roundRect(px - 6, py - 2, 12, 6, 2); t.fill(); t.stroke(); }
      t.restore();
    }
    // 雲海：一層一層圓圓的雲邊，把峭壁的腳蓋住；越往下顏色越沉一點（下面整片都是雲，看得出人在很高的地方，
    // 鏡頭拉高、底下是無底坑時也不會只剩一大片白）
    for (const [col, y0, step, ph] of [['#eaf5f3', 342, 96, 0], ['#ffffff', 376, 120, 50], ['#eef7f6', 446, 150, 20], ['#dcedf0', 518, 132, 90]]) {
      t.fillStyle = col; t.beginPath(); t.moveTo(-10, 610); t.lineTo(-10, y0);
      for (let cx = -10 - ph; cx < 3310; cx += step) t.quadraticCurveTo(cx + step / 2, y0 - 34 - 10 * Math.sin(cx * 0.013), cx + step, y0);
      t.lineTo(3320, 610); t.closePath(); t.fill(); t.stroke();
    }
    // 近：從畫面上緣垂下來的藤葉
    const [near, n] = mk(1800, 300);
    n.lineJoin = 'round'; n.lineCap = 'round';
    for (let k = 0; k < 10; k++) {
      const x0 = k * 180 + R() * 60, len = 40 + R() * 80;
      n.strokeStyle = '#6fa95f'; n.lineWidth = 4; n.beginPath(); n.moveTo(x0, -4); n.quadraticCurveTo(x0 + 14, len * 0.5, x0 + 4, len); n.stroke();
      for (let j = 0; j < 4; j++) {
        const u = (j + 0.6) / 4, lx = x0 + 10 * Math.sin(u * 3), ly = len * u;
        n.fillStyle = j % 2 ? '#9fd486' : '#8cc977'; n.strokeStyle = INK; n.lineWidth = 2.5;
        n.beginPath(); n.ellipse(lx + (j % 2 ? 9 : -9), ly, 11, 6, j % 2 ? 0.5 : -0.5, 0, 7); n.fill(); n.stroke();
      }
    }
    this.leaves = Array.from({ length: 22 }, () => [R() * VW, R() * VH, 3 + R() * 3, 30 + R() * 50, R() * 6, R() < 0.5 ? '#9fd486' : '#f2c46b']);
    this.bg = { floor: ['#a4d3bf', '#dcedf0'], dunes, town, near, clouds: Array.from({ length: 6 }, (_, i) => ({ x: R() * 3000, y: 40 + R() * 160, s: 0.6 + R() * 0.7, v: 4 + R() * 8, k: i })) };
  }

  // 第六世界：曬曬的老街（紅磚騎樓、直立招牌、紅燈籠、電線）
  bakeStreet(R, mk) {
    const [dunes, d] = mk(2400, 360);
    d.lineWidth = 3; d.strokeStyle = INK_BG; d.lineJoin = 'round';
    // 遠處：一排高高低低的屋頂剪影
    for (const [col, base] of [['#e9d3c2', 170], ['#dcbfa9', 230]]) {
      d.fillStyle = col; d.beginPath(); d.moveTo(0, 360);
      let x = 0;
      while (x < 2400) { const w = 90 + R() * 120, h = base - R() * 60; d.lineTo(x, h); d.lineTo(x + w * 0.1, h - 18); d.lineTo(x + w * 0.9, h - 18); d.lineTo(x + w, h); x += w; }
      d.lineTo(2400, 360); d.closePath(); d.fill(); d.stroke();
    }
    const [town, t] = mk(3300, 420);
    t.lineWidth = 3.5; t.strokeStyle = INK_BG; t.lineJoin = 'round';
    const walls = ['#f1d9c4', '#f6e6cf', '#ead2bd', '#f3dcc0'], signs = ['#d9534f', '#3f8f6b', '#e8a33d', '#4f7fb8'];
    const words = ['米店', '茶行', '布莊', '餅舖', '中藥', '雜貨', '冰果', '鐘錶'];
    let x = 20;
    while (x < 3200) {
      const w = 170 + Math.floor(R() * 3) * 20, h = 210 + R() * 60, y = 390 - h;
      // 牆面＋頂上的女兒牆
      t.fillStyle = walls[Math.floor(R() * walls.length)]; t.beginPath(); t.roundRect(x, y, w, h + 20, 6); t.fill(); t.stroke();
      t.fillStyle = '#e3a283'; t.beginPath(); t.roundRect(x - 6, y - 22, w + 12, 26, [10, 10, 2, 2]); t.fill(); t.stroke();
      // 二樓窗戶（綠色木窗）
      for (let k = 0; k < 2; k++) {
        const wx = x + 26 + k * (w - 90), wy = y + 30;
        t.fillStyle = '#ffe9a0'; t.beginPath(); t.roundRect(wx, wy, 38, 46, [16, 16, 3, 3]); t.fill(); t.stroke();
        t.fillStyle = '#7fb59a'; t.beginPath(); t.roundRect(wx - 10, wy, 10, 46, 3); t.fill(); t.stroke(); t.beginPath(); t.roundRect(wx + 38, wy, 10, 46, 3); t.fill(); t.stroke();
      }
      // 一樓騎樓：一排拱門
      const n = 2, aw = (w - 24) / n;
      for (let k = 0; k < n; k++) {
        const ax = x + 12 + k * aw;
        t.fillStyle = '#b9876a'; t.beginPath(); t.moveTo(ax + 8, 392); t.lineTo(ax + 8, 330); t.quadraticCurveTo(ax + aw / 2, 290, ax + aw - 8, 330); t.lineTo(ax + aw - 8, 392); t.closePath(); t.fill(); t.stroke();
      }
      // 直立招牌（兩個字）
      if (R() < 0.75) {
        const sx = x + w - 26, sy = y + 10, col = signs[Math.floor(R() * signs.length)], wd = words[Math.floor(R() * words.length)];
        t.fillStyle = col; t.beginPath(); t.roundRect(sx, sy, 34, 92, 6); t.fill(); t.stroke();
        t.fillStyle = '#fff8e6'; t.font = `bold 24px ${FONT}`; t.textAlign = 'center'; t.textBaseline = 'middle';
        t.fillText(wd[0], sx + 17, sy + 26); t.fillText(wd[1], sx + 17, sy + 64);
      }
      x += w + 6 + R() * 30;
    }
    // 近：從畫面上緣橫過去的電線，掛著紅燈籠
    const [near, n] = mk(1800, 300);
    n.lineJoin = 'round'; n.lineCap = 'round';
    for (let k = 0; k < 4; k++) {
      const x0 = k * 450, y0 = 10 + R() * 20;
      n.strokeStyle = '#5a4636'; n.lineWidth = 3; n.beginPath(); n.moveTo(x0, y0); n.quadraticCurveTo(x0 + 225, y0 + 90, x0 + 450, y0); n.stroke();
      for (let j = 1; j < 5; j++) {
        const u = j / 5, lx = x0 + 450 * u, ly = y0 + 180 * u * (1 - u) * 0.5 + 14;
        n.strokeStyle = INK; n.lineWidth = 2.5; n.fillStyle = '#e2564a';
        n.beginPath(); n.ellipse(lx, ly + 12, 13, 15, 0, 0, 7); n.fill(); n.stroke();
        n.fillStyle = '#f6c453'; n.beginPath(); n.roundRect(lx - 7, ly - 6, 14, 6, 2); n.fill(); n.stroke(); n.beginPath(); n.roundRect(lx - 7, ly + 26, 14, 5, 2); n.fill(); n.stroke();
        n.fillStyle = 'rgba(255,255,255,.4)'; n.beginPath(); n.ellipse(lx - 5, ly + 6, 3, 6, 0, 0, 7); n.fill();
      }
    }
    this.bg = { floor: ['#dcbfa9', null], dunes, town, near, clouds: Array.from({ length: 5 }, (_, i) => ({ x: R() * 3000, y: 40 + R() * 120, s: 0.6 + R() * 0.6, v: 4 + R() * 6, k: i })) };
  }

  bakePond(R, mk, dunes) {
    const [town, t] = mk(3300, 420);
    t.lineWidth = 3.5; t.strokeStyle = INK_BG; t.lineJoin = 'round';
    // 遠處的小山與池岸
    for (const [col, base, amp] of [['#bfe3c0', 320, 30], ['#a7d7ad', 372, 16]]) {
      t.fillStyle = col; t.beginPath(); t.moveTo(0, 420);
      for (let x = 0; x <= 3300; x += 30) t.lineTo(x, base - amp * Math.sin(x * 0.003 + base));
      t.lineTo(3300, 420); t.closePath(); t.fill(); t.stroke();
    }
    let x = 50;
    while (x < 3200) {
      const kind = R();
      if (kind < 0.4) {   // 柳樹
        const cx = x + 60, top = 150 + R() * 40;
        t.fillStyle = '#c49a6c'; t.beginPath(); t.roundRect(cx - 9, top + 60, 18, 360 - top - 50, 6); t.fill(); t.stroke();
        t.fillStyle = '#9fd39a';
        t.beginPath(); t.ellipse(cx, top + 40, 70, 52, 0, 0, 7); t.fill(); t.stroke();
        t.strokeStyle = '#7fbf7c'; t.lineWidth = 4; t.lineCap = 'round';
        for (let k = -3; k <= 3; k++) { t.beginPath(); t.moveTo(cx + k * 18, top + 60); t.quadraticCurveTo(cx + k * 20 + 6, top + 120, cx + k * 22, top + 150 + R() * 30); t.stroke(); }
        t.strokeStyle = INK_BG; t.lineWidth = 3.5;
        x += 170 + R() * 60;
      } else if (kind < 0.55) {   // 紅柱涼亭
        const w = 170, y = 230;
        t.fillStyle = '#e98a7a'; for (const px of [x + 20, x + w - 34]) { t.beginPath(); t.roundRect(px, y + 30, 14, 360 - y - 20, 4); t.fill(); t.stroke(); }
        t.fillStyle = '#9fc6b0'; t.beginPath(); t.moveTo(x - 16, y + 36); t.quadraticCurveTo(x + w / 2, y - 30, x + w + 16, y + 36); t.closePath(); t.fill(); t.stroke();
        t.fillStyle = YELLOW; t.beginPath(); t.arc(x + w / 2, y - 6, 10, 0, 7); t.fill(); t.stroke();
        t.fillStyle = '#f6e2c3'; t.beginPath(); t.roundRect(x + 6, y + 120, w - 12, 14, 5); t.fill(); t.stroke();
        x += w + 70 + R() * 60;
      } else if (kind < 0.8) {   // 竹林一叢
        for (let k = 0; k < 4; k++) {
          const bx = x + k * 22, by = 140 + R() * 50;
          t.fillStyle = '#b9e0a8'; t.beginPath(); t.roundRect(bx, by, 12, 380 - by, 5); t.fill(); t.stroke();
          for (let j = by + 50; j < 370; j += 50) { t.beginPath(); t.moveTo(bx, j); t.lineTo(bx + 12, j); t.stroke(); }
          t.fillStyle = '#8fcf86'; t.beginPath(); t.ellipse(bx + 20, by + 10, 18, 6, -0.5, 0, 7); t.fill(); t.stroke();
        }
        x += 150 + R() * 50;
      } else {   // 岸邊的荷花
        for (let k = 0; k < 3; k++) {
          const fx = x + k * 40, fy = 330 - R() * 30;
          t.strokeStyle = '#7fae6a'; t.lineWidth = 4; t.beginPath(); t.moveTo(fx, 380); t.lineTo(fx, fy); t.stroke();
          t.strokeStyle = INK_BG; t.lineWidth = 3;
          t.fillStyle = '#f7b8c8'; for (const a of [-0.6, 0, 0.6]) { t.beginPath(); t.ellipse(fx + a * 14, fy - 6, 8, 16, a, 0, 7); t.fill(); t.stroke(); }
        }
        x += 170 + R() * 40;
      }
    }
    // 近：垂柳條（從畫面上緣垂下來，隨鏡頭視差）
    const [near, n] = mk(1800, 300);
    n.lineCap = 'round';
    for (let k = 0; k < 10; k++) {
      const x0 = k * 180 + R() * 60, len = 120 + R() * 110;
      n.strokeStyle = INK; n.lineWidth = 6; n.beginPath(); n.moveTo(x0, -10); n.quadraticCurveTo(x0 + 18, len * 0.5, x0 + 6, len); n.stroke();
      n.strokeStyle = '#8fd08a'; n.lineWidth = 3; n.beginPath(); n.moveTo(x0, -10); n.quadraticCurveTo(x0 + 18, len * 0.5, x0 + 6, len); n.stroke();
      n.fillStyle = '#9fdc94'; n.strokeStyle = INK; n.lineWidth = 2.5;
      for (let j = 0.2; j < 1; j += 0.18) { const u = j, lx = x0 + 18 * 2 * u * (1 - u) + 6 * u * u, ly = -10 + (len + 10) * u; n.beginPath(); n.ellipse(lx + 7, ly, 9, 4, 0.6, 0, 7); n.fill(); n.stroke(); }
    }
    this.bg = { floor: ['#f3d39b', '#a7d7ad'], dunes, town, near, clouds: Array.from({ length: 7 }, (_, i) => ({ x: R() * 3000, y: 40 + R() * 160, s: 0.6 + R() * 0.7, v: 6 + R() * 10, k: i })) };
  }

  drawClockTower(t, cx, base) {
    t.fillStyle = CREAM; t.beginPath(); t.roundRect(cx - 55, base - 330, 110, 340, 14); t.fill(); t.stroke();
    t.fillStyle = PINK; t.beginPath(); t.moveTo(cx - 75, base - 324); t.lineTo(cx, base - 420); t.lineTo(cx + 75, base - 324); t.closePath(); t.fill(); t.stroke();
    // 鐘面：沙漏
    t.fillStyle = PAPER; t.beginPath(); t.arc(cx, base - 250, 40, 0, 7); t.fill(); t.stroke();
    t.fillStyle = YELLOW; t.beginPath(); t.moveTo(cx - 18, base - 276); t.lineTo(cx + 18, base - 276); t.lineTo(cx, base - 250); t.closePath(); t.fill(); t.stroke();
    t.beginPath(); t.moveTo(cx - 18, base - 224); t.lineTo(cx + 18, base - 224); t.lineTo(cx, base - 250); t.closePath(); t.fill(); t.stroke();
    t.fillStyle = WOOD_D; t.beginPath(); t.roundRect(cx - 22, base - 70, 44, 70, [22, 22, 0, 0]); t.fill(); t.stroke();
  }

  // ---------- 規則事件 → 特效 ----------
  onEvent(e) {
    if (this.shopV) this.shopV.onEvent(e);
    const sim = this.sim, p = e.p >= 0 && e.p !== undefined ? sim.players[e.p] : null, f = p ? this.fx[e.p] : null;
    switch (e.type) {
      case 'jump': f.sq.value = 1.28; f.sq.kick(2); this.dust(p.x, p.y, 6, 0.8); break;
      case 'hop': f.sq.value = 1.3; f.sq.kick(2); break;
      case 'land': { const hard = e.v > 16; f.sq.value = hard ? 0.62 : 0.76; f.sq.kick(-1); this.dust(p.x, p.y, hard ? 12 : 6, hard ? 1.3 : 0.8); if (hard && e.p === 1) this.shake = Math.max(this.shake, 6); break; }
      case 'grab': f.pose = 'carry'; this.fx[0].sq.value = 1.25; this.fx[0].sq.kick(3); f.sq.value = 0.85; f.sq.kick(-1); this.textPop(p.x, p.y - p.h - 0.6, '嘿咻'); break;
      case 'throw': f.poseT = 0.35; f.pose = 'throw'; f.sq.value = 0.8; f.sq.kick(3); this.fx[0].sq.value = 1.35; this.fx[0].sq.kick(3); this.dust(p.x, p.y, 5, 0.6); break;
      case 'roll': f.spin = 0; f.sq.value = 0.8; this.dust(p.x, p.y, 8, 1); break;
      case 'bonk': f.sq.value = 0.7; f.tilt.kick(-p.face * 200); this.star(p.x + p.face * 0.4, p.y - p.h * 0.6); break;
      case 'bump': f.sq.value = 0.82; break;
      case 'nope': f.tilt.kick(120); break;
      case 'strain': f.poseT = 0.15; f.pose = 'strain'; break;
      case 'push': f.poseT = 0.15; f.pose = 'push'; if (Math.random() < 0.25) this.dust(p.x + p.face * 0.6, p.y, 1, 0.5); break;
      case 'gold': this.sparkle(e.x + 0.5, e.y + 0.5, 6, YELLOW); this.flyers.push({ x: e.x + 0.5, y: e.y + 0.5, t: 0, kind: 'gold' }); break;
      case 'bottle': this.sparkle(e.x + 0.5, e.y + 0.5, 16, YELLOW); this.textPop(e.x + 0.5, e.y - 0.3, '金沙瓶！', true); this.flyers.push({ x: e.x + 0.5, y: e.y + 0.5, t: 0, kind: 'bottle', slot: e.n - 1 }); this.shake = Math.max(this.shake, 3); break;
      case 'plateDown': { const i = sim.plates.findIndex((q) => q.x === e.x && q.y === e.y); if (i >= 0) this.plateK[i].kick(-6); this.dust(e.x + 0.5, e.y + 1, 4, 0.5); break; }
      case 'gateOpen': case 'gateClose': this.dust(e.x + 0.5, e.y + 3, 5, 0.6); break;
      case 'bridgeOn': this.dust(e.x + 1, e.y, 6, 0.6); break;
      case 'liftEnd': { const i = sim.lifts.findIndex((q) => q.x === e.x && q.y === e.y); if (i >= 0) { this.liftK[i].value = e.up ? 0.85 : 0.8; this.liftK[i].kick(2); } break; }
      case 'switch': if (sim.doorReady() && sim.door) { this.sparkle(sim.door.x + 1, sim.door.y + 0.5, 18, YELLOW); this.textPop(sim.door.x + 1, sim.door.y - 0.6, '燈籠門亮了', true); } { const i = sim.switches.findIndex((q) => q.x === e.x && q.y === e.y); if (i >= 0) this.switchK[i].kick(30); this.sparkle(e.x + 0.5, e.y + 0.3, 10, CH_COLOR[sim.switches[i].ch] || YELLOW); break; }
      case 'fall': {   // 好笑的地方：夥伴的反應。同一個人掉第 3 次起，夥伴笑出來
        const n = ++this.fallCount[e.p], qi = 1 - e.p, q = sim.players[qi];
        if (q.state === 'play') {
          if (n >= 3) { this.fx[qi].laughT = 1.6; this.fx[qi].sq.value = 0.8; this.fx[qi].sq.kick(4); this.textPop(q.x, q.y - q.h - 0.7, n >= 5 ? '又來了哈哈哈！' : '哈哈哈！'); }
          else { this.fx[qi].tilt.value = qi ? -10 : 10; this.textPop(q.x, q.y - q.h - 0.7, '……'); }
        }
        break;
      }
      case 'bubble': f.bubbleWob.value = 0.3; f.bubbleWob.kick(4); break;
      case 'pop':
        this.sparkle(p.x, p.y - p.h / 2, 10, '#ffffff');
        // 呼嚕太重：泡泡破掉時一屁股摔下來（壓扁＋沙塵＋小震動）
        if (p.d.heavy) { f.sq.value = 0.55; f.sq.kick(6); this.dust(p.x, p.y, 10, 1.2); this.shake = Math.max(this.shake, 4); this.textPop(p.x, p.y - p.h - 0.6, '咚！'); }
        else { f.sq.value = 1.3; f.sq.kick(2); }
        break;
      case 'respawn': sim.players.forEach((q, i) => { this.fx[i].sq.value = 0.4; this.fx[i].sq.kick(5); this.sparkle(q.x, q.y - q.h / 2, 8, '#ffffff'); }); break;
      case 'checkpoint': { const i = sim.flags.findIndex((q) => q.x === e.x && q.y === e.y); if (i >= 0) { this.flagK[i].target = 1; this.flagK[i].kick(6); } this.sparkle(e.x + 0.5, e.y - 1.2, 10, YELLOW); break; }
      case 'crack': this.debris(e.x + 0.5, e.y + 0.5); this.shake = Math.max(this.shake, 10); break;
      case 'dig': f.poseT = 0.22; f.pose = 'dig'; f.sq.value = 0.82; f.sq.kick(3); break;
      case 'dash': f.sq.value = 0.8; f.sq.kick(4); this.dust(p.x - p.face * 0.3, p.y, 8, 1.3); this.textPop(p.x, p.y - p.h - 0.6, '衝！'); break;
      case 'smash': this.sparkle(e.x + 0.5, e.y + 0.5, 7, '#ffffff'); this.sparkle(e.x + 0.5, e.y + 0.5, 3, '#cfe6fa'); this.shake = Math.max(this.shake, 4); break;
      case 'dug': this.dust(e.x + 0.5, e.y + 0.9, 10, 1.1); this.sandBurst(e.x + 0.5, e.y + 0.5); this.shake = Math.max(this.shake, 3); break;
      case 'wheelOn': { const k = sim.wheels.findIndex((q) => q.x === e.x && q.y === e.y); if (k >= 0) this.sparkle(e.x + 1, e.y - 0.6, 8, CH_COLOR[sim.wheels[k].ch] || YELLOW); break; }
      case 'regrow': this.sparkle(e.x + 0.5, e.y + 0.5, 6, '#ffe9a8'); break;
      case 'crateBack': this.sparkle(e.x, e.y - 0.5, 10, '#ffffff'); break;
      // 棉棉衝刺撞飛木箱：棉棉壓扁、木箱那邊噴雪粉、「砰！」
      case 'kick': f.sq.value = 0.7; f.sq.kick(6); this.dust(e.x, e.y, 10, 1.4); this.sparkle(e.x, e.y - 0.5, 6, '#ffffff'); this.textPop(e.x + 0.3, e.y - 2.4, '砰！'); this.shake = Math.max(this.shake, 5); break;
      // 嘎嘎在半空拍翅膀：身體一縮一伸、兩側噴出白色羽毛
      case 'flap': f.sq.value = 0.78; f.sq.kick(5); this.sparkle(p.x - 0.35, p.y - p.h * 0.5, 3, '#ffffff'); this.sparkle(p.x + 0.35, p.y - p.h * 0.5, 3, '#cfe3ff'); this.textPop(p.x, p.y - p.h - 0.6, '啪噠'); break;
      case 'release': this.fx[0].sq.value = 0.8; this.fx[0].sq.kick(3); break;
      case 'stick': f.sq.value = 0.74; f.sq.kick(4); this.sparkle(p.x + p.cling * 0.4, p.y - p.h * 0.5, 3, '#fff3c4'); this.textPop(p.x, p.y - p.h - 0.6, '啪'); break;
      case 'mantle': f.sq.value = 1.25; f.sq.kick(-4); this.dust(p.x, p.y, 4, 0.5); break;
      case 'unstick': f.sq.value = 0.85; f.sq.kick(3); break;
      case 'crateBump': this.dust(e.x, e.y, 8, 1.1); this.shake = Math.max(this.shake, 3); break;
      case 'clear': this.sparkle(sim.door.x + 1, sim.door.y + 1, 30, YELLOW); break;
      case 'splash': this.splash(e.x, e.y); if (p && !p.d.swim) this.textPop(e.x, e.y - 1.2, '噗通'); break;
      case 'tongue': f.tongue = { t: 0, x: e.x, y: e.y, hit: e.hit }; f.sq.value = 0.86; f.sq.kick(3);
        if (e.hit === 'partner') this.textPop(e.x, e.y - 1, '咻'); else if (!e.hit) f.tilt.kick(60); break;
    }
  }

  dust(x, y, n, s) { for (let i = 0; i < n; i++) { const a = Math.PI + Math.random() * Math.PI; this.parts.push({ k: 'dust', x, y: y - 0.05, vx: Math.cos(a) * (1 + Math.random() * 2.5) * s, vy: Math.sin(a) * 1.5 * s - 0.4, r: (0.09 + Math.random() * 0.1) * Math.min(1.5, s + 0.3), t: 0, dur: 0.35 + Math.random() * 0.3 }); } }
  sparkle(x, y, n, col) { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = 2 + Math.random() * 4; this.parts.push({ k: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1, r: 0.1 + Math.random() * 0.1, t: 0, dur: 0.45 + Math.random() * 0.3, col }); } }
  sandBurst(x, y) { for (let i = 0; i < 10; i++) this.parts.push({ k: 'dust', col: DUST.town, x: x + (Math.random() - 0.5) * 0.7, y: y + (Math.random() - 0.5) * 0.7, vx: (Math.random() - 0.5) * 5, vy: -2 - Math.random() * 4, r: 0.1 + Math.random() * 0.1, t: 0, dur: 0.5 + Math.random() * 0.3 }); }
  star(x, y) { this.parts.push({ k: 'spark', x, y, vx: 0, vy: -1, r: 0.22, t: 0, dur: 0.4, col: YELLOW }); }
  debris(x, y) { for (let i = 0; i < 6; i++) this.parts.push({ k: 'rock', x: x + (Math.random() - 0.5) * 0.6, y, vx: (Math.random() - 0.5) * 6, vy: -4 - Math.random() * 5, r: 0.14 + Math.random() * 0.1, t: 0, dur: 1, rot: Math.random() * 6 }); }
  splash(x, y) {
    for (let i = 0; i < 12; i++) { const a = -Math.PI * (0.15 + Math.random() * 0.7); this.parts.push({ k: 'spark', x: x + (Math.random() - 0.5) * 0.5, y, vx: Math.cos(a) * (1.5 + Math.random() * 3), vy: Math.sin(a) * (4 + Math.random() * 4), r: 0.08 + Math.random() * 0.09, t: 0, dur: 0.5 + Math.random() * 0.3, col: '#d9f3ff' }); }
    (this.ripples || (this.ripples = [])).push({ x, y, t: 0 });
  }
  textPop(x, y, txt, big = false) { this.texts.push({ x, y, txt, t: 0, dur: big ? 1.1 : 0.7, big }); }

  // ---------- 座標 ----------
  toScreen(x, y) { return [VW / 2 + (x - this.cam.x.value) * this.cam.s.value + this.sx, VH / 2 + (y - this.cam.y.value) * this.cam.s.value + this.sy]; }

  updateCamera(dt) {
    if (this.sim.shop) {
      // 小舖：整間店固定在畫面裡（兩個人隨時看得到所有工作站與訂單）
      const sim = this.sim, s = VW / (sim.cols + 0.6);
      this.cam.s.target = s; this.cam.x.target = sim.cols / 2; this.cam.y.target = sim.rows - 1 - VH / 2 / s;
      this.cam.x.step(dt); this.cam.y.step(dt); this.cam.s.step(dt);
      return;
    }
    const sim = this.sim, ps = sim.players.filter((p) => p.state === 'play');
    const list = ps.length ? ps : sim.players;
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (const p of list) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y - p.h); maxY = Math.max(maxY, p.y); }
    const spanX = maxX - minX + 9, spanY = maxY - minY + 6;
    const s = Math.max(46, Math.min(74, Math.min(VW / spanX, VH / spanY)));
    this.cam.s.target = s;
    const halfW = VW / 2 / this.cam.s.value, halfH = VH / 2 / this.cam.s.value;
    let tx = (minX + maxX) / 2, ty = (minY + maxY) / 2 - 1.2;
    tx = Math.max(halfW, Math.min(sim.cols - halfW, tx));
    ty = Math.min(sim.rows - 0.3 - halfH, ty);
    this.cam.x.target = tx; this.cam.y.target = ty;
    this.cam.x.step(dt); this.cam.y.step(dt); this.cam.s.step(dt);
  }

  // ---------- 一幀 ----------
  draw(dt, ui) {
    this.time += dt;
    const c = this.cx, sim = this.sim;
    c.setTransform(this.px, 0, 0, this.px, 0, 0);
    this.updateCamera(dt);
    this.shake *= Math.pow(0.0005, dt);
    const sh = this.reduceShake ? 0 : this.shake;
    this.sx = (Math.random() - 0.5) * sh; this.sy = (Math.random() - 0.5) * sh;
    this.drawBackground(c, dt);
    this.drawSigns(c);
    this.drawFlags(c, dt);
    this.drawDoor(c, dt, false);
    const S = this.cam.s.value, [ox, oy] = this.toScreen(0, 0), k = S / TERRAIN_PX;
    c.drawImage(this.terrain, ox - this.terrainPad * k, oy - this.terrainTop * k, this.terrain.width * k, this.terrain.height * k);
    this.drawTiles(c);
    this.drawMarks(c);
    this.drawBridges(c, dt);
    this.drawLifts(c, dt);
    this.drawWind(c, dt);
    this.drawGates(c, dt);
    this.drawPlates(c, dt);
    this.drawSwitches(c, dt);
    this.drawWheels(c, dt);
    this.drawPickups(c, dt);
    if (this.shopV) this.shopV.drawStations(c, dt);
    for (const k2 of sim.crates) this.drawCrate(c, k2);
    // 被抱的人最後畫（在呼嚕前面）
    const order = sim.players[0].carried ? [1, 0] : [0, 1];
    for (const i of order) this.drawPlayer(c, i, dt, ui);
    this.drawWater(c, dt);
    this.drawTongues(c, dt);
    if (this.shopV) { this.shopV.drawHeld(c, dt); this.shopV.drawGuides(c, dt); }
    this.drawDoor(c, dt, true);
    this.drawParts(c, dt);
    this.drawTexts(c, dt);
    this.drawHud(c, dt, ui);
  }

  drawBackground(c, dt) {
    const g = c.createLinearGradient(0, 0, 0, VH);
    const tod = this.tod || 'day';
    if (this.theme === 'farm') { g.addColorStop(0, '#ffc9a3'); g.addColorStop(0.55, '#fde6c4'); g.addColorStop(1, '#ffe0ae'); }
    else if (this.theme === 'pond') { g.addColorStop(0, '#a9e2f0'); g.addColorStop(0.6, '#e6f6e6'); g.addColorStop(1, '#f3f9de'); }
    else if (this.theme === 'snow') { g.addColorStop(0, '#b9d8f0'); g.addColorStop(0.6, '#e8f2fa'); g.addColorStop(1, '#f6f3ec'); }
    else if (this.theme === 'street') { g.addColorStop(0, '#9fd3ea'); g.addColorStop(0.55, '#fbe9cf'); g.addColorStop(1, '#f8d6a8'); }
    else if (this.theme === 'valley') { g.addColorStop(0, '#8fd0ee'); g.addColorStop(0.6, '#def3ea'); g.addColorStop(1, '#f5f2d6'); }
    else if (tod === 'dusk') { g.addColorStop(0, '#f7a98a'); g.addColorStop(0.5, '#fcd3a1'); g.addColorStop(1, '#ffe2b0'); }
    else if (tod === 'night') { g.addColorStop(0, '#2b3566'); g.addColorStop(0.6, '#5a5f93'); g.addColorStop(1, '#8f7fa6'); }
    else { g.addColorStop(0, '#9fdcf2'); g.addColorStop(0.62, '#fdf0d2'); g.addColorStop(1, '#ffe4b8'); }
    c.fillStyle = g; c.fillRect(0, 0, VW, VH);
    const cx = this.cam.x.value, cy = this.cam.y.value;
    c.strokeStyle = INK; c.lineWidth = 4;
    if (tod === 'night') {
      // 星星會眨眼＋彎月
      for (const [x, y, r, ph] of this.stars || []) { c.globalAlpha = 0.45 + 0.45 * Math.sin(this.time * 2 + ph); c.fillStyle = '#fff6d8'; c.beginPath(); c.arc(((x - cx * 1.5) % VW + VW) % VW, y - cy, r, 0, 7); c.fill(); }
      c.globalAlpha = 1;
      const mx = VW * 0.8 - cx * 2, my = 110 - cy * 2;
      c.fillStyle = '#fff3b8'; c.beginPath(); c.arc(mx, my, 46, 0, 7); c.fill(); c.stroke();
      c.fillStyle = '#3a4377'; c.beginPath(); c.arc(mx + 20, my - 12, 40, 0, 7); c.fill();
    } else {
      // 太陽：黃昏時大一點、低一點、偏橘
      const dusk = tod === 'dusk';
      c.fillStyle = dusk ? '#ffc285' : '#fff3b8';
      c.beginPath(); c.arc(VW * 0.8 - cx * 2, (dusk ? 230 : 120) - cy * 2, dusk ? 70 : 54, 0, 7); c.fill(); c.stroke();
    }
    // 雲：慢慢飄（夜裡淡一點）
    if (tod === 'night') c.globalAlpha = 0.35;
    for (const cl of this.bg.clouds) {
      cl.x += cl.v * dt;
      const x = ((cl.x - cx * 8) % 3000 + 3000) % 3000 - 300, y = cl.y - cy * 3;
      this.cloud(c, x, y, cl.s);
    }
    const layer = (img, par, yBase, scale) => {
      const w = img.width * scale, off = ((-cx * 58 * par) % w + w) % w - w;
      for (let x = off; x < VW; x += w) c.drawImage(img, x, yBase - cy * 58 * par * 0.35, w, img.height * scale);
    };
    c.globalAlpha = 1;
    // 遠景、中景的圖只有幾百像素高：圖的下緣以下接著鋪同一個顏色，無底坑和高處才不會看到一條接縫
    const fl = this.bg.floor || [], under = (col, y) => { if (col && y < VH) { c.fillStyle = col; c.fillRect(0, y, VW, VH - y); } };
    layer(this.bg.dunes, 0.12, 300, 1);
    under(fl[0], 300 - cy * 58 * 0.12 * 0.35 + this.bg.dunes.height - 2);
    // 鎮上房子不重複：越往右走，鐘樓越近
    const tw = this.bg.town; c.drawImage(tw, -cx * 58 * 0.3 - 60, 250 - cy * 58 * 0.3 * 0.35, tw.width * 0.8, tw.height * 0.8);
    under(fl[1], 250 - cy * 58 * 0.3 * 0.35 + tw.height * 0.8 - 2);
    // 時段色調只蓋在遠景（地形和角色不變色，才看得清楚）
    if (this.theme === 'town' && tod !== 'day') { c.fillStyle = tod === 'night' ? 'rgba(38, 44, 102, .42)' : 'rgba(255, 128, 70, .13)'; c.fillRect(0, 0, VW, VH); }
    if (tod === 'night') {
      // 燈籠發光：在燈籠串那一層下面畫一圈暖光
      c.save(); c.globalCompositeOperation = 'lighter';
      const w = this.bg.near.width, off = ((-cx * 58 * 0.6) % w + w) % w - w, yb = 30 - cy * 58 * 0.6 * 0.35;
      for (let x0 = off; x0 < VW; x0 += w) for (let k = 0; k < 4; k++) for (let j = 1; j < 7; j++) {
        const u = j / 7, lx = x0 + k * 450 + 40 + 380 * u, ly = yb + 60 + 140 * u * (1 - u) + 24;
        const gg = c.createRadialGradient(lx, ly, 4, lx, ly, 46); gg.addColorStop(0, 'rgba(255, 190, 110, .55)'); gg.addColorStop(1, 'rgba(255, 190, 110, 0)');
        c.fillStyle = gg; c.fillRect(lx - 46, ly - 46, 92, 92);
      }
      c.restore();
    }
    layer(this.bg.near, 0.6, 30, 1);
    // 雪原：慢慢飄的雪花（左右輕輕晃，跟鏡頭有一點視差）
    if (this.theme === 'snow' && this.flakes) {
      c.fillStyle = 'rgba(255,255,255,.9)';
      for (const [x0, y0, r, v, ph] of this.flakes) {
        const y = ((y0 + this.time * v - cy * 20) % (VH + 20) + VH + 20) % (VH + 20) - 10;
        const x = ((x0 + Math.sin(this.time * 0.8 + ph) * 14 - cx * 30) % VW + VW) % VW;
        c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
      }
    }
    // 山谷：被風吹著往右飄的小葉子（一邊轉一邊上下飄）
    if (this.theme === 'valley' && this.leaves) {
      for (const [x0, y0, r, v, ph, col] of this.leaves) {
        const x = ((x0 + this.time * v - cx * 30) % (VW + 40) + VW + 40) % (VW + 40) - 20;
        const y = ((y0 + Math.sin(this.time * 1.3 + ph) * 22 - cy * 20) % VH + VH) % VH;
        c.save(); c.translate(x, y); c.rotate(this.time * 2 + ph); c.fillStyle = col; c.strokeStyle = INK_BG; c.lineWidth = 1.5;
        c.beginPath(); c.ellipse(0, 0, r * 1.7, r * 0.8, 0, 0, 7); c.fill(); c.stroke(); c.restore();
      }
    }
  }
  cloud(c, x, y, s) {
    c.save(); c.translate(x, y); c.scale(s, s);
    c.fillStyle = '#ffffff'; c.strokeStyle = INK; c.lineWidth = 4 / s;
    c.beginPath(); c.arc(0, 0, 34, Math.PI * 0.5, Math.PI * 1.5); c.arc(40, -22, 40, Math.PI, Math.PI * 1.9); c.arc(90, -6, 32, Math.PI * 1.3, Math.PI * 0.5); c.closePath(); c.fill(); c.stroke();
    c.restore();
  }

  // ---------- 物件 ----------
  rectS(x, y, w, h) { const [a, b] = this.toScreen(x, y), S = this.cam.s.value; return [a, b, w * S, h * S, S]; }

  emblem(c, ch, x, y, r) {
    c.fillStyle = CH_COLOR[ch] || YELLOW; c.strokeStyle = INK; c.lineWidth = Math.max(2, r * 0.3);
    c.beginPath();
    const sh = CH_SHAPE[ch] || 'circle';
    if (sh === 'circle') c.arc(x, y, r, 0, 7);
    else if (sh === 'tri') { c.moveTo(x, y - r * 1.1); c.lineTo(x + r, y + r * 0.8); c.lineTo(x - r, y + r * 0.8); c.closePath(); }
    else if (sh === 'square') c.roundRect(x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8, r * 0.3);
    else { c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); c.closePath(); }
    c.fill(); c.stroke();
  }

  drawPlates(c, dt) {
    this.sim.plates.forEach((pl, i) => {
      const k = this.plateK[i]; k.target = pl.down ? 1 : 0; k.step(dt);
      const [x, y, w, , S] = this.rectS(pl.x, pl.y + 1, pl.w, 0), d = Math.max(0, Math.min(1, k.value));
      c.lineWidth = S * 0.07; c.strokeStyle = INK; c.lineJoin = 'round';
      // 底座
      c.fillStyle = '#c9b49a'; c.beginPath(); c.roundRect(x + S * 0.02, y - S * 0.12, w - S * 0.04, S * 0.14, S * 0.05); c.fill(); c.stroke();
      const top = y - S * (pl.heavy ? 0.3 : 0.26) + d * S * 0.16;
      c.fillStyle = pl.heavy ? '#8b95a8' : PINK;
      c.beginPath(); c.roundRect(x + S * (pl.heavy ? 0.04 : 0.14), top, w - S * (pl.heavy ? 0.08 : 0.28), y - S * 0.12 - top + 2, S * 0.1); c.fill(); c.stroke();
      if (pl.heavy) { // 熊掌印：只有呼嚕踩得動
        c.fillStyle = INK; const mx = x + w / 2, my = top + S * 0.1;
        c.beginPath(); c.ellipse(mx, my + S * 0.02, S * 0.1, S * 0.05, 0, 0, 7); c.fill();
        for (let j = -1; j <= 1; j++) { c.beginPath(); c.arc(mx + j * S * 0.1, my - S * 0.05, S * 0.03, 0, 7); c.fill(); }
      }
      this.emblem(c, pl.ch, x + w / 2 + (pl.heavy ? S * 0.32 : 0), top - S * (pl.heavy ? 0 : 0.12), S * 0.1);
    });
  }

  drawGates(c, dt) {
    this.sim.gates.forEach((g, i) => {
      const k = this.gateOpen[i]; k.target = g.open ? 1 : 0; k.step(dt);
      const [x, y, w, h, S] = this.rectS(g.x, g.y, 1, g.h);
      c.save(); c.beginPath(); c.rect(x - S * 0.2, y, w + S * 0.4, h); c.clip();
      const off = -Math.max(0, Math.min(1.05, k.value)) * h;
      c.translate(0, off);
      c.lineWidth = S * 0.07; c.strokeStyle = INK;
      for (let j = 0; j < 3; j++) { c.fillStyle = j % 2 ? WOOD_D : WOOD; c.beginPath(); c.roundRect(x + S * (0.08 + j * 0.28), y + S * 0.04, S * 0.26, h - S * 0.08, [S * 0.06, S * 0.06, S * 0.13, S * 0.13]); c.fill(); c.stroke(); }
      c.fillStyle = '#9aa3b2';
      for (const yy of [0.25, 0.75]) { c.beginPath(); c.roundRect(x + S * 0.02, y + h * yy - S * 0.08, w - S * 0.04, S * 0.16, S * 0.05); c.fill(); c.stroke(); }
      this.emblem(c, g.ch, x + w / 2, y + h * 0.5, S * 0.12);
      c.restore();
    });
  }

  drawBridges(c, dt) {
    this.sim.bridges.forEach((br, i) => {
      this.bridgeK[i] = br.on ? Math.min(1, this.bridgeK[i] + dt * 2.2) : Math.max(0, this.bridgeK[i] - dt * 3);
      const [x, y, , , S] = this.rectS(br.x, br.y, br.w, 1);
      if (this.bridgeK[i] <= 0) {
        // 虛線預告：機關打開後這裡會有橋
        c.save(); c.setLineDash([S * 0.16, S * 0.14]); c.strokeStyle = 'rgba(58,42,30,.35)'; c.lineWidth = S * 0.05;
        c.beginPath(); c.roundRect(x + S * 0.05, y, br.w * S - S * 0.1, S * 0.32, S * 0.1); c.stroke(); c.restore();
        this.emblem(c, br.ch, x + br.w * S / 2, y + S * 0.16, S * 0.09);
        return;
      }
      for (let j = 0; j < br.w; j++) {
        const kk = Math.max(0, Math.min(1, this.bridgeK[i] * (br.w + 2) / 3 - j * 0.5 * 3 / (br.w + 2) * 2)), e = Ease.outBack(kk);
        if (kk <= 0) continue;
        const px = x + j * S, py = y - (1 - e) * S * 1.5;
        c.globalAlpha = Math.min(1, kk * 3);
        c.fillStyle = j % 2 ? WOOD : '#e3ad74'; c.strokeStyle = INK; c.lineWidth = S * 0.07;
        c.beginPath(); c.roundRect(px + S * 0.02, py, S * 0.96, S * 0.32, S * 0.08); c.fill(); c.stroke();
        c.fillStyle = INK; c.beginPath(); c.arc(px + S * 0.2, py + S * 0.16, S * 0.035, 0, 7); c.arc(px + S * 0.8, py + S * 0.16, S * 0.035, 0, 7); c.fill();
        c.globalAlpha = 1;
      }
    });
  }

  // 升降台：先畫軌道（整段行程），再畫台子；台子用鐵框＋木板面，中間是頻道徽章
  drawLifts(c, dt) {
    this.sim.lifts.forEach((L, i) => {
      const k = this.liftK[i]; k.step(dt);
      const hi = Math.min(L.y, L.y - L.rise), lo = Math.max(L.y, L.y - L.rise) + 1;
      const [rx, ry, rw, rh, S] = this.rectS(L.x, hi, L.w, lo - hi);
      // 軌道加深加粗＋上下箭頭：還沒踩踏板就看得出「會動」（12/7 Gemini 審稿）
      c.save(); c.strokeStyle = 'rgba(58,42,30,.45)'; c.lineWidth = S * 0.1; c.setLineDash([S * 0.18, S * 0.12]); c.lineCap = 'round';
      for (const fx of [0.22, L.w - 0.22]) { c.beginPath(); c.moveTo(rx + fx * S, ry); c.lineTo(rx + fx * S, ry + rh); c.stroke(); }
      c.setLineDash([]); c.lineWidth = S * 0.08; c.strokeStyle = 'rgba(58,42,30,.4)'; c.lineJoin = 'round';
      const ax = rx + rw / 2, aTop = ry + S * 0.35, aBot = ry + rh - S * 0.35;
      if (aBot - aTop > S * 1.4) {
        c.beginPath(); c.moveTo(ax - S * 0.22, aTop + S * 0.22); c.lineTo(ax, aTop); c.lineTo(ax + S * 0.22, aTop + S * 0.22);
        c.moveTo(ax - S * 0.22, aBot - S * 0.22); c.lineTo(ax, aBot); c.lineTo(ax + S * 0.22, aBot - S * 0.22); c.stroke();
      }
      c.restore();
      const [x, y, w, h] = this.rectS(L.x, L.top, L.w, 1);
      const sq = k.value;
      c.save(); c.translate(x + w / 2, y); c.scale(1 / Math.sqrt(Math.max(0.5, sq)), sq); c.translate(-w / 2, 0);
      c.lineWidth = S * 0.07; c.strokeStyle = INK;
      c.fillStyle = '#9fb3c2'; c.beginPath(); c.roundRect(S * 0.04, S * 0.08, w - S * 0.08, h - S * 0.12, S * 0.14); c.fill(); c.stroke();
      c.fillStyle = WOOD; c.beginPath(); c.roundRect(0, 0, w, S * 0.3, S * 0.1); c.fill(); c.stroke();
      c.fillStyle = INK; for (const fx of [0.3, L.w - 0.3]) { c.beginPath(); c.arc(fx * S, S * 0.6, S * 0.05, 0, 7); c.fill(); }
      this.emblem(c, L.ch, w / 2, S * 0.6, S * 0.13);
      c.restore();
    });
  }

  drawSwitches(c, dt) {
    this.sim.switches.forEach((s, i) => {
      const k = this.switchK[i]; k.target = s.on ? 180 : 0; k.step(dt);
      const [x, y, , , S] = this.rectS(s.x + 0.5, s.y + 1, 0, 0);
      c.lineWidth = S * 0.07; c.strokeStyle = INK;
      c.fillStyle = WOOD_D; c.beginPath(); c.roundRect(x - S * 0.06, y - S * 0.5, S * 0.12, S * 0.5, S * 0.04); c.fill(); c.stroke();
      // 沙漏開關：碰到就翻過來、發光
      // 要踏板撐著的開關：踏板沒人踩時開關變灰，頭上顯示要哪個踏板（#28 顧問）
      const locked = !s.on && s.need && !(this.sim.channels || {})[s.need];
      c.save(); c.translate(x, y - S * 0.72); c.rotate(k.value * Math.PI / 180);
      if (locked) c.globalAlpha = 0.45;
      if (s.on) { c.fillStyle = 'rgba(255,214,107,.35)'; c.beginPath(); c.arc(0, 0, S * (0.5 + 0.05 * Math.sin(this.time * 5)), 0, 7); c.fill(); }
      c.fillStyle = PAPER; c.beginPath(); c.moveTo(-S * 0.22, -S * 0.3); c.lineTo(S * 0.22, -S * 0.3); c.lineTo(0, 0); c.lineTo(S * 0.22, S * 0.3); c.lineTo(-S * 0.22, S * 0.3); c.lineTo(0, 0); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = CH_COLOR[s.ch] || YELLOW; c.beginPath(); c.moveTo(-S * 0.13, S * 0.24); c.lineTo(S * 0.13, S * 0.24); c.lineTo(0, S * 0.08); c.closePath(); c.fill();
      c.restore();
      if (!s.on) {
        const b = Math.sin(this.time * 4) * 0.5 + 0.5;
        if (s.need) { this.emblem(c, s.need, x, y - S * (1.2 + b * 0.1), S * 0.11); if (locked) this.pawPrint(c, x, y - S * 1.62, S * 0.5); }
        else this.emblem(c, s.ch, x, y - S * (1.2 + b * 0.1), S * 0.09);
      }
    });
  }

  // 紙燈籠：竹骨、上下木蓋、流蘇；lit 0～1 決定點亮程度（暖光從裡面透出來）
  paperLantern(c, cx, cy, rw, rh, lit, sway, mark) {
    c.save(); c.translate(cx, cy - rh * 1.25); c.rotate(sway); c.translate(0, rh * 1.25);
    const lw = Math.max(1.5, rw * 0.16);
    if (lit > 0.02) {
      const g = c.createRadialGradient(0, 0, rw * 0.3, 0, 0, rw * 3.2);
      g.addColorStop(0, `rgba(255,214,107,${0.55 * lit})`); g.addColorStop(1, 'rgba(255,214,107,0)');
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, rw * 3.2, 0, 7); c.fill();
    }
    c.lineJoin = 'round'; c.lineCap = 'round';
    // 吊繩
    c.strokeStyle = INK; c.lineWidth = lw * 0.6; c.beginPath(); c.moveTo(0, -rh * 1.25); c.lineTo(0, -rh * 0.95); c.stroke();
    // 流蘇（比本體多晃一點）
    c.save(); c.translate(0, rh * 1.05); c.rotate(-sway * 1.6);
    c.lineWidth = lw * 0.6; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, rh * 0.22); c.stroke();
    c.fillStyle = lit > 0.5 ? '#e8604c' : '#c9b8a8'; c.lineWidth = lw * 0.7;
    c.beginPath(); c.moveTo(-rw * 0.16, rh * 0.22); c.lineTo(rw * 0.16, rh * 0.22); c.lineTo(rw * 0.22, rh * 0.62); c.quadraticCurveTo(0, rh * 0.7, -rw * 0.22, rh * 0.62); c.closePath(); c.fill(); c.stroke();
    c.restore();
    // 燈身：亮的時候中心透黃光
    const warm = lit > 0.02;
    if (warm) {
      const g = c.createRadialGradient(-rw * 0.15, -rh * 0.1, rw * 0.1, 0, 0, rw * 1.1);
      g.addColorStop(0, `rgb(255,${Math.round(200 + 40 * lit)},${Math.round(120 + 30 * lit)})`); g.addColorStop(0.55 + 0.25 * (1 - lit), '#ff8a5c'); g.addColorStop(1, '#e8604c');
      c.fillStyle = g;
    } else c.fillStyle = '#e6d9cb';
    c.lineWidth = lw; c.beginPath(); c.ellipse(0, 0, rw, rh, 0, 0, 7); c.fill(); c.stroke();
    // 竹骨：橫向弧線
    c.save(); c.beginPath(); c.ellipse(0, 0, rw, rh, 0, 0, 7); c.clip();
    c.strokeStyle = warm ? 'rgba(160,50,30,.45)' : 'rgba(58,42,30,.22)'; c.lineWidth = lw * 0.5;
    for (let j = -2; j <= 2; j++) { const yy = j * rh * 0.36; c.beginPath(); c.moveTo(-rw, yy); c.quadraticCurveTo(0, yy + rh * 0.16, rw, yy); c.stroke(); }
    for (const f of [-0.5, 0.5]) { c.beginPath(); c.ellipse(0, 0, rw * Math.abs(f), rh, 0, f < 0 ? Math.PI / 2 : -Math.PI / 2, f < 0 ? Math.PI * 1.5 : Math.PI / 2); c.stroke(); }
    c.restore();
    if (mark) { c.fillStyle = warm ? 'rgba(120,30,20,.75)' : 'rgba(58,42,30,.35)'; c.font = `900 ${rh * 0.8}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(mark, 0, rh * 0.04); }
    // 亮點
    c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = lw * 0.7; c.beginPath(); c.arc(0, 0, rw * 0.72, Math.PI * 1.08, Math.PI * 1.32); c.stroke();
    // 上下木蓋
    c.strokeStyle = INK; c.lineWidth = lw * 0.8; c.fillStyle = '#4a3426';
    c.beginPath(); c.roundRect(-rw * 0.55, -rh * 1.08, rw * 1.1, rh * 0.22, rh * 0.06); c.fill(); c.stroke();
    c.beginPath(); c.roundRect(-rw * 0.45, rh * 0.88, rw * 0.9, rh * 0.2, rh * 0.06); c.fill(); c.stroke();
    c.restore();
  }

  drawFlags(c, dt) {
    this.sim.flags.forEach((f, i) => {
      const k = this.flagK[i]; k.step(dt);
      const [x, y, , , S] = this.rectS(f.x + 0.5, f.y + 1, 0, 0), lit = this.sim.cpIndex >= i;
      c.lineWidth = S * 0.07; c.strokeStyle = INK; c.lineJoin = 'round';
      // 木柱＋石座＋橫臂
      c.fillStyle = WOOD_D; c.beginPath(); c.roundRect(x - S * 0.07, y - S * 1.95, S * 0.14, S * 1.95, S * 0.05); c.fill(); c.stroke();
      c.fillStyle = '#cfc2b2'; c.beginPath(); c.roundRect(x - S * 0.2, y - S * 0.16, S * 0.4, S * 0.16, S * 0.05); c.fill(); c.stroke();
      c.fillStyle = WOOD_D; c.beginPath(); c.roundRect(x - S * 0.07, y - S * 1.98, S * 0.5, S * 0.11, S * 0.05); c.fill(); c.stroke();
      // 點亮時彈一下：用彈簧的值放大
      const pop = 1 + Math.max(0, k.velocity) * 0.012, sw = Math.sin(this.time * 2 + i) * 0.07 + k.velocity * 0.012;
      this.paperLantern(c, x + S * 0.36, y - S * 1.42, S * 0.22 * pop, S * 0.27 * pop, lit ? Math.min(1, 0.6 + k.value * 0.4) : 0, sw);
    });
  }

  drawDoor(c, dt, front) {
    const d = this.sim.door; if (!d) return;
    const [x, y, w, h, S] = this.rectS(d.x, d.y, 2, 3);
    if (!front) {
      const inA = this.sim.inDoor(this.sim.players[0]), inB = this.sim.inDoor(this.sim.players[1]);
      this.doorK[0].target = inA ? 1 : 0; this.doorK[1].target = inB ? 1 : 0; this.doorK.forEach((k) => k.step(dt));
      // 門裡的暖光
      const glow = (this.doorK[0].value + this.doorK[1].value) / 2, ready = this.sim.doorReady();
      c.fillStyle = ready ? `rgba(255,225,150,${0.35 + glow * 0.5})` : 'rgba(90,70,60,.35)'; c.beginPath(); c.roundRect(x + S * 0.2, y + S * 0.4, w - S * 0.4, h - S * 0.4, [S * 0.7, S * 0.7, 0, 0]); c.fill();
      return;
    }
    c.lineWidth = S * 0.08; c.strokeStyle = INK; c.lineJoin = 'round';
    // 門柱與橫樑（紅色鳥居感但是圓潤的木頭）
    c.fillStyle = '#e8604c';
    c.beginPath(); c.roundRect(x, y + S * 0.3, S * 0.28, h - S * 0.3, S * 0.08); c.fill(); c.stroke();
    c.beginPath(); c.roundRect(x + w - S * 0.28, y + S * 0.3, S * 0.28, h - S * 0.3, S * 0.08); c.fill(); c.stroke();
    c.beginPath(); c.roundRect(x - S * 0.3, y, w + S * 0.6, S * 0.34, S * 0.14); c.fill(); c.stroke();
    // 門還沒亮：橫樑上掛著每個開關的記號，開了的會亮起來（告訴玩家還有機關沒開）
    const ready = this.sim.doorReady();
    if (!ready) {
      const sw = this.sim.switches, n = sw.length;
      sw.forEach((q, k) => {
        const ex = x + w / 2 + (k - (n - 1) / 2) * S * 0.7, ey = y - S * 0.42 + Math.sin(this.time * 3 + k) * S * 0.04;
        c.save(); c.globalAlpha = q.on ? 1 : 0.45; this.emblem(c, q.ch, ex, ey, S * 0.26); c.restore();
      });
    }
    // 兩盞小燈籠掛在橫樑下：左＝沙沙、右＝2P（呼嚕／米米／呱滴／棉棉／嘎嘎），誰進門誰的亮（進門時晃一下）
    const p2 = { hulu: '呼', mimi: '米', guadi: '呱', mianmian: '棉', gaga: '嘎', shaishai: '曬' }[this.sim.players[1].d.id] || '呼';
    for (let i = 0; i < 2; i++) {
      const K = this.doorK[i], k = K.value, lx = x + (i ? w + S * 0.12 : -S * 0.12);
      const sw = Math.sin(this.time * 2.2 + i * 1.7) * 0.05 + K.velocity * 0.02 * (i ? -1 : 1);
      this.paperLantern(c, lx, y + S * 0.82, S * 0.17, S * 0.21, k > 0.05 ? k : 0, sw, i ? p2 : '沙');
    }
    // 中間大燈籠：兩人都進來就亮，外圈是倒數
    const both = this.doorK[0].value * this.doorK[1].value, cx2 = x + w / 2, cy2 = y + S * 0.95;
    this.paperLantern(c, cx2, cy2, S * 0.3, S * 0.36, ready ? Math.max(0.25, both) : both * 0.6, Math.sin(this.time * 1.6) * 0.04, '金');
    if (this.sim.doorTimer > 0) {
      c.strokeStyle = YELLOW; c.lineWidth = S * 0.1; c.lineCap = 'round'; c.beginPath(); c.arc(cx2, cy2, S * 0.56, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * this.sim.doorTimer / this.sim.T.doorTicks); c.stroke();
    }
  }

  drawPickups(c, dt) {
    const sim = this.sim, t = this.time;
    for (const g of sim.golds) {
      if (g.got) continue;
      const [x, y, , , S] = this.rectS(g.x + 0.5, g.y + 0.5 + Math.sin(t * 3 + g.x) * 0.06, 0, 0);
      c.lineWidth = S * 0.05; c.strokeStyle = INK; c.fillStyle = YELLOW;
      const sq = 1 + Math.sin(t * 5 + g.x * 1.3) * 0.08;
      for (const [dx, dy, r] of [[-0.11, 0.06, 0.12], [0.11, 0.07, 0.11], [0, -0.09, 0.13]]) { c.beginPath(); c.ellipse(x + dx * S, y + dy * S, r * S * sq, r * S / sq, 0, 0, 7); c.fill(); c.stroke(); }
      c.fillStyle = '#fff'; c.beginPath(); c.arc(x - 0.04 * S, y - 0.13 * S, 0.035 * S, 0, 7); c.fill();
    }
    sim.bottles.forEach((b, i) => {
      if (b.got) return;
      const bob = Math.sin(t * 2.4 + i) * 0.08;
      const [x, y, , , S] = this.rectS(b.x + 0.5, b.y + 0.55 + bob, 0, 0);
      // 光暈
      c.fillStyle = 'rgba(255,248,214,.7)'; c.beginPath(); c.arc(x, y, S * (0.62 + 0.05 * Math.sin(t * 4)), 0, 7); c.fill();
      c.fillStyle = 'rgba(255,200,60,.35)'; c.beginPath(); c.arc(x, y, S * (0.46 + 0.04 * Math.sin(t * 4 + 1)), 0, 7); c.fill();
      c.save(); c.translate(x, y); c.rotate(Math.sin(t * 1.8 + i) * 0.12);
      c.lineWidth = S * 0.065; c.strokeStyle = INK;
      c.fillStyle = 'rgba(220,240,255,.95)'; c.beginPath(); c.roundRect(-S * 0.24, -S * 0.2, S * 0.48, S * 0.52, S * 0.16); c.fill(); c.stroke();
      c.fillStyle = YELLOW; c.beginPath(); c.roundRect(-S * 0.2, S * 0.04, S * 0.4, S * 0.24, [S * 0.02, S * 0.02, S * 0.12, S * 0.12]); c.fill();
      c.beginPath(); c.roundRect(-S * 0.24, -S * 0.2, S * 0.48, S * 0.52, S * 0.16); c.stroke();
      c.fillStyle = WOOD; c.beginPath(); c.roundRect(-S * 0.11, -S * 0.36, S * 0.22, S * 0.18, S * 0.05); c.fill(); c.stroke();
      c.fillStyle = '#fff'; c.beginPath(); c.roundRect(-S * 0.15, -S * 0.12, S * 0.07, S * 0.2, S * 0.03); c.fill();
      c.restore();
      if (Math.sin(t * 3 + i * 2) > 0.95) this.parts.push({ k: 'spark', x: b.x + 0.5 + (Math.random() - 0.5) * 0.6, y: b.y + 0.4 + (Math.random() - 0.5) * 0.6, vx: 0, vy: -0.6, r: 0.08, t: 0, dur: 0.5, col: '#ffffff' });
    });
  }

  drawCrate(c, k) {
    const [x, y, w, h, S] = this.rectS(k.x - 0.5, k.y - 1, 1, 1);
    c.lineWidth = S * 0.07; c.strokeStyle = INK; c.fillStyle = WOOD;
    c.beginPath(); c.roundRect(x + S * 0.03, y + S * 0.03, w - S * 0.06, h - S * 0.06, S * 0.12); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(x + S * 0.2, y + S * 0.2); c.lineTo(x + w - S * 0.2, y + h - S * 0.2); c.moveTo(x + w - S * 0.2, y + S * 0.2); c.lineTo(x + S * 0.2, y + h - S * 0.2); c.stroke();
  }

  // 熊掌印（呼嚕站的位置／只有呼嚕踩得動）
  pawPrint(c, x, y, size, color = INK) {
    c.fillStyle = color;
    c.beginPath(); c.ellipse(x, y + size * 0.08, size * 0.22, size * 0.15, 0, 0, 7); c.fill();
    for (let j = -1; j <= 1; j++) { c.beginPath(); c.arc(x + j * size * 0.2, y - size * 0.14 - (j === 0 ? size * 0.04 : 0), size * 0.075, 0, 7); c.fill(); }
  }
  // 地上的引導記號（#28 顧問）：paw＝呼嚕站這裡、throw＝站這裡往上丟、secret＝左邊有秘密房間
  drawMarks(c) {
    const pulse = Math.sin(this.time * 3) * 0.5 + 0.5;
    for (const m of this.level.marks || []) {
      const [x, y, , , S] = this.rectS(m.x + 0.5, m.y + 1, 0, 0);
      c.save();
      if (m.kind === 'paw' || m.kind === 'throw') {
        c.globalAlpha = 0.55 + pulse * 0.25;
        c.fillStyle = 'rgba(255,214,107,.55)'; c.beginPath(); c.ellipse(x, y - S * 0.04, S * 0.62, S * 0.14, 0, 0, 7); c.fill();
        c.save(); c.translate(x, y - S * 0.06); c.scale(1, 0.45); this.pawPrint(c, 0, 0, S * 0.9, WOOD_D); c.restore();
        if (m.kind === 'throw') { // 往上的虛線箭頭
          c.strokeStyle = WOOD_D; c.lineWidth = S * 0.09; c.lineCap = 'round'; c.setLineDash([S * 0.18, S * 0.16]);
          const top = y - S * (2.6 + pulse * 0.2);
          c.beginPath(); c.moveTo(x, y - S * 0.5); c.lineTo(x, top); c.stroke(); c.setLineDash([]);
          c.beginPath(); c.moveTo(x - S * 0.28, top + S * 0.3); c.lineTo(x, top); c.lineTo(x + S * 0.28, top + S * 0.3); c.stroke();
        }
      } else if (m.kind === 'secret') { // 往左的小箭頭＋金沙瓶剪影
        c.globalAlpha = 0.7 + pulse * 0.3;
        const ax = x - pulse * S * 0.15, ay = y - S * 0.55;
        c.fillStyle = YELLOW; c.strokeStyle = INK; c.lineWidth = S * 0.06; c.lineJoin = 'round';
        c.beginPath(); c.moveTo(ax - S * 0.45, ay); c.lineTo(ax - S * 0.05, ay - S * 0.3); c.lineTo(ax - S * 0.05, ay - S * 0.12); c.lineTo(ax + S * 0.4, ay - S * 0.12);
        c.lineTo(ax + S * 0.4, ay + S * 0.12); c.lineTo(ax - S * 0.05, ay + S * 0.12); c.lineTo(ax - S * 0.05, ay + S * 0.3); c.closePath(); c.fill(); c.stroke();
        c.fillStyle = PAPER; c.beginPath(); c.roundRect(ax - S * 0.1, ay - S * 0.95, S * 0.3, S * 0.4, S * 0.08); c.fill(); c.stroke();
        c.fillStyle = YELLOW; c.fillRect(ax - S * 0.05, ay - S * 0.75, S * 0.2, S * 0.15);
      }
      c.restore();
    }
  }

  // 教學木牌：鍵位圖示直接畫在場景裡
  drawSigns(c) {
    // 小舖關有工作站名牌和箭頭指示，看板就不放了（畫面太擠、字太小）
    this.signRects.length = 0;
    if (this.sim.shop) return;
    if (!this.signLay) this.signLay = this.layoutSigns(c);
    for (const b of this.signLay) {
      const [x, y, , , S] = this.rectS(b.px, b.py, 0, 0), [bx, top] = this.toScreen(b.x, b.y), bw = b.w * S, bh = b.h * S;
      c.lineWidth = S * 0.07; c.strokeStyle = INK;
      c.fillStyle = WOOD_D; c.beginPath(); c.roundRect(x - S * 0.07, top + bh - 4, S * 0.14, y - top - bh + 4, S * 0.04); c.fill(); c.stroke();
      c.fillStyle = '#f4d7a8'; c.beginPath(); c.roundRect(bx, top, bw, bh, S * 0.16); c.fill(); c.stroke();
      b.lines.forEach((ln, j) => this.signLine(c, ln, bx + bw / 2, top + S * (0.5 + j * 0.6), S));
      this.signRects.push([bx, top, bw, bh]);
    }
  }
  // 看板排版（單位：格）。換關後算一次，之後照表畫。
  // 預設板子在柱子正上方；會被地形擋到、蓋到存檔燈籠或門、跟別塊看板疊在一起時，板子左右挪或把柱子加高，挑最不擋的位置
  layoutSigns(c) {
    const sim = this.sim, REF = 100, out = [];
    // 每一格擋住看板的程度：實心格與水（看板畫在地形後面，會整塊被蓋掉）最重，上升氣流（半透明蓋在字上）次之
    const blockW = (cc, rr) => { const t = sim.tileAt(cc, rr); return t === '#' || t === 'x' || t === 's' || t === 'w' || t === 'i' || t === '~' ? 8 : t === 'u' ? 5 : 0; };
    const obst = [...sim.flags.map((f) => [f.x + 0.3, f.y - 1.1, 1, 2.1]), ...(sim.door ? [[sim.door.x - 0.3, sim.door.y, 2.6, 3]] : [])];
    c.save(); c.font = `800 ${REF * 0.36}px ${FONT}`;
    for (const s of [...(this.level.signs || [])].sort((a, b) => a.x - b.x)) {
      const lines = SIGN_TEXT[s.text] || [[s.text]];
      // 看板字放大 1.2 倍（12/7 Gemini 審稿），寬度跟著最長那行
      const w = Math.max(3.9, ...lines.map((ln) => ln.reduce((a, p) => a + c.measureText(p.startsWith('[') ? p.slice(1, -1) + '  ' : p).width / REF + 0.1, 0) + 0.5)), h = 0.4 + lines.length * 0.6;
      const px = s.x + 0.5, py = s.y + 1, slide = Math.max(0, w / 2 - 0.45);
      let best = null;
      for (let lift = 0; lift <= 2.41; lift += 0.6) for (let dx = 0; dx <= slide + 0.01; dx += 0.25) for (const sg of dx ? [1, -1] : [1]) {
        const x0 = px + sg * dx - w / 2, y0 = py - 1.05 - lift - h;
        let cost = dx * 0.6 + lift * 1.2;
        for (let rr = Math.floor(y0); rr <= Math.floor(y0 + h); rr++) for (let cc = Math.floor(x0); cc <= Math.floor(x0 + w); cc++) { const bk = blockW(cc, rr); if (bk) cost += bk * overlapArea(x0, y0, w, h, cc, rr, 1, 1); }
        for (const [ox, oy, ow, oh] of obst) cost += 14 * overlapArea(x0, y0, w, h, ox, oy, ow, oh);
        for (const b of out) cost += 20 * overlapArea(x0 - 0.15, y0 - 0.15, w + 0.3, h + 0.3, b.x, b.y, b.w, b.h);
        if (y0 < 0.2) cost += (0.2 - y0) * 3;
        if (!best || cost < best.cost - 1e-6) best = { cost, x: x0, y: y0 };
      }
      out.push({ x: best.x, y: best.y, w, h, px, py, lines });
    }
    c.restore();
    return out;
  }
  signLine(c, parts, cx, cy, S) {
    c.font = `800 ${S * 0.36}px ${FONT}`; c.textBaseline = 'middle';
    const items = parts.map((p) => (p.startsWith('[') ? { key: p.slice(1, -1), w: Math.max(S * 0.5, c.measureText(p.slice(1, -1)).width + S * 0.24) } : { txt: p, w: c.measureText(p).width }));
    const gap = S * 0.08, total = items.reduce((a, it) => a + it.w + gap, -gap);
    let x = cx - total / 2;
    for (const it of items) {
      if (it.key) {
        c.fillStyle = PAPER; c.strokeStyle = INK; c.lineWidth = S * 0.045;
        c.beginPath(); c.roundRect(x, cy - S * 0.24, it.w, S * 0.48, S * 0.09); c.fill(); c.stroke();
        c.fillStyle = INK; c.textAlign = 'center'; c.fillText(it.key, x + it.w / 2, cy + S * 0.01);
      } else { c.fillStyle = INK; c.textAlign = 'left'; c.fillText(it.txt, x, cy + S * 0.01); }
      x += it.w + gap;
    }
    c.textAlign = 'left';
  }

  // ---------- 水（第三世界）：畫在角色前面，浮在水裡的呱滴只露出上半身 ----------
  // 上升氣流（'u'）：這個世界的主角機關，要一眼看得到、看得出「往上吹」。
  // 風柱本體＋一道接一道往上跑的箭頭波紋（︿）＋繞著風柱螺旋往上的葉子＋底下一圈圈被吹開的風口
  drawWind(c, dt) {
    const sim = this.sim;
    if (!this.windSpans) {
      this.windSpans = [];
      for (let r = 0; r < sim.rows; r++) for (let c0 = 0; c0 < sim.cols; c0++) {
        if (sim.tileAt(c0, r) !== 'u' || sim.tileAt(c0 - 1, r) === 'u' || sim.tileAt(c0, r - 1) === 'u') continue;
        let c1 = c0; while (sim.tileAt(c1 + 1, r) === 'u') c1++;
        let r1 = r; while (sim.tileAt(c0, r1 + 1) === 'u') r1++;
        this.windSpans.push({ r, r1, c0, c1: c1 + 1 });
      }
    }
    if (!this.windSpans.length) return;
    const S = this.cam.s.value, t = this.time;
    for (const w of this.windSpans) {
      const [x0, y0] = this.toScreen(w.c0, w.r), [x1, y1] = this.toScreen(w.c1, w.r1 + 1);
      if (x1 < -S || x0 > VW + S) continue;
      const W = x1 - x0, hh = w.r1 + 1 - w.r, mx = (x0 + x1) / 2;
      // 進出場的淡入淡出：底下半格淡入、最上面一格半淡出（u＝離風柱底幾格）
      const fade = (u) => Math.max(0, Math.min(1, u / 0.5, (hh - u) / 1.5));
      c.save();
      const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, 'rgba(206, 246, 232, 0)'); g.addColorStop(Math.min(0.4, 1.5 / hh), 'rgba(196, 244, 228, .34)'); g.addColorStop(1, 'rgba(170, 236, 214, .5)');
      c.fillStyle = g; c.beginPath(); c.roundRect(x0 + S * 0.06, y0, W - S * 0.12, y1 - y0, [S * 0.5, S * 0.5, 0, 0]); c.fill();
      c.lineCap = 'round'; c.lineJoin = 'round';
      // 兩側的風線：長長的白線一段一段往上竄，左右微微擺
      for (let k = 0; k < Math.ceil(hh / 2.6) * 2; k++) {
        const side = k & 1 ? 1 : -1, u = (t * 4.2 + k * 1.37) % (hh + 1.6) - 0.8, a = fade(u + 0.5) * 0.75;
        if (a <= 0.02) continue;
        const xx = mx + side * W * (0.36 + 0.05 * Math.sin(t * 2.2 + k)), yy = y1 - u * S;
        c.strokeStyle = `rgba(255,255,255,${a.toFixed(2)})`; c.lineWidth = S * 0.06;
        c.beginPath(); c.moveTo(xx, yy); c.quadraticCurveTo(xx + side * S * 0.1, yy - S * 0.55, xx, yy - S * 1.1); c.stroke();
      }
      // 箭頭波紋：每 1.25 格一道，一秒往上 3 格；先畫一道深一點的邊，白色才不會融進天空和雲
      const gap = 1.25, n = Math.ceil(hh / gap) + 1, hw = Math.min(W * 0.3, S * 0.62);
      for (let k = 0; k < n; k++) {
        const u = (t * 3 + k * gap) % (n * gap) - 0.3, a = fade(u);
        if (a <= 0.02) continue;
        const yy = y1 - u * S, grow = 0.75 + 0.25 * Ease.outCubic(u / 1.5);
        c.beginPath(); c.moveTo(mx - hw * grow, yy + S * 0.26); c.quadraticCurveTo(mx - hw * 0.3, yy + S * 0.02, mx, yy - S * 0.04); c.quadraticCurveTo(mx + hw * 0.3, yy + S * 0.02, mx + hw * grow, yy + S * 0.26);
        c.strokeStyle = `rgba(74, 150, 132, ${(a * 0.55).toFixed(2)})`; c.lineWidth = S * 0.2; c.stroke();
        c.strokeStyle = `rgba(255,255,255,${a.toFixed(2)})`; c.lineWidth = S * 0.12; c.stroke();
      }
      // 葉子：繞著風柱螺旋往上，轉到後面時小一點、淡一點
      const leaves = Math.max(4, Math.round(hh * 0.9));
      for (let k = 0; k < leaves; k++) {
        const u = ((t * 0.34 + k / leaves + (k * 0.618) % 0.13) % 1) * (hh + 0.6) - 0.2, a = fade(u);
        if (a <= 0.02) continue;
        const ang = t * 3.4 + k * 2.4, depth = Math.cos(ang), xx = mx + Math.sin(ang) * W * 0.34, yy = y1 - u * S, sc = S * (0.11 + 0.03 * depth);
        c.save(); c.globalAlpha = a * (0.72 + 0.28 * (depth + 1) / 2); c.translate(xx, yy); c.rotate(ang * 1.7 + k);
        c.fillStyle = k % 3 ? '#8fd070' : '#f2c46b'; c.strokeStyle = INK; c.lineWidth = Math.max(1.2, S * 0.03);
        c.beginPath(); c.moveTo(-sc * 1.5, 0); c.quadraticCurveTo(0, -sc * 1.05, sc * 1.5, 0); c.quadraticCurveTo(0, sc * 1.05, -sc * 1.5, 0); c.closePath(); c.fill(); c.stroke();
        c.restore();
      }
      c.restore();
      // 風口：底下一圈圈往外擴、慢慢變淡的橢圓（腳邊的草和灰塵被吹開）
      for (let k = 0; k < 3; k++) {
        const ph = (t * 0.9 + k / 3) % 1, e = Ease.outCubic(ph);   // 一開始擴得快、越外圈越慢（不用線性）
        c.strokeStyle = `rgba(255,255,255,${(0.9 * (1 - ph)).toFixed(2)})`; c.lineWidth = S * 0.07 * (1 - e * 0.5);
        c.beginPath(); c.ellipse(mx, y1 - S * 0.08, W * (0.18 + e * 0.42), S * (0.05 + e * 0.1), 0, 0, 7); c.stroke();
      }
    }
  }

  drawWater(c, dt) {
    const sim = this.sim;
    if (!this.waterSpans) {
      this.waterSpans = [];
      for (let r = 0; r < sim.rows; r++) for (let c0 = 0; c0 < sim.cols; c0++) {
        if (sim.tileAt(c0, r) !== '~' || sim.tileAt(c0 - 1, r) === '~' || sim.tileAt(c0, r - 1) === '~') continue;
        let c1 = c0; while (sim.tileAt(c1 + 1, r) === '~') c1++;
        // 往下延伸到整段都不是水為止（池子是一整塊，避免一列一列接出縫）
        let r1 = r; for (;;) { let all = true; for (let k = c0; k <= c1; k++) if (sim.tileAt(k, r1 + 1) !== '~') { all = false; break; } if (!all) break; r1++; }
        this.waterSpans.push({ r, r1, c0, c1: c1 + 1, top: true });
      }
    }
    if (!this.waterSpans.length) return;
    const S = this.cam.s.value, t = this.time;
    for (const w of this.waterSpans) {
      const [x0, y0] = this.toScreen(w.c0, w.r), [x1, y1] = this.toScreen(w.c1, w.r1 + 1);
      c.save();
      const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, 'rgba(130, 208, 228, .6)'); g.addColorStop(1, 'rgba(70, 150, 196, .82)');
      c.fillStyle = g;
      c.beginPath();
      if (w.top) {
        // 水面：慢慢起伏的波浪
        c.moveTo(x0, y1);
        for (let x = x0; x <= x1 + 0.5; x += S * 0.25) c.lineTo(Math.min(x, x1), y0 + S * 0.06 * Math.sin((x - x0) / S * 2.2 + t * 2.4));
        c.lineTo(x1, y1);
      } else c.rect(x0, y0 - 1, x1 - x0, y1 - y0 + 1);
      c.closePath(); c.fill();
      if (w.top) {
        c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = S * 0.06; c.lineCap = 'round';
        c.beginPath();
        for (let x = x0; x <= x1 + 0.5; x += S * 0.25) { const xx = Math.min(x, x1), yy = y0 + S * 0.06 * Math.sin((x - x0) / S * 2.2 + t * 2.4); x === x0 ? c.moveTo(xx, yy) : c.lineTo(xx, yy); }
        c.stroke();
        // 荷葉：固定位置（依欄位），隨水面輕輕晃
        for (let col = w.c0; col < w.c1; col++) {
          if (((col * 7 + w.r * 3) % 5) !== 1) continue;
          const [lx, ly] = this.toScreen(col + 0.5, w.r), bob = Math.sin(t * 2 + col) * S * 0.03;
          c.fillStyle = '#8fd08a'; c.strokeStyle = INK; c.lineWidth = S * 0.04;
          c.beginPath(); c.ellipse(lx, ly + bob, S * 0.36, S * 0.11, 0, 0.25, Math.PI * 2 - 0.05); c.lineTo(lx, ly + bob); c.closePath(); c.fill(); c.stroke();
          if (col % 3 === 0) { c.fillStyle = '#f7b8c8'; c.beginPath(); c.ellipse(lx + S * 0.12, ly + bob - S * 0.12, S * 0.09, S * 0.14, 0.3, 0, 7); c.fill(); c.stroke(); }
        }
      }
      c.restore();
    }
    // 水波紋
    const rp = this.ripples || [];
    for (let i = rp.length - 1; i >= 0; i--) {
      const r = rp[i]; r.t += dt; if (r.t > 0.9) { rp.splice(i, 1); continue; }
      const [rx, ry] = this.toScreen(r.x, r.y), k = r.t / 0.9;
      c.strokeStyle = `rgba(255,255,255,${0.9 * (1 - k)})`; c.lineWidth = S * 0.05;
      c.beginPath(); c.ellipse(rx, ry, S * (0.3 + k * 1.2), S * (0.08 + k * 0.2), 0, 0, 7); c.stroke();
    }
  }

  // 呱滴的舌頭：0.12 秒伸出去、0.16 秒捲回來；粉紅色、圓頭
  drawTongues(c, dt) {
    for (let i = 0; i < 2; i++) {
      const f = this.fx[i], tg = f.tongue; if (!tg) continue;
      tg.t += dt; const T1 = 0.12, T2 = 0.28;
      if (tg.t > T2 && !(tg.hit === 'partner' && this.sim.players[1 - i].pull > 0 && tg.t < 1)) { f.tongue = null; continue; }
      const p = this.sim.players[i], k = tg.t < T1 ? Ease.outCubic(tg.t / T1) : 1 - Ease.inCubic((tg.t - T1) / (T2 - T1));
      const mx = p.x + p.face * p.w * 0.32, my = p.y - p.h * 0.62;
      // 黏到夥伴：捲回來時舌頭尖跟著被拉的人走
      const q = this.sim.players[1 - i], hx = tg.hit === 'partner' && tg.t >= T1 ? q.x : tg.x, hy = tg.hit === 'partner' && tg.t >= T1 ? q.y - q.h * 0.5 : tg.y;
      const ex = tg.hit === 'partner' && tg.t >= T1 ? hx : mx + (hx - mx) * k, ey = tg.hit === 'partner' && tg.t >= T1 ? hy : my + (hy - my) * k;
      const [ax, ay] = this.toScreen(mx, my), [bx, by] = this.toScreen(ex, ey), S = this.cam.s.value;
      c.save(); c.lineCap = 'round';
      c.strokeStyle = INK; c.lineWidth = S * 0.2; c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke();
      c.strokeStyle = '#f48aa6'; c.lineWidth = S * 0.12; c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke();
      c.fillStyle = '#f48aa6'; c.strokeStyle = INK; c.lineWidth = S * 0.04; c.beginPath(); c.arc(bx, by, S * 0.13, 0, 7); c.fill(); c.stroke();
      c.restore();
    }
  }

  // ---------- 角色 ----------
  rigReady(id) { const r = this.rigs[id]; return r && r.parts.every((p) => this.art[p.img]) ? r : null; }

  drawPlayer(c, i, dt, ui) {
    const sim = this.sim, p = sim.players[i], f = this.fx[i], id = p.d.id;
    f.sq.step(dt); f.tilt.step(dt); f.tilt.target = 0; f.poseT -= dt; f.bubbleWob.step(dt); f.laughT = Math.max(0, f.laughT - dt);
    // 轉身：立刻鏡像，寬度從窄一點彈回來。不讓寬度經過 0（連續左右換向時整個人會變成一條線），阻尼夠大也不會寬過頭
    if (f.face !== p.face) { if (f.face) { f.flip.value = Math.min(f.flip.value, 0.74); f.flip.velocity = 0; } f.face = p.face; }
    f.flip.target = 1; f.flip.step(dt);
    // 嘎嘎滑翔：身體往前傾，偶爾掉一點白色羽毛
    if (p.glide && !p.grounded && p.state === 'play') { f.tilt.target = 9 * p.face; if (Math.random() < dt * 6) this.parts.push({ k: 'spark', x: p.x - p.face * 0.3, y: p.y - p.h * 0.4, vx: -p.face * 1.5, vy: 0.6, r: 0.07, t: 0, dur: 0.6, col: '#ffffff' }); }
    if (p.state === 'gone') return;
    const moving = p.grounded && (Math.abs(p.vx) > 0.5 || p.spin);
    // 在滾輪裡原地跑：腳步比平常快
    if (moving) f.walk += dt * (p.spin ? 22 : 7 + Math.abs(p.vx) * 1.4); else f.walk = 0;
    // 姿勢
    let pose = 'idle';
    const q = sim.players[1 - i];
    if (sim.cleared || (sim.inDoor(p) && sim.inDoor(q))) pose = 'win';
    else if (p.state === 'bubble') pose = 'bubble';
    else if (p.carried) pose = 'carried';
    else if (p.carrying) pose = f.poseT > 0 && f.pose === 'throw' ? 'throw' : 'carry';
    else if (f.poseT > 0 && f.pose === 'throw') pose = 'throw';
    else if (p.roll > 0) pose = 'roll';
    else if (f.poseT > 0 && (f.pose === 'strain' || f.pose === 'push' || f.pose === 'dig')) pose = f.pose;
    else if (p.spin) pose = 'run';
    else if (!p.grounded) pose = p.vy < 0 ? 'up' : 'down';
    else if (moving) pose = 'run';
    else if (sim.inDoor(p)) pose = 'wait';
    if (pose === 'roll') f.spin += dt * 22 * p.face; else f.spin = 0;
    const H = this.heights[id] || 1.1, S = this.cam.s.value, rig = this.rigReady(id);
    let [sx, sy] = this.toScreen(p.x, p.y);
    const hpx = H * S;
    const breathe = pose === 'idle' || pose === 'wait' ? Math.sin(this.time * 3 + i) * 0.02 : 0;
    const hop = moving ? Math.abs(Math.sin(f.walk)) * S * 0.08 : 0;
    // 影子（站在地上才畫）
    if (p.state === 'play' && !p.carried) {
      const gy = this.groundBelow(p);
      if (gy !== null) { const [, gsy] = this.toScreen(p.x, gy), dist = gy - p.y, k = Math.max(0.3, 1 - dist / 6); c.fillStyle = 'rgba(58,42,30,.2)'; c.beginPath(); c.ellipse(sx, gsy, p.w * S * 0.6 * k, S * 0.1 * k, 0, 0, 7); c.fill(); }
    }
    c.save();
    if (pose === 'bubble') {
      const r = S * (0.95 + 0.06 * Math.sin(this.time * 4)), wob = f.bubbleWob.value;
      // 呼嚕太重：泡泡被撐成扁扁的橢圓，一直往下沉一點又被拉回來
      const heavy = p.d.heavy, sag = heavy ? (0.5 + 0.5 * Math.sin(this.time * 3)) * S * 0.35 : 0;
      sy -= p.h * S * 0.5 - S * 0.2 - sag;
      c.translate(sx, sy);
      c.save(); c.scale(1 / Math.sqrt(wob) * (heavy ? 1.2 : 1), wob * (heavy ? 0.86 : 1));
      c.fillStyle = 'rgba(190,232,255,.35)'; c.strokeStyle = '#ffffff'; c.lineWidth = S * 0.1;
      c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); c.stroke();
      c.strokeStyle = INK; c.lineWidth = S * 0.05; c.stroke();
      c.restore();
      c.translate(0, S * 0.45); c.scale(0.7, 0.7); c.rotate(Math.sin(this.time * 2) * 0.2);
    } else {
      c.translate(sx, sy - hop);
      // 擠壓伸長：彈簧的值先過軟上限，再照體積守恆算寬度（高變 k 倍、寬變 1/√k 倍）。
      // 背人、被背、頭上站著人或站在別人頭上、衝刺、黏牆時幾乎不變形：兩個人的位置才對得起來，也不會貼著牆被拉歪
      const tight = p.carrying || p.carried || p.dash > 0 || p.cling !== 0 || (q.grounded && q.groundRef === p.i) || (p.grounded && p.groundRef === q.i);
      f.lim.target = tight ? SQ_TIGHT : rig ? SQ_RIG : SQ_WHOLE; f.lim.step(dt);
      const sqv = softSquash(f.sq.value, Math.max(0.03, f.lim.value)) + breathe, sxs = 1 / Math.sqrt(sqv);
      let rot = f.tilt.value * Math.PI / 180 + (moving ? Math.sin(f.walk) * 0.05 : 0);
      if (pose === 'roll') { c.translate(0, -hpx * 0.4); c.rotate(f.spin); c.translate(0, hpx * 0.4); }
      // 曬曬黏在牆上：立繪本來就是站著的，只要以身體中心往牆那邊靠 12 度、貼住牆；往上爬時身體左右扭
      f.wall.target = p.cling ? 12 * p.cling : 0; f.wall.step(dt);
      if (Math.abs(f.wall.value) > 0.5) {
        const climbing = p.cling && p.vy < -0.1, wig = climbing ? Math.sin(this.time * 16) * 0.1 : 0;
        c.translate(0, -p.h * S * 0.5); c.rotate(f.wall.value * Math.PI / 180 + wig); c.translate(0, p.h * S * 0.5);
      }
      c.rotate(rot);
      c.scale(sxs, sqv);
      f.shown = [sxs * Math.min(1.03, Math.max(0.7, f.flip.value)), sqv];   // 這一幀身體實際的寬、高倍率（tools/coop/render_check.mjs 會檢查）
    }
    c.scale(p.face * Math.min(1.03, Math.max(0.7, f.flip.value)), 1);
    const spr = !rig && this.art[id + '_stand'];
    if (rig) this.drawRig(c, rig, f, pose, moving, hpx, dt, i);
    else if (spr) {
      // 沒有紙偶零件的朋友（呱滴）：直接用官方立繪整張畫，靠彈簧壓扁伸長做動作（不分件、不變形臉）
      const key = pose === 'win' || f.laughT > 0 ? 'laugh' : pose === 'bubble' || pose === 'carried' ? 'surprised' : 'stand';
      const img = this.art[id + '_' + key] || spr, w = hpx * img.width / img.height;
      c.drawImage(img, -w / 2, -hpx, w, hpx);
    } else { c.fillStyle = i ? '#3b3533' : '#cfd2d9'; c.strokeStyle = INK; c.lineWidth = 4; c.beginPath(); c.roundRect(-p.w * S / 2, -p.h * S, p.w * S, p.h * S, S * 0.3); c.fill(); c.stroke(); }
    c.restore();
    // 1P／2P 名牌：開場時、兩人剛疊在一起或抱起來的那兩秒出現，雙人同一台螢幕一眼認得自己（一直掛著會擋畫面）
    const near = Math.abs(p.x - q.x) < 1.2 && Math.abs(p.y - q.y) < 2.2;
    f.nearT = near ? f.nearT + dt : 0;
    let tagOn = !ui.solo && p.state === 'play' && (this.hud.banner < 3.5 || (near && f.nearT < 2.2));
    // 兩人疊在一起時名牌左右分開（1P 左、2P 右），放在兩人最高的頭頂上方，才不會蓋到彼此
    const Hq = this.heights[q.d.id] || 1.1, top = near ? Math.min(p.y - H, q.y - Hq) : p.y - H;
    const [tx, ty0] = this.toScreen(p.x + (near ? (i ? 0.75 : -0.75) : 0), top - 0.3);
    // 名牌會蓋到看板的字：整個抬到看板上緣之上（彈簧移過去）；抬上去會撞到畫面頂的資訊列就乾脆收起來
    // 看板會上下疊著擺：抬過一塊可能又撞到上面那塊，所以用抬過之後的位置再比一輪，直到都不擋
    let lift = 0;
    for (let n = 0; n < 4; n++) {
      let more = lift;
      for (const [bx, by, bw, bh] of this.signRects) if (tx + 28 > bx && tx - 28 < bx + bw && ty0 - lift + 10 > by && ty0 - lift - 36 < by + bh) more = Math.max(more, ty0 + 10 - (by - 6));
      if (more === lift) break;
      lift = more;
    }
    if (lift > 0 && ty0 - lift - 34 < 96) tagOn = false;
    // 名牌還沒露出來、或剛開場鏡頭還在就位時，直接放到定位（不然會從看板的字上面滑過去）；其餘時候用彈簧移過去
    if (f.tag.value < 0.25 || this.hud.banner < 0.6) { f.tagLift.value = lift; f.tagLift.velocity = 0; }
    f.tagLift.target = lift; f.tagLift.step(dt);
    const ty = ty0 - f.tagLift.value;
    f.tag.target = tagOn ? 1 : 0; f.tag.step(dt);
    f.tagBox = f.tag.value > 0.5 ? [tx - 24, ty - 32, 48, 30] : null;   // 名牌的框（畫面座標；自動檢查用）
    if (f.tag.value > 0.02) {
      const k = Math.max(0, f.tag.value);
      c.save(); c.translate(tx, ty - 16); c.scale(k, k);
      pill(c, -24, -16, 48, 30, i ? MINT : YELLOW);
      c.fillStyle = INK; c.beginPath(); c.moveTo(-7, 14); c.lineTo(7, 14); c.lineTo(0, 23); c.closePath(); c.fill();
      c.font = `900 18px ${FONT}`; c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(i ? '2P' : '1P', 0, 0);
      c.restore();
    }
    // 單人模式：目前操作的角色頭上有小箭頭；連線時：自己的角色頭上有小箭頭
    if (((ui.solo && ui.active === i) || ui.you === i) && p.state === 'play') {
      const [ax, ay] = this.toScreen(p.x, p.y - H - 0.35 + Math.sin(this.time * 5) * 0.06);
      c.fillStyle = i ? MINT : YELLOW; c.strokeStyle = INK; c.lineWidth = 3;
      c.beginPath(); c.moveTo(ax - 9, ay - 12); c.lineTo(ax + 9, ay - 12); c.lineTo(ax, ay); c.closePath(); c.fill(); c.stroke();
    }
  }

  groundBelow(p) {
    const sim = this.sim, c = Math.floor(p.x);
    for (let r = Math.floor(p.y - 0.01); r < sim.rows; r++) {
      if (r < 0) continue;
      const t = sim.tileAt(c, r);
      if ((t === '#' || t === 'x' || t === '-' || t === 's' || t === 'w' || t === 'i') && r >= p.y - 0.01) return r;
    }
    return null;
  }

  rigPose(i, f, pose, moving) {
    const t = this.time, wk = f.walk, T = {};
    const set = (k, r, y = 0) => { T[k] = { r, y }; };
    set('head', Math.sin(t * 2.2 + i) * 3); set('body', 0);
    set('tail', Math.sin(t * 2.6 + i) * 7);
    set('arm_l', Math.sin(t * 3.2) * 4); set('arm_r', -Math.sin(t * 3.2) * 4);
    set('foot_l', 0); set('foot_r', 0);
    if (pose === 'run') {
      const sw = Math.sin(wk);
      set('foot_l', 0, -Math.max(0, sw) * 0.06); set('foot_r', 0, -Math.max(0, -sw) * 0.06);
      set('arm_l', sw * 30); set('arm_r', sw * 30); set('tail', Math.sin(wk * 2) * 12); set('head', sw * 4);
    }
    if (pose === 'up') { set('foot_l', -10, -0.04); set('foot_r', 10, -0.04); set('arm_l', 120); set('arm_r', -120); set('tail', -20); }
    if (pose === 'down') { set('foot_l', 8, 0.01); set('foot_r', -8, 0.01); set('arm_l', 70 + Math.sin(t * 18) * 15); set('arm_r', -70 - Math.sin(t * 18) * 15); set('tail', 10); }
    if (pose === 'carry') { set('arm_l', 165); set('arm_r', -165); set('head', -4); }
    if (pose === 'throw') { set('arm_l', 110); set('arm_r', 60); set('head', 6); }
    if (pose === 'carried') { set('arm_l', 140 + Math.sin(t * 6) * 10); set('arm_r', -140 - Math.sin(t * 6) * 10); set('foot_l', 15, 0.02); set('foot_r', -15, 0.02); set('tail', Math.sin(t * 8) * 18); }
    if (pose === 'roll') { set('arm_l', 60); set('arm_r', -60); set('tail', -30); }
    if (pose === 'strain' || pose === 'push') { set('arm_l', 95 + Math.sin(t * 30) * 5); set('arm_r', 85); set('head', 8); }
    if (pose === 'dig') { const d = Math.sin(t * 40) * 25; set('arm_l', 70 + d); set('arm_r', 70 - d); set('head', 10); }
    if (pose === 'bubble') { set('arm_l', 120 + Math.sin(t * 5) * 20); set('arm_r', -120 - Math.sin(t * 5) * 20); }
    if (pose === 'wait') { set('arm_r', -150 + Math.sin(t * 8) * 25); }
    if (pose === 'win') { const wv = Math.sin(t * 7 + i) * 14; set('arm_l', 150 + wv); set('arm_r', -150 + wv); set('head', Math.sin(t * 3.5) * 6); set('tail', Math.sin(t * 5) * 16); }
    return T;
  }

  faceFor(pose) {
    if (pose === 'win' || pose === 'carried' || pose === 'wait') return 'win';
    if (pose === 'bubble' || pose === 'down' && false) return 'hurt';
    if (pose === 'strain' || pose === 'push' || pose === 'throw' || pose === 'roll' || pose === 'dig') return 'attack';
    return null;
  }

  drawRig(c, rig, f, pose, moving, h, dt, i) {
    if (!f.bones) { f.bones = {}; for (const p of rig.parts) f.bones[p.part] = { r: new Spring(0, 300, 15), y: new Spring(0, 420, 20) }; }
    const T = this.rigPose(i, f, pose, moving);
    for (const p of rig.parts) { const b = f.bones[p.part], g = T[p.part] || { r: 0, y: 0 }; b.r.target = g.r; b.y.target = g.y; b.r.step(dt); b.y.step(dt); }
    const faceKey = f.laughT > 0 && pose !== 'bubble' ? 'win' : this.faceFor(pose), faceImg = faceKey && rig.faces ? this.art[rig.faces[faceKey]] : null;
    c.save();
    if (rig.mirror) c.scale(-1, 1);
    for (const p of rig.parts) {
      const b = f.bones[p.part], face = p.part === 'head' ? faceImg : null;
      const img = face || this.art[p.img], pw = p.w * h, ph = face ? pw * img.height / img.width : p.h * h;
      c.save(); c.translate(p.x * h, (p.y + b.y.value) * h); c.rotate((p.rot + b.r.value) * Math.PI / 180);
      c.drawImage(img, -p.pivot[0] * pw, -p.pivot[1] * ph, pw, ph); c.restore();
    }
    c.restore();
  }

  // ---------- 粒子與文字 ----------
  drawParts(c, dt) {
    const S = this.cam.s.value;
    this.parts = this.parts.filter((p) => (p.t += dt) < p.dur);
    for (const p of this.parts) {
      const k = p.t / p.dur;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.k === 'dust') { p.vx *= Math.pow(0.02, dt); p.vy *= Math.pow(0.05, dt); }
      if (p.k === 'spark') { p.vx *= Math.pow(0.05, dt); p.vy = p.vy * Math.pow(0.05, dt) + 2 * dt; }
      if (p.k === 'rock') { p.vy += 30 * dt; p.rot += dt * 8; }
      const [x, y] = this.toScreen(p.x, p.y);
      if (p.k === 'dust') { c.fillStyle = `rgba(${p.col || DUST[this.theme] || DUST.town},${0.9 * (1 - k)})`; c.beginPath(); c.arc(x, y, p.r * S * (0.6 + Ease.outCubic(k) * 0.8), 0, 7); c.fill(); }
      else if (p.k === 'spark') { this.drawStar(c, x, y, p.r * S * (1 - Ease.inCubic(k)), p.col); }
      else if (p.k === 'rock') { c.save(); c.translate(x, y); c.rotate(p.rot); c.fillStyle = '#e8c48a'; c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.roundRect(-p.r * S, -p.r * S, p.r * S * 2, p.r * S * 2, 4); c.fill(); c.stroke(); c.restore(); }
    }
  }
  drawStar(c, x, y, r, col) {
    if (r <= 0.5) return;
    c.fillStyle = col; c.strokeStyle = INK; c.lineWidth = Math.max(1.5, r * 0.25);
    c.beginPath();
    for (let j = 0; j < 8; j++) { const a = j / 8 * Math.PI * 2 - Math.PI / 2, rr = j % 2 ? r * 0.42 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    c.closePath(); c.fill(); c.stroke();
  }
  drawTexts(c, dt) {
    this.texts = this.texts.filter((t) => (t.t += dt) < t.dur);
    for (const t of this.texts) {
      const k = t.t / t.dur, [x, y] = this.toScreen(t.x, t.y - Ease.outCubic(k) * 0.8), sc = Ease.outBack(Math.min(1, k * 4));
      c.save(); c.translate(x, y); c.scale(sc, sc); c.globalAlpha = 1 - Ease.inCubic(Math.max(0, (k - 0.6) / 0.4));
      outlined(c, t.txt, 0, 0, (t.big ? 34 : 26) * (this.ts || 1), t.big ? YELLOW : PAPER, 'center');
      c.restore();
    }
  }

  // ---------- HUD ----------
  drawHud(c, dt, ui) {
    const sim = this.sim, h = this.hud;
    h.gold.step(dt); h.bottles.forEach((s, i) => { s.target = i < sim.bottleCount ? 1 : 0; s.step(dt); });
    // 收集物飛向 HUD
    this.flyers = this.flyers.filter((f) => {
      f.t += dt; const k = Math.min(1, f.t / 0.55), [sx0, sy0] = this.toScreen(f.x, f.y);
      const tx = f.kind === 'gold' ? 54 : VW - 210 + f.slot * 64, ty = f.kind === 'gold' ? 50 : 52;
      const e = Ease.inOutCubic(k), x = sx0 + (tx - sx0) * e, y = sy0 + (ty - sy0) * e - Math.sin(k * Math.PI) * 80;
      if (f.kind === 'gold') this.drawStar(c, x, y, 10, YELLOW); else this.drawStar(c, x, y, 16, YELLOW);
      if (k >= 1) { if (f.kind === 'gold') { h.gold.value = 1.4; h.gold.kick(3); } return false; }
      return true;
    });
    if (this.shopV) this.shopV.drawHud(c, dt);
    // 左上：金沙（小舖關改成訂單票與倒數，畫在 ShopView）
    if (!this.shopV) {
    c.save(); c.translate(40, 22);
    pill(c, 0, 0, 188, 56);
    c.save(); c.translate(32, 28); c.scale(h.gold.value, h.gold.value);
    c.fillStyle = YELLOW; c.strokeStyle = INK; c.lineWidth = 3;
    for (const [dx, dy, r] of [[-7, 4, 8], [7, 5, 7.5], [0, -6, 8.5]]) { c.beginPath(); c.arc(dx, dy, r, 0, 7); c.fill(); c.stroke(); }
    c.restore();
    outlined(c, String(sim.goldCount), 62, 29, 30, PAPER, 'left');
    c.font = `900 20px ${FONT}`; c.fillStyle = '#9b7f66'; c.textAlign = 'left'; c.textBaseline = 'middle';
    c.fillText(`/ ${sim.golds.length}`, 66 + c.measureText(String(sim.goldCount)).width * 1.5, 31);
    c.restore();
    // 右上：3 個金沙瓶格子
    c.save(); c.translate(VW - 250, 22);
    pill(c, 0, 0, 210, 56);
    for (let i = 0; i < 3; i++) {
      const s = h.bottles[i].value, x = 40 + i * 64, y = 28;
      c.lineWidth = 3; c.strokeStyle = INK;
      c.save(); c.setLineDash([5, 4]); c.strokeStyle = '#b8a48c'; c.fillStyle = '#f1e8da';
      c.beginPath(); c.roundRect(x - 13, y - 13, 26, 30, 9); c.fill(); c.stroke();
      c.beginPath(); c.roundRect(x - 6, y - 22, 12, 9, 3); c.stroke(); c.restore();
      if (s > 0.01) {
        c.save(); c.translate(x, y + 2); c.scale(Math.max(0, s), Math.max(0, s));
        c.fillStyle = 'rgba(220,240,255,1)'; c.beginPath(); c.roundRect(-13, -15, 26, 30, 9); c.fill(); c.stroke();
        c.fillStyle = YELLOW; c.beginPath(); c.roundRect(-10, 0, 20, 12, [2, 2, 7, 7]); c.fill();
        c.fillStyle = WOOD; c.beginPath(); c.roundRect(-6, -24, 12, 10, 3); c.fill(); c.stroke();
        c.restore();
      }
    }
    c.restore();
    }
    // 開場：關卡名稱橫幅
    h.banner += dt;
    if (h.banner < 2.6) {
      const k = h.banner, inK = Ease.outBack(Math.min(1, k / 0.45)), out = k > 2.1 ? Ease.inBack(Math.min(1, (k - 2.1) / 0.45)) : 0;
      const y = 120 - out * 220;
      c.save(); c.translate(VW / 2, y); c.scale(inK, inK);
      pill(c, -230, -44, 460, 88, YELLOW);
      outlined(c, `${this.level.id}　${this.level.title}`, 0, 2, 38, PAPER, 'center');
      c.restore();
    }
    // 提示泡泡（卡關很久）
    if (ui.hint) {
      const p = sim.players[ui.hint.p]; if (p.state === 'play') {
        const [x, y] = this.toScreen(p.x, p.y - (this.heights[p.d.id] || 1.1) - 0.5);
        c.font = `800 22px ${FONT}`; const w = c.measureText(ui.hint.text).width + 36;
        c.save(); c.translate(x, y - 30 + Math.sin(this.time * 3) * 3);
        pill(c, -w / 2, -24, w, 48, PAPER);
        c.fillStyle = PAPER; c.strokeStyle = INK; c.lineWidth = 4; c.beginPath(); c.moveTo(-10, 22); c.lineTo(0, 36); c.lineTo(10, 22); c.fill(); c.stroke();
        c.fillStyle = PAPER; c.fillRect(-12, 16, 24, 8);
        c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ui.hint.text, 0, 1);
        c.restore();
      }
    }
  }
}

// 全站統一粉圓體（Huninn）；還沒載到或離線時退回系統字
const FONT = '"Huninn", "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", "Heiti TC", system-ui, sans-serif';
const SIGN_TEXT = {   // 看板文案：GPT 席位審稿（#28）改寫
  move: [['沙沙', '[A]', '[D]', '走', '[W]', '跳'], ['呼嚕', '[←]', '[→]', '走', '[↑]', '跳']],
  together: [['一起進門'], ['才算過關喔']],
  holdroll: [['呼嚕踩住踏板'], ['沙沙飛過去開橋']],
  high: [['沙沙跳得比較高'], ['燈籠門要一起進喔']],
  stack: [['跳到呼嚕頭上'], ['沙沙再跳一次']],
  // 第二世界（2P 米米）
  dig: [['米米面向軟沙按', '[↓]'], ['軟沙一挖就開']],
  digdown: [['站在軟沙上按', '[↓]'], ['米米往下挖']],
  boost: [['米米跳到沙沙頭上'], ['再跳一次就上得去']],
  wheel: [['米米進滾輪按住', '[→]', '跑'], ['跳一下就出來']],
  roll: [['沙沙跳起來再按', '[S]'], ['空中翻滾飛更遠']],
  heavy: [['重踏板：呼嚕踩'], ['輕踏板：兩人都能踩']],
  throw: [['呼嚕', '[↓]', '抱起沙沙'], ['再按', '[↓]', '丟高高']],
  roll: [['沙沙', '[S]', '翻滾'], ['跳起來再按', '[S]', '飛更遠']],
  door: [['開關都打開'], ['燈籠門才會亮']],
  crate: [['呼嚕可以推木箱'], ['木箱也能幫忙踩踏板']],
  crack: [['呼嚕跳一下'], ['落地就能壓碎裂磚']],
  crack2: [['裂磚橋，輕輕走'], ['呼嚕記得不要跳喔']],
  lift: [['踩住同色踏板'], ['升降台就會上升'], ['放開就會下降']],
  finale: [['鐘樓就在前面'], ['學過的都用上吧']],
  shop: [['[S]', '/', '[↓]', '拿起、放下'], ['篩子、壓蓋機要按住']],
  shop2: [['閣樓的瓶子給沙沙拿'], ['瓶塞只有呼嚕壓得動']],
  dye: [['細沙倒進染缸變粉紅'], ['染好快拿，久了會結塊']],
  // 第三世界（2P 呱滴）
  swim: [['呱滴會游泳'], ['沙沙站到呱滴頭上過河']],
  frogstack: [['站到木板下面'], ['踩呱滴的頭跳上去']],
  tongue: [['呱滴按', '[↓]', '吐舌頭'], ['黏得到瓶子和開關']],
  pull: [['呱滴到對岸按', '[↓]'], ['把沙沙拉過來']],
  finale3: [['載、黏、拉'], ['跟呱滴學過的都用上']],
  relay: [['水門要有人踩住'], ['兩邊的踏板輪流踩']],
  tonguelift: [['沙沙站上升降台'], ['呱滴黏開關送上去']],
  liftfrog: [['沙沙踩住踏板'], ['升降台載呱滴上高台']],
  sluice: [['踩住踏板水門才開'], ['對岸的開關能讓它一直開']],
  digplate: [['地板下有踏板'], ['米米挖下去踩']],
  rush: [['滾輪停了門會關'], ['先挖好路再跑滿衝']],
  tunnel: [['牆過不去？'], ['米米挖地道鑽過去']],
  liftmimi: [['沙沙踩住踏板'], ['升降台載米米上去挖']],
  digswitch: [['米米挖進地窖'], ['開關一碰，橋就放下來']],
  holdgate: [['沙沙在高架踩住踏板'], ['米米趁門開著衝過去']],
  lilybridge: [['呱滴游過去碰開關'], ['沙沙走荷葉橋']],
  finalpond: [['載、黏、撐水門'], ['兩個人一段一段來']],
  dashsnow: [['棉棉按 ↓ 衝刺'], ['雪堆一撞就開']],
  ice: [['冰上會滑'], ['先停穩再跳']],
  ridedash: [['沙沙站到棉棉背上'], ['一起衝過深坑']],
  snowswitch: [['沙沙踩住踏板'], ['棉棉撞開雪堆碰開關']],
  liftmian: [['棉棉踩住踏板'], ['升降台送沙沙上去']],
  kickcrate: [['棉棉衝刺撞木箱'], ['冰上會滑好遠']],
  cratefill: [['木箱掉進溝裡'], ['壓住踏板也變成路']],
  lowgate: [['沙沙踩住踏板'], ['矮門打開，木箱才過得去']],
  snowbridge: [['開關藏在雪堆裡'], ['撞開就有橋']],
  stackcrate: [['木箱靠著雪崖'], ['沙沙站上去，棉棉踩頭跳']],
  liftcrate: [['兩人站上升降台'], ['讓木箱去壓踏板']],
  lowroof: [['洞口太矮'], ['呱滴游過去再拉沙沙']],
  needpull: [['開關上鎖了'], ['踩住踏板才黏得動']],
  carrygaga: [['嘎嘎按 ↓ 背起沙沙'], ['再按一次放下']],
  flywind: [['按住 ↑ 張開翅膀滑翔'], ['風會把嘎嘎往上吹']],
  flap: [['半空中再按 ↑'], ['嘎嘎能多拍兩下翅膀']],
  standgaga: [['嘎嘎站到沙沙頭上'], ['再起飛就更高']],
  windswitch: [['開關在風柱頂'], ['停在風裡飛高高']],
  overwall: [['牆太高跳不過'], ['背著沙沙乘風飛過去']],
  dropsasa: [['飛到小島上空'], ['按 ↓ 放手讓沙沙下去']],
  liftgaga: [['沙沙踩住踏板'], ['升降台送嘎嘎起飛']],
  headgaga: [['崖太高？'], ['沙沙踩嘎嘎的頭跳上去']],
  twowind: [['風一道接一道'], ['飛高了再滑過去']],
  lockwind: [['開關上了鎖'], ['沙沙踩住踏板才碰得動']],
  glidelong: [['從高台出發'], ['飛低了可以在石柱上歇腳']],
  climb: [['曬曬跳起來碰到牆就黏住'], ['按住跳往上爬']],
  stepgecko: [['牆太高？'], ['曬曬黏在牆上，沙沙踩頭上去']],
  overwallgecko: [['門打不開'], ['曬曬翻過牆，碰對面的開關']],
  climbswitch: [['開關在屋頂上'], ['只有曬曬爬得上去']],
  twofloor: [['先上矮牆'], ['曬曬再黏上高牆當踏板']],
  roofplate: [['樓頂有踏板'], ['曬曬站著，門才開']],
  threefloor: [['三層樓'], ['二樓沙沙自己跳得上']],
  wallswitch: [['開關在牆面上'], ['曬曬爬過去就碰到']],
  lockroof: [['樓頂的開關上鎖了'], ['沙沙先踩住踏板']],
  holdgate: [['曬曬站在踏板上'], ['門才會一直開著']],
  lockgate: [['沙沙踩住踏板'], ['曬曬才碰得動開關']],
  jumpstick: [['從招牌跳過去'], ['碰到下一塊就黏住']],
  roofliftgecko: [['曬曬站樓頂踏板'], ['升降台送沙沙上去']],
};

function pill(c, x, y, w, h, fill = PAPER) {
  c.fillStyle = fill; c.strokeStyle = INK; c.lineWidth = 5;
  c.save(); c.shadowColor = '#ffffff'; c.beginPath(); c.roundRect(x, y, w, h, h / 2); c.fill(); c.restore();
  c.beginPath(); c.roundRect(x, y, w, h, h / 2); c.stroke();
}
function outlined(c, txt, x, y, size, fill, align) {
  c.font = `900 ${size}px ${FONT}`; c.textAlign = align; c.textBaseline = 'middle';
  c.lineJoin = 'round'; c.lineWidth = size * 0.28; c.strokeStyle = INK; c.strokeText(txt, x, y);
  c.fillStyle = fill; c.fillText(txt, x, y);
}
