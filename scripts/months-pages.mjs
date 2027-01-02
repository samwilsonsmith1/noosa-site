// Noosa month by month (/months/ and a page a month): what the weather, the sea, the whales and the
// crowds are like, and what's on, for someone working out when to come (Sam, 2 Jan 2027).
//
// The words and numbers are scripts/months.json, the same file as the app's src/data/months.json:
// change both together. Festivals, school holidays and public holidays are never written there. They
// come from Supabase (`big_events` and `big_days`), so a date that changes shows here by itself. The
// rules are twice, here and in the app's src/lib/months.ts: change them together.
import { readFileSync } from 'node:fs';

export const MONTHS = JSON.parse(readFileSync(new URL('./months.json', import.meta.url), 'utf8'));

const fill = (text, ...values) => text.replace(/\{(\d)\}/g, (_, n) => String(values[n]));
const SEASON = { Summer: 'Summer holidays', Easter: 'Easter holidays', Winter: 'Winter holidays', Spring: 'Spring holidays' };

/** What people ask about a month, answered from its numbers and words. The same as the app's `askedOf`. */
export function askedOf(m) {
  const { asks, lines, links } = MONTHS;
  const ask = (id, parts) => ({ id, q: fill(asks[id], m.name), a: parts.join(' '), link: links[id] });
  return [
    ask('weather', [m.weather, fill(lines.temp, m.high, m.low), fill(lines.rain, m.rain)]),
    ask('sea', [fill(lines.sea, m.sea), lines[m.feel], lines.flags]),
    ask('surf', [fill(lines[m.swell], m.waves)]),
    ask('whales', m.wild.map((w) => lines[w])),
    ask('busy', [m.crowds]),
    ask('pack', [lines[m.pack]]),
  ].map((f) => (f.id === 'whales' && !/^whales(North|South)$/.test(m.wild[0]) ? { ...f, link: undefined } : f));
}

/** The next time a month comes round, as [first day, last day]. One that's on now counts. */
export function nextMonth(n, today) {
  const year = Number(today.slice(0, 4)) + (n < Number(today.slice(5, 7)) ? 1 : 0);
  const mm = String(n).padStart(2, '0');
  return [`${year}-${mm}-01`, `${year}-${mm}-${new Date(Date.UTC(year, n, 0)).getUTCDate()}`];
}

/** Festivals in a month: by their dates once they're out, else by when they're usually on. */
export function festivalsIn(n, events, today) {
  const [from, to] = nextMonth(n, today);
  const out = (e) => e.starts_on && (e.ends_on || e.starts_on) >= today;
  const named = (e) => {
    const said = MONTHS.months.map((m, i) => (new RegExp(`\\b${m.name}\\b`).test(e.usually ?? '') ? i + 1 : 0)).filter(Boolean);
    return said.length > 0 && n >= said[0] && n <= said.at(-1);
  };
  return events
    .filter((e) => e.id !== 'go-noosa-free-bus' && (out(e) ? e.starts_on <= to && (e.ends_on || e.starts_on) >= from : named(e)))
    .map((e) => ({ e, dated: !!out(e) }))
    .sort((a, b) => Number(b.dated) - Number(a.dated) || String(a.e.starts_on).localeCompare(String(b.e.starts_on)));
}

/** School holidays and public holidays in a month, soonest first. */
export function holidaysIn(n, rows, today) {
  const [from, to] = nextMonth(n, today);
  const school = (rows.find((r) => r.id === 'school-holidays')?.dates ?? []).filter((e) => e.from <= to && e.to >= from && e.to >= today).map((e) => ({ name: SEASON[e.label] ?? e.label, from: e.from, to: e.to, page: 'school-holidays' }));
  const days = rows
    .flatMap((r) => r.dates.flatMap((e) => (e.days?.length ? e.days : [{ date: e.from }]).filter((d) => d.holiday && d.date >= from && d.date <= to && d.date >= today).map((d) => ({ name: d.label ?? r.name, from: d.date, to: d.date, page: r.page ? r.id : 'public-holidays' }))))
    .filter((d, i, all) => all.findIndex((x) => x.from === d.from) === i);
  return [...school, ...days].sort((a, b) => a.from.localeCompare(b.from));
}

