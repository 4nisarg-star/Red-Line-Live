#!/usr/bin/env python3
"""Build src/data/lake.json: the Lake Michigan shoreline beside Chicago, for the map backdrop.

Input: the City of Chicago "Boundaries - Community Areas" GeoJSON (a copy lives at
github.com/RandomFractals/ChicagoCrimes, data/chicago-community-areas.geojson). The 77 areas are
merged into one outline, and the stretch of that outline that faces the lake is the shoreline.
It is extended a little past the city limits at both ends so the water does not stop at a hard edge.

Output: {"shore": [lat0, lon0, dlat1, dlon1, ...]}, north to south, in 1e-5 degrees, delta encoded
like roads.json. The app closes the shape out to the east when it draws it.

    pip install shapely
    python3 scripts/build-lake.py path/to/chicago-community-areas.geojson
"""
import json, math, sys
from shapely.geometry import shape
from shapely.ops import unary_union

Q = 1e5
TOL_M = 12
KX = 111320 * math.cos(math.radians(41.87))
KY = 110570

areas = [shape(f['geometry']).buffer(0) for f in json.load(open(sys.argv[1]))['features']]
# A hair of buffer closes the seams between neighbouring areas, and the same amount comes back off.
city = unary_union([a.buffer(2e-5) for a in areas]).buffer(-2e-5)
polys = list(city.geoms) if city.geom_type == 'MultiPolygon' else [city]
main = max(polys, key=lambda p: p.area)
ring = [(lat, lon) for lon, lat in main.exterior.coords][:-1]

# The north end is where the city limit at Howard Street meets the lake. The south end is the state
# line below Calumet Park, and a stretch of that is trimmed off further down.
north = max((p for p in ring if p[1] > -87.6655 and p[0] > 42.0), key=lambda p: p[0])
south = min((p for p in ring if p[1] > -87.5253 and p[0] > 41.70), key=lambda p: p[0])
i, j = ring.index(north), ring.index(south)


def walk(a, b, step):
    out = [ring[a]]
    while a != b:
        a = (a + step) % len(ring)
        out.append(ring[a])
    return out


# Two ways round the outline join these points. The shoreline is the one that stays east of the city.
cand = [walk(i, j, 1), walk(i, j, -1)]
shore = min(cand, key=lambda path: -sum(p[1] for p in path) / len(path))
if shore[0][0] < shore[-1][0]:
    shore.reverse()


def rdp(pts, tol):
    if len(pts) < 3:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        ax, ay = pts[a][0] * KY, pts[a][1] * KX
        bx, by = pts[b][0] * KY, pts[b][1] * KX
        dx, dy = bx - ax, by - ay
        l2 = dx * dx + dy * dy
        best, bi = -1, -1
        for k in range(a + 1, b):
            px, py = pts[k][0] * KY, pts[k][1] * KX
            t = 0 if l2 == 0 else max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / l2))
            d = math.hypot(px - (ax + t * dx), py - (ay + t * dy))
            if d > best:
                best, bi = d, k
        if best > tol:
            keep[bi] = True
            stack += [(a, bi), (bi, b)]
    return [p for p, k in zip(pts, keep) if k]


shore = rdp(shore, TOL_M)


def km_between(a, b):
    return math.hypot((a[0] - b[0]) * KY, (a[1] - b[1]) * KX) / 1000


# The city's south-east edge is the state line, which is inland. Drop it, keeping only the water's edge.
while len(shore) > 2 and km_between(shore[-1], shore[-2]) > 3:
    shore.pop()
# Carry the water on past the city limits. North of Howard the Evanston shore keeps running north,
# and past the state line the Indiana shore bends away east. Both are rough, by eye, since they lie
# outside the city data and only show at the very ends of the map.
n0, s0 = shore[0], shore[-1]
shore = [(42.12, -87.6735), (42.053, -87.6700)] + shore + [(41.695, -87.505), (41.685, -87.490), (41.665, -87.440), (41.640, -87.370), (41.620, -87.300)]

flat = [round(shore[0][0] * Q), round(shore[0][1] * Q)]
prev = tuple(flat)
for lat, lon in shore[1:]:
    cur = (round(lat * Q), round(lon * Q))
    flat += [cur[0] - prev[0], cur[1] - prev[1]]
    prev = cur

json.dump({'shore': flat}, open('src/data/lake.json', 'w'), separators=(',', ':'))
print('shoreline points:', len(flat) // 2, 'north', shore[0], 'south', shore[-1])
