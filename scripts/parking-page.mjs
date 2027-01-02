// Where to park in Noosa: /parking/ (Sam, 30 Dec 2026).
//
// Every word, limit and pin is in scripts/parking.json, which is the app's src/data/parking.json
// copied whole: change both together. The limits are Noosa Council's own list of car parks, read on
// `read`; when they fill is what locals see, beside Council's 2018 count. Pins are OpenStreetMap's,
// never Google's, and a car park whose spot isn't certain has none. A notice drops off after its
// `to` date, and the park and ride follows BUS in build-pages.mjs. The secret spots people get on
// Instagram are never written here: this repo is public.
//
// How likely each one is, right now, is worked out in the visitor's browser by js/parking.js, on this
// page and on the map (/map/?show=parking): our estimate, never a live count, from
// scripts/parking-busy.json (made by the app's scripts/parking-busy.mjs, so never change it here).

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

export const PARKING = JSON.parse(readFileSync(new URL('./parking.json', import.meta.url), 'utf8'));

export const PARK_ICON = '<rect x="4" y="4" width="16" height="16" rx="5"/><path d="M10 16.5v-9h2.7a2.7 2.7 0 0 1 0 5.4H10"/>';

/** Writes map/parking.json: what the map and this page need to work out how likely a park is. */
export function parkingFile(ROOT, BUS) {
  const busy = JSON.parse(readFileSync(new URL('./parking-busy.json', import.meta.url), 'utf8'));
  const { areas, levels, estimate, ride } = PARKING;
  const pinned = [...areas.flatMap((a) => a.spots), ride].filter((s) => s.at);
  for (const s of pinned) if (!busy.spots[s.id]) throw new Error(`parking: no hours for "${s.id}" in scripts/parking-busy.json`);
  mkdirSync(new URL('map/', ROOT), { recursive: true });
  writeFileSync(
    new URL('map/parking.json', ROOT),
    JSON.stringify({
      areas: areas.map(({ id, spots }) => ({ id, spots: spots.filter((s) => s.at) })),
      ride: { id: ride.id, name: ride.name, at: ride.at, hours: ride.hours, limit: ride.limit },
      levels,
      estimate: { short: estimate.short, guess: estimate.guess },
      bus: { from: BUS.from, to: BUS.to },
      busy: { from: busy.from, surfM: busy.surfM, walkKm: busy.walkKm, days: busy.days, spots: busy.spots },
    }),
  );
}

/** A link js/trip.js turns into "Apple Maps or Google Maps". */
const directions = ({ name, at }, esc, words, cls) =>
  `<a class="${cls}" href="https://www.google.com/maps/dir/?api=1&amp;destination=${at.join(',')}" rel="noopener" data-go="${esc(name)}" data-apple="https://maps.apple.com/?daddr=${at.join(',')}&amp;q=${encodeURIComponent(name)}" aria-label="Directions to ${esc(name)}">${words}</a>`;

