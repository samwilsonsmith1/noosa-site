// The bus times page's planner and live buses (Sam, 2 Jan 2027: "do the same thing for buses as we did
// for the ferry times ... make sure it's as accurate as possible"): which bus to catch from where you
// are, when it gets in, and where the buses are right now. The rules are the app's (js/bus-core.js);
// js/buses.js fetches the timetable and keeps asking where the buses are.
//
// A time says "Live" only while that bus is being tracked. Everything else says it's the timetable.
// Where someone is stays in their browser. It's only asked for when they tap, and never sent or kept.
(() => {
  const d = document;
  const N = window.Noosa;
  const B = window.NoosaBus;
  const box = d.getElementById('trip');
  const live = d.getElementById('live');
  if (!N || !B || !N.buses || !box || !live) return;
  const { said, feed, exact } = N.buses;
  const { el } = N;
  const $ = (q, from = box) => from.querySelector(q);
  const svg = (path) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
  const TICK = svg('M5 12.5l4.500 4.500L19 7.500');
  const ME = svg('M3 11l18-8-8 18-2-8z');
  const HERE_MAX_KM = 40; // further off than this they aren't in Noosa yet

  let net;
  let here; // [lat, lng], only ever in this page
  const ends = [undefined, undefined]; // a place, or 'here' for where they are
  let later; // { days, mins } once they've picked a time
  let open; // the trip that's unfolded
  let shut = false; // they folded it up themselves

  // ---------------------------------------------------------------- picking a stop

  const pickers = [0, 1].map((which) => {
    const frame = box.querySelectorAll('.tr-e')[which];
    const button = $('.tr-pick', frame);
    const face = $('span', button);
    const panel = el('div', 'bp');
    const find = el('input');
    const list = el('ul');
    const title = which ? 'Where are you going?' : 'Where are you getting on?';
    panel.hidden = true;
    list.id = `bp-${which}`;
    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-label', title);
    for (const [k, v] of Object.entries({ type: 'search', placeholder: 'Find a stop or a street', 'aria-label': title, role: 'combobox', 'aria-expanded': 'true', 'aria-controls': list.id, 'aria-autocomplete': 'list', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'done' })) find.setAttribute(k, v);
    panel.append(find, list);
    frame.append(panel);
    let at = -1;
    let rows = [];
    const move = (to, by) => {
      at = Math.max(0, Math.min(rows.length - 1, to));
      [...list.querySelectorAll('[role=option]')].forEach((li, i) => li.classList.toggle('at', i === at));
      const li = list.querySelectorAll('[role=option]')[at];
      if (!li) return find.removeAttribute('aria-activedescendant');
      find.setAttribute('aria-activedescendant', li.id);
      if (by) li.scrollIntoView({ block: 'nearest' });
    };
    const shutIt = (back) => {
      if (panel.hidden) return;
      panel.hidden = true;
      button.setAttribute('aria-expanded', 'false');
      if (back) button.focus({ preventScroll: true });
    };
    const choose = (to) => {
      shutIt(true);
      if (to === 'here' && !here) return locate();
      const other = ends[1 - which];
      // Both the same: the other one takes what this one was.
      if (to && to === other) ends[1 - which] = ends[which];
      ends[which] = to;
      changed();
    };
    const fill = () => {
      const typed = find.value.trim();
      const kms = here && B.busKms(net, here);
      const km = (p) => (kms ? kms[net.places.indexOf(p)] : undefined);
      const found = typed ? B.findBusPlaces(net, typed).slice(0, 40) : net.places.filter((p) => p.main);
      const closest = !typed && kms ? net.places.map((p, i) => [kms[i], p]).sort((a, b) => a[0] - b[0]).slice(0, 2).map((x) => x[1]) : [];
      rows = [...(!which && !typed && navigator.geolocation ? ['here'] : []), ...(which && !typed && ends[1] ? [undefined] : []), ...closest, ...found.filter((p) => !closest.includes(p))];
      list.replaceChildren(
        ...rows.map((p, i) => {
          const li = el('li');
          li.id = `${list.id}-${i}`;
          li.setAttribute('role', 'option');
          li.setAttribute('aria-selected', String(p === ends[which]));
          const text = el('div');
          if (p === 'here') {
            li.innerHTML = ME;
            text.append(el('strong', '', 'Where you are'), el('small', '', here ? 'Any stop you can walk to' : 'Uses your location'));
          } else if (!p) text.append(el('strong', '', 'Anywhere'), el('small', '', 'The next buses from your stop'));
          else {
            const name = el('strong', '', p.name);
            name.translate = false;
            const far = km(p);
            const small = el('small', closest.includes(p) ? 'near' : '');
            const where = el('span', '', closest[0] === p ? 'Closest to you' : p.main ? p.where : p.area);
            if (closest[0] !== p) where.translate = false;
            small.append(where, far === undefined ? '' : ` · ${said.distance(far)}`);
            const routes = el('small', 'bp-r', p.routes.join(' '));
            routes.translate = false;
            text.append(name, small);
            li.append(text, routes);
          }
          if (!text.isConnected && !li.contains(text)) li.append(text);
          if (p === ends[which]) li.insertAdjacentHTML('beforeend', TICK);
          li.addEventListener('click', () => choose(p));
          li.addEventListener('pointermove', () => at !== i && move(i));
          return li;
        }),
      );
      if (!rows.length) list.append(el('li', 'none', 'No stop by that name. Try the street, or the number on the sign.'));
      else if (!typed) list.append(el('li', 'none', `Type a street or a stop number for all ${net.stops.length} stops.`));
      move(typed ? 0 : Math.max(0, rows.indexOf(ends[which])));
      list.scrollTop = 0;
    };
    const show = () => {
      pickers.forEach((p) => p.shut());
      find.value = '';
      panel.hidden = false;
      button.setAttribute('aria-expanded', 'true');
      fill();
      find.focus({ preventScroll: true });
      panel.scrollIntoView({ block: 'nearest', behavior: N.still ? 'auto' : 'smooth' });
    };
    button.addEventListener('click', () => (panel.hidden ? show() : shutIt(true)));
    button.addEventListener('keydown', (e) => {
      if (panel.hidden && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        e.preventDefault();
        show();
      }
    });
    find.addEventListener('input', fill);
    find.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') move(at + (e.key === 'ArrowDown' ? 1 : -1), true);
      else if (e.key === 'Enter') rows.length && choose(rows[at]);
      else if (e.key === 'Escape') shutIt(true);
      else return;
      e.preventDefault();
    });
    frame.addEventListener('focusout', (e) => e.relatedTarget && !frame.contains(e.relatedTarget) && shutIt());
    d.addEventListener('pointerdown', (e) => !frame.contains(e.target) && shutIt());
    return {
      shut: () => shutIt(),
      face: () => {
        const p = ends[which];
        face.translate = !p || p === 'here';
        face.textContent = p === 'here' ? 'Where you are' : p ? p.name : 'Anywhere';
      },
    };
  });

  // ---------------------------------------------------------------- the answer

  const out = $('.bo-out');
  const note = $('.tr-note');
  const say = (words) => {
    note.textContent = words;
    note.hidden = !words;
  };
  const pill = (route) => {
    const b = el('b', 'bn', route);
    b.translate = false;
    return b;
  };
  const status = (how, tag = 'span') => el(tag, how.live ? 'on' : '', how.text);
  const today = () => N.now().date;
  const dayOf = (mins) => Math.floor(mins / 1440);
  /** "5:12pm", with the day when it isn't today's. Just after midnight is still tonight. */
  const timeOf = (mins, now) => `${dayOf(mins) > 0 && mins - now > 300 ? `${dayOf(mins) === 1 ? 'Tomorrow' : N.shortDay(N.addDays(today(), dayOf(mins)))} ` : ''}${said.clock(Math.floor(mins + 1e-6))}`;
  const stopName = (i) => B.busStopName(net.stops[i]);

  function tripRow(trip, now, first) {
    const li = el('li');
    const fold = el('details', 'bo');
    const head = el('summary');
    const words = el('div');
    const top = el('strong');
    const leg = trip.legs[0];
    top.append(`${timeOf(trip.setOff, now)} – ${said.clock(Math.floor(trip.arrive + 1e-6))}`);
    const line = el('span', 'bo-l');
    trip.legs.forEach((l) => line.append(pill(l.route)));
    line.append(status(B.busRunning(leg)));
    words.append(top, line);
    const side = el('div', 'bo-r');
    side.append(el('strong', '', B.busTripLong(trip)));
    const soon = B.busIn(trip.setOff, now);
    if (soon) side.append(el('span', '', soon === 'now' ? 'Go now' : soon));
    head.append(words, side);
    head.insertAdjacentHTML('beforeend', svg('M6 9l6 6 6-6'));
    fold.append(head);
    fold.dataset.key = trip.key;
    fold.open = open ? open === trip.key : first && !shut;
    fold.addEventListener('toggle', () => {
      if (fold.open) {
        open = trip.key;
        shut = false;
        out.querySelectorAll('details').forEach((o) => o !== fold && (o.open = false));
      } else if (open === trip.key || first) {
        open = undefined;
        shut = true;
      }
    });
    const steps = el('ol', 'tr-out');
    B.busSteps(net, trip, now, said).forEach((s) => {
      const step = el('li', s.kind);
      const text = el('div');
      text.append(el('strong', '', s.head), ...s.lines.map((l) => el('span', l.live ? 'on' : '', l.text)));
      step.append(text);
      if (s.kind === 'walk' && s.stop !== undefined) {
        const stop = net.stops[s.stop];
        const go = N.directions(el('a', 'tr-go', 'Directions'), { n: `${stopName(s.stop)}, bus stop`, y: stop.at[0], x: stop.at[1] });
        step.append(go);
      }
      steps.append(step);
    });
    fold.append(steps);
    const see = el('a', 'bo-m', 'See it on the map');
    see.href = N.at(`map/?show=buses&trip=${encodeURIComponent(trip.key)}&on=${N.now().date}`);
    fold.append(see);
    li.append(fold);
    return li;
  }
  function nextRow(bus, now) {
    const li = el('li', `bb${bus.off ? ' off' : ''}`);
    const text = el('div');
    const to = el('strong', '', `To ${bus.end}`);
    const how = bus.off ? { text: 'Cancelled' } : B.busRunning(bus);
    const line = el('span');
    const from = net.stops[bus.from].bay;
    line.append(status(how));
    if (from) line.append(el('span', '', ` · ${from[0].toUpperCase()}${from.slice(1)}`));
    text.append(to, line);
    const side = el('div', 'bo-r');
    side.append(el('strong', '', timeOf(bus.leave, now)));
    const soon = !bus.off && B.busIn(bus.leave, now);
    if (soon) side.append(el('span', '', soon === 'now' ? 'Now' : soon));
    li.append(pill(bus.route), text, side);
    return li;
  }
  const alertRow = (a) => {
    const li = el('li');
    const words = a.url ? el('a', '', a.head) : el('span', '', a.head);
    if (a.url) {
      words.href = a.url;
      words.rel = 'noopener';
    }
    words.translate = false;
    li.append(el('strong', '', 'From Translink'), words);
    return li;
  };
  /** The question, as an address has it. */
  const ask = () => [ends[0] && ends[0] !== 'here' ? `from=${ends[0].id}` : '', ends[1] ? `to=${ends[1].id}` : ''].filter(Boolean).join('&');

  function plan() {
    if (!net) return;
    const now = exact();
    const f = feed();
    const when = later ? later.days * 1440 + later.mins : undefined;
    const [from, to] = ends;
    const rows = [];
    const notes = [];
    let head;
    let routes = [];
    const places = [from, to].filter((p) => p && p !== 'here');
    if (!to && from === 'here') {
      // Nowhere picked yet: what's next from the closest stop.
      const near = B.busKms(net, here);
      const place = net.places[near.indexOf(Math.min(...near))];
      places.push(place);
      head = `Next buses from ${place.name}`;
      const next = B.busesFrom(net, { today: today(), now, when, place, feed: f });
      routes = next.map((b) => b.route);
      rows.push(...next.map((b) => nextRow(b, now)));
    } else if (!to) {
      head = `Next buses from ${from.name}`;
      const next = B.busesFrom(net, { today: today(), now, when, place: from, feed: f });
      routes = next.map((b) => b.route);
      rows.push(...next.map((b) => nextRow(b, now)));
    } else {
      const answer = B.planBuses(net, { today: today(), now, when, from: from === 'here' ? { here } : { place: from }, to, feed: f });
      routes = answer.trips.flatMap((t) => t.legs.map((l) => l.route));
      if (open && !answer.trips.some((t) => t.key === open)) open = undefined; // that one's gone
      answer.off.forEach((o) => notes.push(`The ${said.clock(o.due)} ${o.route} is cancelled.`));
      if (answer.risky) notes.push('One of these stops may not be in use right now. Check Translink’s note below.');
      if (answer.onFoot) notes.push(`It’s about ${answer.onFoot} min on foot, if you’d rather walk.`);
      rows.push(...answer.trips.map((t, i) => tripRow(t, now, i === 0)));
      if (!rows.length) {
        const li = el('li', 'bb');
        const text = el('div');
        const go = el('a', '', 'Translink’s journey planner');
        go.href = 'https://jp.translink.com.au/plan-your-journey/journey-planner';
        go.rel = 'noopener';
        text.append(el('strong', '', B.NO_BUSES.head), el('span', '', B.NO_BUSES.text), go);
        li.append(text);
        rows.push(li);
      }
    }
    const parts = [];
    if (head) parts.push(el('h3', '', head));
    if (rows.length) {
      const ol = el('ol', 'bo-list');
      ol.append(...rows);
      parts.push(ol);
    } else parts.push(el('p', 'tr-p', 'No buses in the next week.'));
    notes.forEach((words) => parts.push(el('p', 'tr-note', words)));
    const alerts = B.busAlerts(net, f, { routes, places, away: when && when - now });
    if (alerts.length) {
      const ul = el('ul', 'ba');
      ul.append(...alerts.map(alertRow));
      parts.push(ul);
    }
    const key = parts.map((p) => p.outerHTML).join('');
    if (out.dataset.was === key) return;
    const was = d.activeElement && d.activeElement.closest && d.activeElement.closest('details.bo');
    const focus = was && out.contains(was) ? was.dataset.key : undefined;
    out.replaceChildren(...parts);
    out.dataset.was = key;
    if (focus) [...out.querySelectorAll('details.bo')].find((o) => o.dataset.key === focus)?.querySelector('summary').focus({ preventScroll: true });
  }
  function changed() {
    open = undefined;
    shut = false;
    pickers.forEach((p) => p.face());
    try {
      history.replaceState(null, '', `${location.pathname}${ask() ? `?${ask()}` : ''}${location.hash}`);
    } catch { /* a page shown inside another can't change its address */ }
    plan();
  }
  const find = $('.tr-me');
  if (!navigator.geolocation) find.hidden = true;
  function locate() {
    find.classList.add('busy');
    say('');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        find.classList.remove('busy');
        const spot = [coords.latitude, coords.longitude];
        const km = B.busKms(net, spot);
        const near = km.indexOf(Math.min(...km));
        if (km[near] > HERE_MAX_KM) return say('You’re not in Noosa yet. Pick a stop and see the times for now.');
        here = spot;
        ends[0] = 'here';
        say(`${net.places[near].name} is the closest stop to you.`);
        changed();
      },
      () => {
        find.classList.remove('busy');
        say('We couldn’t find where you are. Check this site can use your location.');
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    );
  }
  find.addEventListener('click', () => net && locate());
  $('.tr-swap').addEventListener('click', () => {
    pickers.forEach((p) => p.shut());
    if (!ends[1]) return; // there's nothing to swap it with
    if (ends[0] === 'here') {
      // Going back to where they are: to the stop closest to it.
      const kms = B.busKms(net, here);
      ends[0] = net.places[kms.indexOf(Math.min(...kms))];
    }
    ends.reverse();
    changed();
  });

  // ---------------------------------------------------------------- now, or later

  const [nowB, laterB] = box.querySelectorAll('.bw button');
  const when = $('.bw-l');
  const day = $('select', when);
  const time = $('input', when);
  const pad = (n) => String(n).padStart(2, '0');
  const readWhen = () => {
    const [h, m] = (time.value || '09:00').split(':').map(Number);
    later = { days: Number(day.value), mins: h * 60 + m };
    changed();
  };
  function setWhen(on) {
    nowB.setAttribute('aria-pressed', String(!on));
    laterB.setAttribute('aria-pressed', String(on));
    when.hidden = !on;
    if (!on) {
      later = undefined;
      return changed();
    }
    const { date, mins } = N.now();
    const days = [];
    for (let n = 0; n < 14 && N.addDays(date, n) <= net.last; n++) days.push(n);
    day.replaceChildren(
      ...days.map((n) => {
        const o = el('option', '', n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : N.shortDay(N.addDays(date, n)));
        o.value = String(n);
        return o;
      }),
    );
    const half = Math.ceil((mins + 1) / 30) * 30;
    if (half >= 1440) day.value = '1';
    time.value = `${pad(Math.floor((half % 1440) / 60))}:${pad(half % 60)}`;
    readWhen();
  }
  nowB.addEventListener('click', () => net && setWhen(false));
  laterB.addEventListener('click', () => net && setWhen(true));
  day.addEventListener('change', readWhen);
  time.addEventListener('change', readWhen);

  // ---------------------------------------------------------------- where the buses are

  const map = $('.bm', live);
  const frame = map && map.dataset.frame.split(',').map(Number); // north, west, south, east
  const count = $('.bl-n', live);
  const list = $('.bl-list', live);
  const more = $('.bl-all', live);
  const FIRST = 6; // the rest wait for a tap
  let every = false;
  more.addEventListener('click', () => {
    every = true;
    buses();
    list.children[FIRST]?.scrollIntoView({ block: 'nearest', behavior: N.still ? 'auto' : 'smooth' });
  });
  const marks = new Map();
  function buses() {
    const f = feed();
    const all = f ? B.busesNow(net, f) : [];
    const words = B.busesOut(all.length, !!f, N.buses.asked);
    if (count.textContent !== words) count.textContent = words;
    more.hidden = every || all.length <= FIRST + 1;
    const rows = (more.hidden ? all : all.slice(0, FIRST)).map((b) => {
      const li = el('li', `bb${b.old ? ' off' : ''}`);
      const text = el('div');
      const lines = B.busNowWords(net, b);
      const line = el('span');
      lines.forEach((l, i) => line.append(...(i ? [' · '] : []), el('span', i && !b.old ? 'on' : '', l)));
      text.append(el('strong', '', b.end ? `To ${b.end}` : 'On its way'), line);
      li.append(pill(b.route), text);
      return li;
    });
    const key = rows.map((r) => r.outerHTML).join('');
    if (list.dataset.was !== key) {
      list.dataset.was = key;
      list.replaceChildren(...rows);
    }
    const changes = $('.ba', live);
    const alerts = B.busAlerts(net, f);
    changes.hidden = !alerts.length;
    if (alerts.length) changes.replaceChildren(...alerts.map(alertRow));

    const [north, west, south, east] = frame;
    const kept = new Set();
    const spots = [];
    for (const b of all) {
      const x = ((b.at[1] - west) / (east - west)) * 100;
      const y = ((b.at[0] - north) / (south - north)) * 100;
      if (x < 2 || x > 98 || y < 3 || y > 97) continue;
      // Two at the one station sit side by side.
      const beside = spots.filter((s) => Math.abs(s[0] - x) < 4 && Math.abs(s[1] - y) < 5).length;
      spots.push([x, y]);
      let m = marks.get(b.key);
      if (!m) {
        m = el('i', 'bm-b', b.route);
        m.translate = false;
        m.setAttribute('aria-hidden', 'true');
        marks.set(b.key, m);
        map.append(m);
      }
      kept.add(b.key);
      m.classList.toggle('old', b.old);
      m.style.left = `${x.toFixed(2)}%`;
      m.style.top = `${y.toFixed(2)}%`;
      m.style.marginLeft = beside ? `${beside * 38}px` : '';
    }
    marks.forEach((m, k) => {
      if (kept.has(k)) return;
      m.remove();
      marks.delete(k);
    });
  }

  // ---------------------------------------------------------------- start

  N.buses.load().then(
    (got) => {
      net = got;
      const sent = new URLSearchParams(location.search);
      ends[0] = (sent.get('from') && B.busPlace(net, sent.get('from'))) || net.places[0];
      ends[1] = (sent.get('to') && B.busPlace(net, sent.get('to'))) || undefined;
      if (ends[1] === ends[0]) ends[1] = undefined;
      pickers.forEach((p) => p.face());
      box.hidden = false;
      live.hidden = false;
      plan();
      N.buses.watch(() => {
        plan();
        buses();
      });
      buses();
      if (location.hash === '#trip' || location.hash === '#live') d.querySelector(location.hash).scrollIntoView();
      setInterval(() => d.hidden || (plan(), buses()), 10000);
    },
    () => {
      // No timetable: the routes below still link to Translink's.
    },
  );
})();
