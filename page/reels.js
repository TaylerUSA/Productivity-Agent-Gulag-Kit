// Moving pictures of everybody's work: short silent loops. A loop is either bundled (reels/<name>.mp4 and .jpg, named in config.recordings)
// or written on the desk itself: reel: { film, still }. It is only fetched and only runs while somebody can see it, and only a few run at a time.
import * as THREE from 'three';
const KNOWN = new Map(), low = n => String(n || '').trim().toLowerCase();
export function knowReels(names, desks) { const now = new Map(); for (const n of names) if (/^[\w-]+$/.test(n)) now.set(low(n), { film: `reels/${low(n)}.mp4`, still: `reels/${low(n)}.jpg` }); for (const d of desks) if (d.reel?.film) now.set(low(d.name), d.reel); KNOWN.clear(); now.forEach((v, k) => KNOWN.set(k, v)); }
export const reelOf = name => { const n = low(name); return KNOWN.has(n) ? n : ''; };
export const reelKey = name => KNOWN.get(low(name))?.film || '';
export function makeReel(name) { const r = KNOWN.get(low(name)) || {}, v = document.createElement('video'); v.muted = v.loop = v.playsInline = true; v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.preload = 'none'; if (r.still) v.poster = r.still; if (r.film) v.src = r.film; return v; }
export function reelBank(calm) {
  const all = new Map(), MOST = matchMedia?.('(pointer: coarse)').matches ? 3 : 11, api = { hand: null };
  const drop = r => { r.el.pause(); r.el.removeAttribute('src'); r.tex.dispose(); r.still.dispose(); };
  const get = n => { const film = reelKey(n); let r = all.get(n); if (r && r.film !== film) { drop(r); r = null; } if (!r) { const el = makeReel(n), tex = new THREE.VideoTexture(el), s = KNOWN.get(n)?.still, still = s ? new THREE.TextureLoader().load(s) : tex; for (const t of [tex, still]) t.colorSpace = THREE.SRGBColorSpace; r = { n, film, el, tex, still, seen: 0, rank: 0, on: false }; all.set(n, r); } return r; };
  // called every frame by whoever shows it; the lowest rank runs first when not all may run
  api.show = (name, rank = 0) => { const n = reelOf(name); if (!n) return null; if (api.hand) return api.hand(n); const r = get(n); r.seen = performance.now(); r.rank = rank; return r.el.readyState > 1 && !calm() ? r.tex : r.still; };
  api.frame = (name, rank) => { const t = api.show(name, rank); return t?.image && (t.image.videoWidth || t.image.naturalWidth || t.image.width) ? t.image : null; };
  api.tick = () => { if (api.hand) return; const now = performance.now(), want = [...all.values()].filter(r => now - r.seen < 500).sort((a, b) => a.rank - b.rank).slice(0, calm() ? 0 : MOST); for (const r of all.values()) { const on = want.includes(r); if (on !== r.on) { r.on = on; if (on) r.el.play().catch(() => {}); else r.el.pause(); } } };
  api.rest = () => { for (const r of all.values()) if (r.on) { r.on = false; r.el.pause(); } };
  api.dispose = () => { for (const r of all.values()) drop(r); all.clear(); };
  return api;
}
