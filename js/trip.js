// The sheets behind the buttons: Apple Maps or Google Maps, booking a table, adding a place to a day,
// borrowing one of our days, and ordering ahead. js/noosa.js asks for this file the first time one's
// wanted. The rules are the app's own (src/lib/bookings.ts, src/lib/shop.ts): we never fill in a
// venue's form or show free times of our own, and what's booked is only what the visitor tells us.
// The plan stays on the visitor's own device (N.days).
(() => {
  const N = window.Noosa;
  if (!N || N.trip) return;
  const { el, $ } = N;
  const d = document;

  const CSS = `
  .tr { box-sizing: border-box; width: min(460px, calc(100vw - 32px)); max-width: none; max-height: min(760px, calc(100dvh - 48px)); margin: auto; padding: 0; border: 0; border-radius: 28px; background: var(--bg, #F3F5F5); color: var(--ink, #1F2D35); font: 400 16px/1.5 Manrope, system-ui, sans-serif; overflow: hidden; }
  .tr[open] { display: flex; flex-direction: column; }
  .tr::backdrop { background: rgba(23,34,41,0.42); }
  .tr *, .tr *::before { box-sizing: border-box; }
  .tr-t { display: flex; align-items: flex-start; gap: 12px; padding: 22px 16px 0 24px; }
  .tr-t div { flex: 1; min-width: 0; padding-top: 4px; }
  .tr h2 { margin: 0; font-size: 22px; font-weight: 500; line-height: 1.25; letter-spacing: -0.02em; outline: none; }
  .tr-t p { margin: 4px 0 0; font-size: 14.5px; line-height: 1.45; color: var(--muted, #5C6E77); }
  .tr-x { flex: none; display: flex; align-items: center; justify-content: center; width: 44px; height: 44px; padding: 0; border: 0; border-radius: 44px; background: var(--surface, #fff); color: inherit; cursor: pointer; }
  .tr-b { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 18px 24px 24px; }
  .tr fieldset { margin: 0 0 18px; padding: 0; border: 0; min-width: 0; }
  .tr legend, .tr-l { display: block; margin: 0 0 8px; padding: 0; font-size: 14px; font-weight: 600; color: var(--ink-soft, #41535C); }
  .tr-c { display: flex; flex-wrap: wrap; gap: 8px; }
  .tr-c button, .tr-c input { min-height: 44px; min-width: 44px; padding: 0 15px; border: 1px solid transparent; border-radius: 44px; background: var(--surface, #fff); color: var(--ink-soft, #41535C); font: inherit; font-size: 15px; font-weight: 500; cursor: pointer; transition: background-color 0.2s ease, color 0.2s ease; }
  .tr-c button:hover { border-color: var(--knob, #A9B7BC); }
  .tr-c button[aria-pressed="true"] { background: var(--ink, #1F2D35); color: #fff; }
  .tr-c button:disabled { border-color: transparent; background: none; color: var(--muted, #5C6E77); text-decoration: line-through; opacity: 0.6; cursor: default; }
  .tr-c input { max-width: 170px; }
  .tr-g { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 0 0 18px; padding: 8px 8px 8px 20px; background: var(--surface, #fff); border-radius: 20px; }
  .tr-g > span { min-width: 0; font-size: 15px; font-weight: 600; }
  .tr-g > span small { display: block; font-size: 13px; font-weight: 400; color: var(--muted, #5C6E77); }
  .tr-n { flex: none; display: flex; align-items: center; gap: 2px; }
  .tr-n output { min-width: 78px; text-align: center; font-size: 17px; font-weight: 600; font-variant-numeric: tabular-nums; }
  .tr-n.few output { min-width: 28px; }
  .tr-n button { display: flex; align-items: center; justify-content: center; width: 44px; height: 44px; padding: 0; border: 0; border-radius: 44px; background: var(--bg, #F3F5F5); color: inherit; cursor: pointer; }
  .tr-n button:disabled { opacity: 0.35; cursor: default; }
  .tr-s { margin: 0 0 14px; font-size: 14.5px; line-height: 1.5; color: var(--ink-soft, #41535C); }
  .tr-s.box { padding: 12px 16px; border-radius: 16px; background: var(--tint, #E3EBEE); }
  .tr-s a { color: var(--laguna, #3F6E82); font-weight: 600; }
  .tr-go { display: flex; align-items: center; justify-content: center; width: 100%; min-height: 52px; margin: 0; padding: 8px 20px; border: 0; border-radius: 52px; background: var(--ink, #1F2D35); color: #fff; font: inherit; font-size: 16px; font-weight: 600; text-align: center; text-decoration: none; cursor: pointer; }
  .tr-go:hover { background: #2C3E48; color: #fff; }
  .tr-go[hidden] { display: none; }
  .tr-2 { display: flex; flex-wrap: wrap; justify-content: center; gap: 0 20px; margin-top: 8px; }
  .tr-2 button, .tr-2 a { display: inline-flex; align-items: center; min-height: 44px; padding: 0 4px; border: 0; background: none; color: var(--laguna, #3F6E82); font: inherit; font-size: 15px; font-weight: 600; text-decoration: none; cursor: pointer; }
  .tr-2 button:hover, .tr-2 a:hover { text-decoration: underline; text-underline-offset: 3px; }
  .tr-m { display: grid; gap: 8px; }
  .tr-m a { display: flex; align-items: center; gap: 14px; min-height: 64px; padding: 0 20px; border-radius: 20px; background: var(--surface, #fff); color: inherit; font-size: 17px; font-weight: 600; text-decoration: none; transition: background-color 0.2s ease; }
  .tr-m a:hover { background: var(--tint, #E3EBEE); }
  .tr-m a svg:first-child { color: var(--laguna, #3F6E82); }
  .tr-m a svg:last-child { margin-left: auto; color: var(--knob, #A9B7BC); }
  .tr-r { margin: 0 0 18px; padding: 4px 20px; list-style: none; background: var(--surface, #fff); border-radius: 20px; font-size: 15px; }
  .tr-r li { display: flex; gap: 14px; padding: 10px 0; }
  .tr-r li + li { border-top: 1px solid var(--hairline, #E8EDEF); }
  .tr-r b { flex: none; width: 74px; font-weight: 600; font-variant-numeric: tabular-nums; }
  .tr-r .no { color: var(--muted, #5C6E77); }
  .tr :focus-visible { outline: 2px solid var(--laguna, #3F6E82); outline-offset: 2px; }
  @media (max-width: 640px) {
    .tr { width: 100vw; max-height: calc(100dvh - 40px); margin: auto 0 0; border-radius: 28px 28px 0 0; }
    .tr-b { padding: 16px 20px max(22px, env(safe-area-inset-bottom)); }
    .tr-t { padding: 18px 12px 0 20px; }
  }
  @media (prefers-reduced-motion: no-preference) {
    @keyframes tr-up { from { opacity: 0; transform: translateY(26px); } }
    @keyframes tr-in { from { opacity: 0; } }
    .tr[open] { animation: tr-up 0.36s cubic-bezier(0.2, 0.8, 0.2, 1); }
    .tr[open]::backdrop { animation: tr-in 0.25s ease; }
  }`;
  const svg = (path, size = 20) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
  const button = (words, act, cls) => {
    const b = el('button', cls, words);
    b.type = 'button';
    b.addEventListener('click', act);
    return b;
  };
  const link = (words, to, cls) => {
    const a = el('a', cls, words);
    a.href = to;
    return a;
  };
  /** Someone else's page, in a tab of its own so this one is still here after. */
  const outside = (words, to, cls) => {
    const a = link(words, to, cls);
    a.target = '_blank';
    a.rel = 'noopener';
    return a;
  };
  const say = (words, cls) => el('p', `tr-s${cls ? ` ${cls}` : ''}`, words);

  // ---------------------------------------------------------------- the sheet itself

  let box;
  let opener;
  /** Fills the sheet and opens it if it's shut. */
  function sheet(title, sub, ...rows) {
    if (!box) {
      const css = el('style');
      css.textContent = CSS;
      d.head.append(css);
      box = el('dialog', 'tr');
      box.setAttribute('aria-labelledby', 'tr-h');
      box.addEventListener('click', (e) => e.target === box && box.close());
      box.addEventListener('close', () => opener && opener.isConnected && opener.focus({ preventScroll: true }));
      d.body.append(box);
    }
    const top = el('div', 'tr-t');
    const words = el('div');
    const h = el('h2', '', title);
    h.id = 'tr-h';
    h.tabIndex = -1;
    words.append(h);
    if (sub) words.append(el('p', '', sub));
    const shut = button('', () => box.close(), 'tr-x');
    shut.setAttribute('aria-label', 'Close');
    shut.innerHTML = svg('<path d="M6 6l12 12M18 6L6 18"/>');
    top.append(words, shut);
    const body = el('div', 'tr-b');
    body.append(...rows.filter(Boolean));
    box.replaceChildren(top, body);
    if (!box.open) box.showModal();
    h.focus({ preventScroll: true });
    return body;
  }
  const close = () => box && box.close();

  /** One of several, as chips: [value, words, why it can't be picked]. */
  function choice(name, list, value, act) {
    const f = el('fieldset');
    const row = el('div', 'tr-c');
    f.append(el('legend', '', name), row);
    const chips = list.map(([v, words, off]) => {
      const b = button(words, () => {
        chips.forEach((c) => c.setAttribute('aria-pressed', String(c === b)));
        act(v);
      });
      b.setAttribute('aria-pressed', String(v === value));
      if (off) {
        b.disabled = true;
        b.setAttribute('aria-label', `${words}, ${off}`);
      }
      return b;
    });
    row.append(...chips);
    return f;
  }
  /** A number up and down. `show` words it. */
  function stepper(name, label, value, { min, max, by, few, note }, show, act) {
    const row = el('div', 'tr-g');
    const words = el('span', '', label);
    if (note) words.append(el('small', '', note));
    const n = el('div', `tr-n${few ? ' few' : ''}`);
    const out = el('output');
    out.setAttribute('aria-live', 'polite');
    const down = button('', () => set(value - by));
    const up = button('', () => set(value + by));
    down.innerHTML = svg('<path d="M6 12h12"/>');
    up.innerHTML = svg('<path d="M12 6v12M6 12h12"/>');
    down.setAttribute('aria-label', `${name}: ${few ? 'one fewer' : 'earlier'}`);
    up.setAttribute('aria-label', `${name}: ${few ? 'one more' : 'later'}`);
    function set(v, quiet) {
      value = Math.max(min, Math.min(max, v));
      out.textContent = show(value);
      down.disabled = value <= min;
      up.disabled = value >= max;
      if (!quiet) act(value);
    }
    set(value, true);
    n.append(down, out, up);
    row.append(words, n);
    row.set = (v) => set(v, true);
    return row;
  }
  const time = (label, value, act) => stepper('Time', label, value, { min: 300, max: 1410, by: 15 }, N.time, act);

  // ---------------------------------------------------------------- days and hours

  const dayName = (date) => {
    const now = N.now().date;
    return date === now ? 'Today' : date === N.addDays(now, 1) ? 'Tomorrow' : N.shortDay(date);
  };
  const week = () => [0, 1, 2, 3, 4, 5, 6].map((n) => N.addDays(N.now().date, n));
  /** The next seven days. `off` says why a day can't be picked, or nothing when it can. */
  const days = (value, act, off = () => undefined, name = 'Which day') => {
    const list = week();
    if (!list.includes(value)) list.push(value);
    const f = choice(name, list.map((x) => [x, dayName(x), off(x)]), value, act);
    return f;
  };
  const rangesOn = (h, s, date) => (s && s[date]) || (h && h[new Date(`${date}T00:00:00Z`).getUTCDay()]) || undefined;
  const isXmas = (date) => date.slice(5) === '12-25';
  const quarter = (m) => Math.ceil(m / 15) * 15;
  /** What a place's own hours say about a day and a time there: { words, shut }. */
  function hoursWords(p, date, t) {
    if (!p) return {};
    if (isXmas(date) && !(p.s && p.s[date])) return p.h ? { words: 'We don’t have their hours for Christmas Day, so check with them first.' } : {};
    const r = rangesOn(p.h, p.s, date);
    if (!r) return {};
    const on = N.dayWords(date);
    if (!r.length) return { words: `Shut ${on}.`, shut: true };
    if (r[0][0] === 0 && r[0][1] >= 1440) return {};
    const open = `Open ${r.map((x) => `${N.clock(x[0])} to ${x[2] ? 'late' : N.clock(x[1])}`).join(' and ')} ${on}.`;
    const inside = r.some((x) => t >= x[0] && t < x[1]);
    return { words: inside ? open : `Shut at ${N.clock(t)}. ${open}`, late: !inside };
  }
  /** Where a stop's time starts: when people mostly go, moved to when it's open, never in the past. */
  function startAt(p, date, wanted) {
    const now = N.now();
    let t = wanted;
    if (t === undefined) {
      t = p && p.t !== undefined ? p.t : 600;
      if (t < 0) t = Math.floor((N.sun(date).set - 30) / 15) * 15;
      const r = p && rangesOn(p.h, p.s, date);
      if (r && r.length && !r.some((x) => t >= x[0] && t < x[1])) t = quarter((r.find((x) => x[0] > t) || r[0])[0]);
      if (date === now.date && t < now.mins) t = quarter(now.mins + 15);
    }
    return Math.max(300, Math.min(1410, t));
  }
  const place = (id) => N.places().then((file) => file.places.find((p) => p.i === id)).catch(() => undefined);

  /** The last word on anything that went into the plan. */
  function done(title, words) {
    const more = el('div', 'tr-2');
    more.append(button('Done', close));
    const see = link('See your plan', N.at(`plan/?day=${done.day}`), 'tr-go');
    sheet(title, words, see, more);
    N.say(`${title}. ${words || ''}`);
  }
  function put(list, title, words) {
    N.days.put(list);
    done.day = list[0].d;
    done(title, words);
  }

  // ---------------------------------------------------------------- Apple Maps or Google Maps

  function go(a) {
    const { go: name, apple, from } = a.dataset;
    const google = a.href;
    const row = (words, to) => {
      const r = outside('', to);
      r.innerHTML = `${svg('<path d="M20.500 3.500l-7 17-2.500-7.500-7.500-2.500 17-7z"/>', 22)}<span></span>${svg('<path d="M9 6l6 6-6 6"/>', 18)}`;
      r.querySelector('span').textContent = words;
      r.addEventListener('click', () => setTimeout(close, 60));
      return r;
    };
    const rows = [row('Apple Maps', apple), row('Google Maps', google)];
    // Whichever that device comes with goes first.
    if (/Android|Windows|CrOS|Linux/i.test(navigator.userAgent)) rows.reverse();
    const both = el('div', 'tr-m');
    both.append(...rows);
    sheet(`Directions to ${name}`, from ? `It starts from ${from}.` : '', both);
  }

  // ---------------------------------------------------------------- a place, on a day

  /** The day a place starts on: today, or if it's too late for it or it's shut, the next day it's open. */
  function dayFor(p) {
    const now = N.now();
    const usual = p && p.t >= 0 ? p.t : 1080;
    const outdoors = p && ['beaches', 'walks'].includes(p.c);
    const late = (date) => {
      // A walk or a beach whose time of day has gone is for tomorrow.
      if (outdoors && date === now.date && now.mins > usual + 120) return true;
      const t = startAt(p, date);
      return (date === now.date && (now.mins > 1260 || t > 1380)) || hoursWords(p, date, t).shut || hoursWords(p, date, t).late;
    };
    return week().find((x) => !late(x) && !(isXmas(x) && p && p.h && !(p.s && p.s[x]))) || N.addDays(now.date, 1);
  }

  /** The photo a button belongs to: its card's, else the page's own. */
  function photoOf(a) {
    if (a.pic) return a.pic;
    const card = a.closest('li, .ev');
    return (card && card.querySelector('img')) || $('.shots img, #top-photo img, img#top-photo') || undefined;
  }
  const inView = (e) => {
    const b = e && e.isConnected && e.getBoundingClientRect();
    return b && b.width > 8 && b.bottom > 0 && b.top < innerHeight && b.right > 0 && b.left < innerWidth ? b : undefined;
  };
  // The app's own flight (its src/components/PlanFlight.tsx): the photo lifts a little, then curves
  // down into the Plan, small. Here that's Plan in the menu, or on a phone the note at the foot.
  const FLY = { ms: 640, most: 176, start: 120, dot: 26, lift: 34, steps: 24, fade: 0.92, land: 0.9 };
  function fly(pic, before, note) {
    const plan = $('.nav-plan');
    const menu = plan && inView(plan);
    const src = pic && (pic.currentSrc || pic.src);
    if (N.still || !src || !pic.complete || !d.body.animate) return;
    const count = plan && plan.querySelector('.n');
    const now = count && count.textContent;
    const land = () => {
      if (N.party) N.party.at(to[0], to[1], { side: 110, deep: true });
      if (!count) return;
      count.textContent = N.days.all().length;
      count.style.visibility = '';
      if (menu) count.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.28)' }, { transform: 'scale(1)' }], { duration: 320, easing: 'ease-out' });
    };
    if (menu && before !== now) {
      count.textContent = before === '0' ? now : before;
      if (before === '0') count.style.visibility = 'hidden';
    }
    const b = pic.spot || inView(pic);
    // Only the middle of a big photo lifts. A card out of sight sends its photo from the middle of the screen.
    const w = b ? Math.min(b.width, FLY.most) : FLY.start;
    const h = b ? Math.min(b.height, w) : FLY.start;
    const from = b ? [b.left + b.width / 2, b.top + b.height / 2] : [innerWidth / 2, innerHeight * 0.4];
    // The note may still be on its way up, so where it will sit is worked out from its size.
    const to = menu ? [menu.left + menu.width / 2, menu.top + menu.height / 2] : [innerWidth / 2 - note.offsetWidth / 2 + 24, innerHeight - 24 - note.offsetHeight / 2];
    const x = d.createElement('img');
    x.src = src;
    x.alt = '';
    x.setAttribute('aria-hidden', 'true');
    x.style.cssText = `position:fixed;z-index:90;left:${from[0] - w / 2}px;top:${from[1] - h / 2}px;width:${w}px;height:${h}px;margin:0;border-radius:16px;object-fit:cover;object-position:${getComputedStyle(pic).objectPosition};pointer-events:none;will-change:transform,opacity`;
    const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
    const up = dy < 0; // on its way to the menu it's already rising
    const frames = Array.from({ length: FLY.steps + 1 }, (_, i) => {
      const p = i / FLY.steps;
      const swell = w < 100 ? 4 * p * (1 - p) ** 2 : 0;
      const px = dx * p;
      const py = dy * p * p - (up ? 0 : FLY.lift * 4 * p * (1 - p));
      return {
        transform: `translate(${px}px, ${py}px) scale(${1 + (FLY.dot / w - 1) * p + swell})`,
        borderRadius: `${16 + (w / 2 - 16) * p}px`,
        opacity: p < FLY.fade ? (b || p > 0.08 ? 1 : p / 0.08) : 1 - (p - FLY.fade) / (1 - FLY.fade),
      };
    });
    d.body.append(x);
    x.animate(frames, { duration: FLY.ms, easing: 'cubic-bezier(0.5, 0, 0.25, 1)', fill: 'both' }).finished.then(() => x.remove(), () => x.remove());
    setTimeout(land, FLY.ms * FLY.land);
  }
  /** Puts one place in: the sheet clears, its photo goes to the plan, and a note says when it's for. */
  function drop(stop, name, pic, more) {
    const before = String(N.days.all().length);
    const was = N.days.get(stop.i);
    close();
    N.days.put([stop]);
    const words = `${was ? 'Changed to' : 'Added for'} ${N.dayWords(stop.d).replace(/^on /, '')}, ${N.time(stop.t)}`;
    const note = N.toast(words, more || ['See plan', N.at(`plan/?day=${stop.d}`)]);
    if (!was) fly(pic, before, note);
  }
  const button$ = (id, name, pic, from) => {
    const b = el('button');
    b.dataset.add = id;
    b.dataset.name = name;
    b.pic = pic;
    b.from = from;
    return b;
  };
  /** In at its usual time with no questions, or out again: a swipe along its row. */
  async function quick(id, name, pic, from) {
    if (N.days.get(id)) {
      const had = { ...N.days.get(id) };
      N.days.remove([id]);
      N.toast(`${name} taken out`, ['Undo', () => N.days.put([had])]);
      return;
    }
    const p = await place(id);
    const day = dayFor(p);
    // A plain list shows no photo: a small one sets off from the row all the same.
    if (!inView(pic) && p && from && from.isConnected && !N.still) {
      const own = N.photo(p);
      const r = (from.closest('li') || from).getBoundingClientRect();
      if (own) {
        own.loading = 'eager';
        own.spot = { left: r.left, top: r.top + r.height / 2 - 28, width: 56, height: 56 };
        await Promise.race([own.decode().catch(() => {}), new Promise((ok) => setTimeout(ok, 350))]);
        pic = own;
      }
    }
    drop({ i: id, d: day, t: startAt(p, day) }, name, pic, ['Change', () => N.trip.open(button$(id, name, pic, from))]);
  }

  async function add(a) {
    const id = a.dataset.add;
    const p = await place(id);
    const name = (p && p.n) || a.dataset.name;
    const has = N.days.get(id);
    const given = a.dataset.day && { d: a.dataset.day, t: Number(a.dataset.t) };
    let day = given ? given.d : has ? has.d : dayFor(p);
    let t = given ? Math.max(300, Math.min(1410, given.t)) : has ? has.t : startAt(p, day);
    let own = !!(given || has); // they've picked a time
    const note = (a.dataset.note && a.dataset.note !== name ? a.dataset.note : '') || (has && has.n) || '';
    const words = say('');
    const keep = button('', () => drop({ i: id, d: day, t, n: note || undefined }, name, photoOf(a)), 'tr-go');
    const clock = time('Time', t, (v) => {
      t = v;
      own = true;
      show();
    });
    function show() {
      const is = hoursWords(p, day, t);
      words.textContent = is.words || '';
      words.hidden = !is.words;
      words.classList.toggle('box', !!(is.shut || is.late || /check with them/.test(is.words || '')));
      keep.textContent = has ? 'Save the change' : `Add for ${dayName(day) === 'Today' || dayName(day) === 'Tomorrow' ? dayName(day).toLowerCase() : dayName(day)}`;
    }
    show();
    const more = el('div', 'tr-2');
    if (has) {
      more.append(
        button('Take it out', () => {
          N.days.remove([id]);
          close();
          N.toast(`${name} taken out of your plan`);
        }),
        link('See your plan', N.at(`plan/?day=${has.d}`)),
      );
    }
    sheet(
      has ? 'In your plan' : 'Add to plan',
      note ? `${note} at ${name}` : name,
      days(day, (v) => {
        day = v;
        if (!own) clock.set((t = startAt(p, day)));
        show();
      }),
      clock,
      words,
      keep,
      has ? more : undefined,
    );
  }

  // ---------------------------------------------------------------- booking (src/lib/bookings.ts)

  const book$ = {};
  const books = () => (book$.file = book$.file || fetch(N.at('map/book.json')).then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status))))).catch((e) => {
    book$.file = undefined;
    throw e;
  });
  const SYSTEMS = [
    ['OpenTable', /opentable\./i],
    ['SevenRooms', /sevenrooms\.com/i],
    ['Toast', /tables\.toasttab\.com|toasttab\.com/i],
    ['NowBookIt', /nowbookit\.com/i],
    ['FareHarbor', /(^|[/.])fareharbor\.com\//i],
    ['Rezdy', /\.rezdy\.com(\/|$)/i],
  ];
  const systemOf = (url) => (SYSTEMS.find(([, is]) => is.test(url)) || [])[0];
  const hostOf = (url) => new URL(url).hostname.replace(/^www\./, '');
  const pad = (n) => String(n).padStart(2, '0');
  const hhmm = (t) => `${pad(Math.floor(t / 60))}:${pad(t % 60)}`;
  function bookingLink(b, id, people, date, t) {
    const to = new URL(b.u);
    const set = (name, v) => to.searchParams.set(name, v);
    const system = systemOf(b.u);
    if (system === 'OpenTable') {
      set('partysize', people);
      set('datetime', `${date}T${hhmm(t)}`);
    } else if (system === 'SevenRooms') {
      set('date', date);
      set('party_size', people);
      set('start_time', hhmm(t));
    } else if (system === 'Toast') {
      set('partySize', people);
      set('dateTime', `${date}T${hhmm(t)}:00.000+10:00`);
    } else if (system === 'NowBookIt') {
      set('date', date);
      set('covers', people);
    } else if (!system) {
      set('utm_source', 'noosaapp');
      set('utm_medium', 'referral');
      set('utm_campaign', 'booking_web');
      set('utm_content', id);
    }
    return to.href;
  }
  const MEALS = [
    ['breakfast', 'Breakfast', 360, 690, 510],
    ['lunch', 'Lunch', 660, 930, 750],
    ['dinner', 'Dinner', 960, 1320, 1110],
  ];
  const overlap = (list, spans) => list.flatMap(([a, z]) => spans.map(([c, y]) => [Math.max(a, c), Math.min(z, y)])).filter(([a, z]) => z - a >= 30);
  /**
   * The meals a venue does on a day, with a time to ask for: [{ id, name, t, late }]. On a day with
   * hours of its own (a holiday), a meal is on where it fits inside them: at that weekday's times, or
   * the times it's on through the rest of the week. `late` is when under two hours of it are left.
   */
  function mealsOn(b, date) {
    const now = N.now();
    const early = date === now.date ? now.mins + 30 : 0;
    const special = b.s && b.s[date];
    return MEALS.flatMap(([id, name, from, to, ask]) => {
      const own = b.m && b.m[id];
      // Without meal times of their own a venue is asked about lunch and dinner only.
      if (b.m ? !own : id === 'breakfast') return [];
      let spans;
      if (own) {
        spans = rangesOn(own, undefined, date) || [];
        if (special) {
          const all = own.flat();
          if (!spans.length && all.length) spans = [[Math.min(...all.map((r) => r[0])), Math.max(...all.map((r) => r[1]))]];
          spans = overlap(special, spans);
        }
      } else {
        const open = rangesOn(b.h, b.s, date);
        // No hours to go by: ask anyway, and let their page say.
        spans = open || !b.h ? overlap(open || [[from, to]], [[from, to]]) : [];
      }
      const span = spans.find(([s, e]) => e - s >= 30 && early <= e - 30);
      if (!span) return [];
      const [s, e] = span;
      return [{ id, name, t: quarter(Math.min(Math.max(ask, s, early), e - 30)), late: early > e - 90 }];
    });
  }

  async function book(a) {
    const id = a.dataset.book;
    const file = await books();
    const b = file.book[id];
    if (!b) {
      if (!a.target) location.href = a.href;
      return;
    }
    if (!b.eat) return tour(id, b);
    const system = systemOf(b.u);
    const named = system || hostOf(b.u);
    const list = week();
    // Start on the first day with a meal that isn't nearly over; a day they can't do can't be picked.
    const first = (is) => list.find((x) => !isXmas(x) && mealsOn(b, x).some(is));
    // A day further off comes from the long weekend's page.
    let day = a.dataset.day >= N.now().date && mealsOn(b, a.dataset.day).length ? a.dataset.day : first((m) => !m.late) || first(() => true) || list[0];
    const off = (x) => (mealsOn(b, x).length ? undefined : x === N.now().date ? 'nothing left to book' : 'no bookings');
    // The group sizes they take online (places.booking_min and booking_max), else 1 to 6.
    const least = b.g ? b.g[0] : 1;
    const most = (b.g && b.g[1]) || Math.max(6, least);
    const sizes = Array.from({ length: most - least + 1 }, (_, i) => least + i);
    let people = Math.max(2, least);
    let meal = a.dataset.meal;
    const wrap = el('div');
    const words = say('');
    const fits = say('', 'box');
    const cont = outside('', b.u, 'tr-go');
    cont.addEventListener('click', () => setTimeout(() => booked({ id, name: b.n, day, t: now().t, people, named, back: () => open() }), 60));
    const now = () => mealsOn(b, day).find((m) => m.id === meal) || mealsOn(b, day)[0] || { t: 1110 };
    function show() {
      const meals = mealsOn(b, day);
      if (!meals.some((m) => m.id === meal)) meal = meals.length ? (meals.find((m) => m.id === 'dinner' && meals.length > 1 && N.now().mins > 840) || meals.find((m) => !m.late) || meals[0]).id : undefined;
      const on = day === N.now().date ? 'today' : N.dayWords(day);
      wrap.replaceChildren();
      if (meals.length) wrap.append(choice('Which meal', meals.map((m) => [m.id, m.name]), meal, (v) => { meal = v; show(); }));
      const m = now();
      const plural = `${people}`;
      words.textContent = !meals.length
        ? `${b.n} isn’t open for ${b.m && b.m.breakfast ? 'a booking' : 'lunch or dinner'} ${on}. Try another day.`
        : system === 'NowBookIt' ? `NowBookIt opens on the day for ${plural}. Pick a time there.`
          : system ? `${system} shows ${b.n}’s free ${m.name.toLowerCase()} times for ${plural}, with the day already set.`
            : `Pick the same day, people and time on ${named}.`;
      const notes = [];
      if (isXmas(day) && meals.length && !(b.s && b.s[day])) notes.push('We don’t have their hours for Christmas Day, so check with them first.');
      if (system === 'NowBookIt' && meals.length > 1 && meal !== meals[0].id) notes.push(`Their page opens on ${meals[0].name}. Tap ${m.name} at the top, then pick a time.`);
      if (m.late && day === N.now().date) notes.push(`It’s late for ${m.name.toLowerCase()} today, so they may have nothing left.`);
      if (b.o) notes.push(b.o);
      fits.textContent = notes.join(' ');
      fits.hidden = !notes.length;
      cont.textContent = `Continue on ${named}`;
      cont.hidden = !meals.length;
      if (meals.length) cont.href = bookingLink(b, id, people, day, m.t);
    }
    function call() {
      const p = el('p', 'tr-s');
      const tel = b.p && link(b.p, `tel:${b.p.replace(/[^\d+]/g, '')}`);
      if (b.x && tel) p.append('Nothing free? Call ', tel, ' and ask about cancellations. ');
      p.append(`More than ${most}? `, ...(tel && !b.x ? [b.g && b.g[1] ? 'Ask them on ' : 'Call ', tel, '.'] : ['Ask them.']));
      p.style.margin = '14px 0 0';
      return p;
    }
    function open() {
      show();
      sheet(
        `Book a table`,
        b.n,
        choice('How many', sizes.map((n) => [n, String(n)]), people, (v) => { people = v; show(); }),
        days(day, (v) => { day = v; show(); }, off),
        wrap,
        words,
        fits,
        cont,
        call(),
      );
    }
    open();
  }
  /** After their page: only what they tell us goes in the plan. */
  function booked({ id, name, day, t, people, named, back }) {
    const more = el('div', 'tr-2');
    more.append(button('Not yet, go back', back), button('I didn’t book', close));
    const yes = button('', () => put([{ i: id, d: day, t, n: `Booked for ${people}` }], `Table for ${people}, ${N.dayWords(day)} at ${N.time(t)}`, `It’s in your plan. To change it, go through ${named}.`), 'tr-go');
    const show = () => (yes.textContent = `Yes, add ${N.time(t)} to my plan`);
    show();
    sheet('Did you book?', `${name}, ${N.dayWords(day)}, for ${people}. Set the time you got.`, time('Time', t, (v) => { t = v; show(); }), yes, more);
  }
  /** A tour's page has opened in a tab of its own; this one asks how it went. */
  function tour(id, b) {
    const named = systemOf(b.u) || hostOf(b.u);
    const has = N.days.get(id);
    let day = has ? has.d : N.addDays(N.now().date, 1);
    let t = has ? has.t : 540;
    let people = 2;
    const yes = button('', () => put([{ i: id, d: day, t, n: `Booked for ${people}` }], `Booked for ${people}, ${N.dayWords(day)} at ${N.time(t)}`, `It’s in your plan. To change it, go through ${named}.`), 'tr-go');
    const show = () => (yes.textContent = `Yes, add ${N.time(t)} to my plan`);
    show();
    const more = el('div', 'tr-2');
    more.append(outside('Open their page again', b.u), button('I didn’t book', close));
    sheet(
      'Did you book?',
      `${b.n} takes bookings on ${named}, in a new tab. Tell us here and it goes in your plan.`,
      days(day, (v) => { day = v; }),
      stepper('People', 'People', people, { min: 1, max: 8, by: 1, few: true }, String, (v) => { people = v; }),
      time('Starts', t, (v) => { t = v; show(); }),
      yes,
      more,
    );
  }

  // ---------------------------------------------------------------- one of our days, on theirs

  async function borrow(a) {
    const list = JSON.parse(a.dataset.borrow);
    const file = await N.places().catch(() => ({ places: [] }));
    const by = new Map(file.places.map((p) => [p.i, p]));
    const now = N.now();
    const at = ([id, t, sun, title], date) => {
      const mins = sun ? N.sun(date)[sun === 'r' ? 'rise' : 'set'] + t : t;
      return { i: id, d: date, t: Math.max(0, Math.min(1439, Math.round(mins / 5) * 5)), n: title || undefined };
    };
    const good = (s) => {
      const p = by.get(s.i);
      return p && !hoursWords(p, s.d, s.t).shut && !(isXmas(s.d) && p.h && !(p.s && p.s[s.d])) && !(s.d === now.date && s.t < now.mins);
    };
    const count = (date) => list.map((s) => at(s, date)).filter(good).length;
    // The first day most of it works, from tomorrow once today has started without it.
    const days7 = week();
    const best = Math.max(...days7.map(count));
    let day = days7.find((x) => count(x) === best);
    const rows = el('ul', 'tr-r');
    const words = say('');
    const keep = button('', () => {
      const stops = list.map((s) => at(s, day)).filter(good);
      put(stops, 'It’s in your plan', `${a.dataset.name}, ${N.dayWords(day)}.`);
    }, 'tr-go');
    function show() {
      const stops = list.map((s) => at(s, day));
      rows.replaceChildren(...stops.map((s) => {
        const ok = good(s);
        const li = el('li', ok ? '' : 'no');
        const p = by.get(s.i);
        li.append(el('b', '', N.time(s.t)), el('span', '', `${p ? p.n : s.n || ''}${ok ? '' : s.d === now.date && s.t < now.mins ? ', already gone' : isXmas(day) ? ', no Christmas Day hours' : ', shut that day'}`));
        return li;
      }));
      const n = stops.filter(good).length;
      words.textContent = n < stops.length ? 'Anything shut or gone is left out.' : 'Change any of it once it’s in your plan.';
      keep.textContent = `Add ${n} ${n === 1 ? 'stop' : 'stops'} to ${dayName(day) === 'Today' || dayName(day) === 'Tomorrow' ? dayName(day).toLowerCase() : dayName(day)}`;
      keep.hidden = !n;
    }
    show();
    sheet('Borrow this day', a.dataset.name, days(day, (v) => { day = v; show(); }), rows, words, keep);
  }

  // ---------------------------------------------------------------- ordering ahead (src/lib/shop.ts)

  async function order(a) {
    const id = a.dataset.order;
    const file = await books();
    const shop = file.order[id];
    const pack = shop && shop.packs.find((p) => p.id === a.dataset.pack);
    if (!pack) {
      location.href = a.href;
      return;
    }
    const p = await place(id);
    const host = hostOf(shop.page);
    const many = pack.items.map((i) => i[3]);
    const cont = outside(`Continue on ${host}`, shop.all, 'tr-go');
    const rows = pack.items.map(([name, note], i) =>
      stepper(name, name, many[i], { min: 0, max: 9, by: 1, few: true, note }, String, (v) => { many[i] = v; show(); }),
    );
    rows.forEach((r) => (r.style.marginBottom = '8px'));
    function show() {
      const picks = pack.items.map((i, n) => [i[2], many[n]]).filter(([, n]) => n);
      cont.hidden = !picks.length;
      cont.href = `${shop.page}/cart/${picks.map((x) => x.join(':')).join(',')}?storefront=true&utm_source=noosaapp&utm_medium=referral&utm_campaign=shop_basket_web&utm_content=${id}`;
    }
    show();
    const open = () => {
      const words = say('Your picks go in their box. Prices, delivery and paying are all on their site.');
      words.style.marginTop = '14px';
      const more = el('div', 'tr-2');
      more.append(outside('See everything they sell', shop.all));
      sheet(pack.name, `From ${a.dataset.shop || (p && p.n) || 'their shop'}`, ...rows, words, cont, more);
    };
    cont.addEventListener('click', () => setTimeout(() => {
      let day = N.addDays(N.now().date, 1);
      let t = startAt(p, day, 600);
      const hours = say('');
      const yes = button('', () => put([{ i: id, d: day, t, n: 'Pick up your order' }], 'Pickup’s in your plan', `${p.n}, ${N.dayWords(day)} at ${N.time(t)}.`), 'tr-go');
      const showIt = () => {
        hours.textContent = hoursWords(p, day, t).words || '';
        yes.textContent = `Yes, add the ${N.time(t)} pickup`;
      };
      showIt();
      const more = el('div', 'tr-2');
      more.append(button('Not yet, go back', open), button('No, nothing to pick up', close));
      sheet('Did you order?', 'If you’re picking it up, put it in your plan.', days(day, (v) => { day = v; showIt(); }), time('Pickup time', t, (v) => { t = v; showIt(); }), hours, yes, more);
    }, 60));
    open();
  }

  const KINDS = { go, book, add, borrow, order };
  N.trip = {
    quick,
    /** A button for a sheet, for a card or a peek that has none of its own. */
    button: button$,
    open(a) {
      const kind = Object.keys(KINDS).find((k) => k in a.dataset);
      opener = a.from || a;
      Promise.resolve(KINDS[kind](a)).catch(() => {
        // The files didn't come: the plain link still works.
        if (a.href && !a.target) location.href = a.href;
        else N.toast('That didn’t load. Check your connection and try again.');
      });
    },
  };
})();
