// Noosa's weather for the next seven days (/weather/): a day at a time, hour by hour. The same
// forecast, words and rules as the app's day sheets, so the two always agree: its src/lib/week.ts
// (a day in a few words), dayAhead.ts (rain, wind, UV, surf, tides) and surf.ts (what the wind
// does to the waves). Change them together.
//
// The day planner (/plan/) uses it too, through N.forecast, and parking (js/parking.js) through N.waves.
//
// It reads the copy of the forecast our own server keeps for the app, and asks Open-Meteo itself
// when that copy is missing, old or short of the detail. Nothing about the visitor is sent.
(() => {
  const N = window.Noosa;
  const box = document.querySelector('.wx');
  if (!N) return;
  const { $, el } = N;

  // ---------------------------------------------------------------- the forecast

  const TOWN = 'latitude=-26.39&longitude=153.09';
  const BAY = 'latitude=-26.38&longitude=153.1';
  const TZ = 'timezone=Australia%2FBrisbane';
  const WEEK_URL =
    `https://api.open-meteo.com/v1/forecast?${TOWN}` +
    '&hourly=precipitation_probability,precipitation,weather_code,temperature_2m,apparent_temperature,wind_speed_10m,wind_direction_10m,wind_gusts_10m,uv_index' +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,wind_gusts_10m_max,uv_index_max' +
    `&${TZ}&forecast_days=7`;
  const SEA_URL = `https://marine-api.open-meteo.com/v1/marine?${BAY}&hourly=sea_level_height_msl,wave_height&${TZ}&forecast_days=8`;
  const CACHE = 'https://umktkwggbjhwotnvafjo.supabase.co/rest/v1/weather_cache?select=fetched_at,week&id=eq.1';
  const KEY = 'sb_publishable_M7yFbPRsyRWmJ05qo6pfeg_fIoabeMV'; // the app's public, read-only key
  const FRESH_MS = 3 * 36e5; // a forecast this old still says the same about the week
  const KEEP = 'noosa-weather'; // the last one read, kept in this tab

  async function get(url, headers) {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), 12e3);
    try {
      const res = await fetch(url, { headers, signal: stop.signal });
      if (!res.ok) throw new Error(String(res.status));
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }
  const some = (week) => !!(week && week.daily && week.daily.time && week.hourly && week.hourly.time);
  const whole = (week) => some(week) && !!week.hourly.temperature_2m;
  const fresh = (at) => Date.now() - at < FRESH_MS;

  async function load() {
    try {
      const kept = JSON.parse(sessionStorage.getItem(KEEP));
      if (kept && fresh(kept.at) && whole(kept.week)) return kept.week;
    } catch { /* nothing kept */ }
    const row = await get(CACHE, { apikey: KEY }).then((rows) => rows[0]).catch(() => undefined);
    let at = Date.parse((row && row.fetched_at) || '');
    let week = row && row.week;
    if (!whole(week) || !fresh(at)) {
      const [land, sea] = await Promise.all([get(WEEK_URL).catch(() => undefined), get(SEA_URL).catch(() => undefined)]);
      if (whole(land)) {
        week = { ...land, sea };
        at = Date.now();
      } else if (some(week)) return { ...week, sea: week.sea || sea }; // the days without their hours beat no days at all
      else throw new Error('short');
    }
    try {
      sessionStorage.setItem(KEEP, JSON.stringify({ at, week }));
    } catch { /* a browser that keeps nothing */ }
    return week;
  }

  // ---------------------------------------------------------------- a day in a few words (week.ts)

  const near = (n, step) => Math.round(n / step) * step;
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  const hourName = (h) => N.clock(h * 60);
  const isWet = (h) => h.mm >= 0.3 || h.chance >= 60 || h.code >= 95;

  function wetOf(hours) {
    const day = hours.filter((h) => h.hour >= 6 && h.hour < 19);
    const wet = day.filter(isWet);
    const storm = day.find((h) => h.code >= 95);
    if (storm) return ['storm', storm.hour];
    if (!wet.length) return ['dry'];
    const morning = wet.filter((h) => h.hour < 12).length;
    const arvo = wet.length - morning;
    if (wet.length >= 8) return ['allDay'];
    if (wet.length <= 2) return ['shower'];
    if (morning >= 2 && arvo <= 1) return ['morning'];
    if (arvo >= 2 && morning <= 1) return ['arvo', wet[0].hour];
    return ['allDay'];
  }
  function skyOf(d, wet) {
    if (wet === 'storm') return 'storm';
    if (wet === 'allDay' || wet === 'morning' || wet === 'arvo') return 'rain';
    if (d.code <= 1) return 'sun';
    if (d.code === 2 || wet === 'shower') return 'part';
    return 'cloud';
  }
  const fromWord = (h) => (h < 11 ? 'late morning' : h < 14 ? 'midday' : h < 16 ? 'the arvo' : 'late arvo');
  function wordsOf(d, wet, from, sky) {
    if (wet === 'storm') return from >= 12 ? 'Storms likely in the arvo' : 'Storms likely';
    if (wet === 'allDay') return d.mm >= 10 ? 'Rainy day' : d.mm < 2 ? 'Light showers on and off' : 'Rain on and off';
    if (wet === 'morning') return 'Wet morning, clearing';
    if (wet === 'arvo') return `Showers from ${fromWord(from)}`;
    const hot = d.hi >= 30;
    const base = sky === 'sun' ? (hot ? 'Hot and sunny' : 'Sunny') : sky === 'part' ? (hot ? 'Hot, sun and cloud' : 'Sun and cloud') : 'Cloudy';
    if (wet === 'shower') return `${base}, a passing shower`;
    if (d.wind >= 30) return `${base} and windy`;
    return d.wind < 15 && sky !== 'cloud' ? `${base}, light breeze` : base;
  }
  function suitsOf(d, wet, sky) {
    if (wet === 'storm') return 'Long lunch, gallery or cinema';
    if (wet === 'allDay') return d.mm < 2 ? 'Cafes, galleries or a bush walk' : 'Long lunch, gallery or cinema';
    if (wet === 'morning') return 'Slow morning, out in the arvo';
    if (wet === 'arvo') return 'Out early, in for the arvo';
    if (d.wind >= 30) return 'Windy, so a walk in the bush';
    const showery = wet === 'shower' && d.chance >= 60;
    if (d.hi >= 30) return showery ? 'Beach early, between the showers' : 'Beach early, shade at midday';
    if (sky !== 'cloud' && d.hi >= 23) return showery ? 'Beach between the showers' : 'Beach day';
    return 'Good for a walk';
  }

  // ---------------------------------------------------------------- the day in full (dayAhead.ts, surf.ts)

  const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const compass = (deg) => COMPASS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];

  function rainLine(d) {
    const chance = near(d.chance, 10);
    if (chance < 10 && d.mm < 0.2) return 'None expected';
    return `${Math.max(chance, 10)}% chance${d.mm < 0.2 ? '' : d.mm < 1 ? ', under 1 mm' : `, about ${Math.round(d.mm)} mm`}`;
  }
  function windLine(d, hours) {
    if (!hours.length) return `Up to ${near(d.wind, 5)} km/h, gusts to ${near(d.gust, 5)}`;
    const out = hours.filter((h) => h.hour < 19);
    const rad = Math.PI / 180;
    const sum = (f) => out.reduce((n, h) => n + h.wind * f(h.dir * rad), 0);
    const from = Math.atan2(sum(Math.sin), sum(Math.cos)) / rad;
    const low = near(Math.min(...out.map((h) => h.wind)), 5);
    const high = Math.max(5, near(Math.max(...out.map((h) => h.wind)), 5));
    return `${compass(from)} ${low === high || low === 0 ? `up to ${high}` : `${low} to ${high}`} km/h, gusts to ${near(Math.max(...out.map((h) => h.gust)), 5)}`;
  }
  function uvLine(d, hours) {
    const top = Math.round(d.uv);
    const name = top >= 11 ? 'extreme' : top >= 8 ? 'very high' : top >= 6 ? 'high' : top >= 3 ? 'moderate' : 'low';
    const cover = hours.filter((h) => Math.round(h.uv) >= 3);
    return `${top}, ${name}${cover.length ? `. Cover up ${hourName(cover[0].hour)} to ${hourName(cover.at(-1).hour + 1)}` : ''}`;
  }
  function surfLine(wave, at) {
    if (wave == null || !at) return undefined;
    const bay = near(wave * 10, 1) / 10;
    const sized = (f) => Math.round(bay * f * 10) / 10;
    const points = sized(0.4) >= 0.4;
    const m = points ? sized(0.4) : sized(1.25);
    const where = points ? 'Tea Tree' : 'Sunshine';
    if (m < 0.4) return 'Pretty much flat';
    const wind = Math.round(at.wind);
    const gust = Math.round(at.gust);
    const [a, b] = points ? [100, 220] : [225, 315];
    const texture = at.dir >= a && at.dir <= b ? (wind < 30 ? 'clean' : 'bumpy') : wind < 12 && gust < 20 ? 'clean' : wind >= 20 || gust >= 40 ? 'messy' : 'bumpy';
    if (texture === 'clean') return `${m < 0.8 ? 'Small' : m < 1.5 ? 'Fun' : 'Big'} and clean at ${where}`;
    const body = m < 0.55 ? 'Knee high' : m < 0.85 ? 'Thigh high' : m < 1.15 ? 'Waist high' : m < 1.45 ? 'Chest high' : m < 1.75 ? 'Head high' : 'Over your head';
    return `${body} and ${texture === 'messy' ? 'messy' : 'a bit bumpy'} at ${where}`;
  }
  /** Each turn of the tide on a day, from the hourly sea level: { high, mins, level }. */
  function tidesOn(sea, date) {
    const t = (sea && sea.hourly && sea.hourly.time) || [];
    const v = (sea && sea.hourly && sea.hourly.sea_level_height_msl) || [];
    const out = [];
    for (let i = 1; i < t.length - 1; i++) {
      if (!t[i].startsWith(date)) continue;
      const [a, b, c] = [v[i - 1], v[i], v[i + 1]];
      const high = b > a && b >= c;
      if (!high && !(b < a && b <= c)) continue;
      const bend = a - 2 * b + c;
      const off = bend ? (a - c) / (2 * bend) : 0;
      out.push({ high, mins: Math.max(0, Math.min(1439, Math.round((Number(t[i].slice(11, 13)) + off) * 60))), level: b - (bend * off * off) / 2 });
    }
    return out;
  }

  // The model's sea level as a height above the lowest tide (live.ts): its own average here is 0.36 m,
  // and mean sea level at Noosa Head is 1.16 m above the lowest tide.
  const metres = (level) => `${(Math.round((level - 0.36 + 1.16) * 10) / 10).toFixed(1)} m`;

  const NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  function daysOf(week, today) {
    const { daily: D, hourly: H, sea } = week;
    const num = (list, i) => (list && typeof list[i] === 'number' ? list[i] : 0);
    return D.time.flatMap((date, i) => {
      if (date < today || typeof D.temperature_2m_max[i] !== 'number') return [];
      const d = {
        code: num(D.weather_code, i), hi: num(D.temperature_2m_max, i), lo: num(D.temperature_2m_min, i), chance: num(D.precipitation_probability_max, i),
        mm: num(D.precipitation_sum, i), wind: num(D.wind_speed_10m_max, i), gust: num(D.wind_gusts_10m_max, i), uv: num(D.uv_index_max, i),
      };
      const all = H.time.flatMap((time, n) =>
        time.startsWith(date)
          ? [{
              hour: Number(time.slice(11, 13)), code: num(H.weather_code, n), mm: num(H.precipitation, n), chance: num(H.precipitation_probability, n),
              temp: num(H.temperature_2m, n), wind: num(H.wind_speed_10m, n), dir: num(H.wind_direction_10m, n), gust: num(H.wind_gusts_10m, n), uv: num(H.uv_index, n),
            }]
          : [],
      );
      const [wet, from] = wetOf(all);
      const sky = skyOf(d, wet);
      const hours = H.temperature_2m ? all.filter((h) => h.hour >= 6 && h.hour <= 21).map((h) => ({ ...h, chance: near(h.chance, 10) })) : [];
      const sun = N.sun(date);
      const at = sea && sea.hourly ? sea.hourly.time.indexOf(`${date}T08:00`) : -1;
      const surf = surfLine(at < 0 || !sea.hourly.wave_height ? undefined : sea.hourly.wave_height[at], hours.find((h) => h.hour === 8));
      const day = new Date(`${date}T00:00:00Z`);
      return [{
        date, sky, sun, hours, hi: Math.round(d.hi), lo: Math.round(d.lo), chance: near(d.chance, 10),
        num: day.getUTCDate(),
        name: NAMES[day.getUTCDay()], full: `${NAMES[day.getUTCDay()]} ${day.getUTCDate()} ${MONTHS[day.getUTCMonth()]}`,
        words: wordsOf(d, wet, from, sky), suits: suitsOf(d, wet, sky),
        // For the day planner: worth being out in, and whether rain's likely around a time (that hour or the next).
        outdoor: (wet === 'dry' || wet === 'shower') && d.wind < 30, light: d.mm < 2,
        wetAt: (mins) => all.some((h) => (h.hour === Math.floor(mins / 60) || h.hour === Math.floor(mins / 60) + 1) && isWet(h)),
        rows: [['Rain', rainLine(d)], ['Wind', windLine(d, hours)], ['UV', uvLine(d, hours)], ...(surf ? [['Surf at 8am', surf]] : [])],
        turns: [
          ['Sunrise', sun.rise],
          ...tidesOn(sea, date).filter((t) => t.mins > sun.rise && t.mins < sun.set).map((t) => [t.high ? 'High tide' : 'Low tide', t.mins]),
          ['Sunset', sun.set],
        ].sort((x, y) => x[1] - y[1]),
      }];
    });
  }

  /** The next seven days, for the pages that only want a line of it (js/plan.js). */
  /** The bay's waves at 8am each day, in metres: js/parking.js asks, as good surf fills the national park early. */
  N.waves = () => load().then(({ sea }) => {
    const out = {};
    ((sea && sea.hourly && sea.hourly.time) || []).forEach((t, i) => {
      const m = sea.hourly.wave_height && sea.hourly.wave_height[i];
      if (t.endsWith('T08:00') && typeof m === 'number') out[t.slice(0, 10)] = m;
    });
    return out;
  });
  N.forecast = () => load().then((week) => daysOf(week, N.now().date).slice(0, 7));
  if (!box) return;

  // ---------------------------------------------------------------- drawing it

  const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICONS = {
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    part: '<path d="M12 2v2M4.93 4.93l1.41 1.41M20 12h2M19.07 4.93l-1.41 1.41M15.947 12.65a4 4 0 0 0-5.925-4.128M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6Z"/>',
    cloud: '<path d="M7 18h10a4 4 0 0 0 .4-7.98A6 6 0 0 0 5.6 11.1 3.5 3.5 0 0 0 7 18z"/>',
    rain: '<path d="M7 15h10a4 4 0 0 0 .4-7.98A6 6 0 0 0 5.6 8.1 3.5 3.5 0 0 0 7 15zM8 18l-1 3M12 18l-1 3M16 18l-1 3"/>',
    storm: '<path d="M6 16.326A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 .5 8.973M13 12l-3 5h4l-3 5"/>',
    moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    night: '<path d="M13 16a3 3 0 1 1 0 6H7a5 5 0 1 1 4.9-6ZM10.1 9A6 6 0 0 1 16 4a4.24 4.24 0 0 0 6 6 6 6 0 0 1-3 5.197"/>',
  };
  const SAYS = { sun: 'sunny', part: 'sun and cloud', cloud: 'cloudy', rain: 'rain', storm: 'storms' };
  function iconAt(h, sun) {
    const dark = h.hour * 60 < sun.rise || h.hour * 60 >= sun.set;
    // A stray drizzle code with less chance than this is only cloud.
    if (h.chance >= 30 && h.code >= 95) return 'storm';
    if (h.chance >= 30 && h.code >= 51) return 'rain';
    if (h.code >= 3) return 'cloud';
    return h.code === 2 ? (dark ? 'night' : 'part') : dark ? 'moon' : 'sun';
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  let days = [];
  let day; // the one showing
  let hour = null; // the hour under a finger, the mouse or the arrow keys

  const tabs = $('.wx-days', box);
  const card = $('.wx-day', box);
  const say = el('p', 'wx-say');
  const icons = el('div', 'wx-icons');
  const chart = el('div', 'wx-chart');
  icons.setAttribute('aria-hidden', 'true');
  chart.tabIndex = 0;
  chart.setAttribute('role', 'slider');
  chart.setAttribute('aria-label', 'The day hour by hour');

  const T = { height: 176, side: 20, warm: 32, cool: 92, base: 148, tall: 32, bar: 14 };
  let xs = [];
  function draw() {
    const { hours } = day;
    const w = chart.clientWidth;
    if (!w || hours.length < 2) return;
    const gap = (w - 2 * T.side) / (hours.length - 1);
    xs = hours.map((_, i) => T.side + i * gap);
    const temps = hours.map((h) => h.temp);
    const top = Math.max(...temps);
    const span = Math.max(8, top - Math.min(...temps));
    const ys = temps.map((t) => T.warm + ((top - t) / span) * (T.cool - T.warm));
    let line = `M${xs[0]} ${ys[0]}`;
    for (let i = 0; i < xs.length - 1; i++) {
      const [a, c, e] = [Math.max(0, i - 1), i + 1, Math.min(xs.length - 1, i + 2)];
      line += ` C${xs[i] + (xs[c] - xs[a]) / 6} ${ys[i] + (ys[c] - ys[a]) / 6} ${xs[c] - (xs[e] - xs[i]) / 6} ${ys[c] - (ys[e] - ys[i]) / 6} ${xs[c]} ${ys[c]}`;
    }
    // A number and a time every three hours; hours in between on a wide screen would only add clutter.
    const marks = hours.map((_, i) => i).filter((i) => i % 3 === 0);
    const tall = (h) => (h.chance / 100) * T.tall;
    const most = hours.reduce((best, h, i) => (h.chance > hours[best].chance ? i : best), 0);
    const bars = hours.map((h, i) => (h.chance >= 10 ? `<rect x="${xs[i] - T.bar / 2}" y="${T.base - tall(h)}" width="${T.bar}" height="${tall(h)}" rx="${Math.min(3, tall(h) / 2)}" class="b${hour === null || hour === i ? '' : ' dim'}"/>` : '')).join('');
    chart.innerHTML = `<svg width="${w}" height="${T.height}" viewBox="0 0 ${w} ${T.height}" aria-hidden="true"><path class="a" d="${line} L${xs.at(-1)} ${T.base} L${xs[0]} ${T.base} Z"/>${bars}${
      hour === null ? '' : `<path class="at" d="M${xs[hour]} ${ys[hour]}V${T.base}"/>`
    }<path class="l" d="${line}"/>${hour === null ? '' : `<circle class="dot" cx="${xs[hour]}" cy="${ys[hour]}" r="5"/>`}${marks
      .map((i) => `<text class="n" x="${xs[i]}" y="${ys[i] - 11}">${Math.round(temps[i])}°</text><text class="t" x="${xs[i]}" y="${T.height - 5}">${hourName(hours[i].hour)}</text>`)
      .join('')}${hour === null && hours[most].chance >= 10 ? `<text class="r" x="${clamp(xs[most], 44, w - 44)}" y="${T.base - tall(hours[most]) - 6}">${hours[most].chance}% rain</text>` : ''}</svg>`;
    if (icons.dataset.for !== `${day.date}${w}`) {
      icons.dataset.for = `${day.date}${w}`;
      icons.innerHTML = marks.map((i) => `<span style="left: ${xs[i]}px">${svg(ICONS[iconAt(hours[i], day.sun)])}</span>`).join('');
    }
  }
  const reading = (h) => `${hourName(h.hour)} · ${Math.round(h.temp)}°, ${h.chance}% rain, ${compass(h.dir)} ${Math.round(h.wind)} km/h`;
  const touch = window.matchMedia && window.matchMedia('(hover: none)').matches;
  function pick(i) {
    if (i === hour && say.textContent) return;
    hour = i;
    say.textContent = i === null ? `${touch ? 'Drag' : 'Move'} along the day to read each hour` : reading(day.hours[i]);
    say.classList.toggle('on', i !== null);
    chart.setAttribute('aria-valuemin', '6');
    chart.setAttribute('aria-valuemax', '21');
    chart.setAttribute('aria-valuenow', String(i === null ? 6 : day.hours[i].hour));
    chart.setAttribute('aria-valuetext', reading(day.hours[i === null ? 0 : i]));
    draw();
  }
  const at = (e) => {
    const x = e.clientX - chart.getBoundingClientRect().left;
    pick(clamp(Math.round((x - T.side) / (xs[1] - xs[0])), 0, xs.length - 1));
  };
  chart.addEventListener('pointerdown', at);
  chart.addEventListener('pointermove', at);
  ['pointerleave', 'pointercancel', 'blur'].forEach((name) => chart.addEventListener(name, () => pick(null)));
  chart.addEventListener('pointerup', (e) => e.pointerType !== 'mouse' && pick(null));
  chart.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    pick(clamp(hour === null ? 0 : hour + step, 0, xs.length - 1));
  });

  function show(next, tapped) {
    day = next;
    [...tabs.children].forEach((b) => b.setAttribute('aria-pressed', String(b.value === day.date)));
    const facts = el('dl', 'wx-facts');
    day.rows.forEach(([name, value]) => {
      const row = el('div');
      row.append(el('dt', '', name), el('dd', '', value));
      facts.append(row);
    });
    const turns = el('ul', 'wx-turns');
    day.turns.forEach(([name, mins]) => {
      const li = el('li', '', name);
      li.append(el('b', '', N.time(mins)));
      turns.append(li);
    });
    const far = days.indexOf(day) >= 3 ? ' This far out it can all change, so check again closer to the day.' : '';
    // Side by side on a wide screen: the day drawn on the left, its facts on the right.
    const drawn = el('div', 'wx-drawn');
    const told = el('div', 'wx-told');
    drawn.append(el('p', 'wx-date', day.full), el('h3', '', day.words), el('p', 'wx-sub', `High ${day.hi}°, low ${day.lo}°. ${day.suits}.`));
    if (day.hours.length > 1) drawn.append(say, icons, chart);
    told.append(facts, turns, el('p', 'wx-note', `Surf and tides are estimates.${far}`));
    card.replaceChildren(drawn, told);
    say.textContent = '';
    hour = null;
    if (day.hours.length > 1) pick(null);
    if (tapped) {
      card.classList.remove('in');
      void card.offsetWidth;
      card.classList.add('in');
      try {
        history.replaceState(null, '', `#${day.date}`);
      } catch { /* a page shown inside another can't change its address */ }
    }
  }

  // ---------------------------------------------------------------- the week's tides (tideWeek.ts)

  const tideBox = document.querySelector('.wt');
  function tides(sea) {
    const list = days.map((d) => ({ ...d, tides: tidesOn(sea, d.date).map((t) => ({ ...t, day: d, light: t.mins >= d.sun.rise && t.mins <= d.sun.set })) }));
    while (list.length && !list.at(-1).tides.length) list.pop(); // a day the sea's forecast doesn't reach
    const turns = list.flatMap((d, i) => d.tides.map((t) => ({ ...t, at: i * 1440 + t.mins })));
    if (!tideBox || list.length < 2 || !turns.length) return;
    const today = N.now().date;
    const top = turns.reduce((a, b) => (b.level > a.level ? b : a));
    const low = turns.reduce((a, b) => (b.level < a.level ? b : a));
    const span = list.length * 1440;

    // One smooth wave: half a cosine from each turn to the next. The turns either side of the week
    // carry it to the edges.
    const ends = [...turns];
    const next = tidesOn(sea, nextDay(list.at(-1).date))[0];
    ends.unshift({ at: turns[0].at - 372, level: (turns[1] || turns[0]).level });
    ends.push(next ? { at: span + next.mins, level: next.level } : { at: turns.at(-1).at + 372, level: ends.at(-2).level });
    const levelAt = (m) => {
      const i = ends.findIndex((e) => e.at > m);
      if (i <= 0) return ends.at(i ? -1 : 0).level;
      const [a, b] = [ends[i - 1], ends[i]];
      return a.level + ((b.level - a.level) * (1 - Math.cos((Math.PI * (m - a.at)) / (b.at - a.at)))) / 2;
    };

    const when = (t) => `${t.day.date === today ? 'today' : `${t.day.name.slice(0, 3)} ${t.day.num}`} at ${N.time(t.mins)}`;
    const read = (t) => `${t.day.name.slice(0, 3)} ${t.day.num} · ${t.high ? 'High' : 'Low'} ${N.time(t.mins)}, ${metres(t.level)}`;
    $('.wt-sub', tideBox).textContent = `Highest ${when(top)}, lowest ${when(low)}.`;
    const line = $('.wt-say', tideBox);
    const wave = $('.wt-wave', tideBox);
    let on = null;
    function paint() {
      const w = wave.clientWidth;
      if (!w) return;
      const x = (m) => (m / span) * w;
      const y = (v) => 86 - ((v - low.level) / (top.level - low.level || 1)) * 58;
      let d = '';
      for (let m = 0; m <= span; m += 20) d += `${m ? 'L' : 'M'}${x(m).toFixed(1)} ${y(levelAt(m)).toFixed(1)}`;
      const inside = (v) => clamp(v, 18, w - 18);
      const n = N.now();
      const t = on === null ? null : turns[on];
      // On a phone the days are a list below, so the wave names them itself.
      const names = window.matchMedia('(min-width: 760px)').matches
        ? ''
        : list.map((q, i) => `<text class="t" x="${x((i + 0.5) * 1440)}" y="126">${q.date === today ? 'Today' : q.name.slice(0, 3)}</text>`).join('');
      wave.innerHTML = `<svg width="${w}" height="132" viewBox="0 0 ${w} 132" aria-hidden="true">${names}<path class="a" d="${d}V108H0Z"/>${list
        .slice(1)
        .map((_, i) => `<path class="s" d="M${x((i + 1) * 1440)} 28V108"/>`)
        .join('')}<path class="l" d="${d}"/>${
        t
          ? `<circle class="dot" cx="${x(t.at)}" cy="${y(t.level)}" r="5"/>`
          : `<text class="n" x="${inside(x(top.at))}" y="18">${metres(top.level)}</text><text class="n" x="${inside(x(low.at))}" y="103">${metres(low.level)}</text>${
              list[0].date === n.date ? `<circle class="now" cx="${x(n.mins)}" cy="${y(levelAt(n.mins))}" r="5"/>` : ''
            }`
      }</svg>`;
    }
    function choose(i) {
      if (i === on && line.textContent) return;
      on = i;
      line.textContent = i === null ? `${touch ? 'Drag' : 'Move'} along the week to read each tide` : read(turns[i]);
      line.classList.toggle('on', i !== null);
      wave.setAttribute('aria-valuemin', '1');
      wave.setAttribute('aria-valuemax', String(turns.length));
      wave.setAttribute('aria-valuenow', String((i || 0) + 1));
      wave.setAttribute('aria-valuetext', read(turns[i || 0]));
      paint();
    }
    const near = (e) => {
      const r = wave.getBoundingClientRect();
      const m = ((e.clientX - r.left) / r.width) * span;
      choose(turns.reduce((best, t, i) => (Math.abs(t.at - m) < Math.abs(turns[best].at - m) ? i : best), 0));
    };
    wave.addEventListener('pointerdown', near);
    wave.addEventListener('pointermove', near);
    ['pointerleave', 'pointercancel', 'blur'].forEach((name) => wave.addEventListener(name, () => choose(null)));
    wave.addEventListener('pointerup', (e) => e.pointerType !== 'mouse' && choose(null));
    wave.addEventListener('keydown', (e) => {
      const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      choose(clamp(on === null ? 0 : on + step, 0, turns.length - 1));
    });

    // Morning first, arvo and evening second, so a day with only one still lines up.
    const cell = (all) =>
      [all.find((t) => t.mins < 720), all.find((t) => t.mins >= 720)].map((t) => (t ? el('span', t.light ? 'day' : '', N.time(t.mins)) : el('span')));
    const rows = list.map((d) => {
      const tr = el('tr');
      tr.setAttribute('role', 'row'); // laid out as columns on a wide screen, still read as a table
      const name = el('th', '', d.date === today ? 'Today' : `${d.name.slice(0, 3)} ${d.num}`);
      name.scope = 'row';
      name.setAttribute('role', 'rowheader');
      tr.append(name);
      [true, false].forEach((high) => {
        const td = el('td');
        td.setAttribute('role', 'cell');
        td.dataset.l = high ? 'High' : 'Low';
        td.append(...cell(d.tides.filter((t) => t.high === high)));
        tr.append(td);
      });
      return tr;
    });
    $('tbody', tideBox).replaceChildren(...rows);
    tideBox.hidden = false;
    choose(null);
    if (window.ResizeObserver) new ResizeObserver(paint).observe(wave);
    if (location.hash === '#tides') tideBox.scrollIntoView();
  }
  const nextDay = (date) => new Date(Date.parse(`${date}T00:00:00Z`) + 864e5).toISOString().slice(0, 10);

  function fill(week) {
    const today = N.now().date;
    days = daysOf(week, today).slice(0, 7);
    if (days.length < 2) throw new Error('short');
    tabs.replaceChildren(
      ...days.map((d) => {
        const b = el('button');
        b.type = 'button';
        b.value = d.date;
        const isToday = d.date === today;
        b.setAttribute('aria-label', `${isToday ? 'Today' : d.full}, ${SAYS[d.sky]}, ${d.hi} degrees${d.chance >= 30 ? `, ${d.chance}% chance of rain` : ''}`);
        const i = el('span', 'i');
        i.innerHTML = svg(ICONS[d.sky]);
        b.append(el('span', 'd', isToday ? 'Today' : d.name.slice(0, 3)), i, el('span', 'c', d.chance >= 30 ? `${d.chance}%` : ''), el('b', '', `${d.hi}°`), el('span', 'lo', `${d.lo}°`));
        b.addEventListener('click', () => show(d, true));
        return b;
      }),
    );
    box.classList.add('ready');
    show(days.find((d) => `#${d.date}` === location.hash) || days[0]);
    if (window.ResizeObserver) new ResizeObserver(draw).observe(chart);
    if (document.fonts) document.fonts.ready.then(draw);
    tides(week.sea);
  }

  load()
    .then(fill)
    .catch(() => {
      box.classList.add('off');
      $('.wx-wait', box).textContent = 'The forecast isn’t loading just now. Try again in a few minutes.';
    });
})();
