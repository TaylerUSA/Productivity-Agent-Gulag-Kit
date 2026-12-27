/* The Gulag: everything on the page except the 3D scene itself (that is camp.js). */
import { reelOf, reelKey, makeReel, knowReels } from './reels.js';
import { merge, benchOf, tradeName } from './config.js';
import { openStore } from './store.js';
let cfg = merge(null); /* names, words, benches and rules: config.js, overridden live by the record hq/config */
const term = k => cfg.words[k];
const $ = i => document.getElementById(i);
const el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s != null) e.textContent = s; return e; };
const put = (e, s) => { if (e.textContent !== s) e.textContent = s; };
const mins = t => (Date.now() - Date.parse(t)) / 6e4;
const ago = t => { const m = Math.max(0, Math.round(mins(t))); return isNaN(m) ? '' : m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.floor(m / 60) + ' h ' + m % 60 + ' min ago' : Math.floor(m / 1440) + (m < 2880 ? ' day ago' : ' days ago'); };
const okUrl = u => typeof u === 'string' && (/^(\/_blob\/|https:\/\/|data:image\/jpeg;base64,)/.test(u) || /^[\w-]+(\/[\w-]+)*\/[\w-]+\.(jpe?g|png|webp|gif|mp4|webm|mp3|wav|pdf|html)$/.test(u)); /* the last kind: a file that lies beside the page */
/* records are written by agents: anything can be missing or of the wrong kind */
const txt = v => v == null || typeof v === 'object' ? '' : String(v);
const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : null;
const arr = a => (Array.isArray(a) ? a : []).filter(Boolean).map(v => typeof v === 'object' ? v : { t: String(v) });
const byTime = (a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0);

const BAD = /^(drift|quiet|stuck)$/;
const doneN = d => d.steps.filter(s => s.done).length;
/* some agents guess the time and write one that is still to come. Then the moment the page first saw it counts, so nobody buys an extra break with a wrong clock */
const early = new Map();
const honest = (k, t) => { const n = Date.parse(t); if (isNaN(n)) return t; const was = early.get(k); if (was?.t === t) return was.at; if (n <= Date.now() + 6e4) return t; const at = new Date().toISOString(); early.set(k, { t, at }); return at; };
/* the newest sign of life: the report, or a terminal line sent after it */
const word = d => [honest(d.id + '@', d.at), honest(d.id + '>', d.feed.at(-1)?.at)].filter(t => !isNaN(Date.parse(t))).sort((a, b) => Date.parse(b) - Date.parse(a))[0] || '';
const silent = d => d.status === 'working' && !(mins(word(d)) <= cfg.quiet);
const span = t => { const m = Math.round(mins(t)); return isNaN(m) ? '' : m < 60 ? m + ' min' : m < 1440 ? Math.floor(m / 60) + ' h ' + m % 60 + ' min' : Math.floor(m / 1440) + (m < 2880 ? ' day' : ' days'); };
const label = d => { const m = mood(d); return m === 'quiet' ? ('Silent ' + span(word(d))).trim() : m === 'queued' && d.after.length ? (held(d).length ? 'After ' + held(d).map(x => x.name).join(', ') : 'Can start now') : cfg.status[m]; };
const quietSay = d => (word(d) ? 'Silent for ' + span(word(d)) + '. ' : 'Silent: no report with a time on it. ') + (d.now ? 'Last word: ' + d.now : 'It never said what it was doing.');
const mood = d => d.status === 'working' ? (d.watch?.verdict === 'drift' ? 'drift' : silent(d) ? 'quiet' : 'working') : Object.hasOwn(cfg.status, d.status) ? d.status : 'queued';
/* who this one waits for, and how long it has been at it */
const held = d => d.after.map(id => find1(id)).filter(x => x && x.status !== 'done' && x.id !== d.id);
const clock = d => { if (!d.box || d.status === 'queued' || isNaN(Date.parse(d.start))) return null; const end = /^(done|checking)$/.test(d.status) && !isNaN(Date.parse(d.at)) ? Date.parse(d.at) : Date.now(), used = Math.max(0, Math.round((end - Date.parse(d.start)) / 6e4)); return { used, over: used > d.box, say: used + ' of ' + d.box + ' min' }; };
const film = x => x.film === true || /\.(mp4|webm)$/.test(x.url);
const clean = (id, v) => { v = obj(v) || {}; const order = Number(v.order), reel = obj(v.reel); return { ...v, id, kind: tradeName(cfg, txt(v.trade)), box: Number(v.box) > 0 ? Math.round(Number(v.box)) : 0, start: txt(v.start), model: txt(v.model).slice(0, 40), after: [].concat(v.after ?? []).map(txt).filter(Boolean), reel: reel && okUrl(reel.film) ? { film: reel.film, still: okUrl(reel.still) ? reel.still : '' } : null, name: txt(v.name) || id, trade: benchOf(cfg, txt(v.trade)), job: txt(v.job), status: txt(v.status), now: txt(v.now), needs: txt(v.needs), out: txt(v.out), cam: txt(v.cam), watch: obj(v.watch), order: v.order != null && Number.isFinite(order) ? order : 99, steps: arr(v.steps), shots: arr(v.shots).filter(x => okUrl(x.url)), log: arr(v.log), feed: arr(v.feed).filter(x => txt(x.t)).slice(-20) }; };

