// Pages that gather the app's places another way: a page for each area (/around/ and /around/<area>/),
// with the kids, when it rains, and where to watch the sunset. scripts/answer-pages.mjs calls
// `pickPages` with its own pieces (`kit`), so a place reads the same here as on every other list.
//
// They follow the app by themselves: which places a page shows comes from the listing's own area,
// kind, tags, best time and the app's picks for wet weather. A page with too little on it isn't
// written, and goes from the sitemap.
//
// Rules, the same as the other lists': words about a place are only its own blurb, nothing invites a
// swim where there are no lifeguards, hours are only the venue's own.

const KID_KINDS = /playground|water play|family day out|water park|day trip$|mini golf|gelato/i;
const NOT_KIDS = /fishing|jet ski|efoil|pontoon|boat, kayak|surfboard/i;
const NOT_SUNSET = /hire|surf school|lessons/i;
const SCENIC = ['beaches', 'walks', 'things-to-do'];

const CSS = `
  .head .glass { background: var(--surface); border: 1px solid var(--border); color: var(--ink-soft); backdrop-filter: none; -webkit-backdrop-filter: none; }
  .ar { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 32px 18px; margin: 32px 0 0; padding: 0; list-style: none; }
  .ar li { position: relative; }
  .ar .ph-w { display: block; overflow: hidden; border-radius: 20px; background: var(--ph); aspect-ratio: 4 / 3; }
  .ar img { display: block; width: 100%; height: 100%; object-fit: cover; transition: transform 0.6s cubic-bezier(0.2, 0.7, 0.2, 1); }
  .ar li:hover img { transform: scale(1.025); }
  .ar h2 { margin: 14px 0 0; font-size: 20px; font-weight: 600; letter-spacing: -0.015em; }
  .ar h2 a { color: var(--ink); text-decoration: none; }
  .ar h2 a::after { content: ""; position: absolute; inset: 0; border-radius: 20px; }
  .ar p { margin: 3px 0 0; font-size: 15px; line-height: 1.5; color: var(--ink-soft); }
  .ar .n { font-size: 14px; color: var(--muted); }
  .ar .credit { font-size: 11px; color: var(--muted); }
  .see { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin: 0 0 32px; padding: 0; list-style: none; }
  .see li { position: relative; }
  .see .ph-w { display: block; overflow: hidden; border-radius: 18px; background: var(--ph); aspect-ratio: 4 / 3; }
  .see img { display: block; width: 100%; height: 100%; object-fit: cover; }
  .see a { display: block; padding: 8px 2px 0; color: var(--ink); font-size: 14px; font-weight: 600; text-decoration: none; }
  .see a::after { content: ""; position: absolute; inset: 0; border-radius: 18px; }
  .see .credit { margin: 1px 2px 0; font-size: 11px; line-height: 1.4; color: var(--muted); }
  .next-a { display: flex; flex-wrap: wrap; gap: 8px; margin: 0; padding: 0; list-style: none; }
  .next-a a { min-height: 44px; display: inline-flex; align-items: center; padding: 0 18px; border-radius: 999px; border: 1px solid var(--border); background: var(--surface); color: var(--ink-soft); font-size: 15px; font-weight: 500; text-decoration: none; }
  .next-a a:hover { border-color: var(--ink); color: var(--ink); }
  .suns { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px; margin: 20px 0 0; padding: 14px 10px; background: var(--surface); border-radius: 20px; list-style: none; text-align: center; }
  .suns li { padding: 8px 2px; border-radius: 14px; font-size: 13px; line-height: 1.4; color: var(--muted); }
  .suns b { display: block; font-size: 16px; font-weight: 600; letter-spacing: -0.01em; color: var(--ink); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .suns li:first-child { background: var(--tint); color: var(--ink-soft); }
  @media (max-width: 899px) { .ar { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 26px 12px; } .ar h2 { font-size: 17px; } .ar p { font-size: 14px; } }
  @media (max-width: 700px) {
    .see { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .see li:first-child { grid-column: 1 / -1; }
    .suns { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    .suns li:nth-child(n + 5) { display: none; }
  }
`;

