// Builds the pages that come from the app's own content in Supabase, so the website
// answers "what's on in Noosa this week" with the same events the app shows.
//
//   node scripts/build-pages.mjs                         (today, Noosa time)
//   BUILD_DATE=2026-12-20 node scripts/build-pages.mjs   (any day, for checking)
//   SHARP_FROM=/some/folder node scripts/build-pages.mjs (a folder with the `sharp` package
//                                                         in its node_modules: see makePhotos)
//
// It writes:
//   whats-on/              the next seven days, day by day
//   whats-on/live-music/   the same list, music only, plus the weekly regulars
//   whats-on/markets/      markets only
//   whats-on/trivia/       trivia only
//   ideas/                 the app's guides ("Ideas for a day"), and ideas/<guide id>/ for each
//   free-holiday-bus/      Council's free summer loop bus (facts in BUS below)
//   bus-times/             Translink's routes round Noosa, a trip planner and where the buses are now, from
//                          its open data (times.json, made by scripts/bus-data.mjs)
//                          (scripts/bus-page.mjs, with the home page's bus and ferry strip)
//   months/                when to come: a page a month, weather, sea, whales, crowds (scripts/months-pages.mjs)
//   day-trip/              coming for the day: when to leave, where to park, the free bus (scripts/day-trip-page.mjs)
//   parking/               car parks, their limits and when they fill (scripts/parking.json, the app's own file)
//   new-years-eve/         what's on that night, late hours and getting home
//   christmas-day/         what's open on Christmas Day and Boxing Day
//   how-we-check/          who makes the guide and how the facts are checked
//   business/              For businesses: how a listing works and the form (scripts/business-page.mjs)
//   things-to-do/, where-to-eat/, beaches/, walks/, places/ and a page a place
//                          (all in scripts/answer-pages.mjs, called from here)
//   img/p/                 web-sized copies of the big photos those pages lead with
// and the "On in Noosa" and "Ideas for a day" strips between their marker comments on the
// home page, plus each page's line in sitemap.xml. The workflow
// .github/workflows/build-pages.yml runs it twice a day and publishes the site. Nothing else
// on the hand-written pages (home, privacy, terms) is touched.
//
// How the pages look (the app's own look: misty grey, white cards, ink text, Manrope, photos
// doing the talking) is all in CSS and `frame` below, and so is how they move: the menu that
// stays put as the page scrolls, and the small motion at the end of CSS and in SITE_SCRIPT
// (a little everywhere, never a lot anywhere, none of it with Reduce Motion). The home page is
// written by hand with the same menu, colours, motion and footer links: change those there too.
//
// Rules these pages keep (the same ones the app keeps):
// - Every fact is written into the HTML. Nothing is fetched in the browser, so search
//   engines and AI readers, which mostly don't run JavaScript, see the whole list.
//   The one exception is the forecast on /weather/, which would be stale by lunch (js/weather.js).
// - Events come out the way the app works them out (noosa: src/lib/events.ts and
//   src/lib/hours.ts). If that logic changes there, change it here too. Two things are
//   stricter here, see `listedOn`: a gig isn't listed on a day its venue has told us it's
//   shut, and on Christmas Day a weekly gig is only listed if it has that day's own times.
// - No happy hours or drink deals (Queensland Liquor Act s 142ZZC): the 'happy-hour'
//   kind is left out, and so is anything whose words read like a drinks deal.
// - A finish time we guessed (`ends_estimated`) is never shown: "from 8pm".
// - Opening hours are only ever the venue's own (`hours`, `special_hours`), never Google's.
// - The photos in these files are only ever our own: a place's `owned_photos`, which live in our
//   own Storage bucket (ours, a business's own with its OK, or Tourism and Events Queensland's),
//   never Unsplash's. A place with none gets Google's (Sam, 30 Dec 2026), which may never be
//   stored: the page only says where one goes (`googleOf`) and the visitor's browser asks for it
//   live (js/google-photos.js). Never on a page with our own drawn map. A credited photo is credited beside it every time. See `photoFor`
//   (small photos) and `usable` (big ones). The one other home for them is this site's own
//   img/gallery/, for a gallery's art with its artist named, or img/ours/ (scripts/gallery-photos.mjs).
// - The photo across the top of a page is of Noosa itself, never one venue (HERO below).
// - No weather, and no yellow: the frangipani dot is the app's "on right now", which a page
//   built twice a day can't promise.
// - A page is only rewritten when something on it changed, so its "Updated" date and its
//   date in the sitemap are honest.
// - If Supabase can't be read, or comes back nearly empty, nothing is written and the
//   run fails: the last good pages stay up, with their dates on them.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync, unlinkSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { langCodes, langPacks } from './lang/packs.mjs';
import { answerPages, LIST_CSS, PIN_SVG } from './answer-pages.mjs';
import { busTimesFile } from './bus-data.mjs';
import { aroundStrip, busTimesPage } from './bus-page.mjs';
import { parkingFile, parkingPage } from './parking-page.mjs';
import { weatherPage } from './weather-page.mjs';
import { mapPages, openLine, openWeeks } from './map-page.mjs';
import { placeMaps } from './place-map.mjs';
import { bookFile, onBusLoop, ORDER, usualTime, ways } from './trip-data.mjs';
import { FLIPS, festivalPages, festivalPhotos, surfPage } from './festival-pages.mjs';
import { appTiles } from './app-tiles.mjs';
import { ownPhotos } from './own-photos.mjs';
import { lendPhotos } from './free-photos.mjs';
import { galleryPhotos } from './gallery-photos.mjs';
import { GROW_CSS, growHead } from './grow-cards.mjs';
import { bigDays, CSS as BIG_DAYS_CSS, ENOUGH } from './big-days-pages.mjs';
import { MONTHS as BY_MONTH, monthPages } from './months-pages.mjs';
import { HOME, NYE, NYE_READ, SHOWS } from './new-year.mjs';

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
  stopsRead: '2026-12-23', // the stops, in scripts/rides.json: from Translink's page for route 065
  from: '2026-12-09',
  to: '2027-01-26',
  nye: '2026-12-31',
  summer: '2026 to 2027',
  dropOff: { from: '2026-12-24', to: '2027-01-03', shut: '2026-12-31' },
  surfClubCarPark: { shutFrom: '2026-12-23', reopens: '2027-01-05' },
  junctionParking: { from: '2026-12-09', to: '2027-01-26' },
};

const BUS_STOPS = JSON.parse(readFileSync(new URL('./rides.json', import.meta.url), 'utf8')).bus.stops;

// When the "How we check" page's words last changed.
const HOW_UPDATED = '2027-01-02';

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
/** "22 to 28 December", or "29 December to 4 January": a week, said short. */
function weekSpan(from, to) {
  const a = utc(from);
  const b = utc(to);
  return `${a.getUTCDate()}${a.getUTCMonth() === b.getUTCMonth() ? '' : ` ${MONTHS[a.getUTCMonth()]}`} to ${b.getUTCDate()} ${MONTHS[b.getUTCMonth()]}`;
}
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
 * - Any day: a weekly gig is not listed when its venue has told us it's shut that day, or open only at other hours.
 */
