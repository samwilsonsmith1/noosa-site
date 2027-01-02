// Photos for places we have none of our own for (Sam, 23 Dec 2026: "go for it").
//
// Only for a published place with no photo that fits the website's rules (`photoFits` in
// build-pages.mjs): the day it gets one of its own in the app, its line here stops being used.
// The app never sees these. Two kinds:
// - FREE: photos from Wikimedia Commons, under Creative Commons licences that allow business use
//   as long as the photographer and the licence are named beside the photo, with a word when it's
//   cropped. Their files are the site's own, in img/photos/<200|300|400>/free/<file>.jpg (never in
//   Supabase), and own-photos.mjs leaves that folder alone. A bigger copy of each, 1280 wide, is in
//   img/free/<file>.jpg for its page's own top photo (build-pages.mjs, `pageShot`).
// - BORROWED: a photo the app already has of the spot, with its own caption and credit.
//
// `pictured` marks a photo of the spot, not of the business: wherever it shows, its line starts
// "Pictured: ...", and it's left out of what search engines are told the place looks like.
// Never add a stock photo, or one venue's photo under another's name.

const LICENCES = {
  'CC BY-SA 3.0': 'https://creativecommons.org/licenses/by-sa/3.0/',
  'CC BY-SA 4.0': 'https://creativecommons.org/licenses/by-sa/4.0/',
};
const commons = (file, title, by, more) => ({ file, title, by, licence: 'CC BY-SA 4.0', ...more });

// How tall each bigger copy in img/free/ is. All are 1280 wide.
const TALL = {
  'butter-factory': 898, catalina: 960, 'charlie-moreland': 960, 'heads-of-noosa': 960, 'kenilworth-park': 857, lucios: 960, 'memorial-park': 960, 'mothar-mountain': 576,
  'noosa-marina': 720, 'noosa-marina-2': 720, 'noosa-museum': 960, peppers: 960, 'royal-mail': 1346, 'trattoria-benati': 960, 'war-memorial': 1750,
};

const MARINA = commons('noosa-marina', 'Noosa Marina, Tewantin, Queensland, 2021, 03.jpg', 'Kgbo');
const MARINA_2 = commons('noosa-marina-2', 'Noosa Marina, Tewantin, Queensland, 2021, 02.jpg', 'Kgbo');
const PEPPERS = commons('peppers', 'Peppers Noosa Resort, Noosa Heads, Queensland 03.jpg', 'Kgbo');

const FREE = {
  'noosa-marina': { ...MARINA, caption: 'Noosa Marina in 2021' },
  'catalina-noosa': commons('catalina', 'Noosaville, Queensland, 2025, 03.jpg', 'Chris Olszewski', { caption: 'The Catalina on the Noosa River' }),
  'heads-of-noosa-brewing': commons('heads-of-noosa', 'Heads of Noosa Brewing Co., Noosa Heads, Queensland, 04.jpg', 'Kgbo', { caption: 'The taproom entrance in 2021' }),
  'royal-mail-tewantin': commons('royal-mail', 'Royal Mail Hotel, Tewantin, Queensland, 2022, 01.jpg', 'Kgbo', { caption: 'The Royal Mail Hotel in 2022' }),
  'peppers-noosa': { ...PEPPERS, caption: 'Peppers Noosa Resort in 2017' },
  'tewantin-memorial-park': commons('memorial-park', 'Tewantin - Noosa RSL Memorial Park, 2022, 01.jpg', 'Kgbo', { caption: 'The arch at the Memorial Park' }),
  'cooroy-heritage-walk': commons('butter-factory', 'Cooroy Butter Factory Arts Centre, Art gallery in Cooroy, Queensland.jpg', 'Chris Olszewski', { caption: 'The old Butter Factory, one of the stops' }),
  'tewantin-heritage-walk': commons('war-memorial', 'Tewantin War Memorial, Queensland, 2022, 02.jpg', 'Kgbo', { caption: 'Tewantin War Memorial, Poinciana Avenue', pictured: true, focus: { x: 0.5, y: 0.2 } }),
  'lucios-marina': commons('lucios', "Lucio's Marina, Tewantin, Queensland, 2023, 02.jpg", 'Kgbo', { caption: 'The bar in 2023' }),
  'trattoria-benati': commons('trattoria-benati', 'Noosa Heads, Queensland, 2025, 07.jpg', 'Chris Olszewski', { caption: 'Trattoria Benati in Noosa Junction' }),
  'mother-mountain-rockpools': commons('mothar-mountain', 'Motharmountainrockpoolswoondumnp.jpg', 'Ouraussiefamilyadventures', { caption: 'The rocky creek in Woondum National Park' }),
  'charlie-moreland': commons('charlie-moreland', 'Conondale National Park, Queensland, 2023, 01.jpg', 'Kgbo', { caption: 'The creek near the camping area' }),
  'pomona-heritage-walk': commons('noosa-museum', 'Former Noosa Council Chambers.jpg', 'Nford24', { caption: 'The old council chambers, now the Noosa Museum, one of the stops' }),
  'kenilworth-market': commons('kenilworth-park', 'KenilworthTownPark.JPG', 'Mattinbgn', { licence: 'CC BY-SA 3.0', caption: 'Kenilworth Town Park in 2008, where the market is held', pictured: true }),
  'noosa-queen': { ...MARINA_2, caption: 'Noosa Marina, where it leaves from', pictured: true },
  'luxury-boat-hire-noosa': { ...MARINA, caption: 'Noosa Marina, where you pick up the boat', pictured: true },
  'park-and-cove': { ...PEPPERS, caption: 'Peppers Noosa Resort, where the restaurant is', pictured: true },
  'stephanies-ocean-spa': { ...PEPPERS, caption: 'Peppers Noosa Resort, where the spa is', pictured: true },
};

