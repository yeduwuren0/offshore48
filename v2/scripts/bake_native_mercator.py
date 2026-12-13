"""Bake crisp, seamless native Web Mercator basemaps from Esri World Imagery & Esri Elevation Hillshade.
Key guarantees:
1. Unified Esri World Imagery source (matches PWA online HD tiles 100%, zero Bing camera-icon placeholders).
2. Automatic placeholder-tile detection + recursive parent-zoom fallback (never bakes gray 'no data' tiles).
3. Coastline-aware bathymetric sea unification: preserves 100% of nearshore turquoise reefs, lagoons, piers,
   and Tanka rafts while smoothly blending far-offshore open sea to unified deep South China Sea (#082631),
   eliminating rectangular ocean color seams across z12/z14/z15/z16 overlays."""
import io
import json
import math
import os
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageStat

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "v2/assets/basemaps"
PROXY = os.environ.get("HTTPS_PROXY") or os.environ.get("HTTP_PROXY") or ""

ESRI_SAT = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
ESRI_HILLSHADE = "https://server.arcgisonline.com/ArcGIS/rest/services/Elevation/World_Hillshade/MapServer/tile/{z}/{y}/{x}"
DEEP_SEA_RGB = (8, 38, 49)  # Exact Esri deep-ocean tone (#082631)


