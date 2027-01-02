// Search over the whole site: places, what's on this week, ideas for a day, festivals and pages.
// js/noosa.js asks for this file the first time someone goes to search.
//
// It all happens in the visitor's browser: nothing typed is sent anywhere.
(() => {
  const N = window.Noosa;
  if (!N || N.search) return;
  const { el } = N;
  const d = document;

  // ---------------------------------------------------------------- what words mean

  const plain = (s) =>
    String(s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/['’]/g, '')
      .replace(/&/g, ' and ')
      .replace(/[^a-z0-9$]+/g, ' ')
      .trim();
  const cat = (...cs) => (p) => cs.includes(p.c);
  const says = (re) => (p) => re.test(p.all);
  const kind = (re) => (p) => re.test(p.kind);
  const tag = (t) => (p) => p.tags.includes(t);
  const either = (...fs) => (p) => fs.some((f) => f(p));
  const both = (...fs) => (p) => fs.every((f) => f(p));
  const eats = cat('restaurants', 'cafes', 'bars');
  const roof = /gallery|arts centre|cinema|theatre|bookshop|cooking class|day spa|pilates studio|public pools/;
  // Words people type and the places they mean. A word not here is looked for in names and words.
  // "Swim" only ever finds beaches with lifeguards, as in the app.
  const MEANS = [
    [['eat', 'food', 'restaurant', 'restaurants', 'meal', 'dining'], cat('restaurants', 'cafes', 'bars')],
    [['coffee', 'cafe', 'cafes', 'espresso', 'latte', 'flat'], either(cat('cafes'), kind(/coffee|espresso|roaster/))],
    [['breakfast', 'brekkie', 'brekky', 'brunch'], both(eats, either(says(/breakfast|brunch|brekkie/), cat('cafes')))],
    [['beer', 'brewery', 'breweries', 'pub', 'pubs'], kind(/pub|brewery|club|taproom/)],
    [['drink', 'drinks', 'bar', 'bars', 'cocktail', 'cocktails', 'wine'], cat('bars')],
    [['dinner', 'lunch'], both(eats, (p) => !/gelato|coffee/.test(p.kind))],
    [['gelato', 'icecream', 'ice', 'cream'], says(/gelato|ice cream/)],
    [['pizza'], says(/pizz/)],
    [['fish', 'chips'], says(/fish and chips/)],
    [['swim', 'swimming', 'lifeguard', 'lifeguards', 'flags', 'patrolled'], both(cat('beaches'), tag('patrolled'))],
    [['beach', 'beaches'], cat('beaches')],
    [['walk', 'walks', 'hike', 'hikes', 'hiking', 'track', 'bushwalk', 'trail'], cat('walks')],
    [['lookout', 'lookouts', 'view', 'views'], either(kind(/lookout|summit/), tag('water view'), says(/lookout/))],
    [['waterfall', 'waterfalls', 'falls'], says(/waterfall|\bfalls\b/)],
    [['kid', 'kids', 'child', 'children', 'family', 'playground', 'toddler'], both(either(tag('kids'), tag('family'), kind(/playground|play park|family/)), (p) => !/cliff/.test(p.all))],
    [['dog', 'dogs', 'puppy', 'pet', 'pets'], either(tag('dogs'), kind(/dog/))],
    [['rain', 'rainy', 'raining', 'wet', 'indoor', 'indoors', 'inside'], kind(roof)],
    [['sunset', 'sunsets', 'dusk'], either(says(/sunset/), kind(/sunset/))],
    [['spa', 'spas', 'massage', 'facial'], kind(/\bspa\b|bathhouse/)],
    [['yoga', 'pilates'], kind(/yoga|pilates/)],
    [['kayak', 'kayaks', 'canoe', 'paddle', 'sup'], kind(/kayak|paddle/)],
    [['boat', 'boats', 'pontoon', 'cruise'], kind(/boat|pontoon|cruise|ferry|gondola/)],
    [['bike', 'bikes', 'ebike', 'cycling', 'ride'], kind(/bike/)],
    [['surf', 'surfing', 'surfboard'], either(kind(/surf/), says(/\bsurf(ing|ers)?\b/))],
    [['fishing'], kind(/fishing/)],
    [['tour', 'tours'], kind(/tour|day trip/)],
    [['adventure', 'adventures'], tag('adventure')],
    [['golf'], says(/\bgolf\b/)],
    [['market', 'markets'], kind(/market/)],
    [['art', 'gallery', 'galleries', 'culture'], kind(/gallery|arts/)],
    [['hotel', 'hotels', 'stay', 'accommodation', 'camping', 'hostel', 'resort'], cat('stays')],
    [['hinterland'], says(/hinterland/)],
    [['river'], says(/river/)],
    [['music', 'gig', 'gigs', 'band', 'bands', 'live'], () => false],
    [['trivia', 'quiz'], () => false],
  ];
  const meaning = new Map(MEANS.flatMap(([words, f]) => words.map((w) => [w, f])));
  // Words that say nothing on their own once there's another beside them.
  const SMALL = new Set('a an and at best by for from good in is me my near noosa of on or place places some the things to do go where what whats with'.split(' '));
  const GIGS = { music: 'live music', gig: 'live music', gigs: 'live music', band: 'live music', bands: 'live music', live: 'live music', trivia: 'trivia', quiz: 'trivia', market: 'market', markets: 'market' };

  // ---------------------------------------------------------------- what there is to find

  let all;
  const file = (path) =>
    fetch(N.at(path)).then((r) => {
      if (!r.ok) throw new Error(r.status);
      return r.json();
    });
  const ready = () =>
    (all =
      all ||
      Promise.all([N.places(), file('map/search.json').catch(() => ({ week: [], extra: [] }))]).then(
        ([places, more]) => ({
          places: places.places.map((p, i) => {
            const [what, ...rest] = p.m.split(' · ');
            const tags = plain(p.k);
            return { p, i, c: p.c, name: ` ${plain(p.n)}`, kind: plain(what), tags, meta: ` ${plain(rest.join(' '))} ${plain(what)} ${tags}`, all: ` ${plain([p.n, p.m, p.b, p.k].join(' '))}` };
          }),
          week: more.week.map(([title, venue, date, when, kindOf, photo, f]) => ({ title, venue, date, when, kindOf, photo, f, text: ` ${plain([title, venue, kindOf].join(' '))}` })),
          extra: more.extra.map(([title, line, to, words, photo]) => ({ title, line, to, photo, name: ` ${plain(title)}`, text: ` ${plain([title, line, words].join(' '))}` })),
        }),
        (e) => {
          all = undefined;
          throw e;
        },
      ));

  /** One letter out, for a word long enough to be sure of. */
  function close(a, b) {
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    const x = a.slice(i);
    const y = b.slice(i);
    return x.slice(1) === y || x === y.slice(1) || x.slice(1) === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
  }

  function find(data, typed) {
    const every = plain(N.meant(typed)).split(' ').filter(Boolean);
    const main = every.filter((w) => !SMALL.has(w));
    const words = main.length ? main : every;
    if (!words.length) return undefined;
    const now = N.now();
    const last = words.length - 1;
    const has = (text, w, at) => text.includes(at === last ? ` ${w}` : ` ${w} `) || `${text} `.includes(` ${w} `);
    const score = (r, loose) => {
      let sum = 0;
      for (let i = 0; i < words.length; i++) {
        const w = words[i];
        const means = meaning.get(w);
        let s = 0;
        if (has(r.name, w, i)) s = 12;
        if (means && means(r)) s = Math.max(s, 9);
        if (!s && has(r.meta, w, i)) s = 7;
        if (!s && !means && w.length > 2 && has(r.all, w, i)) s = 3;
        if (!s && loose && w.length > 4 && r.name.split(' ').some((x) => close(w, x) || (i === last && close(w, x.slice(0, w.length))))) s = 6;
        if (!s) return 0;
        sum += s;
      }
      if (r.name.startsWith(` ${every.join(' ')}`)) sum += 12;
      return sum / words.length;
    };
    const rank = (loose) =>
      data.places
        .map((r) => ({ r, s: score(r, loose) }))
        .filter((x) => x.s > 0)
        .map((x) => {
          const is = N.open(x.r.p, now);
          return { ...x, s: x.s + (is && is.open ? 1.5 : 0) + (x.r.p.p ? 1 : 0) };
        })
        .sort((a, b) => b.s - a.s || a.r.i - b.r.i);
    let places = rank(false);
    if (!places.length) places = rank(true);
    // The same thing on every day of the week is one line, on its next day.
    const seen = new Set();
    const week = data.week.filter((e) => {
      const key = `${e.title}|${e.venue}`;
      if (seen.has(key) || !words.every((w, i) => has(e.text, w, i) || (GIGS[w] && e.kindOf === GIGS[w]))) return false;
      seen.add(key);
      return true;
    });
    const extra = data.extra
      .filter((x) => words.every((w, i) => has(x.text, w, i)))
      .sort((a, b) => Number(words.every((w, i) => has(b.name, w, i))) - Number(words.every((w, i) => has(a.name, w, i))));
    return { places: places.map((x) => x.r.p), week, extra };
  }

  // ---------------------------------------------------------------- how it looks

  const CSS = `
  .sk { width: 100%; height: 100%; max-width: none; max-height: none; margin: 0; padding: 0; border: 0; background: #F3F5F5; color: #1F2D35; font: 400 16px/1.5 Manrope, system-ui, sans-serif; overscroll-behavior: contain; }
  .sk[open] { display: flex; flex-direction: column; }
  .sk::backdrop { background: rgba(31,45,53,0.38); }
  .sk-top { display: flex; align-items: center; gap: 8px; padding: 12px 12px 12px 20px; }
  .sk-in { position: relative; flex: 1; color: #5D6A71; }
  .sk-in svg { position: absolute; left: 18px; top: 50%; margin-top: -10px; pointer-events: none; }
  .sk-in input { width: 100%; box-sizing: border-box; min-height: 52px; padding: 0 20px 0 50px; border: 1px solid #D5DDE0; border-radius: 99px; background: #fff; color: #1F2D35; font: inherit; font-size: 17px; -webkit-appearance: none; appearance: none; }
  .sk-in input:focus { outline: none; border-color: #1F2D35; }
  .sk-in input::placeholder { color: #5D6A71; }
  .sk-in input::-webkit-search-cancel-button { display: none; }
  .sk-x { flex: none; min-height: 44px; padding: 0 12px; border: 0; border-radius: 44px; background: none; color: #3B4950; font: inherit; font-size: 15px; font-weight: 600; cursor: pointer; }
  .sk-x:hover { background: rgba(31,45,53,0.05); }
  .sk-b { flex: 1; min-height: 0; overflow-y: auto; padding: 4px 20px 40px; overscroll-behavior: contain; }
  .sk h2 { margin: 22px 0 6px; font-size: 13px; line-height: 1.4; font-weight: 600; letter-spacing: 0; color: #5D6A71; }
  .sk h2:first-child { margin-top: 10px; }
  .sk ul { margin: 0; padding: 0; list-style: none; }
  .sk-r { display: grid; grid-template-columns: 56px minmax(0, 1fr); gap: 14px; align-items: center; margin: 0 -10px; padding: 8px 10px; border-radius: 16px; color: inherit; text-decoration: none; }
  .sk-r:hover, .sk-r:focus-visible { background: #fff; color: inherit; outline: none; }
  .sk-r.as { grid-template-columns: minmax(0, 1fr); min-height: 44px; box-sizing: border-box; }
  .sk-r img, .sk-r i { display: flex; align-items: center; justify-content: center; width: 56px; height: 56px; border-radius: 13px; object-fit: cover; background: #E9EEF0; color: #8FA0A6; }
  .sk-r strong { display: block; font-size: 16px; line-height: 1.35; font-weight: 600; letter-spacing: -0.005em; }
  .sk-r small { display: block; font-size: 13.5px; line-height: 1.45; color: #5D6A71; }
  .sk-r .now { margin: 0; font-size: 13.5px; }
  .sk-c { display: flex; flex-wrap: wrap; gap: 8px; margin: 10px 0 0; }
  .sk-c button { min-height: 44px; padding: 0 17px; border: 1px solid #D5DDE0; border-radius: 99px; background: #fff; color: #3B4950; font: inherit; font-size: 15px; font-weight: 500; cursor: pointer; }
  .sk-c button:hover { border-color: #1F2D35; color: #1F2D35; }
  .sk-m { min-height: 44px; margin: 4px 0 0; padding: 0; border: 0; background: none; color: #3F6E82; font: inherit; font-size: 15px; font-weight: 600; cursor: pointer; }
  .sk-n { margin: 14px 0 0; font-size: 16px; color: #3B4950; }
  .sk :focus-visible { outline: 2px solid #3F6E82; outline-offset: 2px; }
  .sk-in input:focus-visible { outline: none; }
  @media (min-width: 700px) {
    .sk { width: 640px; height: auto; max-height: min(720px, calc(100vh - 100px)); margin: 60px auto auto; border-radius: 28px; }
    .sk-top { padding: 16px 14px 12px 20px; }
    .sk-b { padding: 4px 24px 24px; }
  }
  @media (prefers-reduced-motion: no-preference) {
    @keyframes sk-in { from { opacity: 0; transform: translateY(-10px); } }
    @keyframes sk-dim { from { opacity: 0; } }
    .sk[open] { animation: sk-in 0.26s cubic-bezier(0.2, 0.7, 0.2, 1); }
    .sk[open]::backdrop { animation: sk-dim 0.26s ease; }
  }`;

  const icon = (body, size = 20) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  const PIN = icon('<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>', 22);
  const CAL = icon('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>', 22);
  const STARTS = ['Coffee', 'Beaches', 'Live music', 'Sunset', 'With the kids', 'When it rains', 'With the dog'];

  let box;
  let input;
  let body;
  let said;
  let from;
  let most = 6;
  function build() {
    const css = el('style');
    css.textContent = CSS;
    d.head.append(css);
    box = el('dialog', 'sk');
    box.setAttribute('aria-label', 'Search');
    const top = el('div', 'sk-top');
    const holds = el('label', 'sk-in');
    holds.innerHTML = icon('<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>');
    input = el('input');
    Object.assign(input, { type: 'search', placeholder: 'Search Noosa', autocomplete: 'off', spellcheck: false, enterKeyHint: 'search' });
    input.setAttribute('aria-label', 'Search places, what’s on and ideas');
    input.setAttribute('autocapitalize', 'off');
    holds.append(input);
    const x = el('button', 'sk-x', 'Close');
    x.type = 'button';
    top.append(holds, x);
    body = el('div', 'sk-b');
    said = el('p', 'vh');
    said.setAttribute('role', 'status');
    said.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)';
    box.append(top, body, said);
    d.body.append(box);
    x.addEventListener('click', () => box.close());
    box.addEventListener('click', (e) => e.target === box && box.close());
    box.addEventListener('close', () => {
      d.documentElement.style.overflow = '';
      if (from) from.focus({ preventScroll: true });
    });
    let wait;
    input.addEventListener('input', () => {
      most = 6;
      clearTimeout(wait);
      wait = setTimeout(show, 60);
    });
    box.addEventListener('keydown', (e) => {
      const rows = [...body.querySelectorAll('.sk-r')];
      const at = rows.indexOf(d.activeElement);
      if (e.key === 'ArrowDown' && rows.length) {
        e.preventDefault();
        rows[Math.min(at + 1, rows.length - 1)].focus();
      } else if (e.key === 'ArrowUp' && at >= 0) {
        e.preventDefault();
        (at === 0 ? input : rows[at - 1]).focus();
      } else if (e.key === 'Enter' && d.activeElement === input) {
        e.preventDefault();
        show().then(() => {
          // On a touch screen the button on the keyboard only puts the keyboard away.
          const first = body.querySelector('.sk-r');
          if (matchMedia('(pointer: coarse)').matches) input.blur();
          else if (first && input.value.trim()) first.click();
        });
      }
    });
  }

  const heading = (words) => el('h2', '', words);
  function line({ to, title, small, photo, position, mark }) {
    const li = el('li');
    const a = el('a', `sk-r${photo || mark ? '' : ' as'}`);
    a.href = to;
    if (/^https?:/.test(to) && !to.startsWith(location.origin)) a.rel = 'noopener';
    if (photo) {
      const img = el('img');
      Object.assign(img, { alt: '', loading: 'lazy', decoding: 'async' });
      if (typeof photo === 'string') img.src = N.at(photo);
      if (position) img.style.objectPosition = position;
      a.append(typeof photo === 'string' ? img : photo);
    } else if (mark) {
      const i = el('i');
      i.innerHTML = mark;
      a.append(i);
    }
    const words = el('span');
    words.append(el('strong', '', title), small);
    a.append(words);
    li.append(a);
    return li;
  }
  function placeLine(p) {
    const small = el('small', '', p.m);
    const is = N.open(p);
    if (is && !(is.head === 'Till late')) {
      // A line of its own (a div, not a span after a break), or other languages read the two as one sentence.
      const now = el('div', 'now');
      N.fillStatus(now, is);
      small.append(now);
    }
    return line({ to: N.href(p) || N.at(`map/?place=${p.i}`), title: p.n, small, photo: N.photo(p), mark: PIN });
  }
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  function eventLine(e) {
    const today = N.now().date;
    const at = new Date(`${e.date}T00:00:00Z`);
    const day = e.date === today ? 'Today' : e.date === N.addDays(today, 1) ? 'Tomorrow' : `${DAYS[at.getUTCDay()]} ${at.getUTCDate()}`;
    const small = el('small', '', [e.venue === e.title ? '' : e.venue, `${day}, ${e.when}`].filter(Boolean).join(' · '));
    return line({ to: N.at(`whats-on/#${e.date}`), title: e.title, small, photo: e.photo && `img/photos/200/${e.photo}`, position: e.f, mark: CAL });
  }

  function showStart() {
    const chips = el('div', 'sk-c');
    STARTS.forEach((words) => {
      const b = el('button', '', words);
      b.type = 'button';
      b.addEventListener('click', () => {
        input.value = words;
        show();
        if (!matchMedia('(pointer: coarse)').matches) input.focus();
      });
      chips.append(b);
    });
    body.replaceChildren(heading('Try'), chips);
    said.textContent = '';
  }
  async function show() {
    const typed = input.value;
    if (!typed.trim()) return showStart();
    let data;
    try {
      data = await ready();
    } catch {
      body.replaceChildren(el('p', 'sk-n', 'Search didn’t load. Check your connection and try again.'));
      return undefined;
    }
    if (typed !== input.value) return undefined;
    const got = find(data, typed);
    if (!got) return showStart();
    const parts = [];
    const list = (rows) => {
      const ul = el('ul');
      ul.append(...rows);
      return ul;
    };
    const week = got.week.length ? [heading('On this week'), list(got.week.slice(0, 4).map(eventLine))] : [];
    // Someone after music or markets wants the days first; a page or an idea by its name comes first too.
    const words = plain(N.meant(typed)).split(' ');
    const eventful = words.some((w) => GIGS[w]);
    if (eventful) parts.push(...week);
    if (got.places.length) {
      parts.push(heading('Places'), list(got.places.slice(0, most).map(placeLine)));
      if (got.places.length > most) {
        const more = el('button', 'sk-m', `Show ${Math.min(got.places.length - most, 20)} more`);
        more.type = 'button';
        more.addEventListener('click', () => {
          const at = most;
          most += 20;
          show().then(() => {
            const next = body.querySelectorAll('.sk-r')[at + (eventful ? Math.min(4, got.week.length) : 0)];
            if (next) next.focus();
          });
        });
        parts.push(more);
      }
    }
    if (!eventful) parts.push(...week);
    if (got.extra.length)
      parts.push(heading('Ideas and pages'), list(got.extra.slice(0, 5).map((x) => line({ to: N.at(x.to), title: x.title, small: el('small', '', x.line), photo: x.photo, mark: undefined }))));
    if (!parts.length) {
      const none = el('p', 'sk-n', `Nothing for “${typed.trim()}”. Try fewer words, or a town like Noosaville.`);
      parts.push(none);
    }
    body.replaceChildren(...parts);
    const n = got.places.length + got.week.length + got.extra.length;
    said.textContent = n ? `${n} ${n === 1 ? 'result' : 'results'}` : 'Nothing found';
    return undefined;
  }

  N.search = {
    ready,
    open(button) {
      from = button;
      if (!box) build();
      if (box.open) return;
      d.documentElement.style.overflow = 'hidden';
      box.showModal();
      body.scrollTop = 0;
      show();
      input.focus();
      input.select();
      ready().catch(() => {});
    },
    /** For checks: what a word finds. */
    find: (typed) => ready().then((data) => find(data, typed)),
  };
})();
