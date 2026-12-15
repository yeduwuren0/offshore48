import type { UnpackedGeo } from './types';
import { WaterIndex, haversineKm } from './geo';

const GRID_CELL = 0.003; // ~330 m spatial bucket for fast lookups on HD graph
const JUNC_CELL = 0.0006; // ~65 m fine spatial bucket for road-junction linking
const NAME_CELL = 0.004;
const SNAP_CELL = 0.00012; // ~12 m node snap (preserves road centerlines accurately)
const EDGE_STRIDE = 1048576;

function cellKey(gx: number, gy: number): number {
  return (gx + 32768) * 65536 + (gy + 32768);
}

export interface RouteQueryResult {
  coords: [number, number][];
  km: number;
  routed: boolean;
  streets: string[];
}

export class RoadRouter {
  private readonly nodes: [number, number][] = [];
  private readonly nodesLng: Float64Array;
  private readonly nodesLat: Float64Array;
  private readonly adj: [number, number, number, string][][] = [];
  private readonly edgeNames = new Map<number, string>();
  private readonly grid = new Map<number, number[]>();
  private readonly namedGrid = new Map<number, [number, number, string][]>();
  private readonly component: Int32Array;
  private readonly dist: Float64Array;
  private readonly prev: Int32Array;
  private readonly seen: Uint32Array;
  private readonly closed: Uint32Array;
  private gen = 0;
  private heapNode: Int32Array;
  private heapF: Float64Array;
  private readonly water: WaterIndex;
  readonly landBridgeCount: number;

