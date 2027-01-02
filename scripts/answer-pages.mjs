// The pages that answer "what is there to do in Noosa", "where should we eat" and "where
// should we go": four lists and a page for each place, all from the app's own listings.
// scripts/build-pages.mjs calls `answerPages` with what it has already read from Supabase
// and with its own helpers, so the two files share one set of rules.
//
// It writes:
//   things-to-do/     tours, time on the water, rainy-day ideas, markets, with the kids
//   where-to-eat/     restaurants, cafes, bars and pubs by area, with their own hours
//   beaches/          every beach, patrolled ones first, in the app's own safety words
//   walks/            walks and lookouts by area
//   places/           every place that has a page, by kind
//   places/<id>/      one page a place: photos, hours, bookings, what's on there, how to get there
//   ferry-times/      the Noosa Ferry's own timetable for today, tomorrow and the days after
//   dog-friendly/     the places tagged `dogs` in the app, in their own words
// and takes away the page of a place that is no longer published. The four lists, the two
// single-question pages and the places list have a photo across the top (HERO in
// build-pages.mjs); a place's own page is a plain column.
//
// Rules, on top of the ones at the head of build-pages.mjs:
// - A place only gets a page when it has a photo of our own that these pages may show
//   (`photoFits`), or when Google has one (`googleOf`), or when it's a venue in What's on.
// - Google's photos are filled in live by js/google-photos.js, never written into a page, and
//   never beside our own drawn map: on a place's own page the map waits in a <template> and only
//   comes out when no photo does. They're left out of the structured data.
// - Hours are the venue's own (`hours`, `special_hours`, `meal_times`). "Till late" stays
//   "till late": our own guess at when that is (`late_close`) is never shown.
// - Prices are our own $ signs, compared with places of the same kind. No drink prices or deals.
// - Swimming: the app's own three notes, word for word (noosa: src/app/place/[id].tsx,
//   SWIM_NOTES). Never "safe", and nothing here invites a swim where there are no lifeguards.
// - Words about a place are its own `blurb` and `description`, which are checked against the
//   venue's own site. Nothing is added to them here.
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { pickPages } from './pick-pages.mjs';
import { PARKING } from './parking-page.mjs';
import { planPage } from './plan-page.mjs';
import { dayTripPage } from './day-trip-page.mjs';
import { weekendPage } from './weekend-page.mjs';
import { SURF_BREAKS } from './surf-words.mjs';

const EAT = ['restaurants', 'cafes', 'bars'];
// Kinds of place that can sit in a national park: their pages look for Queensland Parks' alerts.
const IN_PARKS = ['walks', 'beaches', 'things-to-do'];
const CAMPAIGN = 'guide_web';

// The find box on /places/: type a name, a street or a town and the lists narrow to it.
const FIND_SCRIPT = `<script>
(function () {
  var box = document.getElementById('find');
  if (!box) return;
  var none = document.getElementById('find-none');
  var plain = function (s) { return s.toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim(); };
  var groups = [].map.call(document.querySelectorAll('.content section'), function (sec) {
    return { sec: sec, rows: [].map.call(sec.querySelectorAll('.pv li'), function (li) { return { li: li, text: ' ' + plain(li.querySelector('h3').textContent + ' ' + li.querySelector('.where').textContent) }; }) };
  }).filter(function (g) { return g.rows.length; });
  var run = function () {
    var words = plain(box.value).split(' ').filter(Boolean);
    var on = words.length > 0, found = 0;
    document.body.classList.toggle('finding', on);
    groups.forEach(function (g) {
      var here = 0;
      g.rows.forEach(function (r) {
        var hit = words.every(function (w) { return r.text.indexOf(' ' + w) >= 0; });
        r.li.classList.toggle('none', on && !hit);
        if (hit) here++;
      });
      g.sec.classList.toggle('none', on && here === 0);
      found += here;
    });
    none.hidden = !on || found > 0;
  };
  box.addEventListener('input', run);
  box.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); box.blur(); } });
  run();
})();
</script>
`;

// Photos or a plain list, on every page that's a list of places. It sits right under its buttons, so a
// returning visitor's pick is on before the places are drawn. Photos unless they've picked the list.
const VIEW_SCRIPT = `<script>
(function () {
  var root = document.documentElement, box = document.getElementById('view'), KEY = 'noosa-places-view';
  var show = function (view) {
    root.classList.toggle('as-list', view === 'list');
    [].forEach.call(box.children, function (b) { b.setAttribute('aria-pressed', String(b.value === view)); });
  };
  var was;
  try { was = localStorage.getItem(KEY); } catch (e) {}
  show(was === 'list' ? 'list' : 'photos');
  box.hidden = false;
  box.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    show(b.value);
    try { localStorage.setItem(KEY, b.value); } catch (e) {}
  });
})();
</script>`;

// On the ferry page, on the day a list is for: the next ferry from each stop is marked and the ones
// before it fade. Noosa keeps the one clock all year (UTC+10).
const FERRY_SCRIPT = `<script>
(function () {
  var now = new Date(Date.now() + 36e6);
  var day = now.toISOString().slice(0, 10);
  var mins = now.getUTCHours() * 60 + now.getUTCMinutes();
  [].forEach.call(document.querySelectorAll('section[data-day="' + day + '"]'), function (sec) {
    var any = false;
    [].forEach.call(sec.querySelectorAll('.ft li:not(.arr) .times'), function (row) {
      var next;
      [].forEach.call(row.querySelectorAll('time[data-m]'), function (t) {
        if (+t.getAttribute('data-m') < mins) t.className = 'gone';
        else if (!next) { next = t; t.className = 'next'; t.setAttribute('aria-label', t.textContent + ', the next ferry'); any = true; }
      });
    });
    var note = sec.querySelector('.ft-now');
    if (note && any) note.hidden = false;
  });
})();
</script>
`;

// A small map of ours on a page (placeMaps), opening the big one.
export const PM_CSS = `  .pm { position: relative; display: block; overflow: hidden; aspect-ratio: 640 / 420; border-radius: 20px; background: #F1F4F1; }
  .pm > svg { width: 100%; height: 100%; transition: transform 0.7s cubic-bezier(0.2, 0.7, 0.2, 1); }
  .pm:hover > svg { transform: scale(1.02); }
  .pm-n { font: 500 20px Manrope, sans-serif; fill: #5F6E76; stroke: #fff; stroke-width: 5; paint-order: stroke; text-anchor: middle; }
  .pm-pin { position: absolute; width: 38px; height: 46px; margin: -44px 0 0 -19px; }
  .pm-pin path { fill: var(--c); stroke: #fff; stroke-width: 2.4; }
  .pm-pin circle { fill: #fff; }
  .pm-go { position: absolute; right: 10px; top: 10px; padding: 6px 14px; border-radius: 99px; background: rgba(255,255,255,0.94); color: var(--ink); font-size: 13px; font-weight: 600; line-height: 20px; }
  .pm-o { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 2px 14px; margin: 8px 4px 0; font-size: 14.5px; font-weight: 600; }
  .pm-o a { padding: 3px 0; font-size: 11px; font-weight: 400; color: var(--muted); text-decoration: none; }
  .pm-link a { padding: 10px 0; font-size: 14px; font-weight: 600; color: var(--laguna); text-decoration: underline; }
`;

export const FERRY_CSS = `  /* The ferry's route over the times: each stop's number, as on the big map, and its name where there's room. */
  .fm { margin-top: 24px; aspect-ratio: 720 / 290; }
  .fm .pm-n { display: none; }
  .fm .pm-go { top: auto; bottom: 10px; }
  .fm-s { position: absolute; }
  .fm-s b { position: absolute; display: flex; align-items: center; justify-content: center; width: 26px; height: 26px; margin: -13px 0 0 -13px; border: 2px solid #fff; border-radius: 26px; background: #2F7488; color: #fff; font-size: 12.5px; font-weight: 600; }
  .fm-s i { position: absolute; left: 0; top: 16px; transform: translateX(-50%); color: var(--ink); font-size: 12.5px; font-style: normal; font-weight: 600; line-height: 16px; white-space: nowrap; text-shadow: 0 0 3px #fff, 0 0 3px #fff, 0 0 3px #fff, 0 0 3px #fff; }
  .fm-s:nth-of-type(even) i { top: auto; bottom: 16px; }
  .fm-o { margin-bottom: 0; }
  /* The ferry itself, about: white, so it isn't taken for a stop. */
  .fm-b { position: absolute; z-index: 2; display: flex; align-items: center; justify-content: center; width: 32px; height: 32px; margin: -16px 0 0 -16px; border: 2px solid #2F7488; border-radius: 32px; background: #fff; transition: left 3s linear, top 3s linear; }
  .fm-b svg, .tr-me svg, .tr-swap svg { width: 18px; height: 18px; fill: none; stroke: #2F7488; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
  .fm-now { margin: 14px 0 0; }
  .fm-now h2 { margin: 0; font-size: 17px; font-weight: 600; letter-spacing: -0.01em; line-height: 1.4; }
  .fm-now ul { margin: 2px 0 0; padding: 0; list-style: none; font-size: 16px; line-height: 1.5; color: var(--ink-soft); }
  .fm-now p { margin: 4px 0 0; font-size: 14px; line-height: 1.5; color: var(--muted); }
  .trip { margin: 24px 0 28px; padding: 22px; border-radius: 20px; background: var(--surface); scroll-margin-top: 90px; }
  .trip h2 { margin: 0 0 16px; font-size: 22px; font-weight: 500; letter-spacing: -0.02em; line-height: 1.3; }
  .tr-f { display: grid; grid-template-columns: minmax(0, 1fr) 46px minmax(0, 1fr); align-items: end; gap: 10px; }
  .tr-e { position: relative; font-size: 14px; color: var(--muted); }
  .tr-e select { display: none; }
  .tr-pick { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 52px; margin-top: 6px; padding: 6px 12px 6px 10px; border: 1px solid var(--border); border-radius: 14px; background: var(--bg); color: var(--ink); font: inherit; font-size: 16px; font-weight: 600; line-height: 1.25; text-align: left; cursor: pointer; }
  .tr-pick span { flex: 1; min-width: 0; }
  .tr-pick svg { flex: none; width: 18px; height: 18px; fill: none; stroke: var(--muted); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; transition: transform 0.2s; }
  .tr-pick:hover, .tr-pick[aria-expanded=true] { border-color: #2F7488; }
  .tr-pick[aria-expanded=true] svg { transform: rotate(180deg); }
  .tr-n { position: relative; z-index: 1; flex: none; display: flex; align-items: center; justify-content: center; width: 26px; height: 26px; border: 2px solid #2F7488; border-radius: 26px; background: #fff; color: #2F7488; font-size: 13px; font-weight: 700; font-style: normal; }
  .tr-pick .tr-n, [aria-selected=true] .tr-n { background: #2F7488; color: #fff; }
  .tr-list { position: absolute; z-index: 6; top: calc(100% + 6px); left: 0; width: 100%; min-width: 290px; margin: 0; padding: 6px; border: 1px solid var(--border); border-radius: 18px; background: #fff; list-style: none; animation: tr-in 0.18s ease-out; scroll-margin: 90px 0 24px; }
  .tr-e:last-child .tr-list { left: auto; right: 0; }
  .tr-list[hidden] { display: none; }
  .tr-list li { position: relative; display: flex; align-items: center; gap: 12px; min-height: 52px; padding: 5px 12px 5px 10px; border-radius: 13px; cursor: pointer; }
  .tr-list li::before { content: ''; position: absolute; left: 21.5px; top: 0; bottom: 0; width: 3px; background: #2F7488; }
  .tr-list li:first-child::before { top: 50%; }
  .tr-list li:last-child::before { bottom: 50%; }
  .tr-list li.at { background: var(--bg); }
  .tr-list div { flex: 1; min-width: 0; }
  .tr-list strong { display: block; color: var(--ink); font-size: 16px; font-weight: 600; line-height: 1.35; }
  .tr-list small { display: block; font-size: 13.5px; line-height: 1.4; color: var(--muted); }
  .tr-list .near { color: #2F7488; font-weight: 600; }
  .tr-list svg { flex: none; width: 18px; height: 18px; fill: none; stroke: #2F7488; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
  @keyframes tr-in { from { opacity: 0; transform: translateY(-6px); } }
  .tr-swap, .tr-me { display: inline-flex; align-items: center; justify-content: center; gap: 8px; border: 1px solid var(--border); border-radius: 999px; background: var(--surface); color: var(--ink); font: inherit; font-size: 15px; font-weight: 600; cursor: pointer; }
  .tr-swap { width: 46px; height: 52px; padding: 0; }
  .tr-me { min-height: 46px; margin-top: 14px; padding: 0 20px; }
  .tr-swap:hover, .tr-me:hover { background: var(--bg); }
  .tr-me.busy { opacity: 0.55; }
  .tr-note { margin: 10px 0 0; font-size: 15px; line-height: 1.5; color: var(--ink-soft); }
  .tr-out { margin: 18px 0 0; padding: 0; list-style: none; }
  .tr-out li { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 13px 0; border-top: 1px solid var(--hairline); }
  .tr-out li:last-child { padding-bottom: 0; }
  .tr-out strong { display: block; font-size: 17px; font-weight: 600; line-height: 1.4; }
  .tr-out span { display: block; font-size: 15px; line-height: 1.5; color: var(--ink-soft); }
  .tr-go { flex: none; display: inline-flex; align-items: center; min-height: 44px; padding: 0 18px; border-radius: 999px; background: var(--ink); color: #fff; font-size: 15px; font-weight: 600; text-decoration: none; }
  .tr-p { margin: 14px 0 0; font-size: 14px; line-height: 1.5; color: var(--muted); }
  @media (prefers-reduced-motion: reduce) { .fm-b, .tr-pick svg { transition: none; } .tr-list { animation: none; } }
  @media (max-width: 480px) {
    .trip { padding: 20px 18px; }
    .tr-f { grid-template-columns: minmax(0, 1fr) 46px; }
    .tr-e:last-child { grid-row: 2; }
    .tr-e .tr-list, .tr-e:last-child .tr-list { left: 0; right: auto; width: calc(100% + 56px); min-width: 0; }
    .tr-swap { grid-row: 1 / 3; grid-column: 2; align-self: center; margin-top: 26px; }
    .tr-swap svg { transform: none; }
  }
  @media (max-width: 700px) {
    .fm .pm-go { left: 8px; right: auto; top: 8px; bottom: auto; padding: 3px 12px; }
    .fm-s b { width: 20px; height: 20px; margin: -10px 0 0 -10px; border-width: 1.5px; font-size: 11px; }
    .fm-s i { display: none; }
    .fm-b { width: 24px; height: 24px; margin: -12px 0 0 -12px; }
    .fm-b svg { width: 14px; height: 14px; }
    .fm-s:first-of-type i, .fm-s:nth-last-of-type(2) i { display: block; top: auto; bottom: 11px; }
    .fm-s:first-of-type i { left: -10px; transform: none; }
    .fm-s:nth-last-of-type(2) i { left: auto; right: -10px; transform: none; }
  }
`;

// The areas in the order a visitor meets them, and what to call the far ones.
const AREA_ORDER = ['noosa-heads', 'noosaville', 'sunshine-beach', 'peregian', 'tewantin', 'north-shore', 'everglades', 'hinterland', 'coolum'];

