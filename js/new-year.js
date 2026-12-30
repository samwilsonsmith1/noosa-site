// New Year's Eve on the home page (Sam, 29 Dec 2026): all of 31 December and till 5am on the 1st
// (and the day before, worded for tomorrow: Sam, 30 Dec 2026) the top photo is the river at dusk with fireworks drawn over it, a countdown and the next show.
// index.html only fetches this file on the day. The words and rules are the app's
// (src/lib/newYear.ts), and the display is its Fireworks.tsx, with silver for its gold (no yellow
// on the site), drawn live by js/fireworks.js, which index.html fetches first. Reduce Motion: three
// hang still in the sky.
(() => {
  const hero = document.getElementById('hero');
  const data = document.getElementById('nye-data');
  if (!hero || !data) return;
  const { nye, shows } = JSON.parse(data.textContent);
  const year = Number(nye.slice(0, 4)) + 1;
  const DAY = 1440;
  const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  /** Minutes since the 31st began in Noosa (under nought the day before), or nothing outside that. */
  const at = () => {
    const m = Math.floor((Date.now() + 36e6 - Date.parse(`${nye}T00:00:00Z`)) / 6e4);
    return m >= -DAY && m < DAY + 300 ? m : undefined;
  };
  const clock = (m) => {
    if (m === DAY) return 'at midnight';
    const h = Math.floor(m / 60);
    return `${h % 12 || 12}${m % 60 ? `:${String(m % 60).padStart(2, '0')}` : ''}${h < 12 ? 'am' : 'pm'}`;
  };

  // ---------------------------------------------------------------- the words

  function countdown(m) {
    const left = DAY - m;
    const h = Math.floor(left / 60);
    const min = left % 60;
    if (h >= 6) return `${h} hours to ${year}`;
    if (h > 0) return `${h} hr${min ? ` ${min} min` : ''} to ${year}`;
    return `${min} ${min === 1 ? 'minute' : 'minutes'} to ${year}`;
  }
  function line(m) {
    if (m >= DAY) return 'Happy New Year, Noosa.';
    if (m < 0) return 'New Year’s Eve is tomorrow. Fireworks from 8:30.';
    const down = window.Noosa ? Math.round(window.Noosa.sun(nye).set) : undefined;
    if (down && m >= down - 75 && m < down) return `The last sunset of ${year - 1}, at ${clock(down)}.`;
    if (m < 720) return `The last day of ${year - 1}. Fireworks tonight from 8:30.`;
    if (m < 1020) return 'Fireworks tonight from 8:30 till midnight. Pick your spot.';
    const next = shows.find((s) => m < mins(s.time) + 5);
    if (!next) return 'Happy New Year, Noosa.';
    if (m >= mins(next.time)) return `Fireworks about now, ${next.look}.`;
    return `Next fireworks ${clock(mins(next.time))}, ${next.look}.`;
  }

  const h1 = hero.querySelector('h1');
  const say = hero.querySelector('.say');
  const was = { h1: h1.textContent, say: say.textContent };
  const go = document.createElement('a');
  go.className = 'nye-go';
  go.href = 'new-years-eve/';
  const eyebrow = document.createElement('p');
  eyebrow.className = 'nye-count';
  h1.before(eyebrow);
  say.after(go);

  function words() {
    const m = at();
    if (m === undefined) {
      // The night's over with the page still open: back to the everyday header.
      hero.classList.remove('nye', 'nye-in');
      h1.textContent = was.h1;
      say.textContent = was.say;
      eyebrow.remove();
      go.remove();
      sky.remove();
      play();
      clearInterval(timer);
      return;
    }
    const set = (el, text) => { if (el.textContent !== text) el.textContent = text; };
    set(eyebrow, m >= DAY ? `Welcome to ${year}` : countdown(m));
    set(h1, line(m));
    set(say, m >= DAY ? 'Public buses are free till 5:30am, and the 626 and 627 run till after 2am.' : 'Fireworks, live music, dinners and the buses home, all on one page.');
    set(go, m >= DAY ? 'Getting home' : m < 1020 ? 'New Year’s Eve in Noosa' : 'What’s on tonight');
    go.href = m >= DAY ? 'new-years-eve/#travel' : 'new-years-eve/';
  }

  // ---------------------------------------------------------------- the fireworks

  const F = window.NoosaFireworks;
  const PHOTO = { ratio: 2048 / 1357, waterline: 0.395 };
  const LOOP = 14, RISE = 0.9; // seconds
  // When each goes up, across the photo, down the sky, size. `still` ones hang there with Reduce Motion.
  const SHELLS = [
    { at: 0, x: 0.36, y: 0.5, size: 1, kind: 'willow', tint: 'silver', still: true },
    { at: 1.1, x: 0.76, y: 0.42, size: 0.78, kind: 'chrys', tint: 'violet', still: true },
    { at: 2.3, x: 0.2, y: 0.56, size: 0.6, kind: 'peony', tint: 'rose', still: true },
    { at: 3.6, x: 0.58, y: 0.46, size: 0.86, kind: 'cross', tint: 'sea' },
    { at: 4.9, x: 0.26, y: 0.44, size: 0.84, kind: 'chrys', tint: 'violet' },
    { at: 5.5, x: 0.8, y: 0.54, size: 0.66, kind: 'peony', tint: 'rose' },
    { at: 6.9, x: 0.5, y: 0.42, size: 0.92, kind: 'peony', tint: 'rose' },
    { at: 8.1, x: 0.16, y: 0.5, size: 0.72, kind: 'cross', tint: 'sea' },
    { at: 8.7, x: 0.82, y: 0.46, size: 0.9, kind: 'willow', tint: 'silver' },
    { at: 9.4, x: 0.46, y: 0.46, size: 1.12, kind: 'willow', tint: 'silver' },
  ].map((b, i) => ({ ...b, made: F.make(b.kind, b.tint, i + 1) }));
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const HELD = 0.85; // the moment they hang at, wide open

  const sky = document.createElement('canvas');
  sky.className = 'nye-sky';
  sky.setAttribute('aria-hidden', 'true');
  const g = sky.getContext('2d');
  // A small copy of the sky, stretched back out in ripples: its softness is the water's.
  const small = document.createElement('canvas');
  const sg = small.getContext('2d');
  const SMALL = 7;
  const sharp = F.sharpness();
  let size; // { w, water, reach, top, side }

  function measure() {
    const w = hero.clientWidth;
    const h = hero.clientHeight;
    const water = h / 2 + (PHOTO.waterline - 0.5) * Math.max(h, w / PHOTO.ratio);
    // The menu sits over the top of the photo, so the sky starts under it.
    const top = 62;
    const deep = water - top;
    if (deep < 80) return void (size = undefined);
    const tall = Math.min(h, water + deep * 1.15);
    size = { w, water, tall, top, deep, side: Math.min(w * 0.86, deep * 1.3) };
    sky.style.height = `${tall}px`;
    sky.width = Math.round(w * sharp.k);
    sky.height = Math.round(tall * sharp.k);
    small.width = Math.ceil(w / SMALL);
    small.height = Math.ceil(water / SMALL);
  }

  function frame(t) {
    const { w, water, tall, top, deep, side } = size;
    g.setTransform(sharp.k, 0, 0, sharp.k, 0, 0);
    g.clearRect(0, 0, w, tall);
    let any = false;
    for (const b of SHELLS) {
      if (still && !b.still) continue;
      const since = still ? RISE + HELD : t - b.at;
      if (since < 0 || since > RISE + b.made.life) continue;
      const x = w * (w >= 900 ? 0.36 + b.x * 0.62 : b.x); // clear of the words on a wide screen
      const y = top + deep * b.y;
      any = true;
      if (since < RISE) {
        const left = (1 - since / RISE) ** 2.4;
        const at = y + (water - y) * left;
        g.save();
        g.beginPath();
        g.rect(0, 0, w, water); // the hills hide where it starts
        g.clip();
        F.comet(g, x, at, Math.min(110, deep * 0.4) * (0.4 + left * 0.6), Math.min(1, since * 8) * (1 - (since / RISE) ** 6 * 0.6), t);
        g.restore();
      } else F.paint(g, b.made, x, y, (side * b.size * 0.88) / 2, since - RISE);
    }
    if (!any) return;
    sg.clearRect(0, 0, small.width, small.height);
    sg.drawImage(sky, 0, 0, w * sharp.k, water * sharp.k, 0, 0, small.width, small.height);
    g.save();
    g.globalCompositeOperation = 'lighter';
    const STEP = 3;
    for (let y = 0; y < tall - water; y += STEP) {
      const far = y / (tall - water);
      const from = small.height * (1 - far * 0.98) - 1; // upside down, squashed a touch
      if (from < 0) break;
      const ripple = Math.sin(y * (0.5 - far * 0.26) + t * 6) * 0.5 + Math.sin(y * 0.21 - t * 4.3 + 2) * 0.5;
      const a = Math.max(0, 0.5 + ripple * 0.62) * (1 - far) ** 0.8;
      if (a < 0.02) continue;
      const off = Math.sin(y * 0.33 + t * 7) * (2 + far * 11);
      g.globalAlpha = Math.min(1, a);
      g.drawImage(small, 0, from, small.width, 1, off, water + 2 + y, w, STEP);
      // Once more where no words sit on it.
      if (w >= 900) g.drawImage(small, 0, from, small.width, 1, off * 0.6, water + 2 + y, w, STEP);
    }
    g.restore();
  }

  // Nothing runs while the header's off the screen.
  let going = 0;
  let seen = true;
  let began = performance.now();
  let away = 0;
  function run(now) {
    going = requestAnimationFrame(run);
    if (!size) return;
    frame(Math.max(0, (now - began) / 1000) % LOOP);
    if (sharp.frame(now)) measure();
  }
  function play() {
    const should = seen && !still && sky.isConnected;
    if (should && !going) {
      if (away) began += performance.now() - away;
      going = requestAnimationFrame(run);
    } else if (!should && going) {
      cancelAnimationFrame(going);
      going = 0;
      away = performance.now();
    }
  }
  function draw() {
    if (at() === undefined) return;
    if (!sky.isConnected) hero.querySelector('.fade-top').before(sky);
    measure();
    if (still && size) frame(0);
    play();
  }
  new IntersectionObserver(([e]) => {
    seen = e.isIntersecting;
    play();
  }).observe(hero);

  let timer;
  timer = setInterval(words, 15000);
  words();
  draw();
  hero.classList.add('nye-in');
  if (!window.Noosa) window.addEventListener('load', words, { once: true });
  let wait;
  let last = hero.clientWidth;
  window.addEventListener('resize', () => {
    if (hero.clientWidth === last) return; // a phone's address bar coming and going
    clearTimeout(wait);
    wait = setTimeout(() => { last = hero.clientWidth; draw(); }, 200);
  });
})();
