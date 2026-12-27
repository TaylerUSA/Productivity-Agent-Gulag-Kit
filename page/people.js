// People of the camp: motion-captured bodies, hand-made work movements, tools, hats, breath and the dog.
// Everything procedural works in "actor space": metres, feet at y=0, facing +Z, the person's left is +X.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const { Vector3: V3, Quaternion: Quat, Matrix4: M4 } = THREE;
const v = (x, y, z) => new V3(x, y, z);
const LOOKS = ['p1', 'p2', 'p3', 'p4', 'p5', 'dog'];
// the guards are men in greatcoats, dressed over two of the bodies above: g1 in the tower, g2 on patrol
const GUARDS = { g1: { from: 'p3', coat: 0x4b4a42, hair: 0x4a2f1c }, g2: { from: 'p1', coat: 0x45443d, hair: 0x1d1510 } };
// what the inmates wear: quilted jacket, padded trousers, belt or rope, felt boots. Dirty grey, khaki, brown
const KIT = { p1: { coat: 0x7d776c, legs: 0x5f594e, boots: 0x4b453f, belt: 0x2a211a }, p2: { coat: 0x7a7050, legs: 0x57524a, boots: 0x3d3834, belt: 0x8a7a5c }, p3: { coat: 0x6f5a46, legs: 0x5d584f, boots: 0x55504a, belt: 0x241b15 }, p4: { coat: 0x666b69, legs: 0x5a4c3f, boots: 0x443d37, belt: 0x8a7a5c }, p5: { coat: 0x857660, legs: 0x4c4b47, boots: 0x4b453f, belt: 0x2a211a } };
const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const mix = (a, b, k) => a + (b - a) * k;

// floor: lift that brings the soles to the floor. clip: captured base movement. seat: sits on a 0.45 m surface. hit: where the tool lands (actor space), every `period` s.
export const ACTIONS = {
  mine:    { clip: 'stand', tool: 'pickaxe', hit: [0, 0.55, 1.1], period: 2.1 },
  forge:   { clip: 'stand', tool: 'hammer', hit: [0.02, 0.9, 0.56], period: 1.25 },
  saw:     { clip: 'stand', tool: 'saw', hit: [-0.14, 0.84, 0.56], period: 1.3 },
  type:    { clip: 'sit', floor: -0.056, seat: true, desk: [0, 0.74, 0.42] },
  sort:    { clip: 'table', tool: 'papers', desk: [0, 0.92, 0.45] },
  scout:   { clip: 'stand', tool: 'map' },
  idle:    { clip: 'stand' },
  cold:    { clip: 'wait' },
  wave:    { clip: 'wave' },
  sleep:   { clip: 'stand' },
  doze:    { clip: 'sit', floor: -0.056, seat: true },
  frozen:  { clip: 'stand' },
  inspect: { clip: 'inspect', tool: 'clipboard' },
  eat:     { clip: 'sit', floor: -0.056, seat: true, tool: 'bowl' },
  sit:     { clip: 'nervous', floor: 0.044, seat: true },
  cheer:   { clip: 'stand' },
  shout:   { clip: 'shout' },
  look:    { clip: 'look' },
  lie:     { clip: 'stand' },
  aim:     { clip: 'stand', hands: [[0.24, 1.22, 0.46], [-0.24, 1.22, 0.46]] },
  walk:    { clip: 'walk' },
  // the parade ground (show.js)
  lash:    { clip: 'stand', tool: 'whip' },
  ouch:    { clip: 'stand' },
  stagger: { clip: 'stand' },
  salute:  { clip: 'stand' },
  watch:   { clip: 'wait' },
  gawk:    { clip: 'wait' },
  point:   { clip: 'stand' },
  port:    { clip: 'stand', tool: 'rifle' },
  ready:   { clip: 'stand', tool: 'rifle' },
  drum:    { clip: 'stand', tool: 'drum' },
  bound:   { clip: 'stand' },   // hands tied behind the back
  dead:    { clip: 'stand' },
  bench_leave: { clip: 'bench_leave', rec: 1, once: 1 },
  seat_up: { clip: 'seat_up', rec: 1, once: 1 },
  fall_in: { clip: 'fall_in', rec: 1, once: 1 },
  attention: { clip: 'attention', rec: 1 },
  bear_down: { clip: 'bear_down', rec: 1, once: 1 },
  bear_up: { clip: 'bear_up', rec: 1, once: 1 },
  tv_stare: { clip: 'tv_stare', rec: 1 },
  hurry_sort: { clip: 'hurry_sort', rec: 1 },
  hurry_type: { clip: 'hurry_type', rec: 1 },
  g_reach: { clip: 'g_reach', rec: 1, once: 1 },
  g_dial: { clip: 'g_dial', rec: 1 },
  g_click: { clip: 'g_click', rec: 1, once: 1 },
  // recorded, with their props (moves-add.json). once: played to its end, the last picture is held
  bound_sink: { clip: 'bound_sink', rec: 1, once: 1 },
  bound_wait: { clip: 'bound_wait', rec: 1 },
  hit: { clip: 'hit', rec: 1, once: 1 },
  g_read: { clip: 'g_read', rec: 1 },
  g_fold: { clip: 'g_fold', rec: 1, once: 1 },
  g_raise: { clip: 'g_raise', rec: 1, once: 1 },
  g_aim: { clip: 'g_aim', rec: 1 },
  g_fire: { clip: 'g_fire', rec: 1, once: 1 },
  g_lower: { clip: 'g_lower', rec: 1, once: 1 },
};
export const LASH = 0.72; // seconds from the start of `lash` to the crack

// ---------------------------------------------------------------- textures and materials
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

let mats;
function materials() {
  if (mats) return mats;
  const std = o => new THREE.MeshStandardMaterial(o);
  mats = {
    wood: std({ color: 0x8a6239, roughness: 0.8 }),
    iron: std({ color: 0x5b6067, roughness: 0.42, metalness: 0.75 }),
    edge: std({ color: 0xb9c0c6, roughness: 0.28, metalness: 0.85 }),
    black: std({ color: 0x16171a, roughness: 0.5 }),
    brass: std({ color: 0xc79a4a, roughness: 0.34, metalness: 0.8 }),
    leather: std({ color: 0x1c1410, roughness: 0.5 }),
    bandage: std({ color: 0xe9e4d6, roughness: 1 }),
    hide: std({ color: 0x6a3f22, roughness: 0.62 }),
    tin: std({ color: 0x9aa1a6, roughness: 0.36, metalness: 0.7, side: THREE.DoubleSide }),
    soup: std({ color: 0x8c4a22, roughness: 0.35 }),
    red: std({ color: 0x5a4030, roughness: 0.55 }),
    glow: std({ color: 0xff8a30, emissive: 0xff5a12, emissiveIntensity: 2.6, roughness: 0.6 }),
    lens: std({ color: 0xfff2cf, emissive: 0xffe6b0, emissiveIntensity: 2.4 }),
    paper: std({ side: THREE.DoubleSide, roughness: 0.9, map: canvasTex(128, 176, (g, w, h) => {
      g.fillStyle = '#ded6c1'; g.fillRect(0, 0, w, h); g.fillStyle = '#5b554b';
      g.fillRect(14, 14, 60, 7);
      for (let y = 34; y < h - 14; y += 10) g.fillRect(14, y, 60 + rnd() * 40, 2.5);
    }) }),
    map: std({ side: THREE.DoubleSide, roughness: 0.9, map: canvasTex(256, 176, (g, w, h) => {
      g.fillStyle = '#cfc39e'; g.fillRect(0, 0, w, h);
      g.lineWidth = 1.5;
      for (let i = 0; i < 9; i++) { g.strokeStyle = i % 3 ? '#8d8458' : '#59705a'; g.beginPath(); g.ellipse(90 + i * 3, 80, 12 + i * 15, 8 + i * 11, 0.4, 0, TAU); g.stroke(); }
      g.strokeStyle = '#9c3a28'; g.lineWidth = 3; g.setLineDash([7, 5]); g.beginPath(); g.moveTo(20, 150); g.bezierCurveTo(80, 90, 160, 140, 230, 30); g.stroke();
      g.fillStyle = 'rgba(60,50,30,.16)'; g.fillRect(84, 0, 3, h); g.fillRect(170, 0, 3, h);
    }) }),
    beam: new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexColors: true, opacity: 0.1, fog: false }),
    fur: std({ vertexColors: true, roughness: 1, normalScale: new THREE.Vector2(1.1, 1.1), side: THREE.DoubleSide,
      normalMap: canvasTex(128, 128, (g, w, h) => {
        g.fillStyle = '#8080ff'; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 1500; i++) {
          const x = rnd() * w, y = rnd() * h, a = (rnd() - 0.5) * 190;
          g.strokeStyle = `rgba(${128 + a | 0},${128 + (rnd() - 0.5) * 90 | 0},235,.55)`;
          g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 7, y + 7 + rnd() * 8); g.stroke();
        }
      }, false) }),
    breath: canvasTex(64, 64, g => {
      const r = g.createRadialGradient(32, 32, 1, 32, 32, 31);
      r.addColorStop(0, 'rgba(255,255,255,.55)'); r.addColorStop(0.45, 'rgba(255,255,255,.2)'); r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    }),
  };
  mats.fur.normalMap.wrapS = mats.fur.normalMap.wrapT = THREE.RepeatWrapping;
  return mats;
}

// ---------------------------------------------------------------- tools (handle along +Z, striking side -Y)
const at = (g, x, y, z, rx = 0, ry = 0, rz = 0) => g.applyMatrix4(new M4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z));
const cyl = (r1, r2, h, n = 10) => new THREE.CylinderGeometry(r1, r2, h, n).rotateX(Math.PI / 2); // +Z is r1
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
// long things for the parade ground
const rifle = g => {
  part(g, 'wood', at(box(0.045, 0.09, 0.32), 0, -0.05, -0.24, 0.16), at(box(0.04, 0.06, 0.62), 0, -0.012, 0.2));
  part(g, 'iron', at(cyl(0.011, 0.013, 0.78, 8), 0, 0.022, 0.46), at(box(0.034, 0.05, 0.2), 0, 0.012, 0.02), at(box(0.012, 0.05, 0.05), 0, -0.07, 0.02), at(box(0.008, 0.03, 0.01), 0, 0.045, 0.8));
};
const toolGeo = {};
function part(group, mat, ...geos) {
  const m = new THREE.Mesh(geos.length > 1 ? mergeGeometries(geos.map(g => g.index ? g.toNonIndexed() : g)) : geos[0], materials()[mat]);
  m.castShadow = true; m.receiveShadow = true; group.add(m); return m;
}
const TOOLS = {
  rifle,
  whip(g) { // the stock: leather wound over wood, a knot at each end and a wrist loop. The thong is a rope of its own (show.js)
    part(g, 'leather', at(cyl(0.0165, 0.02, 0.34, 12), 0, 0, 0.1), at(new THREE.SphereGeometry(0.029, 12, 8), 0, 0, -0.075), at(new THREE.SphereGeometry(0.024, 10, 8), 0, 0, 0.275));
    part(g, 'hide', ...Array.from({ length: 13 }, (_, i) => at(new THREE.TorusGeometry(0.0195, 0.0042, 5, 14), 0, 0, -0.035 + i * 0.0225, 0.35)), at(new THREE.TorusGeometry(0.05, 0.004, 5, 16), 0, -0.04, -0.1, 0, Math.PI / 2));
  },
  rope(g) { part(g, 'hide', at(new THREE.TorusGeometry(0.062, 0.013, 6, 18), 0, 0, 0, Math.PI / 2), at(new THREE.TorusGeometry(0.066, 0.013, 6, 18), 0, 0.028, 0, Math.PI / 2 + 0.1)); },
  drum(g) { part(g, 'red', new THREE.CylinderGeometry(0.19, 0.19, 0.2, 22)); part(g, 'brass', at(new THREE.TorusGeometry(0.192, 0.011, 6, 24), 0, 0.1, 0, Math.PI / 2), at(new THREE.TorusGeometry(0.192, 0.011, 6, 24), 0, -0.1, 0, Math.PI / 2)); part(g, 'paper', at(new THREE.CircleGeometry(0.187, 22), 0, 0.103, 0, -Math.PI / 2)); },
  stickL(g) { part(g, 'wood', at(cyl(0.012, 0.008, 0.34, 6), 0, 0, 0.12)); },
  stickR(g) { TOOLS.stickL(g); },
  pickaxe(g) {
    part(g, 'wood', at(cyl(0.021, 0.017, 0.9), 0, 0, 0.33));
    // the curved double-pointed head
    const c = new THREE.CatmullRomCurve3([v(0, -0.27, 0.65), v(0, -0.13, 0.72), v(0, 0, 0.742), v(0, 0.13, 0.72), v(0, 0.25, 0.66)]);
    const head = new THREE.TubeGeometry(c, 18, 0.024, 6), p = head.attributes.position;
    for (let i = 0; i <= 18; i++) { const k = 1 - Math.pow(Math.abs(i / 9 - 1), 2.2) * 0.86, o = c.getPointAt(i / 18);
      for (let j = 0; j <= 6; j++) { const n = i * 7 + j; p.setXYZ(n, o.x + (p.getX(n) - o.x) * k, o.y + (p.getY(n) - o.y) * k, o.z + (p.getZ(n) - o.z) * k); } }
    head.computeVertexNormals();
    part(g, 'iron', head, at(box(0.052, 0.075, 0.062), 0, 0, 0.74));
  },
  hammer(g) {
    part(g, 'wood', at(cyl(0.014, 0.017, 0.4), 0, 0, 0.13));
    part(g, 'iron', at(box(0.055, 0.1, 0.055), 0, 0, 0.32), at(new THREE.CylinderGeometry(0.033, 0.036, 0.035, 12), 0, -0.065, 0.32), at(new THREE.CylinderGeometry(0.014, 0.027, 0.05, 8), 0, 0.072, 0.32));
  },
  tongs(g) {
    part(g, 'iron', at(cyl(0.007, 0.008, 0.36, 6), 0.012, 0, 0.1, 0, -0.05), at(cyl(0.007, 0.008, 0.36, 6), -0.012, 0, 0.1, 0, 0.05), at(box(0.04, 0.018, 0.05), 0, 0, 0.285));
    part(g, 'glow', at(box(0.028, 0.02, 0.17), 0, 0, 0.385)).castShadow = false;
  },
  saw(g) {
    // bow saw: the hand holds the back end (z=0), the blade runs forward below the bow
    const c = new THREE.CatmullRomCurve3([v(0, -0.05, 0), v(0, 0.07, 0.03), v(0, 0.13, 0.16), v(0, 0.14, 0.42), v(0, 0.1, 0.62), v(0, -0.05, 0.68)]);
    part(g, 'red', new THREE.TubeGeometry(c, 26, 0.0125, 7));
    const s = new THREE.Shape(); s.moveTo(0, 0.012);
    s.lineTo(0.68, 0.012); s.lineTo(0.68, -0.01);
    for (let i = 33; i >= 0; i--) { s.lineTo((i + 0.5) * 0.02, -0.024); s.lineTo(i * 0.02, -0.01); }
    part(g, 'edge', at(new THREE.ExtrudeGeometry(s, { depth: 0.003, bevelEnabled: false }), 0.0015, -0.05, 0, 0, -Math.PI / 2));
  },
  clipboard(g) {
    part(g, 'wood', box(0.23, 0.008, 0.32));
    part(g, 'edge', at(box(0.09, 0.018, 0.03), 0, 0.01, 0.142));
    part(g, 'paper', at(new THREE.PlaneGeometry(0.2, 0.27), 0, 0.0055, -0.012, -Math.PI / 2, 0, Math.PI));
  },
  pencil(g) { part(g, 'red', at(cyl(0.004, 0.004, 0.13, 6), 0, 0, 0)); part(g, 'paper', at(cyl(0.0005, 0.004, 0.018, 6), 0, 0, 0.074)); },
  sheet(g) { const p = new THREE.PlaneGeometry(0.2, 0.28, 1, 4), a = p.attributes.position; for (let i = 0; i < a.count; i++) a.setZ(i, a.getY(i) ** 2 * 0.7); p.computeVertexNormals(); part(g, 'paper', at(p, 0, 0, 0, -Math.PI / 2, 0, Math.PI)); },
  page(g) { TOOLS.sheet(g); },
  map(g) { const p = new THREE.PlaneGeometry(0.44, 0.3, 6, 1), a = p.attributes.position; for (let i = 0; i < a.count; i++) a.setZ(i, (Math.round((a.getX(i) + 0.22) / 0.0733) % 2) * 0.016); p.computeVertexNormals(); part(g, 'map', at(p, 0, 0, 0, -Math.PI / 2, 0, Math.PI)); },
  bowl(g) {
    part(g, 'tin', new THREE.LatheGeometry([[0, 0], [0.04, 0], [0.062, 0.018], [0.076, 0.052], [0.081, 0.054]].map(p => new THREE.Vector2(...p)), 20));
    part(g, 'soup', at(new THREE.CircleGeometry(0.069, 18), 0, 0.038, 0, -Math.PI / 2)).castShadow = false;
  },
  spoon(g) { part(g, 'tin', at(cyl(0.0035, 0.004, 0.13, 6), 0, 0, 0.03), at(new THREE.SphereGeometry(0.02, 10, 6), 0, 0, 0.11).scale(1, 0.4, 1)); },
  torch(g) {
    part(g, 'black', at(cyl(0.019, 0.019, 0.17, 12), 0, 0, 0.03), at(cyl(0.031, 0.02, 0.055, 14), 0, 0, 0.135));
    part(g, 'lens', at(new THREE.CircleGeometry(0.027, 14), 0, 0, 0.1635)).castShadow = false;
    const b = new THREE.ConeGeometry(0.75, 3.6, 24, 6, true).rotateX(-Math.PI / 2).translate(0, 0, 1.96), p = b.attributes.position, c = [];
    for (let i = 0; i < p.count; i++) { const k = Math.pow(1 - clamp(p.getZ(i) / 3.76), 2.2); c.push(k, k * 0.9, k * 0.68); }
    b.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    const m = part(g, 'beam', b); m.castShadow = m.receiveShadow = false; m.renderOrder = 5;
  },
};
function makeTool(name) {
  if (!toolGeo[name]) { toolGeo[name] = new THREE.Group(); TOOLS[name](toolGeo[name]); }
  const g = toolGeo[name].clone(); g.visible = false; g.name = 'tool_' + name; return g;
}