let desks = [], hq = { rounds: [] }, hqIn = false, orders = [], open = null, bigCam = null, frames = {}, cams = [], wins = [], app = null, DB = null, camp = null, flat = false;
/* punishments: written by the guard, only read here */
const KIND = { beating: 'a lashing', execution: 'execution' };
let crimes = [];
/* pictures of what was wrong, where the inspection took any: on the charge itself (proof), or in config.proofs by its id */
const proofOf = x => { const p = obj(cfg.proofs[x.id]) || obj(x.proof); return p && okUrl(p.picture) ? { picture: p.picture, film: okUrl(p.film) ? p.film : '', still: okUrl(p.still) ? p.still : '', title: txt(p.title).slice(0, 80), says: txt(p.says).slice(0, 240), ring: Array.isArray(p.ring) && p.ring.length === 4 && p.ring.every(Number.isFinite) ? p.ring : null, keys: arr(p.keys).filter(k => /^#[0-9a-f]{6}$/i.test(k.color)).slice(0, 5) } : null; };
const crimesOf = h => arr(h.punishments).map(x => ({ id: txt(x.id) || [txt(x.at), txt(x.who), txt(x.kind)].join('|'), at: txt(x.at), who: txt(x.who).trim().slice(0, 40), kind: txt(x.kind), reason: txt(x.reason).trim().slice(0, 160) || 'none given', job: txt(x.job).trim().slice(0, 120), fault: txt(x.fault).trim().slice(0, 200), sentence: txt(x.sentence).trim().slice(0, 120), replacedBy: txt(x.replacedBy).trim().slice(0, 40), proof: proofOf(x) })).filter(x => x.who && Object.hasOwn(KIND, x.kind)).slice(-60);
/* strikes since that name last went to the wall */
const strikes = n => { let k = 0; n = n.toLowerCase(); for (const x of crimes) if (x.who.toLowerCase() === n) k = x.kind === 'execution' ? 0 : k + 1; return k; };
const cross = n => '✕'.repeat(Math.min(3, strikes(n)));
const find1 = id => desks.find(d => d.id === id);

/* ---------- crew list, counts, labels ---------- */
const camFor = d => d.cam && cams.find(c => (c.name + ' ' + c.title).toLowerCase().includes(d.cam.toLowerCase()));
/* only the plain list shows small screens; in 3D they hang in the building */
function screen(box, d) {
  if (!flat) return;
  const c = camFor(d), f = c && frames[c.id], s = d.shots.findLast(x => !film(x)), k = f ? 'live' : s ? s.url : '';
  if (box.dataset.k !== k) {
    box.dataset.k = k; box.replaceChildren();
    if (f) box.append(el('canvas'), el('span', 'tag', 'Live'));
    else if (s) { const m = el('img'); m.alt = txt(s.note) || 'Latest snapshot'; m.src = s.url; box.append(m); }
  }
  if (f) paint(box.querySelector('canvas'), c);
}
/* keep one element per id, in order, without rebuilding: focus and scroll stay where they are */
function keyed(box, list, key, make, fill) {
  const have = new Map([...box.children].map(e => [e.dataset.id, e]));
  list.forEach((x, i) => { const k = key(x); let e = have.get(k); if (e) have.delete(k); else { e = make(x); e.dataset.id = k; } fill(e, x, i); if (box.children[i] !== e) box.insertBefore(e, box.children[i] || null); });
  have.forEach(e => e.remove());
}
function makeRow(d) {
  const b = el('button', 'row'); b.type = 'button';
  b.append(el('span', 'no'), el('span', 'nm'), el('span', 'st'), el('span', 'now'), el('span', 'tv'), el('span', 'q'), el('span', 'qn'));
  b.onclick = () => openFile(d.id); return b;
}
function fillRow(b, d, i) {
  const m = mood(d), n = d.steps.length, [no, nm, st, now, tv, q, qn] = b.children;
  b.className = 'row ' + m + (open === d.id ? ' open' : '');
  put(no, String(i + 1).padStart(3, '0')); no.dataset.s = cross(d.name) && ' ' + cross(d.name); put(nm, d.name); put(st, label(d));
  put(now, silent(d) ? (m === 'drift' && txt(d.watch.note) ? txt(d.watch.note) + ' ' : '') + quietSay(d) : (m === 'drift' && txt(d.watch.note)) || (m === 'done' && d.out) || d.now || d.job || 'No word yet');
  const sig = d.steps.map(s => s.done ? 1 : 0).join('');
  if (q.dataset.s !== sig) { q.dataset.s = sig; q.replaceChildren(...d.steps.map(s => el('i', s.done ? 'ok' : ''))); }
  { const t = clock(d); put(qn, (n ? doneN(d) + ' of ' + n : 'No steps') + (t ? ', ' + t.say : '')); qn.classList.toggle('late', !!t?.over && d.status !== 'done'); } b.title = [d.kind, d.model && 'Runs on ' + d.model, word(d) && 'Last word ' + ago(word(d)), strikes(d.name) && 'Strikes: ' + strikes(d.name)].filter(Boolean).join('. ');
  screen(tv, d);
}
const tags = new Map(); /* id -> {e,w,h,lift} */
function fillLabels() {
  const seen = new Set();
  for (const d of desks) {
    seen.add(d.id); let t = tags.get(d.id);
    if (!t) { const e = el('div', 'lb'); e.append(el('b'), el('span', 'st'), el('div', 'bar'), el('span', 'mk')); e.children[2].append(el('i')); e.onclick = () => openFile(d.id); e.style.visibility = 'hidden'; $('labels').append(e); t = { e, lift: 0, cls: '' }; tags.set(d.id, t); }
    const m = mood(d), n = d.steps.length;
    put(t.e.children[0], d.name); put(t.e.children[1], label(d)); put(t.e.children[3], cross(d.name));
    t.e.children[2].hidden = !n; t.e.querySelector('i').style.width = (n ? doneN(d) / n * 100 : 0) + '%';
    t.base = 'lb ' + m + (open === d.id ? ' open' : ''); t.w = 0; t.hot = m === 'waiting' || BAD.test(m) ? 1 : 0;
  }
  for (const [id, t] of tags) if (id !== '#guard' && !seen.has(id)) { t.e.remove(); tags.delete(id); }
}
const say = el('div', 'say'); say.style.visibility = 'hidden'; say.onclick = () => view('tower'); $('labels').append(say);
let sayW = 0, sayH = 0, edges = { l: 0, r: 0, t: 0 };
/* called by the scene after each picture it draws */
function place() {
  if (!camp) return;
  const W = $('view').clientWidth, H = $('view').clientHeight, list = camp.labels() || [], live = new Set(), put1 = [];
  for (const p of list) {
    if (!p.visible || !Number.isFinite(p.x) || !Number.isFinite(p.y) || p.x < -40 || p.x > W + 40 || p.y < -20 || p.y > H + 60) continue;
    if (p.id !== '#guard' && (p.x < edges.l || p.x > W - edges.r)) continue; /* under a side panel */
    if (p.id === '#guard') {
      if (!say.textContent) continue;
      if (!sayW) { sayW = say.offsetWidth; sayH = say.offsetHeight; }
      live.add('#guard');
      const x = Math.min(Math.max(p.x - sayW / 2, edges.l), Math.max(edges.l, W - edges.r - sayW)), y = Math.max(p.y - sayH - 12, edges.t);
      say.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      const tip = Math.max(-sayW / 2 + 18, Math.min(sayW / 2 - 18, p.x - x - sayW / 2)); say.style.setProperty('--tip', tip.toFixed(0) + 'px');
      put1.push({ x, y, w: sayW, h: sayH + 8 });
    } else if (tags.has(p.id)) { live.add(p.id); put1.push({ p, t: tags.get(p.id) }); }
  }
  say.style.visibility = live.has('#guard') ? 'visible' : 'hidden';
  /* trouble first, then the nearest people (lowest on screen) keep their place, the others step up */
  const taken = put1.filter(q => q.w), rest = put1.filter(q => q.t).sort((a, b) => (b.p.id === open) - (a.p.id === open) || b.t.hot - a.t.hot || b.p.y - a.p.y);
  for (const { p, t } of rest) {
    if (!t.w) { t.e.className = t.base; t.cls = t.base; t.w = t.e.offsetWidth; t.h = t.e.offsetHeight; }
    const x = Math.max(edges.l + 2, Math.min(W - edges.r - t.w - 2, p.x - t.w / 2)), foot = p.y - 8;
    /* step up over whatever is already there; if that is too far, show the name only */
    const fit = h => { let y = foot - h, hit, n = 0; while (n++ < 14 && (hit = taken.find(k => x < k.x + k.w + 3 && x + t.w + 3 > k.x && y < k.y + k.h + 3 && y + h + 3 > k.y))) y = hit.y - h - 3; return y; };
    let h = t.h, y = fit(h); const small = foot - h - y > 74; if (small) y = fit(h = 26);
    const lift = foot - h - y; if (lift > (W - edges.l - edges.r < 900 ? 96 : 150)) { live.delete(p.id); continue; } /* a name this far from its owner only confuses */
    t.lift += (lift - t.lift) * .25; if (Math.abs(t.lift - lift) < .5) t.lift = lift;
    taken.push({ x, y, w: t.w, h });
    const cls = t.base + (p.behind ? ' behind' : '') + (small ? ' small' : ''); if (cls !== t.cls) t.e.className = t.cls = cls;
    t.e.style.transform = `translate(${x.toFixed(1)}px,${(foot - h - t.lift).toFixed(1)}px)`;
  }
  for (const [id, t] of tags) { const v = live.has(id) ? 'visible' : 'hidden'; if (t.e.style.visibility !== v) t.e.style.visibility = v; }
}
function measure() { const wide = innerWidth > 940, on = wide && !document.body.classList.contains('clean'), s = on ? $('left').offsetWidth + 22 : 8; const file = wide && $('dlg').open ? $('dlg').offsetWidth + 8 : 0; edges = { l: s, r: Math.max(s, file), t: wide ? $('bar').offsetHeight + ($('ask').hidden ? 8 : $('ask').offsetHeight + 22) : 8 }; camp?.inset?.(wide ? { left: s, right: edges.r, top: edges.t } : { left: 0, right: 0, top: 0 }); sayW = 0; tags.forEach(t => t.w = 0); }
addEventListener('resize', measure); document.fonts?.addEventListener?.('loadingdone', measure);

/* jobs that wait for a free pair of hands: hq/main.queue [{ t, who, after }]. Says so when somebody has finished while work that can start is waiting */
function inLine() {
  const jobs = arr(hq.queue).filter(x => txt(x.t)).slice(0, 40), stuckOn = x => [].concat(x.after ?? []).map(txt).map(find1).filter(d => d && d.status !== 'done'), can = jobs.filter(x => !stuckOn(x).length);
  $('line').hidden = !jobs.length; put($('linetxt'), term('line') + ', ' + jobs.length);
  keyed($('jobs'), jobs, x => txt(x.t), () => { const l = el('li'); l.append(el('span'), el('small')); return l; }, (l, x) => { const s = stuckOn(x); put(l.children[0], txt(x.t)); put(l.children[1], s.length ? 'After ' + s.map(d => d.name).join(', ') : txt(x.who) ? 'For ' + txt(x.who) : 'Can start now'); });
  const free = desks.filter(d => d.status === 'done').length + desks.filter(d => d.status === 'queued' && d.after.length && !held(d).length).length;
  return can.length && free ? (free === 1 ? '1 pair of hands is idle' : free + ' pairs of hands are idle') + ' while ' + (can.length === 1 ? '1 job' : can.length + ' jobs') + ' could start: ' + txt(can[0].t) : '';
}
let answered = false, needy = -1;
function draw() {
  $('empty').hidden = desks.length > 0;
  if (!desks.length && answered) put($('empty'), term('empty'));
  keyed($('crew'), desks, d => d.id, makeRow, fillRow); fillLabels();
  const c = {}; desks.forEach(d => { const m = mood(d); c[m] = (c[m] || 0) + 1; });
  const n = k => c[k] || 0, off = n('drift') + n('quiet') + n('stuck');
  $('sum').replaceChildren(...[['Working', n('working') + n('checking'), ''], ['Needs you', n('waiting'), 'call'], ['Trouble', off, 'hot'], ['Done', n('done'), '']].map(([k, v, cls]) => { const s = el('div', v ? cls : ''); s.append(el('dt', '', k), el('dd', '', v)); return s; }));
  put($('more'), [n('checking') && n('checking') + ' of the working in inspection', off && n('quiet') && n('quiet') + ' silent for over ' + cfg.quiet + ' minutes', n('stuck') && n('stuck') + ' stuck', n('queued') && n('queued') + ' waiting to start'].filter(Boolean).join(', '));
  const run = {}; desks.forEach(d => { if (d.model && d.status !== 'done') run[d.model] = (run[d.model] || 0) + 1; }); put($('runs'), Object.entries(run).map(([k, v]) => v + ' on ' + k).join(', '));
  const idle = inLine();
  const all = desks.reduce((a, d) => a + d.steps.length, 0), fin = desks.reduce((a, d) => a + doneN(d), 0);
  $('total').hidden = !all; put($('pct'), fin + ' of ' + all + ' steps'); $('total').querySelector('i').style.width = (all ? fin / all * 100 : 0) + '%';
  const ask = desks.filter(d => d.needs), q = desks.filter(silent).sort((a, b) => (Date.parse(word(a)) || 0) - (Date.parse(word(b)) || 0));
  if (idle) ask.push({ id: '#idle', idle }); if (q.length) ask.push({ id: '#silent', quiet: q });
  $('ask').hidden = !ask.length;
  keyed($('ask'), ask, d => d.id, d => { const b = el('button'); b.type = 'button'; b.onclick = () => b.dataset.go === '#idle' ? $('left').querySelector('#line').scrollIntoView({ block: 'nearest' }) : openFile(b.dataset.go); return b; }, (b, d) => { if (d.idle) { b.dataset.go = '#idle'; b.className = 'hush'; put(b, d.idle); return; } b.dataset.go = d.quiet ? d.quiet[0].id : d.id; b.className = d.quiet ? 'hush' : ''; put(b, !d.quiet ? d.name + ' needs you: ' + d.needs : d.quiet.length === 1 ? d.quiet[0].name + ': ' + quietSay(d.quiet[0]) : d.quiet.length + ' benches silent: ' + d.quiet.map(x => x.name + ' ' + (span(word(x)) || 'no time given')).join(', ')); });
  if (needy !== ask.length) { needy = ask.length; measure(); }
  knowReels(cfg.recordings, desks); guard(); radio(); shelf(); feed3d(); if (open) show(); views(); if (watch1) oneFill();
}
/* ---------- the parade ground: one at a time, never in the way ---------- */
const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch {} return null; };
let watched = (() => { try { return arr(JSON.parse(store('gulag-seen') || '[]')).map(x => txt(x.t)); } catch { return []; } })(), known = null, playing = null, line2 = [], capT;
const calm = matchMedia('(prefers-reduced-motion:reduce)');
const saw = id => { if (!watched.includes(id)) { watched = [...watched, id].slice(-60); store('gulag-seen', JSON.stringify(watched)); } };
function court() { // what is new since the last look
  const fresh = crimes.filter(x => !watched.includes(x.id) && (known ? !known.has(x.id) : mins(x.at) < 1440 && mins(x.at) > -60));
  if (!known) fresh.splice(0, fresh.length - 3).forEach(x => saw(x.id)); /* a long absence: only the last three */
  known = new Set(crimes.map(x => x.id)); if (!cfg.punishments) fresh.length = 0; for (const x of fresh) if (!line2.some(q => q.id === x.id) && playing?.id !== x.id) line2.push(x);
  const box = $('pun'); box.hidden = !crimes.length; $('puntxt').hidden = !crimes.length;
  keyed(box, crimes.slice().reverse(), x => x.id, () => { const l = el('li', 'bad'), b = el('button', 'b off', 'Watch again'); b.type = 'button'; const m = el('button', 'b off', 'The mound'); m.type = 'button'; const two = el('span', 'two'); const s = el('button', 'b off', 'See the fault'); s.type = 'button'; two.append(s, m, b); l.append(el('span'), el('b'), el('span'), two); return l; }, (l, x) => { const [a, w, r, two] = l.children, [s, m, b] = two.children; s.hidden = !x.proof; s.setAttribute('aria-label', 'See the fault: ' + x.who); s.onclick = () => evidence(x); m.hidden = x.kind !== 'execution' || !cfg.punishments; b.hidden = !cfg.punishments; m.setAttribute('aria-label', 'The mound of ' + x.who); m.onclick = () => mound(x.id); put(a, ago(x.at)); put(w, x.who); put(r, story(x).map(([k, v]) => k + ': ' + v).join('\n')); b.setAttribute('aria-label', 'Watch again: ' + x.who + ', ' + KIND[x.kind]); b.onclick = () => again(x); });
  next();
}
const again = x => { if (playing) curtain(); line2 = [x, ...line2.filter(q => q.id !== x.id)]; $('stage').scrollIntoView({ block: 'start' }); setTimeout(next, 350); };
// a click on a mound: the card that was filed for it
function mound(id) {
  const dead = crimes.filter(x => x.kind === 'execution'), i = dead.findIndex(x => x.id === id), x = dead[i]; if (!x) return; const d = new Date(x.at), when = isNaN(d) ? 'not written down' : d.toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' }) + ', ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }) + (ago(x.at) ? ' (' + ago(x.at) + ')' : '');
  const L = el('dl'), row = (k, v) => { const q = el('div'); q.append(el('dt', '', k), el('dd', '', v)); L.append(q); }; for (const [k, v] of story(x)) row(k, v); if (x.replacedBy && !x.sentence.includes(x.replacedBy)) row('Job taken over by', x.replacedBy); row('Time', when);
  const b = el('button', 'b', 'Watch again'); b.type = 'button'; b.onclick = () => { $('grave').close(); again(x); }; const s = el('button', 'b off', 'See the fault'); s.type = 'button'; s.hidden = !x.proof; s.onclick = () => { $('grave').close(); evidence(x); }; $('gravein').replaceChildren(el('small', '', 'Burial ground, grave No. ' + String(i + 1).padStart(3, '0')), el('h2', '', x.who), el('i', 'stamp', 'Executed'), L, b, s); if (!$('grave').open) $('grave').showModal();
}
/* the fault itself: the test as it was filmed, then the same moment from inside the chest */
function evidence(x) {
  const p = x.proof; if (!p) return; const f = el('div', 'proof'), fig = (m, h, t) => { const q = el('figure'); q.append(m, el('figcaption')); q.lastChild.append(el('b', '', h), ...t); f.append(q); };
  if (p.film) { const m = el('video'); m.muted = m.loop = m.playsInline = true; m.controls = calm.matches; if (p.still) m.poster = p.still; m.src = p.film; fig(m, 'The test, filmed', []); if (!calm.matches) m.play().catch(() => {}); }
  { const m = el('img'); m.src = p.picture; m.alt = p.title || 'What was wrong'; const key = k => { const q = el('span', 'key', txt(k.text)); q.style.setProperty('--c', k.color); return q; }; fig(m, p.title || 'What was wrong', [...p.keys.map(key), p.says]); }
  $('tvin').replaceChildren(el('h2', '', x.who + ': what went wrong'), el('p', '', x.fault || x.reason), f); $('tv').showModal(); rest3d();
}
/* three parts, always: what the job was, what went wrong, the sentence */
const story = x => [x.job && ['Job', x.job], ['What went wrong', x.fault || x.reason], ['Sentence', x.sentence || (x.kind === 'execution' ? 'Execution.' : 'Ten lashes.')]].filter(Boolean);
const plainLine = x => x.who + (x.kind === 'execution' ? ' is being executed' : ' is being lashed');
function next() {
  if (playing || !line2.length || document.hidden || $('all').open || ($('dlg').open && !wide.matches) || document.querySelector('dialog:modal') || /^(note|allnote|say-)/.test(document.activeElement?.id || '')) return;
  if (!flat && (!ready || !camp?.punish || !inView)) return;
  const x = playing = line2.shift(); saw(x.id); $('show').className = x.kind; put($('showtxt'), plainLine(x)); put($('showsub'), ''); $('show').hidden = false; $('mute').hidden = flat || calm.matches; document.body.classList.add('drama');
  const end = () => { if (playing === x) { playing = null; curtainDown(); } };
  let ok = false; if (!flat) try { ok = camp.punish(x, { still: calm.matches, onEnd: end, onLine: (label, t) => { if (label === null || calm.matches) return; if (label === 'Dead') put($('showtxt'), x.who + ' was executed'); $('showsub').replaceChildren(...(t ? [el('i', '', label), t] : [])); } }); if (calm.matches && ok) $('showsub').replaceChildren(...story(x).map(([k, v]) => { const p = el('span', 'ln'); p.append(el('i', '', k), v); return p; })); } catch (e) { console.error(e); }
  if (!ok) { $('showsub').replaceChildren(...story(x).map(([k, v]) => { const p = el('span', 'ln'); p.append(el('i', '', k), v); return p; })); clearTimeout(capT); capT = setTimeout(end, 12000); }
}
function curtainDown() { $('show').hidden = true; document.body.classList.remove('drama'); tags.forEach(t => t.w = 0); setTimeout(next, 900); }
function curtain() { if (!playing) return; playing = null; clearTimeout(capT); curtainDown(); try { camp?.skip?.(); } catch (e) { console.error(e); } }
$('skip').onclick = curtain; const loud = on => { store('gulag-sound', on ? '1' : '0'); camp?.sound?.(on); $('mute').textContent = on ? 'Sound off' : 'Sound on'; $('mute').dataset.on = on ? 1 : ''; }; $('mute').onclick = () => loud(!$('mute').dataset.on);
$('mute').dataset.on = store('gulag-sound') === '0' ? '' : 1; $('mute').textContent = $('mute').dataset.on ? 'Sound off' : 'Sound on';
setInterval(next, 1500);
function guard() {
  const r = hq.rounds.slice().sort(byTime), busy = desks.some(d => d.status === 'working'), late = busy && r[0] && mins(r[0].at) > cfg.round;
  const line = late ? term('late') : txt(hq.say), when = r[0] && ago(r[0].at) ? 'Last round ' + ago(r[0].at) : '';
  for (const b of [say, $('tower')]) if (b.dataset.k !== line + when) { b.dataset.k = line + when; b.replaceChildren(...(line ? [line, el('small', '', when)] : [])); sayW = 0; }
  $('log').replaceChildren(...(r.length ? r.map(x => { const l = el('li', x.verdict === 'ok' ? '' : 'bad'); l.append(el('span', '', ago(x.at)), el('b', '', txt(x.who)), el('span', '', txt(x.note || x.t))); return l; }) : [el('li', 'none', 'No rounds walked yet. Every check the guard makes is written here.')]));
}

