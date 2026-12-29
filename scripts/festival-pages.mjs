// Noosa's festivals (/festivals/, a page for each at /festivals/<id>/ with a calendar file beside
// it) and the surf guide (/surf/). Called from build-pages.mjs like answer-pages.mjs, whose styles
// they borrow. Festivals come from the app's own big events, so new dates reach these pages with
// the next build; the surf guide's words are in surf-words.mjs.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { CSS as LISTS } from './answer-pages.mjs';
import { ETIQUETTE_INTRO, ETIQUETTE_MORE, ETIQUETTE_RULES, ETIQUETTE_SOURCE, ETIQUETTE_URL, SURF_BREAKS, SURF_GROUPS, SURF_SOURCES } from './surf-words.mjs';

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

const CSS = `${LISTS}
  .fest-when { margin: 14px 0 0; font-size: 20px; font-weight: 500; letter-spacing: -0.01em; }
  .fest-when span { margin-left: 10px; font-size: 14px; font-weight: 600; letter-spacing: 0; vertical-align: 2px; }
`;

const SURF_CSS = `${LISTS}
  .sm { position: relative; margin: 28px 0 0; }
  .sm-m { position: relative; overflow: hidden; border-radius: 20px; }
  .sm-m > svg { display: block; width: 100%; height: auto; }
  .sm-m a { position: absolute; display: flex; align-items: center; justify-content: center; width: 44px; height: 44px; margin: -22px 0 0 -22px; text-decoration: none; }
  .sm-m a span { display: flex; align-items: center; justify-content: center; width: 30px; height: 30px; border: 2px solid #fff; border-radius: 30px; background: var(--ink); color: #fff; font-size: 14px; font-weight: 600; transition: transform 0.4s cubic-bezier(0.3, 1.5, 0.5, 1), background-color 0.2s ease; }
  .sm-m a:hover span { transform: scale(1.15); background: var(--laguna); }
  .sm-k { display: flex; flex-wrap: wrap; gap: 4px 18px; margin: 12px 4px 0; padding: 0; list-style: none; font-size: 14px; }
  .sm-k a { display: inline-block; padding: 5px 0; color: var(--ink-soft); text-decoration: none; }
  .sm-k a:hover { color: var(--laguna); }
  .sm-k b { margin-right: 5px; font-weight: 600; color: var(--ink); }
  .sm-o { margin: 4px 4px 0; font-size: 11px; color: var(--muted); }
  .sm-o a { color: inherit; text-decoration: none; }
  .bk { scroll-margin-top: calc(24px + var(--stick, 0px)); display: grid; grid-template-columns: 232px minmax(0, 1fr); gap: 0 28px; margin: 12px 0 0; padding: 20px; background: var(--surface); border-radius: 20px; }
  .bk-p { align-self: start; margin: 0; }
  .bk-p img { display: block; width: 100%; height: auto; aspect-ratio: 4 / 5; object-fit: cover; border-radius: 14px; background: var(--ph); color: transparent; font-size: 0; }
  .bk-p figcaption { margin-top: 6px; font-size: 11px; line-height: 1.4; color: var(--muted); }
  .bk-b { padding: 4px 6px 4px 0; }
  .bk h3 { font-size: 22px; font-weight: 500; letter-spacing: -0.02em; }
  .bk h3 .n { margin-right: 8px; color: var(--laguna); }
  .bk .where { margin-top: 3px; }
  .bk-b > p:not(.where) { margin: 12px 0 0; font-size: 16px; color: var(--ink-soft); }
  .bk-t { display: flex; flex-wrap: wrap; gap: 8px; margin: 16px 0 0; }
  .bk-t > div { flex: 1 1 150px; padding: 10px 14px; border-radius: 14px; background: var(--tint); font-size: 14px; }
  .bk-t dt { color: var(--muted); font-size: 12px; }
  .bk-t dd { margin: 0; font-weight: 600; color: var(--ink); }
  .bk h4 { margin: 18px 0 0; font-size: 14px; font-weight: 600; color: var(--ink); }
  .bk ul { margin: 4px 0 0; padding: 0 0 0 18px; font-size: 15px; color: var(--ink-soft); }
  .bk li { padding: 2px 0; }
  .bk li::marker { color: var(--knob); }
  .bk-b > h4 + p:not(.where) { margin: 3px 0 0; font-size: 15px; color: var(--ink-soft); }
  .bk .go { display: flex; flex-wrap: wrap; gap: 4px 20px; margin-top: 16px; font-size: 15px; font-weight: 600; }
  .bk .go a { display: inline-block; padding: 5px 0; }
  .et { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin: 16px 0 0; }
  .et-r { overflow: hidden; background: var(--surface); border-radius: 20px; }
  .et-r svg { display: block; width: 100%; height: auto; }
  .et-r text { font-family: inherit; font-size: 12px; font-weight: 600; }
  .et-r > div { padding: 16px 22px 20px; }
  .et h3 { font-size: 18px; }
  .et p { margin: 4px 0 0; font-size: 15px; color: var(--ink-soft); }
  .et-m { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px 32px; margin: 12px 0 0; padding: 22px; background: var(--surface); border-radius: 20px; }
  .et-m dt { font-size: 15px; font-weight: 600; color: var(--ink); }
  .et-m dd { margin: 2px 0 0; font-size: 15px; color: var(--ink-soft); }
  @media (max-width: 700px) {
    .bk { grid-template-columns: minmax(0, 1fr); padding: 14px 14px 20px; }
    .bk-p img { aspect-ratio: 3 / 2; }
    .bk-b { padding: 14px 6px 0; }
    .et, .et-m { grid-template-columns: minmax(0, 1fr); }
    .et-m { gap: 16px; }
  }
`;

