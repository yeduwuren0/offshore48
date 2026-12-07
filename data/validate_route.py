"""Validate data/route.json. Exit code 0 = every check passes.

Timeline : main chain is continuous (stops, gates, legs, nights), exactly 48 h; the alternate raft branch has the same
           start and end minute as the main branch and is continuous itself.
Hours    : arrival and the whole stay inside opening hours, before last entry; sub-activities (board hire) checked on arrival.
Legs     : mode, cost range, user-facing basis; planned minutes within the data range (no extra slack);
           non-ferry legs must not cross lagoon / reservoir / sea; a leg touching an island polygon is a ferry or cable;
           every ferry / cable leg carries a schedule status (or an explicit "to confirm").
Costs    : category sums match line items; lean and comfort tiers are recomputed here from the line items and must equal
           the stored tiers; both tiers lie inside the full range; student prices never enter either tier.
Places   : coordinates inside the base map; rafts on water, island dock on the island, everything else on land;
           approximate points carry a user-facing basis.
Sunset   : every stop that recommends watching the sunset (view_sunset) spans the sunset minute, on both branches.
Text     : no banned marketing words; no internal file names or notes in any user-facing string.
"""
import json
import os
import re
import sys

sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from geo_util import BaseMap, wet_stats, polyline_len  # noqa: E402

R = json.load(open(os.environ.get("ROUTE_JSON") or os.path.join(HERE, "route.json"), encoding="utf-8"))
BM = BaseMap()
errors, passed = [], []


def check(ok, label, detail=""):
    (passed if ok else errors).append(label + ("" if ok else " :: " + str(detail)))


