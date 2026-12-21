// Builds the pages that come from the app's own content in Supabase, so the website
// answers "what's on in Noosa this week" with the same events the app shows.
//
//   node scripts/build-pages.mjs                         (today, Noosa time)
//   BUILD_DATE=2026-12-20 node scripts/build-pages.mjs   (any day, for checking)
//
// It writes:
//   whats-on/              the next seven days, day by day
//   whats-on/live-music/   the same list, music only, plus the weekly regulars
//   whats-on/markets/      markets only
//   whats-on/trivia/       trivia only
//   free-holiday-bus/      Council's free summer loop bus (facts in BUS below)
//   new-years-eve/         what's on that night, late hours and getting home
//   christmas-day/         what's open on Christmas Day and Boxing Day
//   how-we-check/          who makes the guide and how the facts are checked
//   things-to-do/, where-to-eat/, beaches/, walks/, places/ and a page a place
//                          (all in scripts/answer-pages.mjs, called from here)
// and the "On in Noosa" strip between two marker comments on the home page, plus each
// page's line in sitemap.xml. The workflow .github/workflows/build-pages.yml runs it
// twice a day and publishes the site. Nothing else on the hand-written pages (home,
// business, privacy, terms) is touched.
//
// Rules these pages keep (the same ones the app keeps):
// - Every fact is written into the HTML. Nothing is fetched in the browser, so search
//   engines and AI readers, which mostly don't run JavaScript, see the whole list.
// - Events come out the way the app works them out (noosa: src/lib/events.ts and
//   src/lib/hours.ts). If that logic changes there, change it here too. Two things are
//   stricter here, see `listedOn`: a gig isn't listed on a day its venue has told us it's
//   shut, and on Christmas Day a weekly gig is only listed if it has that day's own times.
// - No happy hours or drink deals (Queensland Liquor Act s 142ZZC): the 'happy-hour'
//   kind is left out, and so is anything whose words read like a drinks deal.
// - A finish time we guessed (`ends_estimated`) is never shown: "from 8pm".
// - Opening hours are only ever the venue's own (`hours`, `special_hours`), never Google's.
// - Photos are only ever our own: a place's `owned_photos`, which live in our own Storage
//   bucket (ours, a business's own with its OK, or Tourism and Events Queensland's). Never
//   Google's, which the app shows live and never stores, so none can reach the website.
//   A credited photo is credited beside its listing every time. See `photoFor`.
// - A page is only rewritten when something on it changed, so its "Updated" date and its
//   date in the sitemap are honest.
// - If Supabase can't be read, or comes back nearly empty, nothing is written and the
//   run fails: the last good pages stay up, with their dates on them.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { answerPages } from './answer-pages.mjs';

// The public address and key the app itself ships with (read-only, published rows only).
const BASE = process.env.SUPABASE_URL || 'https://umktkwggbjhwotnvafjo.supabase.co';
const KEY = process.env.SUPABASE_KEY || 'sb_publishable_M7yFbPRsyRWmJ05qo6pfeg_fIoabeMV';

const SITE = 'https://noosaapp.com.au';
const APP_STORE = 'https://apps.apple.com/app/noosa-app-local-guide/id6828637417';
const APP_ID = '6828637417';
const ROOT = new URL('../', import.meta.url);
const DAYS_SHOWN = 7;
// The Christmas Day and New Year's Eve pages fill in from this many days before.
const SEASON_LEAD_DAYS = 45;

// The free holiday bus. Every fact is from Noosa Council's "Plan your holiday travel" page,
// read on the date in `read`. Each summer: read the page again, change these, and change
// SEASON in the app's src/lib/freeBus.ts to match.
const BUS = {
  source: 'https://www.noosa.qld.gov.au/Community/Transport-and-roads/Go-Noosa-Transport/Go-Noosa-Holidays',
  read: '2026-12-20',
  from: '2026-12-09',
  to: '2027-01-26',
  nye: '2026-12-31',
  summer: '2026 to 2027',
  dropOff: { from: '2026-12-24', to: '2027-01-03', shut: '2026-12-31' },
  surfClubCarPark: { shutFrom: '2026-12-23', reopens: '2027-01-05' },
  junctionParking: { from: '2026-12-09', to: '2027-01-26' },
};

// When the "How we check" page's words last changed.
const HOW_UPDATED = '2026-12-21';

// ---------------------------------------------------------------- dates (Noosa is UTC+10, no daylight saving)

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const noosaClock = () => new Date(Date.now() + 10 * 60 * 60 * 1000);
function noosaToday() {
  if (process.env.BUILD_DATE) return process.env.BUILD_DATE;
  return noosaClock().toISOString().slice(0, 10);
}
/** Minutes into today in Noosa. A set BUILD_DATE means the start of that day, unless BUILD_TIME ("13:30") says otherwise. */
function noosaMinutes() {
  if (process.env.BUILD_TIME) return minutesOf(process.env.BUILD_TIME) ?? 0;
  if (process.env.BUILD_DATE) return 0;
  const now = noosaClock();
  return now.getUTCHours() * 60 + now.getUTCMinutes();
}
const utc = (date) => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
const addDays = (date, n) => new Date(utc(date).getTime() + n * 864e5).toISOString().slice(0, 10);
const weekday = (date) => utc(date).getUTCDay();
const yearOf = (date) => utc(date).getUTCFullYear();
/** "Sunday 20 December" */
const dayAndDate = (date) => `${DAY_NAMES[weekday(date)]} ${utc(date).getUTCDate()} ${MONTHS[utc(date).getUTCMonth()]}`;
/** "Sunday 20 December 2026" */
const fullDate = (date) => `${dayAndDate(date)} ${yearOf(date)}`;
/** "20 December 2026", or "20 to 21 February 2027", or "26 February to 7 March 2027" */
function dateSpan(from, to) {
  const a = utc(from);
  const b = utc(to || from);
  const end = `${b.getUTCDate()} ${MONTHS[b.getUTCMonth()]} ${b.getUTCFullYear()}`;
  if (!to || to === from) return end;
  if (a.getUTCFullYear() !== b.getUTCFullYear()) return `${a.getUTCDate()} ${MONTHS[a.getUTCMonth()]} ${a.getUTCFullYear()} to ${end}`;
  if (a.getUTCMonth() !== b.getUTCMonth()) return `${a.getUTCDate()} ${MONTHS[a.getUTCMonth()]} to ${end}`;
  return `${a.getUTCDate()} to ${end}`;
}
const isChristmasDay = (date) => date.slice(5) === '12-25';

// ---------------------------------------------------------------- when an event is on (as in the app)

const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const dayIndex = (word) => DAYS.indexOf(word.slice(0, 3).toLowerCase());

function daysOf(first, last) {
  if (/^(daily|every ?day)$/i.test(first)) return [0, 1, 2, 3, 4, 5, 6];
  const from = dayIndex(first);
  const to = last ? dayIndex(last) : from;
  if (from < 0 || to < 0) return undefined;
  const days = [];
  for (let d = from; ; d = (d + 1) % 7) {
    days.push(d);
    if (d === to) break;
  }
  return days;
}

function minutesOf(time) {
  const m = /^(\d{1,2})[:.](\d{2})$/.exec(time.trim());
  if (!m) return undefined;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h <= 24 && min < 60 ? h * 60 + min : undefined;
}

/** "Fri 17:00-20:00; Sat-Sun 12:00-15:00 & 18:00-0:00" as [start, end] minutes for each day, Sunday first. */
function parseSchedule(text) {
  if (!text?.trim()) return undefined;
  const week = DAYS.map(() => []);
  for (const part of text.split(';')) {
    const m = /^\s*([A-Za-z]+)(?:\s*[-–]\s*([A-Za-z]+))?\s+(.+)$/.exec(part);
    if (!m) return undefined;
    const days = daysOf(m[1], m[2]);
    if (!days) return undefined;
    if (/^closed$/i.test(m[3].trim())) {
      for (const d of days) week[d] = [];
      continue;
    }
    const ranges = [];
    for (const r of m[3].split('&')) {
      const [a, b] = r.split(/[-–]/);
      const start = a ? minutesOf(a) : undefined;
      let end = b ? minutesOf(b) : undefined;
      // An event with no finish time isn't listed (the app doesn't list it either).
      if (start === undefined || end === undefined) return undefined;
      if (end <= start) end += 24 * 60; // runs past midnight
      ranges.push([start, end]);
    }
    for (const d of days) week[d] = ranges;
  }
  return week;
}

/** A changed day ("closed", or other times) from `special_hours`, by date or "from/to" range. A single date wins. */
function specialFor(special, date) {
  if (!special) return undefined;
  if (special[date] !== undefined) return special[date];
  for (const [key, value] of Object.entries(special)) {
    const [from, to] = key.split('/');
    if (to && date >= from && date <= to) return value;
  }
  return undefined;
}

/** The event's start and end minutes on a date, if it's on that day (the app's own rule). */
function rangesOn(event, date) {
  const special = event.on_date ? undefined : specialFor(event.special_hours, date);
  if (special !== undefined) return parseSchedule(`Daily ${special}`)?.[0] ?? [];
  if (event.on_date) return event.on_date === date ? (parseSchedule(`Daily ${event.times ?? ''}`)?.[0] ?? []) : [];
  return parseSchedule(event.schedule)?.[weekday(date)] ?? [];
}

/**
 * What this website lists for an event on a date. The app's rule, and then two more, because a page
 * that search engines and AI answers quote should only say what we can stand behind:
 * - Christmas Day: a weekly gig is only listed when it has that day's own times (most venues shut).
 * - Any day: not listed when its venue has told us it's shut that day, or open only at other hours.
 */
function listedOn(event, place, date) {
  const ranges = rangesOn(event, date);
  if (ranges.length === 0) return ranges;
  const weekly = !event.on_date;
  if (weekly && isChristmasDay(date) && specialFor(event.special_hours, date) === undefined) return [];
  const venue = specialFor(place.special_hours, date);
  if (venue === undefined) return ranges;
  if (/^closed$/i.test(String(venue).trim())) return [];
  const open = parseSchedule(`Daily ${venue}`)?.[0];
  if (!open) return ranges; // "11:30-late" and the like: open, with no finish to compare
  return ranges.some(([s, e]) => open.some(([from, to]) => s < to && e > from)) ? ranges : [];
}

