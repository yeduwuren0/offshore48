"""Look up named OSM features in research/geo/cache/merged.pkl (read-only).
Usage: python osm_lookup.py names.txt  (one name per line, UTF-8)."""
import pickle, sys
PKL = r"C:\Users\admin\offshore48\research\geo\cache\merged.pkl"
want = set(open(sys.argv[1], encoding="utf-8").read().split())
D = pickle.load(open(PKL, "rb"))
hits = [("NODE", i, t.get("name"), [(lo, la)], t) for i, (lo, la, t) in D["nodes"].items() if t.get("name") in want]
hits += [("WAY", i, w["tags"].get("name"), w["pts"], w["tags"]) for i, w in D["ways"].items() if w["tags"].get("name") in want and w["pts"]]
for kind, i, name, pts, tags in hits:
    c = (round(sum(p[1] for p in pts) / len(pts), 5), round(sum(p[0] for p in pts) / len(pts), 5))
    m = (round(pts[len(pts) // 2][1], 5), round(pts[len(pts) // 2][0], 5))
    print(kind, i, name, "centroid", c, "mid", m, "n", len(pts), {k: v for k, v in tags.items() if k in ("highway", "building", "place", "amenity", "tourism", "natural", "man_made", "leisure")})