const CSS = `  .mo-g { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1px; margin: 0; overflow: hidden; background: var(--hairline); border-radius: 20px; }
  .mo-g > div { display: flex; flex-direction: column-reverse; justify-content: flex-end; gap: 2px; padding: 18px 20px; background: var(--surface); }
  .mo-g dt { font-size: 14px; line-height: 1.4; color: var(--muted); }
  .mo-g dd { margin: 0; font-size: 20px; font-weight: 600; line-height: 1.3; letter-spacing: -0.015em; color: var(--ink); font-variant-numeric: tabular-nums; }
  .mo-n { display: flex; flex-wrap: wrap; gap: 8px; margin: 0; padding: 0; list-style: none; }
  .mo-n a { display: inline-flex; align-items: center; min-height: 44px; padding: 0 18px; border: 1px solid var(--border); border-radius: 999px; font-size: 15px; font-weight: 500; color: var(--ink-soft); text-decoration: none; }
  .mo-n a:hover { border-color: var(--ink); color: var(--ink); }
  .mo-n a[aria-current] { background: var(--ink); border-color: var(--ink); color: #fff; }
  .mo-l .ev { grid-template-columns: minmax(0, 1fr) 96px; }
  .mo-l .ev > .what { grid-column: 1; grid-row: 1; }
  .mo-l .ev > .ev-l { grid-column: 2; grid-row: 1; }
  .mo-l .blurb { max-width: none; }
  .card + .count, .mo-n + .count { margin-top: 14px; }
  .mo-l .where { font-variant-numeric: tabular-nums; }
  @media (max-width: 699px) {
    .mo-g { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .mo-g > div { padding: 14px 16px; }
    .mo-g dd { font-size: 18px; }
    .mo-l .ev { grid-template-columns: minmax(0, 1fr) 76px; }
  }
`;

