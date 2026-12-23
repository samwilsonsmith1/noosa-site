// Plan a day: puts a day together from the app's own places, for the picks at the top of the page.
// What each place is good for comes from map/plan.json (scripts/plan-page.mjs); its hours, photo and
// words from map/places.json. The address keeps the day, so a link opens the same one.
(() => {
  const N = window.Noosa;
  const box = document.getElementById('plan');
  if (!N || !box) return;
  const { $, $$, el } = N;
  const form = $('.pd-ask', box);
  const out = $('.pd', box);
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const dayOf = (date) => new Date(`${date}T00:00:00Z`).getUTCDay();
  const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  const SWAP = svg('M4 8h13l-3.500-3.500M20 16H7l3.500 3.500');
  const OFF = svg('M6 6l12 12M18 6L6 18');

  // ---------------------------------------------------------------- the picks

  const now = N.now();
  const DEFAULT = { who: 'us', kind: 'easy', where: 'noosa' };
  const asked = new URLSearchParams(location.search);
  const allowed = (name) => $$(`button[data-q="${name}"]`, form).map((b) => b.value);
  const pick = Object.fromEntries(Object.entries(DEFAULT).map(([k, v]) => [k, allowed(k).includes(asked.get(k)) ? asked.get(k) : v]));
  const dates = [0, 1, 2, 3, 4, 5, 6].map((n) => N.addDays(now.date, n));
  // From lunchtime on, the day to plan is tomorrow.
  pick.day = dates.includes(asked.get('day')) ? asked.get('day') : now.mins < 660 ? dates[0] : dates[1];
  let turn = Math.max(0, Math.min(99, parseInt(asked.get('n'), 10) || 0));
  // Where the day in the address was changed by hand: slot -> place, or '' for taken out.
  const own = new Map((asked.get('s') || '').split(',').map((s) => s.split('.')).filter(([slot, id]) => slot && id !== undefined && /^[a-z0-9-]*$/.test(id)));
  const passed = new Map(); // slot -> places already swapped away

  $('[data-days]', form).append(
    ...dates.map((date, i) => {
      const b = el('button', 'f', i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : `${DAYS[dayOf(date)].slice(0, 3)} ${Number(date.slice(8))}`);
      b.type = 'button';
      b.dataset.q = 'day';
      b.value = date;
      return b;
    }),
  );
  const chips = $$('button[data-q]', form);
  const showPicks = () => chips.forEach((c) => c.setAttribute('aria-pressed', String(pick[c.dataset.q] === c.value)));
  chips.forEach((c) =>
    c.addEventListener('click', () => {
      if (pick[c.dataset.q] === c.value) return;
      pick[c.dataset.q] = c.value;
      own.clear();
      passed.clear();
      turn = 0;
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
      { id: 'a', at: 870, takes: pick.who === 'mates' ? ['drink', 'easy'] : ['easy', 'treat', 'inside'], say: 'Arvo' },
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
    else if (p.w !== 'noosa') s -= 20;
    if (p.a === 'coolum') s -= 1.5;
    if (p.v && (slot.id === 'l' || slot.id === 'd')) s += 0.7;
    if (pick.who === 'kids' && p.k === 2) s += 2.5;
    if (pick.who === 'kids' && slot.meal && p.e > 2) s -= 2;
    if (pick.who === 'dog' && p.d) s += 4;
    if (N.saved.has(p.i)) s += 5;
    if (last) s -= Math.min(km(last.p, p.p), 40) * (pick.where === 'hinterland' ? 0.22 : 0.5);
    // Not the same sort of place twice, meals aside.
    const kind = p.p.m.split(' · ')[0];
    if (used.some((u) => u.p.m.split(' · ')[0] === kind)) s -= slot.meal ? 1.5 : 5;
    return s + roll(`${pick.day}${turn}${slot.id}${p.i}`) * 3.5;
  }
  /** The day: [{ slot, at, p }]. */
  function plan() {
    const day = [];
    for (const slot of slots()) {
      if (own.get(slot.id) === '') continue;
      if (pick.day === N.now().date && slot.at < N.now().mins + 10) continue;
      const used = day.map((d) => d.p);
      const mine = own.get(slot.id) && by.get(own.get(slot.id));
      if (mine && !used.includes(mine)) {
        day.push({ slot, at: slot.at, p: mine });
        continue;
      }
      const away = passed.get(slot.id) || [];
      const kept = [...own.values()];
      const can = all.filter((p) => !used.includes(p) && !(p.g.includes('spa') && used.some((u) => u.g.includes('spa'))) && !kept.includes(p.i) && fits(p, slot, slot.at));
      const fresh = can.filter((p) => !away.includes(p.i));
      const last = used.at(-1);
      const best = fresh.map((p) => [score(p, slot, last, used), p]).sort((a, b) => b[0] - a[0])[0];
      if (best && best[0] > -6) day.push({ slot, at: slot.at, p: best[1], more: can.length > 1 });
    }
    return day;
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
  function note(d) {
    const { p, slot } = d;
    const b = p.p;
    const line = el('p', 'pd-n');
    if (p.g.includes('beach')) line.textContent = p.z === 1 ? 'Patrolled beach. Swim between the flags, while the lifeguards are on.' : 'No lifeguards here, so go for the walk and the view.';
    else if (p.f) line.append(link('Check the ferry times', N.at('ferry-times/')));
    else if (slot.meal && p.b) line.append(link('Book a table', p.b, true));
    else if (p.q) line.append(p.b ? link('Book ahead', p.b, true) : 'Book ahead');
    else if (p.b) line.append(link('Book online', p.b, true));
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
    when.append(el('small', '', slot.say));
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
    const n = note(d);
    if (n) x.append(n);
    if (b.cr && img) x.append(el('p', 'credit', b.cr));
    const acts = el('div', 'pd-a');
    if (options(slot, day).length) {
      const swap = el('button');
      swap.type = 'button';
      swap.innerHTML = `${SWAP}<span>Swap</span>`;
      swap.setAttribute('aria-label', `Swap ${b.n} for something else`);
      swap.addEventListener('click', () => change(slot, d, day));
      acts.append(swap);
    }
    const off = el('button');
    off.type = 'button';
    off.innerHTML = `${OFF}<span>Take out</span>`;
    off.setAttribute('aria-label', `Take ${b.n} out`);
    off.addEventListener('click', () => {
      keep(day);
      own.set(slot.id, '');
      draw(false, undefined, `${b.n} taken out`);
      const next = $('.pd-a button', out) || $('.pd-t button', out);
      if (next) next.focus({ preventScroll: true });
    });
    acts.append(off);
    x.append(acts);
    body.append(x, N.saveButton(b.i, b.n));
    li.append(when, body);
    return li;
  }
  /** Holds every stop as it is, so changing one leaves the rest alone. */
  const keep = (day) => day.forEach((d) => own.set(d.slot.id, d.p.i));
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
    draw(false, slot.id, `${best[1].p.n} instead of ${d.p.p.n}`);
  }

  const WHO = { us: 'for two', mates: 'with mates', kids: 'with the kids', dog: 'with the dog' };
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
    if (own.size) q.set('s', full.get('s'));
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
    const h2 = el('h2', '', `${KIND[pick.kind]} ${WHERE[pick.where]} ${WHO[pick.who]}`);
    title.append(h2);
    if (day.length) {
      title.append(button('Show me another', '', () => {
        own.clear();
        passed.clear();
        turn = (turn + 1) % 100;
        draw(true);
        N.say('Another day');
      }));
    }
    const list = el('ol', 'pd-l');
    list.append(...day.map((d, i) => card(d, i, day, fresh || d.slot.id === focus)));
    out.replaceChildren(title, list);
    if (day.length < 3 || christmas()) {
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
      const saveAll = button('Save them all', 'btn', () => {
        N.saved.set([...ids, ...N.saved.all().filter((id) => !ids.includes(id))]);
        saveAll.textContent = 'Saved';
        N.say('All saved');
      });
      if (ids.every((id) => N.saved.has(id))) saveAll.textContent = 'Saved';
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
      acts.append(saveAll, share, onMap, button('Print', 'btn line pd-print', () => window.print()));
      out.append(acts, el('p', 'pd-u', 'Times are a guide, and distances are straight lines. Hours come from each venue’s own website, so ring ahead if it matters.'));
      alsoOn(day);
    }
    if (focus) {
      const b = $(`[data-slot="${focus}"] .pd-a button`, out);
      if (b) b.focus({ preventScroll: true });
    }
    if (said) N.say(said);
  }
  /** What's on that day, from the week's listings, under the plan. */
  let week;
  function alsoOn(day) {
    week = week || fetch(N.at('map/search.json')).then((r) => (r.ok ? r.json() : { week: [] })).catch(() => ({ week: [] }));
    const date = pick.day;
    week.then((file) => {
      if (date !== pick.day || $('.pd-on', out)) return;
      const names = new Set(day.map((d) => d.p.p.n));
      const kids = pick.who === 'kids';
      const rows = (file.week || []).filter((r) => r[2] === date && !names.has(r[1]) && (!kids || !/music|trivia/.test(r[4]))).slice(0, 3);
      if (!rows.length) return;
      const w = el('div', 'pd-on');
      const ul = el('ul');
      rows.forEach((r) => ul.append(el('li', '', `${r[0]}${r[0] === r[1] ? '' : ` at ${r[1]}`}, ${r[3][0].toLowerCase()}${r[3].slice(1)}`)));
      const more = el('li');
      more.append(link('Everything on that day', N.at(`whats-on/#${date}`)));
      ul.append(more);
      w.append(el('h3', '', 'Also on that day'), ul);
      $('.pd-u', out).after(w);
    });
  }

  form.hidden = false;
  showPicks();
  out.append(el('p', 'pd-e', 'Putting your day together'));
  Promise.all([N.places(), fetch(N.at(box.dataset.more)).then((r) => (r.ok ? r.json() : Promise.reject(r.status)))]).then(
    ([file, more]) => {
      const base = new Map(file.places.map((p) => [p.i, p]));
      all = more.filter((p) => base.has(p.i)).map((p) => Object.assign(p, { p: base.get(p.i) }));
      by = new Map(all.map((p) => [p.i, p]));
      draw(true);
    },
    () => out.replaceChildren(el('p', 'pd-e', 'The planner didn’t load. Check your connection and try again.')),
  );
})();