// ---------------------------------------------------------------- ushanka, fitted from the real head
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = smooth(x - i), g = smooth(y - j), h = smooth(z - k);
  const l = (a, b, t) => a + (b - a) * t, c = (a, b, d) => hash(i + a, j + b, k + d);
  return l(l(l(c(0, 0, 0), c(1, 0, 0), f), l(c(0, 1, 0), c(1, 1, 0), f), g), l(l(c(0, 0, 1), c(1, 0, 1), f), l(c(0, 1, 1), c(1, 1, 1), f), g), h);
}
function headPoints(scene, bone) {
  // every vertex that follows the head, in hat space: x left, y up, z forward, origin at the head bone
  const out = [], p = new V3();
  scene.traverse(o => {
    if (!o.isSkinnedMesh) return;
    const hb = o.skeleton.bones.indexOf(bone), inv = o.skeleton.boneInverses[hb], a = o.geometry.attributes;
    const inHead = new Set(); bone.traverse(b => inHead.add(o.skeleton.bones.indexOf(b)));
    for (let i = 0; i < a.position.count; i++) {
      let w = 0; for (let k = 0; k < 4; k++) if (inHead.has(a.skinIndex.getComponent(i, k))) w += a.skinWeight.getComponent(i, k);
      if (w < 0.6) continue;
      p.fromBufferAttribute(a.position, i).applyMatrix4(o.bindMatrix).applyMatrix4(inv);
      out.push(v(p.z, p.x, p.y));
    }
  });
  return out;
}
function makeHat(pts, tone) {
  const NA = 48, top = Math.max(...pts.map(p => p.y)), brow = 0.142;
  const upper = pts.filter(p => p.y > brow - 0.01);
  const cz = (Math.max(...upper.map(p => p.z)) + Math.min(...upper.map(p => p.z))) / 2;
  // skull radius by angle (0 = front, + = left), widest value above the brow; separate one for the ear level
  const fit = (lo, hi) => {
    const R = new Array(NA).fill(0.06);
    for (const p of pts) if (p.y > lo && p.y < hi) { const i = Math.round(((Math.atan2(p.x, p.z - cz) / TAU + 1) % 1) * NA) % NA; R[i] = Math.max(R[i], Math.hypot(p.x, p.z - cz)); }
    for (let n = 0; n < 3; n++) { const S = R.slice(); for (let i = 0; i < NA; i++) R[i] = Math.max(S[i], (S[(i + 1) % NA] + S[(i + NA - 1) % NA] + S[i]) / 3); }
    return a => { const f = ((a / TAU + 2) % 1) * NA, i = Math.floor(f), k = f - i; return mix(R[i % NA], R[(i + 1) % NA], k); };
  };
  const rTop = fit(brow - 0.012, 1), rEar = fit(0.0, brow);
  const pos = [], col = [], uv = [], idx = [];
  const grid = (nu, nv, f, base, wrapV) => {
    const s = pos.length / 3;
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const p = f(i / nu, j / nv); pos.push(p.x, p.y, p.z); uv.push(i / nu * base.u, j / nv * base.v); col.push(...base.c); }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = s + i * (nv + 1) + j, b = a + nv + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    return [s, pos.length / 3];
  };
  const fur = [0.105 * tone, 0.074 * tone, 0.052 * tone], cloth = [0.078 * tone, 0.056 * tone, 0.04 * tone];
  const H = top + 0.03 - brow;
  // crown: rounded, a little fuller at the back
  grid(NA, 22, (u, w) => {
    const a = u * TAU, q = w * Math.PI / 2, r = (rTop(a) + 0.013) * Math.pow(Math.cos(q), 0.62), y = brow + H * Math.pow(Math.sin(q), 0.9);
    const n = 1 + (noise(Math.sin(a) * 4 + 9, y * 40, Math.cos(a) * 4 + 9) - 0.5) * 0.06 * Math.cos(q) ** 2;
    return v(Math.sin(a) * r * n, y, cz + Math.cos(a) * r * n);
  }, { u: 5, v: 2, c: cloth });
  for (let i = 0; i < pos.length / 3; i++) { uv[i * 2] = pos[i * 3] * 9; uv[i * 2 + 1] = pos[i * 3 + 2] * 9; } // cloth weave without a pole
  // a padded strip of fur: angle range a0..a1, lower and upper edge and thickness by angle
  const pads = [];
  const pad = (a0, a1, nu, lo, hi, thick, rad) => pads.push(grid(nu, 12, (u, w) => {
    const a = mix(a0, a1, u), end = Math.pow(1 - Math.pow(Math.abs(u * 2 - 1), 10), 0.5), c = w * TAU;
    const y0 = lo(a), y1 = hi(a), my = (y0 + y1) / 2, y = my + Math.sin(c) * (y1 - y0) / 2 * Math.max(end, 0.45);
    const th = thick * Math.max(end, 0.12), sq = Math.sign(Math.cos(c)) * Math.pow(Math.abs(Math.cos(c)), 0.6);
    let r = rad(a, y) + th * (0.5 + sq * 0.5);
    if (sq > 0) r += (noise(Math.sin(a) * 9 + 20, y * 75 + 9, Math.cos(a) * 9 + 20) - 0.45) * 0.011;
    return v(Math.sin(a) * r, y, cz + Math.cos(a) * r);
  }, { u: (a1 - a0) * 2.4, v: 2, c: fur }));
  const D = Math.PI / 180;
  // turned-up front
  pad(-68 * D, 68 * D, 30, a => brow - 0.002 - 0.008 * Math.abs(a), a => brow + 0.072 - 0.012 * a * a, 0.024, a => rTop(a) + 0.006);
  // ears and neck: one strip round the back that hangs low over the ears
  const low = a => { const d = Math.abs(((a / D) % 360) - 180); // 0 at the back, 90 at the ear
    return mix(0.045, -0.022, smooth((d - 25) / 40)) + 0.0 * d; };
  pad(66 * D, 294 * D, 50, low, () => brow + 0.05, 0.022, (a, y) => mix(Math.max(rEar(a), rTop(a)), rTop(a), smooth((y - 0.09) / 0.06)) + 0.004);
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  g.computeVertexNormals();
  const N = g.attributes.normal, P = g.attributes.position, C = g.attributes.color, n = new V3(), p = new V3();
  // outward normals, whatever the winding of each strip
  // tufts break up the outline so it reads as fur, not rubber
  const tp = [], tn = [], tc = [], tu = [], d = new V3(), s = new V3();
  for (const [a, b, many] of [...pads.map(q => [...q, 5]), [0, (NA + 1) * 23, 4]]) for (let i = a; i < b; i++) for (let k = 0; k < many; k++) {
    p.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i);
    const out = v(p.x, 0, p.z - cz).normalize(); if (n.dot(out) < -0.25) continue;
    d.copy(n).multiplyScalar(0.42).add(v((rnd() - 0.5) * 0.7, -0.6 + (rnd() - 0.5) * 0.6, (rnd() - 0.5) * 0.7)).normalize();
    s.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(d).normalize().multiplyScalar(0.0011 + rnd() * 0.0009);
    p.add(v(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.012)).addScaledVector(n, -0.002);
    const L = 0.009 + rnd() * 0.009, t = 0.7 + rnd() * 0.9;
    tp.push(p.x - s.x, p.y - s.y, p.z - s.z, p.x + s.x, p.y + s.y, p.z + s.z, p.x + d.x * L, p.y + d.y * L, p.z + d.z * L);
    for (let q = 0; q < 3; q++) { tn.push(n.x, n.y, n.z); tu.push(rnd(), rnd()); const m = q === 2 ? t * 1.5 : t * 0.9; tc.push(fur[0] * m, fur[1] * m, fur[2] * m); }
  }
  // a dusting of snow on what faces up
  const CROWN = i => i < (NA + 1) * 23;
  const snow = (nx, ny, nz, x, y, z, c, i) => { const f = CROWN(i) ? 38 : 95, k = smooth((ny - 0.55) * 2.2) * smooth((noise(x * f + 5, y * f + 5, z * f + 5) * 0.65 + (CROWN(i) ? 0.17 : noise(x * 240, y * 240, z * 240) * 0.35) - 0.47) * 6) * (CROWN(i) ? 0.12 : 0.5); c.setXYZ(i, mix(c.getX(i), 0.75, k), mix(c.getY(i), 0.8, k), mix(c.getZ(i), 0.88, k)); };
  for (let i = 0; i < P.count; i++) snow(N.getX(i), Math.abs(N.getY(i)), 0, P.getX(i), P.getY(i), P.getZ(i), C, i);
  g = g.toNonIndexed();
  const t = new THREE.BufferGeometry();
  t.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3)); t.setAttribute('normal', new THREE.Float32BufferAttribute(tn, 3)); t.setAttribute('uv', new THREE.Float32BufferAttribute(tu, 2)); t.setAttribute('color', new THREE.Float32BufferAttribute(tc, 3));
  return mergeGeometries([g, t]);
}