function listedOn(event, place, date) {
  const ranges = rangesOn(event, date);
  if (ranges.length === 0) return ranges;
  const weekly = !event.on_date;
  if (weekly && isChristmasDay(date) && specialFor(event.special_hours, date) === undefined) return [];
  // A one-off has its own times for that date, often after the usual doors shut (a New Year's Eve party at a
  // distillery that closes at 3pm that day), so only the weekly regulars follow the venue's holiday hours.
  if (!weekly) return ranges;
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
const THING = { one: 'listing', many: 'listings' };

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
/** `noPlace`: an event with no place of ours. Its link is the organiser's page, which may sell nothing. */
const ticketWords = (url, noPlace) => {
  const seller = SELLERS.find(([re]) => re.test(url))?.[1];
  return seller ? `Tickets on ${seller}` : noPlace ? 'Details' : 'Tickets';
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
/** A place's name as a link: to its page here first (its own website is on that page), else straight to its own website. */
function placeName(place, campaign) {
  const page = placeHref(place);
  if (page) return `<a href="${page}">${esc(place.name)}</a>`;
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
    most: photo.sizes.includes(400) ? 400 : 300,
    alt: String(photo.caption ?? '').trim() || place.name,
    // "Photo courtesy of Tourism and Events Queensland", "Photo: Matso's". A photo of the spot, not
    // of the business (scripts/free-photos.mjs), says what it shows first.
    credit: [photo.pictured ? `Pictured: ${photo.caption}` : undefined, creditWords(credit)].filter(Boolean).join('. ') || undefined,
    position: focus ? `${pct(focus.x)} ${pct(focus.y)}` : undefined,
  };
}

/** Google's id for a place with no photo of ours, when Google has one we'd show (js/google-photos.js). */
const googleOf = (place) =>
  place && place.published !== false && /^[A-Za-z0-9_-]{10,}$/.test(place.google_place_id ?? '') && place.google_photo_limit !== 0 && !photoFor(place) ? place.google_place_id : undefined;
/** Where Google's photo goes: a quiet tile with a line icon until it's here, and if it never comes. */
const PLACE_ICON = { restaurants: 'eat', cafes: 'cup', bars: 'glass', stays: 'bed', 'whats-on': 'calendar' };
const googleTile = (place, cls, iconName = PLACE_ICON[place.category] ?? 'pin') => `<span class="${cls} ph" data-gp="${esc(googleOf(place))}" data-name="${esc(place.name)}">${icon(iconName)}</span>`;

// Pages for single places (/places/<id>/) are built by scripts/answer-pages.mjs, for every
// published place with a photo of our own or Google's, and for every venue in What's on, photo or not, so a
// listing always opens a page here before the venue's own website.
const PLACE_PAGES = true;
/** The venues with something in What's on, by id. */
const ON_VENUES = new Set();
/** A place's own page on this website, when it has one. */
const placeHref = (place) => (PLACE_PAGES && place && place.published !== false && /^[a-z0-9-]+$/.test(place.id) && (photoFor(place) || googleOf(place) || ON_VENUES.has(place.id)) ? `/places/${place.id}/` : undefined);

/** A venue's place in a few words for a listing: "Noosa Junction", "Main Beach", else its town ("Tewantin"), never its street. */
const STREET = /\b(st|rd|ave|dr|ln|tce|pde|cres|ct|esp|hwy|way|street|road|avenue|drive|lane|terrace|parade)\.?$/i;
function townOf(place, areas) {
  const area = areas.get(place.area)?.name ?? '';
  const spot = (place.locality ?? '').split(',').at(-1).trim();
  if (!spot || STREET.test(spot)) return area || spot;
  return spot;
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

/**
 * A one-off whose spot isn't public yet has no place, only words for where ("Secret spot in
 * Noosa", `where_text`) and its ticket page. This stands in for its venue: nothing to link to,
 * no photo and no pin, so it's in the what's on lists and search and nowhere on the map.
 */
const noVenue = (event) =>
  !event.place_id && event.where_text && event.on_date && safeUrl(event.tickets_url)
    ? { id: `spot-${event.id}`, name: event.where_text, noVenue: true }
    : undefined;

/** One day's listings: one per event, its sessions that day together, earliest first. */
function dayOf(data, date, keep = () => true) {
  const rows = [];
  for (const event of data.events) {
    if (!keep(event)) continue;
    const place = data.places.get(event.place_id) ?? noVenue(event);
    if (!place) continue; // its venue isn't published
    const ranges = listedOn(event, place, date);
    if (ranges.length === 0) continue;
    rows.push({ event, place, date, ranges, where: place.noVenue ? '' : townOf(place, data.areas) });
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

// ---------------------------------------------------------------- big photos: heroes and covers

// The photo across the top of each page: one of our own, of Noosa itself, never a venue (the
// app's own "Noosa first" rule). Paths are inside our Storage bucket. A page whose photo has
// gone from the app's listings just gets the plain heading.
const HERO = {
  '/whats-on/': 'teq/full/teq-160489.jpg', // the river at sunset
  '/whats-on/live-music/': 'own/dad-main-beach-1.jpg', // Main Beach at dusk
  '/whats-on/markets/': 'teq/full/teq-157865.jpg', // Eumundi Markets
  '/whats-on/trivia/': 'teq/full/teq-160480.jpg', // the river after sunset
  '/free-holiday-bus/': 'teq/full/teq-159111.jpg', // Main Beach and Hastings Street from above
  '/bus-times/': 'teq/full/teq-160484.jpg', // Main Beach and Hastings Street from over the bay
  '/parking/': 'teq/full/teq-159110.jpg', // Main Beach from over First Point
  '/weather/': 'own/dad-main-beach-1.jpg',
  '/new-years-eve/': 'teq/full/teq-140038.jpg', // Little Cove at dusk
  // Shared with other pages, so no new photo is fetched for them.
  '/public-holidays/': 'teq/full/teq-159110.jpg', // Main Beach from over First Point
  '/school-holidays/': 'teq/full/teq-154898.jpg', // the boardwalk along Main Beach
  '/australia-day/': 'teq/full/teq-160484.jpg', // Main Beach from over the bay
  '/easter/': 'teq/full/teq-140034.jpg', // First Point from the boardwalk
  '/anzac-day/': 'teq/full/teq-160480.jpg', // the river after sunset
  '/christmas-day/': 'own/jasmin-christmas-on-hastings-1.jpg', // the lights on Hastings Street
  '/ideas/': 'teq/full/teq-138689.jpg', // the national park headland from above
  '/business/': 'teq/full/teq-160484.jpg', // Main Beach and Hastings Street from over the bay
  // The list pages in scripts/answer-pages.mjs.
  '/things-to-do/': 'teq/full/teq-154898.jpg', // the boardwalk along Main Beach
  '/where-to-eat/': 'teq/full/teq-160498.jpg', // the river mouth and the Spit at golden hour
  '/beaches/': 'teq/full/teq-141226.jpg', // the path down to the beach in the national park
  '/walks/': 'teq/full/teq-151133.jpg', // a headland track
  '/places/': 'teq/full/teq-160479.jpg', // the river's sandbanks at sunset
  // Shared with another page until more big photos are on hand (none can be fetched before 28 Dec 2026).
  '/ferry-times/': 'teq/full/teq-160480.jpg', // the river after sunset
  '/404.html': 'teq/full/teq-138689.jpg', // the national park headland from above
  '/festivals/': 'teq/full/teq-159111.jpg', // Main Beach and Hastings Street from above
  '/surf/': 'teq/full/teq-138689.jpg', // the national park headland, with the points along it
  '/dog-friendly/': 'teq/full/teq-160498.jpg', // the Spit, with the dog beach on its river side
  // The pages in scripts/pick-pages.mjs. An area with no line here opens on three small photos of its own.
  '/around/': 'teq/full/teq-159111.jpg', // Main Beach and Hastings Street from above
  '/around/noosa-heads/': 'teq/full/teq-160484.jpg', // Main Beach from over the bay
  '/around/noosaville/': 'teq/full/teq-160489.jpg', // the river at sunset
  '/around/hinterland/': 'teq/full/teq-151134.jpg', // from Mount Tinbeerwah
  '/around/north-shore/': 'teq/full/teq-160485.jpg', // Double Island Point's sand
  '/with-kids/': 'teq/full/teq-154898.jpg', // the boardwalk along Main Beach
  '/sunset/': 'own/dad-main-beach-1.jpg', // Main Beach at dusk
  '/long-weekend/': 'teq/full/teq-140034.jpg', // First Point from the boardwalk
  '/day-trip/': 'teq/full/teq-154898.jpg', // the boardwalk along Main Beach
  // Month by month (scripts/months.json): each one's photo is the top of another page here too.
  '/months/': BY_MONTH.cover,
  ...Object.fromEntries(BY_MONTH.months.map((m) => [`/months/${m.id}/`, m.photo])),
};
// A guide's cover where the app's own choice is one this website can't show (a bundled photo),
// and the wide photo for a guide whose cover is tall. Both must be one of its stops' own photos.
// A wide photo can also be cut from a tall one: { cut: file, y: how far down its middle sits, 0 to 1 }.
const GUIDE_COVER = {
  'rainy-day': 'own/jasmin-mount-tinbeerwah-2.jpg', // cloud over the hinterland from Mount Tinbeerwah
  'self-care-day': 'teq/full/teq-154898.jpg', // the boardwalk along Main Beach
  'hinterland-loop': 'teq/full/teq-132966.jpg', // Kondalilla Falls, without the sign across it
};
const GUIDE_WIDE = {
  'rainy-day': { cut: 'own/jasmin-mount-tinbeerwah-2.jpg', y: 0.5 },
};
// Where a big photo's subject sits when the listing doesn't say (0 to 1 across and down), so a
// tall screen's crop of a wide photo keeps it in view.
const FOCUS = {
  'teq/full/teq-154898.jpg': { x: 0.82, y: 0.5 },
};
// The shape a wide photo is cut to from a tall one.
const CUT_SHAPE = 16 / 9;

const PIC_DIR = 'img/p/';
const HERO_WIDTHS = [800, 1400, 2000];
// A tall photo only ever fills a phone's screen.
const TALL_WIDTHS = [600, 900, 1200];
const heroWidths = (photo) => (isWide(photo) ? HERO_WIDTHS : TALL_WIDTHS);
const CARD_WIDTHS = [520, 900];
// The top photo of a page that has only one or two (a festival's, a place's): see `pageShot`.
const PAGE_WIDTHS = [720, 1200];
const PAGE_SIZES = { 1: '(max-width: 999px) 94vw, 668px', 2: '(max-width: 700px) 46vw, (max-width: 1240px) 46vw, 548px' };
// Every copy comes twice: as AVIF, which newer browsers take, and as the JPEG for the rest. At this
// quality the AVIF is at least as close to the original as the JPEG, photo for photo, and about a
// quarter lighter (measured 2 Jan 2027 with SSIMULACRA 2 and Butteraugli on every photo here).
const AVIF = { quality: 59, effort: 5, chromaSubsampling: '4:4:4' };
// A phone stands the top photo up tall, so it only ever shows the middle of a wide one. This is that
// middle on its own, as sharp as the 2000 px copy: the widest a phone's crop gets is 440 by 420.
const PHONE_SCREEN = '(max-width: 440px)';
const PHONE_SHAPE = 1.05;
const HERO_SIZES = '(max-width: 700px) 240vw, 100vw';
const CARD_SIZES = '(max-width: 699px) 92vw, (max-width: 999px) 46vw, 360px';

/** A photo of ours that may be shown large: in our bucket, sized, and not one credited only in a footer. */
const usable = (p) =>
  typeof p?.url === 'string' && p.url.startsWith(PHOTOS) && !p.url.includes('/copies/') && !/unsplash/i.test(p.credit ?? '') && Number(p.w) > 0 && Number(p.h) > 0;
const isWide = (p) => Number(p.w) >= Number(p.h);

/** Every such photo by its address, from the places and the big events. */
function photoIndex(data) {
  const index = new Map();
  const add = (photos, owner) => {
    for (const p of photos ?? []) if (usable(p) && !index.has(p.url)) index.set(p.url, { ...p, focus: p.focus ?? FOCUS[p.url.slice(PHOTOS.length)], owner });
  };
  for (const place of data.places.values()) add(place.owned_photos, place.name);
  for (const e of data.bigEvents) add(e.owned_photos, e.name);
  return index;
}

/** "Photo courtesy of Tourism and Events Queensland", "Photo: Matso's", or nothing for our own. */
function creditWords(credit) {
  const c = String(credit ?? '').trim();
  return !c ? undefined : /^courtesy of /i.test(c) ? `Photo c${c.slice(1)}` : /^photo/i.test(c) ? c : `Photo: ${c}`;
}
function focusOf(photo) {
  const f = photo?.focus;
  if (!f || !Number.isFinite(Number(f.x)) || !Number.isFinite(Number(f.y))) return undefined;
  const pct = (n) => `${Math.round(Math.min(1, Math.max(0, Number(n))) * 100)}%`;
  return `${pct(f.x)} ${pct(f.y)}`;
}

// The copies this build needs (address -> the photo and its widths), and the ones that exist.
const wanted = new Map();
const made = new Map();
const widthsFor = (photo, widths) => [...new Set(widths.map((w) => Math.min(w, Number(photo.w))))].sort((a, b) => a - b);
const slugOf = (url) =>
  url
    .slice(PHOTOS.length)
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[^a-z0-9]+/gi, '-')
    .toLowerCase();
/** A photo and its wide cut are two different sets of copies. */
const keyOf = (photo) => (photo.cut === undefined ? photo.url : `${photo.url}#cut`);
const nameOf = (photo, w, type = 'jpg') => `${slugOf(photo.url)}${photo.cut === undefined ? '' : '-cut'}-${w}.${type}`;
/** The wide band of a tall photo, its middle `y` of the way down. Its copies are cut, the original never is. */
const cutOf = (photo, y = 0.5) => ({ ...photo, cut: Math.min(1, Math.max(0, Number(y) || 0)), h: Math.round(Number(photo.w) / CUT_SHAPE), focus: undefined });
function want(photo, widths, phone = false) {
  if (!photo) return;
  const entry = wanted.get(keyOf(photo)) ?? { photo, widths: new Set(), phone: false };
  if (phone && isWide(photo)) entry.phone = true;
  for (const w of widthsFor(photo, widths)) entry.widths.add(w);
  wanted.set(keyOf(photo), entry);
}

/**
 * Makes the web-sized copies of the big photos in img/p/ (the originals are up to 2 MB each).
 * It needs the `sharp` package, which the workflow installs outside the repo and names in
 * SHARP_FROM. Without it, or when a photo can't be fetched, copies already in img/p/ are still
 * used and anything missing falls back to the original in Storage: slower, never broken.
 * Copies no page uses any more are deleted.
 */
async function makePhotos() {
  const dir = new URL(PIC_DIR, ROOT);
  mkdirSync(dir, { recursive: true });
  let sharp;
  if (process.env.SHARP_FROM) {
    try {
      sharp = createRequire(`${process.env.SHARP_FROM.replace(/\/+$/, '')}/`)('sharp');
    } catch (e) {
      console.log(`photos: sharp didn't load (${e.message})`);
    }
  }
  const keep = new Set();
  let fresh = 0;
  const makeOne = async ([key, { photo, widths, phone }]) => {
    let asked;
    /** The photo upright and cut, with nothing lost yet: every copy is made from this. Fetched once at most. */
    const original = () => (asked ??= fetchOriginal());
    const fetchOriginal = async () => {
      const bytes = async () => {
        if (photo.big) return readFileSync(new URL(photo.big, ROOT)); // the site's own (scripts/free-photos.mjs)
        const res = await fetch(photo.url);
        if (!res.ok) throw new Error(`fetch ${res.status}`);
        return Buffer.from(await res.arrayBuffer());
      };
      // .rotate() turns a phone photo upright; sharp drops all metadata (location included) by default.
      let upright = await sharp(await bytes()).rotate().png({ compressionLevel: 1 }).toBuffer();
      if (photo.cut !== undefined) {
        const { width, height } = await sharp(upright).metadata();
        const band = Math.min(height, Math.round(width / CUT_SHAPE));
        const top = Math.min(height - band, Math.max(0, Math.round(photo.cut * height - band / 2)));
        upright = await sharp(upright).extract({ left: 0, top, width, height: band }).png({ compressionLevel: 1 }).toBuffer();
      }
      return upright;
    };
    /** Makes a copy that isn't there yet, and notes it either way. */
    const copy = async (name, as, make) => {
      const file = new URL(name, dir);
      if (!existsSync(file) && sharp) {
        try {
          await make(sharp(await original())).toFile(fileURLToPath(file));
          fresh += 1;
        } catch (e) {
          console.log(`photos: ${name} not made (${e.message})`);
        }
      }
      if (existsSync(file)) {
        keep.add(name);
        made.set(`${key} ${as}`, `/${PIC_DIR}${name}`);
      }
    };
    for (const w of widths) {
      const at = (pic) => pic.resize({ width: w, withoutEnlargement: true });
      await copy(nameOf(photo, w), w, (pic) => at(pic).jpeg({ quality: 76, mozjpeg: true }));
      await copy(nameOf(photo, w, 'avif'), `${w} avif`, (pic) => at(pic).avif(AVIF));
    }
    const box = phone && phoneBox(photo);
    if (box) await copy(nameOf(photo, 'phone', 'avif'), 'phone', (pic) => pic.resize({ width: box.full, height: box.height, fit: 'fill' }).extract({ left: box.left, top: 0, width: box.width, height: box.height }).avif(AVIF));
  };
  // A few photos at once: an AVIF takes some seconds to make.
  const queue = [...wanted];
  await Promise.all([1, 2, 3, 4].map(async () => { while (queue.length) await makeOne(queue.shift()); }));
  let gone = 0;
  for (const name of readdirSync(dir)) {
    if (/-(\d+|phone)\.(jpg|avif)$/.test(name) && !keep.has(name)) {
      unlinkSync(new URL(name, dir));
      gone += 1;
    }
  }
  return { fresh, gone, kept: keep.size };
}

/** What goes in an <img> for a big photo: its copies when they exist, else the original. */
function shot(photo, widths, sizes) {
  const ws = widthsFor(photo, widths).filter((w) => made.has(`${keyOf(photo)} ${w}`));
  if (ws.length === 0) return { attrs: `src="${esc(photo.url)}"`, src: photo.url, local: false };
  const at = (w) => made.get(`${keyOf(photo)} ${w}`);
  const src = at(ws[Math.min(1, ws.length - 1)]);
  return { attrs: `src="${src}" srcset="${ws.map((w) => `${at(w)} ${w}w`).join(', ')}" sizes="${sizes}"`, set: ws.map((w) => `${at(w)} ${w}w`).join(', '), src, local: true };
}

/**
 * The middle of a wide photo that a phone shows, in pixels of its biggest copy. It's taken from the
 * same spot across as the page's own crop (`object-position`), so what shows doesn't move.
 */
function phoneBox(photo) {
  const full = Math.min(HERO_WIDTHS.at(-1), Number(photo.w));
  const height = Math.round((full * Number(photo.h)) / Number(photo.w));
  const width = Math.round(height * PHONE_SHAPE);
  if (width > full * 0.9) return undefined; // nearly all of it shows anyway
  const x = focusOf(photo) ? parseInt(focusOf(photo), 10) / 100 : 0.5;
  return { full, height, width, left: Math.round((full - width) * x) };
}

/** A big photo with its lighter copies: the browser takes the first it can read. `attrs` go on the picture itself. */
function pictureOf(photo, widths, sizes, attrs, { first = '', phone = false } = {}) {
  const s = shot(photo, widths, sizes);
  const light = (as) => made.get(`${keyOf(photo)} ${as}`);
  const ws = widthsFor(photo, widths);
  const sources = [
    first,
    phone && light('phone') ? `<source type="image/avif" media="${PHONE_SCREEN}" srcset="${light('phone')}">` : '',
    s.local && ws.every((w) => light(`${w} avif`)) ? `<source type="image/avif" srcset="${ws.map((w) => `${light(`${w} avif`)} ${w}w`).join(', ')}" sizes="${sizes}">` : '',
  ].filter(Boolean);
  const img = `<img ${s.attrs} ${attrs}>`;
  return sources.length ? `<picture>${sources.join('')}${img}</picture>` : img;
}

/**
 * The top photo of a page with only `of` photos, 1 or 2, drawn big enough to need more than the small
 * 400 px copies the rest of the site uses. Undefined when its bigger copies aren't there: use a small one.
 */
function pageShot(photo, of, attrs) {
  if (!made.has(`${keyOf(photo)} ${widthsFor(photo, PAGE_WIDTHS)[0]}`)) return undefined;
  return pictureOf(photo, PAGE_WIDTHS, PAGE_SIZES[of], attrs);
}
/** The biggest copy `pageShot` has of a photo, for the full-screen look. */
const pageFile = (photo) => made.get(`${keyOf(photo)} ${widthsFor(photo, PAGE_WIDTHS).at(-1)}`)?.slice(1);

// ---------------------------------------------------------------- the pages' shared frame

// Line icons, drawn like the app's (24 box, round caps, stroke 1.7).
const ICONS = {
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  basket:
    '<path d="m15 11-1 9"/><path d="m19 11-4-7"/><path d="M2 11h20"/><path d="m3.5 11 1.6 7.4a2 2 0 0 0 2 1.6h9.8a2 2 0 0 0 2-1.6l1.7-7.4"/><path d="M4.5 15.5h15"/><path d="m5 11 4-7"/><path d="m9 11 1 9"/>',
  question: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
  active: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
  book: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
  pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  menu: '<path d="M4 7h16"/><path d="M4 12h16"/><path d="M4 17h16"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
  arrow: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>',
  eat: '<path d="M7 3v8M4.500 3v5a2.500 2.500 0 0 0 5 0V3M7 11v10"/><path d="M17 21V3c-2.200 1-3.500 3.600-3.500 7v4H17"/>',
  cup: '<path d="M4 9h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M17 10.500h1a2.700 2.700 0 0 1 0 5.400h-1.200M8 3v2.500M12.500 3v2.500"/>',
  glass: '<path d="M6 3h12l-1 6.500a5 5 0 0 1-10 0z"/><path d="M12 14.500V21M8 21h8"/>',
  bed: '<path d="M3 6v13M3 16h18v3M21 16v-3a3 3 0 0 0-3-3h-7v6"/><circle cx="7" cy="12" r="1.800"/>',
};
const icon = (name) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
const KIND_ICON = { 'live-music': 'music', market: 'basket', trivia: 'question', workshop: 'book', active: 'active' };

// Manrope comes from the site itself (fonts/, the variable font, SIL Open Font License), so
// a page's words don't wait on another server.
const CSS = `
  @font-face { font-family: Manrope; font-style: normal; font-weight: 200 800; font-display: swap; src: url(/fonts/manrope-latin.woff2) format('woff2'); unicode-range: U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD; }
  @font-face { font-family: Manrope; font-style: normal; font-weight: 200 800; font-display: swap; src: url(/fonts/manrope-latin-ext.woff2) format('woff2'); unicode-range: U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF; }
  @font-face { font-family: Manrope; font-style: normal; font-weight: 200 800; font-display: swap; src: url(/fonts/manrope-vietnamese.woff2) format('woff2'); unicode-range: U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+1EA0-1EF9,U+20AB; }
  @font-face { font-family: Manrope; font-style: normal; font-weight: 200 800; font-display: swap; src: url(/fonts/manrope-greek.woff2) format('woff2'); unicode-range: U+0374-0375,U+037E,U+0384-038A,U+038C,U+038E-03A1,U+03A3-03CE; }
  @font-face { font-family: Manrope; font-style: normal; font-weight: 200 800; font-display: swap; src: url(/fonts/manrope-cyrillic.woff2) format('woff2'); unicode-range: U+0400-045F,U+0490-0491,U+2116; }
  :root { --bg: #F3F5F5; --surface: #FFFFFF; --ink: #1F2D35; --ink-soft: #3B4950; --muted: #5D6A71; --hairline: #E1E6E8; --border: #D5DDE0; --line: #CFD8DB; --knob: #8FA0A6; --laguna: #3F6E82; --ph: #E9EEF0; --tint: #E6EFF2; --gut: 48px; }
  * { box-sizing: border-box; }
  html { scroll-behavior: smooth; -webkit-text-size-adjust: 100%; }
  @media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } *, *::before, *::after { transition: none !important; animation: none !important; } }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 400 16px/1.6 Manrope, system-ui, -apple-system, "Segoe UI", sans-serif; -webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility; }
  a { color: var(--laguna); text-underline-offset: 3px; text-decoration-thickness: 1px; transition: color 0.2s ease, text-decoration-color 0.2s ease; }
  a, button, label { -webkit-tap-highlight-color: transparent; }
  ::selection { background: rgba(63,110,130,0.2); }
  a:hover { color: #2F5566; }
  :focus-visible { outline: 2px solid var(--laguna); outline-offset: 3px; border-radius: 6px; }
  [hidden] { display: none !important; }
  svg { display: block; }
  .vh { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .wrap { max-width: 1200px; margin: 0 auto; padding: 0 var(--gut); }

  .top { position: relative; z-index: 20; }
  .top.over { position: absolute; left: 0; right: 0; top: 0; }
  /* With scripts on, the menu stays put as the page scrolls: over the photo at first, then on a
     bar of the page's own grey once the words reach it (the app's pages do the same). */
  .js { --stick: 76px; }
  .js .top { position: sticky; top: 0; }
  .js .top.over { position: fixed; }
  .top { transition: background-color 0.3s ease, box-shadow 0.3s ease, -webkit-backdrop-filter 0.3s ease, backdrop-filter 0.3s ease; }
  .top.stuck { background-color: rgba(243,245,245,0.84); -webkit-backdrop-filter: saturate(1.6) blur(20px); backdrop-filter: saturate(1.6) blur(20px); box-shadow: inset 0 -1px 0 rgba(31,45,53,0.07); }
  .top .wrap { position: relative; display: flex; align-items: center; gap: 8px; min-height: 76px; }
  .brand { display: flex; align-items: center; gap: 10px; min-height: 44px; margin-right: auto; text-decoration: none; color: var(--ink); }
  .brand, .nav a, .pill, .menu { transition: color 0.3s ease, background-color 0.3s ease, opacity 0.3s ease, transform 0.4s cubic-bezier(0.3, 1.5, 0.5, 1); }
  .brand:hover { color: var(--ink); }
  .brand img { width: 36px; height: 36px; border-radius: 9px; }
  .brand span { font-size: 24px; font-weight: 600; letter-spacing: -0.03em; }
  .nav { display: flex; align-items: center; gap: 2px; }
  .nav a, .pill { min-height: 44px; display: inline-flex; align-items: center; padding: 0 14px; border-radius: 999px; font-size: 15px; font-weight: 500; color: var(--ink-soft); text-decoration: none; }
  .nav a:hover { color: var(--ink); }
  .nav a[aria-current] { color: var(--ink); font-weight: 600; }
  .pill { margin-left: 6px; padding: 0 20px; font-weight: 600; white-space: nowrap; color: #fff; background: var(--ink); }
  .pill:hover { color: #fff; background: #2B3C46; }
  /* On a computer, Get the app also offers a code to scan with the phone. Never on a touch screen. */
  .get-w { position: relative; display: inline-flex; margin-left: 6px; }
  .get-w .pill { margin-left: 0; }
  .scan, .scan-in { display: none; }
  @media (hover: hover) and (pointer: fine) and (min-width: 801px) {
    .scan { position: absolute; top: calc(100% + 10px); right: 0; z-index: 6; display: flex; flex-direction: column; align-items: center; gap: 8px; width: 168px; padding: 14px 14px 12px; background: #fff; border: 1px solid var(--hairline); border-radius: 18px; font-size: 12.5px; font-weight: 500; line-height: 1.35; color: var(--ink-soft); text-align: center; opacity: 0; visibility: hidden; transform: translateY(-4px); transition: opacity 0.18s ease, transform 0.18s ease, visibility 0s 0.18s; pointer-events: none; }
    .scan img { display: block; width: 132px; height: 132px; }
    .get-w:hover .scan, .get-w:focus-within .scan { opacity: 1; visibility: visible; transform: none; transition-delay: 0s; }
    .scan-in { display: flex; align-items: center; gap: 14px; font-size: 14px; line-height: 1.45; color: var(--muted); text-align: left; }
    .scan-in img { display: block; flex: none; width: 84px; height: 84px; padding: 6px; background: #fff; border: 1px solid var(--hairline); border-radius: 14px; }
  }
  .menu { display: none; width: 44px; height: 44px; margin-left: 4px; padding: 0; border: 0; border-radius: 999px; background: rgba(31,45,53,0.06); color: var(--ink); cursor: pointer; align-items: center; justify-content: center; }
  .menu svg { width: 22px; height: 22px; }
  .look { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 44px; height: 44px; border-radius: 44px; color: var(--ink-soft); }
  .look svg { width: 21px; height: 21px; }
  .look:hover { color: var(--ink); background: rgba(31,45,53,0.05); }
  .over:not(.stuck) .brand, .over:not(.stuck) .brand:hover, .over:not(.stuck) .nav a, .over:not(.stuck) .look, .over:not(.stuck) .menu { color: #fff; }
  .over:not(.stuck) .look:hover { background: rgba(255,255,255,0.18); }
  .over:not(.stuck) .nav a { opacity: 0.9; }
  .over:not(.stuck) .nav a:hover, .over:not(.stuck) .nav a[aria-current] { opacity: 1; }
  .over:not(.stuck) .pill, .over:not(.stuck) .menu { background: rgba(255,255,255,0.18); -webkit-backdrop-filter: blur(12px); backdrop-filter: blur(12px); }
  .over:not(.stuck) .pill:hover { background: rgba(255,255,255,0.28); }

  .hero { position: relative; height: clamp(460px, 64vh, 640px); overflow: hidden; border-radius: 0 0 32px 32px; background: #22323A; color: #fff; }
  picture { display: contents; }
  .hero img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .hero::before, .hero::after { content: ""; position: absolute; left: 0; right: 0; z-index: 1; pointer-events: none; }
  .hero::before { top: 0; height: 180px; background: linear-gradient(rgba(18,28,34,0.5), rgba(18,28,34,0)); }
  .hero::after { bottom: 0; height: 78%; background: linear-gradient(rgba(18,28,34,0), rgba(18,28,34,0.22) 38%, rgba(18,28,34,0.74)); }
  .hero.dim::before { height: 220px; background: linear-gradient(rgba(18,28,34,0.72), rgba(18,28,34,0)); }
  .hero.dim::after { height: 100%; background: linear-gradient(rgba(18,28,34,0.12), rgba(18,28,34,0.5) 42%, rgba(18,28,34,0.86)); }
  .hero .wrap { position: relative; z-index: 2; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: flex-start; padding-bottom: 52px; }
  .pills { display: flex; flex-wrap: wrap; gap: 8px; }
  .glass { display: inline-flex; align-items: center; gap: 0; min-height: 36px; padding: 0 14px; border-radius: 999px; background: rgba(255,255,255,0.18); -webkit-backdrop-filter: blur(12px); backdrop-filter: blur(12px); color: #fff; font-size: 14px; font-weight: 600; text-decoration: none; }
  a.glass { gap: 6px; min-height: 44px; padding: 0 16px 0 10px; }
  a.glass { transition: background-color 0.25s ease, transform 0.4s cubic-bezier(0.3, 1.5, 0.5, 1); }
  a.glass:hover { color: #fff; background: rgba(255,255,255,0.28); }
  .glass svg { width: 18px; height: 18px; }
  h1 { margin: 0; font-weight: 300; letter-spacing: -0.035em; line-height: 1.04; }
  .hero h1 { margin-top: 20px; max-width: 15em; font-size: clamp(40px, 5.4vw, 68px); text-wrap: balance; }
  .hero .sub { margin: 16px 0 0; max-width: 36em; font-size: 20px; line-height: 1.45; color: rgba(255,255,255,0.94); }
  .cap { position: absolute; z-index: 2; right: var(--gut); bottom: 18px; margin: 0; font-size: 12px; color: rgba(255,255,255,0.82); text-align: right; }
  .cap.tall { display: none; }
  .head { padding-top: 36px; }
  .head .eyebrow { margin: 0; font-size: 14px; font-weight: 600; color: var(--laguna); }
  .head h1 { margin-top: 12px; font-size: clamp(40px, 5.4vw, 64px); }
  .head .sub { margin: 16px 0 0; max-width: 36em; font-size: 20px; line-height: 1.45; color: var(--ink-soft); }

  .page { padding-top: 56px; padding-bottom: 96px; display: flex; flex-direction: column; }
  .intro { order: 1; margin-bottom: 36px; }
  .intro:empty { display: none; }
  .lead { margin: 0; max-width: 42em; font-size: 19px; line-height: 1.6; color: var(--ink-soft); text-wrap: pretty; }
  .lead + .lead { margin-top: 12px; }
  .rail, .rail-in { display: contents; }
  .content { order: 9; min-width: 0; }
  .content:not(.flow) > * + * { margin-top: 56px; }
  section { scroll-margin-top: calc(92px + var(--stick, 0px)); }
  .rl { display: none; }
  .rg ul { display: flex; flex-wrap: wrap; gap: 8px; margin: 0; padding: 0; list-style: none; }
  .rg a { display: flex; align-items: center; min-height: 44px; padding: 0 18px; border: 1px solid var(--border); border-radius: 999px; font-size: 15px; font-weight: 500; color: var(--ink-soft); text-decoration: none; }
  .rg a { transition: color 0.25s ease, background-color 0.25s ease, border-color 0.25s ease, transform 0.4s cubic-bezier(0.3, 1.5, 0.5, 1); }
  .rg a:hover { border-color: var(--ink); color: var(--ink); }
  .rg.week .d, .rg.week .n { transition: color 0.25s ease; }
  .rg.kinds { order: 2; margin-bottom: 6px; }
  .rg.kinds ul { flex-wrap: nowrap; gap: 0; max-width: 460px; padding: 4px; background: var(--surface); border-radius: 999px; }
  .rg.kinds li { flex: 1 1 auto; }
  .rg.kinds a { justify-content: center; padding: 0 8px; border: 0; font-size: 14px; white-space: nowrap; }
  .rg.kinds a[aria-current] { background: var(--ink); color: #fff; font-weight: 600; }
  @media (max-width: 359px) { .rg.kinds a { padding: 0 5px; font-size: 13px; } }
  .rg.season { order: 3; margin-bottom: 6px; }
  .rg.season ul { gap: 0 20px; padding: 0 4px; }
  .rg.season a { padding: 0; border: 0; font-size: 14px; font-weight: 600; color: var(--laguna); }
  .rg .lg { display: none; }
  .rg.week { order: 4; position: sticky; top: var(--stick, 0px); z-index: 4; margin: 0 calc(-1 * var(--gut)) 24px; padding: 8px var(--gut); background: rgba(243,245,245,0.94); -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px); }
  .rg.week ul { flex-wrap: nowrap; gap: 4px; }
  .rg.week li { flex: 1 1 0; min-width: 0; }
  .rg.week a { flex-direction: column; justify-content: center; min-height: 54px; padding: 0; border: 0; border-radius: 14px; }
  .rg.week .d { font-size: 12px; line-height: 1.3; color: var(--muted); }
  .rg.week .n { font-size: 17px; line-height: 1.3; font-weight: 600; color: var(--ink); }
  .rg.week .c { display: none; }
  .rg.week a.on { background: var(--ink); }
  .rg.week a.on .d, .rg.week a.on .n { color: #fff; }
  .rg.toc { display: none; }
  .rg.facts { order: 2; margin-bottom: 36px; }
  .rg.facts dl { margin: 0; padding: 4px 20px; background: var(--surface); border-radius: 20px; }
  .rg.facts dl > div { display: grid; grid-template-columns: 96px minmax(0, 1fr); column-gap: 16px; padding: 13px 0; border-top: 1px solid var(--hairline); font-size: 15px; }
  .rg.facts dl > div:first-child { border-top: 0; }
  .rg.facts dt { color: var(--muted); }
  .rg.facts dd { margin: 0; font-weight: 600; }

  /* Pages that bring their own <main> (scripts/answer-pages.mjs): one plain column, no photo on top. */
  .flow { width: 100%; max-width: 820px; margin: 0 auto; }
  .flow > section, .flow > .app { margin-top: 56px; }
  .flow > h1 { font-size: clamp(40px, 5.4vw, 60px); }
  .flow .back { display: inline-flex; align-items: center; min-height: 44px; margin: -12px 0 6px; font-size: 14px; font-weight: 600; text-decoration: none; }
  .updated { margin: 0 0 12px; font-size: 14px; font-weight: 600; color: var(--laguna); }
  .updated span { display: inline-block; margin-right: 14px; }
  .updated a { color: inherit; text-underline-offset: 3px; }
  .range { margin: 14px 0 0; font-size: 20px; line-height: 1.45; color: var(--ink-soft); }
  .flow .lead { margin-top: 20px; font-size: 18px; }
  .flow .lead + .lead { margin-top: 10px; }
  .flow h2 + .count { margin: -8px 0 14px; white-space: normal; }
  .pl .thumb { width: 104px; height: 104px; }
  .flow .tag { display: inline-flex; padding: 3px 10px; background: var(--tint); color: var(--laguna); font-size: 13px; }
  .plain { margin: 0; padding: 4px 24px; list-style: none; background: var(--surface); border-radius: 20px; font-size: 15px; line-height: 1.6; color: var(--ink-soft); }
  .plain > li { padding: 14px 0; border-top: 1px solid var(--hairline); }
  .plain > li:first-child { border-top: 0; }
  .plain strong { font-weight: 600; color: var(--ink); }
  .flow .more { margin: 10px 0 0; }
  .sh { display: flex; align-items: baseline; justify-content: space-between; gap: 16px; margin: 0 0 16px; }
  h2 { margin: 0 0 14px; font-size: 26px; line-height: 1.2; font-weight: 500; letter-spacing: -0.02em; }
  .sh h2 { margin: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
  h2.day { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin: 0 0 16px; }
  .foot { display: flex; flex-wrap: wrap; gap: 4px 22px; margin: 16px 0 0; font-size: 14px; line-height: 1.6; color: var(--muted); }
  .foot a { color: var(--ink-soft); text-decoration: underline; text-decoration-color: var(--line); text-underline-offset: 3px; }
  .foot a:hover { color: var(--laguna); text-decoration-color: currentColor; }
  .tag { padding: 4px 11px; border-radius: 999px; background: var(--ink); color: #fff; font-size: 12px; line-height: 1.5; font-weight: 600; letter-spacing: 0; }
  .count { margin: 0; font-size: 14px; color: var(--muted); }
  .more { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; margin: -10px 0; font-size: 15px; font-weight: 600; text-decoration: none; white-space: nowrap; }
  html:not([lang^="en"]) .more { white-space: normal; }
  .more svg { width: 18px; height: 18px; transition: transform 0.35s cubic-bezier(0.2, 0.7, 0.2, 1); }
  .more:hover svg { transform: translateX(3px); }
  .text { margin: 0 0 14px; max-width: 44em; font-size: 16px; line-height: 1.65; color: var(--ink-soft); text-wrap: pretty; }
  .text:last-child { margin-bottom: 0; }
  .card + .text, .rows + .text, .facts + .text { margin-top: 14px; }

  .card, .rows, .facts { margin: 0; padding: 4px 24px; list-style: none; background: var(--surface); border-radius: 20px; }
  .ev { display: grid; grid-template-columns: 128px minmax(0, 1fr) 96px; column-gap: 20px; align-items: start; padding: 20px 0; border-top: 1px solid var(--hairline); scroll-margin-top: calc(92px + var(--stick, 0px)); }
  .ev:first-child { border-top: 0; }
  .when { margin: 2px 0 0; font-size: 15px; line-height: 1.45; font-weight: 600; font-variant-numeric: tabular-nums; }
  h3 { margin: 0; font-size: 17px; line-height: 1.35; font-weight: 600; letter-spacing: -0.01em; }
  .ev h3 a { color: inherit; text-decoration: none; }
  .ev h3 a:hover { color: var(--laguna); }
  h3 a { color: inherit; text-decoration: none; }
  h3 a:hover { color: var(--laguna); }
  .where { margin: 3px 0 0; font-size: 15px; color: var(--ink-soft); }
  .where a, .at a, .rows strong a { color: inherit; text-decoration-color: var(--line); }
  .where a:hover, .at a:hover, .rows strong a:hover { color: var(--laguna); text-decoration-color: currentColor; }
  .kind { color: var(--muted); }
  .blurb { margin: 8px 0 0; font-size: 14px; line-height: 1.55; color: var(--muted); text-wrap: pretty; }
  .tix { margin: 10px 0 0; font-size: 14px; font-weight: 600; }
  .credit { margin: 8px 0 0; font-size: 12px; color: var(--muted); }
  .thumb { display: block; width: 96px; height: 96px; border-radius: 14px; object-fit: cover; background: var(--ph); color: transparent; font-size: 0; }
  .thumb.ph { display: flex; align-items: center; justify-content: center; color: var(--knob); }
  .thumb.ph svg { width: 26px; height: 26px; }
  /* Google's name goes with its photo, whole and easy to read (js/google-photos.js). */
  .gm.gm.gm.gm { font-size: 12px; }
  .gm-n { white-space: nowrap; font-family: Roboto, Manrope, sans-serif; font-weight: 400; color: #1F1F1F; }
  .day-n { margin: 0 0 14px; }
  .none { margin: 0; padding: 20px 24px; background: var(--surface); border-radius: 20px; font-size: 15px; color: var(--muted); }
  .rows > li { padding: 16px 0; border-top: 1px solid var(--hairline); font-size: 15px; line-height: 1.6; color: var(--ink-soft); }
  .rows > li:first-child { border-top: 0; }
  .rows strong { font-weight: 600; color: var(--ink); }
  .rows .s { display: block; font-size: 14px; color: var(--muted); }
  .rows.split > li { display: grid; grid-template-columns: minmax(0, 1fr) auto; column-gap: 24px; align-items: baseline; }
  .rows .v { max-width: 22em; font-weight: 600; color: var(--ink); text-align: right; }
  .facts > div { display: grid; grid-template-columns: 168px minmax(0, 1fr); column-gap: 20px; padding: 16px 0; border-top: 1px solid var(--hairline); }
  .facts > div:first-child { border-top: 0; }
  .facts dt { font-size: 15px; font-weight: 600; }
  .facts dd { margin: 0; font-size: 15px; color: var(--ink-soft); }

  .guides { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin: 0; padding: 0; list-style: none; }
  .guides > li:nth-child(3n+1) { grid-column: 1 / -1; }
  .g { display: flex; flex-direction: column; height: 100%; overflow: hidden; background: var(--surface); border-radius: 20px; color: inherit; text-decoration: none; }
  .g { transition: transform 0.45s cubic-bezier(0.3, 1.4, 0.5, 1); }
  .g:hover { color: inherit; }
  .g-p { aspect-ratio: 1 / 1; overflow: hidden; background: var(--ph); color: var(--knob); display: flex; align-items: center; justify-content: center; }
  .guides > li:nth-child(3n+1) .g-p { aspect-ratio: 16 / 10; }
  .g-p img { display: block; width: 100%; height: 100%; object-fit: cover; transition: transform 0.6s cubic-bezier(0.2, 0.7, 0.2, 1); }
  .g-p svg { width: 28px; height: 28px; }
  .g:hover .g-p img { transform: scale(1.035); }
  .g-b { flex: 1; display: flex; flex-direction: column; gap: 4px; padding: 12px 14px 14px; }
  .g-o { font-size: 12px; font-weight: 600; color: var(--laguna); }
  .g-t { font-size: 16px; line-height: 1.3; }
  .g-s { display: none; font-size: 14.5px; line-height: 1.55; color: var(--muted); }
  .g-m { margin-top: auto; padding-top: 6px; font-size: 12px; color: var(--muted); }
  .g-c { font-size: 11px; color: var(--muted); }
  .guides > li:nth-child(3n+1) .g-b { gap: 6px; padding: 16px 18px 18px; }
  .guides > li:nth-child(3n+1) .g-o { font-size: 13px; }
  .guides > li:nth-child(3n+1) .g-t { font-size: 20px; letter-spacing: -0.015em; }
  .guides > li:nth-child(3n+1) .g-s { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; }
  .guides > li:nth-child(3n+1) .g-m { font-size: 13px; }

  .lw-card { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); margin: 0 0 20px; overflow: hidden; background: var(--surface); border-radius: 24px; color: inherit; text-decoration: none; }
  .lw-card:hover { color: inherit; }
  .lw-pic { position: relative; min-height: 280px; overflow: hidden; background: var(--ph, #E9EEF0); }
  .lw-pic img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: 50% 62%; transition: transform 0.6s cubic-bezier(0.2, 0.7, 0.2, 1); }
  .lw-card:hover .lw-pic img { transform: scale(1.03); }
  .lw-words { display: flex; flex-direction: column; justify-content: center; align-items: flex-start; gap: 10px; padding: 28px 36px; font-size: 16px; line-height: 1.55; color: var(--ink-soft); }
  .lw-words strong { font-size: 28px; font-weight: 500; line-height: 1.2; letter-spacing: -0.02em; color: var(--ink); }
  .lw-words b { margin-top: 6px; font-weight: 600; color: var(--laguna); }
  .lw-card:hover b { text-decoration: underline; text-underline-offset: 3px; }
  .lw-words small { font-size: 11px; line-height: 1.4; color: var(--muted); }
  @media (max-width: 700px) {
    .lw-card { grid-template-columns: minmax(0, 1fr); border-radius: 20px; }
    .lw-pic { min-height: 0; aspect-ratio: 16 / 10; }
    .lw-words { gap: 6px; padding: 18px 20px 20px; font-size: 15px; }
    .lw-words strong { font-size: 21px; }
  }

  .borrow { margin: 0 0 22px; }
  .stops { margin: 0; padding: 0; list-style: none; }
  .stop { display: grid; grid-template-columns: 22px minmax(0, 1fr); }
  .st-t { grid-column: 2; grid-row: 1; margin: 0 0 6px; font-size: 14px; line-height: 1.4; font-weight: 600; color: var(--laguna); }
  .st-t small { margin-left: 6px; font-size: 13px; font-weight: 500; color: var(--muted); }
  .st-l { grid-column: 1; grid-row: 1 / span 2; position: relative; }
  .st-l::before { content: ""; position: absolute; left: 4px; top: 0; bottom: 0; width: 1.5px; background: var(--line); }
  .stop:first-child .st-l::before { top: 8px; }
  .stop:last-child .st-l::before { bottom: auto; height: 8px; }
  .st-l::after { content: ""; position: absolute; left: 0; top: 5px; width: 9px; height: 9px; border-radius: 999px; background: var(--knob); outline: 4px solid var(--bg); }
  .st-c { grid-column: 2; grid-row: 2; display: grid; grid-template-columns: minmax(0, 1fr) 76px; column-gap: 14px; align-items: start; margin: 0 0 22px; padding: 16px 18px; background: var(--surface); border-radius: 18px; }
  .stop:last-child .st-c { margin-bottom: 0; }
  .st-c .thumb { width: 76px; height: 76px; border-radius: 12px; }
  .st-n { margin: 4px 0 0; font-size: 15px; line-height: 1.55; color: var(--ink-soft); }
  .st-m { margin: 8px 0 0; font-size: 13px; color: var(--muted); }
  .st-m a { font-weight: 600; text-decoration: none; }

  .app { position: relative; overflow: hidden; display: flex; flex-direction: column; padding: 28px 24px 0; background: var(--surface); border-radius: 24px; }
  .app-t { display: flex; flex-direction: column; align-items: flex-start; gap: 12px; }
  .app-i { width: 52px; height: 52px; border-radius: 13px; }
  .app h2 { margin: 4px 0 0; font-size: 26px; }
  .app p { margin: 0; max-width: 30em; font-size: 16px; color: var(--ink-soft); }
  .app .small { font-size: 13px; color: var(--muted); }
  .btn { display: inline-flex; align-items: center; min-height: 50px; margin-top: 4px; padding: 0 24px; border-radius: 999px; background: var(--ink); color: #fff; font-size: 16px; font-weight: 600; text-decoration: none; }
  .btn { transition: background-color 0.25s ease, transform 0.4s cubic-bezier(0.3, 1.5, 0.5, 1); }
  .btn:hover { background: #2B3C46; color: #fff; }
  .pill:active, .btn:active, .menu:active, a.glass:active, .rg a:active { transform: scale(0.96); transition-duration: 0.3s, 0.3s, 0.3s, 0.09s; }
  .btn:active, a.glass:active { transition-duration: 0.25s, 0.09s; }
  .rg a:active { transition-duration: 0.25s, 0.25s, 0.25s, 0.09s; }
  .g:active { transform: scale(0.985); transition-duration: 0.09s; }
  .fl a { transition: color 0.2s ease; }
  .app-s { align-self: center; width: 216px; height: 236px; margin-top: 28px; overflow: hidden; border: 6px solid var(--ink); border-bottom: 0; border-radius: 34px 34px 0 0; background: var(--bg); }
  .app-s img { display: block; width: 100%; height: auto; }

  footer.foot { display: block; margin: 16px auto 0; padding-bottom: 56px; }
  .foot-in { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 28px 24px; padding-top: 36px; border-top: 1px solid var(--border); }
  .foot-c { grid-column: 1 / -1; }
  .foot-c p { margin: 4px 0 0; max-width: 46em; font-size: 14px; line-height: 1.6; color: var(--ink-soft); }
  .foot-c .foot-h { margin: 0; font-size: 13px; font-weight: 600; color: var(--ink); }
  .foot-c a { display: inline-block; padding: 11px 0; color: var(--laguna); font-size: 14px; line-height: 22px; text-decoration: none; }
  .foot-b { grid-column: 1 / -1; }
  .foot .name { font-size: 22px; font-weight: 600; letter-spacing: -0.03em; }
  .foot-b p { margin: 8px 0 0; max-width: 34em; font-size: 13px; color: var(--muted); }
  .fl p { margin: 0 0 2px; font-size: 13px; font-weight: 600; }
  .fl a { display: block; padding: 11px 0; font-size: 14px; line-height: 22px; color: var(--ink-soft); text-decoration: none; }
  .fl a:hover { color: var(--laguna); }

  .brand, .menu { flex: none; }
  .nav a, .pill { white-space: nowrap; }
  /* Below this the menu folds behind its button, with room to spare for "Saved 12" above it. */
  @media (min-width: 1001px) and (max-width: 1120px) { .top .wrap { padding: 0 28px; } .nav { gap: 0; } .nav a { padding: 0 10px; } }
  @media (max-width: 1000px) {
    .js .menu { display: inline-flex; }
    .look { margin-left: 0; }
    .js .nav { display: none; position: absolute; right: var(--gut); top: calc(100% - 4px); z-index: 8; min-width: 232px; flex-direction: column; align-items: stretch; gap: 0; padding: 8px; background: var(--surface); border-radius: 20px; box-shadow: 0 6px 24px rgba(31,45,53,0.08); }
    .js .open .nav { display: flex; transform-origin: top right; animation: menu-in 0.24s cubic-bezier(0.2, 0.7, 0.2, 1); }
    .js .nav a, .js .over .nav a, .js .over:not(.stuck) .nav a { min-height: 48px; padding: 0 16px; border-radius: 12px; font-size: 16px; color: var(--ink); opacity: 1; }
    .js .nav a[aria-current] { background: var(--bg); }
    html:not(.js) .top .wrap { flex-wrap: wrap; padding-top: 10px; }
    html:not(.js) .nav { order: 3; flex-wrap: wrap; width: 100%; }
  }
  @media (max-width: 389px) { .top .pill { padding: 0 13px; font-size: 14px; } }
  @media (max-width: 374px) { .brand span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); } .top .pill { padding: 0 11px; font-size: 14px; } }
  html:is([lang|="th"], [lang|="hi"], [lang|="ja"], [lang|="ko"], [lang|="zh"]) body :not([translate="no"], .brand, .brand *) { letter-spacing: 0 !important; }
  html:is([lang|="th"], [lang|="hi"]) :is(h1, h2, h3) { line-height: 1.35; }
  @media (min-width: 375px) and (max-width: 430px) { html:not([lang^="en"]) .top .pill { padding: 0 13px; } }
  /* "Get the app" is longest in these, so on a phone their top bar has the mark without its name. */
  @media (max-width: 430px) { html:is([lang="nl"], [lang="fr"]) .brand span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); } }
  @media (max-width: 389px) { html:is([lang="it"], [lang="sv"]) .brand span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); } }
  @media (max-width: 340px) { html[lang="nl"] .top .pill { padding: 0 8px; } }

  @media (max-width: 800px) {
    :root { --gut: 20px; }
    .js { --stick: 64px; }
    .top .wrap { min-height: 64px; }
    .hero { height: clamp(420px, 68vh, 560px); border-radius: 0 0 28px 28px; }
    .hero .wrap { padding-bottom: 62px; }
    .hero h1, .head h1 { font-size: clamp(34px, 9.6vw, 46px); letter-spacing: -0.03em; }
    .hero .sub, .head .sub { margin-top: 12px; font-size: 17px; }
    .cap { left: var(--gut); right: var(--gut); bottom: 14px; font-size: 11px; line-height: 1.4; text-align: left; }
    .page { padding-top: 32px; padding-bottom: 72px; }
    .intro { margin-bottom: 28px; }
    .lead { font-size: 17px; }
    .content:not(.flow) > * + * { margin-top: 48px; }
    .flow > section, .flow > .app { margin-top: 48px; }
    h2 { font-size: 23px; }
    .card, .rows, .facts { padding: 2px 18px; }
    .none { padding: 18px; }
    .ev { grid-template-columns: minmax(0, 1fr) 76px; column-gap: 14px; padding: 18px 0; }
    .ev .when { grid-column: 1; grid-row: 1; margin: 0 0 4px; font-size: 14px; color: var(--laguna); }
    .ev .what { grid-column: 1; grid-row: 2; }
    .ev .ev-p, .ev > .ev-l { grid-column: 2; grid-row: 1 / span 2; }
    .ev .thumb { grid-column: 2; grid-row: 1 / span 2; width: 76px; height: 76px; border-radius: 12px; }
    .rows.split > li, .facts > div { grid-template-columns: minmax(0, 1fr); row-gap: 2px; }
    .rows .v { max-width: none; text-align: left; }
    .cap.wide { display: none; }
    .cap.tall { display: block; }
  }
  @media (min-width: 700px) {
    .rows.cols { display: grid; grid-template-columns: 1fr 1fr; column-gap: 48px; }
    .rows.cols > li:nth-child(2) { border-top: 0; }
    .guides { gap: 20px; }
    .guides > li:nth-child(3n+1) { grid-column: auto; }
    .g-p, .guides > li:nth-child(3n+1) .g-p { aspect-ratio: 5 / 4; }
    .g-b, .guides > li:nth-child(3n+1) .g-b { gap: 6px; padding: 18px 20px 20px; }
    .g-o, .guides > li:nth-child(3n+1) .g-o { font-size: 13px; }
    .g-t, .guides > li:nth-child(3n+1) .g-t { font-size: 20px; letter-spacing: -0.015em; }
    .g-s { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; }
    .g-m, .guides > li:nth-child(3n+1) .g-m { font-size: 13px; }
    .g-c { font-size: 11.5px; }
    .guides.three { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .stop { grid-template-columns: 92px 30px minmax(0, 1fr); }
    .st-t { grid-column: 1; grid-row: 1; margin: 0; padding-top: 19px; text-align: right; font-size: 15px; color: var(--ink); }
    .st-t small { display: block; margin: 2px 0 0; font-size: 12px; }
    .st-l { grid-column: 2; grid-row: 1; }
    .st-l::before { left: 50%; margin-left: -0.75px; }
    .stop:first-child .st-l::before { top: 26px; }
    .stop:last-child .st-l::before { height: 26px; }
    .st-l::after { left: 50%; top: 24px; margin-left: -4.5px; }
    .st-c { grid-column: 3; grid-row: 1; grid-template-columns: minmax(0, 1fr) 104px; column-gap: 18px; margin-bottom: 12px; padding: 18px 20px; }
    .st-c .thumb { width: 104px; height: 104px; border-radius: 14px; }
    .app { display: grid; grid-template-columns: minmax(0, 1fr) 232px; column-gap: 40px; align-items: center; padding: 44px 48px 0; }
    .app-t { padding-bottom: 44px; }
    .app h2 { font-size: 28px; }
    .app-s { align-self: end; width: 232px; height: 292px; margin-top: 0; }
    .foot-in { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 32px 24px; padding-top: 40px; }
    .fl a { padding: 6px 0; }
  }
  @media (min-width: 700px) and (max-width: 999px) {
    .guides.three { gap: 12px; }
    .guides.three .g-s { display: none; }
    .guides.three .g-b, .guides.three > li:nth-child(3n+1) .g-b { padding: 14px 16px 16px; }
    .guides.three .g-t, .guides.three > li:nth-child(3n+1) .g-t { font-size: 17px; }
  }
  @media (min-width: 1000px) {
    .foot-in { grid-template-columns: minmax(0, 1.5fr) repeat(4, minmax(0, 1fr)); gap: 32px; }
    .foot-b { grid-column: auto; }
    .guides { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .page { display: block; }
    .page.railed { display: grid; grid-template-columns: 232px minmax(0, 1fr); column-gap: 72px; align-items: start; }
    .railed > .intro { grid-column: 2; grid-row: 1; }
    .railed > .rail { display: block; grid-column: 1; grid-row: 1 / span 2; align-self: stretch; }
    .railed > .content { grid-column: 2; grid-row: 2; }
    .rail-in { display: flex; flex-direction: column; gap: 28px; position: sticky; top: calc(28px + var(--stick, 0px)); }
    section, .ev { scroll-margin-top: calc(28px + var(--stick, 0px)); }
    .rl { display: block; margin: 0 0 6px; padding: 0 12px; font-size: 13px; font-weight: 600; color: var(--muted); }
    .rg, .rg.kinds, .rg.season, .rg.week, .rg.facts { position: static; margin: 0; padding: 0; background: none; -webkit-backdrop-filter: none; backdrop-filter: none; }
    .rg.toc { display: block; }
    .rg.week { order: 3; }
    .rg.season { order: 4; }
    .rg .lg { display: inline; }
    .rg .sm { display: none; }
    .rg ul, .rg.week ul, .rg.kinds ul, .rg.season ul { flex-direction: column; flex-wrap: nowrap; gap: 2px; max-width: none; padding: 0; background: none; border-radius: 0; }
    .rg a, .rg.week a, .rg.kinds a, .rg.season a { flex-direction: row; justify-content: flex-start; gap: 6px; min-height: 40px; padding: 0 12px; border: 0; border-radius: 12px; font-size: 15px; font-weight: 500; color: var(--ink-soft); }
    .rg a:hover { background: rgba(31,45,53,0.04); }
    .rg a.on, .rg.kinds a[aria-current], .rg.week a.on { background: var(--surface); color: var(--ink); font-weight: 600; }
    .rg.week .d, .rg.week .n, .rg.week a.on .d, .rg.week a.on .n { font-size: 15px; line-height: 1.6; font-weight: inherit; color: inherit; }
    .rg.week a.today .n { display: none; }
    .rg.week .c { display: block; margin-left: auto; font-size: 13px; font-weight: 500; color: var(--muted); }
    .rg.facts dl { padding: 0 12px; background: none; }
    .rg.facts dl > div { grid-template-columns: minmax(0, 1fr); row-gap: 0; padding: 12px 0; }
    .rg.facts dt { font-size: 13px; }
  }

  /* What js/noosa.js fills in: open or shut, what's on right now, the bookmarks. */
  .now { margin: 6px 0 0; font-size: 14px; line-height: 1.45; color: var(--ink-soft); }
  .now b { font-weight: 600; color: var(--ink); }
  .now b::before { content: ""; display: inline-block; width: 8px; height: 8px; margin: 0 7px 1px 0; border-radius: 8px; background: var(--knob); }
  .now.on b { color: #3E6B47; }
  .now.on b::before { background: #5E9A6A; }
  .sv { position: relative; display: inline-flex; align-items: center; justify-content: center; gap: 8px; width: 40px; height: 40px; padding: 0; border: 0; border-radius: 40px; background: none; color: var(--knob); font: inherit; cursor: pointer; transition: color 0.2s ease, background-color 0.2s ease, transform 0.4s cubic-bezier(0.3, 1.5, 0.5, 1); }
  .sv::after { content: ""; position: absolute; inset: -2px; }
  .sv:hover { color: var(--laguna); background: rgba(63,110,130,0.08); }
  .sv:active { transform: scale(0.9); }
  .sv[aria-pressed="true"] { color: var(--laguna); }
  .sv[aria-pressed="true"] svg { fill: currentColor; }
  .sv.wide { width: auto; min-height: 50px; padding: 0 22px 0 18px; border: 1px solid var(--border); border-radius: 999px; color: var(--ink); font-size: 16px; font-weight: 600; }
  .nav-saved svg { display: none; }
  @media (min-width: 1001px) and (max-width: 1360px) {
    .nav.mine a[href="/business/"] { display: none; }
    .nav.both .nav-saved .w { display: none; }
    .nav.both .nav-saved svg { display: block; }
    .nav.both .nav-saved .n { margin-left: 4px; }
  }
  .nav-saved .n { display: inline-flex; align-items: center; justify-content: center; min-width: 20px; height: 20px; margin-left: 6px; padding: 0 6px; border-radius: 20px; background: var(--laguna); color: #fff; font-size: 12px; font-weight: 600; }
  .toast { position: fixed; left: 50%; bottom: max(24px, env(safe-area-inset-bottom)); z-index: 60; margin: 0; padding: 12px 22px; border-radius: 99px; background: var(--ink); color: #fff; font-size: 15px; font-weight: 500; white-space: nowrap; opacity: 0; visibility: hidden; transform: translate(-50%, 10px); transition: opacity 0.25s ease, transform 0.3s ease, visibility 0s 0.3s; }
  .toast.up { opacity: 1; visibility: visible; transform: translate(-50%, 0); transition-delay: 0s; }
  .ev-p { position: relative; display: block; }
  .ev-l { display: block; }
  .plus { position: absolute; right: -6px; bottom: -6px; display: flex; align-items: center; justify-content: center; width: 36px; height: 36px; padding: 0; border: 0; border-radius: 36px; background: var(--surface); color: var(--ink); cursor: pointer; transition: background-color 0.2s ease, color 0.2s ease, transform 0.4s cubic-bezier(0.3, 1.5, 0.5, 1); }
  .plus::after { content: ""; position: absolute; inset: -5px; }
  .plus:hover { background: var(--tint); }
  .plus:active { transform: scale(0.9); }
  .plus .tick, .plus.in .add { display: none; }
  .plus.in .tick { display: inline; }
  .plus.in { background: var(--ink); color: #fff; }
  .live { display: table; margin-top: 6px; padding: 2px 10px; border-radius: 99px; background: #E3EFE5; color: #35603E; font-size: 12px; font-weight: 600; }
  .ev.over { opacity: 0.55; }
  .ev.over .plus { display: none; }
  .ev.over .live { background: var(--ph); color: var(--muted); }

  /* Small motion: a little everywhere, never a lot anywhere. All of it waits on scripts being on
     (a page with none is whole and still), and none of it runs with Reduce Motion. */
  @keyframes menu-in { from { opacity: 0; transform: translateY(-6px) scale(0.97); } }
  @keyframes rise { from { opacity: 0; transform: translateY(14px); } }
  @keyframes settle { from { transform: scale(1.05); } }
  @keyframes fade { from { opacity: 0; } }
  @keyframes breathe { 50% { background-color: #F1F4F5; } }
  @keyframes arrive { from { opacity: 0.3; } }
  @media screen and (prefers-reduced-motion: no-preference) {
    /* One page to the next: the menu holds still, the page changes softly underneath. */
    @view-transition { navigation: auto; }
    .top { view-transition-name: site-top; }
    .rg.kinds a[aria-current] { view-transition-name: kinds-on; }
    ::view-transition-old(root), ::view-transition-new(root) { animation-duration: 0.32s; animation-timing-function: ease; }
    ::view-transition-group(kinds-on) { animation-duration: 0.36s; animation-timing-function: cubic-bezier(0.3, 1.2, 0.5, 1); }
    /* The top of a page settles in: the photo eases back a touch, the words rise one after another. */
    .js .hero > img, .js .hero > picture img { animation: settle 1.6s cubic-bezier(0.2, 0.7, 0.2, 1) both; }
    .js .hero .wrap > *, .js .head > *, .js .flow > .back, .js .flow > .updated, .js .flow > h1, .js .flow > .range, .js .flow > .lead { animation: rise 0.7s cubic-bezier(0.2, 0.7, 0.2, 1) both; }
    .js .hero .wrap > :nth-child(1), .js .head > :nth-child(1) { animation-delay: 0.08s; }
    .js .hero .wrap > :nth-child(2), .js .head > :nth-child(2), .js .flow > h1 { animation-delay: 0.16s; }
    .js .hero .wrap > :nth-child(3), .js .head > :nth-child(3), .js .flow > .range, .js .flow > .lead { animation-delay: 0.24s; }
    .js .hero .wrap > :nth-child(n+4), .js .head > :nth-child(n+4) { animation-delay: 0.32s; }
    .js .hero .cap { animation: fade 0.9s ease 0.5s both; }
    /* Further down, each part comes up as it's scrolled to (scripts add .rv to what starts out of view). */
    .rv { opacity: 0; transform: translateY(18px); }
    .rv.in { opacity: 1; transform: none; transition: opacity 0.6s ease var(--d, 0s), transform 0.75s cubic-bezier(0.2, 0.7, 0.2, 1) var(--d, 0s); }
    .stop.rv .st-l::after { transform: scale(0); }
    .stop.rv.in .st-l::after { transform: none; transition: transform 0.5s cubic-bezier(0.3, 1.6, 0.5, 1) calc(var(--d, 0s) + 0.18s); }
    .app.rv .app-s { transform: translateY(28px); }
    .app.rv.in .app-s { transform: none; transition: transform 0.9s cubic-bezier(0.2, 0.7, 0.2, 1) calc(var(--d, 0s) + 0.12s); }
    /* A photo still on its way breathes softly, then comes in over it. */
    img.wait { animation: breathe 1.8s ease-in-out infinite; }
    img.came { animation: arrive 0.5s ease both; }
    .g-p img.wait { animation: none; opacity: 0; }
    .g-p img.came { animation: fade 0.6s ease both; }
    .g-p:has(img.wait) { animation: breathe 1.8s ease-in-out infinite; }
    @keyframes pop { 40% { transform: scale(1.28); } }
    .sv.pop svg { animation: pop 0.42s cubic-bezier(0.3, 1.5, 0.5, 1); }
    @keyframes live { 0% { box-shadow: 0 0 0 0 rgba(94,154,106,0.4); } 70%, 100% { box-shadow: 0 0 0 7px rgba(94,154,106,0); } }
    .now.on b::before { animation: live 2.6s ease-out infinite; }
  }
`;

// The menu on a phone, the menu's bar, "you are here" in the list down the side, and the small
// motion: parts that come up as they're scrolled to, photos that come in once they've loaded.
// None of the motion runs with Reduce Motion, and nothing in view when the page opens is ever hidden.
const SITE_SCRIPT = `<script>
(function () {
  var d = document, w = window, top = d.querySelector('.top'), b = d.querySelector('.menu');
  var still = !!(w.matchMedia && w.matchMedia('(prefers-reduced-motion: reduce)').matches);
  function shut() { top.classList.remove('open'); b.setAttribute('aria-expanded', 'false'); }
  if (top && b) {
    b.addEventListener('click', function () { var o = top.classList.toggle('open'); b.setAttribute('aria-expanded', o ? 'true' : 'false'); });
    d.addEventListener('click', function (e) { if (top.classList.contains('open') && !top.contains(e.target)) shut(); });
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape' && top.classList.contains('open')) { shut(); b.focus(); } });
  }
  // The menu stays put. Over a photo it takes its bar as the page's words reach it, elsewhere as soon as the page moves.
  var words = d.querySelector('.hero .wrap > :first-child');
  var links = [].slice.call(d.querySelectorAll('.rg a[href^="#"]'));
  var secs = links.map(function (a) { return d.getElementById(a.getAttribute('href').slice(1)); });
  var busy = false;
  function mark() {
    busy = false;
    var bar = top ? top.offsetHeight : 0;
    if (top) top.classList.toggle('stuck', words ? words.getBoundingClientRect().top < bar + 8 : w.scrollY > 4);
    if (!links.length) return;
    var at = -1, first = -1;
    for (var i = 0; i < links.length; i++) {
      if (!secs[i] || secs[i].hidden) continue;
      if (first < 0) first = i;
      if (secs[i].getBoundingClientRect().top <= 160 + bar) at = i;
    }
    if (at < 0) at = first;
    links.forEach(function (a, i) { a.classList.toggle('on', i === at); });
  }
  w.addEventListener('scroll', function () { if (!busy) { busy = true; requestAnimationFrame(mark); } }, { passive: true });
  w.addEventListener('resize', mark);
  mark();
  if (still) return;
  // Parts further down come up as they're scrolled to.
  if ('IntersectionObserver' in w) {
    var fold = w.innerHeight * 0.92;
    var parts = [].filter.call(d.querySelectorAll('.guides > li, .stop, .steps > li, .content > section, .content > .app, .flow > section, .flow > .app, .foot-in'), function (el) {
      if (el.tagName === 'SECTION' && el.querySelector('.guides, .stops, .steps')) return false;
      return el.getBoundingClientRect().top > fold;
    });
    var io = new IntersectionObserver(function (entries) {
      var n = 0;
      entries.forEach(function (e) {
        var past = e.boundingClientRect.bottom < 0;
        if (!e.isIntersecting && !past) return;
        if (!past) e.target.style.setProperty('--d', Math.min(n++, 5) * 0.07 + 's');
        e.target.classList.add('in');
        io.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px -6% 0px' });
    parts.forEach(function (el) { el.classList.add('rv'); io.observe(el); });
  }
  // A photo still on its way breathes softly, then comes in.
  [].forEach.call(d.querySelectorAll('img[loading="lazy"]'), function (img) {
    if (img.complete) return;
    img.classList.add('wait');
    function end(ok) { img.classList.remove('wait'); if (ok) img.classList.add('came'); }
    img.addEventListener('load', function () { end(true); }, { once: true });
    img.addEventListener('error', function () { end(false); }, { once: true });
  });
})();
</script>
`;

// It only marks today (Noosa time) for someone reading the page, and tucks away days that
// have gone if the page is read before the next morning's build.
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
  document.querySelectorAll('.week a[data-day]').forEach(function (a) {
    var day = a.getAttribute('data-day');
    if (day < now) { a.parentNode.hidden = true; return; }
    if (day === now) { a.querySelector('.d').textContent = 'Today'; a.classList.add('today'); }
  });
  window.dispatchEvent(new Event('resize'));
})();
</script>
`;

// A guide's sunrise and sunset stops move with the season, as they do in the app. The page
// carries a usual time; this sets today's from the sun's position (NOAA's formula, Noosa Heads).
const SUN_SCRIPT = `<script>
(function () {
  var els = document.querySelectorAll('[data-sun]');
  if (!els.length) return;
  var rad = Math.PI / 180, lat = -26.39, lng = 153.09, tz = 10;
  var local = new Date(Date.now() + tz * 3600 * 1000);
  var n = Math.floor((Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - Date.UTC(local.getUTCFullYear(), 0, 0)) / 864e5);
  var g = 2 * Math.PI / 365 * (n - 0.5);
  var eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  var dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  var ha = Math.acos(Math.cos(90.833 * rad) / (Math.cos(lat * rad) * Math.cos(dec)) - Math.tan(lat * rad) * Math.tan(dec)) / rad;
  var noon = 720 - 4 * lng - eq + tz * 60;
  var sun = { sunrise: noon - 4 * ha, sunset: noon + 4 * ha };
  if (!isFinite(sun.sunrise) || !isFinite(sun.sunset)) return;
  function words(m) {
    m = Math.round(m / 5) * 5;
    var h = Math.floor(m / 60) % 24, min = m % 60;
    return (h % 12 === 0 ? 12 : h % 12) + (min ? ':' + (min < 10 ? '0' : '') + min : '') + (h < 12 ? 'am' : 'pm');
  }
  els.forEach(function (e) { e.textContent = words(sun[e.getAttribute('data-sun')] + Number(e.getAttribute('data-offset') || 0)); });
})();
</script>
`;

/** The photo across the top, with the page's name on it. `wide` is for a `photo` that is tall. */
function heroBlock({ photo, wide, pills = [], h1, sub, dim }) {
  const pillRow = pills.length ? `    <div class="pills">${pills.join('')}</div>\n` : '';
  const words = `${pillRow}    <h1>${h1}</h1>${sub ? `\n    <p class="sub">${sub}</p>` : ''}`;
  if (!photo) {
    return `<div class="head wrap">
${pills.length ? `    <p class="eyebrow">${pills.join(' ')}</p>\n` : ''}    <h1>${h1}</h1>${sub ? `\n    <p class="sub">${sub}</p>` : ''}
</div>`;
  }
  const two = wide && keyOf(wide) !== keyOf(photo);
  const style = (p) => (focusOf(p) ? ` style="object-position: ${focusOf(p)}"` : '');
  const alt = (p) => esc(String(p.caption ?? '').trim() || p.owner || 'Noosa');
  const capWords = (p) => [String(p.caption ?? '').trim(), creditWords(p.credit)].filter(Boolean).map(esc).join(' · ');
  let picture;
  let caps;
  const attrs = `alt="${alt(photo)}" fetchpriority="high" decoding="async"${style(photo)}`;
  const sizes = two || !isWide(photo) ? '100vw' : HERO_SIZES;
  if (two) {
    // Everything wider than a phone gets the wide photo.
    const big = shot(wide, heroWidths(wide), '100vw');
    const light = widthsFor(wide, heroWidths(wide)).map((w) => [made.get(`${keyOf(wide)} ${w} avif`), w]);
    const first =
      (big.local && light.every(([f]) => f) ? `<source type="image/avif" media="(min-width: 701px)" srcset="${light.map(([f, w]) => `${f} ${w}w`).join(', ')}" sizes="100vw">` : '') +
      `<source media="(min-width: 701px)" ${big.local ? `srcset="${big.set}" sizes="100vw"` : `srcset="${esc(big.src)}"`}>`;
    picture = `  ${pictureOf(photo, heroWidths(photo), sizes, attrs, { first })}`;
    caps = `${capWords(wide) ? `\n  <p class="cap wide">${capWords(wide)}</p>` : ''}${capWords(photo) ? `\n  <p class="cap tall">${capWords(photo)}</p>` : ''}`;
  } else {
    picture = `  ${pictureOf(photo, heroWidths(photo), sizes, attrs, { phone: isWide(photo) })}`;
    caps = capWords(photo) ? `\n  <p class="cap">${capWords(photo)}</p>` : '';
  }
  return `<div class="hero${dim ? ' dim' : ''}" id="top-photo">
${picture}
  <div class="wrap">
${words}
  </div>${caps}
</div>`;
}

const glassPill = (html) => `<span class="glass"><span>${html}</span></span>`;
const backPill = (label, href) => `<a class="glass" href="${href}">${icon('back')}${label}</a>`;
const updatedPill = (date, word = 'Updated') => `${word} <time datetime="${date}">${fullDate(date)}</time>`;

/** The "On this page" list for a page of words, from its section headings. */
function tocOf(content) {
  // A section's heading is its line in the list, or the shorter `data-toc` where it gives one.
  const items = [...content.matchAll(/<section id="([^"]+)"(?: data-toc="([^"]*)")?[^>]*>\s*(?:<div class="sh">\s*)?<h2[^>]*>([\s\S]*?)<\/h2>/g)].map(([, id, short, label]) => [id, short || label.replace(/<[^>]+>/g, '').trim()]);
  if (items.length < 3) return '';
  return `<nav class="rg toc" aria-label="On this page">
        <p class="rl">On this page</p>
        <ul>
${items.map(([id, label]) => `          <li><a href="#${id}">${label}</a></li>`).join('\n')}
        </ul>
      </nav>`;
}

// The menu, the same on every page. The home page is written by hand, but its menu and the lists
// in its footer are filled in from here too (between its `menu` and `foot` markers).
const MENU = [
  ["What's on", '/whats-on/'],
  ['Where to eat', '/where-to-eat/'],
  ['Things to do', '/things-to-do/'],
  ['Ideas for a day', '/ideas/'],
  ['Map', '/map/'],
  ['For businesses', '/business/'],
];
function menuHtml(path) {
  return `<nav class="nav" id="nav" aria-label="Main">
${MENU.map(([name, to]) => `      <a href="${to}"${path.startsWith(to) ? ' aria-current="page"' : ''}>${name}</a>`).join('\n')}
    </nav>
    <a class="look" href="/places/" data-look="/js/search.js?v=${version('js/search.js')}" aria-label="Search">${icon('search')}</a>
    <span class="get-w"><a class="pill" href="${APP_STORE}">Get the app</a><span class="scan" aria-hidden="true"><img src="/img/qr-app.svg" alt="" width="132" height="132" loading="lazy" decoding="async"><span>Point your phone’s camera here</span></span></span>
    <button class="menu" type="button" aria-label="Menu" aria-expanded="false" aria-controls="nav">${icon('menu')}</button>`;
}
/**
 * The Acknowledgement of Country, at the top of every page's footer (Sam, 2 Jan 2027). The name and
 * "land, waterways and seas" are as Noosa Council's own acknowledgement and the Kabi Kabi Peoples
 * Aboriginal Corporation's site have them. An acknowledgement, never a welcome: only Traditional
 * Owners give those. The app has the same words (src/components/Acknowledgement.tsx): change both.
 */
const COUNTRY = `<section class="foot-c" aria-label="Acknowledgement of Country">
      <p class="foot-h">Acknowledgement of Country</p>
      <p>The Noosa App acknowledges the Kabi Kabi people as the Traditional Custodians of the land, waterways and seas of the Noosa region, and pays respect to their Elders past and present. We extend that respect to all Aboriginal and Torres Strait Islander peoples.</p>
      <a href="https://www.kkpac.org.au/kabi-kabi-country">About Kabi Kabi Country</a>
    </section>`;
const footLists = () => `<nav class="fl" aria-label="What's on">
      <p>What's on</p>
      <a href="/whats-on/">This week</a>
      <a href="/whats-on/live-music/">Live music</a>
      <a href="/whats-on/markets/">Markets</a>
      <a href="/whats-on/trivia/">Trivia</a>
      <a href="/festivals/">Festivals</a>
      <a href="/public-holidays/">Public holidays</a>
      <a href="/school-holidays/">School holidays</a>
      <a href="/free-holiday-bus/">Free holiday bus</a>
      <a href="/ferry-times/">Ferry times</a>
      <a href="/bus-times/">Bus times</a>
      <a href="/parking/">Parking</a>
      <a href="/weather/">Weather</a>
    </nav>
    <nav class="fl" aria-label="Find a place">
      <p>Find a place</p>
      <a href="/where-to-eat/">Where to eat</a>
      <a href="/things-to-do/">Things to do</a>
      <a href="/beaches/">Beaches</a>
      <a href="/walks/">Walks and views</a>
      <a href="/surf/">Surf guide</a>
      <a href="/around/">Around Noosa</a>
      <a href="/map/">Map of Noosa</a>
    </nav>
    <nav class="fl" aria-label="Plan a day">
      <p>Plan a day</p>
      <a href="/months/">When to come</a>
      <a href="/day-trip/">A day trip</a>
      <a href="/long-weekend/">A long weekend</a>
      <a href="/plan/">Make a day of it</a>
      <a href="/ideas/">Ideas for a day</a>
      <a href="/with-kids/">With the kids</a>
      <a href="/rainy-day/">When it rains</a>
      <a href="/sunset/">Sunset spots</a>
      <a href="/dog-friendly/">With the dog</a>
    </nav>
    <nav class="fl" aria-label="The app">
      <p>The app</p>
      <a href="${APP_STORE}">Get the app</a>
      <a href="/business/">For businesses</a>
      <a href="/how-we-check/">How we check</a>
      <a href="/privacy/">Privacy policy</a>
      <a href="/terms/">Terms of use</a>
      <a href="mailto:noosaapp@gmail.com">noosaapp@gmail.com</a>
    </nav>`;

/** Who makes the site, for search engines. The home page says the same, with the app beside it: change both together. */
const ORG = {
  '@type': 'Organization',
  '@id': `${SITE}/#org`,
  name: 'Noosa App',
  url: `${SITE}/`,
  description: 'The Noosa App is a free local guide to Noosa, Queensland, for iPhone.',
  logo: `${SITE}/img/icon.png`,
  email: 'noosaapp@gmail.com',
  sameAs: [APP_STORE, 'https://www.instagram.com/noosaapp/'],
};

