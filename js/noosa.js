// What the pages work out in the visitor's browser: the time in Noosa, who's open, what's on
// right now, the filters on the lists and the saved list. Every page is whole without it.
//
// The saved list stays on the visitor's own device. The only thing sent is one anonymous count for
// each page opened, at the foot of this file.
(() => {
  const d = document;
  const w = window;
  const N = (w.Noosa = {});
  const $ = (sel, from = d) => from.querySelector(sel);
  const $$ = (sel, from = d) => [...from.querySelectorAll(sel)];
  const el = (tag, cls, text) => {
    const e = d.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  N.$ = $;
  N.$$ = $$;
  N.el = el;
  N.still = !!(w.matchMedia && w.matchMedia('(prefers-reduced-motion: reduce)').matches);
  // Where the site sits: "/" on noosaapp.com.au.
  const me = d.currentScript;
  N.root = (me && me.dataset.root) || '/';
  // The page's English address, whichever language it's in: what a plan is sent as, so whoever gets
  // it reads it in their own language, and it opens in the app. (Seven have pages of their own, under /de/ and so on.)
  N.path = location.pathname.slice((d.documentElement.dataset.dir || '').length);
  // Search reads English, so a word typed in another language goes in as the English for it ("Strand" is beach).
  N.meant = (typed) => (window.NoosaLang && NoosaLang.t && NoosaLang.t.back(typed.trim())) || typed;
  N.at = (path) => (/^https?:/.test(path) ? path : N.root + String(path).replace(/^\//, ''));

  // ---------------------------------------------------------------- the time in Noosa (UTC+10 all year)

  const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  N.now = () => {
    const t = new Date(Date.now() + 36e6);
    return { date: t.toISOString().slice(0, 10), mins: t.getUTCHours() * 60 + t.getUTCMinutes(), day: t.getUTCDay() };
  };
  N.addDays = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
  const dayOf = (date) => new Date(`${date}T00:00:00Z`).getUTCDay();
  /** 450 -> "7:30am", 720 -> "noon", 1440 -> "midnight" */
  N.clock = (mins) => {
    const m = ((mins % 1440) + 1440) % 1440;
    if (m === 0) return 'midnight';
    if (m === 720) return 'noon';
    const h = Math.floor(m / 60);
    const min = m % 60;
    return `${h % 12 || 12}${min ? `:${String(min).padStart(2, '0')}` : ''}${h < 12 ? 'am' : 'pm'}`;
  };
  /** 450 -> "7:30am", 720 -> "12:00pm": for a clock on the wall. */
  N.time = (mins) => `${Math.floor(mins / 60) % 12 || 12}:${String(mins % 60).padStart(2, '0')}${mins < 720 ? 'am' : 'pm'}`;
  N.partOf = (mins) => (mins < 300 ? 'night' : mins < 660 ? 'morning' : mins < 840 ? 'midday' : mins < 1020 ? 'arvo' : mins < 1260 ? 'evening' : 'night');

  /** Today's sunrise and sunset in Noosa Heads, in minutes (NOAA's formula). */
  N.sun = (date) => {
    const rad = Math.PI / 180;
    const lat = -26.39;
    const [y, m, day] = date.split('-').map(Number);
    const n = Math.floor((Date.UTC(y, m - 1, day) - Date.UTC(y, 0, 0)) / 864e5);
    const g = ((2 * Math.PI) / 365) * (n - 0.5);
    const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
    const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
    const ha = Math.acos(Math.cos(90.833 * rad) / (Math.cos(lat * rad) * Math.cos(dec)) - Math.tan(lat * rad) * Math.tan(dec)) / rad;
    const noon = 720 - 4 * 153.09 - eq + 600;
    return { rise: Math.round(noon - 4 * ha), set: Math.round(noon + 4 * ha) };
  };

  // ---------------------------------------------------------------- open or shut

  // `week` is seven days, Sunday first, each a list of [opens, closes] in minutes. A third number
  // marks "till late": the venue gives no finish, so the page only ever says "till late". `special`
  // holds the venue's own changed days by date.
  const rangesOn = (week, special, date) => (special && special[date]) || week[dayOf(date)] || [];

  /** { open, head: "Open now", rest: "till 3pm" }, or undefined when the venue gives no hours. */
  N.status = (week, special, now = N.now()) => {
    if (!week) return undefined;
    const till = (r, m) => {
      if (r[2]) return m < r[1] ? { open: true, head: 'Open now', rest: 'till late' } : undefined;
      const left = r[1] - m;
      if (left <= 0) return undefined;
      return left <= 45 ? { open: true, head: 'Closes soon', rest: `at ${N.clock(r[1])}` } : { open: true, head: 'Open now', rest: `till ${N.clock(r[1])}` };
    };
    const today = rangesOn(week, special, now.date);
    const last = rangesOn(week, special, N.addDays(now.date, -1));
    for (const r of last) {
      const is = r[1] > 1440 && now.mins + 1440 >= r[0] && till(r, now.mins + 1440);
      if (is) return is;
    }
    for (const r of today) {
      const is = now.mins >= r[0] && till(r, now.mins);
      if (is) return is;
    }
    // "Till late" with no finish of its own: late at night nobody can say but them.
    const late = today.find((r) => r[2] && now.mins >= r[1]) || (now.mins < 240 && last.find((r) => r[2]));
    if (late) return { open: false, head: 'Till late', rest: 'they may have shut by now' };
    const next = today.find((r) => r[0] > now.mins);
    if (next) return { open: false, soon: next[0] - now.mins <= 60, head: 'Closed now', rest: `opens ${N.clock(next[0])}` };
    for (let i = 1; i <= 7; i++) {
      const date = N.addDays(now.date, i);
      const first = rangesOn(week, special, date)[0];
      if (first) return { open: false, head: today.length ? 'Closed now' : 'Closed today', rest: `opens ${i === 1 ? 'tomorrow' : DAY[dayOf(date)].slice(0, 3)} ${N.clock(first[0])}` };
    }
    return { open: false, head: 'Closed for now', rest: '' };
  };
  N.fillStatus = (e, is) => {
    e.hidden = !is;
    if (!is) return;
    e.className = `now${is.open ? ' on' : ''}`;
    e.replaceChildren(el('b', '', is.head), d.createTextNode(is.rest ? `${is.open ? '' : ','} ${is.rest}` : ''));
  };
  const read = (e, name) => {
    try {
      return JSON.parse(e.getAttribute(name));
    } catch {
      return undefined;
    }
  };
  const doors = $$('.now[data-h]').map((e) => ({ e, week: read(e, 'data-h'), special: read(e, 'data-x') }));
  const isOpen = new Map(); // a list row -> open right now?
  function tickDoors() {
    const now = N.now();
    for (const o of doors) {
      const is = N.status(o.week, o.special, now);
      N.fillStatus(o.e, is);
      const row = o.e.closest('.pl');
      if (row) isOpen.set(row, !!(is && is.open));
    }
  }
  tickDoors();

  // On a place's page, today's line in its week of hours.
  $$('.wk [data-d]').forEach((e) => e.classList.toggle('today', e.dataset.d === String(N.now().day)));

  // ---------------------------------------------------------------- what's on right now

  // A listing on today's list says "On now" while it runs, and steps back once it's over. One
  // whose finish is a guess of ours (data-g) never says it has finished.
  function tickEvents() {
    const now = N.now();
    $$('.ev[data-r]').forEach((e) => {
      const at = (Date.parse(`${now.date}T00:00:00Z`) - Date.parse(`${e.dataset.day}T00:00:00Z`)) / 6e4 + now.mins;
      const runs = e.dataset.r.split(',').map((r) => r.split('-').map(Number));
      const on = runs.some(([s, end]) => at >= s && at < end);
      const over = at >= runs.at(-1)[1] && !e.dataset.g;
      e.classList.toggle('over', over);
      let tag = $('.live', e);
      if (on || over) {
        if (!tag) $('.when', e).append((tag = el('span', 'live')));
        tag.textContent = on ? 'On now' : 'Finished';
      } else if (tag) tag.remove();
    });
  }
  tickEvents();

  // On a place's page, under its name: what's on there now, or later today.
  const here = $('.here[data-on]');
  function tickHere() {
    if (!here) return;
    const now = N.now();
    const all = read(here, 'data-on') || [];
    const on = all.find(([day, s, end]) => day === now.date && now.mins >= s && now.mins < end);
    const next = all.filter(([day, s]) => day === now.date && s > now.mins).sort((a, b) => a[1] - b[1])[0];
    const is = on || next;
    here.hidden = !is;
    if (!is) return;
    const [, s, end, title, guess] = is;
    const when = on ? `On now${guess ? '' : ` till ${N.clock(end)}`}` : `${s >= 1050 ? 'Tonight' : 'Today'} from ${N.clock(s)}`;
    here.replaceChildren(el('b', '', when), d.createTextNode(` · ${title}`));
  }
  tickHere();

  // ---------------------------------------------------------------- filters on a list

  // Chips over a long list of places: any one from each group, all together. The address keeps
  // the picks (?f=open,cafes), so a filtered list can be shared or linked to.
  let runFilters = () => {};
  const bar = $('.filters');
  if (bar) {
    const chips = $$('button[data-f]', bar);
    const said = $('.f-said', bar);
    const clear = $('.f-clear', bar);
    // On a phone the chips sit behind one button.
    const more = $('.f-more');
    if (more) {
      more.hidden = false;
      more.addEventListener('click', () => {
        const up = bar.classList.toggle('up');
        more.setAttribute('aria-expanded', String(up));
      });
    }
    const groups = $$('.content section').map((sec) => ({ sec, rows: $$('.pl', sec), count: $('.count', sec) })).filter((g) => g.rows.length);
    groups.forEach((g) => (g.words = g.count && g.count.textContent));
    const rest = $$('.content > section').filter((s) => !groups.some((g) => g.sec === s));
    const none = $('.f-none', bar);
    const fits = (row, f) => (f === 'open' ? !!isOpen.get(row) : (row.dataset.t || '').split(' ').includes(f));
    const picked = () => chips.filter((c) => c.getAttribute('aria-pressed') === 'true');
    runFilters = (fromTap) => {
      const on = picked();
      const byGroup = {};
      on.forEach((c) => (byGroup[c.dataset.g] = byGroup[c.dataset.g] || []).push(c.dataset.f));
      const wants = Object.values(byGroup);
      const seen = new Set();
      groups.forEach((g) => {
        let here = 0;
        g.rows.forEach((row) => {
          const yes = wants.every((any) => any.some((f) => fits(row, f)));
          row.classList.toggle('none', !yes);
          row.classList.toggle('first', yes && !here);
          if (yes) {
            here++;
            seen.add(row.dataset.id);
          }
        });
        g.sec.classList.toggle('none', here === 0);
        if (g.count) g.count.textContent = on.length ? `${here} ${here === 1 ? 'place' : 'places'}` : g.words;
        const link = $(`.rg a[href="#${g.sec.id}"]`);
        if (link) link.parentNode.hidden = here === 0;
      });
      d.body.classList.toggle('filtering', on.length > 0);
      rest.forEach((s) => s.classList.toggle('none', on.length > 0 && s.id === 'quick'));
      said.textContent = on.length ? `${seen.size} ${seen.size === 1 ? 'place fits' : 'places fit'}` : '';
      clear.hidden = on.length === 0;
      clear.parentNode.classList.toggle('has', on.length > 0);
      if (more) more.textContent = on.length ? `Filters · ${on.length}` : 'Filters';
      none.hidden = !on.length || seen.size > 0;
      if (fromTap) {
        const q = on.length ? `?f=${on.map((c) => c.dataset.f).join(',')}` : '';
        try {
          history.replaceState(null, '', location.pathname + q + location.hash);
        } catch { /* a page shown inside another can't change its address */ }
      }
    };
    chips.forEach((c) =>
      c.addEventListener('click', () => {
        const on = c.getAttribute('aria-pressed') !== 'true';
        // Kinds and prices take as many as fit; everything else is a plain on and off.
        c.setAttribute('aria-pressed', String(on));
        runFilters(true);
      }),
    );
    clear.addEventListener('click', () => {
      chips.forEach((c) => c.setAttribute('aria-pressed', 'false'));
      runFilters(true);
      chips[0].focus();
    });
    const asked = (new URLSearchParams(location.search).get('f') || '').split(',');
    chips.forEach((c) => c.setAttribute('aria-pressed', String(asked.includes(c.dataset.f))));
    bar.hidden = false;
    runFilters();
    // On a phone the list of headings folds into one more chip.
    const heads = $$('.jump a');
    if (heads.length) {
      const jump = el('select', 'f f-jump');
      jump.setAttribute('aria-label', 'Jump to a part of this page');
      jump.append(new Option('Jump to', ''), ...heads.map((a) => new Option(a.textContent, a.hash)));
      jump.addEventListener('change', () => {
        const to = jump.value && $(jump.value);
        jump.selectedIndex = 0;
        if (!to) return;
        to.scrollIntoView({ block: 'start' });
        const h = $('h2', to);
        if (h) {
          h.tabIndex = -1;
          h.focus({ preventScroll: true });
        }
      });
      $('.f-g', bar).prepend(jump);
    }
  }

  // ---------------------------------------------------------------- saved for later

  const KEY = 'noosa-saved';
  const OK = /^[a-z0-9-]{2,60}$/;
  let saved = [];
  const load = () => {
    try {
      const list = JSON.parse(localStorage.getItem(KEY) || '[]');
      saved = Array.isArray(list) ? list.filter((id) => OK.test(id)) : [];
    } catch {
      saved = [];
    }
  };
  load();
  const told = [];
  N.saved = {
    all: () => [...saved],
    has: (id) => saved.includes(id),
    set(list) {
      saved = [...new Set(list.filter((id) => OK.test(id)))].slice(0, 80);
      try {
        localStorage.setItem(KEY, JSON.stringify(saved));
      } catch { /* private windows can refuse: the list then lasts as long as the page */ }
      told.forEach((f) => f());
    },
    toggle(id) {
      N.saved.set(saved.includes(id) ? saved.filter((s) => s !== id) : [id, ...saved]);
      return saved.includes(id);
    },
    onChange: (f) => told.push(f),
  };
  const MARK = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4.2L6 20V5a1 1 0 0 1 1-1z"/></svg>';
  /** A bookmark button for a place. */
  N.saveButton = (id, name) => {
    const b = el('button', 'sv');
    b.type = 'button';
    b.dataset.save = id;
    b.dataset.name = name;
    b.innerHTML = MARK;
    showSaved(b);
    return b;
  };
  function showSaved(b) {
    const on = N.saved.has(b.dataset.save);
    b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-label', `Save ${b.dataset.name} for later`);
    const words = $('.sv-w', b);
    if (words) words.textContent = on ? 'Saved' : 'Save';
  }
  // Rows get their button here, so a page without scripts has no dead buttons on it.
  $$('.pl[data-id], .pv [data-id]').forEach((row) => row.append(N.saveButton(row.dataset.id, ($('h3 a', row) || $('h3', row)).textContent)));
  $$('.sv[data-save]').forEach((b) => {
    b.hidden = false;
    showSaved(b);
  });
  d.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('.sv[data-save]');
    if (!b) return;
    e.preventDefault();
    const on = N.saved.toggle(b.dataset.save);
    if (on && !N.still) {
      b.classList.remove('pop');
      void b.offsetWidth;
      b.classList.add('pop');
    }
    say(on ? `${b.dataset.name} saved` : `${b.dataset.name} taken off your list`);
  });

  // A quiet line for screen readers, and the menu's way to the list once there's something on it.
  const quiet = el('p', 'vh');
  quiet.setAttribute('role', 'status');
  d.body.append(quiet);
  const say = (words) => (quiet.textContent = words);
  N.say = say;
  const nav = $('#nav');
  const way = el('a', 'nav-saved');
  way.href = N.at('saved/');
  if (/\/saved\/$/.test(location.pathname)) way.setAttribute('aria-current', 'page');
  function showCount() {
    if (saved.length && nav && !way.parentNode) nav.append(way);
    if (!saved.length && way.parentNode && !way.hasAttribute('aria-current')) way.remove();
    way.innerHTML = `${MARK}<span class="w">Saved</span> <span class="n">${saved.length}</span>`;
    way.setAttribute('aria-label', `Saved, ${saved.length} ${saved.length === 1 ? 'place' : 'places'}`);
  }
  // Room in the bar for both: css drops what's in the footer anyway, and Saved goes down to its bookmark.
  function fitMenu() {
    if (!nav) return;
    nav.classList.toggle('mine', !!$('.nav-saved', nav));
    nav.classList.toggle('both', $$('.nav-saved', nav).length > 1);
  }
  showCount();
  fitMenu();
  N.saved.onChange(() => {
    showCount();
    fitMenu();
    $$('.sv[data-save]').forEach(showSaved);
  });
  w.addEventListener('storage', (e) => {
    if (e.key === KEY) {
      load();
      told.forEach((f) => f());
    } else if (e.key === DAYS_KEY) {
      loadStops();
      moved.forEach((f) => f());
    }
  });

  // ---------------------------------------------------------------- the plan: places on a day, at a time

  // [{ i: place, d: "2026-12-24", t: minutes, n: a note }], on the visitor's own device like the saved
  // list. A place is in once, days gone by drop off, and /plan/ (js/plan.js) shows it.
  const DAYS_KEY = 'noosa-days';
  let stops = [];
  function loadStops() {
    try {
      const kept = JSON.parse(localStorage.getItem(DAYS_KEY) || '{}').s;
      const from = N.now().date;
      stops = (Array.isArray(kept) ? kept : []).filter((s) => s && OK.test(s.i) && /^\d{4}-\d\d-\d\d$/.test(s.d) && s.d >= from && s.t >= 0 && s.t < 1440);
    } catch {
      stops = [];
    }
  }
  loadStops();
  const moved = [];
  const keepStops = (list) => {
    stops = list.slice(0, 80).sort((a, b) => a.d.localeCompare(b.d) || a.t - b.t);
    try {
      localStorage.setItem(DAYS_KEY, JSON.stringify({ v: 1, s: stops }));
    } catch { /* as for the saved list */ }
    moved.forEach((f) => f());
  };
  N.days = {
    all: () => stops.map((s) => ({ ...s })),
    on: (date) => stops.filter((s) => s.d === date).map((s) => ({ ...s })),
    get: (id) => stops.find((s) => s.i === id),
    /** Adds stops, or moves the ones already in. */
    put(list) {
      const ids = new Set(list.map((s) => s.i));
      keepStops([...stops.filter((s) => !ids.has(s.i)), ...list]);
    },
    remove: (ids) => keepStops(stops.filter((s) => !ids.includes(s.i))),
    onChange: (f) => moved.push(f),
  };
  /** "today", "tomorrow", "on Sat 26 Dec" */
  N.dayWords = (date) => {
    const from = N.now().date;
    if (date === from) return 'today';
    if (date === N.addDays(from, 1)) return 'tomorrow';
    return `on ${N.shortDay(date)}`;
  };
  N.shortDay = (date) => `${DAY[dayOf(date)].slice(0, 3)} ${Number(date.slice(8))} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(date.slice(5, 7)) - 1]}`;
  const planWay = el('a', 'nav-saved nav-plan');
  planWay.href = N.at('plan/');
  if (/\/plan\/$/.test(location.pathname)) planWay.setAttribute('aria-current', 'page');
  function showDays() {
    if (stops.length && nav && !planWay.parentNode) nav.insertBefore(planWay, way.parentNode ? way : null);
    if (!stops.length) planWay.remove();
    fitMenu();
    planWay.innerHTML = `Plan <span class="n">${stops.length}</span>`;
    planWay.setAttribute('aria-label', `Your plan, ${stops.length} ${stops.length === 1 ? 'stop' : 'stops'}`);
    $$('[data-add]').forEach((b) => {
      const s = N.days.get(b.dataset.add);
      const words = $('.add-w', b);
      b.classList.toggle('in', !!s);
      if (words) words.textContent = s ? `In your plan${b.classList.contains('btn') ? ` ${N.dayWords(s.d)}` : ''}` : 'Add to plan';
      else b.setAttribute('aria-label', s ? `${b.dataset.name} is in your plan` : `Add ${b.dataset.name} to your plan`);
    });
  }
  // What's on: a round + on each photo puts the venue on that day, at that time.
  $$('.ev[id][data-day]:not([data-spot])').forEach((row) => {
    const part = /^\d{4}-\d\d-\d\d-(.+)-(\d+)$/.exec(row.id);
    const pic = $('.ev-l', row) || $('.thumb', row);
    if (!part || !pic || row.dataset.day < N.now().date) return;
    const box = el('span', 'ev-p');
    const b = el('button', 'plus');
    b.type = 'button';
    b.dataset.add = part[1];
    b.dataset.day = row.dataset.day;
    b.dataset.t = part[2];
    b.dataset.name = b.dataset.note = $('h3', row).textContent.trim();
    b.innerHTML = '<svg class="p" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="add" d="M12 5v14M5 12h14"/><path class="tick" d="M5 12.500l4.500 4.500L19 7.500"/></svg>';
    pic.before(box);
    box.append(pic, b);
  });
  showDays();
  N.days.onChange(showDays);

  // ---------------------------------------------------------------- the places file, for the pages that need it

  let asked;
  /** Every place, as the map and the saved list use it (map/places.json, made by each build). */
  N.places = () =>
    (asked =
      asked ||
      fetch(N.at(me.dataset.places || 'map/places.json')).then((r) => {
        if (!r.ok) throw new Error(r.status);
        return r.json();
      }));
  N.open = (p, now) => N.status(p.h, p.s, now);
  /** A place's photo as a tile or a small square, or its kind's icon. */
  N.photo = (p, big, credited) => {
    if (!p.p) return undefined;
    // A photo that must carry its credit (scripts/free-photos.mjs) stays out of a small square, unless the credit is beside it.
    if (!big && !credited && /^Pictured|CC BY/.test(p.cr || '')) return undefined;
    const img = el('img');
    img.src = N.at(`img/photos/${big ? p.l || 400 : 200}/${p.p}`);
    if (!big) img.srcset = `${N.at(`img/photos/200/${p.p}`)} 1x, ${N.at(`img/photos/300/${p.p}`)} 2x`;
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    if (p.f) img.style.objectPosition = p.f;
    return img;
  };
  N.href = (p) => (p.u ? N.at(p.u) : p.w);
  /** Makes a link the way to a place (js/trip.js asks which map). `start` is where a tour sets off from. The same links as scripts/trip-data.mjs. */
  N.directions = (a, p, start) => {
    const to = start || p;
    const pin = `${to.y},${to.x}`;
    a.href = `https://www.google.com/maps/dir/?api=1&destination=${to.g ? `${encodeURIComponent([to.n, to.a, 'QLD'].filter(Boolean).join(', '))}&destination_place_id=${to.g}` : pin}`;
    a.rel = 'noopener';
    a.dataset.go = p.n;
    a.dataset.apple = `https://maps.apple.com/?daddr=${pin}&q=${encodeURIComponent(to.n)}`;
    if (start) a.dataset.from = start.n;
    return a;
  };

  // ---------------------------------------------------------------- search, and photos full screen

  // Both live in files of their own, asked for the first time someone uses them. Without scripts the
  // search button goes to the list of every place, and a photo stays where it is.
  const loaded = {};
  const need = (N.need = (src) =>
    (loaded[src] =
      loaded[src] ||
      new Promise((ok, no) => {
        const s = el('script');
        s.src = N.at(src);
        s.onload = ok;
        s.onerror = () => {
          loaded[src] = undefined;
          no();
        };
        d.head.append(s);
      })));
  // The magnifier in the menu, and the search box on the front page.
  const looks = $$('[data-look]');
  if (looks.length) {
    const src = looks[0].dataset.look;
    const open = (from) => need(src).then(() => N.search.open(from), () => (location.href = from.href));
    looks.forEach((look) => {
      look.addEventListener('click', (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        open(look);
      });
      ['pointerenter', 'focus'].forEach((on) => look.addEventListener(on, () => need(src).then(() => N.search.ready(), () => {}), { once: true }));
    });
    d.addEventListener('keydown', (e) => {
      const typing = /^(input|textarea|select)$/i.test(d.activeElement.tagName) || d.querySelector('dialog[open]');
      if (e.key !== '/' || typing || e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault();
      open(looks[0]);
    });
  }
  // The sheets: Apple Maps or Google Maps, booking, adding to a plan, borrowing a day, ordering ahead.
  // Every one of these is a plain link too, so it still goes somewhere without js/trip.js.
  const SHEETS = '[data-go], [data-book], [data-add], [data-borrow], [data-order]';
  const trip = me && me.dataset.trip;
  if (trip) {
    d.addEventListener('click', (e) => {
      const a = e.target.closest && e.target.closest(SHEETS);
      if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;
      // A tour's own booking page opens straight away, and the question about it waits here.
      if ('tour' in a.dataset) a.target = '_blank';
      else e.preventDefault();
      need(trip).then(() => N.trip.open(a), () => a.href && !('tour' in a.dataset) && (location.href = a.href));
    });
    d.addEventListener('pointerover', (e) => e.target.closest && e.target.closest(SHEETS) && need(trip).catch(() => {}), { passive: true });
  }

  // Google's photos where a place has none of ours (js/google-photos.js).
  if (me && me.dataset.google && $('[data-gp]')) need(me.dataset.google).catch(() => {});

  // Queensland Parks' alerts, on the pages of walks, beaches and things to do (js/park-alerts.js).
  const parks = $('[data-parks]');
  if (parks) need(parks.dataset.parks).catch(() => {});

  // A quick look at a place by holding its photo, and swiping a list's row to add it (js/touch.js).
  if (trip && me.dataset.touch) {
    const soon = () => (w.requestIdleCallback || ((f) => setTimeout(f, 200)))(() => need(me.dataset.touch).catch(() => {}), { timeout: 1200 });
    if (d.readyState === 'complete') soon();
    else w.addEventListener('load', soon);
    N.trip$ = () => need(trip).then(() => N.trip);
  }

  // New Year's Eve (js/party.js): fetched only from the 30th to the 1st (the
  // day before too, Sam, 30 Dec 2026). Next year: change the date.
  const NYE = '2026-12-31';
  const into = (Date.now() + 36e6 - Date.parse(`${NYE}T00:00:00Z`)) / 36e5; // hours since it began in Noosa
  if (into >= -24 && into < 48) {
    N.nye = NYE;
    let read;
    /** The night's fireworks: { shows: [{ time, placeId }] }. */
    N.newYear = () => (read = read || fetch(N.at('map/new-year.json')).then((r) => (r.ok ? r.json() : Promise.reject(r.status))));
    const soon = () => need('js/fireworks.js').then(() => need('js/party.js')).catch(() => {});
    if (d.readyState === 'complete') soon();
    else w.addEventListener('load', soon);
  }

  // An email link does nothing on a computer with no mail app, so the address is copied as well.
  d.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href^="mailto:"]');
    if (!a || !navigator.clipboard) return;
    const to = decodeURIComponent(a.getAttribute('href').slice(7).split('?')[0]);
    navigator.clipboard.writeText(to).then(() => N.toast('Email address copied'), () => {});
  });
  let toast;
  /** A small note at the foot of the page for a moment. `more` is one thing to do about it: [words, what it does or where it goes]. */
  N.toast = (words, more) => {
    if (!toast) {
      toast = el('p', 'toast');
      toast.setAttribute('role', 'status');
      d.body.append(toast);
    }
    toast.replaceChildren(d.createTextNode(words));
    toast.style.paddingInline = more && innerWidth < 400 ? '18px' : '';
    if (more) {
      const [does, act] = more;
      const b = el(typeof act === 'string' ? 'a' : 'button', 'toast-do', does);
      if (typeof act === 'string') b.href = act;
      else {
        b.type = 'button';
        b.addEventListener('click', () => {
          toast.classList.remove('up');
          act();
        });
      }
      b.style.cssText = 'display:inline-flex;align-items:center;min-height:44px;margin:-12px -10px -12px 8px;padding:0 10px;border:0;background:none;color:#fff;font:inherit;font-weight:600;text-decoration:underline;text-underline-offset:3px;cursor:pointer';
      toast.append(b);
    }
    void toast.offsetWidth;
    toast.classList.add('up');
    const off = (after) => {
      clearTimeout(toast.off);
      toast.off = setTimeout(() => (toast.matches(':hover, :focus-within') ? off(1500) : toast.classList.remove('up')), after);
    };
    off(more ? 5200 : 2800);
    return toast;
  };

  const shots = $('[data-shots]');
  if (shots) {
    const total = JSON.parse(shots.dataset.all).length;
    const figures = $$('figure', shots);
    figures.forEach((f, i) => {
      const img = $('picture', f) || $('img', f);
      const pic = el('span', 'pic');
      const b = el('button', 'shot');
      b.type = 'button';
      b.dataset.at = i;
      b.setAttribute('aria-label', `See photo ${i + 1} of ${total} full screen`);
      img.before(pic);
      b.append(img);
      pic.append(b);
      if (i < figures.length - 1 || total <= figures.length) return;
      const all = el('button', 'all', `All ${total} photos`);
      all.type = 'button';
      all.dataset.at = 0;
      pic.append(all);
    });
    shots.addEventListener('click', (e) => {
      const b = e.target.closest('[data-at]');
      if (b) need(shots.dataset.shots).then(() => N.shots.open(shots, Number(b.dataset.at), b), () => {});
    });
  }

  // One big photo at a time (the Summer Swim's page): a swipe moves along, and so do these buttons.
  $$('.flip').forEach((box) => {
    const row = $('.flip-s', box);
    const pages = $$('figure', row);
    const end = pages.length - 1;
    const step = () => pages[1].offsetLeft - pages[0].offsetLeft;
    const near = () => Math.max(0, Math.min(end, Math.round(row.scrollLeft / step())));
    let at = 0;
    let going; // a button is taking it there, so the photos on the way aren't counted
    let still;
    const button = (cls, label, path, by) => {
      const b = el('button', cls);
      b.type = 'button';
      b.setAttribute('aria-label', label);
      b.innerHTML = `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
      b.addEventListener('click', () => {
        going = true;
        show(Math.max(0, Math.min(end, at + by)));
        row.scrollTo({ left: at * step(), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      });
      return b;
    };
    const back = button('fl-b', 'Photo before', 'm15 18-6-6 6-6', -1);
    const next = button('fl-n', 'Next photo', 'm9 18 6-6-6-6', 1);
    const count = el('span');
    count.setAttribute('role', 'status');
    const show = (i) => {
      at = i;
      count.textContent = `${i + 1} of ${pages.length}`;
      // The ones either side load now, so the next is there when it's asked for.
      [i - 1, i, i + 1].forEach((n) => pages[n] && ($('img', pages[n]).loading = 'eager'));
      // At an end its button goes, and a keyboard moves to the other one.
      const held = d.activeElement;
      back.hidden = i === 0;
      next.hidden = i === end;
      if (held === back && back.hidden) next.focus({ preventScroll: true });
      if (held === next && next.hidden) back.focus({ preventScroll: true });
    };
    row.addEventListener('scroll', () => {
      if (!going && near() !== at) show(near());
      clearTimeout(still);
      still = setTimeout(() => {
        going = false;
        if (near() !== at) show(near());
      }, 140);
    }, { passive: true });
    show(0);
    const over = el('div', 'flip-o');
    over.append(back, next, count);
    box.append(over);
  });

  // ---------------------------------------------------------------- the clock behind all of it

  const beats = [];
  N.everyMinute = (f) => beats.push(f);
  let minute = N.now().mins;
  setInterval(() => {
    const m = N.now().mins;
    if (m === minute || d.hidden) return;
    minute = m;
    tickDoors();
    tickEvents();
    tickHere();
    if (d.body.classList.contains('filtering')) runFilters();
    beats.forEach((f) => f());
  }, 5000);
})();

// ---------------------------------------------------------------- the next page, a moment early
//
// A pointer resting on a link, or a finger landing on one, means its page is likely next, so the page
// is fetched then and not after the tap. Only the page itself is fetched: nothing in it runs or counts
// until it's really opened. Never for someone saving data or on a slow connection.
(() => {
  const d = document;
  const net = navigator.connection || {};
  if (net.saveData || /2g$|^3g$/.test(net.effectiveType || '')) return;
  if (window.HTMLScriptElement && HTMLScriptElement.supports && HTMLScriptElement.supports('speculationrules')) {
    const s = d.createElement('script');
    s.type = 'speculationrules';
    s.textContent = JSON.stringify({ prefetch: [{ where: { and: [{ href_matches: '/*' }, { not: { href_matches: '/*.*' } }, { not: { selector_matches: '[href^="#"], [target="_blank"], [download]' } }] }, eagerness: 'moderate' }] });
    d.head.append(s);
    return;
  }
  // Safari and Firefox: the same by hand, into the browser's own store of pages (they're kept ten minutes).
  const got = new Set([location.pathname]);
  let wait;
  const ahead = (a) => {
    if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
    const u = new URL(a.href, location.href);
    if (u.origin !== location.origin || /\.\w+$/.test(u.pathname) || got.has(u.pathname + u.search)) return;
    got.add(u.pathname + u.search);
    fetch(u.pathname + u.search, { credentials: 'same-origin', priority: 'low' }).catch(() => {});
  };
  const soon = (ms) => (e) => {
    clearTimeout(wait);
    const a = e.target.closest && e.target.closest('a[href]');
    if (a) wait = setTimeout(ahead, ms, a);
  };
  const not = () => clearTimeout(wait);
  d.addEventListener('mouseover', soon(80), { passive: true });
  d.addEventListener('touchstart', soon(50), { passive: true });
  d.addEventListener('touchmove', not, { passive: true }); // a scroll, not a tap
})();

// ---------------------------------------------------------------- counting visits
//
// One count for each page opened (Sam, 2 Jan 2027: "Add the counter"), so we can see everyone and
// not only the people Google sends. No cookie, no ID, nothing kept in the browser: it says which
// page, whether they've just arrived and the name of the site they came from, and the language
// shown. Our server adds one to that day's totals and keeps nothing else (count_visit in the
// app's repo, docs/analytics.md there). The privacy policy describes it, and has the switch that
// turns it off in this browser, so change them together.
(() => {
  const d = document;
  const w = window;
  const SITE = 'noosaapp.com.au';
  const URL_ = 'https://umktkwggbjhwotnvafjo.supabase.co/rest/v1/rpc/count_visit';
  const KEY = 'sb_publishable_M7yFbPRsyRWmJ05qo6pfeg_fIoabeMV'; // the app's public key: it can add one, never read
  const box = (key) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  };
  // Only the real site, never our own checks, and never someone who has switched it off.
  if (location.hostname !== SITE || navigator.webdriver || box('noosa-no-count')) return;
  // A page loaded again, or gone back to, was counted the first time.
  const nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
  if (nav && nav.type !== 'navigate' && nav.type !== 'prerender') return;

  let from = '';
  try {
    from = d.referrer ? new URL(d.referrer).hostname : '';
  } catch {
    // An address we can't read counts as no address.
  }
  const inside = from === SITE || from === `www.${SITE}`;
  const q = new URLSearchParams(location.search);
  const tag = q.get('utm_source') || (q.has('igsh') || q.has('igshid') ? 'instagram' : q.has('fbclid') ? 'meta' : null);
  // A page's own address for itself: the page for a wrong address has none, and counts as one.
  const own = d.querySelector('link[rel="canonical"]');
  const page = own ? new URL(own.href).pathname : /^\/saved\/?$/.test(N.path) ? location.pathname.replace(/\/?$/, '/') : '/404';

  let sent = false;
  const send = () => {
    if (sent) return;
    sent = true;
    fetch(URL_, {
      method: 'POST',
      keepalive: true, // still goes if they tap on straight away
      credentials: 'omit', // and no cookie either way
      referrerPolicy: 'no-referrer',
      headers: { apikey: KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_page: page, p_arrived: !inside, p_ref: inside ? null : from || null, p_tag: inside ? null : tag, p_lang: d.documentElement.lang || 'en' }),
    }).catch(() => {});
  };
  const ready = () => {
    // Once the page is in, so it never holds anything up. In another language the words (and so
    // the page's language) arrive a moment later. Whoever leaves before either still counts.
    const english = /^en\b/i.test(box('noosa-lang') || navigator.language || 'en');
    if (english && d.readyState === 'complete') return send();
    if (english) w.addEventListener('load', send, { once: true });
    setTimeout(send, 4000);
    w.addEventListener('pagehide', send, { once: true });
  };
  // A page the browser fetches ahead counts only once someone is really looking at it.
  if (d.prerendering) d.addEventListener('prerenderingchange', ready, { once: true });
  else ready();
})();