// ---------------------------------------------------------------- words

/** 450 -> "7:30am", 720 -> "noon", 1440 -> "midnight" */
function clock(mins) {
  const m = mins % (24 * 60);
  if (m === 0) return 'midnight';
  if (m === 12 * 60) return 'noon';
  const h24 = Math.floor(m / 60);
  const min = m % 60;
  const h = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h}${min ? `:${String(min).padStart(2, '0')}` : ''}${h24 < 12 ? 'am' : 'pm'}`;
}
const upFirst = (s) => s.charAt(0).toUpperCase() + s.slice(1);
/** "7:30pm to 10pm", or "from 8pm" when the finish is our guess. */
const rangeWords = (event, [start, end]) => (event.ends_estimated ? `from ${clock(start)}` : `${clock(start)} to ${clock(end)}`);
/** All of an event's sessions that day: "9am to 11am and 1pm to 3pm". */
const timesWords = (event, ranges) => list(ranges.map((r) => rangeWords(event, r)));
/** "2026-12-20T19:30+10:00" */
const stamp = (date, mins) => {
  const day = mins >= 24 * 60 ? addDays(date, 1) : date;
  const m = mins % (24 * 60);
  return `${day}T${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}+10:00`;
};

/** A venue's own hours for a day in words: "10:30am to 6pm", "11:30am till late", "7am to 10am and noon to 4pm". */
function hoursWords(value) {
  const parts = [];
  for (const r of String(value).split('&')) {
    const [a, b] = r.trim().split(/[-–]/);
    const start = a ? minutesOf(a) : undefined;
    if (start === undefined) return undefined;
    if (/^late$/i.test((b ?? '').trim())) parts.push(`${clock(start)} till late`);
    else {
      const end = b ? minutesOf(b) : undefined;
      if (end === undefined) return undefined;
      parts.push(`${clock(start)} to ${clock(end)}`);
    }
  }
  return list(parts);
}

const KINDS = {
  'live-music': { label: 'Live music', one: 'live music session', many: 'live music sessions' },
  market: { label: 'Market', one: 'market', many: 'markets' },
  trivia: { label: 'Trivia', one: 'trivia night', many: 'trivia nights' },
  workshop: { label: 'Workshop or talk' },
  active: { label: 'Active' },
  event: { label: 'Event' },
};
const OTHER = { one: 'other event', many: 'other events' };
const THING = { one: 'listing', many: 'listings' };
const kindOf = (event) => KINDS[event.kind] ?? KINDS.event;

// Areas that are a region, not a town: the place's own locality says where it is.
const REGIONS = new Set(['hinterland', 'everglades', 'north-shore', 'coolum']);
function whereOf(place, areas) {
  const area = areas.get(place.area)?.name ?? '';
  const spot = (place.locality ?? '').trim();
  if (!spot) return area;
  if (REGIONS.has(place.area) || !area) return spot;
  if (spot.toLowerCase().includes(area.toLowerCase())) return spot;
  if (area.toLowerCase().includes(spot.toLowerCase())) return area;
  return `${spot}, ${area}`;
}

const SELLERS = [
  [/oztix\./i, 'Oztix'],
  [/moshtix\./i, 'Moshtix'],
  [/ticketek\./i, 'Ticketek'],
  [/ticketmaster\./i, 'Ticketmaster'],
  [/humanitix\./i, 'Humanitix'],
  [/eventbrite\./i, 'Eventbrite'],
  [/trybooking\./i, 'TryBooking'],
];
const ticketWords = (url) => {
  const seller = SELLERS.find(([re]) => re.test(url))?.[1];
  return seller ? `Tickets on ${seller}` : 'Tickets';
};

/** The venue's own site with our tags, so they see visits as "noosaapp / referral". */
function venueLink(url, placeId, campaign = 'whats_on_web') {
  const [beforeHash, hash] = url.split('#', 2);
  const joiner = beforeHash.includes('?') ? '&' : '?';
  const tagged = `${beforeHash}${joiner}utm_source=noosaapp&utm_medium=referral&utm_campaign=${campaign}&utm_content=${encodeURIComponent(placeId)}`;
  return hash === undefined ? tagged : `${tagged}#${hash}`;
}

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
const safeUrl = (url) => (/^https:\/\//i.test(url ?? '') ? url : undefined);
/** "3 markets", "1 market" */
const count = (n, kind) => `${n} ${n === 1 ? kind.one : kind.many}`;
/** "a, b and c" */
function list(items) {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}
/** A place's name as a link to its own site, when it has one. */
function placeName(place, campaign) {
  const site = safeUrl(place.website);
  return site ? `<a href="${esc(venueLink(site, place.id, campaign))}" rel="noopener">${esc(place.name)}</a>` : esc(place.name);
}

// Drink deals never go on the page, whatever kind a row was given.
const DRINK_DEAL = /happy hour|bottomless|free-flowing|2[- ]for[- ]1 drink|two[- ]for[- ]one drink|\$\d+ (beers?|wines?|cocktails?|drinks?|pints?|schooners?|spritz)/i;
const listable = (event) => event.kind !== 'happy-hour' && !DRINK_DEAL.test(`${event.title} ${event.blurb ?? ''}`);

// ---------------------------------------------------------------- photos (our own only)

// Where our own photos live. Anything that isn't under here is never shown.
const PHOTOS = `${BASE}/storage/v1/object/public/place-photos/`;
// What a listing's small photo should show first, by how well it says "this is the venue".
const VENUE_SHOWS = new Set(['outside', 'room', 'view', 'music', 'activity']);

/**
 * The small photo for a listing at a place, or undefined when we have none of our own:
 * { small, sharp, alt, credit, position }. Rules:
 * - only `owned_photos` in our own bucket that have the small copies (`sizes` 200 and 300,
 *   made by the app repo's scripts/photo-sizes.py), so a list never loads a 2 MB original;
 * - never an Unsplash photo (those are credited in a footer only, and these pages have no
 *   such credit), and a Tourism and Events Queensland photo only when it's marked for small
 *   use (`thumbnails`), as in the app's own lists;
 * - a gig (not a DJ night) prefers a photo of music there, then the place itself (its front, its room, the
 *   view) ahead of a plate of food, else the place's first photo, which is its best.
 */
/** Whether one of a place's `owned_photos` may go on the website at all (the rules above). */
function photoFits(p) {
  if (typeof p?.url !== 'string' || !p.url.startsWith(PHOTOS) || p.url.includes('/copies/')) return false;
  if (!Array.isArray(p.sizes) || !p.sizes.includes(200) || !p.sizes.includes(300)) return false;
  if (/unsplash/i.test(p.credit ?? '')) return false;
  if (/tourism and events queensland/i.test(p.credit ?? '') && p.thumbnails !== true) return false;
  return true;
}

function photoFor(place, event) {
  const fits = (place.owned_photos ?? []).filter(photoFits);
  if (fits.length === 0) return undefined;
  // Our music photos are of bands and soloists, so a DJ night keeps the place itself.
  const live = event?.kind === 'live-music' && !/\b(djs?|disco|vinyl)\b/i.test(event.title ?? '');
  const rank = (p) => {
    const shows = Array.isArray(p.shows) ? p.shows : [];
    if (live && shows.includes('music')) return 0;
    if (shows.length === 0 || shows.some((s) => VENUE_SHOWS.has(s))) return 1;
    return 2;
  };
  const best = Math.min(...fits.map(rank));
  const photo = fits.find((p) => rank(p) === best);
  const copy = (size) => photo.url.replace(PHOTOS, `${PHOTOS}copies/${size}/`);
  const pct = (n) => `${Math.round(Math.min(1, Math.max(0, Number(n))) * 100)}%`;
  const focus = photo.focus && Number.isFinite(Number(photo.focus.x)) && Number.isFinite(Number(photo.focus.y)) ? photo.focus : undefined;
  const credit = String(photo.credit ?? '').trim();
  return {
    small: copy(200),
    sharp: copy(300),
    alt: String(photo.caption ?? '').trim() || place.name,
    // "Photo courtesy of Tourism and Events Queensland", "Photo: Matso's".
    credit: !credit ? undefined : /^courtesy of /i.test(credit) ? `Photo c${credit.slice(1)}` : /^photo/i.test(credit) ? credit : `Photo: ${credit}`,
    position: focus ? `${pct(focus.x)} ${pct(focus.y)}` : undefined,
  };
}

// ---------------------------------------------------------------- read Supabase

async function table(name) {
  const res = await fetch(`${BASE}/rest/v1/${name}?select=*&order=sort`, { headers: { apikey: KEY } });
  if (!res.ok) throw new Error(`${name}: ${res.status} ${await res.text()}`);
  const rows = await res.json();
  if (!Array.isArray(rows)) throw new Error(`${name}: not a list`);
  return rows;
}

// ---------------------------------------------------------------- listings

/** One day's listings: one per event, its sessions that day together, earliest first. */
function dayOf(data, date, keep = () => true) {
  const rows = [];
  for (const event of data.events) {
    if (!keep(event)) continue;
    const place = data.places.get(event.place_id);
    if (!place) continue; // its venue isn't published
    const ranges = listedOn(event, place, date);
    if (ranges.length === 0) continue;
    rows.push({ event, place, date, ranges, where: whereOf(place, data.areas) });
  }
  rows.sort((a, b) => a.ranges[0][0] - b.ranges[0][0] || a.place.name.localeCompare(b.place.name));
  return { date, rows };
}

const weekOf = (data, today, keep) => Array.from({ length: DAYS_SHOWN }, (_, i) => dayOf(data, addDays(today, i), keep));

/** Festivals on in the week, and the next few after it. The free bus is never a festival. */
function festivals(bigEvents, today, lastDay) {
  const dated = bigEvents.filter((e) => e.id !== 'go-noosa-free-bus' && e.starts_on);
  const on = dated.filter((e) => e.starts_on <= lastDay && (e.ends_on || e.starts_on) >= today);
  const next = dated
    .filter((e) => e.starts_on > lastDay)
    .sort((a, b) => a.starts_on.localeCompare(b.starts_on))
    .slice(0, 4);
  return { on, next };
}

/** "Wednesdays and Saturdays, 7:30am to 2pm" from a weekly event's schedule. */
function everyWeekWords(event) {
  const week = parseSchedule(event.schedule);
  if (!week) return undefined;
  const groups = new Map(); // the times in words -> the days that have them, Monday first
  for (const d of [1, 2, 3, 4, 5, 6, 0]) {
    if (week[d].length === 0) continue;
    const words = timesWords(event, week[d]);
    groups.set(words, [...(groups.get(words) ?? []), d]);
  }
  const parts = [];
  for (const [words, days] of groups) {
    let when;
    if (days.length === 7) when = 'Every day';
    else {
      const order = [1, 2, 3, 4, 5, 6, 0];
      const at = days.map((d) => order.indexOf(d));
      const run = at.every((p, i) => i === 0 || p === at[i - 1] + 1);
      when = run && days.length >= 3 ? `${DAY_NAMES[days[0]]} to ${DAY_NAMES[days.at(-1)]}` : list(days.map((d) => `${DAY_NAMES[d]}s`));
    }
    parts.push(`${when}, ${words}`);
  }
  return parts.join('; ');
}

/** The first weekday a weekly event runs, Monday as 0, for sorting. */
function firstDay(event) {
  const week = parseSchedule(event.schedule) ?? [];
  const at = [1, 2, 3, 4, 5, 6, 0].findIndex((d) => week[d]?.length);
  return at < 0 ? 9 : at;
}

/** The Noosa Ferry's own word for a date: no ferries (with their note), or nothing to say. */
function ferryOn(data, date) {
  const ferry = data.places.get('noosa-ferry');
  const day = ferry?.timetable?.days?.find((d) => d.date === date);
  if (!ferry || !day) return undefined;
  const none = (day.toHastings ?? []).length === 0 && (day.toTewantin ?? []).length === 0;
  return { none, source: safeUrl(ferry.timetable.source) ?? safeUrl(ferry.website), checked: ferry.timetable.checked };
}

/**
 * Places with their own hours for a date: { open: [{place, words, named}], shut: [place] }, by name.
 * `named` is true when the venue gave that very date, false when the date only falls inside a
 * season of changed hours ("12 Dec to 26 Jan"), which says less about a public holiday.
 */
function holidayHours(data, date, keep = () => true) {
  const open = [];
  const shut = [];
  for (const place of data.places.values()) {
    if (!keep(place)) continue;
    const value = specialFor(place.special_hours, date);
    if (value === undefined) continue;
    if (/^closed$/i.test(String(value).trim())) shut.push(place);
    else {
      const words = hoursWords(value);
      if (words) open.push({ place, words, named: place.special_hours[date] !== undefined });
    }
  }
  const byName = (a, b) => a.name.localeCompare(b.name);
  return { open: open.sort((a, b) => byName(a.place, b.place)), shut: shut.sort(byName) };
}

// ---------------------------------------------------------------- the pages' shared frame

const CSS = `
  :root { --bg: #F3F5F5; --surface: #FFFFFF; --ink: #1F2D35; --ink-soft: #3B4950; --muted: #5D6A71; --hairline: #E1E6E8; --border: #D5DDE0; --laguna: #3F6E82; --gold: #F1CF6E; --tint: #E6EFF2; }
  * { box-sizing: border-box; }
  html { scroll-behavior: smooth; }
  @media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 16px/1.6 Manrope, system-ui, -apple-system, sans-serif; -webkit-font-smoothing: antialiased; }
  a { color: var(--laguna); }
  a:hover { color: #2F5566; }
  :focus-visible { outline: 2px solid var(--laguna); outline-offset: 2px; }
  [hidden] { display: none !important; }
  .wrap { max-width: 1200px; margin: 0 auto; padding: 0 24px; }
  header.wrap { padding-top: 20px; padding-bottom: 20px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
  .brand { display: flex; align-items: center; gap: 10px; text-decoration: none; color: var(--ink); }
  .brand img { width: 36px; height: 36px; border-radius: 9px; }
  .brand span { font-size: 24px; font-weight: 600; letter-spacing: -0.03em; }
  nav.main { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; }
  nav.main a { min-height: 44px; display: inline-flex; align-items: center; padding: 0 14px; font-size: 15px; font-weight: 500; color: var(--ink-soft); text-decoration: none; }
  nav.main a[aria-current] { color: var(--ink); font-weight: 600; }
  nav.main a.pill { padding: 0 20px; font-weight: 600; color: #fff; background: var(--ink); border-radius: 999px; }
  main { max-width: 760px; margin: 0 auto; padding: 40px 24px 72px; }
  .back { display: inline-flex; align-items: center; min-height: 44px; margin: -12px 0 4px; font-size: 14px; font-weight: 600; text-decoration: none; }
  .updated { display: flex; align-items: center; gap: 8px; margin: 0 0 14px; font-size: 14px; font-weight: 600; color: var(--laguna); }
  .dot { width: 8px; height: 8px; border-radius: 999px; background: var(--gold); flex: none; }
  h1 { margin: 0; font-size: 40px; line-height: 1.1; font-weight: 500; letter-spacing: -0.03em; }
  .range { margin: 10px 0 0; font-size: 20px; color: var(--ink-soft); }
  .lead { margin: 20px 0 0; font-size: 17px; color: var(--ink-soft); }
  .lead + .lead { margin-top: 10px; }
  .views { display: flex; flex-wrap: wrap; gap: 0 22px; margin: 26px 0 0; padding: 0; list-style: none; border-bottom: 1px solid var(--border); }
  .views a { min-height: 44px; display: inline-flex; align-items: center; margin-bottom: -1px; border-bottom: 2px solid transparent; color: var(--ink-soft); font-size: 15px; font-weight: 500; text-decoration: none; }
  .views a:hover { color: var(--ink); }
  .views a[aria-current] { color: var(--ink); font-weight: 600; border-bottom-color: var(--ink); }
  .days { display: flex; flex-wrap: wrap; gap: 8px; margin: 20px 0 0; padding: 0; list-style: none; }
  .days a { min-height: 44px; display: inline-flex; align-items: center; padding: 0 18px; border-radius: 999px; border: 1px solid var(--border); color: var(--ink-soft); font-size: 15px; font-weight: 500; text-decoration: none; }
  .days a:hover { border-color: var(--ink); color: var(--ink); }
  .days a.now { background: var(--ink); border-color: var(--ink); color: #fff; }
  .season { margin: 20px 0 0; font-size: 15px; color: var(--ink-soft); }
  .season a { font-weight: 600; }
  section { margin-top: 48px; scroll-margin-top: 16px; }
  h2 { margin: 0 0 4px; font-size: 22px; line-height: 1.25; font-weight: 500; letter-spacing: -0.02em; display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
  .tag { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border-radius: 999px; background: var(--tint); color: var(--laguna); font-size: 13px; font-weight: 600; letter-spacing: 0; }
  .count { margin: 0 0 14px; font-size: 14px; color: var(--muted); }
  .card { margin: 0; padding: 4px 20px; list-style: none; background: var(--surface); border-radius: 20px; }
  h2 + .card, h2 + .facts { margin-top: 14px; }
  .ev { display: grid; grid-template-columns: 148px minmax(0, 1fr); column-gap: 16px; padding: 18px 0; border-top: 1px solid var(--hairline); }
  .ev:first-child { border-top: 0; }
  .when { margin: 0; font-size: 15px; font-weight: 600; }
  h3 { margin: 0; font-size: 16px; line-height: 1.4; font-weight: 600; }
  .where { margin: 2px 0 0; font-size: 15px; color: var(--ink-soft); }
  .kind { color: var(--muted); }
  .blurb { margin: 6px 0 0; font-size: 14px; color: var(--muted); }
  .tix { margin: 8px 0 0; font-size: 14px; font-weight: 600; }
  .ev.pic { grid-template-columns: 148px minmax(0, 1fr) 104px; }
  .thumb { display: block; width: 104px; height: 104px; border-radius: 14px; object-fit: cover; background: var(--tint); color: transparent; font-size: 0; }
  .credit { margin: 8px 0 0; font-size: 12px; color: var(--muted); }
  .none { margin: 14px 0 0; padding: 18px 20px; background: var(--surface); border-radius: 20px; font-size: 15px; color: var(--muted); }
  .plain { margin: 12px 0 0; padding: 0 0 0 20px; display: flex; flex-direction: column; gap: 8px; font-size: 15px; color: var(--ink-soft); }
  .text { margin: 10px 0 0; font-size: 15px; color: var(--ink-soft); }
  .facts { margin: 0; padding: 4px 20px; background: var(--surface); border-radius: 20px; }
  .facts div { display: grid; grid-template-columns: 148px minmax(0, 1fr); column-gap: 16px; padding: 14px 0; border-top: 1px solid var(--hairline); }
  .facts div:first-child { border-top: 0; }
  .facts dt { font-size: 15px; font-weight: 600; }
  .facts dd { margin: 0; font-size: 15px; color: var(--ink-soft); }
  .app { margin-top: 56px; padding: 32px; background: var(--surface); border-radius: 20px; display: flex; flex-direction: column; align-items: flex-start; gap: 12px; }
  .app h2 { margin: 0; font-size: 24px; }
  .app p { margin: 0; font-size: 15px; color: var(--ink-soft); }
  .btn { display: inline-flex; align-items: center; min-height: 48px; padding: 0 22px; border-radius: 999px; background: var(--ink); color: #fff; font-size: 15px; font-weight: 600; text-decoration: none; }
  .btn:hover { background: #2B3C46; color: #fff; }
  .small { font-size: 13px; color: var(--muted); }
  footer.wrap { padding-top: 32px; padding-bottom: 48px; }
  .foot { border-top: 1px solid var(--border); padding-top: 32px; display: flex; flex-wrap: wrap; justify-content: space-between; gap: 32px; }
  .foot p { margin: 0; font-size: 13px; color: var(--muted); max-width: 460px; }
  .foot .name { font-size: 20px; font-weight: 600; letter-spacing: -0.03em; display: block; margin-bottom: 10px; }
  .foot nav { display: flex; flex-wrap: wrap; gap: 0 24px; align-content: flex-start; max-width: 520px; }
  .foot nav a { font-size: 14px; padding: 10px 0; }
  @media (max-width: 700px) {
    .wrap { padding: 0 16px; }
    nav.main a:not(.pill) { display: none; }
    main { padding: 24px 16px 56px; }
    h1 { font-size: 30px; letter-spacing: -0.025em; }
    .range { font-size: 17px; }
    .lead { font-size: 16px; }
    .card, .facts { padding: 4px 16px; }
    .ev, .facts div { grid-template-columns: minmax(0, 1fr); row-gap: 4px; }
    .ev { padding: 16px 0; }
    .ev.pic { grid-template-columns: minmax(0, 1fr) 80px; column-gap: 14px; }
    .ev.pic .when { grid-column: 1; grid-row: 1; }
    .ev.pic .what { grid-column: 1; grid-row: 2; }
    .ev.pic .thumb { grid-column: 2; grid-row: 1 / span 2; width: 80px; height: 80px; border-radius: 12px; }
    .when { color: var(--laguna); }
    .app { padding: 24px; }
  }
`;

// The page is complete without this. It only marks today (Noosa time) for someone reading it,
// and tucks away days that have gone if the page is read before the next morning's build.
const TODAY_SCRIPT = `<script>
(function () {
  var now = new Date(Date.now() + 10 * 3600 * 1000).toISOString().slice(0, 10);
  document.querySelectorAll('section[data-day]').forEach(function (s) {
    var day = s.getAttribute('data-day');
    if (day < now) { s.hidden = true; return; }
    if (day === now) {
      var tag = document.createElement('span');
      tag.className = 'tag';
      tag.textContent = 'Today';
      s.querySelector('h2').appendChild(tag);
    }
  });
  document.querySelectorAll('.days a[data-day]').forEach(function (a) {
    var day = a.getAttribute('data-day');
    if (day < now) { a.parentNode.hidden = true; return; }
    if (day === now) { a.textContent = 'Today'; a.className = 'now'; }
  });
})();
</script>
`;

/**
 * A whole page. `path` is its address ("/whats-on/"), `crumbs` the pages above it as [name, path],
 * `modified` the date its facts were last checked or changed, `main` what goes inside <main>.
 */
function frame({ path, title, description, ogTitle, ogDescription, type = 'WebPage', name, crumbs = [], modified, main, script = '', css = '', built }) {
  const url = `${SITE}${path}`;
  const trail = [['Noosa App', '/'], ...crumbs, [name, path]];
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': type,
        '@id': `${url}#page`,
        url,
        name,
        description,
        inLanguage: 'en-AU',
        dateModified: modified,
        isPartOf: { '@id': `${SITE}/#site` },
        publisher: { '@id': `${SITE}/#org` },
        about: { '@type': 'Place', name: 'Noosa, Queensland, Australia' },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: trail.map(([crumb, to], i) => ({ '@type': 'ListItem', position: i + 1, name: crumb, item: `${SITE}${to}` })),
      },
    ],
  };
  const inWhatsOn = path.startsWith('/whats-on/');
  return `<!doctype html>
<html lang="en-AU">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · Noosa App</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${url}">
<meta name="apple-itunes-app" content="app-id=${APP_ID}, app-argument=${url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Noosa App">
<meta property="og:locale" content="en_AU">
<meta property="og:title" content="${esc(ogTitle ?? name)}">
<meta property="og:description" content="${esc(ogDescription ?? description)}">
<meta property="og:image" content="${SITE}/img/main-beach.jpg">
<meta property="og:image:alt" content="Main Beach, Noosa Heads">
<meta property="og:url" content="${url}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.png" type="image/png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600&display=swap">
<script type="application/ld+json">
${JSON.stringify(ld, null, 2).replace(/</g, '\\u003c')}
</script>
<style>${CSS}${css}</style>
</head>
<body>
<!-- Built by scripts/build-pages.mjs from the Noosa App's own listings. Don't edit by hand: the next build replaces it. -->
<!-- built ${built} -->
<header class="wrap">
  <a class="brand" href="/" aria-label="the Noosa App, home">
    <img src="/img/icon.png" alt="" width="36" height="36">
    <span>noosa</span>
  </a>
  <nav class="main" aria-label="Main">
    <a href="/whats-on/"${inWhatsOn ? ' aria-current="page"' : ''}>What's on</a>
    <a href="/">The app</a>
    <a href="/business/">For businesses</a>
    <a class="pill" href="${APP_STORE}">Get the app</a>
  </nav>
</header>

<main>
${main}
</main>

<footer class="wrap">
  <div class="foot">
    <div>
      <span class="name">noosa</span>
      <p>Noosa App is a business name of J Haidenthaler &amp; S.J Wilson-Smith. ABN 42 957 931 637.</p>
    </div>
    <nav aria-label="Footer">
      <a href="/whats-on/">What's on this week</a>
      <a href="/things-to-do/">Things to do</a>
      <a href="/where-to-eat/">Where to eat</a>
      <a href="/how-we-check/">How we check</a>
      <a href="/business/">For businesses</a>
      <a href="/privacy/">Privacy policy</a>
      <a href="/terms/">Terms of use</a>
      <a href="mailto:noosaapp@gmail.com">noosaapp@gmail.com</a>
    </nav>
  </div>
</footer>
${script}</body>
</html>
`;
}