/**
 * A whole page. `path` is its address ("/whats-on/"), `crumbs` the pages above it as [name, path],
 * `modified` the date its facts were last checked or changed. `hero` is what `heroBlock` takes;
 * `intro` sits under it, `content` is the page's sections, and `rail` is the list down the left
 * on a wide screen ('toc' builds it from the section headings). A page may instead bring one plain
 * column (`main`) or everything between the menu and the footer (`body`).
 */
function frame({ path, title, description, ogTitle, ogDescription, type = 'WebPage', name, crumbs = [], modified, hero, intro = '', rail = '', content, main, wide = false, body: whole, script = '', css = '', foot = '', built, graph = [] }) {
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
      ORG,
      {
        '@type': 'BreadcrumbList',
        itemListElement: trail.map(([crumb, to], i) => ({ '@type': 'ListItem', position: i + 1, name: crumb, item: `${SITE}${to}` })),
      },
      ...graph,
    ],
  };
  const railHtml = rail === 'toc' ? tocOf(content ?? '') : rail;
  // A page that brings its own <main> whole (scripts/answer-pages.mjs) gets a plain column;
  // the pages in this file give a hero, an intro, a rail and their sections.
  const body = whole
    ? whole
    : main !== undefined
      ? `<main class="wrap page">
  <div class="content flow${wide ? ' wide' : ''}">
${main}
  </div>
</main>`
      : `${heroBlock(hero)}

<main class="wrap page${railHtml ? ' railed' : ''}">
  <div class="intro">${intro ? `\n${intro}\n  ` : ''}</div>${
    railHtml
      ? `
  <aside class="rail">
    <div class="rail-in">
      ${railHtml}
    </div>
  </aside>`
      : ''
  }
  <div class="content">
${content}
  </div>
</main>`;
  // The picture a shared link shows: the page's own photo when we hold a copy of it.
  const card = hero?.photo ? shot(hero.wide ?? hero.photo, [1400], '') : undefined;
  const ogImage = card?.local ? `${SITE}${card.src}` : `${SITE}/img/main-beach.jpg`;
  const ogAlt = card?.local ? String((hero.wide ?? hero.photo).caption ?? '').trim() || name : 'Main Beach, Noosa Heads';
  return `<!doctype html>
<html lang="en-AU">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · Noosa App</title>
<meta name="description" content="${esc(description)}"${fulls.has(description) ? ` data-full="${esc(fulls.get(description))}"` : ''}>
<link rel="canonical" href="${url}">
<meta name="apple-itunes-app" content="app-id=${APP_ID}, app-argument=${url}">${
    // A plan, a weekend or a day trip someone sent keeps its days when Safari's banner opens it in the app.
    ['/plan/', '/long-weekend/', '/day-trip/'].includes(path) ? `\n<script>if (location.search) document.querySelector('meta[name="apple-itunes-app"]').content = 'app-id=${APP_ID}, app-argument=' + location.href</script>` : ''
  }
<meta property="og:type" content="website">
<meta property="og:site_name" content="Noosa App">
<meta property="og:locale" content="en_AU">
<meta property="og:title" content="${esc(ogTitle ?? name)}">
<meta property="og:description" content="${esc(ogDescription ?? description)}">
<meta property="og:image" content="${ogImage}">
<meta property="og:image:alt" content="${esc(ogAlt)}">
<meta property="og:url" content="${url}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#F3F5F5">
<link rel="icon" href="/favicon.png" type="image/png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preload" href="/fonts/manrope-latin.woff2" as="font" type="font/woff2" crossorigin>
<script>document.documentElement.className = 'js';</script>
${growHead(body.includes('id="top-photo"'))}
${wordsHead()}
<script type="application/ld+json">
${JSON.stringify(ld, null, 2).replace(/</g, '\\u003c')}
</script>
<style>${CSS}${GROW_CSS}${css}</style>
</head>
<body>
<!-- Built by scripts/build-pages.mjs from the Noosa App's own listings. Don't edit by hand: the next build replaces it. -->
<!-- built ${built} -->
<header class="top${hero?.photo ? ' over' : ''}">
  <div class="wrap">
    <a class="brand" href="/" aria-label="the Noosa App, home">
      <img src="/img/icon.png" alt="" width="36" height="36">
      <span>noosa</span>
    </a>
    ${menuHtml(path)}
  </div>
</header>
${body}

<footer class="wrap foot">
  <div class="foot-in">
    ${COUNTRY}
    <div class="foot-b">
      <span class="name">noosa</span>
      <p>The Noosa App is a free local guide to Noosa, made by two people who live here.</p>
      <p>Noosa App is a business name of J Haidenthaler &amp; S.J Wilson-Smith. ABN 42 957 931 637.</p>${foot ? `\n      <p>${esc(foot)}</p>` : ''}
    </div>
    ${footLists()}
  </div>
</footer>
${SITE_SCRIPT}${jsTag('js/noosa.js', ` data-trip="js/trip.js?v=${version('js/trip.js')}" data-touch="js/touch.js?v=${version('js/touch.js')}" data-google="js/google-photos.js?v=${version('js/google-photos.js')}"`)}${script}${langTag()}</body>
</html>
`;
}

