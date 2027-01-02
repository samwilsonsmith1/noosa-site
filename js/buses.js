// The local buses, for the pages that show them (js/bus.js on /bus-times/, and the map): fetches the
// timetable (bus-times/times.json, made twice a day by scripts/bus-data.mjs) and keeps asking where the
// buses are. The rules and the words are the app's own (js/bus-core.js, which has to be here first).
//
// Live times come from our bus-live function, which passes on Translink's open data (CC BY 4.0). Only
// asked for while someone's looking, every 20 seconds, then once a minute if the page is left open.
// Nothing about the visitor is sent.
(() => {
  const N = window.Noosa;
  const B = window.NoosaBus;
  if (!N || !B || N.buses) return;
  const LIVE = 'https://umktkwggbjhwotnvafjo.supabase.co/functions/v1/bus-live';
  const SOON_MS = 20000;
  const LATER_MS = 60000;
  const LEFT_OPEN_MS = 600000;
  let loading;
  let net;
  let last; // { feed, at }
  let busy = false;
  let timer;
  let touched = Date.now();
  const watchers = new Set();

  /** Noosa's day so far in minutes, parts of a minute too. */
  const exact = () => ((Date.now() + 36e6) % 864e5) / 6e4;
  const feed = () => last && B.busFeedNow(last.feed, (Date.now() - last.at) / 1000);
  const tell = () => watchers.forEach((w) => w());
  async function look() {
    if (busy || document.hidden || !watchers.size) return;
    busy = true;
    const stop = new AbortController();
    const late = setTimeout(() => stop.abort(), 12000);
    try {
      const r = await fetch(LIVE, { signal: stop.signal });
      if (r.ok) last = { feed: await r.json(), at: Date.now() };
    } catch {
      // No live times just now: what's here goes stale by itself, and the timetable carries on.
    }
    clearTimeout(late);
    busy = false;
    N.buses.asked = true;
    tell();
    next();
  }
  function next() {
    clearTimeout(timer);
    if (watchers.size) timer = setTimeout(look, Date.now() - touched > LEFT_OPEN_MS ? LATER_MS : SOON_MS);
  }
  ['pointerdown', 'keydown', 'scroll'].forEach((on) => addEventListener(on, () => (touched = Date.now()), { passive: true }));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !watchers.size) return;
    touched = Date.now();
    tell();
    look();
  });

  const clock = (mins) => {
    const m = ((mins % 1440) + 1440) % 1440;
    return m === 0 ? '12am' : m === 720 ? '12pm' : N.clock(m);
  };
  N.buses = {
    asked: false,
    /** The timetable, opened up. */
    load: () =>
      (loading =
        loading ||
        fetch(N.at('bus-times/times.json'))
          .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
          .then((file) => (net = B.openBuses(file)) || Promise.reject(new Error('no timetable')))
          .catch((e) => {
            loading = undefined;
            throw e;
          })),
    net: () => net,
    feed,
    exact,
    /** Calls back after every look at the buses, until what it returns is called. */
    watch: (w) => {
      watchers.add(w);
      touched = Date.now();
      if (last) w();
      if (!last || Date.now() - last.at > SOON_MS) look();
      else next();
      return () => {
        watchers.delete(w);
        if (!watchers.size) clearTimeout(timer);
      };
    },
    said: {
      clock,
      distance: (km) => (km < 0.95 ? `${Math.max(1, Math.round(km * 10)) * 100} m` : km < 1 ? '1 km' : km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km)} km`),
      dayName: (n) => (n === 1 ? 'tomorrow' : `on ${N.shortDay(N.addDays(N.now().date, n))}`),
    },
  };
})();
