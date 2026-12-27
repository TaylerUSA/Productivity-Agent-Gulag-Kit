// The booth on top of the watchtower: a dark cabin with one small screen per prisoner. The dial clicks from one to the next; whoever is picked fills the picture.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const v = (x, y, z) => new THREE.Vector3(x, y, z), ease = k => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2, ORDER = [5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3, 4];
const VERT = 'varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', FLAT = 'varying vec2 q;void main(){q=uv;gl_Position=vec4(position.xy,0.,1.);}';
const TUBE = `uniform sampler2D pic,tag;uniform float t,on,pick,snow,aspect,box,curve,has;varying vec2 q;float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}
void main(){vec2 c=q-.5;vec2 p=q+c*dot(c,c)*curve;float n=h(floor(q*vec2(320.,240.))+floor(t*24.)*7.);vec2 s=p-.5;float r=aspect/box;if(r>1.)s.x/=r;else s.y*=r;vec2 u=s+.5;u.x+=(h(vec2(floor(q.y*90.),floor(t*30.)))-.5)*snow*.12;
vec3 k=has>.5?texture2D(pic,clamp(u,.002,.998)).rgb:vec3(.01,.02,.016);k=mix(k,vec3(dot(k,vec3(.3,.55,.15)))*vec3(.82,1.02,.90),.38);k=k*1.15+vec3(.006,.012,.010);k=mix(k,vec3(n*n*.8),snow);
vec4 g=texture2D(tag,p);k=mix(k,g.rgb,g.a*(1.-snow));k*=.86+.14*sin(q.y*(curve>.05?170.:420.)*3.14159);k*=1.-dot(c,c)*(curve>.05?1.3:.7);k+=(n-.5)*.03;
vec2 e=.5-abs(p-.5);float b=min(e.x*box,e.y);k=mix(k,vec3(1.,.62,.16)*1.6,pick*(1.-smoothstep(.035,.05,b)));k*=on;gl_FragColor=vec4(max(k,0.),1.);
#include <colorspace_fragment>
}`;
export function makeBooth({ renderer, crew, base, reels, scene: camp, airy, sound, list, bench, onDive = () => {}, onLoad = () => {} }) {
  let S = null, loading = null, on = false, mode = 'room', sel = 0, turn = 0, turnTo = 0, auto = 0, t = 0, fly = null, due = 0, one = null, W = 1, H = 1, count = 0;
  const cam = new THREE.PerspectiveCamera(48, 1, .02, 60), blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); blank.needsUpdate = true;
  const tube = (vert, curve) => new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: TUBE, toneMapped: false, depthTest: vert === VERT, depthWrite: vert === VERT, uniforms: { pic: { value: blank }, tag: { value: blank }, t: { value: 0 }, on: { value: 1 }, pick: { value: 0 }, snow: { value: 0 }, aspect: { value: 16 / 9 }, box: { value: 4 / 3 }, curve: { value: curve }, has: { value: 0 } } });
  // ---------- the one large picture ----------
  const full = { scene: new THREE.Scene(), cam: new THREE.Camera(), mat: tube(FLAT, .02) }; { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), full.mat); m.frustumCulled = false; full.scene.add(m); }
  const eye = new THREE.PerspectiveCamera(38, 4 / 3, .2, 200); eye.layers.enable(1);
  async function load() {
    const g = (await new GLTFLoader().loadAsync(base + 'booth.glb')).scene, scene = new THREE.Scene(); scene.background = new THREE.Color(0x05070a); scene.add(g); g.updateMatrixWorld(true); const N = n => g.getObjectByName(n), spot = n => N(n).getWorldPosition(v(0, 0, 0));
    g.traverse(o => { if (o.isMesh && o.material.name === 'wood') o.material.color.setScalar(1.25); });
    scene.add(new THREE.HemisphereLight(0x9fb0c8, 0x54483c, 1.35)); const L = [['Lamp_Light', 0xffb060, 2.6], ['Stove_Light', 0xff5a20, 1.3], ['Dial_Light', 0xffd090, .4]].map(([n, c, p]) => { const l = new THREE.PointLight(c, p, 4, 1.8); l.position.copy(spot(n)); scene.add(l); return l; });
    const glow = new THREE.PointLight(0x9fd8bd, .9, 3, 1.6); glow.position.set(0, 1.15, .55); scene.add(glow); const back = new THREE.PointLight(0xc8d4e0, .8, 2.4, 1.2); back.position.set(.5, 2.1, -.95); scene.add(back); // what the screens throw back into the room
    const tubes = ORDER.map((i, k) => { const m = N('Screen_' + String(i).padStart(2, '0')), c = document.createElement('canvas'); c.width = 384; c.height = 288; const tag = new THREE.CanvasTexture(c); tag.colorSpace = THREE.SRGBColorSpace; m.material = tube(VERT, .16); m.material.uniforms.tag.value = tag; m.userData.k = k; return { m, u: m.material.uniforms, c, tag, sig: '', at: m.getWorldPosition(v(0, 0, 0)), dir: v(0, 0, -1).applyQuaternion(m.getWorldQuaternion(new THREE.Quaternion())) }; });
    const man = crew.spawn('g2'); man.carry = ''; man.root.position.copy(spot('Guard_Sit')); man.root.position.y = 0; man.play('g_reach', { fade: 0, at: 0 }); scene.add(man.root);
    // the camp below, filmed from up here and hung behind the glass
    const rt = new THREE.WebGLRenderTarget(512, 384, { type: THREE.HalfFloatType }), out = new THREE.PerspectiveCamera(52, 4 / 3, .5, 300); out.position.set(2.2, 12.4, -4.6); out.lookAt(.4, 0, 4.6); out.layers.enable(1); const pane = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 3.3), new THREE.MeshBasicMaterial({ map: rt.texture })); pane.rotation.y = Math.PI; pane.position.set(0, 1.75, 3.2); scene.add(pane);
    const d = N('Dial'); return { scene, g, tubes, man, rt, out, dial: d, dq: d.quaternion.clone(), L, home: (p => ({ p, q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(p, v(-.02, 1.2, .98), v(0, 1, 0))) }))(v(-.16, 2.02, -1.12)) };
  }
  const tagOf = (s, d) => { const sig = d ? [d.name, d.done, d.of, d.bad].join('|') : '-'; if (s.sig === sig) return; s.sig = sig; const g = s.c.getContext('2d'); g.clearRect(0, 0, 384, 288); g.textBaseline = 'alphabetic'; s.tag.needsUpdate = true; if (!d) { g.fillStyle = '#7f9488'; g.font = '700 30px Oswald, "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.fillText('EMPTY BENCH', 192, 154); return; }
    g.fillStyle = 'rgba(6,9,8,.80)'; g.fillRect(0, 232, 384, 56); g.fillStyle = d.bad ? '#ff6a4a' : '#e9f1e6'; g.font = '700 36px Oswald, "Arial Narrow", sans-serif'; g.textAlign = 'left'; g.fillText(String(d.name).toUpperCase().slice(0, 12), 28, 271); g.textAlign = 'right'; g.fillStyle = '#e9f1e6'; g.fillText(d.of ? d.done + ' OF ' + d.of : '', 356, 271);
    if (!d.reel) { g.textAlign = 'center'; g.fillStyle = '#c9d8cc'; g.font = '700 26px Oswald, "Arial Narrow", sans-serif'; g.fillText('NO PICTURE', 192, 130); } };
  const hook = (u, name, rank) => { const x = name ? reels.show(name, rank) : null, im = x?.image; u.pic.value = x || blank; u.has.value = x ? 1 : 0; if (im) u.aspect.value = (im.videoWidth || im.naturalWidth || im.width || 16) / (im.videoHeight || im.naturalHeight || im.height || 9); };
  function lens() { const a = W / H; cam.aspect = a; cam.fov = Math.min(86, Math.max(48, 2 * Math.atan(Math.tan(.56) / a) * 180 / Math.PI)); }
  const front = k => { const s = S.tubes[k], p = s.at.clone().addScaledVector(s.dir, .30); return { p, q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(p, s.at, v(0, 1, 0))) }; };
  function click(k) { const n = Math.max(1, Math.min(12, list().length)); k = (k % n + n) % n; if (k === sel) return; const step = ((k - sel) % 12 + 12) % 12; sel = k; turnTo += step; due = t + .14; if (mode === 'room') S.man.play('g_click', { at: 0, fade: .08 }); S.tubes[k].u.snow.value = 1; sound.play('dial-and-relay', .5); }
  function dive(k) { if (!S || mode !== 'room' || !list()[k]) return; if (k !== sel) click(k); fly = { a: { p: cam.position.clone(), q: cam.quaternion.clone() }, b: front(k), t: 0, time: 1.25, then: () => { mode = 'one'; one = list()[k]?.id; full.mat.uniforms.snow.value = 1; sound.play('tube-change-' + (1 + k % 4), .5); onDive(one); } }; mode = 'fly'; }
  function leave() { if (mode !== 'one') return false; const f = front(Math.min(11, Math.max(0, list().findIndex(d => d.id === one)))); one = null; mode = 'fly'; fly = { a: f, b: S.home, t: 0, time: 1, then: () => { mode = 'room'; auto = 0; } }; return true; }
  function next(n) { const l = list(); if (!l.length) return; const i = l.findIndex(d => d.id === one), k = ((i < 0 ? 0 : i + n) + l.length) % l.length; one = l[k].id; sel = Math.min(k, 11); full.mat.uniforms.snow.value = 1; sound.play('tube-change-' + (1 + k % 4), .5); onDive(one); }
  const ray = new THREE.Raycaster();
  function pick(mouse) { if (!S || mode !== 'room') return -1; ray.setFromCamera(mouse, cam); const h = ray.intersectObjects(S.tubes.map(s => s.m), false)[0]; return h && list()[h.object.userData.k] ? h.object.userData.k : -1; }
  function step(dt) {
    if (!on || !S) return; t += dt; count++; const l = list();
    if (mode === 'room') { auto += dt; if (auto > 2.6 && l.length > 1) { auto = 0; click(sel + 1); } }
    if (t >= due) turn = Math.min(turnTo, turn + dt * 26); S.dial.quaternion.copy(S.dq).multiply(new THREE.Quaternion().setFromAxisAngle(v(0, 0, 1), (Math.floor(turn) + Math.min(1, (turn % 1) * 1.6)) * Math.PI / 6));
    S.L[0].intensity = 2.6 + Math.sin(t * 31) * .05; S.L[1].intensity = 1.3 + Math.sin(t * 9) * .2 + Math.sin(t * 23) * .12; if (mode !== 'one') S.man.update(dt);
    if (fly) { fly.t = Math.min(1, fly.t + dt / fly.time); const e = ease(fly.t); cam.position.lerpVectors(fly.a.p, fly.b.p, e); cam.quaternion.slerpQuaternions(fly.a.q, fly.b.q, e); if (fly.t >= 1) { const f = fly; fly = null; f.then(); } } else if (mode === 'room') { cam.position.copy(S.home.p); cam.position.x += Math.sin(t * .4) * .012; cam.position.y += Math.sin(t * .6) * .008; cam.quaternion.copy(S.home.q); }
    if (mode !== 'one') S.tubes.forEach((s, k) => { const u = s.u, d = l[k], n = Math.max(1, l.length); u.t.value = t + k; u.snow.value = Math.max(0, u.snow.value - dt * 4); u.pick.value += ((k === sel ? 1 : 0) - u.pick.value) * Math.min(1, dt * 18); tagOf(s, d); hook(u, d?.reel, ((k - sel) % n + n) % n); });
    const u = full.mat.uniforms; u.t.value = t; u.snow.value = Math.max(0, u.snow.value - dt * 2.6); if (mode === 'one') hook(u, l.find(d => d.id === one)?.reel, 0);
  }
  const put = r => { const y = H - r.y - r.h; renderer.setViewport(r.x, y, r.w, r.h); renderer.setScissor(r.x, y, r.w, r.h); };
  function draw(w, h, rects, slow, zone = { x: 0, w }) {
    W = zone.w; H = h; if (!S) { renderer.setClearColor(0x0a0c0b, 1); renderer.clear(); return; } lens(); cam.updateProjectionMatrix();
    if (mode === 'one' && rects) { // two pictures between the words of the page: the work large, the bench small
      renderer.setViewport(0, 0, w, h); renderer.setClearColor(0x0a0c0b, 1); renderer.clear(); renderer.setScissorTest(true); const keep = renderer.autoClear; renderer.autoClear = false;
      if (rects.big) { full.mat.uniforms.box.value = rects.big.w / rects.big.h; put(rects.big); renderer.render(full.scene, full.cam); }
      if (rects.small && bench(one, eye)) { if (count % 90 === 1) airy(); eye.aspect = rects.small.w / rects.small.h; eye.updateProjectionMatrix(); put(rects.small); renderer.clear(); renderer.shadowMap.needsUpdate = count % 6 === 0; const bg = camp.background; renderer.render(camp, eye); camp.background = bg; }
      renderer.autoClear = keep; renderer.setScissorTest(false); renderer.setViewport(0, 0, w, h); return;
    }
    if (count % (slow ? 45 : 5) === 1 || !S.shot) { S.shot = true; airy(); renderer.setRenderTarget(S.rt); renderer.render(camp, S.out); renderer.setRenderTarget(null); }
    renderer.shadowMap.needsUpdate = false; renderer.setViewport(zone.x, 0, zone.w, h); renderer.render(S.scene, cam); renderer.setViewport(0, 0, w, h);
  }
  return { get on() { return on; }, get mode() { return mode; }, get one() { return one; }, get sel() { return sel; }, get parts() { return S; }, cam, full, eye, step, draw, pick, dive, leave, next, click, hold: () => { auto = -4; },
    enter() { on = true; if (S) S.man.play('g_reach', { fade: .3, at: 0 }); mode = 'room'; fly = null; auto = 0; one = null; loading ||= load().then(s => { S = s; }); return loading.then(() => onLoad(), e => { loading = null; on = false; onLoad(e); }); }, exit() { on = false; one = null; fly = null; mode = 'room'; },
    dispose() { S?.man.dispose(); S?.rt.dispose(); S?.g.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.map?.dispose(); o.material.dispose(); } }); full.mat.dispose(); } };
}
