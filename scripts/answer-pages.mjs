// The pages that answer "what is there to do in Noosa", "where should we eat" and "where
// should we go": four lists and a page for each place, all from the app's own listings.
// scripts/build-pages.mjs calls `answerPages` with what it has already read from Supabase
// and with its own helpers, so the two files share one set of rules.
//
// It writes:
//   things-to-do/     tours, time on the water, rainy-day ideas, markets, with the kids
//   where-to-eat/     restaurants, cafes, bars and pubs by area, with their own hours
//   beaches/          every beach, patrolled ones first, in the app's own safety words
//   walks/            walks and lookouts by area
//   places/           every place that has a page, by kind
//   places/<id>/      one page a place: photos, hours, bookings, what's on there, how to get there
//   ferry-times/      the Noosa Ferry's own timetable for today, tomorrow and the days after
//   dog-friendly/     the places tagged `dogs` in the app, in their own words
// and takes away the page of a place that is no longer published. The four lists, the two
// single-question pages and the places list have a photo across the top (HERO in
// build-pages.mjs); a place's own page is a plain column.
//
// Rules, on top of the ones at the head of build-pages.mjs:
// - A place only gets a page when it has a photo of our own that these pages may show
//   (`photoFits`). A place on Google's photos alone is listed by name with a link to its
//   own website, and nothing more.
// - Hours are the venue's own (`hours`, `special_hours`, `meal_times`). "Till late" stays
//   "till late": our own guess at when that is (`late_close`) is never shown.
// - Prices are our own $ signs, compared with places of the same kind. No drink prices or deals.
// - Swimming: the app's own three notes, word for word (noosa: src/app/place/[id].tsx,
//   SWIM_NOTES). Never "safe", and nothing here invites a swim where there are no lifeguards.
// - Words about a place are its own `blurb` and `description`, which are checked against the
//   venue's own site. Nothing is added to them here.
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const EAT = ['restaurants', 'cafes', 'bars'];
const CAMPAIGN = 'guide_web';

// The find box on /places/: type a name, a street or a town and the lists narrow to it.
const FIND_SCRIPT = `<script>
(function () {
  var box = document.getElementById('find');
  if (!box) return;
  var none = document.getElementById('find-none');
  var plain = function (s) { return s.toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim(); };
  var groups = [].map.call(document.querySelectorAll('.content section'), function (sec) {
    return { sec: sec, rows: [].map.call(sec.querySelectorAll('.cols li'), function (li) { return { li: li, text: ' ' + plain(li.textContent) }; }) };
  }).filter(function (g) { return g.rows.length; });
  var run = function () {
    var words = plain(box.value).split(' ').filter(Boolean);
    var on = words.length > 0, found = 0;
    document.body.classList.toggle('finding', on);
    groups.forEach(function (g) {
      var here = 0;
      g.rows.forEach(function (r) {
        var hit = words.every(function (w) { return r.text.indexOf(' ' + w) >= 0; });
        r.li.classList.toggle('none', on && !hit);
        if (hit) here++;
      });
      g.sec.classList.toggle('none', on && here === 0);
      found += here;
    });
    none.hidden = !on || found > 0;
  };
  box.addEventListener('input', run);
  box.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); box.blur(); } });
  run();
})();
</script>
`;

// On the ferry page, on the day a list is for: the next ferry from each stop is marked and the ones
// before it fade. Noosa keeps the one clock all year (UTC+10).
const FERRY_SCRIPT = `<script>
(function () {
  var now = new Date(Date.now() + 36e6);
  var day = now.toISOString().slice(0, 10);
  var mins = now.getUTCHours() * 60 + now.getUTCMinutes();
  [].forEach.call(document.querySelectorAll('section[data-day="' + day + '"]'), function (sec) {
    var any = false;
    [].forEach.call(sec.querySelectorAll('.ft li:not(.arr) .times'), function (row) {
      var next;
      [].forEach.call(row.querySelectorAll('time[data-m]'), function (t) {
        if (+t.getAttribute('data-m') < mins) t.className = 'gone';
        else if (!next) { next = t; t.className = 'next'; t.setAttribute('aria-label', t.textContent + ', the next ferry'); any = true; }
      });
    });
    var note = sec.querySelector('.ft-now');
    if (note && any) note.hidden = false;
  });
})();
</script>
`;

// The areas in the order a visitor meets them, and what to call the far ones.
const AREA_ORDER = ['noosa-heads', 'noosaville', 'sunshine-beach', 'peregian', 'tewantin', 'north-shore', 'everglades', 'hinterland', 'coolum'];

const ONE_OF = { restaurants: 'Restaurant', cafes: 'Cafe', bars: 'Bar', beaches: 'Beach', walks: 'Walk', stays: 'Stay' };
const PRICE_WORDS = ['', 'cheaper than most', 'usual prices', 'pricier than most', 'top end'];

// The app's own notes, word for word.
const SWIM_NOTES = {
  patrolled: { title: 'Patrolled beach', text: 'Swim between the red and yellow flags, while the lifeguards are on.' },
  seasonal: { title: 'Lifeguards in season only', text: 'Swim between the flags when they’re up. With no lifeguards on, swimming isn’t advised.' },
  none: { title: 'No lifeguards here', text: 'Swimming isn’t advised.' },
};
const BEACHSAFE = 'https://beachsafe.org.au';

// Things to do, sorted into what people ask for. The first rule that fits a place takes it.
const TO_DO = [
  { id: 'markets', name: 'Markets', fits: (p) => p.kind === 'Market' },
  { id: 'games', name: 'Golf and games', fits: (p) => /golf|bowls/i.test(p.kind ?? '') },
  { id: 'kids', name: 'With the kids', fits: (p) => /playground|play park|water park|family|farmyard/i.test(p.kind ?? '') },
  { id: 'slow', name: 'Spas, yoga and slowing down', fits: (p) => /spa\b|yoga|pilates|bathhouse/i.test(p.kind ?? '') },
  { id: 'arts', name: 'Galleries, shows and the cinema', fits: (p) => /gallery|arts centre|cinema|theatre|bookshop|cooking class/i.test(p.kind ?? '') },
  { id: 'water', name: 'On the water', fits: (p) => /boat|kayak|paddle|fishing|surf|cruise|ferry|whale|lake|jet ski|efoil|pontoon/i.test(p.kind ?? '') },
  { id: 'bikes', name: 'On two wheels', fits: (p) => /bike/i.test(p.kind ?? '') },
  { id: 'tours', name: 'Tours and day trips', fits: (p) => /tour|day trip|welcome to country/i.test(p.kind ?? '') },
  { id: 'adventure', name: 'Up high and out bush', fits: (p) => (p.tags ?? []).includes('adventure') },
  { id: 'more', name: 'More to do', fits: () => true },
];
// The order they go on the page.
const TO_DO_ORDER = ['water', 'bikes', 'adventure', 'tours', 'kids', 'arts', 'slow', 'games', 'markets', 'more'];
// Under a roof, for a wet day. Open-air bathhouses and yoga in the park are left out.
const INDOORS = /gallery|arts centre|cinema|theatre|bookshop|cooking class|day spa|pilates studio|public pools/i;

// schema.org's name for each kind of place.
function schemaType(place) {
  const kind = place.kind ?? '';
  if (place.category === 'restaurants') return 'Restaurant';
  if (place.category === 'cafes') return /bakery/i.test(kind) ? 'Bakery' : 'CafeOrCoffeeShop';
  if (place.category === 'bars') return /brewery/i.test(kind) ? 'Brewery' : 'BarOrPub';
  if (place.category === 'beaches') return 'Beach';
  if (place.category === 'stays') return /hostel|backpackers/i.test(kind) ? 'Hostel' : /camping/i.test(kind) ? 'Campground' : /resort/i.test(kind) ? 'Resort' : 'LodgingBusiness';
  if (/cinema/i.test(kind)) return 'MovieTheater';
  if (/theatre/i.test(kind)) return 'PerformingArtsTheater';
  if (/gallery/i.test(kind)) return 'ArtGallery';
  if (/day spa/i.test(kind)) return 'DaySpa';
  if (/golf course/i.test(kind)) return 'GolfCourse';
  if (/playground/i.test(kind)) return 'Playground';
  return 'TouristAttraction';
}

