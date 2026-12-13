"""Extract full-precision (~4m) OSM road, street, and rail geometry from research/geo/cache/merged.pkl
into compact v2/scripts/hd-roads.json so vector roads, A* route paths, and Esri satellite imagery
align within a few meters across all of Lingshui."""
import json
import math
import pickle
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PKL = ROOT / "research/geo/cache/merged.pkl"
ROUTE = ROOT / "data/route.json"
OUT = Path(__file__).resolve().parent / "hd-roads.json"


def dp(pts: list[tuple[float, float]], eps: float) -> list[tuple[float, float]]:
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


def clean(pts, eps: float):
    if len(pts) < 2:
        return None
    s = dp(pts, eps)
    out = [[round(x, 5), round(y, 5)] for x, y in s]
    # Remove consecutive duplicates
    dedup = [out[0]]
    for pt in out[1:]:
        if pt != dedup[-1]:
            dedup.append(pt)
    return dedup if len(dedup) >= 2 else None


def main():
    d = pickle.loads(PKL.read_bytes())
    route = json.loads(ROUTE.read_text(encoding="utf-8"))
    stop_pts = []
    for s in route.get("stops", []) + route.get("nights", []):
        w = (s.get("coord") or {}).get("wgs84")
        if w and "lng" in w and "lat" in w:
            stop_pts.append((w["lng"], w["lat"]))

    def near_stop(pts) -> bool:
        p0 = pts[0]
        for sx, sy in stop_pts:
            if abs(p0[0] - sx) < 0.012 and abs(p0[1] - sy) < 0.012:
                return True
        return False

    roads = []
    streets = []
    road_names = []
    rail = []

    MAIN_HW = {
        "motorway": "motorway",
        "motorway_link": "motorway",
        "trunk": "primary",
        "trunk_link": "primary",
        "primary": "primary",
        "primary_link": "primary",
        "secondary": "secondary",
        "secondary_link": "secondary",
    }
    STREET_HW = {"tertiary", "tertiary_link", "unclassified", "residential", "living_street"}
    ACCESS_HW = {"service", "track", "pedestrian", "footway"}

    for _wid, w in d["ways"].items():
        pts = w.get("pts") or []
        if len(pts) < 2:
            continue
        tags = w.get("tags") or {}
        hw = tags.get("highway")
        rw = tags.get("railway")
        name = tags.get("name") or tags.get("ref") or ""

        if rw == "rail":
            c = clean(pts, 0.00004)
            if c:
                rail.append({"k": "rail", "c": c})
            continue

        if not hw:
            continue

        if hw in MAIN_HW:
            c = clean(pts, 0.00004)
            if c:
                rk = MAIN_HW[hw]
                roads.append({"k": rk, "c": c})
                if name and name != "规划路":
                    road_names.append({"n": name, "k": hw, "c": c})
        elif hw in STREET_HW:
            c = clean(pts, 0.00005)
            if c:
                streets.append({"k": hw, "n": name, "c": c})
                if name and name != "规划路" and hw.startswith("tertiary"):
                    road_names.append({"n": name, "k": hw, "c": c})
        elif hw in ACCESS_HW and near_stop(pts):
            c = clean(pts, 0.00006)
            if c:
                streets.append({"k": hw, "n": name, "c": c})

    out = {"roads": roads, "streets": streets, "roadNames": road_names, "rail": rail}
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"[extract_hd_roads] wrote {OUT} ({OUT.stat().st_size // 1024} KiB):", {k: len(v) for k, v in out.items()})


if __name__ == "__main__":
    main()
