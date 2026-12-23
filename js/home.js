// "Today in Noosa" on the home page: the time there and the sun, what's on now and
// next, and four places open right now. The build leaves today's list in the page, so there's
// something true to read without any of this.
(() => {
  const N = window.Noosa;
  const box = document.querySelector('.rn');
  if (!N || !box) return;
  const { $, $$, el } = N;
  const RAD = Math.PI / 180;

  // ---------------------------------------------------------------- the time and the sun

  const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICONS = {
    sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M2.5 12h2M19.5 12h2M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>'),
    low: svg('<path d="M12 3v3M5.3 8.3l1.4 1.4M2.5 15h2M19.5 15h2M17.3 9.7l1.4-1.4M8 15a4 4 0 0 1 8 0M3 19.5h18"/>'),
    moon: svg('<path d="M20 14.2A8.2 8.2 0 0 1 9.8 4a8.2 8.2 0 1 0 10.2 10.2z"/>'),
    calendar: svg('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>'),
  };
  const sky = $('.rn-sun');
  let icon;
  function tick() {
    const now = N.now();
    const sun = N.sun(now.date);
    const up = now.mins >= sun.rise && now.mins < sun.set;
    const low = up && Math.min(now.mins - sun.rise, sun.set - now.mins) <= 60;
    const is = !up ? 'moon' : low ? 'low' : 'sun';
    if (icon !== is) $('.rn-icon', sky).innerHTML = ICONS[(icon = is)];
    $('.rn-time', sky).textContent = N.time(now.mins);
    $('.rn-say', sky).textContent = up ? `Sunset at ${N.clock(sun.set)}` : `Sunrise at ${N.clock(now.mins < sun.rise ? sun.rise : N.sun(N.addDays(now.date, 1)).rise)}`;
    sky.hidden = false;
  }
  tick();
  N.everyMinute(tick);

  // ---------------------------------------------------------------- what's on, and what's open

  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const inTown = (p) => {
    const x = (p.x - 153.0905) * RAD * Math.cos(26.39 * RAD);
    const y = (p.y + 26.3868) * RAD;
    return Math.hypot(x, y) * 6371 < 7;
  };
  // What people are after at each part of the day, the first pick first.
  const AFTER = {
    morning: ['cafes', 'cafes', 'things-to-do', 'cafes'],
    midday: ['restaurants', 'cafes', 'restaurants', 'things-to-do'],
    arvo: ['bars', 'restaurants', 'things-to-do', 'bars'],
    evening: ['restaurants', 'bars', 'restaurants', 'restaurants'],
    night: ['bars', 'bars', 'restaurants', 'bars'],
  };
  function fillOn(data, by) {
    const now = N.now();
    const rows = (date, from) =>
      (data.on[date] || []).filter(([id, , end]) => by.has(id) && end > from).map(([id, start, end, title, guess, photo, f, cr]) => {
        const p = by.get(id);
        return { p, start, end, title, guess, pic: photo ? { p: photo, f, cr } : p };
      });
    let date = now.date;
    let list = rows(date, now.mins);
    if (!list.length) list = rows((date = N.addDays(date, 1)), -1);
    if (!list.length) return; // the page's own list stays
    const today = date === now.date;
    const at = new Date(`${now.date}T00:00:00Z`);
    $('.rn-date').textContent = `${DAYS[at.getUTCDay()]} ${at.getUTCDate()} ${MONTHS[at.getUTCMonth()]}`;
    $('.rn-date').dateTime = now.date;
    $('.rn-h h3', box).textContent = today ? 'On today' : 'On tomorrow';
    const live = (r) => today && now.mins >= r.start;
    list.sort((a, b) => live(b) - live(a) || a.start - b.start || a.end - b.end);
    // Four, the ones we have a photo for first (the build picks the same way).
    const picks = [...list.filter((r) => r.pic.p), ...list.filter((r) => !r.pic.p)].slice(0, 4);
    const more = $('.rn-h a', box);
    more.href = N.at(`whats-on/#${date}`);
    more.textContent = list.length > 4 ? `See all ${list.length}` : 'What’s on this week';
    $('.onweek-list', box).replaceChildren(
      ...list.filter((r) => picks.includes(r)).map((r) => {
        const li = el('li');
        let pic = N.photo(r.pic);
        if (pic) pic.className = 'thumb';
        else {
          pic = el('span', 'thumb ph');
          pic.innerHTML = ICONS.calendar;
        }
        const words = el('div');
        const t = el('span', 't');
        const start = N.clock(r.start);
        if (live(r)) t.append(el('b', 'live', 'On now'), r.guess ? '' : ` till ${N.clock(r.end)}`);
        else t.append(r.guess ? `From ${start}` : `${start[0].toUpperCase()}${start.slice(1)} to ${N.clock(r.end)}`);
        const where = el(r.p.u ? 'a' : 'span', '', r.p.n);
        if (r.p.u) where.href = N.href(r.p);
        const title = el('strong', '', r.title);
        if (r.title === r.p.n) title.replaceChildren(where);
        words.append(t, title);
        if (r.title !== r.p.n) words.append(where);
        if (r.pic.cr) words.append(el('small', '', r.pic.cr));
        li.append(pic, words);
        return li;
      }),
    );
  }
  function fillOpen(data) {
    const now = N.now();
    const day = Math.floor(Date.parse(`${now.date}T00:00:00Z`) / 864e5);
    const spin = (list, n) => list.map((_, i) => list[(i + n) % list.length]);
    const good = data.places.filter((p) => p.p && p.u && p.h && inTown(p) && p.c !== 'stays');
    const all = spin(good, (day * 7 + Math.floor(now.mins / 60)) % Math.max(1, good.length));
    const open = all.filter((p) => {
      const is = N.open(p, now);
      const later = N.open(p, { ...now, mins: Math.min(1439, now.mins + 30) });
      return is && is.open && later && later.open;
    });
    const picks = [];
    const add = (p) => p && !picks.includes(p) && picks.push(p);
    let words = 'Open now';
    if (open.length >= 4) {
      AFTER[N.partOf(now.mins)].forEach((c) => add(open.find((p) => p.c === c && !picks.includes(p))));
      open.forEach((p) => picks.length < 4 && add(p));
    } else {
      // Late, or before the first coffee: who opens first.
      words = 'First to open';
      const date = now.mins < 720 ? now.date : N.addDays(now.date, 1);
      const starts = (p) => {
        const r = ((p.s && p.s[date]) || p.h[new Date(`${date}T00:00:00Z`).getUTCDay()] || [])[0];
        return r ? r[0] : 9999;
      };
      all.filter((p) => ['cafes', 'things-to-do'].includes(p.c) && starts(p) < 720 && !(N.open(p, now) || {}).open).sort((a, b) => starts(a) - starts(b)).slice(0, 4).forEach(add);
    }
    if (picks.length < 4) return;
    const more = $('.rn-open');
    const key = picks.map((p) => p.i).join() + words;
    $('h3', more).textContent = words;
    $('.rn-h a', more).hidden = words !== 'Open now';
    if (more.dataset.key !== key) {
      more.dataset.key = key;
      $('.tl', more).replaceChildren(
        ...picks.map((p) => {
          const li = el('li');
          const ph = el('span', 'ph-w');
          ph.append(N.photo(p, true));
          const h = el('h3');
          const a = el('a', '', p.n);
          a.href = N.href(p);
          h.append(a);
          li.append(ph, h, el('p', 'where', p.m), el('p', 'now'));
          if (p.cr) li.append(el('p', 'credit', p.cr));
          return li;
        }),
      );
    }
    $$('.now', more).forEach((e, i) => N.fillStatus(e, N.open(picks[i], now)));
    more.hidden = false;
  }
  let asked = false;
  const load = () => {
    if (asked) return;
    asked = true;
    N.places()
      .then((data) => {
        const by = new Map(data.places.map((p) => [p.i, p]));
        const fill = () => {
          fillOn(data, by);
          fillOpen(data);
        };
        fill();
        N.everyMinute(fill);
      })
      .catch(() => {}); // the page's own list stays
  };
  // Only once it's nearly in view: most of the page doesn't need it.
  if ('IntersectionObserver' in window) {
    const eye = new IntersectionObserver((seen) => {
      if (!seen.some((s) => s.isIntersecting)) return;
      eye.disconnect();
      load();
    }, { rootMargin: '500px' });
    eye.observe(box);
  } else load();
})();
