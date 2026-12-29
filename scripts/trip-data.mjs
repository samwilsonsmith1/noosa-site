// What the sheets in js/trip.js need to know: the ways to a place, how each place takes bookings, and
// what can be ordered ahead. Copies of the app's own rules, so change both together:
//   ways       src/app/place/[id].tsx (Apple Maps or Google Maps)
//   bookFile   src/lib/bookings.ts (map/book.json, read when someone taps Book)
//   ORDER      src/lib/shop.ts (Eumundi Meats' packs; the ids are their shop's own)
//   onBusLoop  src/lib/freeBus.ts, with src/data/freeBusLoop.json (OpenStreetMap)
import { readFileSync } from 'node:fs';

/** Google lists these somewhere other than where you start, so its map gets our pin instead of their listing. */
const PIN_ONLY = new Set(['epic-ocean-adventures', 'cooloola-great-walk', 'by-earth-and-ocean', 'weyba-creek-circuit', 'everglades-kayak', 'noosa-north-shore']);

/**
 * { google, apple, from } for getting to a place, or undefined without a pin. A tour goes to where it
 * starts (`from`). Apple's link only ever carries our own name and pin; Google's finds a business by
 * the listing we hold, and a beach or a walk by our pin, which sits at its surf club or trailhead.
 */
export function ways(place, places, areaName) {
  const start = place.meet_place_id && place.meet_place_id !== place.id ? places.get(place.meet_place_id) : undefined;
  const to = start ?? place;
  const lat = Number(to.lat);
  const lng = Number(to.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || to.lat === null) return undefined;
  const pin = `${lat.toFixed(6)},${lng.toFixed(6)}`;
  const listed = to.google_place_id && !PIN_ONLY.has(to.id) && !['beaches', 'walks'].includes(to.category);
  const name = [to.name, areaName(to.area), 'QLD'].filter(Boolean).join(', ');
  return {
    google: `https://www.google.com/maps/dir/?api=1&destination=${listed ? `${encodeURIComponent(name)}&destination_place_id=${encodeURIComponent(to.google_place_id)}` : pin}`,
    apple: `https://maps.apple.com/?daddr=${pin}&q=${encodeURIComponent(to.name)}`,
    from: start?.name,
  };
}

const EAT = ['restaurants', 'cafes', 'bars'];
/** The group sizes a venue books online, from its own site: [min] or [min, max]. */
const sizesOf = (p) => (p.booking_min || p.booking_max ? [p.booking_min || 1, p.booking_max || undefined].filter(Boolean) : undefined);
/** Every place that takes bookings on a page of its own: { id: { n, u, eat, p, o, g, x, h, s, m } }. */
export function bookFile(places, { safeUrl, weekOf }) {
  const out = {};
  for (const p of places) {
    const url = safeUrl(p.booking_url);
    if (!url) continue;
    const hours = weekOf(p);
    const meals = {};
    for (const meal of ['breakfast', 'lunch', 'dinner']) {
      const week = p.meal_times?.[meal] ? weekOf({ hours: p.meal_times[meal], late_close: p.late_close })?.week : undefined;
      if (week) meals[meal] = week;
    }
    out[p.id] = {
      n: p.name,
      u: url,
      eat: EAT.includes(p.category) ? 1 : undefined,
      p: /^[\d +()-]{8,}$/.test(p.phone ?? '') ? p.phone.trim() : undefined,
      o: String(p.booking_note ?? '').trim() || undefined,
      g: sizesOf(p),
      x: p.books_out ? 1 : undefined,
      h: hours?.week,
      s: hours?.special,
      m: Object.keys(meals).length ? meals : undefined,
    };
  }
  return out;
}

