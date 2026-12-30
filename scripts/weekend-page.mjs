// The perfect long weekend (/long-weekend/): three days, stop by stop (Sam, 30 Dec 2026). What goes in
// it is scripts/long-weekend.json, the same file as the app's src/data/longWeekend.json: change both.
//
// The page is written whole, both ways round (Friday to Sunday, Saturday to Monday), with every place a
// stop can be at. js/weekend.js then works it out for the weekend picked, in the visitor's browser: the
// dates, that day's sunset, public holidays, and anything shut that day making way for the next. It also
// changes the plan with the season, any festival on, how busy it'll be and what's on each day (Sam, 30 Dec
// 2026: "does it make a difference what weekend they come"), from the facts put in the page at the foot:
// festivals and gigs follow the app by themselves.
import { readFileSync } from 'node:fs';

import { planCss } from './plan-page.mjs';

const W = JSON.parse(readFileSync(new URL('./long-weekend.json', import.meta.url), 'utf8'));
const BUSY = JSON.parse(readFileSync(new URL('./parking-busy.json', import.meta.url), 'utf8'));
const WEEKLY_FOR = 28; // days ahead a weekly gig is worth promising; past that, only what has a date
const EAT = ['restaurants', 'cafes', 'bars'];
const SVG = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const SWAP = SVG('M4 8h13l-3.500-3.500M20 16H7l3.500 3.500');
const BOOK = SVG('M5 6.500h14a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7.500a1 1 0 0 1 1-1zM4 11h16M8 4v4M16 4v4');
const ICONS = {
  calendar: SVG('M5 6.500h14a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7.500a1 1 0 0 1 1-1zM4 11h16M8 4v4M16 4v4'),
  sun: SVG('M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400'),
  cloudSun: SVG('M12 2v2M4.930 4.930l1.410 1.410M20 12h2M19.070 4.930l-1.410 1.410M15.947 12.650a4 4 0 0 0-5.925-4.128M13 22H7a5 5 0 1 1 4.900-6H13a3 3 0 0 1 0 6Z'),
  tide: SVG('M2.500 9c2.400 0 2.400 1.800 4.750 1.800S9.600 9 12 9s2.400 1.800 4.750 1.800S19.100 9 21.500 9M2.500 15c2.400 0 2.400 1.800 4.750 1.800S9.600 15 12 15s2.400 1.800 4.750 1.800S19.100 15 21.500 15'),
  people: SVG('M9 5a3 3 0 1 0 0 6a3 3 0 1 0 0-6M3 20a6 6 0 0 1 12 0M16 5a3 3 0 0 1 0 6M21 20a6 6 0 0 0-4-5.600'),
  bus: SVG('M6 5h12a1.500 1.500 0 0 1 1.500 1.500V17h-15V6.500A1.500 1.500 0 0 1 6 5zM4.500 12h15M7.500 17v2M16.500 17v2'),
};
const WAY = SVG('M20.500 3.500l-7 17-2.500-7.500-7.500-2.500 17-7z');

