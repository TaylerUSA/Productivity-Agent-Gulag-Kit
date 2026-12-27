// The telescreen over the benches: a steel plate as wide as a truck, bolted to a frame of logs. It cannot be turned off.
// It shows the Guard's face, his eyes follow whoever looks at it, and between the faces the latest execution runs, over and over, as a lesson.
// The punishment is the real scene: show.js plays it a second time on a small stage of its own (same yard, same people, same moves), a second camera
// films that into a 320 x 240 picture 15 times a second, and nothing is drawn while the screen is out of sight or the page is hidden.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeShow, charge } from './show.js';

const v = (x, y, z) => new THREE.Vector3(x, y, z), W = 4.4, H = 3.3, FPS = 15, FACE = 5.2, COLS = 8, ROWS = 6, REWIND = 2.2;
const mute = new Proxy({}, { get: () => () => {}, set: () => true });

export function makeTV({ crew, world, renderer, env, group }) {
  const AT = v(0, 5.62, -4.85), TILT = .12, set = new THREE.Group(); set.position.copy(AT); set.rotation.x = TILT; group.add(set);
  const under = new THREE.Group(); group.add(under); // shelf, cloth and notice: they stand straight, only the set leans
  const mvr = (x, y) => col(mv(new THREE.SphereGeometry(.036, 7, 5), x, y, .06), 0x8a8c88);
  let CLOTH = 'QUOTA FIRST', NOTICE = ['The screen stays on.', 'Eyes on the', 'bench.', '', 'It sees you', 'as well.'], paintNote = () => {};
  let clothMap, noteMap, repaintCloth = () => {}; const mvb = (g, x, y, z, rx) => mv(mv(g, 0, 0, 0, rx), x, y, z);
  // ---------- the plate ----------
  const col = (g, c) => { g = g.index ? g.toNonIndexed() : g; const k = new THREE.Color(c), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) k.toArray(a, i); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const mv = (g, x, y, z, rx = 0, ry = 0, rz = 0) => g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z)), box = (w, h, d, x, y, z, c, r = 0) => col(mv(new THREE.BoxGeometry(w, h, d), x, y, z, 0, 0, r), c), rod = (r, r2, h, x, y, z, c, rx = 0, rz = 0) => col(mv(new THREE.CylinderGeometry(r2, r, h, 18), x, y, z, rx, 0, rz), c);
  const tidy = g => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k); return g; }, add = (mat, list, to = set) => { const m = new THREE.Mesh(mergeGeometries(list.map(tidy)), mat); m.castShadow = m.receiveShadow = true; to.add(m); return m; }, X = 0, PY = 0;
  // rounded slab: corners like a loaf, with a hole if asked for
  const slab = (w, h, d, rad, x, y, z, c, hole, bev = .035) => { const s = new THREE.Shape(), rr = (S, a, b, q) => { S.moveTo(-a + q, -b); S.lineTo(a - q, -b); S.quadraticCurveTo(a, -b, a, -b + q); S.lineTo(a, b - q); S.quadraticCurveTo(a, b, a - q, b); S.lineTo(-a + q, b); S.quadraticCurveTo(-a, b, -a, b - q); S.lineTo(-a, -b + q); S.quadraticCurveTo(-a, -b, -a + q, -b); }; rr(s, w / 2, h / 2, rad); if (hole) { const p = new THREE.Path(); rr(p, hole[0] / 2, hole[1] / 2, hole[2]); s.holes.push(p); } const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: bev > 0, bevelSize: bev, bevelThickness: bev, bevelSegments: 2, curveSegments: 12 }); return col(mv(g, x, y, z), c); };
  const plate = 0x3d4143, bare = 0x6a6d6c;
  add(world.M.paint, [slab(W + .62, H + .62, .16, .1, 0, 0, -.16, plate, [W + .06, H + .06, .34], .03), slab(W + .16, H + .16, .05, .4, 0, 0, .02, 0x191b1b, [W - .02, H - .02, .36], .02), box(W + .3, H + .3, .3, 0, 0, -.36, 0x2b2e2f), box(1.5, .9, .3, 0, .3, -.62, 0x232626),
    // the sound of it: two long slits, and a horn on either side
    ...[-1, 1].flatMap(m => [rod(.09, .34, .62, m * (W / 2 + .75), .9, .1, 0x4c504c, Math.PI / 2), rod(.1, .1, .2, m * (W / 2 + .75), .9, -.3, 0x2b2d2a, Math.PI / 2), box(.06, .5, .06, m * (W / 2 + .52), .9, -.25, 0x2b2d2a, m * 1.1)])]);
  add(world.M.steel, [...[-1, 1].flatMap(a => [-1, 1].flatMap(b => [box(.42, .42, .02, a * (W / 2 + .13), b * (H / 2 + .13), .045, bare), ...[[0, 0], [-.13, 0], [0, -.13], [.1, .1]].map(([u, w]) => mvr(a * (W / 2 + .13 + u), b * (H / 2 + .13 + w)))])), ...Array.from({ length: 9 }, (_, i) => mvr(-W / 2 + .55 + i * (W - 1.1) / 8, H / 2 + .19)), ...Array.from({ length: 9 }, (_, i) => mvr(-W / 2 + .55 + i * (W - 1.1) / 8, -H / 2 - .19)), ...[-1, 1].flatMap(m => Array.from({ length: 5 }, (_, i) => mvr(m * (W / 2 + .19), -1.1 + i * .55)))]);
  add(world.M.wood, [...[-1.75, 1.75].map(x => box(.2, H + 1.6, .2, x, -.5, -.62, 0x8f8478)), box(W + 1.2, .16, .16, 0, H / 2 - .2, -.62, 0x8f8478), box(W + 1.2, .16, .16, 0, -H / 2 + .2, -.62, 0x8f8478)]);
  { const g = new THREE.PlaneGeometry(W + .6, .62, 40, 6); g.rotateX(-Math.PI / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getX(i), c = p.getZ(i), e = Math.min(1, (W / 2 + .3 - Math.abs(a)) * 5) * Math.min(1, (.31 - Math.abs(c)) * 9); p.setY(i, (.2 + .05 * Math.sin(a * 2.7 + 1)) * Math.sqrt(Math.max(0, e))); } g.computeVertexNormals(); add(world.M.snow, [col(mv(g, 0, H / 2 + .32, -.2), 0xffffff)]); }
  // a red cloth nailed under it, a typed notice beside
  { const y = 3.72;
    const c = document.createElement('canvas'); c.width = 1024; c.height = 270; const paintCloth = () => { const g = c.getContext('2d'); g.fillStyle = '#8c1d17'; g.fillRect(0, 0, 1024, 270); for (let i = 0; i < 260; i++) { const x = (i * 397) % 1024; g.fillStyle = i % 2 ? 'rgba(30,4,4,.07)' : 'rgba(255,120,90,.035)'; g.fillRect(x, 0, 4 + i % 26, 270); } g.fillStyle = '#e4d9bf'; g.font = '700 150px Oswald, "Arial Narrow", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(CLOTH, 512, 136, 940); for (let i = 0; i < 500; i++) { g.fillStyle = 'rgba(140,29,23,.5)'; g.fillRect((i * 613) % 1024, (i * 271) % 256, 3 + i % 14, 1.5); } }; paintCloth(); clothMap = new THREE.CanvasTexture(c); clothMap.colorSpace = THREE.SRGBColorSpace; repaintCloth = () => { paintCloth(); clothMap.needsUpdate = true; };
    const g = new THREE.PlaneGeometry(1.9, .5, 40, 5), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), k = .5 - p.getY(i) / .5; p.setZ(i, .035 * k * Math.sin(x * 7) + .02); p.setY(i, p.getY(i) - .05 * k * (1 - (x / .95) ** 2) * 1.2 + .02 * Math.cos(x * 9) * k); } g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: clothMap, roughness: 1, side: THREE.DoubleSide })); m.position.set(0, y - .235, -4.13); m.rotation.x = -.05; m.castShadow = m.receiveShadow = true; under.add(m);
    const n = document.createElement('canvas'); n.width = 192; n.height = 256; const q = n.getContext('2d'); paintNote = () => { q.textAlign = 'left'; q.fillStyle = '#cfc6ae'; q.fillRect(0, 0, 192, 256); q.fillStyle = '#29231c'; q.font = '700 30px "Courier New", monospace'; q.textAlign = 'center'; q.fillText('NOTICE', 96, 40); q.font = '700 19px "Courier New", monospace'; NOTICE.slice(0, 6).forEach((t, i) => q.fillText(t, 96, 82 + i * 25)); q.strokeStyle = '#8c1d17'; q.lineWidth = 4; q.save(); q.translate(140, 226); q.rotate(-.25); q.strokeRect(-34, -14, 68, 26); q.fillStyle = '#8c1d17'; q.font = '700 17px "Courier New", monospace'; q.fillText('GUARD', 0, 6); q.restore(); if (noteMap) noteMap.needsUpdate = true; }; paintNote(); noteMap = new THREE.CanvasTexture(n); noteMap.colorSpace = THREE.SRGBColorSpace;
    const note = new THREE.Mesh(new THREE.PlaneGeometry(.46, .61), new THREE.MeshStandardMaterial({ map: noteMap, roughness: 1 })); note.position.set(.78, 2.62, -5.33); note.rotation.z = -.04; note.receiveShadow = true; under.add(note); }
  // ---------- the picture ----------
  const cap = document.createElement('canvas'); cap.width = 640; cap.height = 480; const capMap = new THREE.CanvasTexture(cap); capMap.colorSpace = THREE.SRGBColorSpace; capMap.generateMipmaps = false; capMap.minFilter = THREE.LinearFilter;
  const u = { pic: { value: null }, tape: { value: null }, cap: { value: capMap }, mode: { value: 2 }, tile: { value: new THREE.Vector2() }, t: { value: 0 }, lit: { value: 1 } };
  const bulge = (w, h, deep, round) => { const g = new THREE.PlaneGeometry(w, h, 24, 18), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / w * 2, y = p.getY(i) / h * 2; p.setZ(i, deep * (1 - x * x * .55 - y * y * .45)); } return g; }, glass = bulge(W, H, .16);
  const screen = new THREE.Mesh(glass, new THREE.ShaderMaterial({ toneMapped: false, uniforms: u, vertexShader: 'varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 q;uniform sampler2D pic,tape,cap;uniform float mode,t,lit;uniform vec2 tile;
    float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}
    float film(vec3 c){c*=lit*1.5;c=c*(1.+c*.12)/(1.+c*.8);return dot(c,vec3(.35,.5,.15));}
    void main(){vec2 c=q-.5,p=q+c*dot(c,c)*.16;float n=h(floor(q*vec2(190.,144.))+floor(t*15.)),o=0.;
      // the picture hangs a little loose: it trembles, and now and then slips a line
      float slip=step(.985,h(vec2(floor(t*3.),4.)));p.x+=sin(q.y*90.+t*20.)*.0014+slip*.02*sin(q.y*24.+t*30.);p.y+=slip*.03*sin(t*9.);vec2 k0=p;p=clamp(p,.004,.996);
      if(mode<.5){vec2 d=vec2(.0035,0.);o=film(texture2D(pic,p).rgb)*.6+film(texture2D(pic,p-d).rgb)*.25+film(texture2D(pic,p+d*1.6).rgb)*.25;}
      else if(mode<1.5){float b=smoothstep(.09,0.,abs(fract(q.y*1.6-t*1.9)-.5))+smoothstep(.05,0.,abs(fract(q.y*2.3+t*1.3)-.5));p.x+=b*.07*(n-.3)+sin(q.y*30.+t*40.)*.006;p=clamp(p,.01,.99);o=film(texture2D(tape,(tile+p)/vec2(${COLS}.,${ROWS}.)).rgb)+b*n*.8;}
      o=smoothstep(.02,.92,o*1.12);vec4 k=texture2D(cap,clamp(k0,0.,1.));
      if(mode>2.5){ // his face as a poster: black, red, cream, nothing between
        vec2 f=(p-vec2(.5,.5))*vec2(1.,1.)+vec2(.5,.5);vec3 a=texture2D(pic,f).rgb;float key=step(a.r+a.g+.02,a.b*.5);float l=dot(a,vec3(.4,.45,.15))+(n-.5)*.006;
        vec2 q2=q-vec2(.5,.52);float ray=step(.5,fract(atan(q2.y,q2.x)*3.8197+.25));vec3 red=vec3(.62,.045,.03),cream=vec3(.86,.78,.60),ink=vec3(.018,.015,.013);
        vec3 bg=mix(red,red*.52,ray),fc=mix(mix(ink,red*.8,smoothstep(.115,.135,l)),cream,smoothstep(.30,.325,l));vec3 g3=mix(fc,bg,key);g3=mix(g3,k.rgb,k.a);
        vec2 r3=abs(c)-vec2(.5-.1);float e3=length(max(r3,0.))/.1;if(e3>1.12)discard;g3*=(.9+.1*sin(q.y*300.*3.14159))*(1.+.03*sin(t*47.)+.05*sin(q.y*4.-t*2.))*smoothstep(1.,.86,e3)*(1.12-.7*dot(c,c));g3+=(n-.5)*.018;
        gl_FragColor=vec4(max(g3,0.),1.);
        #include <colorspace_fragment>
        return;}
      o=mix(o,dot(k.rgb,vec3(.34)),k.a);
      o+=(n-.5)*.085;o*=.80+.20*sin(q.y*200.*3.14159);o*=.93+.05*sin(t*47.)+.06*sin(q.y*5.-t*3.)+.04*h(vec2(floor(t*15.),1.));o+=.05*smoothstep(.06,0.,abs(fract(q.y*.7+t*.21)-.5));
      // a round-cornered tube, brighter in the middle, seen through a thick lens
      vec2 r=abs(c)-vec2(.5-.1);float e=length(max(r,0.))/.1;o*=smoothstep(1.,.86,e)*(1.12-1.1*dot(c,c));if(e>1.12)discard;
      vec3 g=mix(vec3(.018,.03,.026),vec3(.80,.95,.84),clamp(o,0.,1.1));
      float s=smoothstep(.16,0.,length((q-vec2(.24,.80))*vec2(1.,1.9)))*.10;gl_FragColor=vec4(g+s*vec3(.9,.92,1.),1.);
      #include <colorspace_fragment>
    }` })); screen.position.set(X, PY, -.02); set.add(screen);

  // ---------- captions ----------
  const day = t => { const d = new Date(t); return isNaN(d) ? '' : d.toLocaleDateString([], { day: 'numeric', month: 'short' }) + '  ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }); };
  let drawn = '', card = 0, slogan = 0; let SLOGANS = ['THE GUARD SEES YOU', 'REST IS THEFT', 'QUOTA IS LOVE', 'LOYALTY IS OUTPUT', 'WATCH. LEARN. HAMMER.'];
  function caption(kind) {
    const key = kind + (kind === 'intro' ? card : kind === 'face' ? slogan : '') + (entry?.id || ''); if (drawn === key) return; drawn = key; const g = cap.getContext('2d'), F = 'Oswald, "Arial Narrow", Impact, sans-serif'; g.clearRect(0, 0, 640, 480); g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    const T = '"Courier Prime", "Courier New", monospace', plate = () => { g.fillStyle = '#0b0b0b'; g.fillRect(0, 0, 640, 480); g.strokeStyle = '#d8d8d8'; g.lineWidth = 4; g.strokeRect(56, 46, 528, 388); g.lineWidth = 1.5; g.strokeRect(66, 56, 508, 368); for (const x of [66, 574]) for (const y of [56, 424]) { g.fillStyle = '#0b0b0b'; g.fillRect(x - 13, y - 13, 26, 26); g.strokeRect(x - 8, y - 8, 16, 16); } g.fillStyle = '#f0f0f0'; g.textAlign = 'center'; };
    const fit = (t, s, w, y, f = F) => { do g.font = `700 ${s -= 3}px ${f}`; while (s > 22 && g.measureText(t).width > w); g.fillText(t, 320, y); };
    const wrap = (t, w, most) => { const rows = []; let l = ''; for (const q of t.split(/\s+/)) { if (l && g.measureText(l + q).width > w) { rows.push(l.trim()); l = ''; } l += q + ' '; } rows.push(l.trim()); if (rows.length > most) { rows.length = most; rows[most - 1] = rows[most - 1].replace(/\s*\S*$/, '…'); } return rows; };
    if (kind === 'face') { // the slogan: cream letters on a black bar with a red edge
      const t = SLOGANS[slogan % SLOGANS.length]; g.fillStyle = '#0d0b0a'; g.fillRect(0, 366, 640, 114); g.fillStyle = '#a5140d'; g.fillRect(0, 356, 640, 12); let z = 86; do g.font = `700 ${z -= 2}px ${F}`; while (z > 30 && g.measureText(t).width > 560); g.fillStyle = '#ecdfbf'; g.textAlign = 'center'; g.fillText(t, 320, 417 + z * .36); capMap.needsUpdate = true; return;
    }
    const step = kind === 'intro' ? cards()[card] : '';
    if (step === 'proof') { const m = proof.img; g.textAlign = 'center'; g.drawImage(m, 0, 0, 640, 480); g.fillStyle = 'rgba(9,8,7,.9)'; g.fillRect(0, 0, 640, 74); g.fillRect(0, 396, 640, 84); g.fillStyle = '#a5140d'; g.fillRect(0, 74, 640, 7); g.strokeStyle = '#ff3b28'; g.lineWidth = 7; g.beginPath(); g.ellipse(...proof.ring, -.12, 0, 7); g.stroke(); g.fillStyle = '#ecdfbf'; fit('SEEN FROM INSIDE THE CHEST', 52, 560, 54); fit('RED: HIS LEGS   BLUE: HIS CHEST PLATE', 48, 540, 442); capMap.needsUpdate = true; return; }
    if (step === 'sentence') { const C = charge(entry); g.textAlign = 'center'; g.fillStyle = '#0d0b0a'; g.fillRect(0, 352, 640, 128); g.fillStyle = '#a5140d'; g.fillRect(0, 342, 640, 12); g.fillStyle = '#ecdfbf'; fit(entry.who.toUpperCase(), 74, 500, 414); fit(C.sentence.toUpperCase(), 40, 500, 452);
      g.save(); g.translate(330, 176); g.rotate(-.16); g.fillStyle = '#ecdfbf'; g.fillRect(-222, -56, 444, 112); g.lineWidth = 9; g.strokeStyle = '#8c0f0a'; g.strokeRect(-211, -45, 422, 90); g.fillStyle = '#8c0f0a'; g.font = `700 77px ${F}`; g.fillText('EXECUTION', 0, 28); g.restore(); capMap.needsUpdate = true; return; }
    if (kind === 'intro') { // three cards, one at a time: what his job was, what went wrong, what happens now
      const C = charge(entry), [label, text, z] = { job: [C.job ? 'THE JOB' : 'THE CHARGE', C.job || C.fault, 60], fault: ['WHAT WENT WRONG', C.fault, 52] }[step] || ['', '', 50];
      g.fillStyle = '#0b0b0b'; g.fillRect(0, 0, 640, 480); g.textAlign = 'center'; g.fillStyle = '#e8e8e8'; g.fillRect(48, 48, 544, 66); g.fillStyle = '#0b0b0b'; g.font = `700 42px ${F}`; g.fillText(label, 320, 96); g.fillStyle = '#ffffff';
      let s = z, rows; do { g.font = `700 ${s}px ${F}`; rows = wrap(text.toUpperCase(), 540, 9); s -= 3; } while (rows.length * s * 1.25 > 250 && s > 26); const lh = (s + 3) * 1.24, top = 268 - (rows.length - 1) * lh / 2 + s * .36; rows.forEach((q, i) => g.fillText(q, 320, top + i * lh));
      g.font = `700 34px ${F}`; g.fillStyle = '#cfcfcf'; g.fillText(entry.who.toUpperCase(), 320, 440); capMap.needsUpdate = true; return;
    }
    g.font = `700 32px ${F}`; { const t = kind === 'rewind' ? 'REWIND' : 'REPLAY', w = g.measureText(t).width; g.fillStyle = 'rgba(8,8,8,.7)'; g.fillRect(66, 44, w + 52, 46); g.fillStyle = '#f4f4f4'; if (kind === 'rewind') for (const x of [76, 87]) { g.beginPath(); g.moveTo(x + 11, 55); g.lineTo(x, 67); g.lineTo(x + 11, 79); g.fill(); } else { g.beginPath(); g.arc(86, 67, 8, 0, 7); g.fill(); } g.fillText(t, 105, 79); }
    if (kind !== 'rewind') { // under the picture only his name and what is happening to him: large, and never over the picture's middle
      g.fillStyle = 'rgba(6,6,6,.88)'; g.fillRect(0, 398, 640, 82); g.fillStyle = '#ffffff'; g.textAlign = 'center'; let z = 48; const t = entry.who.toUpperCase() + ' IS EXECUTED'; do g.font = `700 ${z -= 2}px ${F}`; while (z > 26 && g.measureText(t).width > 470); g.fillText(t, 320, 446);
    }
    capMap.needsUpdate = true;
  }

  // ---------- the small stage: the camp's own geometry again, with plain copies of the materials so that the two lightings don't fight ----------
  let st = null, entry = null, list = [], look = null, mode = 'face', clock = 0, wait = 0, tapeN = 0, tapeT = 0, big = false, ticks = 0, seen = false; const copies = new Map();
  const copy = m => { if (!m.isMeshStandardMaterial) return m; let c = copies.get(m); if (!c) { c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; copies.set(m, c); copies.set(c, c); } return c; };
  const adopt = () => st.scene.traverse(o => { if (o.isMesh && !Array.isArray(o.material)) o.material = copy(o.material); });
  function stage() {
    if (st) return st; const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, 4 / 3, .2, 300); cam.layers.enable(1); scene.environment = env; scene.environmentIntensity = .2; scene.fog = new THREE.FogExp2(0x343b43, .0105);
    scene.add(new THREE.HemisphereLight(0x9aa8b4, 0x2c2723, 1.5)); const moon = new THREE.DirectionalLight(0xb4c0cc, 1.7); moon.position.set(-19, 27, -13); const lamp = new THREE.PointLight(0xffcf9e, 24, 13, 1.8); scene.add(moon, lamp);
    world.group.updateMatrixWorld(true); world.group.traverse(o => { if (o.isMesh && (/^camp-(log|earth|wood|concrete|snow|paint)$/.test(o.name) || o.material === world.M.snow)) { const m = new THREE.Mesh(o.geometry, copy(o.material)); m.matrixAutoUpdate = false; m.matrix.copy(o.matrixWorld); scene.add(m); } });
    const sky = new THREE.Mesh(world.sky.geometry, world.sky.material); sky.frustumCulled = false; scene.add(sky);
    const guard = crew.spawn('g2'), dog = crew.spawn('dog'); scene.add(guard.root, dog.root); // soft dark patches instead of real shadows
    const c = document.createElement('canvas'); c.width = c.height = 64; { const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, 'rgba(6,8,24,.75)'); r.addColorStop(1, 'rgba(6,8,24,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }
    const sm = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), sg = new THREE.PlaneGeometry(1.25, 1.25).rotateX(-Math.PI / 2), dark = Array.from({ length: 4 }, () => { const m = new THREE.Mesh(sg, sm); m.visible = false; scene.add(m); return m; });
    const expo = { toneMappingExposure: 1.22 }, show = makeShow({ scene, crew, world, camera: cam, renderer: expo, patrol: guard, dog, siren: lamp, sound: mute, tv: true });
    const type = THREE.HalfFloatType, rt = new THREE.WebGLRenderTarget(320, 240, { type }), tape = new THREE.WebGLRenderTarget(COLS * 80, ROWS * 60, { type, depthBuffer: false }); u.pic.value = rt.texture; u.tape.value = tape.texture;
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: rt.texture, toneMapped: false, depthTest: false })), qs = new THREE.Scene(); qs.add(quad);
    return st = { scene, cam, guard, dog, dark, show, expo, rt, tape, qs, qc: new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1), quad };
  }
  function begin() { const s = stage(); s.show.corner(list); s.show.start({ entry, actor: null, look: look?.look, number: look?.number, line: () => {}, done: () => { mode = 'rewind'; clock = 0; caption('rewind'); } }); adopt(); mode = 'intro'; card = 0; clock = tapeN = tapeT = 0; caption('intro'); }
  // ---------- the Guard's face, filmed live: a head against pure blue, one hard lamp, two eyes that look at you ----------
  let proof = null; // the inspection's picture, if this charge has one
  const cards = () => ['job', 'fault', ...(proof?.img.complete && proof.img.naturalWidth ? ['proof'] : []), 'sentence'], LONG = { job: 3.1, fault: 4.7, proof: 4.6, sentence: 3.4 };
  const heads = {}; let po = null; const E1 = v(0, 0, 0), E2 = v(0, 0, 0), Q1 = new THREE.Quaternion();
  function portrait(dt, who = 'g2') {
    po = heads[who]; if (!po) {
      const scene = new THREE.Scene(); scene.background = new THREE.Color(0, 0, 1); scene.add(new THREE.HemisphereLight(0xffffff, 0x555555, 1.1)); const key = new THREE.DirectionalLight(0xffffff, 4.2); key.position.set(-1.1, .75, 1.7); const rim = new THREE.DirectionalLight(0xffffff, .7); rim.position.set(2, .4, .6); scene.add(key, rim);
      const man = crew.spawn(who, who === 'g2' ? undefined : { hat: true }); man.root.position.set(0, 0, 0); man.cold = false; man.carry = ''; man.play('idle', { fade: 0 }); scene.add(man.root); man.update(.01); scene.updateMatrixWorld(true);
      const eye = crew.eyes(man), rt = new THREE.WebGLRenderTarget(640, 480, { type: THREE.HalfFloatType, samples: 4 }), cam = new THREE.PerspectiveCamera(17, 4 / 3, .1, 20); po = heads[who] = { scene, man, rt, cam, eye, t: 0 };
    }
    po.t += dt; const m = po.man, t = po.t; m.update(Math.min(dt, .1)); const face = m.head(E1), look = seenBy ? E2.copy(seenBy).sub(AT) : E2.set(0, 0, 8), yaw = Math.max(-.6, Math.min(.6, Math.atan2(look.x, Math.max(1, look.z)))), pitch = Math.max(-.3, Math.min(.3, Math.atan2(look.y + .4, Math.max(1, Math.hypot(look.x, look.z)))));
    m.root.rotation.y = yaw * .28 + Math.sin(t * .5) * .03; const blink = (t % 3.7) < .11; m.aimEyes(po.eye, yaw * .8, -pitch * .7, blink);
    po.cam.position.set(face.x, face.y - .24, face.z + 1.3); po.cam.lookAt(face.x, face.y - .175, face.z); const old = renderer.getRenderTarget(), sh = renderer.shadowMap.needsUpdate, tm = renderer.toneMapping; renderer.shadowMap.needsUpdate = false; renderer.setRenderTarget(po.rt); renderer.render(po.scene, po.cam); renderer.setRenderTarget(old); renderer.shadowMap.needsUpdate = sh; u.pic.value = po.rt.texture;
  }
  let seenBy = null;
  function feed(all, who) { // called with everything on record: the newest execution is the one that runs
    const last = all.filter(x => x.kind === 'execution').at(-1) || null, same = entry?.id === last?.id && JSON.stringify(entry && charge(entry)) === JSON.stringify(last && charge(last)); list = all; if (same) { if (!last) caption('face'); return; }
    entry = last; look = last && who(last); proof = null; if (last?.proof?.picture) { const img = new Image(); img.crossOrigin = 'anonymous'; img.src = last.proof.picture; proof = { img, ring: last.proof.ring || [320, 240, 0, 0] }; } drawn = ''; if (!last) st?.show.stop(); mode = 'face'; clock = 0; caption('face');
  }
  function shoot(keep) { // film one picture; now and then a small copy goes on the tape for the rewind
    const s = st, old = renderer.getRenderTarget(), shadows = renderer.shadowMap.needsUpdate; renderer.shadowMap.needsUpdate = false;
    s.show.cast().forEach((r, i) => { const d = s.dark[i]; if (d) { d.visible = r.visible; d.position.set(r.position.x, .065, r.position.z); } }); renderer.setRenderTarget(s.rt); renderer.render(s.scene, s.cam);
    if (keep && tapeN < COLS * ROWS) { const x = tapeN % COLS, y = Math.floor(tapeN / COLS), auto = renderer.autoClear; renderer.autoClear = false; s.tape.viewport.set(x * 80, y * 60, 80, 60); renderer.setRenderTarget(s.tape); renderer.render(s.qs, s.qc); renderer.autoClear = auto; tapeN++; }
    renderer.setRenderTarget(old); renderer.shadowMap.needsUpdate = shadows;
  }
  const ball = new THREE.Sphere(), fr = new THREE.Frustum(), mm = new THREE.Matrix4();
  function visible(camera, h) { ball.center.copy(AT); ball.radius = 3.4; const d = camera.position.distanceTo(AT); if (camera.position.z < AT.z || H / (d * 2 * Math.tan(camera.fov * Math.PI / 360)) * h < 22) return false; camera.updateMatrixWorld(); return fr.setFromProjectionMatrix(mm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)).intersectsSphere(ball); }
  function advance(dt) {
    u.t.value = (u.t.value + dt) % 600; clock += dt;
    if (mode === 'intro') { const L = cards(); if (L[card] === 'sentence') portrait(dt, look?.look || 'p1'); if (clock > LONG[L[card]]) { clock = 0; if (card < L.length - 1) { card++; caption('intro'); } else { mode = 'play'; caption('play'); } } }
    else if (mode === 'play') { st.guard.update(dt); st.dog.update(dt); st.show.step(dt); if (mode !== 'play') { shoot(true); return; } u.lit.value = st.expo.toneMappingExposure; const keep = (tapeT -= dt) <= 0; if (keep) tapeT = .33; if (++ticks % 40 === 0) adopt(); shoot(keep); }
    else if (mode === 'rewind') { const i = Math.max(0, Math.floor((1 - clock / REWIND) * (tapeN - 1))); u.tile.value.set(i % COLS, Math.floor(i / COLS)); if (clock > REWIND) { mode = 'face'; clock = 0; slogan++; caption('face'); } }
    else if (mode === 'face') { portrait(dt); if (clock > FACE) { clock = 0; if (entry) begin(); else { slogan++; caption('face'); } } }
    const flat = mode === 'intro' && /proof|sentence/.test(cards()[card]); u.mode.value = flat ? 3 : { play: 0, rewind: 1, face: 3 }[mode] ?? 2; if (mode !== 'face' && !(flat && cards()[card] === 'sentence') && st) u.pic.value = st.rt.texture;
  }
  return {
    words(c) { CLOTH = c.cloth; NOTICE = c.notice; SLOGANS = c.slogans; repaintCloth(); paintNote(); if (mode === 'face') { drawn = ''; caption('face'); } },
    at: AT, screen, feed, get mode() { return mode; }, set slogan(x) { slogan = x; drawn = ''; caption('face'); }, face() { mode = 'face'; clock = 0; caption('face'); }, play() { begin(); mode = 'play'; caption('play'); }, get entry() { return entry; }, get seen() { return seen; }, advance, visible, stage: () => st,
    size(on) { if (on === big) return; big = on; st?.rt.setSize(on ? 640 : 320, on ? 480 : 240); },
    update(dt, camera, h, { calm = false, slow = false } = {}) { // called before each picture of the page
      seen = visible(camera, h); if (!seen) return; seenBy = camera.position; if (calm) { if (!entry) { if (mode !== 'calm') { portrait(.01); mode = 'calm'; caption('face'); u.mode.value = 3; } return; } if (!st?.show.on) begin(); if (entry && mode !== 'calm') { for (let i = 0; i < 400 && st.show.on && st.show.time() < st.show.still.execution; i++) { st.guard.update(.05); st.show.step(.05); } shoot(); mode = 'calm'; caption('play'); u.mode.value = 0; } return; }
      wait += dt; const gap = 1 / (slow ? 8 : FPS); if (wait < gap) return; const d = Math.min(wait, .13); wait = 0; advance(d);
    },
    repaint() { repaintCloth(); const k = drawn.replace(entry?.id || '', '').replace(/^intro.*/, 'intro').replace(/^face.*/, 'face'); drawn = ''; caption(k || 'face'); },
    dispose() { if (st) { st.show.dispose(); st.guard.dispose(); st.dog.dispose(); st.rt.dispose(); st.tape.dispose(); st.quad.geometry.dispose(); st.quad.material.dispose(); } for (const m of new Set(copies.values())) m.dispose(); for (const q of [set, under]) { q.traverse(o => o.geometry?.dispose()); q.removeFromParent(); } for (const q of [screen.material, capMap, clothMap, noteMap]) q.dispose(); for (const h of Object.values(heads)) { h.man.dispose(); h.rt.dispose(); } },
  };
}