// ---------------------------------------------------------------- the guard's greatcoat, collar and moustache
function greatcoat(scene, color) {
  let body; scene.traverse(o => { if (o.isSkinnedMesh && /body/.test(o.material.name)) body = o; });
  const a = body.geometry.attributes, ix = body.geometry.index, bones = body.skeleton.bones, id = n => bones.findIndex(b => b.name === n);
  const P = [], N = [], C = [], I = [], Wt = [], p = new V3(), n = new V3(), base = new THREE.Color(color), t = new THREE.Color();
  const bone = b => { const q = new V3().setFromMatrixPosition(new M4().copy(body.skeleton.boneInverses[id(b)]).invert()).applyMatrix4(body.bindMatrixInverse); return new V3(q.x, q.z, -q.y); }; // where a joint sits in the resting body: Z is up, he faces -Y
  const pel = bone('Bip01_Pelvis'), neck = bone('Bip01_Neck'), tall = neck.z / 1.45;
  const cloth = bones.map(b => /Spine|Pelvis|Clavicle|UpperArm|Forearm|Thigh/.test(b.name)), arm = bones.map(b => /Forearm|UpperArm/.test(b.name));
  const put = (v3, nn, shade, si, sw) => { P.push(v3.x, v3.y, v3.z); N.push(nn.x, nn.y, nn.z); t.copy(base).multiplyScalar(shade); C.push(t.r, t.g, t.b); I.push(...si); Wt.push(...sw); };
  // the upper part: the body's own shape, a thick layer of wool further out
  for (let i = 0; i < ix.count; i += 3) {
    let ok = true;
    for (let k = 0; k < 3 && ok; k++) { const q = ix.getX(i + k); let w = 0; for (let j = 0; j < 4; j++) if (cloth[a.skinIndex.getComponent(q, j)]) w += a.skinWeight.getComponent(q, j); if (w < 0.55 || a.position.getZ(q) < pel.z - 0.06) ok = false; }
    if (!ok) continue;
    for (let k = 0; k < 3; k++) {
      const q = ix.getX(i + k); p.fromBufferAttribute(a.position, q); n.fromBufferAttribute(a.normal, q); let w = 0; const si = [], sw = [];
      for (let j = 0; j < 4; j++) { const s = a.skinIndex.getComponent(q, j), x = a.skinWeight.getComponent(q, j); si.push(s); sw.push(x); if (arm[s]) w += x; }
      put(p.clone().addScaledVector(n, mix(0.04, 0.026, w)), n, 0.94 + 0.12 * hash(Math.round(p.x * 60), Math.round(p.y * 60), Math.round(p.z * 60)), si, sw);
    }
  }
  // the skirt: hangs from the belt, follows both legs, overlaps in front
  const L = id('Bip01_L_Thigh'), R = id('Bip01_R_Thigh'), G = id('Bip01_Pelvis'), NA = 40, NR = 9, z0 = pel.z + 0.1, z1 = 0.36 * tall, grid = [];
  for (let r = 0; r <= NR; r++) for (let i = 0; i <= NA; i++) {
    const k = r / NR, u = i / NA * TAU, fold = Math.sin(u * 9) * 0.013 * k, rx = mix(0.215, 0.29, k) + fold, ry = mix(0.18, 0.265, k) + fold, w = smooth(k * 1.3) * 0.74, side = smooth((Math.sin(u) * rx + 0.13) / 0.26);
    const at0 = new V3(pel.x + Math.sin(u) * rx + (i === NA ? 0.03 * k : 0), pel.y - Math.cos(u) * ry - (i > NA - 3 ? 0.016 : 0), mix(z0, z1, k));
    grid.push({ p: at0, n: new V3(Math.sin(u) / rx, -Math.cos(u) / ry, 1.1).normalize(), s: 0.9 + Math.sin(u * 9) * 0.1 * k - (i === 0 || i === NA ? 0.35 : 0) - (r === NR ? 0.2 : 0), si: [G, L, R, 0], sw: [1 - w, w * side, w * (1 - side), 0] });
  }
  const g1 = (r, i) => { const v0 = grid[r * (NA + 1) + i]; put(v0.p, v0.n, v0.s, v0.si, v0.sw); };
  for (let r = 0; r < NR; r++) for (let i = 0; i < NA; i++) { g1(r, i); g1(r + 1, i); g1(r, i + 1); g1(r + 1, i); g1(r + 1, i + 1); g1(r, i + 1); }
  const mesh = (Q, M, U, S, X) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(Q, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(M, 3)); if (U) g.setAttribute('color', new THREE.Float32BufferAttribute(U, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(S, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(X, 4)); return g; };
  const wool = mesh(P, N, C, I, Wt);
  // belt, buckle, two rows of buttons, fur collar and cuffs of the same wool: stiff parts, each on one bone
  const stiff = (list, colorOf) => { const Q = [], M = [], S = [], X = [], U = []; for (const [g, b, col] of list) { const q = g.index ? g.toNonIndexed() : g, A1 = q.attributes; t.set(col); for (let i = 0; i < A1.position.count; i++) { Q.push(A1.position.getX(i), A1.position.getY(i), A1.position.getZ(i)); M.push(A1.normal.getX(i), A1.normal.getY(i), A1.normal.getZ(i)); U.push(t.r, t.g, t.b); S.push(id(b), 0, 0, 0); X.push(1, 0, 0, 0); } } return mesh(Q, M, U, S, X); };
  const parts = [], fur = 0x2a1e15, brass = 0xd0a24c;
  const belt = new THREE.CylinderGeometry(1, 1, 0.06, 36, 1, true).rotateX(Math.PI / 2).scale(0.25, 0.226, 1).translate(pel.x, pel.y, z0 + 0.005); belt.computeVertexNormals(); parts.push([belt, 'Bip01_Pelvis', 0x17100c]);
  parts.push([new THREE.BoxGeometry(0.075, 0.02, 0.062).translate(pel.x, pel.y - 0.23, z0 + 0.005), 'Bip01_Pelvis', brass]);
  const front = (x, z) => { let y = 0; for (let i = 0; i < a.position.count; i++) if (Math.abs(a.position.getX(i) - x) < 0.03 && Math.abs(a.position.getZ(i) - z) < 0.03) y = Math.min(y, a.position.getY(i)); return y; };
  for (const x of [-0.075, 0.075]) for (const dz of [0.14, 0.25, 0.36]) parts.push([new THREE.SphereGeometry(0.0155, 8, 6).scale(1, 0.6, 1).translate(x, front(x, pel.z + dz) - 0.041, pel.z + dz), dz > 0.3 ? 'Bip01_Spine2' : dz > 0.2 ? 'Bip01_Spine1' : 'Bip01_Spine', brass]);
  const collar = new THREE.TorusGeometry(0.106, 0.038, 9, 28, TAU).scale(1.1, 1.2, 1.3).rotateX(0.24).translate(neck.x, neck.y - 0.014, neck.z - 0.032), cp = collar.attributes.position;
  for (let i = 0; i < cp.count; i++) { const f = 1 + (hash(Math.round(cp.getX(i) * 200), Math.round(cp.getY(i) * 200), Math.round(cp.getZ(i) * 200)) - 0.5) * 0.1; cp.setXYZ(i, neck.x + (cp.getX(i) - neck.x) * f, neck.y + (cp.getY(i) - neck.y) * f, cp.getZ(i)); }
  parts.push([collar, 'Bip01_Spine2', fur]);
  for (const s of ['L', 'R']) { const sh = bone(`Bip01_${s}_UpperArm`); parts.push([new THREE.BoxGeometry(0.12, 0.075, 0.018).rotateY(s === 'L' ? 0.28 : -0.28).translate(sh.x * 0.8, sh.y, sh.z + 0.108), `Bip01_${s}_Clavicle`, 0x7a2c1c]); }
  return { wool, trim: stiff(parts), body: body.name };
}
// ---------------------------------------------------------------- the inmates' padded clothes: the body's own shape, blown up by a layer of wadding, quilted down its length
function padded(scene, kit) {
  let body; scene.traverse(o => { if (o.isSkinnedMesh && /body/.test(o.material.name)) body = o; });
  const a = body.geometry.attributes, ix = body.geometry.index, bones = body.skeleton.bones, id = n => bones.findIndex(b => b.name === n), P = [], N = [], C = [], U = [], I = [], Wt = [], p = new V3(), n = new V3(), t = new THREE.Color();
  const bone = b => { const q = new V3().setFromMatrixPosition(new M4().copy(body.skeleton.boneInverses[id(b)]).invert()).applyMatrix4(body.bindMatrixInverse); return new V3(q.x, q.z, -q.y); };
  const pel = bone('Bip01_Pelvis'), neck = bone('Bip01_Neck'), knee = bone('Bip01_L_Calf'), tall = neck.z / 1.45, hem = pel.z - 0.17 * tall, boot = Math.min(knee.z - 0.03, 0.43 * tall);
  const is = re => bones.map(b => re.test(b.name)), TORSO = is(/Spine|Pelvis|Clavicle|UpperArm|Forearm/), ARM = is(/UpperArm|Forearm/), LEG = is(/Thigh|Calf|Pelvis/), FOOT = is(/Calf|Foot|Toe/), coat = new THREE.Color(kit.coat), legs = new THREE.Color(kit.legs), felt = new THREE.Color(kit.boots);
  const put = (v3, nn, c, shade, u, w, si, sw) => { P.push(v3.x, v3.y, v3.z); N.push(nn.x, nn.y, nn.z); t.copy(c).multiplyScalar(shade); C.push(t.r, t.g, t.b); U.push(u, w); I.push(...si); Wt.push(...sw); };
  const tri = [0, 1, 2].map(() => ({ p: v(), n: v(), si: [], sw: [], arm: 0 })), Q = 0.42; // metres of cloth for one turn of the quilt texture
  const share = (q, set) => { let w = 0; for (let j = 0; j < 4; j++) if (set[a.skinIndex.getComponent(q, j)]) w += a.skinWeight.getComponent(q, j); return w; };
  for (let i = 0; i < ix.count; i += 3) {
    let top = 1, leg = 1, foot = 1, low = 9, high = 0, armed = 0;
    for (let k = 0; k < 3; k++) { const q = ix.getX(i + k), T = tri[k]; T.p.fromBufferAttribute(a.position, q); T.n.fromBufferAttribute(a.normal, q); T.si = [0, 1, 2, 3].map(j => a.skinIndex.getComponent(q, j)); T.sw = [0, 1, 2, 3].map(j => a.skinWeight.getComponent(q, j)); T.arm = share(q, ARM); armed += T.arm / 3; top = Math.min(top, share(q, TORSO)); leg = Math.min(leg, share(q, LEG)); foot = Math.min(foot, share(q, FOOT)); low = Math.min(low, T.p.z); high = Math.max(high, T.p.z); }
    const kind = top > 0.5 && low > pel.z - 0.05 ? 0 : foot > 0.5 && high < boot + 0.02 ? 2 : leg > 0.5 && low > boot - 0.07 ? 1 : -1; if (kind < 0) continue;
    const side = Math.abs(tri[0].n.x) > 0.75 && armed < 0.5;
    for (const T of tri) {
      const arm = T.arm; let u, w, grow, shade, c;
      if (kind === 0) { c = coat; grow = mix(0.036, 0.029, arm); if (armed > 0.5) { u = T.p.z; w = Math.abs(T.p.x); if (Math.abs(T.n.z) > 0.8) u = T.p.y; } else { u = side ? T.p.y : T.p.x; w = T.p.z; } grow += 0.012 * smooth((neck.z - 0.05 - T.p.z) / 0.3) * (1 - arm); shade = 0.95; }
      else if (kind === 1) { c = legs; grow = 0.024 + 0.014 * smooth((knee.z + 0.12 - T.p.z) / 0.2); u = Math.abs(T.n.x) > 0.75 ? T.p.y : T.p.x; w = T.p.z; shade = 0.95; }
      else { c = felt; const k = T.p.z / boot; grow = mix(0.02, 0.034, smooth((k - 0.2) / 0.5)); u = 0.1 * Q; w = 0; shade = 0.75 + 0.3 * k - (T.p.z < 0.05 ? 0.2 : 0); }
      const e = T.p.clone().addScaledVector(T.n, grow); if (kind === 2) e.z = Math.max(e.z, 0.004); put(e, T.n, c, shade * (0.93 + 0.14 * hash(Math.round(T.p.x * 40), Math.round(T.p.y * 40), Math.round(T.p.z * 40))), u / Q, w / Q, T.si, T.sw);
    }
  }
  // skirt of the jacket, to mid thigh, open at the front edge; and the tops of the felt boots
  const L = id('Bip01_L_Thigh'), R = id('Bip01_R_Thigh'), G = id('Bip01_Pelvis'), z0 = pel.z + 0.1;
  const sheet = (NA, NR, f) => { const g = []; for (let r = 0; r <= NR; r++) for (let i = 0; i <= NA; i++) g.push(f(i / NA, r / NR)); const q = k => { const o = g[k]; put(o.p, o.n, o.c, o.s, o.u, o.w, o.si, o.sw); }; for (let r = 0; r < NR; r++) for (let i = 0; i < NA; i++) { const k = r * (NA + 1) + i, d = k + NA + 1; q(k); q(d); q(k + 1); q(d); q(d + 1); q(k + 1); } };
  sheet(36, 5, (x, k) => { const u = x * TAU, rx = mix(0.212, 0.262, Math.sqrt(k)) + (x === 1 ? 0.012 : 0), ry = mix(0.182, 0.238, Math.sqrt(k)), w = smooth(k * 1.2) * 0.62, s = smooth((Math.sin(u) * rx + 0.13) / 0.26); return { p: v(pel.x + Math.sin(u) * rx, pel.y - Math.cos(u) * ry - (x > 0.93 ? 0.014 : 0), mix(z0, hem, k)), n: v(Math.sin(u) / rx, -Math.cos(u) / ry, 0.7).normalize(), c: coat, s: (k === 1 ? 0.6 : 0.95) - (x === 0 || x === 1 ? 0.3 : 0), u: u * 0.22 / Q, w: k * 0.27 / Q, si: [G, L, R, 0], sw: [1 - w, w * s, w * (1 - s), 0] }; });
  for (const m of ['L', 'R']) { const kn = bone(`Bip01_${m}_Calf`), ft = bone(`Bip01_${m}_Foot`), b = id(`Bip01_${m}_Calf`), cx = z => mix(ft.x, kn.x, clamp((z - ft.z) / (kn.z - ft.z))), cy = z => mix(ft.y, kn.y, clamp((z - ft.z) / (kn.z - ft.z))); sheet(18, 3, (x, k) => { const u = x * TAU, z = mix(boot + 0.045, boot - 0.12, k), rr = [0.094, 0.099, 0.097, 0.088][Math.round(k * 3)]; return { p: v(cx(z) + Math.sin(u) * rr, cy(z) + 0.004 - Math.cos(u) * rr * 1.06, z), n: v(Math.sin(u), -Math.cos(u), k === 0 ? 0.8 : 0.1).normalize(), c: felt, s: k === 0 ? 0.62 : 1, u: 0.1, w: 0, si: [b, 0, 0, 0], sw: [1, 0, 0, 0] }; }); }
  // stiff bits, each on one bone: belt or rope, three buttons, a stand-up collar, patches on knee and elbow
  const stiff = (g, b, c, plain = 0.1) => { const q = g.index ? g.toNonIndexed() : g, A = q.attributes, k = new THREE.Color(c), B = id(b); for (let i = 0; i < A.position.count; i++) put(p.fromBufferAttribute(A.position, i), n.fromBufferAttribute(A.normal, i), k, 1, plain, 0, [B, 0, 0, 0], [1, 0, 0, 0]); };
  stiff(new THREE.TorusGeometry(1, 0.1, 6, 34).scale(0.232, 0.205, 0.3).translate(pel.x, pel.y, z0 + 0.006), 'Bip01_Pelvis', kit.belt);
  const front = (x, z) => { let y = 0; for (let i = 0; i < a.position.count; i++) if (Math.abs(a.position.getX(i) - x) < 0.03 && Math.abs(a.position.getZ(i) - z) < 0.03) y = Math.min(y, a.position.getY(i)); return y; };
  for (const dz of [0.17, 0.27, 0.37]) stiff(new THREE.BoxGeometry(0.05, 0.014, 0.014).translate(-0.02, front(-0.02, pel.z + dz) - 0.047, pel.z + dz), dz > 0.3 ? 'Bip01_Spine2' : dz > 0.2 ? 'Bip01_Spine1' : 'Bip01_Spine', 0x1d1813);
  stiff(new THREE.TorusGeometry(0.093, 0.03, 8, 26).scale(1.08, 1.14, 1.25).rotateX(0.22).translate(neck.x, neck.y - 0.012, neck.z - 0.035), 'Bip01_Spine2', new THREE.Color(kit.coat).multiplyScalar(0.72));
  const g = new THREE.BufferGeometry(); for (const [k, d, s] of [['position', P, 3], ['normal', N, 3], ['color', C, 3], ['uv', U, 2], ['skinWeight', Wt, 4]]) g.setAttribute(k, new THREE.Float32BufferAttribute(d, s)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(I, 4));
  return { g, body: body.name };
}
function moustache(pts, color) {
  // under the nose: the furthest point forward on the face is its tip
  const mid = pts.filter(p => Math.abs(p.x) < 0.012 && p.y > 0.02 && p.y < 0.13); let tip = mid[0]; for (const p of mid) if (p.z > tip.z) tip = p;
  const y = tip.y - 0.024, skin = (x, h) => { let z = 0; for (const p of pts) if (Math.abs(p.x - x) < 0.012 && Math.abs(p.y - h) < 0.014) z = Math.max(z, p.z); return z; }, geos = [];
  for (const m of [-1, 1]) {
    const w = [0.002, 0.018, 0.036, 0.054, 0.064], c = new THREE.CatmullRomCurve3(w.map((x, i) => v(m * x, y - [0, 0.003, 0.01, 0.012, 0.002][i], (skin(m * x, y - 0.004) || tip.z - 0.02 - x * 0.4) + 0.004 - i * 0.0005)));
    for (let k = 0; k < 5; k++) { const g = new THREE.TubeGeometry(c, 14, 0.0145, 7), p = g.attributes.position; if (k) { g.scale(1, 1, 1); } for (let i = 0; i <= 14; i++) { const f = Math.pow(1 - i / 14, 0.55) * (1 - 0.25 * Math.exp(-i)) * (k ? 0.5 : 1), o = c.getPointAt(i / 14); for (let j = 0; j <= 7; j++) { const n = i * 8 + j; p.setXYZ(n, o.x + (p.getX(n) - o.x) * f, o.y + (p.getY(n) - o.y) * f + (k ? (k - 2.5) * 0.0045 * (1 - i / 16) : 0), o.z + (p.getZ(n) - o.z) * f + (k ? 0.006 * (1 - i / 14) : 0)); } } g.computeVertexNormals(); geos.push(g); }
  }
  for (const m of [-1, 1]) geos.push(at(new THREE.SphereGeometry(0.02, 8, 6), 0, 0, 0).scale(1.25, 0.36, 0.5).rotateZ(m * -0.22).translate(m * 0.032, tip.y + 0.047, skin(m * 0.032, tip.y + 0.047) + 0.001)); // eyebrows that have seen quotas missed
  const g = mergeGeometries(geos), c = new THREE.Color(color), C = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < C.length; i += 3) { const f = 0.8 + rnd() * 0.5; C[i] = c.r * f; C[i + 1] = c.g * f; C[i + 2] = c.b * f; } g.setAttribute('color', new THREE.BufferAttribute(C, 3)); return g;
}

