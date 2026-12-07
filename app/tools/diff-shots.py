# Compare Chrome baseline screenshots with WebKit / Firefox renders.
# Reports global mean abs diff and the worst 32x32 block, so engine-level text
# rasterisation differences are separated from structural (layout/SVG) ones.
import json
import os
from PIL import Image, ImageChops, ImageStat

APP = r"C:\Users\admin\offshore48\app"
SHOTS = os.path.join(APP, "shots")
PAIRS = [("wk", os.path.join(SHOTS, "wk")), ("ff", os.path.join(SHOTS, "ff"))]
BASE = os.path.join(SHOTS, "cr")
names = sorted(f for f in os.listdir(BASE) if f.endswith(".png") and "-" in f)
result = {}
for tag, d in PAIRS:
    rows = []
    for n in names:
        a = os.path.join(BASE, n)
        b = os.path.join(d, n)
        if not os.path.exists(b):
            continue
        im1 = Image.open(a).convert("RGB")
        im2 = Image.open(b).convert("RGB")
        if im1.size != im2.size:
            rows.append({"name": n, "size_mismatch": [im1.size, im2.size]})
            continue
        diff = ImageChops.difference(im1, im2)
        st = ImageStat.Stat(diff)
        mean = sum(st.mean) / 3 / 255 * 100
        # worst 32 px block (structural shift detector)
        g = diff.convert("L")
        w, h = g.size
        bs = 32
        worst = 0
        wb = (0, 0)
        for y in range(0, h - bs + 1, bs):
            for x in range(0, w - bs + 1, bs):
                s = ImageStat.Stat(g.crop((x, y, x + bs, y + bs))).mean[0]
                if s > worst:
                    worst, wb = s, (x, y)
        # share of pixels differing by more than 24/255
        hist = diff.convert("L").histogram()
        total = w * h
        over = sum(hist[25:]) / total * 100
        rows.append({"name": n, "mean_pct": round(mean, 2), "pixels_over_24_pct": round(over, 2),
                     "worst_block_mean": round(worst, 1), "worst_block_xy": wb})
    result[tag] = rows

with open(os.path.join(SHOTS, "pixel-diff.json"), "w", encoding="utf-8") as f:
    json.dump(result, f, ensure_ascii=False, indent=2)
for tag in result:
    print(f"== {tag} ==")
    for r in result[tag]:
        if "size_mismatch" in r:
            print(r["name"], "SIZE MISMATCH", r["size_mismatch"])
        else:
            print(f'{r["name"]:24s} mean={r["mean_pct"]:5.2f}%  >24={r["pixels_over_24_pct"]:5.2f}%  worst32={r["worst_block_mean"]:5.1f} @{r["worst_block_xy"]}')