const updatedLine = (date, word = 'Updated') =>
  `  <p class="updated"><span class="dot" aria-hidden="true"></span>${word} <time datetime="${date}">${fullDate(date)}</time></p>`;

const appCard = (heading, words, small) => `  <div class="app">
    <h2>${heading}</h2>
    <p>${words}</p>
    <a class="btn" href="${APP_STORE}">Get the Noosa App</a>
    <p class="small">${small}</p>
  </div>`;

/** One listing. `source` adds a link to the page the facts came from. */
function eventRow({ event, place, date, ranges, where }, { source = false, campaign } = {}) {
  const kind = kindOf(event);
  const tickets = safeUrl(event.tickets_url);
  const from = source ? safeUrl(event.source_url) : undefined;
  const links = [
    tickets ? `<a href="${esc(tickets)}" rel="noopener">${esc(ticketWords(tickets))}</a>` : '',
    from ? `<a href="${esc(from)}" rel="noopener">Source: the venue's own page</a>` : '',
  ].filter(Boolean);
  const photo = photoFor(place, event);
  return `      <li class="ev${photo ? ' pic' : ''}" id="${esc(`${date}-${place.id}-${ranges[0][0]}`)}">
        <p class="when"><time datetime="${stamp(date, ranges[0][0])}">${esc(upFirst(timesWords(event, ranges)))}</time></p>
        <div class="what">
          <h3>${esc(event.title)}</h3>
          <p class="where">${placeName(place, campaign)}, ${esc(where)} <span class="kind">· ${esc(kind.label)}</span></p>${event.blurb ? `\n          <p class="blurb">${esc(event.blurb)}</p>` : ''}${links.length ? `\n          <p class="tix">${links.join(' <span class="kind" aria-hidden="true">·</span> ')}</p>` : ''}${photo?.credit ? `\n          <p class="credit">${esc(photo.credit)}</p>` : ''}
        </div>${
          photo
            ? `\n        <img class="thumb" src="${esc(photo.small)}" srcset="${esc(photo.small)} 1x, ${esc(photo.sharp)} 2x" alt="${esc(photo.alt)}" width="104" height="104" loading="lazy" decoding="async"${photo.position ? ` style="object-position: ${esc(photo.position)}"` : ''}>`
            : ''
        }
      </li>`;
}