/** A description cut to fit a search result, and the whole of it, for the pages in other languages to
 * translate and cut for themselves (scripts/lang/pages.mjs, which takes it out of the English page). */
const fulls = new Map();
function cutTo(short, full) {
  if (short !== full) fulls.set(short, full);
  return short;
}

/** The first letters of a file's fingerprint, so a browser asks for it again only when it has changed. */
const versions = new Map();
function version(path) {
  if (!versions.has(path)) versions.set(path, createHash('sha256').update(readFileSync(new URL(path, ROOT))).digest('hex').slice(0, 8));
  return versions.get(path);
}
/** One of the site's own script files (js/), run once the page has been read. */
const jsTag = (path, more = '') => `<script src="/${path}?v=${version(path)}" defer data-root="/"${more}></script>\n`;

/**
 * For someone whose browser isn't in English: asks for their language's words as the page starts to
 * arrive, ahead of its photos, so js/lang.js has them sooner. Only where it's plain which language
 * that is (js/lang.js works out the rest), and nothing at all happens in English.
 */
const wordsHead = () =>
  `<script>(function(l,n,c){try{n=localStorage.getItem('noosa-lang')}catch(e){}n=n||navigator.language||'en';c=l.indexOf(n)<0?n.split('-')[0]:n;if(l.indexOf(c)<0)return;function f(p){p=fetch('/lang/'+p+c+'.json',{priority:'high'});p.catch(function(){});return p}window.noosaWords={lang:c,app:f(''),site:f('site/')}})(${JSON.stringify(LANGS.split(' '))})</script>`;

