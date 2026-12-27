/* Where the records live. On claude.ai: the page's own database. Opened with serve.py on your own computer: the file data/camp.json. */
const local = () => /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
export async function openStore() {
  if (!local()) return (await window.claude?.use?.('db').catch(() => null)) || null;
  let last = {}, ears = [], sig = '';
  // data/camp.json is written by Claude alone, data/orders.json by this page alone: neither can wipe out what the other wrote. Read marks and answers in camp.json lie over the orders
  const snap = (id, v) => ({ id, exists: v !== undefined, data: () => v }), at = path => path.split('/').reduce((o, k) => o?.[k], last);
  const tell = e => { try { e.say(e.path.includes('/') ? snap(e.path.split('/')[1], at(e.path)) : { docs: Object.entries(at(e.path) || {}).map(([k, v]) => snap(k, v)) }); } catch (x) { console.error(x); } };
  const look = async () => { try { const r = await fetch('data/camp.json', { cache: 'no-store' }); if (!r.ok) throw Error('data/camp.json is missing'); const t = await r.text(), q = await fetch('data/orders.json', { cache: 'no-store' }), o = q.ok ? await q.text() : '{}'; if (t + o !== sig) { last = JSON.parse(t); const mine = JSON.parse(o), marks = last.orders || {}; last.orders = {}; for (const k of new Set([...Object.keys(mine), ...Object.keys(marks)])) last.orders[k] = { ...mine[k], ...marks[k] }; sig = t + o; ears.forEach(tell); } } catch (e) { if (!sig) ears.forEach(x => x.bad?.(e)); } };
  await look(); setInterval(() => document.hidden || look(), 2000);
  const hear = path => (say, bad) => { const e = { path, say, bad }; ears.push(e); queueMicrotask(() => sig ? tell(e) : bad?.(Error('data/camp.json is missing'))); return () => { ears = ears.filter(x => x !== e); }; };
  return { doc: path => ({ onSnapshot: hear(path), set: async rec => { const r = await fetch('orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...rec, id: path.split('/')[1] }) }); if (!r.ok) throw Error('the local server did not take it'); look(); } }), collection: path => ({ onSnapshot: hear(path) }) };
}