// ---------------------------------------------------------------- stencilled number that follows the cloth
// (a sewn-on cloth patch: it also covers the fixed number that is painted into the uniform texture)
function numberPatch(scene, back) { const LIFT = 0.057;
  let body; scene.traverse(o => { if (o.isSkinnedMesh && /body/.test(o.material.name)) body = o; });
  const a = body.geometry.attributes, ix = body.geometry.index, P = [], N = [], U = [], SI = [], SW = [];
  const height = new THREE.Box3().setFromBufferAttribute(a.position).max.z / 1.575; // bind pose is Z-up, facing -Y
  const boxes = [{ s: 1, w: 0.3, h: 0.16, x: 0, z: back }, { s: -1, w: 0.15, h: 0.078, x: 0.092, z: 1.25 * height }];
  const p = [new V3(), new V3(), new V3()], n = new V3();
  for (const b of boxes) for (let i = 0; i < ix.count; i += 3) {
    let ok = true, inside = false;
    for (let k = 0; k < 3; k++) {
      const q = ix.getX(i + k); p[k].fromBufferAttribute(a.position, q); n.fromBufferAttribute(a.normal, q);
      if (n.y * b.s < (b.s > 0 ? 0.1 : 0.25) || p[k].y * b.s < -0.02) ok = false;
      if (Math.abs(p[k].x - b.x) < b.w * 0.75 && Math.abs(p[k].z - b.z) < b.h * 0.9) inside = true;
    }
    if (!ok || !inside) continue;
    for (let k = 0; k < 3; k++) {
      const q = ix.getX(i + k); n.fromBufferAttribute(a.normal, q);
      P.push(p[k].x + n.x * LIFT, p[k].y + n.y * LIFT, p[k].z + n.z * LIFT); N.push(n.x, n.y, n.z);
      U.push((p[k].x - b.x) * -b.s / b.w + 0.5, (p[k].z - b.z) / b.h + 0.5);
      for (let j = 0; j < 4; j++) { SI.push(a.skinIndex.getComponent(q, j)); SW.push(a.skinWeight.getComponent(q, j)); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4));
  return { g, body: body.name };
}
const numberMat = text => Object.assign(new THREE.MeshStandardMaterial({ alphaTest: 0.5, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  map: canvasTex(256, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.fillStyle = '#98907d'; g.beginPath(); g.roundRect(7, 7, w - 14, h - 14, 7); g.fill();
    for (let i = 0; i < 700; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(70,58,44,.09)' : 'rgba(255,250,235,.08)'; g.fillRect(8 + rnd() * (w - 24), 8 + rnd() * (h - 18), 2 + rnd() * 9, 1 + rnd() * 2); }
    g.strokeStyle = 'rgba(60,48,36,.75)'; g.lineWidth = 1.6; g.setLineDash([5, 4]); g.strokeRect(13, 13, w - 26, h - 26);
    g.fillStyle = '#1d1917'; g.textAlign = 'center'; g.textBaseline = 'middle';
    let s = 100; do g.font = `900 ${s -= 4}px "Arial Black",Impact,"DejaVu Sans",sans-serif`; while (g.measureText(text).width > w - 52);
    g.fillText(text, w / 2, h / 2 + 4);
    g.fillStyle = '#98907d'; g.fillRect(16, h / 2 + 1, w - 32, 4); // stencil bridge and worn paint
    for (let i = 0; i < 220; i++) { g.globalAlpha = rnd() * 0.6; g.fillRect(16 + rnd() * (w - 36), 16 + rnd() * (h - 34), 1 + rnd() * 4, 1 + rnd() * 2); }
  }) }), {
  // cut the patch exactly at its edge: small mip levels would otherwise smear it over the jacket
  onBeforeCompile: s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'if (any(greaterThan(abs(vMapUv - .5), vec2(.472, .445)))) discard;\n#include <map_fragment>'); },
  customProgramCacheKey: () => 'camp-patch',
});

// ---------------------------------------------------------------- captured movement
const FINGERS = []; for (const f of ['1', '2', '3', '4', '0']) for (const s of ['', '1', '2']) FINGERS.push(f + s);
function prepClip(c) {
  const walk = /^walk/.test(c.n), T = {};
  for (const [k, a] of Object.entries(c.T)) if (!/lip/i.test(k)) T[k.slice(0, -2) + (k.endsWith('.q') ? '' : ':p')] = Float32Array.from(a);
  const p = T['Bip01:p'], n = p ? p.length / 3 : 0;
  let stride = 0;
  if (walk) { stride = p[(n - 1) * 3 + 2] - p[2]; for (let i = 0; i < n; i++) p[i * 3 + 2] -= p[2] * 0 + stride * i / (n - 1); }
  const fade = walk || c.once ? 0 : Math.min(0.6, c.d * 0.2); // the ends are blended so that every clip loops
  return { n: c.n, d: c.d, N: c.N, T, fade, len: c.d - fade, speed: stride / c.d, once: !!c.once, tools: c.tools, ev: c.ev };
}
// nlerp from flat arrays straight into a quaternion, without waking three's Euler callbacks
function readQ(a, i, j, k, q, w) { // w: weight of this reading against what q holds
  let x = a[i], y = a[i + 1], z = a[i + 2], s = a[i + 3], X = a[j], Y = a[j + 1], Z = a[j + 2], S = a[j + 3];
  let g = x * X + y * Y + z * Z + s * S < 0 ? -k : k; const h = 1 - k;
  x = x * h + X * g; y = y * h + Y * g; z = z * h + Z * g; s = s * h + S * g;
  if (w < 1) { const o = 1 - w, m = x * q._x + y * q._y + z * q._z + s * q._w < 0 ? -w : w; x = q._x * o + x * m; y = q._y * o + y * m; z = q._z * o + z * m; s = q._w * o + s * m; }
  const l = 1 / Math.sqrt(x * x + y * y + z * z + s * s); q._x = x * l; q._y = y * l; q._z = z * l; q._w = s * l;
}
const setQ = (q, r) => { q._x = r._x; q._y = r._y; q._z = r._z; q._w = r._w; };
function mixQ(q, r, k) { // q = from r (k=0) to q (k=1)
  const h = 1 - k, m = q._x * r._x + q._y * r._y + q._z * r._z + q._w * r._w < 0 ? -k : k;
  const x = r._x * h + q._x * m, y = r._y * h + q._y * m, z = r._z * h + q._z * m, w = r._w * h + q._w * m, l = 1 / Math.sqrt(x * x + y * y + z * z + w * w);
  q._x = x * l; q._y = y * l; q._z = z * l; q._w = w * l;
}

// scratch
const _m = new M4(), _m2 = new M4(), _q = new Quat(), _q2 = new Quat(), _u = new Quat(), _f = new Quat(), _pq = new Quat();
const S = v(), E = v(), DR = v(), PP = v(), UX = v(), FX = v(), ZA = v(), YA = v(), HX = v(), HY = v(), HZ = v(), W = v(), T1 = v(), T2 = v();
const ONE = v(1, 1, 1), XAX = v(1, 0, 0), UP = v(0, 1, 0);
const basis = (x, z, out) => { YA.crossVectors(z, x).normalize(); return out.setFromRotationMatrix(_m2.makeBasis(x, YA, z)); };
const xTwist = q => { let a = 2 * Math.atan2(q.x, q.w); return a > Math.PI ? a - TAU : a < -Math.PI ? a + TAU : a; };

class Rig {
  constructor(root, scene, rootBone) {
    this.root = root; this.scene = scene; this.b = {}; this.list = [];
    scene.traverse(o => { if (o.isBone || /^(Bip01|dog_)/.test(o.name)) { this.b[o.name] = o; this.list.push(o); o.userData = { q: o.quaternion.clone(), p: o.position.clone() }; } });
    this.hip = this.b[rootBone];
  }
  // matrix of a bone in actor space, from the current pose
  space(bone, out) { out.identity(); for (let o = bone; o && o !== this.root; o = o.parent) out.premultiply(_m2.compose(o.position, o.quaternion, ONE)); return out; }
  turn(bone, bend, twist = 0, lean = 0) { // bend: forward, twist: to the left, lean: to the right
    const q = this.b[bone].quaternion; q.copy(_q2.copy(q).multiply(_q.setFromEuler(_e.set(twist, lean, bend, 'XYZ'))));
  }
  // two-bone limb: put `end` at T with rotation Q (actor space), the joint pushed towards pole
  limb(up, lo, end, T, Q, pole, share = 0.5) {
    this.space(up.parent, _m); S.copy(up.position).applyMatrix4(_m); _pq.setFromRotationMatrix(_m);
    const a = lo.position.length(), b = end.position.length();
    DR.subVectors(T, S); const d = clamp(DR.length(), Math.abs(a - b) + 0.02, (a + b) * 0.9985); DR.normalize();
    const c = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - c * c));
    PP.copy(pole).addScaledVector(DR, -pole.dot(DR)).normalize();
    E.copy(S).addScaledVector(DR, c).addScaledVector(PP, h);
    UX.subVectors(E, S).normalize(); FX.copy(S).addScaledVector(DR, d).sub(E).normalize();
    ZA.crossVectors(FX, UX).normalize();
    basis(UX, ZA, _u); basis(FX, ZA, _f);
    if (Q) {
      _q.copy(_f).invert().multiply(Q); let t = xTwist(_q) - xTwist(end.userData.q); if (t > Math.PI) t -= TAU; if (t < -Math.PI) t += TAU;
      _f.multiply(_q.setFromAxisAngle(XAX, clamp(t, -2, 2) * share));
    }
    up.quaternion.copy(_pq.invert().multiply(_u)); lo.quaternion.copy(_u.invert().multiply(_f));
    if (Q) end.quaternion.copy(_f.invert().multiply(Q));
  }
}
let bandGeo; const _e = new THREE.Euler(), _hq = new Quat();

// ---------------------------------------------------------------- one person
class Person extends Rig {
  constructor(crew, src, look, { number, hat = true } = {}) {
    const root = new THREE.Group(), scene = SkeletonUtils.clone(src.scene); root.add(scene);
    super(root, scene, 'Bip01');
    this.crew = crew; this.look = look; root.name = 'actor_' + look;
    let skel; // the cloned body parts share one skeleton
    const skins = []; scene.traverse(o => { if (o.isSkinnedMesh) skins.push(o); });
    for (const o of skins) { if (!skel) skel = o.skeleton; else o.skeleton = skel; o.frustumCulled = false; o.castShadow = o.receiveShadow = true; }
    this.skel = skel;
    for (const o of this.list) if (!crew.moving.has(o.name)) { o.updateMatrix(); o.matrixAutoUpdate = false; } // faces do not move
    this.pose = this.list.filter(o => crew.moving.has(o.name));
    this.from = this.pose.map(o => o.quaternion.clone()); this.fromP = this.hip.position.clone();
    const B = this.b, side = s => ({ s, cl: B[`Bip01_${s}_Clavicle`], up: B[`Bip01_${s}_UpperArm`], lo: B[`Bip01_${s}_Forearm`], end: B[`Bip01_${s}_Hand`], th: B[`Bip01_${s}_Thigh`], ca: B[`Bip01_${s}_Calf`], ft: B[`Bip01_${s}_Foot`], fingers: FINGERS.map(f => B[`Bip01_${s}_Finger${f}`]) });
    this.L = side('L'); this.R = side('R');
    this.feet = [this.L, this.R].map(s => ({ s, p: v(), q: new Quat() }));
    this.legs = this.L.ca.position.length() + this.L.ft.position.length();
    this.size = this.hip.position.y / 0.8952;
    this.headBone = B.Bip01_Head; this.headTop = src.headTop;
    this.tools = {}; this.cold = false; this.walking = false;
    if (number != null && src.patch) {
      this.numMat = numberMat(String(number)); const m = new THREE.SkinnedMesh(src.patch.g, this.numMat);
      m.frustumCulled = false; m.receiveShadow = true; const body = skins.find(o => o.name === src.patch.body); m.bind(skel, body.bindMatrix); body.parent.add(m);
    }
    if (src.kit) { // the clothes throw the shadow, the body under them does not have to
      const body = skins.find(o => o.name === src.kit.body), m = new THREE.SkinnedMesh(src.kit.g, src.kitMat); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.bind(skel, body.bindMatrix); body.parent.add(m); body.castShadow = false;
    }
    this.hatGeo = src.hat; const onHead = (geo, mat) => { const h = new THREE.Mesh(geo, mat); h.quaternion.setFromRotationMatrix(new M4().makeBasis(v(0, 0, 1), v(1, 0, 0), v(0, 1, 0))); h.castShadow = h.receiveShadow = true; this.headBone.add(h); return h; };
    this.onHead = onHead; if (hat && src.hat) this.hat = onHead(src.hat, materials().fur);
    if (src.coat) { // a guard: broad, bearded by regulation
      const body = skins.find(o => o.name === src.coat.body); for (const g of ['wool', 'trim']) { const m = new THREE.SkinnedMesh(src.coat[g], src.coatMat[g]); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.bind(skel, body.bindMatrix); body.parent.add(m); }
      onHead(src.lip, src.coatMat.hair); root.scale.set(1.14, 1.06, 1.14); this.carry = look === 'g2' ? 'torch' : '';
    }
    this.seed = rnd() * 100; this.rate = 0.93 + rnd() * 0.14; this.t = rnd() * 20; this.k = 1; this.fade = 0.35;
    this.rest = ['stand', 'wait', 'idle'][Math.floor(rnd() * 3)];
    this.puffs = null; this.puffT = rnd() * 3;
    this.play('idle', { fade: 0 });
  }
  bandage(on) { // a turban of gauze over the hat and a plaster for the look of it
    if (on && !this.gauze) { const y = this.headTop - 0.075, g = [at(new THREE.TorusGeometry(0.118, 0.021, 6, 26).scale(1, 1.14, 1.5), 0, y - 0.012, -0.004, Math.PI / 2 + 0.16, 0.1), at(new THREE.TorusGeometry(0.119, 0.018, 6, 26).scale(1, 1.14, 1.4), 0, y - 0.004, -0.004, Math.PI / 2 - 0.14, -0.14), at(box(0.05, 0.018, 0.012), 0.07, y - 0.11, 0.115, 0, 0.5, 0.6)]; bandGeo ||= mergeGeometries(g); this.gauze = this.onHead(bandGeo, materials().bandage); }
    if (this.gauze) this.gauze.visible = !!on;
  }
  play(action, { fade = 0.35, at: from } = {}) {
    if (!ACTIONS[action]) action = 'idle';
    if (action !== 'walk') { this.path = null; this.walking = false; }
    if (this.hat) this.hat.visible = true;
    if (action === this.action && from === undefined) return this;
    this.pose.forEach((o, i) => setQ(this.from[i], o.quaternion)); this.fromP.copy(this.hip.position);
    this.k = fade > 0 ? 0 : 1; this.fade = fade; this.action = action; this.def = ACTIONS[action]; this.t = from ?? (action === 'walk' || this.def.once ? 0 : this.seed % 7); this.hits = -1;
    return this;
  }
  walk(points, { speed = 1.25, then } = {}) {
    const p = this.root.position; this.path = points.map(q => q.clone());
    while (this.path.length && this.path[0].distanceTo(p) < 0.06) this.path.shift();
    this.speed = speed; this.then = then;
    if (!this.path.length) { this.path = null; this.walking = false; this.play('idle'); if (then) then(); return this; }
    const path = this.path; this.gait = this.crew.clips[this.carry === 'bear' ? (this.look === 'p4' ? 'walk_bear_f' : 'walk_bear') : speed < 0.95 ? 'walkslow' : 'walk'];
    this.play('walk', { fade: 0.25 }); this.path = path; this.walking = true;
    return this;
  }
  step(dt) {
    const p = this.root.position, q = this.path[0]; T1.subVectors(q, p); const flat = Math.hypot(T1.x, T1.z);
    let turn = 0;
    if (flat > 1e-3) { const want = Math.atan2(T1.x, T1.z); turn = Math.atan2(Math.sin(want - this.root.rotation.y), Math.cos(want - this.root.rotation.y)); }
    this.root.rotation.y += clamp(turn * Math.min(1, dt * 7), -4 * dt, 4 * dt);
    const go = this.speed * clamp(1.15 - Math.abs(turn) * 0.8, 0.12, 1) * smooth(0.25 + this.k); this.pace = go;
    let left = go * dt; const d = T1.length();
    if (left < d) p.addScaledVector(T1, left / d);
    else { p.copy(q); this.path.shift(); if (!this.path.length) { this.path = null; this.walking = false; const f = this.then; this.then = null; this.play('idle'); if (f) f(); } }
  }
  head(target) { this.headBone.updateWorldMatrix(true, false); return target.set(this.headTop, 0, 0).applyMatrix4(this.headBone.matrixWorld); }

