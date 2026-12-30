// The perfect long weekend (/long-weekend/): works the page out for the weekend picked, in the
// visitor's browser. The page has every stop and everywhere each can be (scripts/weekend-page.mjs);
// this fills in the dates, that day's sunset and weather, public holidays, and moves on from anywhere
// shut that day. The rules are the app's too, in its src/lib/longWeekend.ts: change them together.
// The address keeps the weekend and any swaps, and the app reads the same one (?from=…&with=…).
(() => {
  const N = window.Noosa;
  const box = document.getElementById('weekend');
  if (!N || !box) return;
  const { $, $$, el } = N;
  const { named, holidays } = JSON.parse(document.getElementById('weekend-dates').textContent);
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
  const nameOf = (sat) => named.find((n) => n.saturday === sat);
  /** The next three weekends and the next two with a public holiday; `more` is three months, and a year of holidays. */
  function weekends(more) {
    const today = N.now().date;
    const first = N.addDays(today, (6 - dayOf(today) + 7) % 7);
    const next = Array.from({ length: 13 }, (_, i) => N.addDays(first, i * 7)).filter((s) => left(s).length);
    const big = named.map((n) => n.saturday).filter((s) => left(s).length && s <= N.addDays(today, 365));
    return [...new Set([...next.slice(0, more ? 12 : 3), ...big.slice(0, more ? undefined : 2)])].sort();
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
  let more = false;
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
    const list = weekends(more);
    if (!sat || !left(sat).length) sat = list[0];
    if (!list.includes(sat)) list.push(sat);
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
    const at = [...row.children].indexOf(document.activeElement);
    row.replaceChildren(
      ...list.map((s) => {
        const n = nameOf(s);
        const its = s === sat ? way : n && left(s).includes(n.plan) ? n.plan : left(s).includes(way) ? way : left(s)[0];
        return chip(`${n ? `${n.name}, ` : ''}${dates(s, its)}`, s === sat, () => {
          if (s === sat) return;
          sat = s;
          if (n) way = n.plan;
          draw();
        });
      }),
      ...(more ? [] : [chip('More dates', false, () => { more = true; draw(); })]),
    );
    if (at >= 0 && row.children[at]) row.children[at].focus({ preventScroll: true });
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
      day.stops.forEach((s) => {
        const set = N.sun(date).set;
        const t = s.sun === undefined ? s.at : Math.floor((set - s.sun) / 15) * 15;
        const open = s.all.filter((o) => openFor(o, date, t, s.stay));
        const o = open.find((x) => x.id === swaps[s.key]) || open[0];
        s.e.hidden = !o;
        if (!o) return;
        $('.t', s.e).textContent = N.time(t);
        if (s.sun !== undefined) $('small', s.e).textContent = `Sunset ${N.time(set)}`;
        s.all.forEach((x) => x.e.classList.toggle('on', x === o));
        const past = date === now.date && t < now.mins;
        s.e.style.opacity = past ? 0.55 : '';
        $('.lw-o', o.e).textContent = hoursOf(o, date, t);
        const wet = $('.wet', o.e);
        wet.textContent = rainWords(o, date, t);
        wet.hidden = !wet.textContent;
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
        if (o !== s.all[0]) swapped.push(o.id);
        if (!past) shown.push({ id: o.id, d: date, t, name: o.name });
      });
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
  if (N.forecast) {
    N.forecast().then((days) => {
      sky = new Map(days.map((d) => [d.date, d]));
      const by = Object.assign(el('a', '', 'Open-Meteo.com'), { href: 'https://open-meteo.com/', rel: 'noopener' });
      if (shown.some((s) => sky.has(s.d))) $('.by', box).replaceChildren(' Weather by ', by, '.');
      draw();
    }).catch(() => {});
  }
})();
