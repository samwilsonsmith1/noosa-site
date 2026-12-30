// The perfect long weekend (/long-weekend/): works the page out for the weekend picked, in the
// visitor's browser. The page has every stop and everywhere each can be (scripts/weekend-page.mjs);
// this fills in the dates, that day's sunset and weather, public holidays, and moves on from anywhere
// shut that day. The season, a festival, how busy it is and what's on change the plan too. The rules are
// the app's as well, in its src/lib/longWeekend.ts: change them together.
// The address keeps the weekend and any swaps, and the app reads the same one (?from=…&with=…).
(() => {
  const N = window.Noosa;
  const box = document.getElementById('weekend');
  if (!N || !box) return;
  const { $, $$, el } = N;
  const F = JSON.parse(document.getElementById('weekend-dates').textContent);
  const { named, holidays, stops: STOPS, changes: CHANGES, festivals } = F;
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const dayOf = (date) => new Date(`${date}T00:00:00Z`).getUTCDay();
  const ask = $('.pd-ask', box);
  const acts = $('.pd-do', box);
  const ways = $$('[data-w]', ask).map((b) => b.dataset.w);
  const read = (e, name) => (e.dataset[name] ? JSON.parse(e.dataset[name]) : undefined);

  // ---------------------------------------------------------------- which weekends

  const GONE_FROM = 840; // from 2pm the first day's too far gone to start on
  const startOf = (sat, way) => (way === 'fri' ? N.addDays(sat, -1) : sat);
  const left = (sat) => {
    const now = N.now();
    return ways.filter((w) => startOf(sat, w) > now.date || (startOf(sat, w) === now.date && now.mins < GONE_FROM));
  };
  const on = (f, a, b) => !!f.from && f.from <= b && f.to >= a;
  /** Whether a festival has its next dates out. */
  const dated = (c, sat) => festivals.some((f) => f.id === c.event && f.from && f.from >= N.addDays(sat, -180));
  const usual = (sat) => CHANGES.find((c) => (c.usually || []).includes(sat) && !dated(c, sat));
  /** The festival a Saturday is known for: one that's on then or on the Sunday, else one that usually is. */
  function festivalOn(sat) {
    const f = festivals.find((x) => on(x, sat, N.addDays(sat, 1)));
    return f ? (CHANGES.find((c) => c.event === f.id) || {}).short || f.name : (usual(sat) || {}).short;
  }
  const holidayOn = (sat) => named.find((n) => n.saturday === sat);
  const nameOf = (sat) => (holidayOn(sat) || {}).name || festivalOn(sat);
  const firstSat = (date) => N.addDays(date, (6 - dayOf(date) + 7) % 7);
  /** The next three weekends, the next festival's and the next two with a public holiday. */
  function weekends() {
    const first = firstSat(N.now().date);
    const all = Array.from({ length: 53 }, (_, i) => N.addDays(first, i * 7)).filter((s) => left(s).length);
    const festival = all.find(festivalOn);
    return [...new Set([...all.slice(0, 3), ...(festival ? [festival] : []), ...named.map((n) => n.saturday).filter((s) => all.includes(s)).slice(0, 2)])].sort();
  }
  const weekendsIn = (month) => {
    const first = firstSat(`${month}-01`);
    return Array.from({ length: 5 }, (_, i) => N.addDays(first, i * 7)).filter((s) => s.startsWith(month) && left(s).length);
  };
  /** The next twelve months that still have a weekend to come. */
  function months() {
    const first = firstSat(N.now().date);
    const [y, m] = first.split('-').map(Number);
    return Array.from({ length: 13 }, (_, i) => new Date(Date.UTC(y, m - 1 + i, 1)).toISOString().slice(0, 7)).filter((x) => weekendsIn(x).length).slice(0, 12);
  }
  function dates(sat, way) {
    const from = startOf(sat, way);
    const to = N.addDays(from, 2);
    const day = (d) => Number(d.slice(8));
    const month = (d) => MONTHS[Number(d.slice(5, 7)) - 1].slice(0, 3);
    return from.slice(0, 7) === to.slice(0, 7) ? `${day(from)} to ${day(to)} ${month(to)}` : `${day(from)} ${month(from)} to ${day(to)} ${month(to)}`;
  }

  // ---------------------------------------------------------------- what's picked

  const asked = new URLSearchParams(location.search);
  const swaps = {};
  (asked.get('with') || '').split(',').forEach((id) => {
    if (/^[a-z0-9-]{2,60}$/.test(id)) $$(`[data-p="${id}"]`, box).forEach((o) => (swaps[o.closest('[data-key]').dataset.key] = id));
  });
  let sat;
  let way = 'fri';
  let month = ''; // the one they're looking through, once "More dates" is open
  const from = asked.get('from') || '';
  if (/^\d{4}-\d\d-\d\d$/.test(from) && !Number.isNaN(Date.parse(from)) && [5, 6].includes(dayOf(from))) {
    way = dayOf(from) === 5 ? 'fri' : 'sat';
    const s = way === 'fri' ? N.addDays(from, 1) : from;
    // One that's been and gone still opens, on the next weekend.
    if (left(s).includes(way)) sat = s;
  }

  // ---------------------------------------------------------------- the three days

  let sky = new Map(); // date -> its forecast (js/weather.js)
  const LOOKS = { sun: 'sunny', part: 'mostly sunny', cloud: 'dry but cloudy' };
  const rangesOn = (h, x, date) => (x && x[date]) || (h && h[dayOf(date)]);
  /** Open for the length of the stop, and still cooking for a meal. Hours we don't have count as open. */
  function openFor(o, date, t, stay) {
    const open = rangesOn(o.h, o.x, date);
    if (open && !open.some((r) => t >= r[0] && t + stay <= r[1])) return false;
    return !o.k || o.k[dayOf(date)].some((r) => t >= r[0] && t < r[1]);
  }
  function hoursOf(o, date, t) {
    const r = (rangesOn(o.h, o.x, date) || []).find((x) => t >= x[0] && t < x[1]);
    return !r || (r[0] === 0 && r[1] >= 1440) ? '' : ` · Open ${N.clock(r[0])} to ${r[2] ? 'late' : N.clock(r[1])}`;
  }
  function rainWords(o, date, t) {
    const w = sky.get(date);
    if (!('out' in o.e.dataset) || !w || !w.wetAt(t)) return '';
    const when = `${w.light ? 'Light showers' : 'Showers'} likely around ${N.clock(Math.floor(t / 60) * 60)}.`;
    const today = N.now().date;
    const gap = (d) => Math.abs(Date.parse(d.date) - Date.parse(date));
    const dry = [...sky.values()].filter((d) => d.date > today && d.date !== date && d.outdoor).sort((a, b) => gap(a) - gap(b) || a.date.localeCompare(b.date))[0];
    return dry ? `${when} ${dry.date === N.addDays(today, 1) ? 'Tomorrow' : dry.name} looks ${LOOKS[dry.sky] || 'dry'} and ${dry.hi}°.` : when;
  }

  // ---------------------------------------------------------------- what the weekend changes

  /** What changes a stop that day: the month's, then any festival on that very day. */
  const changesOn = (date) => {
    const m = Number(sat.slice(5, 7));
    return CHANGES.filter((c) => (c.event ? festivals.some((f) => f.id === c.event && on(f, date, date)) : (c.months || []).includes(m)));
  };
  const stopOn = (key, changes) =>
    changes.reduce((s, c) => {
      const x = (c.stops || {})[key];
      return x ? { ...s, ...x, notes: { ...s.notes, ...x.notes } } : s;
    }, STOPS[key]);
  const within = (date, ranges) => ranges.some(([a, b]) => date >= a && date <= b);
  function notes() {
    const from = startOf(sat, way);
    const to = N.addDays(from, 2);
    const list = [];
    const short = (d, m) => `${Number(d.slice(8))}${m ? ` ${MONTHS[Number(d.slice(5, 7)) - 1].slice(0, 3)}` : ''}`;
    festivals.filter((f) => on(f, from, to)).sort((a, b) => a.from.localeCompare(b.from)).forEach((f) => {
      const when = f.from === f.to ? `${DAYS[dayOf(f.from)].slice(0, 3)} ${short(f.from, 1)}` : `${short(f.from, f.from.slice(0, 7) !== f.to.slice(0, 7))} to ${short(f.to, 1)}`;
      list.push(['calendar', f.name, `${when}. ${(CHANGES.find((c) => c.event === f.id) || {}).line || f.blurb}`, `festivals/${f.id}/`]);
    });
    const u = usual(sat);
    const f = u && festivals.find((x) => x.id === u.event);
    if (f) list.push(['calendar', f.name, `Usually around now, dates to come. ${u.line}`, `festivals/${f.id}/`]);
    const festival = list.length > 0;
    CHANGES.filter((c) => c.title && c.line && (c.months || []).includes(Number(sat.slice(5, 7)))).forEach((c) => list.push([c.icon || 'sun', c.title, c.line]));
    const peak = [from, N.addDays(from, 1), to].some((d) => within(d, F.days.peak));
    const busy = F.busy[peak ? 'peak' : within(sat, F.days.busy) ? 'holidays' : festival ? 'festival' : 'usual'];
    list.push(['people', busy.title, busy.line, 'parking/']);
    if (from <= F.bus.to && to >= F.bus.from) list.push(['bus', F.bus.title, F.bus.line, 'free-holiday-bus/']);
    return { list, tip: busy.tip || F.tip };
  }
  function drawNotes() {
    const { list, tip } = notes();
    const top = $('.lw-n', box);
    const ul = $('ul', top);
    ul.replaceChildren(
      ...list.map(([icon, title, line, to]) => {
        const li = el('li');
        li.innerHTML = F.icons[icon] || F.icons.calendar;
        const words = el('div');
        const name = el('strong');
        name.append(to ? Object.assign(el('a', '', title), { href: N.at(to) }) : title);
        words.append(name, el('span', '', line));
        li.append(words);
        return li;
      }),
    );
    $('h2', top).hidden = ul.hidden = false;
    $('.lw-tip', top).textContent = tip;
  }
  let P; // how full the car parks get (js/parking.js)
  /** A line when the car parks by a stop are hard going at that time, with somewhere better for Main Beach. */
  function parkWords(id, date, t, told) {
    const spot = Object.keys(F.parking.spots).find((x) => F.parking.spots[x].includes(id));
    if (!P || !spot || told.has(spot)) return '';
    const level = P.levelOf(P.fullAt(spot, date, t)).id;
    if (level !== 'hard' && level !== 'full') return '';
    told.add(spot);
    const better = spot === 'lions' ? P.bestBets({ date, mins: t, surfUp: false }, 'any')[0] : undefined;
    return `${F.parking[level]}${better ? ` Try ${better.spot.name}, ${P.where(better.spot).replace(/^Free/, 'free')}.` : ''}`;
  }
  /** "On then: Live music, 5:30pm to 8pm": a gig at a stop while they're there. A market is why they came. */
  function gigWords(o, date, t) {
    const g = (F.gigs[date] || []).find((x) => x.p === o.id && !x.m && x.t !== o.name && x.r.some(([s, e]) => s <= t + 90 && e > t + 15));
    return g ? `On then: ${g.t}, ${g.w}` : '';
  }
  /** What else is on that day: what has a date first, then music, one a venue, in the order they start. */
  function alsoOn(day, date, there) {
    const seen = new Set();
    const rows = (F.gigs[date] || [])
      .filter((g) => !there.has(g.p) && !seen.has(g.v) && seen.add(g.v))
      .sort((a, b) => a.o - b.o || a.r[0][0] - b.r[0][0])
      .slice(0, 3)
      .sort((a, b) => a.r[0][0] - b.r[0][0]);
    const w = $('.pd-on', day.e);
    w.hidden = !rows.length;
    const ul = el('ul');
    rows.forEach((g) => {
      const li = el('li');
      li.append(g.u ? Object.assign(el('a', '', g.t), { href: N.at(g.u) }) : g.t, `${g.t === g.v ? '' : ` at ${g.v}`}, ${g.w}`);
      ul.append(li);
    });
    w.replaceChildren(el('h3', '', 'Also on that day'), ul);
  }

  const plans = Object.fromEntries(
    $$('.lw-w', box).map((e) => [
      e.dataset.way,
      {
        e,
        days: $$('.lw-d', e).map((day) => ({
          e: day,
          stops: $$('.pd-s', day).map((s) => ({
            e: s, key: s.dataset.key, stay: Number(s.dataset.stay), at: Number(s.dataset.at), sun: s.dataset.sun === undefined ? undefined : Number(s.dataset.sun),
            all: $$('.pd-b', s).map((o) => ({ e: o, id: o.dataset.p, name: o.dataset.n, h: read(o, 'h'), x: read(o, 'x'), k: read(o, 'k') })),
          })),
        })),
      },
    ]),
  );
  let shown = []; // [{ id, d, t, name }] for the plan and the link

  function draw() {
    const now = N.now();
    const list = weekends();
    if (!sat || !left(sat).length) sat = list[0];
    if (!list.includes(sat) && !(month && sat.startsWith(month))) list.push(sat); // unless its month is open below
    list.sort();
    if (!left(sat).includes(way)) way = left(sat)[0];
    const chip = (words, on, act) => {
      const b = el('button', 'f', words);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(on));
      b.addEventListener('click', act);
      return b;
    };
    const row = $('[data-dates]', ask);
    const buttons = () => $$('button', row.parentElement);
    const at = buttons().indexOf(document.activeElement);
    const pick = (s) => {
      const n = nameOf(s);
      const h = holidayOn(s);
      const its = s === sat ? way : h && left(s).includes(h.plan) ? h.plan : left(s).includes(way) ? way : left(s)[0];
      return chip(`${n ? `${n}, ` : ''}${dates(s, its)}`, s === sat, () => {
        if (s === sat) return;
        sat = s;
        if (h) way = h.plan;
        draw();
      });
    };
    row.replaceChildren(...list.map(pick), ...(month ? [] : [chip('More dates', false, () => { month = sat.slice(0, 7); draw(); })]));
    $$('.lw-any, .lw-any ~ .pd-c', row.parentElement).forEach((e) => e.remove());
    if (month) {
      const them = el('div', 'pd-c');
      them.append(...months().map((m) => {
        const words = MONTHS[Number(m.slice(5)) - 1];
        const b = chip(words.slice(0, 3), m === month, () => { month = m; draw(); });
        b.setAttribute('aria-label', `${words} ${m.slice(0, 4)}`);
        return b;
      }));
      const its = el('div', 'pd-c');
      its.append(...weekendsIn(month).map(pick));
      row.after(el('p', 'lw-any', 'Any other weekend'), them, its);
    }
    if (at >= 0 && buttons()[at]) buttons()[at].focus({ preventScroll: true });
    drawNotes();
    $$('[data-w]', ask).forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.w === way));
      b.disabled = !left(sat).includes(b.dataset.w);
      b.style.opacity = b.disabled ? 0.45 : '';
    });

    shown = [];
    const swapped = [];
    Object.entries(plans).forEach(([id, p]) => p.e.classList.toggle('on', id === way));
    plans[way].days.forEach((day, i) => {
      const date = N.addDays(startOf(sat, way), i);
      const w = sky.get(date);
      $('.d', day.e).textContent = `${DAYS[dayOf(date)]} ${Number(date.slice(8))} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;
      $('.sky', day.e).textContent = w ? ` ${w.hi}°, ${w.words[0].toLowerCase()}${w.words.slice(1)}.` : '';
      const hol = holidays[date];
      const line = $('.hol', day.e);
      line.hidden = !hol;
      line.textContent = !hol ? '' : hol.endsWith('.') ? hol : `${hol} is a public holiday, so some places shut and many add a surcharge. Check before you go.`;
      const changes = changesOn(date);
      const told = new Set();
      const there = new Set();
      day.stops.forEach((s) => {
        const set = N.sun(date).set;
        const is = stopOn(s.key, changes);
        const t = s.sun !== undefined ? Math.floor((set - s.sun) / 15) * 15 : is.time ? Number(is.time.split(':')[0]) * 60 + Number(is.time.split(':')[1]) : s.at;
        const open = is.places.flatMap((id) => s.all.find((o) => o.id === id) || []).filter((o) => openFor(o, date, t, s.stay));
        const o = open.find((x) => x.id === swaps[s.key]) || open[0];
        s.e.hidden = !o;
        if (!o) return;
        there.add(o.id);
        $('.t', s.e).textContent = N.time(t);
        $('small', s.e).textContent = s.sun !== undefined ? `Sunset ${N.time(set)}` : is.say;
        $('.pd-i', o.e).textContent = (is.notes || {})[o.id] || is.note;
        s.all.forEach((x) => x.e.classList.toggle('on', x === o));
        const past = date === now.date && t < now.mins;
        s.e.style.opacity = past ? 0.55 : '';
        $('.lw-o', o.e).textContent = hoursOf(o, date, t);
        [['.gig', gigWords(o, date, t)], ['.park', past ? '' : parkWords(o.id, date, t, told)], ['.wet', rainWords(o, date, t)]].forEach(([name, words]) => {
          const line = $(name, o.e);
          line.textContent = words;
          line.hidden = !words;
        });
        const book = $('[data-book]', o.e);
        if (book) {
          book.dataset.day = date;
          book.hidden = past;
        }
        const swap = $('[data-swap]', o.e);
        if (swap) {
          swap.hidden = open.length < 2;
          swap.onclick = () => {
            const next = open[(open.indexOf(o) + 1) % open.length];
            swaps[s.key] = next.id;
            draw();
            const b = $('[data-swap]', next.e);
            if (b) b.focus({ preventScroll: true });
            N.say(`${next.name} instead of ${o.name}`);
          };
        }
        if (o.id !== is.places[0]) swapped.push(o.id);
        if (!past) shown.push({ id: o.id, d: date, t, name: o.name });
      });
      alsoOn(day, date, there);
    });
    const q = `?from=${startOf(sat, way)}${swapped.length ? `&with=${swapped.join(',')}` : ''}`;
    try {
      // Only once they've changed something, so the plain address stays plain.
      if (touched) history.replaceState(null, '', location.pathname + q);
    } catch { /* a page shown inside another can't change its address */ }
    foot(q);
  }

  // ---------------------------------------------------------------- into the plan, or off to a friend

  function foot(q) {
    const button = (words, cls, act) => {
      const b = el('button', cls, words);
      b.type = 'button';
      b.addEventListener('click', act);
      return b;
    };
    const missing = shown.filter((s) => (N.days.get(s.id) || {}).d === undefined);
    const url = `https://noosaapp.com.au${location.pathname}${q}`;
    const title = `The perfect long weekend in Noosa, ${dates(sat, way)}`;
    const add = missing.length
      ? button(missing.length < shown.length ? `Add the other ${missing.length} to my plan` : 'Add the weekend to my plan', 'btn', () => {
          N.days.put(missing.map((s) => ({ i: s.id, d: s.d, t: s.t })));
          N.toast(`Added ${missing.length} ${missing.length === 1 ? 'stop' : 'stops'}`, ['See plan', N.at(`plan/?day=${missing[0].d}`)]);
        })
      : Object.assign(el('a', 'btn', 'All in your plan, see it'), { href: N.at(`plan/?day=${(shown[0] || {}).d || N.now().date}`) });
    const share = button(navigator.share ? 'Send it to someone' : 'Copy the link', 'btn line', async () => {
      try {
        if (navigator.share) await navigator.share({ title, url });
        else {
          await navigator.clipboard.writeText(url);
          share.textContent = 'Link copied';
          setTimeout(() => (share.textContent = 'Copy the link'), 2500);
        }
      } catch (err) {
        if ((err && err.name === 'AbortError') || $('.pd-link', acts)) return;
        const w = el('label', 'pd-link');
        const i = el('input');
        i.readOnly = true;
        i.value = url;
        i.setAttribute('aria-label', 'The link to this weekend');
        w.append(i);
        acts.append(w);
        i.select();
      }
    });
    const map = Object.assign(el('a', 'btn line', 'See it on the map'), { href: N.at(`map/?ids=${shown.map((s) => s.id).join(',')}`) });
    acts.replaceChildren(add, share, map);
    acts.hidden = false;
  }

  let touched = false;
  // Listened for on the way down, so it's noted before the button does its work.
  box.addEventListener('click', (e) => e.target.closest('.pd-ask button, [data-swap]') && (touched = true), true);
  $$('[data-w]', ask).forEach((b) => b.addEventListener('click', () => { way = b.dataset.w; draw(); }));
  $$('.pd-q', ask).forEach((f) => (f.hidden = false));
  draw();
  N.days.onChange(draw);
  if (N.parking) N.parking.load().then((p) => { P = p; draw(); }).catch(() => {});
  if (N.forecast) {
    N.forecast().then((days) => {
      sky = new Map(days.map((d) => [d.date, d]));
      const by = Object.assign(el('a', '', 'Open-Meteo.com'), { href: 'https://open-meteo.com/', rel: 'noopener' });
      if (shown.some((s) => sky.has(s.d))) $('.by', box).replaceChildren(' Weather by ', by, '.');
      draw();
    }).catch(() => {});
  }
})();
