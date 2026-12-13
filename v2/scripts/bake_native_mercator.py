"""Bake crisp native Web Mercator basemaps directly from Bing Aerial & Esri Elevation Hillshade.
Eliminates v1's double bilinear reprojection (Mercator -> equirectangular -> Mercator) and double WebP loss.
Outputs cached WebP files to v2/assets/basemaps/ so subsequent offline builds require zero network access."""
import io
import json
import math
import os
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image, ImageEnhance, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "v2/assets/basemaps"
PROXY = os.environ.get("HTTPS_PROXY") or os.environ.get("HTTP_PROXY") or ""

BING_SAT = "https://ecn.t{srv}.tiles.virtualearth.net/tiles/a{qk}.jpeg?g=14326"
ESRI_HILLSHADE = "https://server.arcgisonline.com/ArcGIS/rest/services/Elevation/World_Hillshade/MapServer/tile/{z}/{y}/{x}"


def to_quad(x: int, y: int, z: int) -> str:
    q = []
    for i in range(z, 0, -1):
        d = 0
        m = 1 << (i - 1)
        if x & m:
            d += 1
        if y & m:
            d += 2
        q.append(str(d))
    return "".join(q)


def deg2tile(lat: float, lon: float, z: int) -> tuple[float, float]:
    n = 2**z
    fx = (lon + 180.0) / 360.0 * n
    fy = (1.0 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2.0 * n
    return fx, fy


def fetch_tile(args: tuple[str, int, int, int]) -> tuple[int, int, Image.Image]:
    url, z, x, y = args
    opener = (
        urllib.request.build_opener(urllib.request.ProxyHandler({"http": PROXY, "https": PROXY}))
        if PROXY
        else urllib.request.build_opener()
    )
    opener.addheaders = [("User-Agent", "Mozilla/5.0 (offshore48 v2 native mercator baker)")]
    u = url.format(z=z, y=y, x=x, qk=to_quad(x, y, z), srv=(x + y) & 3)
    for attempt in range(4):
        try:
            with opener.open(u, timeout=18) as r:
                return (x, y, Image.open(io.BytesIO(r.read())).convert("RGB"))
        except Exception:
            if attempt == 3:
                raise
    raise RuntimeError("unreachable")


def feather_edges(img: Image.Image, feather_px: int) -> Image.Image:
    if feather_px <= 0:
        return img
    w, h = img.size
    out = img.convert("RGBA")
    ax = [
        int(round(255 * 0.5 * (1 - math.cos(math.pi * min(x, w - 1 - x) / feather_px))))
        if min(x, w - 1 - x) < feather_px
        else 255
        for x in range(w)
    ]
    ay = [
        int(round(255 * 0.5 * (1 - math.cos(math.pi * min(y, h - 1 - y) / feather_px))))
        if min(y, h - 1 - y) < feather_px
        else 255
        for y in range(h)
    ]
    px = bytearray(w * h)
    idx = 0
    for y in range(h):
        vy = ay[y]
        for x in range(w):
            px[idx] = (ax[x] * vy) // 255
            idx += 1
    alpha = Image.new("L", (w, h))
    alpha.frombytes(bytes(px))
    out.putalpha(alpha)
    return out


def bake_native_mercator(
    name: str,
    url_tpl: str,
    bounds: list[float],
    z: int,
    out_w: int,
    out_h: int,
    webp_q: int,
    feather_px: int = 0,
    is_hillshade: bool = False,
) -> dict:
    lon0, lat0, lon1, lat1 = bounds
    fx0, fy0 = deg2tile(lat1, lon0, z)  # north-west in Web Mercator tile space
    fx1, fy1 = deg2tile(lat0, lon1, z)  # south-east in Web Mercator tile space
    tx0, tx1 = int(math.floor(fx0)), int(math.floor(fx1))
    ty0, ty1 = int(math.floor(fy0)), int(math.floor(fy1))

    jobs = [(url_tpl, z, x, y) for y in range(ty0, ty1 + 1) for x in range(tx0, tx1 + 1)]
    print(f"[bake] {name}: fetching {len(jobs)} tiles at z={z} -> {out_w}x{out_h}...")
    canvas = Image.new("RGB", ((tx1 - tx0 + 1) * 256, (ty1 - ty0 + 1) * 256))
    with ThreadPoolExecutor(max_workers=16) as ex:
        for x, y, tile in ex.map(fetch_tile, jobs):
            canvas.paste(tile, ((x - tx0) * 256, (y - ty0) * 256))

    # Exact linear crop in native Web Mercator space (0 distortion for MapLibre image source!)
    crop_box = (
        (fx0 - tx0) * 256.0,
        (fy0 - ty0) * 256.0,
        (fx1 - tx0) * 256.0,
        (fy1 - ty0) * 256.0,
    )
    out = canvas.resize((out_w, out_h), Image.Resampling.LANCZOS, box=crop_box)

    if is_hillshade:
        # Boost mountain relief contrast slightly while keeping soft natural warm-neutral tone
        out = ImageEnhance.Contrast(out).enhance(1.22)
        out = out.filter(ImageFilter.UnsharpMask(radius=1.0, percent=70, threshold=2))
    else:
        # Subtle crispness restoration for aerial imagery
        out = ImageEnhance.Contrast(out).enhance(1.04)
        out = out.filter(ImageFilter.UnsharpMask(radius=1.0, percent=85, threshold=2))

    out = feather_edges(out, feather_px)
    fname = f"{name}.webp"
    fpath = OUT_DIR / fname
    out.save(fpath, "WEBP", quality=webp_q, method=6)
    size = fpath.stat().st_size
    print(f"[bake] wrote {fname}: {size // 1024} KiB ({out_w}x{out_h}, z={z}, Q{webp_q})")
    return {"bounds": bounds, "file": fname, "bytes": size, "w": out_w, "h": out_h, "z": z}


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    meta = {
        "sat": bake_native_mercator(
            "sat-lingshui", BING_SAT, [109.56, 18.18, 110.50, 18.82], 12, 2400, 1680, 82
        ),
        "satCore": bake_native_mercator(
            "sat-core", BING_SAT, [109.76, 18.35, 110.24, 18.63], 14, 4096, 2500, 82, feather_px=72
        ),
        "satHub": bake_native_mercator(
            "sat-hub", BING_SAT, [109.945, 18.378, 110.075, 18.452], 15, 3072, 1820, 84, feather_px=64
        ),
        "satTown": bake_native_mercator(
            "sat-town", BING_SAT, [110.005, 18.494, 110.045, 18.542], 15, 1600, 1940, 84, feather_px=48
        ),
        "satFjz": bake_native_mercator(
            "sat-fjz", BING_SAT, [110.178, 18.562, 110.222, 18.598], 16, 1600, 1340, 86, feather_px=44
        ),
        "satQingshui": bake_native_mercator(
            "sat-qingshui", BING_SAT, [109.812, 18.382, 109.905, 18.422], 15, 2200, 1000, 84, feather_px=44
        ),
        "topo": bake_native_mercator(
            "topo-lingshui", ESRI_HILLSHADE, [109.56, 18.18, 110.50, 18.82], 12, 2400, 1680, 82, is_hillshade=True
        ),
        "topoCore": bake_native_mercator(
            "topo-core", ESRI_HILLSHADE, [109.76, 18.35, 110.24, 18.63], 14, 3600, 2200, 82, feather_px=64, is_hillshade=True
        ),
    }
    meta_path = OUT_DIR / "meta.json"
    meta_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    total_kb = sum(v["bytes"] for v in meta.values()) // 1024
    print(f"[bake] DONE: {len(meta)} native Web Mercator basemaps, total {total_kb} KiB -> {meta_path}")


if __name__ == "__main__":
    main()
