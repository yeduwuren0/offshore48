"""Fetch water / roads / rail layers from Overpass via the local proxy."""
import os
import time
import urllib.parse
import urllib.request

PROXY = "http://127.0.0.1:7897"
HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, "cache")
os.makedirs(CACHE, exist_ok=True)
B = "(18.28,109.85,18.72,110.30)"

QUERIES = {
    "ov_water": f"[out:json][timeout:180];(nwr['natural'='water']{B};nwr['natural'='bay']{B};nwr['water'='lagoon']{B};nwr['water'='bay']{B};);out geom;",
    "ov_roads": f"[out:json][timeout:180];(way['highway'~'^(trunk|primary|secondary)$']{B};);out geom;",
    "ov_rail": f"[out:json][timeout:180];(way['railway'='rail']{B};);out geom;",
}

ENDPOINTS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass.osm.ch/api/interpreter",
]
proxy = urllib.request.ProxyHandler({"http": PROXY, "https": PROXY})
opener = urllib.request.build_opener(proxy)


def fetch(url, q, tries=4):
    full = url + "?data=" + urllib.parse.quote(q)
    for t in range(tries):
        try:
            req = urllib.request.Request(full, headers={"User-Agent": "offshore48-research"})
            return opener.open(req, timeout=220).read()
        except Exception as e:
            print(f"  attempt {t + 1} failed on {url}: {e!r}; sleeping 20 s")
            time.sleep(20)
    return None


for name, q in QUERIES.items():
    data = None
    for url in ENDPOINTS:
        print(name, "->", url)
        data = fetch(url, q)
        if data:
            break
    if not data:
        print(name, "FAILED on all endpoints")
        continue
    path = os.path.join(CACHE, name + ".json")
    with open(path, "wb") as f:
        f.write(data)
    print(name, len(data), "bytes")
    time.sleep(2)
