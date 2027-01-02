// The timetable behind the bus trip planner (js/bus.js here, src/lib/busTrip.ts in the app): Translink's
// own published schedule for the nine bus routes round Noosa, cut down from all of South East Queensland
// to one small file, /bus-times/times.json. The website and the app both read that file.
//
// Translink's open data is CC BY 4.0, free and needs no key: https://translink.com.au/about-translink/open-data
// Say where it came from wherever it shows, never use their logo, and never suggest they run or back us.
//
// The build runs this twice a day. Translink puts a new schedule out each night. If it can't be fetched,
// or doesn't look whole, the file from last time stays: it always holds the weeks ahead.
//   node scripts/bus-data.mjs            fetch it and write the file
//   node scripts/bus-data.mjs <zip>      the same from a copy on disk
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createInflateRaw, inflateRawSync } from 'node:zlib';
import { Readable } from 'node:stream';

const URL_ZIP = 'https://gtfsrt.api.translink.com.au/GTFS/SEQ_GTFS.zip';
export const BUS_FILE = 'bus-times/times.json';
/** The routes we cover. The free holiday bus (065) isn't in Translink's data at all. */
export const ROUTES = ['620', '622', '626', '627', '628', '629', '630', '631', '632'];
const DAYS = 35;
const WAIT_MS = 90 * 1000;

/**
 * The places people ask for, under the name they'd use, and the stop ids that serve each. They come
 * first in the picker. Ids are on Translink's own stop signs. One that's gone from the schedule is
 * left out, and the build says so.
 */
const PLACES = [
  ['Hastings Street', 'Noosa Heads station', ['320840', '320841']],
  ['Noosa Junction', 'Noosa Junction station', ['320842', '320843']],
  ['Gympie Terrace', 'Stop at Ely Park', ['301752', '301756']],
  ['Noosa Civic', 'Shopping centre', ['301499']],
  ['Tewantin', 'Tewantin Central', ['321247', '301504']],
  ['Sunshine Beach', 'Duke Street', ['302188']],
  ['Sunrise Beach', 'David Low Way', ['301800', '301799']],
  ['Peregian Beach', 'David Low Way', ['301781', '301785']],
  ['Coolum Beach', 'David Low Way', ['321238', '301584']],
  ['Eumundi Markets', 'Memorial Drive', ['321240', '301617']],
  ['Cooroy', 'Cooroy station', ['321239', '301598']],
  ['Pomona', 'Reserve Street', ['302169', '302170']],
  ['Yandina', 'Yandina station', ['317608', '301849']],
  ['Nambour', 'Nambour station', ['301495']],
  ['Sunshine Coast Airport', 'Marcoola', ['302267']],
  ['Maroochydore', 'Maroochydore station', ['320836', '320837']],
];

// ---- reading the zip ------------------------------------------------------------------------------

/** Where each file sits in the zip, from the list at its end. */
function entries(buf) {
  let end = buf.length - 22;
  while (end >= 0 && buf.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw new Error("that isn't a whole zip");
  const out = {};
  let at = buf.readUInt32LE(end + 16);
  for (let n = buf.readUInt16LE(end + 10); n > 0; n--) {
    if (buf.readUInt32LE(at) !== 0x02014b50) throw new Error('the zip list is broken');
    const [size, nameLen, extra, note, head] = [buf.readUInt32LE(at + 20), buf.readUInt16LE(at + 28), buf.readUInt16LE(at + 30), buf.readUInt16LE(at + 32), buf.readUInt32LE(at + 42)];
    const name = buf.toString('utf8', at + 46, at + 46 + nameLen);
    const from = head + 30 + buf.readUInt16LE(head + 26) + buf.readUInt16LE(head + 28);
    out[name] = buf.subarray(from, from + size);
    at += 46 + nameLen + extra + note;
  }
  return out;
}

function splitLine(line) {
  if (!line.includes('"')) return line.split(',');
  const out = [];
  let [cell, quoted] = ['', false];
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (quoted && line[i + 1] === '"') cell += line[++i];
      else quoted = !quoted;
    } else if (c === ',' && !quoted) {
      out.push(cell);
      cell = '';
    } else cell += c;
  }
  return [...out, cell];
}

/** A small table, as objects. */
function table(raw) {
  const [head, ...lines] = inflateRawSync(raw).toString('utf8').replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean);
  const cols = splitLine(head);
  return lines.map((l) => Object.fromEntries(splitLine(l).map((v, i) => [cols[i], v])));
}

