"""Build data/route.json for 离岸48小时 · Offshore 48 Hours (v2).

    python data/build_route.py && python data/validate_route.py

Inputs (read-only): research/*.json, research/geo/*, the OSM tile cache.  Itinerary text lives in content_*.py,
named places in anchors.py.  Every time is minutes since FRI 00:00 of the reference weekend (FRI 2026-12-18);
FRI 14:00 = 840, SUN 14:00 = 3720.

User-facing explanations are stored in basis_user_zh / basis_user_en (and *_zh / *_en text fields).
Developer provenance (file names, row references) is stored in basis_dev / dev and is never rendered.
"""
import json
import os

from bcommon import *  # noqa: F401,F403
import content
from content import at, walk, adv
import content_fri
import content_sat
import content_sun

VCHECK = load("verify-checklist.json")["items"]

fst, flg = content_fri.friday()
sst, slg, ast, alg, dessert = content_sat.saturday()
n1, n2 = content_sun.nights()
at(1, "20:15")
# the dessert shop ends at the same minute on both branches (main_end + 40); walk to bed
dessert_end = dessert["depart"]
to_n2 = walk("L13", "S09", "N2", "xincun_town", "xincun_town", 5, 10, n2["start"] - dessert_end)
to_n2["depart"], to_n2["arrive"] = dessert_end, n2["start"]
to_n2["depart_label"], to_n2["arrive_label"], to_n2["planned_min"] = fmt(dessert_end), fmt(n2["start"]), n2["start"] - dessert_end
to_n2["bz"] = None
sun_st, sun_lg = content_sun.sunday()

stops = fst + sst + [dessert] + sun_st
legs = flg + slg + [to_n2] + sun_lg
alt_stops, alt_legs = ast, alg
nights = [n1, n2]
BY = {x["id"]: x for x in stops + nights + alt_stops}

# ---- numbering: origin and end are "00"; numbered stops follow route order; gates carry no number
n = 0
for s in stops:
    if s["kind"] == "origin" or s["kind"] == "end":
        s["no"] = "00"
    elif s["kind"] == "stop":
        n += 1
        s["no"] = "%02d" % n
    else:
        s["no"] = None
for s in alt_stops:
    s["no"] = {"S08a": "8a", "S08b": "8b"}[s["id"]]


# ---- geometry for legs that were declared with anchor keys: fill km and (for the ferry legs) straight coordinates
def round_coords(c):
    return [[round(p[0], 5), round(p[1], 5)] for p in c]


for l in legs + alt_legs:
    l["coords"] = round_coords(l["coords"])

# ---- cost tiers ----------------------------------------------------------------------------------------------
CATS = [("transport", "交通", "Transport"), ("food", "餐饮", "Food"), ("tickets", "门票与体验", "Tickets & activities"), ("lodging", "住宿（两晚）", "Lodging (2 nights)")]
ids_main = {x["id"] for x in stops + nights}


def line_items():
    """Every priced line on the main route: (category, ref, label_zh, label_en, cost dict)."""
    out = []
    for l in legs:
        c = l["cost"]
        if c["max"] > 0 or c["min"] > 0:
            out.append(("transport", l["id"], "%s · %s→%s" % (l["mode_zh"], l["from"], l["to"]), l["mode_en"], dict(c, optional=False)))
    for s in stops:
        for c in s["costs"]:
            out.append((c["category"], s["id"], "%s · %s" % (s["card_title_zh"], c["label_zh"]), "%s · %s" % (s["card_title_en"], c["label_en"]), c))
    for nn in nights:
        out.append(("lodging", nn["id"], nn["name_zh"], nn["name_en"], dict(nn["cost"], optional=False)))
    return out


ITEMS = line_items()

# Tier rules (see README in the report):
#   lean    : each non-optional line at its LOW public figure; optional lines and water activities excluded;
#             tickets at the adult public price (student discount never counted); lodging at the lowest *walkable named* sample.
#   comfort : each line at its HIGH figure; optional lines included (incl. paddle board).
#   full span (min..max): the minimum is the lean tier, the maximum is the comfort tier. Both are shown.
def tier(kind):
    t = {k[0]: 0 for k in CATS}
    rows = []
    for cat, ref, zh, en, c in ITEMS:
        if kind == "lean":
            v = 0 if (c.get("optional") or c.get("water")) else c["min"]
        else:
            v = c["max"]
        t[cat] += v
        rows.append({"cat": cat, "ref": ref, "zh": zh, "en": en, "value": v, "conf": c["confidence"]})
    return t, rows


lean_t, lean_rows = tier("lean")
comf_t, comf_rows = tier("comfort")
lean_total, comf_total = sum(lean_t.values()), sum(comf_t.values())