const ONE_OF = { restaurants: 'Restaurant', cafes: 'Cafe', bars: 'Bar', beaches: 'Beach', walks: 'Walk', stays: 'Stay' };
export const PIN_SVG =
  '<svg viewBox="0 0 38 46" width="38" height="46" aria-hidden="true"><path d="M19 44.2c-1.200 0-2.100-1-3-2.300-1.700-2.500-3.900-4.700-6.400-6.500A17.200 17.200 0 1 1 28.400 35.400c-2.500 1.800-4.700 4-6.400 6.500-.9 1.300-1.800 2.300-3 2.300z"/><circle cx="19" cy="21" r="5"/></svg>';
// The pins' colours, as in the app.
const PIN = { eat: '#A9623F', beaches: '#3F7E95', walks: '#5F7F5C', 'things-to-do': '#A65F7A', stays: '#85725D', 'whats-on': '#8A6E2F' };
const PRICE_WORDS = ['', 'cheaper than most', 'usual prices', 'pricier than most', 'top end'];

// The app's own notes, word for word.
const SWIM_NOTES = {
  patrolled: { title: 'Patrolled beach', text: 'Swim between the red and yellow flags, while the lifeguards are on.' },
  seasonal: { title: 'Lifeguards in season only', text: 'Swim between the flags when they’re up. With no lifeguards on, swimming isn’t advised.' },
  none: { title: 'No lifeguards here', text: 'Swimming isn’t advised.' },
};
const BEACHSAFE = 'https://beachsafe.org.au';

// Things to do, sorted into what people ask for. The first rule that fits a place takes it.
const TO_DO = [
  { id: 'markets', name: 'Markets', fits: (p) => p.kind === 'Market' },
  { id: 'games', name: 'Golf and games', fits: (p) => /golf|bowls/i.test(p.kind ?? '') },
  { id: 'kids', name: 'With the kids', fits: (p) => /playground|play park|water park|family|farmyard/i.test(p.kind ?? '') },
  { id: 'slow', name: 'Spas, yoga and slowing down', fits: (p) => /spa\b|yoga|pilates|bathhouse/i.test(p.kind ?? '') },
  { id: 'arts', name: 'Galleries, shows and the cinema', fits: (p) => /gallery|arts centre|cinema|theatre|bookshop|cooking class/i.test(p.kind ?? '') },
  { id: 'water', name: 'On the water', fits: (p) => /boat|kayak|paddle|fishing|surf|cruise|ferry|whale|lake|jet ski|efoil|pontoon/i.test(p.kind ?? '') },
  { id: 'bikes', name: 'On two wheels', fits: (p) => /bike/i.test(p.kind ?? '') },
  { id: 'tours', name: 'Tours and day trips', fits: (p) => /tour|day trip|welcome to country/i.test(p.kind ?? '') },
  { id: 'adventure', name: 'Up high and out bush', fits: (p) => (p.tags ?? []).includes('adventure') },
  { id: 'more', name: 'More to do', fits: () => true },
];
// The order they go on the page.
const TO_DO_ORDER = ['water', 'bikes', 'adventure', 'tours', 'kids', 'arts', 'slow', 'games', 'markets', 'more'];
// Under a roof, for a wet day. Open-air bathhouses and yoga in the park are left out.
const INDOORS = /gallery|arts centre|cinema|theatre|bookshop|cooking class|day spa|pilates studio|public pools/i;

// schema.org's name for each kind of place.
function schemaType(place) {
  const kind = place.kind ?? '';
  if (place.category === 'restaurants') return 'Restaurant';
  if (place.category === 'cafes') return /bakery/i.test(kind) ? 'Bakery' : 'CafeOrCoffeeShop';
  if (place.category === 'bars') return /brewery/i.test(kind) ? 'Brewery' : 'BarOrPub';
  if (place.category === 'beaches') return 'Beach';
  if (place.category === 'stays') return /hostel|backpackers/i.test(kind) ? 'Hostel' : /camping/i.test(kind) ? 'Campground' : /resort/i.test(kind) ? 'Resort' : 'LodgingBusiness';
  if (/cinema/i.test(kind)) return 'MovieTheater';
  if (/theatre/i.test(kind)) return 'PerformingArtsTheater';
  if (/gallery/i.test(kind)) return 'ArtGallery';
  if (/day spa/i.test(kind)) return 'DaySpa';
  if (/golf course/i.test(kind)) return 'GolfCourse';
  if (/playground/i.test(kind)) return 'Playground';
  return 'TouristAttraction';
}

// What the lists, the places' own pages, the map and the saved list share.
export const LIST_CSS = `
  /* A find box: only with scripts on, as it filters in the browser. */
  .find { display: none; }
  .js .find { position: relative; display: flex; align-items: center; max-width: 420px; margin-top: 22px; color: var(--muted); }
  .find svg { position: absolute; left: 18px; pointer-events: none; }
  .find input { width: 100%; min-height: 50px; padding: 0 20px 0 46px; border: 1px solid var(--border); border-radius: 999px; background: var(--surface); color: var(--ink); font: inherit; font-size: 16px; -webkit-appearance: none; appearance: none; transition: border-color 0.2s ease; }
  .find input::placeholder { color: var(--muted); }
  .find input:focus { outline: none; border-color: var(--ink); }
  /* Places as photo tiles. */
  .tl { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; margin: 0; padding: 0; list-style: none; }
  .tl > li { position: relative; display: flex; flex-direction: column; min-width: 0; }
  .tl .ph-w { display: block; overflow: hidden; border-radius: 18px; aspect-ratio: 4 / 3; background: var(--ph); }
  .tl img { display: block; width: 100%; height: 100%; object-fit: cover; color: transparent; font-size: 0; transition: transform 0.6s cubic-bezier(0.2, 0.7, 0.2, 1); }
  .gp-t.ph { display: flex; align-items: center; justify-content: center; height: 100%; color: var(--knob); }
  .gp-t.ph svg { width: 28px; height: 28px; }
  .tl li:hover img { transform: scale(1.035); }
  .tl h3 { margin-top: 10px; font-size: 16px; }
  .tl h3 a { color: inherit; text-decoration: none; }
  .tl h3 a::after { content: ""; position: absolute; inset: 0; border-radius: 18px; }
  .tl .where { margin-top: 1px; font-size: 14px; color: var(--muted); }
  .tl .now { margin-top: 2px; }
  .tl .credit { margin-top: 4px; font-size: 11px; }
  @media (max-width: 899px) { .tl { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px 12px; } .tl h3 { font-size: 15px; } .tl .where { font-size: 13px; } }
`;

/** A lone photo's class: a tall one gets a taller frame, so less of it is cut off. */
export const oneClass = (p) => ` one${Number(p?.h) > Number(p?.w) ? ' tall' : ''}`;