const CSS = `
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .jump { display: flex; flex-wrap: wrap; gap: 8px; margin: 24px 0 0; padding: 0; list-style: none; }
  .jump a { min-height: 44px; display: inline-flex; align-items: center; padding: 0 18px; border-radius: 999px; border: 1px solid var(--border); color: var(--ink-soft); font-size: 15px; font-weight: 500; text-decoration: none; }
  .jump a:hover { border-color: var(--ink); color: var(--ink); }
  .pl { display: grid; grid-template-columns: minmax(0, 1fr) 104px; column-gap: 16px; padding: 18px 0; border-top: 1px solid var(--hairline); }
  .pl:first-child { border-top: 0; }
  .pl.nopic { grid-template-columns: minmax(0, 1fr); }
  .pl h3 a { color: var(--ink); text-decoration: none; }
  .pl h3 a:hover { text-decoration: underline; }
  .pl .hours { margin: 6px 0 0; font-size: 14px; color: var(--ink-soft); }
  .pl .tag { margin-left: 2px; vertical-align: 1px; }
  .tag.quiet { background: var(--bg); color: var(--muted); }
  .more { margin: 12px 0 0; font-size: 15px; font-weight: 600; }
  .content:not(.flow) h2 + .count { margin: -8px 0 14px; white-space: normal; }
  .content:not(.flow) .tag { display: inline-flex; padding: 3px 10px; background: var(--tint); color: var(--laguna); font-size: 13px; }
  /* The ferry's times: a stop a line, every departure beside it. */
  .way-h { margin: 22px 0 10px; font-size: 16px; font-weight: 600; letter-spacing: -0.01em; }
  .ft { margin: 0; padding: 4px 20px; background: var(--surface); border-radius: 18px; list-style: none; }
  .ft li { display: grid; grid-template-columns: 148px minmax(0, 1fr); gap: 6px 16px; align-items: baseline; padding: 13px 0; border-top: 1px solid var(--hairline); }
  .ft li:first-child { border-top: 0; }
  .ft-s { font-size: 15px; font-weight: 600; }
  .ft-s small { display: block; font-size: 13px; font-weight: 400; color: var(--muted); }
  .ft-s .kind { font-weight: 400; color: var(--muted); }
  .content:not(.flow) .ft-now { margin: 0 0 14px; white-space: normal; }
  .ft .times { display: flex; flex-wrap: wrap; gap: 4px 2px; margin-left: -9px; font-variant-numeric: tabular-nums; }
  .ft time { padding: 3px 9px; border-radius: 999px; font-size: 14.5px; color: var(--ink-soft); white-space: nowrap; }
  .ft .arr time { color: var(--muted); }
  .ft time.gone { color: var(--muted); opacity: 0.55; }
  .ft time.next { background: var(--ink); color: #fff; font-weight: 600; }
  .ft-days dt { white-space: nowrap; }
  @media (max-width: 560px) {
    .ft { padding: 2px 16px; }
    .ft li { grid-template-columns: minmax(0, 1fr); }
    .ft-s small { display: inline; margin-left: 6px; }
  }
  /* The find box on the places list: only with scripts on, as it filters the list in the browser. */
  .find { display: none; }
  .js .find { position: relative; display: flex; align-items: center; max-width: 420px; margin-top: 22px; color: var(--muted); }
  .find svg { position: absolute; left: 18px; pointer-events: none; }
  .find input { width: 100%; min-height: 50px; padding: 0 20px 0 46px; border: 1px solid var(--border); border-radius: 999px; background: var(--surface); color: var(--ink); font: inherit; font-size: 16px; -webkit-appearance: none; appearance: none; transition: border-color 0.2s ease; }
  .find input::placeholder { color: var(--muted); }
  .find input:focus { outline: none; border-color: var(--ink); }
  .content:not(.flow) #find-none, #find-none { margin-top: 14px; white-space: normal; }
  .finding section.none, .finding .cols li.none { display: none; }
  .finding .rv { opacity: 1; transform: none; }
  .intro .jump { margin-top: 20px; }
  .intro .note { max-width: 42em; margin-top: 16px; }
  @media (min-width: 1000px) { .railed .intro .jump { display: none; } }
  .meta { margin: 10px 0 0; font-size: 18px; color: var(--ink-soft); }
  .chips { display: flex; flex-wrap: wrap; gap: 8px; margin: 14px 0 0; }
  .gallery { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin: 28px 0 0; }
  .gallery.two { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .gallery.one { grid-template-columns: minmax(0, 400px); }
  .gallery figure { margin: 0; }
  .gallery img { display: block; width: 100%; height: auto; aspect-ratio: 4 / 3; object-fit: cover; border-radius: 14px; background: var(--tint); color: transparent; font-size: 0; }
  .gallery.one img { aspect-ratio: 3 / 2; }
  .gallery figcaption { margin: 6px 0 0; font-size: 12px; line-height: 1.4; color: var(--muted); }
  .about { margin: 24px 0 0; font-size: 17px; color: var(--ink-soft); }
  .acts { display: flex; flex-wrap: wrap; gap: 10px; margin: 24px 0 0; }
  .btn.line { background: transparent; color: var(--ink); border: 1px solid var(--ink); }
  .btn.line:hover { background: var(--ink); color: #fff; }
  .note { margin: 14px 0 0; padding: 16px 20px; background: var(--tint); border-radius: 16px; font-size: 15px; color: var(--ink-soft); }
  .note strong { display: block; color: var(--ink); }
  .steps { margin: 14px 0 0; padding: 4px 20px 4px 40px; background: var(--surface); border-radius: 20px; font-size: 15px; color: var(--ink-soft); }
  .steps li { padding: 12px 0; border-top: 1px solid var(--hairline); }
  .steps li:first-child { border-top: 0; }
  .steps strong { color: var(--ink); }
  .cols { columns: 2; column-gap: 32px; }
  .cols li { break-inside: avoid; }
  @media (max-width: 700px) {
    .pl { grid-template-columns: minmax(0, 1fr) 80px; column-gap: 14px; padding: 16px 0; }
    .pl .thumb { width: 80px; height: 80px; border-radius: 12px; }
    .meta { font-size: 16px; }
    .gallery { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .gallery figure:nth-child(n+3) { display: none; }
    .gallery.one { grid-template-columns: minmax(0, 1fr); }
    .about { font-size: 16px; }
    .cols { columns: 1; }
  }
`;

/**
 * Builds and saves every page. `ctx` is { today, data, built } as build-pages.mjs has it;
 * `h` is its helpers. Returns how many pages there are now.
 */