/** The site in other languages (js/lang.js): last, so the other scripts have put their words in first. */
const LANGS = langCodes(fileURLToPath(ROOT)).join(' ');
const langTag = () => jsTag('js/lang.js', ` data-core="${version('js/lang-core.js')}" data-langs="${LANGS}"`);

/** Who the page is from, in plain words near its top: people land here from a search without ever having heard of the app. */
const FROM_APP = `From the <a href="/">Noosa App</a>, a free local guide to Noosa`;
const fromLine = `    <p class="updated">${FROM_APP}</p>\n`;
/** The "Updated Monday 21 December 2026" line at the top of a page, and who it's from. */
const updatedLine = (date, word = 'Updated') => `  <p class="updated"><span>${word} <time datetime="${date}">${fullDate(date)}</time></span> <span>${FROM_APP}</span></p>`;

const SCREENS = { today: 'screen-today.jpg', events: 'screen-events.jpg', guide: 'screen-guide.jpg', plan: 'screen-plan.jpg', explore: 'screen-explore.jpg' };
/** The card at the foot of a page, with the app's own screen peeking up beside it. */
const appCard = (heading, words, small, screen = 'today') => `    <div class="app">
      <div class="app-t">
        <img class="app-i" src="/img/icon.png" alt="" width="52" height="52">
        <h2>${heading}</h2>
        <p>${words}</p>
        <a class="btn" href="${APP_STORE}">Get the Noosa App</a>
        <p class="small">${small}</p>
        <div class="scan-in"><img src="/img/qr-app.svg" alt="A code to scan for the Noosa App on the App Store" width="84" height="84" loading="lazy" decoding="async"><span>On a computer?<br>Point your phone’s camera at this.</span></div>
      </div>
      <div class="app-s" aria-hidden="true"><img src="/img/${SCREENS[screen]}" srcset="/img/${SCREENS[screen].replace('.jpg', '-440.jpg')} 440w, /img/${SCREENS[screen]} 782w" sizes="232px" alt="" width="782" height="1700" loading="lazy" decoding="async"></div>
    </div>`;

/** A listing's small photo, or a quiet tile with a line icon where we have none of our own. */
function thumbOf(photo, iconName, size = 96) {
  return photo
    ? `<img class="thumb" src="${esc(photo.small)}" srcset="${esc(photo.small)} 1x, ${esc(photo.sharp)} 2x" alt="${esc(photo.alt)}" width="${size}" height="${size}" loading="lazy" decoding="async"${photo.position ? ` style="object-position: ${esc(photo.position)}"` : ''}>`
    : `<span class="thumb ph" aria-hidden="true">${icon(iconName)}</span>`;
}

/** One listing. `source` adds a link to the page the facts came from. */
function eventRow({ event, place, date, ranges, where }, { source = false, campaign } = {}) {
  const tickets = safeUrl(event.tickets_url);
  const from = source ? safeUrl(event.source_url) : undefined;
  const links = [
    tickets ? `<a href="${esc(tickets)}" rel="noopener">${esc(ticketWords(tickets, place.noVenue))}</a>` : '',
    from ? `<a href="${esc(from)}" rel="noopener">Source: the ${place.noVenue ? 'organiser' : 'venue'}'s own page</a>` : '',
  ].filter(Boolean);
  const photo = photoFor(place, event);
  const iconName = KIND_ICON[event.kind] ?? 'calendar';
  const thumb = !photo && googleOf(place) ? googleTile(place, 'thumb', iconName) : thumbOf(photo, iconName);
  // `data-spot`: nowhere to put in a day on /plan/ yet, so js/noosa.js gives it no +.
  // The name, the title and the photo all open the venue's page here, as a tap on a gig does in the app.
  const page = placeHref(place);
  // Said once: a market that is its own venue is just its name, and a town already in the venue's name isn't repeated.
  const same = event.title.trim().toLowerCase() === place.name.trim().toLowerCase();
  const town = where && !place.name.toLowerCase().includes(where.toLowerCase()) ? esc(where) : '';
  const whereLine = same ? town : `${placeName(place, campaign)}${town ? ` <span class="kind" aria-hidden="true">·</span> ${town}` : ''}`;
  return `        <li class="ev" id="${esc(`${date}-${place.id}-${ranges[0][0]}`)}" data-day="${date}" data-r="${ranges.map((r) => r.join('-')).join()}"${event.ends_estimated ? ' data-g="1"' : ''}${place.noVenue ? ' data-spot' : ''}>
          <p class="when"><time datetime="${stamp(date, ranges[0][0])}">${esc(upFirst(timesWords(event, ranges)))}</time></p>
          <div class="what">
            <h3>${same ? placeName(place, campaign) : page ? `<a href="${page}">${esc(event.title)}</a>` : esc(event.title)}</h3>${whereLine ? `\n            <p class="where">${whereLine}</p>` : ''}${event.blurb ? `\n            <p class="blurb">${esc(event.blurb)}</p>` : ''}${links.length ? `\n            <p class="tix">${links.join(' <span class="kind" aria-hidden="true">·</span> ')}</p>` : ''}${photo?.credit ? `\n            <p class="credit">${esc(photo.credit)}</p>` : ''}
          </div>
          ${page ? `<a class="ev-l" href="${page}" tabindex="-1" aria-hidden="true">${thumb}</a>` : thumb}
        </li>`;
}

const eventCard = (rows, options) => `      <ul class="card">\n${rows.map((r) => eventRow(r, options)).join('\n')}\n      </ul>`;
/** A white card of plain rows. `kind` is 'split' (name left, hours right) or 'cols' (two columns). */
const rowsCard = (lines, kind = '') => `      <ul class="rows${kind ? ` ${kind}` : ''}">\n${lines.join('\n')}\n      </ul>`;
/** A section with its heading, a line or two of words, then its body. */
const block = (id, heading, intro, body) => `    <section id="${id}" aria-labelledby="h-${id}">
      <h2 id="h-${id}">${heading}</h2>${intro ? `\n      <p class="text">${intro}</p>` : ''}
${body}
    </section>`;

// ---------------------------------------------------------------- ideas for a day (the app's guides)

const NUMBER_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
const numberWord = (n) => NUMBER_WORDS[n] ?? String(n);
const CATEGORY_WORD = { cafes: 'Cafe', restaurants: 'Restaurant', bars: 'Bar', beaches: 'Beach', walks: 'Walk', 'things-to-do': 'Thing to do', stays: 'Stay', 'whats-on': "What's on" };
/** 80 -> "1 hr 20 min" */
const spanWords = (mins) => [mins >= 60 ? `${Math.floor(mins / 60)} hr` : '', mins % 60 ? `${mins % 60} min` : ''].filter(Boolean).join(' ');
const hostOf = (url) => new URL(url).hostname.replace(/^www\./, '');

/**
 * The app's published guides, each with its stops' places and its photos:
 * `photo` is the cover (the app's own choice: `cover_photo`, else the first photo of
 * `cover_place`, else a stop's photo no other guide leads with), and `wide` a landscape one
 * for the top of its page on a wide screen when the cover is tall. Only ever our own photos.
 */
function guidesOf(rows, data, index) {
  const guides = rows
    .filter((g) => g.published !== false && Array.isArray(g.stops))
    .sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))
    .map((g) => ({ ...g, stops: g.stops.map((s) => ({ ...s, place: data.places.get(s.placeId) })).filter((s) => s.place) }))
    .filter((g) => g.stops.length >= 2);
  const photosOf = (g) => g.stops.flatMap((s) => (s.place.owned_photos ?? []).filter(usable).map((p) => index.get(p.url) ?? p));
  const firstOf = (placeId) => (data.places.get(placeId)?.owned_photos ?? []).filter(usable).map((p) => index.get(p.url) ?? p)[0];
  const taken = new Set();
  for (const g of guides) {
    g.photo = (GUIDE_COVER[g.id] && index.get(PHOTOS + GUIDE_COVER[g.id])) || (g.cover_photo && index.get(g.cover_photo)) || (g.cover_place && firstOf(g.cover_place)) || undefined;
    if (g.photo) taken.add(g.photo.url);
  }
  for (const g of guides) {
    if (g.photo) continue;
    const free = photosOf(g).filter((p) => !taken.has(p.url));
    g.photo = free.find(isWide) ?? free[0];
    if (g.photo) taken.add(g.photo.url);
  }
  for (const g of guides) {
    g.wide = g.photo;
    if (!g.photo || isWide(g.photo)) continue;
    const free = photosOf(g).filter((p) => isWide(p) && !taken.has(p.url));
    const pick = GUIDE_WIDE[g.id];
    const cut = pick?.cut && index.get(PHOTOS + pick.cut);
    g.wide = (cut && cutOf(cut, pick.y)) || (typeof pick === 'string' && index.get(PHOTOS + pick)) || free.find((p) => p.owner === g.photo.owner) || free[0] || g.photo;
    taken.add(g.wide.url);
  }
  return guides;
}

function guideCard(g, data, brief = false) {
  const p = g.photo;
  const meta = [`${g.stops.length} stops`, g.time_span, data.areas.get(g.area)?.name].filter(Boolean).join(' · ');
  const credit = p && creditWords(p.credit);
  const pos = p && focusOf(p);
  return `        <li><a class="g" href="/ideas/${esc(g.id)}/">
          <div class="g-p">${p ? pictureOf(p, CARD_WIDTHS, CARD_SIZES, `alt="${esc(String(p.caption ?? '').trim() || g.title)}" loading="lazy" decoding="async"${pos ? ` style="object-position: ${pos}"` : ''}`) : icon('pin')}</div>
          <div class="g-b">${g.good_when ? `\n            <div class="g-o">${esc(g.good_when)}</div>` : ''}
            <h3 class="g-t">${esc(g.title)}</h3>
${brief ? '' : `            <div class="g-s">${esc(g.summary ?? '')}</div>\n`}            <div class="g-m">${esc(meta)}</div>${credit ? `\n            <div class="g-c">${esc(credit)}</div>` : ''}
          </div>
        </a></li>`;
}
const guideGrid = (guides, data, three = false, brief = false) => `      <ul class="guides${three ? ' three' : ''}">\n${guides.map((g) => guideCard(g, data, brief)).join('\n')}\n      </ul>`;

/** Three guides under a heading. `from` is where in the list to start, so pages don't all show the same three. */
function ideasStrip(guides, data, from, heading = 'Ideas for a day', total = guides.length, brief = false) {
  if (guides.length < 3) return '';
  const three = [0, 1, 2].map((i) => guides[(from + i) % guides.length]);
  return `    <section id="ideas" aria-labelledby="h-ideas">
      <div class="sh">
        <h2 id="h-ideas">${heading}</h2>
        <a class="more" href="/ideas/">All ${total} ideas${icon('arrow')}</a>
      </div>
${guideGrid(three, data, true, brief)}
    </section>`;
}
const dayNumber = (date) => Math.floor(utc(date).getTime() / 864e5);

function ideasPage(guides, { data, built }) {
  const modified = guides.map((g) => String(g.updated_at ?? '').slice(0, 10)).filter(Boolean).sort().at(-1) ?? built;
  const content = `    <section id="all" aria-labelledby="h-all">
      <h2 class="vh" id="h-all">All ${guides.length} ideas for a day</h2>
      ${weekendCard({ data })}
${guideGrid(guides, data)}
    </section>

${block(
  'how',
  'How these days are made',
  '',
  `      <p class="text">These are the same days as Ideas for a day in the Noosa App, put together by the two of us who live here. Each is a full day, stop by stop, with a note on what to do at each place.</p>
      <p class="text">Times are a guide: keep what you like and skip the rest. Opening hours change, so check with each place before you set out. More on <a href="/how-we-check/">how we check</a>, and <a href="/whats-on/">what's on in Noosa this week</a>.</p>`,
)}

${appCard(
  'Borrow a day, in one tap',
  'In the Noosa App, the idea that suits today comes up first, and one tap adds a whole day to your plan. Free, no account.',
  'iPhone and iPad only for now. On Android, these pages have every stop.',
  'guide',
)}`;
  return frame({
    path: '/ideas/',
    title: 'Ideas for a day in Noosa: ready-made days, stop by stop',
    description: `${numberWord(guides.length)} ready-made days in Noosa from the Noosa App: ${list(guides.slice(0, 4).map((g) => g.title.toLowerCase()))} and more, each stop by stop with times.`,
    ogDescription: 'Ready-made days in Noosa, stop by stop, planned by people who live here.',
    type: 'CollectionPage',
    name: 'Ideas for a day in Noosa',
    modified,
    hero: { photo: data.heroes.get('/ideas/'), pills: [glassPill("Borrow a local's day")], h1: 'Ideas for a day in Noosa', sub: 'Ready-made days, stop by stop, planned by people who live here.' },
    intro: `${fromLine}    <p class="lead">${numberWord(guides.length)} days we'd plan for a friend, each with times, places and a note on what to do there. Pick one that suits the weather, keep what you like and skip the rest.</p>\n    <p class="lead"><a href="/plan/">Or plan a day of your own</a></p>`,
    content,
    built,
    graph: [
      {
        '@type': 'ItemList',
        itemListElement: guides.map((g, i) => ({ '@type': 'ListItem', position: i + 1, name: g.title, url: `${SITE}/ideas/${g.id}/` })),
      },
    ],
  });
}

function guidePage(g, guides, { data, built }) {
  const area = data.areas.get(g.area)?.name;
  const n = g.stops.length;
  const hasSun = g.stops.some((s) => s.sun === 'sunrise' || s.sun === 'sunset');
  const stop = (s) => {
    const place = s.place;
    const photo = photoFor(place);
    const mins = minutesOf(String(s.time ?? ''));
    const time = mins === undefined ? '' : clock(mins);
    const sun = s.sun === 'sunrise' || s.sun === 'sunset' ? s.sun : undefined;
    const offset = Number(s.offset) || 0;
    const sunWords = !sun ? '' : offset === 0 ? `at ${sun}` : `${spanWords(Math.abs(offset))} ${offset < 0 ? 'before' : 'after'} ${sun}`;
    const title = String(s.title ?? '').trim() || place.name;
    const page = placeHref(place);
    const site = safeUrl(place.website);
    const kind = String(place.kind ?? '').trim() || CATEGORY_WORD[place.category] || '';
    const meta = [title === place.name ? '' : place.name, kind, whereOf(place, data.areas)].filter(Boolean).map(esc);
    if (!page && site) meta.push(`<a href="${esc(venueLink(site, place.id, 'ideas_web'))}" rel="noopener">${esc(hostOf(site))}</a>`);
    return `        <li class="stop">
          <p class="st-t">${sun ? `<span data-sun="${sun}" data-offset="${offset}">${time}</span><small>${sunWords}</small>` : time}</p>
          <div class="st-l" aria-hidden="true"></div>
          <div class="st-c">
            <div>
              <h3>${page ? `<a href="${page}">${esc(title)}</a>` : esc(title)}</h3>${s.note ? `\n              <p class="st-n">${esc(s.note)}</p>` : ''}
              <p class="st-m">${meta.join(' · ')}</p>${photo?.credit ? `\n              <p class="credit">${esc(photo.credit)}</p>` : ''}
            </div>
            ${thumbOf(photo, 'pin', 104)}
          </div>
        </li>`;
  };
  const facts = [
    ['When', g.time_span],
    ['Where', area],
    ['Stops', String(n)],
    ['Good when', g.good_when],
  ].filter(([, v]) => v);
  const rail = `<div class="rg facts">
        <p class="rl">The day</p>
        <dl>
${facts.map(([k, v]) => `          <div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('\n')}
        </dl>
      </div>`;
  // Each stop for js/trip.js: the place, its time or its minutes from the sun, and what it's for.
  const borrow = g.stops.map((s) => {
    const sun = s.sun === 'sunrise' || s.sun === 'sunset' ? s.sun : undefined;
    const title = String(s.title ?? '').trim();
    return [s.place.id, sun ? Number(s.offset) || 0 : minutesOf(String(s.time ?? '')) ?? 600, sun ? sun.slice(3, 4) : '', title && title !== s.place.name ? title : ''];
  });
  const at = guides.indexOf(g);
  const others = guides.filter((o) => o !== g);
  const content = `    <section id="day" aria-labelledby="h-day">
      <div class="sh">
        <h2 id="h-day">The day, stop by stop</h2>
        <p class="count">${n} stops</p>
      </div>
      <p class="borrow"><a class="btn" href="/plan/" data-borrow="${esc(JSON.stringify(borrow))}" data-name="${esc(g.title)}">Borrow this day</a></p>
      <ol class="stops">
${g.stops.map(stop).join('\n')}
      </ol>
    </section>

${block(
  'before',
  'Before you go',
  '',
  rowsCard([
    `        <li><strong>Times are a guide.</strong> Keep what you like and skip the rest.${hasSun ? ' Stops timed for sunrise or sunset move with the season, so those times are for today.' : ''}</li>`,
    '        <li><strong>Check on the day.</strong> Opening hours change, so check with each place before you set out. After heavy rain, check park alerts before a bush track.</li>',
    '        <li><strong>At the beach.</strong> Only swim at a patrolled beach, between the flags.</li>',
  ]),
)}

${ideasStrip(others, data, at % Math.max(1, others.length), 'More ideas for a day', others.length + 1)}

${appCard(
  'Take this day with you',
  "In the Noosa App your day sits beside today's tide, surf and sunset, with a nudge before each stop if you want one. Free, no account.",
  'iPhone and iPad only for now. On Android, this page has every stop.',
  'guide',
)}`;
  const modified = String(g.updated_at ?? '').slice(0, 10) || built;
  return frame({
    path: `/ideas/${g.id}/`,
    title: `${g.title}: an idea for a day in Noosa`,
    description: `${g.summary ?? ''} ${n} stops, ${g.time_span ?? 'a day'}, from the Noosa App.`.trim(),
    ogDescription: g.summary,
    name: g.title,
    crumbs: [['Ideas for a day', '/ideas/']],
    modified,
    hero: {
      photo: g.photo,
      wide: g.wide,
      pills: [backPill('Ideas for a day', '/ideas/')],
      h1: esc(g.title),
      sub: esc([`${n} stops`, g.time_span, area].filter(Boolean).join(' · ')),
    },
    intro: `${fromLine}${g.summary ? `    <p class="lead">${esc(g.summary)}</p>` : ''}`,
    rail,
    content,
    script: hasSun ? SUN_SCRIPT : '',
    built,
    graph: [
      {
        '@type': 'ItemList',
        name: `${g.title}: the stops`,
        itemListElement: g.stops.map((s, i) => ({ '@type': 'ListItem', position: i + 1, name: String(s.title ?? '').trim() || s.place.name })),
      },
    ],
  });
}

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
    h1: 'Live music in Noosa',
    lead: 'Bands, soloists, DJs and piano bars, day by day.',
    regulars: 'Every week',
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
    h1: 'Markets around Noosa',
    lead: 'From the farmers market to Eumundi, day by day.',
    regulars: 'Every week',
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
    h1: 'Trivia nights in Noosa',
    lead: 'Which pub, which night.',
    regulars: 'Every week',
    none: 'No trivia nights are listed for the next seven days yet.',
  },
];

/** Links to the summer pages, each only while it's useful. */
function seasonLinks(today, data) {
  const links = [];
  links.push(...(data.big?.soon() ?? []));
  if (today >= addDays(BUS.from, -14) && today <= BUS.to) links.push(['The free holiday bus', '/free-holiday-bus/', 'Free bus']);
  if (today.slice(5) >= '12-01' && today.slice(5) <= '12-26') links.push(['Open on Christmas Day', '/christmas-day/', 'Christmas Day']);
  if (today.slice(5) >= '12-01') links.push(["New Year's Eve", '/new-years-eve/']);
  return links;
}

/** Down the left on a wide screen; on a phone, pills and a strip of days that stays at the top. */
function whatsOnRail(current, days, season = []) {
  const kinds = `<nav class="rg kinds" aria-label="Kinds of event">
        <p class="rl">Show</p>
        <ul>
