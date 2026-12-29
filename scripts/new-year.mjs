// New Year's Eve in Noosa: the fireworks in order and the way home. A copy of the app's
// src/lib/newYear.ts (SHOWS and HOME): change both together. Read on each venue's own page,
// Sunshine Coast Council's, Translink's and Noosa Council's on 29 December 2026.
// Used by the New Year's Eve page (build-pages.mjs) and, on the night, by the home page's
// header (js/new-year.js). Next year: read the pages again and change NYE and the lists.
export const NYE = '2026-12-31';
export const NYE_READ = '2026-12-29';

const COOLUM = 'https://www.sunshinecoast.qld.gov.au/events/sunshine-coast-new-year-s-eve-2026';

/** `time` is Noosa time on the 31st, 24:00 for midnight. `look` finishes "Next fireworks 9pm, ...". */
export const SHOWS = [
  { time: '20:30', where: 'Tickle Park, Coolum Beach', note: 'Free family night from 5pm. No glass or alcohol.', url: COOLUM, look: 'down at Coolum' },
  { time: '21:00', where: 'Noosa Boathouse', note: 'Over the river at Noosaville.', placeId: 'noosa-boathouse', look: 'over the river and at Sunshine' },
  { time: '21:00', where: 'Sunshine Beach Surf Club', note: 'By the beach, with live music from 7:30pm.', placeId: 'sunshine-beach-surf-club', look: 'over the river and at Sunshine' },
  { time: '22:00', where: 'Rickys', note: 'Over the river at Noosa Sound. Its dinner is booked out.', placeId: 'rickys', look: 'over the river at Noosa Sound' },
  { time: '23:00', where: 'Noosa Marina', note: 'Over the river at Tewantin, at a free waterfront party.', placeId: 'noosa-marina', look: 'over the river at Tewantin' },
  { time: '24:00', where: 'Sunshine Beach Surf Club', note: 'To see in 2027, by the beach.', placeId: 'sunshine-beach-surf-club', look: 'by Sunshine Beach' },
];

const TRANSLINK = 'https://translink.com.au/plan-your-journey/event-transport/1233936';
const COUNCIL = 'https://www.noosa.qld.gov.au/Community/Transport-and-roads/Go-Noosa-Transport/Go-Noosa-Holidays';

/** Getting there and home. The free loop bus has its own words on the page. */
export const HOME = [
  { title: 'Buses are free from 8pm', line: 'Every public bus, till 5:30am. No need to tap on.', url: TRANSLINK, source: 'Translink' },
  { title: 'Late buses home', line: 'The 626 and 627 link Noosa Heads, Tewantin, Sunrise and Sunshine every 30 minutes till after 2am. The 620 runs down the coast till 2am.', url: TRANSLINK, source: 'Translink' },
  { title: 'Leave the car', line: 'Cars are kept out of Hastings Street from 9pm to 2am, and the Main Beach surf club car park is shut all day.', url: COUNCIL, source: 'Noosa Council' },
];