/* ---------- camp radio: only things that really happened ---------- */
let heard = [], before = null, onAir = null, serial = 0;
const stamp = t => { const n = Date.parse(t), now = Date.now(); return new Date(n <= now && now - n < 6e5 ? n : now).toISOString(); };
function listen() {
  const next = new Map(desks.map(d => [d.id, { status: d.status, now: d.now, mood: mood(d), name: d.name }]));
  if (before) {
    const add = (d, t, cls = '', at = stamp(d.at)) => heard.push({ id: 'h' + serial++, at, who: d.id, name: d.name, t, cls });
    for (const d of desks) {
      const o = before.get(d.id), m = mood(d);
      if (!o) { add(d, 'arrived.' + (d.job ? ' Sentence: ' + d.job : '')); continue; }
      if (m === 'quiet' && o.mood !== 'quiet') add(d, 'has gone silent. No word for over ' + cfg.quiet + ' minutes.' + (d.now ? ' Last word: ' + d.now : ''), 'bad', new Date().toISOString());
      else if (d.status !== o.status && d.status !== 'done') {
        if (m === 'waiting') add(d, 'needs you. ' + (d.needs || d.now), 'need');
        else if (m === 'stuck') add(d, 'is stuck. ' + d.now, 'bad');
        else if (m === 'checking') add(d, 'is up for inspection. ' + d.now);
        else if (d.status === 'working') add(d, 'is working. ' + d.now);
        else add(d, 'is waiting to be let in.');
      } else if (d.now && d.now !== o.now && d.status !== 'done') add(d, d.now);
    }
    before.forEach((o, id) => { if (!next.has(id)) heard.push({ id: 'h' + serial++, at: new Date().toISOString(), name: o.name, t: 'has left the camp.', cls: '' }); });
    if (heard.length > 150) heard = heard.slice(-150);
  }
  before = next;
}
function radio() {
  const ev = heard.slice(), good = t => !isNaN(Date.parse(t)), idOf = n => desks.find(d => d.name === n)?.id;
  hq.rounds.filter(x => good(x.at)).forEach(x => ev.push({ id: 'r' + x.at + txt(x.who), at: x.at, by: term('guard'), who: idOf(txt(x.who)), name: txt(x.who), t: (x.verdict === 'ok' ? 'on task. ' : 'off task. ') + txt(x.note || x.t), cls: x.verdict === 'ok' ? '' : 'bad' }));
  for (const d of desks) {
    const w = d.watch;
    if (w && good(w.at) && !hq.rounds.some(x => txt(x.who) === d.name && Math.abs(Date.parse(x.at) - Date.parse(w.at)) < 3e5)) ev.push({ id: 'w' + d.id + w.at, at: w.at, by: term('guard'), who: d.id, name: d.name, t: (w.verdict === 'ok' ? 'on task. ' : 'off task. ') + txt(w.note), cls: w.verdict === 'ok' ? '' : 'bad' });
    d.log.filter(x => good(x.at) && txt(x.t)).forEach((x, i) => ev.push({ id: 'l' + d.id + x.at + txt(x.t).slice(0, 40), at: x.at, who: d.id, name: d.name, t: txt(x.t) }));
    if (d.status === 'done' && good(d.at)) ev.push({ id: 'd' + d.id, at: d.at, who: d.id, name: d.name, t: 'handed in' + (d.out ? ': ' + d.out : ' the work.'), cls: 'fin' });
  }
  orders.forEach(o => {
    const d = find1(txt(o.about)), about = d ? { who: d.id, name: d.name } : {};
    if (good(o.at) && txt(o.text)) ev.push({ id: 'o' + o.id, at: o.at, by: 'Your order', ...about, t: (o.kind === 'review' ? (o.verdict === 'approve' ? 'Approved: ' : 'Sent back: ') + txt(o.title) + '. ' : '') + txt(o.text) + (o.read === true ? ' (Read.)' : ' (Not read yet.)'), cls: 'order' });
    const re = txt(o.reply) || txt(o.answer), at = o.repliedAt || o.replyAt; if (re) ev.push({ id: 'a' + o.id, at: good(at) ? at : o.at, by: term('guard') + ' answers', ...about, t: re, cls: 'order' });
  });
  crimes.filter(x => good(x.at)).forEach(x => ev.push({ id: 'p' + x.id, at: x.at, by: term('guard'), who: idOf(x.who), name: x.who, t: (!cfg.punishments ? 'corrected. ' : x.kind === 'execution' ? 'executed. ' : 'lashed. ') + (x.fault || x.reason), cls: 'bad' }));
  const seen = new Set(), list = ev.filter(e => good(e.at) && !seen.has(e.id) && seen.add(e.id)).sort(byTime).slice(0, 80), first = !onAir; onAir ||= new Set();
  if (onAir.size > 600) onAir = new Set(list.map(e => e.id));
  $('static').hidden = list.length > 0;
  keyed($('radio'), list, e => e.id, e => {
    const l = el('li', (e.cls || '') + (first || onAir.has(e.id) ? '' : ' new')); onAir.add(e.id);
    const p = el('p'); l.append(el('time'), p); return l;
  }, (l, e) => {
    const at = new Date(e.at), old = Date.now() - at > 72e6, k = [e.by, e.name, e.t, e.who, old].join('|'); if (l.dataset.k === k) return; l.dataset.k = k;
    const [t, p] = l.children; t.dateTime = at.toISOString(); t.title = at.toLocaleString(); t.textContent = old ? at.toLocaleDateString([], { day: 'numeric', month: 'short' }) : at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
    p.replaceChildren(); if (e.by) p.append(el('b', '', e.by + (e.name ? ', ' : ': ')));
    if (e.name) { const n = el(e.who ? 'a' : 'b', '', e.name); if (e.who) { n.href = '#'; n.onclick = v => { v.preventDefault(); openFile(e.who); }; } p.append(n, e.by || /^(is|has|needs|arrived|handed)\b/.test(e.t) ? (e.by ? ': ' : ' ') : ': '); }
    p.append(e.t);
  });
}

