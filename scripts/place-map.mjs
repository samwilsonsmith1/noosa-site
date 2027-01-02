// The small map on each place's own page: a piece of our own map (map/noosa.json, OpenStreetMap's
// data) cut out around the place and drawn as an SVG inside the page, so it shows at once, with
// no script and no map service.
import { readFileSync } from 'node:fs';

const RAD = Math.PI / 180;
const EARTH = 6378137;
const C = { land: '#F1F4F1', park: '#D3E3CC', forest: '#E1EADC', green: '#E3ECDD', sand: '#ECEAE1', water: '#BFDDE8', road: '#FFFFFF', edge: '#DCE3E5', word: '#5F6E76', track: '#8FA88C', walk: '#5F7F5C' };
const LAND = ['forest', 'green', 'park', 'sea', 'water', 'sand'];
const TONE = { sea: C.water };
// A road's width in the picture, biggest road first, and the zoom each size comes in at.
const WIDE = [9, 7.5, 6, 4.2];

export function placeMaps(root) {
  const m = JSON.parse(readFileSync(new URL('map/noosa.json', root), 'utf8'));
  const mercY = (lat) => EARTH * Math.log(Math.tan(Math.PI / 4 + (lat * RAD) / 2));
  const xy = (lat, lng) => [(EARTH * (lng - m.west) * RAD) / m.unit, (mercY(m.north) - mercY(lat)) / m.unit];

  const latLng = (x, y) => [(2 * Math.atan(Math.exp((mercY(m.north) - y * m.unit) / EARTH)) - Math.PI / 2) / RAD, m.west + (x * m.unit) / EARTH / RAD];

  const open = (code) => {
    const pts = [[code[0], code[1]]];
    const b = [code[0], code[1], code[0], code[1]];
    for (let i = 2; i < code.length; i += 2) {
      const p = [pts.at(-1)[0] + code[i], pts.at(-1)[1] + code[i + 1]];
      pts.push(p);
      if (p[0] < b[0]) b[0] = p[0];
      if (p[1] < b[1]) b[1] = p[1];
      if (p[0] > b[2]) b[2] = p[0];
      if (p[1] > b[3]) b[3] = p[1];
    }
    return { pts, b };
  };
  const layers = Object.fromEntries(LAND.map((k) => [k, m[k].map(open)]));
  const roads = m.roads.map(([r, name, code]) => ({ r, name, ...open(code) }));
  const tracks = m.tracks.map(open);
  const near = (o, f) => o.b[2] > f[0] && o.b[0] < f[2] && o.b[3] > f[1] && o.b[1] < f[3];

  /** A ring cut to the frame, side by side (Sutherland and Hodgman). */
  function cutRing(pts, f) {
    const sides = [
      [(p) => p[0] >= f[0], (a, b) => [f[0], a[1] + ((b[1] - a[1]) * (f[0] - a[0])) / (b[0] - a[0])]],
      [(p) => p[0] <= f[2], (a, b) => [f[2], a[1] + ((b[1] - a[1]) * (f[2] - a[0])) / (b[0] - a[0])]],
      [(p) => p[1] >= f[1], (a, b) => [a[0] + ((b[0] - a[0]) * (f[1] - a[1])) / (b[1] - a[1]), f[1]]],
      [(p) => p[1] <= f[3], (a, b) => [a[0] + ((b[0] - a[0]) * (f[3] - a[1])) / (b[1] - a[1]), f[3]]],
    ];
    let out = pts;
    for (const [inside, cross] of sides) {
      const from = out;
      out = [];
      for (let i = 0; i < from.length; i++) {
        const a = from[(i + from.length - 1) % from.length];
        const b = from[i];
        if (inside(b)) {
          if (!inside(a)) out.push(cross(a, b));
          out.push(b);
        } else if (inside(a)) out.push(cross(a, b));
      }
      if (out.length < 3) return [];
    }
    return out;
  }
  /** A line's pieces inside the frame: whole steps, so it runs a little over the edge, where it's hidden. */
  function cutLine(pts, f) {
    const out = [];
    let run = [];
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]];
      const out1 = Math.max(a[0], b[0]) < f[0] || Math.min(a[0], b[0]) > f[2] || Math.max(a[1], b[1]) < f[1] || Math.min(a[1], b[1]) > f[3];
      if (out1) {
        if (run.length) out.push(run);
        run = [];
      } else {
        if (!run.length) run.push(a);
        run.push(b);
      }
    }
    if (run.length) out.push(run);
    return out;
  }

  /**
   * The picture around a place: `metres` across, in a frame `w` by `h`. `route` is a walk's track
   * (lists of [lat, lng]), drawn over it, and then the frame holds the whole track. With `points`
   * ({ lat, lng }) the frame holds them all, and `at` says where each one landed. `color` is the
   * track's own, where it isn't a walk's.
   */
  return function placeMap(place, { w = 640, h = 420, metres = 1300, route, points, color = C.walk } = {}) {
    const lat = Number(place.lat);
    const lng = Number(place.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return undefined;
    let [cx, cy] = xy(lat, lng);
    const [px, py] = [cx, cy];
    if (cx < 0 || cy < 0 || cx > m.w || cy > m.h) return undefined;
    let s = w / (metres / Math.cos(lat * RAD) / m.unit); // picture steps a map step
    const track = Array.isArray(route) ? route.map((seg) => seg.map(([a, b]) => xy(a, b))).filter((seg) => seg.length > 1) : [];
    const dots = (points ?? []).map((p) => xy(p.lat, p.lng));
    if (dots.length) {
      metres = Infinity;
      s = Infinity;
    }
    if (track.length || dots.length) {
      const pts = [...track.flat(), ...dots, [px, py]];
      const [x0, x1] = [Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[0]))];
      const [y0, y1] = [Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1]))];
      s = Math.min(s, (w - (dots.length ? 130 : 90)) / Math.max(1, x1 - x0), (h - 110) / Math.max(1, y1 - y0));
      cx = (x0 + x1) / 2;
      cy = (y0 + y1) / 2 - 14 / s;
    }
    const f = [cx - w / 2 / s - 8 / s, cy - h / 2 / s - 8 / s, cx + w / 2 / s + 8 / s, cy + h / 2 / s + 8 / s];
    const at = (p) => `${Math.round((p[0] - cx) * s + w / 2)} ${Math.round((p[1] - cy) * s + h / 2)}`;
    const line = (pts) => {
      const words = pts.map(at).filter((p, i, all) => p !== all[i - 1]);
      return words.length > 1 ? `M${words.join('L')}` : '';
    };
    const parts = [];
    for (const key of LAND) {
      const d = layers[key].filter((o) => near(o, f)).map((o) => { const r = line(cutRing(o.pts, f)); return r && `${r}z`; }).join('');
      if (d) parts.push(`<path fill="${TONE[key] ?? C[key]}" fill-rule="evenodd" d="${d}"/>`);
    }
    // Further out, only the bigger roads and thinner.
    const across = w / s * m.unit * Math.cos(lat * RAD);
    const thin = Math.min(1, Math.max(0.3, 1300 / across + 0.12));
    const sizes = across > 9000 ? [0, 1] : across > 4200 ? [0, 1, 2] : [0, 1, 2, 3];
    const here = roads.filter((o) => sizes.includes(o.r) && near(o, f));
    const paths = tracks.filter((o) => near(o, f)).flatMap((o) => cutLine(o.pts, f)).map(line).join('');
    if (paths && across < 6000) parts.push(`<path fill="none" stroke="${C.track}" stroke-width="1.6" stroke-dasharray="4 4" d="${paths}"/>`);
    const byRank = sizes.map((r) => [r, here.filter((o) => o.r === r).flatMap((o) => cutLine(o.pts, f)).map(line).join('')]).filter(([, d]) => d).reverse();
    for (const [r, d] of byRank) parts.push(`<path fill="none" stroke="${C.edge}" stroke-width="${(WIDE[r] * thin + 2).toFixed(1)}" d="${d}"/>`);
    for (const [r, d] of byRank) parts.push(`<path fill="none" stroke="${C.road}" stroke-width="${(WIDE[r] * thin).toFixed(1)}" d="${d}"/>`);

    // A few street names, along their longest straight run, clear of the pin and of each other.
    const taken = [[(px - cx) * s + w / 2 - 34, (py - cy) * s + h / 2 - 64, (px - cx) * s + w / 2 + 34, (py - cy) * s + h / 2 + 12]];
    const names = [];
    const runs = here
      .filter((o) => o.name)
      .flatMap((o) => cutLine(o.pts, f).map((pts) => ({ o, ...straight(pts) })))
      .filter((r) => r.len)
      .sort((a, b) => a.o.r - b.o.r || b.len - a.len);
    for (const r of runs) {
      if (names.length >= 9) break;
      if (names.some((n) => n.name === r.o.name)) continue;
      const wide = r.o.name.length * 7.4 + 8;
      if (r.len * s < wide) continue;
      const x = (r.x - cx) * s + w / 2;
      const y = (r.y - cy) * s + h / 2;
      const hw = (Math.abs(Math.cos(r.a)) * wide + Math.abs(Math.sin(r.a)) * 16) / 2;
      const hh = (Math.abs(Math.sin(r.a)) * wide + Math.abs(Math.cos(r.a)) * 16) / 2;
      const box = [x - hw, y - hh, x + hw, y + hh];
      if (box[0] < 6 || box[1] < 6 || box[2] > w - 6 || box[3] > h - 6) continue;
      if (taken.some((t) => t[0] < box[2] && t[2] > box[0] && t[1] < box[3] && t[3] > box[1])) continue;
      taken.push(box);
      names.push({ name: r.o.name, text: `<text transform="translate(${x.toFixed(0)} ${y.toFixed(0)}) rotate(${((r.a * 180) / Math.PI).toFixed(1)})" dy=".34em">${r.o.name.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>` });
    }
    if (track.length) {
      const d = track.map(line).join('');
      parts.push(`<path fill="none" stroke="#fff" stroke-width="9" d="${d}"/><path fill="none" stroke="${color}" stroke-width="5" d="${d}"/>`);
    }
    if (names.length) parts.push(`<g class="pm-n">${names.map((n) => n.text).join('')}</g>`);
    return {
      svg: `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="${w}" height="${h}" fill="${C.land}"/>${parts.join('')}</svg>`,
      at: dots.map(([x, y]) => [((x - cx) * s + w / 2) / w, ((y - cy) * s + h / 2) / h]),
      x: ((px - cx) * s + w / 2) / w,
      y: ((py - cy) * s + h / 2) / h,
      // Its edges, so a script can put something else on it: north, west, south, east.
      frame: [...latLng(cx - w / 2 / s, cy - h / 2 / s), ...latLng(cx + w / 2 / s, cy + h / 2 / s)].map((n) => Number(n.toFixed(6))),
    };
  };
}

function straight(pts) {
  let best = { len: 0 };
  for (let i = 0; i < pts.length - 1; i++) {
    const a = Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0]);
    let j = i + 1;
    while (j < pts.length - 1) {
      const b = Math.atan2(pts[j + 1][1] - pts[j][1], pts[j + 1][0] - pts[j][0]);
      if (Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) > 0.14) break;
      j++;
    }
    const len = Math.hypot(pts[j][0] - pts[i][0], pts[j][1] - pts[i][1]);
    if (len > best.len) best = { len, x: (pts[i][0] + pts[j][0]) / 2, y: (pts[i][1] + pts[j][1]) / 2, a: Math.atan2(pts[j][1] - pts[i][1], pts[j][0] - pts[i][0]) };
  }
  if (best.a > Math.PI / 2) best.a -= Math.PI;
  if (best.a < -Math.PI / 2) best.a += Math.PI;
  return best;
}
