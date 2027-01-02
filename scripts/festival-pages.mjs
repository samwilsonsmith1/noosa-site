// Noosa's festivals (/festivals/, a page for each at /festivals/<id>/ with a calendar file beside
// it) and the surf guide (/surf/). Called from build-pages.mjs like answer-pages.mjs, whose styles
// they borrow. Festivals come from the app's own big events, so new dates reach these pages with
// the next build; the surf guide's words are in surf-words.mjs.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { CSS as LISTS, oneClass } from './answer-pages.mjs';
import { CSS as ANSWERS, shown } from './big-days-pages.mjs';
import { ETIQUETTE_INTRO, ETIQUETTE_MORE, ETIQUETTE_RULES, ETIQUETTE_SOURCE, ETIQUETTE_URL, SURF_BREAKS, SURF_GROUPS, SURF_SOURCES } from './surf-words.mjs';

/** A festival's photos: its own, else the one of its venue's it was given, else that venue's first. */
export function festivalPhotos(e, places, fits) {
  const own = (e.owned_photos ?? []).filter(fits);
  if (own.length) return own;
  const venue = (places.get(e.place_id)?.owned_photos ?? []).filter(fits);
  const cover = venue.filter((p) => p.url === e.cover_photo);
  return cover.length ? cover : venue.slice(0, 1);
}

/**
 * Festivals whose page has one big photo you click or swipe through, not three side by side (Sam,
 * 2 Jan 2027, of the Summer Swim: "a bigger picture like eg country show but then have buttons where
 * you click through a few"). The buttons come from js/noosa.js; the app's list is `SWIPES` in its
 * src/app/event/[id].tsx.
 */
export const FLIPS = new Set(['noosa-summer-swim']);

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

const CSS = `${LISTS}${ANSWERS}
  .pp-b > .guide { margin-bottom: 40px; }
  .fest-when { margin: 14px 0 0; font-size: 20px; font-weight: 500; letter-spacing: -0.01em; }
  .fest-when span { margin-left: 10px; font-size: 14px; font-weight: 600; letter-spacing: 0; vertical-align: 2px; }
`;

