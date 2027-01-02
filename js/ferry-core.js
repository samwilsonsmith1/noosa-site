// Made by scripts/ferry-core.mjs from the app's own ferry rules. Don't edit here.
(function () {
const RAD = Math.PI / 180;
const KM_PER_DEG = 111.2;
function kmApart(a, b) {
    const across = (b[1] - a[1]) * Math.cos(((a[0] + b[0]) / 2) * RAD);
    return Math.hypot(b[0] - a[0], across) * KM_PER_DEG;
}
function minutes(time) {
    const m = /^(\d{1,2}):(\d\d)$/.exec(time ?? '');
    return m ? Number(m[1]) * 60 + Number(m[2]) : undefined;
}
function makeRoute(line, stops) {
    const km = [0];
    for (let i = 1; i < line.length; i++)
        km.push(km[i - 1] + kmApart(line[i - 1], line[i]));
    let floor = 0;
    return {
        line,
        km,
        stops: stops.map((stop) => {
            if (!stop)
                return undefined;
            let best = { away: Infinity, at: floor };
            for (let i = 1; i < line.length; i++) {
                const [a, b] = [line[i - 1], line[i]];
                const across = Math.cos(stop[0] * RAD);
                const [dx, dy] = [(b[1] - a[1]) * across, b[0] - a[0]];
                const long = dx * dx + dy * dy;
                const t = long ? Math.min(1, Math.max(0, ((stop[1] - a[1]) * across * dx + (stop[0] - a[0]) * dy) / long)) : 0;
                const away = kmApart(stop, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
                const at = km[i - 1] + (km[i] - km[i - 1]) * t;
                if (at >= floor && away < best.away)
                    best = { away, at };
            }
            floor = best.at;
            return best.at;
        }),
    };
}
function spotAt(route, at) {
    const { line, km } = route;
    let i = 1;
    while (i < km.length - 1 && km[i] < at)
        i++;
    const t = km[i] > km[i - 1] ? Math.min(1, Math.max(0, (at - km[i - 1]) / (km[i] - km[i - 1]))) : 0;
    return [line[i - 1][0] + (line[i][0] - line[i - 1][0]) * t, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * t];
}
function runsOf(day) {
    const ways = ['toHastings', 'toTewantin'];
    return ways
        .flatMap((way) => (day[way] ?? []).map((run) => ({
        way,
        calls: (run ?? [])
            .flatMap((time, stop) => {
            const at = minutes(time);
            return at === undefined ? [] : [{ stop, at }];
        })
            .sort((a, b) => a.at - b.at),
    })))
        .filter((run) => run.calls.length > 1)
        .sort((a, b) => a.calls[0].at - b.calls[0].at);
}
const STANDS_MIN = 1;
const EARLY_MIN = 10;
const TURN_MAX_MIN = 30;
function boatsNow(route, day, now) {
    const runs = runsOf(day);
    const boats = [];
    const spot = (stop) => (route.stops[stop] === undefined ? undefined : spotAt(route, route.stops[stop]));
    const ends = (run) => run.calls[run.calls.length - 1];
    const goneOut = new Set();
    for (const run of runs) {
        const { way, calls } = run;
        const first = calls[0];
        const last = ends(run);
        const before = runs.filter((r) => !goneOut.has(r) && ends(r).stop === first.stop && ends(r).at <= first.at).pop();
        if (before)
            goneOut.add(before);
        if (now < first.at) {
            const since = before ? ends(before).at : -Infinity;
            const from = first.at - since <= TURN_MAX_MIN ? since : first.at - EARLY_MIN;
            if (now >= from)
                boats.push({ way, spot: spot(first.stop), from: first.stop, to: first.stop, end: last.stop, leaves: first.at });
            continue;
        }
        if (now >= last.at)
            continue;
        const i = calls.findIndex((c) => c.at > now);
        const [a, b] = [calls[i - 1], calls[i]];
        const gone = now - a.at;
        const sail = Math.max(1, b.at - a.at - (i < calls.length - 1 ? STANDS_MIN : 0));
        if (gone >= sail) {
            boats.push({ way, spot: spot(b.stop), from: b.stop, to: b.stop, end: last.stop, leaves: b.at });
            continue;
        }
        const [p, q] = [route.stops[a.stop], route.stops[b.stop]];
        boats.push({
            way,
            spot: p === undefined || q === undefined ? undefined : spotAt(route, p + (q - p) * (gone / sail)),
            from: a.stop,
            to: b.stop,
            end: last.stop,
        });
    }
    return boats;
}
function boatWords(boat, names, clock) {
    if (boat.leaves !== undefined)
        return `At ${names[boat.from]}, leaving for ${names[boat.end]} at ${clock(boat.leaves)}.`;
    if (boat.to === boat.end)
        return `On the last leg from ${names[boat.from]} to ${names[boat.to]}.`;
    return `Between ${names[boat.from]} and ${names[boat.to]}, heading to ${names[boat.end]}.`;
}
function noBoatWords(day, names, now, clock) {
    const runs = runsOf(day);
    if (!runs.length)
        return 'No ferries today.';
    const next = runs.find((r) => r.calls[0].at > now);
    if (!next)
        return 'Finished for today.';
    const [stop, time] = [names[next.calls[0].stop], clock(next.calls[0].at)];
    return next === runs[0] ? `Not running yet. The first one leaves ${stop} at ${time}.` : `Between runs. The next one leaves ${stop} at ${time}.`;
}
function ridesBetween(day, from, to) {
    return runsOf(day)
        .flatMap((run) => {
        const on = run.calls.findIndex((c) => c.stop === from);
        const off = run.calls.findIndex((c) => c.stop === to);
        return on >= 0 && off > on ? [{ leave: run.calls[on].at, arrive: run.calls[off].at }] : [];
    })
        .sort((a, b) => a.leave - b.leave);
}
const SPARE_MIN = 2;
const DAYS_AHEAD = 7;
function planTrip(dayIn, from, to, now, walk = 0) {
    const ready = now + (walk > 0 ? walk + SPARE_MIN : 0);
    let tooSoon;
    for (let inDays = 0; inDays < DAYS_AHEAD; inDays++) {
        const rides = ridesBetween(dayIn(inDays), from, to);
        const i = inDays ? 0 : rides.findIndex((r) => r.leave >= ready);
        if (!inDays)
            tooSoon = rides.filter((r) => r.leave >= now && r.leave < ready).pop()?.leave;
        if (i >= 0 && rides[i])
            return { ...rides[i], inDays, then: rides[i + 1], tooSoon };
    }
    return undefined;
}
const ROUND_ABOUT = 1.3;
const WALK_KM_PER_MIN = 4.5 / 60;
const WALK_MAX_KM = 2;
const RIVER = [
    [-26.376, 153.08], [-26.3815, 153.0775], [-26.386, 153.0745], [-26.391, 153.0712], [-26.3945, 153.066],
    [-26.3962, 153.06], [-26.396, 153.0545], [-26.3955, 153.0475], [-26.394, 153.0428], [-26.3905, 153.0417],
    [-26.3885, 153.0425], [-26.385, 153.047], [-26.3805, 153.0475], [-26.3765, 153.0445], [-26.3725, 153.039], [-26.35, 153.03],
];
const side = (a, b, p) => Math.sign((b[1] - a[1]) * (p[0] - a[0]) - (b[0] - a[0]) * (p[1] - a[1]));
const overRiver = (here, stop) => RIVER.some((b, i) => {
    const a = RIVER[i - 1];
    return i > 0 && side(a, b, here) !== side(a, b, stop) && side(here, stop, a) !== side(here, stop, b);
});
const awayFrom = (stops, here) => stops.flatMap((spot, stop) => (spot ? [{ stop, km: kmApart(here, spot), across: overRiver(here, spot) }] : []));
function nearestStop(stops, here) {
    const all = awayFrom(stops, here).sort((a, b) => a.km - b.km);
    const best = all.find((s) => !s.across && s.km <= WALK_MAX_KM) ?? all[0];
    return best && withWalk(best);
}
function wayToStop(stops, here, stop) {
    const way = awayFrom(stops, here).find((s) => s.stop === stop);
    return way && withWalk(way);
}
function withWalk(s) {
    return { ...s, walk: s.across || s.km > WALK_MAX_KM ? undefined : Math.max(1, Math.ceil((s.km * ROUND_ABOUT) / WALK_KM_PER_MIN)) };
}
function toStopWords(n, distance) {
    if (n.across)
        return `${distance(n.km)} away, over the river from you`;
    return n.walk ? `${distance(n.km)} away, about ${n.walk} min on foot` : `${distance(n.km)} away`;
}
function inWords(mins) {
    if (mins <= 0)
        return 'now';
    const [h, m] = [Math.floor(mins / 60), mins % 60];
    return h === 0 ? `in ${m} min` : m === 0 ? `in ${h} hr` : `in ${h} hr ${m} min`;
}
function tripSteps(trip, from, to, now, way, { names, clock, distance, dayName }) {
    const steps = [];
    if (way)
        steps.push({ kind: 'walk', head: `${way.walk ? 'Walk' : 'Get'} to ${names[from]}`, lines: [toStopWords(way, distance), ...(way.walk ? [] : ['The times below don’t allow for getting there.'])] });
    if (!trip)
        return [...steps, { kind: 'none', head: 'No ferries this week', lines: ['Check their timetable for when they’re back.'] }];
    const at = clock(trip.leave);
    const sooner = trip.tooSoon === undefined ? undefined : clock(trip.tooSoon);
    if (trip.inDays === 0) {
        const lines = [`Leaves ${names[from]} ${inWords(trip.leave - now)}`];
        if (sooner)
            lines.push(`There’s one at ${sooner} too, if you’re quick.`);
        steps.push({ kind: 'ride', head: `Catch the ferry at ${at}`, lines });
    }
    else {
        const today = sooner ? `The last one today is at ${sooner}, if you’re quick.` : 'No more that way today.';
        steps.push({ kind: 'ride', head: `Catch the ferry ${dayName(trip.inDays)} at ${at}`, lines: [`Leaves from ${names[from]}`, today] });
    }
    steps.push({ kind: 'off', head: `Get off at ${names[to]} at ${clock(trip.arrive)}`, lines: [`${trip.arrive - trip.leave} min on the water`] });
    if (trip.then)
        steps.push({ kind: 'then', head: `Or the one after, at ${clock(trip.then.leave)}`, lines: [`It gets in at ${clock(trip.then.arrive)}`] });
    return steps;
}
window.NoosaFerry = { makeRoute, boatsNow, boatWords, noBoatWords, planTrip, nearestStop, wayToStop, tripSteps };
})();
