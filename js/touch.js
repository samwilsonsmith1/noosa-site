// Two things a finger can do with a place, as in the app (its src/components/Peek.tsx and
// SwipeToAdd.tsx; Sam, 29 Dec 2026): hold its photo for a quick look, with the plan and directions
// right there, and swipe its row in a list left to put it in the plan. A mouse can hold too.
// js/noosa.js asks for this file once the page has loaded. Without it every card is still a link.
(() => {
  const N = window.Noosa;
  if (!N || N.peek) return;
  const { el } = N;
  const d = document;
  const HOLD = { ms: 380, mouseMs: 450, slop: 9 };
  const SWIPE = { from: 10, commit: 68, most: 104, backMs: 260 };

  const CSS = `
  @media (pointer: coarse) {
    /* Our own quick look in place of the browser's, on a place's photo card only. */
    a[href*="/places/"]:has(img), li:has(img) a[href*="/places/"], li:has(a[href*="/places/"]) img, .onweek-list a, .onweek-list img { -webkit-touch-callout: none; -webkit-user-select: none; user-select: none; }
    .as-list .pl, .as-list .pv li { touch-action: pan-y pinch-zoom; }
  }
  .qk { box-sizing: border-box; width: min(380px, calc(100vw - 40px)); max-width: none; max-height: calc(100dvh - 48px); margin: auto; padding: 0; border: 0; border-radius: 28px; background: var(--surface, #fff); color: var(--ink, #1F2D35); font: 400 15px/1.5 Manrope, system-ui, sans-serif; overflow: hidden auto; overscroll-behavior: contain; outline: none; }
  .qk::backdrop { background: rgba(23,34,41,0.42); }
  .qk * { box-sizing: border-box; }
  .qk > a { display: block; color: inherit; text-decoration: none; }
  .qk > a:focus-visible { outline: 2px solid var(--laguna, #3F6E82); outline-offset: -4px; border-radius: 28px; }
  .qk > a img { display: block; width: 100%; height: auto; aspect-ratio: 3 / 2; object-fit: cover; background: var(--ph, #E3EBEE); -webkit-touch-callout: none; }
  .qk-w { padding: 18px 22px 0; }
  .qk h2 { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin: 0; font-size: 22px; font-weight: 500; line-height: 1.25; letter-spacing: -0.02em; }
  .qk h2 svg { flex: none; color: var(--muted, #5C6E77); }
  .qk p { margin: 4px 0 0; }
  .qk .qk-m { font-size: 14px; color: var(--muted, #5C6E77); }
  .qk .qk-on, .qk .now { margin-top: 4px; font-size: 14px; }
  .qk .qk-on b { font-weight: 600; color: #35603E; }
  .qk .qk-b { margin-top: 10px; color: var(--ink-soft, #41535C); }
  .qk .qk-c { margin-top: 8px; font-size: 11px; color: var(--muted, #5C6E77); }
  .qk-a { display: flex; flex-wrap: wrap; gap: 8px; padding: 18px 22px 22px; }
  .qk-a > * { flex: 1 1 130px; display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 48px; padding: 6px 14px; border: 1px solid var(--border, #DCE3E6); border-radius: 48px; background: none; color: inherit; font: inherit; font-weight: 600; text-decoration: none; cursor: pointer; }
  .qk-a > .main { border-color: transparent; background: var(--ink, #1F2D35); color: #fff; }
  .qk-x { position: absolute; z-index: 1; top: 10px; right: 10px; display: flex; align-items: center; justify-content: center; width: 44px; height: 44px; padding: 0; border: 0; border-radius: 44px; background: rgba(255,255,255,0.94); color: var(--ink, #1F2D35); cursor: pointer; }
  .qk-a :focus-visible, .qk-a > :focus-visible, .qk-x:focus-visible { outline: 2px solid var(--laguna, #3F6E82); outline-offset: 2px; }
  .sw { position: relative; overflow: clip; }
  .sw > *:not(.sw-p) { transform: translateX(var(--sw, 0px)); }
  .sw.home > *:not(.sw-p) { transition: transform ${SWIPE.backMs}ms cubic-bezier(0.2, 0.8, 0.2, 1); }
  .sw-p { position: absolute; top: 6px; bottom: 6px; right: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; width: max(0px, calc(-8px - var(--sw, 0px))); border-radius: 16px; background: var(--tint, #E3EBEE); color: var(--ink, #1F2D35); font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; transition: background-color 0.12s ease, color 0.12s ease; }
  .sw.home .sw-p { transition: width ${SWIPE.backMs}ms cubic-bezier(0.2, 0.8, 0.2, 1); }
  .sw-p.set { background: var(--ink, #1F2D35); color: #fff; }
  .sw-p.set.out { background: var(--muted, #5C6E77); }`;
  const css = el('style');
  css.textContent = CSS;
  d.head.append(css);
  const icon = (path, size = 18) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
  const PLUS = 'M12 5v14M5 12h14';
  const TICK = 'M5 12.500l4.500 4.500L19 7.500';
  const MINUS = 'M5 12h14';

  // ---------------------------------------------------------------- which card

  // The home page's On today goes to a gig in the week's list: the place, its day and its time.
  const gigOf = (a) => (a && a.origin === location.origin && /\/whats-on\/$/.test(a.pathname) && /^#(\d{4}-\d\d-\d\d)-(.+)-(\d+)$/.exec(a.hash)) || undefined;
  const idOf = (a) => {
    const m = a && a.origin === location.origin && /\/places\/([a-z0-9-]+)\/$/.exec(a.pathname);
    const gig = !m && gigOf(a);
    return m ? m[1] : gig ? gig[2] : undefined;
  };
  /** The place's card under a finger: { id, link, img, row }. Only from its photo or its link, never a button on it. */
  function cardAt(target) {
    if (!target.closest || target.closest('button, dialog, .top, .foot, input, select, [data-book], [data-go], [data-add]')) return undefined;
    const row = target.closest('li, .ev');
    const own = target.closest('a[href]');
    if (!own && !target.closest('img')) return undefined;
    const link = own || (row && [...row.querySelectorAll('a[href]')].find(idOf));
    const id = idOf(link);
    const img = id && (link.querySelector('img') || (row && row.querySelector('img')));
    return img ? { id, link, img, row } : undefined;
  }
  const seen = (img) => {
    const b = img && img.isConnected && img.getBoundingClientRect();
    return b && b.width > 8 && b.bottom > 0 && b.top < innerHeight && b.right > 0 && b.left < innerWidth ? b : undefined;
  };

  // ---------------------------------------------------------------- the quick look

  let box;
  let shown; // { card, pic }
  let ending;
  const EASE = 'cubic-bezier(0.32, 0.72, 0, 1)';
  /** From where the card's photo is to where the look sits, for the way in and, turned round, the way out. */
  function path() {
    const from = seen(shown.card.img);
    const pic = box.querySelector('img');
    if (!from || !pic) return [{ opacity: 0, transform: 'scale(0.94)' }, { opacity: 1, transform: 'none' }];
    const b = box.getBoundingClientRect();
    const s = Math.max(from.width / b.width, 0.16);
    // The photo's middle starts on the card's.
    const px = b.left + b.width / 2;
    const py = b.top + pic.offsetHeight / 2;
    return [
      { opacity: 0, transform: `translate(${from.left + from.width / 2 - px}px, ${from.top + from.height / 2 - py}px) scale(${s})` },
      { opacity: 1, offset: 0.35 },
      { opacity: 1, transform: 'none' },
    ];
  }
  function move(out) {
    box.style.transformOrigin = `50% ${(box.querySelector('img') || box).offsetHeight / 2}px`;
    const frames = N.still ? [{ opacity: 0 }, { opacity: 1 }] : path();
    const how = { duration: N.still ? 140 : out ? 240 : 340, easing: EASE, direction: out ? 'reverse' : 'normal', fill: 'both' };
    const run = box.animate(frames, how);
    try {
      box.animate([{ opacity: 0 }, { opacity: 1 }], { ...how, easing: 'ease', pseudoElement: '::backdrop' });
    } catch { /* an older browser: the dimming just appears */ }
    return run;
  }
  /** Shuts it. `now` skips the fold, when something else is coming up. */
  function shut(now) {
    if (!box || !box.open || ending) return;
    const end = () => {
      ending = undefined;
      box.close();
      box.getAnimations({ subtree: true }).forEach((a) => a.cancel());
    };
    if (now || !box.animate) return end();
    ending = move(true);
    ending.finished.then(end, end);
  }
  function build() {
    box = el('dialog', 'qk');
    box.tabIndex = -1;
    box.addEventListener('click', (e) => e.target === box && shut());
    box.addEventListener('cancel', (e) => {
      e.preventDefault();
      shut();
    });
    box.addEventListener('close', () => shown && shown.card.link.isConnected && shown.card.link.focus({ preventScroll: true }));
    // Back from the place's page: the list is as it was.
    window.addEventListener('pageshow', (e) => e.persisted && shut(true));
    d.body.append(box);
  }

  async function open(card, still) {
    const file = await N.places().catch(() => undefined);
    const p = file && file.places.find((x) => x.i === card.id);
    if (!p || !still()) return false;
    if (!box) build();
    shown = { card };
    const now = N.now();

    const go = el('a');
    go.href = p.u ? N.at(p.u) : card.link.href;
    const pic = el('img');
    pic.src = card.img.currentSrc || card.img.src;
    pic.alt = card.img.alt || '';
    pic.style.objectPosition = getComputedStyle(card.img).objectPosition;
    // A bigger copy than a list's small square, once it's here.
    const big = p.p && pic.src.includes(p.p) && N.photo(p, true);
    if (big && big.src !== pic.src && card.img.naturalWidth < 500) {
      big.loading = 'eager';
      big.decode().then(() => shown.card === card && (pic.src = big.src), () => {});
    }
    const words = el('div', 'qk-w');
    const h = el('h2', '', p.n);
    h.id = 'qk-h';
    h.insertAdjacentHTML('beforeend', icon('M9 6l6 6-6 6', 20));
    words.append(h, el('p', 'qk-m', p.m));
    const is = N.open(p, now);
    if (is) {
      const line = el('p', 'now');
      N.fillStatus(line, is);
      words.append(line);
    }
    const today = ((file.on || {})[now.date] || []).filter((r) => r[0] === card.id && now.mins < r[2]).sort((a, b) => a[1] - b[1])[0];
    if (today) {
      const [, s, e, title, guess] = today;
      const line = el('p', 'qk-on');
      line.append(el('b', '', now.mins >= s ? `On now${guess ? '' : ` till ${N.clock(e)}`}` : `${s >= 1050 ? 'Tonight' : 'Today'} from ${N.clock(s)}`), ` · ${title}`);
      words.append(line);
    }
    if (p.b) words.append(el('p', 'qk-b', p.b));
    const credit = card.row && card.row.querySelector('.credit');
    if (credit || p.cr) words.append(el('p', 'qk-c', credit ? credit.textContent : p.cr));
    go.append(pic, words);

    const acts = el('div', 'qk-a');
    const has = N.days.get(card.id);
    const add = el('button', 'main');
    add.type = 'button';
    add.innerHTML = icon(has ? TICK : PLUS);
    add.append(has ? 'In your plan' : 'Add to plan');
    add.addEventListener('click', () => {
      shut(true);
      N.trip$().then((trip) => {
        const b = trip.button(card.id, p.n, card.img, card.link);
        // A gig's card is for that night.
        const own = card.row && card.row.querySelector('[data-add][data-day]');
        if (own) Object.assign(b.dataset, { day: own.dataset.day, t: own.dataset.t, note: own.dataset.note });
        const gig = gigOf(card.link);
        if (gig) Object.assign(b.dataset, { day: gig[1], t: gig[3], note: card.link.textContent.trim() });
        trip.open(b);
      });
    });
    const way = N.directions(el('a'), p, p.v && file.places.find((x) => x.i === p.v));
    way.innerHTML = icon('M20.500 3.500l-7 17-2.500-7.500-7.500-2.500 17-7z');
    way.append('Directions');
    way.from = card.link;
    way.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      e.stopPropagation();
      shut(true);
      N.trip$().then((trip) => trip.open(way), () => (location.href = way.href));
    });
    acts.append(add, way);
    const x = el('button', 'qk-x');
    x.type = 'button';
    x.setAttribute('aria-label', 'Close');
    x.innerHTML = icon('M6 6l12 12M18 6L6 18', 20);
    x.addEventListener('click', () => shut());
    box.setAttribute('aria-labelledby', 'qk-h');
    box.replaceChildren(go, acts, x);
    box.showModal();
    box.scrollTop = 0;
    box.focus({ preventScroll: true });
    if (box.animate) move(false);
    N.trip$().catch(() => {});
    return true;
  }
  N.peek = { open, shut };

  // ---------------------------------------------------------------- the finger

  let press; // { card, x, y, id, touch, timer, held, opened, row, dx }
  let swallow = 0; // the click that ends a hold or a swipe isn't one
  const drop = () => {
    if (press) clearTimeout(press.timer);
    press = undefined;
  };
  const listed = (target) => {
    if (!d.documentElement.classList.contains('as-list')) return undefined;
    const row = target.closest && !target.closest('button, [data-book]') && target.closest('.pl, .pv li');
    const link = row && [...row.querySelectorAll('a[href]')].find(idOf);
    return link ? { row, link, id: idOf(link), img: row.querySelector('img') || undefined } : undefined;
  };

  function hold(from) {
    from.held = true;
    if (from.row) from.row = undefined;
    open(from.card, () => press === from || from.up).then((did) => {
      if (did) swallow = Date.now();
    });
  }

  d.addEventListener('pointerdown', (e) => {
    drop();
    swallow = 0;
    if (!e.isPrimary || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const touch = e.pointerType !== 'mouse';
    const card = cardAt(e.target);
    const row = touch && listed(e.target);
    if (!card && !row) return;
    const now = { card, row, x: e.clientX, y: e.clientY, id: e.pointerId, touch };
    press = now;
    if (!card) return;
    N.places().catch(() => {}); // so it's here by the time it's wanted
    now.timer = setTimeout(() => press === now && hold(now), touch ? HOLD.ms : HOLD.mouseMs);
  }, { passive: true });

  d.addEventListener('pointermove', (e) => {
    if (!press || press.id !== e.pointerId || press.held) return;
    const dx = e.clientX - press.x;
    const dy = e.clientY - press.y;
    if (press.swiping) return slide(dx);
    if (press.row && dx < -SWIPE.from && Math.abs(dx) > 1.5 * Math.abs(dy)) {
      clearTimeout(press.timer);
      press.swiping = true;
      press.x += -SWIPE.from; // it starts from where it was let go of, not with a jump
      grab(press.row);
      return slide(e.clientX - press.x);
    }
    if (Math.hypot(dx, dy) > HOLD.slop) {
      clearTimeout(press.timer);
      if (!press.row || Math.abs(dy) > HOLD.slop) drop();
    }
  }, { passive: true });

  const end = (e) => {
    if (!press || press.id !== e.pointerId) return;
    const was = press;
    if (was.held) {
      was.up = true;
      swallow = Date.now();
    }
    if (was.swiping) {
      swallow = Date.now();
      letGo(was.row, e.type === 'pointerup' && was.set);
    }
    drop();
  };
  d.addEventListener('pointerup', end);
  d.addEventListener('pointercancel', end);
  // Dragging a link or its photo somewhere is its own thing.
  d.addEventListener('dragstart', drop);
  d.addEventListener('scroll', () => press && !press.swiping && !press.held && drop(), { passive: true, capture: true });
  // Android's long press menu, where a hold is ours. A mouse's right click is left alone.
  d.addEventListener('contextmenu', (e) => {
    if (!press || !press.touch || !press.card) return;
    e.preventDefault();
    if (!press.held && !press.swiping) {
      clearTimeout(press.timer);
      hold(press);
    }
  });
  d.addEventListener('click', (e) => {
    if (!swallow || Date.now() - swallow > 500) return;
    swallow = 0;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);

  // ---------------------------------------------------------------- a row in a list

  function grab(card) {
    const { row, id } = card;
    clearTimeout(row.swOff);
    row.querySelectorAll('.sw-p').forEach((x) => x.remove());
    const inNow = !!N.days.get(id);
    const panel = el('span', `sw-p${inNow ? ' out' : ''}`);
    panel.setAttribute('aria-hidden', 'true');
    panel.innerHTML = icon(inNow ? MINUS : PLUS);
    panel.append(el('span', '', inNow ? 'Take out' : 'Add'));
    row.append(panel);
    row.classList.remove('home');
    row.classList.add('sw');
    card.panel = panel;
    N.trip$().catch(() => {});
    N.places().catch(() => {});
  }
  function slide(dx) {
    const far = Math.max(0, -dx);
    const at = far <= SWIPE.most ? far : SWIPE.most + (far - SWIPE.most) * 0.2;
    press.row.row.style.setProperty('--sw', `${-at}px`);
    press.set = at >= SWIPE.commit;
    press.row.panel.classList.toggle('set', press.set);
  }
  function letGo(card, done) {
    const { row, id, link, img } = card;
    if (done) N.trip$().then((trip) => trip.quick(id, link.textContent.trim(), img, link), () => {});
    row.classList.add('home');
    row.style.setProperty('--sw', '0px');
    row.swOff = setTimeout(() => {
      row.classList.remove('sw', 'home');
      row.style.removeProperty('--sw');
      card.panel.remove();
    }, SWIPE.backMs + 40);
  }
})();