  sample(clip, t) {
    t = clip.once ? clamp(t, 0, clip.len) : ((t % clip.len) + clip.len) % clip.len;
    const n = clip.N - 1, f = t / clip.d * n, i = Math.min(n, f | 0), j = Math.min(n, i + 1), k = f - i;
    const over = t < clip.fade, w = over ? t / clip.fade : 1, F = over ? Math.min(n, (t + clip.len) / clip.d * n) : 0, I = F | 0, J = Math.min(n, I + 1), K = F - I;
    for (const o of this.pose) {
      const a = clip.T[o.name], q = o.quaternion;
      if (!a) setQ(q, o.userData.q);
      else if (a.length === 4) { q._x = a[0]; q._y = a[1]; q._z = a[2]; q._w = a[3]; }
      else if (over) { readQ(a, I * 4, J * 4, K, q, 1); readQ(a, i * 4, j * 4, k, q, w); }
      else readQ(a, i * 4, j * 4, k, q, 1);
    }
    const a = clip.T['Bip01:p'], h = this.hip.position, s = this.size;
    if (a.length === 3) h.set(a[0] * s, a[1] * s, a[2] * s);
    else { h.set(mix(a[i * 3], a[j * 3], k), mix(a[i * 3 + 1], a[j * 3 + 1], k), mix(a[i * 3 + 2], a[j * 3 + 2], k));
      if (over) h.multiplyScalar(w).add(T1.set(mix(a[I * 3], a[J * 3], K), mix(a[I * 3 + 1], a[J * 3 + 1], K), mix(a[I * 3 + 2], a[J * 3 + 2], K)).multiplyScalar(1 - w));
      h.multiplyScalar(s); }
  }
  soles(dy) { for (const f of this.feet) { this.space(f.s.ft, _m); f.p.setFromMatrixPosition(_m); f.p.y += dy; f.q.setFromRotationMatrix(_m); this.limb(f.s.th, f.s.ca, f.s.ft, f.p, f.q, KNEE_UP, 0); } }
  // keep the feet where they are while the hips move
  stand(hip, left, right) {
    for (const f of this.feet) { this.space(f.s.ft, _m); f.p.setFromMatrixPosition(_m); f.q.setFromRotationMatrix(_m); }
    this.hip.position.add(hip);
    this.feet.forEach((f, i) => { const o = i ? right : left; if (o) { f.p.x += o[0]; f.p.z += o[1]; if (o[2]) f.q.premultiply(_q.setFromAxisAngle(UP, o[2])); }
      this.limb(f.s.th, f.s.ca, f.s.ft, f.p, f.q, KNEE, 0); });
  }
  // close the hand round a bar at P running along D (thumb side towards D)
  grip(s, P, D, pole, curl = 1.25, knuckles) {
    HZ.copy(D).normalize(); if (s === this.L) HZ.negate();
    if (knuckles) HX.copy(knuckles); else { this.space(s.cl, _m); HX.copy(s.up.position).applyMatrix4(_m); W.lerpVectors(HX, P, 0.5).addScaledVector(pole, 0.22 / pole.length()); HX.subVectors(P, W); }
    HX.addScaledVector(HZ, -HX.dot(HZ)).normalize(); HY.crossVectors(HZ, HX);
    _hq.setFromRotationMatrix(_m2.makeBasis(HX, HY, HZ));
    W.copy(P).addScaledVector(HX, -0.082).addScaledVector(HY, -0.03);
    this.limb(s.up, s.lo, s.end, W, _hq, pole);
    if (curl != null) this.curl(s, curl);
  }
  // open hand: wrist at P, fingers towards X, palm towards Y
  hand(s, P, X, Y, pole, curl) {
    HX.copy(X).normalize(); HY.copy(Y).addScaledVector(HX, -HX.dot(Y)).normalize(); HZ.crossVectors(HX, HY);
    _hq.setFromRotationMatrix(_m2.makeBasis(HX, HY, HZ)); this.limb(s.up, s.lo, s.end, P, _hq, pole);
    if (curl != null) this.curl(s, curl);
  }
  curl(s, c, wiggle) {
    s.fingers.forEach((o, i) => { const thumb = i >= 12, seg = i % 3, a = (thumb ? c * 0.35 : c * (seg === 0 ? 0.8 : seg === 1 ? 1.05 : 0.7)) + (wiggle && seg === 0 && !thumb ? wiggle(i / 3) : 0);
      o.quaternion.copy(o.userData.q).multiply(_q.setFromAxisAngle(ZAX, a)); });
  }
  tool(name, P, D, down) { // down: the striking side
    const g = this.tools[name] || (this.root.add(this.tools[name] = makeTool(name)), this.tools[name]);
    HZ.copy(D).normalize(); HY.copy(down).negate().addScaledVector(HZ, HZ.dot(down)).normalize(); HX.crossVectors(HY, HZ);
    g.position.copy(P); g.quaternion.setFromRotationMatrix(_m2.makeBasis(HX, HY, HZ)); g.userData.used = this.frameNo; g.userData.s = null; return g;
  }
  props(clip, t) { // the things a recorded move holds: place, turn and size in actor space, picture by picture
    t = clip.once ? clamp(t, 0, clip.d) : t % clip.len; const n = clip.N - 1, f = t / clip.d * n, i = Math.min(n, f | 0), j = Math.min(n, i + 1), k = f - i;
    for (const name in clip.tools) { const o = clip.tools[name]; if (o.on && !o.on[i]) continue; const g = this.tools[name] || (this.root.add(this.tools[name] = makeTool(name)), this.tools[name]);
      g.position.fromArray(o.p, i * 3).lerp(T1.fromArray(o.p, j * 3), k); g.quaternion.fromArray(o.q, i * 4).slerp(_q.fromArray(o.q, j * 4), k); if (o.s) (g.userData.s ||= v()).fromArray(o.s, i * 3); else g.userData.s = null; g.userData.used = this.frameNo; }
  }
  // a look at something (world point) while the work goes on. 'peek': quick, over the shoulder, guilty. 'stare': slow, the whole upper body, does not dare to look away
  glance(at, kind = 'peek', hold) { this.look2 = { at: at.clone(), t: 0, side: 0, ...(kind === 'stare' ? { in: 0.8, hold: 3.4, out: 0.45, body: 0.75, up: 0.75 } : { in: 0.24, hold: 0.6, out: 0.28, body: 0.34, up: 0.42 }) }; if (hold !== undefined) this.look2.hold = hold; return this; }
  swing(bone, ax, a) { this.space(bone.parent, _m); _pq.setFromRotationMatrix(_m); _q.setFromAxisAngle(ax, a); bone.quaternion.premultiply(_pq).premultiply(_q).premultiply(_pq.invert()); } // turn about an axis of the actor
  gaze(dt) {
    const g = this.look2, B = this.b; g.t += dt; const k = smooth(g.t / g.in) * (1 - smooth((g.t - g.in - g.hold) / g.out)); if (g.t > g.in + g.hold + g.out) { this.look2 = null; return; }
    const keep = [this.L, this.R].map(s => { this.space(s.end, _m); const p = v().setFromMatrixPosition(_m), q = new Quat().setFromRotationMatrix(_m), e = v().setFromMatrixPosition(this.space(s.lo, _m)), c = v().setFromMatrixPosition(this.space(s.up, _m)); return { s, p, q, pole: e.sub(c.add(p).multiplyScalar(0.5)) }; });
    const aim = () => { this.space(this.headBone, _m); const f = v(0, 1, 0).transformDirection(_m), d = this.root.worldToLocal(g.at.clone()).sub(v().setFromMatrixPosition(_m)); return [Math.atan2(f.x, f.z), Math.asin(clamp(f.y, -1, 1)), Math.atan2(d.x, d.z), Math.atan2(d.y, Math.hypot(d.x, d.z))]; };
    let [, , to] = aim(); g.side ||= Math.sign(to) || 1; if (Math.abs(to) > 2.6) to = g.side * Math.abs(to); // straight behind him: he keeps to one shoulder
    const body = clamp(to * 0.4, -g.body, g.body) * k; this.swing(B.Bip01_Spine1, UP, body * 0.45); this.swing(B.Bip01_Spine2, UP, body * 0.55);
    let [yaw, up, , high] = aim(); const turn = (clamp(to, body - 1.15, body + 1.15) - yaw) * k, lift = (clamp(high, -0.5, g.up) - up) * k, ax = v(Math.cos(yaw + turn), 0, -Math.sin(yaw + turn));
    this.swing(B.Bip01_Neck, UP, turn * 0.42); this.swing(this.headBone, UP, turn * 0.58); this.swing(B.Bip01_Neck, ax, -lift * 0.4); this.swing(this.headBone, ax, -lift * 0.6);
    for (const h of keep) this.limb(h.s.up, h.s.lo, h.s.end, h.p, h.q, h.pole); // the hands stay at their work
  }
  pole(out) { out.set(0, 0, 0); for (const s of [this.L, this.R]) { this.space(s.end, _m); out.add(T1.set(0.082, 0.03, 0).applyMatrix4(_m)); } this.root.updateWorldMatrix(true, false); return out.multiplyScalar(0.5).applyMatrix4(this.root.matrixWorld); } // middle between his two fists, world
  held(name, s, off, D, down) { // tool that simply rides in a hand (offset in hand space)
    this.space(s.end, _m); T1.set(...off).applyMatrix4(_m); T2.set(...D).transformDirection(_m); PP.set(...down).transformDirection(_m); return this.tool(name, T1, T2, PP);
  }
  update(dt) {
    dt = Math.min(dt, 0.1); this.frameNo = (this.frameNo | 0) + 1;
    if (this.path) this.step(dt);
    const walking = this.action === 'walk', clip = walking ? this.gait : this.look === 'p4' && this.crew.clips[this.def.clip + '_f'] || this.crew.clips[this.action === 'idle' ? this.rest : this.def.clip];
    this.t += dt * (walking ? this.pace / (clip.speed * this.size) : 1);
    this.sample(clip, walking || this.def.rec ? this.t : this.t * this.rate); if (clip.tools) this.props(clip, this.t);
    if (this.scene.position.y || this.scene.rotation.x) { this.scene.position.set(0, 0, 0); this.scene.rotation.set(0, 0, 0); }
    if (this.def.floor) this.soles(this.def.floor - (this.size < 0.985 && this.def.floor < 0 ? 0.018 : 0));
    const m = MOVES[this.action]; if (m) m(this, walking ? this.t : this.t * (this.def.period ? 1 : this.rate), dt);
    if (this.hitT !== undefined) this.hitT += dt;
    if (walking && this.carry) MOVES.carry(this, this.t);
    if (this.look2) this.gaze(dt);
    if (this.k < 1) {
      this.k = Math.min(1, this.k + dt / this.fade); const k = smooth(this.k);
      if (k < 1) { this.pose.forEach((o, i) => mixQ(o.quaternion, this.from[i], k)); this.hip.position.lerpVectors(this.fromP, this.hip.position, k); }
    }
    for (const n in this.tools) { const g = this.tools[n]; g.visible = g.userData.used === this.frameNo && this.k > 0.4; if (g.visible) g.scale.setScalar(this.k < 1 ? smooth((this.k - 0.4) / 0.6) + 0.01 : 1); if (g.visible && g.userData.s) g.scale.multiply(g.userData.s); }
    if (this.def.hit && this.onHit) { const n = Math.floor(this.t / this.def.period - STRIKE[this.action]); if (n > this.hits && this.hits >= 0) this.onHit(this); this.hits = n; }
    this.breathe(dt);
  }
  breathe(dt) {
    if (!this.cold && !this.puffs) return;
    if (!this.puffs) this.puffs = [0, 1, 2].map(() => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: materials().breath, transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; s.layers.set(1); s.age = 9; s.vel = v(); s.castShadow = false; this.root.add(s); return s; });
    this.puffT -= dt;
    if (this.puffT < 0 && this.cold) { // three soft puffs per breath out
      const n = this.puffN = ((this.puffN | 0) + 1) % 3, s = this.puffs[n]; this.puffT = n === 2 ? 2.1 + rnd() * 0.8 : 0.17;
      this.space(this.headBone, _m); s.position.set(0.045, 0.135, 0).applyMatrix4(_m); s.vel.set(-0.12, 0.9, 0).transformDirection(_m).multiplyScalar(0.34); s.age = 0; s.material.rotation = rnd() * 6;
    }
    for (const s of this.puffs) { s.age += dt; const a = s.age / 1.5; s.visible = a < 1; if (!s.visible) continue; s.vel.multiplyScalar(1 - dt * 1.7); s.vel.y += dt * 0.09; s.position.addScaledVector(s.vel, dt); s.scale.setScalar(0.07 + 0.27 * Math.sqrt(a)); s.material.opacity = 0.62 * Math.min(1, a * 9) * (1 - a) ** 1.4; }
  }
  dispose() { this.root.removeFromParent(); this.skel.dispose(); if (this.numMat) { this.numMat.map.dispose(); this.numMat.dispose(); } if (this.puffs) this.puffs.forEach(s => s.material.dispose()); this.crew.actors.delete(this); }
}
const KNEE = v(0, 0, 1), KNEE_UP = v(0, 0.7, 1), ZAX = v(0, 0, 1);

