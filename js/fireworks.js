// Fireworks that behave like the real thing (Sam, 30 Dec 2026: "Make the fireworks better than
// that"). A shell of stars bursts in the round, slows in the air, falls, and burns out, each star
// leaving a trail and glittering dust. js/new-year.js (the front page's river) and js/party.js (the
// ones you set off) draw with it, live; the app's scripts/fireworks/bake.sh runs this same file to
// make its picture strips, so both look alike: change it here and bake them again.
// Everything is worked out from the time alone, so any moment can be drawn by itself.
// No yellow on the website: `gold` is only for the app.
(() => {
  if (window.NoosaFireworks) return;
  const rnd = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
  const clamp = (x) => Math.max(0, Math.min(1, x));
  const mix = (a, b, x) => a.map((v, i) => Math.round(v + (b[i] - v) * x));
  const css = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

  // hot: as it opens. main: the stars. late: as they cool. dust: the glitter. pip: the inner shell.
  const TINTS = {
    gold: { hot: [255, 250, 232], main: [255, 200, 96], late: [240, 124, 44], dust: [255, 226, 168], pip: [255, 250, 235] },
    silver: { hot: [255, 255, 255], main: [226, 234, 248], late: [168, 176, 214], dust: [255, 246, 240], pip: [255, 255, 255] },
    rose: { hot: [255, 240, 234], main: [255, 84, 104], late: [226, 40, 96], dust: [255, 214, 206], pip: [255, 244, 236] },
    violet: { hot: [246, 240, 255], main: [142, 88, 255], late: [92, 52, 232], dust: [226, 212, 255], pip: [255, 120, 190] },
    sea: { hot: [244, 255, 255], main: [48, 196, 220], late: [24, 120, 196], dust: [206, 246, 246], pip: [255, 255, 255] },
    // For pale pages, where light colours vanish.
    deepRose: { hot: [226, 96, 84], main: [208, 62, 74], late: [160, 40, 84], dust: [222, 120, 100], pip: [118, 84, 200] },
    deepSea: { hot: [60, 134, 160], main: [32, 112, 142], late: [40, 70, 140], dust: [70, 150, 170], pip: [208, 72, 84] },
    deepViolet: { hot: [132, 100, 214], main: [108, 74, 200], late: [70, 48, 160], dust: [150, 120, 220], pip: [208, 72, 84] },
  };
  // stars; k: how hard the air slows them; fall: how fast they drop; tail: seconds of trail; dust per star; life: seconds.
  const KINDS = {
    chrys: { stars: 150, k: 3.1, fall: 0.17, tail: 0.55, dust: 13, life: 2.6, width: 1, head: 1 },
    peony: { stars: 130, k: 3.6, fall: 0.15, tail: 0.2, dust: 6, life: 2.4, width: 1.15, head: 1.7, pip: 46 },
    willow: { stars: 92, k: 2.5, fall: 0.36, tail: 1.15, dust: 26, life: 3.5, width: 0.95, head: 0.8 },
    cross: { stars: 20, k: 3, fall: 0.17, tail: 0.42, dust: 14, life: 2.5, width: 1.5, head: 1.7, split: 0.5 },
  };
  const REACH = 0.76; // the shell's radius, of the box's half

  /** One firework: `kind` and `tint` by name. */
  function make(kind, tint, seed = 1) {
    const K = KINDS[kind];
    const stars = [];
    const shell = (n, reach, colour) => {
      for (let i = 0; i < n; i++) {
        // Even over a ball, a little uneven, seen from the side.
        const z = 1 - (2 * (i + 0.5)) / n;
        const a = i * 2.39996 + seed * 1.7 + (rnd(i + seed * 31) - 0.5) * 0.35;
        const r = Math.sqrt(1 - z * z);
        const far = reach * (0.92 + rnd(i * 3 + seed) * 0.12);
        const s = { x: Math.cos(a) * r * far, y: (z * 0.96 + Math.sin(a) * r * 0.26) * far, life: 0.74 + rnd(i * 5 + seed) * 0.26, id: i + seed * 97, colour };
        stars.push(s);
      }
    };
    shell(K.stars, REACH, 0);
    if (K.pip) shell(K.pip, REACH * 0.45, 1);
    if (K.split) {
      const first = stars.splice(0);
      for (const s of first) for (let q = 0; q < 4; q++) stars.push({ ...s, id: s.id * 4 + q, q, arm: q * (Math.PI / 2) + 0.785 + rnd(s.id) * 0.6 });
    }
    return { K, C: TINTS[tint], kind, stars, seed, life: K.life };
  }

  function where(b, s, t) {
    const { K } = b;
    const e = 1 - Math.exp(-K.k * t);
    let x = s.x * e;
    let y = s.y * e + K.fall * (t - e / K.k);
    if (K.split && t > K.split) {
      const u = 1 - Math.exp(-4.2 * (t - K.split));
      x += Math.cos(s.arm) * 0.25 * u;
      y += Math.sin(s.arm) * 0.25 * u;
    }
    return [x, y];
  }

  const soft = new Map(); // a soft round light in each colour, drawn once
  function light(c) {
    const key = c.join();
    let made = soft.get(key);
    if (!made) {
      made = document.createElement('canvas');
      made.width = made.height = 64;
      const g = made.getContext('2d');
      const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      r.addColorStop(0, css(mix(c, [255, 255, 255], 0.35), 1));
      r.addColorStop(0.16, css(c, 0.85));
      r.addColorStop(0.42, css(c, 0.2));
      r.addColorStop(1, css(c, 0));
      g.fillStyle = r;
      g.fillRect(0, 0, 64, 64);
      soft.set(key, made);
    }
    return made;
  }

  const SEGS = 7;
  /**
   * Draws it `t` seconds after it opened, its middle at cx, cy and its box `half` pixels each way.
   * `add` false: laid on as ink, for a pale page. `lit` false: without the light it throws on the
   * sky (the app lays that on itself). Says whether there's anything left to see.
   */
  function paint(g, b, cx, cy, half, t, add = true, lit = true) {
    if (t < 0 || t > b.life) return t <= b.life;
    const { K, C, stars } = b;
    const age = t / b.life;
    g.save();
    g.globalCompositeOperation = add ? 'lighter' : 'source-over';
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const px = Math.max(0.55, half / 170); // a hair of light, at any size

    // The sky round it lights up, quick then slow.
    const glow = (add ? 0.5 : 0.16) * Math.exp(-t * 2.4) + (add ? 0.1 : 0.05) * clamp(1 - age * 1.3);
    if (lit && glow > 0.01) {
      const r = g.createRadialGradient(cx, cy, 0, cx, cy, half);
      r.addColorStop(0, css(C.main, glow));
      r.addColorStop(0.45, css(C.main, glow * 0.36));
      r.addColorStop(1, css(C.main, 0));
      g.fillStyle = r;
      g.fillRect(cx - half, cy - half, half * 2, half * 2);
    }
    if (lit && t < 0.22) {
      const f = 1 - t / 0.22;
      const size = half * (0.34 + 0.5 * f);
      g.globalAlpha = f * f * (add ? 1 : 0.5);
      g.drawImage(light(C.hot), cx - size, cy - size, size * 2, size * 2);
      g.globalAlpha = 1;
    }

    const cool = clamp((age - 0.34) / 0.5);
    const body = t < 0.26 ? mix(C.hot, C.main, t / 0.26) : mix(C.main, C.late, cool);
    const heads = [body, t < 0.26 ? C.hot : mix(C.pip, C.late, cool * 0.6)];
    const beat = Math.floor(t * 17);
    const live = [];
    for (const s of stars) {
      const left = s.life - age;
      if (left <= 0) continue;
      // They sputter before they go out.
      const spit = left < 0.2 && rnd(s.id * 1.3 + beat) > left / 0.2 + 0.25 ? 0.12 : 1;
      live.push([s, clamp(left / 0.22) * spit]);
    }

    // Trails: brightest at the star, thinning out behind.
    const tail = Math.min(K.tail, t);
    const paths = new Map(); // by brightness, so there are only a few strokes
    for (const [s, on] of live) {
      if (K.split && s.q && t < K.split) continue;
      let from = where(b, s, t);
      for (let j = 0; j < SEGS; j++) {
        const to = where(b, s, t - (tail * (j + 1)) / SEGS);
        const bright = Math.ceil(on * 4);
        const key = `${s.colour}|${j}|${bright}`;
        let p = paths.get(key);
        if (!p) paths.set(key, (p = new Path2D()));
        p.moveTo(cx + from[0] * half, cy + from[1] * half);
        p.lineTo(cx + to[0] * half, cy + to[1] * half);
        from = to;
      }
    }
    for (const [key, p] of paths) {
      const [c, j, bright] = key.split('|').map(Number);
      const back = 1 - j / SEGS;
      const a = (bright / 4) * (0.1 + 0.8 * back ** 1.7) * (add ? 0.85 : 0.95);
      const tone = mix(j < 2 ? heads[c] : body, C.late, (j / SEGS) * 0.7);
      if (add && !plain && j < 4) {
        // A wider, fainter pass: the light spilling round it.
        g.strokeStyle = css(tone, a * 0.16);
        g.lineWidth = px * K.width * 5 * back;
        g.stroke(p);
      }
      g.strokeStyle = css(tone, a);
      g.lineWidth = px * K.width * (0.6 + back * 0.9);
      g.stroke(p);
    }

    // Glitter: dust left hanging where each star has been, winking as it falls.
    const dust = [new Path2D(), new Path2D()];
    for (const s of stars) {
      if (K.split && s.q && t < K.split) continue;
      for (let m = 0; m < K.dust; m += plain ? 2 : 1) {
        const born = 0.12 + ((m + rnd(s.id * 7 + m)) / K.dust) * b.life * s.life * 0.86;
        const old = t - born;
        const lasts = 0.4 + rnd(s.id + m * 13) * 0.7;
        if (old < 0 || old > lasts) continue;
        const wink = rnd(s.id * 3.7 + m * 5 + Math.floor(t * 20) * 1.9);
        if (wink < 0.42 + 0.4 * (old / lasts)) continue;
        const [x, y] = where(b, s, born);
        const sx = cx + (x + (rnd(s.id + m) - 0.5) * 0.035) * half;
        const sy = cy + (y + old * 0.07 + (rnd(s.id * 2 + m) - 0.5) * 0.03) * half;
        const r = px * (0.6 + rnd(s.id * 9 + m) * 0.85);
        const p = dust[wink > 0.82 ? 1 : 0];
        p.moveTo(sx + r, sy);
        p.arc(sx, sy, r, 0, 6.283);
      }
    }
    g.fillStyle = css(mix(C.dust, C.late, cool * 0.5), 0.6);
    g.fill(dust[0]);
    g.fillStyle = css(add ? [255, 255, 255] : C.dust, 0.95);
    g.fill(dust[1]);

    // The stars themselves.
    for (const [s, on] of live) {
      if (K.split && s.q && t < K.split) continue;
      const [x, y] = where(b, s, t);
      const size = px * 3.6 * K.head * (0.8 + rnd(s.id * 11) * 0.5) * (1 - cool * 0.5);
      g.globalAlpha = on * (add ? 0.95 : 0.9);
      g.drawImage(light(heads[s.colour]), cx + x * half - size, cy + y * half - size, size * 2, size * 2);
    }
    if (K.split && t > K.split && t < K.split + 0.14) {
      const f = 1 - (t - K.split) / 0.14;
      for (const s of stars) if (!s.q) {
        const [x, y] = where(b, s, K.split);
        const size = px * 15 * f;
        g.globalAlpha = f;
        g.drawImage(light(C.hot), cx + x * half - size, cy + y * half - size, size * 2, size * 2);
      }
    }
    g.restore();
    return true;
  }

  /** The shell on its way up: a bright head at x, y and `tall` pixels of the sparks it sheds. */
  function comet(g, x, y, tall, bright, t, add = true) {
    const c = add ? [255, 232, 210] : [190, 92, 80];
    const wide = tall / 42;
    g.save();
    g.globalCompositeOperation = add ? 'lighter' : 'source-over';
    const tail = g.createLinearGradient(0, y, 0, y + tall);
    tail.addColorStop(0, css(c, 0.8 * bright));
    tail.addColorStop(0.3, css(c, 0.32 * bright));
    tail.addColorStop(1, css(c, 0));
    g.fillStyle = tail;
    g.beginPath();
    g.moveTo(x - wide, y);
    g.lineTo(x + wide, y);
    g.lineTo(x, y + tall);
    g.fill();
    g.fillStyle = css(c, 0.7 * bright);
    g.beginPath();
    const beat = Math.floor(t * 24);
    for (let i = 0; i < 16; i++) {
      const down = rnd(i * 3 + beat) ** 1.4;
      const sx = x + (rnd(i * 5 + beat) - 0.5) * wide * (2 + down * 10);
      const r = wide * 0.45 * (1.1 - down);
      g.moveTo(sx + r, y + down * tall);
      g.arc(sx, y + down * tall, r, 0, 6.283);
    }
    g.fill();
    g.globalAlpha = bright;
    const head = wide * 4.4;
    g.drawImage(light(c), x - head, y - head, head * 2, head * 2);
    g.restore();
  }

  let plain = false; // a device that can't keep up: no spill of light round the trails, less glitter
  /** How sharp to draw: as sharp as the screen (at most twice), softer where frames come slowly. */
  function sharpness() {
    const s = { k: Math.min(2, window.devicePixelRatio || 1) };
    let last = 0;
    let gap = 16;
    /** Tell it when each frame is drawn (ms). True: it has just gone softer. */
    s.frame = (now) => {
      const took = now - last;
      last = now;
      if (took > 250) return false; // it had stopped for a while
      gap = gap * 0.92 + took * 0.08;
      if (gap < 27 || (plain && s.k <= 1)) return false;
      plain = true;
      s.k = Math.max(1, s.k * 0.7);
      gap = 16;
      return true;
    };
    return s;
  }

  window.NoosaFireworks = { comet, sharpness, make, paint, light, TINTS, KINDS };
})();
