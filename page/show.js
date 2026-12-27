// The parade ground: ten lashes, the wall, and the burial row outside the wire.
// Seen like an old film: no wounds anywhere, the shot is watched from far off, and what stays is a dark stain in the snow and a long mound with a plank and a cap.
// Nobody gathers and nobody pays respects: the others keep working. Nothing here writes data; it plays what the guard has recorded.
// The same code runs twice: full screen (camp.js) and once more, small and silent, for the television on the workroom wall (tv.js, `tv: true`).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LASH } from './people.js';

const v = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = k => { k = clamp(k); return k * k * (3 - 2 * k); };
const DOWN = v(0, -1, 0);
const words = (x, n) => typeof x === 'string' || typeof x === 'number' ? String(x).trim().slice(0, n) : '';
// what a stranger needs to know, in three parts: what the job was, what went wrong, what happens now
export const charge = e => ({ job: words(e?.job, 120), fault: words(e?.fault, 200) || words(e?.reason, 200) || 'No reason was filed.', sentence: words(e?.sentence, 120) || (e?.kind === 'execution' ? 'Execution.' : 'Ten lashes.') });

export function makeShow({ scene, crew, world, camera, renderer, guard, patrol, dog, siren, sound, tv = false }) {
  const P = world.PARADE, group = new THREE.Group(); scene.add(group);
  const api = { still: { execution: 18.6, beating: 11.2 }, /* what is shown to those who asked for no movement */ on: false, spot: v(0, 0, 0), wide: .078, frozen: false, step, start, stop, corner, cam: null };

  // ---------- small things that fly about ----------
  const tex = (w, draw) => { const c = document.createElement('canvas'); c.width = c.height = w; draw(c.getContext('2d'), w); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  let pool = null; const flying = [];
  function sprites() {
    if (pool) return pool;
    const puff = tex(64, g => { const r = g.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, 'rgba(255,255,255,.75)'); r.addColorStop(.55, 'rgba(255,255,255,.3)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
    const make = (map, n) => Array.from({ length: n }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false })); s.visible = false; s.layers.set(1); group.add(s); return s; });
    return pool = { puff: make(puff, tv ? 16 : 34), n: 0 };
  }
  function puff(at, { size = .3, grow = 1, life = .9, vel = v(0, .4, 0), color = 0xd9dcec, opacity = .7 } = {}) { const p = sprites(), s = p.puff[p.n++ % p.puff.length]; const i = flying.findIndex(f => f.s === s); if (i >= 0) flying.splice(i, 1); s.position.copy(at); s.material.color.set(color); s.material.rotation = Math.random() * 6; s.visible = true; flying.push({ s, age: 0, life, size, grow, vel: vel.clone(), opacity }); }
  // crows: one little mesh, a dozen birds of four triangles each
  const NB = 12, birds = { t: -1, at: v(0, 0, 0), g: new THREE.BufferGeometry(), seed: Array.from({ length: NB }, (_, i) => ({ a: 1.9 + (i * 2.4) % 2.6, s: 2.2 + (i * .77) % 1.7, h: 1.6 + (i * .53) % 1.5, d: (i * .31) % .5, x: (i * 1.7) % 3 - 1.5, z: (i * .9) % 2 - 1 })) };
  birds.g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NB * 12 * 3), 3)); birds.m = new THREE.Mesh(birds.g, new THREE.MeshBasicMaterial({ color: 0x07070c, side: THREE.DoubleSide })); birds.m.frustumCulled = false; birds.m.visible = false; group.add(birds.m);
  function fly(dt) {
    if (birds.t < 0) return; birds.t += dt; birds.m.visible = birds.t < 5; if (!birds.m.visible) { birds.t = -1; return; }
    const a = birds.g.attributes.position; let n = 0; const p = v(0, 0, 0), f = v(0, 0, 0), s = v(0, 0, 0), put = (x, y, z) => a.setXYZ(n++, p.x + f.x * z + s.x * x, p.y + y, p.z + f.z * z + s.z * x);
    for (const b of birds.seed) { const t = Math.max(0, birds.t - b.d), w = Math.sin(t * 17 + b.a * 9) * .2 + .05; f.set(Math.sin(b.a + t * .1), 0, Math.cos(b.a + t * .1)); s.set(f.z, 0, -f.x); p.set(birds.at.x + b.x + f.x * t * b.s, birds.at.y + t * b.h, birds.at.z + b.z + f.z * t * b.s);
      put(0, 0, .28); put(-.07, 0, -.16); put(.07, 0, -.16); put(0, .02, -.12); put(-.09, 0, -.34); put(.09, 0, -.34); for (const m of [-1, 1]) { put(0, 0, .13); put(0, 0, -.13); put(m * .58, w * 1.4, -.08); } }
    a.needsUpdate = true;
  }

  // ---------- the burial row: outside the wire, one mound for every execution on record, oldest nearest the gate, and the next hole already begun ----------
  const ROW = world.ROW, PER = ROW.per, graves = { sig: '', list: [], dead: [], g: null }; api.repaint = () => { graves.sig = ''; corner(graves.list); }; let hide = null, bare = false;
  const plot = i => v(ROW.x + i % PER * ROW.step, .02, ROW.z + Math.floor(i / PER) * ROW.deep), ran = (i, k) => { const x = Math.sin(i * 91.7 + k * 37.3 + 5) * 43758.5; return x - Math.floor(x); }, turn = i => (ran(i, 1) - .5) * .13;
  const wob = (x, y) => Math.sin(x * 3.1 + y * 1.7) * .5 + Math.sin(x * 7.3 - y * 5.1 + 2) * .3 + Math.sin(x * 15 + y * 13) * .2, C = h => new THREE.Color(h);
  const tinted = (g, c) => { g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, a = new Float32Array(n * 3), k = C(c); for (let i = 0; i < a.length; i += 3) k.toArray(a, i); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  let kit = null;
  // one mound: long as a man, the head end by the plank, a rise at the chest, a dip, and the feet again. Clods of frozen earth down the sides, snow along the top
  function shapes() {
    if (kit) return kit; const R = 64, S = 34, pos = [], col = [], uv = [], idx = [], white = C(0xcfcdc9), grey = C(0x9c9a97), earth = C(0x7c6c60), dark = C(0x4a3f37), c = C(0);
    const ridge = u => .23 + .15 * Math.exp(-(((u + .66) / .15) ** 2)) + .19 * Math.exp(-(((u + .22) / .25) ** 2)) - .04 * Math.exp(-(((u - .3) / .16) ** 2)) + .05 * Math.exp(-(((u - .5) / .12) ** 2)) + .21 * Math.exp(-(((u - .84) / .085) ** 2));
    for (let i = 0; i <= R; i++) for (let j = 0; j <= S; j++) {
      const u = i / R * 2 - 1, w = j / S * 2 - 1, end = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 5)), .5), wide = (.38 + .1 * Math.exp(-(((u + .3) / .3) ** 2)) - .05 * u) * (.35 + .65 * end), x = w * wide * (1 + .07 * wob(u * 1.4, w * .7)), z = u * 1.1, body = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(w), 1.9)), .8), n = Math.sin(x * 5 + z * 3.1 + 1) * .5 + Math.sin(z * 5.3 - x * 3 + 2) * .5, n2 = Math.sin(x * 17 + z * 6) * .5 + Math.sin(z * 19 - x * 8) * .5;
      const y = ridge(u) * end * body * (1 + .1 * n) + .026 * n2 * body - .05 * (1 - body * end); pos.push(x, y, z); uv.push(x / 1.4, z / 1.4);
      const top = clamp((body * end - .36 + n * .2 + n2 * .1) * 4), rim = clamp((.17 - body * end + n * .05) * 8); c.copy(earth).lerp(dark, clamp(.5 - n2 * .7)).lerp(grey, rim * .85).lerp(white, top); col.push(c.r, c.g, c.b);
    }
    for (let i = 0; i < R; i++) for (let j = 0; j < S; j++) { const p = i * (S + 1) + j, q = p + S + 1; idx.push(p, q, p + 1, p + 1, q, q + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const clod = (k, x, y, z, r) => { const q = new THREE.DodecahedronGeometry(r); q.scale(1, .72, 1.15); q.rotateY(k); q.translate(x, y, z); return tinted(q, [0x4a3c32, 0x5e4e42, 0x3a2f28, 0x8d8f92][k % 4]); }, clods = Array.from({ length: 26 }, (_, k) => { const u = ran(k, 2) * 2 - 1, m = k % 2 ? 1 : -1; return clod(k, m * (.38 + ran(k, 3) * .2), .03 + ran(k, 5) * .05, u * 1.12, .035 + ran(k, 4) * .06); });
    // the plank: a split post and a board nailed across it
    const wood = [new THREE.BoxGeometry(.095, 1.25, .05).translate(0, .56, 0), new THREE.BoxGeometry(.84, .7, .035).translate(0, .82, .04)];
    // the hole that is waiting: earth thrown up round it, black inside
    const hp = [], hc = [], hi = [], HS = 44, rings = [[.0, .012, 0], [.74, .012, 0], [.86, .05, 1], [1.0, .27, 2], [1.22, .3, 2], [1.5, .1, 3], [1.72, -.05, 4]], cc = [C(0x0b0908), C(0x1a1410), C(0x5a4a3e), C(0x6e6058), C(0xc9ccd0)];
    rings.forEach(([k, y, t]) => { for (let j = 0; j <= HS; j++) { const a = j / HS * Math.PI * 2, sq = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))), f = Math.min(sq, 1.18), n = wob(Math.cos(a) * 2 + k, Math.sin(a) * 2), big = 1 - .5 * clamp(Math.sin(a) * 1.4); hp.push(Math.cos(a) * f * (k < 1 ? .31 * k : .31 + (k - 1) * .62) * (1 + (k > .9 ? n * .1 : 0)), t > 1 && t < 4 ? y * big * (1 + n * .35) : y, Math.sin(a) * f * (k < 1 ? .95 * k : .95 + (k - 1) * .5)); c.copy(cc[t]); if (t === 2 || t === 3) c.lerp(cc[4], clamp(n * 1.4 - .2)); hc.push(c.r, c.g, c.b); } });
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < HS; j++) { const p = i * (HS + 1) + j, q = p + HS + 1; hi.push(p, p + 1, q, p + 1, q + 1, q); }
    const hole = new THREE.BufferGeometry(); hole.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3)); hole.setAttribute('color', new THREE.Float32BufferAttribute(hc, 3)); hole.setIndex(hi); hole.computeVertexNormals();
    const bare = q => { q = q.index ? q.toNonIndexed() : q; const p = q.attributes.position, u = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { u[i * 2] = (p.getX(i) + p.getY(i) * .4) / 1.1; u[i * 2 + 1] = (p.getZ(i) + p.getY(i) * .3) / 1.1; } q.setAttribute('uv', new THREE.BufferAttribute(u, 2)); return q; }, rodg = (r, l, x, y, z, rx = 0, rz = 0) => new THREE.CylinderGeometry(r, r, l, 7).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz)).setPosition(x, y, z));
    // spade stuck in the heap, a pick lying by, and planks for the ones to come
    const spade = [tinted(rodg(.017, 1.05, .62, .78, -.35, .1, .16), 0x8a7a66), tinted(rodg(.02, .16, .54, 1.3, -.3, 0, Math.PI / 2 + .16), 0x8a7a66), tinted(new THREE.BoxGeometry(.2, .28, .018).rotateX(.1).rotateZ(.16).translate(.7, .2, -.4), 0x4a4440), tinted(rodg(.018, .9, -.72, .1, .3, Math.PI / 2 - .05, .25), 0x8a7a66), tinted(new THREE.BoxGeometry(.5, .035, .04).rotateY(.25).translate(-.62, .1, .74), 0x4a4440)];
    const spare = Array.from({ length: 5 }, (_, k) => tinted(new THREE.BoxGeometry(.11, .035, 1.3).rotateY((ran(k, 7) - .5) * .3).translate(1.02 + (k % 3) * .13, .03 + Math.floor(k / 3) * .04, .35), [0x9a8f80, 0x857a6c, 0xa89c8a][k % 3]));
    return kit = { mound: mergeGeometries([bare(g), ...clods.map(bare)]), wood: mergeGeometries(wood), hole: mergeGeometries([bare(hole), ...clods.slice(0, 18).map(q => bare(q.clone().scale(1.35, 1, .95))), ...spade.map(bare), ...spare.map(bare)]) };
  }
  // painted board: number, name, his job and why he lies here, with a brush that was nearly dry
  const BW = 384, BH = 320;
  function board(x, u, w, no, name, seed, e) {
    x.fillStyle = ['#a39a8a', '#978d7d', '#aba08e'][seed % 3]; x.fillRect(u, w, BW, BH); for (let k = 0; k < 90; k++) { x.fillStyle = ran(k, seed) > .5 ? 'rgba(48,38,28,.16)' : 'rgba(225,215,195,.14)'; x.fillRect(u + ran(k, seed + 1) * BW * .6, w + ran(k, seed + 2) * BH, 80 + ran(k, 9) * 150, 1.6); } x.fillStyle = 'rgba(25,18,12,.3)'; for (const q of [.34, .67]) x.fillRect(u, w + BH * q, BW, 2.5);
    x.fillStyle = '#17120e'; for (const a of [12, BW - 12]) for (const b of [BH * .34 - 14, BH * .67 + 14, BH - 12]) { x.beginPath(); x.arc(u + a, w + b, 4, 0, 7); x.fill(); } x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillStyle = '#1c1511';
    const F = z => `700 ${z}px Oswald, "Arial Narrow", sans-serif`, mid = u + BW / 2, c = charge(e); let s = 92; do x.font = F(s -= 4); while (s > 30 && x.measureText(name).width > BW - 24); x.fillText(name, mid, w + 88); x.font = F(24); x.fillText(no + '  EXECUTED', mid, w + 122);
    let dry = true; const wrap = (t, z, y, most) => { x.font = F(z); const rows = []; let l = ''; for (const q of t.toUpperCase().split(/\s+/)) { if (l && x.measureText(l + q).width > BW - 30) { rows.push(l.trim()); l = ''; } l += q + ' '; } rows.push(l.trim()); if (rows.length > most) { rows.length = most; rows[most - 1] = rows[most - 1].replace(/\s*\S*$/, '…'); } if (!dry) rows.forEach((r, i) => x.fillText(r, mid, y + i * z * 1.16)); return y + rows.length * z * 1.16; };
    let y = w + 158, z = 27; while (z > 15 && wrap(c.fault, z, c.job ? wrap('Job: ' + c.job, z, y, 9) + 6 : y, 9) - z * 1.16 > w + BH - 16) z--; dry = false; if (c.job) y = wrap('Job: ' + c.job, z, y, 3) + 6; x.fillStyle = '#6e1a12'; wrap(c.fault, z, y, 6);
  }
  function corner(list) {
    graves.list = list; const dead = graves.dead = list.filter(x => x.kind === 'execution'), show = dead.map((x, i) => [x, i]).filter(([x]) => x.id !== hide), sig = JSON.stringify(show.map(([x, i]) => [x.id, x.who, i, x.job, x.fault, x.reason])) + dead.length; if (sig === graves.sig) return; graves.sig = sig;
    if (graves.g) { graves.g.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.userData.own) { o.geometry.dispose(); o.material.map?.dispose(); o.material.dispose(); } }); graves.g.removeFromParent(); }
    const K = shapes(), g = graves.g = new THREE.Group(), n = show.length, o = new THREE.Object3D(); g.visible = !bare; graves.mats ||= { earth: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .96, normalMap: world.M.earth.normalMap, normalScale: new THREE.Vector2(.55, .55) }), wood: new THREE.MeshStandardMaterial({ color: 0x8f8475, roughness: .95 }), stain: new THREE.MeshStandardMaterial({ map: stain(), transparent: true, depthWrite: false, roughness: .9, polygonOffset: true, polygonOffsetFactor: -3 }) };
    const lay = (m, cast = true) => { m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false; g.add(m); return m; };
    if (n) {
      const A = lay(new THREE.InstancedMesh(K.mound, graves.mats.earth, n)), B = lay(new THREE.InstancedMesh(K.wood, graves.mats.wood, n)), H = lay(new THREE.InstancedMesh(crew.src.p1.hat, crew.fur(), n)), rows = Math.ceil(n / 4), c = document.createElement('canvas'); c.width = 4 * BW; c.height = rows * BH; const x = c.getContext('2d'), pos = [], uv = [], nor = [], q = v(0, 0, 0);
      show.forEach(([d, i], k) => {
        const p = plot(i), a = turn(i), tilt = (ran(i, 11) - .5) * .3, big = .95 + ran(i, 12) * .12; o.position.copy(p); o.rotation.set(0, a, 0); o.scale.set(big * (i % 2 ? 1 : -1), big, big); if (i % 2 === 0) o.scale.x = big; o.updateMatrix(); A.setMatrixAt(k, o.matrix);
        o.scale.setScalar(1); o.position.set(p.x + Math.sin(a) * -1.24, 0, p.z - Math.cos(a) * 1.24); o.rotation.set((ran(i, 13) - .6) * .16, a + (ran(i, 14) - .5) * .3, tilt); o.updateMatrix(); B.setMatrixAt(k, o.matrix); const M = o.matrix.clone(), u = k % 4 * BW, w = Math.floor(k / 4) * BH; board(x, u, w, 'No. ' + String(i + 1).padStart(3, '0'), String(d.who).toUpperCase(), i, d);
        for (const [e, f] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { q.set(e * .415, .82 + f * .346, .0585).applyMatrix4(M); pos.push(q.x, q.y, q.z); q.set(0, 0, 1).transformDirection(M); nor.push(q.x, q.y, q.z); uv.push((u + (e + 1) * BW / 2) / c.width, 1 - (w + (1 - f) * BH / 2) / c.height); }
        o.position.set(p.x + Math.sin(a) * -.3 + .03, .34 * big, p.z - Math.cos(a) * .3); o.rotation.set(.62, a + .3 + ran(i, 15) * .7, .3); o.scale.setScalar(1.3); o.updateMatrix(); H.setMatrixAt(k, o.matrix);
      });
      const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); pg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); pg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); const S = lay(new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ map, roughness: .95 })), false); S.userData.own = true;
      const st = lay(new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.3).rotateX(-Math.PI / 2), graves.mats.stain), false); st.position.set(P.man.x, .075, P.man.z - .05); st.layers.set(1); // where they stood
    }
    const full = dead.length && dead.length % PER === 0, e = plot(dead.length - (full ? 1 : 0)); if (full) e.x += ROW.step; const hole = lay(new THREE.Mesh(K.hole, graves.mats.earth)); hole.position.set(e.x, .015, e.z); hole.rotation.y = -.04; hole.scale.set(1.1, 1, 1.08); scene.add(g);
  }
  function stain() { return tex(128, g => { for (let i = 0; i < 90; i++) { const a = ran(i, 21) * 6.3, d = ran(i, 22) ** 1.6 * 44, r = 4 + ran(i, 23) * 15 * (1 - d / 60); g.fillStyle = `rgba(${46 + ran(i, 24) * 22 | 0},${20 + ran(i, 25) * 10 | 0},${18 + ran(i, 26) * 8 | 0},.17)`; g.beginPath(); g.ellipse(64 + Math.cos(a) * d, 64 + Math.sin(a) * d * .7, r, r * .8, a, 0, 7); g.fill(); } }); }
  const proxy = new THREE.Mesh(new THREE.BoxGeometry(.95, .55, 2.3)), sign = new THREE.Mesh(new THREE.BoxGeometry(.9, .85, .12));
  api.graves = () => graves.dead; api.pick = ray => { let best = null; graves.dead.forEach((d, i) => { if (d.id === hide) return; const p = plot(i); for (const [m, y, z] of [[proxy, .2, 0], [sign, .85, -1.24]]) { m.position.set(p.x, y, p.z + z); m.rotation.y = turn(i); m.updateMatrixWorld(); const h = ray.intersectObject(m, false)[0]; if (h && (!best || h.distance < best.distance)) best = { id: d.id, distance: h.distance }; } }); return best; };

  // ---------- the whip: a rope of 2.5 metres that hangs, drags and falls by itself; in the throw a loop runs down it to the end ----------
  const NW = 30, LEN = 2.5, SEG = LEN / (NW - 1), RING = 6, UP = v(0, 1, 0), t1 = v(0, 0, 0), t2 = v(0, 0, 0), t3 = v(0, 0, 0), t4 = v(0, 0, 0); let whip = null;
  function thong() {
    if (whip) return whip; const g = new THREE.BufferGeometry(), idx = [], col = [], a = new THREE.Color(0x4a2a17), b = new THREE.Color(0xa06a3c), c = new THREE.Color(0xf0dcb4), k = new THREE.Color();
    for (let i = 0; i < NW; i++) for (let j = 0; j < RING; j++) { k.copy((i + j) % 2 ? a : b); if (i > NW - 4) k.copy(c); col.push(k.r, k.g, k.b); if (i < NW - 1) { const p = i * RING + j, q = i * RING + (j + 1) % RING; idx.push(p, q, p + RING, q, q + RING, p + RING); } }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NW * RING * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(NW * RING * 3), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, side: THREE.DoubleSide, emissive: 0x2a170c })); m.castShadow = true; m.frustumCulled = false; m.visible = false; group.add(m);
    return whip = { m, p: Array.from({ length: NW }, () => v(0, 0, 0)), o: Array.from({ length: NW }, () => v(0, 0, 0)), fresh: true };
  }
  function swing(dt) {
    const tool = patrol.tools.whip, on = !!run.whip && tool?.visible; if (whip) whip.m.visible = on; if (!on) { if (whip) whip.fresh = true; return; }
    const w = thong(), H = t1.set(0, 0, .285), lash = patrol.action === 'lash' ? patrol.t : -1; w.m.visible = true; tool.updateWorldMatrix(true, false); H.applyMatrix4(tool.matrixWorld); const D = t2.set(0, 0, 1).transformDirection(tool.matrixWorld);
    if (w.fresh) { w.fresh = false; w.p.forEach((p, i) => { p.copy(H); p.y = Math.max(.07, H.y - i * SEG); p.x -= Math.max(0, i * SEG - H.y) * .8; w.o[i].copy(p); }); }
    const from = w.last ? w.last : H.clone(), aim = t3.copy(run.back).sub(H), far = aim.length(); aim.normalize(); const n = Math.max(1, Math.round(dt * 120)), h = dt / n;
    for (let q = 1; q <= n; q++) {
      const hx = t4.lerpVectors(from, H, q / n), t = lash < 0 ? -1 : lash - dt + h * q;
      for (let i = 1; i < NW; i++) { const p = w.p[i], o = w.o[i], damp = p.y < .075 ? .86 : .988, x = p.x, y = p.y, z = p.z; p.x += (p.x - o.x) * damp; p.y += (p.y - o.y) * damp - 9.8 * h * h; p.z += (p.z - o.z) * damp; o.set(x, y, z); }
      // the arm leads it: first up and back over the shoulder, then the loop runs out along the line of the throw
      if (t > .1 && t < LASH + .02) for (let i = 1; i < NW; i++) { const s = i * SEG, p = w.p[i]; let x, y, z, g;
        if (t < .46) { const e = clamp((t - .1) / .3), b = s * .86; g = .02 + e * .09; x = hx.x - aim.x * b; z = hx.z - aim.z * b; y = hx.y + .62 * Math.sin(s / LEN * 2.5) - s * .4 * (1 - e * .5); }
        else { const u = clamp((t - .46) / (LASH - .46)), f = Math.pow(u, 1.25) * LEN; g = .5; if (s <= f) { const k = Math.min(s, far); x = hx.x + aim.x * k; y = hx.y + aim.y * k + Math.sin(s / LEN * Math.PI) * .16 * (1 - u * .6); z = hx.z + aim.z * k; } else { const r = s - f, k = Math.min(f, far), up = .2 * (1 - Math.cos(Math.min(1, r / .5) * Math.PI)); x = hx.x + aim.x * (k + .12 * Math.sin(Math.min(1, r / .5) * Math.PI) - Math.max(0, r - .25) * .92); y = hx.y + aim.y * k + up + .12; z = hx.z + aim.z * (k + .12 * Math.sin(Math.min(1, r / .5) * Math.PI) - Math.max(0, r - .25) * .92); } }
        p.x += (x - p.x) * g; p.y += (y - p.y) * g; p.z += (z - p.z) * g; }
      for (let r = 0; r < 14; r++) { w.p[0].copy(hx); for (let i = 1; i < NW; i++) { const a = w.p[i - 1], b = w.p[i], dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.hypot(dx, dy, dz) || 1e-6, k = (d - SEG) / d; if (i === 1) { b.x -= dx * k; b.y -= dy * k; b.z -= dz * k; } else { const c = k * .5; a.x += dx * c; a.y += dy * c; a.z += dz * c; b.x -= dx * c; b.y -= dy * c; b.z -= dz * c; } } }
      for (let i = 1; i < NW; i++) { const p = w.p[i]; if (p.y < .062) p.y = .062; } w.p[1].addScaledVector(D, .01);
    }
    w.last = (w.last || v(0, 0, 0)).copy(H);
    const P1 = w.m.geometry.attributes.position, N1 = w.m.geometry.attributes.normal; for (let i = 0; i < NW; i++) { const a = w.p[Math.max(0, i - 1)], b = w.p[Math.min(NW - 1, i + 1)], T = t2.subVectors(b, a).normalize(), S = t3.crossVectors(T, Math.abs(T.y) > .95 ? RX : UP).normalize(), B = t4.crossVectors(S, T), r = .02 * Math.pow(1 - i / NW, .8) + .0078, c = w.p[i]; for (let j = 0; j < RING; j++) { const q = j / RING * Math.PI * 2, x = Math.cos(q), y = Math.sin(q), nx = S.x * x + B.x * y, ny = S.y * x + B.y * y, nz = S.z * x + B.z * y; P1.setXYZ(i * RING + j, c.x + nx * r, c.y + ny * r, c.z + nz * r); N1.setXYZ(i * RING + j, nx, ny, nz); } } P1.needsUpdate = N1.needsUpdate = true;
  }
  const RX = v(1, 0, 0);

  // ---------- one play ----------
  let run = null, extra = []; const kept = new Map();
  const spawn = (look, x, z, yaw, act, opt) => { const key = look + (opt?.number || ''), a = (tv && kept.get(key)) || crew.spawn(look, opt); if (tv) kept.set(key, a); a.root.visible = true; a.root.position.set(x, .04, z); a.root.rotation.set(0, yaw, 0); a.cold = true; a.play(act, { fade: 0 }); scene.add(a.root); extra.push(a); return a; };
  const stand = (a, x, z, yaw, act = 'watch') => { a.root.visible = true; a.root.position.set(x, .04, z); a.root.rotation.y = yaw; a.hitT = 9; a.play(act, { fade: 0 }); a.cold = true; };
  const face = (a, b) => { a.root.rotation.y = Math.atan2(b.x - a.root.position.x, b.z - a.root.position.z); };
  const shot = (a, b, time = 1e9, a2 = a, b2 = b) => { api.cam = { a, b, a2, b2, t: 0, time }; };

  // info: { entry, actor of the inmate or null, look, number, index (which execution), glance(point): somebody at a bench looks over, line(text), done() }
  const LINE = (i, x) => v(x - (i % 2) * .95, .04, 9.3 + Math.floor(i / 2) * .92 + (i % 2) * .4); // where the others stand and have to watch
  function start(info) {
    stop(); const e = info.entry; run = { ...info, t: 0, i: 0, ended: false, C: charge(e), crowd: info.crowd || [] }; api.on = true; api.frozen = false; sprites(); info.actor?.bandage(false);
    run.man = info.actor || spawn(info.look || 'p1', 0, 0, 0, 'idle', { number: info.number || '013' }); run.man.root.rotation.set(0, 0, 0, 'XYZ'); run.line = (label, text) => info.line?.(label, text);
    if (e.kind === 'execution') { hide = e.id; corner(graves.list); run.plot = Math.max(0, graves.dead.findIndex(x => x.id === e.id)); run.acts = wall(); } else run.acts = lashes();
    if (tv) { const k = run.acts.findIndex(a => a[2] === 'tv'); run.t = run.acts[k][0]; run.i = k; } // the television starts where it gets serious
    patrol.tools.torch && (patrol.tools.torch.visible = false); if (!tv) api.spot.copy(P.yard); return true;
  }
  // everybody leaves the bench and walks to the line; whoever is late when the picture changes already stands there
  function muster(x) { run.later = []; run.crowd.forEach((a, i) => { const to = LINE(i, x), r = a.root, up = a.def.seat || a.action === 'hurry_type' ? 'seat_up' : 'bench_leave'; if (!a.walking) a.play(up, { fade: .25, at: .2 }); run.later.push([.75 + i % 4 * .17, () => { a.cold = true; a.walk(world.route(r.position, to), { speed: 2.3 + i % 3 * .2, then: () => { r.rotation.y = Math.PI / 2; a.play('fall_in', { fade: .15 }); } }); }]); }); }
  function lineUp(x) { run.later = []; run.crowd.forEach((a, i) => { const p = LINE(i, x); if (a.walking || a.root.position.distanceTo(p) > .1) { a.path = null; a.walking = false; stand(a, p.x, p.z, Math.PI / 2 + (i % 3 - 1) * .06, 'attention'); } }); }
  const flinch = () => run.crowd.forEach(a => { if (a.action !== 'watch') a.play('watch', { fade: .12 }); a.hitT = 0; });
  function stop() {
    api.on = false; api.cam = null; api.frozen = false; for (const a of extra) tv ? a.root.visible = false : a.dispose(); extra = []; for (const f of flying) f.s.visible = false; flying.length = 0; birds.t = -1; birds.m.visible = false; if (whip) { whip.m.visible = false; whip.fresh = true; whip.last = null; } if (blaze) blaze.visible = false; api.wide = .078; lights(0); renderer.toneMappingExposure = 1.22; patrol.carry = 'torch'; patrol.aside = false; patrol.root.visible = dog.root.visible = true; sound.stop();
    const was = run; run = null; sweep(); if (was) { was.man.carry = ''; if (was.man.hat) was.man.hat.visible = true; for (const a of was.bear || []) a.carry = ''; for (const a of was.crowd) a.root.visible = true; was.man.root.position.y = .04; was.man.root.rotation.set(0, was.man.root.rotation.y, 0, 'XYZ'); was.man.root.visible = true; } if (hide) { hide = null; corner(graves.list); } return was;
  }
  const base = { color: siren.color.getHex(), power: siren.intensity, far: siren.distance, at: siren.position.clone() };
  const fill = (x, y, z) => { siren.position.set(x, y, z); siren.color.setHex(0xffcf9e); siren.intensity = run.glow; siren.distance = 13; }; // the same lamp, carried round to the front of the stage
  function lights(k) { siren.position.copy(base.at); siren.color.setHex(k ? 0xff2412 : base.color); siren.intensity = k ? base.power * k : base.power; siren.distance = k ? 26 : base.far; }
  let blaze = null; function muzzle(at) { if (!blaze) { blaze = new THREE.Sprite(new THREE.SpriteMaterial({ map: sprites().puff[0].material.map, color: new THREE.Color(4, 2.6, 1.1), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); blaze.layers.set(1); group.add(blaze); } blaze.position.copy(at); blaze.visible = true; run.blaze = 1; }

  function lashes() {
    const { man, line, entry, C } = run, who = String(entry.who), chief = patrol, Y = P.yard, TURN = 1.3, dir = v(Math.sin(TURN), 0, Math.cos(TURN)), heavy = Y.clone().addScaledVector(dir, -3.45).setY(.04), LX = -1.1; run.back = Y.clone().addScaledVector(dir, -.2).setY(1.12);
    chief.carry = 'whip'; run.whip = true; man.cold = chief.cold = true;
    const crack = (at, said, k = 1) => [[at - LASH, () => { chief.root.rotation.y = TURN; chief.play('lash', { fade: .12, at: 0 }); }], [at, () => { man.hitT = 0; flinch(); sound.crack(); if (said) line('Lashes', said); run.shake = .035 * k; for (let j = 0; j < 7; j++) puff(run.back.clone().add(v((Math.random() - .5) * .16, (Math.random() - .5) * .2, (Math.random() - .5) * .16)), { size: .1 + Math.random() * .08, grow: 2.2, life: .5 + Math.random() * .4, vel: v((Math.random() - .7) * 1.6, .3 + Math.random() * .8, (Math.random() - .5) * 1.4), color: 0xeef2ff, opacity: .8 }); }]];
    return [
      [0, () => { line(C.job ? 'Job' : 'Charge', C.job || C.fault); sound.gong(); sound.voice(1); run.front = [5.6, 3.4, 13.6]; run.glow = 32; muster(LX); stand(man, 1.2, 7.4, 1, 'idle'); stand(chief, .1, 7.2, 1, 'idle'); chief.root.visible = true; stand(dog, .6, 13.4, 1.6, 'sit'); shot(v(9.4, 8.6, 18.6), v(.4, .6, 3.6), 3.6, v(8.6, 7.2, 17.8), v(.6, .8, 5.4)); }],
      [3.4, () => { lineUp(LX); line('What went wrong', C.fault); fill(...run.front); man.walk([v(2.4, .04, 8.6), v(Y.x, .04, Y.z)], { speed: 1.5, then: () => { man.root.rotation.y = TURN; man.play('ouch', { fade: .5 }); } }); chief.walk([heavy], { speed: 1.15, then: () => { chief.root.rotation.y = TURN; chief.play('lash', { fade: .4, at: 1.6 }); } }); shot(v(8.2, 2.2, 13.6), v(1.9, 1.0, 8.6), 4, v(7.6, 1.9, 13.8), v(2.9, 1.0, 9.6)); }],
      [7.4, () => { line('Sentence', C.sentence); stand(man, Y.x, Y.z, TURN, 'ouch'); stand(chief, heavy.x, heavy.z, TURN, 'lash'); chief.play('lash', { fade: 0, at: 1.6 }); shot(v(3.5, 4.3, 14.5), v(3.35, 1.0, 9.7), 5, v(3.2, 4.0, 14.4), v(3.35, 1.02, 9.7)); }],
      ...crack(10.0, ''), ...crack(11.7, 'Two. Three.'), ...crack(12.7, '', 1.2),
      [13.6, () => { shot(v(7.9, 2.6, 12.3), v(3.7, 1.0, 9.8), 4, v(7.4, 2.4, 12.1), v(3.7, 1.0, 9.8)); }],
      ...crack(14.6, 'Seven. The others have to watch.'), ...crack(15.7, 'Ten. Enough.', 1.5),
      [17.0, () => { run.whip = false; chief.carry = ''; chief.play('idle', { fade: .4 }); man.play('stagger', { fade: .5 }); shot(v(6.9, 1.75, 12.9), v(4.5, 1.2, 10.0), 3, v(6.6, 1.7, 12.6), v(4.5, 1.25, 10.0)); }],
      [18.8, () => { line('Back to work', `${who} returns to the bench. Everybody works faster now.`); man.bandage(true); man.play('idle', { fade: 0 }); man.walk([v(.9, .04, 7.7), v(0, .04, 5.6), v(0, .04, 1)], { speed: 2.1 }); run.crowd.forEach(a => a.walk([v(0, .04, 7.4), v(0, .04, 5), v(0, .04, 0)], { speed: 2.4 })); stand(chief, 6.1, 9.5, -2.0, 'point'); shot(v(8.6, 2.7, 13.4), v(3.0, 1.0, 9.0), 2.6, v(8.0, 3.0, 13.4), v(1.4, 1.0, 7.4)); }],
      [21.6, () => finish()],
    ].sort((a, b) => a[0] - b[0]);
  }

  // ---------- what is left lying: him, his cap, and the snow that comes down on both ----------
  let left = null; const Q = new THREE.Object3D();
  function remains() {
    if (left) return left; const K = shapes(), cap = new THREE.Mesh(crew.src.p1.hat, crew.fur()), flakes = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 7, 4), new THREE.MeshStandardMaterial({ color: 0xd9d8d6, roughness: .95 }), 320), pit = new THREE.Mesh(K.hole, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .96, normalMap: world.M.earth.normalMap, normalScale: new THREE.Vector2(.55, .55) }));
    // a stretcher: two poles, canvas, a long shape wrapped and roped
    const parts = [], cy = (r, l, x, y, z) => new THREE.CylinderGeometry(r, r, l, 8).rotateX(Math.PI / 2).translate(x, y, z); for (const m of [-1, 1]) parts.push(tinted(cy(.024, 2.9, m * .3, 0, 0), 0x7a6a56)); parts.push(tinted(new THREE.BoxGeometry(.58, .02, 1.9).translate(0, .01, 0), 0x6f6854));
    { const g = new THREE.CapsuleGeometry(1, 2, 8, 22), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 2, x = p.getX(i), z = p.getZ(i), w = .2 + .045 * Math.exp(-(((y - .3) / .3) ** 2)) - .05 * clamp(-y - .3) + .012 * Math.sin(y * 23 + x * 3), fold = 1 + .05 * Math.sin(Math.atan2(z, x) * 7 + y * 5); p.setXYZ(i, x * w * fold, z * w * .72 * fold + .16, y * .92); } g.computeVertexNormals(); parts.push(tinted(g, 0x938a74)); for (const y of [-.55, -.1, .38]) parts.push(tinted(new THREE.TorusGeometry(1, .06, 5, 20).scale(.235, .175, .2).translate(0, .16, y), 0x4b3b28)); }
    const litter = new THREE.Mesh(mergeGeometries(parts.map(g => { g.deleteAttribute('uv'); return g; })), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }));
    for (const m of [cap, flakes, pit, litter]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.visible = false; group.add(m); } flakes.count = 0;
    return left = { cap, flakes, pit, litter, at: [] };
  }
  // where snow would settle on him: the highest points of the body as it lies there
  function settle(man) {
    const L = remains(), p = v(0, 0, 0), grid = new Map(); man.root.updateMatrixWorld(true);
    man.root.traverse(o => { if (!o.isSkinnedMesh || !o.visible) return; const n = o.geometry.attributes.position.count, step = Math.max(1, Math.floor(n / 1500)); for (let i = 0; i < n; i += step) { o.getVertexPosition(i, p); o.localToWorld(p); const k = Math.round(p.x / .062) + '|' + Math.round(p.z / .062), q = grid.get(k); if (!q || p.y > q.y) grid.set(k, p.clone()); } });
    L.at = [...grid.values()].filter(q => q.y > .12 && Number.isFinite(q.x)).slice(0, 320).map((q, i) => ({ q, r: .022 + ran(i, 41) * .03, w: ran(i, 42) * 5 })); L.age = 0;
  }
  function snowOn(dt) { const L = left; if (!L?.at.length) return; L.age += dt; L.at.forEach(({ q, r, w }, i) => { const k = ease((L.age - .8 - w) / 5); Q.position.set(q.x, q.y - .006, q.z); Q.rotation.set(0, i, 0); Q.scale.set(r * (.3 + .7 * k), r * .34 * k + 1e-4, r * (.3 + .7 * k)); Q.updateMatrix(); L.flakes.setMatrixAt(i, Q.matrix); }); L.flakes.count = L.at.length; L.flakes.visible = true; L.flakes.instanceMatrix.needsUpdate = true; }
  function sweep() { if (!left) return; for (const m of [left.cap, left.flakes, left.pit, left.litter]) m.visible = false; left.at = []; left.flakes.count = 0; }

  function wall() {
    const { man, line, entry, C } = run, who = String(entry.who), chief = patrol, M = v(5.75, .04, 12.95), G = v(5.45, .04, 9.8), D = plot(run.plot), new1 = words(entry.replacedBy, 40), aim = Math.atan2(M.x - G.x, M.z - G.z), LX = -.4, L = remains();
    chief.carry = 'rifle'; chief.root.visible = true; man.cold = chief.cold = true; api.wide = .09; run.front = [8.4, 4.2, 9.2]; run.glow = 24;
    // THE picture: from the side, at eye height, nothing in the way. He stands left at the wall, the rifle on the right, the pit between them
    const EYE = tv ? v(9.3, 1.5, 13.5) : v(10.75, 1.42, 8.2), AT = tv ? v(5.35, 1.18, 11.3) : v(5.5, 1.32, 11.05), dig = () => { L.pit.position.set(3.0, .035, 10.75); L.pit.rotation.y = 1.0; L.pit.scale.setScalar(.92); L.pit.visible = true; };
    return [
      [0, () => { line(C.job ? 'Job' : 'Charge', C.job || C.fault); sound.gong(); sound.voice(1); muster(LX); stand(dog, 3.0, 8.5, .9, 'sit'); stand(man, 1.4, 9.0, 1, 'bound'); stand(chief, .2, 8.7, 1, 'idle'); man.carry = 'bound'; shot(v(9.4, 8.6, 18.6), v(.4, .6, 3.6), 3.6, v(8.6, 7.2, 17.8), v(.6, .8, 5.4)); }],
      [3.6, () => { lineUp(LX); fill(...run.front); line('What went wrong', C.fault); dig(); api.spot.copy(M); man.carry = 'bound'; man.root.position.set(1.2, .04, 9.0); man.walk([v(1.35, .04, 13.2), M], { speed: 1.25, then: () => { man.root.rotation.y = Math.PI; man.carry = ''; man.play('bound_wait', { fade: .4 }); } }); chief.root.position.set(1.15, .04, 7.75); chief.walk([v(1.35, .04, 13.2), v(4.4, .04, 13.0)], { speed: 1.25 }); shot(v(5.6, 1.7, 10.4), v(-.8, 1.15, 10.6), 4.6, v(6.3, 1.9, 10.9), v(.2, 1.15, 12.0)); }],
      [8.2, () => { lineUp(LX); fill(...run.front); dig(); api.spot.copy(M); line('Sentence', C.sentence); sound.voice(2); man.carry = ''; stand(man, M.x, M.z, Math.PI, 'bound_sink'); chief.carry = ''; stand(chief, G.x, G.z, aim, 'g_read'); stand(dog, 3.0, 8.5, .9, 'sit'); shot(EYE, AT, 5, EYE.clone().add(v(-.25, 0, .15)), AT); }, 'tv'],
      [11.0, () => { sound.stop(); chief.play('g_raise', { fade: .35, at: 0 }); }], [14.0, () => chief.play('g_aim', { fade: .2, at: 0 })], [15.0, () => chief.play('g_fire', { fade: .1, at: 0 })], // up comes the rifle. Nobody says anything
      [13.3, () => { sound.bolt(); line('', ''); }],
      [15.2, () => { sound.shot(); flinch(); man.play('hit', { fade: .06, at: 0 }); man.cold = false; if (man.hat) man.hat.visible = false; muzzle(v(G.x, 1.47, G.z).addScaledVector(t1.subVectors(M, G).setY(0).normalize(), 1.2)); run.flash = .4; run.fall = 0; birds.t = 0; birds.at.set(M.x - 2, 2.4, M.z + 2.4); sound.crows(); for (let j = 0; j < 7; j++) puff(v(G.x + (Math.random() - .5) * .3, 1.47, G.z + 1.2 + Math.random() * .4), { size: .3, grow: 1.9, life: 2.4, vel: v(-.2, .22, .3), color: 0xc9cddf, opacity: .7 }); }],
      [17.4, () => { line('Dead', `${who} has been executed. The whole camp had to watch.`); chief.play('g_lower', { fade: .3, at: 0 }); shot(v(9.4, 1.5, 9.0), v(5.1, .7, 11.9), 5.5, v(6.9, 1.35, 10.3), v(4.85, .3, 12.75)); }],
      ...(tv ? [[20.0, () => { chief.carry = 'rifle'; chief.play('port', { fade: .3 }); }], [22.2, () => finish()]] : [
        [20.0, () => { chief.carry = 'rifle'; chief.play('port', { fade: .3 }); }],
        [22.4, () => { // two of the others carry him out through the gate
          line('Burial', `${who} is carried to the burial ground.`); man.root.visible = false; run.fall = null; sweep(); fill(D.x - 1.6, 3.2, D.z + 2.2); siren.intensity *= .7; api.spot.copy(D); chief.root.visible = dog.root.visible = false; const c = run.crowd.slice(0, 2); while (c.length < 2) c.push(spawn(c.length ? 'p3' : 'p2', 0, 0, 0, 'idle', { number: '0' + (20 + c.length) })); run.bear = c; c.forEach((a, i) => { a.carry = 'bear'; a.root.position.set(1.0 - i * 2.15, .04, 18.0); a.root.rotation.y = Math.PI / 2; a.walk([v(D.x + 1.2 - i * 2.15, .04, 18.0)], { speed: .8 }); if (i) a.t = .73; }); L.litter.visible = true; shot(v(D.x + 1.7, 1.7, D.z + 3.4), v(D.x - 2.6, .75, 18.2), 4.4, v(D.x + 1.9, 1.7, D.z + 3.2), v(D.x - .9, .75, 18.4)); }],
        [26.6, () => { for (const a of run.bear) { a.carry = ''; a.root.visible = false; } L.litter.visible = false; hide = null; corner(graves.list); shot(v(D.x - .9, 1.45, D.z + 2.2), v(D.x + .02, .62, D.z - .9), 3.4, v(D.x - .6, 1.3, D.z + 1.5), v(D.x + .02, .68, D.z - 1.0)); line('Buried', 'His board says why, so nobody forgets.'); }],
        [30.0, () => { fill(1.5, 4, 9.5); run.crowd.forEach((a, i) => { a.root.visible = true; a.root.position.set(.3 - i % 2 * .8, .04, 8 + i * .5); a.walk([v(0, .04, 6.4), v(0, .04, 4.6), v((i % 2 ? 1 : -1) * 3.4, .04, 0)], { speed: 2.5 }); }); api.spot.set(0, 0, 9); line('Back to work', new1 ? `${new1} takes over the job. Everybody works faster now.` : 'Everybody works faster now.'); shot(v(3.6, 3.4, 13.2), v(0, 1, 5.6), 3, v(3.0, 3.0, 12.4), v(0, 1, 4.4)); }], [33.0, () => finish()]]),
    ];
  }
  function finish() { if (run && !run.ended) { run.ended = true; run.done(); } }

  const tmp = v(0, 0, 0);
  function step(dt) {
    if (run && !api.frozen) {
      for (const a of extra) a.update(dt);
      run.t += dt; if (run.later?.length) { const due = run.later.filter(q => run.t >= q[0]); run.later = run.later.filter(q => run.t < q[0]); due.forEach(q => q[1]()); } while (run && run.i < run.acts.length && run.t >= run.acts[run.i][0]) { const f = run.acts[run.i++][1]; f(); } if (!run) return;
      if (run.alarm) { if (run.t < run.alarm) lights(2.6 + 2 * Math.sin(run.t * 9)); else { run.alarm = 0; fill(...run.front); } }
      run.flash = Math.max(0, (run.flash || 0) - dt * 5); renderer.toneMappingExposure = 1.22 * (1 + run.flash * 1.6);
      if (run.fall != null) { const was = run.fall; run.fall += dt; const r = run.man.root; snowOn(run.fall > 2 ? dt : 0); if (was < 1.95 && run.fall >= 1.95) settle(run.man); { const c = left.cap, q = clamp(run.fall / .62), e = q * q * (3 - 2 * q); c.visible = true; c.position.set(5.75 - 1.75 * e, 1.52 * (1 - q * q) + .12 * q + .2 * Math.sin(q * 3.1), 12.95 - .85 * e); c.rotation.set(-.5 * e, 1 + 2.2 * e, 1.1 * e); c.scale.setScalar(1.12); } if (was < .95 && run.fall >= .95) { for (let j = 0; j < 9; j++) puff(t1.copy(r.position).add(v(-Math.random() * 1.7, .05, (Math.random() - .5) * .7)), { size: .6, grow: 1.8, life: 1.3 + Math.random() * .7, vel: v((Math.random() - .5) * 1.2, .5 + Math.random() * .5, (Math.random() - .5) * .8), color: 0xdfe2e4, opacity: .9 }); } } // he stays where he fell, on top of the snow
      if (blaze?.visible) { run.blaze -= dt * 9; blaze.visible = run.blaze > 0; const q = 1.5 * Math.max(.01, run.blaze); blaze.scale.set(q, q, 1); }
      if (left?.litter.visible) { const [a, b] = run.bear; a.pole(t1); b.pole(t2); left.litter.position.lerpVectors(t1, t2, .5); left.litter.lookAt(t1); }
      swing(dt);
      if (api.cam) api.cam.t += dt; run.shake = Math.max(0, (run.shake || 0) - dt * .22);
    }
    if (!api.frozen) { for (let i = flying.length; i--;) { const f = flying[i]; f.age += dt; const k = f.age / f.life; if (k >= 1) { f.s.visible = false; flying.splice(i, 1); continue; } f.s.position.addScaledVector(f.vel, dt); f.vel.multiplyScalar(1 - dt * 1.4); const s = f.size * (1 + f.grow * Math.sqrt(k)); f.s.scale.set(s, s, 1); f.s.material.opacity = f.opacity * Math.min(1, k * 12) * (1 - k) ** 1.3; } fly(dt); }
    const c = api.cam; if (run && c) { const k = ease(c.t / c.time), j = run.shake || 0; camera.position.lerpVectors(c.a, c.a2, k); if (j) camera.position.x += Math.sin(run.t * 83) * j * .5, camera.position.y += Math.sin(run.t * 71) * j * .4; tmp.lerpVectors(c.b, c.b2, k); camera.lookAt(tmp); }
  }
  api.burials = on => { bare = !on; if (graves.g) graves.g.visible = !!on; };
  api.cast = () => run ? [run.man.root, patrol.root, ...extra.map(a => a.root)] : []; api.time = () => run?.t ?? -1; api.dispose = () => { stop(); for (const a of kept.values()) a.dispose(); graves.g?.traverse(o => { if (o.userData.own) { o.geometry.dispose(); o.material.map.dispose(); o.material.dispose(); } }); graves.g?.removeFromParent(); if (kit) for (const g of Object.values(kit)) g.dispose(); for (const m of Object.values(graves.mats || {})) { m.map?.dispose(); m.dispose(); } group.traverse(o => { o.geometry?.dispose?.(); o.material?.map?.dispose?.(); o.material?.dispose?.(); }); group.removeFromParent(); };
  return api;
}

