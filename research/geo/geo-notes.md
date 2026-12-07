# 离线底图数据说明（G2 · 陵水/黎安海岸线）

日期：2026-11-30 · 数据范围（WGS84）：lat 18.28–18.72，lng 109.85–110.30

## 产出物

| 文件 | 内容 | 大小 |
|---|---|---|
| `base-map.geojson` | land（大陆 21 片 + 岛屿 22 个）+ water_bodies（潟湖/水库/河/海）两图层 | 157 KB / 62 features / 5725 点 |
| `roads.geojson` | 公路（motorway/trunk/primary/secondary）+ 环岛高铁 | 175 KB / 456 features |
| `base-map-preview.png` | 预览图（陆/水异色、经纬刻度、路网、高铁、POI） | 215 KB |
| `poi-anchors.json` | 叠加用 POI 锚点（含来源） | 1.2 KB |

## 数据来源与许可证

**全部几何数据来自 OpenStreetMap，许可证 ODbL 1.0，署名「© OpenStreetMap contributors」。**
作品页脚/关于页需带这句话（ODbL 要求）。

- **海岸线**：OSM `natural=coastline`，两条互相印证的获取路径，结果一致（53 条 way、3142 个原始顶点）：
  1. 协调者经 overpass-api.de 下载的 `coast-osm-raw.json`（timestamp 2026-11-30T13:46Z）；
  2. 我经 api.openstreetmap.org `/api/0.6/map` 分 5×5 tile 直连抓取（见 `fetch_tiles.py`/`extract_tiles.py`，cache 已清理，脚本可复现）。
- **潟湖/水体**：OSM `natural=bay` / `natural=water` multipolygon —— 新村潟湖（rel 15578953，约 21.2 km²）、黎安潟湖（rel 15578954，约 8.27 km²），各自单独成 feature 并带 `name_zh`；另有走装/小妹/黎跃/黎万水库等 19 个水体 feature，以及一个 `kind=sea` 的海面背景多边形（范围框减去陆地和水体）。
- **道路/高铁**：同一批 tile 里的 `highway=motorway/trunk/primary/secondary`（346 way）与 `railway=rail`（海南东环高速线，即环岛高铁东段，111 way，`highspeed=yes`）。
- `lingshui-county.geojson`（先前已存在的阿里云 DataV 县界）仅用于**交叉验证**陆地面的归属（陆地 polygon 与县界重叠 72.8%），未用于产出几何。DataV 县界本身 ~400 点、粗精度，不满足 200 m 顶点间距目标，故未采用其几何。

## 精度与简化

- 原始海岸线顶点间距：平均 ~30–60 m（OSM PGS/Bing 来源），远优于 200 m 目标。
- Douglas-Peucker 简化（shapely `simplify(preserve_topology=True)`）：
  - 陆地/水体容差 **0.00015°**（≤0.0003° 上限）。简化后实测平均顶点间距：**陆地 156 m（主陆 159 m、岛屿 93 m）、水体 165 m**，均满足「平均不大于 200 m」。
  - 道路/铁路容差 **0.0003°**。
  - 海岸线简化前 3142 点 → 简化后 land+water 图层共 5688 点（含所有岛屿环、潟湖环、水库环；仅海岸部分约 3400 → ~2200 点）。
- 拼接：32 条开放海岸 way 按端点节点 ID 拼成 1 条大陆海岸链（西南角 18.38 入框、东北角 18.66 出框），与范围框矩形做 polygonize 取陆地 face（用县界重叠验证）；21 条闭合环为岛屿；另有 1 个「分界洲岛」由 2 条未闭合 way 拼接后按 relation 19260764（place=island）命名闭合。产出 land 图层 = 大陆 21 片（被陵水河等完全横穿的水体自然切开，渲染上等价于带洞整体）+ 岛屿 22 个（含潟湖内的 8 个无名小岛，岛屿环不与水体做差运算，避免潟湖中小岛被水多边形吞掉）。

## POI 落海检查

`research/pois.json` 不存在，故用 `research/transport.json` 中唯一可解析坐标（高德 GCJ-02 试验区公交站 18.3948, 110.0236，经 `research/coord.py` 转 WGS84 = 18.396441, 110.019366），另取 OSM 节点锚点（陵水站、南湾猴岛、新村码头生态停车场、新村镇、黎安镇、分界洲岛质心）共 7 个点叠加。

