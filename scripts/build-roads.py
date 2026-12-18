#!/usr/bin/env python3
"""Build src/data/roads.json: Chicago street centerlines in tiers, for the map backdrop.

Input: data/Transportation.geojson from github.com/Chicago/osd-street-center-line (City of Chicago, MIT).
Tiers: c1 expressways and Lake Shore Dr, c2 arterials, c3 collector streets, riv rivers and canals.
Lines are simplified (about 5 m tolerance), quantized to 1e-5 degrees and delta encoded:
each polyline is [lat0, lon0, dlat1, dlon1, ...] in those units.

    python3 scripts/build-roads.py path/to/Transportation.geojson
"""
import json, math, sys

TIERS = {'1': 'c1', '2': 'c2', '3': 'c3', 'RIV': 'riv'}
BOUNDS = (41.70, 42.10, -87.95, -87.58)  # lat min/max, lon min/max
TOL_M = 5
Q = 1e5
KX = 111320 * math.cos(math.radians(41.87))
KY = 110570

def rdp(pts, tol):
    if len(pts) < 3:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        ax, ay = pts[a][0] * KX, pts[a][1] * KY
        bx, by = pts[b][0] * KX, pts[b][1] * KY
        dx, dy = bx - ax, by - ay
        l2 = dx * dx + dy * dy
        best, bi = -1, -1
        for i in range(a + 1, b):
            px, py = pts[i][0] * KX, pts[i][1] * KY
            if l2 == 0:
                d = math.hypot(px - ax, py - ay)
            else:
                t = max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / l2))
                d = math.hypot(px - (ax + t * dx), py - (ay + t * dy))
            if d > best:
                best, bi = d, i
        if best > tol:
            keep[bi] = True
            stack += [(a, bi), (bi, b)]
    return [p for p, k in zip(pts, keep) if k]

# Chain segments that share endpoints so each street becomes few long polylines.
raw = {k: [] for k in TIERS.values()}
for f in json.load(open(sys.argv[1]))['features']:
    p = f['properties']
    tier = TIERS.get(p['CLASS'])
    if not tier or p.get('STATUS') == 'P' or f['geometry']['type'] != 'LineString':
        continue
    pts = [(c[1], c[0]) for c in f['geometry']['coordinates']]  # lat, lon
    if not any(BOUNDS[0] <= a <= BOUNDS[1] and BOUNDS[2] <= b <= BOUNDS[3] for a, b in pts):
        continue
    raw[tier].append(pts)

def key(pt):
    return (round(pt[0] * Q), round(pt[1] * Q))

def chain(lines):
    """Join lines that touch end to end. Every join is a shared endpoint, so geometry stays continuous."""
    ends = {}
    for i, l in enumerate(lines):
        ends.setdefault(key(l[0]), []).append((i, 0))
        ends.setdefault(key(l[-1]), []).append((i, 1))
    used = [False] * len(lines)
    out = []
    for i, l in enumerate(lines):
        if used[i]:
            continue
        used[i] = True
        cur = list(l)
        while True:  # extend the tail
            hit = next(((j, e) for j, e in ends.get(key(cur[-1]), []) if not used[j]), None)
            if not hit:
                break
            j, e = hit
            used[j] = True
            seg = lines[j] if e == 0 else lines[j][::-1]
            cur += seg[1:]
        while True:  # extend the head
            hit = next(((j, e) for j, e in ends.get(key(cur[0]), []) if not used[j]), None)
            if not hit:
                break
            j, e = hit
            used[j] = True
            seg = lines[j][::-1] if e == 0 else lines[j]
            cur = seg[:-1] + cur
        out.append(cur)
    return out

result = {}
total = 0
for tier, lines in raw.items():
    enc = []
    for l in chain(lines):
        s = rdp(l, TOL_M)
        if len(s) < 2:
            continue
        q = [(round(a * Q), round(b * Q)) for a, b in s]
        flat = [q[0][0], q[0][1]]
        for (a0, b0), (a1, b1) in zip(q, q[1:]):
            flat += [a1 - a0, b1 - b0]
        enc.append(flat)
        total += len(s)
    result[tier] = enc
    print(tier, len(enc), 'polylines')
json.dump(result, open('src/data/roads.json', 'w'), separators=(',', ':'))
print(total, 'points')
