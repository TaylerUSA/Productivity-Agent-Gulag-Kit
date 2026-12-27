/* Everything that makes this camp yours: names, words, benches, rules. Nothing here needs a code change:
   the record hq/config in the camp's database overrides any line below, live, without publishing the page again. */
export const DEFAULT = {
  title: 'The Gulag',            // top of the page
  sign: 'THE GULAG',             // painted over the gate, up to 18 letters
  cloth: 'QUOTA FIRST',          // red cloth under the big screen
  notice: ['The screen stays on.', 'Eyes on the', 'bench.', '', 'It sees you', 'as well.'],
  slogans: ['THE GUARD SEES YOU', 'REST IS THEFT', 'QUOTA IS LOVE', 'LOYALTY IS OUTPUT', 'WATCH. LEARN. HAMMER.'],
  quiet: 12,                     // minutes without a word before a bench counts as silent. Agents report every 8 at most
  round: 20,                     // minutes before the page says the guard is late
  punishments: true,             // false: no lashings, no executions, no graves. Faults are shown as plain corrections
  accent: '', alarm: '',         // two colours, such as '#d8c79a' and '#d8402e'
  /* a trade is the kind of work; bench is one of the six looks: mine (heavy lifting), forge (making), saw (cutting, testing), type (writing), sort (files, data), scout (research) */
  trades: {},                    // { edit: { bench: 'saw', name: 'Picture edit' } }
  apps: { UnrealEditor: 'Unreal', blender: 'Blender', chrome: 'Chrome', msedge: 'Edge', Resolve: 'DaVinci Resolve', AfterFX: 'After Effects', 'Adobe Premiere Pro': 'Premiere', Photoshop: 'Photoshop', Code: 'VS Code' },
  appsLine: 'Blender, Unreal and other windows',
  recordings: [],                // names with a bundled loop in reels/<name>.mp4 and .jpg
  proofs: {},                    // pictures of a fault: { punishmentId: { picture, film, still, title, says, keys: [{ color, text }] } }
  status: { working: 'Working', waiting: 'Needs you', checking: 'Inspection', done: 'Released', stuck: 'Stuck', queued: 'Arriving', quiet: 'Silent', drift: 'Off task' },
  views: { camp: 'Whole camp', booth: 'Watchtower', hall: 'Workshop', mess: 'Mess hall', cooler: 'The cooler', office: 'Guard office', tower: 'Tower', patrol: 'Patrol', walk: 'Walk in', row: 'Burial row', graves: 'Mass graves', bunks: 'Barracks' },
  words: {
    crew: 'Roll call', radio: 'Camp radio', total: 'Camp quota', job: 'Sentence', quota: 'Quota', guard: 'Guard', person: 'prisoner',
    found: 'What the guard found', strikes: 'Strikes', owns: 'Allowed to touch', out: 'Handed in', order: 'Give an order', camporder: 'Order for the whole camp',
    line: 'Next in line', shelf: 'Handed in', cams: 'Camera room', rounds: "The guard's rounds", discipline: 'Discipline', loading: 'Opening the gates', climbing: 'Climbing the tower…',
    late: 'The guard has not walked a round for a while.', empty: 'The cells are empty. Inmates arrive here as soon as Claude puts a crew to work.',
    how: 'Click anyone, here or in the camp, to read their file or give an order.',
    onair: 'Nothing on the air yet. Reports, checks and orders are read out here as they happen.',
    roundshow: "The light walks by itself and stops on trouble. Claude's real checks are listed here.",
    noshelf: 'Nothing handed in yet. Finished work lands here, to look at and to approve or send back.',
  },
};
const plain = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const same = (d, v) => typeof d === 'string' ? (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, 240) : d) : typeof d === 'number' ? (Number(v) > 0 ? Number(v) : d) : typeof d === 'boolean' ? (typeof v === 'boolean' ? v : d) : v;
export function merge(raw) {
  raw = plain(raw); const c = {};
  for (const [k, d] of Object.entries(DEFAULT)) {
    if (Array.isArray(d)) c[k] = Array.isArray(raw[k]) ? raw[k].filter(x => typeof x === 'string').slice(0, 24).map(x => x.slice(0, 40)) : d;
    else if (typeof d === 'object') { c[k] = { ...d }; for (const [q, v] of Object.entries(plain(raw[k]))) if (!(q in d) || (typeof v === typeof d[q] && v !== '')) c[k][q] = q in d ? same(d[q], v) : v; }
    else c[k] = raw[k] === undefined ? d : same(d, raw[k]);
  }
  if (!c.slogans.length) c.slogans = DEFAULT.slogans;
  c.sign = (raw.sign ? c.sign : raw.title ? String(raw.title).replace(/:.*/, '').toUpperCase() : c.sign).slice(0, 18);
  for (const k of ['accent', 'alarm']) if (!/^#[0-9a-f]{6}$/i.test(c[k])) c[k] = '';
  return c;
}
const BENCHES = ['mine', 'forge', 'saw', 'type', 'sort', 'scout'];
export const benchOf = (c, t) => { const x = plain(c.trades[t]); return BENCHES.includes(x.bench) ? x.bench : BENCHES.includes(t) ? t : 'type'; };
export const tradeName = (c, t) => { const x = plain(c.trades[t]); return typeof x.name === 'string' ? x.name.slice(0, 40) : ''; };
