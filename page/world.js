// The camp itself: log barracks, yard, double wire, raked strip, burial ground, forest, sky, lamps and searchlight.
// Metres, Y up. The hall is at the origin, the camera looks from +Z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const HALL = { x0: -7, x1: 7, z0: -5.5, z1: 5.5 };
export const WEST = -14, EAST = 14, MESSZ = -1, OFFZ = -0.6, H = 3.3;

export function buildWorld(base = '3d/', onStep = () => {}) {
  const group = new THREE.Group();
  const loader = new THREE.TextureLoader();
  const textures = [];
  const rnd = mulberry(7);

  // ---------- materials ----------
  function tex(name, srgb) {
    const t = loader.load(base + name + '.webp', onStep);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    textures.push(t);
    return t;
  }
  const surface = (name, roughness, metalness = 0, normal = 1) => new THREE.MeshStandardMaterial({
    map: tex(name, true), normalMap: tex(name + '_n'), roughness, metalness, vertexColors: true,
    normalScale: new THREE.Vector2(normal, normal),
  });
  const M = {
    wood: surface('plank', .92), concrete: surface('concrete', .95), floor: surface('deck', .82), log: surface('log', .95, 0, .75), earth: surface('earth', .97, 0, 1.3),
    snow: surface('snow', .88, 0, 1.2),
    paint: new THREE.MeshStandardMaterial({ roughness: .78, metalness: .1, vertexColors: true, side: THREE.DoubleSide }),
    steel: new THREE.MeshStandardMaterial({ roughness: .55, metalness: .7, vertexColors: true }),
    cloth: new THREE.MeshStandardMaterial({ roughness: 1, vertexColors: true }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    ice: new THREE.MeshPhysicalMaterial({ color: 0x9fd8ff, roughness: .12, transparent: true, opacity: .55, metalness: 0, vertexColors: true }),
  };
  M.log.color.setRGB(1.62, 1.66, 1.68); M.earth.color.setScalar(1.7); M.wood.color.setScalar(1.25); M.snow.color.setRGB(.88, .80, .71); // old wood is pale, dusk snow is grey, not blue
  const TILE = { wood: 1.6, concrete: 3, floor: 1.9, log: 1.3, earth: 1.8, snow: 6 };
  let bucket = {};
  const mat4 = new THREE.Matrix4(), quat = new THREE.Quaternion(), eul = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), pos = new THREE.Vector3(), tint = new THREE.Color();
  let stack = [new THREE.Matrix4()];

  // Everything that doesn't move is collected per material and merged once, so the whole camp is about a dozen draw calls.
  function put(material, geometry, x, y, z, rx = 0, ry = 0, rz = 0, color = 0xffffff) {
    let g = geometry.index ? geometry.toNonIndexed() : geometry;
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    mat4.compose(pos.set(x, y, z), quat.setFromEuler(eul.set(rx, ry, rz)), one);
    g.applyMatrix4(mat4);
    g.applyMatrix4(stack[stack.length - 1]);
    if (!g.attributes.color) {
      tint.set(color);
      const c = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < c.length; i += 3) { c[i] = tint.r; c[i + 1] = tint.g; c[i + 2] = tint.b; }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    }
    (bucket[material] ||= []).push(g);
  }
  function at(x, y, z, ry, build) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), one);
    stack.push(stack[stack.length - 1].clone().multiply(m)); build(); stack.pop();
  }
  // A box whose texture keeps its real size; along: which way planks run.
  function box(material, w, h, d, x, y, z, { rx = 0, ry = 0, rz = 0, c = 0xffffff, along = null } = {}) {
    const g = new THREE.BoxGeometry(w, h, d), t = TILE[material];
    if (t) {
      const uv = g.attributes.uv, size = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]], ox = rnd(), oy = rnd();
      for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) {
        let u = uv.getX(f * 4 + i) * size[f][0] / t, v = uv.getY(f * 4 + i) * size[f][1] / t;
        const wide = size[f][0] > size[f][1];
        if ((material === 'wood' || material === 'floor') && (along === null ? wide : along === 'across')) [u, v] = [v, u];
        uv.setXY(f * 4 + i, u + ox, v + oy);
      }
    }
    put(material, g, x, y, z, rx, ry, rz, c);
  }
  const rod = (material, r, h, x, y, z, { rx = 0, ry = 0, rz = 0, c = 0xffffff, r2 = r, seg = 10, open = false } = {}) => put(material, new THREE.CylinderGeometry(r2, r, h, seg, 1, open), x, y, z, rx, ry, rz, c);
  const ball = (material, r, x, y, z, { sx = 1, sy = 1, sz = 1, c = 0xffffff, seg = 12 } = {}) => { const g = new THREE.SphereGeometry(r, seg, Math.ceil(seg * .6)); g.scale(sx, sy, sz); put(material, g, x, y, z, 0, 0, 0, c); };
  // A round log between two points: bark texture at its real size, pale sawn ends. sink: how far it tapers.
  const PALE = new THREE.Color(0xd9c4a0), LA = new THREE.Vector3(), LB = new THREE.Vector3(), LQ = new THREE.Quaternion(), LUP = new THREE.Vector3(0, 1, 0);
  function log(ax, ay, az, bx, by, bz, rad = .14, { c = 0xffffff, r2 = rad, seg = 9, ends = true } = {}) {
    LA.set(ax, ay, az); LB.set(bx, by, bz).sub(LA); const len = LB.length(), g0 = new THREE.CylinderGeometry(r2, rad, len, seg, 1, !ends), uv = g0.attributes.uv, side = (seg + 1) * 2, ou = rnd(), ov = rnd(), n = g0.attributes.position.count, col = new Float32Array(n * 3); tint.set(c); const k = .82 + rnd() * .3;
    for (let i = 0; i < n; i++) { if (i < side) { uv.setXY(i, uv.getX(i) + ou, uv.getY(i) * len / 1.3 + ov); col.set([tint.r * k, tint.g * k, tint.b * k], i * 3); } else { uv.setXY(i, ou + uv.getX(i) * .12, ov + uv.getY(i) * .12); col.set([PALE.r * 1.5, PALE.g * 1.5, PALE.b * 1.5], i * 3); } }
    g0.setAttribute('color', new THREE.BufferAttribute(col, 3)); g0.applyQuaternion(LQ.setFromUnitVectors(LUP, LB.normalize())); put('log', g0, (ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
  }
  const post = (x, z, h, rad = .12, o = {}) => log(x, -.3, z, x + (rnd() - .5) * .06, h, z + (rnd() - .5) * .06, rad, { r2: rad * .86, ...o });
  // Soft snow lying on top of something.
  function drift(w, d, x, y, z, h = .12, ry = 0) {
    const nx = Math.max(2, Math.ceil(w * 3)), nz = Math.max(2, Math.ceil(d * 4)), g = new THREE.PlaneGeometry(w, d, nx, nz); g.rotateX(-Math.PI / 2);
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / w + .5, v = p.getZ(i) / d + .5, e = Math.min(1, Math.min(u, 1 - u) * w * 5) * Math.min(1, Math.min(v, 1 - v) * d * 7);
      p.setY(i, h * Math.sqrt(Math.max(0, e)) * (.75 + .25 * Math.sin((p.getX(i) + x) * 2.3 + z) * Math.cos((p.getZ(i) + z) * 3.1)));
      uv.setXY(i, (p.getX(i) + x) / 6, (p.getZ(i) + z) / 6);
    }
    g.computeVertexNormals(); put('snow', g, x, y, z, 0, ry, 0);
  }

  // ---------- walls ----------
  const wallColor = 0xe4dcd2;
  function wall(x0, z0, x1, z1, { h = H, m = 'wood', t = .16, snow = true, c = wallColor, door = null } = {}) {
    const len = Math.hypot(x1 - x0, z1 - z0), alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    const part = (a, b, y0, y1) => {
      if (b - a < .02) return;
      const mid = (a + b) / 2 / len, x = x0 + (x1 - x0) * mid, z = z0 + (z1 - z0) * mid;
      box(m, alongX ? b - a : t, y1 - y0, alongX ? t : b - a, x, (y0 + y1) / 2, z, { c, along: 'down' });
      if (y0 < .1) box('wood', alongX ? b - a : t + .08, .2, alongX ? t + .08 : b - a, x, .1, z, { c: 0x8a8078 });
    };
    if (door) { part(0, door - .55, 0, h); part(door + .55, len, 0, h); if (h > 2.3) part(door - .55, door + .55, 2.15, h); for (const s of [-1, 1]) { const k = (door + s * .58) / len; box('wood', .1, Math.min(h, 2.2), .22, x0 + (x1 - x0) * k, Math.min(h, 2.2) / 2, z0 + (z1 - z0) * k, { c: 0x9a8f84, ry: alongX ? 0 : Math.PI / 2 }); } } else part(0, len, 0, h);
    // cut edge: a beam on top, and snow on it
    box('wood', alongX ? len + t : t + .1, .12, alongX ? t + .1 : len + t, (x0 + x1) / 2, h + .06, (z0 + z1) / 2, { c: 0x91867a });
    if (snow) drift(alongX ? len + .3 : t + .5, alongX ? t + .5 : len + .3, (x0 + x1) / 2, h + .09, (z0 + z1) / 2, .24);
  }
  // Log wall: round logs, moss and clay between them, ends crossing at the corners. up: 0 or 1, whether this wall starts half a log higher.
  const LR = .15, LS = .272;
  function logWall(x0, z0, x1, z1, h, up = 0, { snow = .34, over = .42 } = {}) {
    const len = Math.hypot(x1 - x0, z1 - z0), dx = (x1 - x0) / len, dz = (z1 - z0) / len, rows = Math.round(h / LS), alongX = Math.abs(dx) > .5;
    box(...['wood', alongX ? len : .16, h, alongX ? .16 : len, (x0 + x1) / 2, h / 2, (z0 + z1) / 2, { c: 0xa59a80, along: 'across' }]);
    for (let k = 0; k < rows; k++) { const y = LR + (k + (up ? .5 : 0)) * LS - .04, joints = [-over - rnd() * .1], n = Math.max(1, Math.round(len / 7)); for (let q = 1; q < n; q++) joints.push(len * q / n + ((k % 2) - .5) * 1.9); joints.push(len + over + rnd() * .1);
      for (let q = 0; q < joints.length - 1; q++) log(x0 + dx * joints[q], y, z0 + dz * joints[q], x0 + dx * joints[q + 1], y, z0 + dz * joints[q + 1], LR, { c: [0xffffff, 0xe6dccf, 0xd2c8bd, 0xf2e6d6][Math.floor(rnd() * 4)] }); }
    if (snow) drift(alongX ? len + .9 : .74, alongX ? .74 : len + .9, (x0 + x1) / 2, rows * LS + (up ? .18 : .05), (z0 + z1) / 2, snow);
  }
  const B = -5.5, F = 5.5;
  box('floor', 28, .2, 11, 0, -.02, 0, { c: 0xffffff, along: 'down' });
  box('wood', 6.8, .05, 4.2, 10.6, .1, -3.1, { c: 0xa89c8e });              // boards in the office
  box('wood', 6.8, .05, 4.3, -10.5, .1, -3.3, { c: 0x9a8f82 });            // and in the bunks
  logWall(WEST, B, EAST, B, H); logWall(WEST, B, WEST, F, H, 1); logWall(EAST, B, EAST, F, H, 1);
  logWall(WEST, F, -1.25, F, .8, 0, { over: .3 }); logWall(1.25, F, EAST, F, .8, 0, { over: .3 }); // the side towards us is cut low
  wall(-7, B, -7, F, { door: null, h: 2.5, ...{ door: 8 } });
  wall(7, B, 7, F, { h: 2.5, door: 8 });
  wall(WEST, MESSZ, -7, MESSZ, { h: 2.5, door: 5.6 });
  wall(7, OFFZ, EAST, OFFZ, { h: 2.5, door: 1.6 });
  // windows in the back wall: cold blue night behind dirty glass
  for (const x of [-12, -9, -5.6, 5.6, 9, 12]) {
    box('wood', 1.0, .8, .42, x, 2.02, B, { c: 0x9a8e80 }); box('glow', .8, .6, .44, x, 2.02, B, { c: 0x39444f });
    box('wood', .06, .6, .48, x, 2.02, B, { c: 0x9a8e80 }); box('wood', .84, .06, .48, x, 2.02, B, { c: 0x9a8e80 }); drift(.84, .16, x, 1.72, B + .22, .12);
  }
  // roof beams, left open so we can see in
  for (const x of [-6.9, 6.9]) log(x, H + .08, -5.9, x, H + .08, 5.9, .13);
  for (const [x, z] of [[-1.45, -5.2], [1.45, -5.2], [0, 1.13]]) post(x, z, H, .11);
  for (const z of [-4.27, 1.13]) log(-7.1, H - .12, z, 7.1, H - .12, z, .075);
  // what is left of the roof: eaves at the back, boards under half a metre of snow
  { const slope = .42, d = 1.5; for (const [x0, x1] of [[-14.7, -2.1], [2.1, 14.7]]) { const w = x1 - x0, x = (x0 + x1) / 2; box('wood', w, .07, d, x, 3.42, B - .62, { rx: -slope, c: 0xb0a698, along: 'down' }); const n = Math.round(w / 1.4); for (let i = 0; i <= n; i++) log(x0 + .2 + i * (w - .4) / n, 3.66, B + .1, x0 + .2 + i * (w - .4) / n, 3.0, B - 1.42, .055);
      const g = new THREE.PlaneGeometry(w + .24, d + .2, Math.ceil(w * 2.2), 7); g.rotateX(-Math.PI / 2); const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const a = p.getX(i), c = p.getZ(i), ex = Math.min(1, (w / 2 + .12 - Math.abs(a)) * 3), ez = Math.min(1, (d / 2 + .1 - Math.abs(c)) * 5); p.setY(i, (.46 + .07 * Math.sin(a * 1.3 + x) + .05 * Math.sin(a * 3.7)) * Math.sqrt(Math.max(0, ex * ez))); uv.setXY(i, a / 6, c / 6); } g.computeVertexNormals(); put('snow', g, x, 3.44, B - .62, -slope);
      for (let i = 0; i < w * 2.4; i++) { const l = .12 + rnd() * .38; rod('ice', .022, l, x0 + rnd() * w, 3.02 - l / 2, B - 1.4, { r2: .004, rx: Math.PI, seg: 5 }); } } }

  // ---------- the workshop: eight benches ----------
  const stations = [];
  const TRADES = ['mine', 'forge', 'saw', 'type', 'sort', 'scout'];
  const toolSets = [], benchMats = {};
  let n = 0;
  function makeBench(x, z, to, yard) {
    const i = n++;
    at(x, 0, z, 0, () => {
      for (const [k, d] of [[-1, .24], [0, .25], [1, .24]]) box('wood', 1.86 + rnd() * .16, .085, d, (rnd() - .5) * .07, .86 + (rnd() - .5) * .008, k * .253, { ry: (rnd() - .5) * .016, c: [0xe8dccb, 0xcfc2b0, 0xd8cab6][(k + 1 + i) % 3] }); // three rough planks
      for (const [a, b] of [[-.8, -.3], [.8, -.3], [-.8, .3], [.8, .3]]) log(a * 1.06, .0, b * 1.12, a * .97, .82, b * .8, .055, { seg: 7 });
      for (const a of [-.8, .8]) log(a, .74, -.36, a, .74, .36, .05, { seg: 7 }); log(-.86, .27, 0, .86, .27, 0, .045, { seg: 7 }); box('wood', 1.55, .035, .4, 0, .325, 0, { c: 0x9a8f82 });
      box('wood', .3, .17, .02, -.68, .72, .385, { c: 0xffffff, rz: .05 });             // number board
      // clutter under the bench
      box('wood', .42, .3, .34, .5, .5, 0, { c: 0xb0a490, ry: .2 }); rod('paint', .12, .24, -.15, .46, .05, { r2: .14, c: 0x55534c, open: true }); rod('paint', .1, .2, .12, .44, -.1, { c: 0x5a4030 });
    });
    // hanging screen behind the worker, facing us
    const sz = z - 1.22, sy = yard ? 2.3 : 2.42; if (yard) at(x, 0, sz - .2, 0, () => { for (const s of [-.95, .95]) log(s, -.2, 0, s * .98, 3.3, 0, .07, { seg: 7 }); log(-1.15, 3.2, 0, 1.15, 3.24, 0, .07, { seg: 7 }); drift(2.2, .3, 0, 3.27, 0, .14); });
    at(x, 0, sz, 0, () => {
      // the picture sits in a wooden case with riveted corners and hangs on two wire ropes
      box('wood', 1.5, .95, .2, 0, sy, -.115, { c: 0x9a8a78 }); for (const s of [-1, 1]) { box('wood', 1.66, .115, .27, 0, sy + s * .47, -.1, { c: 0xd2c2ac }); box('wood', .115, .86, .27, s * .745, sy, -.1, { c: 0xc4b49e }); }
      for (const a of [-1, 1]) for (const b of [-1, 1]) { box('steel', .22, .13, .012, a * .73, sy + b * .465, .038, { c: 0x5c4a3e }); box('steel', .12, .24, .012, a * .765, sy + b * .42, .036, { c: 0x5c4a3e }); for (const [u, w] of [[.0, .0], [-.07, .0], [.03, -.09]]) ball('steel', .014, a * (.755 + u), sy + b * (.465 + w), .045, { c: 0x9a8a7a, seg: 5 }); }
      for (const s of [-.62, .62]) { rod('paint', .017, H - sy - .62, s, (H + sy + .4) / 2, -.1, { c: 0x4a443c, seg: 5 }); box('steel', .07, .1, .05, s, sy + .56, -.1, { c: 0x4c4038 }); }
      rod('paint', .012, .55, .5, sy + .72, -.16, { c: 0x17150f, rz: .5, seg: 5 }); ball('paint', .035, .66, sy - .47, .05, { c: 0xa02418, seg: 8 });
    });
    const canvas = document.createElement('canvas'); canvas.width = 640; canvas.height = 384;
    const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.38, .828), new THREE.MeshBasicMaterial({ map, toneMapped: false })); screen.position.set(x, sy, sz + .002); to.add(screen);
    // one table-top set per trade; only the right one is shown
    const sets = {};
    for (const t of TRADES) { const g = bench(t); g.position.set(x, 0, z); g.visible = false; to.add(g); sets[t] = g; }
    toolSets.push(sets);
    stations.push({ i, x, z, spot: new THREE.Vector3(x, .08, z - .62), side: new THREE.Vector3(x + .9, .08, z - 1.0), yaw: 0, canvas, map, screen, sets, yard: !!yard, row: z < 0 ? 0 : 1 });
  }
  for (const z of [-3.05, 2.35]) for (const x of [-5.1, -1.75, 1.75, 5.1]) makeBench(x, z, group);

  // small detailed sets for the bench tops (not merged: they switch on and off)
  function bench(trade) {
    const g = new THREE.Group(), y = .905;
    const add = (geo, color, x, yy, z, o = {}) => { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: o.r ?? .6, metalness: o.m ?? 0, emissive: o.e ?? 0, emissiveIntensity: o.ei ?? 1 })); m.position.set(x, yy, z); m.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
    const Bx = (w, h, d) => new THREE.BoxGeometry(w, h, d), Cy = (a, b, h, s = 14) => new THREE.CylinderGeometry(a, b, h, s);
    const lift = { mine: .26, forge: .2, saw: .2, type: .2 }[trade], back = trade === 'mine' ? -.85 : trade === 'type' ? -.5 : -.62;
    if (lift) { for (let i = 0; i < 5; i++) add(Bx(1.15, .05, .15), 0x7a5a40, 0, .08 + lift - .025, back - .32 + i * .16, { r: .9 }); for (const s of [-.5, .5]) add(Bx(.08, lift - .05, .76), 0x5a4230, s, .08 + (lift - .05) / 2, back, { r: .9 }); }
    if (trade === 'type') { add(Cy(.19, .19, .05), 0x6b4c34, 0, .08 + lift + .425, back, { r: .8 }); for (let i = 0; i < 3; i++) add(Cy(.018, .022, .4, 6), 0x55402e, Math.cos(i * 2.1) * .12, .08 + lift + .2, back + Math.sin(i * 2.1) * .12); }
    if (trade === 'forge') {
      add(Bx(.36, .1, .2), 0x44454d, 0, y + .05, 0, { m: .8, r: .4 }); add(Bx(.18, .12, .15), 0x3a3b42, 0, y + .15, 0, { m: .8, r: .4 }); add(Bx(.5, .1, .2), 0x5a5b63, 0, y + .26, 0, { m: .9, r: .3 });
      const horn = add(Cy(.0, .08, .28), 0x5a5b63, .38, y + .26, 0, { m: .9, r: .3, rz: -Math.PI / 2 }); horn.scale.z = 1.1;
      add(Bx(.26, .03, .06), 0xff7a2a, -.05, y + .325, .02, { e: 0xff5a10, ei: 2.4 });
      add(Cy(.17, .14, .2), 0x2a2523, -.68, y + .1, .06, { m: .5 }); for (let i = 0; i < 9; i++) add(new THREE.DodecahedronGeometry(.045 + rnd() * .03), 0x3a1a0c, -.68 + (rnd() - .5) * .2, y + .2, .06 + (rnd() - .5) * .2, { e: 0xff4a08, ei: .6 + rnd() * 2 });
      add(Bx(.3, .02, .05), 0x8a8a92, .68, y + .02, .15, { m: .8, ry: .4 });
    } else if (trade === 'saw') {
      add(Cy(.12, .125, 1.0, 18), 0x7a5638, .1, y + .13, 0, { rz: Math.PI / 2 }); add(Cy(.115, .115, .01, 18), 0xd9b48a, .605, y + .13, 0, { rz: Math.PI / 2 });
      for (const s of [-.3, .5]) { add(Bx(.05, .3, .05), 0x756a5e, s, y + .1, .1, { rx: .6 }); add(Bx(.05, .3, .05), 0x756a5e, s, y + .1, -.1, { rx: -.6 }); }
      for (let i = 0; i < 26; i++) add(Bx(.03, .006, .02), 0xe0bd8e, (rnd() - .5) * 1.0, y + .004, .1 + rnd() * .22, { ry: rnd() * 3 });
      for (let i = 0; i < 3; i++) add(Bx(.4, .03, .1), 0xb98f66, -.66, y + .02 + i * .032, 0, { ry: (rnd() - .5) * .2 });
    } else if (trade === 'type') {
      add(Bx(.42, .1, .34), 0x26303a, 0, y + .05, .02, { m: .3 }); add(Bx(.4, .12, .16), 0x2e3a46, 0, y + .13, .12, { m: .3 }); add(Cy(.035, .035, .46), 0x15161a, 0, y + .22, .1, { rz: Math.PI / 2 });
      add(Bx(.24, .2, .004), 0xc4bba8, 0, y + .32, .13, { rx: .15, r: 1 }); for (let r = 0; r < 3; r++) for (let k = 0; k < 9; k++) add(Cy(.012, .012, .012, 6), 0xd8d2c4, (k - 4) * .038, y + .1 - r * .012 + .012, -.03 - r * .045);
      for (let i = 0; i < 12; i++) add(Bx(.23, .006, .31), 0xb9b09c, .6 + (rnd() - .5) * .02, y + .004 + i * .0065, 0, { ry: (rnd() - .5) * .12, r: 1 }); add(Cy(.045, .04, .1), 0xb9b4a8, -.6, y + .05, .1);
    } else if (trade === 'sort') {
      for (let k = 0; k < 5; k++) { const h = 5 + Math.floor(rnd() * 16), x = -.72 + k * .36; for (let i = 0; i < h; i++) add(Bx(.22, .008, .3), i % 5 ? 0xb8af9a : [0xb55a3a, 0x4a6a8a, 0x8a7a3a][i % 3], x + (rnd() - .5) * .02, y + .006 + i * .0085, (rnd() - .5) * .03, { ry: (rnd() - .5) * .16, r: 1 }); }
      add(Bx(.3, .14, .4), 0x8a6a48, .78, y + .07, .04, {});
    } else if (trade === 'scout') {
      add(Bx(1.0, .006, .56), 0x8a7650, -.1, y + .004, .02, { r: 1 }); for (let i = 0; i < 14; i++) add(Bx(.04 + rnd() * .18, .002, .008), 0x7a5a38, -.1 + (rnd() - .5) * .8, y + .009, (rnd() - .5) * .44, { ry: rnd() * 3 }); for (let i = 0; i < 5; i++) add(new THREE.SphereGeometry(.014, 8, 6), 0xd23a20, -.1 + (rnd() - .5) * .7, y + .03, (rnd() - .5) * .4);
      for (let i = 0; i < 4; i++) add(Bx(.2, .04, .28), [0x6a2a22, 0x2a4a5a, 0x4a4a2a, 0x5a3a4a][i], .66, y + .022 + i * .042, 0, { ry: (rnd() - .5) * .5 }); add(Cy(.02, .028, .2), 0xb08a4a, -.72, y + .1, .1, { m: .7, r: .3, rz: .9 });
    } else {
      for (let i = 0; i < 16; i++) { const r = .07 + rnd() * .13; const rock = new THREE.IcosahedronGeometry(r, 1), rp = rock.attributes.position; for (let k = 0; k < rp.count; k++) { const a = rp.getX(k) / r, b = rp.getY(k) / r, c = rp.getZ(k) / r, f = .82 + .3 * Math.sin(a * 5 + i * 3) * Math.cos(b * 4 + i) * Math.sin(c * 6 + i * 2); rp.setXYZ(k, a * r * f * 1.1, b * r * f * .85, c * r * f); } rock.computeVertexNormals(); const m = add(rock, [0x34333d, 0x3d3a42, 0x2c2d36][i % 3], (rnd() - .5) * 1.0, y + r * .6, (rnd() - .5) * .4, { r: .95, ry: rnd() * 6 }); m.material.flatShading = true; if (i % 3 === 0) add(new THREE.OctahedronGeometry(.05), 0xff9a40, m.position.x + .06, m.position.y + r * .55, m.position.z + .05, { e: 0xff6a10, ei: .9 }); }
    }
    // one mesh per kind of surface: a bench top is two or three draw calls instead of thirty
    const by = {};
    for (const m of g.children) {
      const k = m.material, e = k.emissive.getHex(), name = e ? `glow${e}_${Math.round(k.emissiveIntensity * 2) / 2}` : k.metalness > .25 ? 'metal' : 'dull';
      m.updateMatrix(); const q = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry; if (k.flatShading) q.computeVertexNormals(); q.applyMatrix4(m.matrix); q.deleteAttribute('uv');
      const c = new Float32Array(q.attributes.position.count * 3); for (let i = 0; i < c.length; i += 3) k.color.toArray(c, i); q.setAttribute('color', new THREE.BufferAttribute(c, 3));
      benchMats[name] ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: name === 'metal' ? .38 : name === 'dull' ? .85 : .6, metalness: name === 'metal' ? .7 : 0, emissive: e, emissiveIntensity: Math.round(k.emissiveIntensity * 2) / 2 });
      (by[name] ||= []).push(q);
    }
    g.clear(); for (const [name, list] of Object.entries(by)) { const m = new THREE.Mesh(mergeGeometries(list), benchMats[name]); m.castShadow = m.receiveShadow = true; g.add(m); }
    return g;
  }

  // ---------- mess hall ----------
  const meals = [];
  at(-10.4, 0, 2.5, 0, () => {
    for (const z of [-1.05, 1.15]) {
      box('wood', 4.6, .07, .74, 0, .77, z, { c: 0xd6c8b4 }); for (const s of [-2, 0, 2]) box('wood', .1, .74, .6, s, .38, z, { c: 0x9a8f84 });
      for (const b of [-.62, .62]) { box('wood', 4.4, .06, .28, 0, .43, z + b, { c: 0xb8ab9a }); for (const s of [-1.9, 1.9]) box('wood', .08, .4, .24, s, .2, z + b, { c: 0x9a8f84 }); }
      for (let i = 0; i < 5; i++) { rod('steel', .055, .06, -1.8 + i * .9, .84, z + (i % 2 ? .16 : -.16), { r2: .1, c: 0x9a9aa2, open: true }); rod('steel', .035, .09, -1.55 + i * .9, .855, z + .05, { c: 0x86868e }); }
    }
  });
  for (const [z, face] of [[.83, 0], [3.03, 0]]) for (const x of [-12, -10.9, -9.8, -8.7]) meals.push({ p: new THREE.Vector3(x, .02, z), yaw: face });
  at(-13.1, 0, -.2, 0, () => { // stove with the soup
    box('concrete', 1.1, .8, .8, 0, .4, 0, { c: 0xd8cfc2 }); box('glow', .4, .22, .02, 0, .34, .41, { c: 0xff6a1a }); for (const s of [-.12, 0, .12]) rod('steel', .012, .24, s, .34, .43, { c: 0x222222, seg: 5 });
    rod('steel', .34, .46, 0, 1.03, 0, { c: 0x5e5e66, seg: 20 }); rod('paint', .31, .02, 0, 1.22, 0, { c: 0x8a4a1c, seg: 20 }); rod('steel', .016, .7, .16, 1.42, .05, { rz: -.35, c: 0x9a9aa2 }); rod('paint', .09, 3.6, -.4, 2.6, -.25, { c: 0x3a322c });
  });
  for (const y of [1.5, 1.95]) { box('wood', 2.4, .05, .3, -9.3, y, MESSZ + .25, { c: 0xb8ab9a }); for (let i = 0; i < 9; i++) rod(i % 3 ? 'steel' : 'paint', .06 + rnd() * .03, .14 + rnd() * .1, -10.3 + i * .25, y + .11, MESSZ + .25, { c: [0x77766f, 0x5a3626, 0x6a6a66][i % 3] }); }

  // ---------- bunks ----------
  const bunks = [];
  const rag = (w, d, x, y, z, h, c, ry, fold) => { const g = new THREE.PlaneGeometry(w, d, 14, 18); g.rotateX(-Math.PI / 2); const p = g.attributes.position, o = rnd() * 9; for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getZ(i), e = Math.min(1, (w / 2 - Math.abs(a)) * 9) * Math.min(1, (d / 2 - Math.abs(b)) * 9); p.setXYZ(i, a + .03 * Math.sin(b * 8 + o), h * Math.sqrt(Math.max(0, e)) * .7 + fold * Math.abs(Math.sin(a * 6 + b * 4 + o) * Math.cos(b * 7 - a * 3 + o)) * e, b + .03 * Math.sin(a * 9 + o)); } g.computeVertexNormals(); put('cloth', g, x, y, z, 0, ry, 0, c); };
  // nary: two tiers of bare planks on log posts, one long platform with a board between every two places
  for (let i = 0; i < 4; i++) at(-13 + i * 1.62, .12, -4.35, 0, () => {
    for (const [a, b] of [[-.62, -1.0], [.62, -1.0], [-.62, 1.0], [.62, 1.0]]) log(a, -.1, b, a, b > 0 ? 2.15 : 2.05, b, .062, { seg: 8 });
    for (const y of [.42, 1.42]) { for (const b of [-1, 1]) log(-.8, y - .06, b, .8, y - .06, b, .05, { seg: 7 }); for (let k = 0; k < 6; k++) box('wood', .225, .04, 2.04 + rnd() * .08, -.585 + k * .234, y + .02, 0, { c: [0xd8ccba, 0xb4a898, 0xc6baa8][Math.floor(rnd() * 3)] });
      rag(.86, 1.86, 0, y + .035, .02, .1, 0x7d7258, (rnd() - .5) * .06, .02); rag(1.0, 1.15 + rnd() * .3, .03, y + .06, .36, .17, [0x55544e, 0x5e5140, 0x4a4e50, 0x584c3c][(i + (y > 1 ? 2 : 0)) % 4], (rnd() - .5) * .3, .06); rag(.5, .3, 0, y + .1, -.76, .12, 0x9a907a, (rnd() - .5) * .5, .02); }
    if (i < 3) for (const y of [.62, 1.62]) box('wood', .04, .34, 1.9, .81, y, 0, { c: 0xa89c8c }); box('wood', .24, .26, .03, -.62, 1.78, 1.07, { c: 0xd6cab6 });
    if (i % 2 === 0) { for (const a of [.3, .56]) log(a, 0, 1.32, a, 1.6, 1.08, .028, { seg: 6 }); for (let k = 0; k < 4; k++) log(.26, .35 + k * .34, 1.27 - k * .05, .6, .35 + k * .34, 1.27 - k * .05, .02, { seg: 5 }); }
    bunks.push({ p: new THREE.Vector3(-13 + i * 1.62, 1.7, -4.35), yaw: 0, stand: new THREE.Vector3(-13 + i * 1.62, .12, -2.6) });
  });

  // the barrel stove: an oil drum on bricks, a tin pipe out through the wall, foot-cloths drying on a wire
  at(-13.05, .12, -1.75, 0, () => {
    for (const a of [-.22, .22]) box('concrete', .16, .16, .44, a, .08, 0, { c: 0xa89a90 }); rod('paint', .29, .8, 0, .47, 0, { rz: Math.PI / 2, c: 0x4a2c1e, seg: 18 }); for (const a of [-.3, 0, .3]) rod('paint', .302, .03, a, .47, 0, { rz: Math.PI / 2, c: 0x33221a, seg: 18 }); rod('glow', .11, .02, .405, .43, .02, { rz: Math.PI / 2, c: 0xff6418, seg: 12 }); box('paint', .02, .2, .05, .42, .47, .16, { c: 0x1c1612 });
    rod('paint', .07, 2.9, -.2, 2.15, 0, { c: 0x3a2c22 }); rod('paint', .19, .24, .16, .86, 0, { r2: .16, c: 0x5a564c, seg: 14 });
  });
  rod('steel', .006, 5.4, -10.5, 2.28, -1.5, { rz: Math.PI / 2, c: 0x55504a, seg: 4 }); for (let i = 0; i < 9; i++) box('cloth', .2 + rnd() * .14, .3 + rnd() * .25, .012, -12.4 + i * .52, 2.1 - rnd() * .06, -1.5, { c: [0x6a6456, 0x57503f, 0x77705f][i % 3], rz: (rnd() - .5) * .12 });
  for (let i = 0; i < 16; i++) log(-11.95 + (i % 6) * .15 + (i > 11 ? .16 : i > 5 ? .07 : 0), .2 + Math.floor(i / 6) * .13, -1.55, -11.95 + (i % 6) * .15 + (i > 11 ? .16 : i > 5 ? .07 : 0), .2 + Math.floor(i / 6) * .13, -2.02, .068, { seg: 7 });

  // ---------- guard office ----------
  at(10.6, .1, -3.2, 0, () => {
    box('wood', 2.0, .07, .9, 0, .78, .3, { c: 0xc0aa92 }); box('wood', .5, .74, .8, -.7, .38, .3, { c: 0x9a8874 }); box('wood', .5, .74, .8, .7, .38, .3, { c: 0x9a8874 });
    rod('paint', .06, .02, -.6, .83, .3, { c: 0x223322 }); rod('steel', .012, .34, -.6, .99, .3, { c: 0xb08a4a }); rod('paint', .06, .1, -.6, 1.18, .3, { r2: .13, c: 0x3c4a3c }); rod('glow', .1, .01, -.6, 1.13, .3, { c: 0xffdf9a });
    for (let i = 0; i < 9; i++) box('cloth', .22, .012, .3, .3 + (rnd() - .5) * .05, .825 + i * .013, .3, { c: 0xb0a792, ry: (rnd() - .5) * .3 }); box('paint', .24, .09, .18, -.15, .86, .2, { c: 0x16161a }); rod('paint', .03, .24, -.15, .93, .2, { rz: Math.PI / 2, c: 0x101013 });
    box('wood', .5, .06, .5, 0, .46, -.55, { c: 0x9a8874 }); box('wood', .5, .6, .06, 0, .78, -.8, { c: 0x9a8874 }); for (const [a, b] of [[-.2, -.75], [.2, -.75], [-.2, -.35], [.2, -.35]]) box('wood', .05, .44, .05, a, .23, b, { c: 0x8a7a68 });
    for (let i = 0; i < 3; i++) { box('wood', .52, 1.35, .6, 1.9 + i * .56, .68, -1.75, { c: 0xa89a86 }); for (const y of [.25, .7, 1.12]) box('steel', .16, .025, .03, 1.9 + i * .56, y, -1.43, { c: 0xaaaaaa }); }
    box('cloth', 1.62, 1.05, .03, -.1, 1.75, -2.14, { c: 0xcbb98c }); box('wood', 1.7, .07, .05, -.1, 2.3, -2.13, { c: 0x8a7a68 }); box('wood', 1.7, .07, .05, -.1, 1.2, -2.13, { c: 0x8a7a68 });
    for (let i = 0; i < 18; i++) box('cloth', .1 + rnd() * .5, .012, .01, -.1 + (rnd() - .5) * 1.0, 1.3 + rnd() * .9, -2.12, { c: 0x8a5a3a, rz: rnd() * 3 }); for (let i = 0; i < 6; i++) ball('paint', .025, -.1 + (rnd() - .5) * 1.3, 1.35 + rnd() * .8, -2.1, { c: 0xc8321a, seg: 6 });
    rod('paint', .3, .9, -2.9, .5, -1.5, { c: 0x4a2f22, seg: 16 }); box('glow', .22, .14, .02, -2.9, .42, -1.2, { c: 0xff6a1a }); rod('paint', .075, 3.2, -2.9, 2.5, -1.5, { c: 0x3a2c22 });
  });
  const office = [{ p: new THREE.Vector3(9.6, .13, -1.9), yaw: 2.6 }, { p: new THREE.Vector3(10.9, .13, -1.75), yaw: 3.1 }, { p: new THREE.Vector3(12.2, .13, -1.9), yaw: 3.5 }];

  // ---------- the cooler: three frozen cells ----------
  const cells = [];
  for (let i = 0; i < 3; i++) {
    const x = 8.35 + i * 2.25;
    at(x, 0, 3.6, 0, () => {
      for (let k = 0; k <= 9; k++) rod('steel', .018, 2.3, -1.05 + k * .233, 1.15, 1.35, { c: 0x6a5a50, seg: 6 });
      for (const y of [.12, 1.2, 2.28]) box('steel', 2.2, .05, .05, 0, y, 1.35, { c: 0x5c4e46 });
      if (i) box('wood', .1, 2.35, 3.2, -1.12, 1.17, -.2, { c: 0xb4bac0, along: 'down' });
      box('wood', .55, .07, 1.7, -.72, .45, -.7, { c: 0x8a8590 }); box('ice', 2.1, .03, 3.1, 0, .1, -.2, { c: 0xffffff });
      for (let k = 0; k < 11; k++) rod('ice', .03 + rnd() * .02, .15 + rnd() * .4, -1 + rnd() * 2, 2.2 - .1, 1.33, { r2: .004, rx: Math.PI, c: 0xffffff, seg: 6 });
      drift(1.9, .7, .1, .1, -1.35, .35); drift(1.0, .9, .6, .1, .8, .2);
    });
    cells.push({ p: new THREE.Vector3(x + .1, .1, 3.75), yaw: 0 });
  }

  // ---------- lamps ----------
  const lampSpots = [];
  const lamp = (x, y, z, c = 0xffd08a) => { rod('steel', .01, H - y + .1, x, (H + y) / 2 + .05, z, { c: 0x333338, seg: 5 }); rod('paint', .035, .1, x, y + .06, z, { c: 0x1c1815, seg: 8 }); ball('glow', .06, x, y - .05, z, { sy: 1.25, c }); lampSpots.push(new THREE.Vector3(x, y - .1, z)); };
  for (const x of [-3.45, 3.45]) for (const z of [-2.6, 2.75]) lamp(x, 2.72, z);
  lamp(-10.4, 2.5, 2.5); lamp(10.2, 2.4, -2.7); lamp(-10.5, 2.4, -3.0, 0xffb060); lamp(10.6, 2.6, 2.6, 0x9fd0ff);

  // ---------- yard ----------
  // the raked strip and the burial ground are levelled; everything else rolls a little
  const ROW = { x: 5.1, z: 19.1, step: 1.42, per: 12, deep: 3.5 };
  const flat = (x, z, h) => { const e = (v, a, b, m) => Math.max(0, Math.min(1, Math.min(v - a, b - v) / m)), k = Math.max(e(x, 1.5, 28.5, 2.2) * e(z, 14.6, 37, 1.6), Math.abs(x) < 24.6 && Math.abs(z) < 18.4 && (Math.abs(x) > 19 || Math.abs(z) > 13.6) ? 1 : 0); return h * (1 - k) + .02 * k; };
  const ground = new THREE.PlaneGeometry(190, 190, 150, 150); ground.rotateX(-Math.PI / 2);
  { const p = ground.attributes.position, uv = ground.attributes.uv, c = new Float32Array(p.count * 3).fill(1);
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), d = Math.max(Math.abs(x) - 21, Math.abs(z) - 15.5, 0), near = Math.max(Math.abs(x) - 14.6, Math.abs(z) - 6.2); let h = -.02 + .1 * Math.sin(x * .7 + z * .3) * Math.cos(z * .55) * Math.min(1, Math.max(0, near) * .5); h += Math.max(0, .5 - Math.abs(near - .5)) * .5 * (.6 + .4 * Math.sin(x * 1.7 + z)); if (Math.abs(x) < 2.4 && z > 5) h = -.03; h += Math.min(d, 26) * .1 * (.6 + .5 * Math.sin(x * .11 + 1.3) * Math.cos(z * .13)); p.setY(i, flat(x, z, h)); uv.setXY(i, x / 7, z / 7); }
    ground.setAttribute('color', new THREE.BufferAttribute(c, 3)); ground.computeVertexNormals(); }
  const yard = new THREE.Mesh(ground, M.snow); yard.receiveShadow = true; group.add(yard);
  // trampled paths
  const fade = document.createElement('canvas'); fade.width = fade.height = 128; { const c = fade.getContext('2d'), im = c.createImageData(128, 128); for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { const e = Math.min(x, 127 - x) / 30 + (Math.sin(y * .5) + Math.sin(y * .23 + 2) + Math.sin(x * .7 + y * .9)) * .12, v = Math.max(0, Math.min(1, e)) * Math.min(1, Math.min(y, 127 - y) / 9); im.data.set([v * 175, v * 175, v * 175, 255], (y * 128 + x) * 4); } c.putImageData(im, 0, 0); }
  const alpha = new THREE.CanvasTexture(fade), pathMap = tex('path', true), pathN = tex('path_n');
  const trail = (w, len, x, z, ry = 0, y = .045) => { const g = new THREE.PlaneGeometry(w, len, 1, 1); g.rotateX(-Math.PI / 2); const m1 = pathMap.clone(), n1 = pathN.clone(); for (const t of [m1, n1]) { t.repeat.set(w / 3, len / 3); t.needsUpdate = true; } const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: m1, normalMap: n1, alphaMap: alpha, transparent: true, roughness: .75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = true; group.add(m); };
  trail(3.6, 11.5, 0, 11, 0); trail(2.2, 40, 0, 8.3, Math.PI / 2, .055); trail(2.2, 40, 0, -8.6, Math.PI / 2, .055); trail(2.2, 20, -17.4, 0, 0, .05); trail(2.2, 20, 17.4, 0, 0, .05); trail(1.9, 21, 11.5, 21.6, Math.PI / 2, .05); trail(2.2, 24, 14.8, 29.3, Math.PI / 2, .05); trail(2.0, 12, 14.8, 25.4, 0, .055); trail(3.2, 7, 0, 19.2, 0, .055);

  // wire: raw wooden posts with an arm bent inwards, seven strands, a loose coil; a second row outside, and raked snow between them that keeps every footprint
  const X = 20.5, Z = 14.8, X2 = 22.9, Z2 = 17.1, wires = [];
  const pole = (x, z, out, tall) => { const lean = (rnd() - .5) * .09, sx = Math.sin(out), sz = Math.cos(out); log(x, -.4, z, x + lean, tall, z + lean * .6, .085, { r2: .07, seg: 7 }); log(x + lean, tall - .12, z, x + lean - sx * .62, tall + .34, z - sz * .62, .045, { seg: 6 }); drift(.26, .26, x + lean, tall - .02, z, .14); };
  const side = (x0, z0, x1, z1, out, gate, tall = 2.85) => { const len = Math.hypot(x1 - x0, z1 - z0), k = Math.round(len / 2.6), sx = Math.sin(out), sz = Math.cos(out); for (let i = 0; i <= k; i++) { const x = x0 + (x1 - x0) * i / k, z = z0 + (z1 - z0) * i / k; if (gate && Math.abs(x) < 2.6) continue; pole(x, z, out, tall); }
    const run = (a, b) => { const n = Math.max(1, Math.round(len * (b - a) / 2.6)), P = t => [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t];
      const strand = (y, inn, sag) => { let q = null; for (let i = 0; i <= n * 4; i++) { const t = a + (b - a) * i / (n * 4), [x, z] = P(t), u = (i % 4) / 4, w = [x - sx * inn, y - sag * Math.sin(u * Math.PI) + (i % 4 ? 0 : (rnd() - .5) * .04), z - sz * inn]; if (q) wires.push(...q, ...w); q = w; } };
      for (const y of [.3, .66, 1.02, 1.38, 1.74, 2.1, 2.46]) strand(y, 0, .035); strand(tall + .08, .22, .05); strand(tall + .3, .56, .05);
      // barbs
      const L = len * (b - a); for (let i = 0; i < L * 3.2; i++) { const [x, z] = P(a + (b - a) * rnd()), y = [.66, 1.02, 1.38, 1.74, 2.1, 2.46][Math.floor(rnd() * 6)], d = .055; wires.push(x - d, y - d, z - d, x + d, y + d, z + d, x + d, y - d, z - d, x - d, y + d, z + d); } };
    if (gate) { run(0, .5 - 2.6 / len); run(.5 + 2.6 / len, 1); } else run(0, 1); };
  side(-X, -Z, X, -Z, Math.PI); side(-X, Z, X, Z, 0, true); side(-X, -Z, -X, Z, -Math.PI / 2); side(X, -Z, X, Z, Math.PI / 2);
  side(-X2, -Z2, X2, -Z2, Math.PI, false, 2.5); side(-X2, Z2, X2, Z2, 0, true, 2.5); side(-X2, -Z2, -X2, Z2, -Math.PI / 2, false, 2.5); side(X2, -Z2, X2, Z2, Math.PI / 2, false, 2.5);
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3)); const wire = new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x3a3634, transparent: true, opacity: .8 })); group.add(wire);
  { const rake = (w, d, x, z, ry) => { const n = 30, m = Math.max(2, Math.round(w / 2)), g = new THREE.PlaneGeometry(w, d, m, n); g.rotateX(-Math.PI / 2); const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const c = p.getZ(i), e = Math.min(1, (d / 2 - Math.abs(c)) * 6); p.setY(i, (.045 + .05 * (Math.round((c + d / 2) / d * n) % 2) + .012 * Math.sin(p.getX(i) * 1.1 + c * 2)) * e); uv.setXY(i, p.getX(i) / 6, c / 6); } g.computeVertexNormals(); put('snow', g, x, .03, z, 0, ry, 0, 0xc9c6c2); };
    const mx = (X + X2) / 2, mz = (Z + Z2) / 2, w = 1.75; rake(mx * 2 + w, w, 0, -mz, 0); for (const q of [-1, 1]) { rake(mx - 2.7 + w / 2, w, q * (mx + 2.7 + w / 2) / 2, mz, 0); rake(mz * 2 - w, w, q * mx, 0, Math.PI / 2); }
    for (let i = 0; i < 7; i++) { const q = i < 4 ? [-15 + i * 9 + (i > 1 ? 4 : 0), mz + .75] : [[-mx - .75, -6], [mx + .75, 3], [-mx - .75, 7]][i - 4]; log(q[0], -.2, q[1], q[0], .8, q[1], .035, { seg: 6 }); box('wood', .46, .26, .03, q[0], .8, q[1] + .04, { c: 0xffffff, rz: (rnd() - .5) * .2 }); box('paint', .36, .035, .012, q[0], .8, q[1] + .062, { c: 0x8a1f14 }); } }
  // gate with the sign
  for (const s of [-1, 1]) { log(s * 2.6, -.4, Z, s * 2.6, 4.75, Z, .19, { r2: .16, seg: 11 }); log(s * 3.9, -.2, Z, s * 2.65, 2.6, Z, .09); drift(.5, .5, s * 2.6, 4.72, Z, .22); log(s * 2.7, 0, Z2, s * 2.7, 2.7, Z2, .12); box('wood', 1.5, .1, .1, s * 3.6, 1.5, Z + 1.2, { ry: s * 1.05, c: 0x9a8f84 }); for (let k = 0; k < 6; k++) box('wood', .14, 2.3, .06, s * (2.55 + k * .27), 1.3, Z + .25 + k * .47, { ry: s * -1.05 + Math.PI / 2, c: 0x9a8270 }); }
  log(-3.3, 4.32, Z, 3.3, 4.36, Z, .15, { seg: 11 }); log(-3.0, 3.1, Z, 3.0, 3.06, Z, .09); drift(6.4, .42, 0, 4.42, Z, .3); for (const q of [-1.9, 0, 1.9]) log(q, 4.3, Z, q * .98, 3.1, Z, .05, { seg: 6 });
  const sign = document.createElement('canvas'); sign.width = 1024; sign.height = 200; const signMap = new THREE.CanvasTexture(sign); signMap.colorSpace = THREE.SRGBColorSpace;
  let signText = 'THE GULAG'; const paintSign = () => { // four planks and a brush: letters a little uneven, paint run and worn
    const c = sign.getContext('2d'), r = mulberry(31); for (let p = 0; p < 4; p++) { const y = p * 50, g = 92 + r() * 34; c.fillStyle = `rgb(${g | 0},${g * .9 | 0},${g * .78 | 0})`; c.fillRect(0, y, 1024, 50); for (let i = 0; i < 150; i++) { c.fillStyle = r() > .5 ? 'rgba(40,30,22,.22)' : 'rgba(200,188,165,.13)'; c.fillRect(r() * 1024, y + r() * 50, 80 + r() * 300, 1 + r()); } c.fillStyle = 'rgba(14,10,8,.85)'; c.fillRect(0, y, 1024, 3); }
    c.font = '700 150px Oswald, "Arial Narrow", Impact, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'middle'; const t = signText, gap = 14; let size = 150, w = 0; while (size > 40) { c.font = `700 ${size}px Oswald, "Arial Narrow", Impact, sans-serif`; w = 0; for (const q of t) w += c.measureText(q).width + gap; if (w < 950) break; size -= 8; } w = 0; for (const q of t) w += c.measureText(q).width + gap; let x = 512 - w / 2;
    for (const q of t) { const m = c.measureText(q).width; c.save(); c.translate(x + m / 2, 108 + (r() - .5) * 7); c.rotate((r() - .5) * .035); c.fillStyle = '#e6e0d0'; c.fillText(q, -m / 2, 0); if (q !== ' ') for (let k = 0; k < 2; k++) if (r() > .45) c.fillRect((r() - .5) * m * .7, 48, 3, 12 + r() * 26); c.restore(); x += m + gap; }
    for (let i = 0; i < 700; i++) { c.fillStyle = `rgba(${90 + r() * 40 | 0},${78 + r() * 30 | 0},62,${.25 + r() * .5})`; c.fillRect(r() * 1024, r() * 200, 2 + r() * 22, 1 + r() * 2); } for (const X of [30, 512, 994]) for (let p = 0; p < 4; p++) { c.fillStyle = '#1c120c'; c.beginPath(); c.arc(X, p * 50 + 26, 4, 0, 7); c.fill(); } signMap.needsUpdate = true; };
  paintSign(); document.fonts?.load?.('700 150px Oswald').then(paintSign).catch(() => {});
  for (const f of [0, Math.PI]) { const b = new THREE.Mesh(new THREE.BoxGeometry(4.3, .84, .08), [0, 0, 0, 0, 1, 0].map(k => k ? new THREE.MeshStandardMaterial({ map: signMap, roughness: .8, emissive: 0xffffff, emissiveMap: signMap, emissiveIntensity: .12 }) : new THREE.MeshStandardMaterial({ color: 0x4a4036 }))); b.position.set(0, 3.7, Z + (f ? -.17 : .17)); b.rotation.set(0, f, .012 * (f ? -1 : 1)); group.add(b); }

  // towers
  function tower(x, z, h, ry, big) {
    at(x, 0, z, ry, () => {
      const w = big ? 1.5 : 1.1; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) log(a * w * 1.12, -.3, b * w * 1.12, a * w * .92, h + .1, b * w * .92, .12, { r2: .1 });
      for (let k = 0; k < Math.floor(h / 2.2); k++) for (const b of [-1, 1]) { const L = Math.hypot(w * 1.9, 2.1); box('wood', L, .1, .06, 0, 1.2 + k * 2.2, b * w * .95, { rz: k % 2 ? .85 : -.85, c: 0xc4b8a8 }); box('wood', .06, .1, L, b * w * .95, 1.2 + k * 2.2, 0, { rx: k % 2 ? .85 : -.85, c: 0xc4b8a8 }); }
      box('wood', w * 2.3, .14, w * 2.3, 0, h, 0, { c: 0xd8ccba });
      for (const [a, b, r] of [[0, 1, 0], [0, -1, 0], [1, 0, 1], [-1, 0, 1]]) box('wood', r ? .08 : w * 2.3, .8, r ? w * 2.3 : .08, a * w * 1.12, h + .47, b * w * 1.12, { c: 0xd2c6b4 });
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box('wood', .11, 2.1, .11, a * w * 1.1, h + 1.1, b * w * 1.1, { c: 0x91867a });
      const g = new THREE.ConeGeometry(w * 2.05, 1.15, 4, 1); g.rotateY(Math.PI / 4); put('wood', g, 0, h + 2.65, 0, 0, 0, 0, 0x8a7f74); const s = new THREE.ConeGeometry(w * 2.02, 1.25, 12, 6), sp = s.attributes.position; for (let i = 0; i < sp.count; i++) { const a = Math.atan2(sp.getZ(i), sp.getX(i)), k = Math.min(1.28, 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)))) * .76; sp.setX(i, sp.getX(i) * k); sp.setZ(i, sp.getZ(i) * k); sp.setY(i, sp.getY(i) + .16 * Math.sin((sp.getY(i) + .62) * 2.4)); } s.computeVertexNormals(); put('snow', s, 0, h + 2.86, 0);
      for (let k = 0; k < h / .38; k++) box('wood', .5, .05, .05, 0, .3 + k * .38, w * 1.06, { c: 0x91867a }); for (const a of [-.25, .25]) box('wood', .05, h, .06, a, h / 2, w * 1.06, { c: 0x91867a });
      if (!big) ball('glow', .09, 0, h + 1.9, 0, { c: 0xffa040 });
    });
  }
  const TOWER = { x: 3.2, z: -11.4, h: 9 };
  tower(TOWER.x, TOWER.z, TOWER.h, 0, true); tower(-18.4, -12.8, 7.4, .5); tower(18.4, -12.8, 5.2, -.5); tower(-18.4, 12.6, 4.6, 2.6); tower(18.4, 12.6, 4.6, -2.6);
  // the great lamp in the tower (moves)
  const lampHead = new THREE.Group(), lampWest = new THREE.Group(); lampHead.position.set(TOWER.x, TOWER.h + 1.42, TOWER.z + 1.5); lampWest.position.set(-17.2, 8.75, -11.2); group.add(lampHead, lampWest); // two lamps: what one cannot see past the television, the other one can
  for (const head of [lampHead, lampWest]) { const steel = new THREE.MeshStandardMaterial({ color: 0x33343c, metalness: .8, roughness: .4 }), body = new THREE.Mesh(new THREE.CylinderGeometry(.34, .26, .42, 24), steel); body.rotation.x = Math.PI / 2; body.castShadow = true; head.add(body); const glass = new THREE.Mesh(new THREE.CircleGeometry(.31, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 5.4, 4.2), toneMapped: false })); glass.position.z = .22; head.add(glass); const rim = new THREE.Mesh(new THREE.TorusGeometry(.33, .035, 8, 24), steel); rim.position.z = .21; head.add(rim); }
  rod('steel', .05, 1.0, TOWER.x, TOWER.h + .7, TOWER.z + 1.5, { c: 0x33343c });

  // the parade ground: a short wall of logs by the fence. The corner next to it is the timber and ore yard
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z), PARADE = { wall: V3(6.2, 0, 14.05), man: V3(6.2, 0, 13.1), yard: V3(4.9, 0, 10.2) }, CORNER = V3(14.3, 0, 11.9);
  for (let k = 0; k < 8; k++) log(4.0 - rnd() * .15, .12 + k * .272, 14.05, 8.4 + rnd() * .15, .12 + k * .272, 14.05, .15); for (const q of [4.3, 6.2, 8.1]) for (const d of [-.24, .24]) post(q, 14.05 + d, 2.35, .08); drift(4.6, .62, 6.2, 2.16, 14.05, .32);
  const heap = (x, z, r, h, c, mat = 'earth') => { const g = new THREE.SphereGeometry(r, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getZ(i), q = p.getY(i) / r, n = 1 + .16 * Math.sin(a * 5.1 + x) * Math.cos(b * 4.3 + z) + .08 * Math.sin(a * 11 + b * 9); p.setXYZ(i, a * n, q * h * n - .03, b * n); uv.setXY(i, a / 1.8, b / 1.8); } g.computeVertexNormals(); put(mat, g, x, 0, z, 0, 0, 0, c); };
  const barrow = (x, z, ry, load) => at(x, .04, z, ry, () => { box('wood', .62, .05, .9, 0, .42, 0, { c: 0xc8bcaa }); for (const q of [-1, 1]) { box('wood', .04, .26, .92, q * .32, .53, 0, { rz: q * -.2, c: 0xb4a896 }); log(q * .24, .38, -1.35, q * .17, .36, .95, .032, { seg: 6 }); log(q * .25, 0, -.42, q * .25, .4, -.4, .03, { seg: 6 }); } box('wood', .6, .24, .04, 0, .53, .45, { c: 0xb4a896 }); rod('wood', .22, .07, 0, .22, .86, { rz: Math.PI / 2, c: 0x9a8f84, seg: 14 }); rod('steel', .226, .03, 0, .22, .86, { rz: Math.PI / 2, c: 0x4a4038, seg: 14 }); if (load) { const g = new THREE.SphereGeometry(.3, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2); g.scale(1, .8, 1.35); put('earth', g, 0, .5, 0, 0, 0, 0, load); } drift(.5, .5, 0, load ? .7 : .44, 0, .07); });
  heap(15.4, 12.4, 1.35, .95, 0xb8b0ae); heap(16.9, 11.3, .9, .6, 0xa8a2a4); drift(1.5, 1.1, 15.3, .74, 12.3, .16); barrow(13.4, 12.6, .9, 0xb8b0ae); barrow(13.1, 11.2, 2.4); barrow(9.6, 7.35, -1.2, 0xa8a2a4);
  // ---------- the long graves, beyond the single row: two filled, one half filled, one freshly dug ----------
  const nz = (a, b) => Math.sin(a * 2.1 + b * 1.3) * .5 + Math.sin(a * 5.3 - b * 3.7 + 1) * .3 + Math.sin(a * 11.7 + b * 9.1) * .2;
  const field = (L, Wd, nx, nzn, fn, m) => { const g = new THREE.PlaneGeometry(L, Wd, nx, nzn); g.rotateX(-Math.PI / 2); const p = g.attributes.position, uv = g.attributes.uv, col = new Float32Array(p.count * 3), c = new THREE.Color(); for (let i = 0; i < p.count; i++) { const [y, k] = fn(p.getX(i), p.getZ(i)); p.setY(i, y); uv.setXY(i, p.getX(i) / 1.8, p.getZ(i) / 1.8); c.set(k[0]); if (k[1]) c.lerp(new THREE.Color(k[1]), k[2]); c.toArray(col, i * 3); } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); return g; };
  const LONG = 9, BROAD = 2.1, ditch = (x, z, fill) => { // earth thrown up all round, straight walls, a dark floor
    const a = LONG / 2, b = BROAD / 2; put('earth', field(LONG + 3.4, BROAD + 3.2, 84, 44, (u, w) => { const d = Math.max(Math.abs(u) - a, Math.abs(w) - b) + nz(u, w) * .07, n = nz(u * .8 + x, w * .8); if (d < -.16) return [.03, [0x6a5140]]; if (d < .06) return [.03 + (d + .16) / .22 * .62, [0x8a6c56, 0xd8b698, (d + .16) / .22]]; const k = Math.min(1, (d - .06) / 1.35); return [(.66 * (1 - k) ** 1.5) * (1 + n * .3) - .06 * k, [0xffe0c4, 0xffffff, Math.max(0, Math.min(1, k * 1.7 - .55 + n * .6))]]; }), x, .03, z);
    if (fill) fill(x, z); };
  const long = (x, z) => { const a = LONG / 2 + .5, b = BROAD / 2 + .5; put('snow', field(LONG + 1.6, BROAD + 1.6, 70, 26, (u, w) => { const e = Math.max(0, 1 - Math.abs(u / a) ** 5) * Math.max(0, 1 - Math.abs(w / b) ** 2.6), lump = .07 * Math.sin(u * 7.4) * Math.max(0, 1 - Math.abs(w) / .9); return [Math.sqrt(e) * (.58 + nz(u, w) * .07 + lump) - .03, [0xffffff, 0x9d9284, Math.max(0, Math.min(.75, nz(u * 1.7 + x, w * 2) * 1.6 - .5))]]; }), x, .03, z);
    for (let i = 0; i < 9; i++) { const u = -LONG / 2 + .5 + i, w = -BROAD / 2 - .22; box('wood', .09, 1.15, .045, x + u + rnd() * .1, .62, z + w, { rz: (rnd() - .5) * .2, c: 0xc8bcaa }); box('wood', .5, .26, .03, x + u, 1.0, z + w + .035, { rz: (rnd() - .5) * .22, c: [0xe0d4c0, 0xcfc2ae, 0xd8ccba][i % 3] }); drift(.5, .1, x + u, 1.12, z + w + .03, .05); } };
  const wrapped = (x, y, z, ry, s = 1) => { const g = new THREE.CapsuleGeometry(1, 2, 6, 14), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const h = p.getY(i) / 2, a = p.getX(i), b = p.getZ(i), r = .15 + .09 * Math.exp(-(((h - .38) / .24) ** 2)) + .035 * Math.exp(-(((h + .1) / .3) ** 2)) - .05 * Math.max(0, h - .72) * 3 - .05 * Math.max(0, -h - .3), f = 1 + .06 * Math.sin(Math.atan2(b, a) * 6 + h * 5 + x); p.setXYZ(i, a * r * f, b * r * .72 * f, h * .93); } g.computeVertexNormals(); g.scale(s, s, s); put('cloth', g, x, y, z, 0, ry, 0, [0x8f8672, 0x857b68, 0x99907c][Math.floor(rnd() * 3)]); for (const t of [-.5, 0, .42]) put('cloth', new THREE.TorusGeometry(1, .05, 5, 14).scale(.215 * s, .165 * s, .2), x + Math.sin(ry) * t, y, z + Math.cos(ry) * t, 0, ry, 0, 0x43352a); };
  const yardStuff = bucket; bucket = {}; // the graves are kept apart, so that a camp without punishments can leave them out
  long(9.2, 26.4); long(20.4, 26.4);
  ditch(9.2, 32.2, (x, z) => { for (let i = 0; i < 8; i++) wrapped(x - 3.9 + i * .62, .26, z + (rnd() - .5) * .12, (rnd() - .5) * .1); for (let i = 0; i < 3; i++) wrapped(x - 3.5 + i * .66, .56, z + .05, .08 * (i - 1));
    // a tarpaulin pulled over the far half, stones on its edge
    put('cloth', field(3.1, 2.3, 34, 24, (u, w) => [.46 + .13 * Math.abs(Math.sin(u * 5.06 + .6)) * Math.max(0, 1 - Math.abs(w) / 1.15) - .3 * Math.max(0, Math.abs(w) - .85) + nz(u * 2, w * 2) * .035, [0x565a4a, 0x6f7260, .5 + nz(u, w) * .5]]), x - .55, .05, z, 0, .04, 0); for (let i = 0; i < 6; i++) ball('concrete', .11 + rnd() * .05, x - 1.9 + i * .55, .52, z + (i % 2 ? 1.02 : -1.0), { sy: .7, c: 0x8c8882, seg: 7 }); });
  ditch(20.4, 32.2, (x, z) => { for (const [u, w, t] of [[-3.2, 1.75, .16], [-1.1, 1.9, -.12], [1.7, 1.8, .1], [3.6, -1.8, -.1]]) { log(x + u, .2, z + w, x + u + t, 1.55, z + w + .05, .02, { seg: 6 }); box('wood', .2, .035, .035, x + u + t * 1.02, 1.55, z + w + .05, { c: 0xc8bcaa }); box('steel', .2, .3, .02, x + u - t * .06, .3, z + w, { rz: -t * .7, c: 0x5a524c }); }
    log(x - 1.9, .55, z - 1.75, x + 1.4, .62, z - 1.5, .05); box('wood', 3.4, .05, .3, x + .4, .66, z, { ry: 1.45, c: 0xc0b4a2 }); });
  barrow(15.0, 30.4, .7, 0xb8b0ae); barrow(14.6, 33.6, 2.2); heap(26.3, 30.0, 1.5, .9, 0xa89a90); for (let i = 0; i < 7; i++) box('wood', .11, .035, 1.4, 15.3 + (i % 4) * .15, .08 + Math.floor(i / 4) * .04, 27.6, { ry: (rnd() - .5) * .25, c: 0xc8bcaa });
  const graveStuff = bucket; bucket = yardStuff;
  // saw-horses with a trunk half cut, the two-man saw still in it
  at(16.2, .02, 8.9, .12, () => { for (const q of [-.8, .8]) { for (const d of [-1, 1]) log(q, -.05, d * .42, q, .95, d * -.2, .05, { seg: 7 }); log(q - .02, .4, -.3, q - .02, .4, .3, .03, { seg: 5 }); } log(-1.7, .82, 0, 1.7, .86, 0, .19, { seg: 13 }); drift(3.0, .3, 0, 1.0, 0, .1); box('steel', .012, .2, 1.5, .25, 1.0, 0, { c: 0x8a8078 }); for (const d of [-.8, .8]) log(.25, .95, d, .25, 1.3, d, .022, { seg: 6 }); });
  // the rail: a length of track hung on wire, beaten with a hammer for roll call
  at(-3.7, 0, 7.05, .25, () => { log(-.75, -.3, 0, -.7, 2.35, 0, .09); log(.75, -.3, 0, .7, 2.35, 0, .09); log(-1.0, 2.3, 0, 1.0, 2.34, 0, .08); drift(2, .3, 0, 2.38, 0, .18); for (const q of [-.4, .4]) rod('steel', .008, .52, q, 2.03, 0, { c: 0x4a4038, seg: 4 }); for (const [y, h, d] of [[1.82, .028, .13], [1.74, .13, .03], [1.665, .04, .075]]) box('steel', 1.15, h, d, 0, y, 0, { c: 0x7a4a34 }); log(.62, 1.1, .12, .62, 1.52, .12, .018, { seg: 5 }); box('steel', .07, .08, .16, .62, 1.1, .12, { c: 0x4a4038 }); });
  // sledge for the timber
  at(-13.2, .05, 10.6, .5, () => { for (const q of [-.5, .5]) { log(-1.4, .08, q, 1.3, .08, q, .065); log(1.28, .08, q, 1.72, .46, q, .055); for (const e of [-.9, .7]) log(e, .1, q, e, .42, q, .045, { seg: 6 }); } for (const e of [-.9, .7]) log(e, .42, -.66, e, .42, .66, .06, { seg: 7 }); for (let k = 0; k < 7; k++) log(-1.7 - rnd() * .3, .6 + (k > 3 ? .24 : 0), -.42 + (k > 3 ? k - 3.5 : k) * .28, 1.4 + rnd() * .3, .6 + (k > 3 ? .24 : 0), -.42 + (k > 3 ? k - 3.5 : k) * .28, .13); drift(2.6, .9, 0, .92, 0, .2); });

  // yard things: truck, woodpile, crates, barrels, poles with loudspeakers
  at(-6.6, .02, 11.4, .32, () => {
    const g = 0x4c4d42; box('paint', 2.1, .9, 1.5, 1.9, 1.25, 0, { c: g }); box('paint', 1.35, .75, 1.6, 1.62, 1.95, 0, { c: g }); box('glow', .02, .5, 1.3, 2.31, 1.98, 0, { c: 0x20262a }); box('glow', 1.0, .44, 1.62, 1.7, 2.0, 0, { c: 0x20262a }); box('paint', 1.0, .6, 1.25, 3.2, 1.05, 0, { c: g }); box('steel', .08, .5, 1.0, 3.72, 1.02, 0, { c: 0x2a2c28 });
    for (const s of [-.42, .42]) ball('glow', .12, 3.74, 1.08, s, { sx: .4, c: 0xffe0a0 }); box('wood', 3.6, .12, 1.9, -1.1, 1.0, 0, { c: 0x9a8270 }); for (const s of [-.93, .93]) for (const y of [1.25, 1.55]) box('wood', 3.6, .2, .06, -1.1, y, s, { c: 0x9a8f84 }); box('wood', .06, .5, 1.8, .7, 1.4, 0, { c: 0x9a8f84 });
    for (const x of [2.9, -.4, -1.9]) for (const s of [-.82, .82]) { rod('paint', .48, .3, x, .48, s, { rx: Math.PI / 2, c: 0x17171a, seg: 20 }); rod('steel', .2, .32, x, .48, s, { rx: Math.PI / 2, c: 0x6a6a5a, seg: 12 }); }
    drift(3.5, 1.8, -1.1, 1.06, 0, .3); drift(1.35, 1.6, 1.62, 2.32, 0, .3); drift(1.0, 1.2, 3.2, 1.35, 0, .2); for (let i = 0; i < 7; i++) { const l = 1.4 + rnd() * .4; log(-1.2 - l, 1.25 + (i % 2) * .22, -.6 + i * .2, -1.2 + l, 1.25 + (i % 2) * .22, -.6 + i * .2, .13); }
  });
  for (let r = 0; r < 5; r++) for (let i = 0; i < 12 - r; i++) { const x = -17.3 + (i + r * .5) * .27, y = .16 + r * .225, o = (rnd() - .5) * .1; log(x, y, -8.2 + o, x, y, -6.4 + o, .13); } drift(2.6, 1.7, -15.8, 1.22, -7.3, .34);
  for (let r = 0; r < 4; r++) for (let i = 0; i < 9 - r; i++) { const z = 9.6 + (i + r * .5) * .3, y = .17 + r * .25; log(-19.2 + rnd() * .2, y, z, -15.9 + rnd() * .2, y, z, .145); } drift(3.0, 1.9, -17.5, 1.08, 10.8, .32);
  for (const [x, z, s, r] of [[8.4, 7.3, .8, .2], [9.35, 7.5, .7, -.3], [8.8, 7.35, .55, .5, .8], [-12.6, 7.1, .8, .1], [15.9, 4.4, .9, .3], [15.8, 3.3, .7, -.2]]) { const y = s === .55 ? .8 : 0; box('wood', s, s, s, x, y + s / 2, z, { ry: r, c: 0xc2b6a4 }); for (const e of [-1, 1]) box('wood', s * 1.03, .08, .04, x + Math.sin(r) * s * .51, y + s / 2 + e * s * .43, z + Math.cos(r) * s * .51, { ry: r, c: 0x91867a }); drift(s * 1.05, s * 1.05, x, y + s, z, .24, r); }
  for (const [x, z, c] of [[11, 7.2, 0x5c3222], [11.65, 7.35, 0x55534c], [11.3, 7.85, 0x4a4a42], [-15.7, 2.2, 0x5c3222], [-15.8, 2.95, 0x55534c]]) { rod('paint', .3, .9, x, .45, z, { c, seg: 18 }); for (const y of [.3, .6]) rod('paint', .312, .03, x, y, z, { c, seg: 18 }); drift(.6, .6, x, .89, z, .2); }
  for (const [x, z] of [[-15.6, 6.8], [15.6, 6.8]]) { post(x, z, 5.3, .12); log(x - .5, 4.9, z, x + .5, 4.9, z, .045, { seg: 6 }); for (const s of [-1, 1]) { rod('paint', .035, .5, x + s * .34, 4.6, z + .02, { r2: .25, rz: s * -Math.PI / 2, c: 0x55564e, seg: 16, open: true }); rod('paint', .06, .16, x + s * .08, 4.6, z + .02, { rz: Math.PI / 2, c: 0x35352f, seg: 8 }); for (const q of [-.09, .09]) rod('steel', .02, .07, x + s * .38, 4.97, z + q, { c: 0xd8d4c8, seg: 6 }); } box('steel', .5, .08, .3, x, 5.1, z + .3, { c: 0x33343c }); box('glow', .42, .03, .24, x, 5.05, z + .3, { c: 0xffe2b0 }); }

  // ---------- the rest of the camp, far off ----------
  function barrack(x, z, L, ry = 0, lit = 1) { at(x, 0, z, ry, () => {
    for (let k = 0; k < 7; k++) { for (const q of [-2.6, 2.6]) log(-L / 2 - .3, .15 + k * .29, q, L / 2 + .3, .15 + k * .29, q, .16, { seg: 6 }); for (const q of [-1, 1]) log(q * L / 2, .3 + k * .29, -2.9, q * L / 2, .3 + k * .29, 2.9, .16, { seg: 6 }); }
    for (const q of [-1, 1]) { const t = new THREE.Shape(); t.moveTo(-2.8, 0); t.lineTo(2.8, 0); t.lineTo(0, 1.5); const g = new THREE.ShapeGeometry(t); put('wood', g, q * (L / 2 + .02), 2.15, 0, 0, q * Math.PI / 2, 0, 0x8a8078); }
    for (const q of [-1, 1]) { box('wood', L + .9, .07, 3.35, 0, 2.86, q * 1.52, { rx: q * .49, c: 0x5c544c }); const g = new THREE.PlaneGeometry(L + 1.1, 3.5, Math.round(L), 6); g.rotateX(-Math.PI / 2); const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const e = Math.min(1, (L / 2 + .55 - Math.abs(p.getX(i))) * 2) * Math.min(1, (1.75 - p.getZ(i) * q) * 4); p.setY(i, .06 + (.42 + .07 * Math.sin(p.getX(i) * .9 + x) + .05 * Math.sin(p.getX(i) * 2.3)) * Math.sqrt(Math.max(0, e))); uv.setXY(i, p.getX(i) / 6, p.getZ(i) / 6); } g.computeVertexNormals(); put('snow', g, 0, 2.88, q * 1.5, q * .49); }
    for (let i = 0; i < Math.floor(L / 3.2); i++) { const wx = -L / 2 + 1.6 + i * 3.2; box('wood', .9, .7, .1, wx, 1.35, 2.74, { c: 0x9a8f84 }); box('glow', .66, .46, .12, wx, 1.35, 2.76, { c: (i * 7 + lit) % 3 ? 0x20262b : 0xc07a30 }); }
    rod('paint', .12, 1.6, L * .22, 4.1, -.4, { c: 0x2c2420 }); smokes.push([x + L * .22 * Math.cos(ry), 4.9, z - .4, 1.9]); drift(L + 1.4, 1.2, 0, 0, 3.2, .55); drift(L + 1.4, 1.2, 0, 0, -3.2, .55);
  }); }
  const smokes = []; barrack(-15, -24.5, 17, 0, 1); barrack(7.5, -25.5, 18, 0, 2); barrack(-27, -35, 17, .1, 0); barrack(-4, -36, 17, 0, 1); barrack(20, -36.5, 16, -.08, 2); barrack(-32, -8, 15, 1.5, 1); barrack(-33, 8, 14, 1.62, 2);
  // the mine: a timber headframe with its wheel, and the spoil behind it
  at(31, 0, -21, -.5, () => { for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) log(a * 2.4, 0, b * 1.9, a * .7, 10.4, b * .7, .2, { r2: .15 }); log(5.6, 0, -1.2, .7, 9.4, -.5, .19); log(5.6, 0, 1.2, .7, 9.4, .5, .19); for (const y of [2.6, 5.2, 7.8]) { const k = 1 - y / 10.4, w = .7 + 1.7 * k, d = .7 + 1.2 * k; for (const q of [-1, 1]) { log(-w, y, q * d, w, y, q * d, .1, { seg: 6 }); log(q * w, y, -d, q * w, y, d, .1, { seg: 6 }); log(-w * 1.15, y - 2.4, q * d * 1.2, w, y, q * d, .07, { seg: 5 }); } } box('wood', 2.2, .15, 2, 0, 10.4, 0, { c: 0x8a8078 }); const g = new THREE.TorusGeometry(.95, .07, 6, 26); put('steel', g, 0, 11.4, 0, 0, 0, 0, 0x3a322c); for (let k = 0; k < 4; k++) rod('steel', .03, 1.9, 0, 11.4, 0, { rz: k * Math.PI / 4, c: 0x3a322c, seg: 5 }); box('wood', 4.6, 2.6, 3.6, -3.4, 1.3, 0, { c: 0xb0a698, along: 'down' }); drift(5, 4, -3.4, 2.6, 0, .6); });

  // ---------- forest ----------
  const pine = seed => { const r = mulberry(seed), parts = [], paint = (g, a, b) => { g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals(); const p = g.attributes.position, nn = g.attributes.normal, c = new Float32Array(p.count * 3), A = new THREE.Color(a), S = new THREE.Color(b), t = new THREE.Color(); for (let i = 0; i < p.count; i++) { t.copy(A).multiplyScalar(.75 + r() * .4).lerp(S, Math.max(0, Math.min(1, (nn.getY(i) * 1.5 - .42) * (r() > .35 ? 1 : .15)))); c.set([t.r, t.g, t.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.deleteAttribute('uv'); parts.push(g); };
    const trunk = new THREE.CylinderGeometry(.09, .17, 1.6, 6); trunk.translate(0, .8, 0); paint(trunk, 0x3a2a22, 0x3a2a22);
    const tiers = 13; for (let k = 0; k < tiers; k++) { const f = k / tiers, rad = 1.5 * Math.pow(1 - f, .85) + .14, seg = 26, g = new THREE.ConeGeometry(rad, .95 - f * .3, seg, 2, true), p = g.attributes.position; const ph = r() * 6;
      for (let i = 0; i < p.count; i++) { const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i)), low = y < -.2 ? 1 : y < .2 ? .55 : 0, step = Math.round(a / (Math.PI * 2) * seg); const j = 1 + low * ((step % 2 ? -.3 : .1) + Math.sin(a * 4 + ph) * .12); p.setX(i, p.getX(i) * j); p.setZ(i, p.getZ(i) * j); p.setY(i, y - low * (step % 2 ? -.02 : .16)); }
      g.translate((r() - .5) * .06, 1.0 + k * .47, (r() - .5) * .06); paint(g, 0x232b28, 0xa9b0b6); }
    return mergeGeometries(parts); };
  const treeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }), forest = [];
  for (let v = 0; v < 3; v++) { const N = 210, inst = new THREE.InstancedMesh(pine(11 + v * 7), treeMat, N), m = new THREE.Matrix4(), q = new THREE.Quaternion(); let c = 0, guard = 0; while (c < N && guard++ < 9000) { const a = rnd() * Math.PI * 2, d = 24 + Math.pow(rnd(), .8) * 52, x = Math.cos(a) * d * 1.15, z = Math.sin(a) * d; if (Math.abs(x) < 25.5 && Math.abs(z) < 19.5) continue; if (Math.abs(x) < 7 && z > 0) continue; if (z > 14 && x > -6 && x < 34) continue; if (z > 22 && Math.abs(x) < 34) continue; if (z < -18 && z > -41 && x > -38 && x < 38) continue; if (x < -24 && x > -39 && Math.abs(z) < 18) continue; const s = .8 + rnd() * .95, o = Math.max(Math.abs(x) - 21, Math.abs(z) - 15.5, 0); q.setFromEuler(new THREE.Euler((rnd() - .5) * .08, rnd() * 6.3, (rnd() - .5) * .08)); m.compose(new THREE.Vector3(x, Math.min(o, 26) * .06 - .15, z), q, new THREE.Vector3(s, s * (1 + rnd() * .3), s)); inst.setMatrixAt(c++, m); } inst.count = c; inst.castShadow = v === 0; inst.receiveShadow = true; inst.frustumCulled = false; group.add(inst); forest.push(inst); }

  // ---------- sky ----------
  const sky = new THREE.Mesh(new THREE.SphereGeometry(150, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { t: { value: 0 } }, vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 d;uniform float t;
    float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
    void main(){float y=max(d.y,0.);vec3 c=mix(vec3(.205,.225,.25),vec3(.045,.058,.078),smoothstep(0.,.5,y)); // the last light, low over the forest
      c+=vec3(.16,.105,.06)*pow(1.-y,14.)*(.55+.45*smoothstep(-.4,.9,dot(normalize(d.xz+1e-4),vec2(-.55,-.83))));
      vec2 q=d.xz/(y+.18);float w=n(q*1.3+t*.012)*.55+n(q*3.1-t*.01)*.3+n(q*7.)*.15;c*=.72+.55*w;gl_FragColor=vec4(c,1.);}` })); sky.frustumCulled = false; group.add(sky);
  { // far hills
    const pts = [], idx = [], c = []; const N = 140; for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, h = 9 + 7 * Math.abs(Math.sin(a * 3.1 + 1)) + 4 * Math.sin(a * 11) + 2 * Math.sin(a * 29); pts.push(Math.cos(a) * 118, -4, Math.sin(a) * 118, Math.cos(a) * 126, h, Math.sin(a) * 126); c.push(.10, .115, .13, .17, .185, .20); if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(idx); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false })); group.add(m); }

  // ---------- merge ----------
  const merged = [], join = to => { for (const [k, list] of Object.entries(bucket)) { const g = mergeGeometries(list); const m = new THREE.Mesh(g, M[k]); m.castShadow = !['glow', 'ice'].includes(k); m.receiveShadow = k !== 'glow'; m.name = 'camp-' + k; to.add(m); merged.push(m); for (const x of list) x.dispose(); } };
  join(group); const plots = new THREE.Group(); group.add(plots); bucket = graveStuff; join(plots);
  // ---------- four more benches in the yard, only put up when the hall is full ----------
  const annex = new THREE.Group(); annex.visible = false; group.add(annex);
  for (const x of [-10.9, -8.2, 4.1, 6.8]) { bucket = {}; const z = 7.55, one = new THREE.Group(); makeBench(x, z, one, true); join(one); annex.add(one); }

  // ---------- smoke, steam and snowfall ----------
  const puff = document.createElement('canvas'); puff.width = puff.height = 64; { const c = puff.getContext('2d'), r = c.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, 'rgba(255,255,255,.55)'); r.addColorStop(.5, 'rgba(255,255,255,.2)'); r.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = r; c.fillRect(0, 0, 64, 64); } const puffMap = new THREE.CanvasTexture(puff);
  const plumes = []; for (const [x, y, z, size, col, num] of [[-13.5, 4.5, -.45, 1.7, 0x8c8a88, 7], [7.7, 4.2, -4.7, 1.5, 0x8c8a88, 6], [-13.1, 1.35, -.2, .5, 0xffe8d0, 4], [-13.25, 3.9, -1.75, 1.3, 0x8c8a88, 5], ...smokes.slice(0, 2).map(q => [q[0], q[1], q[2], q[3], 0x8c8a88, 5])]) for (let i = 0; i < num; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffMap, color: col, transparent: true, depthWrite: false, opacity: 0 })); group.add(s); plumes.push({ s, x, y, z, size, p: i / num }); }
  const F0 = 2200, fp = new Float32Array(F0 * 3), fs = new Float32Array(F0); for (let i = 0; i < F0; i++) { fp[i * 3] = (rnd() - .5) * 60; fp[i * 3 + 1] = rnd() * 20; fp[i * 3 + 2] = (rnd() - .5) * 50; fs[i] = .5 + rnd(); }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(fp, 3)); fg.setAttribute('s', new THREE.BufferAttribute(fs, 1));
  const flakes = new THREE.Points(fg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, px: { value: 1 } }, vertexShader: `attribute float s;uniform float t,px;varying float a;void main(){vec3 p=position;p.y=mod(p.y-t*s*1.1,20.);p.x+=sin(t*.6+s*20.)*.5;p.z+=cos(t*.5+s*30.)*.5;
      a=(abs(p.x)<14.&&abs(p.z)<5.5&&p.y<3.4)?0.:1.;vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=px*s*42./-v.z;}`, fragmentShader: 'varying float a;void main(){float d=length(gl_PointCoord-.5);if(d>.5||a<.5)discard;gl_FragColor=vec4(.82,.84,.87,.8*smoothstep(.5,.1,d));}' })); flakes.frustumCulled = false; group.add(flakes);

  // the visible beam
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1, .1, 1, 40, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: { value: 1 } }, vertexShader: 'varying float v;varying vec3 n,e;void main(){v=uv.y;vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);e=normalize(-p.xyz);gl_Position=projectionMatrix*p;}', fragmentShader: 'varying float v;varying vec3 n,e;uniform float k;void main(){float f=pow(abs(dot(normalize(n),normalize(e))),1.6);gl_FragColor=vec4(vec3(1.,.93,.78)*f*mix(.24,.012,v)*k,1.);}' })); beam.frustumCulled = false; group.add(beam);

  // ---------- where people can walk ----------
  // Rooms and the doors between them; a route is the doors on the way.
  const room = p => p.z > F || p.z < B || p.x < WEST || p.x > EAST ? 'yard' : p.x < -7 ? (p.z < MESSZ ? 'bunks' : 'mess') : p.x > 7 ? (p.z < OFFZ ? 'office' : 'cooler') : 'hall';
  const V = (x, z) => new THREE.Vector3(x, .08, z);
  const DOOR = { mess: [V(-6.3, 2.5 - 2.35 + 2.35), V(-7.8, 2.5)], cooler: [V(6.3, 2.5), V(7.7, 1.2)], bunks: [V(-8.4, -.3), V(-8.4, -1.7)], office: [V(8.6, .2), V(8.6, -1.4)], yard: [V(0, 4.7), V(0, 6.6)] };
  const AISLE = z => V(Math.sign(z) * 6.35 || 0, 0);
  const mid = -.15;
  function out(p, r) { // from a spot to the middle aisle of the hall
    const L = [];
    if (r === 'hall') { const ax = Math.abs(p.x) > 3.6 ? Math.sign(p.x) * 6.25 : Math.abs(p.x) > 1.76 ? Math.sign(p.x) * 3.43 : (p.x > 0 ? .1 : -.1); L.push(V(ax, p.z), V(ax, mid)); }
    if (r === 'bunks') L.push(DOOR.bunks[1], DOOR.bunks[0], V(-7.8, 1.6), DOOR.mess[1], DOOR.mess[0], V(-6.3, mid));
    if (r === 'mess') { const aisle = p.z < 1.45 ? .3 : p.z < 3.6 ? 2.55 : 4.85; L.push(V(p.x, aisle), V(-7.8, aisle), DOOR.mess[1], DOOR.mess[0], V(-6.3, mid)); }
    if (r === 'office') L.push(DOOR.office[1], DOOR.office[0], V(7.8, 1.2), V(7.7, 2.5), DOOR.cooler[0], V(6.3, mid));
    if (r === 'cooler') L.push(V(p.x, 1.2), DOOR.cooler[1], V(7.7, 2.5), DOOR.cooler[0], V(6.3, mid));
    if (r === 'yard' && p.z > 6.5 && Math.abs(p.x) > 5) L.push(V(0, 8.3)); // round the crates and barrels
    if (r === 'yard' && p.z < 6.5) { const cx = p.x < 0 ? -17.4 : 17.4; if (p.z < -6) L.push(V(cx, p.z)); L.push(V(cx, 8.3)); }
    if (r === 'yard') L.push(DOOR.yard[1], DOOR.yard[0], V(0, mid));
    return L;
  }
  function route(a, b) { const ra = room(a), rb = room(b); let L; if (ra === rb && ra !== 'hall' && ra !== 'cooler') L = [b.clone()]; else L = [...out(a, ra), ...out(b, rb).reverse(), b.clone()]; const R = []; for (const p of L) if (!R.length || R[R.length - 1].distanceTo(p) > .12) R.push(p); return R; }
  const patrol = [V(-17.4, 8.3), V(17.4, 8.3), V(17.4, -8.6), V(-17.4, -8.6)];

  // ---------- what stops the light ----------
  const TVBOX = [-3.3, 3.5, -5.9, 3.3, 7.9, -4.2], SOLID = [[-14.3, 0, -7, -2, 3.7, -5.3], [2, 0, -7, 14.3, 3.7, -5.3], [-2, 0, -5.8, 2, 3.45, -5.3], [-14.3, 0, -5.5, -13.7, 3.5, 5.7], [13.7, 0, -5.5, 14.3, 3.5, 5.7], [-7.1, 0, -5.5, -6.9, 2.75, 5.5], [6.9, 0, -5.5, 7.1, 2.75, 5.5], [-14, 0, MESSZ - .1, -7, 2.75, MESSZ + .1], [7, 0, OFFZ - .1, 14, 2.75, OFFZ + .1], [4, 0, 13.85, 8.4, 2.3, 14.3], ...stations.map(q => [q.x - .85, 1.88, q.z - 1.4, q.x + .85, 2.95, q.z - 1.15])];
  function sight(a, b, fat = 0, tvOnly = false) { // how far along a..b the light gets, 0..1
    const A3 = [a.x, a.y, a.z], D3 = [b.x - a.x, b.y - a.y, b.z - a.z]; let best = 1;
    for (const q of tvOnly ? [TVBOX] : [TVBOX, ...SOLID]) { const f = q === TVBOX ? fat : fat * .3; let lo = 0, hi = 1; for (let k = 0; k < 3 && lo < hi; k++) { const u = q[k] - f, w = q[k + 3] + f; if (Math.abs(D3[k]) < 1e-6) { if (A3[k] < u || A3[k] > w) lo = 2; continue; } const t0 = (u - A3[k]) / D3[k], t1 = (w - A3[k]) / D3[k]; lo = Math.max(lo, Math.min(t0, t1)); hi = Math.min(hi, Math.max(t0, t1)); } if (lo < hi && lo < best) best = lo; }
    return best;
  }

  let tm = 0;
  return {
    sign(t) { t = String(t || 'THE GULAG').toUpperCase(); if (t !== signText) { signText = t; paintSign(); } }, crowd(on) { annex.visible = !!on; }, burials(on) { plots.visible = !!on; },
    ROW, sight, group, stations, meals, bunks, office, cells, lampSpots, patrol, route, room, TOWER, PARADE, CORNER, lampHead, beam, sky, flakes, M,
    gate: V(0, 13.2), towerSpot: new THREE.Vector3(TOWER.x, TOWER.h + .08, TOWER.z + .75),
    update(dt) {
      tm += dt; sky.material.uniforms.t.value = tm; flakes.material.uniforms.t.value = tm;
      for (const q of plumes) { const p = (tm * .13 + q.p) % 1; q.s.position.set(q.x + p * p * 1.6 * q.size + Math.sin(p * 7 + q.p * 9) * .08, q.y + p * 2.6 * q.size, q.z + p * .3); const s = q.size * (.35 + p * 1.3); q.s.scale.set(s, s, 1); q.s.material.opacity = Math.sin(p * Math.PI) * .34; }
    },
    aim(target, wide = .074, west = false, k = 1) { // turn the lamp and stretch the beam to the first thing it meets. Returns how far it got
      const head = west ? lampWest : lampHead, from = head.position, dir = target.clone().sub(from), d = dir.length(), hit = sight(from, target), len = d * hit; dir.divideScalar(d); head.lookAt(target);
      beam.position.copy(from).addScaledVector(dir, len / 2); beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); beam.scale.set(len * wide, len, len * wide); beam.material.uniforms.k.value = k; beam.visible = k > .01; return { from, len, clear: hit > .97 };
    },
    lampFor(target, now = false) { for (const west of [now, !now]) if (sight((west ? lampWest : lampHead).position, target, .45) > .97) return west; return null; }, // which lamp sees this spot, null: neither
    throughTV(target, west) { return sight((west ? lampWest : lampHead).position, target, .7, true) < 1; },
    dispose() { group.traverse(o => { o.geometry?.dispose(); }); textures.forEach(t => t.dispose()); },
  };
}

function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
