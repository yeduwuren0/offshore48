"""POI anchors: OSM nodes from tiles + transport.json GCJ coord + Nominatim lookups."""
import json
import os
import pickle
import sys
import time
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))  # research/ for coord.py
import coord  # noqa: E402

CACHE = os.path.join(HERE, "cache")
with open(os.path.join(CACHE, "merged.pkl"), "rb") as f:
    D = pickle.load(f)
nodes = D["nodes"]

UA = "offshore48-research/1.0 (hackathon entry base map)"


def nominatim(q=None, reverse=None):
    if reverse:
        url = ("https://nominatim.openstreetmap.org/reverse?format=json&"
               f"lat={reverse[1]}&lon={reverse[0]}&zoom=14")
    else:
        url = ("https://nominatim.openstreetmap.org/search?format=json&limit=3&"
               "polygon_geojson=0&q=" + urllib.parse.quote(q))
    last = None
    for t in range(5):
        for proxy in (None, "http://127.0.0.1:7897"):
            try:
                handlers = []
                if proxy:
                    handlers.append(urllib.request.ProxyHandler(
                        {"http": proxy, "https": proxy}))
                opener = urllib.request.build_opener(*handlers)
                req = urllib.request.Request(url, headers={"User-Agent": UA})
                with opener.open(req, timeout=60) as r:
                    return json.loads(r.read().decode())
            except Exception as e:
                last = e
                time.sleep(8)
    raise last


pois = []

# 1) the only parseable coordinate in transport.json: GCJ-02 bus stop near 试验区
wgs = coord.gcj02_to_wgs84(110.0236, 18.3948)
pois.append({
    "name_zh": "黎安试验区公交站（transport.json, GCJ-02→WGS84）",
    "lat": round(wgs[1], 6), "lng": round(wgs[0], 6),
    "source": "research/transport.json (GCJ-02) via research/coord.py",
    "raw": {"lng_gcj02": 110.0236, "lat_gcj02": 18.3948},
})

# 2) OSM anchor nodes (WGS84 by definition)
OSM_NODES = {
    "陵水站": None, "南湾猴岛": None, "新村码头生态停车场": None,
    "新村镇": None, "黎安镇": None,
}
for nid, (lon, lat, t) in nodes.items():
    n = t.get("name", "")
    for key in list(OSM_NODES):
        if OSM_NODES[key] is None and (
                n == key
                or (key == "陵水站" and t.get("railway") == "station" and n == "陵水")):
            OSM_NODES[key] = (nid, lon, lat, t)
for key, v in OSM_NODES.items():
    if v:
        pois.append({
            "name_zh": key, "lat": round(v[2], 6), "lng": round(v[1], 6),
            "source": "OpenStreetMap node %d" % v[0], "osm_id": ("node", v[0]),
        })

# 3) 分界洲岛 from OSM relation 19260764 (place=island), ways 14128194+1395909617
arc_ids = (14128194, 1395909617)
pts = []
for wid in arc_ids:
    w = D["ways"].get(wid)
    if w:
        pts += w["pts"]
if pts:
    import shapely.geometry as sg
    pg = sg.Polygon(pts + [pts[0]]).buffer(0)
    c = pg.centroid
    pois.append({
        "name_zh": "分界洲岛", "lat": round(c.y, 6), "lng": round(c.x, 6),
        "source": "OpenStreetMap relation 19260764 (place=island, name=分界洲)",
        "osm_id": ("relation", 19260764),
    })
    print("fjj island centroid:", round(c.x, 4), round(c.y, 4))

with open(os.path.join(HERE, "poi-anchors.json"), "w", encoding="utf-8") as f:
    json.dump(pois, f, ensure_ascii=False, indent=1)
for p in pois:
    print(p["name_zh"], p["lat"], p["lng"])
