"""Build-time road graph from the OSM tile cache (research/geo/cache/merged.pkl, read-only).

Why not roads.geojson alone: it keeps only motorway/trunk/primary/secondary, simplified. On it the Li'an
peninsula is disconnected from the county town (no path ich->liantown, liantown->kayak, liantown->campus)
and no drivable road lies within 10 km of the Fenjiezhou pier. The cache is the same OSM data, un-thinned.
"""
import heapq
import os
import pickle

from geo_util import ROOT, dist_m

PKL = os.path.join(ROOT, "research", "geo", "cache", "merged.pkl")
OK = {"motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link", "secondary",
      "secondary_link", "tertiary", "tertiary_link", "unclassified", "residential", "service"}
PEN = {"motorway": 0.85, "trunk": 1.0, "primary": 1.0, "secondary": 1.05, "tertiary": 1.15,
       "unclassified": 1.4, "residential": 1.5, "service": 2.5}


class OsmRoads:
    def __init__(self):
        D = pickle.load(open(PKL, "rb"))
        self.adj, self.xy = {}, {}
        for w in D["ways"].values():
            h = w["tags"].get("highway")
            if h not in OK or w["tags"].get("access") in ("private", "no"):
                continue
            pen = PEN[h.replace("_link", "")]
            nds = [n for n in w["nds"] if n in D["nodes"]]
            for a, b in zip(nds, nds[1:]):
                pa, pb = D["nodes"][a][:2], D["nodes"][b][:2]
                self.xy[a], self.xy[b] = pa, pb
                d = dist_m(pa, pb) * pen
                self.adj.setdefault(a, {})[b] = d
                self.adj.setdefault(b, {})[a] = d
        self._grid = {}
        for k, p in self.xy.items():
            self._grid.setdefault((int(p[0] * 600), int(p[1] * 600)), []).append(k)

    def nearest(self, p, max_m=1500.0):
        gx, gy = int(p[0] * 600), int(p[1] * 600)
        best, bk = max_m, None
        for r in (1, 2, 3, 5, 8):
            for ix in range(gx - r, gx + r + 1):
                for iy in range(gy - r, gy + r + 1):
                    for k in self._grid.get((ix, iy), []):
                        d = dist_m(p, self.xy[k])
                        if d < best:
                            best, bk = d, k
            if bk is not None:
                break
        return bk, best

    def route(self, a, b):
        """Shortest drivable path between two (lng, lat) points -> list of (lng, lat) including both ends."""
        ka, da = self.nearest(a)
        kb, db = self.nearest(b)
        if ka is None or kb is None:
            return None
        dist, prev, pq = {ka: 0.0}, {}, [(0.0, ka)]
        while pq:
            d, u = heapq.heappop(pq)
            if u == kb:
                break
            if d > dist[u]:
                continue
            for v, w in self.adj[u].items():
                nd = d + w
                if nd < dist.get(v, 1e18):
                    dist[v] = nd
                    prev[v] = u
                    heapq.heappush(pq, (nd, v))
        if kb not in dist:
            return None
        path, u = [], kb
        while u != ka:
            path.append(self.xy[u])
            u = prev[u]
        path.append(self.xy[ka])
        path.reverse()
        return [tuple(a)] + path + [tuple(b)]
