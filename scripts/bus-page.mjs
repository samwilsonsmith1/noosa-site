// The ordinary buses round Noosa: /bus-times/, and the "Getting around" strip on the home page
// (just above the ideas for a day), which also holds the free holiday bus, the ferry and parking.
//
// We never copy a bus's times: Translink changes them for school holidays, public holidays and
// roadworks, so each route links to Translink's own live timetable. What a route is and where it
// stops was read from those pages on ROUTES_READ. Read them again when a route changes. The same
// routes are in the app (its src/lib/buses.ts): change them together.

import { PARK_ICON } from './parking-page.mjs';

export const ROUTES_READ = '2026-12-24';
const TIMETABLE = (route) => `https://jp.translink.com.au/plan-your-journey/timetables/bus/T/${route}`;
const TRANSLINK = 'https://translink.com.au/';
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

export function busTimesPage({ today, built, photo }, h) {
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
      a: 'Each route has its own on Translink’s site. Tap the button beside a route above, pick the day and which way you’re going, and it shows every stop and time.',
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

${block('source', 'Where this comes from', '', `      <p class="text">The routes and where they stop are from <a href="${TRANSLINK}" rel="noopener">Translink's</a> own timetables, read on ${fullDate(ROUTES_READ)}. We send you there for the times, so they're never out of date here.</p>`)}`;

  return h.frame({
    path: '/bus-times/',
    title: 'Noosa bus timetable: which bus goes where, route by route',
    description: 'The Noosa bus timetable by route: Tewantin, Noosaville, Hastings Street, Sunshine Beach, Peregian, Eumundi and the airport, with a link to each one’s live Translink timetable.',
    name: 'Noosa bus times',
    modified: ROUTES_READ,
    hero: { photo, h1: 'Noosa bus times', sub: 'Which bus goes where, with its timetable a tap away' },
    intro: `    <p class="lead">${['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'][ROUTES.length]} Translink buses run around Noosa, and every trip is 50 cents.${free ? ' Over the summer holidays there’s a free one as well.' : ''}</p>`,
    rail: 'toc',
    content,
    css: CSS + h.qaCss,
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
      <h3><a href="/bus-times/">Local bus timetables</a></h3>
      <p class="go-now">50 cents a trip</p>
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
