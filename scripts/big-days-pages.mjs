// The days people look up before they come: public holidays, school holidays, Australia Day, Easter
// and Anzac Day, each at the same address every year, and the "last time" and "good to know" parts
// of the Christmas Day and New Year's Eve pages (Sam, 2 Jan 2027: see the dates coming, answer what
// people ask, and don't leave a page empty once its day has passed).
//
// The words and dates are the app's own, in Supabase's `big_days` (noosa repo, docs/big-days.md):
// change them there and both follow. Opening hours and events come from each place's own
// `special_hours` and the events list, so a venue that posts its Easter hours shows here by itself.
// A page moves on to next year the day after, and keeps what we know about the last one below.
// So never delete a past day's special_hours or events until the next one has its own.

/** What search engines and the page's top say. {year} is the year being shown. */
const WORDS = {
  'australia-day': {
    title: 'Australia Day in Noosa {year}: what’s open and what’s on',
    description: 'What’s open in Noosa on Australia Day {year}: shops, cafes and restaurants, what’s on, parking, and the free bus. Checked against each venue’s own page.',
  },
  easter: {
    title: 'Easter in Noosa {year}: what’s open, Good Friday to Monday',
    description: 'What’s open in Noosa over Easter {year}: supermarkets on Good Friday, restaurants, markets, buses and school holiday dates, day by day.',
  },
  'anzac-day': {
    title: 'Anzac Day in Noosa {year}: dawn service, shops and pubs',
    description: 'Anzac Day in Noosa {year}: the dawn service and march at Tewantin, which shops are shut, when pubs open, and whether there’s a public holiday.',
  },
  'school-holidays': {
    title: 'Noosa school holidays {year}: dates and what to do',
    description: 'Queensland school holiday dates for {year} and 2028, what’s on in Noosa in each one, and what to do with the kids.',
  },
  'public-holidays': {
    title: 'Noosa public holidays {year}: dates and what’s open',
    description: 'Every public holiday in Noosa in {year}, the Noosa Show holiday included, with which shops are shut, and whether buses, the ferry and bins run.',
  },
};

const SEASON = { Summer: 'Summer holidays', Easter: 'Easter holidays', Winter: 'Winter holidays', Spring: 'Spring holidays' };
/** Weekly regulars are only said this close to the day: further out, venues haven't thought about it. */
const REGULARS_WITHIN = 28;

/** Last year's list stays up until this many places have posted hours for the next one. */
export const ENOUGH = 5;

export const CSS = `  .qa { margin: 0; padding: 4px 24px; list-style: none; background: var(--surface); border-radius: 20px; }
  .qa > li { padding: 20px 0; border-top: 1px solid var(--hairline); }
  .qa > li:first-child { border-top: 0; }
  .qa h3 { margin: 0; font-size: 17px; font-weight: 600; line-height: 1.4; color: var(--ink); text-wrap: pretty; }
  .qa p { margin: 6px 0 0; max-width: 42em; font-size: 15px; line-height: 1.6; color: var(--ink-soft); }
  .qa .src { font-size: 14px; color: var(--muted); }
  .qa .src a { color: inherit; }
  .qa .times { margin: 12px 0 0; padding: 0; list-style: none; max-width: 34em; font-size: 15px; line-height: 1.5; }
  .qa .times li { display: grid; grid-template-columns: 84px minmax(0, 1fr); column-gap: 16px; padding: 8px 0; border-top: 1px solid var(--hairline); color: var(--ink-soft); }
  .qa .times b { font-weight: 600; color: var(--ink); }
  .qa .times .s { display: block; font-size: 14px; color: var(--muted); }
  h3.sub { margin: 28px 0 12px; font-size: 17px; font-weight: 600; }
  @media (max-width: 699px) { .qa { padding: 2px 18px; } }
`;

const last = (row, today) => row.dates.filter((e) => e.to < today).at(-1);
export const nextOf = (row, today) => row.dates.find((e) => e.to >= today);
export const lastOf = last;
/** The answers to show today. A festival's guide (`facts` in big_events) goes by the same dates. */
export const shown = (row, today) => (row.facts ?? []).filter((f) => (!f.from || f.from <= today) && (!f.until || today <= f.until));

