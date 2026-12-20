// 介面：資源列、選取資訊、指令按鈕、提示框、通知、任務
import { whyCant, canAfford, get, rangeOf, atkOf, armorOf } from './sim.js';
import { iconCanvas } from './sprites.js';

const KEYS = ['Q', 'W', 'E', 'R', 'A', 'S', 'D', 'F', 'Z', 'X', 'C', 'V'];
const STATUS = { move: '移動中', amove: '攻擊前進', attack: '戰鬥中', gather: '採集中', return: '運回資源', build: '蓋房子' };
const $ = (s) => document.querySelector(s);

export function createUI(app) {
  const { tuning, R } = app;
  const icons = {};
  for (const k of ['food', 'wood', 'sand', 'pop']) icons[k] = iconCanvas(k, 24).toDataURL();
  document.querySelectorAll('.ic[data-ic]').forEach((el) => { el.style.backgroundImage = `url(${icons[el.dataset.ic]})`; });

  // 單位、建築的頭像圖
  const pic = {};
  const unitArt = { worker: 'mimi', spiky: 'lili', frog: 'guadi', bear: 'hulu', magpie: 'gaga', hero: 'sasa' };
  for (const [t, a] of Object.entries(unitArt)) pic[t] = `art/${a}.webp`;
  const sp = R.sp;
  for (const t of ['blob', 'shroom', 'golem']) pic[t] = sp.U[t].c.toDataURL();
  for (const t in sp.B) pic['b_' + t] = sp.B[t].c.toDataURL();
  pic.r_palm = sp.R.palm[2].c.toDataURL(); pic.r_cactus = sp.R.cactus[6].c.toDataURL(); pic.r_dune = sp.R.dune[4].c.toDataURL();
  pic.amove = svgIcon('<path d="M6 26 L22 10 M22 10 L14 10 M22 10 L22 18" stroke="#3d2b22" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="23" cy="9" r="5" fill="#e4574a" stroke="#3d2b22" stroke-width="2"/>');
  pic.stop = svgIcon('<rect x="7" y="7" width="18" height="18" rx="5" fill="#e4574a" stroke="#3d2b22" stroke-width="3"/>');
  pic.skill = svgIcon('<path d="M16 5 C 26 5, 28 18, 18 20 C 10 22, 10 13, 16 13 C 20 13, 20 17, 17 17" stroke="#c98f3a" stroke-width="3.5" fill="none" stroke-linecap="round"/><circle cx="8" cy="24" r="2.5" fill="#f2bd4e"/><circle cx="24" cy="25" r="2" fill="#f2bd4e"/>');
  pic.age2 = svgIcon('<path d="M10 5h12M10 27h12M11 6c0 7 10 7 10 10s-10 3-10 10M21 6c0 7-10 7-10 10s10 3 10 10" stroke="#3d2b22" stroke-width="2.6" fill="#bfe3ff" stroke-linejoin="round"/>');
  pic.age3 = svgIcon('<path d="M10 5h12M10 27h12M11 6c0 7 10 7 10 10s-10 3-10 10M21 6c0 7-10 7-10 10s10 3 10 10" stroke="#3d2b22" stroke-width="2.6" fill="#ffe39a" stroke-linejoin="round"/><path d="M24 4l1.2 2.6 2.8.4-2 2 .5 2.8-2.5-1.3-2.5 1.3.5-2.8-2-2 2.8-.4z" fill="#fff" stroke="#3d2b22" stroke-width="1"/>');
  pic.spikes = svgIcon('<path d="M6 24 L16 6 L26 24 Z" fill="#e8c98c" stroke="#3d2b22" stroke-width="2.6" stroke-linejoin="round"/><path d="M11 24 L16 13 L21 24" fill="#c99d63" stroke="#3d2b22" stroke-width="2" stroke-linejoin="round"/>');
  pic.shell = svgIcon('<path d="M16 4 C 26 8, 26 20, 16 28 C 6 20, 6 8, 16 4 Z" fill="#9fd3c8" stroke="#3d2b22" stroke-width="2.8"/><path d="M16 8 V24 M10 13 H22" stroke="#3d2b22" stroke-width="1.8"/>');
  pic.longshot = svgIcon('<circle cx="10" cy="20" r="5" fill="#bfe9ff" stroke="#3d2b22" stroke-width="2.2"/><circle cx="20" cy="13" r="4" fill="#bfe9ff" stroke="#3d2b22" stroke-width="2"/><circle cx="27" cy="7" r="3" fill="#bfe9ff" stroke="#3d2b22" stroke-width="1.8"/>');
  function svgIcon(body) { return 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${body}</svg>`); }

  const info = $('#info'), cmds = $('#cmds'), tip = $('#tip');
  let infoSig = '', cmdSig = '', slots = [];
  const chipEls = { food: $('#c-food b'), wood: $('#c-wood b'), sand: $('#c-sand b'), pop: $('#c-pop b') };
  const lastRes = { food: -1, wood: -1, sand: -1 };

  function costHTML(cost, G, small = false) {
    if (!cost) return '';
    return Object.entries(cost).filter(([, v]) => v).map(([k, v]) => `<span class="${G && G.res[k] < v ? 'short' : ''}"><img src="${icons[k]}" width="${small ? 10 : 16}" height="${small ? 10 : 16}" alt="">${v}</span>`).join('');
  }

  // ---------- 資源列 ----------
  function updateTop(G) {
    for (const k of ['food', 'wood', 'sand']) {
      const v = Math.floor(G.res[k]);
      if (v !== lastRes[k]) {
        if (lastRes[k] >= 0 && v > lastRes[k]) { const el = chipEls[k].parentElement; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); setTimeout(() => el.classList.remove('bump'), 180); }
        chipEls[k].textContent = v; lastRes[k] = v;
      }
    }
    chipEls.pop.textContent = `${G.pop}/${G.popCap}`;
    chipEls.pop.parentElement.classList.toggle('short', G.pop >= G.popCap);
    const idle = G.list.filter((e) => !e.dead && e.team === 0 && e.type === 'worker' && !e.order).length;
    const ib = $('#c-idle'); ib.hidden = idle === 0; ib.querySelector('b').textContent = idle;
    const age = $('#age'); const an = tuning.ages[G.age - 1].name;
    if (age.textContent !== an) { age.textContent = an; age.className = 'age a' + G.age; }
    $('#clock').textContent = fmt(G.t);
    const w = $('#wave');
    const left = G.ai.nextWave - G.t;
    const nestAlive = G.list.some((e) => !e.dead && e.type === 'nest');
    w.textContent = nestAlive ? (G.ai.wave ? `第 ${G.ai.wave + 1} 波霉霉幫 ${fmt(left)}` : `霉霉幫第一波 ${fmt(left)}`) : '';
    w.classList.toggle('soon', left < 25);
  }

  // ---------- 選取資訊 ----------
  function updateInfo(G, sel) {
    const ents = [...sel].map((id) => get(G, id)).filter(Boolean);
    const one = ents.length === 1 ? ents[0] : null;
    const sig = ents.map((e) => e.id).join(',') + '|' + (one ? infoDyn(G, one) : ents.map((e) => Math.ceil(e.hp / e.maxHp * 8)).join(''));
    if (sig === infoSig) { if (one) liveBars(G, one); return; }
    infoSig = sig;
    if (!ents.length) {
      info.className = 'empty';
      info.innerHTML = '左鍵點選、拖曳框選；右鍵下指令';
      return;
    }
    info.className = '';
    if (!one) {
      // 多選：小頭像格子
      const grid = ents.slice(0, 30).map((e) => {
        const k = e.hp / e.maxHp;
        return `<div class="gi ${k < 0.3 ? 'low' : k < 0.6 ? 'hurt' : ''}" data-id="${e.id}" title="${nameOf(e)}"><img src="${picOf(e)}" alt=""><i style="width:calc(${(k * 100).toFixed(0)}% - 6px)"></i></div>`;
      }).join('');
      const counts = {};
      for (const e of ents) counts[nameOf(e)] = (counts[nameOf(e)] || 0) + 1;
      info.innerHTML = `<div class="meta"><h3>${ents.length} 位朋友 <small>${Object.entries(counts).map(([n, c]) => n + '×' + c).join('、')}</small></h3><div class="grid">${grid}</div></div>`;
      return;
    }
    const e = one;
    let html = `<div class="pf ${e.team === 1 ? 'enemy' : ''}"><img src="${picOf(e)}" alt=""></div><div class="meta"><h3>${nameOf(e)}${subOf(G, e)}</h3>`;
    if (e.kind === 'res') {
      html += `<div class="bar build"><i style="width:${e.amount / e.max * 100}%"></i><span>${e.amount} / ${e.max}</span></div>`;
      html += `<p class="desc">${{ palm: '砍了是木頭。蓋房子、訓練水槍蛙都要用。', cactus: '採了是果子。訓練朋友和升紀元的主要資源。', dune: '挖了是金沙。升紀元、高級兵種和沙堡塔要用。' }[e.type]}</p>`;
    } else {
      html += `<div class="bar ${e.team === 1 ? 'enemy' : ''}" data-hp><i style="width:${e.hp / e.maxHp * 100}%"></i><span>${Math.ceil(e.hp)} / ${e.maxHp}</span></div>`;
      if (e.kind === 'unit') {
        const d = tuning.units[e.type];
        html += `<div class="stat"><span>攻擊 ${atkOf(G, e)}</span><span>護甲 ${armorOf(G, e)}</span><span>${d.range ? '射程 ' + rangeOf(G, e) : '近戰'}</span><span>速度 ${d.speed}</span></div>`;
        if (e.team === 0) {
          let st = e.order ? STATUS[e.order.type] || '' : (e.type === 'worker' ? '閒著，派點事給我做吧' : '待命');
          if (e.carry && e.carry.n > 0) st += `・背著 ${e.carry.n} ${{ food: '果子', wood: '木頭', sand: '金沙' }[e.carry.res]}`;
          if (e.type === 'hero') { const cd = Math.max(0, G.skillReadyAt - G.t); st += cd > 0 ? `・旋風 ${Math.ceil(cd)} 秒` : '・旋風可以用（Q）'; }
          html += `<div class="status ${!e.order && e.type === 'worker' ? 'warn' : ''}">${st}</div>`;
        }
        html += `<p class="desc">${d.desc}</p>`;
      } else {
        const d = tuning.buildings[e.type];
        if (e.built < 1) html += `<div class="bar build" data-built><i style="width:${e.built * 100}%"></i><span>施工 ${Math.floor(e.built * 100)}%</span></div><div class="status">${G.list.some((u) => !u.dead && u.order && u.order.type === 'build' && u.order.id === e.id) ? '施工中' : '沒人在蓋：選倉鼠工右鍵點它'}</div>`;
        else if (e.team === 0 && e.queue.length) {
          const q = e.queue[0];
          html += `<div class="queue">${e.queue.map((q, i) => `<div class="qi" data-q="${i}" title="點一下取消（退回資源）"><img src="${q.kind === 'unit' ? pic[q.id] : pic[q.id] || ''}" alt="">${i === 0 ? `<i data-qbar style="width:${q.t / q.total * 100}%"></i>` : ''}</div>`).join('')}</div>`;
          if (q.blocked) html += `<div class="status warn">人口滿了，先蓋小窩</div>`;
        } else if (e.type === 'hourglass' && G.wonderEnd > 0) html += `<div class="status">再守 ${Math.ceil(G.wonderEnd - G.t)} 秒，時間就會重新流動</div>`;
        else html += `<p class="desc">${d.desc}</p>`;
        if (e.team === 0 && e.type === 'tower' && G.heroDeadAt >= 0) html += `<div class="status warn">沙沙在塔裡休息，${Math.ceil(tuning.units.hero.respawn - (G.t - G.heroDeadAt))} 秒後回來</div>`;
      }
    }
    html += '</div>';
    info.innerHTML = html;
  }
  function infoDyn(G, e) {
    if (e.kind === 'res') return e.amount;
    let s = Math.ceil(e.hp) + ':' + (e.order ? e.order.type : '') + ':' + (e.carry ? e.carry.n : '');
    if (e.kind === 'building') s += ':' + e.queue.map((q) => q.id + (q.blocked ? 'b' : '')).join('.') + ':' + Math.floor(e.built * 100) + ':' + (G.heroDeadAt >= 0 ? Math.ceil(G.t) : '') + ':' + (G.wonderEnd > 0 ? Math.ceil(G.t) : '');
    if (e.type === 'hero') s += ':' + Math.ceil(G.skillReadyAt - G.t);
    return s;
  }
  function liveBars(G, e) {
    if (e.kind === 'building' && e.queue && e.queue[0]) { const b = info.querySelector('[data-qbar]'); if (b) b.style.width = (e.queue[0].t / e.queue[0].total * 100) + '%'; }
  }
  function nameOf(e) { return e.kind === 'unit' ? tuning.units[e.type].name : e.kind === 'building' ? tuning.buildings[e.type].name : tuning.resources[e.type].name; }
  function subOf(G, e) {
    if (e.kind === 'unit' && e.type !== 'hero') return e.team === 1 ? '<small>霉霉幫</small>' : '';
    if (e.type === 'hero') return '<small>英雄・沙丘鎮的夜貓子</small>';
    return '';
  }
  function picOf(e) { return e.kind === 'unit' ? pic[e.type] : e.kind === 'building' ? pic['b_' + e.type] : pic['r_' + e.type]; }

  info.addEventListener('click', (ev) => {
    const gi = ev.target.closest('.gi');
    if (gi) { app.selectOnly(+gi.dataset.id, ev.shiftKey); return; }
    const qi = ev.target.closest('.qi');
    if (qi) app.cancelQueue(+qi.dataset.q);
  });

  // ---------- 指令按鈕 ----------
  function slotsFor(G, sel) {
    const ents = [...sel].map((id) => get(G, id)).filter((e) => e && e.team === 0);
    const units = ents.filter((e) => e.kind === 'unit');
    const out = new Array(12).fill(null);
    if (units.length) {
      const workers = units.filter((u) => u.type === 'worker');
      const hasHero = units.some((u) => u.type === 'hero');
      if (workers.length) {
        const list = ['house', 'barracks', 'storage', 'farm', 'castle', 'hourglass'];
        list.forEach((b, i) => {
          const d = tuning.buildings[b];
          const why = whyCant(G, 'building', b);
          out[i] = { kind: 'build', id: b, img: pic['b_' + b], name: '蓋' + d.name, cost: d.cost, time: d.time, desc: d.desc, why, lock: d.age > G.age };
        });
        out[7] = { kind: 'stop', img: pic.stop, name: '停止', desc: '停下手邊的事。' };
      } else {
        if (hasHero) {
          const cd = Math.max(0, G.skillReadyAt - G.t);
          const sk = tuning.units.hero.skill;
          out[0] = { kind: 'skill', img: pic.skill, name: sk.name, desc: `沙沙原地轉一圈沙浴，周圍的霉霉幫受到 ${sk.dmg} 傷害並被推開、變慢。冷卻 ${sk.cd} 秒。`, why: cd > 0 ? `冷卻中（${Math.ceil(cd)} 秒）` : '', cd: cd / sk.cd };
        }
        out[4] = { kind: 'amove', img: pic.amove, name: '攻擊前進', desc: '往那邊走，路上看到霉霉幫就打。（A 後左鍵點地面）' };
        out[5] = { kind: 'stop', img: pic.stop, name: '停止', desc: '原地停下。' };
      }
      return out;
    }
    const bs = ents.filter((e) => e.kind === 'building' && e.built >= 1);
    if (bs.length && bs.every((b) => b.type === bs[0].type)) {
      const b = bs[0], d = tuning.buildings[b.type];
      (d.trains || []).forEach((t, i) => {
        if (t === 'hero') return;
        const ud = tuning.units[t];
        out[i] = { kind: 'train', id: t, img: pic[t], name: '訓練' + ud.name, cost: ud.cost, time: ud.time, desc: ud.desc, why: whyCant(G, 'unit', t), lock: ud.age > G.age };
      });
      if (b.type === 'tower') {
        const rid = G.age === 1 ? 'age2' : G.age === 2 ? 'age3' : null;
        if (rid) {
          const ad = tuning.ages[G.age];
          const busy = G.list.some((e) => !e.dead && e.queue && e.queue.some((q) => q.id === rid));
          out[1] = { kind: 'research', id: rid, img: pic[rid], name: tuning.research[rid].name, cost: ad.cost, time: ad.time, desc: tuning.research[rid].desc, why: busy ? '正在升級中' : whyCant(G, 'research', rid) };
        }
      }
      (d.research || []).forEach((r, i) => {
        const rd = tuning.research[r];
        const busy = G.list.some((e) => !e.dead && e.queue && e.queue.some((q) => q.id === r));
        if (G.researched.has(r)) return;
        out[4 + i] = { kind: 'research', id: r, img: pic[r], name: rd.name, cost: rd.cost, time: rd.time, desc: rd.desc, why: busy ? '研究中' : whyCant(G, 'research', r), lock: rd.age > G.age };
      });
      if (d.trains) out[11] = { kind: 'rally', img: svgIcon('<path d="M10 28V5" stroke="#3d2b22" stroke-width="3" stroke-linecap="round"/><path d="M11 6h14l-4 5 4 5H11z" fill="#57a7a0" stroke="#3d2b22" stroke-width="2.4" stroke-linejoin="round"/>'), name: '集結點', desc: '新訓練的朋友會走去那裡。也可以直接右鍵點地面設定。點果叢或樹，新工人會直接去採。' };
    }
    return out;
  }

  function updateCmds(G, sel, mode) {
    const s = slotsFor(G, sel);
    const sig = s.map((x) => x ? x.kind + x.id + (x.why ? 'n' : '') + (x.lock ? 'l' : '') + (x.cd ? Math.ceil(x.cd * 20) : '') + (mode && mode.slot === x ? 'on' : '') : '-').join('|') + Object.values(G.res).map((v) => v > 9999 ? 1 : 0).join('');
    slots = s;
    if (sig === cmdSig) return;
    cmdSig = sig;
    cmds.innerHTML = s.map((x, i) => {
      if (!x) return `<div class="cb empty"></div>`;
      const on = mode && ((mode.type === 'build' && mode.b === x.id) || (mode.type === x.kind));
      return `<button type="button" class="cb ${x.why ? 'no' : ''} ${x.lock ? 'lock' : ''} ${on ? 'on' : ''}" data-i="${i}" aria-label="${x.name}"><span class="k">${KEYS[i]}</span><img src="${x.img}" alt="">${x.cost ? `<span class="cost">${costHTML(x.cost, null, true)}</span>` : ''}${x.cd ? `<span class="cd" style="transform:scaleY(${x.cd})"></span>` : ''}</button>`;
    }).join('');
  }

  function showTip(x, el) {
    if (!x) { tip.hidden = true; return; }
    const G = app.G;
    tip.innerHTML = `<b>${x.name}</b>${x.cost ? `<div class="c">${costHTML(x.cost, G)}${x.time ? `<span>⏱ ${x.time} 秒</span>` : ''}</div>` : ''}${x.why ? `<div class="why">${x.why}</div>` : ''}<p>${x.desc || ''}</p>`;
    tip.hidden = false;
    const r = el.getBoundingClientRect();
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    tip.style.left = Math.max(8, Math.min(innerWidth - tw - 8, r.left + r.width / 2 - tw / 2)) + 'px';
    tip.style.top = Math.max(8, r.top - th - 10) + 'px';
  }
  cmds.addEventListener('pointerover', (ev) => { const b = ev.target.closest('.cb'); if (b && ev.pointerType === 'mouse') showTip(slots[+b.dataset.i], b); });
  cmds.addEventListener('pointerout', (ev) => { if (!ev.relatedTarget || !cmds.contains(ev.relatedTarget)) tip.hidden = true; });
  cmds.addEventListener('click', (ev) => { const b = ev.target.closest('.cb'); if (b) app.runSlot(slots[+b.dataset.i]); });

  function pressKey(k) {
    const i = KEYS.indexOf(k.toUpperCase());
    if (i < 0 || !slots[i]) return false;
    const el = cmds.querySelector(`[data-i="${i}"]`);
    if (el) { el.classList.add('press'); setTimeout(() => el.classList.remove('press'), 120); }
    app.runSlot(slots[i]);
    return true;
  }

  // ---------- 通知 ----------
  const toasts = $('#toasts');
  const who = { sasa: 'art/sasa.webp', great: 'art/sasa_great.webp', think: 'art/sasa_think.webp', cry: 'art/sasa_cry.webp', dang: 'art/dangdang.webp', blob: pic.blob };
  let lastToast = {};
  function toast(text, kind = '', face = 'sasa', key = text, gap = 4) {
    const now = performance.now();
    if (now - (lastToast[key] || 0) < gap * 1000) return;
    lastToast[key] = now;
    const el = document.createElement('div');
    el.className = 'toast ' + kind;
    el.innerHTML = `${face ? `<img src="${who[face] || face}" alt="">` : ''}<span></span>`;
    el.querySelector('span').textContent = text;
    toasts.appendChild(el);
    while (toasts.children.length > 2) toasts.firstChild.remove();
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 360); }, kind === 'warn' ? 3800 : 3000);
  }

  return {
    update(G, sel, mode) { updateTop(G); updateInfo(G, sel); updateCmds(G, sel, mode); },
    pressKey, toast, slotsFor, pic, icons, costHTML,
    reset() { infoSig = ''; cmdSig = ''; lastRes.food = lastRes.wood = lastRes.sand = -1; toasts.innerHTML = ''; lastToast = {}; tip.hidden = true; },
  };
}

export function fmt(s) { s = Math.max(0, Math.floor(s)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }
void canAfford;
