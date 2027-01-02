// Coming for the day? (/day-trip/): where to park, when to leave and which free bus to catch, for
// someone driving up (Sam, 2 Jan 2027, idea 6). Its words and what we allow for each drive are
// scripts/day-trip.json, the same file as the app's src/data/dayTrip.json: change both.
//
// The page is whole without scripts: what holds on a busy day and a quieter one. js/day-trip.js then
// works it out for the day and the place picked, in the visitor's browser, by the same rules as the app's
// src/lib/dayTrip.ts. Nothing about parking or the free bus is written here: car parks and how full they
// get are scripts/parking.json and parking-busy.json, and the bus is BUS in build-pages.mjs, so it's never
// said to be on past its last day.
import { readFileSync } from 'node:fs';

import { PARKING } from './parking-page.mjs';
import { planCss } from './plan-page.mjs';

const T = JSON.parse(readFileSync(new URL('./day-trip.json', import.meta.url), 'utf8'));
const W = JSON.parse(readFileSync(new URL('./long-weekend.json', import.meta.url), 'utf8')); // the public holidays
const BUSY = JSON.parse(readFileSync(new URL('./parking-busy.json', import.meta.url), 'utf8'));
const MARKET = 'noosa-farmers-market'; // at the park and ride's grounds on a Sunday

const CSS = `
  .js .dt-q[hidden], .dt [hidden] { display: none; }
  .dt section + section { margin-top: 40px; }
  .dt h2 { margin: 0 0 12px; font-size: 22px; font-weight: 500; letter-spacing: -0.02em; }
  .dt .text { margin: 0 0 12px; font-size: 15.5px; line-height: 1.6; }
  .dt .text:last-child { margin-bottom: 0; }
  .dt-c { padding: 22px 24px; background: var(--surface); border-radius: 22px; }
  .dt-c .d { margin: 0 0 2px; font-size: 14.5px; font-weight: 600; color: var(--muted); }
  .dt-c .big { margin: 0; font-size: 26px; font-weight: 500; line-height: 1.3; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
  .dt-c .big + .text { margin-top: 12px; }
  .dt-c .s, .dt .s { margin: 0; font-size: 14px; line-height: 1.55; color: var(--muted); }
  .dt-c .sky { margin: 12px 0 0; font-size: 15px; font-weight: 600; color: var(--laguna); }
  .dt-l { margin: 0; padding: 2px 22px; list-style: none; background: var(--surface); border-radius: 22px; }
  .dt-l > li { position: relative; padding: 14px 0; font-size: 15px; line-height: 1.5; color: var(--ink-soft); }
  .dt-l > li + li { border-top: 1px solid var(--hairline); }
  .dt-l strong { display: block; font-weight: 600; color: var(--ink); }
  .dt-l strong a { color: inherit; text-decoration: none; }
  .dt-l strong a:hover { color: var(--laguna); text-decoration: underline; text-underline-offset: 3px; }
  .dt .dt-l + p, .dt div:has(> .dt-l:last-child) + p.text { margin-top: 14px; }
  .dt .dt-e + .text { margin-top: 10px; }
  .dt-a .btn { padding-block: 11px; line-height: 1.3; }
  .dt-l small { display: block; font-size: 14px; color: var(--muted); }
  .dt-l .lot-p { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
  .dt-l .lot-p b { font-weight: 600; }
  .dt-l .dir { flex: none; display: inline-flex; align-items: center; min-height: 44px; font-size: 14px; font-weight: 600; text-decoration: none; }
  .dt-l .dir:hover { text-decoration: underline; text-underline-offset: 3px; }
  .dt-a { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 16px 0 0; }
  .dt-a > a { margin: 0; }
  .btn-line { display: inline-flex; align-items: center; min-height: 48px; padding: 0 22px; border: 1px solid var(--border-strong, #C3CED2); border-radius: 999px; color: var(--ink); font-size: 15px; font-weight: 600; text-decoration: none; white-space: nowrap; transition: border-color 0.25s ease; }
  .btn-line:hover { border-color: var(--ink); color: var(--ink); }
  .dt-h { margin: 0 0 14px; padding: 0; }
  .dt-h > div { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 3fr); gap: 12px; padding: 3px 0; font-size: 15px; color: var(--ink-soft); }
  .dt-h dt { font-weight: 600; color: var(--ink); }
  .dt-h dd { margin: 0; }
  .dt-s + .dt-s { margin-top: 12px; }
  .dt-s h3 { margin: 0; font-size: 19px; font-weight: 600; letter-spacing: -0.015em; }
  .dt-s ol { margin: 14px 0 0; padding: 0; list-style: none; }
  .dt-s li { display: grid; grid-template-columns: 76px minmax(0, 1fr); align-items: center; gap: 16px; }
  .dt-s li + li { margin-top: 14px; }
  .dt-s li.nopic { grid-template-columns: minmax(0, 1fr); }
  .dt-s img { display: block; width: 76px; height: 76px; border-radius: 14px; object-fit: cover; background: var(--ph); }
  .dt-s p { margin: 0; font-size: 14.5px; line-height: 1.5; color: var(--ink-soft); }
  .dt-s p.k { font-size: 13.5px; color: var(--muted); }
  .dt-s p.n { font-size: 16px; font-weight: 600; }
  .dt-s p.n a { color: var(--ink); text-decoration: none; }
  .dt-s p.n a:hover { text-decoration: underline; text-underline-offset: 3px; }
  .dt-s .credit { font-size: 11px; color: var(--muted); }
  .dt-s .more { margin: 14px 0 0; font-weight: 600; }
  .dt-q input[type="date"] { min-height: 44px; padding: 0 14px; border: 1px solid transparent; border-radius: 999px; background: var(--bg); color: var(--ink); font: inherit; font-size: 15px; }
  .dt-q label { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; margin-top: 10px; font-size: 14px; color: var(--muted); }
  @media (max-width: 700px) {
    .dt-c { padding: 18px; border-radius: 20px; }
    .dt-c .big { font-size: 22px; }
    .dt-l { padding: 2px 18px; border-radius: 20px; }
  }
`;

