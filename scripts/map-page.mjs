// The map (/map/), the saved list (/saved/) and the files they read. scripts/build-pages.mjs calls
// `mapPages` with what it has read from Supabase and its own helpers.
//
// It writes:
//   map/index.html    the map: a page around js/map.js, which draws it in the browser
//   map/places.json   every published place, with its week of hours, for the map, the saved list
//                     and the home page's "open now"; and what's on where, today and tomorrow
//   map/book.json     how each place takes bookings, and what can be ordered ahead (js/trip.js)
//   map/search.json   what search finds besides places: this week's listings, guides, festivals, pages
//   map/walks.json    the tracks of the walks (the app's `route` and `stops`)
//   map/rides.json    the Noosa Ferry's route, stops and times, and the free holiday bus's loop and
//                     stops while it's running or about to (from scripts/rides.json, which
//                     scripts/map/make-rides.py makes, and the timetable the app keeps)
//   map/parking.json  how full each car park gets by the hour, its limit and its spot, for js/parking.js
//                     (written by scripts/parking-page.mjs, whose page reads it too)
//   saved/index.html  the visitor's own list, kept in their browser, or one shared in a link
// The ground itself, map/noosa.json, is made by hand from OpenStreetMap's data (scripts/map/) and
// isn't touched by a build.
//
// Rules: the same as the lists' (scripts/answer-pages.mjs). A venue's "till late" has no finish of
// its own; the files mark it as such, with our guess beside it only so a page knows when to stop
// saying "Open now". No page ever shows the guess.
import { PARK_ICON } from './parking-page.mjs';
import { NYE, SHOWS } from './new-year.mjs';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const EAT = ['restaurants', 'cafes', 'bars'];
const LATE_DEFAULT = 22 * 60;
const SPECIAL_DAYS = 21;

/** The working-out of open and shut, as the browser reads it: used by every page with hours on it. */
export function openWeeks({ daysOf, minutesOf, addDays, today, ahead = SPECIAL_DAYS }) {
  function lateCloses(text) {
    const out = Array(7).fill(LATE_DEFAULT);
    for (const part of (text ?? '').split(';')) {
      const m = /^\s*([A-Za-z]+)(?:\s*[-–]\s*([A-Za-z]+))?\s+(\d{1,2}[:.]\d{2})\s*$/.exec(part);
      let mins = m ? minutesOf(m[3]) : undefined;
      if (mins === undefined) continue;
      if (mins < 360) mins += 1440;
      for (const d of daysOf(m[1], m[2]) ?? []) out[d] = mins;
    }
    return out;
  }
  /** One day's hours, "7:00-10:00 & 12:00-late", as [[420, 600], [720, 1320, 1]]. */
  function ranges(text, late) {
    if (/^closed$/i.test(text.trim())) return [];
    const out = [];
    for (const r of text.split('&')) {
      const [a, b] = r.trim().split(/[-–]/);
      const start = a ? minutesOf(a) : undefined;
      if (start === undefined) return undefined;
      if (/^late$/i.test((b ?? '').trim())) out.push([start, Math.max(late, start + 60), 1]);
      else {
        let end = b ? minutesOf(b) : undefined;
        if (end === undefined) return undefined;
        if (end <= start) end += 1440;
        out.push([start, end]);
      }
    }
    return out;
  }
  /** { week, special } for a place with opening hours of its own, or undefined. */
  return function weekOf(place) {
    const hours = (place.hours ?? '').trim();
    if (!/\d/.test(hours)) return undefined;
    const late = lateCloses(place.late_close);
    const week = Array.from({ length: 7 }, () => []);
    for (const part of hours.split(';')) {
      const m = /^\s*([A-Za-z]+)(?:\s*[-–]\s*([A-Za-z]+))?\s+(.+)$/.exec(part);
      const days = m ? daysOf(m[1], m[2]) : undefined;
      if (!days) return undefined;
      for (const d of days) {
        const day = ranges(m[3], late[d]);
        if (!day) return undefined;
        week[d] = day;
      }
    }
    // The venue's own changed days: a single date wins over a run of them.
    const special = {};
    const until = addDays(today, ahead);
    const entries = Object.entries(place.special_hours ?? {}).sort(([a], [b]) => Number(b.includes('/')) - Number(a.includes('/')));
    for (const [key, value] of entries) {
      const [from, to = from] = key.split('/');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) continue;
      for (let date = from < addDays(today, -1) ? addDays(today, -1) : from; date <= to && date <= until; date = addDays(date, 1)) {
        const day = ranges(String(value), late[new Date(`${date}T00:00:00Z`).getUTCDay()]);
        if (day) special[date] = day;
      }
    }
    return { week, special: Object.keys(special).length ? special : undefined };
  };
}

/** The open-now line as a page carries it: empty and hidden, for js/noosa.js to fill. */
export const openLine = (hours, tag = 'p') =>
  hours ? `<${tag} class="now" data-h='${JSON.stringify(hours.week)}'${hours.special ? ` data-x='${JSON.stringify(hours.special)}'` : ''} hidden></${tag}>` : '';

