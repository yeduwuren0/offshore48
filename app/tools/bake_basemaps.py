"""Download and stitch real Bing Aerial & Esri World Topo tiles offline,
reprojected from Web Mercator to equirectangular (lng, lat) to match 1-core.js."""
import json, math, io, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / 'fonts'
PROXY = os.environ.get('HTTPS_PROXY') or os.environ.get('HTTP_PROXY') or ''

def to_quad(x, y, z):
    q = ''
    for i in range(z, 0, -1):
        d = 0
        m = 1 << (i - 1)
        if x & m: d += 1
        if y & m: d += 2
        q += str(d)
    return q

def deg2tile(lat, lon, z):
    n = 2 ** z
    fx = (lon + 180.0) / 360.0 * n
    fy = (1.0 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2.0 * n
    return fx, fy

def fetch_tile(args):
    url, z, x, y = args
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({'http': PROXY, 'https': PROXY})) if PROXY else urllib.request.build_opener()
    opener.addheaders = [('User-Agent', 'Mozilla/5.0 (offshore48 map baker)')]
    u = url.format(z=z, y=y, x=x, qk=to_quad(x, y, z), srv=(x + y) & 3)
    for attempt in range(3):
        try:
            with opener.open(u, timeout=15) as r:
                return (x, y, Image.open(io.BytesIO(r.read())).convert('RGB'))
        except Exception:
            if attempt == 2:
                raise

def bake_layer(name, url_tpl, bounds, z, out_w, out_h, webp_q, feather_px=0):
    lon0, lat0, lon1, lat1 = bounds
    fx0, fy0 = deg2tile(lat1, lon0, z)  # north-west
    fx1, fy1 = deg2tile(lat0, lon1, z)  # south-east
    tx0, tx1 = int(math.floor(fx0)), int(math.floor(fx1))
    ty0, ty1 = int(math.floor(fy0)), int(math.floor(fy1))

    jobs = [(url_tpl, z, x, y) for y in range(ty0, ty1 + 1) for x in range(tx0, tx1 + 1)]
    print(f'{name}: fetching {len(jobs)} tiles at z={z} ({tx0}..{tx1}, {ty0}..{ty1})...')
    canvas = Image.new('RGB', ((tx1 - tx0 + 1) * 256, (ty1 - ty0 + 1) * 256))
    with ThreadPoolExecutor(max_workers=16) as ex:
        for x, y, tile in ex.map(fetch_tile, jobs):
            canvas.paste(tile, ((x - tx0) * 256, (y - ty0) * 256))

    # Reproject from Web Mercator to linear equirectangular (lon0..lon1, lat1..lat0) via vertical strips
    sx0 = (fx0 - tx0) * 256.0
    sx1 = (fx1 - tx0) * 256.0
    strips = 24
    mesh = []
    for k in range(strips):
        dy0 = int(round(k * out_h / strips))
        dy1 = int(round((k + 1) * out_h / strips))
        la_top = lat1 - (dy0 / out_h) * (lat1 - lat0)
        la_bot = lat1 - (dy1 / out_h) * (lat1 - lat0)
        _, ry0 = deg2tile(la_top, lon0, z)
        _, ry1 = deg2tile(la_bot, lon0, z)
        sy0 = (ry0 - ty0) * 256.0
        sy1 = (ry1 - ty0) * 256.0
        mesh.append(((0, dy0, out_w, dy1), (sx0, sy0, sx0, sy1, sx1, sy1, sx1, sy0)))

    out_img = canvas.transform((out_w, out_h), Image.Transform.MESH, mesh, Image.Resampling.BILINEAR)
    if feather_px > 0:
        out_img = out_img.convert('RGBA')
        alpha = Image.new('L', (out_w, out_h), 255)
        ax = [int(round(255 * 0.5 * (1 - math.cos(math.pi * min(x, out_w - 1 - x) / feather_px)))) if min(x, out_w - 1 - x) < feather_px else 255 for x in range(out_w)]
        ay = [int(round(255 * 0.5 * (1 - math.cos(math.pi * min(y, out_h - 1 - y) / feather_px)))) if min(y, out_h - 1 - y) < feather_px else 255 for y in range(out_h)]
        px = bytearray(out_w * out_h)
        idx = 0
        for y in range(out_h):
            vy = ay[y]
            for x in range(out_w):
                px[idx] = (ax[x] * vy) // 255
                idx += 1
        alpha.frombytes(bytes(px))
        out_img.putalpha(alpha)

    fname = f'{name}.webp'
    fpath = OUT_DIR / fname
    out_img.save(fpath, 'WEBP', quality=webp_q, method=6)
    kb = os.path.getsize(fpath) // 1024
    print(f'wrote {fpath} ({kb} KB, {out_w}x{out_h})')
    return {'bounds': bounds, 'file': fname}

if __name__ == '__main__':
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    meta_path = OUT_DIR / 'basemaps.json'
    existing = json.loads(meta_path.read_text(encoding='utf-8')) if meta_path.exists() else {}
    BING_SAT  = 'https://ecn.t{srv}.tiles.virtualearth.net/tiles/a{qk}.jpeg?g=14326'
    ESRI_TOPO = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}'
    re_topo = '--all' in sys.argv or not (OUT_DIR / 'topo-lingshui.webp').exists() or 'topo' not in existing or 'topoCore' not in existing
    meta = {
        'sat':     bake_layer('sat-lingshui', BING_SAT, [109.52, 18.14, 110.58, 18.86],    12, 2048, 1440, 76),
        'satCore': bake_layer('sat-core',     BING_SAT, [109.85, 18.35, 110.26, 18.63],    13, 2048, 1440, 76, feather_px=56),
        'satHub':  bake_layer('sat-hub',      BING_SAT, [109.955, 18.388, 110.048, 18.436], 15, 1536, 840, 78, feather_px=48),
        'satTown': bake_layer('sat-town',     BING_SAT, [110.012, 18.496, 110.044, 18.522], 15, 768, 640, 78, feather_px=36),
        'topo':     bake_layer('topo-lingshui', ESRI_TOPO, [109.52, 18.14, 110.58, 18.86], 12, 2048, 1440, 74) if re_topo else existing['topo'],
        'topoCore': bake_layer('topo-core',     ESRI_TOPO, [109.85, 18.35, 110.23, 18.61], 14, 2048, 1440, 74, feather_px=56) if re_topo else existing['topoCore'],
    }
    meta_path.write_text(json.dumps(meta, indent=2), encoding='utf-8')
    print('done ->', meta_path)