  constructor(geo: UnpackedGeo, waterIndex?: WaterIndex) {
    const water = waterIndex ?? new WaterIndex(geo);
    this.water = water;
    const buckets = new Map<number, number>();
    const parent: number[] = [];
    const nodePoly: number[] = [];
    let polySeq = 0;

    const find = (x: number): number => {
      while (parent[x] !== x) {
        parent[x] = parent[parent[x]];
        x = parent[x];
      }
      return x;
    };
    const union = (a: number, b: number): boolean => {
      const ra = find(a), rb = find(b);
      if (ra === rb) return false;
      parent[rb] = ra;
      return true;
    };

    const nodeAt = (lng: number, lat: number, pid: number): number => {
      const kx = Math.round(lng / SNAP_CELL);
      const ky = Math.round(lat / SNAP_CELL);
      const key = cellKey(kx, ky);
      const hit = buckets.get(key);
      if (hit != null) return hit;
      const id = this.nodes.length;
      this.nodes.push([lng, lat]);
      this.adj.push([]);
      parent.push(id);
      nodePoly.push(pid);
      buckets.set(key, id);
      return id;
    };

    const wtFor = (k: string): number =>
      k === 'motorway' || k === 'trunk' ? 0.85 : k === 'primary' ? 0.95 : k === 'secondary' ? 1.05 : 1.15;

    const addPoly = (pts: [number, number][], k: string, nm: string) => {
      const pid = polySeq++;
      const w = wtFor(k);
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i];
        const u = nodeAt(a[0], a[1], pid), v = nodeAt(b[0], b[1], pid);
        if (u === v) continue;
        const eKey = u < v ? u * EDGE_STRIDE + v : v * EDGE_STRIDE + u;
        if (nm && nm !== '规划路') this.edgeNames.set(eKey, nm);
        const km = haversineKm(this.nodes[u][0], this.nodes[u][1], this.nodes[v][0], this.nodes[v][1]);
        this.adj[u].push([v, km * w, km, nm]);
        this.adj[v].push([u, km * w, km, nm]);
        union(u, v);
      }
    };

    for (const r of geo.detail.roadNames) addPoly(r.c, r.k, r.n);
    for (const s of geo.detail.streets) addPoly(s.c, s.k, s.n || '');
    for (const r of geo.roads) addPoly(r.c, r.k, '');

    const N = this.nodes.length;
    this.nodesLng = new Float64Array(N);
    this.nodesLat = new Float64Array(N);
    const juncGrid = new Map<number, number[]>();
    for (let i = 0; i < N; i++) {
      this.nodesLng[i] = this.nodes[i][0];
      this.nodesLat[i] = this.nodes[i][1];
      const k = cellKey(Math.floor(this.nodes[i][0] / GRID_CELL), Math.floor(this.nodes[i][1] / GRID_CELL));
      let list = this.grid.get(k);
      if (!list) {
        list = [];
        this.grid.set(k, list);
      }
      list.push(i);
      const jk = cellKey(Math.floor(this.nodes[i][0] / JUNC_CELL), Math.floor(this.nodes[i][1] / JUNC_CELL));
      let jlist = juncGrid.get(jk);
      if (!jlist) {
        jlist = [];
        juncGrid.set(jk, jlist);
      }
      jlist.push(i);
    }

    const hasShortLink = (a: number, b: number): boolean => {
      const ea = this.adj[a];
      for (let k = 0; k < ea.length; k++) {
        const m = ea[k][0];
        if (m === b) return true;
        const em = this.adj[m];
        for (let q = 0; q < em.length; q++) {
          if (em[q][0] === b) return true;
        }
      }
      return false;
    };

    // 1. Link simplified OSM road junctions / dual-carriageways within <= 55 m on dry land
    //    (even when both roads belong to the same macro component via a 30 km coastal loop).
    let bridges = 0;
    for (let i = 0; i < N; i++) {
      const ni = this.nodes[i];
      const jx = Math.floor(ni[0] / JUNC_CELL);
      const jy = Math.floor(ni[1] / JUNC_CELL);
      let bestJ = -1;
      let bestKm = 0.055;
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const list = juncGrid.get(cellKey(jx + dx, jy + dy));
          if (!list) continue;
          for (let m = 0; m < list.length; m++) {
            const j = list[m];
            if (j <= i || nodePoly[i] === nodePoly[j]) continue;
            const nj = this.nodes[j];
            if (Math.abs(ni[0] - nj[0]) > 0.00058 || Math.abs(ni[1] - nj[1]) > 0.00055) continue;
            const km = haversineKm(ni[0], ni[1], nj[0], nj[1]);
            if (km < bestKm && !hasShortLink(i, j)) {
              bestKm = km;
              bestJ = j;
            }
          }
        }
      }
      if (bestJ >= 0 && !water.segmentCrossesWater(ni, this.nodes[bestJ])) {
        this.adj[i].push([bestJ, bestKm * 1.15, bestKm, '']);
        this.adj[bestJ].push([i, bestKm * 1.15, bestKm, '']);
        union(i, bestJ);
        bridges++;
      }
    }

    // 2. Link genuine on-land dead-end snap gaps (<= 180 m) that NEVER cross sea/lagoons.
    for (let i = 0; i < N; i++) {
      const deg = this.adj[i].length;
      if (deg > 2) continue;
      const ni = this.nodes[i];
      const gx = Math.floor(ni[0] / GRID_CELL);
      const gy = Math.floor(ni[1] / GRID_CELL);
      let bestDead = -1;
      let bestDeadKm = 0.18;
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const list = this.grid.get(cellKey(gx + dx, gy + dy));
          if (!list) continue;
          for (let m = 0; m < list.length; m++) {
            const j = list[m];
            if (j === i) continue;
            const nj = this.nodes[j];
            if (Math.abs(ni[0] - nj[0]) > 0.0022 || Math.abs(ni[1] - nj[1]) > 0.0022) continue;
            if (j > i && find(i) !== find(j)) {
              const km = haversineKm(ni[0], ni[1], nj[0], nj[1]);
              if (km <= 0.18 && !water.segmentCrossesWater(ni, nj)) {
                this.adj[i].push([j, km * 1.25, km, '']);
                this.adj[j].push([i, km * 1.25, km, '']);
                union(i, j);
                bridges++;
              }
            } else if (deg === 1 && nodePoly[i] !== nodePoly[j]) {
              const km = haversineKm(ni[0], ni[1], nj[0], nj[1]);
              if (km < bestDeadKm && !hasShortLink(i, j)) {
                bestDeadKm = km;
                bestDead = j;
              }
            }
          }
        }
      }
      if (bestDead >= 0 && !water.segmentCrossesWater(ni, this.nodes[bestDead])) {
        this.adj[i].push([bestDead, bestDeadKm * 1.25, bestDeadKm, '']);
        this.adj[bestDead].push([i, bestDeadKm * 1.25, bestDeadKm, '']);
        union(i, bestDead);
        bridges++;
      }
    }
    this.landBridgeCount = bridges;
    this.component = Int32Array.from(parent, (_, i) => find(i));

    // Build spatial index for named road lookups
    const indexNamed = (arr: { n?: string; c: [number, number][] }[]) => {
      for (const r of arr) {
        if (!r.n || r.n === '规划路') continue;
        for (const pt of r.c) {
          const k = cellKey(Math.floor(pt[0] / NAME_CELL), Math.floor(pt[1] / NAME_CELL));
          let b = this.namedGrid.get(k);
          if (!b) {
            b = [];
            this.namedGrid.set(k, b);
          }
          b.push([pt[0], pt[1], r.n]);
        }
      }
    };
    indexNamed(geo.detail.roadNames);
    indexNamed(geo.detail.streets);

    this.dist = new Float64Array(N);
    this.prev = new Int32Array(N);
    this.seen = new Uint32Array(N);
    this.closed = new Uint32Array(N);
    this.heapNode = new Int32Array(Math.max(256, N * 2));
    this.heapF = new Float64Array(Math.max(256, N * 2));
  }

  get nodeCount(): number {
    return this.nodes.length;
  }

  nearestNode(lng: number, lat: number, maxKm = 4.0, component?: number): { id: number; km: number } {
    const gx = Math.floor(lng / GRID_CELL);
    const gy = Math.floor(lat / GRID_CELL);
    let bestDry = -1;
    let bestDryKm = maxKm;
    let bestAny = -1;
    let bestAnyKm = maxKm;
    const pt: [number, number] = [lng, lat];
    const maxR = Math.ceil(maxKm / 0.3) + 1;
    for (let r = 0; r <= maxR; r++) {
      if (r > 1 && (r - 1) * 0.3 > bestDryKm) break;
      for (let dx = -r; dx <= r; dx++) {
        for (let dy = -r; dy <= r; dy++) {
          if (r > 0 && Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
          const list = this.grid.get(cellKey(gx + dx, gy + dy));
          if (!list) continue;
          for (let m = 0; m < list.length; m++) {
            const i = list[m];
            if (component !== undefined && this.component[i] !== component) continue;
            const nLng = this.nodesLng[i], nLat = this.nodesLat[i];
            if (Math.abs(nLng - lng) > 0.045 || Math.abs(nLat - lat) > 0.045) continue;
            const km = haversineKm(lng, lat, nLng, nLat);
            if (km < bestAnyKm) {
              bestAnyKm = km;
              bestAny = i;
            }
            if (km < bestDryKm && !this.water.segmentCrossesWater(pt, [nLng, nLat])) {
              bestDryKm = km;
              bestDry = i;
            }
          }
        }
      }
    }
    // Prefer a same-shore dry snap when reasonably close; fall back to unconstrained nearest for waterfront/offshore points.
    if (component !== undefined) return { id: bestDry, km: bestDryKm };
    if (bestDry >= 0 && (bestAny < 0 || bestDryKm <= bestAnyKm + 0.8)) {
      return { id: bestDry, km: bestDryKm };
    }
    return { id: bestAny, km: bestAnyKm };
  }

  matchRoadNames(coords: [number, number][]): string[] {
    if (!coords || coords.length < 2 || !this.namedGrid.size) return [];
    const found: string[] = [];
    const step = Math.max(1, Math.floor(coords.length / 8));
    for (let i = 0; i < coords.length; i += step) {
      const [px, py] = coords[i];
      const gx = Math.floor(px / NAME_CELL);
      const gy = Math.floor(py / NAME_CELL);
      let bestNm = '';
      let bestD2 = 0.0018 * 0.0018;
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const b = this.namedGrid.get(cellKey(gx + dx, gy + dy));
          if (!b) continue;
          for (let m = 0; m < b.length; m++) {
            const ddx = b[m][0] - px, ddy = b[m][1] - py;
            const d2 = ddx * ddx + ddy * ddy;
            if (d2 < bestD2) {
              bestD2 = d2;
              bestNm = b[m][2];
            }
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

  routeBetween(aLngLat: [number, number], bLngLat: [number, number], mode: string): RouteQueryResult {
    const straightKm = haversineKm(aLngLat[0], aLngLat[1], bLngLat[0], bLngLat[1]);
    const straightCrossesWater = this.water.segmentCrossesWater(aLngLat, bLngLat);
    if (mode === 'ferry' || mode === 'cable' || (mode === 'walk' && straightKm < 0.2 && !straightCrossesWater)) {
      return { coords: [aLngLat, bLngLat], km: straightKm, routed: true, streets: [] };
    }
    const start = this.nearestNode(...aLngLat);
    const end = this.nearestNode(...bLngLat);
    let s = start.id, t = end.id;
    if (s >= 0 && t >= 0 && this.component[s] !== this.component[t]) {
      // An isolated road can be slightly closer than a connected one. Only
      // switch to a same-shore connector within the 180 m road-gap allowance.
      const from = this.nearestNode(...aLngLat, Math.min(4, start.km + 0.18), this.component[t]);
      const to = this.nearestNode(...bLngLat, Math.min(4, end.km + 0.18), this.component[s]);
      if (from.id >= 0 && (to.id < 0 || from.km - start.km < to.km - end.km)) s = from.id;
      else if (to.id >= 0) t = to.id;
    }
    if (s < 0 || t < 0 || s === t) {
      return { coords: [aLngLat, bLngLat], km: straightKm, routed: false, streets: [] };
    }

    const gen = ++this.gen;
    const { nodes, nodesLng, nodesLat, adj, dist, prev, seen, closed } = this;
    let heapNode = this.heapNode;
    let heapF = this.heapF;
    let hSize = 0;
    const tLng = nodesLng[t], tLat = nodesLat[t];
    const KX_H = 104.5 * 0.845;
    const KY_H = 110.5 * 0.845;

    const push = (node: number, f: number) => {
      if (hSize >= heapNode.length) {
        const nextLen = heapNode.length * 2;
        const nn = new Int32Array(nextLen), nf = new Float64Array(nextLen);
        nn.set(heapNode);
        nf.set(heapF);
        this.heapNode = heapNode = nn;
        this.heapF = heapF = nf;
      }
      let i = hSize++;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heapF[p] <= f) break;
        heapNode[i] = heapNode[p];
        heapF[i] = heapF[p];
        i = p;
      }
      heapNode[i] = node;
      heapF[i] = f;
    };

    const pop = (): number => {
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
          heapNode[i] = heapNode[c];
          heapF[i] = heapF[c];
          i = c;
        }
        heapNode[i] = ln;
        heapF[i] = lf;
      }
      return top;
    };

    seen[s] = gen;
    dist[s] = 0;
    prev[s] = -1;
    {
      const dx0 = (nodesLng[s] - tLng) * KX_H;
      const dy0 = (nodesLat[s] - tLat) * KY_H;
      push(s, Math.sqrt(dx0 * dx0 + dy0 * dy0));
    }

    while (hSize > 0) {
      const u = pop();
      if (closed[u] === gen) continue;
      closed[u] = gen;
      if (u === t) break;
      const du = dist[u];
      const edges = adj[u];
      for (let i = 0; i < edges.length; i++) {
        const v = edges[i][0];
        if (closed[v] === gen) continue;
        const nd = du + edges[i][1];
        if (seen[v] !== gen || nd < dist[v]) {
          seen[v] = gen;
          dist[v] = nd;
          prev[v] = u;
          const dx = (nodesLng[v] - tLng) * KX_H;
          const dy = (nodesLat[v] - tLat) * KY_H;
          push(v, nd + Math.sqrt(dx * dx + dy * dy));
        }
      }
    }

    if (seen[t] !== gen || prev[t] === -1) {
      return { coords: [aLngLat, bLngLat], km: straightKm, routed: false, streets: [] };
    }
    const nids: number[] = [];
    for (let cur = t; cur !== -1; cur = prev[cur]) nids.push(cur);
    nids.reverse();

    const streets: string[] = [];
    for (let i = 1; i < nids.length; i++) {
      const u = nids[i - 1], v = nids[i];
      const nm = this.edgeNames.get(u < v ? u * EDGE_STRIDE + v : v * EDGE_STRIDE + u);
      if (nm && !streets.includes(nm)) {
        streets.push(nm);
        if (streets.length >= 3) break;
      }
    }
    const coords: [number, number][] = [aLngLat, ...nids.map((i) => nodes[i]), bLngLat];
    let totalKm = 0;
    for (let i = 1; i < coords.length; i++) {
      totalKm += haversineKm(coords[i - 1][0], coords[i - 1][1], coords[i][0], coords[i][1]);
    }
    // Never discard a valid OSM road path to draw a straight line across a lagoon/sea!
    // Around Lingshui's horseshoe lagoons, real coastal road loops legitimately span 3x–4.5x straight-line distance.
    if (!straightCrossesWater) {
      const maxAllowedKm = mode === 'walk' ? straightKm * 3.0 + 0.8 : Math.max(straightKm * 4.5 + 3.0, 12.0);
      if (totalKm > maxAllowedKm) {
        return { coords: [aLngLat, bLngLat], km: straightKm, routed: false, streets: [] };
      }
    }
    return { coords, km: totalKm, routed: true, streets: streets.length ? streets : this.matchRoadNames(coords) };
  }
}