summary = {k: {"label_zh": zh, "label_en": en, "min": 0, "max": 0, "items": []} for k, zh, en in CATS}
for cat, ref, zh, en, c in ITEMS:
    summary[cat]["min"] += 0 if (c.get("optional") or c.get("water")) else c["min"]
    summary[cat]["max"] += c["max"]
    summary[cat]["items"].append({"ref": ref, "label_zh": zh, "label_en": en, "min": c["min"], "max": c["max"], "confidence": c["confidence"],
                                  "optional": bool(c.get("optional") or c.get("water"))})
total = {"min": sum(v["min"] for v in summary.values()), "max": sum(v["max"] for v in summary.values())}
assert total["min"] == lean_total and total["max"] == comf_total, (total, lean_total, comf_total)

student_saves = [(s["id"], s["card_title_zh"], c["student_save"]) for s in stops for c in s["costs"] if c.get("student_save")]
save_lo = sum(x[2]["min"] for x in student_saves)
save_hi = sum(x[2]["max"] for x in student_saves)

formula_zh = ("轻装档取各项低端价和成人公开票价，不含可选项和水上项目。舒适档取各项高端价，含桨板等体验。"
              "住宿按具名样本估算，订前请核实房价和步行距离。两人同行，车费均摊、住宿合住。")
formula_en = ("Lean uses low-end prices and published adult fares, excluding optional and water activities. Comfort uses high-end prices and includes activities such as paddleboarding. "
              "Lodging estimates use named properties. Confirm rates and walking distances before booking. For two travellers, cab fares are split and rooms are shared.")
tiers = {
    "lean": {"label_zh": "轻装", "label_en": "Lean", "total": lean_total, "by_cat": lean_t, "rows": lean_rows},
    "comfort": {"label_zh": "舒适", "label_en": "Comfort", "total": comf_total, "by_cat": comf_t, "rows": comf_rows},
    "formula_zh": formula_zh, "formula_en": formula_en,
    "student_note_zh": "若两站优惠都适用，按公开票价估算共省约 ¥%d–%d；猴岛官网产品页列学生优惠价 ¥120，相对成人参考价 ¥154 少 ¥34（非窗口确认价）。外国学生证资格待核，优惠不计入两档费用。" % (save_lo, save_hi),
    "student_note_en": "If eligible at both parks, estimated savings based on public prices are ¥%d–%d. The Monkey Island official product page lists a ¥120 student fare, ¥34 below the ¥154 adult reference (not a confirmed counter fare). Foreign student-card eligibility is unverified; discounts are not counted in either cost tier." % (save_lo, save_hi),
    "student_saves": [{"ref": r, "title_zh": z, "min": c["min"], "max": c["max"]} for r, z, c in student_saves],
    "party_zh": "两人同行：打车均摊、住宿合住。", "party_en": "Two travellers: cab fares split, rooms shared.",
}

# ---- how firm is the route? count by item, not percentage ----------------------------------------------------
facts = []   # (category, ref, label, confidence)
for s in stops:
    if s["kind"] == "stop":
        facts.append(("hours", s["id"], s["card_title_zh"], s["hours"]["confidence"]))
        for c in s["costs"]:
            facts.append(("cost", s["id"], s["card_title_zh"] + " · " + c["label_zh"], c["confidence"]))
for s in stops + nights:
    facts.append(("place", s["id"], s.get("card_title_zh") or s["name_zh"], s["coord"]["confidence"]))
for l in legs:
    if l["mode"] != "walk":
        facts.append(("fare", l["id"], "%s→%s" % (l["from"], l["to"]), l["cost"]["confidence"]))
for nn in nights:
    facts.append(("cost", nn["id"], nn["name_zh"], nn["cost"]["confidence"]))
firm = [f for f in facts if f[3] in ("verified", "likely")]
open_items = [f for f in facts if f[3] not in ("verified", "likely")]
verify = {"firm": len(firm), "open": len(open_items), "total": len(facts),
          "by_kind": {k: [sum(1 for f in facts if f[0] == k and f[3] in ("verified", "likely")), sum(1 for f in facts if f[0] == k)] for k in ("hours", "cost", "place", "fare")},
          "line_zh": "%d 项有依据 · %d 项待核字段" % (len(firm), len(open_items)),
          "line_en": "%d sourced fields · %d to verify" % (len(firm), len(open_items)),
          "definition_zh": "主路线共计 %d 个字段，涵盖游览站营业时间与开销、地点坐标、非步行路费和住宿费用。标为「已核实」或「有出处」的计为有依据，标为「估计」或「待确认」的列入待核字段。" % len(facts),
          "definition_en": "The main route tracks %d fields across stop hours and costs, map coordinates, non-walking fares and lodging prices. Verified and sourced fields count as sourced. Estimates and unconfirmed fields are listed for verification." % len(facts)}

