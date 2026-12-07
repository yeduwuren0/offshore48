"""Build base-map.geojson (+ roads.geojson) layers from merged OSM tile data.

Layers (base-map.geojson, WGS84):
  land         : mainland polygon (holes = lagoons/rivers/reservoirs) + islands
  water_bodies : named lagoons/bays, rivers/reservoirs, sea (bbox - land - water)
roads.geojson : motorway/trunk/primary/secondary lines + HSR rail line.

All from OpenStreetMap (ODbL). Simplification: Douglas-Peucker via shapely
simplify(tol, preserve_topology=True), tolerance 0.0003 deg or less.
"""
import json
import os
import pickle

from shapely.geometry import LineString, Polygon, box, mapping
from shapely.ops import unary_union, polygonize

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, "cache")
BBOX = (109.85, 18.28, 110.30, 18.72)  # minlng, minlat, maxlng, maxlat
SIMPL_TOL = 0.00015         # DP tolerance for land/water (avg spacing < 200 m)
SIMPL_TOL_ROADS = 0.0003    # DP tolerance for roads/rail
WATER_SUBTRACT_MIN = 3e-6   # subtract from land only water >= ~0.03 km2
WATER_KEEP_MIN = 1e-5       # keep as feature if >= ~0.11 km2 (or named)

OSM_SRC = "OpenStreetMap (api.openstreetmap.org /api/0.6/map, tiled fetch)"
OSM_LIC = "ODbL 1.0, (c) OpenStreetMap contributors"
FETCHED = "2026-11-30"


def ring_is_ccw(coords):
    s = 0.0
    for (x1, y1), (x2, y2) in zip(coords, coords[1:]):
        s += x1 * y2 - x2 * y1
    return s > 0


def stitch(segments):
    """segments: list of (points, node_ids). Returns stitched chains."""
    work = [{"pts": list(p), "nids": list(n)} for p, n in segments]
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
            starts = [x for x in lst if x[1] == "start"]
            endsv = [x for x in lst if x[1] == "end"]
            if not starts or not endsv or len(lst) < 2:
                continue
            a = endsv[0][0]
            b = starts[0][0]
            if a == b:
                continue
            ca, cb = work[a], work[b]
            if ca is None or cb is None:
                continue
            ca["pts"] += cb["pts"]
            ca["nids"] += cb["nids"]
            work[b] = None
            changed = True
    return [c for c in work if c]


def close_ring(pts):
    if pts[0] != pts[-1]:
        pts = pts + [pts[0]]
    return pts


def rel_multipolygon(rel, ways):
    """Assemble (outer, inner) rings from a multipolygon relation's member ways."""
    outers, inners = [], []
    for role in ("outer", "inner"):
        segs = []
        for mtype, ref, mrole in rel["members"]:
            if mtype != "way" or mrole != role or ref not in ways:
                continue
            w = ways[ref]
            if w["missing"]:
                continue
            segs.append((w["pts"], w["nds"]))
        for c in stitch(segs):
            ring = close_ring(c["pts"])
            if len(ring) >= 4:
                (outers if role == "outer" else inners).append(ring)
    polys = []
    for o in outers:
        if not ring_is_ccw(o):
            o = list(reversed(o))
        po = Polygon(o)
        if not po.is_valid:
            po = po.buffer(0)
        holes = []
        for i in inners:
            pi = Polygon(i)
            if not pi.is_valid:
                pi = pi.buffer(0)
            if po.covers(pi.representative_point()):
                if ring_is_ccw(i):
                    i = list(reversed(i))
                holes.append(i)
        try:
            poly = Polygon(o, holes)
            if not poly.is_valid:
                poly = poly.buffer(0)
            polys.append(poly)
        except Exception:
            pass
    return unary_union(polys) if polys else None


