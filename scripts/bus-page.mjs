// The ordinary buses round Noosa: /bus-times/, and the "Getting around" strip on the home page
// (just above the ideas for a day), which also holds the free holiday bus, the ferry and parking.
//
// The trip planner and the live buses at the top (Sam, 2 Jan 2027) run on Translink's open data, which
// is licensed for this (CC BY 4.0): scripts/bus-data.mjs cuts the timetable down, js/buses.js asks where
// the buses are and js/bus.js puts them on the page. What a route is and what it's handy for, below, is
// in our words, read from Translink's own pages on ROUTES_READ: read them again when a route changes.
// The same routes are in the app (its src/lib/buses.ts): change them together. The free holiday bus
// isn't in Translink's data, so it's never in the planner.

import { FERRY_CSS, PM_CSS } from './answer-pages.mjs';
import { PARK_ICON } from './parking-page.mjs';

export const ROUTES_READ = '2026-12-24';
const TIMETABLE = (route) => `https://jp.translink.com.au/plan-your-journey/timetables/bus/T/${route}`;
const TRANSLINK = 'https://translink.com.au/';
const OPEN_DATA = 'https://translink.com.au/about-translink/open-data';
const CC_BY = 'https://creativecommons.org/licenses/by/4.0/';
const FARES = 'https://translink.com.au/tickets-and-fares/fares-and-zones';
// The routes Translink shows not running on Christmas Day (its pages for that date, read on ROUTES_READ).
const CHRISTMAS = { date: '2026-12-25', off: ['626', '627', '628', '629', '630', '632'] };
// Translink's school holiday timetables, and its notice about them.
const HOLIDAYS = { to: '2027-01-24', notice: 'https://translink.com.au/updates/1234631' };

/** route, where it runs, the way it goes, and what it's handy for. */
export const ROUTES = [
  ['620', 'Tewantin to Maroochydore', 'Through Noosaville, Noosa Heads, Sunshine Beach, Peregian Beach and Coolum', 'Hastings Street, Gympie Terrace and the eastern beaches'],
  ['622', 'Noosa Junction to Maroochydore', 'Through Noosa Civic, Peregian Springs, Coolum and Marcoola', 'The Sunshine Coast Airport'],
  ['626', 'Tewantin to Sunrise Beach', 'Through Noosaville, Noosa Heads and Noosa Junction', 'Hastings Street and Gympie Terrace'],
  ['627', 'Tewantin to Sunshine Beach', 'Through Noosaville, Noosa Heads and Noosa Junction', 'Hastings Street, and Duke Street at Sunshine Beach'],
  ['628', 'Tewantin to Noosa Junction', 'Past Noosa Hospital, Noosa Civic and the back of Noosaville', 'The shops at Noosa Civic'],
  ['629', 'Tewantin to Noosa Junction', 'Through Noosa Civic, Noosa Parade and Noosa Heads', 'Noosa Civic and Hastings Street'],
  ['630', 'Noosa to Nambour, direct to Eumundi', 'Through Noosaville and Eumundi', 'Eumundi Markets, and the train at Nambour'],
  ['631', 'Noosa to Nambour', 'Through Noosaville, Tewantin, Cooroy, Eumundi and Yandina', 'Cooroy and Eumundi Markets'],
  ['632', 'Noosa to Cooran', 'Through Noosa Civic, Tewantin, Cooroy and Pomona', 'Cooroy and Pomona'],
];

const BUS_ICON = '<path d="M5 17V6.5C5 4.5 8 4 12 4s7 .5 7 2.5V17z"/><path d="M5 11.5h14"/><path d="M7 17v2.5M17 17v2.5"/><path d="M8.5 14.3h.01M15.5 14.3h.01"/>';
const FERRY_ICON = '<path d="M4 14.5h16l-2 4H6z"/><path d="M6.5 14.5V9.5h9l2.5 5"/><path d="M10 9.5V6"/><path d="M3 21c1.5 0 1.5-.8 3-.8s1.5.8 3 .8 1.5-.8 3-.8 1.5.8 3 .8 1.5-.8 3-.8 1.5.8 3 .8"/>';
const TIMES_ICON = '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>';
const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

/** When the free holiday bus is on, or about to be: the home page mentions it from two weeks before. */
const busSoon = (BUS, today, addDays) => today >= addDays(BUS.from, -14) && today <= BUS.to;

/** Days we looked at on Translink for every route here, both ways, on 2 January 2027. */
const SEEN = { days: 'Sunday 24 January and Australia Day, Tuesday 26 January 2027', until: '2027-01-26' };

