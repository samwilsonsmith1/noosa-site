// Every piece of wording that comes from the listings (Supabase) and from the files the app and
// this site share: what there is to translate, and which names stay as they are.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const read = (p) => JSON.parse(readFileSync(here(p), 'utf8'));
const SHARED = ['../long-weekend.json', '../day-trip.json', '../parking.json', '../surf-scenes.json', '../rides.json'];
const NOT_WORDS = new Set(['id', 'place', 'places', 'placeId', 'url', 'link', 'from', 'to', 'event', 'icon', 'spare', 'swap', 'read', 'about', 'photo', 'image']);

function* strings(o) {
  if (typeof o === 'string') yield o;
  else if (Array.isArray(o)) for (const v of o) yield* strings(v);
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (!NOT_WORDS.has(k)) yield* strings(v);
}

/** Everything a visitor reads that isn't a name, in the English it's written in. */
export function contentWords({ places = [], areas = [], categories = [], events = [], bigEvents = [], guides = [], bigDays = [] }, today) {
  const out = new Set();
  const add = (...list) => list.forEach((s) => s && typeof s === 'string' && /[a-z]{2}/i.test(s) && out.add(s.trim()));
  // Questions, answers and their lines. A line's first part is mostly a time or a date, which the app does by itself.
  const answers = (facts) => {
    for (const f of facts ?? []) if (!f.until || f.until >= today) add(f.q, f.a, f.link?.label, ...(f.rows ?? []).flatMap(([at, what, note]) => [/^(\d|(Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d)/.test(at) ? '' : at, what, note]));
  };
  categories.forEach((c) => add(c.name));
  areas.forEach((a) => add(a.name, a.blurb));
  for (const p of places) {
    add(p.kind, p.cuisine, p.best_time, p.tagline, p.action, p.list_hint, p.conditions_hint, p.booking_note, p.blurb, p.description, p.hero_line);
    for (const s of p.stops ?? []) add(s.blurb, s.day, s.kind !== 'stop' ? s.name : '');
  }
  for (const g of guides) {
    add(g.title, g.summary, g.good_when);
    for (const s of g.stops ?? []) for (const [k, v] of Object.entries(s)) if (!['placeId', 'place_id', 'time', 'sun', 'place'].includes(k)) add(v);
  }
  for (const e of events) if (!e.on_date || e.on_date >= today) add(e.title, e.blurb);
  for (const b of bigEvents) {
    add(b.name, b.blurb, b.description, b.usually, b.where_text);
    (b.ideas ?? []).forEach((i) => add(i.line));
    answers(b.facts);
  }
  // The days people look up: questions, answers and the lines of each (the app's Holidays pages).
  for (const d of bigDays) {
    add(d.name, d.headline, d.blurb, d.lead);
    for (const e of d.dates ?? []) add(e.label, ...(e.days ?? []).map((x) => x.label));
    answers(d.facts);
  }
  for (const f of SHARED) for (const s of strings(read(f))) if (s.includes(' ') && /[a-z]{3}/.test(s) && !/^(M|https?:)/.test(s)) add(s);
  // Month by month, a sentence at a time: the same few are in most months, and the lookup goes by sentence.
  for (const s of strings(read('../months.json'))) if (!/\.jpg$|^https?:|^\/|^\d\d:|^([Jj]anuary|[Ff]ebruary|[Mm]arch|[Aa]pril|[Mm]ay|[Jj]une|[Jj]uly|[Aa]ugust|[Ss]eptember|[Oo]ctober|[Nn]ovember|[Dd]ecember|(seaW|seaM|seaC|surf[BS]|whales|turtles|flowers|pack)\w*)$/.test(s)) add(...s.split(/(?<=[.?]) (?=[A-Z])/));
  return [...out].filter((s) => !/\.jpg$/.test(s));
}

// Localities with words in them ("Pick-up in Noosa") are translated, not kept.
const WORDY = ['about', 'pickup', 'Picks up', 'Up the beach', 'ferry, Tew', 'jetty', 'aerodrome', 'day-use', ' and '];
const BRANDS = ['noosa', 'Queensland', 'Everglades', 'Cooroy', 'Facebook', 'Instagram', 'TikTok', 'Google Maps', 'OpenTable', 'SevenRooms', 'NowBookIt', 'FareHarbor', 'Rezdy', 'Toast', 'Oztix', 'Humanitix', 'Eventbrite', 'TryBooking', 'Courtesy of Tourism and Events Queensland', 'Noosa App', 'The Noosa App', 'App Store'];

/** Names that read the same in every language, ahead of any word that looks like one ("Mine", "Season"). */
export function keepNames({ places = [], areas = [], events = [], bigEvents = [], guides = [] }, languages) {
  const keep = new Set([...BRANDS, 'English', ...languages.map((l) => l.name)]);
  places.forEach((p) => keep.add(p.name));
  areas.forEach((a) => a.id !== 'hinterland' && [a.name, a.short].forEach((x) => x && keep.add(x)));
  places.forEach((p) => p.locality && !WORDY.some((w) => p.locality.includes(w)) && keep.add(p.locality));
  for (const o of [...places, ...bigEvents, ...guides])
    for (const i of o.owned_photos ?? [])
      if (i && typeof i === 'object') {
        // A photo's title and credit stay as they were given. Its parts too, as some screens join them.
        for (const s of [i.caption, i.credit]) if (s) [s, ...s.split(', ')].forEach((x) => x.length > 3 && keep.add(x));
      }
  events.forEach((e) => e.where_text && keep.add(e.where_text));
  // Where each bus ends up, and the stations with a platform to say ("Noosa Heads station, platform 2").
  const bus = read('../../bus-times/times.json');
  bus.patterns.forEach((p) => keep.add(p[2]));
  bus.stops.forEach((s) => s[5] && keep.add(s[1]));
  return [...keep];
}
