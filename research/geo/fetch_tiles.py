"""Fetch OSM map tiles for the target bbox via api.openstreetmap.org.

Target bbox: lat 18.28-18.72, lng 109.85-110.30, tiled 5x5 at 0.09 deg.
Each tile hits /api/0.6/map (area ~0.0081 deg2, well under the 0.25 deg2 cap).
Politeness: 1.2 s between calls, descriptive User-Agent.
Saves each tile XML to cache/ and merges into a single combined XML.
"""
import json
import os
import sys
import time
import urllib.request

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "cache")
os.makedirs(OUT, exist_ok=True)

LNG0, LNG1 = 109.85, 110.30
LAT0, LAT1 = 18.28, 18.72
NX, NY = 5, 5
DX = (LNG1 - LNG0) / NX
DY = (LAT1 - LAT0) / NY

UA = "offshore48-research/1.0 (Lingshui Li'an base map for a hackathon entry; one-shot bulk fetch, contact: project team)"
PROXY = "http://127.0.0.1:7897"


def fetch(lng0, lat0, lng1, lat1, path, tries=5):
    url = (
        "https://api.openstreetmap.org/api/0.6/map"
        f"?bbox={lng0},{lat0},{lng1},{lat1}"
    )
    last = None
    for t in range(tries):
        for proxy in (None, PROXY):
            try:
                handlers = []
                if proxy:
                    handlers.append(
                        urllib.request.ProxyHandler({"http": proxy, "https": proxy})
                    )
                opener = urllib.request.build_opener(*handlers)
                req = urllib.request.Request(url, headers={"User-Agent": UA})
                with opener.open(req, timeout=120) as r:
                    data = r.read()
                with open(path, "wb") as f:
                    f.write(data)
                return len(data)
            except Exception as e:
                last = e
                print(f"    retry {t + 1} via {'proxy' if proxy else 'direct'} failed: {e!r}", flush=True)
                time.sleep(20)
    raise last


def main():
    total = 0
    for ix in range(NX):
        for iy in range(NY):
            lng0, lng1 = LNG0 + ix * DX, LNG0 + (ix + 1) * DX
            lat0, lat1 = LAT0 + iy * DY, LAT0 + (iy + 1) * DY
            path = os.path.join(OUT, f"tile_{ix}_{iy}.osm")
            if os.path.exists(path) and os.path.getsize(path) > 1000:
                total += os.path.getsize(path)
                print(f"skip tile_{ix}_{iy} (cached)")
                continue
            n = fetch(lng0, lat0, lng1, lat1, path)
            total += n
            print(f"tile {ix},{iy} bbox=({lng0:.3f},{lat0:.3f},{lng1:.3f},{lat1:.3f}) bytes={n}", flush=True)
            time.sleep(1.2)
    print("total bytes:", total)


if __name__ == "__main__":
    sys.exit(main())
