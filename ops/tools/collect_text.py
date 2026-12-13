"""Collect user-facing strings (route data + UI source) into review/proof-input.txt for proofreading."""
import glob
import json
import re

SEP = chr(92)
SLASH = "/"
KEY = re.compile(r"(_zh|_en)$|^display_|^roommate|^culture_tag$")
TX = re.compile(r"tx\(\s*\[\s*(['\"`])((?:(?!\1).)*)\1\s*,\s*(['\"`])((?:(?!\3).)*)\3")
found = []


def walk(o, path):
    if isinstance(o, dict):
        for k, v in o.items():
            if k not in ("basis_dev", "sources"):
                walk(v, path + SLASH + k)
    elif isinstance(o, list):
        for i, v in enumerate(o):
            walk(v, path + "[%d]" % i)
    elif isinstance(o, str) and len(o) > 1:
        last = path.split(SLASH)[-1].split("[")[0]
        if KEY.search(last):
            found.append(("route.json" + path, o))


route = json.load(open("data/route.json", encoding="utf-8"))
walk(route, "")
n_route = len(found)

files = sorted(glob.glob("app/src/js/*.js")) + ["app/src/index.html"]
for f in files:
    text = open(f, encoding="utf-8").read()
    name = f.replace(SEP, SLASH)
    for m in TX.finditer(text):
        line = text.count(chr(10), 0, m.start()) + 1
        found.append((name + ":%d zh" % line, m.group(2)))
        found.append((name + ":%d en" % line, m.group(4)))

seen = set()
lines = []
for loc, t in found:
    key = t.strip()
    if key in seen:
        continue
    seen.add(key)
    lines.append(loc + chr(9) + t.replace(chr(10), " "))

open("review/proof-input.txt", "w", encoding="utf-8").write(chr(10).join(lines))
print("route strings", n_route, "| js strings", len(found) - n_route, "| unique lines", len(lines))