def main():
    with open(os.path.join(CACHE, "merged.pkl"), "rb") as f:
        D = pickle.load(f)
    nodes, ways, relations = D["nodes"], D["ways"], D["relations"]
    rect = box(*BBOX)

    # ---------------- coastline -> land -----------------------------------
    coast_ways = [w for w in ways.values()
                  if w["tags"].get("natural") == "coastline" and not w["missing"]]
    rings = [w for w in coast_ways if w["nds"][0] == w["nds"][-1]]
    opens = [w for w in coast_ways if w["nds"][0] != w["nds"][-1]]
    print(f"coast ways={len(coast_ways)} rings={len(rings)} open={len(opens)}")

    lines = [rect.boundary]
    for w in coast_ways:
        ls = LineString(w["pts"])
        if ls.intersects(rect):
            c = ls.intersection(rect)
            parts = c.geoms if c.geom_type == "GeometryCollection" else [c]
            lines += [p for p in parts if p.geom_type == "LineString"]

    county = json.load(open(os.path.join(HERE, "lingshui-county.geojson"),
                            encoding="utf-8"))
    county_g = Polygon(county["features"][0]["geometry"]["coordinates"][0][0])
    faces = list(polygonize(unary_union(lines)))
    land_face = max(faces, key=lambda f: f.intersection(county_g).area)
    print("faces:", len(faces), "land face area deg2:", round(land_face.area, 4))

    # islands from closed rings (+ the one 71-pt nearly-closed arc pair)
    islands = []
    for w in rings:
        ring = close_ring(w["pts"])
        if not ring_is_ccw(ring):
            ring = list(reversed(ring))
        pg = Polygon(ring)
        if not pg.is_valid:
            pg = pg.buffer(0)
        islands.append((pg, w["tags"].get("name")))
    # nearly-closed arc island (ways 14128194 + 1395909617): per relation
    # 19260764 (place=island) / 19260773 (景区) these ways are 分界洲岛
    arc_ids = {14128194, 1395909617}
    arc_segs = [(ways[i]["pts"], ways[i]["nds"]) for i in arc_ids if i in ways]
    if arc_segs:
        ch = stitch(arc_segs)
        if ch:
            ring = close_ring(ch[0]["pts"])
            if not ring_is_ccw(ring):
                ring = list(reversed(ring))
            pg = Polygon(ring)
            if not pg.is_valid:
                pg = pg.buffer(0)
            islands.append((pg, "分界洲岛"))
            print("arc island added as 分界洲岛:", round(pg.area, 6))

    # ---------------- water polygons --------------------------------------
    water_polys = []   # (geometry, name, kind)
    for rid, r in relations.items():
        t = r["tags"]
        if t.get("type") != "multipolygon":
            continue
        nat, wat = t.get("natural"), t.get("water")
        if nat not in ("water", "bay") and wat is None:
            continue
        g = rel_multipolygon(r, ways)
        if g is None or g.is_empty:
            continue
        kind = "bay" if nat == "bay" else "water"
        if wat:
            kind = wat  # river / reservoir / lagoon / pond ...
        water_polys.append((g, t.get("name"), kind))
    for wid, w in ways.items():
        t = w["tags"]
        if t.get("natural") == "water" and "name" not in t:
            if w["missing"]:
                continue
            if w["nds"][0] != w["nds"][-1]:
                continue
            ring = close_ring(w["pts"])
            pg = Polygon(ring)
            if not pg.is_valid:
                pg = pg.buffer(0)
            wat = t.get("water", "water")
            water_polys.append((pg, None, wat))
    water_polys = [(g, n, k) for g, n, k in water_polys
                   if g is not None and not g.is_empty]
    print("water features raw:", len(water_polys))

    # subtract significant water from land (lagoons, rivers, reservoirs)
    subtract = unary_union([g for g, n, k in water_polys
                            if g.area >= WATER_SUBTRACT_MIN and g.intersects(land_face)])
    land_main = land_face.difference(subtract)
    land_isl = unary_union([pg for pg, _ in islands])
    land = unary_union([land_main, land_isl])

    # ---------------- assemble base-map features --------------------------
    feats = []

    def add(geom, layer, kind, name=None, extra=None):
        gs = [geom] if geom.geom_type == "Polygon" else list(geom.geoms)
        for g in gs:
            if g.is_empty or g.area == 0:
                continue
            props = {"layer": layer, "kind": kind, "source": OSM_SRC,
                     "license": OSM_LIC, "fetched_at": FETCHED}
            if name:
                props["name_zh"] = name
            if extra:
                props.update(extra)
            feats.append({"type": "Feature", "properties": props,
                          "geometry": mapping(g)})

    land_s = land_main.simplify(SIMPL_TOL, preserve_topology=True)
    add(land_s, "land", "mainland",
        extra={"note": "Hainan mainland clipped to bbox; holes are lagoons/rivers/reservoirs"})
    # islands keep their full rings even where they overlap mapped water:
    # islets inside lagoons are real land; renderer draws islands after water
    for pg, nm in islands:
        pgs = pg
        if pgs.is_empty:
            continue
        add(pgs.simplify(SIMPL_TOL, preserve_topology=True),
            "land", "island", name=nm,
            extra={"note": "outer ring snapped closed (OSM ways 14128194+1395909617)"
                  if nm == "分界洲岛" else None})

    kept_water = 0
    for g, n, k in water_polys:
        gg = g.intersection(rect)
        if gg.is_empty:
            continue
        if n or g.area >= WATER_KEEP_MIN:
            add(gg.simplify(SIMPL_TOL, preserve_topology=True),
                "water_bodies", k, name=n)
            kept_water += 1
    sea = rect.difference(land).difference(
        unary_union([g for g, n, k in water_polys if g.area >= WATER_SUBTRACT_MIN]))
    add(sea.simplify(SIMPL_TOL, preserve_topology=True),
        "water_bodies", "sea", name="南海 / 潟湖水域",
        extra={"note": "bbox minus land minus mapped water; includes open sea"})

    basemap = {"type": "FeatureCollection",
               "metadata": {
                   "bbox": [BBOX[0], BBOX[1], BBOX[2], BBOX[3]],
                   "crs": "WGS84 (GeoJSON default, RFC 7946)",
                   "simplify": f"Douglas-Peucker tolerance {SIMPL_TOL} deg",
                   "source": OSM_SRC, "license": OSM_LIC, "fetched_at": FETCHED},
               "features": feats}
    p1 = os.path.join(HERE, "base-map.geojson")
    with open(p1, "w", encoding="utf-8") as f:
        json.dump(basemap, f, ensure_ascii=False, separators=(",", ":"))

    npts = sum(len(part) for ft in feats
               for part in (ft["geometry"]["coordinates"]
                            if ft["geometry"]["type"] == "Polygon"
                            else [ft["geometry"]["coordinates"][0]]))
    print(f"base-map features: {len(feats)}  total points: {npts}  "
          f"size: {os.path.getsize(p1)} bytes")

    # ---------------- roads / rail ----------------------------------------
    rfeats = []
    for wid, w in ways.items():
        t = w["tags"]
        hw = t.get("highway")
        if hw in ("motorway", "trunk", "primary", "secondary") and not w["missing"]:
            ls = LineString(w["pts"]).intersection(rect)
            if ls.is_empty:
                continue
            parts = ls.geoms if ls.geom_type == "GeometryCollection" else [ls]
            for p in parts:
                if p.geom_type == "LineString" and len(p.coords) >= 2:
                    ps = p.simplify(0.0003, preserve_topology=True)
                    rfeats.append({
                        "type": "Feature",
                        "properties": {"layer": "roads", "kind": hw,
                                        "name_zh": t.get("name"),
                                        "ref": t.get("ref"),
                                        "source": OSM_SRC, "license": OSM_LIC,
                                        "fetched_at": FETCHED},
                        "geometry": mapping(ps)})
        if t.get("railway") == "rail" and t.get("name") == "海南东环高速线" \
                and not w["missing"]:
            ls = LineString(w["pts"]).intersection(rect)
            if ls.is_empty:
                continue
            parts = ls.geoms if ls.geom_type == "GeometryCollection" else [ls]
            for p in parts:
                if p.geom_type == "LineString" and len(p.coords) >= 2:
                    ps = p.simplify(0.0003, preserve_topology=True)
                    rfeats.append({
                        "type": "Feature",
                        "properties": {"layer": "rail", "kind": "hsr",
                                       "name_zh": "海南环岛高铁东段",
                                       "source": OSM_SRC, "license": OSM_LIC,
                                       "fetched_at": FETCHED},
                        "geometry": mapping(ps)})

    roads = {"type": "FeatureCollection",
             "metadata": {"bbox": [BBOX[0], BBOX[1], BBOX[2], BBOX[3]],
                          "crs": "WGS84", "source": OSM_SRC,
                          "license": OSM_LIC, "fetched_at": FETCHED,
                          "simplify": "Douglas-Peucker 0.0003 deg"},
             "features": rfeats}
    p2 = os.path.join(HERE, "roads.geojson")
    with open(p2, "w", encoding="utf-8") as f:
        json.dump(roads, f, ensure_ascii=False, separators=(",", ":"))
    print(f"roads features: {len(rfeats)}  size: {os.path.getsize(p2)} bytes")

    # stats for the report (average vertex spacing across all rings)
    import math

    def iter_rings(g):
        if g["type"] == "Polygon":
            yield from g["coordinates"]
        elif g["type"] == "MultiPolygon":
            for poly in g["coordinates"]:
                yield from poly

    segs = []
    for ft in feats:
        for ring in iter_rings(ft["geometry"]):
            for x1, y1, x2, y2 in zip(ring[:-1], ring[1:], [], []):
                pass
            for a, b in zip(ring[:-1], ring[1:]):
                x1, y1 = a
                x2, y2 = b
                segs.append(math.hypot((x2 - x1) * math.cos(math.radians(18.5)),
                                       y2 - y1) * 111320)
    print(f"avg vertex spacing (approx m): {sum(segs) / len(segs):.1f}  n={len(segs)}")
    polys_land = [g for g in (land_s.geoms if land_s.geom_type == 'MultiPolygon' else [land_s])]
    print(f"land polygons: {len(polys_land)}  islands: {len(islands)}")


if __name__ == "__main__":
    main()
