// ---------------------------------------------------------------- street-name-aware offline A* + Binary-Heap router over OSM roads
let _rg = null, _namedGrid = null;
const _GRID_CELL = 0.009; // ~1 km spatial grid cell
const _NAME_CELL = 0.004;

function _cellKey(gx, gy) { return (gx + 32768) * 65536 + (gy + 32768); }

function buildRoadGraph() {
  if (_rg) return _rg;
  const CELL = 0.0009; // ~95 m snap cell
  const nodes = [], adj = [], buckets = new Map(), edgeNames = new Map();
  const parent = [];
  const find = (x) => {
    while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; }
    return x;
  };
  const union = (a, b) => {
    const ra = find(a), rb = find(b);
    if (ra === rb) return false;
    parent[rb] = ra;
    return true;
  };
  const nodeAt = (lng, lat) => {
    const kx = Math.round(lng / CELL), ky = Math.round(lat / CELL);
    const key = _cellKey(kx, ky);
    let id = buckets.get(key);
    if (id != null) return id;
    id = nodes.length;
    nodes.push([lng, lat]);
    adj.push([]);
    parent.push(id);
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
      const eKey = u < v ? u * 131072 + v : v * 131072 + u;
      if (nm && nm !== '规划路') edgeNames.set(eKey, nm);
      const km = haversineKm(nodes[u][0], nodes[u][1], nodes[v][0], nodes[v][1]);
      adj[u].push([v, km * w, km, nm || '']);
      adj[v].push([u, km * w, km, nm || '']);
      union(u, v);
    }
  };
  const dt = G.detail || {};
  for (const r of dt.roadNames || []) addPoly(r.c, r.k, r.n);
  for (const s of dt.streets || []) addPoly(s.c, s.k, s.n);
  for (const r of G.roads) addPoly(r.c, r.k, '');

  // Build spatial grid (O(V)) for fast component bridging and O(1) nearestRoadNode lookups
  const grid = new Map();
  const N = nodes.length;
  for (let i = 0; i < N; i++) {
    const gx = Math.floor(nodes[i][0] / _GRID_CELL), gy = Math.floor(nodes[i][1] / _GRID_CELL);
    const k = _cellKey(gx, gy);
    let list = grid.get(k);
    if (!list) { list = []; grid.set(k, list); }
    list.push(i);
  }

  // Bridge tiny gaps between disconnected road components (< 0.9 km) using 3x3 grid neighborhood (O(V))
  for (let i = 0; i < N; i++) {
    const ni = nodes[i];
    const gx = Math.floor(ni[0] / _GRID_CELL), gy = Math.floor(ni[1] / _GRID_CELL);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const list = grid.get(_cellKey(gx + dx, gy + dy));
        if (!list) continue;
        for (let m = 0; m < list.length; m++) {
          const j = list[m];
          if (j <= i || find(i) === find(j)) continue;
          const nj = nodes[j];
          if (Math.abs(ni[0] - nj[0]) > 0.009 || Math.abs(ni[1] - nj[1]) > 0.009) continue;
          const km = haversineKm(ni[0], ni[1], nj[0], nj[1]);
          if (km <= 0.9) {
            adj[i].push([j, km * 1.25, km, '']);
            adj[j].push([i, km * 1.25, km, '']);
            union(i, j);
          }
        }
      }
    }
  }
  // Reusable A* scratch buffers (zero per-query typed array allocations)
  const nodesLng = new Float64Array(N), nodesLat = new Float64Array(N);
  for (let i = 0; i < N; i++) { nodesLng[i] = nodes[i][0]; nodesLat[i] = nodes[i][1]; }
  _rg = {
    nodes, nodesLng, nodesLat, adj, edgeNames, grid,
    dist: new Float64Array(N),
    prev: new Int32Array(N),
    seen: new Uint32Array(N),
    closed: new Uint32Array(N),
    gen: 0,
    heapNode: new Int32Array(Math.max(256, N * 2)),
    heapF: new Float64Array(Math.max(256, N * 2)),
  };
  return _rg;
}