const eventCard = (rows, options) => `    <ul class="card">\n${rows.map((r) => eventRow(r, options)).join('\n')}\n    </ul>`;

// ---------------------------------------------------------------- what's on: the week and its three views

const VIEWS = [
  { id: 'all', path: '/whats-on/', tab: 'Everything' },
  {
    id: 'live-music',
    path: '/whats-on/live-music/',
    tab: 'Live music',
    kind: KINDS['live-music'],
    name: 'Live music in Noosa this week',
    title: "Live music in Noosa this week: who's playing, where and when",
    description:
      'Bands, soloists, DJs and piano bars across Noosa over the next seven days, day by day with times and venues, plus the gigs that run every week. Rebuilt every morning from the Noosa App.',
    regulars: 'Live music every week in Noosa',
    none: 'No live music is listed for the next seven days yet.',
  },
  {
    id: 'market',
    path: '/whats-on/markets/',
    tab: 'Markets',
    kind: KINDS.market,
    name: 'Markets in and around Noosa this week',
    title: 'Noosa markets this week: days, times and where',
    description:
      'Which markets are on in and around Noosa over the next seven days, from the farmers market to Eumundi, with days, times and where they are. Rebuilt every morning from the Noosa App.',
    regulars: 'The weekly markets',
    none: 'No markets are listed for the next seven days yet.',
  },
  {
    id: 'trivia',
    path: '/whats-on/trivia/',
    tab: 'Trivia',
    kind: KINDS.trivia,
    name: 'Trivia nights in Noosa this week',
    title: 'Trivia nights in Noosa this week: which pub, which night',
    description:
      'Every pub and brewery trivia night we know of in Noosa over the next seven days, with the night, the start time and the venue. Rebuilt every morning from the Noosa App.',
    regulars: 'Trivia every week in Noosa',
    none: 'No trivia nights are listed for the next seven days yet.',
  },
];