export function answerPages(ctx, h) {
  const { today, data, built } = ctx;
  const { esc, safeUrl, list } = h;
  const places = [...data.places.values()].filter((p) => p.published !== false);
  const areaName = (id) => data.areas.get(id)?.name ?? '';
  /** "in Noosaville", "in the hinterland", "on the North Shore" */
  const inWords = (id) => ({ everglades: 'in the Everglades', hinterland: 'in the hinterland', 'north-shore': 'on the North Shore' })[id] ?? `in ${areaName(id)}`;
  const areaRank = (id) => {
    const at = AREA_ORDER.indexOf(id);
    return at < 0 ? AREA_ORDER.length : at;
  };

  // ---------------------------------------------------------------- photos

  /** A place's photos that these pages may show, in its own order (its best first). */
  const photosOf = (place) => (place.owned_photos ?? []).filter(h.photoFits);
  const creditWords = (credit) => {
    const words = String(credit ?? '').trim();
    if (!words) return undefined;
    return /^courtesy of /i.test(words) ? `Photo c${words.slice(1)}` : /^photo/i.test(words) ? words : `Photo: ${words}`;
  };

  // ---------------------------------------------------------------- which places get a page

  const pages = new Map(places.filter((p) => /^[a-z0-9-]+$/.test(p.id) && h.photoFor(p)).map((p) => [p.id, p]));
  const pathOf = (place) => (pages.has(place.id) ? `/places/${place.id}/` : undefined);
  /** With a page first, then the app's own order. */
  const pagesFirst = (rows) => [...rows].sort((a, b) => Number(pages.has(b.id)) - Number(pages.has(a.id)) || (a.sort ?? 0) - (b.sort ?? 0));

  // ---------------------------------------------------------------- hours in words

  const LONG = h.DAY_NAMES;
  const SHORT = LONG.map((d) => d.slice(0, 3));
  const MON_FIRST = [1, 2, 3, 4, 5, 6, 0];

  /** A week of the venue's own hours, Sunday first, each day in words ("7am to 3pm", "Closed"). */
  function weekWords(hours) {
    if (!hours || !/\d/.test(hours)) return undefined;
    const week = Array(7).fill(undefined);
    for (const part of hours.split(';')) {
      const m = /^\s*([A-Za-z]+)(?:\s*[-–]\s*([A-Za-z]+))?\s+(.+)$/.exec(part);
      if (!m) return undefined;
      const days = h.daysOf(m[1], m[2]);
      if (!days) return undefined;
      const words = /^closed$/i.test(m[3].trim()) ? 'Closed' : h.hoursWords(m[3]);
      if (!words) return undefined;
      for (const d of days) week[d] = words;
    }
    return week.map((w) => w ?? 'Closed');
  }

  /** "Monday to Friday", "Saturday and Sunday", "Every day": the days that share the same hours. */
  function daysWords(days, names) {
    if (days.length === 7) return 'Every day';
    const at = days.map((d) => MON_FIRST.indexOf(d)).sort((a, b) => a - b);
    // A run can wrap round the week's end: Friday to Monday.
    const gaps = at.filter((p, i) => (at[(i + 1) % at.length] - p + 7) % 7 !== 1);
    if (at.length >= 3 && gaps.length === 1) {
      const last = gaps[0];
      const first = at[(at.indexOf(last) + 1) % at.length];
      return `${names[MON_FIRST[first]]} to ${names[MON_FIRST[last]]}`;
    }
    return list(at.map((p) => names[MON_FIRST[p]]));
  }

  /** [{ days: "Monday to Friday", words: "7am to 3pm" }], open days first in week order, then the shut ones. */
  function hoursLines(hours, names = LONG) {
    const week = weekWords(hours);
    if (!week) return undefined;
    const groups = new Map();
    for (const d of MON_FIRST) groups.set(week[d], [...(groups.get(week[d]) ?? []), d]);
    const lines = [...groups].map(([words, days]) => ({ days: daysWords(days, names), words }));
    return [...lines.filter((l) => l.words !== 'Closed'), ...lines.filter((l) => l.words === 'Closed')];
  }

  /** One line for a list: "Open Mon to Fri 7am to 3pm; Sat and Sun 8am to 2pm". */
  function hoursShort(place) {
    const hours = (place.hours ?? '').trim();
    if (!hours) return undefined;
    if (!/\d/.test(hours)) return /^see timetable$/i.test(hours) ? undefined : hours;
    const lines = hoursLines(hours, SHORT)?.filter((l) => l.words !== 'Closed');
    if (!lines?.length || lines.length > 3) return undefined;
    return `Open ${lines.map((l) => `${l.days === 'Every day' ? 'every day' : l.days} ${l.words}`).join('; ')}`;
  }

  /** The venue's own changed days in the next 30: [{ label, words }]. */
  function holidayLines(place) {
    const until = h.addDays(today, 30);
    const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s ?? '');
    const out = [];
    for (const [key, value] of Object.entries(place.special_hours ?? {})) {
      const [from, to = from] = key.split('/');
      if (!isDate(from) || !isDate(to) || to < today || from > until) continue;
      const words = /^closed$/i.test(String(value).trim()) ? 'Closed' : h.hoursWords(value);
      if (!words) continue;
      out.push({ from, label: from === to ? h.dayAndDate(from) : h.dateSpan(from, to), words });
    }
    return out.sort((a, b) => a.from.localeCompare(b.from));
  }

  /** schema.org opening hours, from the days that have a real finish time. */
  function hoursSpec(hours) {
    if (!hours || !/\d/.test(hours)) return [];
    const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const hhmm = (mins) => `${String(Math.floor((mins % 1440) / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
    const spec = [];
    for (const part of hours.split(';')) {
      const m = /^\s*([A-Za-z]+)(?:\s*[-–]\s*([A-Za-z]+))?\s+(.+)$/.exec(part);
      const days = m ? h.daysOf(m[1], m[2]) : undefined;
      if (!days || /^closed$/i.test(m[3].trim())) continue;
      for (const range of m[3].split('&')) {
        const [a, b] = range.trim().split(/[-–]/);
        const opens = a ? h.minutesOf(a) : undefined;
        const closes = b ? h.minutesOf(b) : undefined;
        if (opens === undefined || closes === undefined) continue;
        spec.push({ '@type': 'OpeningHoursSpecification', dayOfWeek: days.map((d) => DAY[d]), opens: hhmm(opens), closes: hhmm(closes) });
      }
    }
    return spec;
  }

  // ---------------------------------------------------------------- words about a place

  const whatOf = (place) => place.cuisine ?? place.kind ?? ONE_OF[place.category];
  const priceOf = (place) => (place.price_level >= 1 && place.price_level <= 4 ? '$'.repeat(place.price_level) : undefined);
  const whereOf = (place) => h.whereOf(place, data.areas);
  /** "Modern Australian · $$$$ · Hastings St, Noosa Heads" */
  function metaOf(place) {
    const price = priceOf(place);
    return [
      whatOf(place) ? esc(whatOf(place)) : '',
      price ? `<span title="${esc(PRICE_WORDS[place.price_level])}">${price}<span class="sr"> (${esc(PRICE_WORDS[place.price_level])})</span></span>` : '',
      esc(whereOf(place)),
    ]
      .filter(Boolean)
      .join(' · ');
  }
  /** A place's name as a link: to its page here, else to its own website. */
  function nameLink(place) {
    const path = pathOf(place);
    if (path) return `<a href="${path}">${esc(place.name)}</a>`;
    const site = safeUrl(place.website);
    return site ? `<a href="${esc(h.venueLink(site, place.id, CAMPAIGN))}" rel="noopener">${esc(place.name)}</a>` : esc(place.name);
  }
  const names = (rows) => list(rows.map(nameLink));

  /** One place in a list. `tag` is a small label after the name, `hours` adds its hours line. */
  function placeRow(place, { tag, hours = false, quiet = false, more } = {}) {
    const photo = pages.has(place.id) ? h.photoFor(place) : undefined;
    const open = hours ? hoursShort(place) : undefined;
    const book = hours ? safeUrl(place.booking_url) : undefined;
    const facts = [open ? esc(open) : '', book ? `<a href="${esc(book)}" rel="noopener">Book online</a>` : ''].filter(Boolean);
    return `      <li class="pl${photo ? '' : ' nopic'}">
        <div class="what">
          <h3>${nameLink(place)}${tag ? ` <span class="tag${quiet ? ' quiet' : ''}">${esc(tag)}</span>` : ''}</h3>
          <p class="where">${metaOf(place)}</p>${place.blurb ? `\n          <p class="blurb">${esc(place.blurb)}</p>` : ''}${facts.length ? `\n          <p class="hours">${facts.join(' <span class="kind" aria-hidden="true">·</span> ')}</p>` : ''}${more ? `\n          <p class="hours">${esc(more)}</p>` : ''}${photo?.credit ? `\n          <p class="credit">${esc(photo.credit)}</p>` : ''}
        </div>${
          photo
            ? `\n        <img class="thumb" src="${esc(photo.small)}" srcset="${esc(photo.small)} 1x, ${esc(photo.sharp)} 2x" alt="${esc(photo.alt)}" width="104" height="104" loading="lazy" decoding="async"${photo.position ? ` style="object-position: ${esc(photo.position)}"` : ''}>`
            : ''
        }
      </li>`;
  }
  const placeCard = (rows, options) => `    <ul class="card">\n${rows.map((p) => placeRow(p, typeof options === 'function' ? options(p) : options)).join('\n')}\n    </ul>`;
  const jump = (links) => `  <ul class="jump" aria-label="On this page">\n${links.map(([name, id]) => `    <li><a href="#${id}">${esc(name)}</a></li>`).join('\n')}\n  </ul>`;
  const section = (id, heading, inner, count, short) => `  <section id="${id}"${short ? ` data-toc="${esc(short)}"` : ''} aria-labelledby="h-${id}">
    <h2 id="h-${id}">${esc(heading)}</h2>${count ? `\n    <p class="count">${esc(count)}</p>` : ''}
${inner}
  </section>`;
  const HOW = `  <section aria-labelledby="h-how">
    <h2 id="h-how">Where this comes from</h2>
    <p class="text">These are the Noosa App's own listings, picked by two locals. Hours and what a place offers come from its own website, or from Queensland Parks' and Noosa Council's pages for beaches, walks and parks, never from Google. Listings are free. <a href="/how-we-check/">How we check</a>.</p>
  </section>`;

  /** A page's list for search engines: the places on it that have a page of their own. */
  const itemList = (path, rows) => {
    const withPage = rows.filter((p) => pages.has(p.id));
    return {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      '@id': `${h.SITE}${path}#list`,
      numberOfItems: withPage.length,
      itemListElement: withPage.map((p, i) => ({ '@type': 'ListItem', position: i + 1, name: p.name, url: `${h.SITE}/places/${p.id}/` })),
    };
  };
  const ldScript = (ld) => `\n<script type="application/ld+json">\n${JSON.stringify(ld, null, 2).replace(/</g, '\\u003c')}\n</script>`;

  /** A whole page, through build-pages.mjs's own frame. */
  // A list page gives `head` and `intro` and gets the photo across the top, like the pages in
  // build-pages.mjs (its photo is in HERO there); a place's own page comes whole, in a plain column.
  const page = ({ path, title, description, name, crumbs = [], type = 'CollectionPage', head, intro = '', main, ld, script = '' }) =>
    head
      ? h.frame({
          path,
          title,
          description,
          name,
          crumbs,
          type,
          modified: today,
          built,
          css: CSS,
          hero: { photo: data.heroes.get(path), pills: head.back ? [h.backPill(...head.back)] : [], h1: head.h1, sub: head.sub },
          intro,
          rail: 'toc',
          content: `${main}${ld ? ldScript(ld) : ''}`,
          script,
        })
      : h.frame({ path, title, description, name, crumbs, type, modified: today, built, css: CSS, main: `${main}${ld ? ldScript(ld) : ''}` });

  const written = [];
  const put = (path, html) => {
    h.save(path, html, today);
    written.push(path);
  };

  // ---------------------------------------------------------------- where to eat

  function eatPage() {
    const path = '/where-to-eat/';
    const all = places.filter((p) => EAT.includes(p.category));
    const kindRank = (p) => EAT.indexOf(p.category);
    const areas = [...new Set(all.map((p) => p.area))].sort((a, b) => areaRank(a) - areaRank(b));
    const inArea = (id) => [...all.filter((p) => p.area === id)].sort((a, b) => Number(pages.has(b.id)) - Number(pages.has(a.id)) || kindRank(a) - kindRank(b) || (a.sort ?? 0) - (b.sort ?? 0));
    const n = (cat) => all.filter((p) => p.category === cat).length;
    const tagged = (tag) => pagesFirst(all.filter((p) => (p.tags ?? []).includes(tag)));
    const quick = [
      ['On the water', 'Places with a water view', tagged('water-view')],
      ['Breakfast', 'Places with their own breakfast hours', pagesFirst(all.filter((p) => p.meal_times?.breakfast))],
      ['Book online', 'Places that take bookings online', pagesFirst(all.filter((p) => safeUrl(p.booking_url)))],
      ['With the dog', 'Places that welcome dogs, in their own words', tagged('dogs')],
    ].filter(([, , rows]) => rows.length > 0);

    const head = { h1: `Where to eat in Noosa`, sub: `${n('restaurants')} restaurants, ${n('cafes')} cafes and ${n('bars')} bars and pubs, by area` };
    const intro = `${h.updatedLine(today)}
  <p class="lead">Every place to eat and drink in the Noosa App, from Hastings Street to the hinterland pubs, with its own opening hours and a booking link where it takes bookings online. Two locals picked them, and listings are free.</p>
  <p class="lead">The $ signs are ours, against places of the same kind: $ is cheaper than most, $$$$ is top end.</p>

${jump(areas.map((id) => [areaName(id), `in-${id}`]))}`;

    const main = `${areas
  .map((id) => {
    const rows = inArea(id);
    return section(`in-${id}`, `Where to eat ${inWords(id)}`, placeCard(rows, { hours: true }), `${rows.length} ${rows.length === 1 ? 'place' : 'places'}`, areaName(id));
  })
  .join('\n\n')}

  <section id="quick" aria-labelledby="h-quick">
    <h2 id="h-quick">Quick answers</h2>
    <dl class="facts">
${quick.map(([dt, , rows]) => `      <div><dt>${esc(dt)}</dt><dd>${names(rows)}.</dd></div>`).join('\n')}
    </dl>
    <p class="text">Hours change over the holidays. Each place's page has its holiday hours where the venue has posted them, and <a href="/christmas-day/">what's open on Christmas Day</a> has its own page.</p>
  </section>

${HOW}

${h.appCard(
  'See what’s open right now',
  'The Noosa App puts the places that are open now first, shows what’s on tonight and books a table in a couple of taps. Free, no account.',
  'iPhone and iPad only for now. On Android, this page has the full list.',
)}`;

    put(
      path,
      page({
        path,
        title: 'Where to eat in Noosa: restaurants, cafes and bars',
        description: `${all.length} restaurants, cafes, bars and pubs across Noosa Heads, Noosaville, Sunshine Beach, Peregian and the hinterland, each with its own opening hours and a booking link. From the Noosa App, picked by locals.`,
        name: 'Where to eat in Noosa',
        head,
        intro,
        main,
        ld: itemList(path, areas.flatMap(inArea)),
      }),
    );
  }

  // ---------------------------------------------------------------- beaches

  function beachesPage() {
    const path = '/beaches/';
    const all = places.filter((p) => p.category === 'beaches');
    const by = (patrol) => pagesFirst(all.filter((p) => p.patrol === patrol));
    const flagged = [...by('patrolled'), ...by('seasonal')];
    const rest = pagesFirst(all.filter((p) => p.patrol !== 'patrolled' && p.patrol !== 'seasonal'));
    const dogs = pagesFirst(all.filter((p) => (p.tags ?? []).includes('dogs') || /dog/i.test(p.kind ?? '')));
    const tagOf = (p) => (p.patrol ? { tag: SWIM_NOTES[p.patrol].title, quiet: p.patrol !== 'patrolled' } : {});
    const lead = [
      by('patrolled').length ? `${list(by('patrolled').map((p) => p.name))} ${by('patrolled').length === 1 ? 'is a patrolled beach' : 'are the patrolled beaches'}.` : '',
      by('seasonal').length ? `${list(by('seasonal').map((p) => p.name))} ${by('seasonal').length === 1 ? 'has' : 'have'} lifeguards in season only.` : '',
      rest.length ? `The other ${rest.length} here have no lifeguards.` : '',
    ]
      .filter(Boolean)
      .join(' ');

    const head = { back: ['Things to do in Noosa', '/things-to-do/'], h1: `Noosa's beaches`, sub: `${all.length} beaches and bays, patrolled ones first` };
    const intro = `${h.updatedLine(today)}
  <p class="lead">${esc(lead)}</p>
  <div class="note"><strong>Before you swim</strong>${SWIM_NOTES.patrolled.text} With no lifeguards on, swimming isn’t advised. <a href="${BEACHSAFE}" rel="noopener">Check today's conditions on Beachsafe</a>.</div>

${jump([['With lifeguards', 'patrolled'], ['No lifeguards', 'unpatrolled'], ...(dogs.length ? [['With the dog', 'dogs']] : [])])}`;

    const main = `${section('patrolled', 'Beaches with lifeguards', placeCard(flagged, tagOf), 'Swim between the red and yellow flags, while the lifeguards are on.', 'With lifeguards')}

${section('unpatrolled', 'Beaches and bays with no lifeguards', placeCard(rest, tagOf), 'For a walk, the view or the surf. Swimming isn’t advised.', 'No lifeguards')}
${
  dogs.length
    ? `
  <section id="dogs" data-toc="With the dog" aria-labelledby="h-dogs">
    <h2 id="h-dogs">Beaches with the dog</h2>
    <p class="text">${names(dogs)} ${dogs.length === 1 ? 'has a dog area' : 'have dog areas'} on Noosa Council's list. Each one's page says which part. Dogs aren't allowed in the national park or between the flags.</p>
  </section>
`
    : ''
}
${HOW}

${h.appCard(
  'Today’s tide, surf and water temperature',
  'The Noosa App shows the tide, the surf, the water temperature and the sunset for today beside every beach. Free, no account.',
  'iPhone and iPad only for now. On Android, this page has the full list.',
)}`;

    put(
      path,
      page({
        path,
        title: 'Noosa beaches: patrolled beaches, bays and dog areas',
        description: `${all.length} beaches and bays around Noosa, from Main Beach to Peregian and the national park. Which have lifeguards, what each is like and where dogs can go. From the Noosa App, picked by locals.`,
        name: "Noosa's beaches",
        crumbs: [['Things to do in Noosa', '/things-to-do/']],
        head,
        intro,
        main,
        ld: itemList(path, [...flagged, ...rest]),
      }),
    );
  }

  // ---------------------------------------------------------------- walks

  function walksPage() {
    const path = '/walks/';
    const all = places.filter((p) => p.category === 'walks');
    const areas = [...new Set(all.map((p) => p.area))].sort((a, b) => areaRank(a) - areaRank(b));
    const inArea = (id) => pagesFirst(all.filter((p) => p.area === id));

    const head = { back: ['Things to do in Noosa', '/things-to-do/'], h1: `Walks and lookouts in Noosa`, sub: `${all.length} walks, lookouts and bush tracks, by area` };
    const intro = `${h.updatedLine(today)}
  <p class="lead">From the Coastal Walk in Noosa National Park to the hinterland's summit climbs and the great walks that take days. Distances, times and track notes come from Queensland Parks' and Noosa Council's own pages.</p>
  <p class="lead">Queensland Parks closes tracks after heavy rain, so check its park alerts before a longer walk. Dogs aren't allowed in national parks.</p>

${jump(areas.map((id) => [areaName(id), `in-${id}`]))}`;

    const main = `${areas
  .map((id) => {
    const rows = inArea(id);
    return section(`in-${id}`, `Walks and lookouts ${inWords(id)}`, placeCard(rows, (p) => (p.kind && p.kind !== 'Walk' ? { tag: p.kind, quiet: true } : {})), `${rows.length} ${rows.length === 1 ? 'place' : 'places'}`, areaName(id));
  })
  .join('\n\n')}

${HOW}

${h.appCard(
  'The track on a map, in your pocket',
  'The Noosa App draws each walk’s track on the map, with the stops along it and today’s sunrise and sunset. Free, no account.',
  'iPhone and iPad only for now. On Android, this page has the full list.',
)}`;

    put(
      path,
      page({
        path,
        title: 'Noosa walks and lookouts: the Coastal Walk and more',
        description: `${all.length} walks, lookouts and bush tracks in and around Noosa, by area, from the Coastal Walk to Mount Tinbeerwah and the great walks. What each is like and where it starts. From the Noosa App.`,
        name: 'Walks and lookouts in Noosa',
        crumbs: [['Things to do in Noosa', '/things-to-do/']],
        head,
        intro,
        main,
        ld: itemList(path, areas.flatMap(inArea)),
      }),
    );
  }

  // ---------------------------------------------------------------- things to do

  function toDoPage() {
    const path = '/things-to-do/';
    const all = places.filter((p) => p.category === 'things-to-do' || p.category === 'whats-on');
    const groups = new Map(TO_DO.map((g) => [g.id, []]));
    for (const place of all) groups.get(TO_DO.find((g) => g.fits(place)).id).push(place);
    const shown = TO_DO_ORDER.map((id) => ({ ...TO_DO.find((g) => g.id === id), rows: pagesFirst(groups.get(id)) })).filter((g) => g.rows.length > 0);
    const flagsFirst = (p) => (p.patrol === 'patrolled' ? 0 : p.patrol === 'seasonal' ? 1 : 2);
    const beaches = pagesFirst(places.filter((p) => p.category === 'beaches')).sort((a, b) => flagsFirst(a) - flagsFirst(b));
    const walks = pagesFirst(places.filter((p) => p.category === 'walks'));
    const everything = places.filter((p) => !EAT.includes(p.category) && p.category !== 'stays');
    const tagged = (...tags) => pagesFirst(everything.filter((p) => tags.some((t) => (p.tags ?? []).includes(t))));
    const quick = [
      ['When it rains', pagesFirst(all.filter((p) => INDOORS.test(p.kind ?? '')))],
      ['With kids', tagged('family', 'kids')],
      ['For an adventure', tagged('adventure')],
      ['With the dog', tagged('dogs')],
    ].filter(([, rows]) => rows.length > 0);
    const fest = h.festivals(data.bigEvents, today, h.addDays(today, 6));
    const big = [...fest.on, ...fest.next].slice(0, 5);
    const bigLine = (e) => {
      const site = safeUrl(e.website);
      return `      <li><strong>${site ? `<a href="${esc(site)}" rel="noopener">${esc(e.name)}</a>` : esc(e.name)}</strong>, ${esc(h.dateSpan(e.starts_on, e.ends_on))}.</li>`;
    };
    const total = everything.length;

    const head = { h1: `Things to do in Noosa`, sub: `${total} beaches, walks, tours and days out, picked by locals` };
    const intro = `${h.updatedLine(today)}
  <p class="lead">Everything to do in the Noosa App that isn't a meal: the beaches and the national park, time on the river, tours and day trips, what to do with kids and where to go when it rains. Each one is checked against the operator's own website.</p>
  <p class="lead">Looking for a gig, a market or trivia? <a href="/whats-on/">What's on in Noosa this week</a> is rebuilt every morning. Hungry? <a href="/where-to-eat/">Where to eat in Noosa</a>.</p>

${jump([['Beaches', 'beaches'], ['Walks and lookouts', 'walks'], ...shown.map((g) => [g.name, g.id]), ['Quick answers', 'quick']])}`;

    const main = `${section(
  'beaches',
  'Beaches',
  `${placeCard(beaches.slice(0, 5), (p) => (p.patrol ? { tag: SWIM_NOTES[p.patrol].title, quiet: p.patrol !== 'patrolled' } : {}))}
    <p class="more"><a href="/beaches/">All ${beaches.length} beaches, and which have lifeguards</a></p>`,
)}

${section(
  'walks',
  'Walks and lookouts',
  `${placeCard(walks.slice(0, 5))}
    <p class="more"><a href="/walks/">All ${walks.length} walks and lookouts</a></p>`,
)}

${shown.map((g) => section(g.id, g.name, `${placeCard(g.rows)}${g.id === 'markets' ? `\n    <p class="more"><a href="/whats-on/markets/">Which markets are on this week</a></p>` : ''}`)).join('\n\n')}

  <section id="quick" aria-labelledby="h-quick">
    <h2 id="h-quick">Quick answers</h2>
    <dl class="facts">
${quick.map(([dt, rows]) => `      <div><dt>${esc(dt)}</dt><dd>${names(rows)}.</dd></div>`).join('\n')}
    </dl>
  </section>
${
  big.length
    ? `
  <section id="big" data-toc="Big events" aria-labelledby="h-big">
    <h2 id="h-big">Big events coming up</h2>
    <ul class="plain">
${big.map(bigLine).join('\n')}
    </ul>
  </section>
`
    : ''
}
${HOW}

${h.appCard(
  'What’s good right now',
  'The Noosa App reads the tide, the weather and the time of day, then puts what suits right now first. Add anything here to a plan for each day of your trip. Free, no account.',
  'iPhone and iPad only for now. On Android, this page has the full list.',
)}`;

    put(
      path,
      page({
        path,
        title: 'Things to do in Noosa: beaches, walks, tours and kids',
        description: `${total} things to do in and around Noosa, picked by locals: beaches, national park walks, time on the river, tours and day trips, what to do with kids and where to go when it rains. From the Noosa App.`,
        name: 'Things to do in Noosa',
        head,
        intro,
        main,
        ld: itemList(path, [...beaches.slice(0, 5), ...walks.slice(0, 5), ...shown.flatMap((g) => g.rows)]),
      }),
    );
  }

  // ---------------------------------------------------------------- every place with a page

  const HUBS = {
    restaurants: ['Where to eat in Noosa', '/where-to-eat/'],
    cafes: ['Where to eat in Noosa', '/where-to-eat/'],
    bars: ['Where to eat in Noosa', '/where-to-eat/'],
    beaches: ["Noosa's beaches", '/beaches/'],
    walks: ['Walks and lookouts in Noosa', '/walks/'],
    'things-to-do': ['Things to do in Noosa', '/things-to-do/'],
    'whats-on': ['Things to do in Noosa', '/things-to-do/'],
  };
  const INDEX = [
    ['restaurants', 'Restaurants'],
    ['cafes', 'Cafes'],
    ['bars', 'Bars and pubs'],
    ['beaches', 'Beaches'],
    ['walks', 'Walks and lookouts'],
    ['things-to-do', 'Things to do'],
    ['whats-on', 'Markets, theatres and the cinema'],
    ['stays', 'Places to stay'],
  ];

  function indexPage() {
    const path = '/places/';
    const groups = INDEX.map(([cat, heading]) => ({ cat, heading, rows: [...pages.values()].filter((p) => p.category === cat).sort((a, b) => a.name.localeCompare(b.name)) })).filter((g) => g.rows.length > 0);
    const head = { h1: `Places in the Noosa App`, sub: `${pages.size} places with a page of their own` };
    const intro = `${h.updatedLine(today)}
  <p class="lead">Every place here has its own page with photos, opening hours where it has them, what's on there and how to get there. For the lists by what you feel like, start with <a href="/things-to-do/">things to do</a>, <a href="/where-to-eat/">where to eat</a>, <a href="/beaches/">beaches</a> or <a href="/walks/">walks</a>.</p>

  <label class="find"><span class="sr">Find a place by name, street or town</span><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"></circle><path d="M16 16l4 4"></path></svg><input id="find" type="search" placeholder="Find a place" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"></label>
  <p class="count" id="find-none" role="status" hidden>Nothing by that name. Try a shorter word, or the street.</p>

${jump(groups.map((g) => [g.heading, g.cat]))}`;

    const main = `${groups
  .map((g) =>
    section(
      g.cat,
      g.heading,
      `    <ul class="plain cols">\n${g.rows.map((p) => `      <li><a href="/places/${p.id}/">${esc(p.name)}</a>, ${esc(whereOf(p))}</li>`).join('\n')}\n    </ul>`,
    ),
  )
  .join('\n\n')}

${HOW}`;
    put(
      path,
      page({
        path,
        title: 'Places in Noosa: every beach, walk, cafe and tour',
        description: `${pages.size} places in and around Noosa with a page of their own: photos, opening hours, what's on there and how to get there. From the Noosa App, picked by locals.`,
        name: 'Places in the Noosa App',
        head,
        intro,
        main,
        ld: itemList(path, groups.flatMap((g) => g.rows)),
        script: FIND_SCRIPT,
      }),
    );
  }

  // ---------------------------------------------------------------- one place

  function placePage(place) {
    const path = `/places/${place.id}/`;
    const url = `${h.SITE}${path}`;
    const where = whereOf(place);
    const eat = EAT.includes(place.category);
    const hub = HUBS[place.category];
    const site = safeUrl(place.website);
    const book = safeUrl(place.booking_url);
    const phone = /^[\d +()-]{8,}$/.test(place.phone ?? '') ? place.phone.trim() : undefined;
    const price = priceOf(place);

    // Up to three photos: its own order, with one of the place itself when the first three are all plates.
    const mine = photosOf(place);
    const venue = (p) => !Array.isArray(p.shows) || p.shows.length === 0 || p.shows.some((s) => ['outside', 'room', 'view', 'music', 'activity'].includes(s));
    const picked = mine.slice(0, 3);
    if (mine.length > 3 && !picked.some(venue)) {
      const better = mine.slice(3).find(venue);
      if (better) picked[2] = better;
    }
    const pct = (n) => `${Math.round(Math.min(1, Math.max(0, Number(n))) * 100)}%`;
    const figure = (p, i) => {
      const size = p.sizes.includes(400) ? 400 : 300;
      const src = p.url.replace(h.PHOTOS, `${h.PHOTOS}copies/${size}/`);
      const caption = [String(p.caption ?? '').trim(), creditWords(p.credit)].filter(Boolean).join(' · ');
      const focus = p.focus && Number.isFinite(Number(p.focus.x)) && Number.isFinite(Number(p.focus.y)) ? ` style="object-position: ${pct(p.focus.x)} ${pct(p.focus.y)}"` : '';
      return `    <figure><img src="${esc(src)}" alt="${esc(String(p.caption ?? '').trim() || place.name)}" width="400" height="300"${i === 0 ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async"${focus}>${caption ? `<figcaption>${esc(caption)}</figcaption>` : ''}</figure>`;
    };
    const gallery = `  <div class="gallery${picked.length === 1 ? ' one' : picked.length === 2 ? ' two' : ''}">\n${picked.map(figure).join('\n')}\n  </div>`;

    const chips = [
      (place.tags ?? []).includes('water-view') ? 'Water view' : '',
      (place.tags ?? []).includes('dogs') ? 'Dog friendly' : '',
      (place.tags ?? []).some((t) => t === 'family' || t === 'kids') ? 'Good with kids' : '',
      place.patrol ? SWIM_NOTES[place.patrol].title : '',
    ].filter(Boolean);

    // The facts, each only when we hold it.
    const facts = [];
    const fact = (dt, dd) => facts.push(`      <div><dt>${esc(dt)}</dt><dd>${dd}</dd></div>`);
    fact('Where', esc(where));
    const hours = (place.hours ?? '').trim();
    const week = hoursLines(hours);
    if (week) fact('Open', week.map((l) => `${esc(l.days)}: ${esc(l.words === 'Closed' ? 'closed' : l.words)}`).join('<br>'));
    else if (place.id === FERRY && ferryTimes()) fact('Times', `<a href="/ferry-times/">Today’s ferry times</a>`);
    else if (/^see timetable$/i.test(hours)) fact('Times', site ? `<a href="${esc(h.venueLink(site, place.id, CAMPAIGN))}" rel="noopener">See their timetable</a>` : 'See their timetable');
    else if (hours && !/\d/.test(hours)) fact('Open', esc(hours));
    const holidays = holidayLines(place);
    if (holidays.length) fact('Holiday hours', holidays.map((l) => `${esc(l.label)}: ${esc(l.words === 'Closed' ? 'closed' : l.words)}`).join('<br>'));
    for (const [meal, label] of [['kitchen', 'Kitchen'], ['breakfast', 'Breakfast'], ['lunch', 'Lunch'], ['dinner', 'Dinner']]) {
      const lines = hoursLines(place.meal_times?.[meal])?.filter((l) => l.words !== 'Closed');
      if (lines?.length) fact(label, lines.map((l) => `${esc(l.days)}: ${esc(l.words)}`).join('<br>'));
    }
    if (book) fact('Bookings', `<a href="${esc(book)}" rel="noopener">Book online</a>${place.booking_note ? `. ${esc(place.booking_note)}` : ''}${place.books_out && phone ? ` Nothing free? Call and ask about cancellations.` : ''}`);
    else if (place.booking_note) fact('Bookings', esc(place.booking_note));
    if (phone) fact('Phone', `<a href="tel:${esc(phone.replace(/[^\d+]/g, ''))}">${esc(phone)}</a>`);
    if (price) fact('Price', `${price}, ${esc(PRICE_WORDS[place.price_level])} for ${eat ? 'a place of its kind' : 'its kind'}. Our own guide.`);
    if (place.best_time) fact('Best time', esc(place.best_time));
    if (place.conditions_hint) fact('Tip', esc(place.conditions_hint));
    if (site) fact('Website', `<a href="${esc(h.venueLink(site, place.id, CAMPAIGN))}" rel="noopener">${esc(new URL(site).hostname.replace(/^www\./, ''))}</a>`);
    const socials = Object.entries(place.socials ?? {})
      .filter(([kind, to]) => ['instagram', 'facebook', 'tiktok'].includes(kind) && safeUrl(to))
      .map(([kind, to]) => `<a href="${esc(to)}" rel="noopener">${kind === 'tiktok' ? 'TikTok' : h.upFirst(kind)}</a>`);
    if (socials.length) fact('Socials', socials.join(' · '));

    // Notes that keep people out of trouble, in the app's own words.
    const notes = [];
    if (place.patrol) {
      const note = SWIM_NOTES[place.patrol];
      notes.push(`  <div class="note"><strong>${note.title}</strong>${note.text}${place.category === 'beaches' ? ` <a href="${BEACHSAFE}" rel="noopener">Check conditions on Beachsafe</a>.` : ''}</div>`);
    }
    const permit = safeUrl(place.permit);
    if (permit) notes.push(`  <div class="note"><strong>Vehicle permit needed</strong>Queensland Parks requires a vehicle access permit to drive on the beach here. Check the beach conditions and tides before you go. <a href="${esc(permit)}" rel="noopener">Queensland's vehicle access permits</a>.</div>`);

    // The places this one leads to.
    const linked = [];
    const link = (id, label) => {
      const other = id && id !== place.id ? data.places.get(id) : undefined;
      if (other) linked.push(`      <li>${esc(label)}: <strong>${nameLink(other)}</strong>, ${esc(whereOf(other))}</li>`);
    };
    link(place.trail_place_id, 'Start of the trail');
    link(place.meet_place_id, 'Starts from');
    link(place.hire_place_id, 'Hire one here');

    // A walk's stops, in order.
    const stops = Array.isArray(place.stops) ? place.stops.filter((s) => s?.name) : [];
    const stopLine = (s) => {
      const other = s.placeId ? data.places.get(s.placeId) : undefined;
      return `      <li><strong>${other ? nameLink(other) : esc(s.name)}</strong>${s.blurb ? `. ${esc(s.blurb)}` : ''}</li>`;
    };

    // What's on here: the weekly ones still running, then dated ones in the next 30 days.
    const here = data.events.filter((e) => e.place_id === place.id);
    const next14 = Array.from({ length: 14 }, (_, i) => h.addDays(today, i));
    const weekly = here
      .filter((e) => !e.on_date && e.schedule && h.everyWeekWords(e))
      .filter((e) => next14.some((d) => h.listedOn(e, place, d).length > 0));
    const until = h.addDays(today, 30);
    const dated = here
      .filter((e) => e.on_date && e.on_date >= today && e.on_date <= until)
      .map((e) => ({ event: e, ranges: h.listedOn(e, place, e.on_date) }))
      .filter((r) => r.ranges.length > 0)
      .sort((a, b) => a.event.on_date.localeCompare(b.event.on_date) || a.ranges[0][0] - b.ranges[0][0]);
    const tix = (e) => {
      const to = safeUrl(e.tickets_url);
      return to ? ` <a href="${esc(to)}" rel="noopener">${esc(h.ticketWords(to))}</a>.` : '';
    };
    const onHere =
      weekly.length || dated.length
        ? `
  <section id="on" aria-labelledby="h-on">
    <h2 id="h-on">What's on at ${esc(place.name)}</h2>
    <ul class="plain">
${[
  ...weekly.map((e) => `      <li><strong>${esc(e.title)}</strong>. ${esc(h.everyWeekWords(e))}.${e.blurb ? ` ${esc(e.blurb)}` : ''}${tix(e)}</li>`),
  ...dated.map(({ event: e, ranges }) => `      <li><strong>${esc(e.title)}</strong>. <time datetime="${e.on_date}">${esc(h.dayAndDate(e.on_date))}</time>, ${esc(h.timesWords(e, ranges))}.${e.blurb ? ` ${esc(e.blurb)}` : ''}${tix(e)}</li>`),
].join('\n')}
    </ul>
    <p class="more"><a href="/whats-on/">Everything on in Noosa this week</a></p>
  </section>
`
        : '';

    // More like it: the same kind nearby, then the same kind anywhere.
    const group = (p) => (EAT.includes(p.category) ? 'eat' : p.category);
    const others = [...pages.values()].filter((p) => p.id !== place.id && group(p) === group(place));
    const near = [...others.filter((p) => p.area === place.area), ...others.filter((p) => p.area !== place.area)].slice(0, 4);
    const moreHeading = eat ? `More places to eat ${near.every((p) => p.area === place.area) ? inWords(place.area) : 'in Noosa'}` : place.category === 'beaches' ? 'More beaches' : place.category === 'walks' ? 'More walks and lookouts' : place.category === 'stays' ? 'More places to stay' : 'More things to do';

    const pin = Number.isFinite(Number(place.lat)) && Number.isFinite(Number(place.lng)) ? `${Number(place.lat).toFixed(6)},${Number(place.lng).toFixed(6)}` : undefined;
    const about = (place.description ?? '').trim() || (place.blurb ?? '').trim();

    const main = `  <a class="back" href="${hub ? hub[1] : '/places/'}">‹ ${esc(hub ? hub[0] : 'Places in the Noosa App')}</a>
${h.updatedLine(today)}
  <h1>${esc(place.name)}</h1>
  <p class="meta">${metaOf(place)}</p>${chips.length ? `\n  <p class="chips">${chips.map((c) => `<span class="tag">${esc(c)}</span>`).join('')}</p>` : ''}

${gallery}
${about ? `\n  <p class="about">${esc(about)}</p>\n` : ''}
  <p class="acts">${[
    book ? `<a class="btn" href="${esc(book)}" rel="noopener">${eat ? 'Book a table' : 'Book now'}</a>` : '',
    site ? `<a class="btn${book ? ' line' : ''}" href="${esc(h.venueLink(site, place.id, CAMPAIGN))}" rel="noopener">Visit their website</a>` : '',
    pin ? `<a class="btn line" href="https://maps.apple.com/?daddr=${pin}&amp;q=${encodeURIComponent(place.name)}" rel="noopener">Directions</a>` : '',
  ]
    .filter(Boolean)
    .join('\n    ')}</p>
${notes.length ? `\n${notes.join('\n')}\n` : ''}
  <section id="know" aria-labelledby="h-know">
    <h2 id="h-know">Good to know</h2>
    <dl class="facts">
${facts.join('\n')}
    </dl>
  </section>
${
  linked.length
    ? `
  <section id="with" aria-labelledby="h-with">
    <h2 id="h-with">Goes with</h2>
    <ul class="plain">
${linked.join('\n')}
    </ul>
  </section>
`
    : ''
}${
      stops.length
        ? `
  <section id="stops" aria-labelledby="h-stops">
    <h2 id="h-stops">Along the way</h2>
    <ol class="steps">
${stops.map(stopLine).join('\n')}
    </ol>
  </section>
`
        : ''
    }${onHere}${
      near.length
        ? `
${section('more', moreHeading, `${placeCard(near, { hours: eat })}${hub ? `\n    <p class="more"><a href="${hub[1]}">${esc(hub[0])}</a></p>` : ''}`)}
`
        : ''
    }
${h.appCard(
  `${esc(place.name)} in the Noosa App`,
  eat ? 'See if it’s open right now, what’s on tonight and how far it is from you, then add it to a plan for your day. Free, no account.' : 'See it on the map with today’s tide, weather and sunset, and add it to a plan for your day. Free, no account.',
  'iPhone and iPad only for now.',
)}`;

    const sameAs = [site, ...Object.values(place.socials ?? {}).map(safeUrl)].filter(Boolean);
    const spec = hoursSpec(hours);
    const ld = {
      '@context': 'https://schema.org',
      '@type': schemaType(place),
      '@id': `${url}#place`,
      name: place.name,
      description: about || undefined,
      url: site ?? url,
      mainEntityOfPage: `${url}#page`,
      image: picked.map((p) => p.url.replace(h.PHOTOS, `${h.PHOTOS}copies/${p.sizes.includes(400) ? 400 : 300}/`)),
      address: { '@type': 'PostalAddress', streetAddress: place.locality || undefined, addressLocality: areaName(place.area) || undefined, addressRegion: 'QLD', addressCountry: 'AU' },
      geo: pin ? { '@type': 'GeoCoordinates', latitude: Number(place.lat), longitude: Number(place.lng) } : undefined,
      telephone: phone,
      priceRange: eat || place.category === 'stays' ? price : undefined,
      servesCuisine: eat ? (place.cuisine ?? undefined) : undefined,
      acceptsReservations: eat && book ? book : undefined,
      openingHoursSpecification: spec.length ? spec : undefined,
      sameAs: sameAs.length ? sameAs : undefined,
    };

    const suffix = eat ? (book ? 'hours and bookings' : 'opening hours and what to know') : place.category === 'beaches' ? 'lifeguards and what to know' : place.category === 'walks' ? 'what to know before you go' : week ? 'hours and what to know' : 'what to know before you go';
    const short = (text, max) => {
      if (text.length <= max) return text;
      const cut = text.slice(0, max - 1);
      return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:.]$/, '')}…`;
    };
    put(
      path,
      page({
        path,
        // The frame adds " · Noosa App": keep the whole title inside what a search result shows.
        title: [`${place.name}, ${where}: ${suffix}`, `${place.name}, ${where}`, `${place.name}, ${areaName(place.area)}`].find((t) => t.length <= 58) ?? place.name,
        description: short(`${place.name}, ${where}. ${(place.blurb ?? '').trim() || about} ${week ? 'Opening hours, photos' : 'Photos'} and how to get there, from the Noosa App.`.replace(/\s+/g, ' '), 160),
        name: place.name,
        crumbs: hub ? [hub] : [['Places in the Noosa App', '/places/']],
        type: 'WebPage',
        main,
        ld,
      }),
    );
  }

  // ---------------------------------------------------------------- ferry times

  // The Noosa Ferry's timetable, as the app keeps it in `places.timetable` (copied off the ferry's own
  // page by the app's scripts/ferry-timetable.mjs). The rules are the app's src/lib/ferry.ts: a date
  // their page lists has its own times, any other day the usual ones, and none on Christmas Day.
  const FERRY = 'noosa-ferry';
  function ferryTimes() {
    const ferry = data.places.get(FERRY);
    const t = ferry?.timetable;
    const runs = (day) => Array.isArray(day?.toHastings) && Array.isArray(day?.toTewantin);
    return ferry && ferry.published !== false && Array.isArray(t?.stops) && t.stops.length > 1 && runs(t.usual) ? { ferry, t } : undefined;
  }
  function ferryDay(t, date) {
    const listed = (t.days ?? []).find((d) => d.date === date && Array.isArray(d.toHastings) && Array.isArray(d.toTewantin));
    if (!listed && date.endsWith('-12-25')) return { toHastings: [], toTewantin: [], note: '', changed: true, closed: true };
    const day = listed ?? t.usual;
    return { ...day, changed: !!listed, closed: day.toHastings.length === 0 && day.toTewantin.length === 0 };
  }
  const HHMM = /^([01]?\d|2[0-3]):([0-5]\d)$/;
  const minsOf = (time) => {
    const m = HHMM.exec(time ?? '');
    return m ? Number(m[1]) * 60 + Number(m[2]) : undefined;
  };
  /** The minutes a ferry is at a stop one way, earliest first. */
  const callsAt = (day, stop, way) =>
    day[way]
      .map((run) => minsOf(Array.isArray(run) ? run[stop] : undefined))
      .filter((m) => m !== undefined)
      .sort((a, b) => a - b);

  function ferryPage() {
    const path = '/ferry-times/';
    const found = ferryTimes();
    if (!found) return false;
    const { ferry, t } = found;
    const last = t.stops.length - 1;
    const ends = { toHastings: t.stops[last].name, toTewantin: t.stops[0].area || t.stops[0].name };
    const site = safeUrl(t.source) ?? safeUrl(ferry.website);
    const theirs = site ? `<a href="${esc(site)}" rel="noopener">the ferry’s own timetable</a>` : 'the ferry’s own timetable';
    const stamp = (date, m) => `${date}T${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}+10:00`;

    // One way on one day: each stop with every time a ferry leaves it, then when it gets in.
    const wayCard = (day, date, way) => {
      const order = way === 'toHastings' ? t.stops.map((_, i) => i) : t.stops.map((_, i) => last - i);
      const rows = order
        .map((stop, at) => {
          const times = callsAt(day, stop, way);
          if (times.length === 0) return '';
          const end = at === order.length - 1;
          const s = t.stops[stop];
          return `      <li${end ? ' class="arr"' : ''}>
        <span class="ft-s">${end ? '<span class="kind">Gets to</span> ' : ''}${esc(s.name)}${s.area && s.area !== s.name ? ` <small>${esc(s.area)}</small>` : ''}</span>
        <span class="times">${times.map((m) => `<time datetime="${stamp(date, m)}" data-m="${m}">${esc(h.clock(m))}</time>`).join(' ')}</span>
      </li>`;
        })
        .filter(Boolean);
      return rows.length ? `    <h3 class="way-h">Towards ${esc(ends[way])}</h3>\n    <ul class="ft">\n${rows.join('\n')}\n    </ul>` : '';
    };
    const dayBlock = (id, date, short) => {
      const day = ferryDay(t, date);
      const said = (day.note ?? '').trim();
      const body = day.closed
        ? `    <p class="text">No ferries on ${esc(h.dayAndDate(date))}.${said ? ` The ferry’s page says: “${esc(said)}”` : ''}</p>`
        : `    <p class="count">${
            day.changed
              ? `The ferry’s own times for this date.${said ? ` ${esc(said)}` : ''}`
              : 'The ferry’s usual times. It adds runs on busy days and drops them in rough weather, so check its page before you head down.'
          }</p>
    <p class="count ft-now" hidden>The next ferry from each stop is marked. The ones before it have gone.</p>
