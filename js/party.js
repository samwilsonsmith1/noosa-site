// New Year's Eve surprises on every page (Sam, 30 Dec 2026: "Go all out for nye", "Fireworks and
// other Easter eggs throughout"): fireworks where you click or hold a page's top photo, a countdown
// for the last ten seconds, and the brush turkey in a paper crown along the foot of the window.
// js/noosa.js only fetches this from 30 December (Sam: "Can you add the nye to everyone now") to 1 January. The app's own are in its
// src/store/fireworks.ts, FireworkShow, Midnight and PartyTurkey: keep the two in feel. No yellow
// here. js/fireworks.js, fetched first, draws each one. Reduce Motion: fireworks fade in and out where they hang, and the turkey stands still.
(() => {
  const N = window.Noosa;
  if (!N || N.party || !window.NoosaFireworks) return;
  const { el } = N;
  const F = window.NoosaFireworks;
  const d = document;
  const NYE = N.nye;
  const YEAR = Number(NYE.slice(0, 4)) + 1;
  const MIDNIGHT = Date.parse(`${NYE}T00:00:00Z`) - 36e6 + 864e5;
  const still = N.still;
  /** From the day before till 5am on the 1st. */
  const on = () => Date.now() < MIDNIGHT + 5 * 36e5;
  const kept = (where, key, to) => {
    try {
      if (to === undefined) return where.getItem(key);
      where.setItem(key, to);
    } catch { /* a browser that keeps nothing */ }
    return undefined;
  };

  const css = el('style');
  css.textContent = `
  .pty { position: fixed; inset: 0; z-index: 95; width: 100%; height: 100%; max-width: none; max-height: none; margin: 0; padding: 0; border: 0; overflow: hidden; background: none; pointer-events: none; }
  .pty::before { content: ""; position: absolute; inset: 0; background: rgba(14,25,32,0.62); opacity: 0; transition: opacity 0.7s ease; }
  .pty.dim::before { opacity: 1; transition-duration: 0.26s; }
  .pty > * { position: absolute; }
  .pty .all { left: 0; top: 0; width: 100%; height: 100%; }
  .mid { position: fixed; inset: 0; z-index: 94; width: 100%; height: 100%; max-width: none; max-height: none; margin: 0; padding: 0; border: 0; background: rgba(14,25,32,0.95); color: #fff; font: 400 18px/1.4 Manrope, system-ui, sans-serif; text-align: center; cursor: pointer; }
  .mid-in { position: absolute; z-index: 1; left: 0; right: 0; top: 50%; transform: translateY(-50%); padding: 0 24px; }
  .mid p { margin: 0; }
  .mid strong { display: block; font-size: clamp(110px, 24vw, 220px); line-height: 1.12; font-weight: 200; letter-spacing: -0.05em; font-variant-numeric: tabular-nums; }
  .mid .last { font-size: clamp(22px, 2.6vw, 30px); min-height: 1.4em; }
  .mid .pty { position: absolute; z-index: 0; }
  .tky { position: fixed; left: 0; right: 0; bottom: 0; z-index: 50; height: 96px; overflow: hidden; pointer-events: none; }
  .tky button { position: absolute; bottom: -2px; width: 68px; height: 68px; margin: 0; padding: 0; border: 0; overflow: hidden; background: none; cursor: pointer; pointer-events: auto; -webkit-tap-highlight-color: transparent; }
  .tky img { display: block; width: ${68 * 13}px; max-width: none; height: 68px; }
  .sky-on { cursor: pointer; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
  .sky-n { margin: 0; font-size: 16px; font-weight: 600; color: #fff; }
  .fw-here { display: inline-flex; align-items: center; gap: 9px; min-height: 44px; font-weight: 600; text-decoration: none; }
  .fw-here::before { content: ""; width: 8px; height: 8px; border-radius: 8px; background: #E0705F; }`;
  d.head.append(css);

  // ---------------------------------------------------------------- one firework

  // Which, and in what colours, one after another.
  const BRIGHT = [['chrys', 'violet'], ['peony', 'rose'], ['willow', 'silver'], ['cross', 'sea']];
  const DEEP = [['chrys', 'deepRose'], ['peony', 'deepSea'], ['chrys', 'deepViolet']]; // ink, on a pale page
  const OUT = 'cubic-bezier(0.12, 0.7, 0.2, 1)';
  const RISE = 620, STILL = 2600;
  const MOST = 18; // at once
  let made = 0;

  let layer;
  let inside; // the midnight page, while it's up: they go behind its words
  function sky() {
    if (inside) return inside;
    if (!layer) {
      layer = el('div', 'pty');
      layer.setAttribute('aria-hidden', 'true');
      if (layer.showPopover) layer.popover = 'manual';
      d.body.append(layer);
    }
    // Over an open sheet too: the last one shown is on top.
    if (layer.showPopover) {
      if (!layer.matches(':popover-open')) layer.showPopover();
      else if (d.querySelector('dialog[open]') && !up.length) {
        layer.hidePopover();
        layer.showPopover();
      }
    }
    return layer;
  }

  const up = [];
  const all = el('canvas', 'all');
  const g = all.getContext('2d');
  const sharp = F.sharpness();
  let going = 0;

  function frame(now) {
    const w = innerWidth;
    const h = innerHeight;
    const k = sharp.k;
    if (all.width !== Math.round(w * k) || all.height !== Math.round(h * k)) {
      all.width = Math.round(w * k);
      all.height = Math.round(h * k);
    }
    g.setTransform(k, 0, 0, k, 0, 0);
    g.clearRect(0, 0, w, h);
    for (let i = up.length - 1; i >= 0; i--) if (now > up[i].opens + up[i].made.life * 1000) up.splice(i, 1);
    for (const f of up) {
      const t = (now - f.opens) / 1000;
      g.save();
      if (f.shade) {
        // Kept to the photo, with a patch of night behind it so its light shows over a sunny one.
        g.beginPath();
        g.rect(f.shade.left, f.shade.top + f.shade.at - scrollY, f.shade.width, f.shade.height);
        g.clip();
        const a = 0.72 * Math.min(1, Math.max(0, now - f.goes) / 260) * Math.min(1, (f.made.life - t) / 0.9);
        const r = g.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.side * 0.8);
        r.addColorStop(0, `rgba(14,25,32,${a})`);
        r.addColorStop(0.5, `rgba(14,25,32,${a * 0.62})`);
        r.addColorStop(1, 'rgba(14,25,32,0)');
        g.fillStyle = r;
        g.fillRect(f.x - f.side, f.y - f.side, f.side * 2, f.side * 2);
      }
      if (t >= 0) F.paint(g, f.made, f.x, f.y, f.side * 0.44, t, !f.deep);
      else if (f.rise && now > f.goes) {
        const into = 1 + (t * 1000) / RISE;
        const left = (1 - into) ** 2.4;
        F.comet(g, f.x, f.y + f.rise * left, 40 + 70 * left, 1 - into ** 6 * 0.6, now / 1000, !f.deep);
      }
      g.restore();
    }
    sharp.frame(now);
    going = up.length ? requestAnimationFrame(frame) : 0;
  }

  function burst(x, y, { side = 300, deep = false, shade, delay = 0, rise = 0, kind } = {}) {
    const n = ++made;
    const to = sky();
    if (up.length >= MOST) return;
    const set = deep ? DEEP : BRIGHT;
    const [what, tint] = (!deep && BRIGHT.find((b) => b[0] === kind)) || set[n % set.length];
    const one = F.make(what, tint, (n % 9) + 1);
    if (still) {
      // Wide open where it hangs, fading in and out.
      const c = el('canvas');
      const px = Math.round(side * sharp.k);
      c.width = c.height = px;
      c.style.cssText = `left:${x - side / 2}px;top:${y - side / 2}px;width:${side}px;height:${side}px;opacity:0`;
      F.paint(c.getContext('2d'), one, px / 2, px / 2, px * 0.44, 0.85, !deep);
      to.append(c);
      const done = () => c.remove();
      c.animate([{ opacity: 0 }, { opacity: 1, offset: 0.25 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }], { duration: STILL, delay }).finished.then(done, done);
      return;
    }
    if (all.parentNode !== to) to.append(all);
    const goes = performance.now() + delay;
    up.push({ x, y, side, deep, shade, rise, made: one, goes, opens: goes + (rise ? RISE : 0) });
    going = going || requestAnimationFrame(frame);
  }

  // The big show: when (ms), across, down, size, which. Three great willows to finish. The app's `volley`.
  const VOLLEY = [
    [0, 0.5, 0.3, 1, 'chrys'], [420, 0.2, 0.2, 0.7, 'peony'], [780, 0.8, 0.24, 0.74, 'cross'], [1250, 0.32, 0.44, 0.84, 'willow'],
    [1650, 0.74, 0.47, 0.7, 'chrys'], [2050, 0.5, 0.17, 0.8, 'peony'], [2500, 0.16, 0.34, 0.66, 'cross'], [2800, 0.84, 0.36, 0.7, 'peony'],
    [3250, 0.46, 0.4, 0.84, 'chrys'], [4000, 0.22, 0.26, 0.95, 'willow'], [4150, 0.78, 0.26, 0.95, 'willow'], [4600, 0.5, 0.33, 1.25, 'willow'],
  ];
  let dims = 0;
  function show({ dim = true, deep = false } = {}) {
    const w = innerWidth;
    const h = innerHeight;
    VOLLEY.forEach(([delay, x, y, size, kind]) => burst(x * w, y * h, { side: size * Math.min(w, h * 0.72, 640), delay, rise: h * 0.34, deep, kind }));
    if (!dim || inside) return;
    dims++;
    layer.classList.add('dim');
    setTimeout(() => --dims || layer.classList.remove('dim'), 4600 + RISE + 2300);
  }
  N.party = { at: (x, y, more) => on() && burst(x, y, more), show };

  // ---------------------------------------------------------------- the top photo is a sky

  const photo = d.querySelector('#hero, .hero#top-photo');
  const COUNT = 27; // the 27th on the New Year's Eve page sets off the lot
  const night = /^\/new-years-eve\//.test(location.pathname);
  if (photo && on()) {
    photo.classList.add('sky-on');
    let said;
    let taps = 0;
    if (night) {
      said = el('p', 'sky-n', matchMedia('(pointer: coarse)').matches ? 'Tap the sky' : 'Click the sky');
      const h1 = photo.querySelector('h1');
      if (h1) h1.before(said);
    }
    const go = (x, y) => {
      if (!on()) return;
      burst(x, y - 20);
      if (!said) return;
      taps++;
      if (taps < COUNT) said.textContent = `${taps} of ${COUNT}`;
      else if (taps === COUNT) {
        said.textContent = `That’s ${COUNT}. Bring on ${YEAR}.`;
        show();
      }
    };
    let held;
    let from;
    const stop = () => {
      clearTimeout(held);
      from = undefined;
    };
    photo.addEventListener('pointerdown', (e) => {
      if (e.button || e.target.closest('a, button, input, label, select')) return;
      from = { x: e.clientX, y: e.clientY, many: 0 };
      const again = () => {
        const spread = from.many++ ? 90 : 0;
        go(from.x + (Math.random() - 0.5) * 2 * spread, from.y + (Math.random() - 0.5) * 2 * spread);
        held = setTimeout(again, 430);
      };
      held = setTimeout(again, 330);
    });
    photo.addEventListener('pointermove', (e) => {
      if (!from) return;
      if (from.many) Object.assign(from, { x: e.clientX, y: e.clientY });
      else if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > 10) stop();
    });
    photo.addEventListener('pointerup', (e) => {
      if (from && !from.many) go(e.clientX, e.clientY);
      stop();
    });
    ['pointercancel', 'pointerleave'].forEach((what) => photo.addEventListener(what, stop));
    photo.addEventListener('contextmenu', (e) => from && e.preventDefault());
    photo.addEventListener('dragstart', (e) => !e.target.closest('a') && e.preventDefault());
  }

  // The name, on the front page where it has nowhere to go.
  if (location.pathname === new URL(N.at('') || './', location.href).pathname)
    d.querySelectorAll('.brand').forEach((a) =>
      a.addEventListener('click', (e) => {
        if (!on() || e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' });
        show();
      }),
    );

  // Words in the search box.
  let sent = 0;
  d.addEventListener('input', (e) => {
    if (!on() || !e.target.closest || !e.target.closest('.sk-in') || !/firework|new year|\bnye\b|2027|countdown/i.test(e.target.value) || Date.now() - sent < 6000) return;
    sent = Date.now();
    show({ dim: false, deep: true });
  });

  // A venue with fireworks says so, with one over its photo.
  const place = /^\/places\/([a-z0-9-]+)\/$/.exec(location.pathname);
  if (place && Date.now() < MIDNIGHT)
    N.newYear().then(({ shows }) => {
      const at = shows.filter((s) => s.placeId === place[1]).map((s) => (s.time === '24:00' ? 'midnight' : N.clock(Number(s.time.slice(0, 2)) * 60 + Number(s.time.slice(3)))));
      const h1 = d.querySelector('main h1, h1');
      if (!at.length || !h1) return;
      const a = el('a', 'fw-here', `Fireworks here ${Date.now() < MIDNIGHT - 864e5 ? 'tomorrow night' : 'tonight'}, ${at.join(' and ')}`);
      a.href = '/new-years-eve/#fireworks';
      h1.parentElement.append(a);
      const top = d.querySelector('#top-photo img, img#top-photo');
      const b = top && top.getBoundingClientRect();
      if (b && b.bottom > 80 && b.top < innerHeight) setTimeout(() => {
        const r = top.getBoundingClientRect();
        burst(r.left + r.width / 2, r.top + r.height * 0.44, { side: Math.min(420, r.height * 1.15), shade: { left: r.left, top: r.top, width: r.width, height: r.height, at: scrollY } });
      }, 900);
    }, () => {});

  // ---------------------------------------------------------------- midnight

  const GREETED = 'noosa-new-year';
  let mid;
  function page() {
    mid = el('div', 'mid');
    mid.setAttribute('role', 'status');
    mid.tabIndex = -1;
    if (mid.showPopover) mid.popover = 'manual';
    const box = el('div', 'mid-in');
    const [first, big, last] = [el('p'), el('strong'), el('p', 'last')];
    box.append(first, big, last);
    const back = el('div', 'pty');
    back.setAttribute('aria-hidden', 'true');
    mid.append(back, box);
    d.body.append(mid);
    if (mid.showPopover) mid.showPopover();
    inside = back;
    mid.animate([{ opacity: 0 }, { opacity: 1 }], 320);
    const shut = () => {
      if (!mid) return;
      const was = mid;
      mid = undefined;
      inside = undefined;
      d.removeEventListener('keydown', esc);
      was.style.pointerEvents = 'none';
      was.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 520, fill: 'forwards' }).finished.then(() => was.remove());
    };
    const esc = (e) => e.key === 'Escape' && shut();
    mid.addEventListener('click', shut);
    d.addEventListener('keydown', esc);
    return { first, big, last, shut };
  }
  const pop = (e) => !still && e.animate([{ opacity: 0, transform: 'scale(1.35)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: OUT });
  function greet(p = page()) {
    kept(localStorage, GREETED, String(YEAR));
    p.first.textContent = 'Welcome to';
    p.big.textContent = YEAR;
    p.last.textContent = 'Happy New Year, Noosa.';
    pop(p.big);
    [0, 1, 2].forEach((i) => setTimeout(() => inside && show(), i * 5000));
    setTimeout(p.shut, 18000);
  }
  function count() {
    const p = page();
    p.first.textContent = `Noosa, counting down to ${YEAR}`;
    const next = () => {
      if (!mid) return;
      const left = Math.ceil((MIDNIGHT - Date.now()) / 1000);
      if (left <= 0) return greet(p);
      p.big.textContent = left;
      pop(p.big);
      setTimeout(next, MIDNIGHT - Date.now() - (left - 1) * 1000 + 5);
    };
    next();
  }
  let timer;
  const arm = () => {
    clearTimeout(timer);
    if (mid || d.hidden) return;
    const left = MIDNIGHT - Date.now();
    if (left > 0) timer = setTimeout(count, Math.max(0, left - 10000));
    else if (left > -864e5 && kept(localStorage, GREETED) !== String(YEAR)) timer = setTimeout(greet, 900);
  };
  d.addEventListener('visibilitychange', arm);
  arm();

  // ---------------------------------------------------------------- the local, dressed up

  const T = { side: 68, afterMs: 5000, againMs: 48e4, most: 520, cycle: 860, stride: 46 };
  function turkey() {
    if (!on() || mid) return;
    kept(sessionStorage, 'noosa-turkey', String(Date.now()));
    const strip = el('div', 'tky');
    strip.setAttribute('aria-hidden', 'true');
    const b = el('button');
    b.type = 'button';
    b.tabIndex = -1;
    const img = el('img');
    img.alt = '';
    b.append(img);
    strip.append(b);
    const way = Math.min(innerWidth - T.side - 48, T.most);
    b.style.right = `${Math.max(24, (innerWidth - 1200) / 2)}px`;
    img.style.transform = `translateX(${-12 * T.side}px)`;
    b.addEventListener('click', () => {
      const r = b.getBoundingClientRect();
      burst(r.left + r.width / 2, r.top - 40, { side: 200, deep: true });
      if (!still) img.animate([{ translate: '0 0' }, { translate: '0 -14px', offset: 0.35, easing: 'ease-in' }, { translate: '0 0' }], { duration: 380, easing: 'ease-out' });
    });
    img.onload = async () => {
      d.body.append(strip);
      const low = 'translateY(72px)';
      const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
      try {
        if (still) {
          await b.animate([{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.9 }, { opacity: 0 }], 6000).finished;
        } else {
          await b.animate([{ transform: low }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(0.3, 1.4, 0.5, 1)' }).finished;
          await wait(900);
          const steps = img.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${-12 * T.side}px)` }], { duration: T.cycle, iterations: Infinity, easing: 'steps(12)' });
          await b.animate([{ transform: 'none' }, { transform: `translateX(${-way}px)` }], { duration: (way / T.stride) * T.cycle, fill: 'forwards' }).finished;
          steps.cancel();
          await wait(900);
          await b.animate([{ transform: `translateX(${-way}px)` }, { transform: `translateX(${-way}px) ${low}` }], { duration: 420, easing: 'ease-in', fill: 'forwards' }).finished;
        }
      } finally {
        strip.remove();
        out();
      }
    };
    img.onerror = () => strip.remove();
    img.src = N.at('img/new-year/turkey-walk.webp');
  }
  function out() {
    // Not over the map, where the foot of the window has its own buttons.
    if (/^\/map\//.test(location.pathname)) return;
    setTimeout(turkey, Math.max(T.afterMs, Number(kept(sessionStorage, 'noosa-turkey') || 0) + T.againMs - Date.now()));
  }
  if (on()) out();
})();