const CSS = `
  .mp { position: relative; }
  .mp-side { padding: 20px var(--gut) 14px; }
  .mp-side h1 { font-size: 30px; font-weight: 500; letter-spacing: -0.025em; line-height: 1.15; }
  .mp .find { max-width: none; margin-top: 14px; }
  .mp-chips { display: flex; flex-wrap: wrap; gap: 6px; margin: 12px 0 0; padding: 0; list-style: none; }
  .mp-chips button { position: relative; min-height: 38px; display: inline-flex; align-items: center; gap: 7px; padding: 0 13px; border: 1px solid var(--border); border-radius: 999px; background: var(--surface); color: var(--ink-soft); font: inherit; font-size: 14px; font-weight: 500; cursor: pointer; transition: background-color 0.2s ease, color 0.2s ease, border-color 0.2s ease, transform 0.4s cubic-bezier(0.3, 1.5, 0.5, 1); }
  .mp-chips button::after { content: ""; position: absolute; inset: -3px; }
  .mp-chips button:active { transform: scale(0.96); }
  .mp-chips button:hover { border-color: var(--ink); }
  .mp-chips button[aria-pressed="true"] { background: var(--ink); border-color: var(--ink); color: #fff; }
  .mp-chips s { width: 9px; height: 9px; border-radius: 9px; }
  .mp-count { margin: 12px 0 0; font-size: 13px; color: var(--muted); }
  .mp-list { display: none; }
  html:not(.js) .mp-chips, html:not(.js) .map, html:not(.js) .mp-count { display: none; }
  .map { position: relative; height: calc(100svh - var(--stick, 0px) - 40px); min-height: 380px; max-height: 1100px; overflow: hidden; background: #F1F4F1; cursor: grab; touch-action: none; -webkit-user-select: none; user-select: none; scroll-margin-top: var(--stick, 0px); overscroll-behavior: contain; }
  .map.drag { cursor: grabbing; }
  .map:focus-visible { outline-offset: -3px; border-radius: 0; }
  .map canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; opacity: 0; transition: opacity 0.5s ease; }
  .ready .map canvas { opacity: 1; }
  .pins { position: absolute; inset: 0; z-index: 1; overflow: hidden; pointer-events: none; }
  .pin { position: absolute; left: -19px; top: -44px; width: 38px; height: 46px; padding: 0; border: 0; background: none; color: var(--c); font: inherit; cursor: pointer; pointer-events: auto; will-change: transform; }
  .pin .drop { position: absolute; inset: 0; overflow: visible; }
  .pin .drop path { fill: #fff; stroke: var(--c); stroke-width: 2.4; transition: fill 0.2s ease; }
  .pin > svg:not(.drop) { position: absolute; left: 10.5px; top: 12.5px; }
  .pin:hover .drop path { fill: #F3F7F8; }
  .pin.picked { color: #fff; }
  .pin.picked .drop { transform: scale(1.28); transform-origin: 50% 96%; }
  .pin.picked > svg:not(.drop) { transform: translateY(-6px) scale(1.2); }
  .pin.picked .drop path { fill: var(--c); stroke: #fff; }
  .pin.kept::after { content: ""; position: absolute; right: -1px; top: 1px; width: 12px; height: 12px; border: 2px solid #fff; border-radius: 12px; background: var(--laguna); }
  .pin.many { left: -21px; top: -21px; width: 42px; height: 42px; border-radius: 42px; background: #fff; border: 1.5px solid var(--line); color: var(--ink); }
  .pin.many:hover { border-color: var(--ink); }
  .pin.many b { display: block; margin-top: -3px; font-size: 14px; line-height: 18px; font-weight: 600; }
  .pin.many i { position: absolute; left: 0; right: 0; bottom: 7px; display: flex; justify-content: center; gap: 3px; }
  .pin.many s { width: 5px; height: 5px; border-radius: 5px; }
  .pin .when-t { position: absolute; left: 50%; top: -17px; transform: translateX(-50%); padding: 1px 8px; border-radius: 99px; background: var(--ink); color: #fff; font-size: 11.5px; font-weight: 600; line-height: 17px; white-space: nowrap; }
  .pin.picked .when-t { top: -31px; }
  .mp-tools { position: absolute; right: 14px; top: 14px; z-index: 5; display: flex; flex-direction: column; gap: 8px; }
  .mp-tools button { width: 44px; height: 44px; display: flex; align-items: center; justify-content: center; padding: 0; border: 1px solid var(--hairline); border-radius: 44px; background: #fff; color: var(--ink); cursor: pointer; transition: transform 0.4s cubic-bezier(0.3, 1.5, 0.5, 1), border-color 0.2s ease; }
  .mp-tools button:hover { border-color: var(--knob); }
  .mp-tools button:active { transform: scale(0.94); }
  .mp-tools .busy { color: var(--laguna); }
  .mp-osm { position: absolute; right: 0; bottom: 0; z-index: 2; margin: 0; padding: 2px 9px; border-radius: 9px 0 0; background: rgba(255,255,255,0.82); font-size: 11px; color: var(--muted); }
  .mp-osm a { color: inherit; }
  .mp-oops { position: absolute; left: 50%; top: 14px; z-index: 6; width: max-content; max-width: calc(100% - 150px); margin: 0; transform: translateX(-50%); padding: 10px 18px; border-radius: 20px; background: var(--ink); color: #fff; font-size: 14px; font-weight: 500; text-align: center; }
  .mp-card { position: absolute; z-index: 7; left: 12px; right: 12px; bottom: 26px; max-width: 480px; margin: 0 auto; overflow: hidden; background: var(--surface); border-radius: 22px; cursor: default; touch-action: manipulation; -webkit-user-select: text; user-select: text; box-shadow: 0 6px 24px rgba(31,45,53,0.1); }
  .mp-p { position: relative; height: 128px; background: var(--ph); }
  .mp-p img { display: block; width: 100%; height: 100%; object-fit: cover; }
  .mp-cr { position: absolute; left: 0; bottom: 0; padding: 2px 10px; border-radius: 0 9px 0 0; background: rgba(255,255,255,0.86); font-size: 11px; color: var(--ink-soft); }
  .mp-b { padding: 14px 18px 16px; }
  .mp-b h2 { margin: 0 36px 0 0; font-size: 19px; font-weight: 600; letter-spacing: -0.015em; }
  .mp-b h2 a { color: inherit; text-decoration: none; }
  .mp-b h2 a:hover { color: var(--laguna); }
  .mp-m { margin: 2px 0 0; font-size: 13.5px; line-height: 1.45; color: var(--muted); }
  .mp-b .now { margin: 6px 0 0; }
  .mp-gig { margin: 6px 0 0; font-size: 14px; font-weight: 600; color: var(--laguna); }
  .mp-w { margin: 8px 0 0; font-size: 14.5px; line-height: 1.5; color: var(--ink-soft); }
  .mp-a { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 14px; }
  .mp-a .btn { min-height: 44px; margin: 0; padding: 0 18px; font-size: 14.5px; }
  .mp-a .btn { border: 1px solid var(--ink); font-family: inherit; cursor: pointer; }
  .mp-a .btn.line { background: none; border-color: var(--line); color: var(--ink); }
  .mp-a .btn.line:hover { border-color: var(--ink); }
  .mp-a .sv { margin-left: auto; }
  .mp-x { position: absolute; right: 10px; top: 10px; width: 36px; height: 36px; display: flex; align-items: center; justify-content: center; padding: 0; border: 0; border-radius: 36px; background: rgba(255,255,255,0.92); color: var(--ink); cursor: pointer; }
  .mp-x::after { content: ""; position: absolute; inset: -4px; }
  .mp-d { display: flex; align-items: center; justify-content: space-between; margin: 12px -6px -6px; font-size: 13px; font-weight: 600; color: var(--muted); }
  .mp-d button { width: 44px; height: 40px; display: flex; align-items: center; justify-content: center; border: 0; border-radius: 20px; background: none; color: var(--ink); cursor: pointer; }
  .mp-d button:hover { background: var(--bg); }
  .stop { position: absolute; left: -22px; top: -22px; width: 44px; height: 44px; padding: 0; border: 0; background: none; font: inherit; cursor: pointer; pointer-events: auto; will-change: transform; }
  .stop b { position: absolute; left: 9px; top: 9px; width: 26px; height: 26px; border-radius: 26px; background: #fff; border: 2.5px solid var(--c); color: var(--ink); font-size: 12.5px; line-height: 21px; font-weight: 700; text-align: center; transition: transform 0.25s ease, background-color 0.2s ease; }
  .stop:hover b { transform: scale(1.1); }
  .stop.picked { z-index: 3000; }
  .stop.picked b { transform: scale(1.3); background: var(--c); border-color: #fff; color: #fff; }
  .boat { position: absolute; left: -17px; top: -17px; z-index: 3100; width: 34px; height: 34px; pointer-events: none; will-change: transform; }
  .boat b { display: flex; align-items: center; justify-content: center; width: 34px; height: 34px; border: 2.5px solid #2F7488; border-radius: 34px; background: #fff; }
  .boat svg { width: 19px; height: 19px; fill: none; stroke: #2F7488; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
  .boat i { position: absolute; left: 50%; bottom: 38px; transform: translateX(-50%); padding: 2px 9px; border-radius: 20px; background: #2F7488; color: #fff; font-size: 12px; font-style: normal; font-weight: 600; line-height: 17px; white-space: nowrap; }
  .bus-p { position: absolute; left: -25px; top: -22px; width: 50px; height: 44px; padding: 0; border: 0; background: none; font: inherit; cursor: pointer; pointer-events: auto; will-change: transform; }
  .bus-p b, .bus-h b, .bus-r b { display: flex; align-items: center; justify-content: center; border-radius: 9px; background: #2C7A57; color: #fff; font-weight: 700; font-variant-numeric: tabular-nums; }
  .bus-p b { position: absolute; left: 0; top: 7px; width: 50px; height: 30px; box-sizing: border-box; border: 2px solid #fff; font-size: 14.5px; box-shadow: 0 2px 8px rgba(31,45,53,0.18); transition: transform 0.15s; }
  .bus-p:hover b { transform: scale(1.06); }
  .bus-p.picked b { transform: scale(1.2); background: var(--ink); }
  .bus-p.old b, .bus-r b.old { background: var(--muted); }
  .mp-b h2.bus-h { display: flex; align-items: center; gap: 10px; }
  .bus-h b { flex: none; min-width: 42px; height: 27px; padding: 0 4px; font-size: 14.5px; letter-spacing: 0; }
  .mp-r .on, .mp-b p.now.on.bus-l, .bus-r .now.on { color: #2C7A57; font-weight: 600; }
  @media (max-width: 700px) { .bus-s { max-height: 29svh; overflow-y: auto; overscroll-behavior: contain; } .bus-s strong { font-size: 14px; } }
  @media (max-width: 700px) and (max-height: 640px) { .bus-s { max-height: 20svh; } }
  .mp-r span { display: block; }
  .mp-list .bus-r { grid-template-columns: 46px minmax(0, 1fr); }
  .bus-r b { height: 29px; font-size: 14.5px; }
  .mp-list .bus-r[aria-pressed="true"] { background: var(--surface); }
  .mp-f { margin: 10px 0 0; font-size: 14.5px; line-height: 1.5; color: var(--ink-soft); }
  .mp-f strong { display: block; color: var(--ink); font-weight: 600; }
  .mp-f span { display: block; }
  .mp-f small { display: block; font-size: 13px; color: var(--muted); }
  .mp-f a { display: inline-flex; align-items: center; min-height: 32px; font-weight: 600; }
  /* On a phone the card leaves room for the river: where the ferry is, in place of the words about it. */
  @media (max-width: 700px) { .mp-f.one, .mp-b:has(.mp-f) .mp-w { display: none; } }
  .mp-r { margin: 10px 0 0; padding: 0; list-style: none; font-size: 14.5px; line-height: 1.5; color: var(--ink-soft); }
  .mp-r li + li { margin-top: 6px; }
  .mp-r strong { display: block; color: var(--ink); font-weight: 600; }
  .lot-p { position: absolute; left: -22px; top: -22px; width: 44px; height: 44px; padding: 0; border: 0; background: none; color: var(--ink); font: inherit; cursor: pointer; pointer-events: auto; will-change: transform; }
  .lot-p span { position: absolute; left: 4px; top: 4px; width: 36px; height: 36px; display: flex; align-items: center; justify-content: center; border-radius: 36px; background: #fff; box-shadow: 0 2px 8px rgba(31,45,53,0.14); transition: transform 0.25s ease; }
  .lot-p:hover span { transform: scale(1.08); }
  .lot-p b { font-size: 12px; font-weight: 700; }
  .lot-p i { position: absolute; right: -6px; top: -6px; min-width: 18px; height: 18px; padding: 0 4px; border-radius: 18px; background: var(--ink); color: #fff; font-size: 11px; line-height: 18px; font-style: normal; font-weight: 700; text-align: center; }
  .lot-p.picked span { left: -1px; top: -1px; width: 46px; height: 46px; background: var(--c); color: #fff; box-shadow: 0 0 0 3px #fff, 0 4px 14px rgba(31,45,53,0.24); }
  .lot-p.picked b { font-size: 15px; }
  .pk-ring { position: absolute; left: 0; top: 0; }
  .mp-stays { position: absolute; left: 14px; top: 14px; z-index: 5; display: flex; gap: 8px; max-width: calc(100% - 80px); }
  .mp-stays[hidden] { display: none; }
  .mp-stays button { display: inline-flex; align-items: center; justify-content: center; min-height: 44px; padding: 0 13px; border: 0; border-radius: 44px; background: none; color: var(--ink-soft); font: inherit; font-size: 14px; font-weight: 600; white-space: nowrap; cursor: pointer; }
  .mp-stays > span { display: flex; border: 1px solid var(--hairline); border-radius: 46px; background: #fff; }
  .mp-stays > span button { min-height: 42px; }
  .mp-stays button[aria-pressed="true"], .mp-stays .pk-shut { background: var(--ink); color: #fff; }
  .mp-stays .pk-shut { gap: 5px; padding: 0 12px; }
  .mp .pk-b { padding: 6px 16px 14px; }
  .pk-when { display: flex; align-items: center; margin: 0 -10px; font-size: 15px; }
  .pk-w { font-weight: 600; font-variant-numeric: tabular-nums; }
  .pk-i { flex: none; width: 44px; height: 44px; display: flex; align-items: center; justify-content: center; padding: 0; border: 0; border-radius: 44px; background: none; color: var(--ink); cursor: pointer; }
  .pk-i:hover { background: var(--bg); }
  .pk-i:disabled { opacity: 0.3; cursor: default; background: none; }
  .pk-now { min-height: 36px; margin-left: auto; padding: 0 15px; border: 0; border-radius: 36px; background: var(--bg); color: var(--ink); font: inherit; font-size: 14px; font-weight: 600; cursor: pointer; }
  .pk-now[hidden] { display: none; }
  .pk-now[hidden] + .pk-f { margin-left: auto; }
  .pk-f svg { transition: transform 0.25s ease; }
  .folded .pk-f svg { transform: rotate(180deg); }
  .pk-b.folded { padding-bottom: 6px; }
  .folded > :not(.pk-when) { display: none; }
  .pk-b.shut > .pk-bars, .pk-b.shut > .pk-h { display: none; }
  .folded .pk-when .pk-i:not(.pk-f), .folded .pk-now { display: none; }
  .folded .pk-w { padding-left: 10px; }
  .folded .pk-now + .pk-f { margin-left: auto; }
  .pk-bars { position: relative; display: flex; align-items: flex-end; gap: 3px; height: 46px; padding-top: 4px; border-bottom: 1px solid var(--hairline); cursor: pointer; touch-action: none; }
  .pk-bars i { flex: 1; min-height: 4px; border-radius: 4px 4px 0 0; opacity: 0.36; transition: height 0.25s ease, opacity 0.15s ease; }
  .pk-bars i.gone { opacity: 0.14; }
  .pk-bars i.on { opacity: 1; }
  .pk-bars input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; pointer-events: none; }
  .pk-bars:focus-within { outline: 2px solid var(--laguna); outline-offset: 4px; border-radius: 4px; }
  .pk-bars:active { outline: 0; }
  .pk-h { position: relative; height: 18px; margin: 3px 0 0; font-size: 12px; line-height: 18px; color: var(--muted); }
  .pk-h span { position: absolute; transform: translateX(-50%); }
  .pk-body { position: relative; margin-top: 8px; }
  .pk-body h2 { margin-right: 44px; font-size: 18px; }
  .pk-body .mp-w { margin-top: 6px; }
  .pk-body .mp-w b { font-weight: 600; }
  .pk-body .pk-long { margin-top: 2px; }
  .pk-body .pk-long b { color: var(--ink); }
  .pk-body .mp-a { margin-top: 10px; }
  .pk-body .mp-a .btn { flex: 1; justify-content: center; }
  .pk-x { position: absolute; right: -8px; top: -6px; z-index: 1; background: var(--bg); }
  .pk-go { right: 44px; background: var(--ink); color: #fff; }
  .pk-go:hover { background: var(--ink); }
  .pk-body h2.pk-two { margin-right: 92px; }
  .pk-row { width: 100%; min-height: 48px; display: flex; align-items: center; gap: 12px; padding: 5px 0; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
  .pk-row .pk-ring { position: static; flex: none; }
  .pk-body h2 ~ .pk-row { margin-top: 2px; }
  .pk-t { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.4; }
  .pk-t strong { font-size: 15px; font-weight: 600; letter-spacing: -0.005em; }
  .pk-t .mp-m { margin: 0; font-size: 13px; }
  .pk-l { font-weight: 600; }
  .pk-row > svg:last-child:not(.pk-ring) { flex: none; color: var(--muted); }
  .pk-e { display: flex; align-items: center; justify-content: space-between; gap: 14px; margin: 8px 0 0; font-size: 12px; line-height: 1.45; color: var(--muted); }
  .pk-e a { flex: none; display: inline-flex; align-items: center; min-height: 44px; margin: -10px 0; font-size: 13.5px; font-weight: 600; text-decoration: none; }
  .pk-e a:hover { text-decoration: underline; text-underline-offset: 3px; }
  .mp-foot { min-height: 40px; display: flex; align-items: center; justify-content: center; font-size: 13px; }
  .mp-foot a { display: inline-flex; align-items: center; min-height: 40px; padding: 0 14px; color: var(--muted); font-weight: 600; text-decoration: none; }
  @media (max-width: 370px) {
    .mp-stays { gap: 5px; left: 10px; max-width: calc(100% - 72px); }
    .mp-stays button { padding: 0 9px; font-size: 13px; }
    .mp-stays .pk-shut { padding: 0 9px; gap: 2px; }
  }
  @media (max-width: 899px) {
    .mp-side h1 { font-size: 26px; }
    .mp-side { padding-top: 6px; padding-bottom: 12px; }
    .mp-count { display: none; }
    .parking .mp-tools .mp-in, .parking .mp-tools .mp-out { display: none; }
    .has-pick .mp-tools { opacity: 0; pointer-events: none; }
    .mp .find input { min-height: 46px; }
  }
  @media (min-width: 900px) {
    .js .mp { display: grid; grid-template-columns: 372px minmax(0, 1fr); height: calc(100vh - var(--stick, 0px)); min-height: 560px; border-top: 1px solid var(--hairline); }
    .js .mp-side { display: flex; flex-direction: column; min-height: 0; padding: 24px 0 0 28px; }
    .js .mp-side > *:not(.mp-list) { margin-right: 24px; }
    .map, .mp-stage { height: 100%; max-height: none; }
    .mp-stage { min-height: 0; }
    .js .mp-list { flex: 1; min-height: 0; display: block; margin: 12px 0 0 -10px; padding: 0 14px 24px 0; overflow-y: auto; list-style: none; border-top: 1px solid var(--hairline); overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: var(--line) transparent; }
    .mp-list button { width: 100%; display: grid; grid-template-columns: 64px minmax(0, 1fr); gap: 14px; align-items: center; padding: 10px; border: 0; border-radius: 16px; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
    .mp-list button:hover { background: var(--surface); }
    .mp-list .pk-row { display: flex; gap: 14px; padding: 9px 10px; }
    .mp-list .pk-row[aria-pressed="true"] { background: var(--surface); }
    .mp-list img, .mp-list .ph { width: 64px; height: 64px; border-radius: 13px; object-fit: cover; background: var(--ph); display: flex; align-items: center; justify-content: center; }
    .mp-t { display: flex; flex-direction: column; min-width: 0; line-height: 1.4; }
    .mp-t strong { font-size: 15px; font-weight: 600; letter-spacing: -0.005em; }
    .mp-t .mp-m { font-size: 13px; }
    .mp-t .now { font-size: 13px; }
    .mp-card { left: 20px; right: auto; bottom: 24px; width: 348px; }
    .mp-p { height: 180px; }
    .mp-foot { display: none; }
  }
  @media screen and (prefers-reduced-motion: no-preference) {
    @keyframes card-in { from { opacity: 0; transform: translateY(22px); } }
    /* Fades only: a scale here would shrink a pin's place on the map too, and it flew in from the top left. */
    @keyframes pin-in { from { opacity: 0; } }
    .mp-card.in { animation: card-in 0.42s cubic-bezier(0.2, 0.9, 0.25, 1.05); }
    .pin { animation: pin-in 0.22s ease-out; }
    .mp-near.busy svg { animation: breathe-o 1.2s ease-in-out infinite; }
    @keyframes breathe-o { 50% { opacity: 0.35; } }
  }
  .off { margin: 0 0 14px; }
`;

