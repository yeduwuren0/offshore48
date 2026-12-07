import json, math, pathlib, random, re
from collections import Counter
p = pathlib.Path("data/route.json")
raw = p.read_text(encoding="utf-8")
r = json.loads(raw)
rng = random.Random(20261201)
markers = list(re.finditer(r'^   "id": "((?:S|L)\d\d|N[12])"',raw,re.M))
groups = {k: [] for k in ('price','duration','hours')}
def section(x):
    m = next(m for m in markers if m.group(1)==x['id'])
    n = markers.index(m)
    return m.start(), markers[n+1].start() if n+1<len(markers) else raw.index('"cost_summary"')
def line(pos): return raw.count('\n',0,pos)+1
for group in ('stops','legs','nights'):
    for x in r[group]:
        a,b = section(x)
        s = raw[a:b]
        def loc(key, value, offset=0):
            needle = rf'"{key}": {re.escape(str(value))}\b'
            return line(a+offset+re.search(needle,s[offset:]).start())
        costs = x.get('costs',[x['cost']] if 'cost' in x else [])
        offset=0
        for i,c in enumerate(costs):
            h = re.search(r'"min": \d+',s[offset:])
            offset+=h.start()
            for k in ('min','max'):
                groups['price'].append((x['id'], c.get('label_zh',x.get('mode_zh',group)), k,c[k],loc(k,c[k],offset),c.get('basis','')))
            offset+=len(h.group())
        if group=='stops' and x['kind']=='stop':
            h=x['hours']
            for k,v in enumerate(h['intervals'][0]):
                offset=s.index('"intervals"')
                a_l = re.search(rf'^      {v}\b',s[offset:],re.M)
                groups['hours'].append((x['id'],h['display_zh'],k,v,line(a+offset+a_l.start()),h['basis']))
        if group=='legs':
            for k,v in enumerate(x['minutes']):
                offset=s.index('"minutes"')
                a_l = re.search(rf'^    {v}\b',s[offset:],re.M)
                groups['duration'].append((x['id'],x['mode_zh'],k,v,line(a+offset+a_l.start()),x['cost']['basis']))
for k,g in groups.items():
    print(k,len(g))
    for v in rng.sample(g,4): print(v)
stops=[s for s in r['stops'] if s['kind']=='stop']
for k,x in [('hours',[s['hours']['confidence'] for s in stops]),('stop_cost',[c['confidence'] for s in stops for c in s['costs']]),('coord',['verified' if s['coord']['precision']=='exact' else 'estimate' for s in stops]),('leg_cost',[l['cost']['confidence'] for l in r['legs'] if l['mode']!='walk']),('nights',[n['cost']['confidence'] for n in r['nights']])]:
    print(k,len(x),dict(Counter(x)))
coords = {x['id']:(x['coord']['wgs84']['lat'],x['coord']['wgs84']['lng']) for x in r['stops']+r['nights']}
def km(a,b):
    y,x,u,v=map(math.radians,a+b)
    return 2*6371*math.asin(math.sqrt(math.sin((u-y)/2)**2+math.cos(y)*math.cos(u)*math.sin((v-x)/2)**2))
for x in r['legs']:
    dt=x['arrive']-x['depart']
    dist=km(coords[x['from']],coords[x['to']])
    c=x['cost']
    print(x['id'],x['from'],x['to'],x['mode'],round(dist,3),dt,round(dist*60/dt,2),c.get('per_car'))
for k in r['cost_summary']['categories']:
    items=r['cost_summary']['categories'][k]['items']
    print(k,[(x['min'],x['max']) for x in items],sum(x['min'] for x in items),sum(x['max'] for x in items))