/* ---------- the shelf: finished work, to look at, to approve or to send back ---------- */
let goods = [];
const KINDS = ['film', 'picture', 'sound', 'link', 'text'];
const good = (id, v) => { v = obj(v) || {}; const url = okUrl(v.url) ? v.url : ''; return { id, title: txt(v.title) || id, who: txt(v.who), at: txt(v.at), note: txt(v.note), checked: txt(v.checked), version: txt(v.version), text: txt(v.text).slice(0, 4000), url, still: okUrl(v.still) ? v.still : '', kind: KINDS.includes(v.kind) ? v.kind : /\.(mp4|webm)$/.test(url) ? 'film' : /\.(mp3|wav)$/.test(url) ? 'sound' : url ? 'picture' : 'text' }; };
const verdict = g => orders.filter(o => o.kind === 'review' && txt(o.about) === g.id && txt(o.version) === g.version).sort(byTime)[0];
const mmss = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
function makeGood(g) {
  const a = el('article', 'good'), media = el('div', 'media'), h = el('h3'), by = el('small'), note = el('p'), chk = el('p', 'chk'), f = el('form'), i = el('input'), yes = el('button', 'b', 'Approve'), no = el('button', 'b off', 'Send back'), say = el('p', 'said');
  i.maxLength = 500; i.id = 'say-' + g.id.replace(/\W/g, '_'); i.placeholder = 'What should change?'; i.setAttribute('aria-label', 'What should change'); say.setAttribute('role', 'status'); yes.type = 'button'; no.type = 'submit'; f.append(i, no, yes);
  const send = async ok => { const g = goods.find(x => x.id === a.dataset.id), v = media.querySelector('video,audio'); let t = i.value.trim(); if (!g || !DB || (!ok && !t)) { if (!ok) { say.textContent = 'Write what should change first.'; i.focus(); } return; }
    if (!ok && v && v.currentTime > .5 && !/\d:\d\d/.test(t)) t = 'At ' + mmss(v.currentTime) + ': ' + t;
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6), rec = { kind: 'review', about: g.id, title: g.title, version: g.version, verdict: ok ? 'approve' : 'change', text: ok ? '' : t, at: new Date().toISOString(), read: false }; yes.disabled = no.disabled = true;
    try { await DB.doc('orders/' + id).set(rec); i.value = ''; if (!orders.some(o => o.id === id)) orders.push({ ...rec, id }); shelf(); radio(); } catch (x) { say.textContent = 'Not sent: ' + (x?.message || x); } yes.disabled = no.disabled = false; };
  yes.onclick = () => send(true); f.onsubmit = e => { e.preventDefault(); send(false); }; a.append(media, h, by, note, chk, f, say); return a;
}
function fillGood(a, g) {
  const [media, h, by, note, chk, f, say] = a.children, k = g.kind + g.url + g.text;
  if (media.dataset.k !== k) { media.dataset.k = k; let m;
    if (g.kind === 'film') { m = el('video'); m.controls = m.playsInline = true; m.preload = 'metadata'; if (g.still) m.poster = g.still; m.src = g.url; }
    else if (g.kind === 'sound') { m = el('audio'); m.controls = true; m.preload = 'metadata'; m.src = g.url; }
    else if (g.kind === 'picture') { m = el('button'); m.type = 'button'; m.setAttribute('aria-label', 'Show larger: ' + g.title); const p = el('img'); p.src = g.url; p.alt = g.title; p.loading = 'lazy'; m.append(p); m.onclick = () => { const q = el('img', 'big'); q.src = g.url; q.alt = g.title; $('tvin').replaceChildren(el('h2', '', g.title), q); $('tv').showModal(); rest3d(); }; }
    else if (g.kind === 'link' && g.url) { m = el('a', 'b', 'Open it'); m.href = g.url; m.target = '_blank'; m.rel = 'noopener'; }
    else m = el('p', 'copy', g.text || 'No preview.');
    media.className = 'media ' + g.kind; media.replaceChildren(m); }
  put(h, g.title + (g.version ? ', version ' + g.version : '')); put(by, [g.who, ago(g.at)].filter(Boolean).join(', ')); put(note, g.note); put(chk, g.checked ? 'Checked: ' + g.checked : 'Not inspected yet.');
  const v = verdict(g); a.dataset.v = v ? v.verdict : ''; f.hidden = !DB; if (v || !say.textContent.startsWith('Write')) put(say, !v ? '' : v.verdict === 'approve' ? 'You approved this ' + ago(v.at) + '.' : 'You sent this back ' + ago(v.at) + ': ' + txt(v.text));
}
function shelf() { const L = goods.slice().sort(byTime); keyed($('goods'), L, g => g.id, makeGood, fillGood); $('noshelf').hidden = L.length > 0; const n = L.filter(g => !verdict(g)).length; put($('down'), n ? n + (n === 1 ? ' piece' : ' pieces') + ' waiting for your verdict' : term('shelf') + ', cameras and rounds'); $('down').classList.toggle('call', n > 0); }

