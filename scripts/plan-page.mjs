// Plan a day (/plan/): who's coming, which day, where, and what kind of day. js/plan.js puts the day
// together in the visitor's browser from map/places.json and the file this writes, map/plan.json:
// what each place is good for, worked out here from the app's own fields. Nothing is sent anywhere.
//
// Rules, the app's own: nothing invites a swim where there are no lifeguards; with kids along no
// bars, spas, open water, board hire or long eBike rides, and only beaches with lifeguards; with a dog only places tagged for
// dogs outdoors; a meal only while that venue serves it; nowhere that needs a 4WD, or a tour of a
// day or more; no bush track at sunset.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const EAT = ['restaurants', 'cafes', 'bars'];
const WHERE = { 'noosa-heads': 'noosa', noosaville: 'noosa', tewantin: 'noosa', 'sunshine-beach': 'coast', peregian: 'coast', coolum: 'coast', hinterland: 'hinterland', everglades: 'hinterland' };
// On, in or over the water, up in the air, or the best part of a day on the road.
const WATER = /kayak|paddle|boat|surf|jet ski|efoil|pontoon|fishing|whale|gondola|cruise|water park|lake/i;
const TOO_BIG = /great walk|day trip|day tours|market bus|balloon|scenic flight|skydive|drinks tour|horse|fishing|welcome to country|parkrun|abseil|golf course|forest walks|creek|heritage|rock pools|backpackers|butcher|sports|playground and pool|cooking/i;

