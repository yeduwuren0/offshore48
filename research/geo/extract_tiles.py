"""Parse the 25 OSM map tiles and rebuild all layers.

Outputs (cache/): merged nodes/ways/relations pickle + a summary print.
"""
import os
import pickle
import xml.etree.ElementTree as ET

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, "cache")

nodes = {}
ways = {}
relations = {}

for ix in range(5):
    for iy in range(5):
        p = os.path.join(CACHE, f"tile_{ix}_{iy}.osm")
        root = ET.parse(p).getroot()
        for n in root.findall("node"):
            nodes[int(n.get("id"))] = (float(n.get("lon")), float(n.get("lat")), {
                t.get("k"): t.get("v") for t in n.findall("tag")})
        for w in root.findall("way"):
            wid = int(w.get("id"))
            if wid in ways:
                continue
            ways[wid] = {
                "nds": [int(nd.get("ref")) for nd in w.findall("nd")],
                "tags": {t.get("k"): t.get("v") for t in w.findall("tag")},
            }
        for r in root.findall("relation"):
            rid = int(r.get("id"))
            if rid in relations:
                continue
            relations[rid] = {
                "members": [(m.get("type"), int(m.get("ref")), m.get("role"))
                            for m in r.findall("member")],
                "tags": {t.get("k"): t.get("v") for t in r.findall("tag")},
            }

print(f"nodes={len(nodes)} ways={len(ways)} relations={len(relations)}")

# attach coords to ways
for wid, w in ways.items():
    w["pts"] = [nodes[nid][:2] for nid in w["nds"] if nid in nodes]
    w["missing"] = sum(1 for nid in w["nds"] if nid not in nodes)

coast = [wid for wid, w in ways.items() if w["tags"].get("natural") == "coastline"]
water_ways = [wid for wid, w in ways.items()
              if w["tags"].get("natural") == "water" or "water" in w["tags"]]
hw = [wid for wid, w in ways.items()
      if w["tags"].get("highway") in ("motorway", "trunk", "primary", "secondary")]
rail = [wid for wid, w in ways.items() if w["tags"].get("railway") == "rail"]

water_rels = [rid for rid, r in relations.items()
              if r["tags"].get("natural") == "water" or "water" in r["tags"]
              or r["tags"].get("type") == "multipolygon" and r["tags"].get("natural") == "water"]
mp_rels = [rid for rid, r in relations.items()
           if r["tags"].get("type") == "multipolygon" and ("natural" in r["tags"] or "water" in r["tags"])]

print("coast ways:", len(coast))
print("water ways:", len(water_ways))
print("highway ways:", len(hw))
print("rail ways:", len(rail))
print("water/natural mp relations:", len(mp_rels))

for rid in mp_rels:
    r = relations[rid]
    print(" rel", rid, r["tags"].get("name"), r["tags"].get("natural"), r["tags"].get("water"),
          "members:", len(r["members"]))

with open(os.path.join(CACHE, "merged.pkl"), "wb") as f:
    pickle.dump({"nodes": nodes, "ways": ways, "relations": relations}, f)
print("saved merged.pkl")
