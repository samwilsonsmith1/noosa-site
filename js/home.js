// "Today in Noosa" on the home page: the time there, where the sun's up to, what's on now and
// next, and four places open right now. The build leaves today's list in the page, so there's
// something true to read without any of this.
(() => {
  const N = window.Noosa;
  const box = document.querySelector('.rn');
  if (!N || !box) return;
  const { $, $$, el } = N;
  const RAD = Math.PI / 180;

  // ---------------------------------------------------------------- the time and the sun

  const HIGH = 150; // the horizon's line in the drawing
  const line = (sun) => {
    const noon = (sun.rise + sun.set) / 2;
    const low = Math.cos(((sun.set - noon) / 720) * Math.PI);
    return (t) => HIGH - ((Math.cos(((t - noon) / 720) * Math.PI) - low) / (1 - low)) * 128;
  };
  const span = (mins) => {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return [h ? `${h} ${h === 1 ? 'hour' : 'hours'}` : '', m && h < 6 ? `${m} min` : ''].filter(Boolean).join(' ');
  };
  const card = $('.rn-sun', box);
  let drawn;
  function tick() {
    const now = N.now();
    const sun = N.sun(now.date);
    const at = line(sun);
    if (drawn !== now.date) {
      drawn = now.date;
      let d = '';
      for (let t = 0; t <= 1440; t += 15) d += `${t ? 'L' : 'M'}${t / 3} ${at(t).toFixed(1)}`;
      $('.rn-arc', card).innerHTML = `<defs><clipPath id="rn-up"><path d="M0 0H480V${HIGH}H0z"/></clipPath><clipPath id="rn-gone"><path d="M0 0H0V${HIGH}H0z"/></clipPath></defs>
<path class="rn-sky" d="${d}L480 ${HIGH}H0z" clip-path="url(#rn-up)"/><path class="rn-line" d="${d}"/><path class="rn-done" d="${d}" clip-path="url(#rn-gone)"/>
<path class="rn-hor" d="M0 ${HIGH}H480"/><circle class="rn-ring" r="13"/><circle class="rn-dot" r="7"/>`;
      $('.rn-rise', card).textContent = N.clock(sun.rise);
      $('.rn-set', card).textContent = N.clock(sun.set);
    }
    const up = now.mins >= sun.rise && now.mins < sun.set;
    $('#rn-gone path', card).setAttribute('d', `M0 0H${now.mins / 3}V${HIGH}H0z`);
    $$('circle', card).forEach((c) => {
      c.setAttribute('cx', now.mins / 3);
      c.setAttribute('cy', at(now.mins));
    });
    card.classList.toggle('dark', !up);
    $('.rn-time', card).textContent = N.time(now.mins);
    const left = sun.set - now.mins;
    $('.rn-say', card).textContent = !up
      ? now.mins < sun.rise ? `Sunrise in ${span(sun.rise - now.mins)}` : `The sun’s back at ${N.clock(N.sun(N.addDays(now.date, 1)).rise)}`
      : left <= 60 ? `Golden hour. Sunset in ${span(left)}` : `Sunset in ${span(left)}`;
    card.hidden = false;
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
      (data.on[date] || []).filter(([id, , end]) => by.has(id) && end > from).map(([id, start, end, title, guess]) => ({ p: by.get(id), start, end, title, guess }));
    let date = now.date;
    let list = rows(date, now.mins);
    if (!list.length) list = rows((date = N.addDays(date, 1)), -1);
    if (!list.length) return; // the page's own list stays
    const today = date === now.date;
    const at = new Date(`${now.date}T00:00:00Z`);
    $('.rn-date').textContent = `${DAYS[at.getUTCDay()]} ${at.getUTCDate()} ${MONTHS[at.getUTCMonth()]}`;
    $('.rn-date').dateTime = now.date;
    $('.rn-on h3', box).textContent = today ? 'On today' : 'On tomorrow';
    const live = (r) => today && now.mins >= r.start;
    list.sort((a, b) => live(b) - live(a) || a.start - b.start || a.end - b.end);
    $('.onweek-list', box).replaceChildren(
      ...list.slice(0, 4).map((r) => {
        const li = el('li');
        const t = el('span', 't', live(r) ? '' : `${N.clock(r.start)[0].toUpperCase()}${N.clock(r.start).slice(1)}`);
        if (live(r)) t.append(el('b', 'live', 'On now'));
        const w = el('span');
        const where = el(r.p.u ? 'a' : 'span', '', r.p.n);
        if (r.p.u) where.href = N.href(r.p);
        const same = r.title === r.p.n;
        w.append(el('strong', '', r.title));
        if (!same) w.append(where);
        if (live(r) && !r.guess) w.append(`${same ? 'Till' : ', till'} ${N.clock(r.end)}`);
        else if (same) w.append(`Till ${N.clock(r.end)}`);
        li.append(t, w);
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
