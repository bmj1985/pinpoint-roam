# Builds src/lib/kashmirAreas.json: the parts of Kashmir that Pakistan and
# China hold, which Google's map stripes and leaves out of every country.
# Traced from Google's own map, so the grey meets its lines:
#  1. On a page with the game's Map ID, fill every Google country solid red
#     (map.getFeatureLayer('COUNTRY').style), centre on 34.75, 76.4 at zoom 7,
#     and screenshot it. Set TL, BR, CW and CH below to the map's corner
#     lat/lngs and its size in CSS pixels.
#  2. sips -s format bmp shot.jpg --out shot.bmp
#  3. python3 scripts/trace-kashmir.py shot.bmp public/geo/countries.json out.json
# Pixels that aren't red are the striped area; our outlines say who holds each.
# Then round to 0.01 degrees and write the rings as [lng, lat].
import json, math, struct, sys
from collections import deque
bmp, geo, out = sys.argv[1:4]
b = open(bmp, 'rb').read()
off = struct.unpack_from('<I', b, 10)[0]
W, H = struct.unpack_from('<ii', b, 18)
bpp = struct.unpack_from('<H', b, 28)[0] // 8
topdown = H < 0; H = abs(H)
row = (W * bpp + 3) // 4 * 4
def px(x, y):
    r = y if topdown else H - 1 - y
    i = off + r * row + x * bpp
    return b[i + 2], b[i + 1], b[i]
red = [[False] * W for _ in range(H)]
for y in range(H):
    for x in range(W):
        R, G, B = px(x, y)
        red[y][x] = R > 170 and G < 110 and B < 100
TL, BR, CW, CH = (38.143, 70.775), (31.212, 82.025), 1024, 768
sx, sy = W / CW, H / CH
merc = lambda lat: math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))
inv = lambda m: math.degrees(2 * math.atan(math.exp(m)) - math.pi / 2)
m0, m1 = merc(TL[0]), merc(BR[0])
def ll(x, y):  # screenshot pixel corner -> lat, lng
    cx, cy = x / sx, y / sy
    return inv(m0 + (m1 - m0) * cy / CH), TL[1] + (BR[1] - TL[1]) * cx / CW
def decode(flat):
    ring, x, y = [], 0, 0
    for i in range(0, len(flat), 2):
        x += flat[i]; y += flat[i + 1]; ring.append((x / 100, y / 100))
    return ring
def inside(rings, x, y):
    hit = False
    for ring in rings:
        j = len(ring) - 1
        for i in range(len(ring)):
            xi, yi = ring[i]; xj, yj = ring[j]
            if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi: hit = not hit
            j = i
    return hit
countries = []
for c in json.load(open(geo)):
    polys = [[decode(r) for r in p] for p in c['polygons']]
    polys = [p for p in polys if any(68 < x < 84 and 29 < y < 40 for x, y in p[0])]
    if polys: countries.append((c['name'], polys))
def label(lat, lng):
    for name, polys in countries:
        if any(inside(p, lng, lat) for p in polys): return name
    return None
# Not-red pixels, opened (eroded then dilated) so label text drawn on the red
# falls away, then only the big pieces: the striped region itself.
R = 2
def morph(cells, grow):
    out = set()
    rng = range(-R, R + 1)
    if grow:
        for x, y in cells:
            for dx in rng:
                for dy in rng: out.add((x + dx, y + dy))
        return out
    return {(x, y) for x, y in cells if all((x + dx, y + dy) in cells for dx in rng for dy in rng)}
nonred = {(x, y) for y in range(H - 30) for x in range(W) if not red[y][x]}
nonred = morph(morph(nonred, False), True) & nonred
region = set()
def components0(cells):
    seen = set()
    for c in cells:
        if c in seen: continue
        comp, q = [], deque([c]); seen.add(c)
        while q:
            x, y = q.popleft(); comp.append((x, y))
            for n in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if n in cells and n not in seen: seen.add(n); q.append(n)
        yield comp
for comp in components0(nonred):
    if len(comp) >= 2000: region.update(comp)
masks = {'Pakistan': set(), 'China': set()}
for x, y in region:
    if True:
        lat, lng = ll(x + 0.5, y + 0.5)
        name = label(lat, lng)
        if name in ('India', 'Siachen Glacier'): continue
        if name not in masks: name = 'Pakistan' if lng < 76.5 else 'China'
        masks[name].add((x, y))
def components(cells):
    seen, out = set(), []
    for c in cells:
        if c in seen: continue
        comp, q = [], deque([c]); seen.add(c)
        while q:
            x, y = q.popleft(); comp.append((x, y))
            for n in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if n in cells and n not in seen: seen.add(n); q.append(n)
        out.append(set(comp))
    return out
def rings(cells):
    # directed boundary edges with the cell on the left, chained into rings
    nxt = {}
    for x, y in cells:
        if (x, y - 1) not in cells: nxt.setdefault((x + 1, y), []).append((x, y))
        if (x, y + 1) not in cells: nxt.setdefault((x, y + 1), []).append((x + 1, y + 1))
        if (x - 1, y) not in cells: nxt.setdefault((x, y), []).append((x, y + 1))
        if (x + 1, y) not in cells: nxt.setdefault((x + 1, y + 1), []).append((x + 1, y))
    res = []
    while nxt:
        start = next(iter(nxt)); ring = [start]
        def take(k):
            v = nxt[k].pop()
            if not nxt[k]: del nxt[k]
            return v
        p = take(start)
        while p != start: ring.append(p); p = take(p)
        res.append(ring)
    return res
def simplify(pts, tol):
    if len(pts) < 3: return pts
    (ax, ay), (bx, by) = pts[0], pts[-1]
    dx, dy = bx - ax, by - ay; L = math.hypot(dx, dy)
    worst, idx = 0, 0
    for i in range(1, len(pts) - 1):
        px_, py_ = pts[i]
        d = abs(dy * px_ - dx * py_ + bx * ay - by * ax) / L if L else math.hypot(px_ - ax, py_ - ay)
        if d > worst: worst, idx = d, i
    if worst <= tol: return [pts[0], pts[-1]]
    return simplify(pts[:idx + 1], tol)[:-1] + simplify(pts[idx:], tol)
result = {}
for name, cells in masks.items():
    comps = [c for c in components(cells) if len(c) >= 300]
    polys = []
    for comp in comps:
        rs = sorted(rings(comp), key=len, reverse=True)
        outer = rs[0]; mid = len(outer) // 2
        s = simplify(outer[:mid + 1], 0.8)[:-1] + simplify(outer[mid:] + [outer[0]], 0.8)[:-1]
        polys.append([[round(ll(x, y)[0], 3), round(ll(x, y)[1], 3)] for x, y in s])
    result[name] = polys
    print(name, [len(c) for c in comps], [len(p) for p in polys])
json.dump(result, open(out, 'w'))