// The surf etiquette scenes' movement, from the app's surf-scenes.json (see surfScene below).
const SCENES = JSON.parse(readFileSync(new URL('surf-scenes.json', import.meta.url), 'utf8'));
const pct = (n) => `${Number((n * 100).toFixed(2))}%`;
const SCENE_CSS = (() => {
  const { width, height, surfer, seconds, scenes } = SCENES;
  const frames = [];
  const fade = (name, at) => frames.push(`  @keyframes ${name} { 0%, ${pct(at)} { opacity: 0; } ${pct(at + 0.035)}, 100% { opacity: 1; } }`);
  for (const [id, scene] of Object.entries(scenes)) {
    for (const { who, path, shows } of scene.surfers) {
      const step = (t, i) => `${pct(t)}{transform:translate(${pct((path.x[i] - surfer.width / 2) / surfer.width)},${pct((path.y[i] - surfer.height / 2) / surfer.height)}) rotate(${path.r[i]}deg)}`;
      frames.push(`  @keyframes wv-${id}-${who} { ${path.t.map(step).join('')} }`);
      for (const [pose, spans] of Object.entries(shows)) {
        const on = spans.flatMap(([from, to]) => [
          ...(from > 0 ? [[from - 0.006, 0], [from, 1]] : [[0, 1]]),
          ...(to < 1 ? [[to - 0.003, 1], [to + 0.003, 0]] : [[1, 1]]),
        ]);
        if (on[0][0] > 0) on.unshift([0, 0]);
        if (on.at(-1)[0] < 1) on.push([1, 0]);
        frames.push(`  @keyframes wv-${id}-${who}-${pose} { ${on.map(([t, v]) => `${pct(t)}{opacity:${v}}`).join('')} }`);
      }
    }
    scene.notes.forEach((n, i) => fade(`wv-${id}-n${i}`, n.at));
    if (scene.trail) fade(`wv-${id}-way`, scene.trail.at);
  }
  return `  .wv { position: relative; overflow: hidden; aspect-ratio: ${width} / ${height}; background: #2F7F90; }
  .wv img { position: absolute; inset: 0; width: 100%; height: 100%; max-width: none; border-radius: 0; }
  .wv .wv-b, .wv .wv-f { object-fit: cover; }
  .wv-a, .wv-w { position: absolute; inset: 0; width: 100%; height: 100%; }
  .wv-w path { fill: none; stroke: #fff; stroke-width: 2.2; stroke-dasharray: 0.1 7; stroke-linecap: round; opacity: 0.85; }
  .wv-s { position: absolute; left: 0; top: 0; width: ${pct(surfer.width / width)}; height: ${pct(surfer.height / height)}; }
  .wv span { position: absolute; display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; translate: -50% -50%; background: var(--surface); border-radius: 99px; font-size: 13px; font-weight: 600; line-height: 18px; white-space: nowrap; color: var(--ink); }
  .wv i { display: grid; place-items: center; width: 16px; height: 16px; border-radius: 50%; background: var(--ink); }
  .wv i.ok { background: #3F6E82; }
  .wv i svg { width: 10px; height: 10px; fill: none; stroke: #fff; stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }
  .wv-a, .wv-w, .wv-s, .wv-s img, .wv span { animation: ${seconds}s linear infinite; }
  .wv-a { animation-name: wv-seam; }
  .wv .wv-f { animation: wv-flow 5.2s linear infinite; }
  .wv .wv-f2 { animation-delay: -2.6s; }
  @keyframes wv-seam { 0%, 100% { opacity: 0; } 4.5%, 95.5% { opacity: 1; } }
  @keyframes wv-flow { 0% { opacity: 0; transform: translateX(-2.6%); } 50% { opacity: 1; } 100% { opacity: 0; transform: translateX(2.6%); } }
${frames.join('\n')}
  @media (prefers-reduced-motion: reduce) {
    /* Every page turns all animation off here, so each part has to insist on being held, not dropped. */
    .wv .wv-a, .wv .wv-w, .wv .wv-s, .wv .wv-s img, .wv span { animation-duration: ${seconds}s !important; animation-timing-function: linear !important; animation-iteration-count: infinite !important; animation-play-state: paused !important; animation-delay: var(--still) !important; }
    .wv .wv-a { animation-name: wv-seam !important; }
    .wv .wv-f { opacity: 0.5; }
    .wv .wv-f2 { display: none; }
  }`;
})();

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
  .et-w { padding: 16px 22px 20px; }