const viewTabs = (current) => `  <ul class="views" aria-label="Kinds of event">
${VIEWS.map((v) => `    <li><a href="${v.path}"${v.id === current ? ' aria-current="page"' : ''}>${v.tab}</a></li>`).join('\n')}
  </ul>`;

const dayChips = (days) => `  <ul class="days" aria-label="Jump to a day">
${days.map((d) => `    <li><a href="#${d.date}" data-day="${d.date}">${DAY_NAMES[weekday(d.date)].slice(0, 3)} ${utc(d.date).getUTCDate()}</a></li>`).join('\n')}
  </ul>`;

function daySection(d, thing) {
  const n = d.rows.length;
  return `  <section id="${d.date}" data-day="${d.date}" aria-labelledby="h-${d.date}">
    <h2 id="h-${d.date}"><time datetime="${d.date}">${dayAndDate(d.date)}</time></h2>
    <p class="count">${n === 0 ? `No ${thing.many}` : count(n, thing)} around Noosa on ${fullDate(d.date)}</p>
${n === 0 ? `    <p class="none">${isChristmasDay(d.date) ? 'Nothing listed. Most of Noosa shuts for the day: see <a href="/christmas-day/">what\'s open on Christmas Day</a>.' : 'Nothing listed for this day yet.'}</p>` : eventCard(d.rows)}
  </section>`;
}

/** Links to the summer pages, each only while it's useful. */
function seasonLinks(today) {
  const links = [];
  if (today >= addDays(BUS.from, -14) && today <= BUS.to) links.push('<a href="/free-holiday-bus/">The free holiday bus</a>');
  if (today.slice(5) >= '12-01' && today.slice(5) <= '12-26') links.push('<a href="/christmas-day/">Open on Christmas Day</a>');
  if (today.slice(5) >= '12-01') links.push('<a href="/new-years-eve/">New Year\'s Eve</a>');
  return links.length ? `  <p class="season">This summer: ${links.join(' · ')}</p>\n` : '';
}

const HOW_MADE = `  <section aria-labelledby="h-how">
    <h2 id="h-how">How this list is made</h2>
    <p class="text">The Noosa App is a free local guide made by two people who live in Noosa. Each week we read the venues' own gig guides and what's on pages, and this page is rebuilt from those listings every morning. Times are the venue's own. Where a venue gives no finish time, we show only the start.</p>
    <p class="text">Plans change, so check with the venue before a long drive. Listings are free. Run a venue, or spotted something wrong? <a href="/business/">Tell us here</a>. More on <a href="/how-we-check/">how we check</a>.</p>
  </section>`;

function weekPage({ today, data, built }) {
  const days = weekOf(data, today);
  const lastDay = days.at(-1).date;
  const fest = festivals(data.bigEvents, today, lastDay);
  const all = days.flatMap((d) => d.rows);
  const venues = new Set(all.map((r) => r.place.id)).size;
  const main3 = ['live-music', 'market', 'trivia'];
  const counts = main3.map((id) => [KINDS[id], all.filter((r) => r.event.kind === id).length]);
  counts.push([OTHER, all.filter((r) => !main3.includes(r.event.kind)).length]);
  const kindCounts = counts.filter(([, n]) => n > 0).map(([kind, n]) => count(n, kind));
  const first = days[0].rows;
  const firstLine =
    first.length === 0
      ? `Nothing is listed for ${dayAndDate(today)}.`
      : first.length === 1
        ? `On ${dayAndDate(today)} there is one thing on: ${esc(first[0].event.title)} at ${esc(first[0].place.name)}, ${esc(timesWords(first[0].event, first[0].ranges))}.`
        : `On ${dayAndDate(today)} there are ${first.length} things on, from ${esc(first[0].event.title)} at ${esc(first[0].place.name)} (${clock(first[0].ranges[0][0])}) through to ${esc(first.at(-1).event.title)} at ${esc(first.at(-1).place.name)} (${clock(first.at(-1).ranges[0][0])}).`;
  const festLine = (e) => {
    const site = safeUrl(e.website);
    const name = site ? `<a href="${esc(site)}" rel="noopener">${esc(e.name)}</a>` : esc(e.name);
    return `      <li><strong>${name}</strong>, ${esc(dateSpan(e.starts_on, e.ends_on))}${e.where_text ? `, ${esc(e.where_text)}` : ''}.${e.blurb ? ` ${esc(e.blurb)}` : ''}</li>`;
  };
  const festBlock = (id, heading, rows) =>
    rows.length
      ? `
  <section aria-labelledby="${id}">
    <h2 id="${id}">${heading}</h2>
    <ul class="plain">
${rows.map(festLine).join('\n')}
    </ul>
  </section>
`
      : '';

  const main = `${updatedLine(today)}
  <h1>What's on in Noosa this week</h1>
  <p class="range">${dayAndDate(today)} to ${fullDate(lastDay)}</p>
  <p class="lead">${count(all.length, THING)} at ${venues} venues across Noosa Heads, Noosaville, Tewantin, Sunshine Beach, Peregian and the hinterland over the next seven days: ${list(kindCounts)}.</p>
  <p class="lead">${firstLine}</p>

${viewTabs('all')}
${dayChips(days)}
${seasonLinks(today)}
${days.map((d) => daySection(d, THING)).join('\n\n')}
${festBlock('h-fest-on', 'Festivals on this week', fest.on)}${festBlock('h-fest', 'Big events coming up in Noosa', fest.next)}
${HOW_MADE}

${appCard(
  'The same list, in your pocket',
  `The Noosa App shows what's on now beside today's tide, surf and sunset, with about ${Math.round(data.places.size / 10) * 10} places worth your time and a plan for each day of your trip. Free, no account.`,
  'iPhone and iPad only for now. On Android, this page has the full list.',
)}`;

  return {
    days,
    total: all.length,
    html: frame({
      path: '/whats-on/',
      title: "What's on in Noosa this week: live music, markets and trivia",
      description:
        "Every gig, market, trivia night and one-off event we know of in Noosa over the next seven days, day by day, with times and venues. Rebuilt every morning from the Noosa App.",
      ogDescription: 'Live music, markets, trivia and one-offs across Noosa, day by day, with times and venues.',
      type: 'CollectionPage',
      name: "What's on in Noosa this week",
      modified: today,
      main,
      script: TODAY_SCRIPT,
      built,
    }),
  };
}

function viewPage(view, { today, data, built }) {
  const keep = (event) => (KINDS[event.kind] ?? KINDS.event) === view.kind;
  const days = weekOf(data, today, keep);
  const lastDay = days.at(-1).date;
  const on = days.filter((d) => d.rows.length > 0);
  const all = on.flatMap((d) => d.rows);
  const venues = new Set(all.map((r) => r.place.id)).size;
  const next = all[0];

  // The ones that run every week, with a word when this week is different.
  const regulars = data.events
    .filter((e) => keep(e) && !e.on_date && e.schedule && data.places.has(e.place_id) && everyWeekWords(e))
    .sort((a, b) => firstDay(a) - firstDay(b) || data.places.get(a.place_id).name.localeCompare(data.places.get(b.place_id).name));
  const regularLine = (event) => {
    const place = data.places.get(event.place_id);
    const week = parseSchedule(event.schedule);
    const off = days.filter((d) => week[weekday(d.date)].length > 0 && listedOn(event, place, d.date).length === 0).map((d) => dayAndDate(d.date));
    const same = event.title.trim().toLowerCase() === place.name.trim().toLowerCase();
    return `      <li>${same ? `<strong>${placeName(place)}</strong>` : `<strong>${esc(event.title)}</strong> at ${placeName(place)}`}, ${esc(whereOf(place, data.areas))}. ${esc(everyWeekWords(event))}.${off.length ? ` Not on ${esc(list(off))}.` : ''}</li>`;
  };

  const lead =
    all.length === 0
      ? view.none
      : `${upFirst(count(all.length, view.kind))} at ${venues === 1 ? 'one venue' : `${venues} venues`} in and around Noosa over the next seven days. Next: ${esc(next.event.title)} at ${esc(next.place.name)}, ${dayAndDate(next.date)}, ${esc(timesWords(next.event, next.ranges))}.`;

  const main = `${updatedLine(today)}
  <h1>${view.name}</h1>
  <p class="range">${dayAndDate(today)} to ${fullDate(lastDay)}</p>
  <p class="lead">${lead}</p>

${viewTabs(view.id)}
${on.length > 1 ? `${dayChips(on)}\n` : ''}
${on.map((d) => daySection(d, view.kind)).join('\n\n')}
${
  regulars.length
    ? `
  <section aria-labelledby="h-regular">
    <h2 id="h-regular">${view.regulars}</h2>
    <p class="text">These run most weeks, at these times. A week off is marked.</p>
    <ul class="plain">
${regulars.map(regularLine).join('\n')}
    </ul>
  </section>
`
    : ''
}
${HOW_MADE}

${appCard(
  'The same list, in your pocket',
  "The Noosa App shows what's on now beside today's tide, surf and sunset, and a plan for each day of your trip. Free, no account.",
  'iPhone and iPad only for now. On Android, this page has the full list.',
)}`;

  return frame({
    path: view.path,
    title: view.title,
    description: view.description,
    type: 'CollectionPage',
    name: view.name,
    crumbs: [["What's on this week", '/whats-on/']],
    modified: today,
    main,
    script: TODAY_SCRIPT,
    built,
  });
}

// ---------------------------------------------------------------- summer: the free holiday bus

