"""Prepare static HD media assets for pure-PWA v2 build:
- Copies native Web Mercator HD basemaps from v2/assets/basemaps/ -> v2/public/media/basemaps/
- Encodes the 17 real-place photos from raw sources to crisp 1600px WebP Q86 -> v2/public/media/photos/
Runs 100% offline using local source files."""
import json
import shutil
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
NATIVE_BM = ROOT / "v2/assets/basemaps"
MEDIA = ROOT / "v2/public/media"
BM_OUT = MEDIA / "basemaps"
PH_OUT = MEDIA / "photos"
GEN = ROOT / "v2/src/generated"


def optimize_photo(src_path: Path, dst_path: Path, max_side: int = 1600, quality: int = 86):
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
    GEN.mkdir(parents=True, exist_ok=True)

    # 1. Copy native Web Mercator HD basemaps to public/media/basemaps/
    native_meta_path = NATIVE_BM / "meta.json"
    if not native_meta_path.is_file():
        raise FileNotFoundError(f"Missing native basemaps metadata: {native_meta_path}. Run bake_native_mercator.py first.")
    native_meta = json.loads(native_meta_path.read_text(encoding="utf-8"))
    bm_out_meta = {}
    for key, info in native_meta.items():
        src = NATIVE_BM / info["file"]
        dst = BM_OUT / info["file"]
        if not dst.exists() or dst.stat().st_mtime < src.stat().st_mtime or dst.stat().st_size != src.stat().st_size:
            shutil.copy2(src, dst)
        with Image.open(dst) as im:
            w, h = im.size
        bm_out_meta[key] = {"bounds": info["bounds"], "file": info["file"], "bytes": dst.stat().st_size, "w": w, "h": h}
    (GEN / "basemaps-meta.json").write_text(json.dumps(bm_out_meta, indent=2), encoding="utf-8")

    # 2. Encode the 17 caption-listed photos to crisp 1600px WebP Q86 in public/media/photos/
    manifest = {m["id"]: m for m in json.loads((ROOT / "research/photos/manifest.json").read_text(encoding="utf-8"))}
    captions = json.loads((ROOT / "app/photo-captions.json").read_text(encoding="utf-8"))
    ph_sizes = {}
    total_ph = 0
    for _sid, items in captions["stops"].items():
        for c in items:
            pid = c["id"]
            m = manifest[pid]
            raw_rel = m.get("file_raw")
            src = (
                (ROOT / "research/photos" / raw_rel)
                if raw_rel and (ROOT / "research/photos" / raw_rel).is_file()
                else (ROOT / "research/photos" / m["file_web"])
            )
            dst = PH_OUT / f"{pid}.webp"
            need_encode = not dst.exists() or dst.stat().st_mtime < src.stat().st_mtime
            if not need_encode:
                with Image.open(dst) as im:
                    w, h = im.size
                # Re-encode if an older 960px cache exists and source is larger
                with Image.open(src) as sim:
                    sw, sh = sim.size
                if max(w, h) < min(1600, max(sw, sh)):
                    need_encode = True
            if need_encode:
                w, h = optimize_photo(src, dst, max_side=1600, quality=86)
            else:
                with Image.open(dst) as im:
                    w, h = im.size
            ph_sizes[pid] = {"w": w, "h": h, "bytes": dst.stat().st_size}
            total_ph += dst.stat().st_size
    (GEN / "photos-meta.json").write_text(json.dumps(ph_sizes, indent=2), encoding="utf-8")
    bm_total = sum(v["bytes"] for v in bm_out_meta.values())
    print(f"[prepare_assets] {len(bm_out_meta)} HD Web Mercator basemaps: {bm_total // 1024} KiB | 17 HD photos (1600px Q86): {total_ph // 1024} KiB")


if __name__ == "__main__":
    main()