${wayCard(day, date, 'toHastings')}
${wayCard(day, date, 'toTewantin')}`;
      return `  <section id="${id}" data-toc="${short}" data-day="${date}" aria-labelledby="h-${id}">
    <h2 id="h-${id}">${esc(h.dayAndDate(date))}</h2>
${body}
  </section>`;
    };

    // The days after tomorrow, in a line each.
    const ahead = [2, 3, 4, 5, 6].map((n) => {
      const date = h.addDays(today, n);
      const day = ferryDay(t, date);
      const first = callsAt(day, 0, 'toHastings')[0];
      const back = callsAt(day, last, 'toTewantin').at(-1);
      const words = day.closed
        ? 'No ferries.'
        : [
            first !== undefined ? `First ferry from ${esc(t.stops[0].name)} at ${esc(h.clock(first))}` : '',
            back !== undefined ? `${first !== undefined ? 'last' : 'Last'} from ${esc(t.stops[last].name)} at ${esc(h.clock(back))}` : '',
          ]
            .filter(Boolean)
            .join(', ') + `. ${day.changed ? 'Its own times for the day.' : 'Usual times.'}`;
      return `      <div><dt><time datetime="${date}">${esc(h.dayAndDate(date))}</time></dt><dd>${words}</dd></div>`;
    });

    const checked = /^\d{4}-\d{2}-\d{2}$/.test(t.checked ?? '') ? t.checked : undefined;
    const stale = checked ? h.addDays(checked, 14) < today : true;
    const fares = (t.fares ?? []).filter((f) => typeof f === 'string' && f.trim());
    const about = pathOf(ferry) ? `<a href="${pathOf(ferry)}">${esc(ferry.name)}</a>` : esc(ferry.name);

    const head = { back: ['Things to do in Noosa', '/things-to-do/'], h1: 'Noosa Ferry times', sub: `Every stop from ${ends.toTewantin} to ${ends.toHastings}, today and tomorrow` };
    const intro = `${h.updatedLine(today)}
  <p class="lead">The Noosa Ferry runs along the river between ${esc(t.stops[0].name)} in ${esc(t.stops[0].area)} and ${esc(t.stops[last].name)} in ${esc(t.stops[last].area)}, with ${t.stops.length - 2} stops on the way. These times are from ${theirs}${checked ? `, checked ${esc(h.dayAndDate(checked))}` : ''}.${stale ? ' They may have changed since, so check its page before you go.' : ''}</p>