function nearestRoadNode(lng, lat) {
  const rg = buildRoadGraph();
  const gx = Math.floor(lng / _GRID_CELL), gy = Math.floor(lat / _GRID_CELL);
  let best = -1, bestKm = 4.0;
  for (let r = 0; r <= 5; r++) {
    if (r > 1 && (r - 1) * 0.92 > bestKm) break;
    for (let dx = -r; dx <= r; dx++) {
      for (let dy = -r; dy <= r; dy++) {
        if (r > 0 && Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        const list = rg.grid.get(_cellKey(gx + dx, gy + dy));
        if (!list) continue;
        for (let m = 0; m < list.length; m++) {
          const i = list[m], n = rg.nodes[i];
          if (Math.abs(n[0] - lng) > 0.04 || Math.abs(n[1] - lat) > 0.04) continue;
          const km = haversineKm(lng, lat, n[0], n[1]);
          if (km < bestKm) { bestKm = km; best = i; }
        }
      }
    }
  }
  return best;
}

function _ensureNamedGrid() {
  if (_namedGrid) return _namedGrid;
  const grid = new Map();
  const dt = G.detail || {};
  const addList = (arr) => {
    for (const r of arr || []) {
      if (!r.n || r.n === '规划路') continue;
      for (const pt of r.c) {
        const k = _cellKey(Math.floor(pt[0] / _NAME_CELL), Math.floor(pt[1] / _NAME_CELL));
        let b = grid.get(k);
        if (!b) { b = []; grid.set(k, b); }
        b.push([pt[0], pt[1], r.n]);
      }
    }
  };
  addList(dt.roadNames);
  addList(dt.streets);
  _namedGrid = grid;
  return grid;
}

function matchRoadNames(coords) {
  if (!coords || coords.length < 2) return [];
  const grid = _ensureNamedGrid();
  if (!grid.size) return [];
  const found = [];
  const step = Math.max(1, Math.floor(coords.length / 8));
  for (let i = 0; i < coords.length; i += step) {
    const [px, py] = coords[i];
    const gx = Math.floor(px / _NAME_CELL), gy = Math.floor(py / _NAME_CELL);
    let bestNm = '', bestD2 = 0.0018 * 0.0018;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const b = grid.get(_cellKey(gx + dx, gy + dy));
        if (!b) continue;
        for (let m = 0; m < b.length; m++) {
          const ddx = b[m][0] - px, ddy = b[m][1] - py;
          const d2 = ddx * ddx + ddy * ddy;
          if (d2 < bestD2) { bestD2 = d2; bestNm = b[m][2]; }
        }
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
  const gen = ++rg.gen;
  const { nodes, nodesLng, nodesLat, adj, dist, prev, seen, closed } = rg;
  let heapNode = rg.heapNode, heapF = rg.heapF, hSize = 0;
  const tLng = nodesLng[t], tLat = nodesLat[t];
  // Strictly admissible lower bound at 18-20 deg N (111.32*cos(20) = 104.6 km/deg, min weight 0.85 -> *0.845)
  const KX_H = 104.5 * 0.845, KY_H = 110.5 * 0.845;
  const push = (node, f) => {
    if (hSize >= heapNode.length) {
      const nextLen = heapNode.length * 2;
      const nn = new Int32Array(nextLen), nf = new Float64Array(nextLen);
      nn.set(heapNode); nf.set(heapF);
      rg.heapNode = heapNode = nn; rg.heapF = heapF = nf;
    }
    let i = hSize++;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heapF[p] <= f) break;
      heapNode[i] = heapNode[p]; heapF[i] = heapF[p];
      i = p;
    }
    heapNode[i] = node; heapF[i] = f;
  };
  const pop = () => {
    const top = heapNode[0];
    hSize--;
    if (hSize > 0) {
      const ln = heapNode[hSize], lf = heapF[hSize];
      let i = 0;
      const half = hSize >> 1;
      while (i < half) {
        let c = (i << 1) + 1;
        const r = c + 1;
        if (r < hSize && heapF[r] < heapF[c]) c = r;
        if (lf <= heapF[c]) break;
        heapNode[i] = heapNode[c]; heapF[i] = heapF[c];
        i = c;
      }
      heapNode[i] = ln; heapF[i] = lf;
    }
    return top;
  };
  seen[s] = gen; dist[s] = 0; prev[s] = -1;
  { const dx0 = (nodesLng[s] - tLng) * KX_H, dy0 = (nodesLat[s] - tLat) * KY_H; push(s, Math.sqrt(dx0 * dx0 + dy0 * dy0)); }
  while (hSize > 0) {
    const u = pop();
    if (closed[u] === gen) continue;
    closed[u] = gen;
    if (u === t) break;
    const du = dist[u], edges = adj[u];
    for (let i = 0; i < edges.length; i++) {
      const v = edges[i][0];
      if (closed[v] === gen) continue;
      const nd = du + edges[i][1];
      if (seen[v] !== gen || nd < dist[v]) {
        seen[v] = gen; dist[v] = nd; prev[v] = u;
        const dx = (nodesLng[v] - tLng) * KX_H, dy = (nodesLat[v] - tLat) * KY_H;
        push(v, nd + Math.sqrt(dx * dx + dy * dy));
      }
    }
  }
  if (seen[t] !== gen || prev[t] === -1) return { coords: [aLngLat, bLngLat], km: straightKm, routed: false, streets: [] };
  const nids = [];
  for (let cur = t; cur !== -1; cur = prev[cur]) nids.push(cur);
  nids.reverse();
  const streets = [];
  for (let i = 1; i < nids.length; i++) {
    const u = nids[i - 1], v = nids[i];
    const nm = rg.edgeNames.get(u < v ? u * 131072 + v : v * 131072 + u);
    if (nm && !streets.includes(nm)) { streets.push(nm); if (streets.length >= 3) break; }
  }
  const coords = [aLngLat, ...nids.map((i) => nodes[i]), bLngLat];
  let totalKm = 0;
  for (let i = 1; i < coords.length; i++) totalKm += haversineKm(coords[i - 1][0], coords[i - 1][1], coords[i][0], coords[i][1]);
  if (totalKm > straightKm * 2.8 + 2.0) return { coords: [aLngLat, bLngLat], km: straightKm, routed: false, streets: [] };
  return { coords, km: totalKm, routed: true, streets: streets.length ? streets : matchRoadNames(coords) };
}
