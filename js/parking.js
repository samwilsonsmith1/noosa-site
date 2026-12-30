// Parking (Sam, 30 Dec 2026: "a parking thing showing where is more likely. Somehow showing busyness
// and amount of time allowed"): how likely you are to get a park, by the day and the hour, and how long
// you can stay. js/map.js puts it on the map (/map/?show=parking), and /parking/ has it beside each car
// park. Nobody counts Noosa's car parks live, so it's our estimate and always says so.
//
// The same rules as the app's src/lib/parking.ts, and the same numbers (map/parking.json, from
// scripts/parking.json and scripts/parking-busy.json): change them together.
(() => {
  const N = window.Noosa;
  if (!N) return;
  const { $$, el } = N;
  const me = document.querySelector('[data-parking]'); // the page says where the numbers and the forecast are

  const LIMITS_FROM = 8 * 60; // the limits run from 8am to 5pm
  const LIMITS_TO = 17 * 60;
  const NO_SLEEPING = 'Just no sleeping in the car.'; // staying on isn't staying the night
  const NIGHT_FROM = 22 * 60; // and a night spot shuts from 10pm to 4am
  const NIGHT_TO = 4 * 60;
  const SURF_EASES = 17 * 60 + 30;
  const SURF_OVER = 19 * 60;
  const BUS_FROM = 7 * 60;
  const MORNING = 9 * 60;
  const DAYS_AHEAD = 6;
  const COLOUR = { good: '#2B7555', hunt: '#44728A', hard: '#AE5036', full: '#7C2F3B' };
  const NONE = '#5D6A71';
  const STAYS = [['2', '2 hours'], ['4', '4 hours'], ['day', 'All day']];

  const within = (date, ranges) => ranges.some(([from, to]) => date >= from && date <= to);
  const early = (mins) => Math.floor(mins / 15) * 15;

  function rules(D) {
    const B = D.busy;
    const DAY_FROM = B.from * 60;
    const DAY_TO = DAY_FROM + (B.spots.lions.peak.length - 1) * 60;
    const LEVELS = D.levels;
    const PINNED = D.areas.flatMap((a) => a.spots.filter((s) => s.id && s.at && s.hours !== undefined).map((s) => ({ ...s, area: a.id })));
    const RIDE = { ...D.ride, area: 'ride', easy: true, note: 'The free bus runs from here to Hastings Street' };
    // The park and ride only while the free bus is running.
    const spotsOn = (date) => (date >= D.bus.from && date <= D.bus.to ? [...PINNED, RIDE] : PINNED);

    function dayKind(date) {
      if (within(date, B.days.peak)) return 'peak';
      if (within(date, B.days.busy) || [0, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay())) return 'busy';
      return 'quiet';
    }
    function dayWords(date, surfUp) {
      const kind = dayKind(date);
      const day = kind === 'peak' ? 'Peak holidays' : kind === 'quiet' ? 'A quieter day' : within(date, B.days.busy) ? 'School holidays' : 'A weekend';
      return surfUp ? `${day}, and the surf’s up` : day;
    }
    /** How full a spot is likely to be, 0 to 100. */
    function fullAt(id, date, mins, surfUp) {
      const spot = B.spots[id];
      const hours = spot[dayKind(date)];
      const at = (Math.max(DAY_FROM, Math.min(DAY_TO, mins)) - DAY_FROM) / 60;
      const i = Math.min(hours.length - 2, Math.floor(at));
      let full = hours[i] + (hours[i + 1] - hours[i]) * (at - i);
      if (mins < DAY_FROM || mins > DAY_TO) full *= 0.6;
      if (surfUp && spot.surf) {
        const pull = mins <= SURF_EASES ? 1 : Math.max(0, (SURF_OVER - mins) / (SURF_OVER - SURF_EASES));
        full += (100 - full) * spot.surf * pull;
      }
      return Math.round(full);
    }
    const levelOf = (full) => LEVELS.find((l) => full < l.under) || LEVELS[LEVELS.length - 1];
    const shutAt = (s, date, mins) => (!!s.shut && date <= s.shut.to) || (!!s.night && (mins >= NIGHT_FROM || mins < NIGHT_TO));
    /** When you'd have to move the car, or undefined if you don't. */
    function moveBy(s, mins) {
      const night = s.night ? NIGHT_FROM : undefined;
      if (!s.hours) return night;
      if (s.always) return Math.min(mins + s.hours * 60, night ?? Infinity);
      const end = Math.max(mins, LIMITS_FROM) + s.hours * 60;
      return mins >= LIMITS_TO || end >= LIMITS_TO ? night : end;
    }
    /** What you really get when it's more than the sign's hours, or undefined when it isn't. */
    function longerWords(s, mins) {
      if (!s.hours || s.always || s.paid) return undefined;
      const by = moveBy(s, mins);
      if (by === undefined || by === NIGHT_FROM) return 'Stay the evening';
      return mins < LIMITS_FROM ? `Stay till ${N.clock(by)}` : undefined;
    }
    /** The number in a pin: the hours you'd get if you parked then, or nothing once you needn't move. */
    function limitShort(s, mins) {
      if (!s.hours) return undefined;
      if (s.paid) return `${s.hours}h`;
      const by = moveBy(s, mins);
      return by === undefined || (by === NIGHT_FROM && !s.always) ? undefined : `${Math.floor((by - mins) / 60) || 1}h`;
    }
    function stayWords(s, mins) {
      const by = moveBy(s, mins);
      if (s.hours === 0) return by === undefined ? `Stay as long as you like. ${NO_SLEEPING}` : 'Stay as long as you like till 10pm.';
      if (s.paid) return `Free till ${N.clock(early(by ?? mins))}, then you pay.`;
      if (s.always && by === NIGHT_FROM) return `Be gone by ${N.clock(by)}.`;
      if (!s.always && mins >= LIMITS_TO) return `The limit stopped at 5pm, so you’re right for the evening. ${NO_SLEEPING}`;
      if (by === undefined) return `The limit stops at 5pm, so you’re right into the evening. ${NO_SLEEPING}`;
      if (!s.always && mins < LIMITS_FROM) return `The clock starts at 8am, so you’re right till ${N.clock(by)}.`;
      return `Park at ${N.clock(early(mins))} and you’re right till ${N.clock(early(by))}.`;
    }
    function canStay(s, mins, stay) {
      if (stay === 'any' || s.paid) return true;
      const by = moveBy(s, mins);
      if (stay === 'day') return by === undefined || (by === NIGHT_FROM && !s.always);
      return by === undefined || by - mins >= Number(stay) * 60;
    }
    const limitWords = (s) => (s.hours === 0 ? 'No time limit' : s.paid ? s.limit : `${s.hours} hour limit`);
    const stayFor = (n) => longerWords(n.spot, n.mins) ?? limitWords(n.spot);
    const spotNow = (spot, { date, mins, surfUp }) => {
      const full = fullAt(spot.id, date, mins, surfUp);
      return { spot, full, level: levelOf(full), shut: shutAt(spot, date, mins), mins };
    };
    /** How hard it is by the beach, taking the timed car parks there together. */
    function beachFull({ date, mins, surfUp }) {
      const near = PINNED.filter((s) => s.area === 'main-beach' && !s.easy && !shutAt(s, date, mins));
      return Math.round(near.reduce((sum, s) => sum + fullAt(s.id, date, mins, surfUp), 0) / Math.max(1, near.length));
    }
    const rank = (n) => LEVELS.indexOf(n.level) * 10 + B.spots[n.spot.id].km + n.full / 100;
    /** Where to try for Main Beach: the best chance first, then the closer and emptier. */
    const bestBets = (when, stay) =>
      spotsOn(when.date)
        .filter((s) => s.area !== 'national-park' && B.spots[s.id].km <= B.walkKm && (s.area !== 'ride' || when.mins >= BUS_FROM) && canStay(s, when.mins, stay))
        .map((s) => spotNow(s, when))
        .filter((n) => !n.shut && LEVELS.indexOf(n.level) < 2)
        .sort((a, b) => rank(a) - rank(b));
    /** Every one you can leave the car at that long, best chance first and the shut ones last. */
    const ranked = (when, stay) =>
      spotsOn(when.date)
        .filter((s) => canStay(s, when.mins, stay))
        .map((s) => spotNow(s, when))
        .sort((a, b) => Number(a.shut) - Number(b.shut) || rank(a) - rank(b));

    /** The day and time to show: the one picked, or now, or once it's past 8pm the morning. */
    function whenOf(picked) {
      const { date: today, mins: now } = N.now();
      const late = now > DAY_TO;
      const dawn = now < DAY_FROM;
      const first = { date: late ? N.addDays(today, 1) : today, mins: late || dawn ? DAY_FROM : now };
      const ok = picked && picked.date >= first.date && (picked.date > first.date || picked.mins >= first.mins);
      const date = ok ? picked.date : first.date;
      const mins = ok ? picked.mins : late ? MORNING : first.mins;
      return { date, mins, surfUp: up(date), live: !ok && !late && !dawn, first, today };
    }
    const dayName = (date, today) => (date === today ? 'Today' : date === N.addDays(today, 1) ? 'Tomorrow' : N.shortDay(date));
    const whenWords = (w) => (w.live ? 'Right now' : `${dayName(w.date, w.today)}, ${N.clock(w.mins)}`);

    return {
      ...D, DAY_FROM, DAY_TO, DAYS_AHEAD, STAYS, COLOUR, spotsOn, dayWords, fullAt, levelOf, moveBy, stayWords, longerWords, limitShort, stayFor, canStay, limitWords, spotNow, beachFull, bestBets, ranked, whenOf, whenWords, dayName, dayKind,
      where: (s) => B.spots[s.id].where,
      counted: (id) => B.spots[id].counted,
    };
  }

  // ---------------------------------------------------------------- the surf: the national park goes earlier when it's up

  let waves = {}; // a date -> the bay's waves at 8am, once the forecast is here
  let surfM = 1.4;
  const up = (date) => waves[date] >= surfM;
  const told = [];
  let asked;
  /** Asks for the week's waves, and says when they land. Without them no day counts as a surf day. */
  function surf(f) {
    if (f) told.push(f);
    asked = asked || N.need(me.dataset.weather).then(() => N.waves()).then((w) => {
      waves = w;
      told.forEach((t) => t());
    }).catch(() => {});
  }

  let P;
  let coming;
  const load = () =>
    (coming = coming || fetch(N.at(me.dataset.parking)).then((r) => (r.ok ? r.json() : Promise.reject(r.status))).then((d) => {
      surfM = d.busy.surfM;
      return (P = rules(d));
    }).catch((e) => {
      coming = undefined;
      throw e;
    }));

  // ---------------------------------------------------------------- drawing it

  /** A ring that fills clockwise as a car park gets busier. */
  function ring(size, wide, full, colour) {
    const r = (size - wide) / 2;
    const round = 2 * Math.PI * r;
    const c = size / 2;
    return `<svg class="pk-ring" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" fill="none" stroke-width="${wide}" aria-hidden="true"><circle cx="${c}" cy="${c}" r="${r}" stroke="#E1E6E8"/>${full === undefined ? '' : `<circle cx="${c}" cy="${c}" r="${r}" stroke="${colour}" stroke-linecap="round" stroke-dasharray="${((round * Math.max(4, full)) / 100).toFixed(1)} ${round.toFixed(1)}" transform="rotate(-90 ${c} ${c})"/>`}</svg>`;
  }
  const colourOf = (n) => (n.shut ? NONE : COLOUR[n.level.id]);
  const dotFor = (n) => ring(22, 3, n.shut ? undefined : n.full, colourOf(n));
  const FOREVER = (s) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 16c5 0 7-8 12-8a4 4 0 0 1 0 8c-5 0-7-8-12-8a4 4 0 1 0 0 8"/></svg>`;
  const SHUT = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  const SIGN = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="5"/><path d="M10 16.5v-9h2.7a2.7 2.7 0 0 1 0 5.4H10"/></svg>';
  /** What's inside a pin, and what it's called out loud. `more` is how many share it. */
  function pinInside(n, { on, more = 1 } = {}) {
    const { spot, full, shut, level } = n;
    const long = P.limitShort(spot, n.mins);
    const inside = more > 1 ? SIGN : shut ? SHUT : long ? `<b>${long}</b>` : FOREVER(on ? 21 : 17);
    return {
      html: `${on ? '' : ring(36, 3.5, shut ? undefined : full, colourOf(n))}${inside}${more > 1 ? `<i>${more}</i>` : ''}`,
      colour: colourOf(n),
      say: more > 1 ? `${more} car parks, ${level.name.toLowerCase()} at best. Zoom in` : [spot.name, ...(shut ? ['closed'] : [level.name.toLowerCase(), P.stayFor(n).toLowerCase()])].join(', '),
    };
  }
  const level = (l) => {
    const b = el('b', 'pk-l', l.name);
    b.style.color = COLOUR[l.id];
    return b;
  };
  /** A car park as a line to tap: its ring, its name, how likely and how long. */
  function row(n, more) {
    const b = el('button', 'pk-row');
    b.type = 'button';
    b.innerHTML = dotFor(n);
    const t = el('span', 'pk-t');
    const m = el('span', 'mp-m');
    if (n.shut) m.append(n.spot.shut?.words || 'Closed');
    else m.append(level(n.level), ` · ${P.stayFor(n)}`);
    t.append(el('strong', '', n.spot.name), m);
    if (more) t.append(el('span', 'mp-m', P.where(n.spot)));
    b.append(t);
    return b;
  }

  const arrow = (d) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  const HOURS_NAMED = [6, 9, 12, 15, 18];

  /**
   * The card over the map: the day and time, how full it gets hour by hour, then the best places to try,
   * or the car park that's picked. Its parts stay put while a finger is on the bars, so a drag isn't lost.
   */
  function panel({ onWhen, onPick, onHeight }) {
    const box = el('div', 'mp-b pk-b');
    const top = el('div', 'pk-when');
    const btn = (name, html, f) => {
      const b = el('button', 'pk-i');
      b.type = 'button';
      b.setAttribute('aria-label', name);
      b.innerHTML = html;
      b.addEventListener('click', f);
      return b;
    };
    let S; // what's showing: { when, id, stay, few, tiny }
    let folded; // starts folded where there'd be next to no map left (`tiny`)
    const step = (by) => {
      const { when: w } = S;
      const date = N.addDays(w.date, by);
      const hour = Math.max(P.DAY_FROM, Math.min(P.DAY_TO, Math.round(w.mins / 60) * 60));
      onWhen({ date, mins: date === w.first.date ? Math.max(w.first.mins, hour) : hour });
    };
    const back = btn('The day before', arrow('M15 6l-6 6 6 6'), () => step(-1));
    const next = btn('The next day', arrow('M9 6l6 6-6 6'), () => step(1));
    const said = el('strong', 'pk-w');
    said.setAttribute('role', 'status');
    const now = el('button', 'pk-now', 'Now');
    now.type = 'button';
    now.setAttribute('aria-label', 'Back to now');
    now.addEventListener('click', () => onWhen(undefined));
    const fold = btn('Show more of the map', arrow('M6 9l6 6 6-6'), () => {
      folded = !folded;
      draw();
      onHeight();
    });
    fold.classList.add('pk-f');
    top.append(back, said, next, now, fold);

    // The bars, with a slider over them for the keyboard and screen readers.
    const count = (P.DAY_TO - P.DAY_FROM) / 60 + 1;
    const bars = el('div', 'pk-bars');
    const each = Array.from({ length: count }, () => el('i'));
    const slide = el('input');
    Object.assign(slide, { type: 'range', min: '0', max: String(count - 1), step: '1' });
    const names = el('p', 'pk-h');
    names.setAttribute('aria-hidden', 'true');
    HOURS_NAMED.forEach((h) => {
      const s = el('span', '', N.clock(h * 60));
      s.style.left = `${((h - P.DAY_FROM / 60 + 0.5) / count) * 100}%`;
      names.append(s);
    });
    const hourAt = (i) => {
      const { when: w } = S;
      const from = w.date === w.first.date ? w.first.mins : 0;
      const mins = Math.max(from, P.DAY_FROM + Math.max(0, Math.min(count - 1, i)) * 60);
      // The hour we're in is now, so it isn't lost for being part way through.
      if (mins !== w.mins) onWhen(mins === from && w.date === w.today ? undefined : { date: w.date, mins });
    };
    const at = (e) => {
      const r = bars.getBoundingClientRect();
      hourAt(Math.floor(((e.clientX - r.left) / r.width) * count));
    };
    bars.append(...each, slide);
    bars.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      bars.setPointerCapture(e.pointerId);
      at(e);
    });
    bars.addEventListener('pointermove', (e) => bars.hasPointerCapture(e.pointerId) && at(e));
    slide.addEventListener('input', () => {
      hourAt(Number(slide.value));
      slide.value = String(S.near);
    });
    const body = el('div', 'pk-body');
    box.append(top, bars, names, body);

    function draw() {
      const { when: w, id, stay, few, list } = S;
      const spot = id && P.spotsOn(w.date).find((s) => s.id === id);
      const full = (m) => (spot ? P.fullAt(spot.id, w.date, m, w.surfUp) : P.beachFull({ ...w, mins: m }));
      // Folded, the line still says how it's looking.
      said.textContent = `${P.whenWords(w)}${folded ? ` · ${spot && P.spotNow(spot, w).shut ? 'Closed' : P.levelOf(full(w.mins)).name}` : ''}`;
      back.disabled = w.date <= w.first.date;
      next.disabled = w.date >= N.addDays(w.today, DAYS_AHEAD);
      now.hidden = w.live || w.first.date !== w.today || w.first.mins === P.DAY_FROM;
      fold.setAttribute('aria-expanded', String(!folded));
      fold.setAttribute('aria-label', folded ? 'Show more' : 'Show more of the map');
      box.classList.toggle('folded', folded);
      // Shut for the day: how full it would have been is no use to anyone.
      box.classList.toggle('shut', Boolean(spot?.shut && w.date <= spot.shut.to));
      const near = Math.round((Math.max(P.DAY_FROM, Math.min(P.DAY_TO, w.mins)) - P.DAY_FROM) / 60);
      S.near = near;
      const from = w.date === w.first.date ? w.first.mins : 0;
      each.forEach((b, i) => {
        const h = P.DAY_FROM + i * 60;
        const f = full(i === near ? w.mins : h);
        b.style.height = `${Math.max(10, f)}%`;
        b.style.background = COLOUR[P.levelOf(f).id];
        b.className = i === near ? 'on' : h + 30 <= from ? 'gone' : '';
      });
      slide.value = String(near);
      slide.setAttribute('aria-label', `How full it gets, ${spot ? spot.name : 'near Main Beach'}`);
      slide.setAttribute('aria-valuetext', `${N.clock(w.mins)}, ${P.levelOf(full(w.mins)).name.toLowerCase()}`);
      // Not while a finger is on it: a fresh body under the pointer is fine, the bars are what must stay.
      body.replaceChildren(...(spot ? picked(P.spotNow(spot, w), w, few) : beach(w, stay, few, list)), foot(spot, !spot && !list && !few));
    }
    function beach(w, stay, few, list) {
      const h = el('h2', '', `${P.levelOf(P.beachFull(w)).name} near Main Beach`);
      const out = [h, el('p', 'mp-m', P.dayWords(w.date, w.surfUp))];
      if (list) return out; // they're all in the list beside the map
      const bets = P.bestBets(w, stay).slice(0, few ? 1 : 2);
      if (bets.length)
        out.push(
          ...bets.map((n) => {
            const b = row(n);
            b.insertAdjacentHTML('beforeend', arrow('M9 6l6 6-6 6'));
            b.addEventListener('click', () => onPick(n.spot.id));
            return b;
          }),
        );
      else out.push(el('p', 'mp-w', 'Nothing close is a good bet then. Try before 8am or after 4pm.'));
      return out;
    }
    function picked(n, w, few) {
      const { spot } = n;
      const x = btn(`Close ${spot.name}`, arrow('M6 6l12 12M18 6L6 18'), () => onPick(undefined));
      x.classList.add('pk-x');
      const title = el('h2', '', spot.name);
      const out = [x, title, el('p', 'mp-m', P.where(spot))];
      if (n.shut) return [...out, el('p', 'mp-w', `${spot.shut?.words || spot.note}.`)];
      const how = el('p', 'mp-w');
      how.append(level(n.level), `. ${n.level.text}`);
      const long = el('p', 'mp-w pk-long');
      long.append(el('b', '', P.limitWords(spot)), `. ${P.stayWords(spot, w.mins)}`);
      out.push(how, long);
      const go = (a) => N.directions(a, { n: spot.name, y: spot.at[0], x: spot.at[1] });
      if (few) {
        // On a short screen the way there goes up beside the name, to leave the map more room.
        const a = el('a', 'pk-i pk-x pk-go');
        a.innerHTML = arrow('M12 3l9 9-9 9-9-9zM9 14.5v-2.5h5.5M12.5 9.5L15 12l-2.5 2.5');
        a.setAttribute('aria-label', `Directions to ${spot.name}`);
        title.classList.add('pk-two');
        return [go(a), ...out];
      }
      const more = [spot.note, spot.off && 'The pin is close, not exact, so follow the signs'].filter(Boolean).join('. ');
      if (more) out.push(el('p', 'mp-m', `${more}.`));
      const acts = el('div', 'mp-a');
      acts.append(go(el('a', 'btn', 'Directions')));
      return [...out, acts];
    }
    /** Never without this: nobody counts Noosa's car parks live. */
    function foot(spot, how) {
      const p = el('p', 'pk-e');
      const a = el('a', '', 'Parking guide');
      a.href = N.at(`parking/${spot ? `#${spot.area === 'ride' ? 'park-and-ride' : spot.area}` : ''}`);
      const words = spot && !P.counted(spot.id) ? P.estimate.guess : P.estimate.short;
      p.append(el('span', '', how ? `${words}. The fuller the ring, the harder it is. The number’s how long you get.` : words), a);
      return p;
    }
    return {
      el: box,
      show(s) {
        // A car park picked with the card folded opens it again.
        if (folded === undefined) folded = Boolean(s.tiny);
        if (s.id && S?.id !== s.id) folded = false;
        S = s;
        draw();
      },
    };
  }

  N.parking = { load, surf, pinInside, panel, row };

  // ---------------------------------------------------------------- the guide, /parking/: how likely each one is

  const rows = $$('[data-park]');
  const lead = document.getElementById('pk-now');
  if (!rows.length && !lead) return;
  function fill() {
    const w = P.whenOf();
    if (lead) {
      const l = P.levelOf(P.beachFull(w));
      const words = w.live ? 'Right now' : `${P.dayName(w.date, w.today)} at ${N.clock(w.mins)}`;
      lead.querySelector('.pk-k').textContent = words;
      const h = lead.querySelector('h2');
      h.textContent = `${l.name} near Main Beach`;
      h.style.color = COLOUR[l.id];
      lead.querySelector('.pk-d').textContent = `${P.dayWords(w.date, w.surfUp)}. ${P.estimate.short}.`;
      const said = document.getElementById('pk-when');
      if (said) said.textContent = `How likely you are to get one ${w.live ? 'right now' : words.toLowerCase()}. Tap one to see it on the map.`;
    }
    rows.forEach((r) => {
      const spot = P.spotsOn(w.date).find((s) => s.id === r.dataset.park);
      if (!spot) return;
      const n = P.spotNow(spot, w);
      r.replaceChildren();
      if (n.shut) return;
      r.append(level(n.level));
      // More than the sign's hours, if you parked then.
      const longer = P.longerWords(spot, w.mins);
      if (longer) r.append(` · ${longer}`);
      const d = r.closest('li').querySelector('.pk-dot');
      if (d) d.innerHTML = dotFor(n);
    });
  }
  load().then(() => {
    fill();
    surf(fill);
    N.everyMinute(fill);
  }, () => {});
})();