function busPage({ today, built }) {
  const state = today < BUS.from ? 'before' : today > BUS.to ? 'after' : 'on';
  const status =
    state === 'before'
      ? `Starts ${fullDate(BUS.from)}`
      : state === 'on'
        ? `Running now, every day until ${fullDate(BUS.to)}`
        : `Finished for the summer on ${fullDate(BUS.to)}`;
  const lead =
    state === 'after'
      ? `Noosa Council's free Go Noosa Loop Bus (route 065) ran from ${dateSpan(BUS.from, BUS.to)}. It comes back each Christmas holidays, and Council usually posts the next summer's dates late in the year. This page keeps the same address every year, and below is how it ran last time.`
      : `Noosa Council's Go Noosa Loop Bus (route 065) is free from ${dateSpan(BUS.from, BUS.to)}, public holidays included. It runs every 15 minutes from 7am to 7pm and every 30 minutes from 7pm to 10pm, on a loop past Hastings Street and the park and ride on Weyba Road.`;
  const council = `<a href="${BUS.source}" rel="noopener">Noosa Council's holiday travel page</a>`;

  const main = `  <a class="back" href="/whats-on/">‹ What's on this week</a>
${updatedLine(BUS.read, 'Checked with Council')}
  <h1>Noosa's free holiday bus</h1>
  <p class="range">${status}</p>
  <p class="lead">${lead}</p>

  <section aria-labelledby="h-facts">
    <h2 id="h-facts">The short version, summer ${BUS.summer}</h2>
    <dl class="facts">
      <div><dt>Which bus</dt><dd>The Go Noosa Loop Bus, route 065.</dd></div>
      <div><dt>Cost</dt><dd>Free.</dd></div>
      <div><dt>Dates</dt><dd><time datetime="${BUS.from}">${fullDate(BUS.from)}</time> to <time datetime="${BUS.to}">${fullDate(BUS.to)}</time>, every day, public holidays too.</dd></div>
      <div><dt>How often</dt><dd>Every 15 minutes from 7am to 7pm, then every 30 minutes from 7pm to 10pm.</dd></div>
      <div><dt>New Year's Eve</dt><dd>On ${dayAndDate(BUS.nye)} buses keep running every 30 minutes through the evening, until 1am on New Year's Day.</dd></div>
      <div><dt>Where it goes</dt><dd>A clockwise loop along Noosa Drive, Weyba Road, Noosa Parade and Hastings Street.</dd></div>
      <div><dt>Park and ride</dt><dd>The AFL Grounds on Weyba Road, Noosaville, with more than 400 car spaces.</dd></div>
    </dl>
  </section>

  <section aria-labelledby="h-stops">
    <h2 id="h-stops">The loop and its stops</h2>
    <p class="text">The bus runs one way, clockwise: Noosa Drive, Weyba Road, Noosa Parade, then Hastings Street. Council has planned two temporary stops for the summer: one at the AFL Grounds, where the Sunday farmers market is held, and one near The J in Noosa Junction, on the Post Office side.</p>
    <p class="text">Council's page has a map of the route.</p>
  </section>

  <section aria-labelledby="h-park">
    <h2 id="h-park">Park and ride</h2>
    <p class="text">Leave the car at the AFL Grounds on Weyba Road and catch the free bus into Noosa Heads. Council says there are more than 400 spaces, and its plans for the summer include a temporary bus stop with a marquee, seats and lighting, and a drop-off area.</p>
    <p class="text">Noosa Junction is the other place to leave a car: from ${dateSpan(BUS.junctionParking.from, BUS.junctionParking.to)} the Noosa Junction car park's limit goes from two hours to six. From the Junction's bus station, routes 620 and 627 run to Noosa Heads bus station, for Hastings Street and Main Beach. Those are ordinary Translink buses, at 50 cents a trip.</p>
  </section>

  <section aria-labelledby="h-bring">
    <h2 id="h-bring">What you can bring</h2>
    <ul class="plain">
      <li><strong>Prams</strong> are welcome when there's room. You may be asked to fold yours when the bus is busy.</li>
      <li><strong>Surfboards and beach gear</strong> can come if the bus has room. Long boards can't go on the smaller buses, and the driver can say no when it's crowded.</li>
      <li><strong>Folding bikes</strong> in a bag and <strong>kick scooters</strong> are fine. Ordinary bikes and e-scooters aren't allowed.</li>
      <li><strong>Dogs and other pets</strong> aren't allowed. Approved assistance animals are.</li>
    </ul>
  </section>

  <section aria-labelledby="h-beach">
    <h2 id="h-beach">Getting dropped at Main Beach</h2>
    <p class="text">From ${dateSpan(BUS.dropOff.from, BUS.dropOff.to)} there's a temporary drop-off and pick-up zone in the Surf Club car park at Main Beach. It's closed on ${dayAndDate(BUS.dropOff.shut)} for New Year's Eve. The car park itself is closed for parking from ${dayAndDate(BUS.surfClubCarPark.shutFrom)} and is due to reopen on ${fullDate(BUS.surfClubCarPark.reopens)}.</p>
  </section>

  <section aria-labelledby="h-other">
    <h2 id="h-other">Other ways in without parking</h2>
    <ul class="plain">
      <li><strong>Other buses.</strong> Only the loop bus is free. Every other Translink bus is 50 cents a trip, including routes 626 and 627 from Tewantin through Noosa Heads to Sunrise Beach and Sunshine Beach.</li>
      <li><strong>The Noosa Ferry</strong> runs along the river from Noosa Marina in Tewantin to Hastings Street, with stops in Noosaville. Times and fares are on <a href="https://www.noosaferry.com/" rel="noopener">the ferry's own site</a>.</li>
      <li><strong>Walk or ride.</strong> Council puts the ride from Tewantin to Hastings Street at about 20 minutes, with bike racks along Hastings Street, at Main Beach and at the national park.</li>
    </ul>
  </section>

  <section aria-labelledby="h-source">
    <h2 id="h-source">Where this comes from</h2>
    <p class="text">Every date and time on this page is from ${council}, which we read on ${fullDate(BUS.read)}. Council can change services at short notice, so check their page before you rely on a late bus. This page keeps the same address every summer.</p>
    <p class="text">More on <a href="/how-we-check/">how we check</a>, and <a href="/whats-on/">what's on in Noosa this week</a>.</p>
  </section>

${appCard(
  'It says so beside each place',
  'In the Noosa App, places on the loop say when the free bus passes by, and a stop in your plan shows it at that time of day. Free, no account.',
  'iPhone and iPad only for now.',
)}`;

  return frame({
    path: '/free-holiday-bus/',
    title: `Noosa's free holiday bus: dates, times and stops (${BUS.summer})`,
    description: `Noosa Council's free Go Noosa Loop Bus (route 065) runs ${dateSpan(BUS.from, BUS.to)}, every 15 minutes by day, with park and ride on Weyba Road.`,
    name: "Noosa's free holiday bus",
    modified: BUS.read,
    main,
    built,
  });
}

// ---------------------------------------------------------------- summer: New Year's Eve

/** One line for a place with its own hours on a date. */
const hoursLine = ({ place, words, named }, data, campaign) =>
  `      <li><strong>${placeName(place, campaign)}</strong>, ${esc(whereOf(place, data.areas))}: ${esc(words)}${named ? '' : ', its summer holiday hours'}.</li>`;
const EAT_AND_DRINK = new Set(['restaurants', 'cafes', 'bars']);
const shutLine = (place, data, campaign) => `      <li>${placeName(place, campaign)}, ${esc(whereOf(place, data.areas))}</li>`;

function nyePage({ today, data, built }) {
  // On New Year's Day the page still shows the night just gone, with the day's hours.
  const year = today.slice(5) === '01-01' ? yearOf(today) - 1 : yearOf(today);
  const nye = `${year}-12-31`;
  const nyd = addDays(nye, 1);
  // More than about six weeks out there's nothing real to say yet: the page says so and waits.
  const early = today < addDays(nye, -SEASON_LEAD_DAYS);
  const nothing = { open: [], shut: [] };
  const day = early ? { rows: [] } : dayOf(data, nye);
  const oneOffs = day.rows.filter((r) => r.event.on_date);
  const weekly = day.rows.filter((r) => !r.event.on_date);
  const hours = early ? nothing : holidayHours(data, nye, (place) => EAT_AND_DRINK.has(place.category));
  const after = early ? nothing : holidayHours(data, nyd);
  const fest = data.bigEvents.filter((e) => e.id !== 'go-noosa-free-bus' && e.starts_on && e.starts_on <= nye && (e.ends_on || e.starts_on) >= nye);
  const busLate = !early && BUS.nye === nye;
  const options = { source: true, campaign: 'nye_web' };
  const known = oneOffs.length + weekly.length + hours.open.length + fest.length;

  const lead =
    known === 0
      ? `We list New Year's Eve here from early December, once venues post their plans on their own sites. Nothing is listed for ${fullDate(nye)} yet.`
      : `${oneOffs.length === 0 ? 'No one-off New Year\'s Eve events are listed yet' : `${oneOffs.length === 1 ? 'One New Year\'s Eve event is' : `${oneOffs.length} New Year's Eve events are`} listed so far`} for ${fullDate(nye)}, each from the venue's own page${weekly.length ? `, and ${weekly.length === 1 ? 'one weekly regular falls' : `${weekly.length} weekly regulars fall`} on the night` : ''}.${busLate ? ' The free holiday bus runs every 30 minutes through the evening until 1am.' : ''}`;

  const travel = [];
  if (busLate) {
    travel.push(
      `<li><strong>The free bus runs late.</strong> Council's free Go Noosa Loop Bus (route 065) runs every 15 minutes till 7pm, then every 30 minutes through the evening until 1am on New Year's Day, past Hastings Street and the park and ride at the AFL Grounds on Weyba Road. <a href="/free-holiday-bus/">Dates, times and stops</a>.</li>`,
    );
    if (BUS.dropOff.shut === nye) travel.push(`<li><strong>No drop-off at Main Beach.</strong> The temporary drop-off zone in the Surf Club car park is closed on New Year's Eve and back on New Year's Day. Source: <a href="${BUS.source}" rel="noopener">Noosa Council</a>, read ${fullDate(BUS.read)}.</li>`);
  }
  const ferry = early ? undefined : ferryOn(data, nye);
  if (ferry?.none) travel.push(`<li><strong>No Noosa Ferry.</strong> The ferry's timetable shows no runs on New Year's Eve.${ferry.source ? ` <a href="${esc(ferry.source)}" rel="noopener">Their timetable</a>.` : ''}</li>`);
  else if (ferry) travel.push(`<li><strong>The Noosa Ferry</strong> has its own timetable for the day.${ferry.source ? ` <a href="${esc(ferry.source)}" rel="noopener">Check the last run on their timetable</a>.` : ''}</li>`);

  const block = (id, heading, intro, body) => `
  <section aria-labelledby="${id}">
    <h2 id="${id}">${heading}</h2>${intro ? `\n    <p class="text">${intro}</p>` : ''}
${body}
  </section>
`;
  const ul = (lines) => `    <ul class="plain">\n${lines.join('\n')}\n    </ul>`;

  const main = `  <a class="back" href="/whats-on/">‹ What's on this week</a>
${updatedLine(today)}
  <h1>New Year's Eve in Noosa</h1>
  <p class="range"><time datetime="${nye}">${fullDate(nye)}</time></p>
  <p class="lead">${lead}</p>
${fest.length ? block('h-fest', 'The big one', '', ul(fest.map((e) => `      <li><strong>${esc(e.name)}</strong>${e.where_text ? `, ${esc(e.where_text)}` : ''}.${e.blurb ? ` ${esc(e.blurb)}` : ''}${safeUrl(e.website) ? ` <a href="${esc(e.website)}" rel="noopener">Details</a>.` : ''}</li>`))) : ''}${
    oneOffs.length ? block('h-events', "New Year's Eve events", "Listed from each venue's own page. Tickets and door rules are theirs, so check before you go.", eventCard(oneOffs, options)) : ''
  }${weekly.length ? block('h-weekly', 'Also on that night', "These run every week and fall on New Year's Eve this year. We haven't seen the venue say anything different for the night, so check with them.", eventCard(weekly, options)) : ''}${
    travel.length ? block('h-travel', 'Getting there and home', '', ul(travel.map((t) => `      ${t}`))) : ''
  }${hours.open.length ? block('h-hours', "Hours on New Year's Eve", "Restaurants and bars that have posted their own hours for the day.", ul(hours.open.map((h) => hoursLine(h, data, 'nye_web')))) : ''}${
    hours.shut.length ? block('h-shut', "Closed on New Year's Eve", '', ul(hours.shut.map((p) => shutLine(p, data, 'nye_web')))) : ''
  }${
    after.open.length || after.shut.length
      ? block(
          'h-nyd',
          `New Year's Day, ${dayAndDate(nyd)}`,
          'What venues have told us about the morning after. Anywhere not listed, check with them.',
          `${after.open.length ? ul(after.open.map((h) => hoursLine(h, data, 'nye_web'))) : ''}${after.shut.length ? `\n    <p class="text">Closed on New Year's Day: ${list(after.shut.map((p) => esc(p.name)))}.</p>` : ''}`,
        )
      : ''
  }
  <section aria-labelledby="h-how">
    <h2 id="h-how">How this page is made</h2>
    <p class="text">Everything here is from the venues' own websites, Noosa Council's holiday travel page and the ferry's own timetable. We don't list drink deals. This page is rebuilt every morning, keeps the same address every year, and fills in through December as venues post their plans.</p>
    <p class="text">Running something on the night? <a href="/business/">Tell us here</a>, it's free. More on <a href="/how-we-check/">how we check</a>, and <a href="/whats-on/">what's on in Noosa this week</a>.</p>
  </section>

