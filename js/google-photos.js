// Google's photos, for a place that has none of ours (Sam, 30 Dec 2026), as the app does it.
// A page says where one could go with data-gp (Google's id for the place) on a quiet tile with a
// line icon; this swaps the photo in, or leaves the place as it was. js/noosa.js brings it in only
// on a page with such a tile.
//
// Google's rules, which this keeps:
// - each photo is asked for live, when its tile comes into view, and held only while the page is
//   open. Nothing of Google's is ever saved, by us or in the visitor's browser;
// - who took it and "Google Maps" are said beside it every time, never cut off;
// - never on a page with our own drawn map in view. A place's own page swaps its map for a link
//   while Google's photo is up, and puts the map back when no photo comes.
//
// Each photo costs a little (docs/photos.md in the app's repo), so our server (Supabase's
// place-photos) lets the website have 150 a day, and robots aren't shown any.
(() => {
  const N = window.Noosa;
  const { $, $$, el } = N;
  const ASK = 'https://umktkwggbjhwotnvafjo.supabase.co/functions/v1/place-photos';
  const AT_ONCE = 3;
  const SETTLE_MS = 180; // how long a tile stays in view before its photo is asked for: a quick scroll past costs nothing
  const robot = navigator.webdriver || /bot\b|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit/i.test(navigator.userAgent);

  // ---------------------------------------------------------------- asking

  const asked = new Map(); // "id width": the same venue twice on a page is asked for once
  const line = [];
  let going = 0;
  let full = false; // the day's share is gone: nothing more is asked for
  const next = () => {
    while (going < AT_ONCE && line.length) {
      going += 1;
      const job = line.shift();
      job().finally(() => {
        going -= 1;
        next();
      });
    }
  };
  async function ask(id, wide, high) {
    if (full) return undefined;
    try {
      const res = await fetch(`${ASK}?placeId=${encodeURIComponent(id)}&count=1&hours=0&widthPx=${wide}&heightPx=${high}`);
      const said = res.ok ? await res.json() : {};
      if (said.full) full = true;
      const photo = said.photos && said.photos[0];
      if (!photo || !/^https:\/\/[a-z0-9.-]+\.googleusercontent\.com\//.test(photo.uri)) return undefined;
      return { ...photo, maps: photo.photoUri || said.mapsUri };
    } catch {
      return undefined;
    }
  }
  const photoOf = (id, wide, high) => {
    const key = `${id} ${wide}`;
    if (!asked.has(key)) {
      asked.set(key, new Promise((done) => line.push(() => ask(id, wide, high).then(done))));
      next();
    }
    return asked.get(key);
  };

  // ---------------------------------------------------------------- drawing

  const link = (to, words) => {
    if (!/^https:\/\/(www|maps)\.google\.com\//.test(to || '')) return el('span', '', words);
    const a = el('a', '', words);
    a.href = to;
    a.rel = 'noopener';
    return a;
  };
  /** "Photo: Jo Bloggs · Google Maps". Links only where they can be tapped: in a list the whole tile opens the place. */
  const credit = (tag, photo, links) => {
    const p = el(tag, tag === 'p' ? 'credit gm' : 'gm');
    if (photo.author) p.append('Photo: ', links ? link(photo.authorUri, photo.author) : photo.author, ' · ');
    const maps = links ? link(photo.maps, 'Google Maps') : el('span', '', 'Google Maps');
    maps.classList.add('gm-n');
    maps.translate = false;
    p.append(maps);
    return p;
  };
  /** No photo came: the place goes back to how it looks without one. */
  const without = (tile) => {
    const page = tile.closest('.gp-top');
    const row = tile.closest('.pl');
    if (page) {
      const map = $('#own-map');
      page.remove();
      if (!map) return;
      $$('.pm-link').forEach((p) => p.remove());
      map.replaceWith(map.content);
    } else if (row) {
      row.classList.add('nopic');
      tile.remove();
    }
  };
  async function fill(tile) {
    const b = tile.getBoundingClientRect();
    const sharp = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
    // In steps of 100, so two tiles nearly the same size share one photo.
    const wide = Math.min(1600, Math.ceil((b.width * sharp) / 100) * 100) || 400;
    const photo = await photoOf(tile.dataset.gp, wide, Math.round(wide * (b.height / b.width || 0.75)));
    if (!photo) return without(tile);
    const img = el('img', [...tile.classList].filter((c) => c !== 'ph').join(' '));
    img.referrerPolicy = 'no-referrer';
    img.decoding = 'async';
    img.alt = tile.dataset.name || '';
    img.dataset.google = '';
    img.src = photo.uri;
    try {
      await img.decode();
    } catch {
      return without(tile);
    }
    img.classList.add('came');
    const page = tile.closest('.gp-top');
    const words = tile.closest('.ev, .pl');
    if (page) $('figure', page).append(credit('figcaption', photo, true));
    else (words ? $('.what', words) : tile.closest('li')).append(credit('p', photo, false));
    tile.replaceWith(img);
    return undefined;
  }

  // ---------------------------------------------------------------- when

  const tiles = $$('[data-gp]');
  if (robot || !('IntersectionObserver' in window)) {
    tiles.forEach(without);
    return;
  }
  const waits = new Map();
  const watch = new IntersectionObserver(
    (seen) =>
      seen.forEach((s) => {
        clearTimeout(waits.get(s.target));
        if (!s.isIntersecting) return;
        const go = () => {
          watch.unobserve(s.target);
          fill(s.target);
        };
        waits.set(s.target, setTimeout(go, s.target.closest('.gp-top') ? 0 : SETTLE_MS));
      }),
    { rootMargin: '160px 0px' },
  );
  tiles.forEach((t) => watch.observe(t));
})();
