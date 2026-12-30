// New Year's Eve on the home page (Sam, 29 Dec 2026): all of 31 December and till 5am on the 1st
// (and the day before, worded for tomorrow: Sam, 30 Dec 2026) the top photo is the river at dusk with fireworks drawn over it, a countdown and the next show.
// index.html only fetches this file on the day. The words and rules are the app's
// (src/lib/newYear.ts), and the drawing is its Fireworks.tsx, in white, blush and lilac here (no
// yellow on the site). Reduce Motion: two hang still in the sky.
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
      sky?.remove();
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

  const PHOTO = { ratio: 2048 / 1357, waterline: 0.395 };
  const LOOP = 11000;
  const RISE = 900, OPEN = 1500, FADE = 1700;
  const BLUSH = ['#F59A8F', '#FFD0C8'], LILAC = ['#BBA4F2', '#DCCFFF'], WHITE = ['#F4F7F7', '#FFFFFF'], SEA = ['#9FD6CD', '#DDF3EF'];
  const BURSTS = [
    { at: 0, x: 0.3, y: 0.56, size: 1, tint: WHITE, still: true },
    { at: 0.17, x: 0.74, y: 0.48, size: 0.82, tint: BLUSH, still: true },
    { at: 0.32, x: 0.5, y: 0.54, size: 0.66, willow: true, tint: LILAC },
    { at: 0.46, x: 0.18, y: 0.5, size: 0.7, willow: true, tint: SEA },
    { at: 0.52, x: 0.82, y: 0.52, size: 0.94, willow: true, tint: WHITE },
    { at: 0.62, x: 0.46, y: 0.54, size: 1.06, tint: LILAC },
  ];
  const GLINTS = [[4, 9, 0, 0.8], [14, 17, 3, 0.75], [26, 12, -6, 0.65], [38, 22, 2, 0.55], [52, 13, 7, 0.45], [66, 18, -4, 0.36], [84, 10, 4, 0.26], [104, 13, -2, 0.18], [126, 7, 2, 0.1]];
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wobble = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

  function shape(b, seed) {
    const drop = b.willow ? 26 : 7;
    let trails = '';
    let tips = '';
    const ring = (count, reach, turn, spark) => {
      for (let i = 0; i < count; i++) {
        const a = ((i + turn) / count) * Math.PI * 2 + (wobble(i + seed) - 0.5) * 0.1;
        const far = reach * (0.86 + wobble(i * 3 + seed) * 0.14);
        const x = (100 + Math.cos(a) * far).toFixed(1);
        const y = (100 + Math.sin(a) * far * 0.94 + drop).toFixed(1);
        trails += `M100 100Q${(100 + Math.cos(a) * far * 0.6).toFixed(1)} ${(100 + Math.sin(a) * far * 0.6).toFixed(1)} ${x} ${y}`;
        tips += `<circle cx="${x}" cy="${y}" r="${(spark * (0.7 + wobble(i * 7 + seed) * 0.6)).toFixed(2)}" fill="${i % 3 ? b.tint[0] : b.tint[1]}"/>`;
      }
    };
    ring(b.willow ? 22 : 26, 72, 0, 1.4);
    if (!b.willow) ring(14, 44, 0.5, 1.1);
    return { trails, tips };
  }

  let sky;
  function draw() {
    if (at() === undefined) return;
    const w = hero.clientWidth;
    const h = hero.clientHeight;
    const next = document.createElement('div');
    next.className = 'nye-sky';
    next.setAttribute('aria-hidden', 'true');
    const water = h / 2 + (PHOTO.waterline - 0.5) * Math.max(h, w / PHOTO.ratio);
    // The menu sits over the top of the photo, so the sky starts under it.
    const top = 70;
    const deep = water - top;
    if (deep < 80) return;
    const pieces = [];
    BURSTS.forEach((b, i) => {
      if (still && !b.still) return;
      const side = Math.min(w * 0.52, deep * 1.08) * b.size;
      const x = w * (w >= 900 ? 0.36 + b.x * 0.62 : b.x); // clear of the words on a wide screen
      const y = top + deep * b.y;
      const glint = side * 0.5;
      const { trails, tips } = shape(b, i + 1);
      const [tint, core] = b.tint;
      const box = document.createElement('div');
      box.style.cssText = `left:${x - side / 2}px;top:${y - side / 2}px;width:${side}px;height:${side}px;${still ? 'opacity:.8' : 'opacity:0'}`;
      box.innerHTML = `<svg viewBox="0 0 200 200"><defs><radialGradient id="nt${i}" gradientUnits="userSpaceOnUse" cx="100" cy="100" r="84"><stop offset=".08" stop-color="${core}" stop-opacity="0"/><stop offset=".45" stop-color="${core}" stop-opacity=".55"/><stop offset="1" stop-color="${tint}"/></radialGradient><radialGradient id="ng${i}"><stop offset="0" stop-color="${tint}" stop-opacity=".3"/><stop offset=".5" stop-color="${tint}" stop-opacity=".1"/><stop offset="1" stop-color="${tint}" stop-opacity="0"/></radialGradient></defs><g><circle cx="100" cy="100" r="100" fill="url(#ng${i})"/><path d="${trails}" stroke="url(#nt${i})" stroke-width="1" stroke-linecap="round" fill="none"/></g>${tips}</svg>`;
      const lit = document.createElement('div');
      lit.style.cssText = `left:${x - glint / 2}px;top:${water + 8}px;width:${glint}px;height:${glint * 1.5}px;${still ? 'opacity:.5' : 'opacity:0'}`;
      lit.innerHTML = `<svg viewBox="0 0 100 150">${GLINTS.map(([gy, half, dx, o]) => `<path d="M${50 + dx - half} ${gy}h${half * 2}" stroke="${tint}" stroke-opacity="${o}" stroke-width="2" stroke-linecap="round"/>`).join('')}</svg>`;
      next.append(box, lit);
      if (still) return;
      const spark = document.createElement('i');
      spark.style.cssText = `left:${x - 2}px;top:${y - 2}px;background:${tint};opacity:0`;
      next.append(spark);
      const up = b.at, open = up + RISE / LOOP, full = open + OPEN / LOOP, gone = full + FADE / LOOP;
      const out = 'cubic-bezier(0.12, 0.7, 0.2, 1)';
      const E = 0.0005;
      pieces.push(
        [spark, [{ offset: 0, opacity: 0, transform: `translateY(${water - y}px)` }, { offset: up + E, opacity: 0.9, transform: `translateY(${water - y}px)`, easing: 'cubic-bezier(0.2, 0.6, 0.4, 1)' }, { offset: open, opacity: 0.6, transform: 'none' }, { offset: open + E, opacity: 0, transform: 'none' }, { offset: 1, opacity: 0 }]],
        [box, [{ offset: 0, opacity: 0, transform: 'scale(.12)' }, { offset: open, opacity: 0, transform: 'scale(.12)' }, { offset: open + E, opacity: 1, transform: 'scale(.12)', easing: out }, { offset: full, opacity: 0.88, transform: `translateY(${side * 0.02}px) scale(1)` }, { offset: gone, opacity: 0, transform: `translateY(${side * 0.09}px) scale(1)` }, { offset: 1, opacity: 0, transform: `translateY(${side * 0.09}px) scale(1)` }]],
        [box.querySelector('g'), [{ offset: 0, opacity: 1 }, { offset: full - 0.04, opacity: 0.9 }, { offset: full + (gone - full) * 0.55, opacity: 0 }, { offset: 1, opacity: 0 }]],
        [lit, [{ offset: 0, opacity: 0 }, { offset: open, opacity: 0 }, { offset: open + 0.017, opacity: 1 }, { offset: full, opacity: 0.7 }, { offset: gone, opacity: 0 }, { offset: 1, opacity: 0 }]],
      );
    });
    if (sky) sky.replaceWith(next);
    else hero.querySelector('.fade-top').before(next);
    sky = next;
    runs = pieces.map(([el, frames]) => el.animate(frames, { duration: LOOP, iterations: Infinity }));
    if (!seen) runs.forEach((r) => r.pause());
  }
  // Nothing runs while the header's off the screen.
  let runs = [];
  let seen = true;
  new IntersectionObserver(([e]) => {
    seen = e.isIntersecting;
    runs.forEach((r) => (seen ? r.play() : r.pause()));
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