export function busTimesPage({ today, built, photo, times }, h) {
  const { BUS, block, rowsCard, esc, dateSpan, fullDate, addDays } = h;
  const free = busSoon(BUS, today, addDays);
  const row = ([route, where, via, handy]) => `        <li>
          <span class="no" aria-hidden="true">${route}</span>
          <div><h3>${esc(where)}</h3><p>${esc(via)}.</p><p class="for">Handy for ${esc(handy[0] === 'T' ? handy[0].toLowerCase() + handy.slice(1) : handy)}</p></div>
          <a class="btn-line" href="${TIMETABLE(route)}" rel="noopener" aria-label="Route ${route} times on Translink">${route} times</a>
        </li>`;

  // What people type into a search engine, word for word where it reads well (Search Console, 2 Jan 2027).
  const asked = [
    {
      q: 'Where’s the Noosa bus timetable?',
      a: 'Right here. Pick where you’re getting on and where you’re going at the top of this page, for now or any day in the next two weeks. For a whole route’s timetable, tap the button beside it above and it opens on Translink’s site.',
    },
    {
      q: 'Can you track the bus in Noosa?',
      a: 'Yes, the nine Translink routes here. Where it says “Live”, that bus is being tracked and the time is when it’s really expected. Where it says “From the timetable”, it isn’t being tracked yet. The free holiday bus can’t be tracked.',
    },
    {
      q: 'Do buses run on Sundays and public holidays?',
      a: `Yes, most do, often at different times from a weekday and with fewer trips.${today <= SEEN.until ? ` Translink has buses on every route here on ${SEEN.days}.` : ''} Pick your date on the timetable to be sure. Christmas Day is the big exception.`,
      link: { label: 'Public holidays in Noosa', to: '/public-holidays/' },
    },
    { q: 'Do buses run on Christmas Day?', a: `Hardly. In ${CHRISTMAS.date.slice(0, 4)} Translink showed none on routes ${CHRISTMAS.off.slice(0, -1).join(', ')} and ${CHRISTMAS.off.at(-1)}.`, link: { label: 'What’s open on Christmas Day', to: '/christmas-day/' } },
    {
      q: 'Is there a free bus in Noosa?',
      a: `In the summer school holidays, yes: Council’s loop bus. ${free ? `This summer’s runs ${today < BUS.from ? dateSpan(BUS.from, BUS.to) : `until ${fullDate(BUS.to)}`}.` : 'It’s finished for now.'} Every other bus is 50 cents a trip.`,
      link: { label: 'The free bus, its times and stops', to: '/free-holiday-bus/' },
    },
  ];

  // Only with a timetable to plan from, and only once the scripts are there to answer.
  const arrow = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
  const end = (word, id) => `<div class="tr-e"><span id="${id}">${word}</span><button class="tr-pick" type="button" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="${id} ${id}-is"><span id="${id}-is"></span>${arrow}</button></div>`;
  // Tewantin across to Sunshine Beach, where most of them are. The big map has the rest.
  const drawn = times && h.placeMap({ lat: -26.392, lng: 153.034 }, { w: 720, h: 400, points: [{ lat: -26.387, lng: 153.034 }, { lat: -26.424, lng: 153.108 }] });
  const planner = drawn
    ? `  <section class="trip" id="trip" aria-labelledby="h-trip" hidden>
    <h2 id="h-trip">Plan a bus trip</h2>
    <div class="tr-f">
      ${end('From', 'bt-from')}
      <button class="tr-swap" type="button" aria-label="Swap the two bus stops"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16M3.500 7.500L7 4l3.500 3.500M17 20V4M13.500 16.500L17 20l3.500-3.500"/></svg></button>
      ${end('To', 'bt-to')}
    </div>
    <div class="bw">
      <span class="bw-s" role="group" aria-label="When"><button type="button" aria-pressed="true">Leave now</button><button type="button" aria-pressed="false">Later</button></span>
      <button class="tr-me" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11l18-8-8 18-2-8z"/></svg>Use my location</button>
    </div>
    <div class="bw-l" hidden><select aria-label="Day"></select><input type="time" aria-label="Time"></div>
    <p class="tr-note" role="status" hidden></p>
    <div class="bo-out"></div>
    <p class="tr-p">Your location stays in your browser. We never see it or keep it.</p>
  </section>

  <section class="bl" id="live" aria-labelledby="h-live" hidden>
    <h2 id="h-live">Where the buses are now</h2>
    <a class="pm bm" href="/map/?show=buses" data-frame="${drawn.frame.join()}" aria-label="Open the map">
      ${drawn.svg}
      <span class="pm-go">Open the map</span>
    </a>
    <p class="pm-o"><span class="bl-n" role="status"></span> <a href="https://www.openstreetmap.org/copyright" rel="noopener">© OpenStreetMap contributors</a></p>
    <ul class="ba" hidden></ul>
    <ul class="bl-list"></ul>
    <button class="bl-all" type="button" hidden>Show every bus</button>
    <p class="tr-p">Live from Translink, checked every 20 seconds. The free holiday bus isn’t tracked, so it’s not on here.</p>
  </section>

`
    : '';

  const content = `${
    free
      ? `${block(
          'free',
          'The free one first',
          '',
          `      <p class="text">Council's free holiday bus loops past Hastings Street, Noosa Junction and the park and ride on Weyba Road ${today < BUS.from ? `from ${dateSpan(BUS.from, BUS.to)}` : `until ${fullDate(BUS.to)}`}. It has no set times to learn: one comes every 15 minutes from 7am to 7pm, then every 30 minutes till 10pm.</p>
      <p class="acts"><a class="btn" href="/free-holiday-bus/">About the free bus</a> <a class="btn-line" href="/map/?show=bus">Its stops on the map</a></p>`,
        )}\n\n`
      : ''
  }${block('routes', 'Which bus goes where', "Each button opens that bus's timetable on Translink's own site, where you can pick the day and the way you're going.", `      <ul class="routes">\n${ROUTES.map(row).join('\n')}\n      </ul>`)}

${h.block('ask', 'What people ask', '', h.big.answers(asked))}

${block(
  'know',
  'Good to know',
  '',
  rowsCard([
    '        <li><strong>Be at the stop a few minutes early</strong>, even for a live one. A late bus can make up time.</li>',
    `        <li><strong>50 cents a trip</strong>, however far you go. <a href="${FARES}" rel="noopener">Translink's fares page</a> has the ways to pay.</li>`,
    today <= HOLIDAYS.to
      ? `        <li><strong>Some times change over the school holidays</strong>, until ${fullDate(HOLIDAYS.to)}, and again on public holidays. Pick your date on Translink's page and it shows the right ones. <a href="${HOLIDAYS.notice}" rel="noopener">Translink's note</a> lists the routes.</li>`
      : `        <li><strong>Times change on school and public holidays.</strong> Pick your date on Translink's page and it shows the right ones.</li>`,
    ...(today <= CHRISTMAS.date ? [`        <li><strong>On Christmas Day</strong> Translink shows no buses on routes ${CHRISTMAS.off.slice(0, -1).join(', ')} and ${CHRISTMAS.off.at(-1)}.</li>`] : []),
    '        <li><strong>For Hastings Street</strong>, get off at Noosa Heads station. For the shops and the cinema, it’s Noosa Junction station.</li>',
  ]),
)}

