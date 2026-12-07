"""Extract rich real OSM cartography layers & street names from research/geo/cache/merged.pkl."""
import json
import math
import pathlib
import pickle

ROOT = pathlib.Path(__file__).resolve().parents[2]
PKL = ROOT / 'research/geo/cache/merged.pkl'
OUT = ROOT / 'app/fonts/detail-geo.json'
BBOX = (109.52, 18.14, 110.58, 18.86)  # lng0, lat0, lng1, lat1
INNER_ROADS = (109.85, 18.28, 110.30, 18.72)


def in_bbox(pts):
  for x, y in pts:
    if BBOX[0] <= x <= BBOX[2] and BBOX[1] <= y <= BBOX[3]:
      return True
  return False


def out_of_inner(pts):
  for x, y in pts:
    if not (INNER_ROADS[0] <= x <= INNER_ROADS[2] and INNER_ROADS[1] <= y <= INNER_ROADS[3]):
      return True
  return False


def r5(v):
  return round(v, 5)


def dp(pts, eps):
  if len(pts) <= 2:
    return pts
  ax, ay = pts[0]
  bx, by = pts[-1]
  dx, dy = bx - ax, by - ay
  d2 = dx * dx + dy * dy
  best_d, best_i = -1.0, 0
  for i in range(1, len(pts) - 1):
    px, py = pts[i]
    if d2 == 0:
      d = math.hypot(px - ax, py - ay)
    else:
      t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / d2))
      d = math.hypot(px - (ax + t * dx), py - (ay + t * dy))
    if d > best_d:
      best_d, best_i = d, i
  if best_d > eps:
    left = dp(pts[:best_i + 1], eps)
    right = dp(pts[best_i:], eps)
    return left[:-1] + right
  return [pts[0], pts[-1]]


def poly_area(pts):
  s = 0.0
  n = len(pts)
  for i in range(n):
    x1, y1 = pts[i]
    x2, y2 = pts[(i + 1) % n]
    s += x1 * y2 - x2 * y1
  return abs(s) * 0.5


def clean_pts(pts, eps, closed=False):
  if closed and len(pts) >= 3 and pts[0] != pts[-1]:
    pts = pts + [pts[0]]
  simp = dp(pts, eps)
  out = [[r5(x), r5(y)] for x, y in simp]
  if closed:
    if len(out) < 4:
      return None
    if out[0] != out[-1]:
      out.append(out[0])
  elif len(out) < 2:
    return None
  return out