export const CSS = `${LIST_CSS}
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .jump { display: flex; flex-wrap: wrap; gap: 8px; margin: 24px 0 0; padding: 0; list-style: none; }
  .jump a { min-height: 44px; display: inline-flex; align-items: center; padding: 0 18px; border-radius: 999px; border: 1px solid var(--border); color: var(--ink-soft); font-size: 15px; font-weight: 500; text-decoration: none; }
  .jump a:hover { border-color: var(--ink); color: var(--ink); }
  .pl { display: grid; grid-template-columns: minmax(0, 1fr) 104px; column-gap: 16px; padding: 18px 0; border-top: 1px solid var(--hairline); }
  .pl:first-child { border-top: 0; }
  .pl { position: relative; }
  .pl .sv { position: absolute; right: 5px; top: 23px; width: 30px; height: 30px; background: rgba(255,255,255,0.94); }
  .pl .sv::after { inset: -7px; }
  .pl .sv svg { width: 16px; height: 16px; }
  .pl.nopic .sv { right: 0; top: 14px; }
  .pl.nopic .what { padding-right: 44px; }
  .pl.nopic { grid-template-columns: minmax(0, 1fr); }
  .pl h3 a { color: var(--ink); text-decoration: none; }
  .pl h3 a:hover { text-decoration: underline; }
  .pl .hours { margin: 6px 0 0; font-size: 14px; color: var(--ink-soft); }
  .pl .tag { margin-left: 2px; vertical-align: 1px; }
  .tag.quiet { background: var(--bg); color: var(--muted); }
  .more { margin: 12px 0 0; font-size: 15px; font-weight: 600; }
  .content:not(.flow) h2 + .count { margin: -8px 0 14px; white-space: normal; }
  .content:not(.flow) .tag { display: inline-flex; padding: 3px 10px; background: var(--tint); color: var(--laguna); font-size: 13px; }
  /* The ferry's times: a stop a line, every departure beside it. */
  .way-h { margin: 22px 0 10px; font-size: 16px; font-weight: 600; letter-spacing: -0.01em; }
  .ft { margin: 0; padding: 4px 20px; background: var(--surface); border-radius: 18px; list-style: none; }
  .ft li { display: grid; grid-template-columns: 148px minmax(0, 1fr); gap: 6px 16px; align-items: baseline; padding: 13px 0; border-top: 1px solid var(--hairline); }
  .ft li:first-child { border-top: 0; }
  .ft-s { font-size: 15px; font-weight: 600; }
  .ft-s small { display: block; font-size: 13px; font-weight: 400; color: var(--muted); }
  .ft-s .kind { font-weight: 400; color: var(--muted); }
  .content:not(.flow) .ft-now { margin: 0 0 14px; white-space: normal; }
  .ft .times { display: flex; flex-wrap: wrap; gap: 4px 2px; margin-left: -9px; font-variant-numeric: tabular-nums; }
  .ft time { padding: 3px 9px; border-radius: 999px; font-size: 14.5px; color: var(--ink-soft); white-space: nowrap; }
  .ft .arr time { color: var(--muted); }
  .ft time.gone { color: var(--muted); opacity: 0.55; }
  .ft time.next { background: var(--ink); color: #fff; font-weight: 600; }
  .ft-days dt { white-space: nowrap; }
  @media (max-width: 560px) {
    .ft { padding: 2px 16px; }
    .ft li { grid-template-columns: minmax(0, 1fr); }
    .ft-s small { display: inline; margin-left: 6px; }
  }
  .content:not(.flow) #find-none, #find-none { margin-top: 14px; white-space: normal; }
  .finding section.none, .finding .pv li.none { display: none; }
  /* Every place: photos, or the same places as a plain list. */
  .find-row { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 16px; margin-top: 24px; }
  .find-row .find { flex: 1 1 280px; margin: 0; }
  .view { display: flex; gap: 2px; padding: 4px; border-radius: 999px; background: #E6EBEC; }
  .view[hidden] { display: none; }
  .view button { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 18px; border: 0; border-radius: 999px; background: none; color: var(--ink-soft); font: inherit; font-size: 15px; font-weight: 500; cursor: pointer; transition: background-color 0.2s ease, color 0.2s ease; }
  .view button:hover { color: var(--ink); }
  .view button[aria-pressed="true"] { background: var(--surface); color: var(--ink); font-weight: 600; }
  .view svg { width: 18px; height: 18px; }
  .tl.pv { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 28px 16px; }
  .pv .sv { position: absolute; z-index: 1; right: 10px; top: 10px; width: 36px; height: 36px; background: rgba(255,255,255,0.94); }
  .pv .sv::after { inset: -4px; }
  .pv .sv svg { width: 18px; height: 18px; }
  @media (max-width: 899px) { .tl.pv { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px 12px; } }
  .as-list .tl.pv { display: block; columns: 2; column-gap: 32px; padding: 6px 24px; background: var(--surface); border-radius: 20px; }
  .as-list .pv li { display: block; break-inside: avoid; padding: 12px 0; box-shadow: 0 1px 0 var(--hairline); }
  .as-list .pv li:hover h3 { text-decoration: underline; text-underline-offset: 3px; }
  .as-list .pv h3 { margin: 0; }
  .as-list .pv .ph-w, .as-list .pv .now, .as-list .pv .credit, .as-list .pv .sv { display: none; }
  @media (max-width: 700px) { .as-list .tl.pv { columns: 1; padding: 4px 18px; } }
  .finding .rv { opacity: 1; transform: none; }
  /* Filters over a long list. */
  .filters { display: flex; flex-direction: column; gap: 8px; margin: 24px 0 0; }
  .f-g { display: flex; flex-wrap: wrap; gap: 8px; }
  .f { min-height: 44px; padding: 0 17px; border: 1px solid var(--border); border-radius: 999px; background: var(--surface); color: var(--ink-soft); font: inherit; font-size: 15px; font-weight: 500; cursor: pointer; transition: background-color 0.2s ease, color 0.2s ease, border-color 0.2s ease, transform 0.4s cubic-bezier(0.3, 1.5, 0.5, 1); }
  .f:hover { border-color: var(--ink); color: var(--ink); }
  .f:active { transform: scale(0.96); }
  .f[aria-pressed="true"] { background: var(--ink); border-color: var(--ink); color: #fff; }
  .f-r { display: flex; align-items: center; gap: 14px; min-height: 28px; margin: 4px 0 0; font-size: 15px; font-weight: 600; }
  .f-clear { min-height: 44px; margin: -8px 0; padding: 0 4px; border: 0; background: none; color: var(--laguna); font: inherit; cursor: pointer; text-decoration: underline; text-underline-offset: 3px; text-decoration-thickness: 1px; }
  /* Over a list: the switch on the right, the filters on the left. */
  .tools { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: start; gap: 12px 24px; margin-top: 24px; }
  .tools .filters { grid-column: 1; grid-row: 1; margin: 0; }
  .tools .view { grid-column: 2; grid-row: 1; justify-self: end; }
  .tools:not(.has-f) .view { grid-column: 1; justify-self: start; }
  .js .tools .f-more { display: none; }
  /* A list as photos: the same rows, each a photo with its words under it. Places with no photo of ours
     go in a row of their own at the end, as words. */
  .pl .say { margin: 6px 0 0; font-size: 14px; color: var(--ink-soft); }
  html:not(.as-list) .pics { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 28px 16px; padding: 0; border-radius: 0; background: none; }
  html:not(.as-list) .pics .pl { display: flex; flex-direction: column; padding: 0; border: 0; }
  html:not(.as-list) .pics .thumb { order: -1; width: 100%; height: auto; aspect-ratio: 4 / 3; border-radius: 18px; transition: transform 0.45s cubic-bezier(0.2, 0.7, 0.2, 1), filter 0.3s ease; }
  html:not(.as-list) .pics .pl:hover .thumb { filter: brightness(1.05); }
  html:not(.as-list) .pics .what { padding: 10px 0 0; }
  html:not(.as-list) .pics h3 { font-size: 16px; }
  html:not(.as-list) .pics h3 a::after { content: ""; position: absolute; inset: 0; border-radius: 18px; }
  html:not(.as-list) .pics h3 a:hover { text-decoration: none; }
  html:not(.as-list) .pics .tag { position: absolute; z-index: 1; left: 10px; top: 10px; margin: 0; background: rgba(255,255,255,0.94); color: var(--laguna); }
  html:not(.as-list) .pics .tag.quiet { color: var(--ink-soft); }
  html:not(.as-list) .pics .where { margin-top: 1px; font-size: 14px; color: var(--muted); }
  html:not(.as-list) .pics .now { margin-top: 2px; }
  html:not(.as-list) .pics .blurb { margin-top: 4px; font-size: 14px; line-height: 1.5; }
  html:not(.as-list) .pics .hours { display: none; }
  html:not(.as-list) .pics .credit { margin-top: 4px; font-size: 11px; }
  html:not(.as-list) .pics .sv { z-index: 1; right: 10px; top: 10px; width: 36px; height: 36px; }
  html:not(.as-list) .pics .nopic { padding-top: 14px; border-top: 1px solid var(--border); }
  html:not(.as-list) .pics .nopic .what { padding: 0 36px 0 0; }
  html:not(.as-list) .pics .nopic .sv { right: -6px; top: 8px; background: none; }
  html:not(.as-list) .pics .nopic .tag { position: static; background: none; padding: 0; color: var(--muted); font-weight: 500; }
  html:not(.as-list) .pics .pl:not(.nopic) + .nopic { grid-column-start: 1; }
  @media (max-width: 899px) {
    html:not(.as-list) .pics { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px 12px; }
    html:not(.as-list) .pics h3 { font-size: 15px; }
    html:not(.as-list) .pics .where { font-size: 13px; }
  }
  @media (max-width: 799px) {
    /* Side by side, or one under the other where a language's words are longer. */
    .tools { display: flex; flex-wrap: wrap; gap: 12px 8px; }
    .js .tools .f-more { display: inline-flex; align-items: center; min-height: 52px; }
    .js .tools .f-more[hidden] { display: none; }
    .tools .filters { flex: 1 0 100%; }
    .js .tools .filters:not(.up) .f-g { display: none; }
    .js .tools .filters:not(.up) .f-r:not(.has) { display: none; }
    html:not(.as-list) .pics .blurb, html:not(.as-list) .pics .nopic .blurb { display: none; }
    html:not(.as-list) .pics .tag { max-width: calc(100% - 62px); padding: 3px 9px; font-size: 11.5px; line-height: 1.35; border-radius: 12px; }
  }
  .pl.x, .filtering section.none, .pl.none { display: none; }
  html:not(.as-list) .pics .pl.none, html:not(.filtering):not(.as-list) body:not(.filtering) .pics .pl.x { display: none; }
  .filtering .pl.x:not(.none) { display: grid; }
  .filtering .rv { opacity: 1; transform: none; }
  .as-list .filtering .pl:not(.none) { border-top: 1px solid var(--hairline); }
  .as-list .filtering .pl.first { border-top: 0; }
  .js .intro .has-f ~ .jump { display: none; }
  .f-jump { appearance: none; -webkit-appearance: none; width: auto; max-width: 116px; padding-right: 36px; background: var(--surface) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' fill='none' stroke='%235F6E76' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M3 5l4 4 4-4'/%3E%3C/svg%3E") no-repeat right 14px center; }
  .intro .jump { margin-top: 20px; }
  .intro .note { max-width: 42em; margin-top: 16px; }
  @media (min-width: 1000px) { .railed .intro .jump, .railed .f-jump { display: none; } }
  .meta { margin: 10px 0 0; font-size: 18px; color: var(--ink-soft); }
  .chips { display: flex; flex-wrap: wrap; gap: 8px; margin: 14px 0 0; }
  .gallery { position: relative; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin: 28px 0 0; }
  .gallery figure { position: relative; }
  .gallery .shot { display: block; width: 100%; padding: 0; border: 0; border-radius: 14px; background: none; cursor: zoom-in; overflow: hidden; }
  .gallery .shot:focus-visible { outline-offset: 2px; border-radius: 14px; }
  .gallery .shot img { transition: transform 0.6s cubic-bezier(0.2, 0.7, 0.2, 1); }
  .gallery .shot:hover img { transform: scale(1.02); }
  .gallery .all { position: absolute; right: 10px; bottom: 10px; min-height: 40px; display: inline-flex; align-items: center; gap: 7px; padding: 0 16px 0 13px; border: 0; border-radius: 40px; background: rgba(255,255,255,0.94); color: var(--ink); font: inherit; font-size: 14px; font-weight: 600; cursor: pointer; }
  .gallery .pic { position: relative; display: block; }
  .gallery.two { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  /* Only one photo: it sits at the top of the words' column, as wide as they are, with the buttons and facts beside it. */
  .gallery.one { grid-template-columns: minmax(0, 1fr); }
  .gallery picture { display: block; }
  .gallery figure { margin: 0; }
  .gallery img { display: block; width: 100%; height: auto; aspect-ratio: 4 / 3; object-fit: cover; border-radius: 14px; background: var(--tint); color: transparent; font-size: 0; }
  .gallery.one img { aspect-ratio: 3 / 2; }
  .gallery.one.tall img { aspect-ratio: 4 / 3; }
  .flip-s { display: flex; gap: 10px; overflow-x: auto; overflow-y: hidden; scroll-snap-type: x mandatory; scrollbar-width: none; overscroll-behavior-x: contain; }
  .flip-s::-webkit-scrollbar { display: none; }
  .flip-s figure { flex: 0 0 100%; min-width: 0; scroll-snap-align: start; scroll-snap-stop: always; }
  .flip-o { position: absolute; inset: 0 0 auto; aspect-ratio: 3 / 2; pointer-events: none; }
  .flip-o button { position: absolute; top: 50%; display: flex; align-items: center; justify-content: center; width: 48px; height: 48px; margin-top: -24px; padding: 0; border: 0; border-radius: 48px; background: rgba(255,255,255,0.94); color: var(--ink); cursor: pointer; pointer-events: auto; }
  .flip-o button:hover { background: #fff; }
  .flip-o button[hidden] { display: none; }
  .flip-o .fl-b { left: 12px; } .flip-o .fl-n { right: 12px; }
  .flip-o span { position: absolute; right: 12px; bottom: 12px; padding: 6px 12px; border-radius: 30px; background: rgba(255,255,255,0.94); color: var(--ink); font-size: 13px; font-weight: 600; line-height: 1.4; }
  .pp .pp-a > .gallery + * { margin-top: 28px; }
  .gp-b.ph { display: flex; align-items: center; justify-content: center; aspect-ratio: 3 / 2; border-radius: 14px; background: var(--ph); color: var(--knob); }
  .gp-b.ph svg { width: 34px; height: 34px; }
  .gallery .gm a { color: inherit; }
  html:not(.js) .gp-top { display: none; }
  .gallery figcaption { margin: 6px 0 0; font-size: 12px; line-height: 1.4; color: var(--muted); }
  .about { margin: 24px 0 0; font-size: 17px; color: var(--ink-soft); }
  .acts { display: flex; flex-wrap: wrap; gap: 10px; margin: 24px 0 0; }
  .btn.line { background: transparent; color: var(--ink); border: 1px solid var(--ink); }
  .btn.line:hover { background: var(--ink); color: #fff; }
  .note { margin: 14px 0 0; padding: 16px 20px; background: var(--tint); border-radius: 16px; font-size: 15px; color: var(--ink-soft); }
  .note strong { display: block; color: var(--ink); }
  /* Queensland Parks' alerts (js/park-alerts.js). */
  .note.al ul { margin: 2px 0 6px; padding: 0; list-style: none; }
  .note.al li { padding: 7px 0; }
  .note.al li a { color: var(--ink); font-weight: 500; }
  .note.al small { display: block; font-size: 13px; line-height: 1.5; color: var(--muted); }
  .note.al button { min-height: 44px; padding: 0; border: 0; background: none; color: var(--laguna); font: inherit; font-size: 14px; font-weight: 600; cursor: pointer; }
  /* A place's own page: its words on the left, what you need to go there on the right. */
  .flow.wide { max-width: none; }
  .pp-h { display: flex; align-items: flex-end; justify-content: space-between; gap: 24px; }
  .pp-h h1 { font-size: clamp(36px, 5vw, 60px); }
  .pp-h .now { margin-top: 8px; font-size: 16px; }
  .pp-h .sv { flex: none; }
  .pp { display: grid; grid-template-columns: minmax(0, 1fr) 372px; grid-template-rows: auto 1fr; column-gap: 64px; margin-top: 32px; }
  .pp-a { grid-column: 1; }
  .pp-b { grid-column: 1; grid-row: 2; }
  .pp-s { grid-column: 2; grid-row: 1 / span 2; align-self: start; position: sticky; top: calc(20px + var(--stick, 0px)); }
  .pp .pp-a > :first-child { margin-top: 0; }
  .pp .about { margin-top: 18px; font-size: 19px; line-height: 1.6; text-wrap: pretty; }
  .pp .chips + .about { margin-top: 18px; }
  .pp .note { margin-top: 20px; }
  .pp-b > section { margin-top: 44px; }
  .pp .acts { display: block; margin: 0 0 14px; }
  .pp .acts .btn { width: 100%; justify-content: center; min-height: 52px; margin: 0; padding: 0 18px; font-size: 16px; white-space: nowrap; }
  .pp .acts .btn + .btn { margin-top: 10px; }
  .act-r { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 8px; margin-top: 8px; }
  .act { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; min-height: 72px; padding: 10px 4px; border-radius: 18px; background: var(--surface); color: var(--ink); font-size: 13px; font-weight: 600; line-height: 1.25; text-align: center; text-decoration: none; transition: background-color 0.25s ease, transform 0.4s cubic-bezier(0.3, 1.5, 0.5, 1); }
  .act:hover { background: var(--tint); color: var(--ink); }
  .act:active { transform: scale(0.96); }
  .act svg { width: 22px; height: 22px; color: var(--laguna); }
  .here { margin: 6px 0 0; font-size: 16px; color: var(--ink-soft); }
  .here b { font-weight: 600; color: var(--ink); }
  .bus { margin: 2px 4px 0; font-size: 14.5px; }
  .order { margin-top: 14px; padding: 18px 20px 8px; background: var(--surface); border-radius: 20px; }
  .order h2 { font-size: 18px; font-weight: 600; letter-spacing: -0.01em; }
  .order > p { margin: 4px 0 6px; font-size: 14px; line-height: 1.5; color: var(--muted); }
  .order ul { margin: 0; padding: 0; list-style: none; }
  .order li + li { border-top: 1px solid var(--hairline); }
  .order li a { display: block; padding: 12px 24px 12px 0; color: var(--ink); text-decoration: none; background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' fill='none' stroke='%238FA0A6' stroke-width='1.7' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 3l5 5-5 5'/%3E%3C/svg%3E") no-repeat right center; }
  .order li strong { display: block; font-size: 15px; font-weight: 600; }
  .order li span { font-size: 13.5px; color: var(--muted); }
  .order li a:hover strong { text-decoration: underline; text-underline-offset: 3px; text-decoration-thickness: 1px; }
  .pp .facts { margin-top: 14px; padding: 4px 20px; }
  .pp .facts > div { grid-template-columns: 92px minmax(0, 1fr); column-gap: 14px; padding: 13px 0; }
  .pp .facts dt, .pp .facts dd { font-size: 14.5px; }
  .pp .facts dd { overflow-wrap: anywhere; }
  .wk { display: block; }
  .wk > span { display: grid; grid-template-columns: 88px minmax(0, 1fr); padding: 1px 0; }
  .wk .shut { color: var(--muted); }
  .wk .today { font-weight: 600; color: var(--ink); }
${PM_CSS}  .pp .tl { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px 14px; }
  .pp-n { margin: 22px 0 0; }
  .pp-u { margin: 32px 0 0; font-size: 13px; color: var(--muted); }
  .pp-u a { display: inline-block; padding: 12px 0; color: inherit; }
  .pp-u.biz { margin-top: 0; }
  @media (max-width: 999px) {
    .pp { display: block; margin-top: 24px; }
    .pp-s { position: static; margin-top: 28px; }
    .pp .about { font-size: 17px; }
  }
  @media (min-width: 701px) and (max-width: 999px) {
    .gallery.one img, .gallery.one .gp-b.ph, .flip-o { aspect-ratio: 16 / 9; }
    .gallery.one.tall img { aspect-ratio: 3 / 2; }
  }
  @media (max-width: 560px) {
    .pp-h .sv.wide { width: 48px; min-height: 48px; padding: 0; }
    .pp-h .sv-w { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
    .pp-h { align-items: flex-start; gap: 12px; }
  }
  .steps { margin: 14px 0 0; padding: 4px 20px 4px 40px; background: var(--surface); border-radius: 20px; font-size: 15px; color: var(--ink-soft); }
  .steps li { padding: 12px 0; border-top: 1px solid var(--hairline); }
  .steps li:first-child { border-top: 0; }
  .steps strong { color: var(--ink); }
  .cols { columns: 2; column-gap: 32px; }
  .cols li { break-inside: avoid; }
  @media (max-width: 700px) {
    .pl { grid-template-columns: minmax(0, 1fr) 80px; column-gap: 14px; padding: 16px 0; }
    .pl .thumb { width: 80px; height: 80px; border-radius: 12px; }
    .meta { font-size: 16px; }
    .gallery { grid-template-columns: repeat(2, minmax(0, 1fr)); margin-top: 20px; }
    .gallery:not(.two) figure:first-child { grid-column: 1 / -1; }
    .gallery:not(.two) figure:first-child img { aspect-ratio: 3 / 2; }
    .gallery.one.tall figure:first-child img { aspect-ratio: 4 / 3; }
    .about { font-size: 16px; }
    .cols { columns: 1; }
  }
`;

const ACT = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ACT_ICONS = {
  go: ACT('<path d="M20.500 3.500l-7 17-2.500-7.500-7.500-2.500 17-7z"/>'),
  add: ACT('<rect x="3" y="4" width="18" height="17" rx="3"/><path d="M16 2v4M8 2v4M3 9.500h18M12 12.500v5M9.500 15h5"/>'),
  call: ACT('<path d="M6.500 3.500h3l1.500 4-2 1.500a12 12 0 0 0 6 6l1.500-2 4 1.500v3a2 2 0 0 1-2.200 2A17 17 0 0 1 4.500 5.700a2 2 0 0 1 2-2.200z"/>'),
  web: ACT('<circle cx="12" cy="12" r="8.500"/><path d="M3.500 12h17M12 3.500c2.500 2.500 3.500 5.300 3.500 8.500s-1 6-3.500 8.500c-2.500-2.500-3.500-5.300-3.500-8.500s1-6 3.500-8.500z"/>'),
};

/**
 * Builds and saves every page. `ctx` is { today, data, built } as build-pages.mjs has it;
 * `h` is its helpers. Returns how many pages there are now.
 */