${VIEWS.map((v) => `          <li><a href="${v.path}"${v.id === current ? ' aria-current="page"' : ''}>${v.tab}</a></li>`).join('\n')}
        </ul>
      </nav>`;
  const week =
    days.length > 1
      ? `
      <nav class="rg week" aria-label="Jump to a day">
        <p class="rl">This week</p>
        <ul>
${days
  .map(
    (d) =>
      `          <li><a href="#${d.date}" data-day="${d.date}"><span class="d">${DAY_NAMES[weekday(d.date)].slice(0, 3)}</span><span class="n">${utc(d.date).getUTCDate()}</span><span class="c">${d.rows.length || ''}<span class="vh">${d.rows.length ? '' : '0'} listed</span></span></a></li>`,
  )
  .join('\n')}
        </ul>
      </nav>`
      : '';
  const summer = season.length
    ? `
      <nav class="rg season" aria-label="Coming up">
        <p class="rl">Coming up</p>
        <ul>
${season.map(([label, href, short]) => `          <li><a href="${href}">${short ? `<span class="lg">${label}</span><span class="sm">${short}</span>` : label}</a></li>`).join('\n')}
        </ul>
      </nav>`
    : '';
  return `${kinds}${week}${summer}`;
}

/** Christmas Day on the week's list: who's open, by their own hours for that very day, as rows like any other day's. */
function christmasRows(date, data) {
  const from = (h) => weekOfHours(h.place)?.special?.[date]?.[0]?.[0] ?? 720;
  const open = holidayHours(data, date).open.filter((h) => h.named).sort((a, b) => from(a) - from(b));
  if (!open.length) return undefined;
  const row = ({ place, words }) => {
    const photo = photoFor(place);
    const town = data.areas.get(place.area)?.name;
    return `        <li class="ev">
          <p class="when">${esc(upFirst(words))}</p>
          <div class="what">
            <h3>${placeName(place)}</h3>${town ? `\n            <p class="where">${esc(town)}</p>` : ''}${place.blurb ? `\n            <p class="blurb">${esc(place.blurb)}</p>` : ''}${photo?.credit ? `\n            <p class="credit">${esc(photo.credit)}</p>` : ''}
          </div>
          ${thumbOf(photo, 'pin')}
        </li>`;
  };
  return `      <p class="text day-n">Most places shut for the day. These are open, by their own hours. <a href="/christmas-day/">More on Christmas Day</a>.</p>
      <ul class="card">\n${open.map(row).join('\n')}\n      </ul>`;
}

function daySection(d, thing, data) {
  const n = d.rows.length;
  const xmas = n === 0 && data && isChristmasDay(d.date) ? christmasRows(d.date, data) : undefined;
  return `    <section id="${d.date}" data-day="${d.date}" aria-labelledby="h-${d.date}">
      <h2 class="day" id="h-${d.date}"><time datetime="${d.date}">${dayAndDate(d.date)}</time><span class="vh">: ${n === 0 ? `no ${thing.many}` : count(n, thing)}</span></h2>
${xmas ? xmas : n === 0 ? `      <p class="none">${isChristmasDay(d.date) ? 'A quiet one. See <a href="/christmas-day/">what\'s open on Christmas Day</a>.' : 'Nothing listed yet.'}</p>` : eventCard(d.rows)}
    </section>`;
}

/** The few words at the foot about where the list comes from, with the day it was last rebuilt. */
const howMade = (today) =>
  block(
    'how',
    'How we check',
    '',
    `      <p class="text">We read each venue's own gig guide every week, and rebuild this page every morning. Plans change, so check with the venue before a long drive.</p>
      <p class="foot"><span>Updated <time datetime="${today}">${fullDate(today)}</time></span><a href="/how-we-check/">More on how we check</a><a href="/business/">Add or fix a listing</a></p>`,
  );

/** A festival as a row: its dates, its name, where, and a photo of its own or its venue's. `when` is for one with no dates out. */
function festRow(e, data, when) {
  const site = safeUrl(e.website);
  const venue = e.place_id ? data.places.get(e.place_id) : undefined;
  const own = photoFor({ name: e.name, owned_photos: e.owned_photos });
  const cover = e.cover_photo && venue ? photoFor({ name: e.name, owned_photos: (venue.owned_photos ?? []).filter((p) => p?.url === e.cover_photo) }) : undefined;
  const photo = own ?? cover ?? (venue ? photoFor(venue) : undefined);
  return `        <li class="ev">
          <p class="when">${when ? esc(when) : `<time datetime="${e.starts_on}">${esc(dateSpan(e.starts_on, e.ends_on))}</time>`}</p>
          <div class="what">
            <h3><a href="/festivals/${esc(e.id)}/">${esc(e.name)}</a></h3>${e.where_text ? `\n            <p class="where">${esc(e.where_text)}</p>` : ''}${e.blurb ? `\n            <p class="blurb">${esc(e.blurb)}</p>` : ''}${site ? `\n            <p class="tix"><a href="${esc(site)}" rel="noopener">${esc(hostOf(site))}</a></p>` : ''}${photo?.credit ? `\n            <p class="credit">${esc(photo.credit)}</p>` : ''}
          </div>
          <a class="ev-l" href="/festivals/${esc(e.id)}/" tabindex="-1" aria-hidden="true">${thumbOf(photo, 'calendar')}</a>
        </li>`;
}

function weekPage({ today, data, built, guides }) {
  const days = weekOf(data, today);
  const lastDay = days.at(-1).date;
  const fest = festivals(data.bigEvents, today, lastDay);
  const all = days.flatMap((d) => d.rows);
  const festBlock = (id, heading, rows) => (rows.length ? block(id, heading, '', `      <ul class="card">\n${rows.map((e) => festRow(e, data)).join('\n')}\n      </ul>`) : '');

  const content = [
    days.map((d) => daySection(d, THING, data)).join('\n\n'),
    festBlock('festivals-on', 'Festivals on this week', fest.on),
    festBlock('festivals', 'Coming up', fest.next),
    ideasStrip(guides, data, dayNumber(today) % Math.max(1, guides.length), 'Ideas for a day', guides.length, true),
    howMade(today),
    appCard(
      'The same list, in your pocket',
      "With today's tide, surf and sunset beside it. Free, no account.",
      'iPhone and iPad for now.',
      'events',
    ),
  ]
    .filter(Boolean)
    .join('\n\n');

  return {
    days,
    total: all.length,
    html: frame({
      path: '/whats-on/',
      title: "What's on in Noosa today and this week: gigs and markets",
      description:
        "What's on in Noosa today, tonight and over the next seven days: every gig, market, trivia night and one-off event we know of, with times and venues. Rebuilt every morning by the Noosa App, a free local guide.",
      ogDescription: 'Live music, markets, trivia and one-offs across Noosa, day by day, with times and venues.',
      type: 'CollectionPage',
      name: "What's on in Noosa this week",
      modified: today,
      hero: {
        photo: data.heroes.get('/whats-on/'),
        h1: "What's on in Noosa",
        sub: `This week <span aria-hidden="true">·</span> <time datetime="${today}">${weekSpan(today, lastDay)}</time>`,
      },
      intro: `${fromLine}    <p class="lead">${all.length === 0 ? 'Nothing is listed for the next seven days yet.' : 'Live music, markets and trivia, from Noosa Heads to the hinterland.'}</p>`,
      rail: whatsOnRail('all', days, seasonLinks(today, data)),
      content,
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

  // The ones that run every week, with a word when this week is different.
  const regulars = data.events
    .filter((e) => keep(e) && !e.on_date && e.schedule && data.places.has(e.place_id) && everyWeekWords(e))
    .sort((a, b) => firstDay(a) - firstDay(b) || data.places.get(a.place_id).name.localeCompare(data.places.get(b.place_id).name));
  const regularLine = (event) => {
    const place = data.places.get(event.place_id);
    const week = parseSchedule(event.schedule);
    const off = days.filter((d) => week[weekday(d.date)].length > 0 && listedOn(event, place, d.date).length === 0).map((d) => dayAndDate(d.date));
    const same = event.title.trim().toLowerCase() === place.name.trim().toLowerCase();
    const where = esc(townOf(place, data.areas));
    return `        <li>${same ? `<strong>${placeName(place)}</strong><span class="at">, ${where}</span>` : `<strong>${esc(event.title)}</strong> <span class="at">at ${placeName(place)}, ${where}</span>`}<span class="s">${esc(everyWeekWords(event))}.${off.length ? ` Not on ${esc(list(off))}.` : ''}</span></li>`;
  };

  const lead = all.length === 0 ? view.none : view.lead;

  const content = [
    on.map((d) => daySection(d, view.kind)).join('\n\n'),
    regulars.length ? block('regulars', view.regulars, '', rowsCard(regulars.map(regularLine))) : '',
    howMade(today),
    appCard(
      'The same list, in your pocket',
      "With today's tide, surf and sunset beside it. Free, no account.",
      'iPhone and iPad for now.',
      'events',
    ),
  ]
    .filter(Boolean)
    .join('\n\n');

  return frame({
    path: view.path,
    title: view.title,
    description: view.description,
    type: 'CollectionPage',
    name: view.name,
    crumbs: [["What's on this week", '/whats-on/']],
    modified: today,
    hero: {
      photo: data.heroes.get(view.path),
      pills: [backPill("What's on", '/whats-on/')],
      h1: view.h1,
      sub: `This week <span aria-hidden="true">·</span> <time datetime="${today}">${weekSpan(today, lastDay)}</time>`,
    },
    intro: `${fromLine}    <p class="lead">${lead}</p>`,
    rail: whatsOnRail(view.id, on),
    content,
    script: TODAY_SCRIPT,
    built,
  });
}

// ---------------------------------------------------------------- summer: the free holiday bus

function busPage({ today, data, built }) {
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
  const asked = [
    {
      q: 'Is there a timetable for the free bus?',
      a: `There are no set times at each stop. One comes every 15 minutes from 7am to 7pm, then every 30 minutes until 10pm${state === 'after' ? ', going by last summer' : ''}.`,
    },
    { q: 'Is it really free?', a: 'Yes, there’s no fare. Only the loop bus is free. Other Translink buses are 50 cents a trip.', link: { label: 'Which bus goes where', to: '/bus-times/' } },
    {
      q: 'Does the free bus run on public holidays?',
      a: state === 'after' ? 'Last summer it ran every day, Christmas Day included.' : `Yes, every day until ${fullDate(BUS.to)}.`,
      link: { label: 'Public holidays in Noosa', to: '/public-holidays/' },
    },
    { q: 'Is there a free bus at Easter?', a: 'There was in 2026, over the Easter school holidays. Council hasn’t given the next dates yet, and they go on our Easter page when it does.', link: { label: 'Easter in Noosa', to: '/easter/' } },
  ];

  const content = `${block(
    'facts',
    `The short version, summer ${BUS.summer}`,
    '',
    `      <dl class="facts">
        <div><dt>Which bus</dt><dd>The Go Noosa Loop Bus, route 065.</dd></div>
        <div><dt>Cost</dt><dd>Free.</dd></div>
        <div><dt>Dates</dt><dd><time datetime="${BUS.from}">${fullDate(BUS.from)}</time> to <time datetime="${BUS.to}">${fullDate(BUS.to)}</time>, every day, public holidays too.</dd></div>
        <div><dt>How often</dt><dd>Every 15 minutes from 7am to 7pm, then every 30 minutes from 7pm to 10pm.</dd></div>
        <div><dt>New Year's Eve</dt><dd>On ${dayAndDate(BUS.nye)} buses keep running every 30 minutes through the evening, until 1am on New Year's Day.</dd></div>
        <div><dt>Where it goes</dt><dd>A clockwise loop along Noosa Drive, Weyba Road, Noosa Parade and Hastings Street.</dd></div>
        <div><dt>Park and ride</dt><dd>The AFL Grounds on Weyba Road, Noosaville, with more than 400 car spaces.</dd></div>
      </dl>`,
  )}

${block('ask', 'What people ask', '', data.big.answers(asked))}

${block(
  'stops',
  'The loop and its stops',
  '',
  `      <p class="text">The bus runs one way, clockwise: Noosa Drive, Weyba Road, Noosa Parade, then Hastings Street. Council has planned two temporary stops for the summer: one at the AFL Grounds, where the Sunday farmers market is held, and one near The J in Noosa Junction, on the Post Office side.</p>
      ${
    state === 'after'
      ? `<p class="text">Council's page has a map of the route.</p>`
      : `<ol class="plain">
${BUS_STOPS.map((s) => `        <li><strong>${esc(s.name)}</strong>, ${esc(s.road)}</li>`).join('\n')}
      </ol>
      <p class="acts"><a class="btn" href="/map/?show=bus">See the stops on the map</a></p>
      <p class="count">The stops are Translink's own list for route 065, clockwise, read on ${fullDate(BUS.stopsRead)}.</p>`
  }`,
)}

${block(
  'park',
  'Park and ride',
  '',
  `      <p class="text">Leave the car at the AFL Grounds on Weyba Road and catch the free bus into Noosa Heads. Council says there are more than 400 spaces, and its plans for the summer include a temporary bus stop with a marquee, seats and lighting, and a drop-off area.</p>
      <p class="text">Noosa Junction is the other place to leave a car: from ${dateSpan(BUS.junctionParking.from, BUS.junctionParking.to)} the Noosa Junction car park's limit goes from two hours to six. From the Junction's bus station, routes 620 and 627 run to Noosa Heads bus station, for Hastings Street and Main Beach. Those are ordinary Translink buses, at 50 cents a trip.</p>
      <p class="text"><a href="/parking/">Where to park in Noosa</a> has the rest: the car parks, their limits and when they fill.</p>`,
)}

${block(
  'bring',
  'What you can bring',
  '',
  rowsCard([
    "        <li><strong>Prams</strong> are welcome when there's room. You may be asked to fold yours when the bus is busy.</li>",
    "        <li><strong>Surfboards and beach gear</strong> can come if the bus has room. Long boards can't go on the smaller buses, and the driver can say no when it's crowded.</li>",
    "        <li><strong>Folding bikes</strong> in a bag and <strong>kick scooters</strong> are fine. Ordinary bikes and e-scooters aren't allowed.</li>",
    "        <li><strong>Dogs and other pets</strong> aren't allowed. Approved assistance animals are.</li>",
  ]),
)}

${block(
  'beach',
  'Getting dropped at Main Beach',
  '',
  `      <p class="text">From ${dateSpan(BUS.dropOff.from, BUS.dropOff.to)} there's a temporary drop-off and pick-up zone in the Surf Club car park at Main Beach. It's closed on ${dayAndDate(BUS.dropOff.shut)} for New Year's Eve. The car park itself is closed for parking from ${dayAndDate(BUS.surfClubCarPark.shutFrom)} and is due to reopen on ${fullDate(BUS.surfClubCarPark.reopens)}.</p>`,
)}

${block(
  'other',
  'Other ways in without parking',
  '',
  rowsCard([
    '        <li><strong>Other buses.</strong> Only the loop bus is free. Every other Translink bus is 50 cents a trip. <a href="/bus-times/">Which bus goes where</a>, with each one\'s timetable.</li>',
    '        <li><strong>The Noosa Ferry</strong> runs along the river from Noosa Marina in Tewantin to Hastings Street, with stops in Noosaville. <a href="/ferry-times/">Ferry times and fares</a>.</li>',
    '        <li><strong>Walk or ride.</strong> Council puts the ride from Tewantin to Hastings Street at about 20 minutes, with bike racks along Hastings Street, at Main Beach and at the national park.</li>',
  ]),
)}

${block(
  'source',
  'Where this comes from',
  '',
  `      <p class="text">Every date and time on this page is from ${council}, which we read on ${fullDate(BUS.read)}. Council can change services at short notice, so check their page before you rely on a late bus. This page keeps the same address every summer.</p>
      <p class="text">More on <a href="/how-we-check/">how we check</a>, and <a href="/whats-on/">what's on in Noosa this week</a>.</p>`,
)}

${appCard(
  'It says so beside each place',
  'In the Noosa App, places on the loop say when the free bus passes by, and a stop in your plan shows it at that time of day. Free, no account.',
  'iPhone and iPad only for now.',
  'plan',
)}`;

  return frame({
    path: '/free-holiday-bus/',
    title: `Noosa free bus timetable, stops and dates (${BUS.summer})`,
    description: `How often Noosa's free bus comes and where it stops. Council's Go Noosa Loop Bus (route 065) ${state === 'after' ? 'ran' : 'runs'} ${dateSpan(BUS.from, BUS.to)}, every 15 minutes by day, with park and ride on Weyba Road.`,
    name: "Noosa's free holiday bus",
    modified: BUS.read,
    hero: {
      photo: data.heroes.get('/free-holiday-bus/'),
      pills: [backPill("What's on", '/whats-on/'), glassPill(updatedPill(BUS.read, 'Checked'))],
      h1: "Noosa's free holiday bus",
      sub: status,
    },
    intro: `${fromLine}    <p class="lead">${lead}</p>`,
    rail: 'toc',
    content,
    css: BIG_DAYS_CSS,
    graph: data.big.faq(asked),
    built,
  });
}

// ---------------------------------------------------------------- summer: New Year's Eve

/** One row for a place with its own hours on a date: its name and where, and the hours beside it. */
const hoursLine = ({ place, words, named }, data, campaign) =>
  `        <li><div><strong>${placeName(place, campaign)}</strong><span class="s">${esc(whereOf(place, data.areas))}${named ? '' : ' · its summer holiday hours'}</span></div><div class="v">${esc(upFirst(words))}</div></li>`;
const EAT_AND_DRINK = new Set(['restaurants', 'cafes', 'bars']);
const shutLine = (place, data, campaign) => `        <li><strong>${placeName(place, campaign)}</strong><span class="s">${esc(whereOf(place, data.areas))}</span></li>`;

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
  const dayAfter = early ? [] : dayOf(data, nyd).rows;
  const fest = data.bigEvents.filter((e) => e.id !== 'go-noosa-free-bus' && e.starts_on && e.starts_on <= nye && (e.ends_on || e.starts_on) >= nye);
  const busLate = !early && BUS.nye === nye;
  const options = { source: true, campaign: 'nye_web' };
  const known = oneOffs.length + weekly.length + hours.open.length + fest.length;
  const before = lastTime('new-years-eve', data, early, oneOffs.length + hours.open.length);

  const lead =
    early && before.back.length
      ? `${esc(before.row.lead)} Nothing is listed for ${fullDate(nye)} yet, so here's how ${year - 1} went and what to book early.`
      : known === 0
      ? `We list New Year's Eve here from early December, once venues post their plans on their own sites. Nothing is listed for ${fullDate(nye)} yet.`
      : `${oneOffs.length === 0 ? 'No one-off New Year\'s Eve events are listed yet' : `${oneOffs.length === 1 ? 'One New Year\'s Eve event is' : `${oneOffs.length} New Year's Eve events are`} listed so far`} for ${fullDate(nye)}, each from the venue's own page${weekly.length ? `, and ${weekly.length === 1 ? 'one weekly regular falls' : `${weekly.length} weekly regulars fall`} on the night` : ''}.${busLate ? ' The free holiday bus runs every 30 minutes through the evening until 1am.' : ''}`;

  // The fireworks in order and the late buses, once a year from scripts/new-year.mjs.
  const checked = !early && NYE === nye;
  const showTime = (t) => (t === '24:00' ? 'Midnight' : clock(minutesOf(t)));
  const fireworks = checked
    ? SHOWS.map((s) => {
        const place = s.placeId ? data.places.get(s.placeId) : undefined;
        if (s.placeId && !place) return '';
        const name = place ? placeName(place, 'nye_web') : `<a href="${esc(s.url)}" rel="noopener">${esc(s.where)}</a>`;
        return `        <li><div><strong>${name}</strong><span class="s">${esc(s.note)}</span></div><div class="v">${showTime(s.time)}</div></li>`;
      }).filter(Boolean)
    : [];

  const travel = [];
  if (checked) for (const h of HOME) travel.push(`<li><strong>${esc(h.title)}.</strong> ${esc(h.line)} Source: <a href="${esc(h.url)}" rel="noopener">${esc(h.source)}</a>, read ${fullDate(NYE_READ)}.</li>`);
  if (busLate) {
    travel.push(
      `<li><strong>The free bus runs late.</strong> Council's free Go Noosa Loop Bus (route 065) runs every 15 minutes till 7pm, then every 30 minutes through the evening until 1am on New Year's Day, past Hastings Street and the park and ride at the AFL Grounds on Weyba Road. <a href="/free-holiday-bus/">Dates, times and stops</a>.</li>`,
    );
    if (BUS.dropOff.shut === nye) travel.push(`<li><strong>No drop-off at Main Beach.</strong> The temporary drop-off zone in the Surf Club car park is closed on New Year's Eve and back on New Year's Day. Source: <a href="${BUS.source}" rel="noopener">Noosa Council</a>, read ${fullDate(BUS.read)}.</li>`);
  }
  const ferry = early ? undefined : ferryOn(data, nye);
  if (ferry?.none) travel.push(`<li><strong>No Noosa Ferry.</strong> The ferry's timetable shows no runs on New Year's Eve.${ferry.source ? ` <a href="${esc(ferry.source)}" rel="noopener">Their timetable</a>.` : ''}</li>`);
  else if (ferry) travel.push(`<li><strong>The Noosa Ferry</strong> has its own timetable for the day.${ferry.source ? ` <a href="${esc(ferry.source)}" rel="noopener">Check the last run on their timetable</a>.` : ''}</li>`);

  const content = [
    early ? before.know : '',
    ...(early ? before.back : []),
    fest.length
      ? block(
          'big',
          'The big one',
          '',
          rowsCard(fest.map((e) => `        <li><strong><a href="/festivals/${esc(e.id)}/">${esc(e.name)}</a></strong>${e.where_text ? `, ${esc(e.where_text)}` : ''}.${e.blurb ? ` ${esc(e.blurb)}` : ''}</li>`)),
        )
      : '',
    fireworks.length ? block('fireworks', 'Fireworks', 'In order through the night. Wet or windy weather can change them, so check before you head out.', rowsCard(fireworks, 'split')) : '',
    oneOffs.length ? block('events', "New Year's Eve events", "Listed from each venue's own page. Tickets and door rules are theirs, so check before you go.", eventCard(oneOffs, options)) : '',
    weekly.length
      ? block('weekly', 'Also on that night', "These run every week and fall on New Year's Eve this year. We haven't seen the venue say anything different for the night, so check with them.", eventCard(weekly, options))
      : '',
    travel.length ? block('travel', 'Getting there and home', '', rowsCard(travel.map((t) => `        ${t}`))) : '',
    hours.open.length ? block('hours', "Hours on New Year's Eve", 'Restaurants and bars that have posted their own hours for the day.', rowsCard(hours.open.map((h) => hoursLine(h, data, 'nye_web')), 'split')) : '',
    hours.shut.length ? block('shut', "Closed on New Year's Eve", '', rowsCard(hours.shut.map((p) => shutLine(p, data, 'nye_web')), 'cols')) : '',
    dayAfter.length ? block('new-years-day', `New Year's Day, ${dayAndDate(nyd)}`, 'Long lunches, live music and a few easy starts to the year. Tickets and bookings are with each venue.', eventCard(dayAfter, options)) : '',
    after.open.length || after.shut.length
      ? block(
          'new-years-day-hours',
          "New Year's Day hours",
          'What venues have told us about the morning after. Anywhere not listed, check with them.',
          `${after.open.length ? rowsCard(after.open.map((h) => hoursLine(h, data, 'nye_web')), 'split') : ''}${after.shut.length ? `\n      <p class="text">Closed on New Year's Day: ${list(after.shut.map((p) => esc(p.name)))}.</p>` : ''}`,
        )
      : '',
    early ? '' : before.know,
    ...(early ? [] : before.back),
    block(
      'how',
      'How this page is made',
      '',
      `      <p class="text">Everything here is from the venues' own websites, Noosa Council's holiday travel page and the ferry's own timetable. We don't list drink deals. This page is rebuilt every morning, keeps the same address every year, and fills in through December as venues post their plans.</p>
      <p class="text">Running something on the night? <a href="/business/">Tell us here</a>, it's free. More on <a href="/how-we-check/">how we check</a>, and <a href="/whats-on/">what's on in Noosa this week</a>.</p>`,
    ),
    appCard('The night, in your pocket', "The Noosa App shows what's on now, lights up tonight's gigs on the map and keeps your plan for the day. Free, no account.", 'iPhone and iPad only for now.', 'events'),
  ]
    .filter(Boolean)
    .join('\n\n');

  return frame({
    path: '/new-years-eve/',
    title: early ? `New Year's Eve in Noosa ${year}: fireworks, events and buses home` : `New Year's Eve in Noosa ${year}: what's on${busLate ? ' and the free bus home' : ' and who\'s open'}`,
    description:
      early && before.back.length
        ? `New Year's Eve in Noosa: where the fireworks were in ${year - 1}, what was on, what sold out, road closures and late buses, and where ${year}'s plans go as venues post them.`
        : `What's on in Noosa on New Year's Eve ${year}, from each venue's own page, with late opening hours${busLate ? ', New Year\'s Day closures and the free holiday bus that runs until 1am' : ' and New Year\'s Day closures'}.`,
    name: "New Year's Eve in Noosa",
    modified: today,
    hero: {
      photo: data.heroes.get('/new-years-eve/'),
      pills: [backPill("What's on", '/whats-on/'), glassPill(updatedPill(today))],
      h1: "New Year's Eve in Noosa",
      sub: `<time datetime="${nye}">${fullDate(nye)}</time>`,
    },
    intro: `${fromLine}    <p class="lead">${lead}</p>`,
    rail: 'toc',
    content,
    css: BIG_DAYS_CSS,
    graph: before.graph,
    built,
  });
}

