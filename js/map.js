// The map at /map/: drawn here, from our own copy of OpenStreetMap's data (map/noosa.json, made by
// scripts/map/), so it needs no map service, no key and no one else's server. The ground is a
// canvas; the pins are real buttons on top of it.
(() => {
  const N = window.Noosa;
  const box = document.getElementById('map');
  if (!N || !box) return;
  const { $, $$, el } = N;
  const page = $('.mp');
  const canvas = $('canvas', box);
  const ctx = canvas.getContext('2d');
  const layer = $('.pins', box);

  // The app's own map colours.
  const C = {
    land: '#F1F4F1', park: '#D3E3CC', forest: '#E1EADC', green: '#E3ECDD', sand: '#ECEAE1', water: '#BFDDE8',
    waterWord: '#3F6F82', road: '#FFFFFF', edge: '#DCE3E5', word: '#5F6E76', town: '#1F2D35', parkWord: '#4F6E4C', track: '#8FA88C', walk: '#5F7F5C',
  };
  const KIND = {
    eat: { c: '#A9623F', name: 'Eat and drink' },
    beaches: { c: '#3F7E95' },
    walks: { c: '#5F7F5C' },
    'things-to-do': { c: '#A65F7A' },
    stays: { c: '#85725D' },
    'whats-on': { c: '#8A6E2F' },
  };
  const ICON = {
    bars: '<path d="M6 4h12l-6 8-6-8zM12 12v7M8 21h8"/>',
    beaches: '<path d="M2 10c2.5 0 2.5-2.5 5-2.5s2.5 2.5 5 2.5 2.5-2.5 5-2.5 2.5 2.5 5 2.5M2 16c2.5 0 2.5-2.5 5-2.5s2.5 2.5 5 2.5 2.5-2.5 5-2.5 2.5 2.5 5 2.5"/>',
    cafes: '<path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9zM17 11h1.5a2.5 2.5 0 0 1 0 5H17M8 3v3M12 3v3"/>',
    restaurants: '<path d="M7 3v18M5 3v5a2 2 0 0 0 4 0V3M17 21V3c-2 0-3 2-3 6s1 4 3 4"/>',
    stays: '<path d="M3 19V7M3 15h18v4M21 15v-2a3 3 0 0 0-3-3h-7v5"/>',
    'things-to-do': '<path d="M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM15.5 8.5l-2 5-5 2 2-5 5-2z"/>',
    walks: '<path d="M3 20l6-10 4 6 3-4 5 8H3z"/>',
    'whats-on': '<path d="M4 5h16v15H4zM4 10h16M9 3v4M15 3v4"/>',
  };
  const svg = (inside, size = 18) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inside}</svg>`;
  const EAT = ['restaurants', 'cafes', 'bars'];
  const kindOf = (p) => (EAT.includes(p.c) ? 'eat' : p.c);
  const colour = (p) => (KIND[kindOf(p)] || KIND.eat).c;

  // ---------------------------------------------------------------- where things are

  // The map's own grid: two metres (Mercator) a step, from its top left corner.
  let G; // map/noosa.json's frame: { w, h, west, north, unit }
  const RAD = Math.PI / 180;
  const EARTH = 6378137;
  const mercY = (lat) => EARTH * Math.log(Math.tan(Math.PI / 4 + (lat * RAD) / 2));
  const place = (lat, lng) => [(EARTH * (lng - G.west) * RAD) / G.unit, (mercY(G.north) - mercY(lat)) / G.unit];
  const ZOOM = () => (2 * Math.PI * EARTH) / 256 / G.unit; // steps across one pixel at zoom 0
  const zoomOf = (s) => Math.log2(s * ZOOM());
  const scaleOf = (z) => 2 ** z / ZOOM();
  const MAX_Z = 18;
  const km = (a, b) => {
    const x = (b.lng - a.lng) * RAD * Math.cos(((a.lat + b.lat) / 2) * RAD);
    const y = (b.lat - a.lat) * RAD;
    return Math.hypot(x, y) * 6371;
  };

  const V = { x: 0, y: 0, s: 1 }; // the middle of the view, and pixels a step
  let W = 0;
  let H = 0;
  let dpr = 1;
  // How much of the map something of ours covers, so a place lands in the part that shows.
  const beside = matchMedia('(min-width: 900px)'); // the card at the left, not along the foot
  const pad = () => {
    const wide = beside.matches;
    const card = $('.mp-card', box);
    const line = ride || park || fleet;
    const tall = !card.hidden && (!wide || (line && W <= 800)) ? card.offsetHeight + (fleet ? 48 : 24) : 0;
    // On a wide screen the card stands at the left, so a ferry or bus line goes beside it.
    const side = wide && line && !card.hidden && W > 800 ? card.offsetWidth + 60 : 40;
    return { t: park ? 84 : wide || fleet ? 40 : 20, r: wide ? 70 : 40, b: Math.max(40, tall), l: side };
  };
  const minScale = () => Math.max(W / (G.w * 1.3), H / G.h);
  function hold() {
    V.s = Math.min(scaleOf(MAX_Z), Math.max(minScale(), V.s));
    const hw = W / 2 / V.s;
    const hh = H / 2 / V.s;
    // Past the right edge there's only more sea, so the view may run on over it a way.
    V.x = Math.min(Math.max(V.x, hw), Math.max(hw, G.w * 1.3 - hw));
    V.y = Math.min(Math.max(V.y, hh), Math.max(hh, G.h - hh));
  }
  const toX = (x) => (x - V.x) * V.s + W / 2;
  const toY = (y) => (y - V.y) * V.s + H / 2;

  // ---------------------------------------------------------------- the ground

  const land = {}; // by kind: { p: all of it as one Path2D, parts: a ring each, { p, x0, y0, x1, y1 } }
  const roads = [[], [], [], []]; // by size, biggest first: chunks { p: Path2D, x0, y0, x1, y1 }
  const named = [];
  const TILE = 2400;
  function unpack(code, path, close, b) {
    let x = code[0];
    let y = code[1];
    path.moveTo(x, y);
    grow(b, x, y);
    for (let i = 2; i < code.length; i += 2) {
      x += code[i];
      y += code[i + 1];
      path.lineTo(x, y);
      grow(b, x, y);
    }
    if (close) path.closePath();
  }
  const fresh = () => ({ x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
  function grow(b, x, y) {
    if (!b) return;
    if (x < b.x0) b.x0 = x;
    if (x > b.x1) b.x1 = x;
    if (y < b.y0) b.y0 = y;
    if (y > b.y1) b.y1 = y;
  }
  function chunks(lines, codeOf) {
    const by = new Map();
    for (const line of lines) {
      const code = codeOf(line);
      const key = `${Math.floor(code[0] / TILE)},${Math.floor(code[1] / TILE)}`;
      let c = by.get(key);
      if (!c) by.set(key, (c = Object.assign(fresh(), { p: new Path2D() })));
      unpack(code, c.p, false, c);
    }
    return [...by.values()];
  }
  /** A road's name goes along its longest straight run. */
  function nameSpot(code) {
    const pts = [[code[0], code[1]]];
    for (let i = 2; i < code.length; i += 2) pts.push([pts.at(-1)[0] + code[i], pts.at(-1)[1] + code[i + 1]]);
    let best;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0]);
      let j = i + 1;
      while (j < pts.length - 1) {
        const b = Math.atan2(pts[j + 1][1] - pts[j][1], pts[j + 1][0] - pts[j][0]);
        if (Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) > 0.14) break;
        j++;
      }
      const len = Math.hypot(pts[j][0] - pts[i][0], pts[j][1] - pts[i][1]);
      if (!best || len > best.len) best = { len, x: (pts[i][0] + pts[j][0]) / 2, y: (pts[i][1] + pts[j][1]) / 2, a: Math.atan2(pts[j][1] - pts[i][1], pts[j][0] - pts[i][0]) };
    }
    if (best) {
      if (best.a > Math.PI / 2) best.a -= Math.PI;
      if (best.a < -Math.PI / 2) best.a += Math.PI;
    }
    return best;
  }
  function build(m) {
    G = { w: m.w, h: m.h, west: m.west, north: m.north, unit: m.unit };
    for (const key of ['sea', 'water', 'park', 'forest', 'green', 'sand']) {
      land[key] = { p: new Path2D(), parts: [] };
      for (const ring of m[key]) {
        const part = Object.assign(fresh(), { p: new Path2D() });
        unpack(ring, part.p, true, part);
        land[key].p.addPath(part.p);
        land[key].parts.push(part);
      }
    }
    for (let r = 0; r < 4; r++) roads[r] = chunks(m.roads.filter((x) => x[0] === r), (x) => x[2]);
    land.tracks = chunks(m.tracks, (x) => x);
    for (const [r, name, code] of m.roads) {
      if (!name) continue;
      const spot = nameSpot(code);
      if (spot && spot.len > 30) named.push({ name, r, ...spot });
    }
    named.sort((a, b) => a.r - b.r || b.len - a.len);
    land.words = m.labels.map(([name, x, y, z, kind]) => ({ name, x, y, z, kind }));
  }

  // How wide a road is drawn at each zoom, in pixels: [at zoom 10, at zoom 17].
  const WIDE = [[1.7, 15], [1.3, 13], [0.8, 11], [0.4, 9]];
  const FROM = [0, 0, 11.4, 12.8];
  const wideAt = (r, z) => {
    const t = Math.min(1.15, Math.max(-0.2, (z - 10) / 7));
    return WIDE[r][0] * (WIDE[r][1] / WIDE[r][0]) ** t;
  };
  const world = () => ctx.setTransform(V.s * dpr, 0, 0, V.s * dpr, (W / 2 - V.x * V.s) * dpr, (H / 2 - V.y * V.s) * dpr);
  const screen = () => ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  let route; // the picked walk, or the ferry's or the bus's way: { path, stops, c, ways }
  let ride; // the ferry or the free bus, when it's up: { kind, at } and `at` the stop picked, if one is
  let park; // parking, when it's up: { id, stay, when, now, spots } (js/parking.js)
  let fleet; // the live buses, when they're up: { id, trip, on, buses } and `id` the bus picked, `trip` a planned one
  let you; // where the visitor is, once they've asked
  const shown = new Map(); // a word on the map -> how far it has faded in
  let moving = false;

  // Drawing the ground (every shore, park and road) is the slow part, far too slow to do for each
  // frame of a drag or a pinch on a phone. So it's drawn once onto a sheet a bit bigger than the
  // map, and while the map moves the sheet is slid and stretched, with the pins and words drawn
  // fresh on top. A new sheet is drawn when the view runs off this one or has zoomed well past it,
  // and a sharp one as soon as the map is still.
  const sheet = document.createElement('canvas');
  const ink = sheet.getContext('2d', { alpha: false });
  let S; // what's on the sheet: its middle { x, y }, scale { s }, size on the screen { w, h } and sharpness { d }
  const ROOM = 0.25; // of the map's own size, spare on each side
  const FAR_IN = 1.8; // stretched further than this it's drawn again, even mid-pinch
  const STILL_MS = 140;
  let still; // the timer that says the map has stopped
  const busy = () => !!glide || down.size > 0 || still !== undefined;

  /** Draws the ground for the view, onto the sheet. `d`: pixels to a point, fewer while the map moves. */
  function lay(d) {
    const w = Math.ceil(W * (1 + ROOM * 2));
    const h = Math.ceil(H * (1 + ROOM * 2));
    S = { x: V.x, y: V.y, s: V.s, w, h, d };
    if (sheet.width !== Math.round(w * d) || sheet.height !== Math.round(h * d)) {
      sheet.width = Math.round(w * d);
      sheet.height = Math.round(h * d);
    }
    const z = zoomOf(S.s);
    const hw = w / 2 / S.s;
    const hh = h / 2 / S.s;
    const inView = (c) => c.x1 > S.x - hw && c.x0 < S.x + hw && c.y1 > S.y - hh && c.y0 < S.y + hh;
    // Only the pieces the sheet can see.
    const fill = ({ p, parts }) => {
      const on = parts.filter(inView);
      if (!on.length) return;
      let path = p;
      if (on.length < parts.length) {
        path = new Path2D();
        for (const part of on) path.addPath(part.p);
      }
      ink.fill(path, 'evenodd');
    };
    ink.setTransform(1, 0, 0, 1, 0, 0);
    ink.globalAlpha = 1;
    ink.fillStyle = C.land;
    ink.fillRect(0, 0, sheet.width, sheet.height);
    ink.setTransform(S.s * d, 0, 0, S.s * d, (w / 2 - S.x * S.s) * d, (h / 2 - S.y * S.s) * d);
    ink.fillStyle = C.forest;
    fill(land.forest);
    ink.fillStyle = C.green;
    fill(land.green);
    ink.fillStyle = C.park;
    fill(land.park);
    ink.fillStyle = C.water;
    fill(land.sea);
    ink.fillRect(G.w - 2, -1e5, G.w * 2, 4e5);
    fill(land.water);
    ink.fillStyle = C.sand;
    if (z > 11) fill(land.sand);
    ink.lineCap = 'round';
    ink.lineJoin = 'round';
    if (z >= 12.6) {
      ink.strokeStyle = C.track;
      ink.globalAlpha = Math.min(1, (z - 12.6) * 1.5) * 0.75;
      ink.lineWidth = 1.2 / S.s;
      ink.setLineDash([3.5 / S.s, 3.5 / S.s]);
      for (const c of land.tracks) if (inView(c)) ink.stroke(c.p);
      ink.setLineDash([]);
      ink.globalAlpha = 1;
    }
    const each = [3, 2, 1, 0].filter((r) => z >= FROM[r]).map((r) => ({ r, w: wideAt(r, z), on: roads[r].filter(inView) }));
    ink.strokeStyle = C.edge;
    for (const { r, w: wide, on } of each) {
      ink.globalAlpha = Math.min(1, (z - FROM[r]) * 2 + 0.1);
      ink.lineWidth = (wide + (z > 13 ? 1.8 : 1.1)) / S.s;
      for (const c of on) ink.stroke(c.p);
    }
    ink.strokeStyle = C.road;
    for (const { r, w: wide, on } of each) {
      ink.globalAlpha = Math.min(1, (z - FROM[r]) * 2 + 0.1);
      ink.lineWidth = wide / S.s;
      for (const c of on) ink.stroke(c.p);
    }
    ink.globalAlpha = 1;
  }
  /** The ground under the view: the sheet slid into place, or a new one where this one won't do. */
  function ground() {
    const onIt = () => {
      const [hw, hh] = [W / 2 / V.s, H / 2 / V.s];
      const [sw, sh] = [S.w / 2 / S.s, S.h / 2 / S.s];
      return V.x - hw >= S.x - sw && V.x + hw <= S.x + sw && V.y - hh >= S.y - sh && V.y + hh <= S.y + sh;
    };
    const same = S && Math.abs(V.s / S.s - 1) < 1e-6;
    if (busy()) {
      if (!S || V.s / S.s > FAR_IN || !onIt()) lay(Math.min(dpr, 2));
    } else if (!same || S.d !== dpr || !onIt()) lay(dpr);
    const k = V.s / S.s;
    let x = (toX(S.x) - (S.w / 2) * k) * dpr;
    let y = (toY(S.y) - (S.h / 2) * k) * dpr;
    // At its own scale it goes on whole pixels, so it's as sharp as if it were drawn there.
    if (Math.abs(k - 1) < 1e-6) [x, y] = [Math.round(x), Math.round(y)];
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(sheet, x, y, (sheet.width / S.d) * k * dpr, (sheet.height / S.d) * k * dpr);
  }

  function draw() {
    const z = zoomOf(V.s);
    ground();
    world();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (route) {
      const wide = Math.max(3, Math.min(6, 3 + (z - 11) * 0.7));
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = (wide + 3) / V.s;
      ctx.stroke(route.path);
      ctx.strokeStyle = route.c || C.walk;
      ctx.lineWidth = wide / V.s;
      ctx.stroke(route.path);
    }
    screen();
    if (route && route.ways) arrows(route.ways);
    if (route) for (const s of route.stops) dot(toX(s.x), toY(s.y), 5, '#fff', C.walk, 2.5);
    words(z);
    if (you) {
      const [x, y] = [toX(you.x), toY(you.y)];
      dot(x, y, 15, 'rgba(63,110,130,0.18)');
      dot(x, y, 7, '#2F7FA3', '#fff', 3);
    }
  }
  /** Small arrows along a one-way loop, a hundred-odd pixels apart. */
  function arrows(pts) {
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.8;
    let left = 60;
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0, x1, y1] = [toX(pts[i - 1][0]), toY(pts[i - 1][1]), toX(pts[i][0]), toY(pts[i][1])];
      const len = Math.hypot(x1 - x0, y1 - y0);
      while (left < len) {
        const k = left / len;
        const [x, y] = [x0 + (x1 - x0) * k, y0 + (y1 - y0) * k];
        left += 74;
        if (x < 0 || y < 0 || x > W || y > H) continue;
        const [i1, j1] = [((x1 - x0) / len) * 2.6, ((y1 - y0) / len) * 2.6];
        ctx.beginPath();
        ctx.moveTo(x - i1 - j1, y - j1 + i1);
        ctx.lineTo(x + i1 * 0.4, y + j1 * 0.4);
        ctx.lineTo(x - i1 + j1, y - j1 - i1);
        ctx.stroke();
      }
      left -= len;
    }
  }
  function dot(x, y, r, fill, line, lw) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 7);
    ctx.fillStyle = fill;
    ctx.fill();
    if (line) {
      ctx.strokeStyle = line;
      ctx.lineWidth = lw;
      ctx.stroke();
    }
  }

  // ---------------------------------------------------------------- the words on the ground

  const wides = new Map();
  function wideOf(text, font) {
    const key = font + text;
    let n = wides.get(key);
    if (n === undefined) {
      ctx.font = font;
      wides.set(key, (n = ctx.measureText(text).width));
    }
    return n;
  }
  const ASIDE = [[0, 0]];
  for (const far of [26, 44, 64]) for (const [i, j] of [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) ASIDE.push([i * far * 1.3, j * far]);
  const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  function words(z) {
    const taken = pins.filter((p) => p.e.isConnected).map((p) => {
      const [x, y] = [toX(p.x), toY(p.y)];
      if (p.bus) return [x - 25, y - 17, x + 25, y + 17];
      if (p.stop) return [x - 14, y - 14, x + 14, y + 14];
      if (p.lot) return [x - 21, y - 21, x + 21, y + 21];
      return p.of.length > 1 ? [x - 22, y - 22, x + 22, y + 22] : [x - 19, y - 42, x + 19, y + 3];
    });
    const now = new Set();
    let fading = false;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    const put = (key, text, x, y, font, fill, halo, a = 0, box, spaced) => {
      if (taken.some((t) => hit(t, box))) return false;
      taken.push(box);
      now.add(key);
      const from = shown.get(key) ?? (N.still || !ready ? 1 : 0);
      const o = Math.min(1, from + 0.12);
      if (o < 1) fading = true;
      shown.set(key, o);
      ctx.globalAlpha = o;
      ctx.font = font;
      if ('letterSpacing' in ctx) ctx.letterSpacing = spaced || '0px';
      if (a) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(a);
        x = y = 0;
      }
      ctx.strokeStyle = halo;
      ctx.lineWidth = 3.5;
      ctx.strokeText(text, x, y);
      ctx.fillStyle = fill;
      ctx.fillText(text, x, y);
      if (a) ctx.restore();
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
      ctx.globalAlpha = 1;
      return true;
    };
    // The ferry's and the bus's stops: under the stop, or wherever beside it has room.
    if (ride || fleet) {
      const font = '600 12.5px Manrope, sans-serif';
      for (const p of [...pins].sort((a, b) => !!b.on - !!a.on)) {
        if (!p.name) continue;
        const [x, y] = [toX(p.x), toY(p.y)];
        if (x < -80 || x > W + 80 || y < -20 || y > H + 20) continue;
        const half = wideOf(p.name, font) / 2 + 3;
        const say = (dx, dy) => (x < 0 || x > W || (x + dx - half > 2 && x + dx + half < W - 2)) && put(`s:${p.name}`, p.name, x + dx, y + dy, font, C.town, 'rgba(255,255,255,0.92)', 0, [x + dx - half, y + dy - 8, x + dx + half, y + dy + 8]);
        if (!p.near || !say(...p.near(half))) p.near = [() => [0, 25], () => [0, -25], (h) => [h + 18, 0], (h) => [-h - 18, 0]].find((f) => say(...f(half)));
      }
    }
    // The car parks' names, under their pins.
    if (park) {
      const font = '600 12.5px Manrope, sans-serif';
      for (const p of [...pins].sort((a, b) => !!b.on - !!a.on)) {
        if (!p.name || (z < 14.4 && !p.on)) continue;
        const [x, y] = [toX(p.x), toY(p.y) + (p.on ? 34 : 30)];
        if (x < -80 || x > W + 80 || y < -20 || y > H + 20) continue;
        const half = wideOf(p.name, font) / 2 + 3;
        put(`k:${p.name}`, p.name, x, y, font, C.town, 'rgba(255,255,255,0.92)', 0, [x - half, y - 8, x + half, y + 8]);
      }
    }
    // The names of the pins themselves, once there's room.
    if (z >= 14.6 || (picks && picks.size && z >= 12.8)) {
      const font = '600 12.5px Manrope, sans-serif';
      for (const p of pins) {
        if (p.stop || p.lot || p.bus || p.on || p.of.length > 1 || !p.e.isConnected) continue;
        const [x, y] = [toX(p.x), toY(p.y) + 13];
        if (x < -80 || x > W + 80 || y < -20 || y > H + 20) continue;
        const half = wideOf(p.of[0].n, font) / 2 + 3;
        put(`p:${p.of[0].i}`, p.of[0].n, x, y, font, C.town, 'rgba(255,255,255,0.92)', 0, [x - half, y - 8, x + half, y + 8]);
      }
    }
    for (const l of land.words) {
      if (z < l.z - 0.15 || (l.kind === 1 && z > 16.4)) continue;
      const [x, y] = [toX(l.x), toY(l.y)];
      if (x < -60 || x > W + 60 || y < -20 || y > H + 20) continue;
      const big = l.kind === 1 ? Math.min(17, 12 + (z - l.z) * 1.4) : 12;
      const font = `${l.kind === 1 ? 600 : 500} ${big.toFixed(1)}px Manrope, sans-serif`;
      const half = (wideOf(l.name, `${l.kind === 1 ? 600 : 500} 12px Manrope, sans-serif`) * big) / 24 + 4;
      const say = (dx, dy) => put(`l:${l.name}`, l.name, x + dx, y + dy, font, l.kind === 0 ? C.waterWord : l.kind === 1 ? C.town : C.parkWord, l.kind === 0 ? 'rgba(191,221,232,0.9)' : l.kind === 1 ? 'rgba(241,244,241,0.95)' : 'rgba(211,227,204,0.95)', 0, [x + dx - half, y + dy - big * 0.65, x + dx + half, y + dy + big * 0.65]);
      // A town's name steps aside for the pins, and keeps to the side it found.
      if (l.kind !== 1) say(0, 0);
      else if (!l.at || !say(...l.at)) l.at = ASIDE.find(([dx, dy]) => say(dx, dy));
    }
    if (z >= 13.4) {
      const font = '500 11px Manrope, sans-serif';
      const said = new Map();
      let n = 0;
      for (const r of named) {
        if (r.r === 3 && z < 15.2) break;
        if (r.r === 2 && z < 14.2) continue;
        const [x, y] = [toX(r.x), toY(r.y)];
        if (x < 0 || x > W || y < 0 || y > H) continue;
        const wide = wideOf(r.name, font) + 6;
        if (r.len * V.s < wide) continue;
        const before = said.get(r.name);
        if (before && before.some(([bx, by]) => Math.hypot(bx - x, by - y) < 320)) continue;
        const hw = (Math.abs(Math.cos(r.a)) * wide + Math.abs(Math.sin(r.a)) * 12) / 2;
        const hh = (Math.abs(Math.sin(r.a)) * wide + Math.abs(Math.cos(r.a)) * 12) / 2;
        if (put(`r:${r.name}:${Math.round(r.x)}`, r.name, x, y, font, C.word, 'rgba(255,255,255,0.95)', r.a || 1e-6, [x - hw, y - hh, x + hw, y + hh])) {
          said.set(r.name, [...(before || []), [x, y]]);
          if (++n > 70) break;
        }
      }
    }
    for (const key of shown.keys()) if (!now.has(key)) shown.delete(key);
    if (fading) ask();
  }

  // ---------------------------------------------------------------- one frame at a time

  let asked = false;
  let ready = false;
  function ask() {
    if (asked) return;
    asked = true;
    requestAnimationFrame(frame);
  }
  let glide; // a move on its way: (now) => still going?
  function frame(now) {
    asked = false;
    if (!G) return;
    if (glide && !glide(now)) glide = undefined;
    hold();
    setPins();
    draw();
    if (sliding) ask();
    if (glide) ask();
    else if (moving) {
      moving = false;
      stopping();
    }
  }
  /** Once nothing has moved for a moment: the ground drawn sharp, and the list beside the map. */
  function stopping() {
    clearTimeout(still);
    still = setTimeout(() => {
      still = undefined;
      if (glide) return;
      // A finger resting on the map: wait for it to go.
      if (down.size || sliding) return stopping();
      settle();
      ask();
    }, STILL_MS);
  }
  function size() {
    const r = box.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const sharp = Math.min(window.devicePixelRatio || 1, r.width * r.height > 700000 ? 2 : 3);
    if (r.width === W && r.height === H && sharp === dpr && S) return;
    W = r.width;
    H = r.height;
    dpr = sharp;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    S = undefined;
    // The first drawing waits for the opening view, set just after this.
    if (G && page.classList.contains('ready')) {
      hold();
      setPins(true);
      draw();
      settle();
    }
  }

  // ---------------------------------------------------------------- moving about

  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
  function go(to, ms = 700) {
    const from = { ...V };
    const at = { ...to, s: Math.min(scaleOf(MAX_Z), Math.max(minScale(), to.s ?? V.s)) };
    moving = true;
    if (N.still || !ready) {
      Object.assign(V, at);
      ask();
      return;
    }
    const far = Math.hypot(at.x - from.x, at.y - from.y) * Math.min(from.s, at.s);
    const dip = Math.max(0, Math.min(1.6, Math.log2(far / Math.max(W, H)) * 0.8)); // a long way: rise, cross, come down
    const start = performance.now();
    glide = (now) => {
      const t = Math.min(1, Math.max(0, (now - start) / (ms + dip * 250)));
      const k = ease(t);
      const s = Math.exp(Math.log(from.s) + (Math.log(at.s) - Math.log(from.s)) * k - dip * Math.LN2 * Math.sin(Math.PI * k));
      // Keep the ground's speed even as the scale changes under it.
      const m = Math.abs(at.s - from.s) < 1e-9 || dip > 0 ? k : (1 / from.s - 1 / (from.s * (at.s / from.s) ** k)) / (1 / from.s - 1 / at.s);
      V.x = from.x + (at.x - from.x) * m;
      V.y = from.y + (at.y - from.y) * m;
      V.s = s;
      if (t >= 1) Object.assign(V, at);
      return t < 1;
    };
    ask();
  }
  /** Shows a spot (or a box of them) in the part of the map nothing covers. */
  function show(b, { most = 16, least, ms } = {}) {
    const p = pad();
    const w = Math.max(60, W - p.l - p.r);
    const h = Math.max(60, H - p.t - p.b);
    let s = Math.min(w / Math.max(1, b.x1 - b.x0), h / Math.max(1, b.y1 - b.y0), scaleOf(most));
    if (least) s = Math.max(s, scaleOf(least));
    s = Math.min(scaleOf(MAX_Z), Math.max(minScale(), s));
    go({ x: (b.x0 + b.x1) / 2 + (p.r - p.l) / 2 / s, y: (b.y0 + b.y1) / 2 + (p.b - p.t) / 2 / s, s }, ms);
  }
  const around = (list) => {
    const b = fresh();
    list.forEach((p) => grow(b, p.X, p.Y));
    return b;
  };
  /** Zooms by `by` about a point on the screen. */
  function zoomAt(px, py, by) {
    const s = Math.min(scaleOf(MAX_Z), Math.max(minScale(), V.s * by));
    V.x += (px - W / 2) * (1 / V.s - 1 / s);
    V.y += (py - H / 2) * (1 / V.s - 1 / s);
    V.s = s;
    moving = true;
    ask();
  }
  function zoomBy(by, px = W / 2, py = H / 2) {
    const s = Math.min(scaleOf(MAX_Z), Math.max(minScale(), V.s * by));
    go({ x: V.x + (px - W / 2) * (1 / V.s - 1 / s), y: V.y + (py - H / 2) * (1 / V.s - 1 / s), s }, 320);
  }

  const down = new Map();
  let pinch;
  let trail = [];
  let moved = 0;
  let tapAt = 0;
  const spot = (e) => {
    const r = box.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  box.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.mp-card, .mp-tools, .mp-oops, .mp-stays') || (e.pointerType === 'mouse' && e.button)) return;
    const [x, y] = spot(e);
    down.set(e.pointerId, { x, y });
    glide = undefined;
    if (down.size === 1) {
      moved = 0;
      trail = [[e.timeStamp, x, y]];
    }
    pinch = undefined;
  });
  window.addEventListener('pointermove', (e) => {
    const was = down.get(e.pointerId);
    if (!was || !G) return;
    const [x, y] = spot(e);
    const one = down.size === 1;
    if (one) {
      moved += Math.hypot(x - was.x, y - was.y);
      if (moved > 4 || e.pointerType !== 'mouse') {
        V.x -= (x - was.x) / V.s;
        V.y -= (y - was.y) / V.s;
        moving = true;
        box.classList.add('drag');
      }
      trail.push([e.timeStamp, x, y]);
      if (trail.length > 6) trail.shift();
    }
    was.x = x;
    was.y = y;
    if (down.size === 2) {
      moved = 99;
      const [a, b] = [...down.values()];
      const next = { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if (pinch) {
        V.x -= (next.x - pinch.x) / V.s;
        V.y -= (next.y - pinch.y) / V.s;
        zoomAt(next.x, next.y, next.d / Math.max(1, pinch.d));
      }
      pinch = next;
    }
    ask();
  });
  const up = (e) => {
    if (!down.delete(e.pointerId)) return;
    pinch = undefined;
    if (down.size) return;
    box.classList.remove('drag');
    const [t0, x0, y0] = trail[0] || [0, 0, 0];
    const last = trail.at(-1) || trail[0];
    const dt = e.timeStamp - t0;
    if (moved > 8 && last && dt > 0 && e.timeStamp - last[0] < 60 && !N.still) {
      // It runs on a little after a flick.
      let vx = (last[1] - x0) / dt;
      let vy = (last[2] - y0) / dt;
      let before = performance.now();
      if (Math.hypot(vx, vy) > 0.15) {
        glide = (now) => {
          const step = Math.min(40, now - before);
          before = now;
          V.x -= (vx * step) / V.s;
          V.y -= (vy * step) / V.s;
          const slow = Math.exp(-step / 260);
          vx *= slow;
          vy *= slow;
          return Math.hypot(vx, vy) > 0.02;
        };
      }
      ask();
    } else if (moved <= 8 && e.type === 'pointerup' && !e.target.closest('.pin')) {
      if (e.timeStamp - tapAt < 320) {
        tapAt = 0;
        zoomBy(2, ...spot(e));
      } else {
        tapAt = e.timeStamp;
        if (park) park.id && pickPark(undefined);
        else if (fleet) fleet.id && pickBus(undefined);
        else if (picked || ride) pick(undefined);
      }
    }
    moving = true;
    ask();
  };
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
  // A drag that ends on a pin isn't a tap on it.
  box.addEventListener('click', (e) => {
    if (moved > 8 && e.target.closest('.pin')) {
      e.stopPropagation();
      e.preventDefault();
    }
  }, true);
  box.addEventListener('wheel', (e) => {
    if (e.target.closest('.mp-card, .mp-stays')) return;
    e.preventDefault();
    glide = undefined;
    const [x, y] = spot(e);
    const by = e.deltaMode === 1 ? e.deltaY * 18 : e.deltaY;
    zoomAt(x, y, Math.exp(-Math.max(-140, Math.min(140, by)) * (e.ctrlKey ? 0.011 : 0.0035)));
  }, { passive: false });
  // Safari on a Mac pinches with its own events.
  let gest = 1;
  box.addEventListener('gesturestart', (e) => { e.preventDefault(); gest = 1; });
  box.addEventListener('gesturechange', (e) => {
    e.preventDefault();
    if (down.size) return;
    zoomAt(...spot(e), e.scale / gest);
    gest = e.scale;
  });
  box.addEventListener('keydown', (e) => {
    if (e.target !== box) return;
    const step = 120 / V.s;
    const to = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (to) go({ x: V.x + to[0], y: V.y + to[1] }, 260);
    else if (e.key === '+' || e.key === '=') zoomBy(1.7);
    else if (e.key === '-') zoomBy(1 / 1.7);
    else return;
    e.preventDefault();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (park && park.id) pickPark(undefined);
    else if (fleet && fleet.id) pickBus(undefined);
    else if (picked || park || fleet) pick(undefined);
  });

  // ---------------------------------------------------------------- pins

  let all = []; // every place
  let list = []; // the ones the chips and the find box leave
  let pins = []; // what's on the map: { e, x, y, of: [places] }
  let grouped = ''; // what the pins were last grouped for
  let only; // a planned day's places, when it sent some
  let picked;
  let picks; // the words typed, when any
  const LOT = 40; // the same for car parks, whose pins are smaller
  const PIN = 46; // closer than this on the screen and two become one

  function groups(step) {
    const s = scaleOf(step);
    const near = PIN / s;
    const cells = new Map();
    const out = [];
    const single = step >= 17.4;
    for (const p of list) {
      if (p === picked) continue;
      const cx = Math.floor(p.X / near);
      const cy = Math.floor(p.Y / near);
      let to;
      let best = single ? near / 3 : near;
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++)
          for (const g of cells.get(`${cx + i},${cy + j}`) || []) {
            const far = Math.hypot(g.X - p.X, g.Y - p.Y);
            if (far < best) {
              best = far;
              to = g;
            }
          }
      if (to) {
        to.of.push(p);
        continue;
      }
      const g = { X: p.X, Y: p.Y, of: [p] };
      out.push(g);
      const key = `${cx},${cy}`;
      cells.set(key, [...(cells.get(key) || []), g]);
    }
    if (picked) out.push({ X: picked.X, Y: picked.Y, of: [picked], on: true });
    return out;
  }
  const DROP = '<svg class="drop" viewBox="0 0 38 46" width="38" height="46" aria-hidden="true"><path d="M19 44.2c-1.2 0-2.1-1-3-2.3-1.700-2.500-3.900-4.700-6.400-6.500A17.200 17.200 0 1 1 28.400 35.400c-2.500 1.800-4.700 4-6.400 6.500-.9 1.300-1.800 2.300-3 2.300z"/></svg>';
  function pinFor(g) {
    const many = g.of.length > 1;
    const p = g.of[0];
    const e = el('button', `pin${many ? ' many' : ''}${g.on ? ' picked' : ''}`);
    e.type = 'button';
    e.tabIndex = -1;
    if (many) {
      const tones = [...new Set(g.of.map(colour))].slice(0, 3);
      e.innerHTML = `<b>${g.of.length}</b><i>${tones.map((c) => `<s style="background:${c}"></s>`).join('')}</i>`;
      e.setAttribute('aria-label', `${g.of.length} places: ${g.of.slice(0, 3).map((x) => x.n).join(', ')}${g.of.length > 3 ? ' and more' : ''}`);
    } else {
      e.style.setProperty('--c', colour(p));
      e.innerHTML = `${DROP}${svg(ICON[p.c] || ICON['things-to-do'], 17)}`;
      e.setAttribute('aria-label', p.n);
      if (N.saved.has(p.i)) e.classList.add('kept');
      if (mode === 'on' && tonight.has(p.i)) e.append(el('span', 'when-t', tonight.get(p.i).short));
    }
    e.addEventListener('click', () => {
      if (!many) return pick(p, { from: 'pin' });
      const b = around(g.of);
      const tight = Math.max(b.x1 - b.x0, b.y1 - b.y0) * G.unit < 25 || zoomOf(V.s) > MAX_Z - 0.4;
      if (tight) pick(p, { from: 'pin', deck: g.of });
      else show(b, { most: 17.6, least: zoomOf(V.s) + 1 });
    });
    return e;
  }
  function stopFor(s, n) {
    const on = ride.at === n;
    const e = el('button', `stop${on ? ' picked' : ''}`);
    e.type = 'button';
    e.tabIndex = -1;
    e.style.setProperty('--c', RIDE[ride.kind].c);
    e.append(el('b', '', String(n + 1)));
    e.setAttribute('aria-label', `Stop ${n + 1}, ${s[0]}`);
    const kind = ride.kind;
    e.addEventListener('click', (ev) => {
      // Zoomed out, two stops can overlap: a tap goes to the one it landed nearest.
      let to = n;
      if (ev.detail) {
        const [x, y] = spot(ev);
        const away = pins.map((p) => Math.hypot(toX(p.x) - x, toY(p.y) - y));
        to = away.indexOf(Math.min(...away));
      }
      pickStop(kind, to, 'pin');
    });
    const [X, Y] = place(s[2], s[3]);
    return { key: `${kind}${n}`, x: X, y: Y, of: [], stop: true, on, name: s[0], e };
  }
  /** The car parks, with ones that would sit on each other put together: the best chance among them, and how many. */
  function lots(step) {
    const near = LOT / scaleOf(step);
    const out = [];
    for (const n of park.spots) {
      const [X, Y] = place(...n.spot.at);
      const to = n.spot.id === park.id ? undefined : out.find((g) => !g.on && Math.hypot(g.X - X, g.Y - Y) < near);
      if (to) to.of.push({ n, X, Y });
      else out.push({ X, Y, on: n.spot.id === park.id, of: [{ n, X, Y }] });
    }
    return out;
  }
  function lotFor(g) {
    const best = [...g.of].sort((a, b) => Number(a.n.shut) - Number(b.n.shut) || a.n.full - b.n.full)[0].n;
    const more = g.of.length;
    const { html, colour: c, say } = N.parking.pinInside(best, { on: g.on, more });
    const e = el('button', `lot-p${g.on ? ' picked' : ''}`);
    e.type = 'button';
    e.tabIndex = -1;
    e.style.setProperty('--c', c);
    e.innerHTML = `<span>${html}</span>`;
    e.setAttribute('aria-label', say);
    e.addEventListener('click', () => {
      if (more === 1) return pickPark(best.spot.id, 'pin');
      show(around(g.of), { most: 17.6, least: zoomOf(V.s) + 1 });
    });
    const at = (k) => g.of.reduce((sum, p) => sum + p[k], 0) / more;
    return { key: `lot:${g.of.map((p) => p.n.spot.id).join()}`, x: at('X'), y: at('Y'), of: [], lot: true, on: g.on, name: more === 1 ? best.spot.name : undefined, e };
  }
  // As the map zooms, a group opens out into its places and places slide together into a group
  // (Sam, 30 Dec 2026), rather than one lot of pins giving way to the next. The app does the same.
  const SLIDE_MS = 260;
  const JOIN_MS = 190;
  const leaving = new Map(); // pins on their way off: { e, x, y, fade, go }
  let sliding = false; // one of them is still moving
  let lookOf = ''; // everything the pins were last grouped for but the zoom
  /** Where a pin is now: at its spot, or on its way there from `go`. */
  function spotOf(p, now) {
    if (!p.go) return [p.x, p.y];
    const t = Math.min(1, Math.max(0, (now - p.go.at) / p.go.ms));
    if (t >= 1) {
      p.go = undefined;
      return [p.x, p.y];
    }
    sliding = true;
    const k = 1 - (1 - t) ** 3;
    return [p.go.x + (p.x - p.go.x) * k, p.go.y + (p.y - p.go.y) * k];
  }
  /** Each pin that's new slides out of the group it was in; each that's gone fades, into its group if it joined one. */
  function slide(was, now) {
    const from = new Map();
    const to = new Map();
    const names = (p) => p.ids || (p.ids = p.lot ? p.key.slice(4).split(',') : p.of.map((x) => x.i));
    for (const p of was.values()) for (const i of names(p)) from.set(i, p);
    for (const p of pins) for (const i of names(p)) to.set(i, p);
    for (const p of pins) {
      if (was.get(p.key) === p) continue;
      const old = from.get(names(p)[0]);
      if (p.back || !old || names(old).length <= names(p).length || !old.e.isConnected) continue;
      const [x, y] = spotOf(old, now);
      p.go = { x, y, at: now, ms: SLIDE_MS };
    }
    const stays = new Set(pins);
    for (const p of was.values()) {
      if (stays.has(p) || !p.e.isConnected || !p.e.animate) continue;
      const [x, y] = spotOf(p, now);
      const home = to.get(names(p)[0]);
      const joins = home && names(home).length > names(p).length;
      if (joins) Object.assign(p, { x: home.x, y: home.y, go: { x, y, at: now, ms: JOIN_MS } });
      p.e.style.pointerEvents = 'none';
      p.fade = p.e.animate(joins ? [{ opacity: 1 }, { opacity: 1, offset: 0.4 }, { opacity: 0 }] : [{ opacity: 1 }, { opacity: 0 }], { duration: JOIN_MS, fill: 'forwards' });
      p.fade.onfinish = () => {
        if (leaving.get(p.key) !== p) return;
        leaving.delete(p.key);
        p.e.remove();
      };
      leaving.get(p.key)?.e.remove();
      leaving.set(p.key, p);
    }
  }
  /** Wanted again before it had gone. */
  function backAgain(id, x, y, now) {
    const p = leaving.get(id);
    if (!p) return undefined;
    leaving.delete(id);
    p.fade.onfinish = null;
    p.fade.cancel();
    p.e.style.pointerEvents = '';
    const [fx, fy] = spotOf(p, now);
    return Object.assign(p, { x, y, back: true, go: { x: fx, y: fy, at: now, ms: JOIN_MS } });
  }
  function setPins(force) {
    const now = performance.now();
    sliding = false;
    const step = Math.round(zoomOf(V.s) * 2) / 2;
    const key = fleet ? `buses|${fleet.id}|${fleet.on}|${fleet.turn}` : park ? `park|${park.id}|${park.stay}|${park.now.date}|${park.now.mins}|${park.now.surfUp}|${step}` : ride ? `${ride.kind}|${ride.at}` : `${step}|${picked ? picked.i : ''}|${mode}|${list.length}`;
    if (force || key !== grouped) {
      grouped = key;
      const was = new Map(pins.map((p) => [p.key, p]));
      // Only the zoom has changed: they slide. A place picked or a new filter swaps them at once.
      const look = park ? key.slice(0, key.lastIndexOf('|')) : key.slice(key.indexOf('|'));
      const zoomed = !force && !N.still && ready && !ride && !fleet && look === lookOf;
      lookOf = look;
      // With the ferry or the bus up, its stops have the map to themselves.
      if (fleet) pins = fleetPins(was, now);
      else if (park)
        pins = lots(step).map((g) => {
          if (!zoomed) return lotFor(g);
          const id = `lot:${g.of.map((p) => p.n.spot.id).join()}`;
          const old = was.get(id);
          if (old && old.on === g.on) return old;
          const p = lotFor(g);
          return backAgain(id, p.x, p.y, now) || p;
        });
      else if (ride) pins = rides[ride.kind].s.map(stopFor);
      else pins = groups(step).map((g) => {
        const id = `${g.of.map((p) => p.i).join()}${g.on ? '*' : ''}`;
        const old = force ? undefined : was.get(id);
        return old || (zoomed && backAgain(id, g.X, g.Y, now)) || { key: id, x: g.X, y: g.Y, of: g.of, on: g.on, e: pinFor(g) };
      });
      if (zoomed) slide(was, now);
      const kept = new Set([...pins, ...leaving.values()]);
      was.forEach((p) => kept.has(p) || p.e.remove());
      if (!zoomed) {
        leaving.forEach((p) => p.e.remove());
        leaving.clear();
      }
    }
    for (const p of leaving.values()) {
      const [px, py] = spotOf(p, now);
      p.e.style.transform = `translate(${toX(px).toFixed(1)}px, ${toY(py).toFixed(1)}px)`;
    }
    for (const p of pins) {
      const [px, py] = spotOf(p, now);
      const x = toX(px) + (p.aside || 0);
      const y = toY(py);
      const off = x < -40 || x > W + 40 || y < -10 || y > H + 60;
      if (off) {
        if (p.e.isConnected) p.e.remove();
        continue;
      }
      p.e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      if (!p.e.isConnected) {
        p.e.style.zIndex = p.on ? 3000 : Math.round(p.y / 40);
        layer.append(p.e);
      }
    }
    if (boats.length && !(ride && ride.kind === 'ferry')) return sail();
    for (const b of boats) {
      b.e.style.transform = `translate(${toX(b.x).toFixed(1)}px, ${toY(b.y).toFixed(1)}px)`;
      if (!b.e.isConnected) layer.append(b.e);
      // Its words stay on the map at the edges.
      b.half = b.half || b.e.lastChild.offsetWidth / 2 + 6;
      const x = toX(b.x);
      b.e.lastChild.style.marginLeft = x > -20 && x < W + 20 ? `${Math.max(b.half - x, Math.min(0, W - b.half - x)).toFixed(1)}px` : '';
    }
  }

  // ---------------------------------------------------------------- picking a place

  const card = $('.mp-card', box);
  let deck = [];
  let walks;
  const getWalks = () => (walks = walks || fetch(N.at(page.dataset.walks)).then((r) => r.json()).catch(() => ({})));

  // ---------------------------------------------------------------- the ferry and the free holiday bus

  const RIDE = { ferry: { c: '#2F7488' }, bus: { c: '#2C7A57' } };
  let rides; // map/rides.json, once it's here
  let asking;
  const getRides = () => (asking = asking || Promise.all([fetch(N.at(page.dataset.rides)).then((r) => r.json()), N.need(page.dataset.ferryjs).catch(() => {})]).then(([r]) => (rides = r)).catch(() => (rides = {})));
  // Where the ferry is about now, by its timetable (Sam, 2 Jan 2027). Always said to be our estimate:
  // nobody tracks it for us. The rules are the app's (js/ferry-core.js), as on the ferry's own page.
  const BOAT_MS = 3000;
  let boats = []; // the ferries out now, each with its mark: { x, y, e }
  let sailing; // their timer, only while the ferry's up
  let plying; // the ferry's line and stops, made once
  const BOAT = '<b><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v2M12 9.189V13M19 12V6a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v6M19.38 19A11.6 11.6 0 0 0 21 13l-8.188-3.639a2 2 0 0 0-1.624 0L3 13.001a11.6 11.6 0 0 0 2.81 7.76M2 20c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1s1.2 1 2.5 1c2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/></svg></b>';
  function sail() {
    const on = ride && ride.kind === 'ferry' && rides.ferry.t && window.NoosaFerry;
    const F = window.NoosaFerry;
    const t = on && rides.ferry.t;
    let now = [];
    if (on) {
      plying = plying || F.makeRoute(t.line, t.stops.map((s) => s[2] || undefined));
      const names = t.stops.map((s) => s[0]);
      const day = t.days[t.on[N.now().date]] || { toHastings: [], toTewantin: [] };
      const mins = ((Date.now() + 36e6) % 864e5) / 6e4;
      const all = F.boatsNow(plying, day, mins);
      now = all.filter((b) => b.spot);
      const said = $('.mp-f', card);
      if (said) {
        const clock = (x) => (x === 720 ? '12pm' : N.clock(x));
        const lines = all.length ? all.map((b) => F.boatWords(b, names, clock)) : [F.noBoatWords(day, names, mins, clock)];
        if (said.dataset.was !== lines.join()) {
          said.dataset.was = lines.join();
          $('.mp-f-n', said).replaceChildren(...lines.map((line) => el('span', '', line)));
        }
      }
    }
    while (boats.length > now.length) boats.pop().e.remove();
    now.forEach((b, i) => {
      const [x, y] = place(...b.spot);
      if (!boats[i]) {
        const e = el('div', 'boat');
        e.innerHTML = BOAT;
        e.append(el('i', '', 'About here'));
        boats[i] = { e };
      }
      Object.assign(boats[i], { x, y });
    });
    if (!on) {
      clearInterval(sailing);
      sailing = undefined;
    }
    ask();
  }
  /** Starts the ferry moving, and says where it is on its card (not on a phone's card for one stop, which needs the room). */
  function setSail(before, one) {
    if (!rides.ferry.t || !window.NoosaFerry) return;
    const said = el('div', `mp-f${one ? ' one' : ''}`);
    const plan = el('a', '', 'Plan a ferry trip');
    plan.href = N.at('ferry-times/#trip');
    said.append(el('strong', '', 'Where the ferry is now'), el('div', 'mp-f-n'), el('small', '', 'Our estimate from the timetable, not live tracking.'), ...(one ? [] : [plan]));
    before.before(said);
    clearInterval(sailing);
    sailing = setInterval(() => document.hidden || sail(), BOAT_MS);
    sail();
  }
  /** The bus's day: is it running, how often, and what to say. It keeps its own season by this browser's clock. */
  function busNow() {
    const b = rides && rides.bus;
    if (!b) return undefined;
    const { date, mins } = N.now();
    const late = N.addDays(date, -1) === b.nye && mins < 60; // New Year's Day, before 1am
    if (date < b.from || date > b.to) return undefined;
    const end = date === b.nye ? 1500 : 1320;
    const till = N.clock(end);
    if (late) return { on: true, head: 'Running now', rest: 'every 30 minutes till 1am' };
    if (mins < 420) return { head: 'Starts at 7am', rest: 'every 15 minutes' };
    if (mins < 1140) return { on: true, head: 'Running now', rest: `every 15 minutes till 7pm, then every 30 till ${till}` };
    if (mins < end) return { on: true, head: 'Running now', rest: `every 30 minutes till ${till}` };
    return { head: 'Finished for tonight', rest: date === b.to ? 'and for the summer' : 'back at 7am tomorrow' };
  }
  /** The next ferries from a stop, one line each way. */
  function ferryNext(n) {
    const f = rides.ferry;
    const { date, mins } = N.now();
    return f.ends.map((end, w) => {
      const from = (d, after) => ((f.d[d] || [])[n] || [])[w]?.filter((t) => t > after) || [];
      if (f.s[n][0] === end) return undefined;
      const now = from(date, mins - 1);
      if (now.length) return { to: end, words: `${N.clock(now[0])}${now.length > 1 ? `, then ${now.slice(1, 3).map(N.clock).join(' and ')}` : ', the last one today'}` };
      for (let i = 1; i < 7; i++) {
        const day = N.addDays(date, i);
        const next = from(day, -1);
        if (next.length) return { to: end, words: `${i === 1 ? 'tomorrow' : N.shortDay(day)} from ${N.clock(next[0])}` };
      }
      return undefined;
    }).filter(Boolean);
  }
  function drawRide(kind) {
    const code = rides[kind].l;
    const path = new Path2D();
    const b = fresh();
    unpack(code, path, false, b);
    const pts = [[code[0], code[1]]];
    for (let i = 2; i < code.length; i += 2) pts.push([pts.at(-1)[0] + code[i], pts.at(-1)[1] + code[i + 1]]);
    route = { path, stops: [], c: RIDE[kind].c, ways: kind === 'bus' ? pts : undefined, b };
  }
  /** Puts a ride up: all of it, or one stop of it. */
  function pickStop(kind, n, from) {
    const one = n !== undefined;
    if (kind === 'ferry' && !one) {
      const p = all.find((x) => x.i === rides.ferry.i);
      return p && pick(p, { from });
    }
    if (!ride || ride.kind !== kind) drawRide(kind);
    picked = undefined;
    if (park) shutPark();
    if (fleet) shutBuses();
    ride = { kind, at: one ? n : -1 };
    grouped = '';
    page.classList.add('has-pick');
    fillStop();
    card.hidden = false;
    address();
    if (!one) show(route.b, { most: 15.5 });
    else {
      const s = rides[kind].s[n];
      const [X, Y] = place(s[2], s[3]);
      const [x, y, m] = [toX(X), toY(Y), pad()];
      const clear = x > m.l && x < W - 50 && y > 50 && y < H - m.b - 10;
      // The rest of the way stays in sight: it only moves when the stop is out of view, and hardly closer.
      if (!clear) show(around([{ X, Y }]), { most: Math.max(13.8, Math.min(16.5, zoomOf(V.s))) });
      else {
        moving = true;
        ask();
      }
    }
    bringUp();
  }
  /** ‹ 7 stops ›, or ‹ Stop 3 of 7 ›. */
  function stopRow() {
    const n = rides[ride.kind].s.length;
    const at = ride.at;
    const { kind } = ride;
    return stepper(at < 0 ? `${n} stops` : `Stop ${at + 1} of ${n}`, (by) => pickStop(kind, at < 0 ? (by > 0 ? 0 : n - 1) : (at + by + n) % n, 'step'), ['The stop before', at < 0 ? 'The first stop' : 'The next stop']);
  }
  function fillStop() {
    const { kind, at } = ride;
    const r = rides[kind];
    const s = r.s[at];
    card.replaceChildren();
    const b = el('div', 'mp-b');
    const bus = busNow();
    b.append(el('h2', '', s ? s[0] : 'Free holiday bus'));
    if (kind === 'ferry') {
      b.append(el('p', 'mp-m', `Noosa Ferry${s[1] && s[1] !== s[0] ? ` · ${s[1]}` : ''}`));
      const ul = el('ul', 'mp-r');
      ferryNext(at).forEach((x) => {
        const li = el('li');
        li.append(el('strong', '', `To ${x.to}`), x.words);
        ul.append(li);
      });
      if (ul.children.length) b.append(ul);
    } else {
      b.append(el('p', 'mp-m', s ? `Free holiday bus · ${s[1]}` : 'Council’s loop bus, route 065'));
      if (bus) {
        const w = el('p', `now${bus.on ? ' on' : ''}`);
        w.append(el('strong', '', bus.head), `, ${bus.rest}`);
        b.append(w);
      }
      if (!s) b.append(el('p', 'mp-w', `One way round: Noosa Drive, Weyba Road, Noosa Parade, Hastings Street. Every day till ${N.shortDay(r.to)}.`));
    }
    const acts = el('div', 'mp-a');
    const more = el('a', 'btn', kind === 'ferry' ? 'Plan a ferry trip' : 'About the bus');
    more.href = N.at(kind === 'ferry' ? `ferry-times/?from=${at + 1}#trip` : 'free-holiday-bus/');
    if (s) {
      acts.append(N.directions(el('a', 'btn', 'Directions'), { n: `${s[0]}, ${kind === 'ferry' ? 'Noosa Ferry stop' : 'bus stop'}`, y: s[2], x: s[3] }));
      more.className = 'btn line';
    }
    acts.append(more);
    if (s) {
      const back = el('button', 'btn line', 'All stops');
      back.type = 'button';
      back.addEventListener('click', () => pickStop(kind));
      acts.append(back);
    }
    b.append(acts, stopRow());
    card.append(b, shutter());
    if (kind === 'ferry') setSail(acts, true);
    card.setAttribute('aria-label', s ? `${s[0]}, ${kind === 'ferry' ? 'ferry' : 'bus'} stop` : 'Free holiday bus');
    comeIn();
  }
  // ---------------------------------------------------------------- the live buses (js/buses.js asks where they are)

  const BUS = '#2C7A57';
  const getBuses = () => N.need(page.dataset.buscore).then(() => N.need(page.dataset.buses)).then(() => N.buses.load());
  /** Puts the buses up: all of them, or just the ones for a trip planned on /bus-times/. */
  function openBuses(trip) {
    picked = undefined;
    route = undefined;
    ride = undefined;
    if (park) shutPark();
    if (fleet) fleet.stop();
    fleet = { trip, turn: 0, buses: [], on: undefined, stop: () => {} };
    page.classList.add('has-pick');
    card.hidden = false;
    grouped = '';
    seeBuses();
    comeIn();
    address();
    // Most of them are between Tewantin and Sunrise Beach. The rest are down the coast.
    const [x0, y0] = place(-26.372, 153.028);
    const [x1, y1] = place(-26.43, 153.118);
    show(fleet.trip && route ? route.b : { x0, y0, x1, y1 }, { most: 15.5 });
    bringUp();
    const mine = fleet;
    let told = !!fleet.feed;
    mine.stop = N.buses.watch(() => {
      if (fleet !== mine) return;
      const was = card.offsetHeight;
      seeBuses();
      // The first word on a trip's bus can make its card taller, so the way is fitted in again.
      if (!told && fleet.trip && route && card.offsetHeight !== was) show(route.b, { most: 15.5 });
      told = true;
    });
  }
  function shutBuses() {
    fleet.stop();
    fleet = undefined;
    page.classList.remove('has-pick');
    card.replaceChildren();
    delete card.dataset.was;
    delete rows.dataset.key;
  }
  const roadsOf = (lines) => {
    const path = new Path2D();
    const b = fresh();
    for (const line of lines)
      line.forEach((at, i) => {
        const [x, y] = place(...at);
        if (i) path.lineTo(x, y);
        else path.moveTo(x, y);
        grow(b, x, y);
      });
    return { path, stops: [], c: BUS, b };
  };
  /** Another look at where they all are. */
  function seeBuses() {
    const B = window.NoosaBus;
    const net = N.buses.net();
    const feed = N.buses.feed();
    const every = B.busesNow(net, feed);
    fleet.feed = feed;
    fleet.going = fleet.trip && B.busTripOf(net, fleet.trip, { today: N.now().date, now: N.buses.exact(), feed });
    if (fleet.trip && !fleet.going) {
      fleet.trip = undefined;
      route = undefined;
    }
    fleet.buses = fleet.going ? every.filter((b) => fleet.going.legs.some((l) => l.run === b.key)) : every;
    if (fleet.id && !fleet.buses.some((b) => b.key === fleet.id)) fleet.id = undefined;
    const bus = fleet.buses.find((b) => b.key === fleet.id);
    const line = fleet.going ? fleet.trip : bus && bus.line !== undefined ? String(bus.line) : undefined;
    if (line !== fleet.on || (line && !route)) {
      fleet.on = line;
      route = fleet.going ? roadsOf(fleet.going.legs.map((l) => l.road)) : line ? roadsOf([net.patterns[bus.line].road]) : undefined;
    }
    fleet.turn++;
    fillBuses(net, bus);
    moving = true;
    ask();
    settle();
  }
  function pickBus(id, from) {
    fleet.id = id;
    seeBuses();
    comeIn();
    const bus = fleet.buses.find((b) => b.key === fleet.id);
    if (!bus) return;
    const [X, Y] = place(...bus.at);
    const [x, y, m] = [toX(X), toY(Y), pad()];
    const clear = from === 'pin' && x > m.l && x < W - 50 && y > 50 && y < H - m.b - 20;
    if (!clear) show(around([{ X, Y }]), { most: Math.max(13.5, Math.min(15.5, zoomOf(V.s))) });
    bringUp();
  }
  /** Each bus is its number on a green pill, which slides to where it is now. A trip's stops are under them. */
  function fleetPins(was, now) {
    const net = N.buses.net();
    const B = window.NoosaBus;
    const stops = [];
    if (fleet.going) {
      const legs = fleet.going.legs;
      const at = (s, n, words) => {
        const stop = net.stops[s];
        const e = el('div', 'stop');
        e.style.setProperty('--c', BUS);
        e.append(el('b', '', String(n)));
        e.setAttribute('aria-label', words);
        const [x, y] = place(...stop.at);
        stops.push({ key: `bs:${n}`, x, y, of: [], stop: true, name: B.busStopName(stop), e });
      };
      let n = 0;
      legs.forEach((l, i) => {
        // Changing at the one stop is one pin.
        if (!i || legs[i - 1].to !== l.from) at(l.from, ++n, 'Get on here');
        at(l.to, ++n, 'Get off here');
      });
    }
    const seen = [];
    return [
      ...stops,
      ...fleet.buses.map((b) => {
        const key = `bus:${b.key}`;
        const on = b.key === fleet.id;
        const [x, y] = place(...b.at);
        const old = was.get(key);
        const from = old && spotOf(old, now);
        const e = old ? old.e : el('button', 'bus-p');
        if (!old) {
          e.type = 'button';
          e.tabIndex = -1;
          const n = el('b', '', b.route);
          n.translate = false;
          e.append(n);
          e.addEventListener('click', () => pickBus(b.key, 'pin'));
        }
        e.classList.toggle('picked', on);
        e.classList.toggle('old', b.old);
        e.style.zIndex = on ? 3000 : 2900;
        e.setAttribute('aria-label', busSays(b));
        // Two at the one stop sit side by side.
        const beside = seen.filter((s) => Math.hypot(s[0] - x, s[1] - y) * G.unit < 45).length;
        seen.push([x, y]);
        const go = from && !N.still && Math.hypot(from[0] - x, from[1] - y) > 0.5 ? { x: from[0], y: from[1], at: now, ms: 1400 } : undefined;
        return { key, x, y, of: [], bus: true, on, aside: beside * 48, go, e };
      }),
    ];
  }
  const busTo = (b) => (b.end ? `${b.route} to ${b.end}` : b.route);
  const busSays = (b) => [busTo(b), ...window.NoosaBus.busNowWords(N.buses.net(), b)].join('. ');
  const outNow = () => {
    const n = fleet.buses.length;
    if (fleet.going && fleet.feed) return n ? 'Out now for your trip' : 'Your bus isn’t being tracked yet';
    return window.NoosaBus.busesOut(n, !!fleet.feed, N.buses.asked);
  };
  function fillBuses(net, bus) {
    const B = window.NoosaBus;
    const { said, exact } = N.buses;
    const b = el('div', 'mp-b');
    const acts = el('div', 'mp-a');
    const plan = el('a', 'btn', 'Plan a bus trip');
    plan.href = N.at('bus-times/#trip');
    const everyBus = (words) => {
      const back = el('button', 'btn line', words);
      back.type = 'button';
      back.addEventListener('click', () => {
        if (fleet.id) return pickBus(undefined);
        openBuses();
      });
      return back;
    };
    let name;
    if (bus) {
      name = busTo(bus);
      const h = el('h2', 'bus-h');
      const n = el('b', '', bus.route);
      n.translate = false;
      h.append(n, el('span', '', bus.end ? `To ${bus.end}` : 'On its way'));
      b.append(h);
      B.busNowWords(net, bus).forEach((line, i) => b.append(el('p', i && !bus.old ? 'now on bus-l' : 'mp-w', line)));
      b.append(el('p', 'mp-m', bus.old ? 'We’ve lost sight of it for now.' : 'Live from Translink'));
      acts.append(...(fleet.going ? [everyBus('The whole trip')] : [plan, everyBus('All buses')]));
    } else if (fleet.going) {
      const t = fleet.going;
      name = 'Your bus trip';
      b.append(el('h2', '', `${said.clock(Math.floor(t.setOff))} – ${said.clock(Math.floor(t.arrive))}`));
      const ul = el('ul', 'mp-r bus-s');
      B.busSteps(net, t, exact(), said)
        .filter((s) => s.kind !== 'walk')
        .forEach((s) => {
          const li = el('li');
          li.append(el('strong', '', s.head));
          s.lines.filter((l) => l.live || s.kind === 'ride').forEach((l) => li.append(el('span', l.live ? 'on' : '', l.text)));
          ul.append(li);
        });
      b.append(ul);
      acts.append(everyBus('All buses'));
    } else {
      name = 'Live buses';
      b.append(el('h2', '', name), el('p', 'mp-m', outNow()));
      if (fleet.feed && fleet.buses.length) b.append(el('p', 'mp-w', 'Tap one to see where it’s going and how it’s running.'));
      acts.append(plan);
    }
    b.append(acts);
    const html = b.innerHTML;
    if (card.dataset.was === html) return;
    card.dataset.was = html;
    const focus = card.contains(document.activeElement) && document.activeElement.textContent;
    card.replaceChildren(b, shutter());
    card.setAttribute('aria-label', name);
    if (focus) [...card.querySelectorAll('a, button')].find((x) => x.textContent === focus)?.focus({ preventScroll: true });
  }
  /** The buses in the list beside the map. */
  function settleBuses() {
    said.textContent = outNow();
    if (!beside.matches) return;
    const key = `buses|${fleet.id}|${fleet.buses.map(busSays).join()}`;
    if (key === rows.dataset.key) return;
    const same = (rows.dataset.key || '').startsWith('buses|');
    rows.dataset.key = key;
    const was = rows.scrollTop;
    const focus = document.activeElement && document.activeElement.dataset.bus;
    rows.replaceChildren(
      ...fleet.buses.map((b) => {
        const li = el('li');
        const go = el('button', 'bus-r');
        go.type = 'button';
        go.dataset.bus = b.key;
        go.setAttribute('aria-pressed', String(b.key === fleet.id));
        const n = el('b', b.old ? 'old' : '', b.route);
        n.translate = false;
        const t = el('span', 'mp-t');
        const [where, how] = window.NoosaBus.busNowWords(N.buses.net(), b);
        t.append(el('strong', '', b.end ? `To ${b.end}` : 'On its way'), el('span', 'mp-m', where || ''));
        if (how) t.append(el('span', `now${b.old ? '' : ' on'}`, how));
        go.append(n, t);
        go.addEventListener('click', () => pickBus(b.key, 'list'));
        li.append(go);
        return li;
      }),
    );
    rows.scrollTop = same ? was : 0;
    if (focus) $(`[data-bus="${focus}"]`, rows)?.focus({ preventScroll: true });
  }

  // ---------------------------------------------------------------- parking (js/parking.js has its rules and its card)

  const stays = $('.mp-stays', box);
  $('.pk-shut', stays).addEventListener('click', () => pick(undefined));
  let parks; // js/parking.js's rules and numbers, once they're here
  let panel;
  const getParks = () => N.need(page.dataset.parkjs).then(() => N.parking.load()).then((p) => (parks = p));
  /** Puts parking up, with one car park picked if there is one, or takes a new look at it. */
  function openPark(id) {
    if (!park) {
      if (fleet) shutBuses();
      picked = undefined;
      route = undefined;
      ride = undefined;
      card.hidden = true;
      card.replaceChildren();
      page.classList.remove('has-pick');
      page.classList.add('parking');
      stays.hidden = false;
      park = { stay: 'any' };
      panel = N.parking.panel({ onWhen: (w) => { park.when = w; seePark(); }, onPick: (to) => pickPark(to, 'card'), onHeight: () => { moving = true; ask(); } });
      card.append(panel.el);
      card.setAttribute('aria-label', 'Parking');
      N.parking.surf(() => park && seePark());
    }
    park.id = id;
    seePark();
    card.hidden = false;
    comeIn();
    address();
    frame();
    bringUp();
    function frame() {
      const n = park.id && park.spots.find((x) => x.spot.id === park.id);
      const [x0, y0] = place(-26.3815, 153.0795);
      const [x1, y1] = place(-26.3995, 153.0995);
      if (n) {
        const [X, Y] = place(...n.spot.at);
        show(around([{ X, Y }]), { most: 15.6 });
      } else show({ x0, y0, x1, y1 }, { most: 15.6 });
    }
  }
  /** Works it out again for the day, the hour and the stay that are picked. */
  function seePark() {
    park.now = parks.whenOf(park.when);
    const all = parks.ranked(park.now, park.stay);
    // One that's picked stays up even when the hour picked is one you'd have to move it in.
    const kept = park.id && !all.some((n) => n.spot.id === park.id) && parks.spotsOn(park.now.date).find((s) => s.id === park.id);
    park.spots = kept ? [parks.spotNow(kept, park.now), ...all] : all;
    if (park.id && !park.spots.some((n) => n.spot.id === park.id)) park.id = undefined;
    panel.show({ when: park.now, id: park.id, stay: park.stay, few: H < 620, tiny: H < 480, list: beside.matches });
    $$('[data-s]', stays).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.s === park.stay)));
    grouped = '';
    moving = true;
    ask();
    settle();
  }
  function pickPark(id, from) {
    park.id = id;
    seePark();
    address();
    if (!id) return;
    const n = park.spots.find((x) => x.spot.id === id);
    if (!n) return;
    const [X, Y] = place(...n.spot.at);
    const [x, y, m] = [toX(X), toY(Y), pad()];
    // In the clear it stays where it is; anywhere else it's brought in.
    const clear = from === 'pin' && x > m.l && x < W - 50 && y > 70 && y < H - m.b - 20;
    if (!clear) show(around([{ X, Y }]), { most: Math.max(15, Math.min(16.5, zoomOf(V.s))) });
    bringUp();
  }
  function shutPark() {
    park = undefined;
    panel = undefined;
    card.replaceChildren();
    stays.hidden = true;
    page.classList.remove('parking');
    delete rows.dataset.key;
  }
  $$('[data-s]', stays).forEach((b) =>
    b.addEventListener('click', () => {
      // Tapped again, it's any length of stay.
      park.stay = park.stay === b.dataset.s ? 'any' : b.dataset.s;
      park.id = undefined;
      seePark();
      address();
    }),
  );

  // The bus's chip only shows while the bus is about.
  function busChip() {
    const c = chips.find((x) => x.dataset.m === 'bus');
    if (!c || !rides) return;
    c.parentNode.hidden = !busNow();
    if (c.parentNode.hidden && ride && ride.kind === 'bus') pick(undefined);
  }

  function pick(p, { from, deck: over, quietly } = {}) {
    picked = p;
    route = undefined;
    ride = undefined;
    if (park) shutPark();
    if (fleet) shutBuses();
    page.classList.toggle('has-pick', !!p);
    grouped = '';
    if (!p) {
      card.hidden = true;
      address();
      moving = true;
      ask();
      return;
    }
    deck = over || (mode || picks ? [...list].sort((a, b) => a.X - b.X || a.Y - b.Y) : []);
    fillCard(p, over);
    card.hidden = false;
    address();
    // A pin already in the clear stays where it is; anything else is brought in.
    const [x, y, m] = [toX(p.X), toY(p.Y), pad()];
    const clear = x > 50 && x < W - 50 && y > 70 && y < H - m.b - 10 && zoomOf(V.s) > 13;
    if (from !== 'pin' || !clear) show(around([p]), { most: Math.max(15.2, Math.min(16.5, zoomOf(V.s))), least: from === 'pin' ? undefined : 14.6 });
    else {
      moving = true;
      ask();
    }
    // On a phone the card sits at the foot of the map, so bring the whole map up.
    bringUp(quietly);
    if (page.dataset.rides)
      getRides().then(() => {
        if (picked !== p || !rides.ferry || rides.ferry.i !== p.i) return;
        drawRide('ferry');
        ride = { kind: 'ferry', at: -1 };
        grouped = '';
        const steps = stopRow();
        $('.mp-b', card).append(steps);
        setSail(steps);
        address();
        show(route.b, { most: 15.5 });
      });
    const walk = p.r || (p.c === 'walks' ? p.i : undefined);
    if (!walk) return;
    getWalks().then((ws) => {
      const line = ws[walk];
      if (!line || picked !== p) return;
      const path = new Path2D();
      const b = fresh();
      line.l.forEach((code) => unpack(code, path, false, b));
      route = { path, stops: (line.s || []).map(([X, Y]) => ({ x: X, y: Y })) };
      grow(b, p.X, p.Y);
      show(b, { most: 16.2 });
    });
  }

  function bringUp(quietly) {
    if (!beside.matches && box.getBoundingClientRect().bottom > innerHeight + 8) box.scrollIntoView({ block: 'start', behavior: N.still || quietly ? 'auto' : 'smooth' });
  }
  function shutter() {
    const shut = el('button', 'mp-x');
    shut.type = 'button';
    shut.setAttribute('aria-label', 'Close');
    shut.innerHTML = svg('<path d="M6 6l12 12M18 6L6 18"/>', 18);
    shut.addEventListener('click', () => pick(undefined));
    return shut;
  }
  /** The row at a card's foot that steps back and on. */
  function stepper(words, go, [before, next]) {
    const row = el('div', 'mp-d');
    const step = (by, name, d) => {
      const x = el('button');
      x.type = 'button';
      x.setAttribute('aria-label', name);
      x.innerHTML = svg(d, 18);
      x.addEventListener('click', () => {
        go(by);
        const again = $$('.mp-d button', card)[by < 0 ? 0 : 1];
        if (again) again.focus({ preventScroll: true });
      });
      return x;
    };
    row.append(step(-1, before, '<path d="M15 6l-6 6 6 6"/>'), el('span', '', words), step(1, next, '<path d="M9 6l6 6-6 6"/>'));
    return row;
  }
  function comeIn() {
    if (N.still) return;
    card.classList.remove('in');
    void card.offsetWidth;
    card.classList.add('in');
  }
  function fillCard(p, over) {
    const is = N.open(p);
    const photo = N.photo(p, true);
    const to = N.href(p);
    card.replaceChildren();
    if (photo) {
      const f = el('div', 'mp-p');
      photo.loading = 'eager';
      f.append(photo);
      if (p.cr) f.append(el('span', 'mp-cr', p.cr));
      card.append(f);
    }
    const b = el('div', 'mp-b');
    const h = el('h2');
    if (to) {
      const a = el('a', '', p.n);
      a.href = to;
      if (!p.u) a.rel = 'noopener';
      h.append(a);
    } else h.textContent = p.n;
    b.append(h, el('p', 'mp-m', p.m));
    if (is) {
      const s = el('p', 'now');
      N.fillStatus(s, is);
      b.append(s);
    }
    const gig = tonight.get(p.i);
    if (gig) b.append(el('p', 'mp-gig', `${gig.on ? 'On now' : 'Today'}: ${gig.title}${gig.on ? '' : `, ${gig.words}`}`));
    if (p.b) b.append(el('p', 'mp-w', p.b));
    if (you) b.append(el('p', 'mp-m', `${far(p)} from you`));
    const acts = el('div', 'mp-a');
    if (to) {
      const a = el('a', 'btn', p.u ? 'See the place' : 'Their website');
      a.href = to;
      if (!p.u) a.rel = 'noopener';
      acts.append(a);
    }
    const dir = N.directions(el('a', 'btn line', 'Directions'), p, p.v && all.find((o) => o.i === p.v));
    const add = el('button', 'btn line');
    add.type = 'button';
    add.dataset.add = p.i;
    add.dataset.name = p.n;
    add.append(el('span', 'add-w', N.days.get(p.i) ? 'In your plan' : 'Add to plan'));
    acts.append(dir, add, N.saveButton(p.i, p.n));
    b.append(acts);
    if (deck.length > 1) {
      const at = deck.indexOf(p);
      b.append(stepper(`${at + 1} of ${deck.length}${over ? ' here' : ''}`, (by) => pick(deck[(at + by + deck.length) % deck.length], { deck: over ? deck : undefined }), ['The one before', 'The next one']));
    }
    card.append(b, shutter());
    card.setAttribute('aria-label', p.n);
    comeIn();
  }
  const far = (p) => {
    const n = km({ lat: you.lat, lng: you.lng }, { lat: p.y, lng: p.x });
    return n < 0.95 ? `${Math.max(50, Math.round((n * 1000) / 50) * 50)} m` : `${n < 10 ? n.toFixed(1) : Math.round(n)} km`;
  };

  // ---------------------------------------------------------------- the chips, the find box and the list

  let mode = '';
  const tonight = new Map(); // a venue with something on today -> its next or current one
  const find = $('#map-find');
  const rows = $('.mp-list');
  const said = $('.mp-count');
  const chips = $$('.mp-chips button');
  // On New Year's Eve and the day before, one more: the venues with fireworks.
  let sky = new Set();
  const bangs = N.nye && N.now().date <= N.nye && chips.length;
  if (bangs) {
    const li = el('li');
    const c = el('button', '', 'NYE fireworks');
    Object.assign(c, { type: 'button' });
    c.dataset.m = 'fireworks';
    c.setAttribute('aria-pressed', 'false');
    const dot = el('s');
    dot.style.background = '#E0705F';
    c.prepend(dot);
    li.append(c);
    $('.mp-chips').prepend(li);
    chips.unshift(c);
  }
  const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();

  function setTonight(on) {
    tonight.clear();
    const now = N.now();
    for (const [id, s, e, title, guess] of on[now.date] || []) {
      if (e <= now.mins || tonight.has(id)) continue;
      const is = now.mins >= s;
      tonight.set(id, { on: is, title, words: `from ${N.clock(s)}`, short: is ? 'On now' : N.clock(s), s, guess });
    }
  }
  const FITS = {
    open: (p) => {
      const is = N.open(p);
      return !!(is && is.open);
    },
    on: (p) => tonight.has(p.i),
    saved: (p) => N.saved.has(p.i),
    fireworks: (p) => sky.has(p.i),
  };
  function filter(move) {
    if (only && (mode || find.value)) only = undefined;
    const typed = plain(find.value).split(' ').filter(Boolean);
    picks = typed.length ? new Set(typed) : undefined;
    const fits = FITS[mode] || ((p) => !mode || kindOf(p) === mode || p.c === mode);
    list = all.filter((p) => (only ? only.has(p.i) : fits(p)) && typed.every((t) => p.q.includes(` ${t}`)));
    if ((picked && !list.includes(picked)) || ((ride || park || fleet) && move)) pick(undefined);
    chips.forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.m === mode)));
    setPins(true);
    if (move && list.length && (mode || picks)) {
      // Stay put when some of them are already on show; otherwise go and find them.
      const inSight = list.filter((p) => toX(p.X) > 20 && toX(p.X) < W - 20 && toY(p.Y) > 20 && toY(p.Y) < H - 20).length;
      if (!inSight || (picks && list.length < 12)) show(around(list), { most: 15.5 });
    }
    moving = true;
    ask();
  }
  const MOST = 40;
  /** The list beside the map: what's in view, nearest the middle first. */
  function settle() {
    if (!rows) return;
    if (park) return settlePark();
    if (fleet) return settleBuses();
    const inSight = list.filter((p) => toX(p.X) > -10 && toX(p.X) < W + 10 && toY(p.Y) > 0 && toY(p.Y) < H + 10);
    const from = you && toX(you.x) > 0 && toX(you.x) < W ? you : V;
    const near = inSight.sort((a, b) => Math.hypot(a.X - from.x, a.Y - from.y) - Math.hypot(b.X - from.x, b.Y - from.y));
    said.textContent = !list.length
      ? mode === 'saved' ? 'Nothing saved yet. Tap the bookmark on a place to keep it here.' : mode === 'on' ? 'Nothing left on today.' : 'Nothing by that name. Try a shorter word, or the street.'
      : near.length ? `${near.length} ${near.length === 1 ? 'place' : 'places'} in view` : 'None in view. Zoom out, or tap a chip again.';
    // On a phone there's no list beside the map, so none is made (nor its photos fetched).
    if (!beside.matches) return;
    const now = near.slice(0, MOST);
    const key = now.map((p) => p.i).join() + mode + N.now().mins + (you ? 'y' : '');
    if (key === rows.dataset.key) return;
    rows.dataset.key = key;
    rows.replaceChildren(
      ...now.map((p) => {
        const li = el('li');
        const b = el('button');
        b.type = 'button';
        const photo = N.photo(p);
        if (photo) b.append(photo);
        else {
          const ph = el('span', 'ph');
          ph.style.color = colour(p);
          ph.innerHTML = svg(ICON[p.c] || ICON['things-to-do'], 20);
          b.append(ph);
        }
        const t = el('span', 'mp-t');
        t.append(el('strong', '', p.n), el('span', 'mp-m', `${p.m}${you ? ` · ${far(p)}` : ''}`));
        const gig = mode === 'on' && tonight.get(p.i);
        const is = N.open(p);
        if (gig) t.append(el('span', 'now on', `${gig.title}, ${gig.on ? 'on now' : gig.words}`));
        else if (is) {
          const s = el('span', 'now');
          N.fillStatus(s, is);
          t.append(s);
        }
        b.append(t);
        b.addEventListener('click', () => pick(p, { from: 'list' }));
        li.append(b);
        return li;
      }),
    );
    rows.scrollTop = 0;
  }
  /** Parking's list: every car park, the best chance first. */
  function settlePark() {
    const { now, stay, id, spots } = park;
    const long = stay === 'any' ? '' : stay === 'day' ? ' you can leave the car at all day' : ` with ${stay} hours or more`;
    said.textContent = `${spots.length} car parks${long}, best chance first. ${parks.whenWords(now)}. ${parks.estimate.short}.`;
    if (!beside.matches) return;
    const key = `park|${now.date}|${now.mins}|${now.surfUp}|${stay}|${id}`;
    if (key === rows.dataset.key) return;
    const same = (rows.dataset.key || '').startsWith('park|');
    rows.dataset.key = key;
    const was = rows.scrollTop;
    const focus = document.activeElement && document.activeElement.dataset.lot;
    rows.replaceChildren(
      ...spots.map((n) => {
        const li = el('li');
        const b = N.parking.row(n, true);
        b.dataset.lot = n.spot.id;
        b.setAttribute('aria-pressed', String(n.spot.id === id));
        b.addEventListener('click', () => pickPark(n.spot.id, 'list'));
        li.append(b);
        return li;
      }),
    );
    rows.scrollTop = same ? was : 0;
    if (focus) $(`[data-lot="${focus}"]`, rows)?.focus({ preventScroll: true });
  }
  chips.forEach((c) =>
    c.addEventListener('click', () => {
      const { m } = c.dataset;
      if (m === 'parking') {
        // Not a filter either: it takes the map over, or gives it back.
        const up = park;
        if (mode || find.value || only) {
          mode = '';
          find.value = '';
          only = undefined;
          filter();
        }
        if (up) pick(undefined);
        else getParks().then(() => openPark(), () => tell('Parking didn’t load. Check your connection and try again.'));
        return;
      }
      if (m === 'buses') {
        const up = fleet;
        if (mode || find.value || only) {
          mode = '';
          find.value = '';
          only = undefined;
          filter();
        }
        if (up) pick(undefined);
        else getBuses().then(() => openBuses(), () => tell('The buses didn’t load. Check your connection and try again.'));
        return;
      }
      if (RIDE[m]) {
        // The ferry and the bus aren't a filter: their chip puts them up, or takes them down again.
        const up = ride && ride.kind === m;
        if (mode || find.value || only) {
          mode = '';
          find.value = '';
          only = undefined;
          filter();
        }
        if (up) pick(undefined);
        else getRides().then(() => rides[m] && pickStop(m));
        return;
      }
      mode = mode === m ? '' : m;
      filter(true);
      address();
    }),
  );
  let typing;
  find.addEventListener('input', () => {
    clearTimeout(typing);
    typing = setTimeout(() => filter(true), 160);
  });
  find.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && list.length && picks) {
      e.preventDefault();
      find.blur();
      pick(list[0], { from: 'list' });
    }
  });
  function address() {
    const q = new URLSearchParams();
    if (mode) q.set('show', mode);
    if (park) {
      q.set('show', 'parking');
      if (park.id) q.set('spot', park.id);
    } else if (fleet) {
      q.set('show', 'buses');
      if (fleet.trip) [['trip', fleet.trip], ['on', N.now().date]].forEach(([k, v]) => q.set(k, v));
    } else if (ride) {
      q.set('show', ride.kind);
      if (ride.at >= 0) q.set('stop', String(ride.at + 1));
    } else if (picked) q.set('place', picked.i);
    chips.forEach((c) => c.setAttribute('aria-pressed', String(park ? c.dataset.m === 'parking' : fleet ? c.dataset.m === 'buses' : ride ? c.dataset.m === ride.kind : c.dataset.m === mode)));
    try {
      history.replaceState(null, '', location.pathname + (q.size || String(q) ? `?${q}` : ''));
    } catch { /* a page shown inside another can't change its address */ }
  }
  N.saved.onChange(() => {
    if (mode === 'saved') filter();
    else setPins(true);
  });
  N.everyMinute(() => {
    if (!all.length) return;
    setTonight(onDays);
    busChip();
    if (park) seePark();
    else if (fleet) seeBuses();
    else if (mode === 'open' || mode === 'on') filter();
    else settle();
  });

  $('.mp-in', box).addEventListener('click', () => zoomBy(2));
  $('.mp-out', box).addEventListener('click', () => zoomBy(0.5));
  // Near me: asked for only when it's tapped, used only here, sent nowhere.
  const near = $('.mp-near', box);
  const oops = $('.mp-oops', box);
  const tell = (words) => {
    oops.textContent = words;
    oops.hidden = false;
    clearTimeout(tell.t);
    tell.t = setTimeout(() => (oops.hidden = true), 5000);
  };
  if (!navigator.geolocation) near.hidden = true;
  near.addEventListener('click', () => {
    near.classList.add('busy');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        near.classList.remove('busy');
        const [x, y] = place(coords.latitude, coords.longitude);
        if (x < 0 || y < 0 || x > G.w || y > G.h) return tell('You’re off this map for now. See you in Noosa.');
        you = { x, y, lat: coords.latitude, lng: coords.longitude };
        delete rows.dataset.key;
        go({ x, y, s: Math.max(V.s, scaleOf(15)) });
      },
      () => {
        near.classList.remove('busy');
        tell('We couldn’t find where you are. Check this site can use your location.');
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    );
  });

  // ---------------------------------------------------------------- start

  let onDays = {};
  const wanted = new URLSearchParams(location.search);
  // A planned day (js/plan.js) sends its own places: just those, till a chip or a word is used.
  const day = (wanted.get('ids') || '').split(',').filter((id) => /^[a-z0-9-]+$/.test(id));
  if (day.length) only = new Set(day);
  Promise.all([fetch(N.at(page.dataset.ground)).then((r) => (r.ok ? r.json() : Promise.reject(r.status))), N.places(), document.fonts ? document.fonts.load('600 12px Manrope').catch(() => {}) : undefined, bangs && N.newYear().then((n) => (sky = new Set(n.shows.map((s) => s.placeId))), () => {})])
    .then(([ground, places]) => {
      build(ground);
      all = places.places
        .map((p) => {
          const [X, Y] = place(p.y, p.x);
          return Object.assign(p, { X, Y, q: ` ${plain(`${p.n} ${p.m} ${p.k || ''}`)}` });
        })
        .filter((p) => p.X > 0 && p.Y > 0 && p.X < G.w && p.Y < G.h);
      onDays = places.on || {};
      setTonight(onDays);
      list = all;
      const asked = wanted.get('show');
      const stop = Number(wanted.get('stop')) - 1;
      mode = !RIDE[asked] && asked !== 'parking' && asked !== 'buses' && chips.some((c) => c.dataset.m === asked) ? asked : '';
      size();
      // Opens on Tewantin to Sunshine Beach, like the app's.
      const [x0, y0] = place(-26.372, 153.028);
      const [x1, y1] = place(-26.425, 153.122);
      show({ x0, y0, x1, y1 }, { most: 14 });
      hold();
      const first = all.find((p) => p.i === wanted.get('place'));
      filter(!first && !!mode);
      if (only && list.length) {
        // Room round the edge, clear of the buttons.
        const b = around(list);
        const [w, h] = [(b.x1 - b.x0) * 0.12, (b.y1 - b.y0) * 0.12];
        show({ x0: b.x0 - w, x1: b.x1 + w, y0: b.y0 - h, y1: b.y1 + h }, { most: 15.5 });
      }
      if (first) pick(first, { from: 'list', quietly: true });
      if (asked === 'parking' && !first)
        getParks().then(() => openPark(parks.spotsOn(parks.whenOf().date).some((s) => s.id === wanted.get('spot')) ? wanted.get('spot') : undefined), () => tell('Parking didn’t load. Check your connection and try again.'));
      // A planned trip's link is for the day it was made: after that, it's just the buses.
      if (asked === 'buses' && !first)
        getBuses().then(() => openBuses(wanted.get('on') === N.now().date ? wanted.get('trip') || undefined : undefined), () => tell('The buses didn’t load. Check your connection and try again.'));
      if (page.dataset.rides)
        getRides().then(() => {
          busChip();
          if (first || !RIDE[asked] || !rides[asked] || (asked === 'bus' && !busNow())) return;
          pickStop(asked, rides[asked].s[stop] ? stop : undefined);
        });
      page.classList.add('ready');
      requestAnimationFrame(() => requestAnimationFrame(() => (ready = true)));
      new ResizeObserver(size).observe(box);
    })
    .catch(() => {
      page.classList.add('failed');
      tell('The map didn’t load. Check your connection and try again.');
    });
})();