/** The hub and the twelve pages, [address, html]. `h` is build-pages.mjs's own. */
export function monthPages(rows, h) {
  const { data, today, esc, safeUrl, fullDate, dateSpan, clock, minutesOf, block, rowsCard, festRow, photoFor, photoOf, thumbOf, placeHref, whereOf, fromLine, appCard, backPill, glassPill, updatedPill, frame, qaCss } = h;
  const { months, hub, levels, sources } = MONTHS;
  const now = Number(today.slice(5, 7));
  const pathOf = (m) => `/months/${m.id}/`;

  const faq = (facts) => [{ '@type': 'FAQPage', mainEntity: facts.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) }];
  const answers = (facts) => `      <ul class="qa">\n${facts.map((f) => `        <li>\n          <h3>${esc(f.q)}</h3>\n          <p>${esc(f.a)}${f.link ? ` <a href="${f.link.to}">${esc(f.link.label)}</a>.` : ''}</p>\n        </li>`).join('\n')}\n      </ul>`;
  const jump = (on) => `      <ul class="mo-n">\n${months.map((m) => `        <li><a href="${pathOf(m)}"${m === on ? ' aria-current="page"' : ''}>${m.name}</a></li>`).join('\n')}\n      </ul>`;
  const where = () =>
    block('how', 'Where this comes from', '', `${rowsCard(sources.map((s) => `        <li><strong>${s.url ? `<a href="${esc(safeUrl(s.url))}" rel="noopener">${esc(s.what)}</a>` : esc(s.what)}</strong><span class="s">${esc(s.says)}</span></li>`))}\n      <p class="count">Read ${fullDate(MONTHS.read).replace(/^\w+ /, "")}. These are averages, so any one year can be different. <a href="/weather/">The weather this week</a>.</p>`);
  const app = appCard('The day, in your pocket', "Today's tide, surf and sunset, what's on, and the places locals love, with a plan for each day of your trip. Free, no account.", 'iPhone and iPad only for now.', 'today');

  function monthPage(m, i) {
    const n = i + 1;
    const facts = askedOf(m);
    const fests = festivalsIn(n, data.bigEvents, today);
    const hols = holidaysIn(n, rows, today);
    const glance = [
      ['By day', `${m.high}°`],
      ['By night', `${m.low}°`],
      ['In the sea', `${m.sea}°`],
      ['With some rain', `${m.rain} days`],
      ['Daylight', `${clock(minutesOf(m.sunrise))}–${clock(minutesOf(m.sunset))}`],
      ['Crowds, our estimate', levels[m.busy - 1]],
    ];
    const places = m.places.map((id) => data.places.get(id)).filter((p) => p && p.published !== false && placeHref(p));
    const placeRow = (p) => {
      const photo = photoFor(p);
      return `        <li class="ev">
          <div class="what">
            <h3><a href="${placeHref(p)}">${esc(p.name)}</a></h3>
            <p class="where">${esc([p.kind, whereOf(p, data.areas)].filter(Boolean).join(' · '))}</p>
            <p class="blurb">${esc(p.blurb)}</p>${photo?.credit ? `\n            <p class="credit">${esc(photo.credit)}</p>` : ''}
          </div>
          <a class="ev-l" href="${placeHref(p)}" tabindex="-1" aria-hidden="true">${thumbOf(photo, 'pin')}</a>
        </li>`;
    };
    const content = [
      block('glance', 'At a glance', '', `      <dl class="mo-g">\n${glance.map(([k, v]) => `        <div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('\n')}\n      </dl>`),
      block('know', 'What people ask', '', answers(facts)),
      fests.length ? block('on', `What’s on in ${m.name}`, '', `      <ul class="card">\n${fests.map(({ e, dated }) => festRow(e, data, dated ? undefined : usually(e))).join('\n')}\n      </ul>\n      <p class="count">Markets and live music run every week too. <a href="/whats-on/">What’s on this week</a>.</p>`) : '',
      hols.length ? block('holidays', `Holidays in ${m.name}`, '', rowsCard(hols.map((d) => `        <li><div><strong><a href="/${d.page}/">${esc(d.name)}</a></strong></div><div class="v">${esc(dateSpan(d.from, d.to))}</div></li>`), 'split')) : '',
      places.length ? block('places', `Places that suit ${m.name}`, '', `      <ul class="card mo-l">\n${places.map(placeRow).join('\n')}\n      </ul>`) : '',
      block('months', 'All twelve months', '', `${jump(m)}\n      <p class="count"><a href="/months/">When’s the best time to visit Noosa?</a></p>`),
      where(),
      app,
    ].filter(Boolean).join('\n\n');
    return frame({
      path: pathOf(m),
      title: `Noosa in ${m.name}: weather, sea temperature, crowds and what’s on`,
      description: `What Noosa is like in ${m.name}: about ${m.high}° by day, the sea at about ${m.sea}°, how much it rains, whales, crowds, festivals and what to pack.`,
      name: `Noosa in ${m.name}`,
      crumbs: [[MONTHS.title, '/months/']],
      modified: today,
      hero: { photo: data.heroes.get(pathOf(m)), pills: [backPill('All twelve months', '/months/'), glassPill(updatedPill(today))], h1: `Noosa in ${m.name}`, sub: esc(m.line) },
      intro: fromLine,
      rail: 'toc',
      content,
      css: qaCss + CSS,
      built: today,
      graph: faq(facts),
    });
  }

  /** "Usually August", for a festival with no dates out yet. */
  const usually = (e) => `Usually ${e.usually.replace(/^(Early|Mid|Late)\b/, (w) => w.toLowerCase())}`;

  function hubPage() {
    const row = (m, i) => {
      const photo = photoOf(m.photo);
      return `        <li class="ev">
          <div class="what">
            <h3><a href="${pathOf(m)}">${m.name}</a></h3>
            <p class="where">${[i + 1 === now ? 'This month' : '', `${m.high}° by day`, `${m.sea}° in the sea`, levels[m.busy - 1]].filter(Boolean).join(' · ')}</p>
            <p class="blurb">${esc(m.line)}</p>${photo?.credit ? `\n            <p class="credit">${esc(photo.credit)}</p>` : ''}
          </div>
          <a class="ev-l" href="${pathOf(m)}" tabindex="-1" aria-hidden="true">${thumbOf(photo && { ...photo, alt: '' }, 'calendar')}</a>
        </li>`;
    };
    return frame({
      path: '/months/',
      title: 'Best time to visit Noosa: weather, sea and crowds by month',
      description: 'When to visit Noosa, month by month: the weather, sea temperature, rain, whales, crowds, festivals and school holidays, from people who live here.',
      name: MONTHS.title,
      modified: today,
      hero: { photo: data.heroes.get('/months/'), pills: [glassPill(updatedPill(today))], h1: MONTHS.title, sub: esc(MONTHS.line) },
      intro: `${fromLine}    <p class="lead">${esc(MONTHS.lead)}</p>`,
      rail: 'toc',
      content: [
        block('know', 'When to come', '', answers(hub)),
        block('months', 'All twelve months', '', `      <ul class="card mo-l">\n${months.map(row).join('\n')}\n      </ul>`),
        where(),
        app,
      ].join('\n\n'),
      css: qaCss + CSS,
      built: today,
      graph: faq(hub),
    });
  }

  return [['/months/', hubPage()], ...months.map((m, i) => [pathOf(m), monthPage(m, i)])];
}