export function answerPages(ctx, h) {
  const { today, data, built } = ctx;
  const { esc, safeUrl, list } = h;
  const places = [...data.places.values()].filter((p) => p.published !== false);
  const areaName = (id) => data.areas.get(id)?.name ?? '';
  /** "in Noosaville", "in the hinterland", "on the North Shore" */
  const inWords = (id) => ({ everglades: 'in the Everglades', hinterland: 'in the hinterland', 'north-shore': 'on the North Shore' })[id] ?? `in ${areaName(id)}`;
  const areaRank = (id) => {
    const at = AREA_ORDER.indexOf(id);
    return at < 0 ? AREA_ORDER.length : at;
  };

  // ---------------------------------------------------------------- photos

  /** A place's photos that these pages may show, in its own order (its best first). */
  const photosOf = (place) => (place.owned_photos ?? []).filter(h.photoFits);
  const creditWords = (credit) => {
    const words = String(credit ?? '').trim();
    if (!words) return undefined;
    return /^courtesy of /i.test(words) ? `Photo c${words.slice(1)}` : /^photo/i.test(words) ? words : `Photo: ${words}`;
  };

  // ---------------------------------------------------------------- which places get a page

  // Every place with a page of its own, and of those the ones with a photo to show in a list:
  // a venue in What's on has a page even without one (`placeHref` in build-pages.mjs).
  const paged = new Map(places.filter((p) => h.placeHref(p)).map((p) => [p.id, p]));
  const pages = new Map([...paged].filter(([, p]) => h.photoFor(p)));
  /** The ones with a photo to show, ours or Google's. */
  const pictured = new Map([...paged].filter(([id, p]) => pages.has(id) || h.googleOf(p)));
  const pathOf = (place) => (paged.has(place.id) ? `/places/${place.id}/` : undefined);
  /** A photo of the place itself first, then one of the spot it's in, then Google's, then none; the app's own order within each. */
  const shows = (p) => (!pages.has(p.id) ? (pictured.has(p.id) ? 1 : 0) : /^Pictured/.test(h.photoFor(p).credit ?? '') ? 2 : 3);
  const pagesFirst = (rows) => [...rows].sort((a, b) => shows(b) - shows(a) || (a.sort ?? 0) - (b.sort ?? 0));

  // ---------------------------------------------------------------- hours in words

  const LONG = h.DAY_NAMES;
  const SHORT = LONG.map((d) => d.slice(0, 3));
  const MON_FIRST = [1, 2, 3, 4, 5, 6, 0];

  /** A week of the venue's own hours, Sunday first, each day in words ("7am to 3pm", "Closed"). */
  function weekWords(hours) {
    if (!hours || !/\d/.test(hours)) return undefined;
    const week = Array(7).fill(undefined);
    for (const part of hours.split(';')) {
      const m = /^\s*([A-Za-z]+)(?:\s*[-–]\s*([A-Za-z]+))?\s+(.+)$/.exec(part);
      if (!m) return undefined;
      const days = h.daysOf(m[1], m[2]);
      if (!days) return undefined;
      const words = /^closed$/i.test(m[3].trim()) ? 'Closed' : h.hoursWords(m[3]);
      if (!words) return undefined;
      for (const d of days) week[d] = words;
    }
    return week.map((w) => w ?? 'Closed');
  }

  /** "Monday to Friday", "Saturday and Sunday", "Every day": the days that share the same hours. */
  function daysWords(days, names) {
    if (days.length === 7) return 'Every day';
    const at = days.map((d) => MON_FIRST.indexOf(d)).sort((a, b) => a - b);
    // A run can wrap round the week's end: Friday to Monday.
    const gaps = at.filter((p, i) => (at[(i + 1) % at.length] - p + 7) % 7 !== 1);
    if (at.length >= 3 && gaps.length === 1) {
      const last = gaps[0];
      const first = at[(at.indexOf(last) + 1) % at.length];
      return `${names[MON_FIRST[first]]} to ${names[MON_FIRST[last]]}`;
    }
    return list(at.map((p) => names[MON_FIRST[p]]));
  }

  /** [{ days: "Monday to Friday", words: "7am to 3pm" }], open days first in week order, then the shut ones. */
  function hoursLines(hours, names = LONG) {
    const week = weekWords(hours);
    if (!week) return undefined;
    const groups = new Map();
    for (const d of MON_FIRST) groups.set(week[d], [...(groups.get(week[d]) ?? []), d]);
    const lines = [...groups].map(([words, days]) => ({ days: daysWords(days, names), words }));
    return [...lines.filter((l) => l.words !== 'Closed'), ...lines.filter((l) => l.words === 'Closed')];
  }

  /** One line for a list: "Open Mon to Fri 7am to 3pm; Sat and Sun 8am to 2pm". */
  function hoursShort(place) {
    const hours = (place.hours ?? '').trim();
    if (!hours) return undefined;
    if (!/\d/.test(hours)) return /^see timetable$/i.test(hours) ? undefined : hours;
    const lines = hoursLines(hours, SHORT)?.filter((l) => l.words !== 'Closed');
    if (!lines?.length || lines.length > 3) return undefined;
    return `Open ${lines.map((l) => `${l.days === 'Every day' ? 'every day' : l.days} ${l.words}`).join('; ')}`;
  }

  /** The venue's own changed days in the next 30: [{ label, words }]. */
  function holidayLines(place) {
    const until = h.addDays(today, 30);
    const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s ?? '');
    const out = [];
    for (const [key, value] of Object.entries(place.special_hours ?? {})) {
      const [from, to = from] = key.split('/');
      if (!isDate(from) || !isDate(to) || to < today || from > until) continue;
      const words = /^closed$/i.test(String(value).trim()) ? 'Closed' : h.hoursWords(value);
      if (!words) continue;
      out.push({ from, label: from === to ? h.dayAndDate(from) : h.dateSpan(from, to), words });
    }
    return out.sort((a, b) => a.from.localeCompare(b.from));
  }

  /** schema.org opening hours, from the days that have a real finish time. */
  function hoursSpec(hours) {
    if (!hours || !/\d/.test(hours)) return [];
    const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const hhmm = (mins) => `${String(Math.floor((mins % 1440) / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
    const spec = [];
    for (const part of hours.split(';')) {
      const m = /^\s*([A-Za-z]+)(?:\s*[-–]\s*([A-Za-z]+))?\s+(.+)$/.exec(part);
      const days = m ? h.daysOf(m[1], m[2]) : undefined;
      if (!days || /^closed$/i.test(m[3].trim())) continue;
      for (const range of m[3].split('&')) {
        const [a, b] = range.trim().split(/[-–]/);
        const opens = a ? h.minutesOf(a) : undefined;
        const closes = b ? h.minutesOf(b) : undefined;
        if (opens === undefined || closes === undefined) continue;
        spec.push({ '@type': 'OpeningHoursSpecification', dayOfWeek: days.map((d) => DAY[d]), opens: hhmm(opens), closes: hhmm(closes) });
      }
    }
    return spec;
  }

  // ---------------------------------------------------------------- words about a place

  const whatOf = (place) => place.cuisine ?? place.kind ?? ONE_OF[place.category];
  const priceOf = (place) => (place.price_level >= 1 && place.price_level <= 4 ? '$'.repeat(place.price_level) : undefined);
  const whereOf = (place) => h.whereOf(place, data.areas);
  /** "Modern Australian · $$$$ · Hastings St, Noosa Heads" */
  function metaOf(place) {
    const price = priceOf(place);
    return [
      whatOf(place) ? esc(whatOf(place)) : '',
      price ? `<span title="${esc(PRICE_WORDS[place.price_level])}">${price}<span class="sr"> (${esc(PRICE_WORDS[place.price_level])})</span></span>` : '',
      esc(whereOf(place)),
    ]
      .filter(Boolean)
      .join(' · ');
  }
  /** A place's name as a link: to its page here, else to its own website. */
  function nameLink(place) {
    const path = pathOf(place);
    if (path) return `<a href="${path}">${esc(place.name)}</a>`;
    const site = safeUrl(place.website);
    return site ? `<a href="${esc(h.venueLink(site, place.id, CAMPAIGN))}" rel="noopener">${esc(place.name)}</a>` : esc(place.name);
  }
  const names = (rows) => rows.map(nameLink).join(', '); // no "and": it would stay English in every other language

  /** What a list's filters can ask of a place, as short words. */
  function traits(place) {
    const tags = place.tags ?? [];
    return [
      place.category,
      priceOf(place) ? `p${place.price_level}` : '',
      tags.includes('water-view') ? 'water' : '',
      tags.includes('dogs') ? 'dogs' : '',
      tags.includes('family') || tags.includes('kids') ? 'kids' : '',
      tags.includes('adventure') ? 'adventure' : '',
      INDOORS.test(place.kind ?? '') ? 'rain' : '',
      safeUrl(place.booking_url) ? 'book' : '',
      ...['breakfast', 'lunch', 'dinner'].filter((meal) => place.meal_times?.[meal]),
    ]
      .filter(Boolean)
      .join(' ');
  }
  /** Chips over a list, each group [name, [[trait, words], ...]]. Hidden until js/noosa.js is there to run them. */
  const filters = (groups) => `  <div class="filters" role="group" aria-label="Narrow the list" hidden>
${groups
  .map(
    ([group, chips]) => `    <div class="f-g">${chips
      .map(([trait, words, said]) => `<button type="button" class="f" data-g="${group || trait}" data-f="${trait}" aria-pressed="false"${said ? ` aria-label="${esc(said)}"` : ''}>${esc(words)}</button>`)
      .join('')}</div>`,
  )
  .join('\n')}
    <p class="f-r"><span class="f-said" role="status"></span><button type="button" class="f-clear" hidden>Clear</button></p>
    <p class="none f-none" hidden>Nothing fits all of those. Take one off and try again.</p>
  </div>`;
  /** What sits over a list: the Photos / List switch, and its filters where it has any (behind one button on a phone). */
  const tools = (chips = '') => `<div class="tools${chips ? ' has-f' : ''}">
${viewSwitch}${chips ? `\n<button type="button" class="f f-more" aria-expanded="false" hidden>Filters</button>\n${chips}` : ''}
</div>`;
  /** A place as a photo tile; `full` adds its street and town, and a button to save it. */
  function placeTile(place, full = false) {
    const photo = h.photoFor(place);
    const hours = h.weekOf(place);
    if (!photo) {
      return `      <li data-id="${esc(place.id)}"><span class="ph-w">${h.googleTile(place, 'gp-t')}</span>
        <h3>${nameLink(place)}</h3>
        <p class="where">${esc([whatOf(place), priceOf(place), whereOf(place)].filter(Boolean).join(' · '))}</p>${hours ? `\n        ${h.openLine(hours)}` : ''}</li>`;
    }
    return `      <li${full ? ` data-id="${esc(place.id)}"` : ''}><span class="ph-w"><img src="${esc(photo.small.replace('/copies/200/', `/copies/${photo.most}/`))}" alt="${esc(photo.alt)}" width="400" height="300" loading="lazy" decoding="async"${photo.position ? ` style="object-position: ${esc(photo.position)}"` : ''}></span>
        <h3>${nameLink(place)}</h3>
        <p class="where">${esc([whatOf(place), priceOf(place), full ? whereOf(place) : ''].filter(Boolean).join(' · '))}</p>${hours ? `\n        ${h.openLine(hours)}` : ''}${photo.credit ? `\n        <p class="credit">${esc(photo.credit)}</p>` : ''}</li>`;
  }

  /** One place in a list. `tag` is a small label after the name, `hours` adds its hours line. */
  function placeRow(place, { tag, hours = false, quiet = false, more, extra = false } = {}) {
    const photo = pages.has(place.id) ? h.photoFor(place) : undefined;
    const google = !photo && h.googleOf(place);
    const open = hours ? hoursShort(place) : undefined;
    const book = hours ? safeUrl(place.booking_url) : undefined;
    const facts = [open ? esc(open) : '', book ? `<a href="${esc(book)}" rel="noopener" data-book="${esc(place.id)}"${EAT.includes(place.category) ? '>Book a table' : ' data-tour>Book online'}</a>` : ''].filter(Boolean);
    return `      <li class="pl${photo || google ? '' : ' nopic'}${extra ? ' x' : ''}" data-id="${esc(place.id)}" data-t="${traits(place)}">
        <div class="what">
          <h3>${nameLink(place)}${tag ? ` <span class="tag${quiet ? ' quiet' : ''}">${esc(tag)}</span>` : ''}</h3>
          <p class="where">${metaOf(place)}</p>${hours && h.weekOf(place) ? `\n          ${h.openLine(h.weekOf(place))}` : ''}${place.blurb ? `\n          <p class="blurb">${esc(place.blurb)}</p>` : ''}${facts.length ? `\n          <p class="hours">${facts.join(' <span class="kind" aria-hidden="true">·</span> ')}</p>` : ''}${more ? `\n          <p class="say">${esc(more)}</p>` : ''}${photo?.credit ? `\n          <p class="credit">${esc(photo.credit)}</p>` : ''}
        </div>${
          photo
            ? `\n        <img class="thumb" src="${esc(photo.small.replace('/copies/200/', `/copies/${photo.most}/`))}" alt="${esc(photo.alt)}" width="400" height="300" loading="lazy" decoding="async"${photo.position ? ` style="object-position: ${esc(photo.position)}"` : ''}>`
            : google
              ? `\n        ${h.googleTile(place, 'thumb')}`
              : ''
        }
      </li>`;
  }
  const placeCard = (rows, options) => `    <ul class="card pics">\n${rows.map((p) => placeRow(p, typeof options === 'function' ? options(p) : options)).join('\n')}\n    </ul>`;
  /** The Photos / List switch. It only shows with scripts on, and one pick holds for every list on the site. */
  const viewSwitch = `<div class="view" id="view" role="group" aria-label="How the places show" hidden><button type="button" value="photos" aria-pressed="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/></svg>Photos</button><button type="button" value="list" aria-pressed="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M8.5 6.5H20M8.5 12H20M8.5 17.5H20M4.2 6.5h.01M4.2 12h.01M4.2 17.5h.01"/></svg>List</button></div>
${VIEW_SCRIPT}`;
  const jump = (links) => `  <ul class="jump" aria-label="On this page">\n${links.map(([name, id]) => `    <li><a href="#${id}">${esc(name)}</a></li>`).join('\n')}\n  </ul>`;
  const section = (id, heading, inner, count, short) => `  <section id="${id}"${short ? ` data-toc="${esc(short)}"` : ''} aria-labelledby="h-${id}">
    <h2 id="h-${id}">${esc(heading)}</h2>${count ? `\n    <p class="count">${esc(count)}</p>` : ''}
${inner}
  </section>`;
  const HOW = `  <section aria-labelledby="h-how">
    <h2 id="h-how">Where this comes from</h2>
    <p class="text">These are the Noosa App's own listings, picked by two locals. Hours and what a place offers come from its own website, or from Queensland Parks' and Noosa Council's pages for beaches, walks and parks, never from Google. Listings are free. <a href="/how-we-check/">How we check</a>.</p>
  </section>`;

  /** A page's list for search engines: the places on it that have a page of their own. */
  const itemList = (path, rows) => {
    const withPage = rows.filter((p) => paged.has(p.id));
    return {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      '@id': `${h.SITE}${path}#list`,
      numberOfItems: withPage.length,
      itemListElement: withPage.map((p, i) => ({ '@type': 'ListItem', position: i + 1, name: p.name, url: `${h.SITE}/places/${p.id}/` })),
    };
  };
  const ldScript = (ld) => `\n<script type="application/ld+json">\n${JSON.stringify(ld, null, 2).replace(/</g, '\\u003c')}\n</script>`;

  /** A whole page, through build-pages.mjs's own frame. */
  // A list page gives `head` and `intro` and gets the photo across the top, like the pages in
  // build-pages.mjs (its photo is in HERO there); a place's own page comes whole, in a plain column.
  const page = ({ path, title, description, name, crumbs = [], type = 'CollectionPage', head, intro = '', main, ld, script = '', css = '', rail = 'toc' }) =>
    head
      ? h.frame({
          path,
          title,
          description,
          name,
          crumbs,
          type,
          modified: today,
          built,
          css: CSS + css,
          hero: { photo: data.heroes.get(path), pills: head.back ? [h.backPill(...head.back)] : [], h1: head.h1, sub: head.sub },
          intro,
          rail,
          content: `${main}${ld ? ldScript(ld) : ''}`,
          script,
        })
      : h.frame({ path, title, description, name, crumbs, type, modified: today, built, wide: true, css: CSS, main: `${main}${ld ? ldScript(ld) : ''}` });

  const written = [];
  const put = (path, html) => {
    h.save(path, html, today);
    written.push(path);
  };

  // ---------------------------------------------------------------- where to eat

  function eatPage() {
    const path = '/where-to-eat/';
    const all = places.filter((p) => EAT.includes(p.category));
    const kindRank = (p) => EAT.indexOf(p.category);
    const areas = [...new Set(all.map((p) => p.area))].sort((a, b) => areaRank(a) - areaRank(b));
    const inArea = (id) => [...all.filter((p) => p.area === id)].sort((a, b) => Math.min(shows(b), 2) - Math.min(shows(a), 2) || kindRank(a) - kindRank(b) || (a.sort ?? 0) - (b.sort ?? 0));
    const n = (cat) => all.filter((p) => p.category === cat).length;
    const tagged = (tag) => pagesFirst(all.filter((p) => (p.tags ?? []).includes(tag)));
    const quick = [
      ['On the water', 'Places with a water view', tagged('water-view')],
      ['Breakfast', 'Places with their own breakfast hours', pagesFirst(all.filter((p) => p.meal_times?.breakfast))],
      ['Book online', 'Places that take bookings online', pagesFirst(all.filter((p) => safeUrl(p.booking_url)))],
      ['With the dog', 'Places that welcome dogs, in their own words', tagged('dogs')],
    ].filter(([, , rows]) => rows.length > 0);

    const head = { h1: `Where to eat in Noosa`, sub: `${n('restaurants')} restaurants, ${n('cafes')} cafes and ${n('bars')} bars and pubs, by area` };
    const intro = `${h.updatedLine(today)}
  <p class="lead">From Hastings Street to the hinterland pubs, picked by two locals, with each place's own hours. The $ signs are ours: $ is cheaper than most of its kind, $$$$ is top end.</p>

${tools(filters([
  ['', [['open', 'Open now'], ['water', 'Water view'], ['book', 'Book online'], ['dogs', 'With the dog']]],
  ['kind', [['restaurants', 'Restaurants'], ['cafes', 'Cafes'], ['bars', 'Bars and pubs']]],
  ['price', [1, 2, 3, 4].map((n) => [`p${n}`, '$'.repeat(n), `Price: ${PRICE_WORDS[n]}`])],
  ['meal', [['breakfast', 'Breakfast'], ['lunch', 'Lunch'], ['dinner', 'Dinner']]],
]))}

${jump(areas.map((id) => [areaName(id), `in-${id}`]))}`;

    const main = `${areas
  .map((id) => {
    const rows = inArea(id);
    return section(`in-${id}`, `Where to eat ${inWords(id)}`, placeCard(rows, { hours: true }), `${rows.length} ${rows.length === 1 ? 'place' : 'places'}`, areaName(id));
  })
  .join('\n\n')}

  <section id="quick" aria-labelledby="h-quick">
    <h2 id="h-quick">Quick answers</h2>
    <dl class="facts">
${quick.map(([dt, , rows]) => `      <div><dt>${esc(dt)}</dt><dd>${names(rows)}.</dd></div>`).join('\n')}
    </dl>
    <p class="text">Hours change over the holidays. Each place's page has its holiday hours where the venue has posted them, and <a href="/christmas-day/">what's open on Christmas Day</a> has its own page.</p>
  </section>

${HOW}

${h.appCard(
  'See what’s open right now',
  'The Noosa App puts the places that are open now first, shows what’s on tonight and books a table in a couple of taps. Free, no account.',
  'iPhone and iPad only for now. On Android, this page has the full list.',
)}`;

    put(
      path,
      page({
        path,
        title: 'Where to eat in Noosa: restaurants, cafes and bars',
        description: `${all.length} restaurants, cafes, bars and pubs from Hastings Street to the hinterland, each with its own opening hours, and booking links. From the Noosa App, a free local guide.`,
        name: 'Where to eat in Noosa',
        head,
        intro,
        main,
        ld: itemList(path, areas.flatMap(inArea)),
      }),
    );
  }

  // ---------------------------------------------------------------- beaches

  function beachesPage() {
    const path = '/beaches/';
    const all = places.filter((p) => p.category === 'beaches');
    const by = (patrol) => pagesFirst(all.filter((p) => p.patrol === patrol));
    const flagged = [...by('patrolled'), ...by('seasonal')];
    const rest = pagesFirst(all.filter((p) => p.patrol !== 'patrolled' && p.patrol !== 'seasonal'));
    const dogs = pagesFirst(all.filter((p) => (p.tags ?? []).includes('dogs') || /dog/i.test(p.kind ?? '')));
    const tagOf = (p) => (p.patrol ? { tag: SWIM_NOTES[p.patrol].title, quiet: p.patrol !== 'patrolled' } : {});
    const lead = [
      by('patrolled').length ? `${list(by('patrolled').map((p) => p.name))} ${by('patrolled').length === 1 ? 'is a patrolled beach' : 'are the patrolled beaches'}.` : '',
      by('seasonal').length ? `${list(by('seasonal').map((p) => p.name))} ${by('seasonal').length === 1 ? 'has' : 'have'} lifeguards in season only.` : '',
      rest.length ? `The other ${rest.length} here have no lifeguards.` : '',
    ]
      .filter(Boolean)
      .join(' ');

    const head = { back: ['Things to do in Noosa', '/things-to-do/'], h1: `Noosa's beaches`, sub: `${all.length} beaches and bays, patrolled ones first` };
    const intro = `${h.updatedLine(today)}
  <p class="lead">${esc(lead)}</p>
  <div class="note"><strong>Before you swim</strong>${SWIM_NOTES.patrolled.text} With no lifeguards on, swimming isn’t advised. <a href="${BEACHSAFE}" rel="noopener">Check today's conditions on Beachsafe</a>.</div>

${jump([['With lifeguards', 'patrolled'], ['No lifeguards', 'unpatrolled'], ...(dogs.length ? [['With the dog', 'dogs']] : [])])}

${tools()}`;

    const main = `${section('patrolled', 'Beaches with lifeguards', placeCard(flagged, tagOf), 'Swim between the red and yellow flags, while the lifeguards are on.', 'With lifeguards')}

${section('unpatrolled', 'Beaches and bays with no lifeguards', placeCard(rest, tagOf), 'For a walk, the view or the surf. Swimming isn’t advised.', 'No lifeguards')}
${
  dogs.length
    ? `
  <section id="dogs" data-toc="With the dog" aria-labelledby="h-dogs">
    <h2 id="h-dogs">Beaches with the dog</h2>
    <p class="text">${names(dogs)} ${dogs.length === 1 ? 'has a dog area' : 'have dog areas'} on Noosa Council's list. Each one's page says which part. Dogs aren't allowed in the national park or between the flags.</p>
  </section>
`
    : ''
}
${HOW}

${h.appCard(
  'Today’s tide, surf and water temperature',
  'The Noosa App shows the tide, the surf, the water temperature and the sunset for today beside every beach. Free, no account.',
  'iPhone and iPad only for now. On Android, this page has the full list.',
)}`;

    put(
      path,
      page({
        path,
        title: 'Noosa beaches: patrolled beaches, bays and dog areas',
        description: `${all.length} beaches and bays around Noosa, from Main Beach to Peregian and the national park. Which have lifeguards, what each is like and where dogs can go. From the Noosa App, picked by locals.`,
        name: "Noosa's beaches",
        crumbs: [['Things to do in Noosa', '/things-to-do/']],
        head,
        intro,
        main,
        ld: itemList(path, [...flagged, ...rest]),
      }),
    );
  }

  // ---------------------------------------------------------------- walks

  function walksPage() {
    const path = '/walks/';
    const all = places.filter((p) => p.category === 'walks');
    const areas = [...new Set(all.map((p) => p.area))].sort((a, b) => areaRank(a) - areaRank(b));
    const inArea = (id) => pagesFirst(all.filter((p) => p.area === id));

    const head = { back: ['Things to do in Noosa', '/things-to-do/'], h1: `Walks and lookouts in Noosa`, sub: `${all.length} walks, lookouts and bush tracks, by area` };
    const intro = `${h.updatedLine(today)}
  <p class="lead">From the Coastal Walk in Noosa National Park to the hinterland's summit climbs and the great walks that take days. Distances, times and track notes come from Queensland Parks' and Noosa Council's own pages.</p>
  <p class="lead">Queensland Parks closes tracks after heavy rain, so check its park alerts before a longer walk. Dogs aren't allowed in national parks.</p>

${jump(areas.map((id) => [areaName(id), `in-${id}`]))}

${tools()}`;

    const main = `${areas
  .map((id) => {
    const rows = inArea(id);
    return section(`in-${id}`, `Walks and lookouts ${inWords(id)}`, placeCard(rows, (p) => (p.kind && p.kind !== 'Walk' ? { tag: p.kind, quiet: true } : {})), `${rows.length} ${rows.length === 1 ? 'place' : 'places'}`, areaName(id));
  })
  .join('\n\n')}

${HOW}

${h.appCard(
  'The track on a map, in your pocket',
  'The Noosa App draws each walk’s track on the map, with the stops along it and today’s sunrise and sunset. Free, no account.',
  'iPhone and iPad only for now. On Android, this page has the full list.',
)}`;

    put(
      path,
      page({
        path,
        title: 'Noosa walks and lookouts: the Coastal Walk and more',
        description: `${all.length} walks, lookouts and bush tracks in and around Noosa, by area, from the Coastal Walk to Mount Tinbeerwah and the great walks. What each is like and where it starts. From the Noosa App.`,
        name: 'Walks and lookouts in Noosa',
        crumbs: [['Things to do in Noosa', '/things-to-do/']],
        head,
        intro,
        main,
        ld: itemList(path, areas.flatMap(inArea)),
      }),
    );
  }

  // ---------------------------------------------------------------- things to do

  function toDoPage() {
    const path = '/things-to-do/';
    const all = places.filter((p) => p.category === 'things-to-do' || p.category === 'whats-on');
    const groups = new Map(TO_DO.map((g) => [g.id, []]));
    for (const place of all) groups.get(TO_DO.find((g) => g.fits(place)).id).push(place);
    const shown = TO_DO_ORDER.map((id) => ({ ...TO_DO.find((g) => g.id === id), rows: pagesFirst(groups.get(id)) })).filter((g) => g.rows.length > 0);
    const flagsFirst = (p) => (p.patrol === 'patrolled' ? 0 : p.patrol === 'seasonal' ? 1 : 2);
    const beaches = pagesFirst(places.filter((p) => p.category === 'beaches')).sort((a, b) => flagsFirst(a) - flagsFirst(b));
    const walks = pagesFirst(places.filter((p) => p.category === 'walks'));
    const everything = places.filter((p) => !EAT.includes(p.category) && p.category !== 'stays');
    const tagged = (...tags) => pagesFirst(everything.filter((p) => tags.some((t) => (p.tags ?? []).includes(t))));
    const quick = [
      ['When it rains', pagesFirst(all.filter((p) => INDOORS.test(p.kind ?? '')))],
      ['With kids', tagged('family', 'kids')],
      ['For an adventure', tagged('adventure')],
      ['With the dog', tagged('dogs')],
    ].filter(([, rows]) => rows.length > 0);
    const fest = h.festivals(data.bigEvents, today, h.addDays(today, 6));
    const big = [...fest.on, ...fest.next].slice(0, 5);
    const bigLine = (e) => `      <li><strong><a href="/festivals/${esc(e.id)}/">${esc(e.name)}</a></strong>, ${esc(h.dateSpan(e.starts_on, e.ends_on))}.</li>`;
    const total = everything.length;

    // The short answer to "what should I do in Noosa?", ahead of the long list.
    const pick = (id, words) => `<a href="/places/${id}/">${words}</a>`;
    const first = ['coastal-walk', 'main-beach', 'noosa-ferry', 'eumundi-markets'].every((id) => pages.has(id))
      ? `  <p class="lead">First time here? Do the ${pick('coastal-walk', 'Coastal Walk')} through the national park, swim between the flags at ${pick('main-beach', 'Main Beach')}, take the ${pick('noosa-ferry', 'Noosa Ferry')} along the river, and get to ${pick('eumundi-markets', 'Eumundi Markets')} on a Wednesday or Saturday.</p>\n`
      : '';
    const head = { h1: `Things to do in Noosa`, sub: `${total} beaches, walks, tours and days out, picked by locals` };
    const intro = `${h.updatedLine(today)}
${first}  <p class="lead">The beaches and the national park, time on the river, tours and days out. Each one is checked against the operator's own website. For gigs, markets and trivia, see <a href="/whats-on/">what's on this week</a>.</p>

${tools(filters([['', [['open', 'Open now'], ['kids', 'With the kids'], ['rain', 'When it rains'], ['adventure', 'For an adventure'], ['dogs', 'With the dog'], ['book', 'Book online']]]]))}

${jump([['Beaches', 'beaches'], ['Walks and lookouts', 'walks'], ...shown.map((g) => [g.name, g.id]), ['Quick answers', 'quick']])}`;

    const main = `${section(
  'beaches',
  'Beaches',
  `${placeCard(beaches, (p) => ({ ...(p.patrol ? { tag: SWIM_NOTES[p.patrol].title, quiet: p.patrol !== 'patrolled' } : {}), extra: beaches.indexOf(p) >= 6 }))}
    <p class="more"><a href="/beaches/">All ${beaches.length} beaches, and which have lifeguards</a></p>`,
)}

${section(
  'walks',
  'Walks and lookouts',
  `${placeCard(walks, (p) => ({ extra: walks.indexOf(p) >= 6 }))}
    <p class="more"><a href="/walks/">All ${walks.length} walks and lookouts</a></p>`,
)}

${shown.map((g) => section(g.id, g.name, `${placeCard(g.rows, { hours: true })}${g.id === 'markets' ? `\n    <p class="more"><a href="/whats-on/markets/">Which markets are on this week</a></p>` : ''}`)).join('\n\n')}

  <section id="quick" aria-labelledby="h-quick">
    <h2 id="h-quick">Quick answers</h2>
    <dl class="facts">
${quick.map(([dt, rows]) => `      <div><dt>${esc(dt)}</dt><dd>${names(rows)}.</dd></div>`).join('\n')}
    </dl>
  </section>
${
  big.length
    ? `
  <section id="big" data-toc="Big events" aria-labelledby="h-big">
    <h2 id="h-big">Big events coming up</h2>
    <ul class="plain">
${big.map(bigLine).join('\n')}
    </ul>
  </section>
`
    : ''
}
${HOW}

${h.appCard(
  'What’s good right now',
  'The Noosa App reads the tide, the weather and the time of day, then puts what suits right now first. Add anything here to a plan for each day of your trip. Free, no account.',
  'iPhone and iPad only for now. On Android, this page has the full list.',
)}`;

    put(
      path,
      page({
        path,
        title: 'Things to do in Noosa: beaches, walks, tours and kids',
        description: `What to do in Noosa, picked by locals: ${total} beaches, walks, river trips, tours and days out, with kids or in the rain. From the Noosa App, a free local guide.`,
        name: 'Things to do in Noosa',
        head,
        intro,
        main,
        ld: itemList(path, [...beaches.slice(0, 5), ...walks.slice(0, 5), ...shown.flatMap((g) => g.rows)]),
      }),
    );
  }

  // ---------------------------------------------------------------- every place with a page

  const HUBS = {
    restaurants: ['Where to eat in Noosa', '/where-to-eat/'],
    cafes: ['Where to eat in Noosa', '/where-to-eat/'],
    bars: ['Where to eat in Noosa', '/where-to-eat/'],
    beaches: ["Noosa's beaches", '/beaches/'],
    walks: ['Walks and lookouts in Noosa', '/walks/'],
    'things-to-do': ['Things to do in Noosa', '/things-to-do/'],
    'whats-on': ['Things to do in Noosa', '/things-to-do/'],
  };
  const INDEX = [
    ['restaurants', 'Restaurants'],
    ['cafes', 'Cafes'],
    ['bars', 'Bars and pubs'],
    ['beaches', 'Beaches'],
    ['walks', 'Walks and lookouts'],
    ['things-to-do', 'Things to do'],
    ['whats-on', 'Markets, theatres and the cinema'],
    ['stays', 'Places to stay'],
  ];

  function indexPage() {
    const path = '/places/';
    const groups = INDEX.map(([cat, heading]) => ({ cat, heading, rows: [...pictured.values()].filter((p) => p.category === cat).sort((a, b) => Number(pages.has(b.id)) - Number(pages.has(a.id)) || a.name.localeCompare(b.name)) })).filter((g) => g.rows.length > 0);
    const head = { h1: `Places in the Noosa App`, sub: `${pictured.size} places with a page of their own` };
    const intro = `${h.updatedLine(today)}
  <p class="lead">Every place here has its own page with photos, opening hours where it has them, what's on there and how to get there. For the lists by what you feel like, start with <a href="/things-to-do/">things to do</a>, <a href="/where-to-eat/">where to eat</a>, <a href="/beaches/">beaches</a> or <a href="/walks/">walks</a>.</p>

  <div class="find-row">
  <label class="find"><span class="sr">Find a place by name, street or town</span><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"></circle><path d="M16 16l4 4"></path></svg><input id="find" type="search" placeholder="Find a place" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"></label>
  ${viewSwitch}
  </div>
  <p class="count" id="find-none" role="status" hidden>Nothing by that name. Try a shorter word, or the street.</p>

${jump(groups.map((g) => [g.heading, g.cat]))}`;

    const main = `${groups
  .map((g) =>
    section(
      g.cat,
      g.heading,
      `    <ul class="tl pv">\n${g.rows.map((p) => placeTile(p, true)).join('\n')}\n    </ul>`,
    ),
  )
  .join('\n\n')}

${HOW}`;
    put(
      path,
      page({
        path,
        title: 'Places in Noosa: every beach, walk, cafe and tour',
        description: `${pictured.size} places in and around Noosa with a page of their own: photos, opening hours, what's on there and how to get there. From the Noosa App, picked by locals.`,
        name: 'Places in the Noosa App',
        head,
        intro,
        main,
        ld: itemList(path, groups.flatMap((g) => g.rows)),
        script: FIND_SCRIPT,
      }),
    );
  }

  // ---------------------------------------------------------------- one place

  function placePage(place) {
    const path = `/places/${place.id}/`;
    const url = `${h.SITE}${path}`;
    const where = whereOf(place);
    const eat = EAT.includes(place.category);
    const hub = HUBS[place.category];
    const site = safeUrl(place.website);
    const book = safeUrl(place.booking_url);
    const phone = /^[\d +()-]{8,}$/.test(place.phone ?? '') ? place.phone.trim() : undefined;
    const price = priceOf(place);

    // Up to three photos: its own order, with one of the place itself when the first three are all plates.
    const mine = photosOf(place);
    const venue = (p) => !Array.isArray(p.shows) || p.shows.length === 0 || p.shows.some((s) => ['outside', 'room', 'view', 'music', 'activity'].includes(s));
    const picked = mine.slice(0, 3);
    if (mine.length > 3 && !picked.some(venue)) {
      const better = mine.slice(3).find(venue);
      if (better) picked[2] = better;
    }
    const pct = (n) => `${Math.round(Math.min(1, Math.max(0, Number(n))) * 100)}%`;
    const figure = (p, i) => {
      const size = p.sizes.includes(400) ? 400 : 300;
      const src = p.url.replace(h.PHOTOS, `${h.PHOTOS}copies/${size}/`);
      const words = String(p.caption ?? '').trim();
      // A free photo's credit links to the photo and its licence, as the licence asks (scripts/free-photos.mjs).
      const credit = p.source ? `<a href="${esc(p.source)}" rel="noopener">Photo: ${esc(p.by)}</a>, <a href="${esc(p.licenceUrl)}" rel="license noopener">${esc(p.licence)}</a>, cropped` : esc(creditWords(p.credit) ?? '');
      const caption = [esc(p.pictured ? `Pictured: ${words}` : words), credit].filter(Boolean).join(' · ');
      const focus = p.focus && Number.isFinite(Number(p.focus.x)) && Number.isFinite(Number(p.focus.y)) ? ` style="object-position: ${pct(p.focus.x)} ${pct(p.focus.y)}"` : '';
      const rest = `alt="${esc(String(p.caption ?? '').trim() || place.name)}" width="400" height="300"${i === 0 ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async"${focus}`;
      const big = picked.length < 3 && h.pageShot(p, picked.length, rest);
      return `    <figure>${big || `<img src="${esc(src)}" ${rest}>`}${caption ? `<figcaption>${caption}</figcaption>` : ''}</figure>`;
    };
    // Every photo we hold of it, for the full-screen look (js/photos.js): the biggest small copy of each,
    // which the build always keeps (scripts/own-photos.mjs), or the whole picture of a gallery's art.
    const all = [...picked, ...mine.filter((p) => !picked.includes(p))].map((p) => ({
      u: p.whole ?? h.pageFile(p) ?? p.url.replace(h.PHOTOS, `img/photos/${Math.max(...p.sizes)}/`),
      a: String(p.caption ?? '').trim() || undefined,
      c: [`${p.pictured ? 'Pictured: ' : ''}${String(p.caption ?? '').trim()}`, creditWords(p.credit)].filter(Boolean).join(' · ') || undefined,
    }));
    // None of ours: Google's, asked for by the visitor's browser (js/google-photos.js).
    const google = picked.length === 0 && h.googleOf(place);
    const gallery = google ? `  <div class="gallery one gp-top"><figure>${h.googleTile(place, 'gp-b')}</figure></div>` : picked.length === 0 ? '' : `  <div class="gallery${picked.length === 1 ? oneClass(picked[0]) : picked.length === 2 ? ' two' : ''}" id="top-photo" data-shots="js/photos.js?v=${h.version('js/photos.js')}" data-name="${esc(place.name)}" data-all="${esc(JSON.stringify(all))}">\n${picked.map(figure).join('\n')}\n  </div>`;

    const alone = Boolean(google) || picked.length === 1;

    const chips = [
      (place.tags ?? []).includes('water-view') ? 'Water view' : '',
      (place.tags ?? []).includes('dogs') ? 'Dog friendly' : '',
      (place.tags ?? []).some((t) => t === 'family' || t === 'kids') ? 'Good with kids' : '',
      place.patrol ? SWIM_NOTES[place.patrol].title : '',
    ].filter(Boolean);

    // The facts, each only when we hold it.
    const facts = [];
    const fact = (dt, dd) => facts.push(`      <div><dt>${esc(dt)}</dt><dd>${dd}</dd></div>`);
    const hours = (place.hours ?? '').trim();
    const week = hoursLines(hours);
    const byDay = weekWords(hours);
    if (week && byDay) fact('Open', week.length === 1 && week[0].days === 'Every day' ? `Every day: ${esc(week[0].words)}` : `<span class="wk">${MON_FIRST.map((d) => `<span data-d="${d}"${byDay[d] === 'Closed' ? ' class="shut"' : ''}><span>${LONG[d]}</span> <span>${esc(byDay[d])}</span></span>`).join('')}</span>`);
    else if (place.id === FERRY && ferryTimes()) fact('Times', `<a href="/ferry-times/">Today’s ferry times</a>`);
    else if (/^see timetable$/i.test(hours)) fact('Times', site ? `<a href="${esc(h.venueLink(site, place.id, CAMPAIGN))}" rel="noopener">See their timetable</a>` : 'See their timetable');
    else if (hours && !/\d/.test(hours)) fact('Open', esc(hours));
    const holidays = holidayLines(place);
    if (holidays.length) fact('Holiday hours', holidays.map((l) => `${esc(l.label)}: ${esc(l.words === 'Closed' ? 'closed' : l.words)}`).join('<br>'));
    for (const [meal, label] of [['kitchen', 'Kitchen'], ['breakfast', 'Breakfast'], ['lunch', 'Lunch'], ['dinner', 'Dinner']]) {
      const lines = hoursLines(place.meal_times?.[meal])?.filter((l) => l.words !== 'Closed');
      if (lines?.length) fact(label, lines.map((l) => `${esc(l.days)}: ${esc(l.words)}`).join('<br>'));
    }
    // The button above does the booking; this is only for what they say about it.
    if (book) {
      const say = [place.booking_note, place.books_out && phone ? 'Nothing free? Call and ask about cancellations.' : ''].filter(Boolean).join(' ');
      if (say) fact('Bookings', esc(say));
    }
    else if (place.booking_note) fact('Bookings', esc(place.booking_note));
    if (phone) fact('Phone', `<a href="tel:${esc(phone.replace(/[^\d+]/g, ''))}">${esc(phone)}</a>`);
    if (price) fact('Price', `${price}, ${esc(PRICE_WORDS[place.price_level])} for ${eat ? 'a place of its kind' : 'its kind'}. Our own guide.`);
    if (place.best_time) fact('Best time', esc(place.best_time));
    if (place.conditions_hint) fact('Tip', esc(place.conditions_hint));
    if (site) fact('Website', `<a href="${esc(h.venueLink(site, place.id, CAMPAIGN))}" rel="noopener">${esc(new URL(site).hostname.replace(/^www\./, ''))}</a>`);
    const socials = Object.entries(place.socials ?? {})
      .filter(([kind, to]) => ['instagram', 'facebook', 'tiktok'].includes(kind) && safeUrl(to))
      .map(([kind, to]) => `<a href="${esc(to)}" rel="noopener">${kind === 'tiktok' ? 'TikTok' : h.upFirst(kind)}</a>`);
    if (socials.length) fact('Socials', socials.join(' · '));

    // Notes that keep people out of trouble, in the app's own words.
    const notes = [];
    if (place.patrol) {
      const note = SWIM_NOTES[place.patrol];
      notes.push(`  <div class="note"><strong>${note.title}</strong>${note.text}${place.category === 'beaches' ? ` <a href="${BEACHSAFE}" rel="noopener">Check conditions on Beachsafe</a>.` : ''}</div>`);
    }
    const permit = safeUrl(place.permit);
    if (permit) notes.push(`  <div class="note"><strong>Vehicle permit needed</strong>Queensland Parks requires a vehicle access permit to drive on the beach here. Check the beach conditions and tides before you go. <a href="${esc(permit)}" rel="noopener">Queensland's vehicle access permits</a>.</div>`);

    // The places this one leads to.
    const linked = [];
    const link = (id, label) => {
      const other = id && id !== place.id ? data.places.get(id) : undefined;
      if (other) linked.push(`      <li>${esc(label)}: <strong>${nameLink(other)}</strong>, ${esc(whereOf(other))}</li>`);
    };
    link(place.trail_place_id, 'Start of the trail');
    link(place.meet_place_id, 'Starts from');
    link(place.hire_place_id, 'Hire one here');
    const breaks = SURF_BREAKS.filter((b) => b.placeId === place.id);
    if (breaks.length) linked.push(`      <li>Surf here: ${list(breaks.map((b) => `<strong><a href="/surf/#${b.id}">${esc(b.name)}</a></strong>`))}, in the surf guide</li>`);

    // A walk's stops, in order.
    const stops = Array.isArray(place.stops) ? place.stops.filter((s) => s?.name) : [];
    const stopLine = (s) => {
      const other = s.placeId ? data.places.get(s.placeId) : undefined;
      return `      <li><strong>${other ? nameLink(other) : esc(s.name)}</strong>${s.blurb ? `. ${esc(s.blurb)}` : ''}</li>`;
    };

    // What's on here: the weekly ones still running, then dated ones in the next 30 days.
    const here = data.events.filter((e) => e.place_id === place.id);
    const next14 = Array.from({ length: 14 }, (_, i) => h.addDays(today, i));
    const weekly = here
      .filter((e) => !e.on_date && e.schedule && h.everyWeekWords(e))
      .filter((e) => next14.some((d) => h.listedOn(e, place, d).length > 0));
    const until = h.addDays(today, 30);
    const dated = here
      .filter((e) => e.on_date && e.on_date >= today && e.on_date <= until)
      .map((e) => ({ event: e, ranges: h.listedOn(e, place, e.on_date) }))
      .filter((r) => r.ranges.length > 0)
      .sort((a, b) => a.event.on_date.localeCompare(b.event.on_date) || a.ranges[0][0] - b.ranges[0][0]);
    const tix = (e) => {
      const to = safeUrl(e.tickets_url);
      return to ? ` <a href="${esc(to)}" rel="noopener">${esc(h.ticketWords(to))}</a>.` : '';
    };
    const onHere =
      weekly.length || dated.length
        ? `
  <section id="on" aria-labelledby="h-on">
    <h2 id="h-on">What's on at ${esc(place.name)}</h2>
    <ul class="plain">
${[
  ...weekly.map((e) => `      <li><strong>${esc(e.title)}</strong>. ${esc(h.everyWeekWords(e))}.${e.blurb ? ` ${esc(e.blurb)}` : ''}${tix(e)}</li>`),
  ...dated.map(({ event: e, ranges }) => `      <li><strong>${esc(e.title)}</strong>. <time datetime="${e.on_date}">${esc(h.dayAndDate(e.on_date))}</time>, ${esc(h.timesWords(e, ranges))}.${e.blurb ? ` ${esc(e.blurb)}` : ''}${tix(e)}</li>`),
].join('\n')}
    </ul>
    <p class="more"><a href="/whats-on/">Everything on in Noosa this week</a></p>
  </section>
`
        : '';

    // More like it, nearest first, and what else is round the corner.
    const group = (p) => (EAT.includes(p.category) ? 'eat' : p.category);
    const metres = (p) => {
      const rad = Math.PI / 180;
      const x = (Number(p.lng) - Number(place.lng)) * rad * Math.cos(Number(place.lat) * rad);
      const y = (Number(p.lat) - Number(place.lat)) * rad;
      return Math.hypot(x, y) * 6371000;
    };
    const farWords = (m) => (m < 975 ? `${Math.max(50, Math.round(m / 50) * 50)} m` : `${(m / 1000).toFixed(m < 9950 ? 1 : 0)} km`);
    const others = [...pages.values()].filter((p) => p.id !== place.id && Number.isFinite(metres(p))).sort((a, b) => metres(a) - metres(b));
    const near = others.filter((p) => group(p) === group(place)).slice(0, 4);
    const corner = others.filter((p) => group(p) !== group(place) && metres(p) <= 1200).slice(0, 4);
    const moreHeading = eat ? 'Close by, to eat and drink' : place.category === 'beaches' ? 'The nearest beaches' : place.category === 'walks' ? 'The nearest walks and lookouts' : place.category === 'stays' ? 'More places to stay' : 'More to do close by';

    const pin = Number.isFinite(Number(place.lat)) && Number.isFinite(Number(place.lng)) ? `${Number(place.lat).toFixed(6)},${Number(place.lng).toFixed(6)}` : undefined;
    const about = (place.description ?? '').trim() || (place.blurb ?? '').trim();

    const hoursNow = h.weekOf(place);
    const map = pin ? h.placeMap(place, { route: place.route }) : undefined;
    // Google's photos can't sit beside a map that isn't Google's, so with one up top the map is a link,
    // and the drawn one waits in case no photo comes.
    const ownMap = map
      ? `    <a class="pm" href="/map/?place=${place.id}" aria-label="${esc(place.name)} on the map">
      ${map.svg}
      <span class="pm-pin" style="left: ${(map.x * 100).toFixed(1)}%; top: ${(map.y * 100).toFixed(1)}%; --c: ${PIN[eat ? 'eat' : place.category] ?? PIN.eat}">${PIN_SVG}</span>
      <span class="pm-go">Open the map</span>
    </a>
    <p class="pm-o"><span>${esc(where)}</span> <a href="https://www.openstreetmap.org/copyright" rel="noopener">© OpenStreetMap contributors</a></p>`
      : `    <p class="pm-o"><span>${esc(where)}</span></p>`;
    const mapCard = google && map
      ? `    <p class="pm-o pm-link"><span>${esc(where)}</span> <a href="/map/?place=${place.id}">Find it on our map</a></p>
    <template id="own-map">
${ownMap}
    </template>`
      : ownMap;

    // What to do about it, the main one first: book where they take bookings, else add it to a day.
    const go = h.waysTo(place);
    const add = `href="/plan/" data-add="${esc(place.id)}" data-name="${esc(place.name)}"`;
    const tile = (attrs, name, words) => `<a class="act" ${attrs}>${ACT_ICONS[name]}<span>${words}</span></a>`;
    const goAttrs = go ? `href="${esc(go.google)}" data-apple="${esc(go.apple)}" data-go="${esc(place.name)}"${go.from ? ` data-from="${esc(go.from)}"` : ''} rel="noopener"` : '';
    const main1 = book
      ? `<a class="btn" href="${esc(book)}" rel="noopener" data-book="${esc(place.id)}"${eat ? '>Book a table' : ' data-tour>Book now'}</a>`
      : `<a class="btn" ${add}><span class="add-w">Add to plan</span></a>`;
    const tiles = [
      go ? tile(goAttrs, 'go', 'Directions') : '',
      book ? tile(add, 'add', '<span class="add-w">Add to plan</span>') : '',
      phone ? tile(`href="tel:${esc(phone.replace(/[^\d+]/g, ''))}"`, 'call', 'Call') : '',
      site ? tile(`href="${esc(h.venueLink(site, place.id, CAMPAIGN))}" rel="noopener"`, 'web', 'Website') : '',
    ].filter(Boolean);
    const acts = `  <div class="acts">${main1}${tiles.length ? `\n    <div class="act-r">${tiles.join('')}</div>` : ''}</div>`;
    // The free holiday bus, while it runs.
    const bus = h.BUS.from <= today && today <= h.BUS.to && h.onBusLoop(place) ? `\n    <p class="bus"><a href="/free-holiday-bus/">The free holiday bus passes by</a></p>` : '';
    // By the car parks that go early, as in the app.
    const fills = PARKING.near.find((n) => n.places.includes(place.id));
    const parking = fills ? `\n    <p class="bus">${esc(fills.text)} <a href="/parking/">Where to park</a></p>` : '';
    // What can be ordered ahead from their own shop.
    const shop = h.ORDER[place.id];
    const packs = shop?.packs.filter((p) => !p.until || today <= p.until) ?? [];
    const order = packs.length
      ? `
    <div class="order">
      <h2>Order ahead</h2>
      <p>${esc(shop.text)}</p>
      <ul>
${packs.map((p) => `        <li><a href="${esc(shop.all)}" rel="noopener" data-order="${esc(place.id)}" data-pack="${esc(p.id)}"><strong>${esc(p.name)}</strong><span>${esc(p.line)}</span></a></li>`).join('\n')}
      </ul>
    </div>`
      : '';
    // What's on here today, or tomorrow should the page be a day old: js/noosa.js shows the one that's on, or next.
    const soon = [today, h.addDays(today, 1)].flatMap((d) => here.flatMap((e) => h.listedOn(e, place, d).map(([s, t]) => [d, s, t, e.title, e.ends_estimated ? 1 : 0])));
    const onNow = soon.length ? `\n      <p class="here" data-on="${esc(JSON.stringify(soon))}" hidden></p>` : '';

    // The day this very place was last read against its own page (places.checked_on), never the day the page
    // was built. Without one the foot says when the page last changed, as before. "Something changed?" is an
    // email to us with the place already in it, as in the app (somethingChangedUrl in its src/lib/links.ts).
    const checked = /^\d{4}-\d\d-\d\d$/.test(place.checked_on ?? '') && place.checked_on <= today ? h.fullDate(place.checked_on).replace(/^\w+ /, '') : undefined;
    const changed = `mailto:noosaapp@gmail.com?subject=${encodeURIComponent(`Something changed at ${place.name}`)}&body=${encodeURIComponent(`\n\n\n${place.name} (${place.id})`)}`;

    const main = `  <a class="back" href="${hub ? hub[1] : '/places/'}">‹ ${esc(hub ? hub[0] : 'Places in the Noosa App')}</a>
  <div class="pp-h">
    <div>
      <h1>${esc(place.name)}</h1>
      <p class="meta">${metaOf(place)}</p>${hoursNow ? `\n      ${h.openLine(hoursNow)}` : ''}${onNow}
    </div>
    <button type="button" class="sv wide" data-save="${esc(place.id)}" data-name="${esc(place.name)}" hidden><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4.2L6 20V5a1 1 0 0 1 1-1z"/></svg><span class="sv-w">Save</span></button>
  </div>
${alone ? '' : `\n${gallery}`}
  <div class="pp"${IN_PARKS.includes(place.category) ? ` data-parks="js/park-alerts.js?v=${h.version('js/park-alerts.js')}" data-place="${esc(place.id)}"` : ''}>
  <div class="pp-a">${alone ? `\n${gallery}` : ''}${chips.length ? `\n  <p class="chips">${chips.map((c) => `<span class="tag">${esc(c)}</span>`).join('')}</p>` : ''}${about ? `\n  <p class="about">${esc(about)}</p>` : ''}${notes.length ? `\n${notes.join('\n')}` : ''}
  </div>
  <aside class="pp-s" id="know" aria-label="Good to know">
${acts}
${mapCard}${bus}${parking}${order}${
      facts.length
        ? `
    <dl class="facts">
${facts.join('\n')}
    </dl>`
        : ''
    }
  </aside>
  <div class="pp-b">${
  linked.length
    ? `
  <section id="with" aria-labelledby="h-with">
    <h2 id="h-with">Goes with</h2>
    <ul class="plain">
${linked.join('\n')}
    </ul>
  </section>
`
    : ''
}${
      stops.length
        ? `
  <section id="stops" aria-labelledby="h-stops">
    <h2 id="h-stops">Along the way</h2>
    <ol class="steps">
${stops.map(stopLine).join('\n')}
    </ol>
  </section>
`
        : ''
    }${onHere}${
  near.length
    ? `
  <section id="more" aria-labelledby="h-more">
    <h2 id="h-more">${esc(moreHeading)}</h2>
    <ul class="tl">
${near.map(placeTile).join('\n')}
    </ul>
    <p class="text pp-n">${corner.length ? `Also round the corner: ${corner.map((p) => `${nameLink(p)} (${farWords(metres(p))})`).join(', ')}. ` : ''}${hub ? `See <a href="${hub[1]}">${esc(hub[0].replace(/^Where/, 'where').replace(/^Things/, 'things').replace(/^Walks/, 'walks').replace(/^Noosa's/, "all of Noosa's"))}</a>.` : ''}</p>
  </section>
`
    : ''
}
  </div>
  </div>
${h.appCard(
  `${esc(place.name)} in the Noosa App`,
  eat ? 'See what’s on tonight and how far it is from you, then add it to a plan for your day. Free, no account.' : 'See it with today’s tide, weather and sunset, and add it to a plan for your day. Free, no account.',
  'iPhone and iPad only for now.',
)}
  <p class="pp-u">${checked ? `Checked ${esc(checked)}` : `Updated <time datetime="${today}">${esc(h.fullDate(today))}</time>`}. <a href="${esc(changed)}">Something changed?</a></p>${
      ['walks', 'beaches'].includes(place.category)
        ? ''
        : `\n  <p class="pp-u biz">Is this your business? <a href="/business/?place=${place.id}&amp;name=${encodeURIComponent(place.name)}">Suggest an edit</a></p>`
    }`;

    const sameAs = [site, ...Object.values(place.socials ?? {}).map(safeUrl)].filter(Boolean);
    const spec = hoursSpec(hours);
    const ld = {
      '@context': 'https://schema.org',
      '@type': schemaType(place),
      '@id': `${url}#place`,
      name: place.name,
      description: about || undefined,
      url: site ?? url,
      mainEntityOfPage: `${url}#page`,
      // Not a photo that only shows the spot it's in.
      image: picked.every((p) => p.pictured) ? undefined : picked.filter((p) => !p.pictured).map((p) => p.url.replace(h.PHOTOS, `${h.PHOTOS}copies/${p.sizes.includes(400) ? 400 : 300}/`)),
      address: { '@type': 'PostalAddress', streetAddress: place.locality || undefined, addressLocality: areaName(place.area) || undefined, addressRegion: 'QLD', addressCountry: 'AU' },
      geo: pin ? { '@type': 'GeoCoordinates', latitude: Number(place.lat), longitude: Number(place.lng) } : undefined,
      telephone: phone,
      priceRange: eat || place.category === 'stays' ? price : undefined,
      servesCuisine: eat ? (place.cuisine ?? undefined) : undefined,
      acceptsReservations: eat && book ? book : undefined,
      openingHoursSpecification: spec.length ? spec : undefined,
      sameAs: sameAs.length ? sameAs : undefined,
    };

    const suffix = eat ? (book ? 'hours and bookings' : 'opening hours and what to know') : place.category === 'beaches' ? 'lifeguards and what to know' : place.category === 'walks' ? 'what to know before you go' : week ? 'hours and what to know' : 'what to know before you go';
    const short = (text, max) => {
      if (text.length <= max) return text;
      const cut = text.slice(0, max - 1);
      return h.cutTo(`${cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:.]$/, '')}…`, text);
    };
    put(
      path,
      page({
        path,
        // The frame adds " · Noosa App": keep the whole title inside what a search result shows.
        title: [`${place.name}, ${where}: ${suffix}`, `${place.name}, ${where}`, `${place.name}, ${areaName(place.area)}`].find((t) => t.length <= 58) ?? place.name,
        description: short(`${place.name}, ${where}. ${(place.blurb ?? '').trim() || about} ${[week ? 'opening hours' : '', picked.length ? 'photos' : ''].filter(Boolean).join(', ').replace(/^./, (c) => c.toUpperCase()) || 'What it is'} and how to get there, from the Noosa App.`.replace(/\s+/g, ' '), 160),
        name: place.name,
        crumbs: hub ? [hub] : [['Places in the Noosa App', '/places/']],
        type: 'WebPage',
        main,
        ld,
      }),
    );
  }

  // ---------------------------------------------------------------- ferry times

  // The Noosa Ferry's timetable, as the app keeps it in `places.timetable` (copied off the ferry's own
  // page by the app's scripts/ferry-timetable.mjs). The rules are the app's src/lib/ferry.ts: a date
  // their page lists has its own times, any other day the usual ones, and none on Christmas Day.
  const FERRY = 'noosa-ferry';
  function ferryTimes() {
    const ferry = data.places.get(FERRY);
    const t = ferry?.timetable;
    const runs = (day) => Array.isArray(day?.toHastings) && Array.isArray(day?.toTewantin);
    return ferry && ferry.published !== false && Array.isArray(t?.stops) && t.stops.length > 1 && runs(t.usual) ? { ferry, t } : undefined;
  }
  function ferryDay(t, date) {
    const listed = (t.days ?? []).find((d) => d.date === date && Array.isArray(d.toHastings) && Array.isArray(d.toTewantin));
    if (!listed && date.endsWith('-12-25')) return { toHastings: [], toTewantin: [], note: '', changed: true, closed: true };
    const day = listed ?? t.usual;
    return { ...day, changed: !!listed, closed: day.toHastings.length === 0 && day.toTewantin.length === 0 };
  }
  const HHMM = /^([01]?\d|2[0-3]):([0-5]\d)$/;
  const minsOf = (time) => {
    const m = HHMM.exec(time ?? '');
    return m ? Number(m[1]) * 60 + Number(m[2]) : undefined;
  };
  /** The minutes a ferry is at a stop one way, earliest first. */
  const callsAt = (day, stop, way) =>
    day[way]
      .map((run) => minsOf(Array.isArray(run) ? run[stop] : undefined))
      .filter((m) => m !== undefined)
      .sort((a, b) => a - b);

  /** What the trip planner and the ferry's estimated spot go by (js/ferry.js, and the big map): each stop, the line, and eight days of runs. */
  function ferryData(t) {
    const known = JSON.parse(readFileSync(new URL('./rides.json', import.meta.url), 'utf8')).ferry;
    const days = [];
    const on = {};
    for (let n = 0; n < 8; n++) {
      const date = h.addDays(today, n);
      const { toHastings, toTewantin } = ferryDay(t, date);
      const day = JSON.stringify({ toHastings, toTewantin });
      if (!days.includes(day)) days.push(day);
      on[date] = days.indexOf(day);
    }
    return { stops: t.stops.map((s) => [s.name, s.area, known.stops.find((k) => k.name === s.name)?.at ?? null]), line: known.line, days: days.map((d) => JSON.parse(d)), on };
  }

  function ferryPage() {
    const path = '/ferry-times/';
    const found = ferryTimes();
    if (!found) return false;
    const { ferry, t } = found;
    const last = t.stops.length - 1;
    const ends = { toHastings: t.stops[last].name, toTewantin: t.stops[0].area || t.stops[0].name };
    const site = safeUrl(t.source) ?? safeUrl(ferry.website);
    const theirs = site ? `<a href="${esc(site)}" rel="noopener">the ferry’s own timetable</a>` : 'the ferry’s own timetable';
    const stamp = (date, m) => `${date}T${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}+10:00`;

    // One way on one day: each stop with every time a ferry leaves it, then when it gets in.
    const wayCard = (day, date, way) => {
      const order = way === 'toHastings' ? t.stops.map((_, i) => i) : t.stops.map((_, i) => last - i);
      const rows = order
        .map((stop, at) => {
          const times = callsAt(day, stop, way);
          if (times.length === 0) return '';
          const end = at === order.length - 1;
          const s = t.stops[stop];
          return `      <li${end ? ' class="arr"' : ''}>
        <span class="ft-s">${end ? '<span class="kind">Gets to</span> ' : ''}${esc(s.name)}${s.area && s.area !== s.name ? ` <small>${esc(s.area)}</small>` : ''}</span>
        <span class="times">${times.map((m) => `<time datetime="${stamp(date, m)}" data-m="${m}">${esc(h.clock(m))}</time>`).join(' ')}</span>
      </li>`;
        })
        .filter(Boolean);
      return rows.length ? `    <h3 class="way-h">Towards ${esc(ends[way])}</h3>\n    <ul class="ft">\n${rows.join('\n')}\n    </ul>` : '';
    };
    const dayBlock = (id, date, short) => {
      const day = ferryDay(t, date);
      const said = (day.note ?? '').trim();
      const body = day.closed
        ? `    <p class="text">No ferries on ${esc(h.dayAndDate(date))}.${said ? ` The ferry’s page says: “${esc(said)}”` : ''}</p>`
        : `    <p class="count">${
            day.changed
              ? `The ferry’s own times for this date.${said ? ` ${esc(said)}` : ''}`
              : 'The ferry’s usual times. It adds runs on busy days and drops them in rough weather, so check its page before you head down.'
          }</p>
    <p class="count ft-now" hidden>The next ferry from each stop is marked. The ones before it have gone.</p>
${wayCard(day, date, 'toHastings')}
${wayCard(day, date, 'toTewantin')}`;
      return `  <section id="${id}" data-toc="${short}" data-day="${date}" aria-labelledby="h-${id}">
    <h2 id="h-${id}">${esc(h.dayAndDate(date))}</h2>
${body}
  </section>`;
    };

    // The days after tomorrow, in a line each.
    const ahead = [2, 3, 4, 5, 6].map((n) => {
      const date = h.addDays(today, n);
      const day = ferryDay(t, date);
      const first = callsAt(day, 0, 'toHastings')[0];
      const back = callsAt(day, last, 'toTewantin').at(-1);
      const words = day.closed
        ? 'No ferries.'
        : [
            first !== undefined ? `First ferry from ${esc(t.stops[0].name)} at ${esc(h.clock(first))}` : '',
            back !== undefined ? `${first !== undefined ? 'last' : 'Last'} from ${esc(t.stops[last].name)} at ${esc(h.clock(back))}` : '',
          ]
            .filter(Boolean)
            .join(', ') + `. ${day.changed ? 'Its own times for the day.' : 'Usual times.'}`;
      return `      <div><dt><time datetime="${date}">${esc(h.dayAndDate(date))}</time></dt><dd>${words}</dd></div>`;
    });

    const checked = /^\d{4}-\d{2}-\d{2}$/.test(t.checked ?? '') ? t.checked : undefined;
    const stale = checked ? h.addDays(checked, 14) < today : true;
    const fares = (t.fares ?? []).filter((f) => typeof f === 'string' && f.trim());
    const about = pathOf(ferry) ? `<a href="${pathOf(ferry)}">${esc(ferry.name)}</a>` : esc(ferry.name);

    // The route and its stops, small, above the times (Sam, 2 Jan 2027). A tap opens the big map on the
    // ferry. A stop whose spot we don't know is left off, as it is there (see map-page.mjs).
    const known = JSON.parse(readFileSync(new URL('./rides.json', import.meta.url), 'utf8')).ferry;
    const spots = t.stops.map((s) => ({ name: s.name, at: known.stops.find((k) => k.name === s.name)?.at })).filter((s) => s.at);
    const points = spots.map((s) => ({ lat: s.at[0], lng: s.at[1] }));
    const drawn = points.length > 1 ? h.placeMap(points[0], { w: 720, h: 290, route: [known.line], points, color: '#2F7488' }) : undefined;
    const pct = (n) => `${(n * 100).toFixed(1)}%`;
    const stopOptions = (on) => t.stops.map((s, i) => `<option value="${i}"${i === on ? ' selected' : ''} translate="no">${esc(s.name)}</option>`).join('');
    const routeMap = drawn
      ? `  <a class="pm fm" href="/map/?show=ferry" aria-describedby="route-map" data-frame="${drawn.frame.join()}">
    ${drawn.svg}
${spots.map((s, i) => `    <span class="fm-s" aria-hidden="true" style="left: ${pct(drawn.at[i][0])}; top: ${pct(drawn.at[i][1])}"><b>${i + 1}</b><i translate="no">${esc(s.name)}</i></span>`).join('\n')}
    <span class="pm-go">Open the map</span>
  </a>
  <p class="pm-o fm-o"><span id="route-map">The route and its stops</span> <a href="https://www.openstreetmap.org/copyright" rel="noopener">© OpenStreetMap contributors</a></p>
  <div class="fm-now" hidden>
    <h2>Where the ferry is now</h2>
    <ul></ul>
    <p>Our estimate from the timetable, not live tracking. It can run early or late.</p>
  </div>

`
      : '';
    // Only with a spot for every stop, and only once its script is there to answer (js/ferry.js).
    const trip = drawn && spots.length === t.stops.length
      ? `  <section class="trip" id="trip" aria-labelledby="h-trip" hidden>
    <h2 id="h-trip">Plan a ferry trip</h2>
    <div class="tr-f">
      <div class="tr-e"><span id="tr-from">From</span><select name="from" aria-labelledby="tr-from">${stopOptions(last)}</select></div>
      <button class="tr-swap" type="button" aria-label="Swap the two stops"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16M3.500 7.500L7 4l3.500 3.500M17 20V4M13.500 16.500L17 20l3.500-3.500"/></svg></button>
      <div class="tr-e"><span id="tr-to">To</span><select name="to" aria-labelledby="tr-to">${stopOptions(0)}</select></div>
    </div>
    <button class="tr-me" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11l18-8-8 18-2-8z"/></svg>Use my location</button>
    <p class="tr-note" role="status" hidden></p>
    <ol class="tr-out" aria-live="polite"></ol>
    <p class="tr-p">Your location stays in your browser. We never see it or keep it.</p>
  </section>

`
      : '';

    const head = { back: ['Things to do in Noosa', '/things-to-do/'], h1: 'Noosa Ferry times', sub: `Every stop from ${ends.toTewantin} to ${ends.toHastings}, today and tomorrow` };
    const intro = `${h.updatedLine(today)}
  <p class="lead">The Noosa Ferry runs along the river between ${esc(t.stops[0].name)} in ${esc(t.stops[0].area)} and ${esc(t.stops[last].name)} in ${esc(t.stops[last].area)}, with ${t.stops.length - 2} stops on the way. These times are from ${theirs}${checked ? `, checked ${esc(h.dayAndDate(checked))}` : ''}.${stale ? ' They may have changed since, so check its page before you go.' : ''}</p>

${routeMap}${trip}${jump([['Today', 'today'], ['Tomorrow', 'tomorrow'], ['The days after', 'ahead'], ...(fares.length ? [['Fares', 'fares']] : []), [`The ${t.stops.length} stops`, 'stops']])}`;

    const main = `${dayBlock('today', today, 'Today')}

${dayBlock('tomorrow', h.addDays(today, 1), 'Tomorrow')}

  <section id="ahead" aria-labelledby="h-ahead">
    <h2 id="h-ahead">The days after</h2>
    <dl class="facts ft-days">
${ahead.join('\n')}
    </dl>
  </section>
${
  fares.length
    ? `
  <section id="fares" data-toc="Fares" aria-labelledby="h-fares">
    <h2 id="h-fares">Fares and tickets</h2>
    <ul class="plain">
${fares.map((f) => `      <li>${esc(f)}</li>`).join('\n')}
    </ul>
    <p class="count">From the ferry’s page${checked ? `, as read on ${esc(h.dayAndDate(checked))}` : ''}.</p>
  </section>
`
    : ''
}
  <section id="stops" data-toc="The ${t.stops.length} stops" aria-labelledby="h-stops">
    <h2 id="h-stops">The ${t.stops.length} stops</h2>
    <p class="text">${t.stops.map((s) => `${esc(s.name)}${s.area && s.area !== s.name ? ` (${esc(s.area)})` : ''}`).join(', ')}</p>${ferry.description ? `\n    <p class="text">${esc(ferry.description)}</p>` : ''}
    <p class="text">More on the ${about}${site ? `, or see ${theirs}` : ''}.</p>
    <p class="acts"><a class="btn" href="/map/?show=ferry">See the stops on the map</a></p>
  </section>

${HOW}

${h.appCard(
  'The next ferry from your stop',
  'The Noosa App shows the next ferry from the stop you pick, and puts the right departure beside a ferry ride in your plan. Free, no account.',
  'iPhone and iPad only for now. On Android, this page has the times.',
  'plan',
)}`;

    put(
      path,
      page({
        path,
        title: 'Noosa Ferry times today: timetable, stops and fares',
        description: `Today's and tomorrow's Noosa Ferry times from every stop between ${ends.toTewantin} and ${ends.toHastings}, with fares and how to pay. From the ferry's own timetable, by the Noosa App.`,
        name: 'Noosa Ferry times',
        type: 'WebPage',
        crumbs: [['Things to do in Noosa', '/things-to-do/']],
        head,
        intro,
        main,
        script: `${FERRY_SCRIPT}${trip ? `<script type="application/json" id="ferry-data">${JSON.stringify(ferryData(t)).replace(/</g, '\\u003c')}</script>\n${h.jsTag('js/ferry-core.js')}${h.jsTag('js/ferry.js')}` : ''}`,
        css: FERRY_CSS,
      }),
    );
    return true;
  }

  // ---------------------------------------------------------------- with the dog

  /** What a place's own words say about dogs: the sentences of its description that name them. */
  const dogWords = (place) =>
    (place.description ?? '')
      .split(/(?<=[.!?])\s+/)
      .filter((sentence) => /\bdogs?\b/i.test(sentence))
      .join(' ');

  function dogsPage() {
    const path = '/dog-friendly/';
    // The app's own rule (its search): tagged from Noosa Council's dog areas page or the venue's own
    // words, and never a place whose words say no dogs.
    const all = pagesFirst(places.filter((p) => ((p.tags ?? []).includes('dogs') || /\bdog\b/i.test(p.kind ?? '')) && !/\bno dogs\b/i.test(`${p.blurb ?? ''} ${p.description ?? ''}`)));
    if (all.length < 3) return false;
    const groups = [
      ['beaches', 'Beaches with a dog area', 'Beaches', all.filter((p) => p.category === 'beaches'), 'From Noosa Council’s list of dog areas. Go by the signs at each beach access.'],
      ['eat', 'Eating and drinking with the dog', 'Eating and drinking', all.filter((p) => EAT.includes(p.category)), 'Each venue’s own word, so ask when you book.'],
      ['out', 'Out and about with the dog', 'Out and about', all.filter((p) => p.category !== 'beaches' && !EAT.includes(p.category)), ''],
    ].filter((g) => g[3].length > 0);
    const ferry = ferryTimes()?.ferry;
    const aboard = ferry && /dogs are welcome on board/i.test(ferry.description ?? '');

    const head = { back: ['Things to do in Noosa', '/things-to-do/'], h1: 'Noosa with the dog', sub: `${all.length} beaches, cafes and days out where dogs are welcome` };
    const intro = `${h.updatedLine(today)}
  <p class="lead">Where a dog is welcome around Noosa: the beaches with a dog area on Noosa Council’s list, and the venues, gardens and boats whose own words say yes.</p>
  <div class="note"><strong>Before you go</strong>Dogs aren’t allowed in the national park or between the flags on a patrolled beach. Dog areas start and stop at the signs, so check them at each beach access.</div>

${jump(groups.map((g) => [g[2], g[0]]))}

${tools()}`;

    const main = `${groups.map(([id, heading, short, rows, count]) => section(id, heading, placeCard(rows, (p) => ({ more: dogWords(p) || undefined })), count, short)).join('\n\n')}
${
  aboard
    ? `
  <section aria-labelledby="h-aboard">
    <h2 id="h-aboard">On the ferry</h2>
    <p class="text">Dogs are welcome on board the ${nameLink(ferry)}. <a href="/ferry-times/">Today’s ferry times</a>.</p>
  </section>
`
    : ''
}
${HOW}

${h.appCard(
  'Find it in the app',
  'Search dogs in the Noosa App for every dog friendly beach and venue, with each one on the map. Free, no account.',
  'iPhone and iPad only for now. On Android, this page has the full list.',
  'explore',
)}`;

    put(
      path,
      page({
        path,
        title: 'Dog friendly Noosa: beaches, cafes and days out',
        description: `${all.length} places around Noosa where dogs are welcome: the off-lead beach on the Spit, the beaches with a dog area on Noosa Council's list, and dog friendly venues. From the Noosa App, picked by locals.`,
        name: 'Noosa with the dog',
        crumbs: [['Things to do in Noosa', '/things-to-do/']],
        head,
        intro,
        main,
        ld: itemList(path, all),
      }),
    );
    return true;
  }

  // ---------------------------------------------------------------- write, and tidy away

  toDoPage();
  eatPage();
  beachesPage();
  walksPage();
  indexPage();
  // Two single-question pages. Each goes, with its line in the sitemap, if its facts ever do.
  for (const [path, wrote] of [['/ferry-times/', ferryPage()], ['/dog-friendly/', dogsPage()]]) if (!wrote) h.drop(path);
  for (const place of paged.values()) placePage(place);
  // A page for each area, with the kids, when it rains, sunset (scripts/pick-pages.mjs), and plan a day.
  const kit = { places, pages, EAT, INDOORS, SWIM_NOTES, AREA_ORDER, placeCard, tools, jump, section, HOW, itemList, page, put, nameLink, metaOf, pagesFirst, areaName, inWords };
  pickPages(ctx, h, kit);
  planPage(ctx, h, kit);
  if (!weekendPage(ctx, h, kit)) h.drop('/long-weekend/');
  if (!dayTripPage(ctx, h, kit)) h.drop('/day-trip/');

  // A place that's gone, or has lost its photos (and has nothing in What's on), loses its page and its line in the sitemap.
  const dir = new URL('places/', h.ROOT);
  const gone = existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory() && !paged.has(d.name)) : [];
  if (gone.length) {
    const sitemap = new URL('sitemap.xml', h.ROOT);
    let xml = readFileSync(sitemap, 'utf8');
    for (const d of gone) {
      rmSync(new URL(`${d.name}/`, dir), { recursive: true });
      xml = xml.replace(new RegExp(`^\\s*<url><loc>${h.SITE}/places/${d.name}/</loc>.*\\n`, 'm'), '');
    }
    writeFileSync(sitemap, xml);
  }

  return { ferry: { FERRY, ferryTimes, ferryDay, callsAt, ferryData }, pages: written.length, places: paged.size, removed: gone.map((d) => d.name) };
}