**落在海里的陆上 POI：没有。** 7 个点全部落在陆地上；transport.json 的 GCJ 转换结果与 OSM 试验区节点（110.01929, 18.39641）相距约 100 m，互为印证。

## 试过但失败/不可用的来源

- **overpass-api.de 直连**：TLS 握手被打断（SSL EOF），不稳定；协调者经本地代理下载成功，我后续经代理也多次 SSL EOF。
- **Overpass 镜像**（2026-11-30 实测）：overpass.kumi.systems、overpass.private.coffee 超时；maps.mail.ru 504；overpass.openstreetmap.ru / overpass.osm.jp SSL EOF；overpass.osm.ch 可连但**数据库为空**（返回 0 elements）。最终潟湖/道路/高铁层没有走 Overpass，改走 api.openstreetmap.org `/api/0.6/map` tile 抓取（该域名可直连，成功率 100%）。
- **Nominatim**：可用但不稳（需重试）；搜索「分界洲岛」返回了湖南衡阳的错误结果（中文地名检索质量差，已弃用，改用 OSM relation 19260764 直接取）。
- **Natural Earth 10m**：未采用——naciscdn.org 不可达，且 10m 海岸线在该区域顶点间距数公里，精度不达标。OSM 数据已足够，无需兜底。
- **osmdata.openstreetmap.de land-polygons**：可访问但整包数百 MB，未采用。

## 数据中最不放心的部分

1. **分界洲岛的闭合环是拼接补的**：OSM 上该岛由 2 条未按节点闭合的 way 组成（缺口约 500 m 弧线未连接），我按 relation 19260764 语义强行闭合。岛的质心 (110.1965, 18.5783) 与 relation 成员完全一致，但外环东南侧的精确形状以 2 条 way 的端点连线为准，可能与实际海岸有 ~50 m 级偏差。**建议有网络时用卫星图目检该岛轮廓**。
2. 海岸线部分 way 的 `source` 标签是较老的 PGS 进口（其余为 PGS & Bing），在滩涂/养殖塘密集的潟湖岸段，OSM 海岸线的现势性弱于县城建成区；潟湖岸线以 `natural=bay` 多边形为准，两套数据在潟湖边缘存在 10–50 m 级的互相覆盖（我以 bay 多边形挖洞，海岸线为外围，视觉上一致）。
3. 「呆呆岛」在 OSM 中无此名称（它是南湾半岛一侧的景区化命名沙滩/小岛），底图中对应位置为南湾半岛上的陆地，无独立岛屿 feature；如需在地图上标注，用 `poi-anchors.json` 之外的 POI 数据（G1 的 pois.json 定稿后）。
4. 融创日岛（人工岛，0.56 km²）、加井岛（0.17 km²）等岛屿位置取自 OSM；加井岛在 OSM 中的位置 (110.287, 18.650) 靠近范围框东北角，属万宁方向，与部分中文攻略描述的「石梅湾外」一致，无矛盾。
5. 道路层含 346 way（含环岛高速 G98=motorway、海榆东线等），未剔除短支线；高铁线为「海南东环高速线」116 way 合并简化。设计用极简路网时建议前端只取 motorway/trunk + hsr。

## 复现脚本（均在 research/geo/）

`fetch_tiles.py`（OSM 主 API 抓 5×5 tile，代理后备）→ `extract_tiles.py`（合并去重）→ `build_layers.py`（拼接/挖洞/简化/输出）→ `build_pois.py`（POI 锚点）→ `render_preview.py`（预览图）。`process_coast.py` 为 coast-osm-raw.json 路径的对照实现。

## 前端使用注意

- GeoJSON 为 RFC 7946 默认 CRS（WGS84），外环按 CCW 方向输出；陆地 feature 的 `interiors` 是潟湖/水库（渲染时当水色画即可，或直接用 water_bodies 图层覆盖）。
- `kind=sea` 是范围框减去陆地/水体的背景海面；若只用 land+water_bodies 两层叠画即可得到完整陆海分离效果。