// ---------------------------------------------------------------- hand-made movements, played over the captured base
const STRIKE = { mine: 0.6, forge: 0.55, saw: 0.5 };
// poses along a cycle: [phase, ...numbers]; eases in and out between them, or accelerates (last item 'hit')
function key(K, ph, out) {
  let i = 0; while (i < K.length - 2 && K[i + 1].t <= ph) i++;
  const a = K[i], b = K[i + 1]; let k = clamp((ph - a.t) / (b.t - a.t)); k = b.hit ? k * k : smooth(k);
  for (let j = 0; j < a.v.length; j++) out[j] = mix(a.v[j], b.v[j], k); return out;
}
//                      hand x,y,z        handle direction     slide bend  twist hip-y hip-z
const MINE = [
  { t: 0,    v: [0.05, 0.90, 0.40,  -0.03, 0.05, 1.0,   0.24, 0.34,  0.06, -0.07, 0.05] },
  { t: 0.42, v: [0.03, 1.36, 0.27,  -0.32, 0.86, -0.42, 0.42, -0.10, -0.26, -0.01, -0.07] },
  { t: 0.48, v: [0.03, 1.38, 0.25,  -0.30, 0.82, -0.52, 0.42, -0.12, -0.28, -0.01, -0.08] },
  { t: 0.60, v: [0.05, 0.88, 0.42,   0.00, -0.12, 1.0,  0.20, 0.46,  0.12, -0.12, 0.10], hit: 1 },
  { t: 0.66, v: [0.05, 0.90, 0.40,   0.00, -0.08, 1.0,  0.20, 0.44,  0.11, -0.11, 0.09] },
  { t: 0.78, v: [0.05, 0.88, 0.41,   0.00, -0.10, 1.0,  0.20, 0.45,  0.11, -0.12, 0.09] },
  { t: 1,    v: [0.05, 0.90, 0.40,  -0.03, 0.05, 1.0,   0.24, 0.34,  0.06, -0.07, 0.05] }];
//                       hand x,y,z          handle direction      bend  twist
const FORGE = [
  { t: 0,    v: [-0.27, 1.04, 0.38,  0.72, 0.30, 0.62,  0.22, 0.02] },
  { t: 0.38, v: [-0.33, 1.40, 0.22,  0.12, 0.98, -0.16, 0.10, -0.20] },
  { t: 0.44, v: [-0.33, 1.42, 0.20,  0.10, 0.97, -0.22, 0.09, -0.21] },
  { t: 0.55, v: [-0.24, 0.975, 0.41, 0.84, 0.0, 0.52,   0.28, 0.08], hit: 1 },
  { t: 0.64, v: [-0.25, 1.05, 0.40,  0.78, 0.24, 0.55,  0.25, 0.05] },
  { t: 0.74, v: [-0.245, 1.0, 0.41,  0.82, 0.06, 0.54,  0.25, 0.05] },
  { t: 1,    v: [-0.27, 1.04, 0.38,  0.72, 0.30, 0.62,  0.22, 0.02] }];
// one lash, in seconds: arm back over the shoulder with the weight on the back foot, a throw from the hips, a dead stop, let it fall
//                       hand x,y,z          handle direction       bend  twist hip-z
const LASHES = [
  { t: 0,    v: [-0.33, 0.98, 0.16, -0.12, -0.35, 0.95,  0.03, -0.12, 0.0] },
  { t: 0.30, v: [-0.44, 1.52, -0.24, -0.15, 0.62, -0.75, -0.10, -0.62, -0.11] },
  { t: 0.42, v: [-0.40, 1.64, -0.26, -0.08, 0.60, -0.80, -0.14, -0.70, -0.13] },
  { t: 0.59, v: [-0.15, 1.46, 0.52,   0.04, 0.16, 1.0,   0.26, 0.36, 0.13], hit: 1 },
  { t: 0.66, v: [-0.13, 1.36, 0.56,   0.05, -0.05, 1.0,  0.32, 0.44, 0.15] },
  { t: 1.05, v: [-0.08, 1.02, 0.42,   0.20, -0.45, 0.9,  0.26, 0.36, 0.10] },
  { t: 1.6,  v: [-0.33, 0.98, 0.16,  -0.12, -0.35, 0.95, 0.03, -0.12, 0.0] },
  { t: 99,   v: [-0.33, 0.98, 0.16,  -0.12, -0.35, 0.95, 0.03, -0.12, 0.0] }];
const out = new Array(12).fill(0);
const A = v(), B = v(), C = v(), D = v(), O = v(), LEFT = v(1, 0, 0), DOWN = v(0, -1, 0), FWD = v(0, 0, 1);
const POLE_L = v(0.75, -0.6, -0.35), POLE_R = v(-0.75, -0.6, -0.35), LOW_L = v(0.35, -1, -0.3), LOW_R = v(-0.35, -1, -0.3), OUT_L = v(1, -0.25, -0.1), OUT_R = v(-1, -0.25, -0.1);

