// Plan a day: puts a day together from the app's own places, for the picks at the top of the page.
// What each place is good for comes from map/plan.json (scripts/plan-page.mjs); its hours, photo and
// words from map/places.json. The address keeps the day, so a link opens the same one.
//
// The rules are the app's too: its src/lib/dayPlanner.ts. Change them together.
(() => {
  const N = window.Noosa;
  const box = document.getElementById('plan');
  if (!N || !box) return;
  const { $, $$, el } = N;
  const form = $('.pd-ask', box);
  const out = $('.pd', box);
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const dayOf = (date) => new Date(`${date}T00:00:00Z`).getUTCDay();
  const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  const SWAP = svg('M4 8h13l-3.500-3.500M20 16H7l3.500 3.500');
  const WAY = svg('M20.500 3.500l-7 17-2.500-7.500-7.500-2.500 17-7z');
  const CLOCK = svg('M12 7.500V12l3 2M12 3.500a8.500 8.500 0 1 1 0 17 8.500 8.500 0 0 1 0-17z');
  const OFF = svg('M6 6l12 12M18 6L6 18');
  const LOCK = svg('M6 11h12a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1zM8 11V7.500a4 4 0 0 1 8 0V11');
  const BACK = svg('M9 14L4 9l5-5M4 9h10.500a5.500 5.500 0 0 1 0 11H11');

  // ---------------------------------------------------------------- the picks

  const now = N.now();
  const DEFAULT = { who: 'us', kind: 'easy', where: 'noosa' };
  const asked = new URLSearchParams(location.search);
  const allowed = (name) => $$(`button[data-q="${name}"]`, form).map((b) => b.value);
  const pick = Object.fromEntries(Object.entries(DEFAULT).map(([k, v]) => [k, allowed(k).includes(asked.get(k)) ? asked.get(k) : v]));
  const dates = [0, 1, 2, 3, 4, 5, 6].map((n) => N.addDays(now.date, n));
  const wanted = /^\d{4}-\d\d-\d\d$/.test(asked.get('day') || '') && asked.get('day') >= now.date ? asked.get('day') : undefined;
  // Someone else's day, from the link they sent: shown as theirs until it's kept.
  let theirs = wanted
    ? (asked.get('x') || '').split(',').map((s) => s.split('.')).filter(([id, t]) => /^[a-z0-9-]{2,60}$/.test(id) && t >= 0 && t < 1440).map(([i, t]) => ({ i, d: wanted, t: Number(t) }))
    : [];
  // Days further off that have something on them.
  for (const day of [...N.days.all().map((s) => s.d), ...(theirs.length ? [wanted] : [])]) if (!dates.includes(day)) dates.push(day);
  dates.sort();
  // The nearest day with something on it; else today, or tomorrow from lunchtime on.
  const next = N.days.all()[0];
  pick.day = dates.includes(wanted) ? wanted : next && !asked.get('who') ? next.d : now.mins < 660 ? dates[0] : dates[1];
  /** The stops on the day showing that aren't suggestions: the visitor's own, or the ones they were sent. */
  const mine = () => (theirs.length && theirs[0].d === pick.day ? theirs : N.days.on(pick.day)).filter((s) => base.has(s.i));
  let base = new Map(); // every place, by id
  let fill = false; // suggestions round the stops they already have
  let turn = Math.max(0, Math.min(99, parseInt(asked.get('n'), 10) || 0));
  // Where the day in the address was changed by hand: slot -> place, or '' for taken out.
  const own = new Map((asked.get('s') || '').split(',').map((s) => s.split('.')).filter(([slot, id]) => slot && id !== undefined && /^[a-z0-9-]*$/.test(id)));
  fill = own.size > 0;
  const passed = new Map(); // slot -> places already swapped away
  let seen = []; // the days they've been shown, so another is another
  let held = new Set(); // slots to keep while the rest change
  let gone = new Set(); // slots taken out, which stay out till they're put back
  let before = []; // the days before this one, for going back
  let sky = new Map(); // date -> its forecast (js/weather.js)
  let follow = !allowed('kind').includes(asked.get('kind')); // the kind of day follows the forecast till they pick one
  /** New picks start the day again. */
  const afresh = () => {
    own.clear();
    passed.clear();
    seen = [];
    held = new Set();
    gone = new Set();
    before = [];
    turn = 0;
  };
  const followSky = () => {
    const w = sky.get(pick.day);
    if (follow && !own.size) pick.kind = w && !w.outdoor ? 'wet' : 'easy';
  };

  $('[data-days]', form).append(
    ...dates.map((date, i) => {
      const b = el('button', 'f', i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : i > 6 ? N.shortDay(date) : `${DAYS[dayOf(date)].slice(0, 3)} ${Number(date.slice(8))}`);
      b.type = 'button';
      b.dataset.q = 'day';
      b.value = date;
      b.append(el('i', 'has'));
      return b;
    }),
  );
  const chips = $$('button[data-q]', form);
  const showPicks = () =>
    chips.forEach((c) => {
      c.setAttribute('aria-pressed', String(pick[c.dataset.q] === c.value));
      if (c.dataset.q !== 'day') return;
      const n = N.days.on(c.value).length;
      c.classList.toggle('some', n > 0);
      if (n) c.setAttribute('aria-label', `${c.textContent}, ${n} in your plan`);
      else c.removeAttribute('aria-label');
    });
  chips.forEach((c) =>
    c.addEventListener('click', () => {
      if (pick[c.dataset.q] === c.value) return;
      pick[c.dataset.q] = c.value;
      fill = c.dataset.q !== 'day';
      if (c.dataset.q === 'kind') follow = false;
      afresh();
      followSky();
      showPicks();
      draw(true);
    }),
  );
  form.addEventListener('submit', (e) => e.preventDefault());

  // ---------------------------------------------------------------- the shape of a day

  // Each slot: its name, when, what it takes (the first kind preferred), and a word for it.
  function slots() {
    const { rise, set } = N.sun(pick.day);
    const kids = pick.who === 'kids';
    const early = Math.max(Math.ceil((rise + 40) / 15) * 15, 390);
    const dusk = Math.floor((set - 40) / 5) * 5;
    const breakfast = { id: 'b', at: 510, takes: ['breakfast'], meal: 'b', say: 'Breakfast' };
    const lunch = { id: 'l', at: 750, takes: ['lunch'], meal: 'l', say: 'Lunch' };
    const sunset = { id: 's', at: dusk, takes: pick.where === 'coast' ? ['beach'] : ['sunset', 'grass', 'beach'], say: `Sunset ${N.clock(set)}` };
    const dinner = { id: 'd', at: Math.max(dusk + 60, 1110), takes: ['dinner'], meal: 'd', say: 'Dinner' };
    if (dinner.at > 1155) dinner.at = 1155;
    if (kids) {
      const tea = { ...dinner, at: 1050 };
      if (pick.kind === 'wet') return [{ ...breakfast, at: 525 }, { id: 'm', at: 615, takes: ['inside'], say: 'Morning' }, { ...lunch, at: 735 }, { id: 'a', at: 855, takes: ['inside', 'easy'], say: 'Arvo' }, { id: 't', at: 960, takes: ['treat'], say: 'A treat' }, tea];
      return [
        { ...breakfast, at: 480 },
        { id: 'm', at: 555, takes: pick.kind === 'out' ? ['active', 'walk', 'easy'] : ['beach', 'market', 'play'], say: 'Morning' },
        { ...lunch, at: 720 },
        { id: 'a', at: 825, takes: pick.kind === 'out' ? ['easy', 'play'] : ['play', 'easy'], say: 'Arvo' },
        { id: 't', at: 945, takes: ['treat', 'play'], say: 'A treat' },
        tea,
      ];
    }
    if (pick.kind === 'wet') {
      // A dog still wants its walk.
      if (pick.who === 'dog') return [{ ...breakfast, at: 540 }, { id: 'm', at: 630, takes: ['beach'], say: 'A wet walk' }, lunch, { id: 'a', at: 870, takes: ['easy', 'beach'], say: 'Arvo' }, { ...dinner, at: 1110 }];
      return [{ ...breakfast, at: 540 }, { id: 'm', at: 630, takes: ['inside', 'spa'], say: 'Morning' }, lunch, { id: 'a', at: 870, takes: ['spa', 'inside'], say: 'Arvo' }, { ...dinner, at: 1110 }];
    }
    if (pick.kind === 'out') {
      return [
        { id: 'e', at: early, takes: ['walk', 'look', 'beach'], say: 'First light' },
        breakfast,
        { id: 'm', at: 615, takes: pick.who === 'dog' ? ['active', 'easy', 'beach'] : ['active'], say: 'Morning' },
        { ...lunch, at: 780 },
        { id: 'a', at: 900, takes: pick.who === 'mates' ? ['drink', 'beach'] : ['beach', 'look', 'easy'], say: 'Arvo' },
        sunset,
        dinner,
      ];
    }
    return [
      breakfast,
      { id: 'm', at: 600, takes: ['market', 'beach', 'walk'], say: 'Morning' },
      lunch,
      { id: 'a', at: 870, takes: pick.who === 'mates' ? ['drink', 'easy'] : pick.who === 'dog' ? ['easy', 'beach'] : ['easy', 'treat', 'inside'], say: 'Arvo' },
      sunset,
      dinner,
    ];
  }

  // ---------------------------------------------------------------- choosing

  const rangesOn = (week, special) => (special && special[pick.day]) || (week && week[dayOf(pick.day)]);
  const during = (ranges, from, to) => !!ranges && ranges.some((r) => from >= r[0] && to <= r[1]);
  const km = (a, b) => {
    const R = Math.PI / 180;
    return Math.hypot((a.x - b.x) * R * Math.cos(26.4 * R), (a.y - b.y) * R) * 6371;
  };
  /** The same roll for the same day, so a shared link is the same plan. */
  const roll = (text) => {
    let n = 2166136261;
    for (const c of text) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
    n ^= n >>> 15;
    n = Math.imul(n, 2246822507);
    n ^= n >>> 13;
    return (n >>> 0) / 4294967296;
  };
  let all = [];
  let by = new Map();

  const christmas = () => pick.day.slice(5) === '12-25';
  function fits(p, slot, at) {
    const { p: base } = p;
    // On Christmas Day only places that have said they're open that very day.
    if (christmas() && !['beach', 'walk', 'look', 'grass', 'sunset'].some((g) => p.g.includes(g)) && !(base.s && base.s[pick.day])) return false;
    if (!p.g.some((g) => slot.takes.includes(g))) return false;
    if (pick.who === 'kids' && !p.k) return false;
    if (pick.who === 'dog' && !p.d && !slot.meal && slot.id !== 's') return false;
    // The lessons, tours and long rides are for the morning.
    if (p.g.includes('active') && 'em'.includes(p.t || ' ') && !'em'.includes(slot.id)) return false;
    if (pick.where === 'hinterland' && p.g.includes('beach')) return false;
    if (pick.who === 'dog' && !slot.meal && slot.id === 's' && !p.d && !p.g.includes('grass')) return false;
    if (slot.id === 's' && p.r) return false;
    // Its own hours, that very day; a meal only while they serve it.
    const stay = slot.meal ? 45 : p.g.includes('inside') || p.g.includes('spa') ? 60 : 30;
    if (base.h && !during(rangesOn(base.h, base.s), at, at + stay)) return false;
    if (slot.meal && p.m && (slot.meal !== 'b' || p.m.b) && !during(rangesOn(p.m[slot.meal]), at, at + 15)) return false;
    if (slot.meal && !base.h && !p.m) return false;
    if (p.g.includes('market') && !base.h) return false;
    if (p.f && (at < 600 || at > 960)) return false;
    // No dearer than most with kids.
    if (pick.who === 'kids' && p.e > 3) return false;
    return true;
  }
  function score(p, slot, last, used) {
    let s = p.o ? 4 : p.p.p ? 1 : -2;
    s -= slot.takes.findIndex((g) => p.g.includes(g)) * 1.6;
    if (p.g.includes('market')) s += 4;
    const suits = { e: 'em', b: 'em', m: 'emx', l: 'lx', a: 'ax', s: 's', d: 's', t: 'al' }[slot.id];
    if (p.t && suits.includes(p.t)) s += 2;
    if (p.w === pick.where) s += 7.5;
    // Noosa has few spots for a dog, and Sunshine's off-lead end is just over the hill.
    else if (p.w !== 'noosa') s -= pick.who === 'dog' && p.w === 'coast' ? 8 : 20;
    if (p.a === 'coolum') s -= 1.5;
    if (p.v && (slot.id === 'l' || slot.id === 'd')) s += 0.7;
    if (pick.who === 'kids' && p.k === 2) s += 2.5;
    if (pick.who === 'kids' && slot.meal && p.e > 2) s -= 2;
    if (pick.who === 'mates' && (slot.id === 'l' || slot.id === 'd') && p.y) s += 2.5;
    if (pick.who === 'dog' && p.d) s += 4;
    if (N.saved.has(p.i)) s += 5;
    if (last) s -= Math.min(km(last.p, p.p), 40) * (pick.where === 'hinterland' ? 0.22 : 0.5);
    // Not the same sort of place twice, meals aside.
    const kind = p.p.m.split(' · ')[0];
    if (used.some((u) => u.p.m.split(' · ')[0] === kind)) s -= slot.meal ? 1.5 : pick.who === 'dog' ? 2 : 5;
    return s + roll(`${pick.day}${pick.who}${turn}${slot.id}${p.i}`) * 3.5;
  }
  /**
   * The place for a slot. "Show me another" has to change the day (Sam, 30 Dec 2026: it kept about half the
   * stops, and sometimes all of them): so a place they haven't been shown comes first, the best of those, and
   * once a slot has none left it goes back to the one shown longest ago. It stays in the part of town they
   * asked for, unless all that suits there was in the day they've just turned down.
   */
  const CLOSE_ENOUGH = 9; // a fresh place this far behind the best isn't worth showing for its own sake
  function choose(can, slot, last, used) {
    const rated = can.map((p) => ({ p, s: score(p, slot, last, used) })).filter((r) => r.s > -6).sort((a, b) => b.s - a.s);
    const shownAt = (r) => seen.map((day) => day.includes(r.p.i)).lastIndexOf(true);
    const near = rated.filter((r) => r.p.w === pick.where);
    const from = near.length > 1 && near.some((r) => !seen.length || shownAt(r) < seen.length - 1) ? near : rated;
    const fresh = from.find((r) => shownAt(r) < 0 && r.s > from[0].s - CLOSE_ENOUGH);
    const best = fresh || [...from].sort((a, b) => shownAt(a) - shownAt(b))[0];
    return best && best.p;
  }
  /** The day: [{ slot, at, p }]. */
  function plan() {
    const set = mine().map((s) => {
      const b = base.get(s.i);
      return { mine: true, at: s.t, say: s.n, slot: { id: `x-${s.i}`, at: s.t, say: '' }, p: by.get(s.i) || { i: s.i, g: [], p: b } };
    });
    set.sort((a, b) => a.at - b.at);
    if (set.length && !fill) return set;
    const eats = (d) => ['restaurants', 'cafes', 'bars'].includes(d.p.p.c);
    const meals = { b: [330, 645], l: [660, 900], d: [1020, 1290] };
    const day = [...set];
    for (const slot of slots()) {
      // Something of theirs already has that time, or that meal.
      if (set.some((d) => Math.abs(d.at - slot.at) < 70 || (slot.meal && eats(d) && d.at >= meals[slot.meal][0] && d.at < meals[slot.meal][1]))) continue;
      if (own.get(slot.id) === '') continue;
      if (pick.day === N.now().date && slot.at < N.now().mins + 10) continue;
      const used = day.map((d) => d.p);
      const mine = own.get(slot.id) && by.get(own.get(slot.id));
      if (mine && !used.includes(mine)) {
        day.push({ slot, at: slot.at, p: mine });
        continue;
      }
      const kept = [...own.values()];
      const can = all.filter((p) => !used.includes(p) && !(p.g.includes('spa') && used.some((u) => u.g.includes('spa'))) && !kept.includes(p.i) && fits(p, slot, slot.at));
      const last = day.filter((d) => d.at <= slot.at).sort((a, b) => a.at - b.at).map((d) => d.p).at(-1);
      const best = choose(can, slot, last, used);
      if (best) day.push({ slot, at: slot.at, p: best });
    }
    return day.sort((a, b) => a.at - b.at);
  }
  const options = (slot, day) => all.filter((p) => !day.some((d) => d.p === p) && fits(p, slot, slot.at) && score(p, slot, undefined, []) > -8);

  // ---------------------------------------------------------------- the page

  const farWords = (n) => (n < 0.15 ? 'Right by the last stop' : n < 0.95 ? `About ${Math.max(1, Math.round(n * 10)) * 100} m from the last stop` : `About ${n < 10 ? Math.round(n * 2) / 2 : Math.round(n)} km from the last stop`);
  const link = (words, to, out2) => {
    const a = el('a', '', words);
    a.href = to;
    if (out2) a.rel = 'noopener';
    return a;
  };
  const bookLink = (words, d) => {
    const a = link(words, d.p.b, true);
    a.dataset.book = d.p.i;
    if (!['restaurants', 'cafes', 'bars'].includes(d.p.p.c)) a.dataset.tour = '';
    a.dataset.day = pick.day;
    if (d.slot.meal) a.dataset.meal = { b: 'breakfast', l: 'lunch', d: 'dinner' }[d.slot.meal];
    return a;
  };
  function note(d) {
    const { p, slot } = d;
    const b = p.p;
    const line = el('p', 'pd-n');
    if (/^Booked/.test(d.say || '')) return undefined;
    // Only for choosing the words: we never say when lifeguards are on.
    const flags = d.at >= 510 && d.at < 930;
    if (p.g.includes('beach')) line.textContent = p.z !== 1 ? 'No lifeguards here, so go for the walk and the view.' : flags ? 'Patrolled beach. Swim between the flags, while the lifeguards are on.' : 'One for a walk. The lifeguards aren’t on this time of day.';
    else if (p.f) line.append(link('Check the ferry times', N.at('ferry-times/')));
    else if (slot.meal && p.b) line.append(bookLink('Book a table', d));
    else if (p.q) line.append(p.b ? bookLink('Book ahead', d) : 'Book ahead');
    else if (p.b) line.append(bookLink('Book online', d));
    else if (!b.h && p.g.some((g) => ['easy', 'inside', 'spa', 'active', 'treat'].includes(g)) && p.g.indexOf('grass') < 0 && !/Garden|Lake|Marina/.test(b.m)) line.textContent = 'Check their hours before you go.';
    if (pick.who === 'dog' && slot.meal && !p.d) line.append(line.childNodes.length ? ', and ask about the dog' : 'Ask them about the dog first.');
    return line.childNodes.length ? line : undefined;
  }
  function openWords(d) {
    const r = (rangesOn(d.p.p.h, d.p.p.s) || []).find((x) => d.at >= x[0] && d.at < x[1]);
    if (!r) return '';
    return r[0] === 0 && r[1] >= 1440 ? '' : `Open ${N.clock(r[0])} to ${r[2] ? 'late' : N.clock(r[1])}`;
  }
  function card(d, i, day, all2) {
    const { p, slot } = d;
    const b = p.p;
    const li = el('li', `pd-s${all2 ? ' in' : ''}`);
    li.style.setProperty('--i', i);
    li.dataset.slot = slot.id;
    const when = el('div', 'pd-h', N.time(d.at));
    if (slot.say) when.append(el('small', '', slot.say));
    const body = el('div', 'pd-b');
    const img = N.photo(b, true);
    if (img) {
      const pic = el('div', 'pd-p');
      if (i < 2) img.loading = 'eager';
      pic.append(img);
      body.append(pic);
    } else body.classList.add('nopic');
    const x = el('div', 'pd-x');
    const h3 = el('h3');
    const to = N.href(b);
    h3.append(to ? link(b.n, to, !b.u) : b.n);
    const far = i ? farWords(km(day[i - 1].p.p, b)) : '';
    x.append(h3, el('p', 'pd-m', b.m));
    const facts = [openWords(d), far].filter(Boolean).join(' · ');
    if (facts) x.append(el('p', 'pd-m', facts));
    if (b.b) x.append(el('p', 'pd-i', b.b));
    if (d.say && d.say !== b.n) x.append(el('p', 'pd-n', d.say));
    const gig = whileThere(d);
    if (gig) x.append(gig);
    const n = note(d);
    if (n) x.append(n);
    // Queensland Parks' alerts for that very day.
    const shut = N.parkAlerts && N.parkAlerts.note(b.i, pick.day, b.u && to);
    if (shut) x.append(shut);
    const rain = rainWords(d);
    if (rain) x.append(el('p', 'pd-n wet', rain));
    if (b.cr && img) x.append(el('p', 'credit', b.cr));
    const acts = el('div', 'pd-a');
    const act = (icon, words, label, f) => {
      const x2 = el('button');
      x2.type = 'button';
      x2.innerHTML = `${icon}<span>${words}</span>`;
      x2.setAttribute('aria-label', label);
      if (f) x2.addEventListener('click', f);
      return x2;
    };
    const way = N.directions(el('a'), b, base.get(b.v));
    way.innerHTML = `${WAY}<span>Directions</span>`;
    way.setAttribute('aria-label', `Directions to ${b.n}`);
    if (d.mine) {
      if (d.p.p.c && !theirs.length) {
        const move = act(CLOCK, 'Change', `Change the day or time for ${b.n}`);
        move.dataset.add = b.i;
        move.dataset.name = b.n;
        acts.append(move);
      }
    } else {
      if (options(slot, day).length) acts.append(act(SWAP, 'Swap', `Swap ${b.n} for something else`, () => change(slot, d, day)));
      // Keeps this one while the rest of the day changes.
      const words = (on) => (on ? 'Kept' : 'Keep');
      const hold = act(LOCK, words(held.has(slot.id)), `Keep ${b.n} while the rest changes`, () => {
        const on = !held.has(slot.id);
        if (on) held.add(slot.id);
        else held.delete(slot.id);
        hold.setAttribute('aria-pressed', String(on));
        $('span', hold).textContent = words(on);
        nameAgain();
      });
      hold.setAttribute('aria-pressed', String(held.has(slot.id)));
      if (day.filter((o) => !o.mine).length > 1) acts.append(hold);
    }
    const off = act(OFF, '', `Take ${b.n} out`, () => {
      if (d.mine) {
        if (theirs.length) theirs = theirs.filter((s) => s.i !== b.i);
        else {
          quiet = true;
          N.days.remove([b.i]);
          quiet = false;
        }
        draw(false, undefined, `${b.n} taken out`);
        showPicks();
        return;
      }
      keep(day);
      own.set(slot.id, '');
      held.delete(slot.id);
      gone.add(slot.id);
      draw(false, undefined, `${b.n} taken out`);
      const next = $('.pd-back button', out);
      if (next) next.focus({ preventScroll: true });
    });
    off.className = 'off';
    off.title = 'Take it out';
    acts.append(way, off);
    x.append(acts);
    body.append(x, N.saveButton(b.i, b.n));
    li.append(when, body);
    return li;
  }
  /** Holds every stop as it is, so changing one leaves the rest alone. */
  const keep = (day) => day.forEach((d) => d.mine || own.set(d.slot.id, d.p.i));
  let quiet = false; // our own change to the plan, already drawn
  function change(slot, d, day) {
    keep(day);
    const away = passed.get(slot.id) || [];
    away.push(d.p.i);
    let left = options(slot, day).filter((p) => !away.includes(p.i));
    if (!left.length) {
      // Been through them all: round again.
      passed.set(slot.id, [d.p.i]);
      left = options(slot, day);
    } else passed.set(slot.id, away);
    const at = day.indexOf(d);
    const used = day.filter((o) => o !== d).map((o) => o.p);
    const best = left.map((p) => [score(p, slot, at ? day[at - 1].p : undefined, used), p]).sort((a, b) => b[0] - a[0])[0];
    if (!best) return;
    own.set(slot.id, best[1].i);
    held.delete(slot.id);
    draw(false, slot.id, `${best[1].p.n} instead of ${d.p.p.n}`);
  }

  // ---------------------------------------------------------------- another day, and the one before

  const loose = () => $$('.pd-s', out).some((li) => li.dataset.slot[1] !== '-' && !held.has(li.dataset.slot));
  const anotherWords = () => (held.size ? 'Change the rest' : 'Show me another');
  /** Keeping a stop changes what the buttons will do, not the day. */
  function nameAgain() {
    $$('[data-again]', out).forEach((b) => {
      $('span', b).textContent = anotherWords();
      b.disabled = !loose();
    });
  }
  /** The picks can fill the screen, so a new day is brought up to where it can be seen. */
  function showDay() {
    const t = $('.pd-t', out);
    const top = t.getBoundingClientRect().top;
    const first = $('.pd-s', out);
    if (top < 70 || (first && first.getBoundingClientRect().bottom > innerHeight)) t.scrollIntoView({ block: 'start', behavior: N.still ? 'auto' : 'smooth' });
    const b = $('[data-again]', out);
    if (b) b.focus({ preventScroll: true });
  }
  function another(day) {
    const fresh = day.filter((d) => !d.mine);
    const keeping = held.size > 0;
    before.push({ own: new Map([...own, ...fresh.map((d) => [d.slot.id, d.p.i])]), passed: new Map(passed), turn, seen, held: new Set(held), gone: new Set(gone) });
    seen = [...seen, [...fresh.map((d) => d.p.i), ...[...passed.values()].flat()]];
    own.clear();
    fresh.forEach((d) => held.has(d.slot.id) && own.set(d.slot.id, d.p.i));
    gone.forEach((id) => own.set(id, ''));
    passed.clear();
    turn = (turn + 1) % 100;
    draw(true);
    showDay();
    N.say(keeping ? 'The rest of the day changed' : 'Another day');
  }
  function goBack() {
    const last = before.pop();
    if (!last) return;
    own.clear();
    last.own.forEach((v, k) => own.set(k, v));
    passed.clear();
    last.passed.forEach((v, k) => passed.set(k, v));
    ({ turn, seen, held, gone } = last);
    draw(true);
    showDay();
    N.say('The day before that one');
  }
  function putBack() {
    keep(plan());
    gone.forEach((id) => own.delete(id));
    gone = new Set();
    draw(false, undefined, 'Put back');
  }

  // ---------------------------------------------------------------- the weather, and what's on

  const LOOKS = { sun: 'sunny', part: 'mostly sunny', cloud: 'dry but cloudy' };
  /** Rain likely at an outdoor stop, and the nearest dry day (the app's weatherTip). */
  function rainWords(d) {
    const w = sky.get(pick.day);
    if (pick.kind === 'wet' || !w || !w.wetAt(d.at) || !['beaches', 'walks', 'things-to-do'].includes(d.p.p.c) || d.p.g.some((g) => g === 'inside' || g === 'spa')) return '';
    const when = `${w.light ? 'Light showers' : 'Showers'} likely around ${N.clock(Math.floor(d.at / 60) * 60)}.`;
    const today = N.now().date;
    const gap = (o) => Math.abs(Date.parse(o.date) - Date.parse(pick.day)) / 864e5 + (d.p.p.c === 'beaches' && o.sky === 'cloud' ? 3 : 0);
    const dry = [...sky.values()].filter((o) => o.date > today && o.date !== pick.day && o.outdoor).sort((a, b) => gap(a) - gap(b) || a.date.localeCompare(b.date))[0];
    return dry ? `${when} ${dry.date === N.addDays(today, 1) ? 'Tomorrow' : dry.name} looks ${LOOKS[dry.sky] || 'dry'} and ${dry.hi}°.` : `${when} Maybe swap in something indoors.`;
  }
  let listed = []; // the week's listings (map/search.json)
  /** Something on at a stop while they're there. */
  function whileThere(d) {
    const row = listed.find((r) => r[2] === pick.day && r[9] === d.p.i && r[0] !== d.p.p.n && (r[7] || []).some(([s, e]) => s <= d.at + 90 && e > d.at + 10));
    if (!row) return undefined;
    const line = el('p', 'pd-n gig', 'On then: ');
    line.append(link(row[0], N.at(`whats-on/#${pick.day}`)), `, ${row[3][0].toLowerCase()}${row[3].slice(1)}`);
    return line;
  }

  const WHO = { us: 'for two', mates: 'with mates', kids: 'with the kids', dog: 'with the dog' };
  // An iPad says it's a Mac, but no Mac has a touch screen. The app is only on Apple's phones and tablets.
  const APPLE = /iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const KIND = { easy: 'A slow day', out: 'A day out', wet: 'A wet day' };
  const WHERE = { noosa: 'in Noosa', coast: 'down the coast', hinterland: 'in the hinterland' };
  function address(day) {
    const q = new URLSearchParams();
    for (const k of ['who', 'kind', 'where']) q.set(k, pick[k]);
    q.set('day', pick.day);
    if (turn) q.set('n', turn);
    const full = new URLSearchParams(q);
    const slotsNow = slots();
    full.set('s', slotsNow.map((s) => { const d = day.find((o) => o.slot.id === s.id); return `${s.id}.${d ? d.p.i : ''}`; }).join(','));
    // What another day holds depends on the ones before it, so the address names its stops.
    if (own.size || turn) q.set('s', full.get('s'));
    const set = day.filter((d) => d.mine).map((d) => `${d.p.i}.${d.at}`).join(',');
    if (set) {
      full.set('x', set);
      if (theirs.length) q.set('x', set);
      if (day.every((d) => d.mine)) {
        full.delete('s');
        for (const at of [q, full]) ['who', 'kind', 'where'].forEach((k) => at.delete(k));
      }
    }
    try {
      history.replaceState(null, '', `${location.pathname}?${decodeURIComponent(q)}`);
    } catch { /* a page shown inside another can't change its address */ }
    return `${location.origin}${location.pathname}?${decodeURIComponent(full)}`;
  }
  const button = (words, cls, act) => {
    const b = el('button', cls, words);
    b.type = 'button';
    b.addEventListener('click', act);
    return b;
  };
  function draw(fresh, focus, said) {
    const day = plan();
    const url = address(day);
    const title = el('div', 'pd-t');
    const at = new Date(`${pick.day}T00:00:00Z`);
    const set = day.filter((d) => d.mine);
    const extra = day.length - set.length;
    // Who's coming and what kind of day only matter once there's something to suggest.
    $$('.pd-q', form).forEach((q, i) => (q.hidden = i > 0 && set.length > 0 && !fill));
    const h2 = el('h2', '', set.length ? `${theirs.length ? 'A plan for' : 'Your'} ${DAYS[dayOf(pick.day)]} ${at.getUTCDate()}` : `${KIND[pick.kind]} ${WHERE[pick.where]} ${WHO[pick.who]}`);
    const words = el('div');
    const w = sky.get(pick.day);
    words.append(h2, el('p', '', [set.length ? '' : `${DAYS[dayOf(pick.day)]} ${at.getUTCDate()} ${MONTHS[at.getUTCMonth()]}`, w ? `${w.hi}°, ${w.words[0].toLowerCase()}${w.words.slice(1)}` : ''].filter(Boolean).join(' · ')));
    title.append(words);
    const again = (cls) => {
      const b = button('', cls, () => another(day));
      b.innerHTML = `${SWAP}<span>${anotherWords()}</span>`;
      b.dataset.again = '';
      return b;
    };
    if (extra || before.length) {
      const group = el('div', 'pd-g');
      if (extra) group.append(again(''));
      if (before.length) {
        const back = button('', 'rnd', goBack);
        back.innerHTML = BACK;
        back.title = 'Go back to the last day';
        back.setAttribute('aria-label', 'Go back to the last day');
        group.append(back);
      }
      title.append(group);
    }
    const list = el('ol', 'pd-l');
    list.append(...day.map((d, i) => card(d, i, day, fresh || d.slot.id === focus)));
    out.replaceChildren(title, list);
    if (gone.size) {
      const names = slots().filter((o) => gone.has(o.id)).map((o) => (o.id === 's' ? 'Sunset' : o.say));
      const said = names.map((n, i) => (i ? n.toLowerCase() : n));
      const line = el('p', 'pd-back', `${said.length > 1 ? `${said.slice(0, -1).join(', ')} and ${said.at(-1)}` : said[0]} taken out. `);
      line.append(button('Put back', '', putBack));
      out.append(line);
    }
    if (set.length ? christmas() : day.length < 3 || christmas()) {
      const e = el('p', 'pd-e');
      if (christmas()) e.append('Most places are shut on Christmas Day. ', link('See who’s open', N.at('christmas-day/')), '.');
      else if (pick.day === N.now().date) e.append('There’s not much of today left. ', button('Plan tomorrow', 'pd-tm', () => $(`button[value="${dates[1]}"]`, form).click()));
      else e.append('Not much fits all of those. Try another day, or another part of Noosa.');
      list.before(e);
      e.style.marginBottom = day.length ? '24px' : '0';
    }
    if (day.length) {
      const acts = el('div', 'pd-do');
      const ids = day.map((d) => d.p.i);
      // Suggestions become theirs, at the times shown.
      const keepAll = button(theirs.length ? 'Keep this plan' : set.length ? 'Add these to my plan' : 'Put it in my plan', 'btn', () => {
        const kept = mine();
        const list = day.map((d) => ({ i: d.p.i, d: pick.day, t: d.at, n: (kept.find((s) => s.i === d.p.i) || {}).n }));
        theirs = [];
        afresh();
        fill = false;
        quiet = true;
        N.days.put(list);
        quiet = false;
        showPicks();
        draw(false, undefined, 'It’s in your plan');
        N.toast('It’s in your plan');
      });
      const fillIn = button('Fill in the rest', 'btn', () => {
        fill = true;
        afresh();
        draw(true, undefined, 'Suggestions added round your stops');
      });
      const first = extra || theirs.length ? keepAll : day.length < 7 && !christmas() && !(pick.day === N.now().date && N.now().mins > 1080) ? fillIn : undefined;
      const share = button(navigator.share ? 'Send it to someone' : 'Copy the link', 'btn line', async () => {
        const words = `${h2.textContent}, ${DAYS[dayOf(pick.day)]} ${at.getUTCDate()}`;
        try {
          if (navigator.share) await navigator.share({ title: words, url });
          else {
            await navigator.clipboard.writeText(url);
            share.textContent = 'Link copied';
            setTimeout(() => (share.textContent = 'Copy the link'), 2500);
          }
        } catch (err) {
          if (err && err.name === 'AbortError') return;
          if ($('.pd-link', acts)) return;
          const w = el('label', 'pd-link');
          const i = el('input');
          i.readOnly = true;
          i.value = url;
          i.setAttribute('aria-label', 'The link to this day');
          w.append(i);
          acts.append(w);
          i.select();
        }
      });
      const onMap = link('See it on the map', N.at(`map/?ids=${ids.join(',')}`));
      onMap.className = 'btn line';
      if (first) acts.append(first);
      if (extra) acts.append(again('btn line'));
      acts.append(share, onMap);
      if (set.length && !extra && !theirs.length) acts.append(button('Add to calendar', 'btn line', () => calendar(day)));
      acts.append(button('Print', 'btn line pd-print', () => window.print()));
      out.append(acts, el('p', 'pd-u', 'Times are a guide, and distances are straight lines. Hours come from each venue’s own website, so ring ahead if it matters.'));
      if (w) {
        const by = el('span', '', ' Weather by ');
        by.append(link('Open-Meteo.com', 'https://open-meteo.com/', true), '.');
        $('.pd-u', out).append(by);
      }
      if (APPLE) {
        const inApp = el('p', 'pd-u', 'Got the Noosa App? ');
        inApp.append(link('Open this day in it', url.replace(/^[^?]*/, 'noosa://plan')));
        out.append(inApp);
      }
      alsoOn(day);
    }
    if (focus) {
      const b = $(`[data-slot="${focus}"] .pd-a button`, out);
      if (b) b.focus({ preventScroll: true });
    }
    if (said) N.say(said);
  }
  /** The day as a calendar file, an hour a stop. Noosa is ten hours ahead of UTC all year. */
  function calendar(day) {
    const from = Date.parse(`${pick.day}T00:00:00Z`) - 36e6;
    const stamp = (mins) => `${new Date(from + mins * 6e4).toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`;
    const safe = (s) => String(s || '').replace(/([\\,;])/g, '\\$1').replace(/\s+/g, ' ');
    const made = `${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`;
    const events = day.map((d) => ['BEGIN:VEVENT', `UID:${pick.day}-${d.p.i}@noosaapp.com.au`, `DTSTAMP:${made}`, `DTSTART:${stamp(d.at)}`, `DTEND:${stamp(d.at + 60)}`, `SUMMARY:${safe(d.p.p.n)}`, ...(d.say ? [`DESCRIPTION:${safe(d.say)}`] : []), `LOCATION:${safe(d.p.p.m.split(' · ').pop())}`, `GEO:${d.p.p.y};${d.p.p.x}`, 'END:VEVENT'].join('\r\n'));
    const a = el('a');
    a.href = URL.createObjectURL(new Blob([['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Noosa App//Plan a day//EN', ...events, 'END:VCALENDAR', ''].join('\r\n')], { type: 'text/calendar' }));
    a.download = `noosa-${pick.day}.ics`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  /** What's on that day, from the week's listings, under the plan. */
  function alsoOn(day) {
    const there = new Set(day.map((d) => d.p.i));
    const venues = new Set();
    const start = (r) => ((r[7] || [])[0] || [0])[0];
    // One a venue, the one-offs ahead of the weekly ones, then in the order they start.
    const rows = listed
      .filter((r) => r[2] === pick.day && !there.has(r[9]) && (pick.who !== 'kids' || !/music|trivia|karaoke/i.test(`${r[4]} ${r[0]}`)))
      .filter((r) => !venues.has(r[1]) && venues.add(r[1]))
      .sort((a, b) => (b[8] || 0) - (a[8] || 0) || start(a) - start(b))
      .slice(0, 3)
      .sort((a, b) => start(a) - start(b));
    const nye = pick.day.slice(5) === '12-31';
    if (!rows.length && !nye) return;
    const w = el('div', 'pd-on');
    const ul = el('ul');
    rows.forEach((r) => ul.append(el('li', '', `${r[0]}${r[0] === r[1] ? '' : ` at ${r[1]}`}, ${r[3][0].toLowerCase()}${r[3].slice(1)}`)));
    const more = el('li');
    more.append(nye ? link('Fireworks and everything on that night', N.at('new-years-eve/')) : link('Everything on that day', N.at(`whats-on/#${pick.day}`)));
    ul.append(more);
    w.append(el('h3', '', 'Also on that day'), ul);
    $('.pd-u', out).after(w);
  }

  form.hidden = false;
  showPicks();
  out.append(el('p', 'pd-e', 'Putting your day together'));
  // The forecast and the listings are extras: the day doesn't wait long for them, and fills them in when they land.
  const setSky = (days) => (sky = new Map(days.map((d) => [d.date, d])));
  const weather = N.forecast ? N.forecast().then(setSky).catch(() => {}) : Promise.resolve();
  const gigs = fetch(N.at('map/search.json')).then((r) => (r.ok ? r.json() : {})).then((f) => (listed = f.week || [])).catch(() => {});
  const parks = N.parkAlerts ? N.parkAlerts.ready : Promise.resolve();
  let parksIn = false;
  parks.then(() => (parksIn = true));
  const soon = Promise.race([Promise.all([weather, gigs, parks]), new Promise((f) => setTimeout(f, 1500))]);
  Promise.all([N.places(), fetch(N.at(box.dataset.more)).then((r) => (r.ok ? r.json() : Promise.reject(r.status))), soon]).then(
    ([file, more]) => {
      base = new Map(file.places.map((p) => [p.i, p]));
      all = more.filter((p) => base.has(p.i)).map((p) => Object.assign(p, { p: base.get(p.i) }));
      by = new Map(all.map((p) => [p.i, p]));
      followSky();
      const early = sky.size > 0 && listed.length > 0 && parksIn;
      showPicks();
      draw(true);
      // Late to land: their lines go in, the day itself stays as it is.
      if (!early) Promise.all([weather, gigs, parks]).then(() => draw(false));
      // A stop moved, booked or taken out in a sheet, or in another tab.
      N.days.onChange(() => {
        if (quiet) return;
        showPicks();
        draw(false);
      });
    },
    () => out.replaceChildren(el('p', 'pd-e', 'The planner didn’t load. Check your connection and try again.')),
  );
})();