export const planCss = `
  .head .sub { max-width: 34em; }
  .pd-w { display: grid; gap: 28px; margin-top: 8px; }
  .pd { min-width: 0; }
  .pd[hidden], .pd-w [hidden] { display: none; }
  .pd-q { margin: 0; padding: 0; border: 0; min-width: 0; }
  .pd-q legend { padding: 0; margin: 0 0 8px; font-size: 14px; font-weight: 600; color: var(--ink-soft); }
  .pd-q + .pd-q { margin-top: 20px; }
  .pd-c { display: flex; flex-wrap: wrap; gap: 8px; }
  .pd-ask { padding: 22px 22px 24px; background: var(--surface); border-radius: 24px; }
  .pd-ask .f { background: var(--bg); border-color: transparent; }
  .pd-ask .f:hover { border-color: var(--knob); }
  .pd-ask .f[aria-pressed="true"] { background: var(--ink); }
  .pd-t { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px 20px; margin: 0 0 22px; scroll-margin-top: calc(18px + var(--stick, 0px)); }
  .pd-t h2 { margin: 0; }
  .pd-t p { margin: 4px 0 0; font-size: 15px; color: var(--muted); }
  .pd-g { display: flex; gap: 8px; }
  .pd-g button { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-width: 46px; min-height: 46px; padding: 0 18px; border: 1px solid var(--border); border-radius: 46px; background: var(--surface); color: var(--ink); font: inherit; font-size: 15px; font-weight: 600; cursor: pointer; transition: border-color 0.2s ease, transform 0.4s cubic-bezier(0.3, 1.5, 0.5, 1); }
  .pd-g button:hover { border-color: var(--knob); }
  .pd-g button:active { transform: scale(0.96); }
  .pd-g button.rnd { padding: 0; }
  .pd-g svg, .pd-do svg { flex: none; width: 17px; height: 17px; }
  .pd-l { margin: 0; padding: 0; list-style: none; }
  .pd-s { position: relative; display: grid; grid-template-columns: 96px minmax(0, 1fr); padding-bottom: 28px; }
  .pd-s::before { content: ""; position: absolute; left: 84px; top: 12px; bottom: -12px; width: 1.5px; background: var(--line); }
  .pd-s:last-child::before { display: none; }
  .pd-s::after { content: ""; position: absolute; left: 80px; top: 8px; width: 9.5px; height: 9.5px; border-radius: 10px; background: var(--laguna); box-shadow: 0 0 0 4px var(--bg); }
  .pd-h { padding-top: 1px; font-size: 14.5px; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; letter-spacing: -0.01em; }
  .pd-h small { display: block; font-size: 12.5px; font-weight: 400; color: var(--muted); }
  .pd-b { position: relative; margin-left: 10px; display: grid; grid-template-columns: 236px minmax(0, 1fr); gap: 0; overflow: hidden; background: var(--surface); border-radius: 22px; }
  .pd-b.nopic { grid-template-columns: minmax(0, 1fr); }
  .pd-p { position: relative; min-height: 176px; background: var(--ph); }
  .pd-p img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .pd-x { display: flex; flex-direction: column; min-width: 0; padding: 16px 20px 12px; }
  .pd-x h3 { margin: 0; padding-right: 40px; font-size: 18px; font-weight: 600; letter-spacing: -0.015em; }
  .pd-x h3 a { color: var(--ink); text-decoration: none; }
  .pd-x h3 a:hover { text-decoration: underline; text-underline-offset: 3px; }
  .pd-m { margin: 2px 0 0; font-size: 13.5px; line-height: 1.45; color: var(--muted); }
  .pd-i { margin: 8px 0 0; font-size: 14.5px; line-height: 1.5; color: var(--ink-soft); }
  .pd-n { margin: 6px 0 0; font-size: 13.5px; line-height: 1.45; font-weight: 600; color: var(--laguna); }
  .pd-n a { color: inherit; }
  .pd-al { margin: 10px 0 0; padding: 10px 14px; background: var(--tint); border-radius: 14px; font-size: 13.5px; line-height: 1.5; }
  .pd-al strong, .pd-al a, .pd-al small { display: block; }
  .pd-al strong { font-weight: 600; }
  .pd-al a { padding: 4px 0; color: var(--ink); }
  .pd-al small { font-size: 12.5px; color: var(--muted); }
  .pd-b .credit { margin: 6px 0 0; font-size: 11px; }
  .pd-a { display: flex; flex-wrap: wrap; gap: 0 2px; margin: auto 0 0 -12px; padding-top: 6px; }
  .pd-ask .f .has { display: none; width: 7px; height: 7px; margin-left: 8px; border-radius: 7px; background: var(--laguna); }
  .pd-ask .f.some .has { display: inline-block; vertical-align: 1px; }
  .pd-ask .f.some[aria-pressed="true"] .has { background: #fff; }
  .pd-a button, .pd-a a { display: inline-flex; align-items: center; gap: 7px; min-height: 44px; padding: 0 12px; border: 0; border-radius: 44px; background: none; color: var(--ink-soft); font: inherit; font-size: 14px; font-weight: 600; cursor: pointer; text-decoration: none; }
  .pd-a button:hover, .pd-a a:hover { background: var(--bg); color: var(--ink); }
  .pd-a svg { width: 17px; height: 17px; }
  .pd-a button[aria-pressed="true"] { color: var(--laguna); }
  .pd-a .off { min-width: 44px; justify-content: center; margin-left: auto; color: var(--muted); }
  .pd-n.gig { font-weight: 500; }
  .pd-n.wet { font-weight: 500; color: var(--ink-soft); }
  .pd-back { margin: 0 0 22px 106px; font-size: 14.5px; color: var(--muted); }
  .pd-back button { min-height: 44px; padding: 0 4px; border: 0; background: none; color: var(--laguna); font: inherit; font-weight: 600; cursor: pointer; }
  .pd-b .sv { position: absolute; right: 12px; top: 10px; }
  .pd-e { margin: 0; padding: 20px 24px; background: var(--surface); border-radius: 20px; font-size: 16px; color: var(--ink-soft); }
  .pd-do { display: flex; flex-wrap: wrap; gap: 8px; margin: 4px 0 0 106px; }
  .pd-do .btn { gap: 8px; min-height: 48px; margin: 0; padding: 0 20px; font-size: 15px; border: 1px solid var(--ink); font-family: inherit; cursor: pointer; }
  .pd-u { margin: 14px 0 0 106px; font-size: 14px; line-height: 1.55; color: var(--muted); }
  .pd-on { margin: 26px 0 0 106px; }
  .pd-on h3 { margin: 0 0 6px; font-size: 16px; font-weight: 600; }
  .pd-on ul { margin: 0; padding: 0; list-style: none; font-size: 15px; line-height: 1.5; color: var(--ink-soft); }
  .pd-on li { padding: 4px 0; }
  .pd-link { flex-basis: 100%; }
  .pd-link input { width: 100%; max-width: 480px; min-height: 48px; padding: 0 16px; border: 1px solid var(--border); border-radius: 14px; background: var(--surface); color: var(--ink); font: inherit; font-size: 15px; }
  @media (min-width: 1000px) {
    .pd-w { grid-template-columns: 324px minmax(0, 1fr); gap: 48px; align-items: start; }
    .pd-ask { position: sticky; top: calc(16px + var(--stick, 0px)); }
  }
  @media (max-width: 700px) {
    .pd-ask { padding: 18px 16px 20px; border-radius: 20px; }
    .pd-ask .f { padding: 0 14px; }
    .pd-s { grid-template-columns: minmax(0, 1fr); padding: 0 0 24px 22px; }
    .pd-s::before { left: 4px; top: 12px; }
    .pd-s::after { left: 0; top: 7px; }
    .pd-h { margin-bottom: 8px; }
    .pd-h small { display: inline; margin-left: 8px; }
    .pd-b { margin-left: 0; grid-template-columns: minmax(0, 1fr); }
    .pd-p { min-height: 0; aspect-ratio: 16 / 10; }
    .pd-b .sv { background: rgba(255,255,255,0.94); }
    .pd-b.nopic .sv { background: none; }
    .pd-b:not(.nopic) h3 { padding-right: 0; }
    .pd-do, .pd-u, .pd-on, .pd-back { margin-left: 22px; }
    .pd-a { margin: 4px -8px 0; }
    .pd-a button, .pd-a a { padding: 0 6px; gap: 5px; }
    .pd-t { margin-bottom: 18px; }
  }
  /* The arrow alone, so the row stays on one line. */
  @media (max-width: 389px) {
    .pd-a a { min-width: 44px; justify-content: center; }
    .pd-a a span { display: none; }
  }
  @media screen and (prefers-reduced-motion: no-preference) {
    @keyframes pd-in { from { opacity: 0; transform: translateY(14px); } }
    .pd-s.in .pd-b { animation: pd-in 0.45s cubic-bezier(0.2, 0.7, 0.2, 1) backwards; animation-delay: calc(var(--i) * 45ms); }
  }
  @media print {
    .top, .foot, .app, .pd-ask, .pd-do, .pd-a, .toast, .tr, .pd-b .sv, #ideas, .pd-g, .pd-back { display: none !important; }
    .pd-w { display: block; }
    .pd-s { break-inside: avoid; padding-bottom: 12px; }
    .pd-p { min-height: 110px; }
  }
`;

