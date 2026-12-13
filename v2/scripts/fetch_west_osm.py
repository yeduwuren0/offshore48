"""Fetch western Lingshui OSM skeleton (109.75..109.86E, 18.34..18.66N) via api.openstreetmap.org/api/0.6/map
(covering Tufu Bay, Chiling Village, Yingzhou West, Fengguo Waterfall & Diaoluoshan approaches).
Outputs compact v2/scripts/west-geo.json so all subsequent builds are 100% offline."""
import json
import math
import os
import time
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

OUT = Path(__file__).resolve().parent / "west-geo.json"
CACHE_DIR = Path(__file__).resolve().parents[2] / "research/geo/cache"
UA = "offshore48-v2-geo/1.0 (Lingshui western road skeleton)"
PROXIES = [p for p in [os.environ.get("HTTPS_PROXY"), os.environ.get("HTTP_PROXY"), None, "http://127.0.0.1:7897"] if p != ""]

TILES = [
    ("west_tufu",     109.75, 18.34, 109.86, 18.42),
    ("west_chiling",  109.75, 18.42, 109.86, 18.50),
    ("west_fengguo",  109.75, 18.50, 109.86, 18.58),
    ("west_diaoluo",  109.75, 18.58, 109.86, 18.66),
]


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
        left = dp(pts[: best_i + 1], eps)
        right = dp(pts[best_i:], eps)
        return left[:-1] + right
    return [pts[0], pts[-1]]


def clean(pts, eps, closed=False):
    if closed and len(pts) >= 3 and pts[0] != pts[-1]:
        pts = pts + [pts[0]]
    s = dp(pts, eps)
    out = [[round(x, 5), round(y, 5)] for x, y in s]
    if closed:
        if len(out) < 4:
            return None
        if out[0] != out[-1]:
            out.append(out[0])
    elif len(out) < 2:
        return None
    return out


def fetch_osm_xml(name, bbox):
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cached = CACHE_DIR / f"{name}.osm"
    if cached.exists() and cached.stat().st_size > 1000:
        print(f"cached {name} ({cached.stat().st_size // 1024} KiB)", flush=True)
        return cached.read_bytes()
    lng0, lat0, lng1, lat1 = bbox
    url = f"https://api.openstreetmap.org/api/0.6/map?bbox={lng0},{lat0},{lng1},{lat1}"
    last = None
    for proxy in PROXIES:
        try:
            handlers = [urllib.request.ProxyHandler({"http": proxy, "https": proxy})] if proxy else []
            opener = urllib.request.build_opener(*handlers)
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with opener.open(req, timeout=25) as r:
                data = r.read()
            cached.write_bytes(data)
            print(f"fetched {name} ({len(data) // 1024} KiB)", flush=True)
            time.sleep(1.0)
            return data
        except Exception as e:
            last = e
            print(f"  {name} via {proxy or 'direct'} failed: {e}", flush=True)
    raise last


def main():
    nodes = {}
    ways = {}
    for name, lng0, lat0, lng1, lat1 in TILES:
        raw = fetch_osm_xml(name, (lng0, lat0, lng1, lat1))
        root = ET.fromstring(raw)
        for el in root:
            if el.tag == "node":
                nid = el.attrib["id"]
                tags = {t.attrib["k"]: t.attrib["v"] for t in el.findall("tag")}
                nodes[nid] = (float(el.attrib["lon"]), float(el.attrib["lat"]), tags)
            elif el.tag == "way":
                wid = el.attrib["id"]
                nds = [nd.attrib["ref"] for nd in el.findall("nd")]
                tags = {t.attrib["k"]: t.attrib["v"] for t in el.findall("tag")}
                ways[wid] = (nds, tags)

    roads, streets, road_names, rivers, greens, peaks = [], [], [], [], [], []
    seen_peaks = set()
    anchors = [(109.7939, 18.382), (109.8197, 18.404), (109.8365, 18.545), (109.864, 18.425)]

    def anchor_dist(pt):
        return min(math.hypot(pt[0] - ax, pt[1] - ay) for ax, ay in anchors)

    for lon, lat, tags in nodes.values():
        if tags.get("natural") == "peak" and tags.get("name"):
            nm = tags["name"]
            if nm not in seen_peaks:
                seen_peaks.add(nm)
                peaks.append({"n": nm, "ele": tags.get("ele"), "c": [round(lon, 5), round(lat, 5)]})

    raw_streets = []
    for nds, tags in ways.values():
        pts = [[nodes[n][0], nodes[n][1]] for n in nds if n in nodes]
        if len(pts) < 2:
            continue
        hw = tags.get("highway")
        ww = tags.get("waterway")
        name = tags.get("name") or ""
        if hw:
            if hw in ("motorway", "trunk", "primary", "secondary"):
                c = clean(pts, 0.00025, False)
                if c:
                    rk = "primary" if hw == "trunk" else hw
                    roads.append({"k": rk, "c": c})
                    if name:
                        road_names.append({"n": name, "k": hw, "c": c})
            elif hw in ("tertiary", "tertiary_link", "motorway_link", "primary_link", "secondary_link", "unclassified", "residential", "track"):
                c = clean(pts, 0.00020, False)
                if c:
                    pri = 0 if hw.startswith("tertiary") or hw.endswith("_link") else (1 if hw in ("unclassified", "residential") else 2)
                    raw_streets.append((pri, anchor_dist(c[0]), {"k": hw, "n": name, "c": c}))
        elif ww in ("river", "canal", "stream"):
            c = clean(pts, 0.00030, False)
            if c:
                rivers.append({"k": ww, "c": c})
        elif tags.get("natural") == "wood" or tags.get("landuse") == "forest":
            if len(nds) >= 4 and nds[0] == nds[-1]:
                c = clean(pts, 0.00045, True)
                if c:
                    greens.append(c)

    raw_streets.sort(key=lambda x: (x[0], x[1]))
    streets = [x[2] for x in raw_streets[:480]]

    out = {
        "roads": roads,
        "streets": streets,
        "roadNames": road_names,
        "rivers": rivers[:120],
        "greens": greens[:80],
        "peaks": peaks[:20],
    }
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"wrote {OUT} ({OUT.stat().st_size // 1024} KiB):", {k: len(v) for k, v in out.items()})


if __name__ == "__main__":
    main()
