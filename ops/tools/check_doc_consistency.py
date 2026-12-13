"""Verify doc key figures, photo metadata schema, and verification freshness against build-stats.json."""
from datetime import date
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[2]
STATS_PATH = ROOT / "app/dist/build-stats.json"
MANIFEST_PATH = ROOT / "research/photos/manifest.json"
CAPTIONS_PATH = ROOT / "app/photo-captions.json"
ROUTE_PATH = ROOT / "data/route.json"
PH_BANNED = {"lagoon-1", "fjz-3", "regional-1"}


def check_photos_and_route(stats):
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    captions = json.loads(CAPTIONS_PATH.read_text(encoding="utf-8"))
    route = json.loads(ROUTE_PATH.read_text(encoding="utf-8"))
    by_id = {m["id"]: m for m in manifest}
    used = set()
    for sid, items in captions.get("stops", {}).items():
        if not isinstance(items, list):
            raise AssertionError(f"photo-captions.json stops[{sid}] must be a list")
        for c in items:
            pid = c.get("id")
            if pid not in by_id:
                raise AssertionError(f"photo {pid} missing from manifest.json")
            if pid in PH_BANNED:
                raise AssertionError(f"banned photo referenced: {pid}")
            if pid in used:
                raise AssertionError(f"duplicate photo id: {pid}")
            used.add(pid)
            m = by_id[pid]
            for req in ("file_web", "web_px", "author", "license", "license_url", "source_url"):
                if not m.get(req):
                    raise AssertionError(f"manifest[{pid}] missing required field {req}")
            web_file = ROOT / "research/photos" / m["file_web"]
            if not web_file.is_file():
                raise AssertionError(f"missing web photo file: {web_file}")
    assert len(used) == stats["classic"]["photos_count"], (
        f"photo count mismatch: captions={len(used)} vs stats={stats['classic']['photos_count']}"
    )

    # Check data freshness against reference weekend
    checked_at = route["meta"].get("checked_at", "")
    ref_fri = route["meta"]["reference_weekend"]["fri"]
    if checked_at and ref_fri:
        delta_days = (date.fromisoformat(ref_fri) - date.fromisoformat(checked_at)).days
        if delta_days > 45:
            print(f"WARN: route checked_at ({checked_at}) is {delta_days} days before {ref_fri}; re-verify schedules.")


def check_docs(stats):
    cl = stats["classic"]
    tot_min = cl["budget_pp"]["total"]["min"]
    tot_max = cl["budget_pp"]["total"]["max"]
    v_total = cl["verify"]["total"]
    v_firm = cl["verify"]["firm"]
    v_open = cl["verify"]["open"]
    v_groups = cl["verify_checklist_count"]
    ph_count = cl["photos_count"]

    budget_pat = re.compile(rf"¥\s*{tot_min}\s*[–—-]\s*{tot_max:,}".replace(",", ",?"))
    targets = [
        ("README.md", True, True, True),
        ("HANDOFF.md", True, True, False),
        ("finals/使用说明.md", False, False, False),
        ("finals/02_讲稿/逐页讲稿.md", False, False, False),
    ]
    errors = []
    for rel, need_budget, need_verify, need_photos in targets:
        p = ROOT / rel
        if not p.is_file():
            continue
        txt = p.read_text(encoding="utf-8-sig")
        if need_budget and not budget_pat.search(txt):
            errors.append(f"{rel}: expected classic budget ¥{tot_min}–{tot_max:,}")
        if need_verify:
            for num, label in ((v_total, "total fields"), (v_firm, "sourced fields"), (v_open, "open fields")):
                if str(num) not in txt:
                    errors.append(f"{rel}: missing verify count {num} ({label})")
        if need_photos and str(ph_count) not in txt:
            errors.append(f"{rel}: missing photo count {ph_count}")
        # Guard against stale budget numbers near ¥803 (if classic min changed)
        for m in re.finditer(r"经典[^。\n]{0,40}?¥(\d{3,4})[–—-](\d,?\d{3})", txt):
            lo, hi = int(m.group(1)), int(m.group(2).replace(",", ""))
            if (lo, hi) != (tot_min, tot_max):
                errors.append(f"{rel}: classic budget ¥{lo}–{hi} differs from build-stats ¥{tot_min}–{tot_max}")
    if v_groups != 15:
        errors.append(f"Unexpected verify_checklist_count={v_groups}")
    if errors:
        raise AssertionError("Doc consistency errors:\n  - " + "\n  - ".join(errors))


def main():
    if not STATS_PATH.is_file():
        print("ERROR: app/dist/build-stats.json not found. Run `node app/build.js` first.", file=sys.stderr)
        sys.exit(1)
    stats = json.loads(STATS_PATH.read_text(encoding="utf-8"))
    check_photos_and_route(stats)
    check_docs(stats)
    b = stats["bytes"]
    cl = stats["classic"]
    print(
        f"PASS doc & metadata consistency | bundle {b['total']:,}/{b['limit']:,} B "
        f"(headroom {b['headroom']//1024} KiB) | classic ¥{cl['budget_pp']['total']['min']}–{cl['budget_pp']['total']['max']:,} "
        f"| verify {cl['verify']['firm']}/{cl['verify']['open']}/{cl['verify']['total']} | photos {cl['photos_count']}"
    )


if __name__ == "__main__":
    main()
