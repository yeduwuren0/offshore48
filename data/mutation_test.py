"""Negative tests for validate_route.py: each mutation must make the validator fail (exit 1)."""
import copy, json, os, subprocess, sys, tempfile
HERE = os.path.dirname(os.path.abspath(__file__))
R = json.load(open(os.path.join(HERE, "route.json"), encoding="utf-8"))


def L(r, i): return next(l for l in r["legs"] if l["id"] == i)
def S(r, i): return next(s for s in r["stops"] + r["alt_stops"] if s["id"] == i)


def m_island_taxi(r): L(r, "L08")["mode"] = "taxi"
def m_ferry_removed_schedule(r): L(r, "L09")["schedule"] = None
def m_taxi_across_sea(r): L(r, "L07")["coords"] = [L(r, "L07")["coords"][0], [110.2200, 18.6000], L(r, "L07")["coords"][-1]]
def m_slack(r): L(r, "L07")["planned_min"] = L(r, "L07")["planned_min"]; L(r, "L07")["arrive"] += 20; r["stops"][[s["id"] for s in r["stops"]].index("G1")]["arrive"] += 20
def m_hours(r): S(r, "S06")["hours"]["intervals"] = [[510, 600]]
def m_sunset(r): S(r, "S02")["arrive"] = 18 * 60 + 30 + 1440 * 0
def m_internal_text(r): S(r, "S08")["guide_zh"] = "见 costs.json 民宿档"
def m_tier(r): r["meta"]["tiers"]["lean"]["total"] += 50
def m_student_in_ticket(r): S(r, "S06")["costs"][0]["min"] = 63
def m_alt_gap(r): S(r, "S08b")["arrive"] += 10
def m_banned(r): S(r, "S11")["guide_en"] += " A hidden gem."
def m_pier_sea(r): S(r, "G1")["coord"]["wgs84"] = {"lat": 18.5851, "lng": 110.1859}
def m_checklist_ref(r): r["verify_checklist"][0]["refs"].append("S99")
def m_missing_basis(r): S(r, "S01")["hours"]["basis_user_en"] = ""


fails = 0
for name, fn in [(n, f) for n, f in globals().items() if n.startswith("m_")]:
    r = copy.deepcopy(R)
    fn(r)
    tmp = os.path.join(tempfile.gettempdir(), "route_mut_%s.json" % name)
    json.dump(r, open(tmp, "w", encoding="utf-8"), ensure_ascii=False)
    p = subprocess.run([sys.executable, "-B", os.path.join(HERE, "validate_route.py")], env=dict(os.environ, ROUTE_JSON=tmp), capture_output=True, text=True, encoding="utf-8")
    caught = p.returncode != 0
    first = next((l.strip() for l in p.stdout.splitlines() if l.startswith("  x")), "")
    print(("CAUGHT " if caught else "MISSED ") + name + "  " + first[:110])
    fails += 0 if caught else 1
print("all mutations caught" if not fails else "%d mutations MISSED" % fails)
sys.exit(1 if fails else 0)