// ---------------------------------------------------------------- summer: Christmas Day and Boxing Day

/**
 * While there's nothing to say about the next one yet, a page shows the last one instead of
 * nothing (Sam, 2 Jan 2027: "it's not going to be dead space"), and the questions people ask
 * every year stay up all year round.
 */
function lastTime(id, data, early, known) {
  const row = data.big?.byId.get(id);
  if (!row) return { row: undefined, know: '', back: [], graph: [] };
  // The fireworks list on New Year's Eve's page beats last year's once it's in.
  const facts = data.big.facts(row).filter((f) => early || !f.app);
  return {
    row,
    know: facts.length ? block('know', 'What people ask', '', data.big.answers(facts)) : '',
    // Above this year's while there's none of it, below while it's filling in.
    back: early || known < ENOUGH ? data.big.lookBack(row) : [],
    graph: data.big.faq(facts),
  };
}

function christmasPage({ today, data, built }) {
  // Stays on this year's until the public holidays that go with it are over.
  const over = data.big?.byId.get('christmas-day')?.dates.find((e) => yearOf(e.from) === yearOf(today))?.to ?? `${yearOf(today)}-12-26`;
  const year = today <= over ? yearOf(today) : yearOf(today) + 1;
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
  const before = lastTime('christmas-day', data, early, known);

  const lead =
    early && before.back.length
      ? `${esc(before.row.lead)} Nobody has posted hours for ${fullDate(xmas)} yet, so here's who opened in ${year - 1} and what stays the same each year.`
      : known === 0
      ? `We list Christmas Day hours here as venues post them on their own sites, from November. Nothing is listed for ${fullDate(xmas)} yet.`
      : `Most of Noosa shuts on Christmas Day. Of the places in our guide that have posted their own Christmas hours for ${fullDate(xmas)}, ${day.open.length === 1 ? 'one is' : `${day.open.length} are`} open and ${day.shut.length === 1 ? 'one is' : `${day.shut.length} are`} closed. Anywhere not listed here hasn't told us, so check with them before you set out.`;

  const travel = [];
  if (ferry?.none) travel.push(`        <li><strong>No Noosa Ferry on Christmas Day.</strong> The ferry's own timetable shows no runs, with services back on Boxing Day.${ferry.source ? ` <a href="${esc(ferry.source)}" rel="noopener">Their timetable</a>.` : ''}</li>`);
  if (busRuns) travel.push(`        <li><strong>The free holiday bus runs.</strong> Council's free loop bus (route 065) runs on public holidays too: every 15 minutes from 7am to 7pm, then every 30 minutes to 10pm. <a href="/free-holiday-bus/">Dates, times and stops</a>.</li>`);

  const content = [
    early ? before.know : '',
    ...(early ? before.back : []),
    day.open.length
      ? block('open', 'Open on Christmas Day', 'Each of these names Christmas Day on its own website, with these hours. Christmas lunch usually needs a booking, so ring ahead.', rowsCard(day.open.map((h) => hoursLine(h, data, campaign)), 'split'))
      : '',
    onXmas.length ? block('on', 'On in Noosa on Christmas Day', '', eventCard(onXmas, { source: true, campaign })) : '',
    day.shut.length ? block('shut', 'Closed on Christmas Day', 'These have said so on their own sites.', rowsCard(day.shut.map((p) => shutLine(p, data, campaign)), 'cols')) : '',
    travel.length ? block('travel', 'Getting around', '', rowsCard(travel)) : '',
    next.open.length || next.shut.length || onBoxing.length
      ? block(
          'boxing-day',
          `Boxing Day, <time datetime="${boxing}">${dayAndDate(boxing)}</time>`,
          'Most places are back to their usual hours. These have posted something different.',
          `${next.open.length ? rowsCard(next.open.map((h) => hoursLine(h, data, campaign)), 'split') : ''}${next.shut.length ? `\n      <p class="text">Closed on Boxing Day: ${list(next.shut.map((p) => esc(p.name)))}.</p>` : ''}${
            onBoxing.length ? `\n      <p class="text">On in Noosa on Boxing Day:</p>\n${eventCard(onBoxing, { campaign })}` : ''
          }`,
        )
      : '',
    early ? '' : before.know,
    ...(early ? [] : before.back),
    block(
      'how',
      'How this page is made',
      '',
      `      <p class="text">Every hour on this page is from the place's own website, never from a map listing, and we read them again each Monday. On Christmas Day we only list a gig when the venue has confirmed it for the day. This page is rebuilt every morning and keeps the same address every year.</p>
      <p class="text">Open on Christmas Day and not on the list? <a href="/business/">Tell us here</a>, it's free. More on <a href="/how-we-check/">how we check</a>, and <a href="/whats-on/">what's on in Noosa this week</a>.</p>`,
    ),
    appCard('Open or shut, on each place', "The Noosa App shows each place's holiday hours on its page, beside today's tide, surf and what's on. Free, no account.", 'iPhone and iPad only for now.', 'explore'),
  ]
    .filter(Boolean)
    .join('\n\n');

  return frame({
    path: '/christmas-day/',
    title: `What's open in Noosa on Christmas Day and Boxing Day ${year}`,
    description:
      early && before.back.length
        ? `Which restaurants in Noosa open on Christmas Day, going by ${year - 1}, when to book lunch for ${year}, and what shops, buses and the ferry do on the day and Boxing Day.`
        : `Which restaurants, bars and things to do in Noosa are open on Christmas Day ${year}, with hours from each venue's own site, plus Boxing Day, the ferry and the free bus.`,
    name: "What's open in Noosa on Christmas Day",
    modified: today,
    hero: {
      photo: data.heroes.get('/christmas-day/'),
      dim: true,
      pills: [backPill("What's on", '/whats-on/'), glassPill(updatedPill(today))],
      h1: "What's open in Noosa on Christmas Day",
      sub: `<time datetime="${xmas}">${fullDate(xmas)}</time>, and Boxing Day`,
    },
    intro: `${fromLine}    <p class="lead">${lead}</p>`,
    rail: 'toc',
    content,
    css: BIG_DAYS_CSS,
    graph: before.graph,
    built,
  });
}

// ---------------------------------------------------------------- how we check

function howPage({ built }) {
  const content = `${block(
    'where',
    'Where the facts come from',
    '',
    rowsCard([
      "        <li><strong>Gigs, markets and events</strong> come from the venue's or organiser's own gig guide or what's on page.</li>",
      "        <li><strong>Opening hours and holiday hours</strong> on this website come from each place's own website.</li>",
      "        <li><strong>Buses, dog areas and patrolled beaches</strong> come from Noosa Council's pages. <strong>National park walks</strong> come from Queensland Parks' pages, and closures there are its own park alerts, read from its feed through the day. <strong>Ferry times</strong> come from the Noosa Ferry's own timetable.</li>",
      '        <li><strong>Descriptions</strong> keep to what a place says about itself.</li>',
      "        <li><strong>Photos</strong> are our own, a business's own shared with its OK, or from Tourism and Events Queensland. A few are free photos from Wikimedia Commons. Where we have none, some places show one from Google Maps instead. Any photo that isn't ours is credited beside it, and one that shows the spot rather than the business says so.</li>",
    ]),
  )}

${block(
  'often',
  'How often we look',
  '',
  `      <dl class="facts">
        <div><dt>Every Monday</dt><dd>The week's gigs, trivia and one-off events, read from each venue's own pages. Opening hours, kitchen times and holiday hours, compared with each place's own website.</dd></div>
        <div><dt>Mondays and Thursdays</dt><dd>The Noosa Ferry's timetable.</dd></div>
        <div><dt>Every month</dt><dd>Dates for Noosa's festivals, and every website, booking and ticket link in the guide.</dd></div>
        <div><dt>Twice a day</dt><dd>The pages on this website are rebuilt from the same listings the app shows, early in the morning and again around midday.</dd></div>
      </dl>
      <p class="text">Each page shows the date it was last updated. A place's own page shows the day we last checked that place against its own website, once we have one. We never guess it.</p>`,
)}

${block(
  'rules',
  'A few house rules',
  '',
  rowsCard([
    '        <li><strong>Listings are free.</strong></li>',
    "        <li><strong>We don't guess.</strong> Where a venue gives no finish time, we show only the start. Where we can't confirm something, we leave it out.</li>",
    "        <li><strong>No drink deals.</strong> We don't list drink specials or drink prices.</li>",
    '        <li><strong>It\'s a guide, not safety advice.</strong> Conditions change, and so do plans. Check with the venue before a long drive, and read our <a href="/terms/">terms of use</a>.</li>',
  ]),
)}

${block(
  'fix',
  'Spotted something wrong?',
  '',
  `      <p class="text">Tell us and we'll check it against the venue's own page before anything changes. "Something changed?" at the foot of a place's page starts an email to us. Businesses can send a correction, new details or their own photos through <a href="/business/">the business form</a>. Anyone can email <a href="mailto:noosaapp@gmail.com">noosaapp@gmail.com</a>.</p>`,
)}

${block(
  'who',
  'Who we are',
  '',
  `      <p class="text">Noosa App is a business name of J Haidenthaler &amp; S.J Wilson-Smith, ABN 42 957 931 637, based in Noosa. The app is free on the App Store, with no account or sign-up.</p>`,
)}

${appCard("What's good in Noosa, right now", "Today's tide, surf and sunset, what's on, and the places locals love, with a plan for each day of your trip. Free, no account.", 'iPhone and iPad only for now.')}`;

  return frame({
    path: '/how-we-check/',
    title: 'How we check: where the Noosa App gets its facts',
    description:
      "Who makes the Noosa App, where its gigs, opening hours and holiday hours come from, how often they're checked, and how to send a correction.",
    type: 'AboutPage',
    name: 'How we check',
    modified: HOW_UPDATED,
    hero: { pills: [updatedPill(HOW_UPDATED)], h1: 'How we check' },
    intro: `    <p class="lead">The Noosa App is a free local guide to Noosa, Queensland, made by Sam Wilson-Smith and Jasmin Haidenthaler, who live here. This page says where the facts in the app and on this website come from, and how often we look at them again.</p>`,
    rail: 'toc',
    content,
    built,
  });
}

// ---------------------------------------------------------------- the home page's strips

const STRIP_START = '<!-- on-in-noosa:start (filled in by scripts/build-pages.mjs, twice a day: don\'t edit between these two lines) -->';
const STRIP_END = '<!-- on-in-noosa:end -->';
const IDEAS_START = '<!-- ideas:start (filled in by scripts/build-pages.mjs, twice a day: don\'t edit between these two lines) -->';
const IDEAS_END = '<!-- ideas:end -->';

/** What's still to come today (or tomorrow, once today is done), for the top of the home page. */
/** The photo beside what's on: the way to the festivals, with the next one's name and dates. */
function festCard(data, today) {
  const next = data.bigEvents
    .filter((e) => e.id !== 'go-noosa-free-bus' && e.name && e.starts_on && (e.ends_on || e.starts_on) >= today)
    .sort((a, b) => a.starts_on.localeCompare(b.starts_on))[0];
  const p = data.heroes.get('/festivals/');
  if (!next || !p) return '';
  const words = next.starts_on <= today ? `On now: ${next.name}` : `Next up: ${next.name}, ${dateSpan(next.starts_on, next.ends_on)}`;
  const credit = creditWords(p.credit);
  return `  <a class="fest" href="festivals/">${pictureOf(p, heroWidths(p), '(max-width: 899px) 92vw, 480px', 'alt="" loading="lazy" decoding="async"')}<span class="fest-b"><strong>Festivals and big events</strong><span>${esc(words)}</span>${credit ? `<small>${esc(credit)}</small>` : ''}</span></a>`;
}
function homeStrip({ today, data, nowMins, weekTotal }) {
  let date = today;
  let all = dayOf(data, today).rows;
  let rows = all.filter((r) => r.ranges.some(([, end]) => end > nowMins));
  if (rows.length === 0) {
    date = addDays(today, 1);
    all = rows = dayOf(data, date).rows;
  }
  // Four with a photo, in the order they start; one without only if there's nothing else. js/home.js picks the same way.
  const pictured = rows.filter((r) => photoFor(r.place, r.event));
  const near = (r) => /^Pictured/.test(photoFor(r.place, r.event).credit ?? '');
  const best = [...pictured.filter((r) => !near(r)), ...pictured.filter(near)].slice(0, 4);
  const shown = best.length ? rows.filter((r) => best.includes(r)) : rows.slice(0, 4);
  const line = (r) => {
    const photo = photoFor(r.place, r.event);
    return `        <li>${thumbOf(photo && { ...photo, alt: '' }, 'calendar', 88)}<div><span class="t">${esc(upFirst(timesWords(r.event, r.ranges)))}</span><strong><a href="whats-on/#${date}-${r.place.id}-${r.ranges[0][0]}">${esc(r.event.title)}</a></strong>${r.event.title === r.place.name ? '' : `<span>${esc(r.place.name)}</span>`}${photo?.credit ? `<small>${esc(photo.credit)}</small>` : ''}</div></li>`;
  };
  // js/home.js brings it to life: the time, the sun, what's on now and what's open.
  return `${STRIP_START}
<section class="wrap onweek" aria-labelledby="onweek-title">
  <div class="rn-top">
    <div>
      <time class="eyebrow rn-date" datetime="${today}">${dayAndDate(today)}</time>
      <h2 id="onweek-title">Today in Noosa</h2>
    </div>
    <p class="rn-sun" hidden><span class="rn-icon" aria-hidden="true"></span><span><b class="rn-time"></b><span class="rn-say"></span> · <a href="weather/">The week’s weather</a></span></p>
  </div>
  <div class="rn-two">
  <div class="rn">
    <div class="rn-h"><h3>On ${date === today ? 'today' : 'tomorrow'}</h3></div>
    <ul class="onweek-list">
${shown.map(line).join('\n') || '        <li><div><strong>Nothing listed</strong><span>Have a look at the rest of the week.</span></div></li>'}
    </ul>
    <p class="rn-all"><a href="whats-on/#${date}">${rows.length > shown.length ? `See all ${rows.length} ${date === today ? 'today' : 'tomorrow'}` : 'What’s on this week'}</a></p>
  </div>
${festCard(data, today)}
  </div>
  <div class="rn-open" hidden>
    <div class="rn-h"><h3>Open now</h3><a href="where-to-eat/?f=open">Everywhere to eat that’s open</a></div>
    <ul class="tl"></ul>
  </div>
</section>
${STRIP_END}`;
}

/** The way in to the long weekend (scripts/weekend-page.mjs), on the home page and Ideas for a day. */
function weekendCard({ data }) {
  const p = data.heroes.get('/long-weekend/');
  return `<a class="lw-card" href="/long-weekend/">
    <span class="lw-pic">${p ? pictureOf(p, CARD_WIDTHS, '(max-width: 700px) 100vw, 560px', 'alt="" loading="lazy" decoding="async"') : icon('pin')}</span>
    <span class="lw-words"><strong>The perfect long weekend</strong><span>Three days, stop by stop. Pick your weekend and it changes with the season, the festivals and what’s open.</span><b>See the three days</b>${p && creditWords(p.credit) ? `<small>${esc(creditWords(p.credit))}</small>` : ''}</span>
  </a>`;
}

/** Three of the guides on the home page, a different three each day. */
function homeIdeas({ today, data, guides }) {
  if (guides.length < 3) return `${IDEAS_START}\n${IDEAS_END}`;
  const from = (dayNumber(today) + 3) % guides.length;
  const three = [0, 1, 2].map((i) => guides[(from + i) % guides.length]);
  // One credit under the row where it's the same for all three.
  const credits = three.map((g) => (g.photo && creditWords(g.photo.credit)) || '');
  const same = credits.every((c) => c === credits[0]);
  const card = (g, i) => {
    const p = g.photo;
    const pos = p && focusOf(p);
    return `    <li><a class="day" href="/ideas/${esc(g.id)}/">
      <div class="g-p">${p ? pictureOf(p, CARD_WIDTHS, CARD_SIZES, `alt="" loading="lazy" decoding="async"${pos ? ` style="object-position: ${pos}"` : ''}`) : icon('pin')}</div>
      <h3>${esc(g.title)}</h3>
      <p>${esc([`${g.stops.length} stops`, g.time_span].filter(Boolean).join(' · '))}</p>${!same && credits[i] ? `\n      <small>${esc(credits[i])}</small>` : ''}
    </a></li>`;
  };
  return `${IDEAS_START}
<section class="wrap ideas" aria-labelledby="ideas-title">
  <div class="ideas-head">
    <h2 id="ideas-title">Borrow a local’s day</h2>
    <a class="btn-line" href="/ideas/" aria-label="All ${guides.length} ideas for a day">All ${guides.length}</a>
  </div>
  ${weekendCard({ data })}
  <ul class="days">
${three.map(card).join('\n')}
  </ul>${same && credits[0] ? `\n  <p class="ways-credit">${esc(credits[0].replace(/^Photo /, 'Photos '))}</p>` : ''}
