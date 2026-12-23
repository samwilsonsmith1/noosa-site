// "Today in Noosa" on the home page: the time there and the sun, what's on today and the next three days, and four places open right now. The build leaves today's list in the page, so there's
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
  // Today and the next three days. It opens on today, or tomorrow once today's all done, and stays on
  // the day someone picks.
  let picked;
  const days = el('div', 'rn-days');
  days.setAttribute('role', 'group');
  days.setAttribute('aria-label', 'Which day');
  $('.rn-h', box).append(days);
  const nameOf = (date, today) => (date === today ? 'today' : date === N.addDays(today, 1) ? 'tomorrow' : DAYS[new Date(`${date}T00:00:00Z`).getUTCDay()]);
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  let drawn = '';
  function fillOn(data, by, moved) {
    const now = N.now();
    const four = [0, 1, 2, 3].map((n) => N.addDays(now.date, n)).filter((d) => data.on[d]);
    if (!four.length) return; // the page's own list stays
    const rows = (date) =>
      (data.on[date] || []).filter(([id, , end]) => by.has(id) && (date !== now.date || end > now.mins)).map(([id, start, end, title, guess, photo, f, cr]) => {
        const p = by.get(id);
        return { p, start, end, title, guess, pic: photo ? { p: photo, f, cr } : p };
      });
    const at = new Date(`${now.date}T00:00:00Z`);
    $('.rn-date').textContent = `${DAYS[at.getUTCDay()]} ${at.getUTCDate()} ${MONTHS[at.getUTCMonth()]}`;
    $('.rn-date').dateTime = now.date;
    if (!four.includes(picked)) picked = undefined;
    const date = picked || (rows(four[0]).length || !four[1] ? four[0] : four[1]);
    const today = date === now.date;
    const name = nameOf(date, now.date);
    if (days.dataset.from !== four.join()) {
      days.dataset.from = four.join();
      days.replaceChildren(
        ...four.map((d) => {
          const b = el('button', '', cap(nameOf(d, now.date)));
          b.type = 'button';
          b.value = d;
          b.addEventListener('click', () => {
            picked = d;
            fillOn(data, by, true);
          });
          return b;
        }),
      );
    }
    [...days.children].forEach((b) => b.setAttribute('aria-pressed', String(b.value === date)));
    const live = (r) => today && now.mins >= r.start;
    const list = rows(date).sort((a, b) => live(b) - live(a) || a.start - b.start || a.end - b.end);
    // Only what we have a photo for up here, four at most (the build picks the same way); the rest is a tap away.
    // One of the venue itself goes ahead of one that only shows the spot it's in.
    const shown = list.filter((r) => r.pic.p);
    const near = (r) => /^Pictured/.test(r.pic.cr || '');
    const best = [...shown.filter((r) => !near(r)), ...shown.filter(near)].slice(0, 4);
    let picks = (best.length ? list.filter((r) => best.includes(r)) : list.slice(0, 4)).map((r) => {
      const start = N.clock(r.start);
      const t = el('span', 't');
      if (live(r)) t.append(el('b', 'live', 'On now'), r.guess ? '' : ` till ${N.clock(r.end)}`);
      else t.append(r.guess ? `From ${start}` : `${cap(start)} to ${N.clock(r.end)}`);
      return { pic: r.pic, t, title: r.title, where: r.title === r.p.n ? '' : r.p.n, to: `whats-on/#${date}-${r.p.i}-${r.start}` };
    });
    let more = [list.length > picks.length ? `See all ${list.length} ${today || name === 'tomorrow' ? name : `on ${name}`}` : 'What’s on this week', `whats-on/#${date}`];
    let head = `On ${name}`;
    // Christmas Day has next to nothing on, so it's who's open: only places with their own hours for that very day.
    if (date.slice(5) === '12-25' && !list.length) {
      const open = data.places.filter((p) => p.p && p.u && p.s && (p.s[date] || []).length && !/^Pictured/.test(p.cr || ''));
      head = 'Christmas Day';
      picks = open.slice(0, 4).map((p) => ({ pic: p, t: el('span', 't', p.s[date].map((r) => `${cap(N.clock(r[0]))} to ${r[2] ? 'late' : N.clock(r[1])}`).join(', ')), title: p.n, where: p.m.split(' · ').pop(), to: p.u }));
      more = ['Everything open on Christmas Day', 'christmas-day/'];
    }
    $('.rn-h h3', box).textContent = head;
    const all = $('.rn-all a', box);
    all.textContent = more[0];
    all.href = N.at(more[1]);
    const items = picks.map((r) => {
      const li = el('li');
      let pic = N.photo(r.pic, false, true);
      if (pic) pic.className = 'thumb';
      else {
        pic = el('span', 'thumb ph');
        pic.innerHTML = ICONS.calendar;
      }
      const words = el('div');
      const title = el('strong');
      const a = el('a', '', r.title);
      a.href = N.at(r.to);
      title.append(a);
      words.append(r.t, title);
      if (r.where) words.append(el('span', '', r.where));
      if (r.pic.cr) words.append(el('small', '', r.pic.cr));
      li.append(pic, words);
      return li;
    });
    if (!items.length) {
      const li = el('li');
      const words = el('div');
      words.append(el('strong', '', 'Nothing listed'), el('span', '', 'Have a look at the rest of the week.'));
      li.append(words);
      items.push(li);
    }
    // The minute's tick leaves the list alone unless something in it has changed.
    const key = date + items.map((li) => li.textContent).join();
    if (key === drawn) return;
    drawn = key;
    const ul = $('.onweek-list', box);
    ul.replaceChildren(...items);
    if (moved) {
      N.say(`${head}, ${picks.length} shown`);
      if (!N.still && ul.animate) ul.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 280, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' });
    }
  }
  function fillOpen(data) {
    const now = N.now();
    const day = Math.floor(Date.parse(`${now.date}T00:00:00Z`) / 864e5);
    const spin = (list, n) => list.map((_, i) => list[(i + n) % list.length]);
    const good = data.places.filter((p) => p.p && !/^Pictured/.test(p.cr || '') && p.u && p.h && inTown(p) && p.c !== 'stays');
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
          li.append(ph, h, el('p', 'where', p.m), el('p', 'now'), N.saveButton(p.i, p.n));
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

// The bus and ferry strip: when the free bus is running, and the next ferry from each end.
(() => {
  const N = window.Noosa;
  if (!N) return;
  const { $, el } = N;
  const bus = $('.go[data-bus]');
  const ferry = $('.go[data-ferry]');
  function busWords(b) {
    const { date, mins } = N.now();
    if (N.addDays(date, -1) === b.nye && mins < 60) return 'Running now, every 30 minutes till 1am';
    if (date < b.from) return undefined;
    const end = date === b.nye ? 1500 : 1320;
    if (mins < 420) return 'From 7am today, every 15 minutes';
    if (mins < 1140) return 'Running now, every 15 minutes till 7pm';
    if (mins < end) return `Running now, every 30 minutes till ${N.clock(end)}`;
    return date === b.to ? 'Finished for the summer' : 'Back at 7am tomorrow';
  }
  function ferryWords(f) {
    const { date, mins } = N.now();
    return f.ends.map((end, w) => {
      for (let i = 0; i < 4; i++) {
        const day = N.addDays(date, i);
        const next = ((f.days[day] || [])[w] || []).find((t) => i > 0 || t >= mins);
        if (next !== undefined) return `Next from ${end}: ${N.clock(next)}${i === 0 ? '' : i === 1 ? ' tomorrow' : ` ${N.shortDay(day)}`}`;
      }
      return undefined;
    });
  }
  const b = bus && JSON.parse(bus.dataset.bus);
  const f = ferry && JSON.parse(ferry.dataset.ferry);
  function fill() {
    if (b) {
      bus.hidden = N.now().date > b.to;
      const words = busWords(b);
      if (words) $('.go-now', bus).textContent = words;
    }
    if (f) {
      const lines = ferryWords(f).filter(Boolean);
      if (lines.length) $('.go-now', ferry).replaceChildren(...lines.map((words) => el('span', '', words)));
    }
  }
  fill();
  N.everyMinute(fill);

  // A jump to the strip passes the part that fills in as it comes into view, which pushes the strip
  // down. Go back to it as that happens, until someone scrolls for themselves.
  const strip = $('#getting-around');
  const above = $('.onweek');
  if (!strip || !above || !('ResizeObserver' in window)) return;
  function hold() {
    if (location.hash !== '#getting-around') return;
    const watch = new ResizeObserver(() => strip.scrollIntoView());
    const stop = () => watch.disconnect();
    watch.observe(above);
    ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach((e) => addEventListener(e, stop, { once: true, passive: true }));
    setTimeout(stop, 4000);
  }
  addEventListener('hashchange', hold);
  hold();
})();