${appCard(
  'The night, in your pocket',
  "The Noosa App shows what's on now, lights up tonight's gigs on the map and keeps your plan for the day. Free, no account.",
  'iPhone and iPad only for now.',
)}`;

  return frame({
    path: '/new-years-eve/',
    title: `New Year's Eve in Noosa ${year}: what's on and the free bus home`,
    description: `What's on in Noosa on New Year's Eve ${year}, from each venue's own page, with late opening hours, New Year's Day closures and the free holiday bus that runs until 1am.`,
    name: "New Year's Eve in Noosa",
    modified: today,
    main,
    built,
  });
}

// ---------------------------------------------------------------- summer: Christmas Day and Boxing Day

function christmasPage({ today, data, built }) {
  const year = today <= `${yearOf(today)}-12-26` ? yearOf(today) : yearOf(today) + 1;
  const xmas = `${year}-12-25`;
  const boxing = `${year}-12-26`;
  const campaign = 'christmas_web';
  // Christmas Day itself has to be named: a season of summer hours doesn't tell us a place opens that day.
  // More than about six weeks out there's nothing real to say yet: the page says so and waits.
  const early = today < addDays(xmas, -SEASON_LEAD_DAYS);
  const nothing = { open: [], shut: [] };
  const all = early ? nothing : holidayHours(data, xmas);
  const day = { open: all.open.filter((h) => h.named), shut: all.shut };
  const next = early ? nothing : holidayHours(data, boxing);
  const onXmas = early ? [] : dayOf(data, xmas).rows;
  const onBoxing = early ? [] : dayOf(data, boxing).rows;
  const ferry = early ? undefined : ferryOn(data, xmas);
  const busRuns = !early && BUS.from <= xmas && xmas <= BUS.to;
  const known = day.open.length + day.shut.length;
  const ul = (lines) => `    <ul class="plain">\n${lines.join('\n')}\n    </ul>`;

  const lead =
    known === 0
      ? `We list Christmas Day hours here from early December, once venues post them on their own sites. Nothing is listed for ${fullDate(xmas)} yet.`
      : `Most of Noosa shuts on Christmas Day. Of the places in our guide that have posted their own Christmas hours for ${fullDate(xmas)}, ${day.open.length === 1 ? 'one is' : `${day.open.length} are`} open and ${day.shut.length === 1 ? 'one is' : `${day.shut.length} are`} closed. Anywhere not listed here hasn't told us, so check with them before you set out.`;

  const travel = [];
  if (ferry?.none) travel.push(`      <li><strong>No Noosa Ferry on Christmas Day.</strong> The ferry's own timetable shows no runs, with services back on Boxing Day.${ferry.source ? ` <a href="${esc(ferry.source)}" rel="noopener">Their timetable</a>.` : ''}</li>`);
  if (busRuns) travel.push(`      <li><strong>The free holiday bus runs.</strong> Council's free loop bus (route 065) runs on public holidays too: every 15 minutes from 7am to 7pm, then every 30 minutes to 10pm. <a href="/free-holiday-bus/">Dates, times and stops</a>.</li>`);

  const main = `  <a class="back" href="/whats-on/">‹ What's on this week</a>
${updatedLine(today)}
  <h1>What's open in Noosa on Christmas Day</h1>
  <p class="range"><time datetime="${xmas}">${fullDate(xmas)}</time>, and Boxing Day</p>
  <p class="lead">${lead}</p>
${
  day.open.length
    ? `
  <section aria-labelledby="h-open">
    <h2 id="h-open">Open on Christmas Day</h2>
    <p class="text">Each of these names Christmas Day on its own website, with these hours. Christmas lunch usually needs a booking, so ring ahead.</p>
${ul(day.open.map((h) => hoursLine(h, data, campaign)))}
  </section>
`
    : ''
}${
    onXmas.length
      ? `
  <section aria-labelledby="h-on">
    <h2 id="h-on">On in Noosa on Christmas Day</h2>
${eventCard(onXmas, { source: true, campaign })}
  </section>
`
      : ''
  }${
    day.shut.length
      ? `
  <section aria-labelledby="h-shut">
    <h2 id="h-shut">Closed on Christmas Day</h2>
    <p class="text">These have said so on their own sites.</p>
${ul(day.shut.map((p) => shutLine(p, data, campaign)))}
  </section>
`
      : ''
  }${
    travel.length
      ? `
  <section aria-labelledby="h-travel">
    <h2 id="h-travel">Getting around</h2>
${ul(travel)}
  </section>
`
      : ''
  }${
    next.open.length || next.shut.length || onBoxing.length
      ? `
  <section id="boxing-day" aria-labelledby="h-boxing">
    <h2 id="h-boxing">Boxing Day, <time datetime="${boxing}">${dayAndDate(boxing)}</time></h2>
    <p class="text">Most places are back to their usual hours. These have posted something different.</p>
${next.open.length ? ul(next.open.map((h) => hoursLine(h, data, campaign))) : ''}${next.shut.length ? `\n    <p class="text">Closed on Boxing Day: ${list(next.shut.map((p) => esc(p.name)))}.</p>` : ''}${
          onBoxing.length ? `\n    <p class="text">On in Noosa on Boxing Day:</p>\n${eventCard(onBoxing, { campaign })}` : ''
        }
  </section>
`
      : ''
  }
  <section aria-labelledby="h-how">
    <h2 id="h-how">How this page is made</h2>
    <p class="text">Every hour on this page is from the place's own website, never from a map listing, and we read them again each Monday. On Christmas Day we only list a gig when the venue has confirmed it for the day. This page is rebuilt every morning and keeps the same address every year.</p>
    <p class="text">Open on Christmas Day and not on the list? <a href="/business/">Tell us here</a>, it's free. More on <a href="/how-we-check/">how we check</a>, and <a href="/whats-on/">what's on in Noosa this week</a>.</p>
  </section>

${appCard(
  'Open or shut, on each place',
  "The Noosa App shows each place's holiday hours on its page, beside today's tide, surf and what's on. Free, no account.",
  'iPhone and iPad only for now.',
)}`;

  return frame({
    path: '/christmas-day/',
    title: `What's open in Noosa on Christmas Day and Boxing Day ${year}`,
    description: `Which restaurants, bars and things to do in Noosa are open on Christmas Day ${year}, with hours from each venue's own site, plus Boxing Day, the ferry and the free bus.`,
    name: "What's open in Noosa on Christmas Day",
    modified: today,
    main,
    built,
  });
}

// ---------------------------------------------------------------- how we check

