// The perfect long weekend (/long-weekend/): three days, stop by stop (Sam, 30 Dec 2026). What goes in
// it is scripts/long-weekend.json, the same file as the app's src/data/longWeekend.json: change both.
//
// The page is written whole, both ways round (Friday to Sunday, Saturday to Monday), with every place a
// stop can be at. js/weekend.js then works it out for the weekend picked, in the visitor's browser: the
// dates, that day's sunset, public holidays, and anything shut that day making way for the next.
import { readFileSync } from 'node:fs';

import { planCss } from './plan-page.mjs';

const W = JSON.parse(readFileSync(new URL('./long-weekend.json', import.meta.url), 'utf8'));
const EAT = ['restaurants', 'cafes', 'bars'];
const SVG = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const SWAP = SVG('M4 8h13l-3.500-3.500M20 16H7l3.500 3.500');
const BOOK = SVG('M5 6.500h14a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7.500a1 1 0 0 1 1-1zM4 11h16M8 4v4M16 4v4');
const WAY = SVG('M20.500 3.500l-7 17-2.500-7.500-7.500-2.500 17-7z');

const CSS = `
  .lw { margin-top: 8px; }
  .js .lw-w:not(.on), .lw .pd-b:not(.on), .lw [hidden] { display: none; }
  .js .lw-w > h2 { display: none; }
  .lw-w + .lw-w { margin-top: 56px; }
  .lw-tip { margin: 22px 0 0; font-size: 14.5px; line-height: 1.55; color: var(--ink-soft); }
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
  const at = Object.fromEntries(Object.entries(W.stops).map(([key, s]) => [key, s.places.flatMap((id) => by.get(id) ?? [])]));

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
    const mins = sun ? undefined : minutes(t);
    return `        <li class="pd-s${sun ? ' sun' : ''}" data-key="${key}" ${sun ? `data-sun="${t}"` : `data-at="${mins}"`} data-stay="${s.stay ?? 45}"${s.meal ? ` data-meal="${s.meal}"` : ''}>
          <div class="pd-h"><span class="t">${sun ? 'Sunset' : words(mins)}</span><small>${esc(sun ? `Get there ${t} min before` : s.say)}</small></div>
          <div>
${[first, ...rest].map((p, i) => option(key, p, i === 0)).join('\n')}${rest.length ? `\n          <p class="pd-m lw-or">Or ${esc(rest.map((p) => p.name).join(', or '))}.</p>` : ''}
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
      </section>`,
  )
  .join('\n')}
    </div>`;

  const used = new Set(Object.values(W.plans).flatMap((p) => p.days.flatMap((d) => d.stops.map(([key]) => key))));
  if ([...used].some((key) => !at[key]?.length)) return false;
  const firsts = W.plans.fri.days.flatMap((d) => d.stops.map(([key]) => at[key][0]));
  put(
    path,
    page({
      path,
      title: 'The perfect long weekend in Noosa: a 3 day itinerary, stop by stop',
      description: 'Three days in Noosa planned by locals: the first swim, Eumundi Markets, the river, the national park walk and a long lunch to finish. Pick your weekend and it works around what’s open.',
      name: 'The perfect long weekend',
      crumbs: [['Ideas for a day', '/ideas/']],
      type: 'WebPage',
      head: { h1: 'The perfect long weekend', sub: 'Three days in Noosa, stop by stop' },
      intro: `${h.fromLine}    <p class="lead">${esc(W.summary)}</p>`,
      rail: '',
      main: `  <div class="pd-w lw" id="weekend">
    <div class="pd-ask">
      <fieldset class="pd-q" hidden>
        <legend>Which weekend</legend>
        <div class="pd-c" data-dates></div>
      </fieldset>
      <fieldset class="pd-q" hidden>
        <legend>Which three days</legend>
        <div class="pd-c">${Object.entries(W.plans).map(([id, p]) => `<button type="button" class="f" data-w="${id}" aria-pressed="false">${esc(p.label)}</button>`).join('')}</div>
      </fieldset>
      <p class="lw-tip">${esc(W.tip)}</p>
    </div>
    <div class="pd">
${Object.entries(W.plans).map(([id, p], i) => way(id, p, i)).join('\n')}
      <div class="pd-do" hidden></div>
      <p class="pd-u">Times are a guide. Hours come from each venue’s own website, so give them a ring first if it matters.<span class="by"></span></p>
      <p class="pd-u">Raining? Swap a day for <a href="/rainy-day/">our wet weather picks</a>. No car? The 630 and 631 buses go to Eumundi, <a href="/bus-times/">see the times</a>. Driving in? <a href="/parking/">Where to park</a>.</p>
    </div>
  </div>
  <script type="application/json" id="weekend-dates">${JSON.stringify({ named: W.named, holidays: W.holidays }).replace(/</g, '\\u003c')}</script>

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
      script: h.jsTag('js/weather.js') + h.jsTag('js/weekend.js'),
    }),
  );
  return true;
}