def main():
  data = pickle.load(open(PKL, 'rb'))
  nodes = data['nodes']
  ways = data['ways']

  beaches, greens, urban, aqua, rivers, piers = [], [], [], [], [], []
  buildings, streets, named_roads, ext_roads, ext_rail = [], [], [], [], []

  # Priority hubs for keeping finest detail (central 5 hubs + outer Tufu/Riyue/Diaoluoshan)
  hubs = [(110.012, 18.399), (109.976, 18.412), (110.03, 18.513), (109.877, 18.405), (110.186, 18.585)]
  outer_hubs = [(109.78, 18.39), (110.27, 18.62), (109.95, 18.70)]

  def hub_dist(pt):
    d_in = min(math.hypot(pt[0] - hx, pt[1] - hy) for hx, hy in hubs)
    d_out = min(math.hypot(pt[0] - hx, pt[1] - hy) for hx, hy in outer_hubs) * 1.8
    return min(d_in, d_out)

  raw_bld = []
  raw_str = []

  for w in ways.values():
    tags = w.get('tags') or {}
    nids = w.get('nds') or []
    pts = w.get('pts') or [nodes[nid][:2] for nid in nids if nid in nodes]
    if len(pts) < 2 or not in_bbox(pts):
      continue
    is_closed = len(nids) >= 3 and nids[0] == nids[-1]
    hw = tags.get('highway')
    nat = tags.get('natural')
    lu = tags.get('landuse')
    ww = tags.get('waterway')
    leis = tags.get('leisure')
    amen = tags.get('amenity')
    mm = tags.get('man_made')
    bld = tags.get('building')
    rw = tags.get('railway')
    name = tags.get('name') or ''

    if rw == 'rail' and out_of_inner(pts):
      c = clean_pts(pts, 0.0004, False)
      if c:
        ext_rail.append({'k': 'rail', 'c': c})

    if hw:
      if hw in ('motorway', 'trunk', 'primary', 'secondary'):
        if out_of_inner(pts):
          ce = clean_pts(pts, 0.00035, False)
          if ce:
            rk = 'primary' if hw == 'trunk' else hw
            ext_roads.append({'k': rk, 'c': ce})
        if name:
          c = clean_pts(pts, 0.00025, False)
          if c:
            named_roads.append({'n': name, 'k': hw, 'c': c})
      elif hw in ('tertiary', 'tertiary_link', 'motorway_link', 'primary_link', 'secondary_link', 'residential', 'unclassified', 'footway', 'path'):
        c = clean_pts(pts, 0.00018, False)
        if c:
          pri = 0 if hw.startswith('tertiary') or hw.endswith('_link') else (1 if name else (2 if hw in ('residential', 'unclassified') else 3))
          raw_str.append((pri, hub_dist(c[0]), {'k': hw, 'n': name, 'c': c}))
    elif nat == 'beach' and is_closed:
      c = clean_pts(pts, 0.00015, True)
      if c and poly_area(c) > 1e-8:
        beaches.append(c)
    elif (nat == 'wood' or lu in ('forest', 'orchard', 'grass') or leis == 'park') and is_closed:
      c = clean_pts(pts, 0.00028, True)
      if c and poly_area(c) > 3e-7:
        greens.append(c)
    elif (lu in ('residential', 'commercial', 'retail', 'industrial') or amen in ('school', 'university')) and is_closed:
      c = clean_pts(pts, 0.00022, True)
      if c and poly_area(c) > 2e-7:
        urban.append(c)
    elif lu == 'aquaculture' and is_closed:
      c = clean_pts(pts, 0.00018, True)
      if c and poly_area(c) > 1.5e-7:
        aqua.append(c)
    elif ww in ('river', 'canal', 'stream'):
      c = clean_pts(pts, 0.00025, False)
      if c:
        rivers.append({'k': ww, 'c': c})
    elif mm in ('pier', 'breakwater'):
      c = clean_pts(pts, 0.00012, is_closed)
      if c:
        piers.append({'cl': 1 if is_closed else 0, 'c': c})
    elif bld and is_closed:
      c = clean_pts(pts, 0.00008, True)
      if c and poly_area(c) > 8e-9:
        raw_bld.append((hub_dist(c[0]), c))

  raw_str.sort(key=lambda x: (x[0], x[1]))
  streets = [x[2] for x in raw_str[:680]]

  raw_bld.sort(key=lambda x: x[0])
  buildings = [x[1] for x in raw_bld[:720]]

  peaks = []
  seen_peaks = set()
  for lon, lat, tags in nodes.values():
    if not tags or not (BBOX[0] <= lon <= BBOX[2] and BBOX[1] <= lat <= BBOX[3]):
      continue
    nm = tags.get('name')
    if not nm:
      continue
    if tags.get('natural') == 'peak' and nm not in seen_peaks:
      seen_peaks.add(nm)
      ele = tags.get('ele')
      peaks.append({'n': nm, 'ele': ele, 'c': [r5(lon), r5(lat)]})

  out = {
    'beaches': beaches,
    'greens': greens[:220],
    'urban': urban[:300],
    'aqua': aqua[:80],
    'rivers': rivers[:240],
    'piers': piers[:48],
    'buildings': buildings,
    'streets': streets,
    'roadNames': named_roads,
    'extRoads': ext_roads,
    'extRail': ext_rail,
    'peaks': peaks,
  }
  OUT.parent.mkdir(parents=True, exist_ok=True)
  OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
  print(
    'detail-geo:', OUT.stat().st_size // 1024, 'KB |',
    {k: len(v) for k, v in out.items()}
  )


if __name__ == '__main__':
  main()
