// Pure rules: no DOM, no storage. Loaded by the page and by logic.test.js.
(function (root) {
  const QUEUE = ['push', 'pull', 'legs', 'push', 'pull'];

  const emptyState = () => ({ v: 1, sessions: [], done: [], steps: {}, draft: {} });

  const nextSlot = (done) => QUEUE.findIndex((_, i) => !done.includes(i));

  // Fills the first open slot of this type; the cycle restarts when all are filled.
  function markDone(done, day) {
    const slot = QUEUE.findIndex((d, i) => d === day && !done.includes(i));
    if (slot < 0) return done;
    const next = [...done, slot];
    return next.length === QUEUE.length ? [] : next;
  }

  function suggest(last, ex, step) {
    if (!last || !last.length) return null;
    const w = Math.max(...last.map((s) => s.w));
    const up = last.length >= ex.sets && last.every((s) => s.w === w && s.r >= ex.max);
    return { w: up ? Math.round((w + step) * 100) / 100 : w, up };
  }

  // Non-negative number, comma or dot decimals; anything else is null.
  function num(text) {
    const t = String(text ?? '').trim().replace(',', '.');
    return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null;
  }

  // A row with no reps is skipped. An empty weight takes the set before it, then the suggestion.
  function readRows(rows, fallback) {
    const sets = [];
    let w = fallback;
    let bad = false;
    for (const row of rows || []) {
      if (!row) continue;
      const typedW = String(row.w ?? '').trim();
      const typedR = String(row.r ?? '').trim();
      if (typedW) w = num(typedW);
      if (!typedR) continue;
      const r = num(typedR);
      if (w === null || !Number.isInteger(r) || r < 1) bad = true;
      else sets.push({ w, r });
    }
    return { sets, bad };
  }

  const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
  const every = (obj, ok) => isObj(obj) && Object.values(obj).every(ok);
  const isSet = (s) => isObj(s) && Number.isFinite(s.w) && s.w >= 0 && Number.isInteger(s.r) && s.r > 0;
  const isSession = (s) =>
    isObj(s) && /^\d{4}-\d{2}-\d{2}$/.test(s.date) && QUEUE.includes(s.day) &&
    every(s.entries, (sets) => Array.isArray(sets) && sets.every(isSet));
  const isDraftRows = (rows) => Array.isArray(rows) && rows.every((r) => r === null || isObj(r));

  const isState = (s) =>
    isObj(s) && s.v === 1 &&
    Array.isArray(s.sessions) && s.sessions.every(isSession) &&
    Array.isArray(s.done) && s.done.every((i) => Number.isInteger(i) && i >= 0 && i < QUEUE.length) &&
    every(s.steps, (n) => Number.isFinite(n) && n > 0) &&
    every(s.draft, (day) => every(day, isDraftRows));

  const api = { QUEUE, emptyState, nextSlot, markDone, suggest, num, readRows, isState };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Logic = api;
})(this);