/* ---------- one person's file ---------- */
const wide = matchMedia('(min-width:941px)');
function openFile(id) {
  if (!find1(id)) return;
  curtain(); const was = open; open = id; if (was !== id) $('dlg').scrollTop = 0;
  pressed(null); camp?.look(id); draw();
  if (!$('dlg').open) $('dlg').show(); /* never modal: the crew bar stays in reach, also on a phone */
  measure(); rest3d(); const c = [...$('chips').children].find(b => b.dataset.id === id); if (c) $('chips').scrollTo({ left: c.offsetLeft - $('chips').clientWidth / 2 + c.offsetWidth / 2, behavior: calm.matches ? 'auto' : 'smooth' });
}
function show() {
  const d = find1(open), o = $('in'); if (!d) { $('dlg').close(); return; }
  const same = o.dataset.c === open, keep = same && o.querySelector('.order'), act = o.contains(document.activeElement) && document.activeElement, sel = act && act.id === 'note' && [act.selectionStart, act.selectionEnd], y = same ? $('dlg').scrollTop : 0, m = mood(d);
  o.dataset.c = open;
  const ul = (c, a) => { const u = el('ul', c); u.append(...a); return u; }, sec = (h, ...a) => o.append(el('h3', '', h), ...a);
  /* the live view is one element that stays, so its picture and its scroll place don't flicker on every update */
  const lv = same && o.querySelector('.lv') || makeLive(d.id), k = desks.indexOf(d), step = (t, n, say) => { const b = el('button', 'b off', t); b.type = 'button'; b.dataset.step = n; b.setAttribute('aria-label', say); b.disabled = desks.length < 2; b.onclick = () => walkOn(n); return b; };
  const nav = el('div', 'steps'), jump = el('button', 'b jump', 'Live view '); jump.type = 'button'; jump.append(el('small', '', liveState(d).short)); jump.onclick = () => $('dlg').scrollTo({ top: lv.offsetTop - 14, behavior: calm.matches ? 'auto' : 'smooth' });
  nav.append(step('‹', -1, 'Previous ' + term('person')), el('span', '', k + 1 + ' of ' + desks.length), step('›', 1, 'Next ' + term('person')), jump);
  const low = atEnd(lv.ui.feed), fy = lv.ui.feed.scrollTop, tx = lv.ui.th.scrollLeft; /* taking an element out of the page forgets where it was scrolled to */
  o.replaceChildren(el('h2', '', d.name), nav, el('small', 'lead', cfg.status[m] + (word(d) ? ', last word ' + ago(word(d)) : '')));
  if (silent(d)) o.append(el('p', 'phush', quietSay(d)));
  if (d.needs) o.append(el('p', 'plead', 'Needs from you: ' + d.needs));
  if (d.now) sec('Right now', el('p', '', d.now));
  if (d.job) sec(term('job'), el('p', '', d.job));
  if (d.watch) sec(term('found'), el('p', '', (d.watch.verdict === 'ok' ? 'On task. ' : 'Off task. ') + txt(d.watch.note) + (ago(d.watch.at) ? ' (' + ago(d.watch.at) + ')' : '')));
  const sins = crimes.filter(x => x.kind === 'beating' && x.who.toLowerCase() === d.name.toLowerCase()).slice(-strikes(d.name) || 99); if (sins.length) sec(term('strikes') + ', ' + sins.length, ul('plain', sins.map(x => { const i = el('li', '', x.reason + ' '); i.append(el('small', '', ago(x.at))); return i; })));
  if (d.steps.length) sec(term('quota') + ', ' + doneN(d) + ' of ' + d.steps.length, ul('ticks', d.steps.map(s => el('li', s.done ? 'ok' : '', txt(s.t)))));
  { const t = clock(d), L = [d.kind && 'Trade: ' + d.kind, d.model && 'Runs on ' + d.model, t && 'Time: ' + t.say + (t.over ? ', over the limit' : ''), held(d).length && 'Waits for ' + held(d).map(x => x.name).join(', ')].filter(Boolean); if (L.length) sec('About this job', ul('plain', L.map(x => el('li', '', x)))); }
  if (d.out) sec(term('out'), el('p', '', d.out));
  if (d.log.length) sec('Notes', ul('plain', d.log.slice().reverse().map(x => { const i = el('li', '', txt(x.t) + ' '); i.append(el('small', '', ago(x.at))); return i; })));
  const owns = [].concat(d.owns ?? []).map(txt).filter(Boolean); if (owns.length) sec(term('owns'), el('p', '', owns.join(', ')));
  if (keep) o.append(keep); else if (DB) o.append(orderForm(d));
  o.append(lv); lv.ui.feed.scrollTop = low ? 1e6 : fy; lv.ui.th.scrollLeft = tx; fillLive(lv, d);
  $('dlg').scrollTop = y;
  if (act && !act.isConnected && act.dataset.step) o.querySelector(`[data-step="${act.dataset.step}"]`)?.focus({ preventScroll: true });
  if (act && act.isConnected) { act.focus({ preventScroll: true }); if (sel) act.setSelectionRange(...sel); }
}
/* ---------- live view: the real window when there is one, otherwise the newest picture with its true age ---------- */
function liveState(d) {
  const c = camFor(d), s = d.shots.at(-1); if (c && frames[c.id]) return { cam: c, short: 'live now', say: 'Live from ' + c.name + '.', off: '' };
  const old = s && ago(s.at), off = d.cam ? ' The window ' + d.cam + ' is not switched on in the camera room.' : '';
  return s ? { short: 'picture ' + (old ? 'from ' + old : 'without a date'), say: 'Not live. ' + (old ? 'Picture from ' + old + '.' : 'Picture without a date.'), off } : { short: 'no picture yet', say: 'No picture yet.', off };
}
const atEnd = f => !f.dataset.s || f.scrollHeight - f.scrollTop - f.clientHeight < 30;
function makeLive(id, card) {
  const w = el(card ? 'article' : 'section', 'lv' + (card ? ' card' : '')); w.dataset.id = id;
  const pic = el('button', 'lvpic'), age = el('p', 'lvage'), th = el('div', 'lvth'), feed = el('ol', 'lvfeed'); pic.type = 'button'; feed.tabIndex = 0; feed.setAttribute('aria-label', 'Terminal');
  if (card) { const h = el('button', 'lvname'); h.type = 'button'; h.append(el('b'), el('span', 'st')); h.onclick = () => openFile(w.dataset.id); w.append(h); } else w.append(el('h3', '', 'Live view'));
  pic.onclick = () => { const d = find1(w.dataset.id), v = d && liveState(d); if (!d) return; if (v.cam) { bigCam = v.cam.id; big(); } else { const rl = !w.pick && reelOf(d.name); if (rl) { const m = makeReel(rl); m.className = 'big'; m.controls = true; $('tvin').replaceChildren(el('h2', '', d.name), el('small', '', 'A recording of the work, on repeat.'), m); if (!calm.matches) m.play().catch(() => {}); $('tv').showModal(); rest3d(); return; } const s = d.shots.find(x => x.url === w.pick) || d.shots.at(-1); if (!s) return; const m = el(film(s) ? 'video' : 'img', 'big'); m.src = s.url; if (film(s)) { m.controls = m.playsInline = true; } else m.alt = txt(s.note); $('tvin').replaceChildren(el('h2', '', d.name), el('small', '', [ago(s.at) && 'Picture from ' + ago(s.at), txt(s.note)].filter(Boolean).join('. ')), m); } $('tv').showModal(); rest3d(); };
  w.append(pic, age); if (!card) w.append(th); w.append(el('p', 'lvterm'), feed); w.ui = { pic, age, th, feed, term: w.querySelector('.lvterm') }; return w;
}
/* a recording only runs while it can be seen */
const onView = new IntersectionObserver(L => { for (const e of L) { const m = e.target; if (!m.isConnected) { onView.unobserve(m); m.pause(); } else if (e.isIntersecting && !calm.matches && !document.hidden) m.play().catch(() => {}); else m.pause(); } }, { threshold: .15 });
document.addEventListener('visibilitychange', () => { for (const m of document.querySelectorAll('.lvpic video')) { if (document.hidden) m.pause(); else { onView.unobserve(m); onView.observe(m); } } });
function fillLive(w, d) {
  const { pic, age, th, feed, term } = w.ui, v = liveState(d), last = d.shots.at(-1); if (w.pick && !d.shots.some(x => x.url === w.pick)) w.pick = '';
  if (w.newest !== last?.url) { w.newest = last?.url; w.pick = ''; } // a new picture takes the big place
  const s = d.shots.find(x => x.url === w.pick) || last, rl = !v.cam && !w.pick && reelOf(d.name), k = v.cam ? 'live' + v.cam.id : rl ? 'reel' + reelKey(rl) : s ? s.url : '';
  if (pic.dataset.k !== k) { pic.dataset.k = k; pic.disabled = !k; pic.replaceChildren(); if (v.cam) pic.append(el('canvas'), el('span', 'tag', 'Live')); else if (rl) { const m = makeReel(rl); m.setAttribute('aria-hidden', 'true'); pic.append(m, el('span', 'tag old', 'Recording')); onView.observe(m); } else if (s && film(s)) { const m = el('video'); m.muted = m.playsInline = true; m.preload = 'metadata'; if (okUrl(s.still)) m.poster = s.still; m.src = s.url + '#t=0.1'; pic.append(m, el('span', 'tag old')); } else if (s) { const m = el('img'); m.src = s.url; m.alt = txt(s.note) || 'Latest picture'; m.onerror = () => { pic.replaceChildren(el('em', '', 'This picture could not be loaded.')); }; pic.append(m, el('span', 'tag old')); } else pic.append(el('em', '', 'Nothing to see yet.')); pic.setAttribute('aria-label', k ? 'Show larger: ' + d.name : 'No picture'); }
  if (v.cam) paint(pic.querySelector('canvas'), v.cam); else if (!rl && s && pic.querySelector('.tag')) put(pic.querySelector('.tag'), ago(s.at) || 'no date');
  put(age, rl ? 'A recording of the work, on repeat.' + (s ? ' Newest picture: ' + (ago(s.at) || 'no date') + '.' : '') + v.off : !v.cam && s && s !== last ? 'An earlier picture, from ' + (ago(s.at) || 'an unknown time') + '. ' + txt(s.note) : v.say + (!v.cam && s && txt(s.note) ? ' ' + txt(s.note).replace(/[^.!?]$/, '$&.') : '') + v.off);
  if (w.classList.contains('card')) { const [n, st] = w.querySelector('.lvname').children; put(n, d.name); put(st, label(d)); w.className = 'lv card ' + mood(d); }
  else { const more = d.shots.length > 1 || (v.cam && d.shots.length); th.hidden = !more; if (more) keyed(th, d.shots.slice().reverse(), x => x.url, x => { const b = el('button'), still = film(x) ? (okUrl(x.still) ? x.still : '') : x.url, m = el(still ? 'img' : 'em'); b.type = 'button'; if (still) { m.src = still; m.alt = ''; m.loading = 'lazy'; } else m.textContent = 'Film'; b.append(m, el('small')); b.onclick = () => { w.pick = x.url; const now = find1(w.dataset.id); if (now) fillLive(w, now); }; return b; }, (b, x) => { put(b.children[1], ago(x.at) || 'no date'); b.title = txt(x.note); b.setAttribute('aria-label', 'Picture from ' + (ago(x.at) || 'an unknown time') + ': ' + txt(x.note)); b.setAttribute('aria-pressed', !v.cam && !rl && x === s); }); }
  const f = d.feed, end = f.at(-1), sig = f.map(x => txt(x.at) + txt(x.t)).join('\n') + '|' + (f.length ? '' : d.now + d.at), stick = atEnd(feed);
  put(term, f.length ? 'Terminal' + (ago(end.at) ? ', last line ' + ago(end.at) : '') : 'Terminal: no lines sent yet' + (d.now ? '. The last report:' : '.'));
  if (feed.dataset.s !== sig) { feed.dataset.s = sig; const rows = f.length ? f : d.now ? [{ t: d.now, at: d.at }] : []; feed.hidden = !rows.length; feed.replaceChildren(...rows.map(x => { const l = el('li'), at = new Date(x.at); l.append(el('time', '', isNaN(at) ? '--:--' : at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })), el('span', '', txt(x.t))); return l; })); }
  if (stick) { feed.scrollTop = feed.scrollHeight; requestAnimationFrame(() => { feed.scrollTop = feed.scrollHeight; }); }
}
/* the crew bar at the bottom: everybody, always */
function makeChip(d) { const b = el('button', 'chip'); b.type = 'button'; b.append(el('span', 'th'), el('b'), el('span', 'st')); b.onclick = () => openFile(b.dataset.id); return b; }
function fillChip(b, d, i) {
  const m = mood(d), v = liveState(d), [t, n, st] = b.children, s = d.shots.findLast(x => !film(x)), k = v.cam ? 'live' + v.cam.id : s ? s.url : '#' + (i + 1); b.className = 'chip ' + m; b.setAttribute('aria-pressed', open === d.id);
  if (t.dataset.k !== k) { t.dataset.k = k; t.replaceChildren(); if (v.cam) t.append(el('canvas'), el('i')); else if (s) { const g = el('img'); g.alt = ''; g.src = s.url; t.append(g); } else t.textContent = String(i + 1).padStart(3, '0'); }
  if (v.cam) paint(t.querySelector('canvas'), v.cam); put(n, d.name); put(st, label(d)); b.title = d.name + ': ' + (silent(d) ? quietSay(d) : cfg.status[m]) + ', ' + v.short;
}
function views() { keyed($('chips'), desks, d => d.id, makeChip, fillChip); $('crewbar').hidden = !desks.length; if ($('all').open) { keyed($('grid'), desks, d => d.id, d => makeLive(d.id, true), fillLive); const n = desks.filter(d => liveState(d).cam).length; put($('allsay'), (n ? n + ' of ' + desks.length + ' live right now. ' : 'No window is being filmed right now, so these are recordings of the work and the newest pictures. ') + 'Each one says what it is.'); } }
/* a new frame came in from a window */
function liveFrame(c) { for (const d of desks) if (camFor(d) === c) { const v = liveState(d); for (const w of document.querySelectorAll('.lv')) if (w.dataset.id === d.id) { const q = w.ui.pic.querySelector('canvas'); if (q) paint(q, c); else fillLive(w, d); } const chip = [...$('chips').children].find(b => b.dataset.id === d.id), q = chip?.querySelector('canvas'); if (q) paint(q, c); else if (chip && v.cam) fillChip(chip, d, desks.indexOf(d)); } }
function walkOn(n) { if (!desks.length) return; const i = desks.findIndex(d => d.id === open); openFile(desks[i < 0 ? 0 : (i + n + desks.length) % desks.length].id); }
function allViews(on = !$('all').open) { if (on === $('all').open) return; if (on) { curtain(); if ($('dlg').open) $('dlg').close(); $('all').show(); } else $('all').close(); document.body.classList.toggle('grid', on); $('allbtn').setAttribute('aria-pressed', on); views(); rest3d(); }
$('allbtn').onclick = () => allViews(); $('all').querySelector('.x').onclick = () => allViews(false);
{ let p = null; const d = $('dlg'); d.addEventListener('touchstart', e => { p = e.touches.length === 1 && !e.target.closest('.lvth,input') ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }, { passive: true }); d.addEventListener('touchend', e => { if (!p) return; const q = e.changedTouches[0], x = q.clientX - p.x, y = q.clientY - p.y; p = null; if (Math.abs(x) > 60 && Math.abs(x) > Math.abs(y) * 2) walkOn(x < 0 ? 1 : -1); }, { passive: true }); }
function orderForm(d) {
  const w = el('div', 'order'), f = el('form'), i = el('input'), b = el('button', 'b', 'Send'), s = el('small', '', 'Claude reads orders on its next round, while a chat is running.'); s.setAttribute('role', 'status');
  i.id = 'note'; i.maxLength = 500; i.autocomplete = 'off'; i.setAttribute('aria-label', 'Order for the guard'); i.placeholder = 'Order about ' + d.name; f.append(i, b);
  f.onsubmit = async e => {
    e.preventDefault(); const t = i.value.trim(); if (!t || b.disabled) return; b.disabled = true;
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6), rec = { about: d.id, text: t, at: new Date().toISOString(), read: false };
    try { await DB.doc('orders/' + id).set(rec); i.value = ''; s.textContent = 'Handed to the guard.'; if (!orders.some(o => o.id === id)) orders.push({ ...rec, id }); radio(); } catch (x) { s.textContent = 'Not sent: ' + (x?.message || x); }
    b.disabled = false;
  };
  w.append(el('h3', '', term('order')), f, s); return w;
}
{ const f = $('allorder'), i = $('allnote'), s = $('allsaid'); f.onsubmit = async e => { e.preventDefault(); const t = i.value.trim(); if (!t) return; if (!DB) { s.textContent = 'Orders cannot be sent from this view.'; return; } const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6), rec = { about: '', text: t, at: new Date().toISOString(), read: false }; f.querySelector('button').disabled = true; try { await DB.doc('orders/' + id).set(rec); i.value = ''; s.textContent = 'Handed over. It is read on the next round.'; if (!orders.some(o => o.id === id)) orders.push({ ...rec, id }); radio(); } catch (x) { s.textContent = 'Not sent: ' + (x?.message || x); } f.querySelector('button').disabled = false; }; }
$('dlg').onclose = () => { const id = open; open = null; rest3d(); $('in').replaceChildren(); delete $('in').dataset.c; measure(); draw(); if (!$('dlg').contains(document.activeElement) && document.activeElement !== document.body) return; [...$('crew').children].find(r => r.dataset.id === id)?.focus({ preventScroll: true }); };
function big() {
  const c = cams.find(c => c.id === bigCam); if (!c) return; const o = $('tvin');
  if (!o.querySelector('canvas') || o.dataset.c !== c.id) { o.dataset.c = c.id; o.replaceChildren(el('h2', '', c.name), el('small', '', c.title), el('canvas', 'big')); }
  if (frames[c.id]) paint(o.querySelector('canvas'), c);
}
$('tv').onclose = () => { bigCam = null; $('tvin').replaceChildren(); rest3d(); };
for (const d of [$('dlg'), $('tv'), $('grave')]) { d.querySelector('.x').onclick = () => d.close(); d.addEventListener('click', e => { if (e.target !== d || !d.matches(':modal')) return; const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); }); }

