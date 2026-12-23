#!/usr/bin/env python3
"""Draws the Noosa Ferry's route and the free holiday bus's loop for the map: scripts/rides.json.

    scripts/map/fetch-osm.sh /tmp/osm && python3 scripts/map/make-rides.py /tmp/osm > scripts/rides.json

Only needed when a stop moves or the bus changes its loop. The ferry's line and jetties and the
roads are OpenStreetMap's (© OpenStreetMap contributors, ODbL). The bus's stops, in order, are
Translink's own for route 065 (translink.com.au, read 23 December 2026: its stop numbers and where
each one is), and match Noosa Council's map of the loop. The line between them is the shortest way
round by the four roads Council names, keeping to the way the traffic goes.
"""
import heapq, json, math, os, sys

RAW = sys.argv[1]
def load(name): return json.load(open(os.path.join(RAW, name + '.json')))['elements']

# The ferry's stops by the names in its own timetable, with OpenStreetMap's number for each jetty.
FERRY_WAY = 922769836
JETTIES = [
    ('Noosa Marina', 8566025975), ('Yacht Club', 8566141924), ('Pelican Boats', 8566025972),
    ('O-Boat Hire', 8566025971), ('Terrace Boats', 8566025970), ('Q Place', 8566025969), ('Hastings St', 8566025968),
]
# Translink's stops for 065, clockwise: its number, a short name for the map, the road, and where it is.
BUS = [
    ('place_nhdstn', 'Noosa Heads station', 'the top of Hastings Street', -26.388159, 153.090985),
    ('301734', 'Hibiscus Avenue', 'Noosa Drive', -26.393312, 153.090023),
    ('320524', 'Opposite The J', 'Noosa Drive, a stop for the holidays', -26.396709, 153.088545),
    ('320525', 'AFL Grounds', 'Weyba Road, a stop for the holidays', -26.404518, 153.077226),
    ('302136', 'Anchor Street', 'Weyba Road', -26.401872, 153.069738),
    ('301767', 'William Street', 'Noosa Parade', -26.396181, 153.072512),
    ('301765', 'Nancy Cato Park', 'Noosa Parade', -26.396020, 153.076208),
    ('301737', 'Quamby Place', 'Noosa Parade', -26.391375, 153.079179),
    ('301736', 'Ravenwood Park', 'Noosa Parade', -26.389571, 153.083470),
    ('301740', 'Witta Circle', 'Noosa Parade', -26.388064, 153.086849),
]
KX = 111320 * math.cos(math.radians(26.39))
def m(a, b): return math.hypot((a[0] - b[0]) * 110900, (a[1] - b[1]) * KX)
def neat(points): return [[round(a, 6), round(b, 6)] for a, b in points]

osm = load('rides')
nodes = {e['id']: e for e in osm if e['type'] == 'node'}
line = next(e for e in osm if e['type'] == 'way' and e['id'] == FERRY_WAY)
ferry = {
    'line': neat([(p['lat'], p['lon']) for p in line['geometry']]),
    'stops': [{'name': n, 'at': neat([(nodes[i]['lat'], nodes[i]['lon'])])[0]} for n, i in JETTIES],
}

# The roads, a step at a time, one way where the road is.
steps = []
for e in osm:
    t = e.get('tags', {})
    if e['type'] != 'way' or not t.get('highway') or t['highway'] in ('service', 'footway'): continue
    g = [(p['lat'], p['lon']) for p in e['geometry']]
    one = t.get('oneway') == 'yes' or t.get('junction') == 'roundabout'
    for a, b in zip(g, g[1:]):
        if a != b: steps.append((a, b, one))

def near(q):
    """The closest point on a road to a stop, on the side the traffic goes by it."""
    best = None
    for n, (a, b, one) in enumerate(steps):
        ax, ay, bx, by = 0, 0, (b[1] - a[1]) * KX, (b[0] - a[0]) * 110900
        qx, qy = (q[1] - a[1]) * KX, (q[0] - a[0]) * 110900
        k = max(0, min(1, (qx * bx + qy * by) / (bx * bx + by * by)))
        at = (a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k)
        d = m(at, q)
        if best is None or d < best[0]: best = (d, n, at)
    return best

graph = {}
def join(a, b, one):
    graph.setdefault(a, []).append((b, m(a, b)))
    graph.setdefault(b, [])
    if not one: graph[b].append((a, m(a, b)))
on = []
extra = {}
for number, name, road, lat, lng in BUS:
    d, n, at = near((lat, lng))
    print(f'{number} {name}: {d:.0f} m from the road', file=sys.stderr)
    on.append(at)
    extra.setdefault(n, []).append(at)
for n, (a, b, one) in enumerate(steps):
    chain = [a, *sorted(extra.get(n, []), key=lambda p: m(a, p)), b]
    for p, q in zip(chain, chain[1:]):
        if p != q: join(p, q, one)

def way(a, b):
    far, back, heap = {a: 0}, {}, [(0, a)]
    while heap:
        d, p = heapq.heappop(heap)
        if p == b: break
        if d > far[p]: continue
        for q, step in graph[p]:
            if d + step < far.get(q, 1e9):
                far[q], back[q] = d + step, p
                heapq.heappush(heap, (d + step, q))
    if b not in far: sys.exit(f'no way from {a} to {b}')
    out = [b]
    while out[-1] != a: out.append(back[out[-1]])
    return far[b], out[::-1]
loop, total = [on[0]], 0
for a, b in zip(on, on[1:] + on[:1]):
    d, part = way(a, b)
    total += d
    print(f'{d:.0f} m', file=sys.stderr, end=' ')
    loop += part[1:]
print(f'\nonce round: {total:.0f} m', file=sys.stderr)
bus = {
    'line': neat(loop),
    'stops': [{'id': i, 'name': n, 'road': r, 'at': [lat, lng]} for i, n, r, lat, lng in BUS],
}
print(json.dumps({'ferry': ferry, 'bus': bus}, separators=(',', ':'), ensure_ascii=False))
