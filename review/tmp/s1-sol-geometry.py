import json
from shapely.geometry import Point, LineString, shape
from shapely.ops import unary_union, nearest_points
from pathlib import Path
import math
g = json.loads(Path('research/geo/base-map.geojson').read_text(encoding='utf-8'))
r = json.loads(Path('data/route.json').read_text(encoding='utf-8'))
land = [f for f in g["features"] if f["properties"].get("layer")=="land"]
s05=r['stops'][5]['coord']['wgs84']; p=Point(s05['lng'],s05['lat'])
island=[f for f in land if shape(f['geometry']).covers(p)]
print('s05 containing properties', [f['properties'] for f in island])
mainland=unary_union([shape(f['geometry']) for f in land if f not in island])
pa,pb=nearest_points(unary_union([shape(f['geometry']) for f in island]),mainland)
print('nearest raw degrees',pa.wkt,pb.wkt, pa.distance(pb))
s10=r['stops'][10]['coord']['wgs84']
pier=Point(109.967163,18.411970)
monkey=Point(s10['lng'],s10['lat'])
lagoon = [f for f in g['features'] if f['properties'].get('name_zh')=='新村潟湖']
for f in lagoon:
 print('s10-water', f['properties'], shape(f['geometry']).intersection(LineString([pier,monkey])).length)