/** Text for a calendar file: its own escapes, and no line past 75 bytes. */
const icsText = (t) => String(t ?? '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
function icsLine(line) {
  const out = [];
  let now = '';
  for (const c of line) {
    if (Buffer.byteLength(now + c) > (out.length ? 74 : 75)) {
      out.push(now);
      now = '';
    }
    now += c;
  }
  return [...out, now].join('\r\n ');
}

export function festivalPages(ctx, h) {
  const { today, data, built } = ctx;
  const { esc, safeUrl, list } = h;
  const all = data.bigEvents.filter((e) => e.id !== 'go-noosa-free-bus' && /^[a-z0-9-]+$/.test(e.id) && e.name);
  const last = (e) => e.ends_on || e.starts_on;
  const isOn = (e) => e.starts_on && e.starts_on <= today && last(e) >= today;
  const dated = all.filter((e) => e.starts_on && last(e) >= today).sort((a, b) => a.starts_on.localeCompare(b.starts_on));
  // The rest by the month they usually fall in, counting on from now.
  const monthOf = (e) => {
    const at = MONTHS.findIndex((m) => String(e.usually ?? '').toLowerCase().includes(m));
    return at < 0 ? 99 : (at - (Number(today.slice(5, 7)) - 1) + 12) % 12;
  };
  const others = all.filter((e) => !dated.includes(e)).sort((a, b) => monthOf(a) - monthOf(b));
  if (!dated.length) return { festivals: 0 };

  const venueOf = (e) => (e.place_id ? data.places.get(e.place_id) : undefined);
  const photosOf = (e) => {
    const own = (e.owned_photos ?? []).filter(h.photoFits);
    if (own.length) return own;
    const venue = (venueOf(e)?.owned_photos ?? []).filter(h.photoFits);
    const cover = venue.filter((p) => p.url === e.cover_photo);
    return cover.length ? cover : venue.slice(0, 1);
  };
  const pct = (n) => `${Math.round(Math.min(1, Math.max(0, Number(n))) * 100)}%`;
  const img = (p, alt, lazy = true) => {
    const size = p.sizes.includes(400) ? 400 : 300;
    const at = p.focus && Number.isFinite(Number(p.focus.x)) && Number.isFinite(Number(p.focus.y)) ? ` style="object-position: ${pct(p.focus.x)} ${pct(p.focus.y)}"` : '';
    return `<img src="${esc(p.url.replace(h.PHOTOS, `${h.PHOTOS}copies/${size}/`))}" alt="${esc(alt)}" width="400" height="300"${lazy ? ' loading="lazy"' : ' fetchpriority="high"'} decoding="async"${at}>`;
  };
  const creditOf = (p) => {
    const c = String(p.credit ?? '').trim();
    return !c ? '' : /^courtesy of /i.test(c) ? `Photo c${c.slice(1)}` : /^photo/i.test(c) ? c : `Photo: ${c}`;
  };
  const caption = (p) => [String(p.caption ?? '').trim(), creditOf(p)].filter(Boolean).join(' · ');

  const whenOf = (e) => (dated.includes(e) ? h.dateSpan(e.starts_on, e.ends_on) : `Usually ${String(e.usually ?? '').replace(/^([A-Z])(?=[a-z]* (?!long)(january|february|march|april|may|june|july|august|september|october|november|december))/i, (c) => c.toLowerCase())}`);
  /** "On now", "In 8 weeks" */
  const soon = (e) => {
    if (!dated.includes(e)) return '';
    if (isOn(e)) return last(e) === today ? 'On now, last day' : 'On now';
    const days = Math.round((Date.parse(e.starts_on) - Date.parse(today)) / 864e5);
    return days === 1 ? 'Tomorrow' : days < 14 ? `In ${days} days` : days < 70 ? `In ${Math.round(days / 7)} weeks` : `In ${Math.round(days / 30.4)} months`;
  };
  const cards = (rows) => `      <ul class="guides">
${rows
  .map((e) => {
    const p = photosOf(e)[0];
    return `        <li><a class="g" href="/festivals/${e.id}/">
          <div class="g-p">${p ? img(p, String(p.caption ?? '').trim() || e.name) : ''}</div>
          <div class="g-b">
            <div class="g-o">${esc(whenOf(e))}</div>
            <h3 class="g-t">${esc(e.name)}</h3>
            <div class="g-s">${esc(e.blurb ?? '')}</div>
            <div class="g-m">${esc([e.where_text, soon(e)].filter(Boolean).join(' · '))}</div>${p && creditOf(p) ? `\n            <div class="g-c">${esc(creditOf(p))}</div>` : ''}
          </div>
        </a></li>`;
  })
  .join('\n')}
      </ul>`;

  const ldOf = (e) => {
    const venue = venueOf(e);
    return {
      '@type': 'Event',
      '@id': `${h.SITE}/festivals/${e.id}/#event`,
      name: e.name,
      description: e.description || e.blurb || undefined,
      startDate: e.starts_on,
      endDate: last(e),
      eventStatus: 'https://schema.org/EventScheduled',
      eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
      url: `${h.SITE}/festivals/${e.id}/`,
      sameAs: safeUrl(e.website),
      image: photosOf(e).slice(0, 3).map((p) => p.url.replace(h.PHOTOS, `${h.PHOTOS}copies/${p.sizes.includes(400) ? 400 : 300}/`)),
      location: {
        '@type': 'Place',
        name: e.where_text || venue?.name || 'Noosa',
        address: { '@type': 'PostalAddress', addressLocality: 'Noosa Heads', addressRegion: 'QLD', addressCountry: 'AU' },
      },
    };
  };

  // ---------------------------------------------------------------- the list

  const names = dated.slice(0, 3).map((e) => esc(e.name));
  h.save(
    '/festivals/',
    h.frame({
      path: '/festivals/',
      title: 'Noosa festivals and big events: dates',
      description: `${dated.slice(0, 4).map((e) => `${e.name}, ${h.dateSpan(e.starts_on, e.ends_on)}`).join('; ')}. Every big Noosa festival with its next dates.`,
      name: 'Noosa festivals',
      crumbs: [["What's on", '/whats-on/']],
      type: 'CollectionPage',
      modified: today,
      built,
      css: CSS,
      hero: { photo: data.heroes.get('/festivals/'), pills: [h.backPill("What's on", '/whats-on/')], h1: 'Festivals in Noosa', sub: 'Surf, food, running shoes and a lot of longboards.' },
      intro: `${h.updatedLine(today)}
  <p class="lead">Next up: ${list(names)}. Dates come from each festival’s own website, and we look again every month.</p>`,
      content: `${h.block('coming', 'Coming up', '', cards(dated))}${others.length ? `\n\n${h.block('later', 'Dates still to come', '', `      <p class="text">These come round every year. Their next dates aren’t out yet.</p>\n${cards(others)}`)}` : ''}

${h.appCard('Never miss a good weekend', 'The Noosa App shows what’s on today, this week and all year, with each festival’s dates as soon as they’re out. Free, no account.', 'iPhone and iPad only for now.', 'events')}`,
      graph: [
        {
          '@type': 'ItemList',
          '@id': `${h.SITE}/festivals/#list`,
          numberOfItems: all.length,
          itemListElement: [...dated, ...others].map((e, i) => ({ '@type': 'ListItem', position: i + 1, name: e.name, url: `${h.SITE}/festivals/${e.id}/` })),
        },
      ],
    }),
    today,
  );

  // ---------------------------------------------------------------- each one

  for (const e of all) {
    const path = `/festivals/${e.id}/`;
    const venue = venueOf(e);
    const site = safeUrl(e.website);
    const photos = photosOf(e).slice(0, 3);
    const coming = dated.includes(e);
    const figure = (p, i) => `    <figure>${img(p, String(p.caption ?? '').trim() || e.name, i > 0)}${caption(p) ? `<figcaption>${esc(caption(p))}</figcaption>` : ''}</figure>`;
    const gallery = photos.length ? `  <div class="gallery${photos.length === 1 ? ' one' : photos.length === 2 ? ' two' : ''}" id="top-photo">\n${photos.map(figure).join('\n')}\n  </div>` : '';
    const map = venue ? h.placeMap(venue) : undefined;
    const ideas = (Array.isArray(e.ideas) ? e.ideas : []).map((i) => [data.places.get(i.placeId), i.line]).filter(([p, line]) => p && line);
    const more = [...dated, ...others].filter((x) => x !== e).slice(0, 3);
    const ran = coming || !e.starts_on ? '' : `${h.dateSpan(e.starts_on, e.ends_on)} ${e.starts_on.slice(0, 4)}`.replace(/(\d{4}) \1$/, '$1');
    const facts = [
      ['When', coming ? esc(whenOf(e)) : `${esc(whenOf(e))}. The next dates aren’t out yet.${ran ? ` The last one ran ${esc(ran)}.` : ''}`],
      coming && e.usually ? ['Every year', `Usually ${esc(e.usually.charAt(0).toLowerCase() === e.usually.charAt(0) || MONTHS.some((m) => e.usually.toLowerCase().startsWith(m)) ? e.usually : e.usually.charAt(0).toLowerCase() + e.usually.slice(1))}`] : undefined,
      e.where_text ? ['Where', esc(e.where_text)] : undefined,
      site ? ['Website', `<a href="${esc(h.venueLink(site, e.id, 'festival-page'))}" rel="noopener">${esc(new URL(site).hostname.replace(/^www\./, ''))}</a>`] : undefined,
    ].filter(Boolean);
    const ics = coming ? `${e.id}.ics` : undefined;
    const href = venue && h.placeHref(venue);

    const main = `  <a class="back" href="/festivals/">‹ Festivals in Noosa</a>
  <h1>${esc(e.name)}</h1>
  <p class="fest-when">${coming ? `<time datetime="${e.starts_on}">${esc(whenOf(e))}</time> <span class="tag">${soon(e)}</span>` : esc(whenOf(e))}</p>

${gallery}
  <div class="pp">
  <div class="pp-a">
  ${ran ? `<p class="where">From the last one, ${esc(ran)}</p>
  ` : ''}<p class="about">${esc(e.description || e.blurb || '')}</p>
  </div>
  <aside class="pp-s" aria-label="Good to know">
  <p class="acts">${[
    site ? `<a class="btn" href="${esc(h.venueLink(site, e.id, 'festival-page'))}" rel="noopener">Visit their website</a>` : '',
    ics ? `<a class="btn line" href="${path}${ics}" download>Add to calendar</a>` : '',
  ]
    .filter(Boolean)
    .join('\n    ')}</p>${
      map
        ? `
    <a class="pm" href="/map/?place=${venue.id}" aria-label="${esc(venue.name)} on the map">
      ${map.svg}
      <span class="pm-pin" style="left: ${(map.x * 100).toFixed(1)}%; top: ${(map.y * 100).toFixed(1)}%; --c: #3F6E82">${h.PIN_SVG}</span>
      <span class="pm-go">Open the map</span>
    </a>
    <p class="pm-o"><span>${esc(venue.name)}</span> <a href="https://www.openstreetmap.org/copyright" rel="noopener">© OpenStreetMap contributors</a></p>`
        : ''
    }
    <dl class="facts">
${facts.map(([k, v]) => `      <div><dt>${k}</dt><dd>${v}</dd></div>`).join('\n')}
    </dl>
  </aside>
  <div class="pp-b">${
    ideas.length || href
      ? `
  <section aria-labelledby="h-with">
    <h2 id="h-with">While you’re there</h2>
    <ul class="plain">
${[...ideas.map(([p, line]) => `      <li>${esc(line)} <strong>${h.placeHref(p) ? `<a href="${h.placeHref(p)}">${esc(p.name)}</a>` : esc(p.name)}</strong></li>`), href ? `      <li>Where it happens: <strong><a href="${href}">${esc(venue.name)}</a></strong></li>` : ''].filter(Boolean).join('\n')}
    </ul>
  </section>`
      : ''
  }
  </div>
  </div>

  <section id="more" aria-labelledby="h-more">
    <h2 id="h-more">More festivals</h2>
${cards(more).replace('class="guides"', 'class="guides three"')}
  </section>

${h.appCard(`Plan around it`, 'See what’s on that week, borrow a local’s day and put your own plan together in the Noosa App. Free, no account.', 'iPhone and iPad only for now.', 'events')}
  <p class="pp-u">Updated <time datetime="${today}">${esc(h.fullDate(today))}</time>. Dates come from the festival’s own website, so check there before you book a trip.</p>`;

    const short = `${e.name}: ${coming ? `${h.dateSpan(e.starts_on, e.ends_on)} ${e.starts_on.slice(0, 4)}` : 'dates and what it is'}`;
    h.save(
      path,
      h.frame({
        path,
        title: short.replace(/(\d{4}) \1$/, '$1'),
        description: `${coming ? `${h.dateSpan(e.starts_on, e.ends_on)}${e.where_text ? `, ${e.where_text}` : ''}. ` : ''}${String(e.blurb ?? '')} ${String(e.description ?? '')}`.trim().replace(/^(.{0,152}[\w)])[\s\S]*$/, (t, cut) => (t.length > 156 ? `${cut.slice(0, cut.lastIndexOf(' '))}…` : t)),
        name: e.name,
        crumbs: [["What's on", '/whats-on/'], ['Festivals', '/festivals/']],
        modified: today,
        built,
        wide: true,
        css: CSS,
        main,
        graph: coming ? [ldOf(e)] : [],
      }),
      today,
    );
    if (ics) {
      const day = (d) => d.replaceAll('-', '');
      const text = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Noosa App//Festivals//EN',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        'BEGIN:VEVENT',
        `UID:${e.id}-${e.starts_on}@noosaapp.com.au`,
        `DTSTAMP:${day(e.starts_on)}T000000Z`,
        `DTSTART;VALUE=DATE:${day(e.starts_on)}`,
        `DTEND;VALUE=DATE:${day(h.addDays(last(e), 1))}`,
        `SUMMARY:${icsText(e.name)}`,
        e.where_text ? `LOCATION:${icsText(`${e.where_text}, Noosa, Queensland`)}` : '',
        `DESCRIPTION:${icsText(`${e.blurb ?? ''}\n${h.SITE}${path}`.trim())}`,
        `URL:${h.SITE}${path}`,
        'TRANSP:TRANSPARENT',
        'END:VEVENT',
        'END:VCALENDAR',
      ].filter(Boolean).map(icsLine).join('\r\n');
      const file = new URL(`${path.slice(1)}${ics}`, h.ROOT);
      const old = existsSync(file) ? readFileSync(file, 'utf8') : '';
      if (old !== `${text}\r\n`) writeFileSync(file, `${text}\r\n`);
    }
  }
  // One that has left the app leaves the website too.
  const dir = new URL('festivals/', h.ROOT);
  if (existsSync(dir)) for (const d of readdirSync(dir, { withFileTypes: true })) if (d.isDirectory() && !all.some((e) => e.id === d.name)) h.drop(`/festivals/${d.name}/`);
  return { festivals: all.length };
}