const SAVED_CSS = `
  .sl { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 16px; margin: 0; padding: 0; list-style: none; }
  .sl > li { position: relative; display: flex; flex-direction: column; overflow: hidden; background: var(--surface); border-radius: 20px; }
  .sl-p { display: flex; align-items: center; justify-content: center; aspect-ratio: 3 / 2; background: var(--ph); color: var(--knob); }
  .sl-p img { display: block; width: 100%; height: 100%; object-fit: cover; }
  .sl-b { flex: 1; padding: 14px 18px 18px; }
  .sl-b h3 { margin: 0; font-size: 17px; }
  .sl .sv { position: absolute; right: 10px; top: 10px; background: rgba(255,255,255,0.94); }
  .sl .mp-m { margin: 2px 0 0; font-size: 13.5px; color: var(--muted); }
  .sl .now { margin: 6px 0 0; }
  .sl .credit { margin-top: 6px; font-size: 11px; }
  .sa { display: flex; flex-wrap: wrap; gap: 10px; margin: 0 0 24px; }
  .sa:empty { display: none; }
  .sa button, .sa a { min-height: 46px; margin: 0; padding: 0 20px; border: 1px solid var(--ink); font: inherit; font-size: 15px; font-weight: 600; cursor: pointer; }
  .sn { margin: 0; padding: 28px 24px; background: var(--surface); border-radius: 20px; font-size: 16px; color: var(--ink-soft); }
  .sn strong { display: block; margin-bottom: 4px; font-size: 19px; color: var(--ink); }
`;

