"""Reproject v1 equirectangular basemaps -> native Web Mercator for MapLibre GL,
and optimize the 17 embedded photos to 960px WebP Q76 for the 6 MiB offline budget.
Runs 100% offline using existing local source files."""
import json
import math
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
GEN = ROOT / "v2/src/generated"
BM_OUT = GEN / "basemaps"
PH_OUT = GEN / "photos"


def lat_to_merc_y(lat: float) -> float:
    return (1.0 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2.0


def merc_y_to_lat(my: float) -> float:
    return math.degrees(math.atan(math.sinh(math.pi * (1.0 - 2.0 * my))))


def unwarp_to_mercator(src_path: Path, dst_path: Path, bounds: list[float], quality: int):
    lon0, lat0, lon1, lat1 = bounds
    img = Image.open(src_path)
    w, h = img.size
    my_top = lat_to_merc_y(lat1)
    my_bot = lat_to_merc_y(lat0)
    strips = 32
    mesh = []
    for k in range(strips):
        dy0 = int(round(k * h / strips))
        dy1 = int(round((k + 1) * h / strips))
        m0 = my_top + (dy0 / h) * (my_bot - my_top)
        m1 = my_top + (dy1 / h) * (my_bot - my_top)
        la0 = merc_y_to_lat(m0)
        la1 = merc_y_to_lat(m1)
        sy0 = ((lat1 - la0) / (lat1 - lat0)) * h
        sy1 = ((lat1 - la1) / (lat1 - lat0)) * h
        mesh.append(((0, dy0, w, dy1), (0.0, sy0, 0.0, sy1, float(w), sy1, float(w), sy0)))
    out = img.transform((w, h), Image.Transform.MESH, mesh, Image.Resampling.BILINEAR)
    dst_path.parent.mkdir(parents=True, exist_ok=True)
    out.save(dst_path, "WEBP", quality=quality, method=6)


def optimize_photo(src_path: Path, dst_path: Path, max_side: int = 960, quality: int = 76):
    img = Image.open(src_path)
    if img.mode not in ("RGB", "RGBA"):
        img = img.convert("RGB")
    w, h = img.size
    scale = min(1.0, max_side / max(w, h))
    if scale < 1.0:
        img = img.resize((max(1, round(w * scale)), max(1, round(h * scale))), Image.Resampling.LANCZOS)
    dst_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(dst_path, "WEBP", quality=quality, method=6)
    return img.size


def main():
    BM_OUT.mkdir(parents=True, exist_ok=True)
    PH_OUT.mkdir(parents=True, exist_ok=True)

    # 1. Reproject all 6 basemaps from equirectangular -> Web Mercator
    bm_meta = json.loads((ROOT / "app/fonts/basemaps.json").read_text(encoding="utf-8"))
    bm_out_meta = {}
    for key, info in bm_meta.items():
        src = ROOT / "app/fonts" / info["file"]
        dst = BM_OUT / info["file"]
        if not dst.exists() or dst.stat().st_mtime < src.stat().st_mtime:
            q = 74 if key.startswith("topo") else 76
            unwarp_to_mercator(src, dst, info["bounds"], q)
        bm_out_meta[key] = {"bounds": info["bounds"], "file": info["file"], "bytes": dst.stat().st_size}
    (BM_OUT / "meta.json").write_text(json.dumps(bm_out_meta, indent=2), encoding="utf-8")

    # 2. Re-encode only the 17 caption-listed photos to 960px WebP Q76
    manifest = {m["id"]: m for m in json.loads((ROOT / "research/photos/manifest.json").read_text(encoding="utf-8"))}
    captions = json.loads((ROOT / "app/photo-captions.json").read_text(encoding="utf-8"))
    ph_sizes = {}
    total_ph = 0
    for sid, items in captions["stops"].items():
        for c in items:
            pid = c["id"]
            m = manifest[pid]
            # Prefer high-res raw source if locally available, else web WebP
            raw_rel = m.get("file_raw")
            src = (ROOT / "research/photos" / raw_rel) if raw_rel and (ROOT / "research/photos" / raw_rel).is_file() else (ROOT / "research/photos" / m["file_web"])
            dst = PH_OUT / f"{pid}.webp"
            if not dst.exists() or dst.stat().st_mtime < src.stat().st_mtime:
                w, h = optimize_photo(src, dst, max_side=960, quality=76)
            else:
                with Image.open(dst) as im:
                    w, h = im.size
            ph_sizes[pid] = {"w": w, "h": h, "bytes": dst.stat().st_size}
            total_ph += dst.stat().st_size
    (PH_OUT / "meta.json").write_text(json.dumps(ph_sizes, indent=2), encoding="utf-8")
    bm_total = sum(v["bytes"] for v in bm_out_meta.values())
    print(f"[prepare_assets] 6 Web Mercator basemaps: {bm_total // 1024} KiB | 17 photos (960px Q76): {total_ph // 1024} KiB")


if __name__ == "__main__":
    main()