/** The helpers every page here is made with. `h` is build-pages.mjs's own. */
export function bigDays(rows, h) {
  const { data, today, esc, safeUrl, fullDate, dayAndDate, dateSpan, yearOf, upFirst, list, block, rowsCard, eventCard, dayOf, holidayHours, placeName, whereOf, timesWords, festRow, addDays, fromLine, appCard, backPill, glassPill, updatedPill, frame } = h;
  const byId = new Map(rows.map((r) => [r.id, r]));
  const campaign = 'big_days_web';
  const daysOf = (e) => (e.days?.length ? e.days : [{ date: e.from }]);

  /** Questions and answers, each with where it came from and the day we read it. */
  const answers = (facts) =>
    `      <ul class="qa">\n${facts
      .map((f) => {
        const url = safeUrl(f.url);
        const times = f.rows ? `\n          <ul class="times">${f.rows.map(([at, what, note]) => `<li><b>${esc(at)}</b><div>${esc(what)}${note ? `<span class="s">${esc(note)}</span>` : ''}</div></li>`).join('')}</ul>` : '';
        const foot = [f.link ? `<a href="${esc(f.link.to)}">${esc(f.link.label)}</a>` : ''].filter(Boolean).join('');
        return `        <li>
          <h3>${esc(f.q)}</h3>
          <p>${esc(f.a)}${foot ? ` ${foot}.` : ''}</p>${times}${url ? `\n          <p class="src">From <a href="${esc(url)}" rel="noopener">${esc(f.source)}</a>, read ${fullDate(f.read)}.</p>` : ''}
        </li>`;
      })
      .join('\n')}\n      </ul>`;

  /** The same questions as search engines and AI helpers read them. */
  const faq = (facts) =>
    facts.length
      ? [{ '@type': 'FAQPage', mainEntity: facts.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: [f.a, ...(f.rows ?? []).map((r) => `${r[0]}: ${r[1]}${r[2] ? ` (${r[2]})` : ''}.`)].join(' ') } })) }]
      : [];

  const hoursRow = ({ place, words, named }) =>
    `        <li><div><strong>${placeName(place, campaign)}</strong><span class="s">${esc(whereOf(place, data.areas))}${named ? '' : ' · its holiday hours'}</span></div><div class="v">${esc(upFirst(words))}</div></li>`;
  const shutRow = (place) => `        <li><strong>${placeName(place, campaign)}</strong><span class="s">${esc(whereOf(place, data.areas))}</span></li>`;
  /** A day gone by: what was on, a line each, with no tickets to buy. */
  const pastRow = ({ event, place, ranges }) =>
    `        <li><div><strong>${esc(event.title)}</strong><span class="s">${place.noVenue ? esc(place.name) : placeName(place, campaign)}</span></div><div class="v">${esc(upFirst(timesWords(event, ranges)))}</div></li>`;
  const named = (date, strict) => {
    const all = holidayHours(data, date);
    return { open: strict ? all.open.filter((o) => o.named) : all.open, shut: all.shut };
  };

  /** What's known about one day to come: hours posted, who's shut, what's on. Empty text when nothing is. */
  function dayAhead({ date, strict }) {
    const hours = named(date, strict);
    const on = dayOf(data, date).rows;
    const oneOffs = on.filter((r) => r.event.on_date);
    // A weekly regular counts when its venue gave its own times for the day, or it's close and an ordinary public holiday.
    const regulars = on.filter((r) => !r.event.on_date && (r.event.special_hours?.[date] !== undefined || (!strict && date <= addDays(today, REGULARS_WITHIN))));
    const parts = [];
    if (oneOffs.length) parts.push(`      <h3 class="sub">What’s on</h3>\n${eventCard(oneOffs, { source: true, campaign })}`);
    if (hours.open.length) parts.push(`      <h3 class="sub">Hours venues have posted</h3>\n${rowsCard(hours.open.map(hoursRow), 'split')}`);
    if (hours.shut.length) parts.push(`      <h3 class="sub">Closed for the day</h3>\n${rowsCard(hours.shut.map(shutRow), hours.shut.length > 1 ? 'cols' : '')}`);
    if (regulars.length) parts.push(`      <h3 class="sub">On every week</h3>\n      <p class="text">These usually run on a ${dayAndDate(date).split(' ')[0]}. We haven’t seen the venue say anything different, so check with them.</p>\n${eventCard(regulars, { campaign })}`);
    return parts.join('\n');
  }

  /** What we saw last time: who opened, who shut and what was on. The latest one we saw anything for. */
  function lookBack(row) {
    for (const e of row.dates.filter((d) => d.to < today).reverse()) {
      const parts = backOn(row, e);
      if (parts.length) return parts;
    }
    return [];
  }
  function backOn(row, e) {
    return daysOf(e)
      .map((d) => {
        const hours = named(d.date, d.strict);
        const on = dayOf(data, d.date).rows.filter((r) => r.event.on_date || r.event.special_hours?.[d.date] !== undefined);
        const parts = [];
        if (hours.open.length) parts.push(`      <h3 class="sub">Who was open</h3>\n${rowsCard(hours.open.map(hoursRow), 'split')}`);
        if (hours.shut.length) parts.push(`      <h3 class="sub">Who was shut</h3>\n      <p class="text">${list(hours.shut.map((p) => esc(p.name)))}.</p>`);
        if (on.length) parts.push(`      <h3 class="sub">What was on</h3>\n${rowsCard(on.map(pastRow), 'split')}`);
        const year = yearOf(d.date);
        const first = d === daysOf(e)[0];
        return parts.length
          ? block(
              `last-${d.date}`,
              `${esc((d.label ?? row.name).replace(/ public holiday$/, ''))} ${year}, looking back`,
              `It was a <time datetime="${d.date}">${dayAndDate(d.date).split(' ')[0]}</time>. ${first ? 'Use it as a guide to next time, not a promise. Only places that posted hours of their own for the day are here.' : 'The same goes here: only places that posted hours of their own.'}`,
              parts.join('\n'),
            )
          : '';
      })
      .filter(Boolean);
  }

  /** Later years' dates, a line each. */
  const laterDates = (row, e) =>
    row.dates
      .filter((d) => d.from > e.from)
      .map((d) => `        <li><strong>${yearOf(d.from)}</strong><span class="s">${esc(d.from === d.to ? fullDate(d.from) : dateSpan(d.from, d.to))}</span></li>`);

  const how = block(
    'how',
    'How this page is made',
    '',
    `      <p class="text">Hours are from each place’s own website, never a map listing, and we read them every Monday. The rest is from the page named beside it. This page is rebuilt every morning and keeps the same address every year. More on <a href="/how-we-check/">how we check</a>.</p>
      <p class="text">Open and not on the list? <a href="/business/">Tell us here</a>, it’s free.</p>`,
  );
  const app = (words) => appCard('The day, in your pocket', words, 'iPhone and iPad only for now.', 'explore');
  const pills = () => [backPill('Public holidays', '/public-holidays/'), glassPill(updatedPill(today))];
  const words = (id, year) => Object.fromEntries(Object.entries(WORDS[id]).map(([k, v]) => [k, v.replaceAll('{year}', year)]));

  /** Australia Day, Easter, Anzac Day: any public holiday with a page of its own. */
  function dayPage(row) {
    const e = nextOf(row, today) ?? row.dates.at(-1);
    const year = yearOf(e.from);
    const days = daysOf(e);
    const facts = shown(row, today);
    const everyday = (byId.get('public-holidays') ? shown(byId.get('public-holidays'), today) : []).filter((f) => f.all);
    const ahead = days.map((d) => ({ ...d, html: dayAhead(d) }));
    const waiting = ahead.every((d) => !d.html);
    const few = new Set(days.flatMap((d) => { const x = named(d.date, true); return [...x.open.map((o) => o.place.id), ...x.shut.map((s) => s.id)]; })).size < ENOUGH;
    const later = laterDates(row, e);
    const when = e.from === e.to ? fullDate(e.from) : dateSpan(e.from, e.to);
    const content = [
      facts.length ? block('know', 'What people ask', '', answers(facts)) : '',
      waiting
        ? block('hours', `Who’s open ${year}`, '', `      <p class="text">Nobody has posted hours for ${days.length > 1 ? 'these days' : 'the day'} yet. Most venues do in the last few weeks, and they go here as they do.</p>`)
        : ahead
            .filter((d) => d.html)
            .map((d) => block(`on-${d.date}`, `${esc(d.label ?? row.name)}, <time datetime="${d.date}">${dayAndDate(d.date)}</time>`, 'From each venue’s own page. Anywhere not here hasn’t said, so check with them.', d.html))
            .join('\n\n'),
      everyday.length ? block('getting-about', 'Buses, the ferry and bins', '', answers(everyday)) : '',
      // Once this year's list has filled in, last year's has done its job.
      ...(few ? lookBack(row) : []),
      later.length ? block('dates', 'The next ones', '', `${rowsCard(later)}\n      <p class="count">Dates are the Queensland Government’s. <a href="/public-holidays/">Every public holiday in Noosa</a>.</p>`) : '',
      how,
      app('The Noosa App shows each place’s holiday hours on its page, beside today’s tide, surf and what’s on. Free, no account.'),
    ]
      .filter(Boolean)
      .join('\n\n');
    const w = words(row.id, year);
    return frame({
      path: `/${row.id}/`,
      title: w.title,
      description: w.description,
      name: row.headline,
      crumbs: [['Public holidays', '/public-holidays/']],
      modified: today,
      hero: { photo: data.heroes.get(`/${row.id}/`), pills: pills(), h1: esc(row.headline), sub: e.from === e.to ? `<time datetime="${e.from}">${when}</time>` : when },
      intro: `${fromLine}    <p class="lead">${esc(row.lead)}</p>`,
      rail: 'toc',
      content,
      css: CSS,
      built: today,
      graph: faq([...facts, ...everyday]),
    });
  }

  /** Every public holiday, this year and next, and what shuts. */
  function hubPage(row) {
    const holidays = rows
      .flatMap((r) => r.dates.flatMap((e) => daysOf(e).filter((d) => d.holiday && d.date >= today).map((d) => ({ row: r, date: d.date, label: d.label ?? r.name, blurb: r.blurb }))))
      .sort((a, b) => a.date.localeCompare(b.date))
      .filter((d, i, all) => all.findIndex((x) => x.date === d.date) === i);
    const years = [...new Set(holidays.map((d) => yearOf(d.date)))];
    // A year only gets its list once it has them all (the Noosa Show's date comes out a year ahead).
    const line = (d) => {
      const to = d.row.page ? `/${d.row.id}/` : '';
      return `        <li><div><strong>${to ? `<a href="${to}">${esc(d.label)}</a>` : esc(d.label)}</strong>${d.blurb && !to ? `<span class="s">${esc(d.blurb)}</span>` : ''}</div><div class="v"><time datetime="${d.date}">${dayAndDate(d.date)}</time></div></li>`;
    };
    const facts = shown(row, today);
    const school = byId.get('school-holidays');
    const ahead = school?.dates.filter((e) => e.to >= today).slice(0, 5) ?? [];
    const content = [
      ...years.map((y, i) => block(`y${y}`, String(y), i === 0 ? 'Christmas Eve is one too, from 6pm to midnight.' : holidays.some((d) => yearOf(d.date) === y && d.row.id === 'noosa-show-day') ? '' : 'The Noosa Show holiday for this year isn’t out yet.', rowsCard(holidays.filter((d) => yearOf(d.date) === y).map(line), 'split'))),
      facts.length ? block('know', 'What people ask', '', answers(facts)) : '',
      ahead.length
        ? block('school', 'School holidays', '', `${rowsCard(ahead.map((e) => `        <li><div><strong>${esc(SEASON[e.label] ?? e.label)}</strong></div><div class="v">${esc(dateSpan(e.from, e.to))}</div></li>`), 'split')}\n      <p class="count">Queensland state schools. <a href="/school-holidays/">What’s on in each one</a>.</p>`)
        : '',
      block('how', 'Where the dates come from', '', `      <p class="text">The <a href="https://www.qld.gov.au/recreation/travel/holidays/public" rel="noopener">Queensland Government’s list</a> and its <a href="https://www.qld.gov.au/recreation/travel/holidays/show" rel="noopener">show holidays</a>, read ${fullDate(row.facts[0]?.read ?? today)}. More on <a href="/how-we-check/">how we check</a>.</p>`),
      app('The Noosa App shows each place’s holiday hours on its page, beside today’s tide, surf and what’s on. Free, no account.'),
    ]
      .filter(Boolean)
      .join('\n\n');
    const w = words('public-holidays', years[0]);
    const first = holidays[0];
    return frame({
      path: '/public-holidays/',
      title: w.title,
      description: w.description,
      name: row.headline,
      modified: today,
      hero: { photo: data.heroes.get('/public-holidays/'), pills: [backPill('What’s on', '/whats-on/'), glassPill(updatedPill(today))], h1: esc(row.headline), sub: `Next up, ${esc(first.label)} on <time datetime="${first.date}">${dayAndDate(first.date)}</time>` },
      intro: `${fromLine}    <p class="lead">${esc(row.lead)}</p>`,
      rail: 'toc',
      content,
      css: CSS,
      built: today,
      graph: faq(facts),
    });
  }

  /** The school holidays still to come, what festivals fall in each, and what to do with the kids. */
  function schoolPage(row) {
    const ahead = row.dates.filter((e) => e.to >= today);
    const now = ahead[0];
    const near = ahead.slice(0, 5);
    const year = Math.max(yearOf(now.from), yearOf(today));
    const facts = shown(row, today);
    const fests = (e) => data.bigEvents.filter((b) => b.id !== 'go-noosa-free-bus' && b.starts_on && b.starts_on <= e.to && (b.ends_on || b.starts_on) >= e.from && (b.ends_on || b.starts_on) >= today).sort((a, b) => a.starts_on.localeCompare(b.starts_on));
    const withFests = near.map((e) => ({ e, on: fests(e) })).filter((x) => x.on.length);
    const line = (e) => `        <li><div><strong>${esc(SEASON[e.label] ?? e.label)}${e.from <= today ? ', on now' : ''}</strong></div><div class="v">${esc(dateSpan(e.from, e.to))}</div></li>`;
    const content = [
      block('dates', 'The dates', 'Queensland state schools, first day off to last.', `${rowsCard(near.map(line), 'split')}\n      <p class="count">From the <a href="https://education.qld.gov.au/about-us/calendar/term-dates" rel="noopener">Department of Education’s calendar</a>, read ${fullDate(row.facts.find((f) => f.read)?.read ?? today)}.</p>`),
      facts.length ? block('know', 'What people ask', '', answers(facts)) : '',
      withFests.length ? block('festivals', 'Festivals in the school holidays', '', `      <ul class="card">\n${withFests.flatMap((x) => x.on).map((b) => festRow(b, data)).join('\n')}\n      </ul>`) : '',
      ahead.length > near.length ? block('later', 'Further ahead', '', rowsCard(ahead.slice(near.length).map(line), 'split')) : '',
      block('how', 'How this page is made', '', `      <p class="text">It’s rebuilt every morning from the app’s own listings and keeps the same address every year. More on <a href="/how-we-check/">how we check</a>, and <a href="/whats-on/">what’s on in Noosa this week</a>.</p>`),
      app('Patrolled beaches, playgrounds and wet day ideas, sorted for the weather right now. Free, no account.'),
    ]
      .filter(Boolean)
      .join('\n\n');
    const w = words('school-holidays', year);
    return frame({
      path: '/school-holidays/',
      title: w.title,
      description: w.description.replace(`for ${year} and 2028`, year >= 2028 ? `for ${year}` : `for ${year} and ${year + 1}`),
      name: row.headline,
      crumbs: [['Public holidays', '/public-holidays/']],
      modified: today,
      hero: { photo: data.heroes.get('/school-holidays/'), pills: pills(), h1: esc(row.headline), sub: now.from <= today ? `On now, until ${fullDate(now.to)}` : `Next, ${esc((SEASON[now.label] ?? now.label).toLowerCase().replace('easter', 'Easter'))}: ${esc(dateSpan(now.from, now.to))}` },
      intro: `${fromLine}    <p class="lead">${esc(row.lead)}</p>`,
      rail: 'toc',
      content,
      css: CSS,
      built: today,
      graph: faq(facts),
    });
  }

  /** Every page here, [address, html]. */
  function pages() {
    const out = [];
    for (const row of rows) {
      if (row.id === 'public-holidays') out.push(['/public-holidays/', hubPage(row)]);
      else if (row.id === 'school-holidays') out.push(['/school-holidays/', schoolPage(row)]);
      else if (row.page && row.kind === 'public-holiday' && WORDS[row.id]) out.push([`/${row.id}/`, dayPage(row)]);
    }
    return out;
  }

  /** The ones to point at from What's on: from eight weeks before until they're over, nearest first. */
  function soon() {
    return rows
      .filter((r) => r.page && r.kind === 'public-holiday' && WORDS[r.id])
      .map((r) => ({ r, e: nextOf(r, today) }))
      .filter(({ e }) => e && today >= addDays(e.from, -56))
      .sort((a, b) => a.e.from.localeCompare(b.e.from))
      .slice(0, 2)
      .map(({ r }) => [r.name, `/${r.id}/`]);
  }

  return { byId, pages, soon, answers, faq, lookBack, facts: (row) => shown(row, today), next: (row) => nextOf(row, today), last: (row) => last(row, today) };
}