${jump([['Today', 'today'], ['Tomorrow', 'tomorrow'], ['The days after', 'ahead'], ...(fares.length ? [['Fares', 'fares']] : []), ['Stops', 'stops']])}`;

    const main = `${dayBlock('today', today, 'Today')}

${dayBlock('tomorrow', h.addDays(today, 1), 'Tomorrow')}

  <section id="ahead" aria-labelledby="h-ahead">
    <h2 id="h-ahead">The days after</h2>
    <dl class="facts ft-days">
${ahead.join('\n')}
    </dl>
  </section>
${
  fares.length
    ? `
  <section id="fares" data-toc="Fares" aria-labelledby="h-fares">
    <h2 id="h-fares">Fares and tickets</h2>
    <ul class="plain">
${fares.map((f) => `      <li>${esc(f)}</li>`).join('\n')}
    </ul>
    <p class="count">From the ferry’s page${checked ? `, as read on ${esc(h.dayAndDate(checked))}` : ''}.</p>
  </section>
`
    : ''
}
  <section id="stops" data-toc="Stops" aria-labelledby="h-stops">
    <h2 id="h-stops">The ${t.stops.length} stops</h2>
    <p class="text">${list(t.stops.map((s) => `${esc(s.name)}${s.area && s.area !== s.name ? ` in ${esc(s.area)}` : ''}`))}.</p>${ferry.description ? `\n    <p class="text">${esc(ferry.description)}</p>` : ''}
    <p class="text">More on the ${about}${site ? `, or see ${theirs}` : ''}.</p>
  </section>

