// ---------------------------------------------------------------- street-name-aware offline Dijkstra router over OSM roads
let _rg = null;

function buildRoadGraph() {
  if (_rg) return _rg;
  const CELL = 0.0009; // ~95 m snap cell
  const nodes = [], adj = [], buckets = new Map(), edgeNames = new Map();
  const nodeAt = (lng, lat) => {
    const kx = Math.round(lng / CELL), ky = Math.round(lat / CELL);
    const key = kx + ',' + ky;
    let id = buckets.get(key);
    if (id != null) return id;
    id = nodes.length;
    nodes.push([lng, lat]);
    adj.push([]);
    buckets.set(key, id);
    return id;
  };
  const wtFor = (k) => (k === 'motorway' || k === 'trunk' ? 0.85 : k === 'primary' ? 0.95 : k === 'secondary' ? 1.05 : 1.15);
  const addPoly = (pts, k, nm) => {
    const w = wtFor(k);
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const u = nodeAt(a[0], a[1]), v = nodeAt(b[0], b[1]);
      if (u === v) continue;
      const eKey = u < v ? u + '_' + v : v + '_' + u;
      if (nm && nm !== '规划路') edgeNames.set(eKey, nm);
      const km = haversineKm(nodes[u][0], nodes[u][1], nodes[v][0], nodes[v][1]);
      adj[u].push([v, km * w, km, nm || '']);
      adj[v].push([u, km * w, km, nm || '']);
    }
  };
  const dt = G.detail || {};
  for (const r of dt.roadNames || []) addPoly(r.c, r.k, r.n);
  for (const s of dt.streets || []) addPoly(s.c, s.k, s.n);
  for (const r of G.roads) addPoly(r.c, r.k, '');

  // Bridge tiny gaps between disconnected road components (< 0.9 km)
  const comp = new Int32Array(nodes.length).fill(-1);
  let cid = 0;
  for (let i = 0; i < nodes.length; i++) {
    if (comp[i] !== -1) continue;
    const q = [i]; comp[i] = cid;
    for (let qi = 0; qi < q.length; qi++) {
      for (const e of adj[q[qi]]) if (comp[e[0]] === -1) { comp[e[0]] = cid; q.push(e[0]); }
    }
    cid++;
  }
  if (cid > 1) {
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        if (comp[i] === comp[j]) continue;
        if (Math.abs(nodes[i][0] - nodes[j][0]) > 0.009 || Math.abs(nodes[i][1] - nodes[j][1]) > 0.009) continue;
        const km = haversineKm(nodes[i][0], nodes[i][1], nodes[j][0], nodes[j][1]);
        if (km <= 0.9) {
          adj[i].push([j, km * 1.25, km, '']);
          adj[j].push([i, km * 1.25, km, '']);
          const oldC = comp[j], newC = comp[i];
          for (let k = 0; k < comp.length; k++) if (comp[k] === oldC) comp[k] = newC;
        }
      }
    }
  }
  _rg = { nodes, adj, edgeNames };
  return _rg;
}

function nearestRoadNode(lng, lat) {
  const rg = buildRoadGraph();
  let best = -1, bestKm = 4.0;
  for (let i = 0; i < rg.nodes.length; i++) {
    const n = rg.nodes[i];
    if (Math.abs(n[0] - lng) > 0.04 || Math.abs(n[1] - lat) > 0.04) continue;
    const km = haversineKm(lng, lat, n[0], n[1]);
    if (km < bestKm) { bestKm = km; best = i; }
  }
  return best;
}

function matchRoadNames(coords) {
  const dt = G.detail || {}, named = [...(dt.roadNames || []), ...(dt.streets || []).filter((s) => s.n && s.n !== '规划路')];
  if (!named.length || !coords || coords.length < 2) return [];
  const found = [];
  const step = Math.max(1, Math.floor(coords.length / 8));
  for (let i = 0; i < coords.length; i += step) {
    const [px, py] = coords[i];
    let bestNm = '', bestD = 0.0018;
    for (const r of named) {
      for (const [qx, qy] of r.c) {
        const d = Math.hypot(qx - px, qy - py);
        if (d < bestD) { bestD = d; bestNm = r.n; }
      }
    }
    if (bestNm && !found.includes(bestNm)) {
      found.push(bestNm);
      if (found.length >= 3) break;
    }
  }
  return found;
}

function routeBetween(aLngLat, bLngLat, mode) {
  const straightKm = haversineKm(aLngLat[0], aLngLat[1], bLngLat[0], bLngLat[1]);
  if (mode === 'ferry' || mode === 'cable' || (mode === 'walk' && straightKm < 0.7)) {
    return { coords: [aLngLat, bLngLat], km: straightKm, routed: true, streets: [] };
  }
  const rg = buildRoadGraph();
  const s = nearestRoadNode(aLngLat[0], aLngLat[1]), t = nearestRoadNode(bLngLat[0], bLngLat[1]);
  if (s < 0 || t < 0 || s === t) return { coords: [aLngLat, bLngLat], km: straightKm, routed: false, streets: [] };
  const N = rg.nodes.length;
  const dist = new Float64Array(N).fill(1e18), prev = new Int32Array(N).fill(-1), vis = new Uint8Array(N);
  dist[s] = 0;
  const pq = [[0, s]];
  while (pq.length) {
    let bi = 0;
    for (let i = 1; i < pq.length; i++) if (pq[i][0] < pq[bi][0]) bi = i;
    const [d, u] = pq[bi];
    pq[bi] = pq[pq.length - 1]; pq.pop();
    if (vis[u]) continue;
    vis[u] = 1;
    if (u === t) break;
    if (d > dist[u]) continue;
    for (const [v, w] of rg.adj[u]) {
      const nd = d + w;
      if (nd < dist[v]) { dist[v] = nd; prev[v] = u; pq.push([nd, v]); }
    }
  }
  if (prev[t] === -1) return { coords: [aLngLat, bLngLat], km: straightKm, routed: false, streets: [] };
  const nids = [];
  for (let cur = t; cur !== -1; cur = prev[cur]) nids.push(cur);
  nids.reverse();
  const streets = [];
  for (let i = 1; i < nids.length; i++) {
    const u = nids[i - 1], v = nids[i];
    const nm = rg.edgeNames.get(u < v ? u + '_' + v : v + '_' + u);
    if (nm && !streets.includes(nm)) { streets.push(nm); if (streets.length >= 3) break; }
  }
  const coords = [aLngLat, ...nids.map((i) => rg.nodes[i]), bLngLat];
  let totalKm = 0;
  for (let i = 1; i < coords.length; i++) totalKm += haversineKm(coords[i - 1][0], coords[i - 1][1], coords[i][0], coords[i][1]);
  if (totalKm > straightKm * 2.8 + 2.0) return { coords: [aLngLat, bLngLat], km: straightKm, routed: false, streets: [] };
  return { coords, km: totalKm, routed: true, streets: streets.length ? streets : matchRoadNames(coords) };
}
