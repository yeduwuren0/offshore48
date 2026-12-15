"""Shared helpers for the route builder (data/build_route.py and the content_*.py modules)."""
import importlib.util
import json
import math
import os
import sys

sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
RES = os.path.join(ROOT, "research")
if HERE not in sys.path:
    sys.path.insert(0, HERE)

from anchors import ANCHORS, ADDRESSES  # noqa: E402,F401


def load(name):
    with open(os.path.join(RES, name), encoding="utf-8") as f:
        return json.load(f)


_spec = importlib.util.spec_from_file_location("coord", os.path.join(RES, "coord.py"))
coord = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(coord)

POIS = {p["id"]: p for p in load("pois.json")}
TRANSPORT = load("transport.json")
COSTS = load("costs.json")
CHECKED = "2026-11-30"
DAYS = ["FRI", "SAT", "SUN"]
WEEKDAY = [5, 6, 0]  # JS getDay(): Fri=5, Sat=6, Sun=0


def T(day, hhmm):
    h, m = hhmm.split(":")
    return day * 1440 + int(h) * 60 + int(m)


def fmt(t):
    d, r = divmod(t, 1440)
    return f"{DAYS[d]} {r // 60:02d}:{r % 60:02d}"


def make_coord(key):
    """Coordinate block for a named anchor (see anchors.py). WGS84 stored, GCJ-02 derived."""
    a = ANCHORS[key]
    glng, glat = coord.wgs84_to_gcj02(a["lng"], a["lat"])
    out = {
        "wgs84": {"lat": round(a["lat"], 6), "lng": round(a["lng"], 6)},
        "gcj02": {"lat": round(glat, 6), "lng": round(glng, 6)},
        "precision": a["precision"],
        "basis_user_zh": a["basis_zh"],
        "basis_user_en": a["basis_en"],
        "basis_dev": a["dev"],
        "confidence": "likely" if a["precision"] == "exact" else "estimate",
    }
    if "source_lat" in a:
        out["source_wgs84"] = {"lat": a["source_lat"], "lng": a["source_lng"]}
    return out


def pt(key):
    a = ANCHORS[key]
    return (a["lng"], a["lat"])


# user-facing titles for transport source URLs (transport.json has URLs only)
URL_TITLES = {
    "https://admission.blcu.edu.cn/rus/2025/0123/c1666a2916/page.htm": "北京语言大学新生指南：陵水站到试验区打车约 70 元、30 分钟",
    "https://travelnews.qunar.com/qa_strategy/lingshui-first-trip-transport-guide": "去哪儿攻略：陵水首次出行交通指南",
    "https://www.zhinanlvyou.com/article.php?id=1890": "指南旅游：黎安与富力湾一带出行",
    "https://touch.go.qunar.com/utilinfo/407?destId=300094&destType=1": "去哪儿：陵水出行与公交",
    "https://www.hnfjz.com/": "分界洲岛旅游区官网：交通指南",
    "https://travelnews.qunar.com/qa_strategy/lingshui-fenjiezhou-island-money-saving-travel-guide": "去哪儿攻略：分界洲岛省钱玩法",
}


def src(url, title=None):
    return {"title": title or URL_TITLES.get(url, url), "url": url, "accessed": CHECKED}


def src_list(*urls):
    return [src(u) for u in urls]


PROMO = ("宝藏", "打卡", "天花板", "绝美")


def poi_sources(poi_id):
    """Article sources recorded for a place. Where an article title uses promotional wording, the link is shown as
    '<publisher> · <place>' and the original title stays in title_dev."""
    out, p = [], POIS[poi_id]
    for s in p.get("sources", []):
        t = s["title"]
        d = {"title": t, "url": s["url"], "accessed": s.get("accessed", CHECKED)}
        if any(w in t for w in PROMO):
            pub = t.split("：")[0]
            d["title"], d["title_dev"] = "%s · %s" % (pub, p["name_zh"]), t
        out.append(d)
    return out


def taxi_cost(km):
    """Per-car and per-person cab fare from route length, using the two local unit prices
    (2.0-3.2 CNY/km; see unit_price_basis). Returns (car_lo, car_hi, pp_lo, pp_hi)."""
    lo, hi = round(km * 2.0), round(km * 3.2)
    return lo, hi, lo // 2, -(-hi // 2)


def hours(zh, en, intervals, conf, bz, be, dev="", closed=(), last_entry=None, sub=None):
    """Opening hours block. intervals are minutes-of-day; conf 'estimate' means the time was inferred, not published."""
    h = {"display_zh": zh, "display_en": en, "intervals": intervals, "closed_weekdays": list(closed), "confidence": conf,
         "basis_user_zh": bz, "basis_user_en": be, "basis_dev": dev}
    if last_entry is not None:
        h["last_entry"] = last_entry
    if sub:
        h["sub"] = sub
    return h