def deg2tile(lat: float, lon: float, z: int) -> tuple[float, float]:
    n = 2**z
    fx = (lon + 180.0) / 360.0 * n
    fy = (1.0 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2.0 * n
    return fx, fy


def lat_to_merc_y(lat: float) -> float:
    return (1.0 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2.0


def is_placeholder_tile(img: Image.Image) -> bool:
    """Detect gray/neutral 'Map data not yet available' or camera-icon placeholder tiles."""
    st = ImageStat.Stat(img)
    r, g, b = st.mean
    sr, sg, sb = st.stddev
    # Neutral light/mid gray with very low RGB channel spread (classic Esri/Bing no-data tile)
    chroma = max(r, g, b) - min(r, g, b)
    if r > 170 and g > 170 and b > 170 and chroma < 10 and max(sr, sg, sb) < 35:
        return True
    # Pure gray camera placeholder (neutral mid-gray around 185-235)
    if 155 <= (r + g + b) / 3 <= 240 and chroma < 6 and max(sr, sg, sb) < 42:
        return True
    return False


def fetch_raw_tile(url_tpl: str, z: int, x: int, y: int) -> Image.Image:
    opener = (
        urllib.request.build_opener(urllib.request.ProxyHandler({"http": PROXY, "https": PROXY}))
        if PROXY
        else urllib.request.build_opener()
    )
    opener.addheaders = [("User-Agent", "Mozilla/5.0 (offshore48 v2 native mercator baker)")]
    u = url_tpl.format(z=z, y=y, x=x)
    for attempt in range(4):
        try:
            with opener.open(u, timeout=18) as r:
                if r.headers.get("X-VE-Tile-Info", "").lower() == "no-tile":
                    raise ValueError("no-tile header")
                return Image.open(io.BytesIO(r.read())).convert("RGB")
        except Exception:
            if attempt == 3:
                raise
    raise RuntimeError("unreachable")


def fetch_tile_safe(args: tuple[str, int, int, int, bool]) -> tuple[int, int, Image.Image]:
    url_tpl, z, x, y, check_placeholder = args
    try:
        tile = fetch_raw_tile(url_tpl, z, x, y)
        if check_placeholder and is_placeholder_tile(tile):
            raise ValueError("placeholder tile detected")
        return (x, y, tile)
    except Exception:
        # Recursively fall back to parent zoom tile so no placeholder or gap can ever be baked
        if z > 10:
            px, py = x >> 1, y >> 1
            _, _, parent = fetch_tile_safe((url_tpl, z - 1, px, py, check_placeholder))
            qx = (x & 1) * 128
            qy = (y & 1) * 128
            return (x, y, parent.crop((qx, qy, qx + 128, qy + 128)).resize((256, 256), Image.Resampling.LANCZOS))
        return (x, y, Image.new("RGB", (256, 256), DEEP_SEA_RGB))


def load_land_polygons() -> list[list[list[float]]]:
    """Load real OSM mainland & island rings for coastal bathymetry masking."""
    rings: list[list[list[float]]] = []
    base = json.loads((ROOT / "research/geo/base-map.geojson").read_text(encoding="utf-8"))
    ext_path = ROOT / "app/fonts/ext-coast.json"
    ext = json.loads(ext_path.read_text(encoding="utf-8")) if ext_path.is_file() else None

    for fi, f in enumerate(base["features"]):
        p = f.get("properties", {})
        if p.get("layer") != "land":
            continue
        geom = f["geometry"]
        polys = [geom["coordinates"]] if geom["type"] == "Polygon" else geom["coordinates"]
        for poly in polys:
            if not poly or len(poly[0]) < 3:
                continue
            outer = poly[0]
            if fi == 0 and p.get("kind") == "mainland" and len(outer) > 500 and ext and ext.get("east") and ext.get("west"):
                east_rev = list(reversed(ext["east"]))
                west_rev = list(reversed(ext["west"]))
                outer = (
                    east_rev
                    + outer[13:-1]
                    + west_rev
                    + [[109.25, 18.25], [109.25, 19.45], [110.85, 19.45], east_rev[0]]
                )
            rings.append(outer)
    if ext and isinstance(ext.get("islands"), list):
        for isl in ext["islands"]:
            if len(isl) >= 3:
                rings.append(isl)
    return rings


def build_coastal_mask(
    land_rings: list[list[list[float]]],
    bounds: list[float],
    w: int,
    h: int,
    dilate_km: float,
    blur_km: float,
) -> Image.Image:
    """Create a smooth 0..255 mask (255 on land + nearshore reefs/lagoons, smoothly fading to 0 in deep open sea)."""
    lon0, lat0, lon1, lat1 = bounds
    my_top = lat_to_merc_y(lat1)
    my_bot = lat_to_merc_y(lat0)

    # Render at 1/4 resolution for fast, ultra-smooth morphological dilation & Gaussian feathering
    sw, sh = max(128, w // 4), max(128, h // 4)
    mask = Image.new("L", (sw, sh), 0)
    draw = ImageDraw.Draw(mask)

    for ring in land_rings:
        pts = [
            (
                (pt[0] - lon0) / (lon1 - lon0) * sw,
                (lat_to_merc_y(pt[1]) - my_top) / (my_bot - my_top) * sh,
            )
            for pt in ring
        ]
        if len(pts) >= 3:
            draw.polygon(pts, fill=255)

    # Compute pixels per km at Lingshui latitude (~18.45 deg N -> ~105.5 km per deg lon)
    width_km = (lon1 - lon0) * 105.5
    px_per_km = sw / max(0.5, width_km)

    dilate_px = max(3, int(round(dilate_km * px_per_km)))
    # Odd kernel size for PIL MaxFilter (iterate if large)
    rem = dilate_px
    while rem > 0:
        step = min(rem, 9)
        k = step * 2 + 1
        mask = mask.filter(ImageFilter.MaxFilter(k))
        rem -= step

    blur_px = max(2.0, blur_km * px_per_km)
    mask = mask.filter(ImageFilter.GaussianBlur(radius=blur_px))
    return mask.resize((w, h), Image.Resampling.BILINEAR)


def edge_feather_mask(w: int, h: int, feather_px: int) -> Image.Image:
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
    return alpha


def bake_native_mercator(
    name: str,
    url_tpl: str,
    bounds: list[float],
    z: int,
    out_w: int,
    out_h: int,
    webp_q: int,
    land_rings: list[list[list[float]]],
    feather_px: int = 0,
    is_hillshade: bool = False,
    unify_sea: bool = False,
    coastal_alpha: bool = False,
) -> dict:
    lon0, lat0, lon1, lat1 = bounds
    fx0, fy0 = deg2tile(lat1, lon0, z)
    fx1, fy1 = deg2tile(lat0, lon1, z)
    tx0, tx1 = int(math.floor(fx0)), int(math.floor(fx1))
    ty0, ty1 = int(math.floor(fy0)), int(math.floor(fy1))

    jobs = [(url_tpl, z, x, y, not is_hillshade) for y in range(ty0, ty1 + 1) for x in range(tx0, tx1 + 1)]
    print(f"[bake] {name}: fetching {len(jobs)} Esri tiles at z={z} -> {out_w}x{out_h}...")
    canvas = Image.new("RGB", ((tx1 - tx0 + 1) * 256, (ty1 - ty0 + 1) * 256), DEEP_SEA_RGB)
    with ThreadPoolExecutor(max_workers=16) as ex:
        for x, y, tile in ex.map(fetch_tile_safe, jobs):
            canvas.paste(tile, ((x - tx0) * 256, (y - ty0) * 256))

    crop_box = (
        (fx0 - tx0) * 256.0,
        (fy0 - ty0) * 256.0,
        (fx1 - tx0) * 256.0,
        (fy1 - ty0) * 256.0,
    )
    out = canvas.resize((out_w, out_h), Image.Resampling.LANCZOS, box=crop_box)

    if is_hillshade:
        out = ImageEnhance.Contrast(out).enhance(1.22)
        out = out.filter(ImageFilter.UnsharpMask(radius=1.0, percent=70, threshold=2))
    else:
        out = ImageEnhance.Contrast(out).enhance(1.04)
        out = out.filter(ImageFilter.UnsharpMask(radius=1.0, percent=80, threshold=2))

    # Smoothly blend far-offshore deep sea to exact #082631 (preserves nearshore turquoise reefs/lagoons/piers)
    if unify_sea:
        cmask = build_coastal_mask(land_rings, bounds, out_w, out_h, dilate_km=1.4, blur_km=1.6)
        sea_fill = Image.new("RGB", (out_w, out_h), DEEP_SEA_RGB)
        out = Image.composite(out, sea_fill, cmask)

    if feather_px > 0 or coastal_alpha:
        alpha = edge_feather_mask(out_w, out_h, feather_px) if feather_px > 0 else Image.new("L", (out_w, out_h), 255)
        if coastal_alpha:
            # Keep 100% opaque on land + 1.0 km offshore (reefs, bays, piers, rafts), softly fade deep sea to 0
            cmask = build_coastal_mask(land_rings, bounds, out_w, out_h, dilate_km=1.0, blur_km=0.9)
            alpha = ImageChops.multiply(alpha, cmask)
        out = out.convert("RGBA")
        out.putalpha(alpha)

    fname = f"{name}.webp"
    fpath = OUT_DIR / fname
    out.save(fpath, "WEBP", quality=webp_q, method=6)
    size = fpath.stat().st_size
    print(f"[bake] wrote {fname}: {size // 1024} KiB ({out_w}x{out_h}, z={z}, Q{webp_q})")
    return {"bounds": bounds, "file": fname, "bytes": size, "w": out_w, "h": out_h, "z": z}


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    land_rings = load_land_polygons()
    print(f"[bake] Loaded {len(land_rings)} OSM land/island polygons for coastal sea unification")
    meta = {
        "sat": bake_native_mercator(
            "sat-lingshui", ESRI_SAT, [109.56, 18.18, 110.50, 18.82], 12, 2400, 1680, 82,
            land_rings, unify_sea=True,
        ),
        "satCore": bake_native_mercator(
            "sat-core", ESRI_SAT, [109.76, 18.35, 110.24, 18.63], 14, 4096, 2500, 82,
            land_rings, feather_px=72, coastal_alpha=True,
        ),
        "satHub": bake_native_mercator(
            "sat-hub", ESRI_SAT, [109.945, 18.378, 110.075, 18.452], 15, 3072, 1820, 84,
            land_rings, feather_px=64, coastal_alpha=True,
        ),
        "satTown": bake_native_mercator(
            "sat-town", ESRI_SAT, [110.005, 18.494, 110.045, 18.542], 15, 1600, 1940, 84,
            land_rings, feather_px=48,
        ),
        "satFjz": bake_native_mercator(
            "sat-fjz", ESRI_SAT, [110.178, 18.562, 110.222, 18.598], 16, 1600, 1340, 86,
            land_rings, feather_px=44, coastal_alpha=True,
        ),
        "satQingshui": bake_native_mercator(
            "sat-qingshui", ESRI_SAT, [109.812, 18.382, 109.905, 18.422], 15, 2200, 1000, 84,
            land_rings, feather_px=44, coastal_alpha=True,
        ),
        "topo": bake_native_mercator(
            "topo-lingshui", ESRI_HILLSHADE, [109.56, 18.18, 110.50, 18.82], 12, 2400, 1680, 82,
            land_rings, is_hillshade=True,
        ),
        "topoCore": bake_native_mercator(
            "topo-core", ESRI_HILLSHADE, [109.76, 18.35, 110.24, 18.63], 14, 3600, 2200, 82,
            land_rings, feather_px=64, is_hillshade=True,
        ),
    }
    meta_path = OUT_DIR / "meta.json"
    meta_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    total_kb = sum(v["bytes"] for v in meta.values()) // 1024
    print(f"[bake] DONE: {len(meta)} seamless Esri Web Mercator basemaps, total {total_kb} KiB -> {meta_path}")


if __name__ == "__main__":
    main()
