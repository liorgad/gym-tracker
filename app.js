(function () {
  const L = window.Logic;
  const KEY = 'gymTracker';
  const $ = (id) => document.getElementById(id);
  const say = (text) => { $('msg').textContent = text; };

  function h(tag, props, ...kids) {
    const el = Object.assign(document.createElement(tag), props);
    el.append(...kids.filter(Boolean));
    return el;
  }
  const ltr = (text) => h('bdi', { dir: 'ltr', textContent: text });

  function load() {
    const raw = localStorage.getItem(KEY);
    if (!raw) return L.emptyState();
    try {
      const s = JSON.parse(raw);
      if (L.isState(s)) return s;
    } catch { /* handled below */ }
    localStorage.setItem(KEY + '-damaged', raw); // never overwrite the only copy
    say('הנתונים השמורים פגומים. שמרתי עותק שלהם והתחלתי מחדש.');
    return L.emptyState();
  }

  let state = load();
  const nextDay = () => L.QUEUE[L.nextSlot(state.done)];
  let day = Object.keys(state.draft)[0] || nextDay(); // reopen an unfinished workout

  // Returns false when nothing was written; callers must not report success then.
  function save(next = state) {
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      say('השמירה נכשלה: אין מקום בדפדפן. הורד גיבוי.');
      return false;
    }
    state = next;
    return true;
  }

  const historyOf = (id) => state.sessions.filter((s) => s.entries[id]?.length);
  const stepOf = (ex) => state.steps[ex.id] || ex.step;
  const suggestion = (ex) => L.suggest(historyOf(ex.id).at(-1)?.entries[ex.id], ex, stepOf(ex));
  // "20 ק"ג: 10, 10, 8" — words instead of 20×10, which reads backwards in Hebrew.
  const setsText = (sets) => sets.reduce((out, s, i) =>
    out + (i && sets[i - 1].w === s.w ? `, ${s.r}` : `${i ? ' | ' : ''}${s.w} ק"ג: ${s.r}`), '');

  function card(ex) {
    const sug = suggestion(ex);
    const history = historyOf(ex.id);
    const rows = state.draft[day]?.[ex.id] || [];
    const weights = [];

    // Grey weight in each row = what will be saved if the field stays empty.
    const placeholders = () => {
      let w = sug ? sug.w : null;
      weights.forEach((input) => {
        input.placeholder = w === null ? 'ק"ג' : w;
        if (input.value.trim()) w = L.num(input.value);
      });
    };

    const setRows = Array.from({ length: ex.sets }, (_, i) => {
      const field = (key, label, value, extra) => {
        const input = h('input', { inputMode: extra, value: value || '', ariaLabel: `${ex.name}, סט ${i + 1}, ${label}` });
        input.addEventListener('input', () => {
          const draft = (state.draft[day] ||= {});
          const list = (draft[ex.id] ||= []);
          for (let j = 0; j < i; j++) list[j] ||= null;
          list[i] = { ...list[i], [key]: input.value };
          placeholders();
          say('');
          save();
        });
        return input;
      };
      const w = field('w', 'משקל', rows[i]?.w, 'decimal');
      const r = field('r', 'חזרות', rows[i]?.r, 'numeric');
      r.placeholder = 'חזרות';
      weights.push(w);
      return h('div', { className: 'set' }, h('span', { textContent: `סט ${i + 1}` }), w, r);
    });
    placeholders();

    const step = h('input', { inputMode: 'decimal', value: stepOf(ex) });
    step.addEventListener('change', () => {
      const n = L.num(step.value);
      if (n > 0) state.steps[ex.id] = n;
      save();
      render();
    });

    return h('article', {},
      h('h2', { textContent: ex.name }),
      h('p', { className: 'plan' }, `${ex.sets} סטים של `, ltr(`${ex.min}–${ex.max}`), ' חזרות'),
      h('p', { className: 'muscles', textContent: ex.muscles }),
      history.length
        ? h('p', { textContent: `פעם קודמת: ${setsText(history.at(-1).entries[ex.id])}` })
        : h('p', { textContent: 'פעם ראשונה: בחר משקל שמשאיר לך 2 חזרות ברזרבה.' }),
      sug?.up && h('p', { className: 'up', textContent: `⬆ עלה ל-${sug.w} ק"ג, והתחל שוב מ-${ex.min} חזרות` }),
      ...setRows,
      h('details', {},
        h('summary', { textContent: 'הסבר והיסטוריה' }),
        h('p', { textContent: ex.how }),
        h('label', {}, 'קפיצת משקל בק"ג: ', step),
        h('ul', {}, ...history.slice(-8).reverse().map((s) =>
          h('li', {}, ltr(s.date.split('-').reverse().join('.')), ' — ', setsText(s.entries[ex.id]))))));
  }

  function render() {
    const next = nextDay();
    $('queue').textContent = `הבא בתור: ${PROGRAM[next].name} (אימון ${L.nextSlot(state.done) + 1} מתוך ${L.QUEUE.length})`;
    $('tabs').replaceChildren(...Object.entries(PROGRAM).map(([id, p]) =>
      h('button', { textContent: p.name, ariaPressed: String(id === day), onclick: () => { day = id; say(''); render(); } })));
    $('list').replaceChildren(...PROGRAM[day].exercises.map(card));
  }

  function today() {
    const d = new Date(); // local date, not UTC
    const two = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  }

  $('finish').onclick = () => {
    const entries = {};
    for (const ex of PROGRAM[day].exercises) {
      const { sets, bad } = L.readRows(state.draft[day]?.[ex.id], suggestion(ex)?.w ?? null);
      if (bad) return say(`בדוק את "${ex.name}": חסר משקל או שהמספר לא תקין. במשקל גוף כתוב 0.`);
      if (sets.length) entries[ex.id] = sets;
    }
    if (!Object.keys(entries).length) return say('עוד לא רשמת אף סט.');
    const draft = { ...state.draft };
    delete draft[day];
    const saved = save({
      ...state,
      sessions: [...state.sessions, { date: today(), day, entries }],
      done: L.markDone(state.done, day),
      draft,
    });
    if (!saved) return;
    day = nextDay();
    say('האימון נשמר. כל הכבוד!');
    render();
    scrollTo(0, 0);
  };

  $('export').onclick = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(state)], { type: 'application/json' }));
    h('a', { href: url, download: `gym-backup-${today()}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  $('import').onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    let data;
    try { data = JSON.parse(await file.text()); } catch { data = null; }
    if (!L.isState(data)) return say('זה לא קובץ גיבוי תקין. לא שיניתי כלום.');
    if (!confirm(`להחליף את הנתונים בגיבוי עם ${data.sessions.length} אימונים?`)) return;
    if (!save(data)) return;
    day = nextDay();
    render();
    say('הגיבוי שוחזר.');
  };

  render();
  navigator.storage?.persist?.();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