def cost(cat, zh, en, mn, mx, conf, bz, be, dev="", optional=False, water=False, lean=None, student_save=None, floor=None):
    """min/max = the published adult/public range. floor = lowest figure in any condition (e.g. student price), used only for
    the all-conditions floor of the total range. Optional items count 0 in the lean tier."""
    c = {"category": cat, "label_zh": zh, "label_en": en, "min": mn, "max": mx, "confidence": conf,
         "basis_user_zh": bz, "basis_user_en": be, "basis_dev": dev, "floor": mn if floor is None else floor}
    if optional:
        c["optional"] = True
    if water:
        c["water"] = True
    if lean is not None:
        c["lean"] = lean
    if student_save:
        c["student_save"] = student_save
    return c


def stop(id, kind, anchor, name_zh, name_en, title_zh, title_en, arrive, depart, hrs, costs, guide_zh, guide_en,
         roommate_en="", themes=(), poi_id=None, culture_tag=None, sources=None, one_zh=None, one_en=None, view_sunset=False,
         address=None, extra=None):
    if poi_id and name_zh is None:
        name_zh, name_en = POIS[poi_id]["name_zh"], POIS[poi_id]["name_en"]
    s = {"id": id, "kind": kind, "poi_id": poi_id, "name_zh": name_zh, "name_en": name_en, "card_title_zh": title_zh,
         "card_title_en": title_en, "themes": list(themes), "coord": make_coord(anchor), "arrive": arrive, "depart": depart,
         "arrive_label": fmt(arrive), "depart_label": fmt(depart), "hours": hrs, "costs": costs, "guide_zh": guide_zh,
         "guide_en": guide_en, "roommate_en": roommate_en, "culture_tag": culture_tag, "checked_at": CHECKED,
         "sources": sources or [], "view_sunset": view_sunset}
    p = POIS.get(poi_id) if poi_id else None
    s["one_liner_zh"] = one_zh or (p["one_liner_zh"] if p else "")
    s["one_liner_en"] = one_en or (p["one_liner_en"] if p else "")
    s["poi_confidence"] = p["confidence"] if p else "likely"
    if address:
        s["address_zh"], s["address_en"] = address
    if extra:
        s.update(extra)
    return s


def tag(zh, en, gloss_en):
    return {"zh": zh, "en": en, "gloss_en": gloss_en}


MODE_LABEL = {
    "taxi": ("网约车", "Ride-hail"), "walk": ("步行", "Walk"), "ferry": ("渡船", "Ferry"),
    "cable": ("跨海索道", "Cable car"), "shuttle": ("景区专线", "Shuttle bus"),
}


def leg(id, frm, to, dep, arr, mode, minutes, cost=None, rule=None, conf="estimate", bz="", be="", dev="",
        sources=(), note_zh="", note_en="", geom=None, schedule=None, branch=None, mode_zh=None, mode_en=None):
    """One transport leg. cost = {"min","max","per_car"} per person; rule='taxi_km' lets build_route price it
    from the routed length. geom = ("road"|"line"|"walk", anchorA, anchorB). schedule is required on ferry/cable legs."""
    zh, en = MODE_LABEL[mode]
    l = {"id": id, "from": frm, "to": to, "depart": dep, "arrive": arr, "depart_label": fmt(dep), "arrive_label": fmt(arr),
         "mode": mode, "mode_zh": mode_zh or zh, "mode_en": mode_en or en, "minutes": list(minutes), "planned_min": arr - dep,
         "rule": rule, "geom": geom, "schedule": schedule, "sources": list(sources), "note_zh": note_zh, "note_en": note_en,
         "cost": {"min": 0, "max": 0, "per_car": None, "confidence": conf, "basis_user_zh": bz, "basis_user_en": be, "basis_dev": dev}}
    if cost:
        l["cost"].update(cost)
    if branch:
        l["branch"] = branch
    return l


def gate(id, name_zh, name_en, anchor, arrive, depart, hrs, bz, be, guide_zh, guide_en, title_zh=None, title_en=None):
    """Transfer point (pier, ticket hall). Not counted as a stop: no number, no cost line."""
    g = stop(id, "gate", anchor, name_zh, name_en, title_zh or name_zh, title_en or name_en, arrive, depart, hrs, [],
             guide_zh, guide_en, address=ADDRESSES.get(id))
    g["transfer_note_zh"], g["transfer_note_en"] = bz, be
    return g


UNIT_SOURCES = [src(u) for i in (1, 4) for u in TRANSPORT["local_transport"][i]["sources"]]
UNIT_PRICE_ZH ="按本地两个已知车价折算：陵水站到试验区约 70 元 / 22–24 公里，县城到富力湾约 30 元 / 15 公里，合每公里约 2.0–3.2 元。"
UNIT_PRICE_EN = "Converted from two local fares: about ¥70 for 22–24 km from Lingshui Station to the pilot zone, and about ¥30 for 15 km from the county town to Fuli Bay, i.e. roughly ¥2.0–3.2 per km."
UNIT_PRICE_DEV = "transport.json local_transport[1] 70/22-24km; local_transport[5] 30/15km (via costs rationale); 2.0-3.2 CNY/km"