// Place: [whose photo, which one].
const BORROWED = {
  'gondolas-of-noosa': ['gympie-terrace', 'teq/full/teq-160489.jpg'],
  'boardwalk-boat-hire': ['gympie-terrace', 'teq/full/teq-140062.jpg'],
  'outer-square': ['peregian-beach', 'teq/full/teq-150976.jpg'],
  'captains-daughter': ['peregian-beach', 'teq/full/teq-150977.jpg'],
  'sunny-jeeps': ['noosa-north-shore', 'teq/full/teq-133026.jpg'],
  'salt-air': ['noosa-spit', 'teq/full/teq-160498.jpg'],
  'coast-to-hinterland-tours': ['eumundi-markets', 'teq/full/teq-157867.jpg'],
  'joels-journeys': ['everglades-kayak', 'teq/full/teq-153328.jpg'],
  'hinterland-drinks-tour': ['mapleton-falls', 'teq/full/teq-154679.jpg'],
  'flaxton-gardens': ['mapleton-falls', 'teq/full/teq-154681.jpg'],
  'grabrock-sunset-abseil': ['mount-tinbeerwah', 'teq/full/teq-151134.jpg'],
  'pomona-country-markets': ['mount-cooroora', 'teq/full/teq-143236.jpg'],
  'hinterland-great-walk': ['kondalilla-falls', 'teq/full/teq-132966.jpg'],
};

/** Gives each place above its photo, as if it were one of `owned_photos`. Returns how many got one. */
export function lendPhotos(places, { PHOTOS, photoFits }) {
  let lent = 0;
  const give = (id, photo) => {
    const place = places.get(id);
    if (!place || !photo || (place.owned_photos ?? []).some(photoFits)) return;
    place.owned_photos = [photo];
    lent += 1;
  };
  // Picked out first, so a place never borrows a photo that was itself lent.
  const borrowed = Object.entries(BORROWED).map(([id, [from, file]]) => [id, (places.get(from)?.owned_photos ?? []).find((p) => p?.url === PHOTOS + file)]);
  for (const [id, photo] of borrowed) {
    if (photo) give(id, { ...photo, pictured: true });
    else console.log(`free photos: ${BORROWED[id][1]} isn't in the app any more, so ${id} shows none`);
  }
  for (const [id, f] of Object.entries(FREE)) {
    give(id, {
      url: `${PHOTOS}free/${f.file}.jpg`,
      sizes: [200, 300, 400],
      ...(TALL[f.file] ? { big: `img/free/${f.file}.jpg`, w: 1280, h: TALL[f.file] } : {}),
      caption: f.caption,
      credit: `Photo: ${f.by}, ${f.licence}, cropped`,
      by: f.by,
      source: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(f.title.replaceAll(' ', '_'))}`,
      licence: f.licence,
      licenceUrl: LICENCES[f.licence],
      focus: f.focus,
      pictured: f.pictured,
    });
  }
  return lent;
}
