// Queensland Parks' alerts on a walk's or beach's page and on the day planner (Sam, 2 Jan 2027:
// "Official closures shown on the walk and in any plan that has it"). Our server reads Parks' free
// feed and works out which of our places each one is for (the app's supabase/functions/park-alerts);
// this only shows them, in Parks' own titles, with the day they were read and the way to their page.
//
// The rules are the app's too: its src/lib/parkAlerts.ts. Change them together. We never say that
// a track is open: with nothing to show, or no answer, the page just says nothing.
(() => {
  const N = window.Noosa;
  if (!N || N.parkAlerts) return;
  const { $, el } = N;
  const ROW = 'https://umktkwggbjhwotnvafjo.supabase.co/rest/v1/park_alerts?select=read_at,alerts&id=eq.1';
  const KEY = 'sb_publishable_M7yFbPRsyRWmJ05qo6pfeg_fIoabeMV'; // the app's public, read-only key
  const KEEP = 'noosa-park-alerts'; // the last answer, kept in this tab for a while
  const FRESH_MS = 10 * 6e4;
  const KEEP_DAYS = 7; // a copy read longer ago than this isn't shown
  const SHOWN = 3;
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  const noosa = (ms) => new Date(ms + 36e6).toISOString().slice(0, 10);
  /** "28 December", with its year once that's more than half a year away. */
  const day = (date) => {
    const far = Math.abs(Date.parse(`${date}T00:00:00Z`) - Date.parse(`${N.now().date}T00:00:00Z`)) > 183 * 864e5;
    return `${Number(date.slice(8))} ${MONTHS[Number(date.slice(5, 7)) - 1]}${far ? ` ${date.slice(0, 4)}` : ''}`;
  };
  const isDate = (v) => v === undefined || (typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v));
  const good = (a) =>
    !!a && typeof a.id === 'string' && typeof a.title === 'string' && /^https:\/\/parks\.qld\.gov\.au\/park-alerts\/\d+$/.test(a.url || '') &&
    isDate(a.from) && isDate(a.to) && Array.isArray(a.at) && a.at.every((x) => x && typeof x.park === 'string' && Array.isArray(x.places));

  let all = [];
  let readOn = '';
  async function load() {
    let said;
    try {
      const kept = JSON.parse(sessionStorage.getItem(KEEP));
      if (kept && Date.now() - kept.at < FRESH_MS) said = kept.said;
    } catch { /* nothing kept */ }
    if (!said) {
      const res = await fetch(ROW, { headers: { apikey: KEY }, signal: AbortSignal.timeout ? AbortSignal.timeout(12e3) : undefined });
      if (!res.ok) throw new Error(String(res.status));
      said = (await res.json())[0];
      try {
        sessionStorage.setItem(KEEP, JSON.stringify({ at: Date.now(), said }));
      } catch { /* a browser that keeps nothing */ }
    }
    const at = Date.parse((said && said.read_at) || '');
    if (!Number.isFinite(at)) return;
    readOn = noosa(at);
    all = Array.isArray(said.alerts) ? said.alerts.filter(good) : [];
  }
  /** A place's alerts, what's shut first: on `date`, or every one that's on or still to come. */
  function on(id, date) {
    const today = N.now().date;
    if (!readOn || N.addDays(readOn, KEEP_DAYS) < today) return [];
    return all
      .flatMap((a) => {
        const here = a.at.find((x) => x.places.includes(id));
        if (!here || (a.to && a.to < (date || today)) || (date && a.from && a.from > date)) return [];
        return [{ ...a, park: here.park }];
      })
      .sort((a, b) => Number(!!b.shut) - Number(!!a.shut) || (b.posted || '').localeCompare(a.posted || ''));
  }
  const howMany = (n) => (n === 1 ? 'Park alert' : `${n} park alerts`);
  const days = (a) => (!a.to ? '' : a.from && a.from > N.now().date ? `From ${day(a.from)} to ${day(a.to)}` : `Until ${day(a.to)}`);
  const official = (a) => {
    const to = el('a', '', a.title);
    to.href = a.url;
    to.rel = 'noopener';
    return to;
  };

  /** For a stop on the day planner: the alerts for that very day, or nothing. */
  function note(id, date, to) {
    const list = on(id, date);
    if (!list.length) return undefined;
    const box = el('div', 'pd-al');
    box.append(el('strong', '', howMany(list.length)), official(list[0]));
    if (list.length > 1) {
      const more = el('a', '', `See ${list.length - 1} more`);
      more.href = to || 'https://parks.qld.gov.au/park-alerts';
      box.append(more);
    }
    box.append(el('small', '', list[0].park), el('small', '', `Queensland Parks, read ${day(readOn)}`));
    return box;
  }
  const ready = load().catch(() => {});
  N.parkAlerts = { ready, on, note };

  // A place's own page: above what we say about it.
  const page = $('.pp[data-place]');
  if (page) {
    ready.then(() => {
      const list = on(page.dataset.place);
      const words = $('.pp-a', page);
      if (!list.length || !words) return;
      const box = el('div', 'note al');
      box.append(el('strong', '', howMany(list.length)));
      const ul = el('ul');
      list.forEach((a, i) => {
        const li = el('li');
        li.append(official(a));
        if (days(a)) li.append(el('small', '', days(a)));
        li.hidden = i >= SHOWN && list.length > SHOWN + 1;
        ul.append(li);
      });
      box.append(ul);
      const rest = [...ul.children].filter((li) => li.hidden);
      if (rest.length) {
        const more = el('button', '', `Show ${rest.length} more`);
        more.type = 'button';
        more.addEventListener('click', () => {
          rest.forEach((li) => (li.hidden = false));
          more.remove();
          $('a', rest[0]).focus({ preventScroll: true });
        });
        box.append(more);
      }
      box.append(el('small', '', [...new Set(list.map((a) => a.park))].join(' · ')), el('small', '', `From Queensland Parks, read ${day(readOn)}. Check their page before you go.`));
      const about = $('.about', words);
      if (about) about.before(box);
      else words.append(box);
    });
  }
})();