const minutes = (t) => Number(t.split(':')[0]) * 60 + Number(t.split(':')[1]);
const drop = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

/** Writes the page. False when half a day has nowhere left to go. */
export function dayTripPage(ctx, h, kit) {
  const { today, data } = ctx;
  const { esc, safeUrl, clock, BUS } = h;
  const { places, pages, page, put } = kit;
  const path = '/day-trip/';
  const by = new Map(places.map((p) => [p.id, p]));
  const ids = [...new Set([...T.shapes.flatMap((s) => s.stops.flatMap((x) => x.places)), MARKET])].filter((id) => by.has(id));
  if (T.shapes.some((s) => !s.stops.find((x) => x.key === s.must).places.some((id) => by.has(id)))) return false;

  /** When it's cooking: its kitchen's whole day, else its meals together (the app's kitchenWeek). */
  const kitchen = (p) => {
    const m = p.meal_times ?? {};
    const week = (text) => (text ? h.weekOf({ hours: text, late_close: p.late_close })?.week : undefined);
    if (m.kitchen) return week(m.kitchen);
    const all = [m.breakfast, m.lunch, m.dinner].map(week).filter(Boolean);
    return all.length ? all[0].map((_, d) => all.flatMap((w) => w[d]).sort((a, b) => a[0] - b[0])) : undefined;
  };
  const facts = {
    ...T,
    about: undefined,
    places: Object.fromEntries(
      ids.map((id) => {
        const p = by.get(id);
        const photo = pages.has(id) ? h.photoFor(p) : undefined;
        const hours = h.weekOfYear(p);
        return [id, drop({
          n: p.name, h: hours?.week, x: hours?.special, k: kitchen(p), u: h.placeHref(p) ?? safeUrl(p.website),
          o: ['beaches', 'walks'].includes(p.category) ? 1 : undefined, // somewhere that never shuts
          i: photo?.small, a: photo?.alt, at: photo?.position, c: photo?.credit || undefined,
        })];
      }),
    ),
    // A guide with no page here isn't linked.
    guides: Object.fromEntries(ctx.guides.map((g) => [g.id, g.title]).filter(([id]) => T.shapes.some((s) => s.guide === id))),
    holidays: W.holidays,
    festivals: data.bigEvents.filter((e) => e.id !== 'go-noosa-free-bus' && e.starts_on).map((e) => ({ id: e.id, name: e.name, blurb: e.blurb, from: e.starts_on, to: e.ends_on || e.starts_on })),
    notices: PARKING.notices.filter((n) => n.to >= today),
    ride: { name: PARKING.ride.name, at: PARKING.ride.at, on: PARKING.ride.on, times: PARKING.ride.times },
    bus: { ...T.bus, from: BUS.from, to: BUS.to, source: BUS.source },
  };

  const the = (f) => (f.id === 'brisbane' ? f.name : `the ${f.name}`);
  const leaves = (f, kind) => clock(minutes(T.starts.early[kind]) - T.find - f.drive);
  const running = today >= BUS.from && today <= BUS.to;
  const dry = T.shapes.filter((s) => !s.wet);
  const link = (id) => (facts.places[id].u ? `<a href="${esc(facts.places[id].u)}">${esc(facts.places[id].n)}</a>` : esc(facts.places[id].n));
  put(
    path,
    page({
      path,
      title: 'A day trip to Noosa: when to leave, where to park and the free bus',
      description: 'Driving to Noosa for the day from Brisbane, the Gold Coast or the Sunshine Coast: when to leave to get a park, which car parks suit the day you pick, whether the free bus is on, and an easy half day or two.',
      name: 'A day trip to Noosa',
      type: 'WebPage',
      crumbs: [['Where to park in Noosa', '/parking/']],
      head: { h1: T.title, sub: 'When to leave, where to park and the free bus' },
      intro: `${h.fromLine}    <p class="lead">${esc(T.lead)}</p>`,
      rail: '',
      main: `  <div class="pd-w dt" id="day-trip" data-parking="map/parking.json?v=${h.version('map/parking.json')}" data-weather="js/weather.js?v=${h.version('js/weather.js')}">
    <div class="pd-ask dt-q" hidden>
      <fieldset class="pd-q">
        <legend>Which day</legend>
        <div class="pd-c" data-days></div>
        <label>Another day <input type="date" data-day></label>
      </fieldset>
      <fieldset class="pd-q">
        <legend>Driving from</legend>
        <div class="pd-c">${T.from.map((f) => `<button type="button" class="f" data-from="${f.id}" aria-pressed="false">${esc(f.name)}</button>`).join('')}</div>
      </fieldset>
      <fieldset class="pd-q" data-starts>
        <legend>How early</legend>
        <div class="pd-c">${Object.entries(T.starts).map(([id, s]) => `<button type="button" class="f" data-start="${id}" aria-pressed="false">${esc(s.label)}</button>`).join('')}</div>
      </fieldset>
    </div>
    <div class="pd">
      <section aria-labelledby="dt-leave">
        <h2 id="dt-leave">When to leave</h2>
        <div data-leave>
          <p class="text">${esc(T.why.early)} Weekends, school holidays and long weekends are the busy ones.</p>
          <ul class="dt-l">
${T.from.map((f) => `            <li><strong>From ${esc(the(f))}</strong> On a busy day leave by ${leaves(f, 'busy')} to be parked by ${clock(minutes(T.starts.early.busy))}. On a quieter weekday ${leaves(f, 'quiet')} is fine. <small>${esc(f.allow)}</small></li>`).join('\n')}
          </ul>
          <p class="text s">${esc(T.check)}</p>
        </div>
      </section>
      <section aria-labelledby="dt-notes" data-notes hidden>
        <h2 id="dt-notes">What’s different that day</h2>
        <ul class="dt-l"></ul>
      </section>
      <section aria-labelledby="dt-park">
        <h2 id="dt-park">Where to park</h2>
        <div data-spots>
          <p class="text">These have no time limit by day, so the car can stay put while you’re out.</p>
          <ul class="dt-l">
${PARKING.areas.flatMap((a) => a.spots.filter((s) => s.easy && s.at && BUSY.spots[s.id].km <= BUSY.walkKm)).map((s) => `            <li><strong><a href="/map/?show=parking&amp;spot=${s.id}">${esc(s.name)}</a></strong> ${esc([BUSY.spots[s.id].where, s.note].filter(Boolean).join('. '))}.</li>`).join('\n')}
          </ul>
        </div>
        <p class="text" data-national>${esc(T.park.nationalBusy)}</p>
        <p class="dt-a"><a class="btn" href="/map/?show=parking">See where’s likely on the map</a> <a class="btn line" href="/parking/">All the car parks</a></p>
      </section>
      <section aria-labelledby="dt-bus" data-bus>
        <h2 id="dt-bus">The free bus</h2>
        <div class="dt-c">
          <p class="text">${esc(running ? `${PARKING.ride.on} It runs every day until ${h.fullDate(BUS.to)}.` : `${T.bus.summer} The last one finished on ${h.fullDate(BUS.to)}. ${T.bus.instead}`)}</p>
          <p class="dt-a"><a class="btn-line" href="/free-holiday-bus/">About the free bus</a> <a class="btn-line" href="/bus-times/">Local buses</a> <a class="btn-line" href="/ferry-times/">Ferry times</a></p>
        </div>
      </section>
      <section aria-labelledby="dt-do" data-halves>
        <h2 id="dt-do">Do half, or the lot</h2>
${dry.map((s) => `        <div class="dt-c dt-s"><h3>${esc(s.title)}</h3><p class="k">${esc(s.line)}</p><ol>${s.stops.map((x) => { const id = x.places.find((p) => by.has(p)); return id ? `<li class="nopic"><div><p class="k">${esc(x.say)}</p><p class="n">${link(id)}</p><p>${esc(x.note)}</p></div></li>` : ''; }).join('')}</ol>${facts.guides[s.guide] ? `<p class="more"><a href="/ideas/${s.guide}/">See the whole day: ${esc(facts.guides[s.guide])}</a></p>` : ''}</div>`).join('\n')}
      </section>
      <section aria-labelledby="dt-home">
        <h2 id="dt-home">Heading home</h2>
        <div data-home>
          <p class="text">Leave in the arvo to be home before dark, or stay for <a href="/sunset/">the sunset</a> and drive back after.</p>
        </div>
        <p class="text">${esc(T.home.traffic)} <span data-break>${esc(T.home.break)}</span></p>
        <p class="dt-a"><a class="btn-line" href="${T.home.trafficUrl}" rel="noopener">Open QLDTraffic</a></p>
      </section>
      <section>
        <p class="s">Raining? See <a href="/rainy-day/">our wet weather picks</a>. Want more of a plan? <a href="/plan/" data-plan>Make a day of it</a>. Staying longer? <a href="/long-weekend/">The perfect long weekend</a>.<span class="by"></span></p>
        <p class="s">Parking is ${esc(PARKING.estimate.short.toLowerCase())}, and its limits are from <a href="${PARKING.list}" rel="noopener">Noosa Council’s list</a>. The distance is from <a href="https://parks.qld.gov.au/parks/noosa/visiting-safely" rel="noopener">Queensland Parks</a>, and the drive times are what we’d allow.</p>
      </section>
    </div>
  </div>
  <script type="application/json" id="day-trip-facts">${JSON.stringify(facts).replace(/</g, '\\u003c')}</script>

${h.appCard('Take it in the car with you', 'The Noosa App has this page for the day you’re coming, beside the tide, the weather and what’s on. Free, no account.', 'iPhone and iPad only for now. On Android, this page has all of it.', 'plan')}`,
      css: planCss + CSS,
      script: h.jsTag('js/weather.js') + h.jsTag('js/parking.js') + h.jsTag('js/day-trip.js'),
    }),
  );
  return true;
}
