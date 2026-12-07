"""Extract extended southern/eastern Hainan coastline & offshore islands from OSM simplified_land_polygons.shp
for the full Greater-Lingshui view [109.45, 18.08, 110.65, 18.98]."""
import json, math, struct
from pathlib import Path

SHP = Path(r'D:\创见黎安_互动地图\_geo_tools\data\land-simplified\simplified-land-polygons-complete-3857\simplified_land_polygons.shp')
OUT = Path(__file__).resolve().parents[1] / 'fonts' / 'ext-coast.json'

def merc_to_ll(x, y):
    lon = x / 20037508.342789244 * 180.0
    lat = math.degrees(math.atan(math.sinh(y / 20037508.342789244 * math.pi)))
    return [round(lon, 4), round(lat, 4)]

def ll_to_merc(lon, lat):
    x = lon / 180.0 * 20037508.342789244
    y = math.asinh(math.tan(math.radians(lat))) / math.pi * 20037508.342789244
    return x, y

def main():
    mx0, my0 = ll_to_merc(109.45, 18.08)
    mx1, my1 = ll_to_merc(110.65, 18.98)
    west_seg, east_seg, islands = [], [], []

    with SHP.open('rb') as f:
        f.seek(100)
        while True:
            hdr = f.read(8)
            if len(hdr) < 8:
                break
            rec_no, clen = struct.unpack('>ii', hdr)
            body = f.read(clen * 2)
            stype = struct.unpack('<i', body[:4])[0]
            if stype != 5:
                continue
            bx0, by0, bx1, by1 = struct.unpack('<4d', body[4:36])
            if bx1 < mx0 or bx0 > mx1 or by1 < my0 or by0 > my1:
                continue
            nparts, npts = struct.unpack('<ii', body[36:44])
            parts = struct.unpack(f'<{nparts}i', body[44:44 + 4 * nparts])
            pts_off = 44 + 4 * nparts
            raw = [struct.unpack('<2d', body[pts_off + i * 16:pts_off + (i + 1) * 16]) for i in range(npts)]
            ll_pts = [merc_to_ll(x, y) for x, y in raw]

            if rec_no == 8162:
                # Hainan mainland: extract continuous coastal arc flanking [109.85, 110.30],
                # unwrapping cyclic seam at index 0 (which sits inside [109.558, 18.1724]).
                ring_pts = ll_pts[:-1] if ll_pts[-1] == ll_pts[0] else ll_pts
                n_ring = len(ring_pts)
                in_box = [(i, p) for i, p in enumerate(ring_pts) if 109.42 <= p[0] <= 110.66 and 18.08 <= p[1] <= 18.98]
                runs = []
                for idx, pt in in_box:
                    if not runs or idx != runs[-1][-1][0] + 1:
                        runs.append([(idx, pt)])
                    else:
                        runs[-1].append((idx, pt))
                if len(runs) >= 2 and runs[0][0][0] == 0 and runs[-1][-1][0] == n_ring - 1:
                    runs[0] = runs.pop() + runs[0]
                main_run = [pt for _, pt in max(runs, key=len)]
                # Orient south-west -> north-east (so first pt is west ~109.42, last pt is north-east ~110.66)
                if main_run[0][0] > main_run[-1][0]:
                    main_run.reverse()
                west_seg = [p for p in main_run if p[0] < 109.852]
                east_seg = [p for p in main_run if p[0] > 110.298]
            elif rec_no != 19492 and len(ll_pts) >= 4:
                # Small offshore islands outside detailed base-map [109.85..110.30]
                cx = sum(p[0] for p in ll_pts) / len(ll_pts)
                if cx < 109.85 or cx > 110.30:
                    islands.append(ll_pts)

    OUT.parent.mkdir(parents=True, exist_ok=True)
    data = {'west': west_seg, 'east': east_seg, 'islands': islands}
    OUT.write_text(json.dumps(data), encoding='utf-8')
    print(f'ext-coast.json: west={len(west_seg)} east={len(east_seg)} islands={len(islands)} ({OUT.stat().st_size} B)')
    if west_seg:
        print('  west:', west_seg[0], '->', west_seg[-1])
    if east_seg:
        print('  east:', east_seg[0], '->', east_seg[-1])

if __name__ == '__main__':
    main()