/** Sunset in Noosa Heads on a date, in minutes (the sum in js/noosa.js). */
export function sunsetOn(date) {
  const rad = Math.PI / 180;
  const [y, m, d] = date.split('-').map(Number);
  const n = Math.floor((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 0)) / 864e5);
  const g = ((2 * Math.PI) / 365) * (n - 0.5);
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const lat = -26.39 * rad;
  const ha = Math.acos(Math.cos(90.833 * rad) / (Math.cos(lat) * Math.cos(dec)) - Math.tan(lat) * Math.tan(dec)) / rad;
  return Math.round(720 - 4 * 153.09 - eq + 600 + 4 * ha);
}

export function pickPages(ctx, h, kit) {
  const { today, data, guides } = ctx;
  const { esc } = h;
  const { places, pages, EAT, INDOORS, SWIM_NOTES, AREA_ORDER, placeCard, tools, jump, section, HOW, itemList, page, put, nameLink, pagesFirst, areaName, inWords } = kit;
  const has = (p, ...tags) => tags.some((t) => (p.tags ?? []).includes(t));
  const flagsFirst = (p) => (p.patrol === 'patrolled' ? 0 : p.patrol === 'seasonal' ? 1 : 2);
  const beachTag = (p) => (p.patrol && SWIM_NOTES[p.patrol] ? { tag: SWIM_NOTES[p.patrol].title, quiet: p.patrol !== 'patrolled' } : {});
  const byBeach = (rows) => pagesFirst(rows).sort((a, b) => flagsFirst(a) - flagsFirst(b));
  const count = (n, one, many = `${one}s`) => (n ? `${n} ${n === 1 ? one : many}` : '');
  const img = (photo) =>
    `<span class="ph-w"><img src="${esc(photo.small.replace('/copies/200/', `/copies/${photo.most}/`))}" alt="${esc(photo.alt)}" width="400" height="300" loading="lazy" decoding="async"${photo.position ? ` style="object-position: ${esc(photo.position)}"` : ''}></span>`;
  const credit = (photo) => (photo.credit ? `<p class="credit">${esc(photo.credit)}</p>` : '');
  /** The groups of a page that have something in them, as sections of photo cards. */
  const sections = (groups) => groups.map((g) => section(g.id, g.heading, placeCard(g.rows, g.options ?? { hours: true }), g.count, g.short)).join('\n\n');
  const guideRow = (ids, heading) => {
    const picks = ids.map((id) => guides.find((g) => g.id === id)).filter(Boolean);
    return picks.length ? `\n${h.block('ideas', heading, '', h.guideGrid(picks.slice(0, 3), data, true, true))}\n` : '';
  };
  /** Three small photos, for the top of a page with no big one. */
  const threeOf = (rows) => `  <ul class="see">
${rows.map((p) => `    <li>${img(h.photoFor(p))}<a href="/places/${p.id}/">${esc(p.name)}</a>${credit(h.photoFor(p))}</li>`).join('\n')}
  </ul>
`;
  const wrote = new Map();

  // ---------------------------------------------------------------- a page for each area

  const inArea = (id) => places.filter((p) => p.area === id);
  const areas = AREA_ORDER.filter((id) => data.areas.has(id) && inArea(id).some((p) => pages.has(p.id)) && (inArea(id).length >= 6 || inArea(id).filter((p) => pages.has(p.id)).length >= 3));
  const areaPath = (id) => `/around/${id}/`;
  // Of the place itself, not of a venue: a beach, a lookout or a park first.
  const itself = (p) => !/^Pictured/.test(h.photoFor(p)?.credit ?? '');
  const scenes = (id) =>
    SCENIC.flatMap((c) => pagesFirst(inArea(id).filter((p) => p.category === c && pages.has(p.id) && (c !== 'things-to-do' || !p.price_level))))
      .concat(pagesFirst(inArea(id).filter((p) => p.category === 'things-to-do' && p.price_level && pages.has(p.id))))
      .filter(itself)
      .slice(0, 3);
  const theArea = (id) => ({ everglades: 'the Everglades', hinterland: 'the hinterland', 'north-shore': 'the North Shore' })[id] ?? areaName(id);
  const blurbOf = (id) => String(data.areas.get(id)?.blurb ?? '').trim().replace(/\.?$/, '.');

  for (const id of areas) {
    const path = areaPath(id);
    const all = inArea(id);
    const groups = [
      { id: 'beaches', heading: `Beaches`, short: 'Beaches', rows: byBeach(all.filter((p) => p.category === 'beaches')), options: beachTag },
      { id: 'walks', heading: 'Walks and lookouts', rows: pagesFirst(all.filter((p) => p.category === 'walks')), options: {} },
      { id: 'eat', heading: 'Eat and drink', rows: pagesFirst(all.filter((p) => EAT.includes(p.category))) },
      { id: 'do', heading: 'Things to do', rows: pagesFirst(all.filter((p) => p.category === 'things-to-do')) },
      { id: 'shows', heading: 'Markets and shows', rows: pagesFirst(all.filter((p) => p.category === 'whats-on')) },
      { id: 'stay', heading: 'Places to stay', rows: pagesFirst(all.filter((p) => p.category === 'stays')), options: {} },
    ].filter((g) => g.rows.length);
    const week = [0, 1, 2, 3, 4, 5, 6]
      .flatMap((n) => h.dayOf(data, h.addDays(today, n)).rows)
      .filter((r) => r.place.area === id);
    // One line a listing, however many days it runs on.
    const seen = new Set();
    const on = week.filter((r) => !seen.has(r.event.title + r.place.id) && seen.add(r.event.title + r.place.id)).slice(0, 5);
    const dayWord = (date) => (date === today ? 'Today' : date === h.addDays(today, 1) ? 'Tomorrow' : `${h.DAY_NAMES[new Date(`${date}T00:00:00Z`).getUTCDay()].slice(0, 3)} ${Number(date.slice(8))}`);
    const onCard = h
      .eventCard(on, { campaign: 'area_web' })
      .replace(/(<time datetime="(\d{4}-\d{2}-\d{2})[^"]*">)([^<]*)/g, (_, tag, date, words) => `${tag}${dayWord(date)}, ${words[0].toLowerCase()}${words.slice(1)}`);

    const hero = data.heroes.get(path);
    const see = scenes(id);
    const n = (c) => all.filter((p) => c.includes(p.category)).length;
    const sub = [count(n(['beaches']), 'beach', 'beaches'), count(n(['walks']), 'walk', 'walks and lookouts'), count(n(EAT), 'place to eat and drink', 'places to eat and drink'), count(n(['things-to-do']), 'thing to do', 'things to do')].filter(Boolean);
    const shortSub = sub.length > 1 ? `${sub.slice(0, 3).slice(0, -1).join(', ')} and ${sub.slice(0, 3).at(-1)}` : sub[0];
    const intro = `${
      hero || see.length < 3 ? '' : threeOf(see)
    }${h.updatedLine(today)}
  <p class="lead">${esc(blurbOf(id))}</p>

${jump([...(on.length ? [['On this week', 'week']] : []), ...groups.map((g) => [g.short ?? g.heading, g.id])])}

${tools()}`;
    const near = areas.filter((a) => a !== id);
    const main = `${on.length ? `${h.block('week', 'On this week', '', `${onCard}\n      <p class="more"><a href="/whats-on/">Everything on this week</a></p>`)}\n\n` : ''}${sections(groups.map((g) => ({ ...g, options: g.options ?? { hours: true } })))}
${guideRow(guides.filter((g) => g.stops.filter((s) => s.place?.area === id).length >= Math.min(3, g.stops.length)).map((g) => g.id), 'Ready-made days around here')}
  <section aria-labelledby="h-next">
    <h2 id="h-next">Next door</h2>
    <ul class="next-a">
${near.map((a) => `      <li><a href="${areaPath(a)}">${esc(areaName(a))}</a></li>`).join('\n')}
    </ul>
  </section>

${HOW}

${h.appCard(
  `Take ${theArea(id)} with you`,
  'The Noosa App has every place here with its hours, the way there and what’s on today, and puts your picks into a plan for each day. Free, no account.',
  'iPhone and iPad only for now.',
  'explore',
)}`;
    const place = { everglades: 'The Noosa Everglades', hinterland: 'The Noosa hinterland', 'north-shore': 'Noosa North Shore' }[id] ?? areaName(id);
    put(
      path,
      page({
        path,
        title: `${place}: what to do and where to eat`,
        description: `${place}, ${blurbOf(id).replace(/\.$/, '').replace(/^Across/, 'across')}: ${shortSub}, picked by locals, with what’s on this week. From the Noosa App.`,
        name: place,
        crumbs: [['Around Noosa', '/around/']],
        head: { back: ['Around Noosa', '/around/'], h1: esc(place), sub: shortSub },
        intro,
        main,
        ld: itemList(path, groups.flatMap((g) => g.rows)),
        css: CSS,
      }),
    );
    wrote.set(path, true);
  }

  if (areas.length >= 3) {
    const path = '/around/';
    const taken = new Set();
    const cards = areas.map((id) => {
      const p = scenes(id).find((x) => !taken.has(h.photoFor(x).small)) ?? scenes(id)[0];
      const photo = h.photoFor(p);
      taken.add(photo.small);
      const n = inArea(id).length;
      return `    <li>${img(photo)}
      <h2><a href="${areaPath(id)}">${esc(areaName(id))}</a></h2>
      <p>${esc(blurbOf(id))}</p>
      <p class="n">${n} places</p>${credit(photo)}</li>`;
    });
    put(
      path,
      page({
        path,
        title: 'Around Noosa: every town and what it’s known for',
        description: `Noosa Heads, Noosaville, Sunshine Beach, Peregian, the hinterland and more: what each part of Noosa is known for, with places to eat, beaches, walks and what’s on. From the Noosa App.`,
        name: 'Around Noosa',
        head: { h1: 'Around Noosa', sub: `${areas.length} parts of it, and what each one is known for` },
        intro: `  <p class="lead">From Hastings Street to the hinterland. Pick a part of Noosa for its beaches, walks, places to eat and what’s on there this week, or see <a href="/map/">all of it on the map</a>.</p>`,
        main: `  <ul class="ar">
${cards.join('\n')}
  </ul>

${h.appCard('Know where you are', 'The Noosa App shows what’s good right now and how far away it is. Free, no account.', 'iPhone and iPad only for now.')}`,
        ld: {
          '@context': 'https://schema.org',
          '@type': 'ItemList',
          '@id': `${h.SITE}${path}#list`,
          numberOfItems: areas.length,
          itemListElement: areas.map((id, i) => ({ '@type': 'ListItem', position: i + 1, name: areaName(id), url: `${h.SITE}${areaPath(id)}` })),
        },
        css: CSS,
        rail: '',
      }),
    );
    wrote.set(path, true);
  }

  // ---------------------------------------------------------------- the picks

  /** A page of groups: { path, title, description, name, head, lead, note, groups, after, app }. */
  function picksPage({ path, title, description, name, sub, lead, note = '', top = '', groups, after = '', app, see, least = 6 }) {
    const shown = groups.filter((g) => g.rows.length);
    const all = [...new Set(shown.flatMap((g) => g.rows))];
    if (all.length < least) return;
    put(
      path,
      page({
        path,
        title,
        description: description(all.length),
        name,
        crumbs: [['Things to do in Noosa', '/things-to-do/']],
        head: { back: ['Things to do in Noosa', '/things-to-do/'], h1: name, sub: sub(all.length) },
        intro: `${data.heroes.has(path) || !see ? '' : threeOf(see)}${h.updatedLine(today)}
  <p class="lead">${lead}</p>${note}${top}

${jump(shown.map((g) => [g.short ?? g.heading, g.id]))}

${tools()}`,
        main: `${sections(shown)}
${after}
${HOW}

${h.appCard(...app)}`,
        ld: itemList(path, all),
        css: CSS,
      }),
    );
    wrote.set(path, true);
  }
  const once = () => {
    const seen = new Set();
    return (rows) => pagesFirst(rows.filter((p) => !seen.has(p.id) && seen.add(p.id)));
  };

  {
    const pick = once();
    const kid = (p) => p.patrol !== 'none' && !['bars', 'restaurants', 'stays'].includes(p.category) && !NOT_KIDS.test(p.kind ?? '') && (has(p, 'kids', 'family') || KID_KINDS.test(p.kind ?? ''));
    const kids = places.filter(kid);
    const parks = pick(kids.filter((p) => /playground|water play/i.test(p.kind ?? '')));
    const wet = pick(kids.filter((p) => INDOORS.test(p.kind ?? '')));
    const treat = pick(kids.filter((p) => /gelato/i.test(p.kind ?? '')));
    const rides = pick(kids.filter((p) => /\bride\b|bike/i.test(p.kind ?? '')));
    picksPage({
      path: '/with-kids/',
      title: 'Noosa with kids: playgrounds, beaches and days out',
      description: (n) => `${n} picks for Noosa with kids: playgrounds and splash parks, the beaches with lifeguards, easy days out, and somewhere for a wet day. From the Noosa App, picked by locals.`,
      name: 'Noosa with the kids',
      sub: (n) => `${n} playgrounds, beaches with lifeguards and days out`,
      lead: 'Playgrounds by the river, the beaches with lifeguards, and days out that suit all ages. Doing it all in one go? <a href="/plan/?who=kids">Plan a day with the kids</a>.',
      note: `
  <div class="note"><strong>At the beach</strong>Swim between the red and yellow flags, while the lifeguards are on. Only the beaches below have them.</div>`,
      groups: [
        { id: 'parks', heading: 'Playgrounds and splash parks', short: 'Playgrounds', rows: parks },
        { id: 'beaches', heading: 'Beaches with lifeguards', rows: pagesFirst(places.filter((p) => p.category === 'beaches' && p.patrol === 'patrolled')), options: beachTag },
        { id: 'out', heading: 'Days out', rows: pick(kids.filter((p) => p.category === 'things-to-do')) },
        { id: 'rides', heading: 'On a bike', rows: rides },
        { id: 'wet', heading: 'When it’s wet, or too hot', short: 'When it’s wet', rows: wet },
        { id: 'treat', heading: 'And a gelato', short: 'Gelato', rows: treat },
      ],
      after: guideRow(['family-day'], 'A whole day, ready made'),
      app: ['Kids in tow?', 'Tell the Noosa App you’ve got kids along and it puts what suits them first. Free, no account.', 'iPhone and iPad only for now.', 'explore'],
    });
  }

  {
    const pick = once();
    const wet = (when) => (p) => (p.hero_moments ?? []).includes(when);
    const eats = (p) => EAT.includes(p.category);
    const inside = places.filter((p) => INDOORS.test(p.kind ?? '') || (wet('rain-arvo')(p) && !eats(p)));
    picksPage({
      path: '/rainy-day/',
      title: 'Rainy day in Noosa: what to do when it’s wet',
      description: (n) => `${n} places for a wet day in Noosa: galleries, the cinema and theatres, a massage, a slow coffee and a long lunch. From the Noosa App, picked by locals.`,
      name: 'When it rains in Noosa',
      sub: (n) => `${n} places to be when it’s wet`,
      lead: 'A gallery, a film, a massage or a long lunch while it passes. Want it worked out for you? <a href="/plan/?kind=wet">Plan a wet day</a>.',
      note: `
  <div class="note"><strong>Heading for the bush?</strong>Heavy rain can close tracks and roads in the national parks. <a href="https://parks.qld.gov.au/park-alerts" rel="noopener">Check park alerts</a> before you go.</div>`,
      groups: [
        { id: 'see', heading: 'Galleries, films and shows', short: 'Galleries and films', rows: pick(inside.filter((p) => /gallery|arts|cinema|theatre|bookshop/i.test(p.kind ?? ''))) },
        { id: 'slow', heading: 'Slow down', rows: pick(inside.filter((p) => /spa|bath/i.test(p.kind ?? ''))) },
        { id: 'learn', heading: 'Do something', rows: pick(inside) },
        { id: 'coffee', heading: 'A slow coffee', rows: pick(places.filter((p) => eats(p) && (wet('rain-arvo')(p) || wet('rain-morning')(p)))) },
        { id: 'lunch', heading: 'A long lunch', rows: pick(places.filter((p) => eats(p) && wet('rain-lunch')(p))) },
        { id: 'dinner', heading: 'A good night for a long dinner', short: 'Dinner', rows: pick(places.filter((p) => eats(p) && wet('rain-evening')(p))) },
      ],
      see: ['the-g-contemporary', 'majestic-theatre', 'berkelouw-eumundi'].every((id) => pages.has(id)) ? ['the-g-contemporary', 'majestic-theatre', 'berkelouw-eumundi'].map((id) => pages.get(id)) : undefined,
      after: guideRow(['rainy-day'], 'A whole day, ready made'),
      app: ['Will it clear?', 'The Noosa App reads the forecast hour by hour and puts somewhere dry first when it’s wet. Free, no account.', 'iPhone and iPad only for now.'],
    });
  }

  {
    const pick = once();
    const atSunset = (p) => /sunset|dusk|^late arvo/i.test(p.best_time ?? '') && !NOT_SUNSET.test(p.kind ?? '');
    const eats = (p) => EAT.includes(p.category);
    const boat = /cruise|gondola|ferry|paddle/i;
    const suns = [0, 1, 2, 3, 4, 5, 6].map((n) => {
      const date = h.addDays(today, n);
      const day = n === 0 ? 'Tonight' : h.DAY_NAMES[new Date(`${date}T00:00:00Z`).getUTCDay()].slice(0, 3);
      return `<li data-date="${date}"><b>${h.clock(sunsetOn(date))}</b>${day}</li>`;
    });
    picksPage({
      path: '/sunset/',
      title: 'Where to watch the sunset in Noosa',
      description: (n) => `${n} places to watch the sunset in Noosa: lookouts, the river, a table with a view and a cruise, with this week’s sunset times. From the Noosa App, picked by locals.`,
      name: 'Sunset in Noosa',
      sub: (n) => `${n} places to be when the sun goes down`,
      lead: 'A lookout, a patch of grass by the river, or a table with a view. Get there half an hour before.',
      top: `
  <ul class="suns" aria-label="Sunset times this week">${suns.join('')}</ul>`,
      groups: [
        { id: 'watch', heading: 'Where to watch it', rows: pick(places.filter((p) => atSunset(p) && !eats(p) && !p.price_level && !boat.test(p.kind ?? '') && !/booking/i.test(p.hours ?? ''))), options: {} },
        { id: 'table', heading: 'A table for it', rows: pick(places.filter((p) => eats(p) && (atSunset(p) || (has(p, 'water-view') && (p.hero_moments ?? []).includes('evening'))))) },
        { id: 'water', heading: 'From the water', rows: pick(places.filter((p) => atSunset(p) && !eats(p) && boat.test(p.kind ?? ''))) },
        { id: 'more', heading: 'Make something of it', rows: pick(places.filter((p) => atSunset(p) && !eats(p))) },
      ],
      after: guideRow(['river-and-sunset'], 'A whole day, ready made'),
      app: ['Will it be a good one?', 'The Noosa App reads the evening’s cloud and tells you if tonight’s could be a colourful one. Free, no account.', 'iPhone and iPad only for now.'],
    });
  }

  for (const path of ['/around/', '/with-kids/', '/rainy-day/', '/sunset/', ...[...data.areas.keys()].map(areaPath)]) if (!wrote.has(path)) h.drop(path);
}