/** The big tables (stop_times is over 200 MB), a line at a time, keeping only what `want` says yes to. */
async function bigTable(raw, want) {
  const out = [];
  let [cols, rest] = [undefined, ''];
  const line = (l) => {
    if (!l) return;
    if (!cols) cols = splitLine(l.replace(/^\uFEFF/, ''));
    else if (want(l.slice(0, l.indexOf(',')).replace(/"/g, ''))) out.push(Object.fromEntries(splitLine(l).map((v, i) => [cols[i], v])));
  };
  const chunks = Readable.from(
    (function* () {
      for (let i = 0; i < raw.length; i += 1 << 16) yield raw.subarray(i, i + (1 << 16));
    })(),
  ).pipe(createInflateRaw());
  chunks.setEncoding('utf8');
  for await (const chunk of chunks) {
    const lines = (rest + chunk).split(/\r?\n/);
    rest = lines.pop();
    lines.forEach(line);
  }
  line(rest);
  return out;
}

// ---- working it out -------------------------------------------------------------------------------

const mins = (t) => {
  const [h, m, s] = t.split(':').map(Number);
  return h * 60 + m + Math.round((s || 0) / 60);
};
const isoOf = (d) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`;
const addDays = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const KM_LAT = 110.8;
const KM_LNG = 111.32 * Math.cos((26.45 * Math.PI) / 180);
const km = (a, b) => Math.hypot((a[0] - b[0]) * KM_LAT, (a[1] - b[1]) * KM_LNG);
const five = (n) => Math.round(Number(n) * 1e5) / 1e5;

/** How far a point is off the line between two others, in km. */
function offLine(p, a, b) {
  const [px, py, bx, by] = [(p[1] - a[1]) * KM_LNG, (p[0] - a[0]) * KM_LAT, (b[1] - a[1]) * KM_LNG, (b[0] - a[0]) * KM_LAT];
  const len = bx * bx + by * by;
  const t = len ? Math.max(0, Math.min(1, (px * bx + py * by) / len)) : 0;
  return Math.hypot(px - bx * t, py - by * t);
}
/** The same line with fewer points, never more than `tol` km from the real one. */
function simplify(line, tol) {
  if (line.length < 3) return line;
  let [far, at] = [0, 0];
  for (let i = 1; i < line.length - 1; i++) {
    const d = offLine(line[i], line[0], line[line.length - 1]);
    if (d > far) [far, at] = [d, i];
  }
  return far <= tol ? [line[0], line[line.length - 1]] : [...simplify(line.slice(0, at + 1), tol).slice(0, -1), ...simplify(line.slice(at), tol)];
}
/** Points no further apart than 20 m, so a stop always has one beside it. */
const filled = (line) =>
  line.flatMap((p, i) => {
    if (!i) return [p];
    const n = Math.ceil(km(line[i - 1], p) / 0.02);
    return Array.from({ length: n }, (_, k) => [0, 1].map((x) => line[i - 1][x] + ((p[x] - line[i - 1][x]) * (k + 1)) / n));
  });

/**
 * The road a run takes, and where along it each stop is. Buses double back and loop, so the stops are
 * matched in order, all together, for the least total distance, not each to its nearest bit of road.
 */
function roadOf(shape, stops) {
  const line = filled(shape);
  let best = line.map((p) => km(p, stops[0]));
  const from = [];
  for (let s = 1; s < stops.length; s++) {
    const back = new Int32Array(line.length);
    const next = new Array(line.length).fill(Infinity);
    let [low, lowAt] = [Infinity, 0];
    for (let i = 0; i < line.length; i++) {
      if (best[i] < low) [low, lowAt] = [best[i], i];
      back[i] = lowAt;
      next[i] = low + km(line[i], stops[s]);
    }
    from.push(back);
    best = next;
  }
  let at = best.indexOf(Math.min(...best));
  const cuts = [at];
  for (let s = from.length - 1; s >= 0; s--) cuts.unshift((at = from[s][at]));
  const road = [line[cuts[0]]];
  const marks = [0];
  for (let s = 1; s < cuts.length; s++) {
    if (cuts[s] > cuts[s - 1]) road.push(...simplify(line.slice(cuts[s - 1], cuts[s] + 1), 0.005).slice(1));
    marks.push(road.length - 1);
  }
  const off = Math.max(...cuts.map((c, s) => km(line[c], stops[s])));
  return { road, marks, off };
}
/** Points as steps from the one before, in hundred thousandths of a degree: about a third the size. */
const packed = (road) => road.flatMap((p, i) => [0, 1].map((x) => Math.round(p[x] * 1e5) - (i ? Math.round(road[i - 1][x] * 1e5) : 0)));

/** "Noosa Junction station, stop A" is the station, and "stop A" which bit of it. */
function nameOf(stop) {
  const [, name, bay] = stop.stop_name.match(/^(.*?)(?:,\s*((?:platform|stop) \w+))?$/);
  return { name: name.replace(/\bTce\b/, 'Terrace').replace(/\bPde\b/, 'Parade').replace(/\bopp\b/, 'opposite'), bay: bay ?? '' };
}

export async function readSchedule(zip, today, readAt) {
  const files = entries(zip);
  const routes = new Map(table(files['routes.txt']).filter((r) => ROUTES.includes(r.route_short_name) && r.route_type === '3').map((r) => [r.route_id, r.route_short_name]));
  const trips = new Map(table(files['trips.txt']).filter((t) => routes.has(t.route_id)).map((t) => [t.trip_id, { ...t, rows: [] }]));
  const shapeIds = new Set([...trips.values()].map((t) => t.shape_id));
  const [rows, points] = await Promise.all([bigTable(files['stop_times.txt'], (id) => trips.has(id)), bigTable(files['shapes.txt'], (id) => shapeIds.has(id))]);
  rows.forEach((r) => trips.get(r.trip_id).rows.push(r));
  const shapes = new Map();
  for (const p of points.sort((a, b) => a.shape_pt_sequence - b.shape_pt_sequence)) {
    if (!shapes.has(p.shape_id)) shapes.set(p.shape_id, []);
    shapes.get(p.shape_id).push([Number(p.shape_pt_lat), Number(p.shape_pt_lon)]);
  }

  // Which days each service runs, from yesterday (its last buses run past midnight).
  const days = Array.from({ length: DAYS + 1 }, (_, i) => addDays(today, i - 1));
  const DOW = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const usual = new Map(table(files['calendar.txt']).map((c) => [c.service_id, c]));
  const changed = new Map();
  for (const c of table(files['calendar_dates.txt'] ?? Buffer.from([3, 0]))) changed.set(`${c.service_id}|${isoOf(c.date)}`, c.exception_type);
  const runsOn = (id, date) => {
    const change = changed.get(`${id}|${date}`);
    if (change) return change === '1';
    const c = usual.get(id);
    return !!c && isoOf(c.start_date) <= date && isoOf(c.end_date) >= date && c[DOW[new Date(`${date}T00:00:00Z`).getUTCDay()]] === '1';
  };

  const allStops = new Map(table(files['stops.txt']).map((s) => [s.stop_id, s]));
  const [stops, stopAt] = [[], new Map()];
  const stopIndex = (id) => {
    if (!stopAt.has(id)) {
      const s = allStops.get(id);
      if (!s) throw new Error(`stop ${id} isn't in the stops list`);
      const { name, bay } = nameOf(s);
      stopAt.set(id, stops.length);
      stops.push([id, name, s.stop_desc.split(',').pop().trim(), five(s.stop_lat), five(s.stop_lon), bay]);
    }
    return stopAt.get(id);
  };

  const [patterns, patternAt, timings, timingAt, services] = [[], new Map(), [], new Map(), new Map()];
  const seen = new Set();
  let worst = 0;
  const order = [...trips.values()].filter((t) => t.rows.length > 1 && days.some((d) => runsOn(t.service_id, d)));
  for (const t of order) t.rows.sort((a, b) => a.stop_sequence - b.stop_sequence);
  order.sort((a, b) => routes.get(a.route_id).localeCompare(routes.get(b.route_id)) || a.direction_id - b.direction_id || mins(a.rows[0].departure_time) - mins(b.rows[0].departure_time));
  for (const t of order) {
    const route = routes.get(t.route_id);
    const ids = t.rows.map((r) => stopIndex(r.stop_id));
    // The live feed counts stops from 1 up; a run that doesn't couldn't be matched to it.
    if (t.rows.some((r, i) => Number(r.stop_sequence) !== i + 1)) throw new Error(`trip ${t.trip_id} doesn't count its stops from 1`);
    const noOn = t.rows.flatMap((r, i) => (r.pickup_type === '1' ? [i] : []));
    const noOff = t.rows.flatMap((r, i) => (r.drop_off_type === '1' ? [i] : []));
    const pKey = [route, t.direction_id, t.trip_headsign, ids, t.shape_id, noOn, noOff].join('|');
    if (!patternAt.has(pKey)) {
      const { road, marks, off } = roadOf(shapes.get(t.shape_id) ?? ids.map((i) => [stops[i][3], stops[i][4]]), ids.map((i) => [stops[i][3], stops[i][4]]));
      worst = Math.max(worst, off);
      patternAt.set(pKey, patterns.length);
      patterns.push([route, Number(t.direction_id), t.trip_headsign, ids, noOn, noOff, packed(road), marks]);
    }
    const start = mins(t.rows[0].departure_time);
    const tKey = `${patternAt.get(pKey)}|${t.rows.map((r) => mins(r.departure_time) - start)}`;
    if (!timingAt.has(tKey)) {
      timingAt.set(tKey, timings.length);
      timings.push([patternAt.get(pKey), t.rows.map((r) => mins(r.departure_time) - start)]);
    }
    // The live feed is matched on the route, the way it's going, its start time and the day.
    const key = `${route}|${t.direction_id}|${start}|${t.service_id}`;
    if (seen.has(key)) console.warn(`Buses: two ${route}s start at the same time on ${t.service_id}`);
    seen.add(key);
    if (!services.has(t.service_id)) services.set(t.service_id, []);
    services.get(t.service_id).push(timingAt.get(tKey), start);
  }

  // Days that run the same services share a line.
  const names = [...services.keys()];
  const dates = Object.fromEntries(days.map((d) => [d, names.flatMap((id, i) => (runsOn(id, d) ? [i] : []))]).filter(([, on]) => on.length));
  const places = PLACES.flatMap(([name, where, ids]) => {
    const at = ids.filter((id) => stopAt.has(id)).map((id) => stopAt.get(id));
    if (at.length < ids.length) console.warn(`Buses: ${name} has lost a stop (${ids.filter((id) => !stopAt.has(id))})`);
    return at.length ? [[name, where, at]] : [];
  });
  const last = Object.keys(dates).pop();
  if (new Set(patterns.map((p) => p[0])).size < ROUTES.length) console.warn(`Buses: no runs for ${ROUTES.filter((r) => !patterns.some((p) => p[0] === r))}`);
  // A schedule with half its runs missing is worse than yesterday's.
  if (patterns.length < 15 || order.length < 400 || !last || last < addDays(today, 7)) throw new Error(`only ${order.length} runs up to ${last}`);
  if (worst > 0.15) console.warn(`Buses: a stop is ${Math.round(worst * 1000)} m off its route's line`);
  return { v: 1, read: readAt, stops, places, patterns, timings, services: [...services.values()], dates };
}

