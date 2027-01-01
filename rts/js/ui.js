// 介面：資源列、資訊卡（點任何東西都看得到）、指令按鈕、提示框、通知、圖鑑
import { whyCant, get, rangeOf, atkOf, armorOf, speedOf, sightOf, foe, researchId, researchCost, trainId, skillCd, player } from './sim.js';
import { iconCanvas } from './sprites.js';
import { minion, kiln, pavilion, windmill, TEAM_COLORS } from './minions.js';
import { bname, unitId, PLAY_FACTIONS, ROLES, techFor } from './data.js';

const KEYS = ['Q', 'W', 'E', 'R', 'A', 'S', 'D', 'F', 'Z', 'X', 'C', 'V'];
const STATUS = { move: '移動中', amove: '攻擊前進', attack: '戰鬥中', gather: '採集中', return: '運回資源', build: '蓋房子' };
const RES_NAME = { food: '果子', wood: '木頭', sand: '金沙' };
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// 把圖四周透明的邊裁掉再轉成網址：建築的圖上面留了一大塊空白（給旗子、沙漏用），直接放進頭像框會只看到屋頂一角
function trimURL(c) {
  try {
    const w = c.width, h = c.height, d = c.getContext('2d').getImageData(0, 0, w, h).data;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return c.toDataURL();
    const o = document.createElement('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1;
    o.getContext('2d').drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
    return o.toDataURL();
  } catch (e) { return c.toDataURL(); }
}
export function svgIcon(body) { return 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${body}</svg>`); }

export function createUI(app) {
  const { tuning } = app;
  const icons = {};
  for (const k of ['food', 'wood', 'sand', 'pop']) icons[k] = iconCanvas(k, 24).toDataURL();
  document.querySelectorAll('.ic[data-ic]').forEach((el) => { el.style.backgroundImage = `url(${icons[el.dataset.ic]})`; });

  const pic = {};
  pic.amove = svgIcon('<path d="M6 26 L22 10 M22 10 L14 10 M22 10 L22 18" stroke="#3d2b22" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="23" cy="9" r="5" fill="#e4574a" stroke="#3d2b22" stroke-width="2"/>');
  pic.stop = svgIcon('<rect x="7" y="7" width="18" height="18" rx="5" fill="#e4574a" stroke="#3d2b22" stroke-width="3"/>');
  pic.skill = svgIcon('<path d="M16 5 C 26 5, 28 18, 18 20 C 10 22, 10 13, 16 13 C 20 13, 20 17, 17 17" stroke="#c98f3a" stroke-width="3.5" fill="none" stroke-linecap="round"/><circle cx="8" cy="24" r="2.5" fill="#f2bd4e"/><circle cx="24" cy="25" r="2" fill="#f2bd4e"/>');
  pic.quake = svgIcon('<path d="M4 22 L10 18 L14 24 L19 16 L23 22 L28 18" stroke="#8a6240" stroke-width="3" fill="none" stroke-linejoin="round" stroke-linecap="round"/><ellipse cx="16" cy="11" rx="7" ry="6" fill="#5b3b2a" stroke="#3d2b22" stroke-width="2"/>');
  pic.splash = svgIcon('<circle cx="16" cy="15" r="9" fill="#bfe9ff" stroke="#3d2b22" stroke-width="2.6"/><circle cx="12.5" cy="11.5" r="2.5" fill="#fff"/><path d="M22 24 l4 4 M26 24 l-4 4" stroke="#62a85a" stroke-width="2.6" stroke-linecap="round"/>');
  pic.rally = svgIcon('<path d="M6 24 C 10 10, 20 6, 27 6 C 24 14, 18 22, 6 24 Z" fill="#5b8fd6" stroke="#3d2b22" stroke-width="2.4" stroke-linejoin="round"/><path d="M8 22 L22 9" stroke="#fff" stroke-width="1.6"/>');
  pic.age2 = svgIcon('<path d="M10 5h12M10 27h12M11 6c0 7 10 7 10 10s-10 3-10 10M21 6c0 7-10 7-10 10s10 3 10 10" stroke="#3d2b22" stroke-width="2.6" fill="#bfe3ff" stroke-linejoin="round"/>');
  pic.age3 = svgIcon('<path d="M10 5h12M10 27h12M11 6c0 7 10 7 10 10s-10 3-10 10M21 6c0 7-10 7-10 10s10 3 10 10" stroke="#3d2b22" stroke-width="2.6" fill="#ffe39a" stroke-linejoin="round"/><path d="M24 4l1.2 2.6 2.8.4-2 2 .5 2.8-2.5-1.3-2.5 1.3.5-2.8-2-2 2.8-.4z" fill="#fff" stroke="#3d2b22" stroke-width="1"/>');
  pic.tech_atk = svgIcon('<path d="M6 24 L16 6 L26 24 Z" fill="#e8c98c" stroke="#3d2b22" stroke-width="2.6" stroke-linejoin="round"/><path d="M11 24 L16 13 L21 24" fill="#c99d63" stroke="#3d2b22" stroke-width="2" stroke-linejoin="round"/>');
  pic.tech_armor = svgIcon('<path d="M16 4 C 26 8, 26 20, 16 28 C 6 20, 6 8, 16 4 Z" fill="#9fd3c8" stroke="#3d2b22" stroke-width="2.8"/><path d="M16 8 V24 M10 13 H22" stroke="#3d2b22" stroke-width="1.8"/>');
  pic.tech_range = svgIcon('<circle cx="10" cy="20" r="5" fill="#bfe9ff" stroke="#3d2b22" stroke-width="2.2"/><circle cx="20" cy="13" r="4" fill="#bfe9ff" stroke="#3d2b22" stroke-width="2"/><circle cx="27" cy="7" r="3" fill="#bfe9ff" stroke="#3d2b22" stroke-width="1.8"/>');
  pic.tech_eco = svgIcon('<rect x="6" y="14" width="20" height="13" rx="4" fill="#e8c98c" stroke="#3d2b22" stroke-width="2.4"/><path d="M10 14 C 10 7, 22 7, 22 14" fill="none" stroke="#3d2b22" stroke-width="2.4"/><circle cx="16" cy="20" r="3" fill="#ffe27a" stroke="#3d2b22" stroke-width="1.6"/>');
  pic.tech_hp = svgIcon('<path d="M16 27 C 4 18, 4 8, 11 7 C 14 7, 16 10, 16 10 C 16 10, 18 7, 21 7 C 28 8, 28 18, 16 27 Z" fill="#ff8a9a" stroke="#3d2b22" stroke-width="2.6" stroke-linejoin="round"/>');
  pic.tech_regen = svgIcon('<path d="M16 4 C 24 14, 24 20, 16 26 C 8 20, 8 14, 16 4 Z" fill="#bfe9ff" stroke="#3d2b22" stroke-width="2.6"/><path d="M16 12 V22 M11 17 H21" stroke="#62a85a" stroke-width="2.6" stroke-linecap="round"/>');
  pic.tech_speed = svgIcon('<path d="M4 12 H18 M8 17 H24 M4 22 H16" stroke="#5b8fd6" stroke-width="3" stroke-linecap="round"/><circle cx="24" cy="12" r="4" fill="#fff" stroke="#3d2b22" stroke-width="2"/>');
  pic.tech_sight = svgIcon('<path d="M3 16 C 9 7, 23 7, 29 16 C 23 25, 9 25, 3 16 Z" fill="#fff" stroke="#3d2b22" stroke-width="2.6"/><circle cx="16" cy="16" r="5" fill="#5b8fd6" stroke="#3d2b22" stroke-width="2"/>');
  pic.tech_aura = svgIcon('<circle cx="16" cy="16" r="11" fill="none" stroke="#ffd95a" stroke-width="3" stroke-dasharray="4 3"/><path d="M16 9l2 4.5 5 .6-3.7 3.3 1 4.9-4.3-2.5-4.3 2.5 1-4.9-3.7-3.3 5-.6z" fill="#ffd95a" stroke="#3d2b22" stroke-width="1.4"/>');
  pic.rallyFlag = svgIcon('<path d="M10 28V5" stroke="#3d2b22" stroke-width="3" stroke-linecap="round"/><path d="M11 6h14l-4 5 4 5H11z" fill="#57a7a0" stroke="#3d2b22" stroke-width="2.4" stroke-linejoin="round"/>');

  let R = null, G = null;
  const techPic = (rid) => {
    const r = tuning.research[rid];
    if (rid === 'age2' || rid === 'age3') return pic[rid];
    const e = (r && r.effects && r.effects[0]) || {};
    return pic['tech_' + ({ atk: 'atk', armor: 'armor', range: 'range', gather: 'eco', hp: 'hp', regen: 'regen', speed: 'speed', sight: 'sight', aura: 'aura' }[e.stat] || 'eco')];
  };

  // 換一局要重做頭像（隊伍顏色、陣營不同）
  function bind(g, r) {
    G = g; R = r;
    for (const t in tuning.units) {
      const d = tuning.units[t];
      if (d.role === 'hero') pic[t] = `art/${d.art}.webp`;
      else { const s = R.getSpr(t, d.faction === 'mold' ? -1 : G.me); if (s) pic[t] = trimURL(s.c); }
    }
    for (const k in R.sp.B) pic['b_' + k] = trimURL(R.sp.B[k].c);
    for (const k of ['palm', 'cactus', 'dune']) pic['r_' + k] = (k === 'palm' ? R.sp.R.palm[2] : k === 'cactus' ? R.sp.R.cactus[6] : R.sp.R.dune[4]).c.toDataURL();
    const P = player(G);
    $('#c-hero') && ($('#c-hero').textContent = P.heroId ? tuning.units[unitId(P.faction, 'hero')].name : '英雄');
    $('#t-hero').textContent = P.faction !== 'mold' && tuning.units['hero_' + tuning.factions[P.faction].hero] ? tuning.units['hero_' + tuning.factions[P.faction].hero].name : '英雄';
    reset();
  }

  const info = $('#info'), cmds = $('#cmds'), tip = $('#tip');
  let infoSig = '', slots = [];
  const chipEls = { food: $('#c-food b'), wood: $('#c-wood b'), sand: $('#c-sand b'), pop: $('#c-pop b') };
  const lastRes = { food: -1, wood: -1, sand: -1 };

  function costHTML(cost, P, small = false) {
    if (!cost) return '';
    return Object.entries(cost).filter(([, v]) => v).map(([k, v]) => `<span class="${P && P.res[k] < v ? 'short' : ''}"><img src="${icons[k]}" width="${small ? 10 : 16}" height="${small ? 10 : 16}" alt="">${v}</span>`).join('');
  }

  // ---------- 資源列 ----------
  function updateTop() {
    const P = player(G);
    for (const k of ['food', 'wood', 'sand']) {
      const v = Math.floor(P.res[k]);
      if (v !== lastRes[k]) {
        if (lastRes[k] >= 0 && v > lastRes[k]) { const el = chipEls[k].parentElement; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); setTimeout(() => el.classList.remove('bump'), 180); }
        chipEls[k].textContent = v; lastRes[k] = v;
      }
    }
    chipEls.pop.textContent = `${P.pop}/${P.popCap}`;
    chipEls.pop.parentElement.classList.toggle('short', P.pop >= P.popCap);
    const idle = G.list.filter((e) => !e.dead && e.team === G.me && e.kind === 'unit' && tuning.units[e.type].role === 'worker' && !e.order).length;
    const ib = $('#c-idle'); ib.hidden = idle === 0; ib.querySelector('b').textContent = idle;
    const age = $('#age'); const an = tuning.ages[P.age - 1].name;
    if (age.textContent !== an) { age.textContent = an; age.className = 'age a' + P.age; }
    $('#clock').textContent = fmt(G.t);
    const w = $('#wave');
    const mold = G.players.find((Q) => Q.faction === 'mold' && !Q.defeated && foe(G, G.me, Q.i) && Q.ai && Q.ai.waves);
    if (mold) {
      const left = mold.ai.nextWave - G.t;
      w.textContent = mold.ai.wave ? `第 ${mold.ai.wave + 1} 波霉霉幫 ${fmt(left)}` : `霉霉幫第一波 ${fmt(left)}`;
      w.classList.toggle('soon', left < 25);
    } else {
      const foes = G.players.filter((Q) => foe(G, G.me, Q.i) && !Q.defeated && Q.faction !== 'mold');
      w.textContent = foes.length ? '對手：' + foes.map((Q) => tuning.factions[Q.faction].name + (Q.name ? '（' + Q.name + '）' : '')).join('、') : '';
      w.classList.remove('soon');
    }
    if (G.mission && G.mission.label) w.textContent = G.mission.label(G);
  }

  // ---------- 資訊卡 ----------
  function ownerTag(e) {
    if (e.kind === 'res') return '<span class="tag res">資源</span>';
    const Q = G.players[e.team];
    if (!Q) return '';
    const col = Q.faction === 'mold' ? '#8f67b8' : TEAM_COLORS[e.team % 4];
    const who = e.team === G.me ? '你的' : foe(G, G.me, e.team) ? (Q.faction === 'mold' ? '霉霉幫' : '對手') : '盟友';
    return `<span class="tag" style="--c:${col}">${who}・${esc(tuning.factions[Q.faction].name)}</span>`;
  }
  function nameOf(e) {
    if (e.kind === 'unit') return tuning.units[e.type].name;
    if (e.kind === 'building') return bname(tuning, G.players[e.team] ? G.players[e.team].faction : 'sand', e.type);
    return tuning.resources[e.type].name;
  }
  function picOf(e) {
    if (e.kind === 'unit') { const s = R.getSpr(e.type, e.team); return tuning.units[e.type].role === 'hero' ? pic[e.type] : (s && s.url) || (s && (s.url = trimURL(s.c))) || pic[e.type]; }
    if (e.kind === 'building') return pic['b_' + R.bKey(e)];
    return pic['r_' + e.type];
  }
  function statChips(e) {
    const d = tuning.units[e.type];
    const chips = [['攻擊', Math.round(atkOf(G, e) * 10) / 10], ['護甲', armorOf(G, e)], [d.range ? '射程' : '近戰', d.range ? Math.round(rangeOf(G, e)) : '—'], ['速度', Math.round(speedOf(G, e))], ['視野', Math.round(sightOf(G, e))]];
    return `<div class="stat">${chips.map(([a, b]) => `<span><i>${a}</i>${b}</span>`).join('')}</div>`;
  }

  function updateInfo(sel) {
    const ents = [...sel].map((id) => get(G, id)).filter(Boolean);
    const one = ents.length === 1 ? ents[0] : null;
    if (!ents.length) { infoSig = ''; overview(); return; }
    const sig = ents.map((e) => e.id).join(',') + '|' + (one ? infoDyn(one) : ents.map((e) => Math.ceil(e.hp / e.maxHp * 8)).join(''));
    if (sig === infoSig) { if (one) liveBars(one); return; }
    infoSig = sig; ov = null;
    info.className = '';
    if (!one) {
      const grid = ents.slice(0, 30).map((e) => {
        const k = e.hp / e.maxHp;
        return `<div class="gi ${k < 0.3 ? 'low' : k < 0.6 ? 'hurt' : ''}" data-id="${e.id}" title="${esc(nameOf(e))}"><img src="${picOf(e)}" alt=""><i style="width:calc(${(k * 100).toFixed(0)}% - 6px)"></i></div>`;
      }).join('');
      const counts = {};
      for (const e of ents) counts[nameOf(e)] = (counts[nameOf(e)] || 0) + 1;
      info.innerHTML = `<div class="meta"><h3>選了 ${ents.length} 個 <small>${Object.entries(counts).map(([n, c]) => esc(n) + '×' + c).join('、')}</small></h3><div class="grid">${grid}</div></div>`;
      return;
    }
    const e = one;
    const enemy = foe(G, G.me, e.team);
    let html = `<div class="pf ${enemy ? 'enemy' : ''} ${e.kind}"><img src="${picOf(e)}" alt=""></div><div class="meta"><h3>${esc(nameOf(e))} ${ownerTag(e)}</h3>`;
    if (e.kind === 'res') {
      const rk = e.res;
      const rate = tuning.gather[rk];
      html += `<div class="give"><img src="${icons[rk]}" alt="">採了得到<b>${RES_NAME[rk]}</b></div>`;
      html += `<div class="bar build"><i style="width:${e.amount / e.max * 100}%"></i><span>還剩 ${e.amount} / ${e.max}</span></div>`;
      const use = { wood: '蓋房子、訓練遠程小兵', food: '訓練所有小兵、升紀元', sand: '升紀元、重裝和快攻、防禦塔' }[rk];
      html += `<p class="desc">${use}都要用。一個工人每秒採 ${rate} 個，背滿 ${tuning.gather.carry} 個就送回主堡或倉庫。<br><b>${app.isTouch ? '先點工人，再點這裡' : '選工人後右鍵點這裡'}</b>就會開始採。</p>`;
    } else if (e.kind === 'unit') {
      const d = tuning.units[e.type];
      html += `<div class="bar ${enemy ? 'enemy' : ''}" data-hp><i style="width:${e.hp / e.maxHp * 100}%"></i><span>${Math.ceil(e.hp)} / ${e.maxHp}</span></div>`;
      html += statChips(e);
      const role = tuning.roleNames[d.role] || '';
      const ctr = tuning.counters[d.role];
      html += `<div class="rs"><p class="role">${role}${ctr ? '・' + ctr : ''}${d.bonusBuilding ? '・拆房子很快' : ''}</p>`;
      if (e.team === G.me) {
        let st = e.order ? STATUS[e.order.type] || '' : (d.role === 'worker' ? '閒著，派點事給我做吧' : '待命');
        if (e.carry && e.carry.n > 0) st += `・背著 ${e.carry.n} ${RES_NAME[e.carry.res]}`;
        if (d.role === 'hero') { const cd = skillCd(G, G.me); st += cd > 0 ? `・${d.skill.name} ${Math.ceil(cd)} 秒` : `・${d.skill.name}可以用（Q）`; }
        if (e.stunUntil > G.t) st = '暈眩中';
        html += `<div class="status ${!e.order && d.role === 'worker' ? 'warn' : ''}">${st}</div>`;
      }
      html += '</div>';
      html += `<p class="desc">${esc(d.desc)}${d.skill ? `<br><b>${esc(d.skill.name)}</b>：${esc(d.skill.desc)}` : ''}</p>`;
    } else {
      const d = tuning.buildings[e.type];
      const Q = G.players[e.team];
      html += `<div class="bar ${enemy ? 'enemy' : ''}" data-hp><i style="width:${e.hp / e.maxHp * 100}%"></i><span>${Math.ceil(e.hp)} / ${e.maxHp}</span></div>`;
      if (e.built < 1) html += `<div class="bar build" data-built><i style="width:${e.built * 100}%"></i><span>施工 ${Math.floor(e.built * 100)}%</span></div>${e.team === G.me ? `<div class="status">${G.list.some((u) => !u.dead && u.order && u.order.type === 'build' && u.order.id === e.id) ? '施工中' : '沒人在蓋：選工人右鍵點它'}</div>` : ''}`;
      else if (e.team === G.me && e.queue.length) {
        const q = e.queue[0];
        html += `<div class="queue">${e.queue.map((q, i) => `<div class="qi" data-q="${i}" title="點一下取消（退回資源）"><img src="${q.kind === 'unit' ? pic[q.id] : techPic(q.id)}" alt="">${i === 0 ? `<i data-qbar style="width:${q.t / q.total * 100}%"></i>` : ''}</div>`).join('')}</div>`;
        if (q.blocked) html += `<div class="status warn">人口滿了，先蓋小窩</div>`;
      } else if (e.type === 'hourglass' && Q && Q.wonderEnd > 0) html += `<div class="status">再守 ${Math.ceil(Q.wonderEnd - G.t)} 秒就贏了</div>`;
      else {
        const can = [];
        if (d.trains && Q && Q.faction !== 'mold') can.push('訓練：' + d.trains.map((s) => tuning.units[trainId(G, e.team, s)].name).join('、'));
        if (d.drop) can.push('可以放資源');
        if (d.pop) can.push('人口 +' + d.pop);
        if (d.atk) can.push('會攻擊靠近的敵人');
        html += `<p class="desc">${esc(d.desc)}${can.length ? '<br>' + can.join('・') : ''}</p>`;
      }
      if (e.team === G.me && e.type === 'tower' && Q.heroDeadAt >= 0) html += `<div class="status warn">${tuning.units[unitId(Q.faction, 'hero')].name}在休息，${Math.ceil(tuning.units[unitId(Q.faction, 'hero')].respawn - (G.t - Q.heroDeadAt))} 秒後回來</div>`;
    }
    html += '</div>';
    info.innerHTML = html;
  }
  function infoDyn(e) {
    if (e.kind === 'res') return e.amount;
    let s = Math.ceil(e.hp) + ':' + (e.order ? e.order.type : '') + ':' + (e.carry ? e.carry.n : '') + ':' + (e.stunUntil > G.t ? 1 : 0);
    const P = player(G);
    if (e.kind === 'building') s += ':' + e.queue.map((q) => q.id + (q.blocked ? 'b' : '')).join('.') + ':' + Math.floor(e.built * 100) + ':' + (P.heroDeadAt >= 0 ? Math.ceil(G.t) : '') + ':' + (G.players[e.team] && G.players[e.team].wonderEnd > 0 ? Math.ceil(G.t) : '');
    if (e.kind === 'unit' && tuning.units[e.type].role === 'hero') s += ':' + Math.ceil(skillCd(G, G.me));
    return s;
  }
  function liveBars(e) {
    if (e.kind === 'building' && e.queue && e.queue[0]) { const b = info.querySelector('[data-qbar]'); if (b) b.style.width = (e.queue[0].t / e.queue[0].total * 100) + '%'; }
  }

  // 資訊卡裡可以點的東西（多選的頭像、排隊中的項目、總覽的快捷鈕）。這一塊會跟著血量、排程重畫，
  // 所以滑鼠「按下」就算數；等「放開」才算的話，中間剛好重畫那一下會漏掉。手指點一下很快，照一般點擊處理
  function infoAct(ev) {
    const gi = ev.target.closest('.gi');
    if (gi) { app.selectOnly(+gi.dataset.id, ev.shiftKey); return true; }
    const qi = ev.target.closest('.qi');
    if (qi) { app.cancelQueue(+qi.dataset.q); return true; }
    const qk = ev.target.closest('[data-quick]');
    if (qk) { app.quick(qk.dataset.quick); return true; }
    return false;
  }
  let downAt = -1e9;
  info.addEventListener('pointerdown', (ev) => { if (ev.pointerType === 'mouse' && ev.button === 0 && infoAct(ev)) downAt = performance.now(); });
  info.addEventListener('click', (ev) => { if (performance.now() - downAt < 600) return; infoAct(ev); });

  // ---------- 沒選東西時：基地總覽 ----------
  // 以前這裡只有兩行說明字，下面一大塊是空的。改成「現在家裡什麼狀況」加上快捷鈕，新手不用自己滿地圖找工人
  let ov = null;
  const setT = (el, t) => { if (el.textContent !== t) el.textContent = t; };
  function jobOf(u) {
    const o = u.order;
    if (!o) return 'idle';
    if (o.type === 'build') return 'build';
    if (o.type === 'gather') { const t = get(G, o.id); return (t && (t.res || (t.kind === 'building' ? 'food' : ''))) || o.res || 'other'; }
    if (o.type === 'return') return o.res || (u.carry && u.carry.n > 0 && u.carry.res) || 'other';
    return 'other';
  }
  function overview() {
    const P = player(G), F = tuning.factions[P.faction];
    if (!F || P.faction === 'mold') { info.className = 'empty'; setT(info, app.isTouch ? '點一下任何東西：看它是什麼、能做什麼' : '左鍵點任何東西：看它是什麼、能做什麼'); ov = null; return; }
    if (!ov || ov.G !== G || !info.contains(ov.root)) {
      const wk = unitId(P.faction, 'worker'), sol = unitId(P.faction, 'melee'), hero = unitId(P.faction, 'hero');
      info.className = 'ov';
      info.innerHTML = `<div class="ov-root"><div class="ov-head"><h3></h3><span class="ov-tip">${app.isTouch ? '點一下任何東西看說明' : '左鍵點任何東西看說明・拖曳框選・右鍵下指令'}</span></div><div class="ov-row">`
        + `<button type="button" class="qk" data-quick="tower"><img src="${pic['b_tower_' + P.faction] || pic.b_tower || ''}" alt=""><span><b>${esc(bname(tuning, P.faction, 'tower'))}</b><small data-k="tower"></small></span></button>`
        + `<button type="button" class="qk" data-quick="workers"><img src="${pic[wk] || ''}" alt=""><span><b data-k="wn"></b><small data-k="jobs"></small></span></button>`
        + `<button type="button" class="qk warn" data-quick="idle" hidden><img src="${pic[wk] || ''}" alt=""><span><b data-k="idle"></b><small>點我一個一個找</small></span></button>`
        + `<button type="button" class="qk" data-quick="army"><img src="${pic[sol] || ''}" alt=""><span><b data-k="an"></b><small data-k="army"></small></span></button>`
        + `<button type="button" class="qk" data-quick="hero"><img src="${pic[hero] || ''}" alt=""><span><b>${esc(tuning.units[hero] ? tuning.units[hero].name : '英雄')}</b><small data-k="hero"></small></span></button>`
        + `</div></div>`;
      ov = { G, root: info.firstElementChild, h: info.querySelector('h3'), idleBtn: info.querySelector('[data-quick="idle"]'), heroBtn: info.querySelector('[data-quick="hero"]'), armyBtn: info.querySelector('[data-quick="army"]') };
      for (const el of info.querySelectorAll('[data-k]')) ov[el.dataset.k] = el;
    }
    const mine = G.list.filter((e) => !e.dead && e.team === G.me);
    const units = mine.filter((e) => e.kind === 'unit');
    const workers = units.filter((u) => tuning.units[u.type].role === 'worker');
    const army = units.filter((u) => tuning.units[u.type].role !== 'worker' && tuning.units[u.type].role !== 'hero');
    const jobs = { food: 0, wood: 0, sand: 0, build: 0, idle: 0, other: 0 };
    for (const w of workers) jobs[jobOf(w)]++;
    setT(ov.h, `${F.name}・${tuning.ages[P.age - 1].name}`);
    const tw = mine.find((e) => e.kind === 'building' && e.type === 'tower');
    const q = tw && tw.queue && tw.queue[0];
    setT(ov.tower, !tw ? '沒有主堡了' : q ? (q.kind === 'unit' ? '訓練中：' + tuning.units[q.id].name : '研究中：' + tuning.research[q.id].name) : '閒著，可以練工人');
    setT(ov.wn, `工人 ${workers.length}`);
    setT(ov.jobs, workers.length ? ['food', 'wood', 'sand'].map((k) => `${RES_NAME[k]}\u00a0${jobs[k]}`).join('・\u200b') + (jobs.build ? `・\u200b蓋房子\u00a0${jobs.build}` : '') : '一個都沒有，快到主堡練');
    ov.idleBtn.hidden = jobs.idle === 0;
    setT(ov.idle, `閒著 ${jobs.idle}`);
    setT(ov.an, `隊伍 ${army.length}`);
    setT(ov.army, army.length ? (army.some((u) => u.order && (u.order.type === 'attack' || u.order.type === 'amove')) ? '出動中' : '待命') : '還沒有小兵，蓋營房來練');
    const h = get(G, P.heroId);
    const cd = h ? skillCd(G, G.me) : 0;
    setT(ov.hero, h ? (h.hp < h.maxHp * 0.4 ? '血很少，快回家' : cd > 0 ? '技能冷卻中' : '技能可以用') : '休息中，等一下回來');
    ov.heroBtn.classList.toggle('warn', !!h && h.hp < h.maxHp * 0.4);
    ov.heroBtn.classList.toggle('off', !h);
    ov.armyBtn.classList.toggle('off', !army.length);
  }

  // ---------- 指令按鈕 ----------
  function slotsFor(sel) {
    const P = player(G);
    const ents = [...sel].map((id) => get(G, id)).filter((e) => e && e.team === G.me);
    const units = ents.filter((e) => e.kind === 'unit');
    const out = new Array(12).fill(null);
    if (units.length) {
      const workers = units.filter((u) => tuning.units[u.type].role === 'worker');
      const hero = units.find((u) => tuning.units[u.type].role === 'hero');
      if (workers.length) {
        ['house', 'barracks', 'storage', 'farm', 'castle', 'hourglass'].forEach((b, i) => {
          const d = tuning.buildings[b];
          out[i] = { kind: 'build', id: b, img: pic['b_' + b], name: '蓋' + d.name, cost: d.cost, time: d.time, desc: d.desc, why: whyCant(G, G.me, 'building', b), lock: d.age > P.age };
        });
        out[7] = { kind: 'stop', img: pic.stop, name: '停止', desc: '停下手邊的事。' };
      } else {
        if (hero) {
          const cd = skillCd(G, G.me);
          const sk = tuning.units[hero.type].skill;
          out[0] = { kind: 'skill', img: pic[sk.kind] || pic.skill, name: sk.name, desc: sk.desc + ` 冷卻 ${sk.cd} 秒。`, why: cd > 0 ? `冷卻中（${Math.ceil(cd)} 秒）` : '', cd: cd / sk.cd };
        }
        out[4] = { kind: 'amove', img: pic.amove, name: '攻擊前進', desc: '往那邊走，路上看到敵人就打。（A 後左鍵點地面）' };
        out[5] = { kind: 'stop', img: pic.stop, name: '停止', desc: '原地停下。' };
      }
      return out;
    }
    const bs = ents.filter((e) => e.kind === 'building' && e.built >= 1);
    if (bs.length && bs.every((b) => b.type === bs[0].type)) {
      const b = bs[0], d = tuning.buildings[b.type];
      (d.trains || []).forEach((slot, i) => {
        const t = trainId(G, G.me, slot), ud = tuning.units[t];
        out[i] = { kind: 'train', id: slot, img: pic[t], name: '訓練' + ud.name, cost: ud.cost, time: ud.time, desc: ud.desc + (tuning.counters[ud.role] ? `（${tuning.counters[ud.role]}）` : ''), why: whyCant(G, G.me, 'unit', t), lock: ud.age > P.age };
      });
      const busy = (rid) => G.list.some((e) => !e.dead && e.team === G.me && e.queue && e.queue.some((q) => q.id === rid));
      if (b.type === 'tower') {
        const rid = P.age === 1 ? 'age2' : P.age === 2 ? 'age3' : null;
        if (rid) {
          const { cost, time } = researchCost(G, rid);
          out[1] = { kind: 'research', id: rid, img: pic[rid], name: tuning.research[rid].name, cost, time, desc: tuning.research[rid].desc, why: busy(rid) ? '正在升級中' : whyCant(G, G.me, 'research', rid) };
        }
        const eco = researchId(G, G.me, 'eco');
        if (eco && !P.done[eco]) { const r = tuning.research[eco]; out[2] = { kind: 'research', id: 'eco', img: techPic(eco), name: r.name, cost: r.cost, time: r.time, desc: r.desc, why: busy(eco) ? '研究中' : whyCant(G, G.me, 'research', eco), lock: r.age > P.age }; }
      }
      if (b.type === 'barracks') ['tech1', 'tech2', 'tech3'].forEach((slot, i) => {
        const rid = researchId(G, G.me, slot); if (!rid || P.done[rid]) return;
        const r = tuning.research[rid];
        out[4 + i] = { kind: 'research', id: slot, img: techPic(rid), name: r.name, cost: r.cost, time: r.time, desc: r.desc, why: busy(rid) ? '研究中' : whyCant(G, G.me, 'research', rid), lock: r.age > P.age };
      });
      if (d.trains) out[11] = { kind: 'rally', img: pic.rallyFlag, name: '集結點', desc: '新訓練的小兵會走去那裡。也可以直接右鍵點地面設定。點資源，新工人會直接去採。' };
    }
    return out;
  }

  // 12 顆按鈕只做一次，之後原地改內容。以前每次資源或冷卻變了就整排重畫（中盤大約每 1.5 秒一次），
  // 滑鼠「按下」到「放開」之間按鈕要是被換成新的一顆，瀏覽器不會送出點擊，玩家會覺得「有時候點了沒反應」
  const cbs = [];
  cmds.innerHTML = '';
  for (let i = 0; i < 12; i++) {
    const el = document.createElement('button');
    el.type = 'button'; el.className = 'cb empty'; el.dataset.i = i; el.tabIndex = -1;
    cmds.appendChild(el); cbs.push({ el, sig: '-', cd: null });
  }
  function updateCmds(sel, mode) {
    const s = slotsFor(sel);
    slots = s;
    s.forEach((x, i) => {
      const c = cbs[i];
      const on = !!x && !!mode && ((mode.type === 'build' && mode.b === x.id) || mode.type === x.kind);
      const sig = x ? [x.kind, x.id, x.img, x.why ? 'n' : '', x.lock ? 'l' : '', on ? 'on' : '', x.cost ? JSON.stringify(x.cost) : ''].join('|') : '-';
      if (sig !== c.sig) {
        c.sig = sig; c.cdK = -1;
        const press = c.el.classList.contains('press');
        if (!x) { c.el.className = 'cb empty'; c.el.innerHTML = ''; c.el.removeAttribute('aria-label'); c.cd = null; }
        else {
          c.el.className = `cb${x.why ? ' no' : ''}${x.lock ? ' lock' : ''}${on ? ' on' : ''}${press ? ' press' : ''}`;
          c.el.setAttribute('aria-label', x.name);
          c.el.innerHTML = `<span class="k">${KEYS[i]}</span><img src="${x.img}" alt="">${x.cost ? `<span class="cost">${costHTML(x.cost, null, true)}</span>` : ''}<span class="cd" hidden></span>`;
          c.cd = c.el.querySelector('.cd');
        }
      }
      // 冷卻遮罩：原地改高度
      if (x && c.cd) { const k = x.cd > 0 ? Math.ceil(x.cd * 40) / 40 : 0; if (k !== c.cdK) { c.cdK = k; c.cd.hidden = !k; if (k) c.cd.style.transform = `scaleY(${k})`; } }
    });
    // 一格都沒有（沒選東西、選到資源或對手）就整塊收起來，不留一個空盒子
    const none = s.every((x) => !x);
    cmds.classList.toggle('none', none); cmds.parentElement.classList.toggle('nocmd', none);
    // 滑鼠停著的那一格內容換了，說明也跟著換
    if (tipEl && !tip.hidden) { const x = slots[+tipEl.dataset.i]; const k = x ? x.kind + x.id + (x.why || '') : ''; if (k !== tipKey) showTip(x, tipEl); }
  }

  let tipEl = null, tipKey = '';
  function showTip(x, el) {
    if (!x) { tip.hidden = true; tipEl = null; return; }
    tipEl = el; tipKey = x.kind + x.id + (x.why || '');
    const P = player(G);
    tip.innerHTML = `<b>${esc(x.name)}</b>${x.cost ? `<div class="c">${costHTML(x.cost, P)}${x.time ? `<span>⏱ ${x.time} 秒</span>` : ''}</div>` : ''}${x.why ? `<div class="why">${esc(x.why)}</div>` : ''}<p>${esc(x.desc || '')}</p>`;
    tip.hidden = false;
    const r = el.getBoundingClientRect();
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    tip.style.left = Math.max(8, Math.min(innerWidth - tw - 8, r.left + r.width / 2 - tw / 2)) + 'px';
    tip.style.top = Math.max(8, r.top - th - 10) + 'px';
  }
  cmds.addEventListener('pointerover', (ev) => { const b = ev.target.closest('.cb'); if (b && ev.pointerType === 'mouse') showTip(slots[+b.dataset.i], b); });
  cmds.addEventListener('pointerout', (ev) => { if (!ev.relatedTarget || !cmds.contains(ev.relatedTarget)) { tip.hidden = true; tipEl = null; } });
  cmds.addEventListener('click', (ev) => { const b = ev.target.closest('.cb'); if (b && slots[+b.dataset.i]) app.runSlot(slots[+b.dataset.i]); });

  function pressKey(k) {
    const i = KEYS.indexOf(k.toUpperCase());
    if (i < 0 || !slots[i]) return false;
    const el = cmds.querySelector(`[data-i="${i}"]`);
    if (el) { el.classList.add('press'); setTimeout(() => el.classList.remove('press'), 120); }
    app.runSlot(slots[i]);
    return true;
  }

  // ---------- 滑鼠停留的名牌 ----------
  const hoverTag = $('#hovertag');
  function updateHover(id, sx, sy) {
    const e = id && get(G, id);
    if (!e || app.isTouch) { hoverTag.hidden = true; return; }
    let sub = '';
    if (e.kind === 'res') sub = `${RES_NAME[e.res]} ${e.amount}`;
    else if (e.kind === 'unit') sub = (tuning.roleNames[tuning.units[e.type].role] || '');
    else sub = e.built < 1 ? '施工中' : '';
    const who = e.kind === 'res' ? '' : e.team === G.me ? '' : foe(G, G.me, e.team) ? '敵・' : '盟・';
    hoverTag.innerHTML = `<b>${who}${esc(nameOf(e))}</b>${sub ? `<span>${esc(sub)}</span>` : ''}`;
    hoverTag.className = e.kind === 'res' ? 'res' : foe(G, G.me, e.team) ? 'foe' : '';
    hoverTag.hidden = false;
    hoverTag.style.transform = `translate(${Math.round(sx + 16)}px, ${Math.round(sy + 18)}px)`;
  }

  // ---------- 通知 ----------
  const toasts = $('#toasts');
  const who = { sasa: 'art/sasa.webp', great: 'art/sasa_great.webp', think: 'art/sasa_think.webp', cry: 'art/sasa_cry.webp', dang: 'art/dangdang.webp', hulu: 'art/hulu.webp', guadi: 'art/guadi.webp', gaga: 'art/gaga.webp' };
  let lastToast = {};
  function toast(text, kind = '', face = 'sasa', key = text, gap = 4) {
    const now = performance.now();
    if (now - (lastToast[key] || 0) < gap * 1000) return;
    lastToast[key] = now;
    const el = document.createElement('div');
    el.className = 'toast ' + kind;
    el.innerHTML = `${face ? `<img src="${who[face] || pic[face] || face}" alt="">` : ''}<span></span>`;
    el.querySelector('span').textContent = text;
    toasts.appendChild(el);
    while (toasts.children.length > 2) toasts.firstChild.remove();
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 360); }, kind === 'warn' ? 3800 : 3000);
  }

  function reset() { infoSig = ''; ov = null; lastRes.food = lastRes.wood = lastRes.sand = -1; toasts.innerHTML = ''; lastToast = {}; tip.hidden = true; hoverTag.hidden = true; }

  return {
    bind,
    update(sel, mode) { if (!G) return; updateTop(); updateInfo(sel); updateCmds(sel, mode); },
    updateHover, pressKey, toast, slotsFor, pic, icons, costHTML, reset,
  };
}

export function fmt(s) { s = Math.max(0, Math.floor(s)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }

// ---------- 圖鑑（標題畫面、暫停都能開） ----------
export function buildCodex(tuning, el, artBase = 'art/') {
  const towers = { sand: null, forest: kiln(), pond: pavilion(), wind: windmill() };
  const tabs = PLAY_FACTIONS.map((f) => `<button type="button" data-f="${f}" style="--c:${tuning.factions[f].color}">${esc(tuning.factions[f].name)}</button>`).join('') + `<button type="button" data-f="mold" style="--c:#8f67b8">霉霉幫</button><button type="button" data-f="res" style="--c:#d99a2b">資源</button>`;
  el.innerHTML = `<div class="card codex"><div class="cx-head"><h2>圖鑑</h2><button type="button" class="btn ghost" data-close>關閉</button></div><div class="cx-tabs">${tabs}</div><div class="cx-body"></div></div>`;
  const body = el.querySelector('.cx-body');
  const unitCard = (id, img) => {
    const d = tuning.units[id];
    const cost = d.cost ? Object.entries(d.cost).map(([k, v]) => `${RES_NAME[k]} ${v}`).join('・') : '';
    return `<div class="cx-u"><img src="${img}" alt=""><div><b>${esc(d.name)}</b> <small>${tuning.roleNames[d.role] || ''}${d.age > 1 ? '・' + tuning.ages[d.age - 1].name : ''}</small><p>${esc(d.desc)}</p><p class="cx-n">血 ${d.hp}・攻 ${d.atk}・甲 ${d.armor}${d.range ? '・射程 ' + d.range : ''}・速 ${d.speed}${cost ? '・' + cost : ''}${tuning.counters[d.role] ? '・' + tuning.counters[d.role] : ''}</p>${d.skill ? `<p class="cx-sk"><b>${esc(d.skill.name)}</b>：${esc(d.skill.desc)}</p>` : ''}</div></div>`;
  };
  function show(f) {
    el.querySelectorAll('.cx-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.f === f));
    if (f === 'res') {
      const rows = [['palm', 'wood', '棕櫚樹', '砍了是木頭：蓋房子、訓練遠程小兵。'], ['cactus', 'food', '仙人掌果叢', '採了是果子：每種小兵都要，升紀元也要。採完可以蓋果園。'], ['dune', 'sand', '金沙堆', '挖了是金沙：升紀元、重裝、快攻、防禦塔。']];
      body.innerHTML = `<p class="cx-lead">工人右鍵點資源就會去採，背滿 10 個送回主堡或倉庫。地上的小牌子寫著那一群資源是什麼、還剩多少。</p>` + rows.map(([k, r, n, d]) => `<div class="cx-u"><img src="${iconCanvas(r, 40).toDataURL()}" alt=""><div><b>${n}</b> <small>${RES_NAME[r]}</small><p>${d}</p></div></div>`).join('');
      return;
    }
    if (f === 'mold') {
      body.innerHTML = `<p class="cx-lead">${esc(tuning.factions.mold.desc)}</p>` + ['blob', 'shroom', 'golem'].map((id) => unitCard(id, el._moldPic ? el._moldPic[id] : '')).join('');
      return;
    }
    const F = tuning.factions[f];
    const hero = tuning.units['hero_' + F.hero];
    let h = `<p class="cx-lead"><b>${esc(F.name)}</b>（${esc(F.tag)}）${esc(F.desc)}</p>`;
    h += unitCard('hero_' + F.hero, artBase + hero.art + '.webp');
    for (const role of ROLES) h += unitCard(f + '_' + role, minion(F.body, role, F.color).c.toDataURL());
    const techs = ['eco', 'tech1', 'tech2', 'tech3'].map((s) => techFor(tuning, f, s)).filter(Boolean);
    h += `<h4>科技樹</h4><div class="cx-tree"><div class="cx-age"><b>${tuning.ages[0].name}</b>${techs.filter((r) => tuning.research[r].age === 1).map((r) => `<span>${esc(tuning.research[r].name)}<small>${esc(tuning.research[r].desc)}</small></span>`).join('')}</div><div class="cx-age"><b>${tuning.ages[1].name}</b><span>重裝、快攻、防禦塔</span>${techs.filter((r) => tuning.research[r].age === 2).map((r) => `<span>${esc(tuning.research[r].name)}<small>${esc(tuning.research[r].desc)}</small></span>`).join('')}</div><div class="cx-age"><b>${tuning.ages[2].name}</b><span>奇觀大沙漏、英雄技能 +30%</span></div></div>`;
    if (towers[f]) h += `<div class="cx-u"><img src="${towers[f].c.toDataURL()}" alt="" class="tall"><div><b>${esc(F.bnames.tower)}</b> <small>主堡</small><p>${esc(tuning.buildings.tower.desc)}</p></div></div>`;
    body.innerHTML = h;
  }
  el.querySelector('.cx-tabs').addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (b) show(b.dataset.f); });
  el.querySelector('[data-close]').addEventListener('click', () => { el.hidden = true; });
  el.addEventListener('click', (ev) => { if (ev.target === el) el.hidden = true; });
  return { open(f = 'sand', moldPic) { if (moldPic) el._moldPic = moldPic; el.hidden = false; show(f); } };
}
