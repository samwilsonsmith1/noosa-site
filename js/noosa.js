// What the pages work out in the visitor's browser: the time in Noosa, who's open, what's on
// right now, the filters on the lists and the saved list. Every page is whole without it.
//
// Nothing here is sent anywhere: the saved list stays on the visitor's own device.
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
  $$('.pl[data-id], .pv [data-id]').forEach((row) => row.append(N.saveButton(row.dataset.id, $('h3 a, h3', row).textContent)));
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
    way.innerHTML = `Saved <span class="n">${saved.length}</span>`;
    way.setAttribute('aria-label', `Saved, ${saved.length} ${saved.length === 1 ? 'place' : 'places'}`);
  }
  showCount();
  N.saved.onChange(() => {
    showCount();
    $$('.sv[data-save]').forEach(showSaved);
  });
  w.addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    load();
    told.forEach((f) => f());
  });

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

  // ---------------------------------------------------------------- search, and photos full screen

  // Both live in files of their own, asked for the first time someone uses them. Without scripts the
  // search button goes to the list of every place, and a photo stays where it is.
  const loaded = {};
  const need = (src) =>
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
      }));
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
  const shots = $('[data-shots]');
  if (shots) {
    const total = JSON.parse(shots.dataset.all).length;
    const figures = $$('figure', shots);
    figures.forEach((f, i) => {
      const img = $('img', f);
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
    if (d.body.classList.contains('filtering')) runFilters();
    beats.forEach((f) => f());
  }, 5000);
})();
