'use strict';
// Plant Watering: everything that runs in the browser.

(() => {
  // ---------------------------------------------------------------------------
  // Small helpers

  const $ = (sel, root = document) => root.querySelector(sel);

  // Builds DOM elements. User text is always added as text nodes, never as HTML.
  function h(tag, props, ...children) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'svg') el.innerHTML = v; // static icon markup only
      else if (k === 'value') el.value = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of children.flat(Infinity)) {
      if (c == null || c === false || c === '') continue;
      el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return el;
  }

  const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const ICON = {
    leaf: svg('<path d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14z"/><path d="M5 19l7-7"/>'),
    drop: svg('<path d="M12 3c3 4 6 7.5 6 11a6 6 0 0 1-12 0c0-3.5 3-7 6-11z"/>'),
    check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    plus: svg('<path d="M12 5v14M5 12h14"/>'),
    x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
    edit: svg('<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>'),
    trash: svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>'),
    moon: svg('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>'),
    image: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>'),
    video: svg('<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3z"/>'),
    left: svg('<path d="M15 5l-7 7 7 7"/>'),
    right: svg('<path d="M9 5l7 7-7 7"/>'),
  };
  const icon = (name) => h('span', { class: 'icon', 'aria-hidden': 'true', svg: ICON[name] });

  // Placeholder pictures for pots without a photo: a few hand-drawn plants in a terracotta pot.
  const POT = '<path d="M14 28h20" stroke="#8A6A52"/><path d="M16 28l2 10.4a2 2 0 0 0 2 1.6h8a2 2 0 0 0 2-1.6L32 28" stroke="#8A6A52"/>';
  const PLANT_ART = [
    '<path d="M24 28V18M24 22c-5 0-8-3-8-7 5 0 8 3 8 7zM24 19c0-5 3-8 8-8 0 5-3 8-8 8z" stroke="#3F5E45"/>',
    '<path d="M21 28V12a3 3 0 0 1 6 0v16M27 20h3a2 2 0 0 0 2-2v-4M21 23h-3a2 2 0 0 1-2-2v-3" stroke="#3F5E45"/>',
    '<path d="M24 28V16M24 23c-4 0-6-2-6-5 4 0 6 2 6 5z" stroke="#3F5E45"/><path d="M19 8c0 4.5 2 8 5 8s5-3.5 5-8l-2.5 2.2L24 6l-2.5 4.2z" stroke="#B0697A"/>',
    '<path d="M24 28c0-6-1-10-4-14M24 28c0-5 2-9 6-12M20 14c-4-1-6-4-6-8 4 0 6.5 3 6 8zM30 16c1-4 4-6 8-6-.5 4-3.5 6.5-8 6z" stroke="#3F5E45"/>',
  ];
  function hash(s) {
    let x = 5381;
    for (const ch of String(s)) x = ((x << 5) + x + ch.charCodeAt(0)) >>> 0;
    return x;
  }
  function placeholderArt(seed) {
    const i = hash(seed) % PLANT_ART.length;
    return h('div', {
      class: `placeholder tint-${i}`,
      svg: `<svg viewBox="0 0 48 48" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PLANT_ART[i]}${POT}</svg>`,
    });
  }
  const plantPicture = (p) => (p.photo ? h('img', { src: '/' + p.photo, alt: '', loading: 'lazy' }) : placeholderArt(p.id));
  const avatar = (p) => h('div', { class: 'avatar' }, plantPicture(p));

  // ---------------------------------------------------------------------------
  // Dates. Calendar dates are 'YYYY-MM-DD' strings in local time.

  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
  function localToday() {
    const d = new Date();
    return ymd(d.getFullYear(), d.getMonth() + 1, d.getDate());
  }
  function toUTC(s) {
    const [y, m, d] = s.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  }
  function addDays(s, n) {
    const t = new Date(toUTC(s) + n * 86400000);
    return ymd(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
  }
  const daysBetween = (a, b) => Math.round((toUTC(b) - toUTC(a)) / 86400000);
  const fmt = (s, opts) => new Date(toUTC(s)).toLocaleDateString('en-GB', { timeZone: 'UTC', ...opts });
  function shortDate(s) {
    const sameYear = s.slice(0, 4) === state.today.slice(0, 4);
    return fmt(s, { weekday: 'short', day: 'numeric', month: 'short', year: sameYear ? undefined : 'numeric' });
  }
  function agoText(s) {
    const n = daysBetween(s, state.today);
    if (n === 0) return 'today';
    if (n === 1) return 'yesterday';
    if (n < 0) return shortDate(s);
    return `${shortDate(s)} (${n} days ago)`;
  }
  const days = (n) => (n === 1 ? '1 day' : `${n} days`);
  const ml = (n) => `${Number(n).toLocaleString('en-GB')} ml`;
  const everyText = (n) => (n === 1 ? 'every day' : `every ${n} days`);
  const inText = (n) => (n <= 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`);
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  // ---------------------------------------------------------------------------
  // State and schedule logic

  const state = {
    plants: [],
    posts: [],
    hasMore: false,
    total: 0,
    today: localToday(),
    session: null, // the open due window: which plants it lists and what was done
    editing: null, // the feed post being edited
    dataDir: '',
  };
  const byId = (id) => state.plants.find((p) => p.id === id);

  // Works only from the last watering date, the interval and today's date,
  // so days when the app was closed are always counted.
  function status(p) {
    const dueDate = addDays(p.lastWatered, p.intervalDays);
    const untilDue = daysBetween(state.today, dueDate);
    const snoozed = !!p.snoozedUntil && p.snoozedUntil > state.today;
    const isDue = untilDue <= 0 && !snoozed;
    const next = snoozed && p.snoozedUntil > dueDate ? p.snoozedUntil : dueDate;
    return { dueDate, isDue, late: Math.max(0, -untilDue), snoozed, nextIn: Math.max(0, daysBetween(state.today, next)) };
  }

  function sortedPlants() {
    return state.plants
      .map((p) => ({ p, s: status(p) }))
      .sort((a, b) => {
        if (a.s.isDue !== b.s.isDue) return a.s.isDue ? -1 : 1;
        if (a.s.isDue) return b.s.late - a.s.late || b.p.amountMl - a.p.amountMl || a.p.name.localeCompare(b.p.name);
        return a.s.nextIn - b.s.nextIn || a.p.name.localeCompare(b.p.name);
      });
  }
  const dueList = () => sortedPlants().filter((x) => x.s.isDue).map((x) => x.p);
  const upcoming = (n) => sortedPlants().filter((x) => !x.s.isDue).slice(0, n);

  function badge(s) {
    if (s.isDue && s.late > 0) return h('span', { class: 'badge badge-late' }, `${days(s.late)} late`);
    if (s.isDue) return h('span', { class: 'badge badge-today' }, 'Due today');
    if (s.snoozed) return h('span', { class: 'badge badge-snoozed', title: 'Snoozed' }, icon('moon'), cap(inText(s.nextIn)));
    return h('span', { class: 'badge badge-soon' }, cap(inText(s.nextIn)));
  }

  // ---------------------------------------------------------------------------
  // Talking to the local server

  async function api(method, url, body) {
    let res;
    try {
      res = await fetch(url, {
        method,
        headers: body ? { 'Content-Type': 'application/json' } : {},
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw new Error('Can’t reach the app. Is the Plant Watering window still open?');
    }
    let data = null;
    try { data = await res.json(); } catch { /* not JSON */ }
    if (!res.ok) throw new Error((data && data.error) || `Something went wrong (${res.status})`);
    return data;
  }

  function uploadFile(file, onProgress) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/upload');
      xhr.setRequestHeader('X-File-Name', encodeURIComponent(file.name || 'file'));
      if (file.type) xhr.setRequestHeader('Content-Type', file.type);
      xhr.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(e.loaded); };
      xhr.onload = () => {
        let data = null;
        try { data = JSON.parse(xhr.responseText); } catch { /* ignore */ }
        if (xhr.status >= 200 && xhr.status < 300) resolve(data);
        else reject(new Error((data && data.error) || 'Upload failed'));
      };
      xhr.onerror = () => reject(new Error('Upload failed. Is the Plant Watering window still open?'));
      xhr.send(file);
    });
  }
  const discardUpload = (p) => api('DELETE', `/api/upload?path=${encodeURIComponent(p)}`).catch(() => {});

  // Pot photos are only shown small, so large camera pictures are shrunk before saving.
  async function shrinkImage(file, max = 1400) {
    if (!/^image\/(jpeg|png|webp|bmp)$/.test(file.type)) return file;
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
      if (scale === 1 && file.size < 1.5e6) return file;
      const c = document.createElement('canvas');
      c.width = Math.round(bmp.width * scale);
      c.height = Math.round(bmp.height * scale);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#FBF8F2';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(bmp, 0, 0, c.width, c.height);
      const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.88));
      return blob ? new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' }) : file;
    } catch {
      return file;
    }
  }

  function applyPlants(list) {
    for (const np of list) {
      const i = state.plants.findIndex((p) => p.id === np.id);
      if (i >= 0) state.plants[i] = np; else state.plants.push(np);
    }
  }

  // Watering and snoozing return what they replaced, so they can be undone.
  async function updatePlants(ids, fieldsFor) {
    const previous = ids.map((id) => {
      const p = byId(id);
      return { id, fields: { lastWatered: p.lastWatered, snoozedUntil: p.snoozedUntil ?? null } };
    });
    const res = await api('POST', '/api/plants/batch', { updates: ids.map((id) => ({ id, fields: fieldsFor(id) })) });
    applyPlants(res.plants);
    return previous;
  }
  const waterPlants = (ids) => updatePlants(ids, () => ({ lastWatered: state.today, snoozedUntil: null }));
  const snoozePlants = (ids) => updatePlants(ids, () => ({ snoozedUntil: addDays(state.today, 1) }));
  async function restorePlants(previous) {
    const live = previous.filter((x) => byId(x.id));
    if (!live.length) return;
    const res = await api('POST', '/api/plants/batch', { updates: live });
    applyPlants(res.plants);
  }

  // ---------------------------------------------------------------------------
  // Toasts (messages inside the page, never system notifications)

  function toast(message, { undo, error } = {}) {
    const box = $('#toasts');
    while (box.children.length >= 3) box.firstElementChild.remove();
    const el = h('div', { class: 'toast' + (error ? ' toast-error' : '') },
      h('span', null, message),
      undo && h('button', {
        type: 'button', class: 'toast-undo',
        onclick: async () => {
          el.remove();
          try { await undo(); } catch (e) { toast(e.message, { error: true }); }
        },
      }, 'Undo'),
      h('button', { type: 'button', class: 'toast-close', 'aria-label': 'Dismiss', onclick: () => el.remove() }, icon('x')));
    box.append(el);
    setTimeout(() => el.remove(), undo ? 9000 : error ? 7000 : 3500);
  }

  // ---------------------------------------------------------------------------
  // Page: header and pot cards

  function renderAll() {
    renderHeader();
    renderPlants();
    if ($('#due-dialog').open) renderDue();
  }

  function renderHeader() {
    $('#today-label').textContent = fmt(state.today, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const n = dueList().length;
    const pill = $('#due-count');
    pill.textContent = n;
    pill.classList.toggle('is-zero', n === 0);
    $('#open-due').setAttribute('aria-label', `Watering list, ${n} due`);
    const total = state.plants.length;
    let summary = '';
    if (total) {
      const next = upcoming(1)[0];
      summary = `${total} ${total === 1 ? 'pot' : 'pots'} · ` + (n
        ? `${n} ${n === 1 ? 'needs' : 'need'} water now`
        : next ? `all watered, next: ${next.p.name} ${inText(next.s.nextIn)}` : 'all watered');
    }
    $('#pots-summary').textContent = summary;
    document.title = n ? `(${n}) Plant Watering` : 'Plant Watering';
  }

  function renderPlants() {
    const grid = $('#plant-grid');
    if (!state.plants.length) {
      grid.replaceChildren(h('div', { class: 'empty' },
        h('div', { class: 'avatar' }, placeholderArt('welcome')),
        h('h3', null, 'No pots yet'),
        h('p', null, 'Add your first pot with how often it needs water and how much. The app will tell you when it is due.'),
        h('button', { type: 'button', class: 'btn btn-primary', onclick: () => openPlantForm(null) }, icon('plus'), 'Add your first pot')));
      return;
    }
    const list = sortedPlants();
    const topId = list[0].s.isDue ? list[0].p.id : null;
    grid.replaceChildren(...list.map(({ p, s }) => plantCard(p, s, p.id === topId)));
  }

  function plantCard(p, s, isTop) {
    const wateredToday = p.lastWatered === state.today;
    let action;
    if (s.isDue) action = h('button', { type: 'button', class: 'btn btn-primary btn-sm', onclick: () => cardWater(p) }, icon('check'), 'Watered');
    else if (wateredToday) action = h('button', { type: 'button', class: 'btn btn-outline btn-sm', disabled: true }, icon('check'), 'Watered today');
    else action = h('button', { type: 'button', class: 'btn btn-outline btn-sm', title: 'Record a watering today, even though it is not due yet', onclick: () => cardWater(p) }, icon('drop'), 'Watered now');

    return h('article', { class: 'plant-card' + (s.isDue ? ' is-due' : '') + (isTop ? ' is-top' : ''), 'data-id': p.id },
      isTop && h('span', { class: 'top-flag' }, icon('drop'), 'Water first'),
      h('button', { type: 'button', class: 'plant-photo', 'aria-label': `Edit ${p.name}`, onclick: () => openPlantForm(p) }, plantPicture(p)),
      h('div', { class: 'plant-body' },
        h('div', { class: 'plant-title-row' }, h('h3', null, p.name), badge(s)),
        h('p', { class: 'plant-meta' }, icon('drop'), `${ml(p.amountMl)} ${everyText(p.intervalDays)}`),
        h('p', { class: 'plant-last' }, `Last watered ${agoText(p.lastWatered)}`),
        p.notes && h('p', { class: 'plant-notes', title: p.notes }, p.notes),
        h('div', { class: 'plant-actions' },
          action,
          h('button', { type: 'button', class: 'btn btn-ghost btn-sm btn-icon', 'aria-label': `Edit ${p.name}`, title: 'Edit', onclick: () => openPlantForm(p) }, icon('edit')))));
  }

  async function cardWater(p) {
    try {
      const prev = await waterPlants([p.id]);
      renderAll();
      toast(`${p.name} watered`, { undo: async () => { await restorePlants(prev); renderAll(); } });
    } catch (e) {
      toast(e.message, { error: true });
    }
  }

  // ---------------------------------------------------------------------------
  // The due window, shown every time the page opens

  function openDue() {
    state.session = { ids: dueList().map((p) => p.id), done: {}, batch: null, busy: false, error: '' };
    renderDue();
    const d = $('#due-dialog');
    if (!d.open) d.showModal();
  }

  async function dueAction(ids, kind) {
    const s = state.session;
    if (s.busy) return;
    s.busy = true; s.error = '';
    try {
      const prev = kind === 'watered' ? await waterPlants(ids) : await snoozePlants(ids);
      for (const pr of prev) s.done[pr.id] = { kind, prev: pr };
      s.batch = ids.length > 1 ? prev : null;
    } catch (e) {
      s.error = e.message;
    }
    s.busy = false;
    renderAll();
  }

  async function dueUndo(entries) {
    const s = state.session;
    if (s.busy) return;
    s.busy = true; s.error = '';
    try {
      await restorePlants(entries);
      for (const e of entries) delete s.done[e.id];
      s.batch = null;
    } catch (e) {
      s.error = e.message;
    }
    s.busy = false;
    renderAll();
  }

  function renderDue() {
    const d = $('#due-dialog');
    const s = state.session;
    if (!s) return;
    const rows = s.ids.map(byId).filter(Boolean);
    const pending = rows.filter((p) => !s.done[p.id]);
    const longDate = fmt(state.today, { weekday: 'long', day: 'numeric', month: 'long' });
    const close = h('button', { type: 'button', class: 'btn btn-ghost btn-icon', 'aria-label': 'Close', onclick: () => d.close() }, icon('x'));

    let title, sub;
    if (pending.length) {
      title = `${pending.length} ${pending.length === 1 ? 'plant needs' : 'plants need'} water`;
      sub = longDate;
    } else if (rows.length) {
      title = 'All done for today';
      sub = `${longDate}. Your plants are happy.`;
    } else {
      title = 'Nothing needs water today';
      sub = longDate;
    }

    const body = h('div', { class: 'dialog-body' });
    if (rows.length) {
      const firstPending = pending[0] && pending[0].id;
      body.append(h('div', { class: 'due-list' }, rows.map((p) => {
        const done = s.done[p.id];
        if (done) {
          return h('div', { class: 'due-row is-done' },
            avatar(p),
            h('p', { class: 'done-text' }, icon(done.kind === 'watered' ? 'check' : 'moon'),
              h('span', null, h('strong', null, p.name), done.kind === 'watered' ? ` watered with ${ml(p.amountMl)}` : ' will be asked about again tomorrow')),
            h('button', { type: 'button', class: 'btn btn-outline btn-sm', disabled: s.busy, onclick: () => dueUndo([done.prev]) }, 'Undo'));
        }
        const st = status(p);
        const subLine = `${cap(everyText(p.intervalDays))} · last watered ${shortDate(p.lastWatered)}`;
        const note = p.notes ? p.notes.trim().split('\n')[0] : '';
        return h('div', { class: 'due-row' + (p.id === firstPending ? ' is-top' : '') },
          avatar(p),
          h('div', { style: 'min-width: 0' },
            h('div', { class: 'due-name' }, p.name),
            h('div', { class: 'due-sub' }, subLine),
            note && h('div', { class: 'due-sub due-note', title: p.notes }, note)),
          h('div', { class: 'due-amount' }, icon('drop'), ml(p.amountMl)),
          badge(st),
          h('div', { class: 'due-actions' },
            h('button', { type: 'button', class: 'btn btn-primary btn-sm', disabled: s.busy, onclick: () => dueAction([p.id], 'watered') }, icon('check'), 'Watered'),
            h('button', { type: 'button', class: 'btn btn-ghost btn-sm', disabled: s.busy, title: 'Soil still wet? Skip today and ask again tomorrow', onclick: () => dueAction([p.id], 'snoozed') }, 'Not today')));
      })));
    } else {
      body.append(h('div', { class: 'calm' },
        h('div', { class: 'avatar' }, placeholderArt('calm')),
        h('p', { style: 'color: var(--muted)' }, 'Every pot is watered. Enjoy the day.')));
    }

    if (!pending.length) {
      const next = upcoming(4);
      if (next.length) {
        body.append(h('p', { class: 'next-head' }, 'Coming up'),
          h('div', { class: 'next-list' }, next.map(({ p, s: st }) => h('div', { class: 'next-item' },
            avatar(p),
            h('div', { style: 'min-width: 0' },
              h('div', { class: 'name' }, p.name),
              h('div', { class: 'when' }, `${cap(inText(st.nextIn))} · ${ml(p.amountMl)}`))))));
      }
    }
    if (s.error) body.append(h('p', { class: 'form-error', style: 'margin-top: 10px' }, s.error));

    const total = pending.reduce((sum, p) => sum + p.amountMl, 0);
    const foot = h('div', { class: 'dialog-foot' },
      pending.length ? h('span', { class: 'total' }, icon('drop'), `${ml(total)} in total`) : null,
      h('div', { class: 'right' },
        s.batch && h('button', { type: 'button', class: 'btn btn-outline', disabled: s.busy, onclick: () => dueUndo(s.batch) }, 'Undo all'),
        pending.length > 1 && h('button', { type: 'button', class: 'btn btn-outline', disabled: s.busy, onclick: () => dueAction(pending.map((p) => p.id), 'watered') }, icon('drop'), 'Water all'),
        h('button', { type: 'button', class: pending.length ? 'btn btn-ghost' : 'btn btn-primary', onclick: () => d.close() }, pending.length ? 'Later' : 'Close')));

    d.replaceChildren(h('div', { class: 'dialog-inner' },
      h('div', { class: 'dialog-head' },
        h('div', null, h('h2', { id: 'due-title' }, title), h('p', { class: 'sub' }, sub)),
        close),
      body,
      foot));
  }

  // ---------------------------------------------------------------------------
  // Add / edit / delete a pot

  function openPlantForm(plant) {
    const d = $('#plant-dialog');
    const isEdit = !!plant;
    let newFile = null;
    let newUrl = null;
    let removePhoto = false;
    let busy = false;

    const field = (label, control, opts = {}) => h('div', { class: 'field' + (opts.full ? ' full' : '') },
      h('label', { for: control.id || undefined }, label), opts.wrap ? opts.wrap : control, opts.hint && h('p', { class: 'hint' }, opts.hint));

    const nameIn = h('input', { class: 'input', id: 'f-name', maxlength: 100, autocomplete: 'off', placeholder: 'e.g. Monstera by the window', value: plant ? plant.name : '' });
    const intIn = h('input', { class: 'input', id: 'f-interval', type: 'number', min: 1, max: 365, step: 1, value: plant ? plant.intervalDays : 7 });
    const mlIn = h('input', { class: 'input', id: 'f-ml', type: 'number', min: 1, max: 20000, step: 10, value: plant ? plant.amountMl : 250 });
    const dateIn = h('input', { class: 'input', id: 'f-date', type: 'date', max: state.today, value: plant ? plant.lastWatered : state.today });
    const notesIn = h('textarea', { class: 'input', id: 'f-notes', maxlength: 5000, rows: 3, placeholder: 'Anything worth remembering: soil, light, fertiliser, where it came from…', value: plant ? plant.notes || '' : '' });
    const err = h('p', { class: 'form-error', role: 'alert' });

    const preview = h('div', { class: 'photo-preview' });
    const fileIn = h('input', {
      type: 'file', accept: 'image/*', class: 'sr-only', tabindex: -1, 'aria-hidden': 'true',
      onchange: () => {
        const f = fileIn.files[0];
        if (!f) return;
        if (!f.type.startsWith('image/')) { err.textContent = 'Please choose a photo (JPG, PNG, WebP or GIF).'; return; }
        if (newUrl) URL.revokeObjectURL(newUrl);
        newFile = f; newUrl = URL.createObjectURL(f); removePhoto = false;
        renderPreview();
      },
    });
    const chooseBtn = h('button', { type: 'button', class: 'btn btn-outline btn-sm', onclick: () => fileIn.click() }, icon('image'), 'Choose photo');
    const removeBtn = h('button', {
      type: 'button', class: 'btn btn-ghost btn-sm',
      onclick: () => {
        if (newUrl) URL.revokeObjectURL(newUrl);
        newFile = null; newUrl = null; removePhoto = true;
        renderPreview();
      },
    }, 'Remove photo');
    function renderPreview() {
      const current = !removePhoto && plant && plant.photo;
      preview.replaceChildren(newUrl ? h('img', { src: newUrl, alt: 'Selected photo' })
        : current ? h('img', { src: '/' + plant.photo, alt: 'Current photo' })
        : placeholderArt(plant ? plant.id : 'new'));
      chooseBtn.lastChild.textContent = newUrl || current ? 'Change photo' : 'Choose photo';
      removeBtn.hidden = !(newUrl || current);
    }
    renderPreview();

    const setDate = (s) => { dateIn.value = s; };
    const save = h('button', { type: 'submit', class: 'btn btn-primary' }, isEdit ? 'Save changes' : 'Add pot');

    const form = h('form', {
      class: 'dialog-inner', novalidate: true,
      onsubmit: async (e) => {
        e.preventDefault();
        if (busy) return;
        const name = nameIn.value.trim();
        const intervalDays = Number(intIn.value);
        const amountMl = Number(mlIn.value);
        const lastWatered = dateIn.value;
        let problem = '';
        if (!name) problem = 'Please give the pot a name.';
        else if (!Number.isInteger(intervalDays) || intervalDays < 1 || intervalDays > 365) problem = 'Water every: enter a whole number of days from 1 to 365.';
        else if (!Number.isInteger(amountMl) || amountMl < 1 || amountMl > 20000) problem = 'Amount: enter a whole number of ml from 1 to 20,000.';
        else if (!/^\d{4}-\d{2}-\d{2}$/.test(lastWatered)) problem = 'Please enter the date it was last watered.';
        else if (lastWatered > state.today) problem = 'The last watering can’t be in the future.';
        if (problem) { err.textContent = problem; return; }

        busy = true; save.disabled = true; save.textContent = 'Saving…'; err.textContent = '';
        let uploaded = null;
        try {
          let photo = plant ? plant.photo || null : null;
          if (newFile) {
            uploaded = (await uploadFile(await shrinkImage(newFile))).path;
            photo = uploaded;
          } else if (removePhoto) {
            photo = null;
          }
          const payload = { name, intervalDays, amountMl, lastWatered, notes: notesIn.value, photo };
          const res = isEdit ? await api('PATCH', `/api/plants/${plant.id}`, payload) : await api('POST', '/api/plants', payload);
          applyPlants([res.plant]);
          d.close();
          renderAll();
          toast(isEdit ? `${name} saved` : `${name} added`);
        } catch (ex) {
          if (uploaded) discardUpload(uploaded);
          err.textContent = ex.message;
          busy = false; save.disabled = false; save.textContent = isEdit ? 'Save changes' : 'Add pot';
        }
      },
    },
    h('div', { class: 'dialog-head' },
      h('h2', { id: 'plant-form-title' }, isEdit ? `Edit ${plant.name}` : 'Add a pot'),
      h('button', { type: 'button', class: 'btn btn-ghost btn-icon', 'aria-label': 'Close', onclick: () => d.close() }, icon('x'))),
    h('div', { class: 'dialog-body' },
      h('div', { class: 'form-grid' },
        h('div', { class: 'field full' },
          h('span', { class: 'label' }, 'Photo'),
          h('div', { class: 'photo-field' }, preview, h('div', { class: 'photo-buttons' }, chooseBtn, removeBtn, fileIn,
            h('p', { class: 'hint' }, 'Optional. A drawing is shown until you add one.')))),
        field('Name', nameIn, { full: true }),
        field('Water every', intIn, { wrap: h('div', { class: 'input-suffix' }, intIn, h('span', null, 'days')) }),
        field('Amount each time', mlIn, { wrap: h('div', { class: 'input-suffix' }, mlIn, h('span', null, 'ml')) }),
        field('Last watered', dateIn, {
          full: true,
          wrap: h('div', { class: 'date-row' }, dateIn,
            h('button', { type: 'button', class: 'btn btn-outline btn-sm', style: 'height: 42px', onclick: () => setDate(state.today) }, 'Today'),
            h('button', { type: 'button', class: 'btn btn-outline btn-sm', style: 'height: 42px', onclick: () => setDate(addDays(state.today, -1)) }, 'Yesterday')),
        }),
        field('Notes', notesIn, { full: true }),
      ),
      err),
    h('div', { class: 'dialog-foot' },
      isEdit && h('button', { type: 'button', class: 'btn btn-danger-text', onclick: () => deletePlant(plant) }, icon('trash'), 'Delete pot'),
      h('div', { class: 'right' },
        h('button', { type: 'button', class: 'btn btn-outline', onclick: () => d.close() }, 'Cancel'),
        save)));

    d.replaceChildren(form);
    d.onclose = () => { if (newUrl) URL.revokeObjectURL(newUrl); };
    d.showModal();
    nameIn.focus();
  }

  async function deletePlant(plant) {
    const ok = await confirmDialog({
      title: `Delete ${plant.name}?`,
      body: 'The pot and its photo will be removed from the app. This can’t be undone. Feed posts stay.',
      confirm: 'Delete pot',
    });
    if (!ok) return;
    try {
      await api('DELETE', `/api/plants/${plant.id}`);
      state.plants = state.plants.filter((p) => p.id !== plant.id);
      $('#plant-dialog').close();
      renderAll();
      toast(`${plant.name} deleted`);
    } catch (e) {
      const err = $('#plant-dialog .form-error');
      if (err) err.textContent = e.message; else toast(e.message, { error: true });
    }
  }

  function confirmDialog({ title, body, confirm }) {
    return new Promise((resolve) => {
      const d = $('#confirm-dialog');
      let result = false;
      const cancel = h('button', { type: 'button', class: 'btn btn-outline', onclick: () => d.close() }, 'Cancel');
      d.replaceChildren(h('div', { class: 'dialog-inner' },
        h('div', { class: 'dialog-head' }, h('h2', { id: 'confirm-title' }, title)),
        h('div', { class: 'dialog-body' }, h('p', null, body)),
        h('div', { class: 'dialog-foot' }, h('div', { class: 'right' },
          cancel,
          h('button', { type: 'button', class: 'btn btn-danger', onclick: () => { result = true; d.close(); } }, icon('trash'), confirm)))));
      d.onclose = () => resolve(result);
      d.showModal();
      cancel.focus();
    });
  }

  // ---------------------------------------------------------------------------
  // Feed

  const PAGE = 5;

  function fileKind(f) {
    if (f.type.startsWith('image/')) return 'image';
    if (f.type.startsWith('video/')) return 'video';
    if (/\.(jpe?g|png|gif|webp|avif|bmp)$/i.test(f.name)) return 'image';
    if (/\.(mp4|m4v|webm|mov|ogv|ogg)$/i.test(f.name)) return 'video';
    return null;
  }
  function toAttachments(fileList, onReject) {
    const out = [];
    for (const f of fileList) {
      const kind = fileKind(f);
      if (!kind) { onReject(`“${f.name}” is not a photo or video.`); continue; }
      out.push({ file: f, kind, url: URL.createObjectURL(f) });
    }
    return out;
  }
  function thumb(kind, src, onRemove, label) {
    return h('div', { class: 'thumb' },
      kind === 'video' ? h('video', { src, muted: true, preload: 'metadata' }) : h('img', { src, alt: '' }),
      kind === 'video' && h('span', { class: 'kind' }, icon('video')),
      h('button', { type: 'button', class: 'thumb-remove', 'aria-label': `Remove ${label || kind}`, onclick: onRemove }, icon('x')));
  }

  // Uploads attachments one after another and reports overall progress (0..1).
  async function uploadAll(items, onProgress) {
    const totalBytes = items.reduce((s, a) => s + a.file.size, 0) || 1;
    let doneBytes = 0;
    const uploaded = [];
    try {
      for (const a of items) {
        const r = await uploadFile(a.file, (loaded) => onProgress((doneBytes + loaded) / totalBytes));
        doneBytes += a.file.size;
        uploaded.push({ path: r.path, kind: r.kind, name: a.file.name });
      }
    } catch (e) {
      uploaded.forEach((u) => discardUpload(u.path));
      throw e;
    }
    return uploaded;
  }

  const composer = { items: [], busy: false };
  let composerParts;

  function buildComposer() {
    const form = $('#composer');
    const text = h('textarea', { 'aria-label': 'New post', rows: 3, maxlength: 20000, placeholder: 'What happened with your plants today?' });
    const thumbs = h('div', { class: 'thumbs' });
    const bar = h('div', { class: 'progress', hidden: true }, h('div'));
    const err = h('p', { class: 'form-error', role: 'alert', hidden: true });
    const fileIn = h('input', {
      type: 'file', multiple: true, accept: 'image/*,video/*', class: 'sr-only', tabindex: -1, 'aria-hidden': 'true',
      onchange: () => { addComposerFiles(fileIn.files); fileIn.value = ''; },
    });
    const post = h('button', { type: 'submit', class: 'btn btn-primary' }, 'Post');
    form.replaceChildren(text, thumbs, bar, err, h('div', { class: 'composer-bar' },
      fileIn,
      h('button', { type: 'button', class: 'btn btn-outline btn-sm', onclick: () => fileIn.click() }, icon('image'), 'Add photos or videos'),
      h('span', { class: 'hint' }, 'or drop files here'),
      post));
    composerParts = { text, thumbs, bar, err, post };

    form.addEventListener('submit', (e) => { e.preventDefault(); submitPost(); });
    text.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); submitPost(); } });
    form.addEventListener('dragover', (e) => { e.preventDefault(); form.classList.add('is-drag'); });
    form.addEventListener('dragleave', (e) => { if (!form.contains(e.relatedTarget)) form.classList.remove('is-drag'); });
    form.addEventListener('drop', (e) => {
      e.preventDefault();
      form.classList.remove('is-drag');
      if (e.dataTransfer && e.dataTransfer.files.length) addComposerFiles(e.dataTransfer.files);
    });
    renderComposerThumbs();
  }

  function composerError(msg) {
    composerParts.err.textContent = msg || '';
    composerParts.err.hidden = !msg;
  }

  function addComposerFiles(files) {
    composerError('');
    composer.items.push(...toAttachments(files, composerError));
    renderComposerThumbs();
  }

  function renderComposerThumbs() {
    composerParts.thumbs.replaceChildren(...composer.items.map((a) => thumb(a.kind, a.url, () => {
      if (composer.busy) return;
      URL.revokeObjectURL(a.url);
      composer.items = composer.items.filter((x) => x !== a);
      renderComposerThumbs();
    }, a.file.name)));
    composerParts.thumbs.hidden = !composer.items.length;
  }

  async function submitPost() {
    if (composer.busy) return;
    const { text, bar, post } = composerParts;
    const body = text.value.trim();
    if (!body && !composer.items.length) { composerError('Write something or add a photo or video first.'); return; }
    composer.busy = true; composerError('');
    post.disabled = true; post.textContent = composer.items.length ? 'Uploading…' : 'Posting…';
    bar.hidden = !composer.items.length;
    bar.firstChild.style.width = '0%';
    let uploaded = [];
    try {
      uploaded = await uploadAll(composer.items, (f) => { bar.firstChild.style.width = `${Math.round(f * 100)}%`; });
      const res = await api('POST', '/api/posts', { text: body, media: uploaded });
      composer.items.forEach((a) => URL.revokeObjectURL(a.url));
      composer.items = [];
      text.value = '';
      renderComposerThumbs();
      state.posts.unshift(res.post);
      state.total += 1;
      renderFeed();
    } catch (e) {
      uploaded.forEach((u) => discardUpload(u.path));
      composerError(e.message);
    }
    composer.busy = false;
    post.disabled = false; post.textContent = 'Post';
    bar.hidden = true;
  }

  async function loadPosts(more) {
    const btn = $('#feed-more button');
    if (btn) { btn.disabled = true; btn.textContent = 'Loading…'; }
    try {
      const last = more && state.posts[state.posts.length - 1];
      const res = await api('GET', `/api/posts?limit=${PAGE}${last ? `&before=${last.id}` : ''}`);
      state.posts = more ? state.posts.concat(res.posts.filter((p) => !state.posts.some((x) => x.id === p.id))) : res.posts;
      state.hasMore = res.hasMore;
      state.total = res.total;
      if (more) {
        const list = $('#feed-list');
        res.posts.forEach((p) => list.append(postCard(p)));
        renderFeedMore();
      } else {
        renderFeed();
      }
    } catch (e) {
      toast(e.message, { error: true });
      renderFeedMore();
    }
  }

  function renderFeed() {
    const list = $('#feed-list');
    list.replaceChildren(...state.posts.map(postCard));
    if (!state.posts.length) list.append(h('p', { class: 'feed-empty' }, 'No posts yet. Share a photo of your plants or a note about them.'));
    renderFeedMore();
  }

  function renderFeedMore() {
    const box = $('#feed-more');
    box.replaceChildren();
    if (state.hasMore) {
      box.append(
        h('button', { type: 'button', class: 'btn btn-outline', onclick: () => loadPosts(true) }, 'Show older posts'),
        h('p', null, `Showing ${state.posts.length} of ${state.total}`));
    } else if (state.posts.length > PAGE) {
      box.append(h('p', null, `All ${state.total} posts shown`));
    }
  }

  function replacePostNode(post) {
    const old = $(`#feed-list [data-id="${post.id}"]`);
    if (old) old.replaceWith(postCard(post));
  }

  function fmtWhen(iso) {
    const d = new Date(iso);
    const day = d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
    const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    return `${day}, ${time}`;
  }

  function mediaGrid(media) {
    const images = media.filter((m) => m.kind === 'image');
    const videos = media.filter((m) => m.kind === 'video');
    const n = images.length;
    return h('div', { class: `media-grid n-${n === 1 ? 1 : n === 2 ? 2 : n === 4 ? 4 : 3}` },
      images.map((m, i) => h('button', {
        type: 'button', class: 'media-tile', 'aria-label': `Open photo ${i + 1} of ${n}`,
        onclick: () => openLightbox(images, i),
      }, h('img', { src: '/' + m.path, alt: '', loading: 'lazy' }))),
      videos.map((m) => h('div', { class: 'media-video' }, h('video', { src: '/' + m.path, controls: true, preload: 'metadata', playsinline: true }))));
  }

  function postCard(post) {
    if (state.editing && state.editing.id === post.id) return postEditor(post);
    return h('article', { class: 'post card', 'data-id': post.id },
      h('div', { class: 'post-head' },
        h('p', { class: 'post-date' }, h('strong', null, fmtWhen(post.createdAt)), post.editedAt && ' · edited'),
        h('div', { class: 'post-tools' },
          h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => startEdit(post) }, icon('edit'), 'Edit'),
          h('button', { type: 'button', class: 'btn btn-danger-text btn-sm', onclick: () => deletePost(post) }, icon('trash'), 'Delete'))),
      post.text && h('p', { class: 'post-text' }, post.text),
      post.media.length > 0 && mediaGrid(post.media));
  }

  function startEdit(post) {
    const prev = state.editing;
    if (prev) {
      if (prev.busy) return;
      prev.added.forEach((a) => URL.revokeObjectURL(a.url));
      state.editing = null;
      const prevPost = state.posts.find((p) => p.id === prev.id);
      if (prevPost) replacePostNode(prevPost);
    }
    state.editing = { id: post.id, text: post.text, keep: post.media.slice(), added: [], busy: false, error: '' };
    replacePostNode(post);
    const ta = $(`#feed-list [data-id="${post.id}"] textarea`);
    if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
  }

  function cancelEdit(post) {
    const ed = state.editing;
    if (!ed || ed.busy) return;
    ed.added.forEach((a) => URL.revokeObjectURL(a.url));
    state.editing = null;
    replacePostNode(post);
  }

  function postEditor(post) {
    const ed = state.editing;
    const rerender = () => replacePostNode(post);
    const ta = h('textarea', { 'aria-label': 'Edit post text', maxlength: 20000, value: ed.text, oninput: (e) => { ed.text = e.target.value; } });
    const fileIn = h('input', {
      type: 'file', multiple: true, accept: 'image/*,video/*', class: 'sr-only', tabindex: -1, 'aria-hidden': 'true',
      onchange: () => {
        ed.error = '';
        ed.added.push(...toAttachments(fileIn.files, (m) => { ed.error = m; }));
        rerender();
      },
    });
    const bar = h('div', { class: 'progress', hidden: true }, h('div'));
    const save = h('button', {
      type: 'button', class: 'btn btn-primary btn-sm', disabled: ed.busy,
      onclick: async () => {
        if (ed.busy) return;
        const text = ed.text.trim();
        if (!text && !ed.keep.length && !ed.added.length) { ed.error = 'A post needs some text or at least one photo or video.'; rerender(); return; }
        ed.busy = true; save.disabled = true; save.textContent = 'Saving…'; bar.hidden = !ed.added.length;
        let uploaded = [];
        try {
          uploaded = await uploadAll(ed.added, (f) => { bar.firstChild.style.width = `${Math.round(f * 100)}%`; });
          const res = await api('PATCH', `/api/posts/${post.id}`, { text, media: ed.keep.concat(uploaded) });
          ed.added.forEach((a) => URL.revokeObjectURL(a.url));
          state.editing = null;
          const i = state.posts.findIndex((p) => p.id === post.id);
          if (i >= 0) state.posts[i] = res.post;
          replacePostNode(res.post);
        } catch (e) {
          uploaded.forEach((u) => discardUpload(u.path));
          ed.busy = false; ed.error = e.message;
          rerender();
        }
      },
    }, 'Save');

    const thumbs = [
      ...ed.keep.map((m) => thumb(m.kind, '/' + m.path, () => { if (ed.busy) return; ed.keep = ed.keep.filter((x) => x !== m); rerender(); }, m.name)),
      ...ed.added.map((a) => thumb(a.kind, a.url, () => { if (ed.busy) return; URL.revokeObjectURL(a.url); ed.added = ed.added.filter((x) => x !== a); rerender(); }, a.file.name)),
    ];

    return h('article', { class: 'post card', 'data-id': post.id },
      h('div', { class: 'post-head' }, h('p', { class: 'post-date' }, h('strong', null, 'Editing post from ', fmtWhen(post.createdAt)))),
      h('div', { class: 'post-edit' },
        ta,
        thumbs.length > 0 && h('div', { class: 'thumbs' }, thumbs),
        bar,
        ed.error && h('p', { class: 'form-error', role: 'alert' }, ed.error),
        h('div', { class: 'row' },
          fileIn,
          h('button', { type: 'button', class: 'btn btn-outline btn-sm', onclick: () => fileIn.click() }, icon('image'), 'Add photos or videos'),
          h('span', { class: 'spacer' }),
          h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => cancelEdit(post) }, 'Cancel'),
          save)));
  }

  async function deletePost(post) {
    const ok = await confirmDialog({
      title: 'Delete this post?',
      body: post.media.length
        ? `The post and its ${post.media.length === 1 ? 'attachment' : `${post.media.length} attachments`} will be deleted from this PC. This can’t be undone.`
        : 'The post will be deleted. This can’t be undone.',
      confirm: 'Delete post',
    });
    if (!ok) return;
    try {
      await api('DELETE', `/api/posts/${post.id}`);
      state.posts = state.posts.filter((p) => p.id !== post.id);
      state.total = Math.max(0, state.total - 1);
      renderFeed();
      toast('Post deleted');
    } catch (e) {
      toast(e.message, { error: true });
    }
  }

  function openLightbox(items, start) {
    const d = $('#lightbox');
    let i = start;
    const img = h('img', { alt: '' });
    const count = h('div', { class: 'lb-count' });
    const show = () => {
      img.src = '/' + items[i].path;
      img.alt = `Photo ${i + 1} of ${items.length}`;
      count.textContent = items.length > 1 ? `${i + 1} / ${items.length}` : '';
    };
    const step = (n) => { i = (i + n + items.length) % items.length; show(); };
    const many = items.length > 1;
    d.replaceChildren(h('div', { class: 'lightbox-inner', onclick: (e) => { if (e.target === e.currentTarget) d.close(); } },
      img,
      h('button', { type: 'button', class: 'lb-btn lb-close', 'aria-label': 'Close', onclick: () => d.close() }, icon('x')),
      many && h('button', { type: 'button', class: 'lb-btn lb-prev', 'aria-label': 'Previous photo', onclick: () => step(-1) }, icon('left')),
      many && h('button', { type: 'button', class: 'lb-btn lb-next', 'aria-label': 'Next photo', onclick: () => step(1) }, icon('right')),
      count));
    d.onkeydown = (e) => {
      if (!many) return;
      if (e.key === 'ArrowLeft') step(-1);
      if (e.key === 'ArrowRight') step(1);
    };
    show();
    d.showModal();
  }

  // ---------------------------------------------------------------------------
  // Keeping "today" current while the page stays open

  function checkDay() {
    const t = localToday();
    if (t === state.today) return;
    state.today = t;
    renderAll();
    // A new day: show the due window again, as if the page had just been opened.
    if (dueList().length || $('#due-dialog').open) openDue();
  }

  // ---------------------------------------------------------------------------
  // Start

  async function init() {
    $('#brand-mark').append(icon('leaf'));
    $('#add-plant').append(icon('plus'), 'Add pot');
    $('#add-plant').addEventListener('click', () => openPlantForm(null));
    $('#open-due').addEventListener('click', () => openDue());
    buildComposer();
    renderHeader();

    try {
      const [plantsRes, info] = await Promise.all([api('GET', '/api/plants'), api('GET', '/api/ping')]);
      state.plants = plantsRes.plants;
      state.dataDir = info.dataDir || '';
    } catch (e) {
      $('#plant-grid').replaceChildren(h('div', { class: 'empty' },
        h('h3', null, 'Couldn’t load your plants'),
        h('p', null, e.message, ' Then refresh this page.')));
      return;
    }
    renderAll();
    if (state.dataDir) {
      $('#page-foot').append('Everything is saved on this PC in ', h('code', null, state.dataDir), '. Copy that folder to make a backup.');
    }
    if (state.plants.length) openDue();
    loadPosts(false);

    setInterval(checkDay, 30 * 1000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) checkDay(); });
    window.addEventListener('focus', checkDay);
  }

  init();
})();