function howPage({ built }) {
  const main = `${updatedLine(HOW_UPDATED)}
  <h1>How we check</h1>
  <p class="lead">The Noosa App is a free local guide to Noosa, Queensland, made by Sam Wilson-Smith and Jasmin Haidenthaler, who live here. This page says where the facts in the app and on this website come from, and how often we look at them again.</p>

  <section aria-labelledby="h-where">
    <h2 id="h-where">Where the facts come from</h2>
    <ul class="plain">
      <li><strong>Gigs, markets and events</strong> come from the venue's or organiser's own gig guide or what's on page.</li>
      <li><strong>Opening hours and holiday hours</strong> on this website come from each place's own website.</li>
      <li><strong>Buses, dog areas and patrolled beaches</strong> come from Noosa Council's pages. <strong>National park walks</strong> come from Queensland Parks' pages. <strong>Ferry times</strong> come from the Noosa Ferry's own timetable.</li>
      <li><strong>Descriptions</strong> keep to what a place says about itself.</li>
      <li><strong>Photos</strong> are our own, a business's own shared with its OK, or from Tourism and Events Queensland. Any photo that isn't ours is credited beside its listing. We don't use photos from Google.</li>
    </ul>
  </section>

  <section aria-labelledby="h-often">
    <h2 id="h-often">How often we look</h2>
    <dl class="facts">
      <div><dt>Every Monday</dt><dd>The week's gigs, trivia and one-off events, read from each venue's own pages. Opening hours, kitchen times and holiday hours, compared with each place's own website.</dd></div>
      <div><dt>Mondays and Thursdays</dt><dd>The Noosa Ferry's timetable.</dd></div>
      <div><dt>Every month</dt><dd>Dates for Noosa's festivals, and every website, booking and ticket link in the guide.</dd></div>
      <div><dt>Twice a day</dt><dd>The pages on this website are rebuilt from the same listings the app shows, early in the morning and again around midday.</dd></div>
    </dl>
    <p class="text">Each page shows the date it was last updated.</p>
  </section>

  <section aria-labelledby="h-rules">
    <h2 id="h-rules">A few house rules</h2>
    <ul class="plain">
      <li><strong>Listings are free.</strong></li>
      <li><strong>We don't guess.</strong> Where a venue gives no finish time, we show only the start. Where we can't confirm something, we leave it out.</li>
      <li><strong>No drink deals.</strong> We don't list drink specials or drink prices.</li>
      <li><strong>It's a guide, not safety advice.</strong> Conditions change, and so do plans. Check with the venue before a long drive, and read our <a href="/terms/">terms of use</a>.</li>
    </ul>
  </section>

  <section aria-labelledby="h-fix">
    <h2 id="h-fix">Spotted something wrong?</h2>
    <p class="text">Tell us and we'll check it against the venue's own page before anything changes. Businesses can send a correction, new details or their own photos through <a href="/business/">the business form</a>. Anyone can email <a href="mailto:noosaapp@gmail.com">noosaapp@gmail.com</a>.</p>
  </section>

  <section aria-labelledby="h-who">
    <h2 id="h-who">Who we are</h2>
    <p class="text">Noosa App is a business name of J Haidenthaler &amp; S.J Wilson-Smith, ABN 42 957 931 637, based in Noosa. The app is free on the App Store, with no account or sign-up.</p>
  </section>

${appCard("What's good in Noosa, right now", "Today's tide, surf and sunset, what's on, and the places locals love, with a plan for each day of your trip. Free, no account.", 'iPhone and iPad only for now.')}`;

  return frame({
    path: '/how-we-check/',
    title: 'How we check: where the Noosa App gets its facts',
    description:
      "Who makes the Noosa App, where its gigs, opening hours and holiday hours come from, how often they're checked, and how to send a correction.",
    type: 'AboutPage',
    name: 'How we check',
    modified: HOW_UPDATED,
    main,
    built,
  });
}

// ---------------------------------------------------------------- the home page's strip

const STRIP_START = '<!-- on-in-noosa:start (filled in by scripts/build-pages.mjs, twice a day: don\'t edit between these two lines) -->';
const STRIP_END = '<!-- on-in-noosa:end -->';

/** What's still to come today (or tomorrow, once today is done), for the top of the home page. */
function homeStrip({ today, data, nowMins, weekTotal }) {
  let date = today;
  let all = dayOf(data, today).rows;
  let rows = all.filter((r) => r.ranges.some(([, end]) => end > nowMins));
  if (rows.length === 0) {
    date = addDays(today, 1);
    all = rows = dayOf(data, date).rows;
  }
  const shown = rows.slice(0, 4);
  const line = (r) =>
    `      <li><span class="t">${esc(upFirst(timesWords(r.event, r.ranges)))}</span><span><strong>${esc(r.event.title)}</strong> ${esc(r.place.name)}</span></li>`;
  return `${STRIP_START}
<section class="wrap onweek" aria-labelledby="onweek-title">
  <div class="onweek-card">
    <div class="onweek-head">
      <span class="eyebrow"><span class="dot" aria-hidden="true"></span> Updated <time datetime="${today}">${dayAndDate(today)}</time></span>
      <h2 id="onweek-title">On in Noosa ${date === today ? 'today' : 'tomorrow'}</h2>
      <p>${all.length === 0 ? `Nothing listed for ${dayAndDate(date)} yet.` : `${all.length} on ${dayAndDate(date)}, ${weekTotal} over the next seven days.`}</p>
      <a class="btn-line" href="whats-on/">See what's on this week</a>
      <p class="onweek-more"><a href="whats-on/live-music/">Live music</a> · <a href="whats-on/markets/">Markets</a> · <a href="whats-on/trivia/">Trivia</a></p>
    </div>
${shown.length ? `    <ul class="onweek-list">\n${shown.map(line).join('\n')}\n    </ul>\n` : ''}  </div>
</section>
${STRIP_END}`;
}

// ---------------------------------------------------------------- writing

/** Sets a page's "last changed" date in sitemap.xml, adding its line if it isn't there. */
function sitemapWith(xml, loc, date) {
  const line = `  <url><loc>${loc}</loc><lastmod>${date}</lastmod></url>`;
  const found = new RegExp(`^\\s*<url><loc>${loc.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}</loc>.*$`, 'm');
  if (found.test(xml)) return xml.replace(found, line);
  return xml.replace('</urlset>', `${line}\n</urlset>`);
}

const changed = [];
function touchSitemap(path, date) {
  const sitemap = new URL('sitemap.xml', ROOT);
  writeFileSync(sitemap, sitemapWith(readFileSync(sitemap, 'utf8'), `${SITE}${path}`, date));
}

/** Writes a page only when something other than its build date changed. */
function save(path, html, today) {
  const dir = new URL(`${path.slice(1)}`, ROOT);
  const file = new URL('index.html', dir);
  const old = existsSync(file) ? readFileSync(file, 'utf8') : '';
  const oldBuilt = /<!-- built (\d{4}-\d{2}-\d{2}) -->/.exec(old)?.[1];
  const undated = (text, date) => text.replaceAll(date, '@').replaceAll(dayAndDate(date), '@');
  if (oldBuilt && undated(old, oldBuilt) === undated(html, today)) return;
  mkdirSync(dir, { recursive: true });
  writeFileSync(file, html);
  touchSitemap(path, today);
  changed.push(path);
}

// ---------------------------------------------------------------- run

const today = noosaToday();
if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) throw new Error(`Bad date: ${today}`);

const [eventRows, placeRows, areaRows, bigRows] = await Promise.all(['events', 'places', 'areas', 'big_events'].map(table));
if (eventRows.length < 20 || placeRows.length < 50) {
  throw new Error(`Supabase came back short (${eventRows.length} events, ${placeRows.length} places). Nothing was written.`);
}

const data = {
  events: eventRows.filter(listable),
  places: new Map(placeRows.map((p) => [p.id, p])),
  areas: new Map(areaRows.map((a) => [a.id, a])),
  bigEvents: bigRows,
};
const ctx = { today, data, built: today };

const week = weekPage(ctx);
if (week.total < 5) throw new Error(`Only ${week.total} listings in the next ${DAYS_SHOWN} days. Nothing was written.`);

save('/whats-on/', week.html, today);
for (const view of VIEWS.filter((v) => v.kind)) save(view.path, viewPage(view, ctx), today);
save('/free-holiday-bus/', busPage(ctx), today);
save('/new-years-eve/', nyePage(ctx), today);
save('/christmas-day/', christmasPage(ctx), today);
save('/how-we-check/', howPage(ctx), today);

// Things to do, where to eat, beaches, walks and a page a place (scripts/answer-pages.mjs).
const answers = answerPages(ctx, {
  SITE, PHOTOS, ROOT, DAY_NAMES, frame, save, updatedLine, appCard, esc, safeUrl, list, upFirst, venueLink, ticketWords,
  photoFor, photoFits, whereOf, daysOf, minutesOf, hoursWords, timesWords, everyWeekWords, listedOn, festivals,
  addDays, dayAndDate, dateSpan,
});

// The home page: only what sits between the two marker lines.
const homeFile = new URL('index.html', ROOT);
const home = readFileSync(homeFile, 'utf8');
const from = home.indexOf('<!-- on-in-noosa:start');
const to = home.indexOf(STRIP_END);
if (from < 0 || to < from) {
  console.log('home: no on-in-noosa markers in index.html, strip left out');
} else {
  const next = home.slice(0, from) + homeStrip({ today, data, nowMins: noosaMinutes(), weekTotal: week.total }) + home.slice(to + STRIP_END.length);
  if (next !== home) {
    writeFileSync(homeFile, next);
    touchSitemap('/', today);
    changed.push('/');
  }
}

console.log(`${today}: ${week.total} listings over ${DAYS_SHOWN} days. ${changed.length ? `Written: ${changed.join(' ')}` : 'Nothing changed.'}`);
for (const d of week.days) console.log(`  ${d.date} ${DAY_NAMES[weekday(d.date)].slice(0, 3)}: ${d.rows.length}`);
console.log(`  places with a page: ${answers.places}${answers.removed.length ? `, taken away: ${answers.removed.join(' ')}` : ''}`);
const dropped = eventRows.length - data.events.length;
if (dropped) console.log(`  left out as drink deals: ${dropped}`);

// For the workflow: the pages that changed, so it can tell search engines once they're published.
if (process.env.CHANGED_FILE) writeFileSync(process.env.CHANGED_FILE, changed.join('\n'));