export function planPage(ctx, h, kit) {
  const { today, data, guides } = ctx;
  const { esc, safeUrl, ROOT } = h;
  const { places, pages, INDOORS, page, put } = kit;
  const path = '/plan/';

  // ---------------------------------------------------------------- what each place is good for

  const weekFrom = (text, place) => (text ? h.weekOf({ hours: text, late_close: place.late_close })?.week : undefined);
  const row = (p) => {
    const kind = `${p.kind ?? ''}`;
    const words = `${p.conditions_hint ?? ''} ${p.blurb ?? ''} ${p.description ?? ''}`;
    const best = String(p.best_time ?? '');
    const eat = EAT.includes(p.category);
    const market = p.category === 'whats-on' && /market/i.test(kind);
    const inside = INDOORS.test(kind);
    const where = WHERE[p.area];
    if (!where || p.category === 'stays' || TOO_BIG.test(kind) || Array.isArray(p.stops) && /great/i.test(p.name)) return undefined;
    if (/4WD only|high clearance|not advised|walkers' camps/i.test(p.conditions_hint ?? '')) return undefined;
    // A theatre is only open for its shows.
    if (/show times/i.test(p.hours ?? '') && !/cinema/i.test(kind)) return undefined;
    if (p.category === 'whats-on' && !market && !inside) return undefined;
    if (!eat && p.price_level === 4) return undefined;
    // What it is, as the planner's slots ask for it.
    const g = [];
    if (eat) {
      const serves = p.meal_times ?? {};
      if (p.category === 'cafes' || serves.breakfast || /breakfast/i.test(best)) if (!/gelato/i.test(kind)) g.push('breakfast');
      if (/gelato/i.test(kind)) g.push('treat');
      if (serves.lunch || serves.kitchen || (/lunch/i.test(best) && !serves.dinner)) g.push('lunch');
      if (serves.dinner || (p.category === 'restaurants' && /dinner/i.test(best))) g.push('dinner');
      if (p.category === 'bars' && /brewery|taproom|distillery|surf club|club/i.test(kind) && !/night/i.test(best)) g.push('drink');
    } else if (p.category === 'beaches') g.push('beach');
    else if (p.category === 'walks') g.push(/lookout/i.test(kind) ? 'look' : 'walk');
    else if (market) g.push('market');
    else {
      if (/spa\b|bath/i.test(kind)) g.push('spa');
      else if (inside) g.push('inside');
      else if (/playground|water play/i.test(kind)) g.push('play');
      else if (/sunset spot/i.test(kind)) g.push('grass');
      else if (/ferry|garden|marina|lake|mini golf|family day out|gondola|cruise/i.test(kind)) g.push('easy');
      else if ((p.tags ?? []).includes('adventure') || /hire|surf|ride|yoga|bowls/i.test(kind)) g.push('active');
      if (/bookshop|gallery|arts/i.test(kind)) g.push('easy');
    }
    // The end of the day: said by the listing, and never at the end of a bush track.
    if (!eat && /sunset|^late arvo/i.test(best) && !p.trail_place_id && !p.price_level && !/booking/i.test(p.hours ?? '')) g.push('sunset');
    if (!g.length) return undefined;
    const tags = p.tags ?? [];
    const kidsFine = eat
      ? p.category !== 'bars' || /surf club|fish and chips/i.test(kind)
      : p.category === 'beaches' ? p.patrol === 'patrolled'
        : p.category === 'walks' && /cliff|steep|climb|scramble|rocky|stairs/i.test(words) ? false
        : !/spa\b|bath|yoga|pilates|e-?bike|emtb|mountain bike/i.test(kind) && !(WATER.test(kind) && !tags.includes('family')) && !(p.patrol === 'none');
    const meals = Object.fromEntries(['breakfast', 'lunch', 'dinner'].map((m) => [m[0], weekFrom(p.meal_times?.[m], p) ?? (m !== 'breakfast' ? weekFrom(p.meal_times?.kitchen, p) : undefined)]).filter(([, w]) => w));
    const photo = pages.has(p.id) ? h.photoFor(p) : undefined;
    return {
      i: p.id,
      g,
      w: where,
      a: p.area,
      t: /early|first light|dawn/i.test(best) ? 'e' : /morning|breakfast/i.test(best) ? 'm' : /lunch|hot arvo/i.test(best) ? 'l' : /arvo/i.test(best) ? 'a' : /sunset|dinner|evening/i.test(best) ? 's' : /night/i.test(best) ? 'n' : undefined,
      k: kidsFine ? (tags.includes('kids') || tags.includes('family') || /playground|gelato/i.test(kind) ? 2 : 1) : undefined,
      d: (tags.includes('dogs') || /\bdog\b/i.test(kind)) && !/\bno dogs\b/i.test(words) ? 1 : undefined,
      v: tags.includes('water-view') ? 1 : undefined,
      // Somewhere to share a table and a few plates, for a day with mates.
      y: p.category === 'bars' || (eat && /pub|brew|taproom|surf club|pizza/i.test(kind)) ? 1 : undefined,
      e: p.price_level || undefined,
      o: photo && !/^Pictured/.test(photo.credit ?? '') ? 1 : undefined,
      // On a bush track, so not for the end of the day.
      r: p.trail_place_id ? 1 : undefined,
      z: p.patrol === 'patrolled' ? 1 : p.patrol ? 2 : undefined,
      b: safeUrl(p.booking_url),
      q: /booking/i.test(p.hours ?? '') ? 1 : undefined,
      f: p.timetable ? 1 : undefined,
      m: Object.keys(meals).length ? meals : undefined,
    };
  };
  const rows = [...places].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)).map(row).filter(Boolean);
  const file = new URL('map/plan.json', ROOT);
  const text = JSON.stringify(rows);
  mkdirSync(new URL('.', file), { recursive: true });
  if (!existsSync(file) || readFileSync(file, 'utf8') !== text) writeFileSync(file, text);

  // ---------------------------------------------------------------- the page

  const ask = (name, legend, chips) => `      <fieldset class="pd-q">
        <legend>${legend}</legend>
        <div class="pd-c">${chips.map(([v, words]) => `<button type="button" class="f" data-q="${name}" value="${v}" aria-pressed="false">${words}</button>`).join('')}</div>
      </fieldset>`;
  put(
    path,
    page({
      path,
      title: 'Plan a day in Noosa',
      description: 'Say who’s coming and what kind of day you’re after, and get a day in Noosa: breakfast, a beach or a walk, lunch, the arvo and dinner, timed to when places are open. Swap what you like, keep what you love, then save or share it.',
      name: 'Plan a day in Noosa',
      crumbs: [['Ideas for a day', '/ideas/']],
      head: { h1: 'Plan a day in Noosa', sub: 'Say who’s coming and what you’re after. You get a day that works, timed to when places are open.' },
      intro: '',
      rail: '',
      main: `  <div class="pd-w" id="plan" data-more="map/plan.json?v=${h.version('map/plan.json')}">
    <form class="pd-ask" hidden>
      <fieldset class="pd-q">
        <legend>Which day</legend>
        <div class="pd-c" data-days></div>
      </fieldset>
${ask('who', 'Who’s coming', [['us', 'Two of us'], ['mates', 'Mates'], ['kids', 'With kids'], ['dog', 'With the dog']])}
${ask('kind', 'What kind of day', [['easy', 'Slow and easy'], ['out', 'Out and about'], ['wet', 'It’s raining']])}
${ask('where', 'Where', [['noosa', 'In Noosa'], ['coast', 'Down the coast'], ['hinterland', 'The hinterland']])}
    </form>
    <div class="pd" aria-live="off"><noscript><p class="pd-e">The planner needs scripts turned on in your browser. The ready-made days below don’t.</p></noscript></div>
  </div>

${guides.length >= 3 ? h.block('ideas', 'Or borrow a ready-made day', '', `${h.guideGrid([...guides].slice(0, 6), data, true, true)}\n      <p class="more"><a href="/ideas/">All ${guides.length} ideas for a day</a></p>`) : ''}

${h.appCard('Then take it with you', 'In the Noosa App, your day sits beside the tide, the weather and the sunset, with a nudge before each stop if you want one. Free, no account.', 'iPhone and iPad only for now.', 'plan')}`,
      css: planCss,
      script: h.jsTag('js/weather.js') + h.jsTag('js/park-alerts.js') + h.jsTag('js/plan.js'),
    }),
  );
  return rows.length;
}