/* ---------- views, keys, panels ---------- */
const VIEWS = ['camp', 'hall', 'mess', 'cooler', 'office', 'tower', 'patrol', 'walk', 'row', 'graves', 'bunks', 'booth'];
const pressed = v => { $('hint').hidden = v !== 'walk'; [...$('views').children].forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); };
function view(v) { curtain(); allViews(false); pressed(v); camp?.focus(v); $('views').querySelector(`[data-v=${v}]`).scrollIntoView({ block: 'nearest', inline: 'nearest' }); if (v === 'walk') $('scene').focus({ preventScroll: true }); }
{ const g = $('go'), on = e => { e.preventDefault(); camp?.stride?.(true); g.setPointerCapture?.(e.pointerId); }, off = () => camp?.stride?.(false); g.addEventListener('pointerdown', on); for (const k of ['pointerup', 'pointercancel', 'blur']) g.addEventListener(k, off); g.oncontextmenu = e => e.preventDefault(); $('out').onclick = () => view('camp'); }
VIEWS.forEach((v, i) => { const t = cfg.views[v], b = el('button', '', t); b.type = 'button'; b.dataset.v = v; b.title = t + (v === 'booth' ? ' (T)' : i < 10 ? ' (' + (i + 1) % 10 + ')' : ''); b.onclick = () => view(v); v === 'booth' ? $('views').firstChild.after(b) : $('views').append(b); }); pressed('camp');
function hide() { const on = document.body.classList.toggle('clean'); $('hide').setAttribute('aria-pressed', on); $('hide').textContent = on ? 'Show panels' : 'Hide panels'; measure(); }
$('hide').onclick = hide;
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
  if (e.key === 'Escape') { if (document.querySelector('dialog:modal')) return; if (playing) { e.preventDefault(); curtain(); return; } if ($('dlg').open) { e.preventDefault(); $('dlg').close(); } else if ($('all').open) { e.preventDefault(); allViews(false); } else if (watch1) camp?.booth.back(), boothSays('room'); else if (!flat) view('camp'); return; }
  if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && ($('dlg').open || e.target.closest?.('#crewbar')) && !e.target.closest?.('input,textarea') && !document.querySelector('dialog:modal')) { e.preventDefault(); walkOn(e.key === 'ArrowRight' ? 1 : -1); return; }
  if (e.repeat || e.target.closest?.('input,textarea,select,[contenteditable]') || document.querySelector('dialog:modal')) return;
  if (e.key === 'l' || e.key === 'L') return allViews(); if (flat) return;
  if (e.key === 'h' || e.key === 'H') hide(); else if (e.key === 't' || e.key === 'T') view('booth'); else { const v = VIEWS[(e.key === '0' ? 10 : e.key) - 1]; if (v && !$('views').querySelector(`[data-v=${v}]`).hidden) view(v); }
});