const MOVES = {
  mine(a, t) {
    const k = key(MINE, (t / ACTIONS.mine.period) % 1, out), f = a.size;
    a.stand(O.set(0, k[9] * f, k[10]), [0.05, 0.17, 0.12], [-0.07, -0.16, -0.35]);
    a.turn('Bip01_Spine', k[7] * 0.45, k[8] * 0.4); a.turn('Bip01_Spine1', k[7] * 0.35, k[8] * 0.35); a.turn('Bip01_Spine2', k[7] * 0.25, k[8] * 0.3); a.turn('Bip01_Head', -k[7] * 0.3 + 0.1, -k[8] * 0.7);
    A.set(k[0], k[1] * f, k[2]); D.set(k[3], k[4], k[5]).normalize(); B.copy(A).addScaledVector(D, k[6]);
    C.crossVectors(LEFT, D); // striking side
    a.grip(a.L, A, D, POLE_L); a.grip(a.R, B, D, POLE_R); a.tool('pickaxe', A, D, C);
  },
  forge(a, t) {
    const n = Math.floor(t / 1.25), k = key(FORGE, (t / 1.25) % 1, out);
    a.stand(O.set(0, -0.035, 0.02), [0.05, 0.13, 0.1], [-0.06, -0.12, -0.3]);
    a.turn('Bip01_Spine', k[6] * 0.4, k[7] * 0.4); a.turn('Bip01_Spine1', k[6] * 0.35, k[7] * 0.35); a.turn('Bip01_Spine2', k[6] * 0.25, k[7] * 0.3); a.turn('Bip01_Neck', 0.16, 0); a.turn('Bip01_Head', 0.12, -k[7] * 0.7);
    A.set(k[0], k[1], k[2]); D.set(k[3], k[4], k[5]).normalize(); C.set(0.25, -0.2, 1).lerp(DOWN, clamp(1 - Math.abs(k[4]) * 1.1)); 
    a.grip(a.R, A, D, POLE_R); a.tool('hammer', A, D, C);
    // the left hand turns the hot iron a little between blows
    const roll = Math.sin(n * 2.4 + smooth((t / 1.25) % 1 * 2) * 2.4) * 0.35;
    A.set(0.3, 0.99, 0.29); D.set(0.02, 0.915, 0.56).sub(A).normalize(); a.grip(a.L, A, D, POLE_L); C.set(roll, -1, 0); a.tool('tongs', A, D, C);
  },
  saw(a, t) {
    const s = Math.cos(t / ACTIONS.saw.period * TAU), z = s * 0.135; // forward and back
    a.stand(O.set(0, -0.06, s * 0.035), [0.06, 0.2, 0.15], [-0.08, -0.15, -0.4]);
    a.turn('Bip01_Spine', 0.17 + s * 0.05, s * 0.08); a.turn('Bip01_Spine1', 0.14 + s * 0.04, s * 0.09); a.turn('Bip01_Spine2', 0.08, s * 0.08); a.turn('Bip01_Neck', 0.15); a.turn('Bip01_Head', 0.12, -s * 0.18);
    A.set(-0.14, 0.905, 0.265 + z); a.tool('saw', A, FWD, DOWN);
    // the hand holds the upright back end of the bow
    B.set(-0.14, 0.925, 0.27 + z); C.set(0, 1, 0.18); a.grip(a.R, B, C, v3(-0.35, 0.1, -1));
    // the left hand holds the log down
    A.set(0.2, 0.985, 0.42); B.set(-0.15, -0.25, 1); C.set(0, -1, -0.2); a.hand(a.L, A, B, C, POLE_L, 0.5);
  },
  type(a, t) {
    a.turn('Bip01_Spine1', 0.09); a.turn('Bip01_Spine2', 0.07); a.turn('Bip01_Neck', 0.1); a.turn('Bip01_Head', 0.06 + Math.sin(t * 0.7) * 0.05, Math.sin(t * 0.43) * 0.13);
    const on = smooth(Math.sin(t * 0.9 + a.seed) * 3 + 2.2); // short pauses to think
    for (const s of [a.L, a.R]) {
      const m = s === a.L ? 1 : -1, w = t * 7 + (m > 0 ? 0 : 1.7);
      A.set(m * (0.115 + 0.018 * Math.sin(w * 0.37)), 0.785 + 0.006 * Math.sin(w) * on, 0.31 + 0.012 * Math.sin(w * 0.23 + 1)); B.set(-m * 0.12, -0.1, 1); C.set(m * 0.12, -1, 0);
      a.hand(s, A, B, C, m > 0 ? LOW_L : LOW_R); a.curl(s, 0.42, i => on * 0.32 * Math.max(0, Math.sin(w * 1.9 + i * 2.1 + Math.sin(w * 0.6 + i))));
    }
  },
  sort(a) { a.turn('Bip01_Head', 0.08); a.held('sheet', a.R, [0.17, 0.035, 0.03], [0.8, 0.15, 0.35], [0.1, 0.3, 1]); a.held('page', a.L, [0.17, 0.035, -0.03], [0.8, 0.15, -0.35], [0.1, 0.3, -1]); },
  scout(a, t) {
    const c = (t % 11) / 11, think = smooth((c - 0.6) * 9) * smooth((0.97 - c) * 9), up = smooth((c - 0.63) * 8) * smooth((0.93 - c) * 8), sway = Math.sin(t * 0.8) * 0.01;
    a.turn('Bip01_Spine2', 0.05); a.turn('Bip01_Neck', 0.16 - up * 0.2); a.turn('Bip01_Head', 0.2 - up * 0.32, (1 - up) * Math.sin(t * 0.9) * 0.14 + up * 0.35);
    A.set(0.02 + think * 0.07, 1.13 + sway - think * 0.04, 0.36); D.set(0, 0.62, 0.78); C.set(0, -0.78, 0.62); a.tool('map', A, D, C);
    // each hand pinches a side edge of the map, thumb on top
    for (const s of [a.L, a.R]) {
      const m = s === a.L ? 1 : -1; B.copy(A).add(T1.set(m * 0.2, -0.035, -0.02)).addScaledVector(D, -0.03);
      B.addScaledVector(D, -0.05).add(T1.set(m * 0.05, -0.045, -0.03));
      HZ.set(-m * 0.55, 0.45, 0.7);
      if (m < 0 && think > 0) { this_space(a, a.headBone); T2.set(-0.055, 0.115, -0.03).applyMatrix4(_m); T2.y -= 0.035; T2.z += 0.02; B.lerp(T2, think); HZ.lerp(T1.set(0.45, 0.85, -0.05), think); C.set(0.1, 0.25, -1); }
      else C.set(0, 0.8, -0.5);
      E2.copy(HZ); C.lerp(T1.set(-m * 0.5, 0.75, -0.35), m < 0 ? 1 - think : 1); a.hand(s, B, E2, C, m > 0 ? LOW_L : LOW_R, m < 0 ? mix(0.55, 0.9, think) : 0.55);
    }
  },
  cold(a, t) {
    // hunched, rubbing the hands and blowing into them
    const c = (t % 7) / 7, blow = smooth((c - 0.55) * 8) * smooth((0.97 - c) * 9), rub = Math.sin(t * 13) * 0.028 * (1 - blow);
    a.stand(O.set(Math.sin(t * 1.9) * 0.022, -0.02 + Math.abs(Math.sin(t * 1.9)) * 0.01, 0)); hunch(a, 0.13); a.turn('Bip01_Neck', 0.12 + blow * 0.1); a.turn('Bip01_Head', 0.06 + blow * 0.14);
    A.set(0.0, mix(1.17, 1.4, blow) * a.size, mix(0.27, 0.235, blow));
    for (const s of [a.L, a.R]) { const m = s === a.L ? 1 : -1; B.copy(A).add(T1.set(m * 0.045, m * rub - 0.06, m * rub * 0.6 - 0.045)); E2.set(-m * 0.22, 0.75, 0.55); C.set(-m, -0.1, 0.05); a.hand(s, B, E2, C, m > 0 ? POLE_L : POLE_R, 0.28 + blow * 0.35); }
  },
  frozen(a, t) {
    const sh = Math.sin(t * 47) * 0.006 * (0.6 + 0.4 * Math.sin(t * 2.3)), s2 = Math.sin(t * 41 + 1) * 0.02;
    a.stand(O.set(sh, -0.045, 0), [-0.035, 0, 0.12], [0.035, 0, -0.12]); hunch(a, 0.2); a.turn('Bip01_Spine1', s2 * 0.5, s2); a.turn('Bip01_Neck', 0.2); a.turn('Bip01_Head', 0.14, s2 * 1.6);
    // arms crossed tight, each hand wrapped round the other upper arm
    a.space(a.b.Bip01_Spine2, _m); _hold.copy(_m);
    for (let n = 0; n < 3; n++) { const s = n % 2 ? a.R : a.L, o = n % 2 ? a.L : a.R, m = n % 2 ? -1 : 1;
      if (n) { a.space(o.up, _m); A.set(n % 2 ? 0.185 : 0.2, 0, 0).applyMatrix4(_m); } else A.set(-0.23, 1.2 * a.size, 0.1);
      T1.set(m * 0.055, -0.01, n % 2 ? 0.1 : 0.07); A.add(T1); E2.set(-m, 0.12, -0.28); C.set(-m * 0.25, 0, -1); a.hand(s, A, E2, C, m > 0 ? DN_L : DN_R, 0.42); }
  },
  sleep(a, t) {
    // dozing on the feet: the head sinks, now and then it jerks back up
    const c = (t % 8.5) / 8.5, nod = smooth(c * 1.5) * (1 - smooth((c - 0.9) * 22)), sw = Math.sin(t * 0.9);
    a.stand(O.set(sw * 0.018, -0.03 - nod * 0.03, nod * 0.012)); a.turn('Bip01_Spine', 0.05 + nod * 0.07, 0, sw * 0.03); a.turn('Bip01_Spine1', 0.05 + nod * 0.09); a.turn('Bip01_Spine2', 0.05 + nod * 0.09); a.turn('Bip01_Neck', 0.12 + nod * 0.34, 0, 0.05); a.turn('Bip01_Head', 0.08 + nod * 0.34, 0.06, 0.08 + sw * 0.04); hang(a, nod * 0.05);
  },
  doze(a, t) { const n = 0.5 + 0.5 * Math.sin(t * 0.8); a.turn('Bip01_Spine1', 0.14); a.turn('Bip01_Spine2', 0.14); a.turn('Bip01_Neck', 0.3 + n * 0.1); a.turn('Bip01_Head', 0.3 + n * 0.1, 0.05, 0.1); },
  inspect(a, t) {
    a.turn('Bip01_Neck', 0.12); a.turn('Bip01_Head', 0.1);
    const c = (t % 9) / 9, w = smooth(c * 12) * smooth((0.62 - c) * 12); // writes, then looks up
    a.turn('Bip01_Head', -(1 - w) * 0.24, (1 - w) * 0.25);
    A.set(0.09, 1.1 * a.size, 0.33); D.set(-0.2, 0.42, 0.88).normalize(); C.set(0, -1, 0.45); a.tool('clipboard', A, D, C);
    B.set(0.205, 1.03 * a.size, 0.25); E2.set(-0.55, 0.1, 0.8); C.set(-0.1, 1, -0.35); a.hand(a.L, B, E2, C, LOW_L, 0.45);
    // the pencil tip runs along the lines of the page; between notes the hand waits beside the board
    A.addScaledVector(D, 0.05 - ((t * 0.5) % 1) * 0.05).add(T1.set(mix(-0.24, -0.16 + Math.sin(t * 9) * 0.02 + ((t * 1.1) % 1) * 0.05, w), mix(0.03, 0.112, w), mix(-0.14, -0.131, w))); E2.set(0.5, -0.12, 0.8); C.set(0.45, -0.75, 0.2); a.hand(a.R, A, E2, C, LOW_R, 0.75);
    a.held('pencil', a.R, [0.1, 0.055, 0.03], [0.45, 0.8, -0.3], [0, 0, 1]);
  },
  eat(a, t) {
    const c = (t % 3.6) / 3.6, lift = smooth((c - 0.22) * 5) * smooth((0.78 - c) * 5), scoop = c < 0.2 ? Math.sin(c * 5 * Math.PI) : 0;
    a.turn('Bip01_Spine1', 0.12); a.turn('Bip01_Spine2', 0.1); a.turn('Bip01_Neck', 0.16 - lift * 0.04); a.turn('Bip01_Head', 0.12 - lift * 0.08);
    A.set(0.07, 0.93, 0.3); C.copy(DOWN); a.tool('bowl', A, FWD, C);
    B.set(0.17, 0.885, 0.24); E2.set(-0.62, 0.16, 0.6); C.set(-0.1, 1, 0.1); a.hand(a.L, B, E2, C, LOW_L, 0.5);
    // the spoon tip travels from the soup to the mouth
    this_space(a, a.headBone); T2.set(0.04, 0.125, 0).applyMatrix4(_m); W2.set(0.06, 0.965 - scoop * 0.012, 0.31 + scoop * 0.02).lerp(T2, lift); W2.y += Math.sin(lift * Math.PI) * 0.03;
    D.set(0.72, mix(-0.55, 0.02, lift), mix(0.25, -0.5, lift)).normalize(); A.copy(W2).addScaledVector(D, -0.115); a.grip(a.R, A, D, LOW_R, 1.15); a.tool('spoon', A, D, DOWN);
  },
  cheer(a, t) {
    const p = t * 1.5 % 1, hop = Math.max(0, Math.sin(p * TAU)), f = a.size; // both fists pumping
    a.stand(O.set(0, -0.055 + hop * 0.05, 0), [0.05, 0, 0.1], [-0.05, 0, -0.1]); a.turn('Bip01_Spine1', -0.05 - hop * 0.05); a.turn('Bip01_Head', -0.14 - hop * 0.06);
    for (const s of [a.L, a.R]) { const m = s === a.L ? 1 : -1, h = m > 0 ? hop : Math.max(0, Math.sin(p * TAU - 0.7)); s.cl.quaternion.multiply(_q.setFromAxisAngle(YAX, m * 0 )); A.set(m * (0.33 - h * 0.03), (1.62 + h * 0.2) * f, 0.13); D.set(-m, 0.1, 0.1); a.grip(s, A, m > 0 ? D.set(-1, 0.1, -0.1) : D.set(1, 0.1, -0.1), m > 0 ? OUT_L : OUT_R, 1.4, E2.set(-m * 0.12, 1, 0)); }
  },
  look(a, t) { if (a.carry === 'torch') MOVES.patrol(a, t); },
  carry(a, t) {
    if (a.carry === 'torch') MOVES.patrol(a, t);
    else if (a.carry === 'whip') { A.set(-0.31, 0.9 * a.size, 0.05); D.set(-0.05, -0.5, -0.75).normalize(); a.grip(a.R, A, D, LOW_R, 1.25); a.tool('whip', A, D, LEFT); }
    else if (a.carry === 'rifle') MOVES.port(a, t);
    else if (a.carry === 'poles') MOVES.poles(a);
    else if (a.carry === 'bound') MOVES.tied(a);
  },
  lash(a, t) {
    const k = key(LASHES, Math.min(t, 90), out), f = a.size;
    a.stand(O.set(0, -0.05 - Math.max(0, k[8]) * 0.35, k[8]), [0.09, 0.26, 0.15], [-0.09, -0.2, -0.55]);
    a.turn('Bip01_Spine', k[6] * 0.4, k[7] * 0.4); a.turn('Bip01_Spine1', k[6] * 0.35, k[7] * 0.35); a.turn('Bip01_Spine2', k[6] * 0.25, k[7] * 0.3); a.turn('Bip01_Head', 0.03 - k[6] * 0.3, -k[7] * 0.75);
    A.set(k[0], k[1] * f, k[2]); D.set(k[3], k[4], k[5]).normalize(); a.grip(a.R, A, D, OUT_R, 1.3); a.tool('whip', A, D, LEFT);
    A.set(0.4 + k[7] * 0.08, (1.02 - k[7] * 0.12) * f, 0.12 - k[7] * 0.28); E2.set(0.15, -0.7, 0.6); C.set(-0.6, -0.2, -1); a.hand(a.L, A, E2, C, OUT_L, 0.7); // the other arm keeps the balance
  },
  ouch(a, t) {
    // bent over, hands on the knees; every blow sends him up on his toes
    const h = a.hitT ?? 9, k = Math.exp(-h * 5) * Math.min(1, h * 30), w = Math.sin(h * 26) * k;
    a.stand(O.set(w * 0.03, -0.1 + k * 0.1, -0.12 + k * 0.17), [0.05, 0, 0.15], [-0.05, 0, -0.15]);
    a.turn('Bip01_Spine', 0.4 - k * 0.25); a.turn('Bip01_Spine1', 0.32 - k * 0.3); a.turn('Bip01_Spine2', 0.2 - k * 0.2); a.turn('Bip01_Neck', -0.12 - k * 0.3); a.turn('Bip01_Head', -0.2 - k * 0.35, w * 0.5);
    for (const s of [a.L, a.R]) { const m = s === a.L ? 1 : -1; A.set(m * (0.17 + k * 0.22), 0.62 * a.size + k * 0.5, 0.2 + k * 0.12); E2.set(-m * 0.15, -0.9 + k * 1.2, 0.35); C.set(0, -0.35, -1); a.hand(s, A, E2, C, m > 0 ? OUT_L : OUT_R, 0.3 + k * 0.2); }
  },
  stagger(a, t) {
    const s = Math.sin(t * 3.1), c = Math.cos(t * 2.3); a.stand(O.set(s * 0.1, -0.05 + Math.abs(c) * 0.02, c * 0.06), [0.04, 0.02 + c * 0.05, 0.2], [-0.04, -0.02 - c * 0.05, -0.2]);
    a.turn('Bip01_Spine', 0.06 + c * 0.08, 0, s * 0.14); a.turn('Bip01_Spine2', 0.05, s * 0.1, -s * 0.05); a.turn('Bip01_Neck', c * 0.1, 0, s * 0.18); a.turn('Bip01_Head', c * 0.16, s * 0.2, s * 0.2);
    for (const x of [a.L, a.R]) { const m = x === a.L ? 1 : -1; A.set(m * (0.36 + s * m * 0.09), (0.98 + c * 0.05 * m) * a.size, 0.14 + c * 0.1); E2.set(m * 0.45, -0.75, 0.35); C.set(0, -0.5, -1); a.hand(x, A, E2, C, m > 0 ? POLE_L : POLE_R, 0.3); }
  },
  salute(a, t) {
    a.stand(O.set(0, 0, 0), [-0.04, 0, 0.15], [0.04, 0, -0.15]); a.turn('Bip01_Spine1', -0.05); a.turn('Bip01_Spine2', -0.05); a.turn('Bip01_Head', -0.04);
    this_space(a, a.headBone); T2.set(0.145, 0.115, -0.1).applyMatrix4(_m); A.copy(T2).add(T1.set(-0.1, -0.05, 0.015 + Math.sin(t * 38) * 0.004)); E2.set(0.72, 0.62, 0.1); C.set(0.1, -0.25, 1).negate(); a.hand(a.R, A, E2, C, OUT_R, 0.06);
    A.set(0.24, 0.86 * a.size, 0.02); E2.set(0, -1, 0.08); C.set(-1, 0, 0); a.hand(a.L, A, E2, C, POLE_L, 0.2);
  },
  watch(a, t) { // standing still and seeing what happens; every blow is felt by all
    const h = a.hitT ?? 9, k = Math.exp(-h * 4.5) * Math.min(1, h * 25); a.stand(O.set(0, -k * 0.09, -k * 0.05)); hunch(a, 0.05 + k * 0.4); a.turn('Bip01_Head', k * 0.22 - 0.03, k * 0.35 * (a.seed > 50 ? 1 : -1));
    if (k > 0.02) for (const s of [a.L, a.R]) { const m = s === a.L ? 1 : -1; this_space(a, s.end); A.setFromMatrixPosition(_m); T1.set(m * 0.12, 1.32 * a.size, 0.27); A.lerp(T1, Math.min(1, k * 1.2)); E2.set(-m * 0.3, 0.9 * k - 0.6 * (1 - k), 0.3); C.set(-m * 0.3, 0, -1); a.hand(s, A, E2, C, m > 0 ? LOW_L : LOW_R, 0.9 * k + 0.2); }
  },
  gawk(a, t) { MOVES.watch(a, t); a.turn('Bip01_Neck', -0.14); a.turn('Bip01_Head', -0.2); }, // a quick look up, then back to work
  point(a, t) {
    const j = Math.max(0, Math.sin(t * 7)) * 0.05; a.stand(O.set(0, 0, 0.03), [0.07, 0.12, 0.2], [-0.05, -0.06, -0.2]); a.turn('Bip01_Spine2', 0.06, 0.12); a.turn('Bip01_Head', -0.04 - j, -0.08);
    if (a.aside) { A.set(-0.62 - j, 1.44 * a.size + j, 0.12); E2.set(-1, 0.05, 0.1); } else { A.set(-0.2, 1.47 * a.size + j, 0.56 + j); E2.set(0.05, 0.06, 1); } C.set(0.4, -1, 0); a.hand(a.R, A, E2, C, v3(-1, -0.6, 0), 1.35); for (let i = 0; i < 3; i++) a.R.fingers[i].quaternion.copy(a.R.fingers[i].userData.q);
    A.set(0.31, 1.0 * a.size, 0.0); E2.set(-0.9, -0.2, 0.3); C.set(-0.3, 0.2, -1); a.hand(a.L, A, E2, C, v3(1, 0, -0.7), 0.9);
  },
  port(a, t) { // rifle against the shoulder
    a.space(a.b.Bip01_Spine2, _m); T1.set(-0.08, 0.2, -0.24).applyMatrix4(_m); A.copy(T1); A.z += 0.06; D.set(0.03, 1, -0.16).normalize(); C.set(0, 0.15, 1); a.grip(a.R, A, D, POLE_R, 1.2); a.tool('rifle', A, D, C);
  },
  ready(a, t) {
    const k = a.hitT === undefined ? 0 : Math.exp(-a.hitT * 7); a.stand(O.set(0, -0.03, -k * 0.05), [0.08, 0.18, 0.2], [-0.08, -0.14, -0.55]); a.turn('Bip01_Spine1', 0.02 - k * 0.1, -0.22); a.turn('Bip01_Spine2', 0.02, -0.2); a.turn('Bip01_Neck', 0.05, 0.2); a.turn('Bip01_Head', 0.08, 0.2, 0.16);
    A.set(-0.12, 1.4 * a.size + k * 0.03, 0.2 - k * 0.07); D.set(0.02, k * 0.12, 1).normalize(); C.set(0, -1, 0); a.tool('rifle', A, D, C); B.copy(A).addScaledVector(D, 0.36); B.y -= 0.03; E2.set(-0.12, 0.35, 0.9); a.grip(a.R, T2.copy(A).add(T1.set(0, -0.05, 0)), v3(0, 0.9, 0.35).clone(), OUT_R, 1.2); C.set(0, 1, 0.1); B.y -= 0.03; B.z -= 0.08; a.hand(a.L, B, E2, C, LOW_L, 0.7);
  },
  bound(a, t) {
    a.stand(O.set(0, -0.02, 0), [0.02, 0, 0.12], [-0.02, 0, -0.12]); a.turn('Bip01_Spine1', 0.06); a.turn('Bip01_Spine2', 0.08 + Math.sin(t * 1.6) * 0.012); a.turn('Bip01_Neck', 0.1); a.turn('Bip01_Head', 0.14); MOVES.tied(a);
  },
  tied(a) { // both wrists crossed in the small of the back
    a.space(a.b.Bip01_Spine, _m); T2.setFromMatrixPosition(_m); const y = T2.y - 0.02, z = T2.z - 0.27;
    for (const s of [a.L, a.R]) { const m = s === a.L ? 1 : -1; A.set(T2.x + m * 0.045, y + 0.03, z); E2.set(-m * 0.55, -0.8, -0.05); C.set(0, 0.1, -1); a.hand(s, A, E2, C, m > 0 ? v3(1, -0.1, -0.8) : v3(-1, -0.1, -0.8), 0.6); }
    a.tool('rope', T1.set(T2.x, y + 0.02, z), v3(0, 0, 1).clone(), DOWN);
  },
  dead(a, t) { // everything gives way at once: knees, hips, neck. Then nothing moves any more
    const k = smooth(t / 0.38), f = smooth(t / 0.75); a.stand(O.set(0, -0.2 * k, -0.03 * k), [0.03, 0.10 * f, 0.1], [-0.05, -0.12 * f, -0.12]); a.turn('Bip01_Spine', 0.22 * k); a.turn('Bip01_Spine1', 0.2 * k, 0, 0.05 * k); a.turn('Bip01_Spine2', 0.16 * k); a.turn('Bip01_Neck', 0.3 * k, 0, 0.12 * f); a.turn('Bip01_Head', 0.38 * k, 0.1 * f, 0.18 * f); MOVES.tied(a);
  },
  poles(a) { // carrying a stretcher, one end each
    for (const s of [a.L, a.R]) { const m = s === a.L ? 1 : -1; A.set(m * 0.3, 0.8 * a.size, 0.04); D.set(0, 0.02, 1); a.grip(s, A, D, m > 0 ? LOW_L : LOW_R, 1.3); }
  },
  drum(a, t) {
    a.turn('Bip01_Head', 0.12); A.set(0.02, 0.98 * a.size, 0.36); a.tool('drum', A, FWD, DOWN);
    for (const s of [a.L, a.R]) { const m = s === a.L ? 1 : -1, h = Math.abs(Math.sin(t * 24 + (m > 0 ? 1.57 : 0))) * 0.05; B.set(m * 0.17, 1.13 * a.size + h, 0.16); D.set(-m * 0.42, -0.1 + h * 3, 0.8).normalize(); a.grip(s, B, D, m > 0 ? POLE_L : POLE_R, 1.2); a.tool(m > 0 ? 'stickL' : 'stickR', B, D, DOWN); }
  },
  patrol(a, t) {
    // torch in the right hand, beam sweeping the ground ahead
    const y = Math.sin(t * 0.8) * 0.28; a.space(a.b.Bip01_Spine2, _m); T1.set(-0.03, 0.29, -0.2).applyMatrix4(_m); A.copy(T1); D.set(y, -0.2, 1).normalize();
    a.grip(a.R, A, D, LOW_R, 1.2); a.torch = a.tool('torch', A, D, DOWN);
  },
  aim(a, t) {
    const y = Math.sin(t * 0.35) * 0.05; a.stand(O.set(0, -0.03, 0.03), [0.05, 0.14, 0.1], [-0.05, -0.12, -0.3]); a.turn('Bip01_Spine1', 0.08); a.turn('Bip01_Spine2', 0.06); a.turn('Bip01_Head', 0.02, y * 2);
    const H = ACTIONS.aim.hands; for (const s of [a.L, a.R]) { const m = s === a.L ? 1 : -1; A.set(...H[m > 0 ? 0 : 1]); D.set(0, 1, 0.1); a.grip(s, A, D, m > 0 ? POLE_L : POLE_R, 1.2); }
  },
  lie(a, t) {
    // on the back, head towards -Z, the mattress is y=0 of the actor; one knee up, a hand on the belly
    const br = Math.sin(t * 1.5);
    a.turn('Bip01_Spine2', br * 0.012); a.turn('Bip01_Neck', 0.12, 0.12); a.turn('Bip01_Head', 0.08, 0.22);
    a.space(a.R.ft, _m); A.setFromMatrixPosition(_m); _hq.setFromRotationMatrix(_m); A.y += 0.2; A.z += 0.005; A.x -= 0.02; a.limb(a.R.th, a.R.ca, a.R.ft, A, null, KNEE, 0); a.R.ft.quaternion.multiply(_q.setFromAxisAngle(ZAX, -0.55));
    A.set(0.1, 1.09 * a.size, 0.155 + br * 0.004); E2.set(-1, -0.15, 0.02); C.set(-0.05, 0, -1); a.hand(a.L, A, E2, C, v3(1, -0.4, -0.3), 0.3);
    A.set(-0.33, 0.93 * a.size, -0.02); E2.set(-0.1, -1, 0); C.set(0.2, 0, -1); a.hand(a.R, A, E2, C, v3(-1, 0, 0.1), 0.35);
    const h = a.hip.position.y; a.scene.rotation.x = -Math.PI / 2; a.scene.position.set(0, 0.145, h);
  },
  wave: null, idle: null,
};
const E2 = v(), W2 = v(), _hold = new M4(), YAX = v(0, 1, 0), DN_L = v(0.5, -1, 0.1), DN_R = v(-0.5, -1, 0.1), _v3 = v();
const v3 = (x, y, z) => _v3.set(x, y, z);
const this_space = (a, b) => a.space(b, _m);
function hang(a, z) { for (const s of [a.L, a.R]) { const m = s === a.L ? 1 : -1; A.set(m * 0.265, 0.86 * a.size, 0.06 + z); E2.set(-m * 0.08, -1, 0.12); C.set(-m, 0, -0.25); a.hand(s, A, E2, C, v3(m * 0.5, 0, -1), 0.35); } }
function hunch(a, k) { a.turn('Bip01_Spine', k * 0.35); a.turn('Bip01_Spine1', k * 0.6); a.turn('Bip01_Spine2', k * 0.8); }