// ---------- noises, made on the spot: no files. Silent until the person has clicked something, as browsers want it ----------
export function makeSound() {
  let ac = null, out = null, on = true, live = []; const ready = () => { if (!on || (navigator.userActivation && !navigator.userActivation.hasBeenActive)) return null; try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); if (!out) { out = ac.createGain(); out.gain.value = .22; out.connect(ac.destination); } return ac; } catch { return null; } };
  const env = (at, a, d, p) => { const g = ac.createGain(); g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(p, at + a); g.gain.exponentialRampToValueAtTime(.0001, at + a + d); g.connect(out); return g; };
  let hiss = null; const noise = (at, len, to, f, type = 'lowpass') => { if (!hiss) { hiss = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } const s = ac.createBufferSource(), b = ac.createBiquadFilter(); s.buffer = hiss; s.loop = true; b.type = type; b.frequency.value = f; s.connect(b); b.connect(to); s.start(at); s.stop(at + len); live.push(s); };
  const tone = (at, len, to, f0, f1, type = 'sine') => { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f1, at + len); o.connect(to); o.start(at); o.stop(at + len); live.push(o); return o; };
  const safe = f => (...a) => { try { if (ready()) f(ac.currentTime + .01, ...a); } catch {} };
  // recorded sounds: fetched the first time somebody has let the page make noise. Until one has arrived, the made-up one plays
  const tape = new Map(), load = n => { if (!tape.has(n)) tape.set(n, fetch(`sound/${n}.mp3`).then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(b => ac.decodeAudioData(b)).then(b => { tape.set(n, b); }, () => { tape.set(n, null); })); return tape.get(n); };
  const rec = (n, gain, other) => safe((t, ...a) => { const b = load(n); if (!(b instanceof AudioBuffer)) { other?.(...a); return; } const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; g.gain.value = gain; s.connect(g); g.connect(out); s.start(t); live.push(s); });
  const early = () => { for (const n of ['gong-assembly', 'guard-loudspeaker-1', 'guard-loudspeaker-2', 'rifle-bolt', 'shot-far-echo', 'whip', 'crows']) load(n); };
  const own = {
    siren: safe((t, s) => { const g = env(t, .4, s, .16), o = ac.createOscillator(); o.type = 'sawtooth'; const b = ac.createBiquadFilter(); b.frequency.value = 900; for (let i = 0; i < s; i += 1) { o.frequency.setValueAtTime(330, t + i); o.frequency.linearRampToValueAtTime(620, t + i + .5); o.frequency.linearRampToValueAtTime(330, t + i + 1); } o.connect(b); b.connect(g); o.start(t); o.stop(t + s + .5); live.push(o); }),
    thump: safe(t => { tone(t, .2, env(t, .004, .2, .9), 170, 55); noise(t, .12, env(t, .002, .1, .5), 1400); }),
    roll: safe((t, s) => { for (let i = 0; i < s * 21; i++) { const at = t + i / 21, p = .1 + .3 * i / (s * 21); noise(at, .06, env(at, .002, .05, p), 2600, 'bandpass'); } }),
    crack: safe(t => { noise(t, .035, env(t, .001, .03, 1), 9000, 'highpass'); noise(t + .002, .16, env(t + .002, .001, .15, .5), 3200, 'bandpass'); noise(t + .19, .2, env(t + .19, .01, .18, .07), 1800); }),
    shot: safe(t => { noise(t, 1.3, env(t, .002, 1.2, .9), 700); tone(t, .3, env(t, .002, .3, .9), 120, 38); }),
    crows: safe(t => { for (const [d, f] of [[.5, 620], [.8, 560], [1.25, 700], [1.6, 590]]) tone(t + d, .2, env(t + d, .02, .18, .1), f * 1.25, f * .8, 'sawtooth'); }),
    gongMade: safe(t => { tone(t, 2.4, env(t, .003, 2.3, .5), 415, 408, 'triangle'); tone(t, 1.6, env(t, .003, 1.5, .25), 1130, 1120); }),
    ding: safe(t => { tone(t, .5, env(t, .003, .45, .3), 1320, 1310); }),
  };
  return { ...own, play: (n, k = 1) => rec(n, 2.4 * k)(), gong: (...a) => { try { if (ready()) early(); } catch {} rec('gong-assembly', 2.6, () => own.gongMade())(...a); }, voice: n => rec('guard-loudspeaker-' + n, 1.7)(), bolt: rec('rifle-bolt', 2.6, () => own.thump()), crack: rec('whip', 2.8, () => own.crack()), shot: rec('shot-far-echo', 3.2, () => own.shot()), crows: rec('crows', 2, () => own.crows()),
    stop() { for (const s of live) try { s.stop(); } catch {} live = []; }, set on(x) { on = !!x; if (!on) this.stop(); }, get on() { return on; }, close() { this.stop(); ac?.close?.().catch(() => {}); ac = null; },
  };
}