/** Fetches the schedule and writes the file. True when there's a file to use, new or old. */
export async function busTimesFile(root, today) {
  const path = `${root}/${BUS_FILE}`;
  const old = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : undefined;
  try {
    const res = await fetch(URL_ZIP, { signal: AbortSignal.timeout(WAIT_MS) });
    if (!res.ok) throw new Error(`it answered ${res.status}`);
    const made = new Date(res.headers.get('last-modified') ?? Date.now());
    // In Noosa's own day (UTC+10 all year).
    const readAt = new Date(made.getTime() + 36e6).toISOString().slice(0, 10);
    const data = await readSchedule(Buffer.from(await res.arrayBuffer()), today, readAt);
    writeFileSync(path, JSON.stringify(data));
    console.log(`Buses: ${data.timings.length} timings at ${data.stops.length} stops, to ${Object.keys(data.dates).pop()}`);
    return data;
  } catch (e) {
    console.warn(`Buses: Translink's schedule wasn't read (${e.message}), so ${old ? `the one from ${old.read} stays` : 'there is none'}`);
    return old;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
  const today = new Date(Date.now() + 36e6).toISOString().slice(0, 10);
  if (process.argv[2]) writeFileSync(`${root}/${BUS_FILE}`, JSON.stringify(await readSchedule(readFileSync(process.argv[2]), today, today)));
  else await busTimesFile(root, today);
}
