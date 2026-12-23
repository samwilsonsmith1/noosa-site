#!/usr/bin/env python3
"""Draws the website's own map of Noosa (map/noosa.json) from OpenStreetMap data.

The website has no map service behind it: no key, no account, nothing to pay and nothing
loaded from anyone else. This script turns raw OpenStreetMap data (scripts/map/fetch-osm.sh)
into one small file of shapes that js/map.js draws in the site's own colours, and that the
build cuts each place page's little map from (scripts/place-map.mjs).

Needs `pip install shapely`. Run by hand, rarely; the workflow never runs it.
Credit is required wherever the map shows: © OpenStreetMap contributors (ODbL).

The file: { v, w, h, sea, water, park, forest, green, sand, roads, tracks, labels }.
Shapes are rings of whole numbers, two metres to a unit, from the map's top left corner on
the Web Mercator plane, each point stored as its step from the one before.
"""
import json, math, os, sys
from shapely.geometry import LineString, MultiLineString, Point, Polygon, box
from shapely.ops import linemerge, polygonize, unary_union
from shapely import make_valid

RAW = sys.argv[1]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'map', 'noosa.json')
S, W, N, E = -26.90, 152.55, -25.85, 153.25
TOWN = (-26.56, 152.96, -26.32, 153.13)
UNIT = 2.0  # Mercator metres to a unit
RADIUS = 6378137.0

def mx(lng): return math.radians(lng) * RADIUS
def my(lat): return -math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)) * RADIUS
X0, Y0 = mx(W), my(N)
def xy(lat, lng): return ((mx(lng) - X0) / UNIT, (my(lat) - Y0) / UNIT)
WIDTH, HEIGHT = xy(S, E)
FRAME = box(0, 0, WIDTH, HEIGHT)
t0, t1 = xy(TOWN[2], TOWN[1]), xy(TOWN[0], TOWN[3])
TOWN_BOX = box(t0[0], t0[1], t1[0], t1[1])
K = math.cos(math.radians(26.4)) / UNIT  # units to a real metre, near enough

def load(name): return json.load(open(os.path.join(RAW, name + '.json')))['elements']
def pts(geom): return [xy(p['lat'], p['lon']) for p in geom if p]

def area_of(e):
    """An OpenStreetMap area as a shape: a closed way, or a relation's outer rings less its inner ones."""
    if e['type'] == 'way':
        g = pts(e.get('geometry', []))
        if len(g) < 4 or g[0] != g[-1]: return None
        return make_valid(Polygon(g))
    parts = {'outer': [], 'inner': []}
    for m in e.get('members', []):
        g = pts(m.get('geometry', []))
        if len(g) > 1: parts['inner' if m.get('role') == 'inner' else 'outer'].append(LineString(g))
    def fill(lines):
        return unary_union([make_valid(p) for p in polygonize(unary_union(lines))]) if lines else Polygon()
    outer = fill(parts['outer'])
    return outer.difference(fill(parts['inner'])) if not outer.is_empty else None

def polys(shape):
    if shape is None or shape.is_empty: return []
    if shape.geom_type == 'Polygon': return [shape]
    return [p for g in getattr(shape, 'geoms', []) for p in polys(g)]

def lines(shape):
    if shape.is_empty: return []
    if shape.geom_type == 'LineString': return [shape]
    return [l for g in getattr(shape, 'geoms', []) for l in lines(g)]

def simple(shape, town_m, far_m, min_town=0, min_far=0):
    """Finer in town, coarser out of it, and specks left out (areas in square metres)."""
    out = []
    for part, tol, least in ((shape.intersection(TOWN_BOX), town_m, min_town), (shape.intersection(FRAME).difference(TOWN_BOX), far_m, min_far)):
        for p in polys(part):
            if p.area < least * K * K: continue
            out += [q for q in polys(make_valid(p.simplify(tol * K))) if q.area > 0]
    return out

def coded(points):
    out, px, py = [], 0, 0
    last = None
    for x, y in points:
        x, y = round(x), round(y)
        if (x, y) == last: continue
        out += [x - px, y - py]
        px, py, last = x, y, (x, y)
    return out
def rings(shapes):
    out = []
    for p in shapes:
        for r in [p.exterior, *p.interiors]:
            c = coded(list(r.coords)[:-1])
            if len(c) >= 6: out.append(c)
    return out

# The sea: what the coastline cuts off the frame on its eastern side.
coast = unary_union([LineString(pts(w['geometry'])) for w in load('coast') if len(w['geometry']) > 1])
faces = list(polygonize(unary_union([coast, FRAME.exterior])))
offshore = Point(xy(-26.30, 153.235))
sea = next(f for f in faces if f.contains(offshore))

water = unary_union([a for a in (area_of(e) for e in load('water') if e.get('tags', {}).get('water') not in ('wastewater', 'pool', 'reservoir_covered')) if a is not None])
wet = unary_union([sea, water])

national, forest = [], []
for e in load('parks'):
    t = e.get('tags', {})
    name = t.get('name', '')
    if 'arine' in name or 'iosphere' in name: continue
    a = area_of(e)
    if a is None: continue
    if 'National Park' in name or 'Conservation Park' in name or t.get('protect_class') in ('2', '3', '2;4'): national.append(a)
    elif t.get('protect_class') == '6' or 'State Forest' in name or 'Forest Reserve' in name: forest.append(a)