${HOW}

${h.appCard(
  'The next ferry from your stop',
  'The Noosa App shows the next ferry from the stop you pick, and puts the right departure beside a ferry ride in your plan. Free, no account.',
  'iPhone and iPad only for now. On Android, this page has the times.',
  'plan',
)}`;

    put(
      path,
      page({
        path,
        title: 'Noosa Ferry times today: timetable, stops and fares',
        description: `Today's and tomorrow's Noosa Ferry times from every stop between ${ends.toTewantin} and ${ends.toHastings}, with fares and how to pay. From the ferry's own timetable, by the Noosa App.`,
        name: 'Noosa Ferry times',
        type: 'WebPage',
        crumbs: [['Things to do in Noosa', '/things-to-do/']],
        head,
        intro,
        main,
        script: FERRY_SCRIPT,
      }),
    );
    return true;
  }

  // ---------------------------------------------------------------- with the dog

  /** What a place's own words say about dogs: the sentences of its description that name them. */
  const dogWords = (place) =>
    (place.description ?? '')
      .split(/(?<=[.!?])\s+/)
      .filter((sentence) => /\bdogs?\b/i.test(sentence))
      .join(' ');

  function dogsPage() {
    const path = '/dog-friendly/';
    // The app's own rule (its search): tagged from Noosa Council's dog areas page or the venue's own
    // words, and never a place whose words say no dogs.
    const all = pagesFirst(places.filter((p) => ((p.tags ?? []).includes('dogs') || /\bdog\b/i.test(p.kind ?? '')) && !/\bno dogs\b/i.test(`${p.blurb ?? ''} ${p.description ?? ''}`)));
    if (all.length < 3) return false;
    const groups = [
      ['beaches', 'Beaches with a dog area', 'Beaches', all.filter((p) => p.category === 'beaches'), 'From Noosa Council’s list of dog areas. Go by the signs at each beach access.'],
      ['eat', 'Eating and drinking with the dog', 'Eating and drinking', all.filter((p) => EAT.includes(p.category)), 'Each venue’s own word, so ask when you book.'],
      ['out', 'Out and about with the dog', 'Out and about', all.filter((p) => p.category !== 'beaches' && !EAT.includes(p.category)), ''],
    ].filter((g) => g[3].length > 0);
    const ferry = ferryTimes()?.ferry;
    const aboard = ferry && /dogs are welcome on board/i.test(ferry.description ?? '');

    const head = { back: ['Things to do in Noosa', '/things-to-do/'], h1: 'Noosa with the dog', sub: `${all.length} beaches, cafes and days out where dogs are welcome` };
    const intro = `${h.updatedLine(today)}
  <p class="lead">Where a dog is welcome around Noosa: the beaches with a dog area on Noosa Council’s list, and the venues, gardens and boats whose own words say yes.</p>
  <div class="note"><strong>Before you go</strong>Dogs aren’t allowed in the national park or between the flags on a patrolled beach. Dog areas start and stop at the signs, so check them at each beach access.</div>

${jump(groups.map((g) => [g[2], g[0]]))}`;

    const main = `${groups.map(([id, heading, short, rows, count]) => section(id, heading, placeCard(rows, (p) => ({ more: dogWords(p) || undefined })), count, short)).join('\n\n')}
${
  aboard
    ? `
  <section aria-labelledby="h-aboard">
    <h2 id="h-aboard">On the ferry</h2>
    <p class="text">Dogs are welcome on board the ${nameLink(ferry)}. <a href="/ferry-times/">Today’s ferry times</a>.</p>
  </section>
`
    : ''
}
${HOW}

${h.appCard(
  'Find it in the app',
  'Search dogs in the Noosa App for every dog friendly beach and venue, with each one on the map. Free, no account.',
  'iPhone and iPad only for now. On Android, this page has the full list.',
  'explore',
)}`;

    put(
      path,
      page({
        path,
        title: 'Dog friendly Noosa: beaches, cafes and days out',
        description: `${all.length} places around Noosa where dogs are welcome: the off-lead beach on the Spit, the beaches with a dog area on Noosa Council's list, and dog friendly venues. From the Noosa App, picked by locals.`,
        name: 'Noosa with the dog',
        crumbs: [['Things to do in Noosa', '/things-to-do/']],
        head,
        intro,
        main,
        ld: itemList(path, all),
      }),
    );
    return true;
  }

  // ---------------------------------------------------------------- write, and tidy away

  toDoPage();
  eatPage();
  beachesPage();
  walksPage();
  indexPage();
  // Two single-question pages. Each goes, with its line in the sitemap, if its facts ever do.
  for (const [path, wrote] of [['/ferry-times/', ferryPage()], ['/dog-friendly/', dogsPage()]]) if (!wrote) h.drop(path);
  for (const place of pages.values()) placePage(place);

  // A place that's gone, or has lost its photos, loses its page and its line in the sitemap.
  const dir = new URL('places/', h.ROOT);
  const gone = existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory() && !pages.has(d.name)) : [];
  if (gone.length) {
    const sitemap = new URL('sitemap.xml', h.ROOT);
    let xml = readFileSync(sitemap, 'utf8');
    for (const d of gone) {
      rmSync(new URL(`${d.name}/`, dir), { recursive: true });
      xml = xml.replace(new RegExp(`^\\s*<url><loc>${h.SITE}/places/${d.name}/</loc>.*\\n`, 'm'), '');
    }
    writeFileSync(sitemap, xml);
  }

  return { pages: written.length, places: pages.size, removed: gone.map((d) => d.name) };
}
