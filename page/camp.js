// Runs the 3D camp: light, camera, who stands where, the hanging screens and the searchlight.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildWorld } from './world.js';
import { loadPeople } from './people.js';
import { makeShow, makeSound } from './show.js';
import { makeTV } from './tv.js';
import { reelBank, reelOf } from './reels.js';
import { makeBooth } from './booth.js';

const TRADES = ['mine', 'forge', 'saw', 'type', 'sort', 'scout'];
const TROUBLE = ['stuck', 'drift', 'quiet', 'waiting'];
const v = (x, y, z) => new THREE.Vector3(x, y, z);
const VIEWS = {
  camp: [v(19.4, 23.6, 43.6), v(3.4, .2, 8.8)], hall: [v(0, 11.4, 16.2), v(0, 3.35, -1.6)], bunks: [v(-8.1, 6.6, .7), v(-10.9, .55, -3.5)], mess: [v(-9.2, 5.2, 11.5), v(-10.4, .8, 1.8)], cooler: [v(10.4, 4.6, 11.8), v(10.5, .9, 2.8)],
  office: [v(10.9, 10.2, .5), v(10.6, .6, -2.75)], tower: [v(8.8, 12, -3.2), v(3.2, 9.8, -11.2)],
  tv: [v(1.5, 5.0, 4.2), v(0, 5.2, -4.8)],
};