export function parkingPage({ today, built, photo }, h) {
  const { BUS, block, esc, fullDate, fromLine } = h;
  const P = PARKING;
  const riding = today >= BUS.from && today <= BUS.to;
  const notices = P.notices.filter((n) => today <= n.to);

  const onMap = (id) => `/map/?show=parking${id ? `&amp;spot=${id}` : ''}`;
  const shut = (s) => s.shut && today <= s.shut.to;
  const spot = (s) => `          <li>
            ${s.at && !shut(s) ? '<span class="pk-dot" aria-hidden="true"></span>' : ''}<div><strong>${s.at ? `<a href="${onMap(s.id)}">${esc(s.name)}</a>` : esc(s.name)}</strong>${s.at && !shut(s) ? `<span class="pk-n" data-park="${s.id}"></span>` : ''}${s.note ? `<span class="s">${esc(s.note)}</span>` : ''}</div>
            <span class="lim${s.easy ? ' easy' : ''}">${esc(shut(s) ? s.shut.words : s.limit)}</span>
            ${s.at && !shut(s) ? directions(s, esc, 'Directions', 'dir') : '<span class="dir" aria-hidden="true"></span>'}
          </li>`;
  const area = (a) => `      <div class="lot">
        <h3 id="${a.id}">${esc(a.name)}</h3>
        <p>${esc(a.text)}</p>
        <ul>
${a.spots.map(spot).join('\n')}
        </ul>
      </div>`;

  const sections = [
    `    <section id="likely" class="likely" aria-labelledby="pk-h" data-parking="map/parking.json?v=${h.version('map/parking.json')}" data-weather="js/weather.js?v=${h.version('js/weather.js')}">
      <div id="pk-now">
        <p class="pk-k">Any day, any hour</p>
        <h2 id="pk-h">Where you’re likely to get a park</h2>
        <p class="pk-d">See how full each car park usually gets, and how long you can stay. ${esc(P.estimate.short)}.</p>
      </div>
      <a class="btn" href="${onMap()}">See where’s likely on the map</a>
    </section>`,
    notices.length
      ? block('now', 'What’s different for now', '', `      <ul class="rows">\n${notices.map((n) => `        <li><strong>${esc(n.title)}.</strong> ${esc(n.text)}</li>`).join('\n')}\n      </ul>`)
      : '',
    block(
      'park-and-ride',
      riding ? 'The easy way: park and ride' : 'Park and ride',
      '',
      riding
        ? `      <p class="text">${esc(P.ride.on)} It runs every day until ${fullDate(BUS.to)}.</p>
      <dl class="facts">
${P.ride.times.filter((t) => !t.to || today <= t.to).map((t) => `        <div><dt>${esc(t.when)}</dt><dd>${esc(t.often)}</dd></div>`).join('\n')}
      </dl>
      <p class="acts">${directions(P.ride, esc, 'Directions', 'btn')} <a class="btn-line" href="/free-holiday-bus/">About the free bus</a></p>`
        : `      <p class="text">${esc(P.ride.off)} <a href="/free-holiday-bus/">How it works</a>.</p>`,
    ),
    block(
      'when',
      'When to get here',
      '',
      `      <ol class="whens">\n${P.when.map((w) => `        <li><p class="t">${esc(w.time)}</p><div><h3>${esc(w.title)}</h3><p>${esc(w.text)}</p></div></li>`).join('\n')}\n      </ol>`,
    ),
    block('surf', 'When the surf’s up', '', `${P.surf.map((t) => `      <p class="text">${esc(t)}</p>`).join('\n')}\n      <p class="acts"><a class="btn-line" href="/surf/">See the surf</a></p>`),
    block(
      'longer',
      P.longer.title,
      '',
      `      <p class="text">${esc(P.longer.text)}</p>
      <dl class="facts">
${P.longer.rows.map((r) => `        <div><dt>${esc(r.limit)}</dt><dd>${esc(r.early)}<br>${esc(r.late)}</dd></div>`).join('\n')}
      </dl>
      <p class="text">${esc(P.longer.but)}</p>
      <p class="text">${esc(P.longer.camp)}</p>`,
    ),
    block('car-parks', 'Car parks and time limits', '', `      <p class="text" id="pk-when">Tap one to see it on the map.</p>\n      <div class="lots">\n${P.areas.map(area).join('\n')}\n      </div>`),
    block(
      'how',
      'How we work it out',
      '',
      `      <p class="text">${esc(P.estimate.long)}</p>\n      <ul class="rows lvls">\n${P.levels.map((l) => `        <li><i style="background:${LEVEL_COLOUR[l.id]}"></i><strong>${esc(l.name)}.</strong> ${esc(l.text)}</li>`).join('\n')}\n      </ul>\n      <p class="acts"><a class="btn-line" href="${P.count}" rel="noopener">Council’s 2018 count</a></p>`,
    ),
    block('kind', 'Be nice about it', '', `      <ul class="nice">\n${P.kind.map((k) => `        <li><h3>${esc(k.title)}</h3><p>${esc(k.text)}</p></li>`).join('\n')}\n      </ul>`),
    `    <section id="secret" class="secret" aria-labelledby="h-secret">
      <h2 id="h-secret">${esc(P.secret.title)}</h2>
      <p>${esc(P.secret.text)}</p>
      <a class="btn" href="${P.secret.url}" rel="noopener">${esc(P.secret.button)}</a>
    </section>`,
    block('rules', 'Don’t get a ticket', '', `      <ul class="rows">\n${P.rules.map((r) => `        <li>${esc(r)}</li>`).join('\n')}\n      </ul>`),
    block(
      'source',
      'Where this comes from',
      '',
      `      <p class="text">The limits are from <a href="${P.list}" rel="noopener">Noosa Council’s list of car parks</a> and the summer changes from <a href="${P.holidays}" rel="noopener">its holiday travel page</a>, both read on ${fullDate(P.read)}. When things fill up is what we see living here, and it matches <a href="${P.count}" rel="noopener">Council’s 2018 count</a>. Spots on the map © OpenStreetMap contributors.</p>`,
    ),
  ];

  return h.frame({
    path: '/parking/',
    title: 'Where to park in Noosa: car parks, time limits and when they fill',
    description: 'Parking in Noosa by locals: car parks near Main Beach, Hastings Street and the national park, their time limits, what time they fill up, and the free park and ride.',
    name: 'Where to park in Noosa',
    modified: P.read,
    hero: { photo, h1: 'Where to park in Noosa', sub: 'Car parks, time limits and when they fill up' },
    intro: `${fromLine}    <p class="lead">${esc(P.lead)}${riding ? ' This summer the easy way in is the free park and ride.' : ''} <a href="/day-trip/">Coming for the day? See when to leave</a>.</p>`,
    rail: 'toc',
    content: sections.filter(Boolean).join('\n\n'),
    css: CSS,
    built,
    script: h.jsTag('js/parking.js'),
  });
}

// The same as js/parking.js and the app's `parkingColors`.
const LEVEL_COLOUR = { good: '#2B7555', hunt: '#44728A', hard: '#AE5036', full: '#7C2F3B' };

