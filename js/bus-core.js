// Made by scripts/bus-core.mjs from the app's own bus rules. Don't edit here.
(function () {
const KM_PER_DEG = 111.2;
const ROUND_ABOUT = 1.3;
const WALK_KM_PER_MIN = 4.5 / 60;
const NEXT_DOOR_KM = 0.25;
const DAY = 1440;
const kmApart = (a, b) => Math.hypot(b[0] - a[0], (b[1] - a[1]) * Math.cos((((a[0] + b[0]) / 2) * Math.PI) / 180)) * KM_PER_DEG;
const walkMins = (km) => Math.max(1, Math.ceil((km * ROUND_ABOUT) / WALK_KM_PER_MIN));
const dayAfter = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
function openBuses(file) {
    if (!file || file.v !== 1 || !file.stops?.length || !file.patterns?.length)
        return undefined;
    const stops = file.stops.map(([id, name, area, lat, lng, bay]) => ({ id, name, area, at: [lat, lng], bay, group: -1 }));
    const places = [];
    const add = (id, name, where, all, main) => {
        const at = [0, 1].map((x) => all.reduce((sum, s) => sum + stops[s].at[x], 0) / all.length);
        all.forEach((s) => (stops[s].group = places.length));
        places.push({ id, name, where, area: stops[all[0]].area, stops: all, at, routes: [], main });
    };
    for (const [name, where, all] of file.places)
        add(name.toLowerCase().replace(/[^a-z]+/g, '-'), name, where, all, true);
    const same = new Map();
    stops.forEach((s, i) => {
        if (s.group < 0)
            same.set(`${s.area}|${s.name}`, [...(same.get(`${s.area}|${s.name}`) ?? []), i]);
    });
    for (const all of same.values())
        add(stops[all[0]].id, stops[all[0]].name, stops[all[0]].area, all, false);
    const patterns = file.patterns.map(([route, way, end, all, noOn, noOff, road, marks]) => {
        for (const s of all) {
            const { routes } = places[stops[s].group];
            if (!routes.includes(route))
                routes.push(route);
        }
        const line = [];
        for (let i = 0; i < road.length; i += 2) {
            const was = line[line.length - 1];
            line.push(was ? [was[0] + road[i] / 1e5, was[1] + road[i + 1] / 1e5] : [road[i] / 1e5, road[i + 1] / 1e5]);
        }
        return { route, way, end, stops: all, noOn: new Set(noOn), noOff: new Set(noOff), road: line, marks };
    });
    places.forEach((p) => p.routes.sort());
    const near = stops.map((a) => stops.flatMap((b, j) => {
        if (a === b)
            return [[j, 0]];
        const km = kmApart(a.at, b.at);
        return km <= NEXT_DOOR_KM || a.group === b.group ? [[j, a.group === b.group && km < 0.1 ? 0 : walkMins(km)]] : [];
    }));
    const dates = Object.keys(file.dates).sort();
    return { read: file.read, last: dates[dates.length - 1], stops, places, patterns, timings: file.timings, services: file.services, dates: file.dates, near };
}
const busPlace = (net, id) => net.places.find((p) => p.id === id || p.stops.some((s) => net.stops[s].id === id));
const FEED_OLD_S = 180;
const SEEN_OLD_S = 180;
const SEEN_GONE_S = 600;
function busFeedNow(feed, since) {
    return feed && feed.v === 1 && since >= 0 && feed.now - feed.made + since <= FEED_OLD_S ? { ...feed, now: feed.now + since } : undefined;
}
const findLive = (feed) => {
    const by = new Map();
    for (const r of feed?.runs ?? []) {
        if (r.start === undefined || !r.date || r.extra)
            continue;
        const key = `${r.route}|${r.date}|${r.start}`;
        by.set(key, [...(by.get(key) ?? []), r]);
    }
    return by;
};
const sameWay = (net, line, r) => !r.stop || net.stops[line.stops[r.stop[0] - 1]]?.id === r.stop[1];
function goLive(run, r, nowS, now) {
    if (r.off) {
        run.off = true;
        return;
    }
    const first = r.late[0]?.[0];
    if (first !== undefined)
        run.next = first - 1;
    let [at, late] = [0, 0];
    run.arr = [...run.due];
    run.dep = [...run.due];
    for (let i = run.next; i < run.due.length; i++) {
        let into;
        while (at < r.late.length && r.late[at][0] <= i + 1) {
            const [seq, out, arr, skip] = r.late[at++];
            if (skip) {
                if (seq === i + 1)
                    (run.skips ?? (run.skips = new Set())).add(i);
                continue;
            }
            late = (out ?? arr ?? late * 60) / 60;
            if (seq === i + 1 && typeof arr === 'number')
                into = arr / 60;
        }
        const before = i > run.next ? run.dep[i - 1] : -Infinity;
        run.arr[i] = Math.max(before, run.due[i] + (into ?? late));
        run.dep[i] = Math.max(run.arr[i], run.due[i] + late);
    }
    const ago = r.bus ? Math.max(0, nowS - r.bus.seen) : Infinity;
    if (r.bus && ago <= SEEN_GONE_S) {
        run.bus = { at: r.bus.at, next: r.bus.seq === undefined ? undefined : r.bus.seq - 1, there: !!r.bus.there, ago };
        if (run.bus.next !== undefined)
            run.next = Math.max(run.next, run.bus.next);
    }
    run.live = ago <= SEEN_OLD_S ? 'seen' : r.late.length ? 'said' : undefined;
    if (run.live === 'seen')
        for (let i = run.next; i < run.due.length; i++) {
            run.arr[i] = Math.max(run.arr[i], i === run.next && run.bus?.there ? run.arr[i] : now);
            run.dep[i] = Math.max(run.dep[i], now);
        }
}
const runKey = (route, way, date, start) => `${route}|${way}|${date}|${start}`;
function runsOn(net, today, inDays, feed, live, now) {
    const date = dayAfter(today, inDays);
    return (net.dates[date] ?? []).flatMap((service) => {
        const runs = [];
        const all = net.services[service];
        for (let i = 0; i < all.length; i += 2) {
            const [pattern, after] = net.timings[all[i]];
            const line = net.patterns[pattern];
            const start = all[i + 1];
            const due = after.map((m) => m + start + inDays * DAY);
            const run = { key: runKey(line.route, line.way, date, start), line, due, arr: due, dep: due, next: 0 };
            const found = live.get(`${line.route}|${date}|${start}`)?.find((r) => sameWay(net, line, r));
            if (found && feed)
                goLive(run, found, feed.now, now);
            runs.push(run);
        }
        return runs;
    });
}
const canGetOn = (run, i, now) => i < run.due.length - 1 && !run.line.noOn.has(i) && !run.skips?.has(i) && i >= run.next && run.dep[i] >= now;
const canGetOff = (run, i) => !run.line.noOff.has(i) && !run.skips?.has(i);
const SPARE_MIN = 2;
const CHANGE_MIN = 4;
const HERE_MAX_KM = 1.2;
const WAIT_MAX = [75, 180];
const DAYS_AHEAD = 7;
const SHOWN = 3;
const CHANGE_WORTH = 15;
const WAIT_WORTH = 20;
const ON_FOOT_MAX = 20;
const alerted = (net, alerts, nowS, now, route, stops, leave) => !!alerts?.some((a) => {
    const at = nowS + (leave - now) * 60;
    return a.routes.includes(route) && (!a.from || a.from <= at) && (!a.to || a.to >= at) && stops.some((s) => a.stops?.includes(net.stops[s].id));
});
function planBuses(net, { today, now, when, from, to, feed }) {
    const start = Math.max(now, when ?? now);
    const live = findLive(feed);
    const offs = new Map();
    for (const s of to.stops)
        for (const [t, mins] of net.near[s])
            offs.set(t, Math.min(offs.get(t) ?? Infinity, to.stops.includes(t) ? 0 : mins));
    const ons = new Map();
    if ('here' in from) {
        net.stops.forEach((s, i) => {
            const km = kmApart(from.here, s.at);
            if (km <= HERE_MAX_KM)
                ons.set(i, [walkMins(km), km]);
        });
    }
    else
        for (const s of from.place.stops)
            for (const [t, mins] of net.near[s])
                if (!ons.has(t) || ons.get(t)[0] > mins)
                    ons.set(t, from.place.stops.includes(t) ? [0, 0] : [mins, kmApart(net.stops[s].at, net.stops[t].at)]);
    const km = kmApart('here' in from ? from.here : from.place.at, to.at);
    const onFoot = walkMins(km) <= ON_FOOT_MAX ? walkMins(km) : undefined;
    const plan = { trips: [], off: [], onFoot, risky: false };
    const day = Math.floor(start / DAY);
    for (let d = day; d < day + DAYS_AHEAD && !plan.trips.length; d++) {
        const runs = [...(d === day ? runsOn(net, today, d - 1, feed, live, now) : []), ...runsOn(net, today, d, feed, live, now)];
        const ready = d === day ? start : d * DAY;
        const all = WAIT_MAX.reduce((found, wait) => (found.length ? found : findTrips(net, runs, ons, offs, ready, wait)), []);
        const fine = feed ? all.filter((t) => !t.legs.some((l) => alerted(net, feed.alerts, feed.now, now, l.route, [l.from, l.to], l.leave))) : all;
        plan.risky = all.length > 0 && !fine.length;
        plan.trips = pickBest(fine.length ? fine : all);
        if (plan.trips.length === 1) {
            const more = pickBest(findTrips(net, runsOn(net, today, d + 1, feed, live, now), ons, offs, Math.max(start, (d + 1) * DAY), WAIT_MAX[0]));
            if (more[0])
                plan.trips.push(more[0]);
        }
        const till = plan.trips[0]?.legs[0].leave ?? -Infinity;
        plan.off = runs
            .filter((r) => r.off)
            .flatMap((r) => {
            const i = r.line.stops.findIndex((s) => ons.has(s));
            const j = r.line.stops.findIndex((s, k) => k > i && offs.has(s));
            return i >= 0 && j > i && r.due[i] >= ready && r.due[i] <= till + 30 ? [{ route: r.line.route, due: r.due[i] }] : [];
        })
            .sort((a, b) => a.due - b.due);
    }
    return plan;
}
const legKey = (l) => `${l.route}-${l.from}-${l.to}-${Math.floor(l.due)}`;
function legFrom(run, i, j) {
    const { line, bus } = run;
    const away = bus?.next === undefined ? -1 : i - bus.next;
    return {
        run: run.key,
        route: line.route,
        end: line.end,
        from: line.stops[i],
        to: line.stops[j],
        leave: run.dep[i],
        arrive: run.arr[j],
        due: run.due[i],
        live: run.live,
        bus: bus && run.live === 'seen' && away >= 0 ? { away, stop: line.stops[bus.next], there: bus.there } : undefined,
        stops: j - i,
        road: line.road.slice(line.marks[i], line.marks[j] + 1),
    };
}
function busTripOf(net, key, { today, now, feed }) {
    const live = findLive(feed);
    const legs = key.split('+').map((part) => {
        const due = Number(part.split('-')[3]);
        const day = Math.floor(due / DAY);
        for (const d of [day, day - 1])
            for (const run of Number.isFinite(d) ? runsOn(net, today, d, feed, live, now) : []) {
                if (run.off || !part.startsWith(`${run.line.route}-`))
                    continue;
                const i = run.line.stops.findIndex((from, k) => part.startsWith(`${run.line.route}-${from}-`) && Math.floor(run.due[k]) === due);
                const j = i < 0 ? -1 : run.line.stops.findIndex((to, k) => k > i && legKey({ route: run.line.route, from: run.line.stops[i], to, due: run.due[i] }) === part);
                if (j > 0)
                    return legFrom(run, i, j);
            }
        return undefined;
    });
    if (!legs.every((l) => !!l))
        return undefined;
    return { key, legs, walk: 0, walkKm: 0, after: 0, setOff: legs[0].leave, arrive: legs[legs.length - 1].arrive };
}
function findTrips(net, runs, ons, offs, ready, wait) {
    const trips = [];
    const going = runs.filter((r) => !r.off);
    const made = (legs, [walk, walkKm]) => {
        const end = legs[legs.length - 1];
        const after = offs.get(end.to) ?? 0;
        return { key: legs.map(legKey).join('+'), legs, walk, walkKm, after, setOff: legs[0].leave - walk, arrive: end.arrive + after };
    };
    const offAt = (run, i) => {
        let best;
        for (let j = i + 1; j < run.due.length; j++) {
            const after = offs.get(run.line.stops[j]);
            if (after === undefined || !canGetOff(run, j))
                continue;
            const felt = run.arr[j] + after * 3;
            if (!best || felt < best.felt)
                best = { j, at: run.arr[j] + after, felt };
        }
        return best;
    };
    const seconds = new Map();
    for (const run of going)
        for (let k = 0; k < run.due.length - 1; k++) {
            if (!canGetOn(run, k, ready))
                continue;
            const off = offAt(run, k);
            if (!off)
                break;
            const stop = run.line.stops[k];
            if (!seconds.has(stop))
                seconds.set(stop, []);
            seconds.get(stop).push({ run, k, j: off.j, at: off.at });
        }
    seconds.forEach((all) => all.sort((a, b) => a.run.dep[a.k] - b.run.dep[b.k]));
    for (const run of going) {
        let on;
        for (let i = 0; i < run.due.length - 1; i++) {
            const walk = ons.get(run.line.stops[i]);
            if (!walk || !canGetOn(run, i, ready + (walk[0] ? walk[0] + SPARE_MIN : 0)))
                continue;
            if (!on || walk[0] < on.walk[0])
                on = { i, walk };
        }
        if (!on)
            continue;
        const { i, walk } = on;
        const straight = offAt(run, i);
        if (straight)
            trips.push(made([legFrom(run, i, straight.j)], walk));
        let best;
        for (let j = i + 1; j < run.due.length; j++) {
            if (!canGetOff(run, j))
                continue;
            for (const [stop, foot] of net.near[run.line.stops[j]]) {
                const by = run.arr[j] + CHANGE_MIN + foot;
                const next = seconds.get(stop)?.filter((s) => s.run.line.route !== run.line.route && s.run.dep[s.k] >= by && s.run.dep[s.k] <= by + wait);
                if (!next?.length)
                    continue;
                const main = net.places[net.stops[stop].group].main;
                for (const s of next.slice(0, 3)) {
                    if (straight && s.at >= straight.at)
                        continue;
                    const better = !best || s.at < best.at || (s.at === best.at && (foot < best.foot || (foot === best.foot && main && !best.main)));
                    if (better)
                        best = { at: s.at, foot, main, legs: [legFrom(run, i, j), legFrom(s.run, s.k, s.j)] };
                }
            }
        }
        if (best)
            trips.push(made(best.legs, walk));
    }
    return trips;
}
function pickBest(all) {
    const beats = (a, b) => {
        const [x, y] = [a.legs.length, b.legs.length];
        if (x < y)
            return a.setOff >= b.setOff - WAIT_WORTH && a.arrive <= b.arrive + CHANGE_WORTH;
        return x === y && a.setOff >= b.setOff && a.arrive <= b.arrive && a.walk + a.after <= b.walk + b.after + 3;
    };
    const kept = [];
    for (const t of [...all].sort((a, b) => a.legs.length - b.legs.length || a.arrive - b.arrive || b.setOff - a.setOff || a.walk - b.walk))
        if (!kept.some((k) => beats(k, t)))
            kept.push(t);
    return kept.sort((a, b) => a.arrive - b.arrive || b.setOff - a.setOff).slice(0, SHOWN);
}
function busesFrom(net, { today, now, when, place, feed, count = 6 }) {
    const start = Math.max(now, when ?? now);
    const live = findLive(feed);
    const day = Math.floor(start / DAY);
    for (let d = day; d < day + DAYS_AHEAD; d++) {
        const runs = [...(d === day ? runsOn(net, today, d - 1, feed, live, now) : []), ...runsOn(net, today, d, feed, live, now)];
        const out = runs.flatMap((run) => {
            const i = run.line.stops.findIndex((s, k) => place.stops.includes(s) && (run.off ? k < run.due.length - 1 && run.due[k] >= start : canGetOn(run, k, start)));
            if (i < 0 || (feed && alerted(net, feed.alerts, feed.now, now, run.line.route, [run.line.stops[i]], run.dep[i])))
                return [];
            const away = run.bus?.next === undefined ? -1 : i - run.bus.next;
            const bus = run.bus && run.live === 'seen' && away >= 0 ? { away, stop: run.line.stops[run.bus.next], there: run.bus.there } : undefined;
            return [{ key: run.key, route: run.line.route, end: run.line.end, from: run.line.stops[i], leave: run.off ? run.due[i] : run.dep[i], due: run.due[i], live: run.live, bus, off: run.off }];
        });
        if (out.length)
            return out.sort((a, b) => a.leave - b.leave).slice(0, count);
    }
    return [];
}
function lineOf(net, r) {
    for (const service of (r.date && r.start !== undefined && net.dates[r.date]) || []) {
        const all = net.services[service];
        for (let i = 0; i < all.length; i += 2) {
            const line = net.patterns[net.timings[all[i]][0]];
            if (all[i + 1] === r.start && line.route === r.route && sameWay(net, line, r))
                return line;
        }
    }
    return net.patterns.find((p) => p.route === r.route && !!r.stop && sameWay(net, p, r));
}
function busesNow(net, feed) {
    return (feed?.runs ?? [])
        .flatMap((r, n) => {
        const ago = r.bus ? Math.max(0, feed.now - r.bus.seen) : Infinity;
        if (!r.bus || ago > SEEN_GONE_S || r.off)
            return [];
        const line = net && lineOf(net, r);
        const late = [...r.late].reverse().find((l) => l[0] <= (r.bus.seq ?? 1) && l[1] !== null)?.[1] ?? r.late.find((l) => l[1] !== null)?.[1];
        return [
            {
                key: r.start === undefined ? `${r.route}|${n}` : runKey(r.route, line?.way ?? n, r.date ?? '', r.start),
                route: r.route,
                end: line?.end,
                line: line && net.patterns.indexOf(line),
                at: r.bus.at,
                ago,
                old: ago > SEEN_OLD_S,
                late: late === undefined || late === null ? undefined : late / 60,
                next: r.bus.seq === undefined ? undefined : line?.stops[r.bus.seq - 1],
                there: !!r.bus.there,
            },
        ];
    })
        .sort((a, b) => a.route.localeCompare(b.route) || (a.end ?? '').localeCompare(b.end ?? ''));
}
const LATE_MIN = 1.5;
const TONIGHT_MIN = 300;
const busStopName = ({ name, bay }) => (bay ? `${name}, ${bay}` : name);
const shown = (mins) => Math.floor(mins + 1e-6);
function busRunning(leg) {
    const late = leg.leave - leg.due;
    const n = Math.round(Math.abs(late));
    if (leg.live === 'seen')
        return { live: true, text: late >= LATE_MIN ? `Live: ${n} min late` : late <= -LATE_MIN ? `Live: ${n} min early` : 'Live: on time' };
    if (leg.live === 'said' && late >= LATE_MIN)
        return { live: false, text: `Translink expects it ${n} min late` };
    return { live: false, text: 'From the timetable' };
}
function inWords(mins) {
    const m = Math.floor(mins);
    if (m <= 0)
        return 'now';
    return m < 60 ? `in ${m} min` : m % 60 ? `in ${Math.floor(m / 60)} hr ${m % 60} min` : `in ${Math.floor(m / 60)} hr`;
}
const busIn = (leave, now) => (leave - now < 180 ? inWords(leave - now) : undefined);
const minsLong = (mins) => {
    const m = Math.max(1, Math.round(mins));
    return m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)} hr ${m % 60} min` : `${Math.floor(m / 60)} hr`;
};
const busTripLong = (trip) => minsLong(trip.arrive - trip.setOff);
function awayWords(net, { bus }) {
    if (!bus)
        return undefined;
    if (bus.away === 0)
        return bus.there ? 'The bus is at your stop now.' : 'The bus is on its way to your stop now.';
    const name = net.stops[bus.stop].name;
    const far = bus.away === 1 ? 'one stop before yours' : `${bus.away} stops before yours`;
    return bus.there ? `The bus is at ${name}, ${far}.` : `The bus is coming up to ${name}, ${far}.`;
}
function busSteps(net, trip, now, { clock, distance, dayName }) {
    const steps = [];
    const time = (mins) => clock(((shown(mins) % DAY) + DAY) % DAY);
    const first = trip.legs[0];
    if (trip.walk)
        steps.push({ kind: 'walk', head: `Walk to your stop: ${busStopName(net.stops[first.from])}`, stop: first.from, lines: [{ text: `${distance(trip.walkKm)} away, about ${trip.walk} min on foot` }] });
    trip.legs.forEach((leg, n) => {
        const stop = net.stops[leg.from];
        const day = Math.floor(leg.leave / DAY);
        const when = n || day <= 0 || leg.leave - now < TONIGHT_MIN ? `at ${time(leg.leave)}` : `${dayName(day)} at ${time(leg.leave)}`;
        const how = busRunning(leg);
        const lines = [];
        if (n) {
            const before = trip.legs[n - 1];
            const wait = Math.max(1, Math.round(leg.leave - before.arrive));
            const same = net.stops[before.to] === stop || net.stops[before.to].group === stop.group;
            lines.push({ text: same ? `${wait} min to change` : `${wait} min to change, from the stop close by` });
        }
        lines.push({ text: `Hop on at ${busStopName(stop)}` });
        lines.push({ text: Math.abs(leg.leave - leg.due) < LATE_MIN || !leg.live ? how.text : `${how.text} (due ${time(leg.due)})`, live: how.live });
        const away = awayWords(net, leg);
        if (away)
            lines.push({ text: away, live: true });
        steps.push({ kind: 'ride', head: n ? `Change to the ${leg.route} to ${leg.end} ${when}` : `Catch the ${leg.route} to ${leg.end} ${when}`, route: leg.route, stop: leg.from, lines });
        const rode = minsLong(leg.arrive - leg.leave);
        steps.push({ kind: 'off', head: `Hop off at ${busStopName(net.stops[leg.to])}`, stop: leg.to, lines: [{ text: `${time(leg.arrive)} · ${leg.stops === 1 ? `${rode} on the bus, the next stop` : `${rode} on the bus, ${leg.stops} stops`}` }] });
    });
    if (trip.after)
        steps.push({ kind: 'walk', head: `Then about ${trip.after} min on foot`, lines: [] });
    return steps;
}
const NO_BUSES = { head: 'No buses we can find that way', text: 'It might take more than one change. Translink’s journey planner looks at every bus and train.' };
const busesOut = (n, seen, asked) => !seen ? (asked ? 'We can’t see the buses right now.' : 'Looking for the buses…') : n === 1 ? 'One bus out now' : n ? `${n} buses out now` : 'No buses out right now';
function busNowWords(net, bus) {
    const lines = [];
    const stop = bus.next === undefined ? undefined : net?.stops[bus.next];
    if (stop)
        lines.push(bus.there ? `Stopped at ${stop.name}` : `Next stop ${stop.name}`);
    if (bus.old)
        lines.push(`Last seen ${Math.round(bus.ago / 60)} min ago`);
    else if (bus.late !== undefined) {
        const n = Math.round(Math.abs(bus.late));
        lines.push(bus.late >= LATE_MIN ? `${n} min late` : bus.late <= -LATE_MIN ? `${n} min early` : 'On time');
    }
    return lines;
}
const busAlerts = (net, feed, about) => {
    const ids = about?.places.flatMap((p) => p.stops.map((s) => net.stops[s].id));
    const at = (feed?.now ?? 0) + (about?.away ?? 0) * 60;
    return (feed?.alerts ?? []).filter((a) => {
        if (!about)
            return true;
        if (about.away && ((a.to ?? Infinity) < at || (a.from ?? 0) > at))
            return false;
        return a.routes.some((r) => about.routes.includes(r)) || a.stops?.some((s) => ids?.includes(s));
    });
};
function findBusPlaces(net, typed) {
    const tidy = (s) => ` ${s.toLowerCase().replace(/\bst\b/g, 'street').replace(/\brd\b/g, 'road').replace(/\bdr\b/g, 'drive').replace(/\bave\b/g, 'avenue').replace(/\btce\b/g, 'terrace').replace(/[^a-z0-9]+/g, ' ')} `;
    const words = tidy(typed).trim().split(' ').filter(Boolean);
    if (!words.length)
        return net.places;
    return net.places.filter((p) => {
        const all = tidy([p.name, p.where, p.area, ...p.stops.map((s) => `${net.stops[s].name} ${net.stops[s].id}`), ...p.routes].join(' '));
        return words.every((w) => all.includes(` ${w}`));
    });
}
const busKms = (net, here) => net.places.map((p) => Math.min(...p.stops.map((s) => kmApart(here, net.stops[s].at))));
window.NoosaBus = { openBuses, busPlace, busFeedNow, planBuses, busTripOf, busesFrom, busesNow, busStopName, busRunning, busIn, busTripLong, busSteps, NO_BUSES, busesOut, busNowWords, busAlerts, findBusPlaces, busKms };
})();