const ITEMS = {
  'bbq-beef-sausages': ['Organic BBQ beef sausages', 'About 410 g', '47196036989083'],
  'pork-sausages': ['Bangalow pork sausages', 'About 590 g', '47196037972123'],
  'beef-burgers': ['Angus beef burgers', 'Pack of 4', '47154422775963'],
  'chicken-kebabs': ['Honey soy chicken kebabs', 'Pack of 4', '47154431721627'],
  porterhouse: ['Certified organic porterhouse', 'About 290 g', '47154420514971'],
  rump: ['Pastured rump', 'About 380 g', '47154415239323'],
  't-bone': ['Pastured T-bone', 'About 490 g', '47154415206555'],
  bacon: ['Free range bacon rashers', 'About 350 g', '47196039774363'],
  chipolatas: ['Bangalow pork chipolatas', 'About 500 g', '47196038004891'],
  'turkey-sausages': ['Turkey, sage and cranberry sausages', 'Frozen, about 510 g', '47196033908891'],
  'pork-apple-sausages': ['Pork, apple and sage sausages', 'Frozen, about 510 g', '47196035055771'],
  'prawn-meat': ['Mooloolaba king prawn meat', 'Peeled, 400 g', '49368033788059'],
  'bug-meat': ['Moreton Bay bug meat', 'Shelled, 250 g', '49368033427611'],
  barramundi: ['Line caught barramundi', 'About 500 g', '49368034148507'],
  scallops: ['Sushi grade scallops', '200 g', '49368034115739'],
};
const packItems = (contents) => Object.entries(contents).map(([id, n]) => [...ITEMS[id], n]);
/** What a place lets you order ahead: its shop's packs. `until` is the last day one is offered. */
export const ORDER = {
  'eumundi-meats': {
    page: 'https://www.eumundimeats.com.au',
    all: 'https://www.eumundimeats.com.au/collections/all',
    text: 'Start with a pack, then finish and pay on their site. Pickup from the shop in Belmondos, or delivery on Tuesdays and Fridays.',
    packs: [
      { id: 'barbecue', name: 'Barbecue for four', line: 'Sausages, burgers and chicken kebabs', items: packItems({ 'bbq-beef-sausages': 1, 'beef-burgers': 1, 'chicken-kebabs': 1, 'pork-sausages': 0 }) },
      { id: 'steak-night', name: 'Steak night for two', line: 'Two organic porterhouse', items: packItems({ porterhouse: 2, 't-bone': 0, rump: 0 }) },
      { id: 'breakfast', name: 'Big breakfast', line: 'Bacon and pork sausages', items: packItems({ bacon: 1, 'pork-sausages': 1 }) },
      { id: 'christmas-seafood', name: 'Christmas seafood', line: 'King prawn meat, bug meat and barramundi', until: '2026-12-24', items: packItems({ 'prawn-meat': 1, 'bug-meat': 1, barramundi: 1, scallops: 0 }) },
      { id: 'christmas-morning', name: 'Christmas morning', line: 'Chipolatas and bacon', until: '2026-12-24', items: packItems({ chipolatas: 1, bacon: 1 }) },
      { id: 'boxing-day', name: 'Boxing Day barbecue', line: 'Turkey and pork sausages, and burgers', until: '2026-12-24', items: packItems({ 'turkey-sausages': 1, 'pork-apple-sausages': 1, 'beef-burgers': 1 }) },
    ],
  },
};

const LOOP = JSON.parse(readFileSync(new URL('./free-bus-loop.json', import.meta.url), 'utf8'));
/** Whether Council's free holiday bus passes within 200 m of a place. */
export function onBusLoop(place) {
  const RAD = Math.PI / 180;
  const kx = RAD * 6371 * Math.cos(26.4 * RAD);
  const ky = RAD * 6371;
  const at = ([lat, lng]) => [(lng - Number(place.lng)) * kx, (lat - Number(place.lat)) * ky];
  return LOOP.some((line) =>
    line.some((point, i) => {
      if (!i) return false;
      const [ax, ay] = at(line[i - 1]);
      const [bx, by] = at(point);
      const [dx, dy] = [bx - ax, by - ay];
      const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
      return Math.hypot(ax + t * dx, ay + t * dy) < 0.2;
    }),
  );
}

/** When someone's most likely to go, in minutes; -1 is about half an hour before sunset. Where an added stop starts. */
export function usualTime(place) {
  const best = String(place.best_time ?? '').toLowerCase();
  const meals = place.meal_times ?? {};
  for (const [words, mins] of [
    [/first light|dawn|early/, 390], [/breakfast/, 510], [/morning/, 540], [/lunch|midday/, 750], [/sunset|late arvo/, -1], [/dinner|evening/, 1110], [/night/, 1170], [/arvo/, 870],
  ]) if (words.test(best)) return mins;
  if (place.category === 'restaurants') return meals.dinner || !meals.lunch ? 1110 : 750;
  return { cafes: 510, bars: 1020, beaches: 540, walks: 480 }[place.category] ?? 600;
}
