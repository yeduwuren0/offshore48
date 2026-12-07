import json
import time
import urllib.parse
import urllib.request

PROXY = "http://127.0.0.1:7897"
op = urllib.request.build_opener(urllib.request.ProxyHandler({"http": PROXY, "https": PROXY}))

MIRRORS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://overpass.openstreetmap.ru/api/interpreter",
    "https://overpass.osm.jp/api/interpreter",
]

q = '[out:json][timeout:60];(nwr["natural"="water"](18.38,110.03,18.47,110.10););out geom;'
for url in MIRRORS:
    try:
        data = urllib.parse.urlencode({"data": q}).encode()
        req = urllib.request.Request(url, data=data,
                                     headers={"User-Agent": "offshore48-research"})
        d = op.open(req, timeout=90).read()
        j = json.loads(d)
        print(url, "elements:", len(j["elements"]), "gen:", j.get("generator"))
    except Exception as e:
        print(url, "ERR", repr(e)[:120])
    time.sleep(2)