${block('ferry', 'Or go by river', '', `      <p class="text">The Noosa Ferry runs between Tewantin and Hastings Street, with stops along Noosaville.</p>
      <p class="acts"><a class="btn" href="/ferry-times/">Ferry times</a> <a class="btn-line" href="/map/?show=ferry">Its stops on the map</a></p>`)}

${block('source', 'Where this comes from', '', `      <p class="text">The routes and where they stop are from <a href="${TRANSLINK}" rel="noopener">Translink's</a> own timetables, read on ${fullDate(ROUTES_READ)}.${drawn ? ` The times and where the buses are come from <a href="${OPEN_DATA}" rel="noopener">Translink's open data</a> (State of Queensland), used under <a href="${CC_BY}" rel="noopener">CC BY 4.0</a> and cut down to these routes.` : ''}</p>
      <p class="text">We're not part of Translink, and it doesn't check or back this page. Times can change or be wrong, so leave some room if you've a flight or a train to catch.</p>`)}`;

  return h.frame({
    path: '/bus-times/',
    title: 'Noosa bus timetable, trip planner and live buses',
    description: 'The Noosa bus timetable by route: Tewantin, Noosaville, Hastings Street, Sunshine Beach, Peregian, Eumundi and the airport, with a trip planner and where the buses are right now.',
    name: 'Noosa bus times',
    modified: ROUTES_READ,
    hero: { photo, h1: 'Noosa bus times', sub: 'Plan a trip, and see where the bus is right now' },
    intro: `    <p class="lead">${['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'][ROUTES.length]} Translink buses run around Noosa, and every trip is 50 cents.${free ? ' Over the summer holidays there’s a free one as well.' : ''}</p>

${planner}`,
    rail: 'toc',
    content,
    css: (drawn ? FERRY_CSS + PM_CSS + PLAN_CSS : '') + CSS + h.qaCss,
    script: drawn ? ['js/bus-core.js', 'js/buses.js', 'js/bus.js'].map((js) => h.jsTag(js)).join('') : '',
    graph: h.big.faq(asked),
    built,
  });
}

const CSS = `  .routes { margin: 0; padding: 0; list-style: none; display: grid; gap: 10px; }
  .routes li { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 6px 20px; padding: 20px 24px; background: var(--surface); border-radius: 20px; }
  .routes .no { display: flex; align-items: center; justify-content: center; width: 60px; height: 44px; border-radius: 12px; background: var(--tint); color: var(--ink); font-size: 17px; font-weight: 600; }
  .routes h3 { margin: 0; font-size: 17px; font-weight: 600; line-height: 1.35; }
  .routes p { margin: 2px 0 0; font-size: 15px; line-height: 1.5; color: var(--ink-soft); }
  .routes .for { color: var(--muted); font-size: 14px; }
  .btn-line { display: inline-flex; align-items: center; min-height: 48px; padding: 0 22px; border: 1px solid var(--border-strong, #C3CED2); border-radius: 999px; color: var(--ink); font-size: 15px; font-weight: 600; text-decoration: none; white-space: nowrap; transition: border-color 0.25s ease; }
  .btn-line:hover { border-color: var(--ink); color: var(--ink); }
  .routes .btn-line { min-height: 44px; padding: 0 18px; }
  .acts { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .acts > a { margin: 0; }
  @media (max-width: 600px) {
    .routes li { grid-template-columns: auto minmax(0, 1fr); align-items: start; gap: 14px 14px; padding: 18px; }
    .routes .btn-line { grid-column: 1 / -1; justify-content: center; align-self: stretch; }
  }
`;

// The planner and the live map, on top of the ferry's (FERRY_CSS), in the bus's green.
const PLAN_CSS = `  .trip, .bl { --bus: #2C7A57; scroll-margin-top: 90px; }
  .tr-pick:hover, .tr-pick[aria-expanded=true] { border-color: var(--bus); }
  .tr-pick { padding-left: 16px; }
  .bp { position: absolute; z-index: 6; top: calc(100% + 6px); left: 0; width: 100%; min-width: 330px; padding: 8px; border: 1px solid var(--border); border-radius: 18px; background: #fff; animation: tr-in 0.18s ease-out; scroll-margin: 90px 0 24px; }
  .tr-e:last-child .bp { left: auto; right: 0; }
  .bp[hidden] { display: none; }
  .bp input { box-sizing: border-box; width: 100%; height: 48px; padding: 0 14px; border: 1px solid var(--border); border-radius: 12px; background: var(--bg); color: var(--ink); font: inherit; font-size: 16px; }
  .bp ul { max-height: min(380px, 56vh); margin: 6px 0 0; padding: 0; overflow: auto; overscroll-behavior: contain; list-style: none; }
  .bp li { display: flex; align-items: center; gap: 12px; min-height: 52px; padding: 6px 10px; border-radius: 12px; cursor: pointer; }
  .bp li.at { background: var(--bg); }
  .bp li.none { min-height: 0; padding: 10px; font-size: 14px; line-height: 1.45; color: var(--muted); cursor: default; }
  .bp li div { flex: 1; min-width: 0; }
  .bp strong { display: block; color: var(--ink); font-size: 16px; font-weight: 600; line-height: 1.35; }
  .bp small { display: block; font-size: 13.5px; line-height: 1.4; color: var(--muted); }
  .bp .near { color: var(--bus); font-weight: 600; }
  .bp .bp-r { flex: none; max-width: 92px; text-align: right; font-variant-numeric: tabular-nums; }
  .bp svg { flex: none; width: 18px; height: 18px; fill: none; stroke: var(--bus); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  .bw { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-top: 14px; }
  .bw .tr-me { margin: 0; }
  .bw .tr-me svg { stroke: var(--bus); }
  .tr-swap svg { stroke: var(--bus); }
  .bw-s { display: inline-flex; padding: 3px; border-radius: 999px; background: var(--bg); }
  .bw-s button { min-height: 44px; padding: 0 20px; border: 0; border-radius: 999px; background: none; color: var(--ink-soft); font: inherit; font-size: 15px; font-weight: 600; cursor: pointer; }
  .bw-s button[aria-pressed=true] { background: #fff; color: var(--ink); }
  .bw-l { display: flex; gap: 10px; margin-top: 10px; }
  .bw-l[hidden] { display: none; }
  .bw-l > * { box-sizing: border-box; flex: 1; min-width: 0; max-width: 220px; height: 48px; padding: 0 14px; border: 1px solid var(--border); border-radius: 14px; background: var(--bg); color: var(--ink); font: inherit; font-size: 16px; font-weight: 600; }
  .bo-out h3 { margin: 22px 0 0; font-size: 17px; font-weight: 600; letter-spacing: -0.01em; line-height: 1.4; }
  .bo-list { margin: 14px 0 0; padding: 0; list-style: none; }
  .bo-out h3 + .bo-list { margin-top: 6px; }
  .bo-list > li { border-top: 1px solid var(--hairline); }
  .bo summary { display: flex; align-items: center; gap: 14px; padding: 14px 0; cursor: pointer; list-style: none; }
  .bo summary::-webkit-details-marker { display: none; }
  .bo summary > div:first-child { flex: 1; min-width: 0; }
  .bo summary > svg { flex: none; width: 18px; height: 18px; fill: none; stroke: var(--muted); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; transition: transform 0.2s; }
  .bo[open] summary > svg { transform: rotate(180deg); }
  .bo summary strong { display: block; font-size: 18px; font-weight: 600; letter-spacing: -0.01em; line-height: 1.35; }
  .bo-l { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; margin-top: 4px; font-size: 14.5px; line-height: 1.4; color: var(--ink-soft); }
  .bo-l span { margin-left: 4px; }
  .bo-r { flex: none; text-align: right; font-size: 14.5px; line-height: 1.4; color: var(--muted); }
  .bo-r strong { display: block; color: var(--ink); font-size: 16px; font-weight: 600; line-height: 1.4; }
  .bo .bo-r strong { font-size: 16px; }
  .bo-r span { display: block; }
  .bn, .bm-b { display: inline-flex; align-items: center; justify-content: center; min-width: 42px; height: 26px; padding: 0 7px; border-radius: 8px; background: var(--bus); color: #fff; font-size: 14px; font-style: normal; font-weight: 700; font-variant-numeric: tabular-nums; }
  .on, .tr-out span.on { color: var(--bus); font-weight: 600; }
  .bo .tr-out { margin: 0; padding: 2px 0 0 16px; border-left: 3px solid var(--bus); }
  .bo .tr-out li:first-child { border-top: 0; padding-top: 2px; }
  .bo-m { display: inline-flex; align-items: center; min-height: 44px; margin: 8px 0 10px; font-size: 15px; font-weight: 600; }
  .bb { display: flex; align-items: center; gap: 14px; min-height: 44px; padding: 11px 0; border-top: 1px solid var(--hairline); }
  .bb > div:not(.bo-r) { flex: 1; min-width: 0; }
  .bb > .bn { flex: none; }
  .bb strong { display: block; font-size: 16px; font-weight: 600; line-height: 1.4; }
  .bb > div > span { display: block; font-size: 14.5px; line-height: 1.45; color: var(--ink-soft); }
  .bb.off > .bn { background: var(--muted); }
  .bb.off .bo-r strong { text-decoration: line-through; }
  .ba { margin: 14px 0 0; padding: 0; list-style: none; display: grid; gap: 8px; }
  .ba[hidden] { display: none; }
  .ba li { padding: 12px 16px; border-radius: 14px; background: var(--bg); font-size: 15px; line-height: 1.45; }
  .bl .ba li { background: var(--surface); }
  .ba strong { display: block; font-size: 13px; font-weight: 600; color: var(--muted); }
  .bl { margin: 0 0 34px; }
  .bl h2 { margin: 0 0 14px; font-size: 22px; font-weight: 500; letter-spacing: -0.02em; line-height: 1.3; }
  .bl-list { margin: 10px 0 0; padding: 0; list-style: none; }
  .bl-list .on { white-space: nowrap; }
  .bl-all { min-height: 44px; margin: 6px 0 0; padding: 0 20px; border: 1px solid var(--border); border-radius: 999px; background: var(--surface); color: var(--ink); font: inherit; font-size: 15px; font-weight: 600; cursor: pointer; }
  .bl-all[hidden] { display: none; }
  .bo-l .on, .bb .on { white-space: nowrap; }
  .bm { aspect-ratio: 720 / 400; }
  .bm .pm-n { font-size: 15px; }
  .bm .pm-go { z-index: 3; }
  .bm-b { position: absolute; z-index: 2; margin: -15px 0 0 -23px; min-width: 46px; height: 30px; border: 2px solid #fff; transition: left 1.2s ease, top 1.2s ease; }
  .bm-b.old { background: var(--muted); }
  @media (min-width: 760px) { .bl-list { display: grid; grid-template-columns: 1fr 1fr; gap: 0 32px; } }
  @media (prefers-reduced-motion: reduce) { .bm-b, .bo summary > svg { transition: none; } .bp { animation: none; } }
  @media (max-width: 600px) {
    .tr-e .bp, .tr-e:last-child .bp { left: 0; right: auto; width: calc(100% + 56px); min-width: 0; box-sizing: border-box; }
    .bm .pm-n { display: none; }
    .bm-b { min-width: 38px; height: 24px; margin: -12px 0 0 -19px; padding: 0 4px; font-size: 12.5px; border-width: 1.5px; }
    .bw-s { flex: 1; } .bw-s button { flex: 1; padding: 0 12px; white-space: nowrap; }
    .bw .tr-me { flex: 1; padding: 0 12px; white-space: nowrap; }
    .bo summary { gap: 10px; }
  }
`;

/** The home page's strip. What it says is true with no scripts; js/home.js puts in what's next. */
export function aroundStrip({ today }, h) {
  const { BUS, esc, addDays, fullDate, ferry } = h;
  const cards = [];
  if (busSoon(BUS, today, addDays)) {
    cards.push(`    <li class="go" data-bus="${esc(JSON.stringify({ from: BUS.from, to: BUS.to, nye: BUS.nye }))}">
      <span class="go-i">${svg(BUS_ICON)}</span>
      <h3><a href="/free-holiday-bus/">Free holiday bus</a></h3>
      <p class="go-now">Every 15 minutes from 7am to 7pm, then every 30 till 10pm</p>
      <p class="go-m">Past Hastings Street and the park and ride, until ${fullDate(BUS.to).replace(/^\w+ | \d{4}$/g, '')}</p>
      <a class="go-map" href="/map/?show=bus">Stops on the map</a>
    </li>`);
  }
  const found = ferry.ferryTimes();
  if (found) {
    const { t } = found;
    const last = t.stops.length - 1;
    // Each end of the run, for today and the next few days: enough for a browser to say what's next.
    const days = {};
    for (let i = 0; i < 4; i++) {
      const date = addDays(today, i);
      const day = ferry.ferryDay(t, date);
      days[date] = day.closed ? [[], []] : [ferry.callsAt(day, last, 'toTewantin'), ferry.callsAt(day, 0, 'toHastings')];
    }
    const ends = [t.stops[last].name, t.stops[0].name];
    cards.push(`    <li class="go" data-ferry="${esc(JSON.stringify({ ends, days }))}">
      <span class="go-i">${svg(FERRY_ICON)}</span>
      <h3><a href="/ferry-times/">Noosa Ferry</a></h3>
      <p class="go-now">Today and tomorrow, from every stop</p>
      <p class="go-m">Along the river between Tewantin and Hastings Street, ${t.stops.length} stops</p>
      <a class="go-map" href="/map/?show=ferry">Stops on the map</a>
    </li>`);
  }
  cards.push(`    <li class="go">
      <span class="go-i">${svg(TIMES_ICON)}</span>
      <h3><a href="/bus-times/">Local buses</a></h3>
      <p class="go-now">Plan a trip and see them live, 50 cents a trip</p>
      <p class="go-m">Tewantin, Sunshine Beach, Peregian, Eumundi Markets and the airport</p>
    </li>`);
  cards.push(`    <li class="go">
      <span class="go-i">${svg(PARK_ICON)}</span>
      <h3><a href="/parking/">Where to park</a></h3>
      <p class="go-now">Car parks, limits and when they fill</p>
      <p class="go-m">Main Beach, the national park, Noosa Junction and the river</p>
      <a class="go-map" href="/day-trip/">Coming for the day?</a>
    </li>`);
  return `<section class="wrap around-now" id="getting-around" aria-labelledby="around-title">
  <div class="ideas-head">
    <h2 id="around-title">Bus, ferry and parking</h2>
  </div>
  <ul class="gos">
${cards.join('\n')}
  </ul>
</section>`;
}