export async function openCamp(canvas, { onPick = () => {}, onReady = () => {}, onProgress = () => {}, onTick = () => {}, onFail = () => {}, onBooth = () => {}, base = '3d/', still = false, instant = still, level = null } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' }); if (matchMedia?.('(pointer: coarse)').matches) queueMicrotask(() => { canvas.style.touchAction = 'pan-y'; }); // a finger can still scroll the page past the camp
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.22;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0x343b43, .0105);
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environment = env; scene.environmentIntensity = .13;
  const camera = new THREE.PerspectiveCamera(32, 1, .3, 320); camera.position.copy(VIEWS.camp[0]);
  const controls = new OrbitControls(camera, canvas); controls.target.copy(VIEWS.camp[1]); controls.enableDamping = true; controls.dampingFactor = .09; controls.minDistance = 2.2; controls.maxDistance = 62; controls.maxPolarAngle = 1.5; controls.zoomSpeed = .7;

  let worldN = 0, crewN = 0; const tell = () => onProgress(Math.min(99, Math.round(worldN * 1.6 + crewN * 74)), 100);
  const world = buildWorld(base, () => { worldN++; tell(); }); scene.add(world.group);
  const crew = await loadPeople(base, (a, b) => { crewN = b ? a / b : 0; tell(); });

  // ---------- light ----------
  scene.add(new THREE.HemisphereLight(0x8f98a0, 0x5c5a57, .74));
  const moon = new THREE.DirectionalLight(0xbcc3c9, .78); moon.position.set(-19, 27, -13); moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048); Object.assign(moon.shadow.camera, { left: -27, right: 27, top: 22, bottom: -22, near: 4, far: 75 }); moon.shadow.bias = -.0006; moon.shadow.normalBias = .04; moon.shadow.autoUpdate = false; scene.add(moon);
  const lamps = world.lampSpots.map((p, i) => { const cold = i === 7, l = new THREE.PointLight(cold ? 0xa9c4d8 : 0xffb469, cold ? 13 : i < 4 ? 21 : 15, 12, 1.75); l.position.copy(p); scene.add(l); return l; });
  // one lamp of the hall throws real shadows, straight down, so people stand on the floor
  const key = new THREE.SpotLight(0xffcf9c, 130, 22, .82, .75, 1.7); key.position.set(1.5, 9.5, 2.2); key.target.position.set(0, 0, -.3); key.castShadow = true; key.shadow.mapSize.set(1536, 1536); key.shadow.bias = -.0004; key.shadow.normalBias = .03; key.shadow.camera.near = 3; key.shadow.camera.far = 14; key.shadow.radius = 5; key.shadow.autoUpdate = false; scene.add(key, key.target);
  const beam = new THREE.SpotLight(0xfff0cc, 560, 60, .078, .5, 1.55); scene.add(beam, beam.target); beam.position.copy(world.lampHead.position);
  const fires = [[-12.5, .75, -1.9], [7.7, .6, -4.4]].map(p => { const l = new THREE.PointLight(0xff6a22, 6, 4.5, 2); l.position.set(...p); scene.add(l); return l; });

  const extra = fires.slice(); { const l = new THREE.PointLight(0xffb870, 4.5, 5, 1.8); extra.push(l); l.position.set(world.TOWER.x + .5, world.TOWER.h + 1.95, world.TOWER.z + .9); scene.add(l); }
  // smoke, breath and light beams sit on their own layer, so the contact shading doesn't take them for solid things
  camera.layers.enable(1); const airy = () => scene.traverse(o => { if (o.isSprite || (o.isMesh && !o.isInstancedMesh && !Array.isArray(o.material) && o.material.transparent && !o.material.isMeshPhysicalMaterial)) o.layers.set(1); });
  // ---------- picture ----------
  let composer = null, q = null;
  function quality(l) {
    if (l === q) return; q = l; composer?.dispose(); composer = null;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, l >= 2 ? 1.5 : l === 1 ? 1.25 : 1) * (l < 0 ? .72 : 1)); for (const e of extra) e.visible = l > 0; shadowDirty = 3;
    if (l > 0) {
      const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); composer = new EffectComposer(renderer, target); composer.addPass(new RenderPass(scene, camera));
      if (l > 1) { const ao = new GTAOPass(scene, camera, 4, 4); ao.updateGtaoMaterial({ radius: .55, distanceExponent: 1.4, thickness: 1.2, scale: 1.25, samples: 12 }); ao.blendIntensity = .85; const full = ao.setSize.bind(ao); ao.setSize = (w, h) => full(Math.ceil(w / 2), Math.ceil(h / 2)); // contact shading is soft anyway: a quarter of the pixels will do
        const draw0 = ao.render.bind(ao); ao.render = (...a) => { camera.layers.disable(1); draw0(...a); camera.layers.enable(1); }; composer.addPass(ao); }
      composer.addPass(new UnrealBloomPass(new THREE.Vector2(4, 4), .34, .55, 1.0)); composer.addPass(new OutputPass());
    }
    W = 0; size();
  }
  let W = 0, HH = 0, shadowDirty = 3;
  function size() { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h || (w === W && h === HH)) return; W = w; HH = h; renderer.setSize(w, h, false); composer?.setPixelRatio(renderer.getPixelRatio()); composer?.setSize(w, h); camera.aspect = w / h; camera.fov = w / h < 1 ? 46 : w / h < 1.45 ? 38 : 32; camera.updateProjectionMatrix(); shift(); }

  // ---------- people ----------
  const people = new Map(), taken = [];
  const guard = crew.spawn('g1'); guard.root.position.copy(world.towerSpot); guard.play('aim'); scene.add(guard.root);
  const patrol = crew.spawn('g2'), dog = crew.spawn('dog'); patrol.root.position.copy(world.patrol[0]); dog.root.position.copy(world.patrol[0]).add(v(-1, 0, .6)); patrol.cold = dog.cold = guard.cold = true; scene.add(patrol.root, dog.root);
  const sound = makeSound(), looks = new Map(), show = makeShow({ scene, crew, world, camera, renderer, guard, patrol, dog, siren: extra[2], sound });
  const tv = makeTV({ crew, world, renderer, env, group: scene });
  // ---------- moving pictures and the booth on the tower ----------
  const reels = reelBank(() => reduced()); let roster = [], rects = null, rollN = 0;
  const booth = makeBooth({ renderer, crew, base, reels, scene, airy: () => airy(), sound, list: () => roster, onDive: id => onBooth('one', id), onLoad: e => onBooth(e ? 'fail' : 'room'),
    bench: (id, cam) => { const p = people.get(id); if (!p) return false; const a = p.actor.root.position; cam.position.set(a.x + 1.15, a.y + 2.15, a.z + 2.5); cam.lookAt(a.x, a.y + .98, a.z); return true; } });
  let snap = false, held = null, given = null, before = null, hurry = 0, stillT = 0;
  let leg = 0, errand = null, lastRound = null, visitN = 0;
  const stroll = () => { leg = (leg + 1) % world.patrol.length; patrol.walk([world.patrol[leg]], { speed: 1.05, then: () => { patrol.play('look'); const n = visitN; setTimeout(() => { if (!errand && !dead && n === visitN) stroll(); }, 2600); } }); };
  stroll();
  const LOOKS = ['p1', 'p2', 'p3', 'p4', 'p5'];

  const STAND = { mine: [.26, -.23], forge: [.2, 0], saw: [.2, 0], type: [.2, .12], sort: [0, .12] }; // so the tools meet the work
  function place(p) { // where this mood belongs
    const s = p.station, [up, near] = STAND[p.d.trade] || [0, 0], seated = p.d.trade === 'type', bench = s ? { at: s.spot.clone().add(v(0, up, near)), yaw: 0, act: TRADES.includes(p.d.trade) ? p.d.trade : 'mine', cold: s.yard } : { at: v(-1.9 + (p.n % 5) * 1.35, .04, 10.4 + (p.n % 2) * .9), yaw: 0, act: 'idle', cold: true };
    if (!['stuck', 'checking', 'done', 'queued'].includes(p.d.mood)) p.seat(null); // back at the bench: someone else can have the seat
    // when a room is full the next ones take the second row instead of standing inside each other
    const pick = (list, kind, shifts) => { const i = p.seat(kind), c = list[i % list.length], lap = Math.floor(i / list.length), [x, y, z, turn] = shifts[Math.min(lap, shifts.length) - 1] || [0, 0, 0]; return { ...c, p: c.p.clone().add(v(x, y, z)), yaw: turn ?? c.yaw }; };
    switch (p.d.mood) {
      case 'stuck': { const c = pick(world.cells, 'cell', [[.6, 0, -1.1], [.55, 0, .75], [-.35, 0, -1.4]]); return { at: c.p, yaw: c.yaw, act: 'frozen', cold: true, off: .45 }; }
      case 'checking': { const c = pick(world.office, 'office', [[.65, 0, .65], [0, 0, 1]]); return { at: c.p, yaw: c.yaw, act: 'idle', off: .4 }; }
      case 'done': { const c = pick(world.meals, 'meal', [[0, 0, 1.24, Math.PI], [.55, 0, 0], [.55, 0, 1.24, Math.PI]]); return { at: c.p, yaw: c.yaw, act: 'eat' }; }
      case 'queued': { const c = pick(world.bunks, 'bunk', [[0, -1, 0], [0, -1.55, 2]]); return { at: c.stand, yaw: 0, act: 'lie', bed: c.p }; }
      case 'waiting': return { ...bench, at: s && seated ? s.spot.clone().add(v(.95, 0, -.1)) : bench.at, act: 'wave' };
      case 'quiet': return { ...bench, act: s && seated ? 'doze' : 'sleep' };
      case 'drift': return s ? { at: s.side, yaw: .7, act: 'look' } : { ...bench, act: 'look' };
      default: return bench;
    }
  }
  const seats = {}; let rowN = -1;
  function seatFor(id) { return kind => { if (!kind) { for (const k of Object.keys(seats)) seats[k] = seats[k].map(x => x === id ? null : x); return 0; } const s = (seats[kind] ||= []); for (const k of Object.keys(seats)) if (k !== kind) seats[k] = seats[k].map(x => x === id ? null : x); let i = s.indexOf(id); if (i < 0) { i = s.findIndex(x => !x); if (i < 0) i = s.length; s[i] = id; } return i; }; }

  function set(desks, hq) {
    if (hq) { const list = Array.isArray(hq.punishments) ? hq.punishments : []; try { tv.feed(list, e => looks.get(String(e.who).toLowerCase())); } catch (e) { console.error(e); } }
    if (show.on) { held = [desks, hq || held?.[1] || null]; return; } given = [desks, hq || given?.[1] || null];
    roster = desks.map(d => { const s = Array.isArray(d.steps) ? d.steps : []; return { id: d.id, name: d.name || d.id, reel: reelOf(d.name), done: s.filter(x => x?.done).length, of: s.length, bad: TROUBLE.includes(d.mood) }; });
    const here = new Set(desks.map(d => d.id));
    for (const [id, p] of people) if (!here.has(id)) { if (p.station) { taken[p.station.i] = null; clearStation(p.station); } for (const k of Object.keys(seats)) seats[k] = seats[k].map(x => x === id ? null : x); if (p.lying) p.actor.root.position.copy(p.lying); p.actor.cold = false; if (watching === p) watching = null; leaving.add(p.actor); people.delete(id); p.actor.walk(world.route(p.actor.root.position, world.gate), { then: () => { leaving.delete(p.actor); p.actor.dispose(); } }); }
    desks.forEach((d, n) => { try {
      let p = people.get(d.id); const fresh = !p;
      if (fresh) {
        const idx = freeIndex(), look = LOOKS.includes(d.look) ? d.look : LOOKS[idx % 5];
        p = { id: d.id, n: idx, d, seat: seatFor(d.id), actor: crew.spawn(look, { number: String(n + 1).padStart(3, '0'), hat: true }), mood: '', img: null, url: '', frameAt: -1e9 }; p.actor.root.userData.id = d.id; scene.add(p.actor.root); people.set(d.id, p); looks.set(String(d.name || '').toLowerCase(), { look, number: String(n + 1).padStart(3, '0') });
      }
      if (!p.station) { // also for those who waited in the yard until a bench came free
        const order = [5, 6, 4, 7, 1, 2, 0, 3, 10, 9, 11, 8].find(i => !taken[i]); if (order !== undefined) { taken[order] = d.id; p.station = world.stations[order]; }
      }
      p.d = d;
      if (p.station && p.trade !== d.trade) { p.trade = d.trade; const t = TRADES.includes(d.trade) ? d.trade : 'mine'; for (const [k, g] of Object.entries(p.station.sets)) g.visible = k === t; }
      const sig = [d.mood, d.trade, p.station?.i].join('|');
      if (p.mood !== sig || snap) {
        p.mood = sig; p.peek = null; p.rush = 0; const w = place(p), r = p.actor.root;
        const settle = () => { if (p.mood !== sig) return; r.position.copy(w.bed || w.at); r.rotation.y = w.yaw; p.actor.play(w.act); p.actor.cold = !!w.cold; p.lying = w.bed ? w.at : null; }; p.goal = w.at;
        if (fresh || instant || snap) settle(); else { if (p.lying) r.position.copy(p.lying); p.lying = null; const near = r.position.distanceTo(w.at); if (near < .35) settle(); else { p.actor.cold = false; p.actor.walk(near < 1.3 ? [w.at] : world.route(r.position, w.at), { speed: near < 1.3 ? .9 : 1.35, then: settle }); } }
      }
      paint(p);
    } catch (e) { console.error('One record could not be shown', d?.id, e); } });
    for (const s of world.stations) if (!taken[s.i] && s.painted !== '-') clearStation(s); world.crowd(world.stations.some(s => s.yard && taken[s.i]));
    if (hq) { const rounds = Array.isArray(hq.rounds) ? hq.rounds : [], last = rounds[rounds.length - 1], key2 = last ? `${last.at}|${last.who}` : '';
    if (lastRound !== null && key2 !== lastRound && last) visit(last.who); lastRound = key2; } // no hq yet: an old round is not a new visit
    if (hq) { const list = Array.isArray(hq.punishments) ? hq.punishments : []; try { show.corner(list); if (viewNow === 'row' && !show.on && rowN !== show.graves().length) focus('row'); rowN = show.graves().length; } catch (e) { console.error(e); } for (const p of people.values()) { const n = String(p.d.name || '').toLowerCase(); p.actor.bandage(list.some(x => x.kind === 'beating' && String(x.who).toLowerCase() === n && Date.now() - Date.parse(x.at) < 864e5)); } }
    shadowDirty = 3;
  }
  // ---------- the parade ground (show.js): plays one recorded punishment, then puts everything back ----------
  function punish(entry, { onLine = () => {}, onEnd = () => {}, still: calm = false } = {}) {
    if (show.on || dead || !W) return false; closeBooth(); const id = String(entry.who).toLowerCase(), p = [...people.values()].find(p => String(p.d.name || '').toLowerCase() === id || p.id === entry.who), l = looks.get(id);
    before = { ended: false, pos: (flight ? flight.b : camera.position).clone(), rot: camera.quaternion.clone(), at: (flight ? flight.d : controls.target).clone(), fov: camera.fov, onEnd, kind: entry.kind }; flight = null; controls.enabled = false; visitN++; errand = null; stillT = 0;
    for (const a of leaving) a.root.visible = false; for (const q of people.values()) unpeek(q);
    const was = sound.on; if (calm) sound.on = false;
    show.start({ entry, actor: p?.actor || null, look: l?.look, number: l?.number, line: onLine, crowd: [...people.values()].filter(q => q !== p).map(q => { if (q.lying) { q.actor.root.position.copy(q.lying); q.lying = null; } q.actor.root.rotation.x = 0; return q.actor; }), done: () => endShow() });
    // the lens fits the free part of the picture between the panels
    camera.fov = Math.max(34, Math.min(66, Math.atan(Math.tan(.42) / ((W - (covered && W > covered + 200 ? covered : 0)) / HH)) * 2 * 180 / Math.PI)); camera.updateProjectionMatrix(); shadowDirty = 3;
    if (calm) { const key = show.still[entry.kind]; for (let i = 0; i < 400 && show.on && show.time() < key; i++) step(.05); show.frozen = true; stillT = performance.now(); onLine(null); sound.on = was; }
    return true;
  }
  function endShow() {
    if (!before) return; const b = before; before = null; show.stop(); controls.enabled = !walk; camera.position.copy(b.pos); camera.quaternion.copy(b.rot); controls.target.copy(b.at); camera.fov = b.fov; W = 0; size(); if (walk) { camera.fov = 58; camera.updateProjectionMatrix(); }
    for (const a of leaving) a.root.visible = true; for (const p of people.values()) p.actor.root.visible = true;
    patrol.root.position.copy(world.patrol[0]); dog.root.position.copy(world.patrol[0]).add(v(-1, 0, .6)); dog.play('idle'); leg = 0; stroll();
    const last = held || given; held = null; snap = true; try { if (last) set(last[0], last[1]); } finally { snap = false; } hurry = 25; shadowDirty = 3; b.onEnd();
  }
  // ---------- nobody leaves the bench, but now and then one of them looks up: at the television, or at what is going on in the yard. Then works faster ----------
  let peekT = 6; const unpeek = p => { if (!p.peek) return; const q = p.peek; p.peek = null; if (p.mood === q.mood) { p.actor.root.rotation.y = q.yaw; p.actor.play(q.act, { fade: .3 }); } };
  function glance(at, not) { const free = [...people.values()].filter(p => p !== not && p.station && !p.peek && !p.rush && !p.actor.walking && /^(working|waiting|quiet)$/.test(p.d.mood) && p.actor.root.position.distanceTo(p.goal || at) < .6); if (!free.length) return; const p = free[Math.floor(Math.random() * free.length)], r = p.actor.root; p.peek = { t: 0, yaw: r.rotation.y, act: p.actor.action, to: Math.atan2(at.x - r.position.x, at.z - r.position.z), mood: p.mood, up: at.y > 2, at: at.clone() }; }
  const at0 = q => q.at, RUSH = { sort: 'hurry_sort', type: 'hurry_type' }, CALM = { hurry_sort: 'sort', hurry_type: 'type' };
  // double speed for the hammers; those who sort and type have a hurried way of their own
  function busyness(p, dt) { const fast = (hurry && !show.on) || p.rush, a = p.actor; if (!a.walking && !p.peek) { if (fast && RUSH[a.action]) a.play(RUSH[a.action], { fade: .3, at: 0 }); else if (!fast && CALM[a.action]) a.play(CALM[a.action], { fade: .3 }); } return fast && !CALM[a.action] ? dt * 2 : dt; }
  function peeking(p, dt) {
    if (p.rush) p.rush = Math.max(0, p.rush - dt); const q = p.peek; if (!q) return; const r = p.actor.root, was = q.t; q.t += dt; const turn = Math.atan2(Math.sin(q.to - q.yaw), Math.cos(q.to - q.yaw)), k = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
    const sits = p.actor.def.seat || q.act === 'hurry_type'; if (!was) { if (q.up && sits) { q.to = q.yaw; q.sits = 1; } else p.actor.play(q.up ? 'tv_stare' : 'gawk', { fade: .3 }); if (q.up) p.actor.glance(at0(q), 'stare', .9); } if (was < .9 && q.t >= .9 && !q.sits) p.actor.hitT = 0; // sees it, flinches
    r.rotation.y = q.yaw + turn * k(q.t / .5) * (1 - k((q.t - 1.9) / .4)); if (q.t >= 2.3) { unpeek(p); p.rush = 9; }
  }
  const leaving = new Set();
  const freeIndex = () => { const u = new Set([...people.values()].map(p => p.n)); let i = 0; while (u.has(i)) i++; return i; };

  function visit(who) { // the patrol walks over for a real inspection
    const p = [...people.values()].find(p => p.id === who || String(p.d.name || '').toLowerCase() === String(who || '').toLowerCase()); if (!p || still) return;
    errand = p; const mine = ++visitN, beside = { stuck: [.25, -1.7], done: [.5, -.6], queued: [.6, .5], checking: [.75, -.35] }[p.d.mood];
    const to = !beside && p.station ? p.station.spot.clone().add(v(-1, 0, -.35)) : (p.goal || p.actor.root.position).clone().add(v(beside?.[0] ?? .9, 0, beside?.[1] ?? .5)); to.y = .08;
    patrol.walk(world.route(patrol.root.position, to), { speed: 1.6, then: () => { const a = p.actor.root.position; patrol.root.rotation.y = Math.atan2(a.x - patrol.root.position.x, a.z - patrol.root.position.z); patrol.play('inspect'); setTimeout(() => { if (dead || mine !== visitN) return; patrol.walk(world.route(patrol.root.position, world.patrol[0]), { speed: 1.3, then: () => { errand = null; leg = 0; stroll(); } }); }, 14000); } });
  }

  // ---------- hanging screens ----------
  function clearStation(s) { for (const g of Object.values(s.sets)) g.visible = false; const c = s.canvas.getContext('2d'); c.fillStyle = '#0d0e0c'; c.fillRect(0, 0, 640, 384); c.fillStyle = '#3c3d35'; c.font = '34px "PT Sans Narrow", "Arial Narrow", sans-serif'; c.textAlign = 'center'; c.fillText('No one on this bench', 320, 200); s.map.needsUpdate = true; s.painted = '-'; }
  const MOODCOL = { working: '#a9c08a', quiet: '#e08a4a', drift: '#e08a4a', stuck: '#e0503c', waiting: '#f0c04a', checking: '#d8c48a', done: '#d6d0c0', queued: '#9a988a' };
  function cover(c, img, w, h) { const k = Math.max(640 / w, 384 / h); c.drawImage(img, (640 - w * k) / 2, (384 - h * k) / 2, w * k, h * k); }
  function bar(c, d, live) { const steps = Array.isArray(d.steps) ? d.steps : [], done = steps.filter(x => x?.done).length; c.fillStyle = 'rgba(16,16,13,.86)'; c.fillRect(0, 328, 640, 56); c.fillStyle = MOODCOL[d.mood] || '#cfd6ea'; c.beginPath(); c.arc(38, 356, 10, 0, 7); c.fill(); c.fillStyle = '#fff'; c.font = '600 32px "PT Sans Narrow", "Arial Narrow", sans-serif'; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText(String(d.name || '').slice(0, 18), 62, 367); c.textAlign = 'right'; c.fillStyle = '#d3ccb8'; c.fillText(steps.length ? `${done} of ${steps.length}` : '', 608, 367); }
  // two screens a picture at most, and only those big enough to be watched
  const sf = new THREE.Frustum(), sm = new THREE.Matrix4(), sb = new THREE.Sphere(v(0, 0, 0), .8);
  function roll() {
    if (show.on || booth.on) return; const now = performance.now(), L = [], f = 1 / Math.tan(camera.fov * Math.PI / 360) * HH / 2; sf.setFromProjectionMatrix(sm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const p of people.values()) { const s = p.station; if (!s || !reelOf(p.d.name) || now - p.frameAt < 6000) continue; s.screen.getWorldPosition(sb.center); const d = sb.center.distanceTo(camera.position), size = .9 * f / d; if (size < 18 || !sf.intersectsSphere(sb)) continue; const im = reels.frame(p.d.name, d); if (im && now - (s.rolled || 0) > (reduced() ? 5000 : 75)) L.push([s.rolled || 0, s, im, p.d]); }
    L.sort((a, b) => a[0] - b[0]).slice(0, q > 0 ? 3 : 1).forEach(([, s, im, d]) => { const c = s.canvas.getContext('2d'); try { cover(c, im, im.videoWidth || im.naturalWidth || im.width, im.videoHeight || im.naturalHeight || im.height); } catch { return; } bar(c, d); s.painted = 'reel'; s.rolled = now; s.map.needsUpdate = true; });
  }
  function paint(p) {
    const s = p.station; if (!s || performance.now() - p.frameAt < 6000 || (s.painted === 'reel' && reelOf(p.d.name))) return;
    const d = p.d, moving = x => x?.film === true || /\.(mp4|webm)$/.test(x?.url || ''), shot = Array.isArray(d.shots) ? d.shots.findLast(x => !moving(x) || x.still) : null, url = moving(shot) ? shot.still : shot?.url, img = url ? p.img : null; // the last picture stays up until the next one has arrived
    if (!url) { p.url = ''; p.img = null; } else if (p.url !== url) { p.url = url; const i = new Image(), here = () => p.url === url && people.get(p.id) === p; i.crossOrigin = 'anonymous'; i.onload = () => { if (here()) { p.img = i; paint(p); } }; i.onerror = () => { if (here()) { p.img = null; paint(p); } }; i.src = url; }
    const steps = Array.isArray(d.steps) ? d.steps : [], done = steps.filter(x => x?.done).length;
    const sig = [img ? img.src : '', d.now, d.name, d.mood, done, steps.length].join('|'); if (s.painted === sig) return; s.painted = sig;
    const c = s.canvas.getContext('2d'), col = MOODCOL[d.mood] || '#cfd6ea'; let pic = false; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    if (img) { try { cover(c, img, img.naturalWidth, img.naturalHeight); c.getImageData(0, 0, 1, 1); pic = true; } catch { s.canvas.width = 640; } }
    if (!pic) {
      const g = c.createLinearGradient(0, 0, 0, 384); g.addColorStop(0, '#2b2f28'); g.addColorStop(1, '#131511'); c.fillStyle = g; c.fillRect(0, 0, 640, 384);
      c.fillStyle = '#ece6d6'; c.font = '600 54px "PT Sans Narrow", "Arial Narrow", sans-serif'; const words = String(d.now || d.job || 'Nothing reported yet').split(/\s+/); let line = '', y = 74, rows = 0; for (const w of words) { if (c.measureText(line + w).width > 575 && line) { c.fillText(line, 32, y); y += 60; line = ''; if (++rows > 2) { line = ''; break; } } line += w + ' '; } if (rows < 3) c.fillText(line, 32, y);
      c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(32, 296, 576, 16); c.fillStyle = col; c.fillRect(32, 296, 576 * (steps.length ? done / steps.length : 0), 12);
    }
    c.fillStyle = 'rgba(16,16,13,.86)'; c.fillRect(0, 328, 640, 56); c.fillStyle = col; c.beginPath(); c.arc(38, 356, 10, 0, 7); c.fill(); c.fillStyle = '#fff'; c.font = '600 32px "PT Sans Narrow", "Arial Narrow", sans-serif'; c.fillText(String(d.name || p.id).slice(0, 18), 62, 367); c.textAlign = 'right'; c.fillStyle = '#d3ccb8'; c.fillText(steps.length ? `${done} of ${steps.length}` : '', 608, 367); s.map.needsUpdate = true;
  }
  function frame(id, src) { const p = people.get(id), s = p?.station; if (!s) return; if (!src) { p.frameAt = -1e9; s.painted = ''; paint(p); return; } if (!src.width) return; const c = s.canvas.getContext('2d'); try { cover(c, src, src.width, src.height); } catch { return; } c.textAlign = 'left'; c.fillStyle = 'rgba(16,16,13,.84)'; c.fillRect(0, 334, 640, 50); c.fillStyle = '#ff4338'; c.beginPath(); c.arc(34, 359, 10, 0, 7); c.fill(); c.fillStyle = '#fff'; c.font = '600 30px "PT Sans Narrow", "Arial Narrow", sans-serif'; c.fillText('LIVE  ' + String(p.d.name || id).slice(0, 18), 56, 370); s.painted = 'live'; s.map.needsUpdate = true; p.frameAt = performance.now(); }
  document.fonts?.ready?.then(() => { for (const s of world.stations) s.painted = ''; for (const p of people.values()) paint(p); show.repaint(); tv.repaint(); });

  // ---------- camera ----------
  let flight = null, follow = null, walk = null;
  function fly(pos, target, time = 1.5) { follow = null; if (still || reduced()) { camera.position.copy(pos); controls.target.copy(target); controls.update(); return; } flight = { a: camera.position.clone(), b: pos.clone(), c: controls.target.clone(), d: target.clone(), t: 0, time }; }
  const reduced = () => matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  // side panels cover part of the picture: step back so that the camp fits between them
  let covered = 0, viewNow = 'camp', edge = { left: 0, right: 0, top: 0 }, paused = false; const room = () => W && covered && W > covered + 200 ? Math.min(1.75, W / (W - covered)) : 1;
  function shift() { if ((walk && !show.on) || !W) camera.clearViewOffset(); else camera.setViewOffset(W, HH, (edge.right - edge.left) / 2, -edge.top / 2, W, HH); }
  function inset(e = {}) { edge = { left: +e.left || 0, right: +e.right || 0, top: +e.top || 0 }; size(); covered = edge.left + edge.right; shift(); if (viewNow === 'camp' && !walk && !show.on) focus('camp'); else if (viewNow === 'row' && !show.on) focus('row'); }
  function focus(view) {
    if (show.on) endShow(); if (view === 'booth') { openBooth(); return; } closeBooth(); viewNow = view;
    stopWalk(); if (view === 'patrol') { follow = patrol; return; } if (view === 'walk') { startWalk(); return; }
    if (view === 'graves') { let [p, t] = graveView(); if (camera.aspect < 1) p = t.clone().add(p.clone().sub(t).multiplyScalar(1.3)); fly(p, t); return; }
    if (view === 'row') { const [p, t] = rowView(); fly(p, t); return; }
    let [p, t] = VIEWS[view] || VIEWS.camp; if (camera.aspect < 1) p = t.clone().add(p.clone().sub(t).multiplyScalar(view === 'camp' ? 1.0 : 1.12)); else if (view === 'camp' && camera.aspect < 1.5) p = t.clone().add(p.clone().sub(t).multiplyScalar(1.12)); const k = room(); if (k > 1 && view !== 'tower') p = t.clone().add(p.clone().sub(t).multiplyScalar(view === 'camp' ? k * .94 : 1 + (k - 1) * .55)); fly(p, t);
  }
  function graveView() { return [v(27.6, 9.6, 41.5), v(15.6, .1, 29.0)]; }
  function rowView() { // as far back as it takes to get every mound of the front row between the panels
    const R = world.ROW, g = show.graves().length, n = g >= R.per ? R.per + 1 : g + 1, wide = Math.max(3.4, n * R.step), x = R.x + (n - 1) * R.step / 2, free = Math.max(.3, (W - covered) / W), d = Math.max(5.6, (wide / 2 + .3) / (Math.tan(camera.fov * Math.PI / 360) * camera.aspect * (covered && W > covered + 200 ? free : 1)) + 1.2);
    return [v(x + d * .16, 1.3 + d * .3, R.z + 1 + d * .92), v(x, .1, R.z + .35)];
  }
  function openBooth() { stopWalk(); follow = null; flight = null; viewNow = 'booth'; controls.enabled = false; rects = null; onBooth('load'); booth.enter(); }
  function closeBooth() { if (!booth.on) return; booth.exit(); rects = null; controls.enabled = !walk; W = 0; size(); shadowDirty = 3; onBooth('out'); }
  const zone = () => { const free = W - covered; return covered && free > 260 ? { x: edge.left, w: free } : { x: 0, w: W }; };
  function look(id) { closeBooth(); if (show.on) endShow(); stopWalk(); viewNow = ''; if (id === '#guard') return focus('tower'); const p = people.get(id); if (!p) return; const a = p.actor.root.position; const near = a.z < -1 && Math.abs(a.z) < 5.5; fly(near ? v(a.x + 1.2, a.y + 2.3, a.z + 3.9) : v(a.x + 1.9, a.y + 3.0, a.z + 6.2), v(a.x, a.y + 1.3, a.z)); follow = null; watching = p; }
  let watching = null; controls.addEventListener('start', () => { flight = null; follow = null; watching = null; viewNow = ''; });
  const keys = new Set(); const kd = e => { if (!walk || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return; const k = e.key.toLowerCase(); if ('wasd'.includes(k) || k.startsWith('arrow') || k === 'shift') { keys.add(k); if (k.startsWith('arrow')) e.preventDefault(); } }, ku = e => keys.delete(e.key.toLowerCase());
  addEventListener('keydown', kd); addEventListener('keyup', ku); const blur = () => keys.clear(); addEventListener('blur', blur);
  function startWalk() { walk = { yaw: 0, pitch: -.04, drag: null, fov: camera.fov }; flight = null; follow = null; watching = null; controls.enabled = false; camera.position.set(0, 1.72, 11.5); shift(); camera.fov = 58; camera.updateProjectionMatrix(); }
  function stopWalk() { watching = null; if (!walk) return; walk = null; keys.clear(); controls.enabled = true; W = 0; size(); const d = camera.getWorldDirection(v(0, 0, 0)); controls.target.copy(camera.position).addScaledVector(d, 5); }

  // ---------- picking ----------
  const ray = new THREE.Raycaster(), proxyGeo = new THREE.CapsuleGeometry(.42, 1.1, 2, 8), proxy = new THREE.Mesh(proxyGeo), mouse = new THREE.Vector2(); let down = null;
  function pickAt(e) { const r = canvas.getBoundingClientRect(); if (booth.on) { const z = zone(); mouse.set((e.clientX - r.left - z.x) / z.w * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); const k = booth.pick(mouse); return k >= 0 ? '#tube:' + k : null; } mouse.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(mouse, camera); let best = null, bd = 1e9; const test = (o, id) => { proxy.position.copy(o.position); proxy.position.y += .95; proxy.updateMatrixWorld(); const h = ray.intersectObject(proxy, false)[0]; if (h && h.distance < bd) { bd = h.distance; best = id; } }; for (const p of people.values()) test(p.actor.root, p.id); test(guard.root, '#guard'); for (const p of people.values()) if (p.station) { const h = ray.intersectObject(p.station.screen, false)[0]; if (h && h.distance < bd) { bd = h.distance; best = p.id; } } const h2 = ray.intersectObject(tv.screen, false)[0]; if (h2 && h2.distance < bd) { bd = h2.distance; best = '#tv'; } const g = show.pick(ray); if (g && g.distance < bd) best = '#grave:' + g.id; return best; }
  const pd = e => { if (show.on) return; down = { x: e.clientX, y: e.clientY }; if (walk) { walk.drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture?.(e.pointerId); } };
  const pmv = e => { if (show.on) { canvas.style.cursor = ''; return; } if (walk?.drag) { walk.yaw -= (walk.drag.x - e.clientX) * -.0035; walk.pitch = Math.max(-1.1, Math.min(1.1, walk.pitch - (e.clientY - walk.drag.y) * .003)); walk.drag = { x: e.clientX, y: e.clientY }; } else if (!down && e.pointerType === 'mouse') canvas.style.cursor = pickAt(e) ? 'pointer' : 'grab'; };
  const pu = e => { if (walk) walk.drag = null; if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6) { const id = pickAt(e); if (id?.startsWith('#tube:')) booth.dive(+id.slice(6)); else if (booth.on && booth.mode === 'one') onBooth('back'); else if (id) onPick(id); } down = null; };
  canvas.addEventListener('pointerdown', pd); canvas.addEventListener('pointermove', pmv); canvas.addEventListener('pointerup', pu); canvas.addEventListener('pointercancel', pu);

  // ---------- each frame ----------
  let dead = false, last = 0, t = 0, slow = 0, warm = 0, good = 0, drops = 0, frames = 0, spotAt = v(0, 0, 0), spotGoal = v(0, 0, 0), spotT = 0, spotI = 0, west = false, spotK = 1; const tmp = v(0, 0, 0), look2 = v(0, 0, 0);
  const sick = new Set(), move = (a, dt) => { try { a.update(dt); } catch (e) { if (!sick.has(a.look)) { sick.add(a.look); console.error(e); } } }; // one bad mover doesn't stop the camp
  function step(dt) {
    if (show.frozen) { if (performance.now() - stillT > 7000) endShow(); return; }
    t += dt; world.update(dt); hurry = Math.max(0, hurry - dt);
    for (const p of people.values()) { peeking(p, dt); move(p.actor, busyness(p, dt)); } for (const a of [...leaving, guard, patrol, dog]) move(a, dt);
    if ((peekT -= dt) < 0) { peekT = 7 + Math.random() * 9; if (!show.on && tv.entry && (tv.mode === 'play' || tv.mode === 'face')) glance(tv.at); }
    // the dog keeps at the guard's heel
    if (!show.on) { const r = patrol.root, side = tmp.set(-.75, 0, -.35).applyAxisAngle(THREE.Object3D.DEFAULT_UP, r.rotation.y).add(r.position), d = side.distanceTo(dog.root.position); if (d > 1.1 && !dog.walking) dog.walk([side.clone()], { speed: d > 3 ? 2.4 : 1.7 }); else if (dog.walking && d > 1.6 && Math.floor(t * 2) !== Math.floor((t - dt) * 2)) dog.walk([side.clone()], { speed: d > 3 ? 2.4 : 1.7 }); }
    // searchlight: trouble first, otherwise it looks in on everybody in turn
    spotT -= dt; const all = [...people.values()], bad = all.filter(p => TROUBLE.includes(p.d.mood)), list = bad.length ? bad : all; if (spotT <= 0) { spotT = bad.length ? 5 : 7; spotI++; }
    const seen = list.filter(p => world.lampFor(tmp.copy(p.actor.root.position).setY(1)) !== null), pool = seen.length ? seen : all.filter(p => world.lampFor(tmp.copy(p.actor.root.position).setY(1)) !== null), who = pool.length ? pool[spotI % pool.length] : null; if (who) spotGoal.copy(who.actor.root.position).setY(.8); else spotGoal.set(Math.sin(t * .25) * 13, 0, 9 + Math.cos(t * .2) * 2); if (show.on) spotGoal.copy(show.spot); { // the light goes out for a moment before it changes lamps, and never sweeps across the television
      const want = world.lampFor(spotGoal, west) ?? west; if (want !== west) { spotK = Math.max(0, spotK - dt * 5); if (!spotK) { west = want; spotAt.copy(spotGoal); } }
      else { spotAt.lerp(spotGoal, 1 - Math.exp(-dt * (show.on ? 3 : 1.6))); if (world.throughTV(spotAt, west)) { spotK = Math.max(0, spotK - dt * 6); if (!spotK && !world.throughTV(spotGoal, west)) spotAt.copy(spotGoal); } else spotK = Math.min(1, spotK + dt * 3); } }
    beam.angle = show.on ? show.wide : .078; const ray3 = world.aim(spotAt, beam.angle * .95, west, spotK); beam.position.copy(ray3.from); beam.intensity = 560 * spotK; beam.distance = ray3.clear ? 60 : ray3.len * 1.1; beam.target.position.copy(spotAt); guard.root.rotation.y = Math.atan2(spotAt.x - guard.root.position.x, spotAt.z - guard.root.position.z);
    fires.forEach((l, i) => { l.intensity = 7 + Math.sin(t * 11 + i) * .9 + Math.sin(t * 23 + i * 2) * .7; });
    if (show.on) { show.step(dt); return; } if (booth.on) { booth.step(dt); return; }
    if (flight) { flight.t = Math.min(1, flight.t + dt / flight.time); const k = flight.t, e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; camera.position.lerpVectors(flight.a, flight.b, e); controls.target.lerpVectors(flight.c, flight.d, e); if (k >= 1) flight = null; }
    if (follow) { const r = follow.root; look2.copy(r.position).y += 1.1; controls.target.lerp(look2, 1 - Math.exp(-dt * 3)); const x = r.position.x, back = r.position.z < -5.5, truck = r.position.z > 6 && x > -14 && x < 1; tmp.set(x > 9 ? -3.2 : 3.2, back || truck ? 9.2 : 5.6, truck ? 5 : back ? 6.4 : 7.2).add(r.position); // over the back wall and the truck, inside the fence
      camera.position.lerp(tmp, 1 - Math.exp(-dt * 2)); }
    else if (watching && !flight && watching.actor.walking) { look2.copy(watching.actor.root.position).y += 1.3; tmp.copy(look2).sub(controls.target).multiplyScalar(1 - Math.exp(-dt * 5)); controls.target.add(tmp); camera.position.add(tmp); }
    if (walk) { const f = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0), s = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0); if (keys.has('arrowleft')) walk.yaw += dt * 1.7; if (keys.has('arrowright')) walk.yaw -= dt * 1.7; const sp = dt * (keys.has('shift') ? 5.5 : 2.8); camera.position.x = Math.max(-19.8, Math.min(19.8, camera.position.x + (-Math.sin(walk.yaw) * f + Math.cos(walk.yaw) * s) * sp)); camera.position.z = Math.max(-14, Math.min(26, camera.position.z + (-Math.cos(walk.yaw) * f - Math.sin(walk.yaw) * s) * sp)); camera.position.y = 1.72 + (f || s ? Math.sin(t * 9) * .02 : 0); camera.rotation.set(walk.pitch, walk.yaw, 0, 'YXZ'); }
    else controls.update();
  }
  function draw(dt = 0) {
    size(); roll(); reels.tick(); if (booth.on) { frames++; booth.draw(W, HH, rects, q < 1, zone()); return; } if (dt) try { tv.size(viewNow === 'tv' && q > 0); tv.update(dt, camera, HH, { calm: reduced(), slow: q < 0 }); } catch (e) { if (!sick.has('tv')) { sick.add('tv'); console.error(e); } } // the television films itself first
    if (frames % 90 === 0) airy(); frames++;
    // the hall lamp's shadows follow the workers closely, the moon's half as often, both slower on the lighter settings
    const every = q >= 2 ? 2 : q === 1 ? 3 : q === 0 ? 5 : 9, a = shadowDirty > 0 || frames % every === 0, b = shadowDirty > 0 || frames % (every * 2) === 1; shadowDirty--;
    if (a) key.shadow.needsUpdate = true; if (b) moon.shadow.needsUpdate = true; if (a || b) renderer.shadowMap.needsUpdate = true;
    composer ? composer.render() : renderer.render(scene, camera);
  }
  let touched = performance.now(); const busy = () => { touched = performance.now(); }; for (const e of ['pointermove', 'pointerdown', 'keydown', 'wheel']) addEventListener(e, busy, { passive: true });
  function loop(now) {
    if (dead) return; requestAnimationFrame(loop); if (document.hidden || paused) { reels.rest(); last = now; return; } const watched = document.hasFocus() || now - touched < 3e4 || walk, gap = now - last; if (gap < (watched ? 31 : 48)) return; // 30 pictures a second, 20 while the person works in another window
    last = now; const dt = Math.min(.1, gap / 1000);
    try { if (show.on && gap > 100) { const n = Math.min(8, Math.ceil(gap / 100)); for (let i = 0; i < n; i++) step(Math.min(.1, gap / 1000 / n)); } else step(dt); draw(dt); // a play keeps its pace on a slow machine
      onTick(); } catch (e) { dead = true; console.error(e); onFail(e); return; }
    // step down within a second or two when pictures come late; step back up once if two minutes go well
    if (level === null && ++warm > 12) {
      const late = Math.min(gap, 300) / (watched ? 33.4 : 50); slow = slow ? slow * .9 + late * .1 : late; good = slow < 1.15 ? good + 1 : 0;
      if (warm > 28 && slow > 1.3 && q > -1) { quality(slow > 2.6 ? Math.max(-1, q - 2) : q - 1); drops++; slow = warm = good = 0; } else if (good > 3600 && drops === 1 && q < 2) { quality(q + 1); slow = warm = good = 0; }
    }
  }
  function labels() {
    if (booth.on) return []; const out = [], add = (id, actor, lift = .22) => { actor.head(tmp); tmp.y += lift; tmp.project(camera); const x = (tmp.x + 1) / 2 * W, y = (1 - tmp.y) / 2 * HH; out.push({ id, x, y, behind: tmp.z > 1, visible: tmp.z < 1 && x > -40 && x < W + 40 && y > -20 && y < HH + 20 }); };
    for (const p of people.values()) add(p.id, p.actor); add('#guard', guard, .5); return out;
  }
  const lost = e => { e.preventDefault(); dead = true; if (!gone) onFail(new Error('The graphics card dropped the picture')); }; let gone = false; canvas.addEventListener('webglcontextlost', lost);
  quality(level ?? (matchMedia?.('(pointer: coarse)').matches ? 1 : 2)); focus('camp'); flight = null; { const [p, t0] = VIEWS.camp; camera.position.copy(p).sub(t0).multiplyScalar(camera.aspect < 1 ? 1.0 : camera.aspect < 1.5 ? 1.12 : 1).add(t0); controls.target.copy(t0); controls.update(); }
  onProgress(100, 100); if (!still) requestAnimationFrame(loop); onReady();
  return { config: c => { world.sign(c.sign); tv.words(c); world.burials(c.punishments); show.burials(c.punishments); shadowDirty = 3; }, acting: () => [...people.values()].map(p => p.actor.action), set, frame, inset, punish, skip: endShow, tv, sound: on => { if (on !== undefined) sound.on = on; return sound.on; }, show, booth: { get on() { return booth.on; }, get mode() { return booth.mode; }, back: () => booth.leave(), next: n => booth.next(n), dive: k => booth.dive(k), rects: r => { rects = r; }, raw: booth }, reels, pause: on => { paused = !!on; }, stride: on => { if (on && walk) keys.add('w'); else keys.delete('w'); }, stats: () => ({ q, slow, people: people.size, leaving: leaving.size, seats, ...renderer.info.memory, programs: renderer.info.programs.length, calls: renderer.info.render.calls }), focus, look, labels, quality, step, draw, camera, controls, renderer, scene, world,
    dispose() { if (gone) return; dead = gone = true; tv.dispose(); booth.dispose(); reels.dispose(); show.dispose(); sound.close(); for (const e of ['pointermove', 'pointerdown', 'keydown', 'wheel']) removeEventListener(e, busy); controls.dispose(); for (const a of [...leaving, ...[...people.values()].map(p => p.actor), guard, patrol, dog]) a.dispose(); people.clear(); leaving.clear(); env.dispose(); pm.dispose(); removeEventListener('keydown', kd); removeEventListener('keyup', ku); removeEventListener('blur', blur); world.dispose(); composer?.dispose(); renderer.dispose(); renderer.forceContextLoss(); } };
}