national = unary_union(national).difference(wet)
forest = unary_union(forest).difference(unary_union([wet, national]))
green = unary_union([a for a in (area_of(e) for e in load('green')) if a is not None]).difference(unary_union([wet, national]))
sand = unary_union([a for a in (area_of(e) for e in load('beach')) if a is not None]).difference(water)

# Roads: the pieces of one road joined up, so each is one line with its name.
RANK = {'motorway': 0, 'trunk': 0, 'primary': 1, 'secondary': 1, 'tertiary': 2, 'residential': 3, 'unclassified': 3, 'living_street': 3, 'pedestrian': 3}
groups = {}
for w in load('roads') + load('streets'):
    t = w['tags']
    kind = t['highway'].replace('_link', '')
    rank = RANK[kind]
    if len(w['geometry']) < 2: continue
    link = t['highway'].endswith('_link') or t.get('junction') == 'roundabout'
    groups.setdefault((rank, '' if link else t.get('name', '')), []).append(LineString(pts(w['geometry'])))
roads = []
for (rank, name), ls in sorted(groups.items(), key=lambda g: (-g[0][0], g[0][1])):
    joined = linemerge(unary_union(ls)) if len(ls) > 1 else ls[0]
    for l in lines(joined.intersection(FRAME)):
        in_town = l.intersects(TOWN_BOX)
        if rank == 3 and l.length < 25 * K: continue
        if not in_town and rank >= 2 and l.length < 150 * K: continue
        s = l.simplify((1.5 if in_town else 14) * K)
        roads.append([rank, name if in_town or rank < 2 else '', coded(s.coords)])

tracks = [coded(l.simplify(2 * K).coords) for l in lines(linemerge(unary_union([LineString(pts(w['geometry'])) for w in load('tracks') if len(w['geometry']) > 1]))) if l.length > 60 * K and national.buffer(30 * K).intersects(l)]

# Names, each with the zoom it first shows at. Rank 0 is the water's, set in italics.
SHOW = {'Noosa Heads': 9, 'Noosaville': 11, 'Tewantin': 10.5, 'Sunshine Beach': 11.6, 'Sunrise Beach': 12.4, 'Castaways Beach': 12.6, 'Marcus Beach': 12.6, 'Peregian Beach': 11, 'Coolum Beach': 10, 'Cooroy': 9.6, 'Eumundi': 9.6, 'Pomona': 9.8, 'Cooran': 10.6, 'Kin Kin': 10, 'Boreen Point': 10.4, 'Teewah': 10.4, 'Rainbow Beach': 8.8, 'Tin Can Bay': 9.4, 'Gympie': 8.6, 'Nambour': 9, 'Yandina': 10, 'Mapleton': 10, 'Montville': 10.2, 'Flaxton': 10.8, 'Maleny': 9.4, 'Kenilworth': 9.4, 'Imbil': 10, 'Maroochydore': 8.8, 'Mooloolaba': 10, 'Caloundra': 8.8, 'Landsborough': 10, 'Beerwah': 9.8, 'Conondale': 10.4, 'Doonan': 11.4, 'Tinbeerwah': 11.6, 'Cooroibah': 11.6, 'Weyba Downs': 12, 'Peregian Springs': 11.8, 'Buderim': 10.6}
labels = []
for n in load('names'):
    name = n['tags'].get('name')
    if name in SHOW:
        x, y = xy(n['lat'], n['lon'])
        labels.append([name, round(x), round(y), SHOW[name], 1])
for name, lat, lng, z in [('Laguna Bay', -26.372, 153.075, 11.2), ('Coral Sea', -26.33, 153.17, 9), ('Noosa River', -26.3945, 153.0560, 12.6), ('Lake Weyba', -26.440, 153.063, 11.2), ('Lake Cootharaba', -26.283, 152.995, 10), ('Lake Cooroibah', -26.352, 153.020, 11.2), ('Lake Cooloola', -26.10, 153.06, 13)]:
    x, y = xy(lat, lng)
    labels.append([name, round(x), round(y), z, 0])
for name, lat, lng, z in [('Noosa National Park', -26.3905, 153.1115, 12.2), ('Noosa Junction', -26.3985, 153.0915, 13.4), ('Noosa North Shore', -26.345, 153.062, 11.4), ('Great Sandy National Park', -26.17, 153.055, 9.6), ('Tewantin National Park', -26.402, 152.985, 11.8)]:
    x, y = xy(lat, lng)
    labels.append([name, round(x), round(y), z, 2 if 'Park' in name else 1])

data = {
    'v': 1, 'w': round(WIDTH), 'h': round(HEIGHT),
    'west': W, 'north': N, 'unit': UNIT,
    'sea': rings(simple(sea, 3, 25)),
    'water': rings(simple(water.difference(sea), 2.5, 18, 2500, 60000)),
    'park': rings(simple(national, 5, 30, 4000, 250000)),
    'forest': rings(simple(forest, 8, 40, 20000, 600000)),
    'green': rings(simple(green, 3, 30, 2500, 1e12)),
    'sand': rings(simple(sand, 3, 20, 800, 40000)),
    'roads': roads, 'tracks': tracks, 'labels': labels,
}
os.makedirs(os.path.dirname(OUT), exist_ok=True)
text = json.dumps(data, separators=(',', ':'), ensure_ascii=False)
open(OUT, 'w').write(text)
print(f"map/noosa.json {len(text) // 1024} KB;", {k: (len(v), sum(len(r[-1] if k == 'roads' else r) for r in v) // 2) for k, v in data.items() if isinstance(v, list) and k != 'labels'})
