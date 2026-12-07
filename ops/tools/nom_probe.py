"""Look up candidate anchors on Nominatim (via local proxy). Prints only hits inside Lingshui county.

usage: python ops/tools/nom_probe.py <name> [<name> ...]
Written with a single indentation level on purpose.
"""
import json
import sys
import time
import urllib.parse
import urllib.request

OP = urllib.request.build_opener(urllib.request.ProxyHandler({"https": "http://127.0.0.1:7897"}))
BASE = "https://nominatim.openstreetmap.org/search?"
PARAMS = {"format": "jsonv2", "limit": 5, "accept-language": "zh", "viewbox": "109.70,18.80,110.35,18.28", "bounded": 1}


def fetch_once(text):
    url = BASE + urllib.parse.urlencode(dict(PARAMS, q=text))
    req = urllib.request.Request(url, headers={"User-Agent": "offshore48-research/0.1"})
    return json.load(OP.open(req, timeout=25))


def safe_once(text):
    try:
        return fetch_once(text)
    except Exception:
        return None


def fetch(text):
    for attempt in range(3):
        r = safe_once(text)
        if r is not None:
            return r
        time.sleep(2)
    return None


def fmt(text, x):
    return f"{text} -> {float(x['lat']):.5f},{float(x['lon']):.5f} [{x.get('category')}/{x.get('type')}] {x['display_name'][:70]}"


def report(text):
    res = fetch(text)
    if res is None:
        return [f"{text} -> ERR"]
    hits = [x for x in res if "陵水" in x.get("display_name", "")]
    return [fmt(text, x) for x in hits[:3]] or [f"{text} -> (none in Lingshui)"]


for name in sys.argv[1:]:
    print("\n".join(report(name)), flush=True)
    time.sleep(1.2)