</section>
${IDEAS_END}`;
}

// ---------------------------------------------------------------- writing

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Sets a page's "last changed" date in sitemap.xml, adding its line if it isn't there. */
function sitemapWith(xml, loc, date) {
  const line = `  <url><loc>${loc}</loc><lastmod>${date}</lastmod></url>`;
  const found = new RegExp(`^\\s*<url><loc>${escapeRe(loc)}</loc>.*$`, 'm');
  if (found.test(xml)) return xml.replace(found, line);
  return xml.replace('</urlset>', `${line}\n</urlset>`);
}

const changed = [];
function touchSitemap(path, date) {
  const sitemap = new URL('sitemap.xml', ROOT);
  writeFileSync(sitemap, sitemapWith(readFileSync(sitemap, 'utf8'), `${SITE}${path}`, date));
}
function dropFromSitemap(path) {
  const sitemap = new URL('sitemap.xml', ROOT);
  writeFileSync(sitemap, readFileSync(sitemap, 'utf8').replace(new RegExp(`^\\s*<url><loc>${escapeRe(`${SITE}${path}`)}</loc>.*\\n`, 'm'), ''));
}

/** Writes a page only when something other than its build date changed. */
function save(path, page, today) {
  const html = own(page);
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

/** Swaps what sits between two marker comments on a hand-written page. */
function between(text, startsWith, end, block) {
  const from = text.indexOf(startsWith);
  const to = text.indexOf(end);
  return from < 0 || to < from ? undefined : text.slice(0, from) + block + text.slice(to + end.length);
}

// The pages show our own copies of the small photos, not Supabase's (scripts/own-photos.mjs).
const { own, fetchOwn } = ownPhotos({ PHOTOS, SITE, ROOT });

// ---------------------------------------------------------------- run

const today = noosaToday();
if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) throw new Error(`Bad date: ${today}`);

const [eventRows, placeRows, areaRows, bigRows] = await Promise.all(['events', 'places', 'areas', 'big_events'].map(table));
if (eventRows.length < 20 || placeRows.length < 50) {
  throw new Error(`Supabase came back short (${eventRows.length} events, ${placeRows.length} places). Nothing was written.`);
}
// The guides are their own pages: if they can't be read, those pages stay as they were.
const guideRows = await table('guides').catch((e) => {
  console.log(`guides: not read (${e.message}), the ideas pages are left as they are`);
  return [];
});

// The same for the days people look up (public holidays, Easter and so on).
const bigDayRows = await table('big_days').catch((e) => {
  console.log(`big_days: not read (${e.message}), their pages are left as they are`);
  return [];
});

const data = {
  events: eventRows.filter(listable),
  places: new Map(placeRows.map((p) => [p.id, p])),
  areas: new Map(areaRows.map((a) => [a.id, a])),
  bigEvents: bigRows,
  heroes: new Map(),
};
for (const e of data.events) if (data.places.has(e.place_id)) ON_VENUES.add(e.place_id);
const index = photoIndex(data);
for (const [path, file] of Object.entries(HERO)) {
  const photo = index.get(PHOTOS + file);
  if (photo) data.heroes.set(path, photo);
  else console.log(`photos: ${file} isn't in the app's listings any more, ${path} gets the plain heading`);
}
const guides = guidesOf(guideRows, data, index);
// After the heroes and guides, which only use the app's own photos in Supabase.
const art = galleryPhotos(data.places, { PHOTOS, SITE, ROOT });
const lent = lendPhotos(data.places, { PHOTOS, photoFits });

// The copies of the big photos, made before any page is written so each page can point at them.
for (const photo of data.heroes.values()) want(photo, heroWidths(photo), true);
want(data.heroes.get('/long-weekend/'), CARD_WIDTHS); // its card on the home page and Ideas for a day
for (const g of guides) {
  if (g.photo) want(g.photo, [...heroWidths(g.photo), ...CARD_WIDTHS], !g.wide || g.wide === g.photo);
  if (g.wide && g.wide !== g.photo) want(g.wide, heroWidths(g.wide));
}
// And of the ones on a page that has only one or two, or one big one to click through: bigger there, so they need it.
const few = [...[...data.places.values()].filter((p) => p.published !== false).map((p) => (p.owned_photos ?? []).filter(photoFits)), ...data.bigEvents.map((e) => festivalPhotos(e, data.places, photoFits))];
const flips = data.bigEvents.filter((e) => FLIPS.has(e.id)).map((e) => festivalPhotos(e, data.places, photoFits));
for (const p of [...few.filter((photos) => photos.length <= 2), ...flips].flat()) if (Number(p.w) > 0 && Number(p.h) > 0 && !p.whole) want(p, PAGE_WIDTHS);
const photos = await makePhotos();

const ctx = { today, data, built: today, guides };
const weekOfHours = openWeeks({ daysOf, minutesOf, addDays, today });

data.big = bigDays(bigDayRows.sort((a, b) => a.sort - b.sort), {
  data, today, esc, safeUrl, fullDate, dayAndDate, dateSpan, yearOf, upFirst, list, block, rowsCard, eventCard, dayOf, holidayHours, placeName, whereOf,
  timesWords, festRow, addDays, fromLine, appCard, backPill, glassPill, updatedPill, frame,
});

const week = weekPage(ctx);
if (week.total < 5) throw new Error(`Only ${week.total} listings in the next ${DAYS_SHOWN} days. Nothing was written.`);

save('/whats-on/', week.html, today);
for (const view of VIEWS.filter((v) => v.kind)) save(view.path, viewPage(view, ctx), today);
save('/free-holiday-bus/', busPage(ctx), today);
const busTimes = await busTimesFile(fileURLToPath(ROOT).replace(/\/$/, ''), today);
save('/bus-times/', busTimesPage({ today, built: ctx.built, photo: data.heroes.get('/bus-times/'), times: busTimes }, { frame, block, rowsCard, esc, dateSpan, fullDate, addDays, BUS, big: data.big, qaCss: BIG_DAYS_CSS, jsTag, placeMap: placeMaps(ROOT) }), today);
parkingFile(ROOT, BUS);
save('/parking/', parkingPage({ today, built: ctx.built, photo: data.heroes.get('/parking/') }, { frame, block, esc, fullDate, fromLine, version, jsTag, BUS }), today);
save('/weather/', weatherPage({ built: ctx.built, photo: data.heroes.get('/weather/') }, { frame, block, rowsCard, fromLine, jsTag }), today);
// Without the questions and last year's list these two would go out bare, so they wait for the next build.
if (bigDayRows.length) {
  save('/new-years-eve/', nyePage(ctx), today);
  save('/christmas-day/', christmasPage(ctx), today);
  for (const [path, html] of data.big?.pages() ?? []) save(path, html, today);
  for (const [path, html] of monthPages(bigDayRows, {
    data, today, esc, safeUrl, fullDate, dateSpan, clock, minutesOf, block, rowsCard, festRow, photoFor, thumbOf, placeHref, whereOf, fromLine, appCard, backPill, glassPill, updatedPill, frame, qaCss: BIG_DAYS_CSS,
    photoOf: (file) => photoFor({ name: '', owned_photos: [index.get(PHOTOS + file)].filter(Boolean) }),
  }))
    save(path, html, today);
}
save('/how-we-check/', howPage(ctx), today);
// The page a wrong address gets (GitHub Pages serves 404.html from the site's root for any of them):
// the same frame, kept out of search and the sitemap, with ways back in.
{
  const page = frame({
    path: '/404.html',
    title: 'Page not found',
    description: 'That page isn’t on noosaapp.com.au. Here’s where to go from here.',
    name: 'Page not found',
    modified: today,
    built: ctx.built,
    hero: { photo: data.heroes.get('/404.html'), h1: 'That page isn’t here', sub: 'It may have moved, or the place may have left the app.' },
    intro: `  <p class="lead">Try one of these, or head <a href="/">back to the start</a>.</p>
  <ul class="ways-out">
    <li><a href="/whats-on/">What’s on this week</a></li>
    <li><a href="/things-to-do/">Things to do</a></li>
    <li><a href="/where-to-eat/">Where to eat</a></li>
    <li><a href="/beaches/">Beaches</a></li>
    <li><a href="/walks/">Walks and views</a></li>
    <li><a href="/ideas/">Ideas for a day</a></li>
    <li><a href="/places/">Every place</a></li>
  </ul>`,
    content: '',
    css: `  .ways-out { display: flex; flex-wrap: wrap; gap: 8px; margin: 24px 0 80px; padding: 0; list-style: none; }
  .ways-out a { min-height: 44px; display: inline-flex; align-items: center; padding: 0 18px; border-radius: 999px; border: 1px solid var(--border); color: var(--ink-soft); font-size: 15px; font-weight: 500; text-decoration: none; }
  .ways-out a:hover { border-color: var(--ink); color: var(--ink); }
`,
  })
    .replace(/<link rel="canonical"[^>]*>\n/, '<meta name="robots" content="noindex">\n')
    .replace(/<meta name="apple-itunes-app"[^>]*>\n/, `<meta name="apple-itunes-app" content="app-id=${APP_ID}">\n`)
    .replace(/<meta property="og:url"[^>]*>\n/, '')
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>\n?/, '');
  const file = new URL('404.html', ROOT);
  const html = own(page);
  const old = existsSync(file) ? readFileSync(file, 'utf8') : '';
  const undated = (text) => text.replace(/<!-- built \d{4}-\d{2}-\d{2} -->/, '');
  if (undated(old) !== undated(html)) writeFileSync(file, html);
}
// For businesses: its words and form are in scripts/business-page.mjs, in the same frame as the rest.
const { businessPage } = await import('./business-page.mjs');
save('/business/', businessPage({ photo: data.heroes.get('/business/'), built: ctx.built }, { frame, block, rowsCard }), today);

if (guides.length >= 3) {
  save('/ideas/', ideasPage(guides, ctx), today);
  for (const g of guides) save(`/ideas/${g.id}/`, guidePage(g, guides, ctx), today);
  // A guide taken out of the app leaves the website too.
  const ideasDir = new URL('ideas/', ROOT);
  const ids = new Set(guides.map((g) => g.id));
  for (const entry of readdirSync(ideasDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || ids.has(entry.name)) continue;
    rmSync(new URL(`${entry.name}/`, ideasDir), { recursive: true });
    dropFromSitemap(`/ideas/${entry.name}/`);
    changed.push(`-/ideas/${entry.name}/`);
  }
}

// Things to do, where to eat, beaches, walks and a page a place (scripts/answer-pages.mjs).
const waysTo = (place) => ways(place, data.places, (id) => data.areas.get(id)?.name);
const answers = answerPages(ctx, {
  weekOf: weekOfHours, weekOfYear: openWeeks({ daysOf, minutesOf, addDays, today, ahead: 400 }), openLine, version, jsTag, waysTo, onBusLoop, ORDER, BUS,
  SITE, PHOTOS, ROOT, DAY_NAMES, frame, save, updatedLine, fromLine, appCard, backPill, esc, safeUrl, list, upFirst, venueLink, ticketWords,
  photoFor, photoFits, pageShot, pageFile, googleOf, googleTile, placeHref, whereOf, daysOf, minutesOf, hoursWords, timesWords, everyWeekWords, listedOn, festivals,
  addDays, dayAndDate, fullDate, dateSpan, clock, placeMap: placeMaps(ROOT), dayOf, eventCard, block, guideGrid,
  cutTo,
  // A page that no longer has anything to say: its file and its line in the sitemap go.
  drop: (path) => {
    const dir = new URL(`${path.slice(1)}`, ROOT);
    if (!existsSync(new URL('index.html', dir))) return;
    rmSync(dir, { recursive: true });
    dropFromSitemap(path);
  },
});

// The festivals, a page each, and the surf guide (scripts/festival-pages.mjs).
{
  const helpers = {
    SITE, PHOTOS, ROOT, frame, save, updatedLine, fromLine, appCard, backPill, block, esc, safeUrl, list, venueLink, photoFor, photoFits, pageShot, placeHref,
    addDays, fullDate, dateSpan, placeMap: placeMaps(ROOT), PIN_SVG, cutTo,
    drop: (path) => {
      rmSync(new URL(path.slice(1), ROOT), { recursive: true, force: true });
      dropFromSitemap(path);
    },
  };
  festivalPages(ctx, helpers);
  surfPage(ctx, helpers);
}

// What search finds besides places and listings (js/search.js): [title, a line under it, address, words it also answers to, photo].
const PAGES = [
  ['Where to eat', 'Restaurants, cafes, bars and pubs', '/where-to-eat/', 'food dinner lunch breakfast restaurant cafe coffee bar pub'],
  ['Things to do', 'Tours, days out and time on the water', '/things-to-do/', 'activities tours attractions'],
  ['Beaches', 'Which have lifeguards, and what each is like', '/beaches/', 'beach swim lifeguards patrolled'],
  ['Walks and lookouts', 'The Coastal Walk and more', '/walks/', 'walk hike track views national park'],
  ['Surf guide', 'The 13 breaks around Noosa', '/surf/', 'surfing waves breaks points'],
  ['Map of Noosa', 'Every place on one map', '/map/', 'directions where'],
  ['Plan a day', 'Tell us who’s coming and get a day', '/plan/', 'itinerary planner trip day'],
  ['The perfect long weekend', 'Three days in Noosa, stop by stop', '/long-weekend/', 'long weekend itinerary 3 days three days 2 days two days getaway easter public holiday trip'],
  ['Coming for the day?', 'When to leave, where to park and the free bus', '/day-trip/', 'day trip daytrip day visit brisbane gold coast sunshine coast drive driving from when to leave parking park and ride one day'],
  [BY_MONTH.title, BY_MONTH.line, '/months/', 'best time to visit when to come month months season whales sea temperature weather crowds quiet'],
  ...BY_MONTH.months.map((m) => [`Noosa in ${m.name}`, m.line, `/months/${m.id}/`, `${m.name} month weather sea temperature best time to visit`]),
  ['Around Noosa', 'Each town and what it’s known for', '/around/', 'areas towns suburbs'],
  ['Noosa with the kids', 'Playgrounds, patrolled beaches and days out', '/with-kids/', 'kids children family playground toddler'],
  ['When it rains', 'Where to go when it’s wet', '/rainy-day/', 'rain rainy wet indoor'],
  ['Sunset spots', 'Where to watch it go down', '/sunset/', 'sunset dusk views'],
  ['Noosa with the dog', 'Beaches, cafes and days out', '/dog-friendly/', 'dog dogs puppy pet off leash'],
  ['Noosa Ferry times', 'Every stop, today and tomorrow', '/ferry-times/', 'ferry boat timetable river'],
  ['Plan a bus trip', 'Which bus to catch, when, and where it is now', '/bus-times/#trip', 'bus buses trip planner route live tracker track where is my bus'],
  ['Live buses on the map', 'Where every local bus is right now', '/map/?show=buses', 'bus buses live map tracker track translink'],
  ['Noosa bus times', 'Which bus goes where, and its timetable', '/bus-times/', 'bus buses timetable translink transport 620 622 626 627 628 629 630 631 632 sunshine peregian eumundi airport train'],
  ['Where to park in Noosa', 'Car parks, time limits and when they fill', '/parking/', 'parking park car parks carpark park and ride hastings street main beach national park time limit fine'],
  ['Noosa weather', 'The next seven days, hour by hour', '/weather/', 'weather forecast rain wind uv temperature sunny tomorrow'],
  ['Tide times', 'High and low tides for the next seven days', '/weather/#tides', 'tide tides high low week tide times'],
  ['Parking on the map', 'How likely you are to get a park, by the hour', '/map/?show=parking', 'parking park car parks carpark map busy full spot space live'],
  ['Free holiday bus', 'Council’s free summer loop', '/free-holiday-bus/', 'bus transport parking park and ride go noosa'],
  ['Live music this week', 'Who’s playing where', '/whats-on/live-music/', 'gigs bands music tonight'],
  ['Markets this week', 'Days, times and where', '/whats-on/markets/', 'market eumundi farmers'],
  ['Trivia this week', 'Which pub, which night', '/whats-on/trivia/', 'quiz trivia'],
  ['New Year’s Eve in Noosa', 'What’s on and the bus home', '/new-years-eve/', 'nye fireworks new year new years 2027 countdown'],
  ['Christmas Day in Noosa', 'Who’s open', '/christmas-day/', 'christmas boxing day open'],
  ['Public holidays in Noosa', 'Every date, and what’s open', '/public-holidays/', 'public holiday bank holiday long weekend labour day kings birthday show holiday shops open supermarket bins'],
  ['School holidays in Noosa', 'Queensland’s dates and what to do', '/school-holidays/', 'school holidays kids term dates easter winter spring summer'],
  ['Australia Day in Noosa', 'What’s open and what’s on', '/australia-day/', 'australia day 26 january shops open'],
  ['Easter in Noosa', 'What’s open, Good Friday to Monday', '/easter/', 'easter good friday sunday monday shops open supermarket'],
  ['Anzac Day in Noosa', 'The dawn service, shops and pubs', '/anzac-day/', 'anzac day dawn service march 25 april'],
  ['Festivals', 'The big ones through the year', '/festivals/', 'festival events'],
  ['Your saved places', 'Kept in this browser', '/saved/', 'saved list bookmarks'],
  ['For businesses', 'Add or correct a listing', '/business/', 'business listing advertise'],
];
const extra = [
  ...guides.map((g) => [g.title, [`${g.stops.length} stops`, g.time_span].filter(Boolean).join(' · '), `/ideas/${g.id}/`, `idea itinerary day ${g.summary ?? ''} ${g.good_when ?? ''}`, g.photo ? made.get(`${keyOf(g.photo)} ${CARD_WIDTHS[0]}`)?.replace(/^\//, '') : undefined]),
  ...data.bigEvents
    .filter((e) => existsSync(new URL(`festivals/${e.id}/index.html`, ROOT)))
    .map((e) => [e.name, e.starts_on && e.starts_on >= today ? dateSpan(e.starts_on, e.ends_on) : 'Every year', `/festivals/${e.id}/`, `festival event ${e.blurb ?? ''}`]),
  ...PAGES.filter(([, , to]) => existsSync(new URL(`${to.slice(1)}index.html`, ROOT)) || ['/map/', '/saved/'].includes(to)),
];

// The map, the saved list and the files they read (scripts/map-page.mjs).
const onMap = mapPages(ctx, {
  buses: !!busTimes,
  weekOf: weekOfHours, version, jsTag, own, LIST_CSS, waysTo, bookFile, ORDER, usualTime, BUS, ferry: answers.ferry,
  PHOTOS, ROOT, frame, save, dropFromSitemap, block, appCard, esc, safeUrl, list, venueLink, photoFor, placeHref, whereOf, dayOf, addDays, timesWords, extra,
});

// The home page: only what sits between its marker lines.
const homeFile = new URL('index.html', ROOT);
const home = readFileSync(homeFile, 'utf8');
const sameEverywhere = [
  ['<!-- menu:start', '<!-- menu:end -->', `<!-- menu:start (filled in by scripts/build-pages.mjs) -->\n    ${menuHtml('/')}\n    <!-- menu:end -->`],
  ['<!-- grow:start', '<!-- grow:end -->', `<!-- grow:start (filled in by scripts/build-pages.mjs from scripts/grow-cards.mjs) -->\n${growHead(false)}\n${wordsHead()}\n<style>${GROW_CSS}</style>\n<!-- grow:end -->`],
  ['<!-- country:start', '<!-- country:end -->', `<!-- country:start (filled in by scripts/build-pages.mjs) -->\n    ${COUNTRY}\n    <!-- country:end -->`],
  ['<!-- foot:start', '<!-- foot:end -->', `<!-- foot:start (filled in by scripts/build-pages.mjs) -->\n    ${footLists()}\n    <!-- foot:end -->`],
].reduce((text, [start, end, block]) => between(text, start, end, block) ?? text, home);
let nextHome = between(sameEverywhere, '<!-- on-in-noosa:start', STRIP_END, homeStrip({ today, data, nowMins: noosaMinutes(), weekTotal: week.total }));
if (nextHome === undefined) {
  console.log('home: no on-in-noosa markers in index.html, strip left out');
  nextHome = sameEverywhere;
}
const withIdeas = between(nextHome, '<!-- ideas:start', IDEAS_END, homeIdeas(ctx));
if (withIdeas === undefined) console.log('home: no ideas markers in index.html, ideas left out');
else if (guideRows.length) nextHome = withIdeas;
const withAround = between(nextHome, '<!-- around:start', '<!-- around:end -->', `<!-- around:start (filled in by scripts/build-pages.mjs, twice a day: don't edit between these two lines) -->\n${aroundStrip(ctx, { BUS, esc, addDays, fullDate, ferry: answers.ferry })}\n<!-- around:end -->`);
if (withAround === undefined) console.log('home: no around markers in index.html, bus and ferry left out');
else nextHome = withAround;
// From the day before New Year's Eve till 5am on the 1st, the visitor's browser swaps the top photo and its
// words for the night's own (js/new-year.js). Only in the page for the few weeks before.
const nyeHead =
  today >= addDays(NYE, -21) && today <= addDays(NYE, 1)
    ? `
<script type="application/json" id="nye-data">${JSON.stringify({ nye: NYE, shows: SHOWS.map(({ time, look }) => ({ time, look })) })}</script>
<script>
(function () {
  var t = Date.now() + 36e6 - Date.parse('${NYE}T00:00:00Z'), hero = document.getElementById('hero');
  if (t < -864e5 || t >= 29 * 36e5) return;
  hero.classList.add('nye');
  ['js/fireworks.js?v=${version('js/fireworks.js')}', 'js/new-year.js?v=${version('js/new-year.js')}'].forEach(function (src) {
    var s = document.createElement('script');
    s.src = src;
    s.async = false;
    s.onerror = function () { hero.classList.remove('nye'); };
    document.head.appendChild(s);
  });
})();
</script>
`
    : ' ';
nextHome = between(nextHome, '<!-- new-year:start', '<!-- new-year:end -->', `<!-- new-year:start (filled in by scripts/build-pages.mjs) -->${nyeHead}<!-- new-year:end -->`) ?? nextHome;
nextHome = own(nextHome);
// A script's own print goes in its address, so a changed one is never read from an old copy.
nextHome = nextHome.replace(/data-core="\w*"(?: data-langs="[^"]*")?/, `data-core="${version('js/lang-core.js')}" data-langs="${LANGS}"`);
nextHome = nextHome.replace(/(src|data-trip|data-touch)="(js\/[\w-]+\.js)(?:\?v=\w*)?"/g, (_, at, path) => `${at}="${path}?v=${version(path)}"`);
if (nextHome !== home) {
  writeFileSync(homeFile, nextHome);
  touchSitemap('/', today);
  changed.push('/');
}

console.log(`${today}: ${week.total} listings over ${DAYS_SHOWN} days, ${guides.length} guides. ${changed.length ? `Written: ${changed.join(' ')}` : 'Nothing changed.'}`);
for (const d of week.days) console.log(`  ${d.date} ${DAY_NAMES[weekday(d.date)].slice(0, 3)}: ${d.rows.length}`);
console.log(`  photos: ${photos.kept} copies in ${PIC_DIR}${photos.fresh ? `, ${photos.fresh} new` : ''}${photos.gone ? `, ${photos.gone} removed` : ''}`);
console.log(`  on the map: ${onMap.places} places`);
console.log(`  places with a page: ${answers.places}${answers.removed.length ? `, taken away: ${answers.removed.join(' ')}` : ''}`);
// The words each other language is read from, for the app and for js/lang.js (scripts/lang).
const langs = langPacks({ root: fileURLToPath(ROOT), places: placeRows, areas: areaRows, events: eventRows, bigEvents: bigRows, guides: guideRows, bigDays: bigDayRows });
console.log(`  languages: ${Object.keys(langs).join(', ')}`);
const dropped = eventRows.length - data.events.length;
if (dropped) console.log(`  left out as drink deals: ${dropped}`);

// The small photos themselves, once every page has said which it uses.
const pagesWritten = changed.filter((p) => !p.startsWith('-')).map((p) => new URL(`${p.slice(1)}index.html`, ROOT));
const small = await fetchOwn([...placeRows, ...bigRows], pagesWritten);
console.log(`  photos lent to places with none: ${lent}, of galleries' art: ${art}`);
console.log(`  small photos: ${small.kept} of our own in img/photos/, ${small.fresh} new, ${small.gone} removed`);
for (const f of small.failed) console.log(`  photo not fetched: ${f}`);

// The mid-size photos the app's Today and Explore cards load (scripts/app-tiles.mjs).
const tiles = await appTiles({ PHOTOS, ROOT, places: placeRows, bigEvents: bigRows, guides: guideRows, more: [PHOTOS + HERO['/long-weekend/']] });
console.log(`  app photo cards: ${tiles.kept} in img/tiles/, ${tiles.fresh} new, ${tiles.gone} removed`);
for (const f of tiles.failed) console.log(`  app photo not made: ${f}`);

// For the workflow: the pages that changed, so it can tell search engines once they're published.
// (A page taken away is listed as "-/ideas/name/" above; its address is told too, so they drop it.)
if (process.env.CHANGED_FILE) writeFileSync(process.env.CHANGED_FILE, changed.map((p) => p.replace(/^-/, '')).join('\n'));
