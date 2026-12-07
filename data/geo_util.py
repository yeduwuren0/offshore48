"""Geometry helpers for build_route.py / validate_route.py (pure Python, no third-party deps).
Base map: research/geo/base-map.geojson (WGS84). Roads: research/geo/roads.geojson."""
import heapq
import json
import math
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KX = math.cos(math.radians(18.5)) * 111320.0  # metres per degree lng at 18.5N
KY = 110574.0


def load_json(rel):
    with open(os.path.join(ROOT, rel), encoding="utf-8") as f:
        return json.load(f)


def dist_m(a, b):
    return math.hypot((a[0] - b[0]) * KX, (a[1] - b[1]) * KY)


def polyline_len(pts):
    return sum(dist_m(pts[i], pts[i + 1]) for i in range(len(pts) - 1))


def in_ring(pt, ring):
    x, y = pt
    inside = False
    for i in range(len(ring) - 1):
        x1, y1 = ring[i]
        x2, y2 = ring[i + 1]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            inside = not inside
    return inside


class BaseMap:
    def __init__(self):
        d = load_json("research/geo/base-map.geojson")
        self.bbox = d["metadata"]["bbox"]
        self.land, self.island, self.water = [], [], []  # lists of (name, polygon-rings)
        for f in d["features"]:
            p, g = f["properties"], f["geometry"]
            polys = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
            for poly in polys:
                item = (p.get("name_zh"), poly)
                if p.get("layer") == "land":
                    (self.island if p.get("kind") == "island" else self.land).append(item)
                elif p.get("kind") != "sea":
                    self.water.append((p.get("name_zh"), poly, p.get("kind")))

    @staticmethod
    def _inside(pt, poly):
        return in_ring(pt, poly[0]) and not any(in_ring(pt, h) for h in poly[1:])

    def where(self, lng, lat):
        """'island:<name>' | '<bay|river|water>:<name>' | 'land' | 'sea'"""
        pt = (lng, lat)
        for n, poly in self.island:
            if self._inside(pt, poly):
                return "island:" + (n or "?")
        for n, poly, kind in self.water:
            if in_ring(pt, poly[0]):
                return "%s:%s" % (kind, n or "?")
        for n, poly in self.land:
            if self._inside(pt, poly):
                return "land"
        return "sea"

    def wet(self, lng, lat):
        """True if the point is in any water body or open sea (anything but land / island)."""
        w = self.where(lng, lat)
        return w == "sea" or w.split(":")[0] in ("bay", "river", "water")


def sample_polyline(pts, step_m=20.0):
    out = [pts[0]]
    for i in range(len(pts) - 1):
        a, b = pts[i], pts[i + 1]
        n = max(1, int(dist_m(a, b) // step_m))
        for k in range(1, n + 1):
            u = k / n
            out.append((a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u))
    return out


def wet_stats(bm, pts, step_m=20.0, ignore=("river",)):
    """(total wet metres, longest continuous wet run in metres) along a polyline.
    Road bridges over rivers are real, so kinds listed in `ignore` are not counted as wet."""
    s = sample_polyline(pts, step_m)
    total = run = longest = 0.0
    for i in range(1, len(s)):
        seg = dist_m(s[i - 1], s[i])
        w = bm.where(*s[i])
        wet = (w == "sea" or w.split(":")[0] in ("bay", "water", "river")) and w.split(":")[0] not in ignore
        if wet:
            total += seg
            run += seg
            longest = max(longest, run)
        else:
            run = 0.0
    return total, longest


def dp_simplify(pts, tol_deg):
    """Douglas-Peucker in (lng, lat) degrees."""
    if len(pts) < 3:
        return list(pts)
    a, b = pts[0], pts[-1]
    dx, dy = b[0] - a[0], b[1] - a[1]
    n = math.hypot(dx, dy)
    best, bi = -1.0, 0
    for i in range(1, len(pts) - 1):
        p = pts[i]
        d = math.hypot(p[0] - a[0], p[1] - a[1]) if n == 0 else abs(dx * (a[1] - p[1]) - (a[0] - p[0]) * dy) / n
        if d > best:
            best, bi = d, i
    if best <= tol_deg:
        return [a, b]
    return dp_simplify(pts[: bi + 1], tol_deg)[:-1] + dp_simplify(pts[bi:], tol_deg)