import checklist as CL  # noqa: E402
vlist = CL.build(stops, legs, nights, alt_stops, VCHECK)

# ---- write -----------------------------------------------------------------------------------------------------
route = {
    "meta": {
        "title_zh": "离岸48小时", "title_en": "Offshore 48 Hours",
        "subtitle_zh": "从黎安半岛出发，带国际室友走一趟明码标价、能逐项对表的 48 小时陵水。",
        "subtitle_en": "Forty-eight hours out of Li'an with a local and a newcomer. Every fare is marked as confirmed or estimated.",
        "reference_weekend": {"fri": "2026-12-18", "sat": "2026-12-19", "sun": "2026-12-20",
                              "note_zh": "以 12-18（周五）起算的周末为参考。门票和营业时间在其他周末可能不同。",
                              "note_en": "Built for the weekend starting Friday 18 December. Prices and opening hours may differ on other weekends."},
        "start": T(0, "14:00"), "end": T(2, "14:00"), "time_unit": "minutes since FRI 00:00",
        "weekday_by_day": WEEKDAY, "day_labels": DAYS, "party_size": 2,
        "party_note_zh": "两人同行：打车按一辆车两人均摊，住宿按两人合住计。", "party_note_en": "Priced for two: cab fares split per car, rooms shared.",
        "sun": {"sunrise": "07:06", "sunset": "18:07", "golden_start": "17:30", "blue_end": "18:26", "approx": False,
                "lat": 18.4, "lng": 110.0, "confidence": "verified", "checked_at": "2026-12-06",
                "days": [{"date": "2026-12-18", "sunrise": "07:06", "sunset": "18:07"},
                         {"date": "2026-12-19", "sunrise": "07:06", "sunset": "18:08"},
                         {"date": "2026-12-20", "sunrise": "07:07", "sunset": "18:08"}],
                "sources": [{"title": "USNO Astronomical Applications Dept. — Rise/Set/Transit Times (API v4.0.1)",
                             "url": "https://aa.usno.navy.mil/api/rstt/oneday?date=2026-12-18&coords=18.4,110.0&tz=8", "accessed": "2026-12-06"},
                            {"title": "USNO — 12-19", "url": "https://aa.usno.navy.mil/api/rstt/oneday?date=2026-12-19&coords=18.4,110.0&tz=8", "accessed": "2026-12-06"},
                            {"title": "USNO — 12-20", "url": "https://aa.usno.navy.mil/api/rstt/oneday?date=2026-12-20&coords=18.4,110.0&tz=8", "accessed": "2026-12-06"}],
                "cross_check_zh": "按秒复算（太阳上缘过地平线，含 34′ 大气折射）：NOAA 算法与 sunrise-sunset.org 与 USNO 最多相差 27 秒，取整到分钟后完全一致。",
                "cross_check_en": "Recomputed to the second (upper limb on the horizon, 34′ refraction): NOAA's algorithm and sunrise-sunset.org differ from USNO by at most 27 s and agree to the minute.",
                "note_zh": "三天分别取值：日出 07:06 / 07:06 / 07:07，日落 18:07 / 18:08 / 18:08。坐标用 18.4°N、110.0°E，与陵水县城相差不到 10 秒。",
                "note_en": "One value per day: sunrise 07:06 / 07:06 / 07:07, sunset 18:07 / 18:08 / 18:08. Computed at 18.4°N, 110.0°E, within 10 s of the county town."},
        "checked_at": CHECKED, "currency": "CNY", "coordinate_system": "WGS84 stored; GCJ-02 derived",
        "verify": verify, "tiers": tiers,
        "license_note": "Base map © OpenStreetMap contributors (ODbL 1.0)",
    },
    "stops": stops, "legs": legs, "alt_stops": alt_stops, "alt_legs": alt_legs, "nights": nights,
    "cost_summary": {"categories": summary, "total": total, "unit": "CNY per person"},
    "verify_checklist": vlist,
}
out = os.environ.get("OFFSHORE_ROUTE_OUT", os.path.join(ROOT, "data", "route.json"))
with open(out, "w", encoding="utf-8") as f:
    json.dump(route, f, ensure_ascii=False, indent=1)
print("wrote", out, "stops", len([s for s in stops if s["kind"] == "stop"]), "legs", len(legs), "alt", len(alt_stops), "total", total,
      "lean", lean_total, "comfort", comf_total, "firm/open", len(firm), len(open_items))
