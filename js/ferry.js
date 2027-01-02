// The Noosa Ferry's page (Sam, 2 Jan 2027: "a actual route planner ish type of thing if they share
// location and have estimated current location of the ferry"): which ferry to catch from where you
// are, when it gets in, and about where the ferry is now. The rules are the app's (js/ferry-core.js).
//
// Nobody tracks the ferry for us: its spot is our estimate from the timetable, and always says so.
// Where someone is stays in their browser. It's only asked for when they tap, and never sent or kept.
(() => {
  const d = document;
  const N = window.Noosa;
  const F = window.NoosaFerry;
  const from = d.getElementById('ferry-data');
  const box = d.getElementById('trip');
  if (!N || !F || !from || !box) return;
  const data = JSON.parse(from.textContent);
  const names = data.stops.map((s) => s[0]);
  const spots = data.stops.map((s) => s[2] || undefined);
  const route = F.makeRoute(data.line, spots);
  const NONE = { toHastings: [], toTewantin: [] };
  const dayOn = (date) => data.days[data.on[date]] || NONE;
  const $ = (q) => box.querySelector(q);
  const el = N.el;
  const clock = (mins) => (mins === 720 ? '12pm' : N.clock(mins)); // "at noon" reads badly in other languages
  const distance = (km) => (km < 0.95 ? `${Math.max(1, Math.round(km * 10)) * 100} m` : km < 1 ? '1 km' : km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km)} km`);
  /** Minutes into Noosa's day, parts of a minute too, so the ferry moves along smoothly. */
  const exact = () => ((Date.now() + 36e6) % 864e5) / 6e4;

  // ---------------------------------------------------------------- where the ferry is, about

  const map = d.querySelector('.fm');
  const frame = map && map.dataset.frame ? map.dataset.frame.split(',').map(Number) : undefined; // north, west, south, east
  const said = d.querySelector('.fm-now ul');
  const marks = [];
  const BOAT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v2M12 9.189V13M19 12V6a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v6M19.38 19A11.6 11.6 0 0 0 21 13l-8.188-3.639a2 2 0 0 0-1.624 0L3 13.001a11.6 11.6 0 0 0 2.81 7.76M2 20c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1s1.2 1 2.5 1c2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/></svg>';
  function boats() {
    const { date } = N.now();
    const mins = exact();
    const now = F.boatsNow(route, dayOn(date), mins);
    const lines = now.length ? now.map((b) => F.boatWords(b, names, clock)) : [F.noBoatWords(dayOn(date), names, mins, clock)];
    if (said.dataset.was !== lines.join('|')) {
      said.dataset.was = lines.join('|');
      said.replaceChildren(...lines.map((line) => el('li', '', line)));
    }
    if (!frame) return;
    const [north, west, south, east] = frame;
    const seen = now.filter((b) => b.spot);
    while (marks.length > seen.length) marks.pop().remove();
    seen.forEach((b, i) => {
      if (!marks[i]) {
        marks[i] = el('i', 'fm-b');
        marks[i].setAttribute('aria-hidden', 'true');
        marks[i].innerHTML = BOAT;
        map.append(marks[i]);
      }
      marks[i].style.left = `${(((b.spot[1] - west) / (east - west)) * 100).toFixed(2)}%`;
      marks[i].style.top = `${(((b.spot[0] - north) / (south - north)) * 100).toFixed(2)}%`;
    });
  }

  // ---------------------------------------------------------------- planning a trip

  const [a, b] = [$('[name=from]'), $('[name=to]')];
  const find = $('.tr-me');
  const note = $('.tr-note');
  const out = $('.tr-out');
  let was = [a.value, b.value];
  let here; // [lat, lng], only ever in this page
  function plan() {
    const [on, off] = [Number(a.value), Number(b.value)];
    const { date, mins } = N.now();
    const way = here && F.wayToStop(spots, here, on);
    const trip = F.planTrip((n) => dayOn(N.addDays(date, n)), on, off, mins, way ? way.walk : 0);
    const dayName = (n) => (n === 1 ? 'tomorrow' : `on ${N.shortDay(N.addDays(date, n))}`);
    const steps = F.tripSteps(trip, on, off, mins, way, { names, clock, distance, dayName });
    const key = JSON.stringify(steps);
    if (out.dataset.was === key) return;
    out.dataset.was = key;
    out.replaceChildren(
      ...steps.map(({ kind, head, lines }) => {
        const li = el('li', kind);
        const text = el('div');
        text.append(el('strong', '', head), ...lines.map((line) => el('span', '', line)));
        li.append(text);
        if (kind === 'walk') {
          const go = N.directions(el('a', 'tr-go', 'Directions'), { n: `${names[on]}, Noosa Ferry stop`, y: spots[on][0], x: spots[on][1] });
          go.setAttribute('aria-label', `Directions to ${names[on]}`);
          li.append(go);
        }
        return li;
      }),
    );
  }
  /** Both the same stop: the other one takes what this one was. */
  function picked(which) {
    if (a.value === b.value) (which ? a : b).value = was[which];
    was = [a.value, b.value];
    plan();
  }
  a.addEventListener('change', () => picked(0));
  b.addEventListener('change', () => picked(1));
  $('.tr-swap').addEventListener('click', () => {
    [a.value, b.value] = [b.value, a.value];
    was = [a.value, b.value];
    plan();
  });
  const say = (words) => {
    note.textContent = words;
    note.hidden = !words;
  };
  if (!navigator.geolocation) find.hidden = true;
  find.addEventListener('click', () => {
    find.classList.add('busy');
    say('');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        find.classList.remove('busy');
        const spot = [coords.latitude, coords.longitude];
        const near = F.nearestStop(spots, spot);
        if (!near) return;
        if (near.km > 40) return say('You’re not in Noosa yet. Pick a stop and see the times for now.');
        here = spot;
        if (String(near.stop) !== a.value) {
          a.value = String(near.stop);
          picked(0);
        } else plan();
        say(`${names[near.stop]} is the closest stop to you.`);
      },
      () => {
        find.classList.remove('busy');
        say('We couldn’t find where you are. Check this site can use your location.');
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    );
  });

  // A stop sent from the big map: /ferry-times/?from=3#trip, counted from 1 as the map's stops are.
  const sent = Number(new URLSearchParams(location.search).get('from')) - 1;
  if (names[sent]) {
    a.value = String(sent);
    picked(0);
  }
  box.hidden = false;
  d.querySelector('.fm-now').hidden = false;
  boats();
  plan();
  if (location.hash === '#trip') box.scrollIntoView();
  setInterval(() => d.hidden || boats(), 3000);
  setInterval(() => d.hidden || plan(), 15000);
  d.addEventListener('visibilitychange', () => {
    if (d.hidden) return;
    boats();
    plan();
  });
})();