${SCENE_CSS}
  .et h3 { font-size: 18px; }
  .et p { margin: 4px 0 0; font-size: 15px; color: var(--ink-soft); }
  .et-m { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px 32px; margin: 12px 0 0; padding: 22px; background: var(--surface); border-radius: 20px; }
  .et-m > :last-child:nth-child(odd) { grid-column: 1 / -1; }
  .et-m dt { font-size: 15px; font-weight: 600; color: var(--ink); }
  .et-m dd { margin: 2px 0 0; font-size: 15px; color: var(--ink-soft); }
  @media (max-width: 700px) {
    .bk { grid-template-columns: minmax(0, 1fr); padding: 14px 14px 20px; }
    .bk-p img { aspect-ratio: 3 / 2; }
    .bk-b { padding: 14px 6px 0; }
    .et, .et-m { grid-template-columns: minmax(0, 1fr); }
    .et-m { gap: 16px; }
    .wv span { font-size: 12px; }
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
  const photosOf = (e) => festivalPhotos(e, data.places, h.photoFits);
  const pct = (n) => `${Math.round(Math.min(1, Math.max(0, Number(n))) * 100)}%`;
  const img = (p, alt, lazy = true, of = 0) => {
    const size = p.sizes.includes(400) ? 400 : 300;
    const at = p.focus && Number.isFinite(Number(p.focus.x)) && Number.isFinite(Number(p.focus.y)) ? ` style="object-position: ${pct(p.focus.x)} ${pct(p.focus.y)}"` : '';
    const rest = `alt="${esc(alt)}" width="400" height="300"${lazy ? ' loading="lazy"' : ' fetchpriority="high"'} decoding="async"${at}`;
    return (of && h.pageShot(p, of, rest)) || `<img src="${esc(p.url.replace(h.PHOTOS, `${h.PHOTOS}copies/${size}/`))}" ${rest}>`;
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
      description: `${dated.slice(0, 4).map((e) => `${e.name}, ${h.dateSpan(e.starts_on, e.ends_on)}`).join('; ')}. A guide to every big Noosa festival.`,
      name: 'Noosa festivals',
      crumbs: [["What's on", '/whats-on/']],
      type: 'CollectionPage',
      modified: today,
      built,
      css: CSS,
      hero: { photo: data.heroes.get('/festivals/'), pills: [h.backPill("What's on", '/whats-on/')], h1: 'Festivals in Noosa', sub: 'Surf, food, running shoes and a lot of longboards.' },
      intro: `${h.updatedLine(today)}
  <p class="lead">Next up: ${list(names)}. Each one has its own guide: what’s on, getting there, and what isn’t out yet. It all comes from the festival’s own website, and we read it again every week as it gets close.</p>`,
      content: `${h.block('coming', 'Coming up', '', cards(dated))}${others.length ? `\n\n${h.block('later', 'Dates still to come', '', `      <p class="text">These come round every year. Their next dates aren’t out yet.</p>\n${cards(others)}`)}` : ''}

${h.block('months', 'Working out when to come', '', `      <p class="text"><a href="/months/">Noosa month by month</a> has the weather, the sea, whales and crowds for each one.</p>`)}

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
    const own = photosOf(e);
    const flip = FLIPS.has(e.id) && own.length > 1;
    const photos = flip ? own : own.slice(0, 3);
    const big = flip || photos.length === 1; // the one big photo sits at the top of the words' column
    const coming = dated.includes(e);
    const figure = (p, i) => `    <figure>${img(p, String(p.caption ?? '').trim() || e.name, i > 0, big ? 1 : photos.length < 3 ? photos.length : 0)}${caption(p) ? `<figcaption>${esc(caption(p))}</figcaption>` : ''}</figure>`;
    const gallery = photos.length ? flip ? `  <div class="gallery one flip" id="top-photo">\n  <div class="flip-s">\n${photos.map(figure).join('\n')}\n  </div>\n  </div>` : `  <div class="gallery${photos.length === 1 ? oneClass(photos[0]) : photos.length === 2 ? ' two' : ''}" id="top-photo">\n${photos.map(figure).join('\n')}\n  </div>` : '';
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
    const guide = shown(e, today);
    // Nearly every answer is the organiser's own, so they're named once at the foot, with the oldest day we read them.
    const sources = guide.filter((f) => f.source && f.url && f.read).map((f) => f.source);
    const theirs = [...sources].sort((a, b) => sources.filter((s) => s === b).length - sources.filter((s) => s === a).length)[0];
    const readAt = guide.filter((f) => f.source === theirs && f.read).map((f) => f.read).sort()[0];
    const plain = guide.map((f) => (f.source === theirs ? { ...f, url: undefined, source: undefined } : f));
    const ics = coming ? `${e.id}.ics` : undefined;
    const href = venue && h.placeHref(venue);

    const main = `  <a class="back" href="/festivals/">‹ Festivals in Noosa</a>
  <h1>${esc(e.name)}</h1>
  <p class="fest-when">${coming ? `<time datetime="${e.starts_on}">${esc(whenOf(e))}</time> <span class="tag">${soon(e)}</span>` : esc(whenOf(e))}</p>
${big ? '' : `\n${gallery}`}
  <div class="pp">
  <div class="pp-a">
${big ? `${gallery}\n` : ''}  ${ran ? `<p class="where">From the last one, ${esc(ran)}</p>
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
    guide.length
      ? `
  <section class="guide" aria-labelledby="h-know">
    <h2 id="h-know">${ran ? 'How the last one went' : 'What to know'}</h2>
${data.big.answers(plain)}${theirs ? `\n    <p class="count">Details from ${site ? `<a href="${esc(h.venueLink(site, e.id, 'festival-page'))}" rel="noopener">${esc(theirs)}</a>` : esc(theirs)}, read ${esc(h.fullDate(readAt))}.</p>` : ''}
  </section>`
      : ''
  }${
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
        description: `${coming ? `${h.dateSpan(e.starts_on, e.ends_on)}${e.where_text ? `, ${e.where_text}` : ''}. ` : ''}${String(e.blurb ?? '')} ${String(e.description ?? '')}`.trim().replace(/^(.{0,152}[\w)])[\s\S]*$/, (t, cut) => (t.length > 156 ? h.cutTo(`${cut.slice(0, cut.lastIndexOf(' '))}…`, t) : t)),
        name: e.name,
        crumbs: [["What's on", '/whats-on/'], ['Festivals', '/festivals/']],
        modified: today,
        built,
        wide: true,
        css: CSS,
        main,
        graph: [...(coming ? [ldOf(e)] : []), ...data.big.faq(guide)],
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

// The etiquette pictures: the wave from above with the surfers moving on it, the app's own. Its
// scripts/surf-scenes/build.sh writes surf-scenes.json and img/surf-scenes/ for both: change them
// there. It's all CSS, so it plays with scripts off; Reduce Motion holds each at its telling moment.
function surfScene(id, label) {
  const { still, surfers, notes, trail } = SCENES.scenes[id];
  const img = (name, cls) => `<img class="${cls}" src="/img/surf-scenes/${name}" alt="" loading="lazy" decoding="async">`;
  const at = (x, y) => `left:${pct(x / SCENES.width)};top:${pct(y / SCENES.height)}`;
  const people = surfers.map(({ who, shows }) => `<div class="wv-s" style="animation-name:wv-${id}-${who}!important">${Object.keys(shows).map((pose) => `<img src="/img/surf-scenes/${who}-${pose}.webp" alt="" loading="lazy" decoding="async" style="animation-name:wv-${id}-${who}-${pose}!important">`).join('')}</div>`);
  const marks = { true: '<i class="ok"><svg viewBox="0 0 24 24"><path d="M5 12l4 4 10-10"/></svg></i>', false: '<i><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></i>' };
  const words = notes.map((n, i) => `<span style="${at(n.x, n.y)};animation-name:wv-${id}-n${i}!important">${marks[n.ok] ?? ''}${n.text}</span>`);
  const way = trail ? `<svg class="wv-w" viewBox="0 0 ${SCENES.width} ${SCENES.height}" style="animation-name:wv-${id}-way!important"><path d="${trail.d}"/></svg>` : '';
  return `<div class="wv" role="img" aria-label="${label}" style="--still:-${(still * SCENES.seconds).toFixed(2)}s">${img(`${id}.jpg`, 'wv-b')}${img(`${id}-flow.webp`, 'wv-f')}${img(`${id}-flow.webp`, 'wv-f wv-f2')}<div class="wv-a">${way}${people.join('')}${words.join('')}</div></div>`;
}

export function surfPage(ctx, h) {
  const { today, data, built } = ctx;
  const { esc } = h;
  const path = '/surf/';
  const spots = SURF_BREAKS.map((b, i) => ({ ...b, n: i + 1, place: data.places.get(b.placeId) }));
  const points = spots.filter((b) => b.group === 'points' && (AT[b.id] || b.place)).map((b) => ({ b, ...(AT[b.id] ?? { lat: Number(b.place.lat), lng: Number(b.place.lng) }) }));
  const map = points.length ? h.placeMap(points[0], { w: 960, h: 420, points }) : undefined;

  const row = (b) => {
    // A break can name one of its place's photos as its own (Nationals, on the Coastal Walk).
    const mine = b.photo && b.place?.owned_photos?.find((p) => p.url.endsWith(`/${b.photo}`));
    const photo = b.place && ((mine && h.photoFor({ ...b.place, owned_photos: [mine] })) || h.photoFor(b.place));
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
${ETIQUETTE_RULES.map((s) => `        <div class="et-r">${surfScene(s.id, esc(s.shows))}<div class="et-w"><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p></div></div>`).join('\n')}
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