// ---------------------------------------------------------------- the surf guide

// First Point is at the eastern end of Main Beach, away from Main Beach's own pin.
const AT = { 'first-point': { lat: -26.3851, lng: 153.0936 } };

// The etiquette pictures: the app's own (its scripts/surf-drawings.mjs writes surf-drawings.json
// for both), in the app's colours (src/theme.ts there).
const DRAWN = JSON.parse(readFileSync(new URL('surf-drawings.json', import.meta.url), 'utf8'));
const INKS = { sea: '#BFE0EA', surface: '#FFFFFF', sandShore: '#EFE7D8', lagunaSoft: '#6E97A8', laguna: '#3F6E82', ink: '#1F2D35', sandBg: '#EFEBE3' };

function surfDrawing(id, label) {
  const { shapes, labels } = DRAWN.drawings[id];
  const hue = (name) => {
    if (!INKS[name]) throw new Error(`surf-drawings.json uses a colour the site doesn't have: ${name}`);
    return INKS[name];
  };
  const paths = shapes.map((s) => `<path d="${s.d}" fill="${s.fill ? hue(s.fill) : 'none'}"${s.stroke ? ` stroke="${hue(s.stroke)}" stroke-width="${s.width}"` : ''}${s.dash ? ` stroke-dasharray="${s.dash.join(' ')}"` : ''}${s.round ? ' stroke-linecap="round" stroke-linejoin="round"' : ''}${s.opacity ? ` opacity="${s.opacity}"` : ''}/>`);
  const names = labels.map((l) => `<text x="${l.x}" y="${l.y}" text-anchor="middle" fill="${INKS.ink}">${l.text}</text>`);
  return `<svg viewBox="0 0 ${DRAWN.width} ${DRAWN.height}" role="img" aria-label="${label}">${paths.join('')}${names.join('')}</svg>`;
}