// ---------------------------------------------------------------- the dog
class Dog extends Rig {
  constructor(crew, src) {
    const root = new THREE.Group(), scene = SkeletonUtils.clone(src.scene); root.add(scene); super(root, scene, 'Bip01');
    root.name = 'actor_dog'; this.crew = crew; this.look = 'dog'; this.cold = false; this.walking = false;
    scene.traverse(o => { if (o.isSkinnedMesh) { o.frustumCulled = false; o.castShadow = o.receiveShadow = true; this.skel = o.skeleton; } });
    const B = this.b, leg = (s, f) => f ? { up: B[`dog_${s}_UpperArm`], lo: B[`dog_${s}_Forearm`], end: B[`dog_${s}_Hand`], front: true } : { up: B[`dog_${s}_Thigh`], lo: B[`dog_${s}_Calf`], end: B[`dog_${s}_Foot`] };
    this.legs = [leg('L', 1), leg('R', 0), leg('R', 1), leg('L', 0)]; // diagonal pairs: 0 with 1, 2 with 3
    for (const l of this.legs) { this.space(l.end, _m); l.p = new V3().setFromMatrixPosition(_m); l.q = new Quat().setFromRotationMatrix(_m); }
    this.t = rnd() * 30; this.ph = 0; this.go = 0; this.down = 0; this.action = 'idle'; this.headBone = B.dog_Head; this.seed = rnd() * 9; this.yaw = 0; this.yawTo = 0; this.next = 1; this.puffT = 1; this.k = 1;
  }
  play(action) { if (action !== 'walk') { this.path = null; this.walking = false; } this.action = action; return this; }
  walk(points, { speed = 1.25, then } = {}) {
    this.path = points.map(q => q.clone()); while (this.path.length && this.path[0].distanceTo(this.root.position) < 0.06) this.path.shift();
    this.speed = speed; this.then = then; this.walking = true; this.action = 'walk';
    if (!this.path.length) { this.play('idle'); if (then) then(); } return this;
  }
  head(target) { this.headBone.updateWorldMatrix(true, false); return target.setFromMatrixPosition(this.headBone.matrixWorld).add(T1.set(0, 0.13, 0)); }
  update(dt) {
    dt = Math.min(dt, 0.1); this.t += dt; const t = this.t;
    this.pace = 0; if (this.path) { this.k = this.go; Person.prototype.step.call(this, dt); }
    const run = this.walking ? 1 : 0; this.go += (run - this.go) * Math.min(1, dt * 6);
    const sit = !this.walking && /^(sit|sleep|lie|frozen|eat|type|doze)$/.test(this.action) ? 1 : 0; this.down += (sit - this.down) * Math.min(1, dt * 3);
    const g = this.go, dn = smooth(this.down), stride = 0.2 + 0.09 * (this.speed || 1); this.ph += (this.pace || 0) / (stride * 2) * dt; // each foot is on the ground for half the cycle
    for (const o of this.list) { setQ(o.quaternion, o.userData.q); }
    const bob = Math.abs(Math.sin(this.ph * TAU)) * 0.022 * g, br = Math.sin(t * (g > 0.5 ? 9 : 4.2));
    this.hip.position.copy(this.hip.userData.p); this.hip.position.y += bob - 0.04 * g - dn * 0.27; this.hip.position.z += dn * 0.09;
    if (dn > 0.001) this.turn('dog_Pelvis', 0); // body tilts through the root bone
    this.hip.quaternion.premultiply(_q.setFromAxisAngle(LEFT, -dn * 0.52));
    this.turn('dog_Spine1', br * 0.006); this.turn('dog_Spine2', 0, Math.sin(this.ph * TAU) * 0.03 * g);
    // look about, ears, tail
    this.next -= dt; if (this.next < 0) { this.next = 1.4 + rnd() * 3.5; this.yawTo = (rnd() - 0.5) * 1.3; this.pitchTo = (rnd() - 0.6) * 0.35; this.flick = 1; this.ear = rnd() < 0.5 ? 'L' : 'R'; }
    this.yaw += (this.yawTo * (1 - g * 0.8) - this.yaw) * Math.min(1, dt * 4); this.pit = (this.pit || 0) + ((this.pitchTo || 0) - (this.pit || 0)) * Math.min(1, dt * 3); this.flick = Math.max(0, (this.flick || 0) - dt * 3);
    const y = this.yaw / 3, p = this.pit / 3 + dn * 0.2 + Math.sin(this.ph * TAU * 2) * 0.02 * g;
    this.turn('dog_Neck1', p, y); this.turn('dog_Neck2', p, y); this.turn('dog_Head', p + br * 0.008, y);
    const e = Math.sin(this.flick * 14) * this.flick * 0.35; if (this.ear) this.b['dog_Ear_' + this.ear].quaternion.multiply(_q.setFromAxisAngle(ZAX, e));
    const wag = Math.sin(t * (g > 0.5 ? 6 : 5)) * (0.12 + 0.14 * (0.5 + 0.5 * Math.sin(t * 0.4 + this.seed)));
    for (const n of ['dog_Tail', 'dog_Tail1', 'dog_Tail2', 'dog_Tail3']) this.b[n].quaternion.multiply(_q.setFromAxisAngle(YAX, wag));
    this.legs.forEach((l, i) => {
      const f = (this.ph + (i > 1 ? 0.5 : 0)) % 1; let z, h = 0, r = 0;
      if (f < 0.5) z = stride * (0.5 - f * 2); else { const s = (f - 0.5) * 2; z = stride * (smooth(s) - 0.5); h = Math.sin(s * Math.PI) * 0.085; r = Math.sin(s * Math.PI) * (l.front ? 1.0 : 0.7); }
      A.copy(l.p); A.z += z * g + (l.front ? 0 : dn * 0.3); A.y += h * g - (l.front ? 0 : dn * 0.075); _hold2.copy(l.q);
      if (r * g > 0.001) _hold2.premultiply(_q.setFromAxisAngle(LEFT, r * g));
      if (!l.front && dn > 0.001) _hold2.premultiply(_q.setFromAxisAngle(LEFT, -dn * 0.75)), A.x *= 1 + dn * 0.5;
      this.limb(l.up, l.lo, l.end, A, _hold2, l.front ? BACK : KNEE, 0);
    });
    if (this.cold || this.puffs) this.breathe(dt);
  }
  breathe(dt) {
    this.puffT -= dt; const was = this.headBone; Person.prototype.breathe.call(this, dt); this.headBone = was;
  }
  dispose() { this.root.removeFromParent(); this.skel.dispose(); if (this.puffs) this.puffs.forEach(s => s.material.dispose()); this.crew.actors.delete(this); }
}
const BACK = v(0, 0, -1), _hold2 = new Quat();

// ---------------------------------------------------------------- loading
function dress(mat, look) {
  mat.envMapIntensity = 0.6;
  if (mat.map) mat.map.anisotropy = 4;
  if (/^g/.test(look) && /body/.test(mat.name)) { // what shows under the greatcoat: dark breeches
    mat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      float orange = smoothstep(.12, .3, 1. - diffuseColor.b / max(diffuseColor.r, .001)) * smoothstep(.02, .06, diffuseColor.r);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.032, .029, .027) + vec3(dot(diffuseColor.rgb, vec3(.33))) * .05, orange);`); };
    mat.customProgramCacheKey = () => 'camp-breeches';
  }
  if (/^p/.test(look) && /body/.test(mat.name)) {
    // only the printed cloth turns grey; hands, shirt and boots keep their colour
    mat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      float orange = smoothstep(.55, .85, 1. - diffuseColor.b / max(diffuseColor.r, .001)) * step(diffuseColor.g, diffuseColor.r);
      vec3 dusty = vec3(dot(diffuseColor.rgb, vec3(.3, .59, .11))) * vec3(.42, .39, .34); // hidden under the padding, seen only at a cuff
      diffuseColor.rgb = mix(diffuseColor.rgb, dusty, orange);`); };
    mat.customProgramCacheKey = () => 'camp-drab';
  }
}
export async function loadPeople(base = '3d/', onProgress = () => {}) {
  const total = LOOKS.length + 1; let done = 0; const tick = r => { onProgress(++done, total); return r; }, gltf = new GLTFLoader();
  const [moves, ...files] = await Promise.all([
    Promise.all(['moves.json', 'moves-add.json'].map(n => fetch(base + n).then(r => { if (!r.ok) throw new Error(n + ' ' + r.status); return r.json(); }))).then(l => l.flat()).then(tick),
    ...LOOKS.map(l => gltf.loadAsync(`${base}${l}.glb`).then(tick)),
  ]);
  const crew = { clips: {}, src: {}, actors: new Set(), moving: new Set(['Bip01']) };
  const cloth = new THREE.TextureLoader(), quilt = cloth.load(base + 'quilt.webp'), quiltN = cloth.load(base + 'quilt_n.webp'); quilt.colorSpace = THREE.SRGBColorSpace; for (const q of [quilt, quiltN]) { q.wrapS = q.wrapT = THREE.RepeatWrapping; q.anisotropy = 4; }
  const kitMat = new THREE.MeshStandardMaterial({ map: quilt, normalMap: quiltN, normalScale: new THREE.Vector2(.9, .9), color: 0xffffff, vertexColors: true, roughness: 1, side: THREE.DoubleSide, envMapIntensity: 0.6 });
  for (const c of moves) { const p = crew.clips[c.n] = prepClip(c); for (const n in p.T) if (!n.includes(':')) crew.moving.add(n); }
  LOOKS.forEach((look, i) => {
    const scene = files[i].scene, s = crew.src[look] = { scene };
    scene.updateMatrixWorld(true);
    scene.traverse(o => { if (o.isMesh) dress(o.material, look); });
    if (look === 'dog') return;
    const bone = scene.getObjectByName('Bip01_Head'), pts = headPoints(scene, bone);
    s.headTop = Math.max(...pts.map(p => p.y)) + 0.03;
    if (look[0] === 'p') { s.hat = makeHat(pts, [1, 0.75, 1.35, 1.15, 0.6][i]); s.patch = numberPatch(scene, [1.16, 1.17, 1.16, 1.125, 1.13][i]); s.kit = padded(scene, KIT[look]); s.kitMat = kitMat; }
  });
  for (const [look, o] of Object.entries(GUARDS)) {
    const from = crew.src[o.from], scene = SkeletonUtils.clone(from.scene), pts = headPoints(scene, scene.getObjectByName('Bip01_Head')), m = c => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide, ...c });
    scene.updateMatrixWorld(true); scene.traverse(q => { if (q.isMesh && /body/.test(q.material.name)) { q.material = q.material.clone(); dress(q.material, look); } });
    crew.src[look] = { scene, headTop: from.headTop, hat: from.hat, coat: greatcoat(from.scene, o.coat), lip: moustache(pts, o.hair), coatMat: { wool: m({ envMapIntensity: 0.6 }), trim: m({ roughness: 0.6 }), hair: m({}) } };
  }
  crew.eyes = a => { // sits in the head's own space: x left, y up, z forward
    const pts = headPoints(crew.src[GUARDS[a.look]?.from || a.look].scene, crew.src[GUARDS[a.look]?.from || a.look].scene.getObjectByName('Bip01_Head')), mid = pts.filter(p => Math.abs(p.x) < 0.012 && p.y > 0.02 && p.y < 0.13); let tip = mid[0]; for (const p of mid) if (p.z > tip.z) tip = p;
    const y = tip.y + 0.034, g = new THREE.Group(), white = new THREE.MeshBasicMaterial({ color: 0xffffff }), ink = new THREE.MeshBasicMaterial({ color: 0x000000 }), out = [];
    for (const m of [-1, 1]) { let z = -1; for (const p of pts) if (Math.abs(p.x - m * 0.032) < 0.012 && Math.abs(p.y - y) < 0.01) z = Math.max(z, p.z); const e = new THREE.Group(), ball = new THREE.Mesh(new THREE.SphereGeometry(0.0145, 18, 12), white), iris = new THREE.Mesh(new THREE.SphereGeometry(0.0078, 14, 10), ink), lid = new THREE.Mesh(new THREE.TorusGeometry(0.0165, 0.0042, 6, 20, Math.PI), ink); ball.scale.set(1.25, 0.78, 0.6); iris.scale.z = 0.4; lid.scale.set(1.15, 0.75, 1); e.add(ball, iris, lid); e.position.set(m * 0.032, y, z + 0.001); e.userData = { ball, iris, lid }; g.add(e); out.push(e); }
    const hold = new THREE.Group(); hold.quaternion.setFromRotationMatrix(new M4().makeBasis(v(0, 0, 1), v(1, 0, 0), v(0, 1, 0))); hold.add(g); a.headBone.add(hold); a.aimEyes = (L, yaw, pitch, shut) => { for (const e of L) { e.userData.iris.position.set(Math.sin(yaw) * 0.0095, Math.sin(-pitch) * 0.005, 0.0082 * Math.cos(yaw)); e.userData.ball.visible = e.userData.iris.visible = !shut; } }; return out;
  };
  crew.fur = () => materials().fur;
  crew.spawn = (look, opt = {}) => { if (!crew.src[look]) throw new Error('unknown look ' + look); const a = look === 'dog' ? new Dog(crew, crew.src.dog) : new Person(crew, crew.src[look], look, opt); crew.actors.add(a); return a; };
  return crew;
}