// The saved list: the visitor's own, or the one in the link they were sent (?p=sails,main-beach).
const SAVED_SCRIPT = `<script defer>
document.addEventListener('DOMContentLoaded', function () {
  var N = window.Noosa, box = document.getElementById('list'), acts = document.getElementById('acts');
  if (!N || !box) return;
  var sent = (new URLSearchParams(location.search).get('p') || '').split(',').filter(function (id) { return /^[a-z0-9-]{2,60}$/.test(id); }).slice(0, 80);
  var h1 = document.querySelector('h1'), lead = document.getElementById('lead');
  var button = function (cls, words, f) { var b = N.el('button', cls, words); b.type = 'button'; b.addEventListener('click', function () { f(b); }); return b; };
  function show(all) {
    var ids = sent.length ? sent : N.saved.all();
    var rows = ids.map(function (id) { return all.find(function (p) { return p.i === id; }); }).filter(Boolean);
    box.replaceChildren(); acts.replaceChildren();
    if (sent.length) {
      h1.textContent = 'A list for Noosa';
      lead.textContent = 'Someone sent you ' + (rows.length === 1 ? 'a place' : rows.length + ' places') + ' to try. Save the ones you like, or keep the lot.';
    }
    if (!rows.length) {
      var none = N.el('p', 'sn');
      none.append(N.el('strong', '', 'Nothing saved yet'), 'Tap the bookmark beside any place on this site and it turns up here. Start with ');
      [['where to eat', 'where-to-eat/'], ['things to do', 'things-to-do/'], ['the map', 'map/']].forEach(function (x, i) { var a = N.el('a', '', x[0]); a.href = N.at(x[1]); none.append(i ? (i === 2 ? ' or ' : ', ') : '', a); });
      none.append('.');
      box.append(none);
      return;
    }
    if (sent.length) acts.append(button('btn', 'Keep them all', function (b) { N.saved.set(sent.concat(N.saved.all())); b.textContent = 'Saved to your list'; b.disabled = true; }));
    else {
      acts.append(button('btn', 'Share this list', function (b) {
        var url = location.origin + location.pathname + '?p=' + N.saved.all().join(',');
        var done = function () { b.textContent = 'Link copied'; setTimeout(function () { b.textContent = 'Share this list'; }, 2500); };
        if (navigator.share && matchMedia('(pointer: coarse)').matches) navigator.share({ title: 'A list for Noosa', url: url }).catch(function () {});
        else if (navigator.clipboard) navigator.clipboard.writeText(url).then(done, function () { prompt2(url); }); else prompt2(url);
      }));
      var a = N.el('a', 'btn line', 'See them on the map'); a.href = N.at('map/?show=saved'); acts.append(a);
    }
    var ul = N.el('ul', 'sl');
    rows.forEach(function (p) {
      var li = N.el('li'), pic = N.el('div', 'sl-p'), img = N.photo(p, true), b = N.el('div', 'sl-b'), h = N.el('h3'), to = N.href(p);
      if (img) pic.append(img);
      if (to) { var a = N.el('a', '', p.n); a.href = to; h.append(a); } else h.textContent = p.n;
      b.append(h, N.el('p', 'mp-m', p.m));
      var is = N.open(p);
      if (is) { var s = N.el('p', 'now'); N.fillStatus(s, is); b.append(s); }
      if (p.b) b.append(N.el('p', 'blurb', p.b));
      if (p.cr) b.append(N.el('p', 'credit', p.cr));
      li.append(pic, b, N.saveButton(p.i, p.n));
      ul.append(li);
    });
    box.append(ul);
  }
  function prompt2(url) { var i = N.el('input'); i.value = url; i.readOnly = true; i.className = 'sn'; i.setAttribute('aria-label', 'The link to your list'); acts.after(i); i.select(); }
  N.places().then(function (file) {
    show(file.places);
    N.saved.onChange(function () { if (!sent.length) show(file.places); });
    N.everyMinute(function () { show(file.places); });
  }, function () { box.append(N.el('p', 'sn', 'Your list didn’t load. Check your connection and try again.')); });
});
</script>
`;

