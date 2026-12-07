# Build evidence crops for the cross-browser report (Chrome | other engine | diff).
# Run after shoot-cr.js, shoot-wk.js, shoot-ff.js on the same dist build.
import os
from PIL import Image, ImageChops

P = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "shots")
JOBS = [
    # name, file, crop box (x0,y0,x1,y1), zoom
    ("next", "12-dock-full-mob.png", (560, 0, 780, 120), 3),      # mobile footer right edge
    ("chk", "06-check-mob.png", (150, 1095, 400, 1165), 3),       # native checkbox
    ("close", "06-check-mob.png", (660, 15, 760, 115), 3),        # focus ring on sheet close
    ("cite", "12-dock-full-mob.png", (20, 1430, 760, 1630), 1),   # citation line breaking
    ("stats", "07-en-mob.png", (0, 0, 400, 110), 2),              # header in EN mode
]
for name, fn, box, zoom in JOBS:
    a = Image.open(os.path.join(P, "cr", fn)).convert("RGB")
    b = Image.open(os.path.join(P, "wk", fn)).convert("RGB")
    c = Image.open(os.path.join(P, "ff", fn)).convert("RGB")
    ca, cb, cc = a.crop(box), b.crop(box), c.crop(box)
    d1, d2 = ImageChops.difference(ca, cb), ImageChops.difference(ca, cc)
    w, h = ca.size
    out = Image.new("RGB", (w * 3 + 20, h * 2 + 10), "white")
    out.paste(ca, (0, 0)); out.paste(cb, (w + 10, 0)); out.paste(d1, (w * 2 + 20, 0))
    out.paste(ca, (0, h + 10)); out.paste(cc, (w + 10, h + 10)); out.paste(d2, (w * 2 + 20, h + 10))
    if zoom != 1:
        out = out.resize((out.width * zoom, out.height * zoom), Image.NEAREST)
    out.save(os.path.join(P, "crops", f"{name}.png"))
    print("crops/" + name + ".png")
