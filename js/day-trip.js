// Coming for the day? (/day-trip/): works the page out for the day and the drive picked, in the visitor's
// browser: when to leave, when to be parked by, which car parks suit, if the free bus is on, half a day or
// two, and when to head home. The page has the words and everywhere a stop can be (scripts/day-trip-page.mjs).
// The rules are the app's as well, in its src/lib/dayTrip.ts: change them together. The address keeps the
// picks, and the app reads the same one (?day=…&from=…&start=…).
(() => {
  const N = window.Noosa;
  const box = document.getElementById('day-trip');
  if (!N || !box) return;
  const { $, $$, el } = N;
  const F = JSON.parse(document.getElementById('day-trip-facts').textContent);
  const ask = $('.dt-q', box);

  const QUARTER = 15;
  const SPOTS = 4; // car parks to name
  const DAYS_SHOWN = 5;
  const STOP_GAP = 30; // stops closer than this make way for the later one
  const SUN_ROOM = 60; // parked at least this long before sunset, or the day's too far gone
  const HOME_ROOM = 120; // at least this long here, to say "home before dark"
  const HARD_FROM = 540; // parking.json's "hard part of the day", 9am to 3:30pm
  const HARD_TILL = 930;
  const STAY = 45;
  const MARKET = 'noosa-farmers-market';
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const dayOf = (date) => new Date(`${date}T00:00:00Z`).getUTCDay();
  const longDay = (date) => `${DAYS[dayOf(date)]} ${Number(date.slice(8))} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;
  const minutes = (t) => Number(t.split(':')[0]) * 60 + Number(t.split(':')[1]);
  const up = (m) => Math.ceil(m / QUARTER) * QUARTER;
  const down = (m) => Math.floor(m / QUARTER) * QUARTER;
  const clock = (m) => (m % 1440 === 720 ? '12pm' : N.clock(m));
  const isDate = (d) => /^\d{4}-\d\d-\d\d$/.test(d || '') && !Number.isNaN(Date.parse(`${d}T00:00:00Z`));

  let P; // how full the car parks get (js/parking.js)
  let waves = {}; // date -> the bay's waves at 8am (js/weather.js)
  let sky = new Map(); // date -> its forecast

  // ---------------------------------------------------------------- the rules

  const quiet = (date) => P.dayKind(date) === 'quiet';
  const parkBy = (date, start) => minutes(F.starts[start][quiet(date) ? 'quiet' : 'busy']);
  /** The ways a day can still be done. Once both have gone it's "now", till there's no day left. */
  function startsLeft(date, from) {
    const now = N.now();
    if (date < now.date) return [];
    const left = ['early', 'late'].filter((s) => date > now.date || parkBy(date, s) - F.find - from.drive >= now.mins);
    if (left.length) return left;
    return up(now.mins + from.drive + F.find) <= N.sun(date).set - SUN_ROOM ? ['now'] : [];
  }
  /** Today while there's some left, tomorrow, and the weekends after. */
  function days(from) {
    const today = N.now().date;
    const sat = N.addDays(today, (6 - dayOf(today) + 7) % 7);
    return [...new Set([today, N.addDays(today, 1), ...[0, 1, 7, 8].map((n) => N.addDays(sat, n))])].sort().filter((d) => startsLeft(d, from).length).slice(0, DAYS_SHOWN);
  }
  const inSeason = (date) => date >= F.bus.from && date <= F.bus.to;
  function whyOf(date, park) {
    if (quiet(date)) return F.why.quiet;
    if (park < HARD_FROM) return F.why.early;
    if (park > HARD_TILL) return F.why.eases;
    return inSeason(date) ? F.why.ride : F.why.hard;
  }
  const rangesOn = (p, date) => (p.x && p.x[date]) || (p.h && p.h[dayOf(date)]);
  /** Open for the length of the stop, and still cooking for a meal. Hours we don't have count as open. */
  function openFor(p, date, t, s) {
    const open = rangesOn(p, date);
    if (open && !open.some((r) => t >= r[0] && t + (s.stay || STAY) <= r[1])) return false;
    return !s.meal || !p.k || p.k[dayOf(date)].some((r) => t >= r[0] && t < r[1]);
  }
  /** Christmas Day, when the buses, the ferry and most places stop: only hours given for that date count. */
  const isChristmas = (date) => date.endsWith('-12-25');
  const goesAhead = (p, date) => !isChristmas(date) || !!p.o || !!(p.x && p.x[date]);
  /** Whether the free bus is on that day, where from, or what to do instead. Never a date we haven't seen. */
  function busOn(date) {
    if (inSeason(date)) {
      const m = F.places[MARKET];
      const market = dayOf(date) === 0 && m && (rangesOn(m, date) || []).some((r) => r[0] <= 480 && r[1] >= 660);
      return { on: true, title: F.bus.on, text: F.ride.on, market: market ? F.bus.market : '' };
    }
    const maybe = F.bus.maybe.find((m) => m.from <= date && date <= m.to);
    if (maybe) return { on: false, title: maybe.title, text: isChristmas(date) ? maybe.text : `${maybe.text} ${F.bus.instead}`, url: F.bus.source };
    const ends = N.now().date <= F.bus.to ? `This summer it finishes on ${N.shortDay(F.bus.to)}.` : `The last one finished on ${N.shortDay(F.bus.to)}.`;
    return { on: false, title: F.bus.off, text: `${F.bus.summer} ${ends} ${F.bus.instead}` };
  }
  function notesOn(date, surfUp) {
    const hol = F.holidays[date];
    return [
      ...F.festivals.filter((f) => f.from <= date && f.to >= date).map((f) => ({ title: f.name, text: F.events[f.id] || f.blurb, to: `festivals/${f.id}/` })),
      ...(hol ? [{ title: 'Public holiday', text: hol.endsWith('.') ? hol : `${hol} is a public holiday, so some places shut and many add a surcharge. Check before you go.` }] : []),
      ...(surfUp ? [{ title: 'Good surf', text: F.surf, to: 'surf/' }] : []),
      // A notice's own `to` is the day it ends, not a page to open.
      ...F.notices.filter((n) => date <= n.to).map((n) => ({ title: n.title, text: n.text })),
    ];
  }
  /** Half a day, stop by stop, from when they've parked. A stop that's shut or has gone by is left out. */
  function shapeOn(shape, date, park) {
    const stops = [];
    [...shape.stops].reverse().forEach((s) => {
      const soonest = park + (s.after === undefined ? QUARTER : s.after);
      const t = s.sun !== undefined ? down(N.sun(date).set - s.sun) : Math.max(s.at ? minutes(s.at) : 0, soonest);
      if (t < park || (s.till && t > minutes(s.till)) || (stops[0] && t + STOP_GAP > stops[0].t)) return;
      const id = s.places.find((x) => F.places[x] && goesAhead(F.places[x], date) && openFor(F.places[x], date, t, s));
      if (id) stops.unshift({ key: s.key, id, t, say: s.say, note: s.note });
    });
    return stops.some((s) => s.key === shape.must) ? { ...shape, stops } : undefined;
  }
  function tripOf(date, from, start) {
    const now = N.now();
    const surfUp = waves[date] >= P.busy.surfM;
    const park = start === 'now' ? up(now.mins + from.drive + F.find) : parkBy(date, start);
    const set = N.sun(date).set;
    const w = sky.get(date);
    const wet = !!w && (w.sky === 'rain' || w.sky === 'storm');
    const by = down(set - from.drive);
    return {
      date, start, park, surfUp, wet, leave: start === 'now' ? now.mins : park - F.find - from.drive, why: whyOf(date, park),
      spots: P.bestBets({ date, mins: park, surfUp }, 'day').slice(0, SPOTS),
      national: start === 'now' ? '' : quiet(date) ? F.park.nationalQuiet : F.park.nationalBusy,
      bus: busOn(date), notes: notesOn(date, surfUp),
      shapes: F.shapes.filter((s) => !!s.wet === wet).flatMap((s) => shapeOn(s, date, park) || []),
      home: { by: by >= park + HOME_ROOM ? by : undefined, set, after: up(set + from.drive) },
    };
  }

  // ---------------------------------------------------------------- what's picked

  const asked = new URLSearchParams(location.search);
  let from = F.from.find((f) => f.id === asked.get('from')) || F.from.find((f) => f.id === F.usual);
  let start = asked.get('start') === 'late' ? 'late' : 'early';
  let day = isDate(asked.get('day')) ? asked.get('day') : undefined;
  let touched = false;
  const last = () => N.addDays(N.now().date, 366);

  // ---------------------------------------------------------------- drawing it

  const link = (words, to, cls) => Object.assign(el('a', cls || '', words), { href: N.at(to) });
  const text = (words, cls) => el('p', cls || 'text', words);
  const acts = (...all) => {
    const p = el('p', 'dt-a');
    p.append(...all);
    return p;
  };
  /** A link js/trip.js turns into "Apple Maps or Google Maps". */
  function way(name, at, cls) {
    const a = Object.assign(el('a', cls, 'Directions'), { href: `https://www.google.com/maps/dir/?api=1&destination=${at.join(',')}`, rel: 'noopener' });
    a.dataset.go = name;
    a.dataset.apple = `https://maps.apple.com/?daddr=${at.join(',')}&q=${encodeURIComponent(name)}`;
    a.setAttribute('aria-label', `Directions to ${name}`);
    return a;
  }
  const row = (title, words, to) => {
    const li = el('li');
    const s = el('strong');
    s.append(to ? link(title, to) : title);
    li.append(s, el('div', '', words));
    return li;
  };
  function spotRow(n) {
    const li = el('li', 'lot-p');
    const w = el('div');
    const s = el('strong');
    s.append(link(n.spot.name, `map/?show=parking&spot=${n.spot.id}`));
    const b = el('b', '', n.level.name);
    b.style.color = P.COLOUR[n.level.id];
    w.append(s, b, ` · ${P.stayFor(n)}`, el('small', '', P.where(n.spot)));
    if (n.spot.note && n.spot.area !== 'ride') w.append(el('small', '', n.spot.note));
    li.append(w, way(n.spot.name, n.spot.at, 'dir'));
    return li;
  }
  function half(shape) {
    const c = el('div', 'dt-c dt-s');
    const ol = el('ol');
    shape.stops.forEach((s) => {
      const p = F.places[s.id];
      const li = el('li', p.i ? '' : 'nopic');
      if (p.i) {
        const i = Object.assign(el('img'), { src: p.i, alt: p.a || '', width: 76, height: 76, loading: 'lazy', decoding: 'async' });
        if (p.at) i.style.objectPosition = p.at;
        li.append(i);
      }
      const w = el('div');
      const n = el('p', 'n');
      n.append(p.u ? link(p.n, p.u) : p.n);
      w.append(text(`${N.time(s.t)} · ${s.say}`, 'k'), n, text(s.note, 'i'));
      if (p.c) w.append(text(p.c, 'credit'));
      li.append(w);
      ol.append(li);
    });
    c.append(el('h3', '', shape.title), text(shape.line, 'k'), ol);
    if (F.guides[shape.guide]) {
      const m = el('p', 'more');
      m.append(link(`See the whole day: ${F.guides[shape.guide]}`, `ideas/${shape.guide}/`));
      c.append(m);
    }
    return c;
  }

  /** The days to offer, the one showing, and the ways it can still be done. */
  function picks() {
    const list = days(from);
    const date = day && day <= last() && startsLeft(day, from).length ? day : list[0];
    const starts = startsLeft(date, from);
    return { list, date, starts, key: [N.now().date, ...list, date, ...starts, starts[0] === 'now' ? N.now().mins : ''].join() };
  }
  let shown = '';
  /** As the clock goes by: drawn again only when something on the page has changed. */
  const tick = () => picks().key !== shown && draw();

  function draw() {
    const today = N.now().date;
    const { list, date, starts, key } = picks();
    shown = key;
    const way1 = starts.includes(start) ? start : starts[0];
    const t = tripOf(date, from, way1);

    // The picks.
    const chips = $('[data-days]', ask);
    const at = $$('button', chips).indexOf(document.activeElement);
    chips.replaceChildren(
      ...[...new Set([...list, date])].sort().map((d) => {
        const b = el('button', 'f', d === today ? 'Today' : d === N.addDays(today, 1) ? 'Tomorrow' : N.shortDay(d));
        b.type = 'button';
        b.setAttribute('aria-pressed', String(d === date));
        b.addEventListener('click', () => { day = d; touched = true; draw(); });
        return b;
      }),
    );
    if (at >= 0 && $$('button', chips)[at]) $$('button', chips)[at].focus({ preventScroll: true });
    const other = $('[data-day]', ask);
    other.min = list[0];
    other.max = last();
    if (document.activeElement !== other) other.value = date;
    $$('[data-from]', ask).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.from === from.id)));
    $('[data-starts]', ask).hidden = starts.length < 2;
    $$('[data-start]', ask).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.start === way1)));
    ask.hidden = false;

    // When to leave.
    const the = from.id === 'brisbane' ? from.name : `the ${from.name}`;
    const c = el('div', 'dt-c');
    c.append(
      text(longDay(date), 'd'),
      text(way1 === 'now' ? 'Leave now' : `Leave ${the} by ${clock(t.leave)}`, 'big'),
      text(way1 === 'now' ? `You’d be parked about ${clock(t.park)}` : `Be parked by ${clock(t.park)}`, 'big'),
      text(`${P.dayWords(date, t.surfUp)}. ${t.why}`),
      text(`${from.allow} ${F.check}`, 's'),
    );
    const w = sky.get(date);
    if (w) c.append(text(`${w.hi}°, ${w.words[0].toLowerCase()}${w.words.slice(1)}.`, 'sky'));
    $('[data-leave]', box).replaceChildren(c);
    if (touched) N.say($$('.big', c).map((p) => p.textContent).join('. '));

    const notes = $('[data-notes]', box);
    notes.hidden = !t.notes.length;
    $('ul', notes).replaceChildren(...t.notes.map((n) => row(n.title, n.text, n.to)));

    // Where to park.
    const ul = el('ul', 'dt-l');
    ul.append(...t.spots.map(spotRow));
    $('[data-spots]', box).replaceChildren(text(t.spots.length ? F.park.line : F.park.none), ...(t.spots.length ? [ul] : []), text(`${P.estimate.short}.`, 's dt-e'));
    const nat = $('[data-national]', box);
    nat.textContent = t.national;
    nat.hidden = !t.national;

    // The free bus.
    const bus = $('[data-bus]', box);
    const b = el('div', 'dt-c');
    b.append(text(t.bus.text));
    if (t.bus.on) {
      const dl = el('dl', 'dt-h');
      F.ride.times.filter((x) => !x.to || date === x.to).forEach((x) => {
        const d = el('div');
        d.append(el('dt', '', x.when), el('dd', '', x.often));
        dl.append(d);
      });
      b.append(dl);
      if (t.bus.market) b.append(text(t.bus.market));
      b.append(acts(way(F.ride.name, F.ride.at, 'btn'), link('About the free bus', 'free-holiday-bus/', 'btn-line')));
    } else {
      b.append(acts(...(t.bus.url ? [link('Council’s page', t.bus.url, 'btn-line')] : []), link('Local buses', 'bus-times/', 'btn-line'), link('Ferry times', 'ferry-times/', 'btn-line')));
    }
    bus.replaceChildren(Object.assign(el('h2', '', t.bus.title), { id: 'dt-bus' }), b);

    // Half a day or two.
    const halves = $('[data-halves]', box);
    halves.hidden = !t.shapes.length;
    halves.replaceChildren(
      Object.assign(el('h2', '', t.shapes.length > 1 ? 'Do half, or the lot' : 'What to do with it'), { id: 'dt-do' }),
      ...(t.wet ? [text(F.wet)] : []),
      ...t.shapes.map(half),
    );

    // And home.
    const go = el('ul', 'dt-l');
    const { by, set, after } = t.home;
    if (by !== undefined) go.append(row(F.home.before, `Leave Noosa by ${clock(by)}.`));
    go.append(row(by === undefined ? 'Stay for the sunset' : F.home.stay, `It’s at ${clock(set)}. Leave straight after and you’re home about ${clock(after)}.`, 'sunset/'));
    $('[data-home]', box).replaceChildren(go);
    $('[data-break]', box).hidden = from.drive <= 120;
    $('[data-plan]', box).href = N.at(`plan/?day=${date}`);
    if (w) {
      const om = Object.assign(el('a', '', 'Open-Meteo.com'), { href: 'https://open-meteo.com/', rel: 'noopener' });
      $('.by', box).replaceChildren(' Weather by ', om, '.');
    }
    try {
      // Only once they've changed something, so the plain address stays plain.
      if (touched) history.replaceState(null, '', `${location.pathname}?day=${date}&from=${from.id}${way1 === 'late' ? '&start=late' : ''}`);
    } catch { /* a page shown inside another can't change its address */ }
  }

  $$('[data-from]', ask).forEach((b) => b.addEventListener('click', () => { from = F.from.find((f) => f.id === b.dataset.from); touched = true; draw(); }));
  $$('[data-start]', ask).forEach((b) => b.addEventListener('click', () => { start = b.dataset.start; touched = true; draw(); }));
  $('[data-day]', ask).addEventListener('change', (e) => {
    if (!isDate(e.target.value)) return;
    day = e.target.value;
    touched = true;
    draw();
  });

  // Without the car parks' numbers the page stays as it was written.
  if (!N.parking) return;
  N.parking.load().then((p) => {
    P = p;
    draw();
    if (N.everyMinute) N.everyMinute(tick);
    if (N.forecast) N.forecast().then((all) => { sky = new Map(all.map((d) => [d.date, d])); draw(); }).catch(() => {});
    if (N.waves) N.waves().then((w) => { waves = w; draw(); }).catch(() => {});
  }).catch(() => {});
})();
