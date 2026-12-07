"""Render base-map-preview.png and run the POI-in-sea check."""
import json
import os

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from shapely.geometry import shape, Point
import shapely.ops as o

HERE = os.path.dirname(os.path.abspath(__file__))
plt.rcParams["font.family"] = ["Microsoft YaHei", "SimHei", "sans-serif"]
plt.rcParams["axes.unicode_minus"] = False

bm = json.load(open(os.path.join(HERE, "base-map.geojson"), encoding="utf-8"))
roads = json.load(open(os.path.join(HERE, "roads.geojson"), encoding="utf-8"))
pois = json.load(open(os.path.join(HERE, "poi-anchors.json"), encoding="utf-8"))

land = [ft for ft in bm["features"] if ft["properties"]["layer"] == "land"]
water = [ft for ft in bm["features"] if ft["properties"]["layer"] == "water_bodies"]
land_u = o.unary_union([shape(ft["geometry"]) for ft in land])

fig, ax = plt.subplots(figsize=(12, 10.5))

for ft in water:
    g = shape(ft["geometry"])
    k = ft["properties"].get("kind")
    color = "#bfe3f2" if k == "sea" else "#7fb8d8"
    for poly in (g.geoms if g.geom_type == "MultiPolygon" else [g]):
        xs, ys = poly.exterior.xy
        ax.fill(xs, ys, color=color, lw=0.3, edgecolor="#5f9fc0", zorder=1)

for ft in land:
    g = shape(ft["geometry"])
    for poly in (g.geoms if g.geom_type == "MultiPolygon" else [g]):
        xs, ys = poly.exterior.xy
        ax.fill(xs, ys, color="#e8e0c8", lw=0.5, edgecolor="#8a7a55", zorder=2)
        for inner in poly.interiors:
            ix, iy = inner.xy
            ax.fill(ix, iy, color="#7fb8d8", lw=0, zorder=3)

for ft in roads["features"]:
    k = ft["properties"].get("kind")
    if k == "hsr":
        xs, ys = zip(*ft["geometry"]["coordinates"])
        ax.plot(xs, ys, color="#c0392b", lw=1.6, ls="--", zorder=6, label="环岛高铁")
    else:
        xs, ys = zip(*ft["geometry"]["coordinates"])
        ax.plot(xs, ys, color="#b0aca4", lw=0.5 if k == "secondary" else 0.9,
                zorder=5)

for ft in water:
    nm = ft["properties"].get("name_zh")
    if nm in ("黎安潟湖", "新村潟湖"):
        c = shape(ft["geometry"]).representative_point()
        ax.annotate(nm, (c.x, c.y), fontsize=13, color="#15577a",
                    ha="center", va="center", zorder=8,
                    fontweight="bold")

in_sea = []
for p in pois:
    x, y = p["lng"], p["lat"]
    pt = Point(x, y)
    on_land = land_u.covers(pt)
    ax.plot(x, y, "o", ms=6, color="#d35400" if not on_land else "#2c7a3f",
            mec="white", mew=0.6, zorder=9)
    ax.annotate(p["name_zh"].split("（")[0], (x, y), xytext=(5, 4),
                textcoords="offset points", fontsize=9, zorder=9)
    if not on_land:
        in_sea.append(p["name_zh"])

print("POIs on land:", sum(1 for p in pois if land_u.covers(Point(p["lng"], p["lat"]))))
print("POIs falling in the sea (coordinate error signal):",
      in_sea if in_sea else "none")

ax.set_xlim(109.85, 110.30)
ax.set_ylim(18.28, 18.72)
ax.set_xticks([109.85, 109.95, 110.05, 110.15, 110.25])
ax.set_yticks([18.30, 18.40, 18.50, 18.60, 18.70])
ax.set_xlabel("经度 (WGS84)")
ax.set_ylabel("纬度 (WGS84)")
ax.set_aspect(1.0526)
ax.grid(True, alpha=0.25, ls=":")
ax.set_title("离岸48小时 · 陵水/黎安离线底图（OSM 海岸线，ODbL）")

from matplotlib.lines import Line2D
handles = [
    Line2D([0], [0], marker="s", color="w", mfc="#e8e0c8", mec="#8a7a55", ms=10, label="陆地"),
    Line2D([0], [0], marker="s", color="w", mfc="#7fb8d8", mec="#5f9fc0", ms=10, label="水体/海/潟湖"),
    Line2D([0], [0], color="#b0aca4", lw=1.2, label="公路"),
    Line2D([0], [0], color="#c0392b", lw=1.6, ls="--", label="环岛高铁"),
    Line2D([0], [0], marker="o", color="w", mfc="#2c7a3f", ms=7, label="POI（在陆上）"),
    Line2D([0], [0], marker="o", color="w", mfc="#d35400", ms=7, label="POI（落海里！）"),
]
ax.legend(handles=handles, loc="upper right", fontsize=8, framealpha=0.9)

out = os.path.join(HERE, "base-map-preview.png")
fig.savefig(out, dpi=130, bbox_inches="tight")
print("saved:", out)