def fmt(t):
    d, r = divmod(t, 1440)
    return "%s %02d:%02d" % (R["meta"]["day_labels"][d], r // 60, r % 60)


meta = R["meta"]
stops, legs, nights, alt_stops, alt_legs = R["stops"], R["legs"], R["nights"], R["alt_stops"], R["alt_legs"]
byid = {x["id"]: x for x in stops + nights + alt_stops}
legid = {l["id"]: l for l in legs + alt_legs}
CONF = {"verified", "likely", "estimate", "unverified"}
sunset = int(meta["sun"]["sunset"][:2]) * 60 + int(meta["sun"]["sunset"][3:])
sun_days = meta["sun"].get("days") or []

# ------------------------------------------------------------------ 1. span
numbered = [s for s in stops if s["kind"] == "stop"]
check(stops[0]["kind"] == "origin" and stops[-1]["kind"] == "end", "origin and end present")
check(stops[0]["arrive"] == meta["start"] == 840, "starts FRI 14:00", fmt(stops[0]["arrive"]))
check(stops[-1]["arrive"] == meta["end"] == 3720, "ends SUN 14:00", fmt(stops[-1]["arrive"]))
check(meta["end"] - meta["start"] == 2880, "total span is exactly 48 h")
check(12 <= len(numbered) <= 15, "12-15 numbered stops between origin and end", len(numbered))
check(stops[0]["poi_id"] == stops[-1]["poi_id"], "round trip returns to Li'an")


# ------------------------------------------------------------------ 2. continuity
def span(x):
    if "from" in x:
        return x["depart"], x["arrive"]
    if "start" in x:
        return x["start"], x["end"]
    return x["arrive"], x["depart"]


chain, cur, seen = [], "S00", set()
while True:
    chain.append(byid[cur])
    seen.add(cur)
    nxt = [l for l in legs if l["from"] == cur]
    if not nxt:
        break
    check(len(nxt) == 1, "single outgoing main leg from " + cur, [l["id"] for l in nxt])
    chain.append(nxt[0])
    cur = nxt[0]["to"]
    if cur in seen:
        errors.append("cycle at " + cur)
        break
check(cur == "S13", "main chain reaches the end stop", cur)
prev, ok = None, True
for x in chain:
    a, b = span(x)
    if b < a:
        ok = False
        errors.append("%s ends before it starts" % x["id"])
    if prev is not None and a != prev:
        ok = False
        errors.append("%s starts %s but the previous item ended %s" % (x["id"], fmt(a), fmt(prev)))
    prev = b
check(ok, "main timeline continuous: no gaps, no overlaps")
check(sum(span(x)[1] - span(x)[0] for x in chain) == 2880, "main items cover exactly 2880 minutes")
used = {x["id"] for x in chain}
check(used - {l["id"] for l in legs} == set(byid) - {s["id"] for s in alt_stops}, "every main stop, gate and night is in the chain", set(byid) - used)
check({l["id"] for l in legs} <= used, "every main leg is in the chain", {l["id"] for l in legs} - used)

alt_items = [legid["A01"], byid["S08a"], legid["A02"], byid["S08b"], legid["A03"]]
check({a["id"] for a in alt_items} == {x["id"] for x in alt_stops + alt_legs}, "alternate branch contains exactly its own items")
prev, ok = byid["S07"]["depart"], True
for x in alt_items:
    a, b = span(x)
    if a != prev:
        ok = False
        errors.append("alt %s starts %s but previous ended %s" % (x["id"], fmt(a), fmt(prev)))
    prev = b
check(ok, "alternate branch continuous")
check(prev == byid["S09"]["arrive"], "alternate branch ends when the main branch reaches the dessert stop", (fmt(prev), fmt(byid["S09"]["arrive"])))
check(legid["A01"]["from"] == "S07" and legid["A03"]["to"] == "S09", "alternate branch starts at S07 and rejoins at S09")
main_branch = {x["id"] for x in stops + legs if x.get("branch", {}).get("role") == "main"}
check(main_branch == {"S08", "L11", "L12"}, "main raft branch items are tagged", main_branch)
check(all(x.get("branch", {}).get("role") == "alternate" for x in alt_stops + alt_legs if x.get("branch")), "alternate items tagged alternate")


# ------------------------------------------------------------------ 3. opening hours
def open_at(h, t, inclusive_end=False):
    for d in (t // 1440, t // 1440 - 1):
        if d < 0:
            continue
        tod = t - d * 1440
        if meta["weekday_by_day"][d] in h.get("closed_weekdays", []):
            continue
        for o, c in h["intervals"]:
            if o <= tod < c or (inclusive_end and tod == c):
                return True
    return False


for s in stops + alt_stops:
    h = s["hours"]
    check(h["confidence"] in CONF, "%s hours confidence valid" % s["id"])
    check(h["confidence"] != "estimate" or bool(h.get("basis_user_zh") and h.get("basis_user_en")), "%s estimated hours have a user-facing basis in both languages" % s["id"])
    if s["kind"] in ("origin", "end"):
        continue
    check(open_at(h, s["arrive"]), "%s %s open on arrival %s" % (s["id"], s["card_title_zh"], fmt(s["arrive"])), h["display_zh"])
    check(all(open_at(h, t) for t in range(s["arrive"], s["depart"])) and open_at(h, s["depart"], True), "%s open for the whole stay until %s" % (s["id"], fmt(s["depart"])), h["display_zh"])
    if "last_entry" in h:
        check(s["arrive"] % 1440 <= h["last_entry"], "%s arrives before last entry" % s["id"], fmt(s["arrive"]))
    if "sub" in h:
        sub = h["sub"]
        check(open_at({"intervals": sub["intervals"]}, s["arrive"]), "%s %s open on arrival" % (s["id"], sub["label_zh"]))

# ------------------------------------------------------------------ 4. legs
for l in legs + alt_legs:
    c, dur = l["cost"], l["arrive"] - l["depart"]
    lo, hi = l["minutes"]
    check(l["mode"] in ("taxi", "walk", "ferry", "cable"), "%s has a known mode" % l["id"], l["mode"])
    check(isinstance(c.get("min"), (int, float)) and isinstance(c.get("max"), (int, float)) and c["min"] <= c["max"], "%s has a cost range" % l["id"], c)
    check(c.get("confidence") in CONF, "%s cost confidence valid" % l["id"])
    check(bool(c.get("basis_user_zh") and c.get("basis_user_en")), "%s cost has a user-facing basis in both languages" % l["id"])
    check(lo <= dur <= hi, "%s planned %d min within the data range [%d, %d] (no extra slack)" % (l["id"], dur, lo, hi))
    check(dur == l["planned_min"], "%s planned_min matches the clock" % l["id"])
    check(len(l.get("coords", [])) >= 2, "%s has coordinates" % l["id"])
    pts = [tuple(p) for p in l["coords"]]
    if l["mode"] in ("ferry", "cable"):
        sc = l.get("schedule")
        check(bool(sc and sc.get("status") in CONF and sc.get("zh") and sc.get("en")), "%s has a schedule status (or an explicit 'to confirm')" % l["id"], sc)
        check(polyline_len(pts) / 1000 <= 3.0, "%s water leg is short (%.1f km): no long open-sea arcs" % (l["id"], polyline_len(pts) / 1000))
    else:
        wt, wl = wet_stats(BM, pts)
        check(wt == 0, "%s (%s) does not cross lagoon, reservoir or sea" % (l["id"], l["mode"]), "%.0f m wet, longest run %.0f m" % (wt, wl))
        ends = [BM.where(*pts[0]), BM.where(*pts[-1])]
        check(not any(w.startswith("island:") for w in ends), "%s touches no island, so it is not a car/walk leg to an island" % l["id"], ends)
    if l["mode"] == "walk" and polyline_len(pts) < 50:
        pr = [byid[l["from"]]["coord"]["precision"], byid[l["to"]]["coord"]["precision"]]
        check(all(p in ("town", "area", "approx", "street") for p in pr), "%s very short walk only between imprecise points" % l["id"], pr)
# the island rule in the other direction: legs that start or end inside an island polygon must be ferries/cables
for l in legs + alt_legs:
    for key in ("from", "to"):
        n = byid[l[key]]
        w = n["coord"]["wgs84"]
        if BM.where(w["lng"], w["lat"]).startswith("island:"):
            check(l["mode"] in ("ferry", "cable"), "%s has an end inside an island polygon (%s) and so is a ferry or cable" % (l["id"], n["id"]), l["mode"])

# ------------------------------------------------------------------ 5. costs, recomputed independently
cats = ("transport", "food", "tickets", "lodging")
items = []
for l in legs:
    c = l["cost"]
    if c["max"] > 0 or c["min"] > 0:
        items.append(("transport", c["min"], c["max"], False))
for s in stops:
    for c in s["costs"]:
        items.append((c["category"], c["min"], c["max"], bool(c.get("optional") or c.get("water"))))
        check(c["confidence"] in CONF and bool(c.get("basis_user_zh") and c.get("basis_user_en")), "%s cost '%s' has confidence and a user-facing basis in both languages" % (s["id"], c["label_zh"]))
        if c.get("student_save"):
            check(c["min"] >= 100, "%s ticket line uses the adult public price, never the student price" % s["id"], c["min"])
for n in nights:
    items.append(("lodging", n["cost"]["min"], n["cost"]["max"], False))
lean = {k: 0 for k in cats}
comf = {k: 0 for k in cats}
for cat, mn, mx, opt in items:
    lean[cat] += 0 if opt else mn
    comf[cat] += mx
T = meta["tiers"]
check(T["lean"]["by_cat"] == lean, "lean tier recomputed from line items matches", (T["lean"]["by_cat"], lean))
check(T["comfort"]["by_cat"] == comf, "comfort tier recomputed from line items matches", (T["comfort"]["by_cat"], comf))
check(T["lean"]["total"] == sum(lean.values()) and T["comfort"]["total"] == sum(comf.values()), "tier totals match the recomputation")
tot = R["cost_summary"]["total"]
check(tot["min"] <= T["lean"]["total"] <= T["comfort"]["total"] <= tot["max"], "both tiers lie inside the full range %d-%d" % (tot["min"], tot["max"]), (T["lean"]["total"], T["comfort"]["total"]))
check([tot["min"], tot["max"]] == [T["lean"]["total"], T["comfort"]["total"]], "the full range is lean..comfort, recomputed")
cs = R["cost_summary"]["categories"]
for k in cats:
    check([cs[k]["min"], cs[k]["max"]] == [lean[k], comf[k]], "cost summary '%s' matches line items" % k, (cs[k]["min"], cs[k]["max"], lean[k], comf[k]))
check(len(nights) == 2, "two nights of lodging priced")
check("合住" in T["formula_zh"] and "均摊" in T["formula_zh"] and "shared" in T["formula_en"] and "split" in T["formula_en"], "tier formula says 'two travellers: cabs split, rooms shared' in both languages")
check("学生" in T["student_note_zh"] and "student" in T["student_note_en"] and "不计入" in T["student_note_zh"], "student discount listed separately and not counted")
for n in nights:
    check(bool(n["cost"].get("basis_user_zh") and n["cost"].get("basis_user_en") and n["tier_zh"] and n["tier_en"]), "%s lodging has user-facing tier and basis" % n["id"])

# ------------------------------------------------------------------ 6. places
bb = BM.bbox
for x in stops + nights + alt_stops:
    co, w = x["coord"], x["coord"]["wgs84"]
    check(co["precision"] in ("exact", "street", "area", "town", "approx") and bool(co.get("basis_user_zh") and co.get("basis_user_en")), "%s coord precision + user-facing basis" % x["id"])
    check(bb[0] <= w["lng"] <= bb[2] and bb[1] <= w["lat"] <= bb[3], "%s inside the base-map bbox" % x["id"])
    check("gcj02" in co and abs(co["gcj02"]["lng"] - w["lng"]) < 0.01, "%s has a GCJ-02 pair" % x["id"])
    where = BM.where(w["lng"], w["lat"])
    if x.get("poi_id") == "tanka-floating-village":
        check(where.startswith("bay:"), "%s rafts sit on the lagoon water" % x["id"], where)
    elif x["id"] == "S06":
        check(where.startswith("island:"), "%s Fenjiezhou point is on the island" % x["id"], where)
    else:
        check(where == "land", "%s is on land" % x["id"], where)
pier = byid["G1"]["coord"]
check(pier["precision"] == "approx" and "source_wgs84" in pier, "Niuling pier is marked approximate and keeps the published coordinate")
check(BM.where(pier["source_wgs84"]["lng"], pier["source_wgs84"]["lat"]) == "sea", "the published pier point really is open water on the base map (the reason it was moved)")
check(BM.where(pier["wgs84"]["lng"], pier["wgs84"]["lat"]) == "land", "the drawn pier anchor is on the mainland")

# ------------------------------------------------------------------ 7. themes and sunset
themes = {t for s in stops for t in s["themes"]}
for t in ("sea", "food", "tanka", "li", "sunset", "night_market", "breakfast"):
    check(t in themes, "theme '%s' covered" % t)
for s in stops + alt_stops:
    if s.get("view_sunset"):
        day = s["arrive"] // 1440
        a = s["arrive"] % 1440
        d = s["depart"] - day * 1440
        ss = int(sun_days[day]["sunset"][:2]) * 60 + int(sun_days[day]["sunset"][3:])
        check(a <= ss <= d, "%s recommends the sunset and spans %s (%s-%s)" % (s["id"], sun_days[day]["sunset"], fmt(s["arrive"]), fmt(s["depart"])))
check({0, 1} <= {s["arrive"] // 1440 for s in stops if s.get("view_sunset")}, "a sunset stop on Friday and on Saturday")
check(all(s["arrive"] % 1440 >= 17 * 60 + 30 for s in stops + alt_stops if "night_market" in s["themes"]), "night markets are visited after about 17:30")
check(len(sun_days) == 3 and all(d.get("sunrise") and d.get("sunset") for d in sun_days), "sunrise and sunset are given for each of the three days")
check(meta["sun"].get("approx") is False and meta["sun"].get("confidence") == "verified" and len(meta["sun"].get("sources") or []) >= 1,
      "sun times are verified, not approximate, and carry a source")
check(meta["sun"]["sunrise"] == sun_days[0]["sunrise"] and meta["sun"]["sunset"] == sun_days[0]["sunset"], "the headline sun times are Friday's")

# ------------------------------------------------------------------ 8. user-facing text lint
SKIP = {"basis_dev", "dev", "title_dev", "url", "poi_id", "id", "ref", "refs", "from", "to", "leg", "kind", "mode", "category", "themes", "unit", "tier", "rule", "geom", "coords",
        "source_wgs84", "wgs84", "gcj02", "coordinate_system", "time_unit", "currency", "license_note", "checked_at", "accessed", "branch", "weekday_by_day", "day_labels",
        "status", "precision", "confidence", "no", "by_cat", "intervals", "closed_weekdays", "geom_kind", "role", "conf", "cat", "value", "impact", "by_kind", "sub"}
INTERNAL = re.compile(r"\.json|\.py\b|research/|data/|pois|R[12]\b|OSM way|OSM node|verify-checklist|merged\.pkl|\bmid\b|\bbudget\b", re.I)
BANNED = ["打卡", "宝藏", "天花板", "绝美", "诗与远方", "hidden gem", "must-visit", "must visit", "breathtaking"]
bad, banned_hits, scanned = [], [], [0]


def scan(o, path):
    if isinstance(o, dict):
        for k, v in o.items():
            if k not in SKIP:
                scan(v, path + "." + k)
    elif isinstance(o, list):
        for i, v in enumerate(o):
            scan(v, "%s[%d]" % (path, i))
    elif isinstance(o, str):
        scanned[0] += 1
        if INTERNAL.search(o):
            bad.append((path, o[:60]))
        for w in BANNED:
            if w.lower() in o.lower():
                banned_hits.append((path, w))


for key in ("stops", "legs", "alt_stops", "alt_legs", "nights", "verify_checklist", "cost_summary"):
    scan(R[key], key)
scan({k: v for k, v in meta.items() if k in ("subtitle_zh", "subtitle_en", "party_note_zh", "party_note_en", "reference_weekend", "sun")}, "meta")
scan(T, "meta.tiers")
scan(meta["verify"], "meta.verify")
check(not bad, "no internal file names or notes in any user-facing string (%d strings scanned)" % scanned[0], bad[:6])
check(not banned_hits, "no banned marketing words", banned_hits[:5])
for s in stops + alt_stops:
    check(len(s["card_title_zh"]) <= 10 and len(s["card_title_en"]) <= 22, "%s card titles short enough" % s["id"], (s["card_title_zh"], s["card_title_en"]))
    check("蛋家" not in json.dumps(s, ensure_ascii=False), "%s has no mis-written 蛋家" % s["id"])

# ------------------------------------------------------------------ 9. verification counts and the checklist
order = {"high": 0, "medium": 1, "low": 2}
vc = R["verify_checklist"]
check(all(order[a["impact"]] <= order[b["impact"]] for a, b in zip(vc, vc[1:])), "checklist sorted by impact")
check(all(c.get("channel_zh") and c.get("channel_en") and c.get("our_estimate_zh") and c.get("our_estimate_en") for c in vc), "every checklist item has a channel and our estimate in both languages")
missing = [r for c in vc for r in c["refs"] if r not in byid and r not in legid]
check(not missing, "every checklist ref exists", missing)
check(all(c.get("leg") in legid for c in vc if c.get("leg")), "every checklist leg link exists")
c02 = [c for c in vc if "回程" in c["item_zh"] and "渔排" in c["item_zh"]]
check(len(c02) == 1 and c02[0]["impact"] == "high" and c02[0].get("when_zh") and c02[0].get("when_en") and c02[0].get("leg") in ("L11", "L12"),
      "raft-return item is high impact, jumps to its leg, and says when to switch to the shore plan")
check(not any("92" in c["item_zh"] for c in vc), "the night-bus item (not part of this plan) is not in the checklist")
# the checklist tells the reader what time to ask for; it has to be the time the leg actually leaves
_l12 = next((l for l in legs + alt_legs if l["id"] == "L12"), None)
if c02 and _l12:
    check(_l12["depart_label"].split()[-1] in c02[0]["our_estimate_zh"],
          "the raft-return item quotes the same return time as leg L12 (%s)" % _l12["depart_label"])
facts = []
for s in stops:
    if s["kind"] == "stop":
        facts.append(s["hours"]["confidence"])
        facts += [c["confidence"] for c in s["costs"]]
for x in stops + nights:
    facts.append(x["coord"]["confidence"])
facts += [l["cost"]["confidence"] for l in legs if l["mode"] != "walk"]
facts += [n["cost"]["confidence"] for n in nights]
firm = sum(1 for f in facts if f in ("verified", "likely"))
V = meta["verify"]
check((V["total"], V["firm"], V["open"]) == (len(facts), firm, len(facts) - firm), "verification counts recomputed: %d sourced, %d to confirm, of %d" % (firm, len(facts) - firm, len(facts)), (V["firm"], V["open"], V["total"]))
check(len(vc) >= 12, "the checklist covers the open items (%d entries)" % len(vc))

print("PASS %d checks" % len(passed) if not errors else "FAIL %d of %d checks" % (len(errors), len(passed) + len(errors)))
for e in errors:
    print("  x", e)
print("route: %d numbered stops + origin/end, %d gates, %d main legs, %d alternate stops, %d nights, %s -> %s" % (
    len(numbered), len([s for s in stops if s["kind"] == "gate"]), len(legs), len(alt_stops), len(nights), fmt(meta["start"]), fmt(meta["end"])))
print("per person: full range CNY %d-%d | lean %d | comfort %d | " % (tot["min"], tot["max"], T["lean"]["total"], T["comfort"]["total"]) + ", ".join("%s %d-%d" % (k, lean[k], comf[k]) for k in cats))
print("route items: %d sourced / %d to confirm (of %d)" % (V["firm"], V["open"], V["total"]))
sys.exit(1 if errors else 0)
