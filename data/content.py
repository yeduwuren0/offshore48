"""Itinerary content for 离岸48小时, v2. Times cascade from a running clock, so retiming a stay moves everything after it.
Taxi legs take length from routed road geometry (road_osm.py); fare and duration come from that length.
User-facing text lives in *_zh / *_en / basis_user_*; developer provenance lives in basis_dev / dev."""
import math
from bcommon import *  # noqa: F401,F403
from geo_util import BaseMap, dp_simplify, polyline_len, dist_m
from road_osm import OsmRoads

NET, BM = OsmRoads(), BaseMap()
clock = [0]


def at(day, hhmm):
    clock[0] = T(day, hhmm)


def adv(m):
    a = clock[0]
    clock[0] += m
    return a, clock[0]


def geom_road(a, b):
    r = NET.route(pt(a), pt(b))
    return dp_simplify(r, 0.00022) if r else [pt(a), pt(b)]


def taxi(id, frm, to, a, b, nz="", ne="", pickup_note=None):
    g = geom_road(a, b)
    km = polyline_len(g) / 1000
    lo, hi = math.ceil(km / 50 * 60) + 5, math.ceil(km / 35 * 60) + 5
    plan = max(lo, hi // 5 * 5)
    clo, chi, plo, phi = taxi_cost(km)
    l = leg(id, frm, to, *adv(plan), "taxi", [lo, hi], cost={"min": plo, "max": phi, "per_car": [clo, chi]}, rule="taxi_km",
            bz="路线约 %.1f 公里，每公里 2.0–3.2 元，一辆车 %d–%d 元，两人均摊；计划时间含等车约 5 分钟。" % (km, clo, chi),
            be="Route of about %.1f km at ¥2.0–3.2 per km: ¥%d–%d a car, split by two. Planned time includes about 5 minutes waiting for the car." % (km, clo, chi),
            dev="road length from OSM tile cache via road_osm.py; " + UNIT_PRICE_DEV, note_zh=nz, note_en=ne, sources=UNIT_SOURCES)
    l["coords"], l["km"], l["geom_kind"] = g, round(km, 1), "road"
    return l


def walk(id, frm, to, a, b, lo, hi, plan):
    d = dist_m(pt(a), pt(b))
    g = geom_road(a, b) if d > 200 else [pt(a), pt(b)]
    km = polyline_len(g) / 1000
    l = leg(id, frm, to, *adv(plan), "walk", [lo, hi], conf="estimate", dev="walk %.2f km at 4.5 km/h" % km,
            bz="步行约 %.1f 公里，按每小时 4.5 公里估。" % km, be="About %.1f km on foot at roughly 4.5 km/h." % km)
    l["coords"], l["km"], l["geom_kind"] = g, round(km, 1), "walk"
    return l


def water(id, frm, to, a, b, mins, plan, mode="ferry", cost=None, conf="estimate", bz="", be="", sched=None, nz="", ne="", dev="", mz=None, me=None, sources=()):
    l = leg(id, frm, to, *adv(plan), mode, mins, cost=cost, conf=conf, bz=bz, be=be, dev=dev, schedule=sched, note_zh=nz, note_en=ne, mode_zh=mz, mode_en=me, sources=sources)
    l["coords"] = [pt(a), pt(b)]
    l["km"], l["geom_kind"] = round(polyline_len(l["coords"]) / 1000, 1), "water"
    return l


SCHED_UNK = {"status": "unverified", "zh": "船班没有公示，出发前电话问清末班和候船时间。", "en": "No published timetable. Call before you go and ask the last departure and typical wait."}