const CSS = `
  .lw { margin-top: 8px; }
  .js .lw-w:not(.on), .lw .pd-b:not(.on), .lw [hidden] { display: none; }
  .js .lw-w > h2 { display: none; }
  .lw-w + .lw-w { margin-top: 56px; }
  @media (min-width: 1000px) { .lw .pd-ask { max-height: calc(100vh - 32px - var(--stick, 0px)); overflow-y: auto; } }
  .lw-any { margin: 18px 0 8px; font-size: 14px; font-weight: 600; color: var(--ink-soft); }
  .lw-any + .pd-c { margin-bottom: 14px; }
  .lw-n { margin: 0 0 40px; }
  .lw-n h2 { margin: 0 0 12px; font-size: 20px; font-weight: 500; letter-spacing: -0.02em; }
  .lw-n ul { margin: 0; padding: 0 20px; list-style: none; background: var(--surface); border-radius: 22px; }
  .lw-n li { display: flex; gap: 14px; padding: 14px 0; }
  .lw-n li + li { border-top: 1px solid var(--line); }
  .lw-n svg { flex: none; width: 21px; height: 21px; margin-top: 1px; color: var(--laguna); }
  .lw-n strong { display: block; font-size: 15.5px; font-weight: 600; line-height: 1.4; }
  .lw-n strong a { color: var(--ink); }
  .lw-n span { display: block; margin-top: 1px; font-size: 14.5px; line-height: 1.5; color: var(--ink-soft); }
  .lw-tip { margin: 14px 0 0; font-size: 14.5px; line-height: 1.55; color: var(--ink-soft); }
  .lw .pd-on { margin-top: 0; }
  .lw .pd-on a { color: var(--ink); text-underline-offset: 3px; }
  .lw .pd-n.park { font-weight: 400; color: var(--muted); }
  .lw-d + .lw-d { margin-top: 32px; }
  .lw-t { margin: 0 0 20px; }
  .lw-t .d { margin: 0 0 2px; font-size: 14.5px; font-weight: 600; color: var(--laguna); }
  .lw-t h3 { margin: 0; font-size: 26px; font-weight: 500; line-height: 1.25; letter-spacing: -0.02em; }
  .lw-t p { margin: 4px 0 0; max-width: 40em; font-size: 15px; line-height: 1.5; color: var(--muted); }
  .lw-t .hol { color: var(--ink-soft); }
  .lw .pd-x h4 { margin: 0; font-size: 18px; font-weight: 600; line-height: 1.35; letter-spacing: -0.015em; }
  .lw .pd-x h4 a { color: var(--ink); text-decoration: none; }
  .lw .pd-x h4 a:hover { text-decoration: underline; text-underline-offset: 3px; }
  .lw .pd-s.sun .pd-h small { font-weight: 600; color: var(--ink-soft); }
  .lw .pd-h small { padding-right: 24px; line-height: 1.4; white-space: normal; }
  .lw .lw-or { margin: 8px 0 0 10px; }
  .js .lw .lw-or { display: none; }
  .lw .pd-do, .lw .pd-u { margin-left: 106px; }
  .lw .pd-u + .pd-u { margin-top: 6px; }
  .lw-f { margin: 8px 0 0; }
  @media (max-width: 700px) {
    .lw-t h3 { font-size: 22px; }
    .lw .pd-do, .lw .pd-u { margin-left: 0; }
    .lw .pd-h small { padding-right: 0; }
    .lw .pd-do .btn { flex: 1 1 100%; justify-content: center; }
  }
  @media print { .lw .pd-b:not(.on), .lw-w:not(.on) { display: none; } }
`;

const minutes = (t) => Number(t.split(':')[0]) * 60 + Number(t.split(':')[1]);