const CSS = `  .likely { display: flex; align-items: center; justify-content: space-between; gap: 20px 32px; flex-wrap: wrap; padding: 26px 28px; background: var(--surface); border-radius: 24px; }
  .likely > div { flex: 1 1 320px; }
  .likely h2 { margin: 2px 0 4px; }
  .likely p { margin: 0; font-size: 15px; line-height: 1.55; color: var(--ink-soft); }
  .likely .pk-k { font-size: 14px; font-weight: 600; color: var(--muted); }
  .likely .btn { margin: 0; }
  .lvls i { display: inline-block; width: 10px; height: 10px; margin-right: 10px; border-radius: 10px; }
  .lot .pk-n { display: block; font-size: 14px; }
  .lot .pk-n:empty { display: none; }
  .lot .pk-n b { font-weight: 600; }
  .lot strong a { color: inherit; text-decoration: none; }
  .lot strong a:hover { color: var(--laguna); text-decoration: underline; text-underline-offset: 3px; }
  .btn-line { display: inline-flex; align-items: center; min-height: 48px; padding: 0 22px; border: 1px solid var(--border-strong, #C3CED2); border-radius: 999px; color: var(--ink); font-size: 15px; font-weight: 600; text-decoration: none; white-space: nowrap; transition: border-color 0.25s ease; }
  .btn-line:hover { border-color: var(--ink); color: var(--ink); }
  .acts { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 18px 0 0; }
  .acts > a { margin: 0; }
  .whens, .nice, .lot ul { margin: 0; padding: 0; list-style: none; }
  .whens { padding: 4px 24px; background: var(--surface); border-radius: 20px; }
  .whens li { display: grid; grid-template-columns: 168px minmax(0, 1fr); column-gap: 20px; padding: 18px 0; border-top: 1px solid var(--hairline); }
  .whens li:first-child { border-top: 0; }
  .whens p { margin: 2px 0 0; font-size: 15px; line-height: 1.55; color: var(--ink-soft); }
  .whens .t { margin: 0; font-size: 17px; line-height: 1.35; font-weight: 600; color: var(--laguna); font-variant-numeric: tabular-nums; }
  .lots { display: grid; gap: 12px; }
  .lot { padding: 22px 24px 6px; background: var(--surface); border-radius: 20px; }
  .lot h3 { font-size: 19px; scroll-margin-top: calc(92px + var(--stick, 0px)); }
  .lot > p { margin: 4px 0 10px; max-width: 40em; font-size: 15px; line-height: 1.55; color: var(--ink-soft); }
  .lot li { display: grid; position: relative; grid-template-columns: minmax(0, 1fr) auto 84px; align-items: center; column-gap: 18px; min-height: 60px; padding: 8px 0 8px 36px; border-top: 1px solid var(--hairline); font-size: 15px; line-height: 1.5; }
  .lot .pk-dot { position: absolute; left: 0; top: calc(50% - 11px); width: 22px; height: 22px; }
  .lot strong { font-weight: 600; }
  .lot .s { display: block; font-size: 14px; color: var(--muted); }
  .lim { color: var(--ink-soft); text-align: right; }
  .lim.easy { padding: 4px 12px; border-radius: 999px; background: var(--tint); color: var(--ink); font-size: 14px; font-weight: 600; }
  .lot a.dir { display: inline-flex; align-items: center; justify-content: flex-end; min-height: 44px; font-size: 14px; font-weight: 600; text-decoration: none; }
  .lot a.dir:hover { text-decoration: underline; text-underline-offset: 3px; }
  .nice { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
  .nice li { padding: 22px 24px; background: var(--surface); border-radius: 20px; }
  .nice p { margin: 4px 0 0; font-size: 15px; line-height: 1.55; color: var(--ink-soft); }
  .secret { padding: 32px; background: var(--ink); border-radius: 24px; color: #fff; }
  .secret h2 { margin: 0; color: #fff; }
  .secret p { margin: 8px 0 20px; max-width: 34em; font-size: 16px; line-height: 1.6; color: rgba(255, 255, 255, 0.86); }
  .secret .btn { margin: 0; background: #fff; color: var(--ink); }
  @media (max-width: 800px) {
    .whens { padding: 2px 18px; }
    .lot { padding: 18px 18px 4px; }
    .nice { grid-template-columns: minmax(0, 1fr); gap: 10px; }
    .nice li { padding: 18px; }
    .secret { padding: 26px 22px; }
  }
  @media (max-width: 600px) {
    .whens li { grid-template-columns: minmax(0, 1fr); row-gap: 2px; padding: 16px 0; }
    .whens .t { font-size: 15px; }
    .lot li { grid-template-columns: minmax(0, 1fr) auto; column-gap: 12px; row-gap: 0; padding: 12px 0 12px 34px; }
    .lot li > div { grid-column: 1; }
    .lim { grid-column: 1; grid-row: 2; justify-self: start; text-align: left; }
    .lim.easy { margin-top: 4px; }
    .lot .dir { grid-column: 2; grid-row: 1 / span 2; }
  }
`;