/** Writes the two pages and their files. Returns how many places are on the map. */
export function mapPages(ctx, h) {
  const { today, data, built } = ctx;
  const { esc, safeUrl, ROOT, PHOTOS } = h;
  const places = [...data.places.values()].filter((p) => p.published !== false && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng)));

  // ---------------------------------------------------------------- the files

  // One place, with short names, as this goes to every visitor who opens the map.
  const what = (p) => p.cuisine ?? p.kind ?? { restaurants: 'Restaurant', cafes: 'Cafe', bars: 'Bar', beaches: 'Beach', walks: 'Walk', stays: 'Stay' }[p.category];
  const pathOf = (photo) => photo?.small.split('/copies/200/')[1];
  const row = (p) => {
    const hours = h.weekOf(p);
    const photo = h.photoFor(p);
    const site = safeUrl(p.website);
    const price = EAT.includes(p.category) && p.price_level >= 1 && p.price_level <= 4 ? '$'.repeat(p.price_level) : '';
    const area = data.areas.get(p.area)?.name ?? '';
    return {
      i: p.id,
      n: p.name,
      c: p.category,
      y: Number(Number(p.lat).toFixed(6)),
      x: Number(Number(p.lng).toFixed(6)),
      m: [what(p), price, h.whereOf(p, data.areas)].filter(Boolean).join(' · '),
      b: (p.blurb ?? '').trim() || undefined,
      u: h.placeHref(p),
      w: h.placeHref(p) || !site ? undefined : h.venueLink(site, p.id, 'map_web'),
      p: pathOf(photo),
      f: photo?.position,
      cr: photo?.credit,
      l: photo && photo.most < 400 ? photo.most : undefined,
      h: hours?.week,
      s: hours?.special,
      r: p.trail_place_id && data.places.get(p.trail_place_id)?.route ? p.trail_place_id : undefined,
      // For the sheets (js/trip.js): the area, Google's id for it where its listing is where you go, the tour's start, and when people mostly go.
      a: area || undefined,
      g: /destination_place_id=([^&]+)/.exec(h.waysTo(p)?.google ?? '')?.[1],
      v: p.meet_place_id && data.places.has(p.meet_place_id) ? p.meet_place_id : undefined,
      t: h.usualTime(p),
      k: [area, ...(p.tags ?? []), p.patrol === 'patrolled' ? 'patrolled' : ''].filter(Boolean).join(' ') || undefined,
    };
  };
  // With a photo of ours first, then the app's own order.
  const rows = [...places]
    .sort((a, b) => Number(!!h.photoFor(b)) - Number(!!h.photoFor(a)) || (a.sort ?? 0) - (b.sort ?? 0))
    .map(row);
  const on = {};
  // Today and the next three days: the home page's switch (js/home.js).
  for (const date of [0, 1, 2, 3].map((n) => h.addDays(today, n))) {
    on[date] = h.dayOf(data, date).rows.flatMap((r) => {
      if (r.place.noVenue) return []; // no spot told yet, so nothing to put on the map
      // A gig's photo of music there, when it isn't the photo the place itself goes by.
      const its = pathOf(h.photoFor(r.place, r.event));
      const photo = its && its !== pathOf(h.photoFor(r.place)) ? h.photoFor(r.place, r.event) : undefined;
      const more = photo ? [r.event.ends_estimated ? 1 : 0, its, photo.position ?? '', photo.credit ?? ''] : r.event.ends_estimated ? [1] : [];
      return r.ranges.map(([s, e]) => [r.place.id, s, e, r.event.title, ...more]);
    });
  }
  // The photos are asked for through `own`, so the build keeps the copies the map uses.
  const paths = [...rows.map((r) => r.p), ...Object.values(on).flat().map((r) => r[5])].filter(Boolean);
  h.own(paths.flatMap((path) => [200, 300].map((size) => `${PHOTOS}copies/${size}/${path}`)).join('\n'));
  const file = (path, value) => {
    const to = new URL(path, ROOT);
    const text = JSON.stringify(value);
    mkdirSync(new URL('.', to), { recursive: true });
    if (!existsSync(to) || readFileSync(to, 'utf8') !== text) writeFileSync(to, text);
  };
  file('map/places.json', { places: rows, on });
  file('map/book.json', { book: h.bookFile(places, h), order: h.ORDER });

  // What search finds besides places (js/search.js): the week's listings, the guides, the festivals and
  // the site's own pages. A listing's last three are for the day planner (js/plan.js): its times in minutes,
  // whether it's a one-off, and the place's id. `extra` lines are [title, a line under it, address, words it also answers to, photo].
  const week = [0, 1, 2, 3, 4, 5, 6].flatMap((n) => {
    const date = h.addDays(today, n);
    return h.dayOf(data, date).rows.map((r) => {
      const photo = h.photoFor(r.place, r.event);
      return [r.event.title, r.place.name, date, h.timesWords(r.event, r.ranges), String(r.event.kind ?? '').replace('-', ' '), pathOf(photo), photo?.position, r.ranges, r.event.on_date ? 1 : 0, r.place.id];
    });
  });
  h.own(week.map((r) => r[5]).filter(Boolean).flatMap((path) => [200, 300].map((size) => `${PHOTOS}copies/${size}/${path}`)).join('\n'));
  file('map/search.json', { week, extra: h.extra });
  // New Year's Eve's fireworks, for js/party.js and the map's chip on the day.
  file('map/new-year.json', { nye: NYE, shows: SHOWS.map(({ time, placeId }) => ({ time, placeId })) });

  // The walks' tracks, on the map's own grid (two metres a step), each point as the step from the last.
  const ground = JSON.parse(readFileSync(new URL('map/noosa.json', ROOT), 'utf8'));
  const RAD = Math.PI / 180;
  const EARTH = 6378137;
  const mercY = (lat) => EARTH * Math.log(Math.tan(Math.PI / 4 + (lat * RAD) / 2));
  const grid = (lat, lng) => [Math.round((EARTH * (lng - ground.west) * RAD) / ground.unit), Math.round((mercY(ground.north) - mercY(lat)) / ground.unit)];
  const walks = {};
  for (const p of places) {
    if (!Array.isArray(p.route) || !p.route.length) continue;
    const l = p.route.map((seg) => {
      const pts = seg.map(([a, b]) => grid(a, b)).filter((q, i, all) => i === 0 || q[0] !== all[i - 1][0] || q[1] !== all[i - 1][1]);
      return pts.flatMap((q, i) => (i === 0 ? q : [q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]]));
    });
    const s = (Array.isArray(p.stops) ? p.stops : []).filter((x) => Number.isFinite(Number(x?.lat)) && Number.isFinite(Number(x?.lng))).map((x) => grid(Number(x.lat), Number(x.lng)));
    walks[p.id] = { l, ...(s.length ? { s } : {}) };
  }
  file('map/walks.json', walks);

  // The ferry and the free holiday bus. A stop of the ferry's that rides.json doesn't know is left off
  // the map (and said here) rather than put somewhere near.
  const known = JSON.parse(readFileSync(new URL('scripts/rides.json', ROOT), 'utf8'));
  const drawn = (line) => {
    const pts = line.map(([a, b]) => grid(a, b)).filter((q, i, l) => i === 0 || q[0] !== l[i - 1][0] || q[1] !== l[i - 1][1]);
    return pts.flatMap((q, i) => (i === 0 ? q : [q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]]));
  };
  const rides = {};
  const { FERRY, ferryTimes, ferryDay, callsAt, ferryData } = h.ferry;
  const found = ferryTimes();
  if (found && places.some((p) => p.id === FERRY)) {
    const { t } = found;
    const s = t.stops.map((x, n) => ({ n: x.name, a: x.area, at: known.ferry.stops.find((k) => k.name === x.name)?.at, i: n }));
    for (const x of s) if (!x.at) console.log(`map: no spot known for the ferry's stop "${x.n}", left off`);
    // A week of times, so a build or two that doesn't run leaves the map with something to say.
    const d = {};
    for (let n = 0; n < 8; n++) {
      const date = h.addDays(today, n);
      const day = ferryDay(t, date);
      const last = t.stops.length - 1;
      d[date] = s.filter((x) => x.at).map((x) => [x.i === last ? [] : callsAt(day, x.i, 'toHastings'), x.i === 0 ? [] : callsAt(day, x.i, 'toTewantin')]);
    }
    rides.ferry = { i: FERRY, l: drawn(known.ferry.line), s: s.filter((x) => x.at).map((x) => [x.n, x.a, ...x.at]), ends: [t.stops[t.stops.length - 1].name, t.stops[0].name], d, t: ferryData(t) };
  }
  const { BUS } = h;
  if (h.addDays(today, 8) >= BUS.from && today <= BUS.to)
    rides.bus = { from: BUS.from, to: BUS.to, nye: BUS.nye, l: drawn(known.bus.line), s: known.bus.stops.map((x) => [x.name, x.road, ...x.at]) };
  file('map/rides.json', rides);

  // ---------------------------------------------------------------- the map's page

  const chips = [
    ['open', 'Open now'],
    ['on', 'On today'],
    ['eat', 'Eat and drink', '#A9623F'],
    ['beaches', 'Beaches', '#3F7E95'],
    ['walks', 'Walks and views', '#5F7F5C'],
    ['things-to-do', 'Things to do', '#A65F7A'],
    ['stays', 'Stays', '#85725D'],
    ...(rides.ferry ? [['ferry', 'Ferry', '#2F7488']] : []),
    // Hidden till the browser's own date says it's running (js/map.js), so it goes by itself.
    ...(rides.bus ? [['bus', 'Free bus', '#2C7A57']] : []),
    ...(h.buses ? [['buses', 'Live buses', '#2C7A57']] : []),
    ['parking', 'Parking', '#44728A'],
    ['saved', 'Saved'],
  ];
  const off = places.filter((p) => { const [x, y] = grid(Number(p.lat), Number(p.lng)); return x < 0 || y < 0 || x > ground.w || y > ground.h; });
  const line = (d) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  // The ground and the places are asked for with the page, not once its scripts have come and run.
  const early = [`map/noosa.json?v=${h.version('map/noosa.json')}`, 'map/places.json'].map((src) => `<link rel="preload" href="/${src}" as="fetch" crossorigin>`).join('\n');
  const body = `<main>
${early}
<div class="mp" data-ground="map/noosa.json?v=${h.version('map/noosa.json')}" data-walks="map/walks.json?v=${h.version('map/walks.json')}" data-rides="map/rides.json?v=${h.version('map/rides.json')}" data-ferryjs="js/ferry-core.js?v=${h.version('js/ferry-core.js')}" data-buscore="js/bus-core.js?v=${h.version('js/bus-core.js')}" data-buses="js/buses.js?v=${h.version('js/buses.js')}" data-parking="map/parking.json?v=${h.version('map/parking.json')}" data-parkjs="js/parking.js?v=${h.version('js/parking.js')}" data-weather="js/weather.js?v=${h.version('js/weather.js')}">
  <div class="mp-side">
    <h1>Map of Noosa</h1>
    <label class="find"><span class="vh">Find a place by name, street or town</span><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"></circle><path d="M16 16l4 4"></path></svg><input id="map-find" type="search" placeholder="Find a place" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"></label>
    <ul class="mp-chips" aria-label="Show on the map">
${chips.map(([id, name, c]) => `      <li${id === 'bus' ? ' hidden' : ''}><button type="button" data-m="${id}" aria-pressed="false">${c ? `<s style="background:${c}"></s>` : ''}${name}</button></li>`).join('\n')}
    </ul>
    <p class="mp-count" role="status"></p>
    <ul class="mp-list" aria-label="Places in view"></ul>
  </div>
  <div class="mp-stage">
    <div class="map" id="map" tabindex="0" role="group" aria-label="Map. Arrow keys move it, plus and minus zoom.">
      <canvas aria-hidden="true"></canvas>
      <div class="pins"></div>
      <div class="mp-tools">
        <button type="button" class="mp-in" aria-label="Zoom in">${line('M12 5v14M5 12h14')}</button>
        <button type="button" class="mp-out" aria-label="Zoom out">${line('M5 12h14')}</button>
        <button type="button" class="mp-near" aria-label="Show where I am">${line('M20.500 3.500l-7 17-2.500-7.500-7.500-2.500 17-7z')}</button>
      </div>
      <div class="mp-stays" role="group" aria-label="How long you want to park" hidden>
        <button type="button" class="pk-shut" aria-label="Close parking and show every place"><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PARK_ICON}</svg>${line('M7 7l10 10M17 7L7 17').replace('width="20" height="20"', 'width="16" height="16"')}</button>
        <span>
          <button type="button" data-s="2" aria-pressed="false">2 hours</button>
          <button type="button" data-s="4" aria-pressed="false">4 hours</button>
          <button type="button" data-s="day" aria-pressed="false">All day</button>
        </span>
      </div>
      <p class="mp-oops" role="status" hidden></p>
      <div class="mp-card" role="group" hidden></div>
      <p class="mp-osm">© <a href="https://www.openstreetmap.org/copyright" rel="noopener">OpenStreetMap</a> contributors</p>
    </div>
  </div>
  <p class="mp-foot"><a href="#about-map">About this map</a></p>
</div>
<div class="wrap page"><div class="content">
${h.block(
  'about-map',
  'About this map',
  `Every place in the Noosa App, ${places.length} of them, on a map we drew ourselves from OpenStreetMap's data. Tap a pin for its photo, its hours and the way there. Walks show their track, and the ferry${rides.bus ? ' and the free holiday bus show' : ' shows'} every stop. Parking shows how likely you are to get a spot at any hour, which is our estimate and not a live count, and how long you can stay: <a href="/parking/">where to park</a> says how we work it out. If you ask it where you are, that stays on your device.${h.buses ? ` Live buses shows where the local buses are and how late they're running, from <a href="https://translink.com.au/about-translink/open-data" rel="noopener">Translink's open data</a> (CC BY 4.0). We're not part of Translink, and it can be wrong. <a href="/bus-times/#trip">Plan a bus trip</a> says which one to catch.` : rides.bus ? ' The bus stops are from Translink.' : ''}`,
  `      <p class="text">Rather read a list? <a href="/where-to-eat/">Where to eat</a>, <a href="/things-to-do/">things to do</a>, <a href="/beaches/">beaches</a>, <a href="/walks/">walks and lookouts</a>, or <a href="/places/">every place</a>.</p>${
    off.length ? `\n      <p class="text">North of this map: ${h.list(off.map((p) => { const to = h.placeHref(p) ?? safeUrl(p.website); return to ? `<a href="${esc(to)}">${esc(p.name)}</a>` : esc(p.name); }))}.</p>` : ''
  }`,
)}
</div></div>
</main>`;
  h.save(
    '/map/',
    h.frame({
      path: '/map/',
      title: 'Map of Noosa: places to eat, beaches, walks and more',
      description: `A map of Noosa with ${places.length} places picked by locals: where to eat, beaches, walks with their tracks, tours and stays, with what's open now and what's on today.`,
      name: 'Map of Noosa',
      modified: today,
      built,
      css: h.LIST_CSS + CSS,
      body,
      script: h.jsTag('js/map.js'),
    }),
    today,
  );

  // ---------------------------------------------------------------- the saved list's page

  h.save(
    '/saved/',
    h
      .frame({
        path: '/saved/',
        title: 'Your saved places in Noosa',
        description: 'The places you’ve saved on noosaapp.com.au, kept in your own browser, with a link to share them.',
        name: 'Saved places',
        modified: today,
        built,
        css: h.LIST_CSS + SAVED_CSS,
        main: `  <h1>Saved places</h1>
  <p class="lead" id="lead">Your own list for Noosa. It stays in this browser, with no account, and you can send it to whoever you’re coming with.</p>
  <section aria-label="Your list">
    <div class="sa" id="acts"></div>
    <div id="list"><noscript><p class="sn">The saved list needs scripts turned on in your browser.</p></noscript></div>
  </section>
${h.appCard('Planning a few days?', 'The Noosa App puts your places into a plan for each day, with the tide, the weather and the sunset beside it. Free, no account.', 'iPhone and iPad only for now.', 'plan')}`,
        script: SAVED_SCRIPT,
      })
      .replace(/<link rel="canonical"[^>]*>\n/, '<meta name="robots" content="noindex">\n'),
    today,
  );
  h.dropFromSitemap('/saved/');
  return { places: places.length - off.length };
}