/** Writes the page. False when a stop has nowhere left to go, so the page would have a hole in it. */
export function weekendPage(ctx, h, kit) {
  const { today, data } = ctx;
  const { esc, safeUrl } = h;
  const { places, pages, page, put, metaOf, itemList } = kit;
  const path = '/long-weekend/';
  const by = new Map(places.map((p) => [p.id, p]));
  // Everywhere a stop can be, whatever the weekend: where it starts, then where a season or a festival moves it.
  const all = (key) => [...new Set([...W.stops[key].places, ...W.changes.flatMap((c) => c.stops?.[key]?.places ?? [])])];
  const at = Object.fromEntries(Object.keys(W.stops).map((key) => [key, all(key).flatMap((id) => by.get(id) ?? [])]));

  /** When it's cooking: its kitchen's whole day, else its meals together (the app's kitchenWeek). */
  const kitchen = (p) => {
    const m = p.meal_times ?? {};
    const week = (text) => (text ? h.weekOf({ hours: text, late_close: p.late_close })?.week : undefined);
    if (m.kitchen) return week(m.kitchen);
    const all = [m.breakfast, m.lunch, m.dinner].map(week).filter(Boolean);
    return all.length ? all[0].map((_, d) => all.flatMap((w) => w[d]).sort((a, b) => a[0] - b[0])) : undefined;
  };
  const attr = (name, value) => (value ? ` data-${name}="${esc(JSON.stringify(value))}"` : '');

  const option = (key, p, first) => {
    const s = W.stops[key];
    const photo = pages.has(p.id) ? h.photoFor(p) : undefined;
    const hours = h.weekOfYear(p);
    const book = s.meal && EAT.includes(p.category) ? safeUrl(p.booking_url) : undefined;
    const way = h.waysTo(p);
    const to = pages.has(p.id) ? `/places/${p.id}/` : safeUrl(p.website);
    // A walk or a beach is somewhere to be careful of the rain; a gelato isn't.
    const out = ['beaches', 'walks'].includes(p.category) || /market|boat|kayak|paddle|sunset spot/i.test(p.kind ?? '');
    return `          <div class="pd-b${first ? ' on' : ''}${photo ? '' : ' nopic'}" data-p="${esc(p.id)}" data-n="${esc(p.name)}"${attr('h', hours?.week)}${attr('x', hours?.special)}${s.meal ? attr('k', kitchen(p)) : ''}${out ? ' data-out' : ''}>
            ${photo ? `<div class="pd-p"><img src="${esc(photo.small.replace('/copies/200/', `/copies/${photo.most}/`))}" alt="${esc(photo.alt)}" width="400" height="300" loading="lazy" decoding="async"${photo.position ? ` style="object-position: ${esc(photo.position)}"` : ''}></div>` : ''}
            <div class="pd-x">
              <h4>${to ? `<a href="${esc(to)}">${esc(p.name)}</a>` : esc(p.name)}</h4>
              <p class="pd-m">${metaOf(p)}<span class="lw-o"></span></p>
              <p class="pd-i">${esc(s.notes?.[p.id] ?? s.note)}</p>
              <p class="pd-n gig" hidden></p>
              <p class="pd-n park" hidden></p>
              <p class="pd-n wet" hidden></p>${photo?.credit ? `\n              <p class="credit">${esc(photo.credit)}</p>` : ''}
              <div class="pd-a">${book ? `<a href="${esc(book)}" rel="noopener" data-book="${esc(p.id)}" data-meal="${s.meal}" aria-label="Book a table at ${esc(p.name)}">${BOOK}Book</a>` : ''}${at[key].length > 1 ? `<button type="button" data-swap hidden aria-label="Swap ${esc(p.name)} for somewhere else">${SWAP}Swap</button>` : ''}${way ? `<a href="${esc(way.google)}" rel="noopener" data-go="${esc(p.name)}" data-apple="${esc(way.apple)}" aria-label="Directions to ${esc(p.name)}">${WAY}<span>Directions</span></a>` : ''}</div>
            </div>
          </div>`;
  };
  const words = (mins) => `${Math.floor(mins / 60) % 12 || 12}:${String(mins % 60).padStart(2, '0')}${mins < 720 ? 'am' : 'pm'}`;
  const stop = ([key, t]) => {
    const s = W.stops[key];
    const sun = typeof t === 'number';
    const [first, ...rest] = at[key];
    const usual = rest.filter((p) => s.places.includes(p.id));
    const mins = sun ? undefined : minutes(t);
    return `        <li class="pd-s${sun ? ' sun' : ''}" data-key="${key}" ${sun ? `data-sun="${t}"` : `data-at="${mins}"`} data-stay="${s.stay ?? 45}"${s.meal ? ` data-meal="${s.meal}"` : ''}>
          <div class="pd-h"><span class="t">${sun ? 'Sunset' : words(mins)}</span><small>${esc(sun ? `Get there ${t} min before` : s.say)}</small></div>
          <div>
${[first, ...rest].map((p, i) => option(key, p, i === 0)).join('\n')}${usual.length ? `\n          <p class="pd-m lw-or">Or ${esc(usual.map((p) => p.name).join(', or '))}.</p>` : ''}
          </div>
        </li>`;
  };
  const NUMBER = ['One', 'Two', 'Three'];
  const way = (id, plan, i) => `    <div class="lw-w${i === 0 ? ' on' : ''}" data-way="${id}">
      <h2>${esc(plan.label)}</h2>
${plan.days
  .map(
    (d, n) => `      <section class="lw-d" data-day="${n}" aria-labelledby="h-${id}-${n}">
        <div class="lw-t">
          <p class="d">Day ${NUMBER[n].toLowerCase()}</p>
          <h3 id="h-${id}-${n}">${esc(d.title)}</h3>
          <p>${esc(d.line)}<span class="sky"></span></p>
          <p class="hol" hidden></p>
        </div>
        <ol class="pd-l">
${d.stops.map(stop).join('\n')}
        </ol>
        <div class="pd-on" hidden></div>
      </section>`,
  )
  .join('\n')}
    </div>`;

  const used = new Set(Object.values(W.plans).flatMap((p) => p.days.flatMap((d) => d.stops.map(([key]) => key))));
  if ([...used].some((key) => !at[key]?.length)) return false;
  // What's on each Friday to Monday: the weekly gigs for the next month, then only what has a date.
  const gigs = {};
  for (let n = 0; n <= 380; n++) {
    const date = h.addDays(today, n);
    const day = new Date(`${date}T00:00:00Z`).getUTCDay();
    if (day > 1 && day < 5) continue;
    const rows = h.dayOf(data, date, (e) => !!e.on_date || n <= WEEKLY_FOR).rows;
    if (!rows.length) continue;
    gigs[date] = rows.map(({ event, place, ranges }) => ({
      t: event.title, v: place.name, w: h.timesWords(event, ranges), r: ranges, p: place.noVenue ? '' : place.id, m: event.kind === 'market' ? 1 : undefined,
      o: event.on_date ? 0 : event.kind === 'live-music' ? 1 : 2, u: h.placeHref(place) ?? safeUrl(event.tickets_url) ?? safeUrl(place.website),
    }));
  }
  const facts = {
    named: W.named, holidays: W.holidays, stops: W.stops, changes: W.changes, busy: W.busy, tip: W.tip, parking: W.parking, icons: ICONS,
    bus: { ...W.bus, ...h.BUS && { from: h.BUS.from, to: h.BUS.to } },
    days: BUSY.days,
    // The free bus is never a festival.
    festivals: data.bigEvents.filter((e) => e.id !== 'go-noosa-free-bus').map((e) => ({ id: e.id, name: e.name, blurb: e.blurb, from: e.starts_on, to: e.ends_on || e.starts_on })),
    gigs,
  };
  const firsts = W.plans.fri.days.flatMap((d) => d.stops.map(([key]) => at[key][0]));
  put(
    path,
    page({
      path,
      title: 'The perfect long weekend in Noosa: a 3 day itinerary, stop by stop',
      description: 'Three days in Noosa planned by locals: the first swim, Eumundi Markets, the river, the national park walk and a long lunch to finish. Pick your weekend and it changes with the season, the festivals and what’s open.',
      name: 'The perfect long weekend',
      crumbs: [['Ideas for a day', '/ideas/']],
      type: 'WebPage',
      head: { h1: 'The perfect long weekend', sub: 'Three days in Noosa, stop by stop' },
      intro: `${h.fromLine}    <p class="lead">${esc(W.summary)}</p>`,
      rail: '',
      main: `  <div class="pd-w lw" id="weekend" data-parking="map/parking.json?v=${h.version('map/parking.json')}" data-weather="js/weather.js?v=${h.version('js/weather.js')}">
    <div class="pd-ask">
      <fieldset class="pd-q" hidden>
        <legend>Which weekend</legend>
        <div class="pd-c" data-dates></div>
      </fieldset>
      <fieldset class="pd-q" hidden>
        <legend>Which three days</legend>
        <div class="pd-c">${Object.entries(W.plans).map(([id, p]) => `<button type="button" class="f" data-w="${id}" aria-pressed="false">${esc(p.label)}</button>`).join('')}</div>
      </fieldset>
    </div>
    <div class="pd">
      <section class="lw-n" aria-labelledby="lw-n">
        <h2 id="lw-n" hidden>What’s different that weekend</h2>
        <ul hidden></ul>
        <p class="lw-tip">${esc(W.tip)}</p>
      </section>
${Object.entries(W.plans).map(([id, p], i) => way(id, p, i)).join('\n')}
      <div class="pd-do" hidden></div>
      <p class="pd-u">Times are a guide. Hours come from each venue’s own website, so give them a ring first if it matters.<span class="by"></span></p>
      <p class="pd-u">Raining? Swap a day for <a href="/rainy-day/">our wet weather picks</a>. No car? The 630 and 631 buses go to Eumundi, <a href="/bus-times/">see the times</a>. Driving in? <a href="/parking/">Where to park</a>.</p>
    </div>
  </div>
  <script type="application/json" id="weekend-dates">${JSON.stringify(facts).replace(/</g, '\\u003c')}</script>

${h.appCard('Take the weekend with you', 'In the Noosa App the whole weekend goes into your plan in one tap, beside the tide, the weather and the sunset, with a nudge before each stop if you want one. Free, no account.', 'iPhone and iPad only for now. On Android, this page has every stop.', 'plan')}`,
      css: planCss + CSS,
      ld: {
        '@context': 'https://schema.org',
        '@type': 'TouristTrip',
        '@id': `${h.SITE}${path}#trip`,
        name: 'The perfect long weekend in Noosa',
        description: W.summary,
        url: `${h.SITE}${path}`,
        itinerary: (({ '@context': _, ...list }) => list)(itemList(path, firsts)),
      },
      script: h.jsTag('js/weather.js') + h.jsTag('js/parking.js') + h.jsTag('js/weekend.js'),
    }),
  );
  return true;
}