/* ---------- the 3D camp ---------- */
function plain(why) {
  if (flat) return; flat = true; if (playing) { playing = null; $('show').hidden = true; document.body.classList.remove('drama'); } const c = camp; camp = null; try { c?.dispose(); } catch {}
  document.body.classList.remove('clean'); document.body.classList.add('flat'); $('load').hidden = true;
  const b = el('button', 'b', 'Try the 3D camp again'); b.type = 'button'; b.onclick = () => location.reload();
  $('flat').replaceChildren(why + ' Here is the crew as a plain list. Everything on it still updates live. ', b); $('flat').hidden = false; draw();
}
function feed3d() { if (!camp) return; try { camp.set(desks.map(d => ({ ...d, mood: mood(d) })), hqIn ? { ...hq, punishments: cfg.punishments ? crimes : [] } : null); wire(); } catch (e) { console.error(e); plain('The 3D camp stopped working.'); } }
/* which live picture hangs where */
const picOf = c => document.getElementById('cam' + c.id)?.querySelector('canvas') || null, hung = new Set();
function wire(only) {
  if (!camp) return;
  for (const id of hung) if (!find1(id)) hung.delete(id);
  for (const d of desks) { const c = camFor(d), v = c && frames[c.id] ? picOf(c) : null; if (v) { if (!only || c === only) { hung.add(d.id); camp.frame(d.id, v); } } else if (hung.delete(d.id)) camp.frame(d.id, null); }
}
let inView = true, ready = false;
const rest3d = () => camp?.pause?.(document.hidden || !inView || $('tv').open || $('all').open || ($('dlg').open && !wide.matches));
new IntersectionObserver(e => { inView = e.at(-1).isIntersecting; rest3d(); }).observe($('view'));
(async () => {
  let pct = 0, slow; const said = p => { pct = Math.max(pct, Math.min(100, Math.round(p) || 0)); put($('loadtxt'), term('loading') + ', ' + pct + '%'); $('loadbar').firstChild.style.width = pct + '%'; $('loadbar').setAttribute('aria-valuenow', pct); };
  const alive = () => { clearTimeout(slow); slow = setTimeout(() => !ready && plain('The 3D camp stopped loading.'), 45e3); };
  said(0); alive();
  let gl = null; try { gl = document.createElement('canvas').getContext('webgl2'); } catch {}
  if (!gl) return clearTimeout(slow), plain('This browser cannot draw 3D right now.');
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  const done = () => { if (ready || flat) return; ready = true; clearTimeout(slow); camp?.sound?.(!!$('mute').dataset.on); said(100); measure(); $('load').classList.add('open'); setTimeout(() => $('load').hidden = true, 1400); };
  try {
    const { openCamp } = await import('./camp.js'); if (flat) return; alive();
    let early = false;
    const c = await openCamp($('scene'), { onPick: id => id === '#guard' ? view('tower') : id === '#tv' ? (pressed(null), camp.focus('tv')) : id.startsWith('#grave:') ? mound(id.slice(7)) : openFile(id), onReady: () => { early = true; if (camp) done(); }, onProgress: (n, t) => { if (!ready && !flat) { alive(); said(t > 0 ? n / t * 99 : 0); } }, onTick: place, onBooth: boothSays, onFail: e => { console.error(e); setTimeout(() => plain('The 3D camp stopped working.'), 0); } });
    if (flat) { c.dispose(); return; }
    camp = c; dress(); measure(); feed3d(); rest3d(); if (open) camp?.look(open); if (early) done();
    $('scene').addEventListener('webglcontextlost', e => { e.preventDefault(); setTimeout(() => plain('The graphics card dropped the 3D picture.'), 0); });
  } catch (e) { clearTimeout(slow); console.error(e); plain('The 3D camp did not load.'); }
})();

/* ---------- the booth on the watchtower: one screen per prisoner, a tap goes in, a tap on the picture comes back ---------- */
let watch1 = null;
function boothSays(what, id) {
  if (what === 'fail') { put($('boothtip'), 'The booth did not load. Pick another view.'); $('boothtip').hidden = false; return; }
  if (what === 'back') camp?.booth.back();
  watch1 = what === 'one' ? id : null; if (what === 'out' && $('views').querySelector('[data-v=booth]').getAttribute('aria-pressed') === 'true') pressed(null); $('one').hidden = !watch1; $('boothtip').hidden = what === 'out' || !!watch1; if (what !== 'out') put($('boothtip'), what === 'load' ? term('climbing') : 'Tap a screen to watch that prisoner.'); oneFill(); if (what === 'one') $('onebk').focus({ preventScroll: true });
}
function oneFill() {
  const d = watch1 && find1(watch1); if (!d) { camp?.booth?.rects(null); if (watch1) { watch1 = null; $('one').hidden = true; camp?.booth.back(); } return; }
  put($('onen'), desks.indexOf(d) + 1 + ' of ' + desks.length); put($('onenm'), d.name); put($('onejob'), d.job); const n = d.steps.length, sig = d.steps.map(s => +s.done || 0).join(''); if ($('oneq').dataset.s !== sig) { $('oneq').dataset.s = sig; $('oneq').replaceChildren(el('b', '', n ? term('quota') + ': ' + doneN(d) + ' of ' + n + ' done' : 'No steps set'), ...d.steps.map(s => el('i', s.done ? 'ok' : ''))); }
  $('onenow').replaceChildren(el('b', '', silent(d) ? 'Silent: ' : 'Now: '), silent(d) ? quietSay(d) : d.now || 'No word yet'); $('onebig').firstChild.textContent = reelOf(d.name) ? 'Recording of the work' : 'No recording yet'; oneRects();
}
function oneRects() { if (!watch1 || !camp) return; const o = $('view').getBoundingClientRect(), r = e => { const q = $(e).getBoundingClientRect(); return q.width ? { x: q.left - o.left, y: q.top - o.top, w: q.width, h: q.height } : null; }; camp.booth.rects({ big: r('onebig'), small: r('onecam') }); }
$('onebk').onclick = $('onebig').onclick = () => boothSays('back'); $('onep').onclick = () => camp?.booth.next(-1); $('onex').onclick = () => camp?.booth.next(1); $('onefile').onclick = () => openFile(watch1); new ResizeObserver(oneRects).observe($('one'));

