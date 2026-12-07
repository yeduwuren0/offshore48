"""Stitch OSM coastline ways into land polygons for the Lingshui/Li'an bbox.

Input : coast-osm-raw.json  (Overpass out geom, natural=coastline, bbox
        18.28..18.72 / 109.85..110.30, ODbL, fetched 2026-11-30)
Output: coast-land-raw.geojson  (unsimplified land polygons, WGS84)

Rules:
  * OSM coastline direction: land is on the LEFT of the way.
  * Closed rings -> islands (oriented CCW exterior).
  * Open chains are stitched by shared endpoint node ids, clipped to the
    bbox, then combined with the bbox rectangle; shapely polygonize
    enumerates all faces, and a face is land iff it contains a
    left-offset sample point of some coast segment.
"""
import json
import os
import sys

from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union, polygonize
import shapely

HERE = os.path.dirname(os.path.abspath(__file__))
BBOX = (109.85, 18.28, 110.30, 18.72)  # minlng, minlat, maxlng, maxlat
TOL_OFFSET = 0.00005  # ~5 m, offset for land-side sample points


def shoelace(coords):
    s = 0.0
    for (x1, y1), (x2, y2) in zip(coords, coords[1:]):
        s += x1 * y2 - x2 * y1
    return s / 2.0


def main():
    with open(os.path.join(HERE, "coast-osm-raw.json"), encoding="utf-8") as f:
        data = json.load(f)
    els = [e for e in data["elements"] if e["type"] == "way"]

    rings, chains = [], []
    for e in els:
        pts = [(g["lon"], g["lat"]) for g in e["geometry"]]
        nids = e["nodes"]
        tags = e.get("tags", {})
        if nids[0] == nids[-1]:
            rings.append((pts, tags))
        else:
            chains.append((pts, nids, tags))

    print(f"ways: {len(els)}  closed rings: {len(rings)}  open chains: {len(chains)}")
    print(f"raw points: {sum(len(p) for p, _, _ in chains) + sum(len(p) for p, _ in rings)}")

    # ---- stitch open chains by endpoint node id -------------------------
    # adjacency: endpoint node id -> list of (chain_index, end_is_start)
    work = []
    for pts, nids, tags in chains:
        work.append({"pts": list(pts), "nids": list(nids), "tags": tags})
    changed = True
    while changed:
        changed = False
        ends = {}
        for i, c in enumerate(work):
            if c is None:
                continue
            ends.setdefault(c["nids"][0], []).append((i, "start"))
            ends.setdefault(c["nids"][-1], []).append((i, "end"))
        for nid, lst in ends.items():
            # find a start to join to an end (normal coastline continuation)
            starts = [x for x in lst if x[1] == "start"]
            ends_h = [x for x in lst if x[1] == "end"]
            if not starts or not ends_h:
                continue
            if len(lst) == 2 and starts[0][0] == ends_h[0][0]:
                continue  # same chain, closed by itself? leave
            a = ends_h[0][0]  # chain whose END is here
            b = starts[0][0]  # chain whose START is here
            ca, cb = work[a], work[b]
            if ca is None or cb is None or a == b:
                continue
            # append b after a
            ca["pts"] = ca["pts"] + cb["pts"]
            ca["nids"] = ca["nids"] + cb["nids"]
            work[b] = None
            changed = True
    stitched = [c for c in work if c]
    print(f"stitched chains: {len(stitched)}")
    for c in stitched:
        print("  chain pts=%d span=(%.3f,%.3f)-(%.3f,%.3f)" % (
            len(c["pts"]), c["pts"][0][0], c["pts"][0][1],
            c["pts"][-1][0], c["pts"][-1][1]))

    # ---- clip chains to bbox, build land faces ---------------------------
    rect = box(*BBOX)
    lines = [rect.boundary]
    land_samples = []
    for c in stitched:
        ls = LineString(c["pts"])
        if not ls.intersects(rect):
            continue
        clipped = ls.intersection(rect)
        parts = clipped.geoms if clipped.geom_type == "GeometryCollection" else [clipped]
        for p in parts:
            if p.geom_type == "LineString" and len(p.coords) >= 2:
                lines.append(p)
                cs = list(p.coords)
                for (x1, y1), (x2, y2) in zip(cs, cs[1:]):
                    mx, my = (x1 + x2) / 2.0, (y1 + y2) / 2.0
                    dx, dy = x2 - x1, y2 - y1
                    n = (dx * dx + dy * dy) ** 0.5
                    # left of direction = land
                    offx, offy = -dy / n * TOL_OFFSET, dx / n * TOL_OFFSET
                    land_samples.append(Point(mx + offx, my + offy))

    faces = list(polygonize(unary_union(lines)))
    print(f"polygonize faces: {len(faces)}")
    land_faces = []
    for f in faces:
        if any(f.covers(s) for s in land_samples):
            land_faces.append(f)
    print(f"land faces: {len(land_faces)}  areas(deg2): {[round(f.area,5) for f in land_faces]}")
    land = unary_union(land_faces)

    # ---- islands ---------------------------------------------------------
    islands = []
    for pts, tags in rings:
        if shoelace(pts) < 0:
            pts = list(reversed(pts))
        pg = Polygon(pts)
        if not pg.is_valid:
            pg = pg.buffer(0)
        islands.append((pg, tags))

    feats = []
    def as_poly(geom):
        gs = [geom] if geom.geom_type == "Polygon" else list(geom.geoms)
        out = []
        for g in gs:
            out.append({
                "type": "Polygon",
                "coordinates": [list(g.exterior.coords)]
                + [list(r.coords) for r in g.interiors],
            })
        return out

    for g in land.geoms if land.geom_type == "MultiPolygon" else [land]:
        for poly in as_poly(g):
            feats.append({
                "type": "Feature",
                "properties": {
                    "layer": "land", "kind": "mainland",
                    "source": "OpenStreetMap natural=coastline via Overpass API",
                    "license": "ODbL 1.0, (c) OpenStreetMap contributors",
                    "fetched_at": "2026-11-30",
                },
                "geometry": poly,
            })
    for pg, tags in islands:
        nm = tags.get("name", "")
        for poly in as_poly(pg):
            feats.append({
                "type": "Feature",
                "properties": {
                    "layer": "land", "kind": "island",
                    "name_zh": nm or None,
                    "source": "OpenStreetMap natural=coastline via Overpass API",
                    "license": "ODbL 1.0, (c) OpenStreetMap contributors",
                    "fetched_at": "2026-11-30",
                },
                "geometry": poly,
            })

    out = {"type": "FeatureCollection", "features": feats}
    p = os.path.join(HERE, "coast-land-raw.geojson")
    with open(p, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False)
    npts = sum(len(ring["coordinates"]) for ft in feats
               for ring in [ft["geometry"]] for part in ([ft["geometry"]["coordinates"]] if ft["geometry"]["type"] == "Polygon" else []))
    npts = sum(len(part) for ft in feats for part in ft["geometry"]["coordinates"])
    print(f"land features: {len(feats)}  total points: {npts}  file: {p}")
    print("islands:", [t.get("name") or "?" for _, t in islands])
    print("land valid:", land.is_valid, "islands valid:", all(p.is_valid for p, _ in islands))


if __name__ == "__main__":
    sys.exit(main())