export function surfPage(ctx, h) {
  const { today, data, built } = ctx;
  const { esc } = h;
  const path = '/surf/';
  const spots = SURF_BREAKS.map((b, i) => ({ ...b, n: i + 1, place: data.places.get(b.placeId) }));
  const points = spots.filter((b) => b.group === 'points' && (AT[b.id] || b.place)).map((b) => ({ b, ...(AT[b.id] ?? { lat: Number(b.place.lat), lng: Number(b.place.lng) }) }));
  const map = points.length ? h.placeMap(points[0], { w: 960, h: 420, points }) : undefined;

  const row = (b) => {
    const photo = b.place && h.photoFor(b.place);
    const href = b.place && h.placeHref(b.place);
    // First Point shows the points themselves: Leon Alexandre Schouller on Unsplash, credited in the footer.
    const points = b.id === 'first-point';
    const src = points ? '/img/surf-points.jpg' : photo?.small.replace('/copies/200/', `/copies/${photo.most}/`);
    const pic = src
      ? `<figure class="bk-p"><img src="${esc(src)}" alt="${esc(points ? 'Surfers waiting at the points' : photo.alt)}" width="400" height="500" loading="lazy" decoding="async"${!points && photo.position ? ` style="object-position: ${esc(photo.position)}"` : ''}>${!points && photo.credit ? `<figcaption>${esc(photo.credit)}</figcaption>` : ''}</figure>`
      : '';
    const tiles = [['Swell', b.swell], ['Wind', b.wind], ['Tide', b.tide]].filter(([, v]) => v);
    return `      <article class="bk" id="${b.id}">
        ${pic}
        <div class="bk-b">
          <h3><span class="n">${b.n}</span>${esc(b.name)}</h3>
          <p class="where">${esc(b.type)} · ${esc(b.level)}</p>
          <p>${esc(b.about)}</p>${tiles.length ? `\n          <dl class="bk-t">${tiles.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
          <h4>Watch for</h4>
          <ul>${b.hazards.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
          <h4>Who it’s for</h4>
          <p>${esc(b.forWho)}</p>
          <h4>Getting there</h4>
          <p>${esc(b.gettingThere)}</p>
          <p class="go">${[href ? `<a href="${href}">${esc(b.place.name)}</a>` : '', b.cam ? `<a href="${esc(b.cam.url)}" rel="noopener">Watch ${esc(b.cam.name)}</a>` : ''].filter(Boolean).join('')}</p>
        </div>
      </article>`;
  };
  const season = spots.find((b) => b.season)?.season;
  h.save(
    path,
    h.frame({
      path,
      title: 'Surfing in Noosa: every break, first to last',
      description: 'The 13 surf breaks from First Point to Double Island Point: the swell and wind each one needs, who it suits, what to watch for and how to get there. Plus surf etiquette.',
      name: 'Noosa surf guide',
      crumbs: [['Things to do in Noosa', '/things-to-do/']],
      type: 'Article',
      modified: '2026-12-29',
      built,
      css: SURF_CSS,
      foot: 'First Point photo by Leon Alexandre Schouller on Unsplash.',
      hero: { photo: data.heroes.get(path), pills: [h.backPill('Things to do in Noosa', '/things-to-do/')], h1: 'Surfing in Noosa', sub: 'Every break from First Point to Double Island Point: what it needs, who it suits and what to watch for.' },
      intro: `${h.fromLine}  <p class="lead">Six points peel along the headland one after another, the open beaches pick up the rest, and there are two more worth a drive. ${esc(season ?? '')}</p>
  <p class="lead">New to it? Main Beach is where the surf schools teach. <a href="/things-to-do/#water">Lessons and board hire</a>.</p>
  <div class="note"><strong>No lifeguards at the points</strong>Nor at Alexandria Bay, Castaways or Marcus. Queensland Parks advises against swimming around the national park. Keep well away from the river mouth and the bar.</div>`,
      rail: 'toc',
      content: `${SURF_GROUPS.map((g) => {
        const rows = spots.filter((b) => b.group === g.id);
        const drawn = g.id === 'points' && map;
        return h.block(
          g.id,
          g.title,
          '',
          `      <p class="text">${esc(g.note)}.</p>${
            drawn
              ? `
      <div class="sm">
        <div class="sm-m">${map.svg}${points.map(({ b }, i) => `<a href="#${b.id}" aria-label="${esc(b.name)}" style="left: ${(map.at[i][0] * 100).toFixed(1)}%; top: ${(map.at[i][1] * 100).toFixed(1)}%"><span>${b.n}</span></a>`).join('')}</div>
        <ol class="sm-k">${points.map(({ b }) => `<li><a href="#${b.id}"><b>${b.n}</b>${esc(b.name)}</a></li>`).join('')}</ol>
        <p class="sm-o"><a href="https://www.openstreetmap.org/copyright" rel="noopener">© OpenStreetMap contributors</a></p>
      </div>`
              : ''
          }
${rows.map(row).join('\n')}`,
        );
      }).join('\n\n')}

${h.block(
  'etiquette',
  'Surf etiquette',
  '',
  `      <p class="text">${esc(ETIQUETTE_INTRO)}</p>
      <div class="et">
${ETIQUETTE_RULES.map((s) => `        <div class="et-r">${surfDrawing(s.id, esc(s.shows))}<div><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p></div></div>`).join('\n')}
      </div>
      <dl class="et-m">${ETIQUETTE_MORE.map((s) => `<div><dt>${esc(s.title)}</dt><dd>${esc(s.text)}</dd></div>`).join('')}</dl>
      <p class="foot"><span>${esc(ETIQUETTE_SOURCE)}</span><a href="${ETIQUETTE_URL}" rel="noopener">Read theirs</a></p>`,
)}

${h.block('from', 'Where this comes from', '', `      <p class="text">${esc(SURF_SOURCES)} Banks move and every day is different, so watch before you go out. If you’re not sure, don’t.</p>`)}

${h.appCard('Is it working today?', 'The Noosa App reads the swell and the wind and gives its own estimate for every one of these breaks, right now. Free, no account.', 'iPhone and iPad only for now.')}`,
    }),
    today,
  );
  return { breaks: spots.length };
}