/* ---------- live cameras: only in the installed desktop app, only windows the person switches on, never uploaded ---------- */
const PS=`$ErrorActionPreference='Stop'
$q=[string][char]34
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition ('using System;using System.Runtime.InteropServices;public struct GR{public int L,T,R,B;}public static class GW{[DllImport(~user32.dll~)]public static extern bool GetWindowRect(IntPtr h,out GR r);[DllImport(~user32.dll~)]public static extern bool PrintWindow(IntPtr h,IntPtr d,uint f);[DllImport(~user32.dll~)]public static extern bool IsIconic(IntPtr h);[DllImport(~user32.dll~)]public static extern bool IsWindow(IntPtr h);[DllImport(~user32.dll~)]public static extern bool IsHungAppWindow(IntPtr h);[DllImport(~user32.dll~)]public static extern bool SetProcessDPIAware();[DllImport(~user32.dll~)]public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr c);}').Replace('~',$q)
[void][GW]::SetProcessDPIAware()
try{[void][GW]::SetThreadDpiAwarenessContext([IntPtr](-4))}catch{}
$pp=$null
try{$pp=[Diagnostics.Process]::GetProcessById((Get-CimInstance Win32_Process -Filter ('ProcessId='+$PID)).ParentProcessId)}catch{}
$enc=[System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders()|Where-Object{$_.MimeType -eq 'image/jpeg'}
$par=New-Object System.Drawing.Imaging.EncoderParameters 1
$par.Param[0]=New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality),([long]62)
$h=[IntPtr][long]HANDLE
while([GW]::IsWindow($h) -and -not ($pp -and $pp.HasExited)){
$t=[DateTime]::UtcNow
if([GW]::IsIconic($h)){[Console]::Out.WriteLine('!minimized');Start-Sleep -Milliseconds 1500;continue}
if([GW]::IsHungAppWindow($h)){[Console]::Out.WriteLine('!busy');Start-Sleep -Milliseconds 1500;continue}
$r=New-Object GR
[void][GW]::GetWindowRect($h,[ref]$r)
$w=$r.R-$r.L;$e=$r.B-$r.T
if($w -gt 60 -and $e -gt 60){
$b=New-Object System.Drawing.Bitmap $w,$e
$g=[System.Drawing.Graphics]::FromImage($b)
$d=$g.GetHdc();$ok=[GW]::PrintWindow($h,$d,2);$g.ReleaseHdc($d);$g.Dispose()
if(-not $ok){$b.Dispose();[Console]::Out.WriteLine('!nopicture');Start-Sleep -Milliseconds 1500;continue}
$k=[Math]::Min(1.0,1280.0/$w)
$s=New-Object System.Drawing.Bitmap ([int]($w*$k)),([int]($e*$k))
$g=[System.Drawing.Graphics]::FromImage($s);$g.InterpolationMode='Bilinear';$g.DrawImage($b,0,0,$s.Width,$s.Height);$g.Dispose()
$m=New-Object System.IO.MemoryStream
$s.Save($m,[System.Drawing.Imaging.ImageCodecInfo]$enc,$par)
[Console]::Out.WriteLine([Convert]::ToBase64String($m.ToArray()))
$m.Dispose();$s.Dispose();$b.Dispose()
if((++$n)%50 -eq 0){[GC]::Collect()}}
$left=200-([DateTime]::UtcNow-$t).TotalMilliseconds
if($left -gt 0){Start-Sleep -Milliseconds ([int]$left)}}
[Console]::Out.WriteLine('!closed')`,LIST=String.raw`$ErrorActionPreference='Stop';$q=[string][char]34
Add-Type -TypeDefinition ('using System;using System.Text;using System.Collections.Generic;using System.Runtime.InteropServices;public static class GL{delegate bool CB(IntPtr h,IntPtr l);[DllImport(~user32.dll~)]static extern bool EnumWindows(CB c,IntPtr l);[DllImport(~user32.dll~)]static extern bool IsWindowVisible(IntPtr h);[DllImport(~user32.dll~,CharSet=CharSet.Unicode)]static extern int GetWindowText(IntPtr h,StringBuilder s,int n);[DllImport(~user32.dll~)]static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);[DllImport(~user32.dll~)]static extern int GetWindowLong(IntPtr h,int i);[DllImport(~dwmapi.dll~)]static extern int DwmGetWindowAttribute(IntPtr h,int a,out int v,int n);public static List<object[]> All(){List<object[]> r=new List<object[]>();EnumWindows(delegate(IntPtr h,IntPtr l){int c=0;DwmGetWindowAttribute(h,14,out c,4);if(!IsWindowVisible(h)||c!=0||(GetWindowLong(h,-20)&128)!=0)return true;StringBuilder s=new StringBuilder(300);GetWindowText(h,s,300);uint p;GetWindowThreadProcessId(h,out p);if(s.Length>0)r.Add(new object[]{h.ToInt64().ToString(),(int)p,s.ToString()});return true;},IntPtr.Zero);return r;}}').Replace('~',$q)
$j=[GL]::All()|ForEach-Object{[pscustomobject]@{id=$_[0];name=(Get-Process -Id $_[1] -ErrorAction SilentlyContinue).ProcessName;title=$_[2]}}|ConvertTo-Json -Compress
[Console]::Out.WriteLine([regex]::Replace((''+$j),'[^\x20-\x7e]',{param($m)'\u{0:x4}' -f [int][char]$m.Value}))`,WHY={'!minimized':'Minimized. Bring the window back to see it.','!busy':'The app is busy and not redrawing.','!closed':'The window was closed.','!nopicture':'Windows would not share this picture.'};
const ps=(s,on,end)=>{const p=app.childProcess.spawn('powershell.exe',['-NoProfile','-NonInteractive','-Command',s]);let b='';p.stdout.on('data',c=>{b+=c;const l=b.split(/\r?\n/);b=l.pop();l.forEach(x=>x&&on(x.trim()))});let er='';p.stderr.on('data',c=>er+=c);let over;const fin=e=>{if(!over){over=1;end?.(e)}};p.on('error',e=>fin(e.message));p.on('close',()=>{if(b.trim())on(b.trim());b='';fin(er.trim().split('\n')[0])});return p};
let camSays=null;const note=t=>$('camtxt').textContent=t;
function camCard(c) { let b = document.getElementById('cam' + c.id); if (!b) { b = el('button', 'cam'); b.type = 'button'; b.id = 'cam' + c.id; b.append(el('em', '', 'Connecting…'), el('b', '', c.name + ': ' + c.title)); b.onclick = () => { bigCam = c.id; big(); $('tv').showModal(); rest3d(); }; $('cams').append(b); } return b; }
function start(c) {
  cams.push(c); c.why = ''; $('cam' + c.id)?.remove(); const b = camCard(c);
  c.p = ps(PS.replace('HANDLE', c.id), x => {
    const m = b.querySelector('em'); if (x[0] === '!') { c.why = WHY[x] || x; dark(c, c.why); return; }
    if (c.dec) return; c.dec = 1;
    createImageBitmap(new Blob([Uint8Array.from(atob(x), q => q.charCodeAt(0))], { type: 'image/jpeg' })).then(bmp => {
      c.dec = 0; if (!cams.includes(c)) { bmp.close(); return; }
      frames[c.id]?.bmp.close(); frames[c.id] = { bmp, at: Date.now() };
      let i = b.querySelector('canvas'); if (!i) { m.textContent = ''; i = el('canvas'); b.prepend(i); b.append(el('span', 'tag', 'Live')); }
      paint(i, c); if (bigCam === c.id) big();
      liveFrame(c); wire(c); if (flat) for (const e of $('crew').children) { const d = find1(e.dataset.id); if (d && camFor(d) === c) screen(e.querySelector('.tv'), d); }
    }).catch(() => { c.dec = 0; });
  }, e => { if (!cams.includes(c)) return; cams = cams.filter(q => q !== c); dark(c, e ? 'Camera failed: ' + e : c.why || 'Camera stopped.'); b.disabled = true; picks(); });
}
function paint(v, c) { const p = frames[c.id].bmp; if (v.width !== p.width || v.height !== p.height) { v.width = p.width; v.height = p.height; } v.getContext('2d').drawImage(p, 0, 0); }
function dark(c, why) { const had = frames[c.id], b = $('cam' + c.id); had?.bmp.close(); delete frames[c.id]; if (b) { b.querySelector('canvas')?.remove(); b.querySelector('.tag')?.remove(); b.querySelector('em').textContent = why; } if (had) draw(); }
setInterval(() => cams.forEach(c => { const f = frames[c.id]; if (f && Date.now() - f.at > 5000) dark(c, 'No new picture for 5 seconds. The app may be busy.'); }), 1000);
function stop(c) { cams = cams.filter(x => x !== c); frames[c.id]?.bmp.close(); delete frames[c.id]; c.p?.kill().catch(() => {}); document.getElementById('cam' + c.id)?.remove(); if (bigCam === c.id) $('tv').close(); draw(); }
let rest = [], zt;
document.addEventListener('visibilitychange', () => {
  rest3d(); clearTimeout(zt);
  if (document.hidden) zt = setTimeout(() => { rest = cams.slice(); rest.forEach(stop); picks(); }, 3e4);
  else { if (rest.length) { rest.splice(0).forEach(start); picks(); } if (answered) { listen(); draw(); } }
});
function picks(){const k=$('picks');k.replaceChildren(...[...cams.filter(c=>!wins.some(w=>w.id===c.id)),...wins].map(w=>{const on=cams.find(c=>c.id===w.id),b=el('button','b'+(on?'':' off'),(on?'Stop ':'Watch ')+w.name+': '+(txt(w.title).length>40?txt(w.title).slice(0,39)+'…':txt(w.title)));b.title=w.title;b.onclick=()=>{on?stop(on):start(w);picks()};return b}));const r=el('button','b off','Look for windows');r.onclick=find;k.append(r)}
function find(){let t='';note('Looking for open windows…');ps(LIST,x=>t+=x,e=>{try{if(e&&!t)throw Error(e);wins=[].concat(JSON.parse(t||'[]')).filter(w=>/^\d+$/.test(w.id)&&!/^(TextInputHost|ApplicationFrameHost)$/.test(w.name)).map(w=>({...w,name:txt(cfg.apps[w.name])||w.name}));note(wins.length?'Pick a window to watch it live. The picture stays on this computer.':'No open windows found.')}catch(x){note('Could not list the windows: '+(e||x.message))}picks()})}
(async()=>{const d=await window.claude?.use?.('desktop').catch(()=>null);if(d?.childProcess){app=d;const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');x.fillStyle='#3a2468';x.fillRect(0,0,256,256);x.fillStyle='#ff8a2b';x.beginPath();x.moveTo(150,96);x.lineTo(256,190);x.lineTo(256,256);x.lineTo(190,256);x.fill();x.fillStyle='#15112e';x.fillRect(60,120,16,136);x.fillRect(150,120,16,136);x.fillRect(44,92,140,40);x.fillStyle='#cfd8f5';x.beginPath();x.moveTo(30,92);x.lineTo(114,32);x.lineTo(198,92);x.fill();x.fillStyle='#ff3a30';x.beginPath();x.arc(114,110,14,0,7);x.fill();d.app.dock.setIcon(c.toDataURL('image/png')).catch(()=>{});(camSays=()=>note('Watch '+cfg.appsLine+' live. The picture stays on this computer.'))();picks()}
else{const s=await d?.install?.state?.().catch(()=>null);(camSays=()=>note('Snapshots update here on any device. For live video of '+cfg.appsLine+', install this page as an app on the computer that runs them'+(s==='available'||s==='installed'?'.':', from the Claude desktop app.')))();if(s==='available'||s==='installed'){const b=el('button','b',s==='installed'?'Open the app':'Install the app');b.onclick=()=>d.install[s==='installed'?'open':'request']().catch(e=>note('That did not work: '+e.message));$('picks').append(b)}}})();
/* ---------- the camp's records ---------- */
const PLACES = { crewh: 'crew', radioh: 'radio', totalh: 'total', how: 'how', static: 'onair', shelfh: 'shelf', noshelf: 'noshelf', camsh: 'cams', roundsh: 'rounds', roundshow: 'roundshow', puntxt: 'discipline', allorderh: 'camporder' };
function dress() { try { camp?.config?.(cfg); } catch (e) { console.error(e); } }
function wear(raw) {
  cfg = merge(raw); for (const [id, k] of Object.entries(PLACES)) put($(id), term(k)); const css = document.documentElement.style;
  for (const [k, v] of [['--lamp', cfg.accent], ['--red', cfg.alarm]]) v ? css.setProperty(k, v) : css.removeProperty(k);
  for (const b of $('views').children) { put(b, cfg.views[b.dataset.v]); b.hidden = !cfg.punishments && /^(row|graves)$/.test(b.dataset.v); }
  put($('ttl'), txt(hq.title) || cfg.title); if (!wins.length) camSays?.(); dress();
}
const lamp = (c, t) => { $('live').className = c; put($('live').lastChild, t); };
wear(null); draw();
(async () => {
  const t = setTimeout(() => { if (!answered) { lamp('off', 'No signal'); put($('empty'), 'The camp is not answering. Check that you are signed in, then open this page again.'); } }, 1e4);
  const db = await openStore(); if (!db) { lamp('off', 'No signal'); return; } DB = db;
  const bad = e => { clearTimeout(t); lamp('off', 'No signal'); $('empty').hidden = false; put($('empty'), 'The camp could not be read: ' + (e?.message || e)); };
  let rawDesks = [];
  const seat = () => { desks = rawDesks.map(x => clean(x.id, x.data())).sort((a, b) => a.order - b.order); };
  try { db.doc('hq/config').onSnapshot(s => { wear(s.exists ? s.data() : null); crimes = crimesOf(hq); seat(); draw(); }, () => {}); } catch {}
  try { db.collection('deliveries').onSnapshot(s => { goods = s.docs.map(x => good(x.id, x.data())); shelf(); }, () => {}); } catch {}
  db.doc('hq/main').onSnapshot(s => { hq = { ...(s.exists ? obj(s.data()) : {}) }; hq.rounds = arr(hq.rounds); hqIn = true; crimes = crimesOf(hq); put($('ttl'), txt(hq.title) || cfg.title); put($('goal'), txt(hq.goal)); guard(); fillLabels(); if (answered) draw(); else { radio(); feed3d(); } if (hqIn) court(); }, bad);
  db.collection('desks').onSnapshot(s => { clearTimeout(t); answered = true; lamp('on', 'Live'); rawDesks = s.docs; seat(); listen(); draw(); }, bad);
  /* orders are extra: if they can't be read, the rest of the page doesn't care */
  try { db.collection('orders').onSnapshot(s => { orders = s.docs.map(x => ({ ...obj(x.data()), id: x.id })); radio(); shelf(); }, () => {}); } catch {}
  setInterval(() => { if (desks.length && !document.hidden) { listen(); draw(); } }, 3e4);
})();
