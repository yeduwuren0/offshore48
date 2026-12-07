# Task G2：离线底图数据（陵水/黎安海岸线）（GLM-5.3）

先读 `C:\Users\admin\offshore48\BRIEF.md`，里面的硬规则全部适用。

## 背景
作品是一张离线的自绘矢量海图，不使用在线地图瓦片。海岸线必须是真实的，陵水和黎安的本地评委一眼就能认出湾口、潟湖和半岛。前端工程师需要一份可以直接投影成 SVG 的 WGS84 海岸线数据。

## 范围
- 范围框（WGS84）：纬度 18.28 到 18.72，经度 109.85 到 110.30。
- 必须能清楚辨认：黎安半岛和黎安潟湖、新村港和新村潟湖、南湾半岛、清水湾、分界洲岛一带的海岸、小岛（如呆呆岛）。
- 精度目标：海岸线顶点间距平均不大于 200 米。400 个点的县界不合格。

## 这台机器的网络情况（已实测）
- 连不上：overpass-api.de、overpass.kumi.systems、naciscdn.org（Natural Earth 直连）。
- 能连：`nominatim.openstreetmap.org`（返回 polygon_geojson，调用间隔至少 1.2 秒，带 User-Agent）、`geo.datav.aliyun.com`、`cdn.jsdelivr.net`、`gh-proxy.com`（代理 GitHub raw）、`osmdata.openstreetmap.de`（可访问，但 land-polygons 压缩包非常大，不要整包下载）。
- 其他来源（Geofabrik、BBBike 区域提取、其他 Overpass 镜像、OSM 瓦片等）请自己探测，不要假设可用。

## 要做的事
1. 找到能满足精度目标的来源，下载并裁剪到范围框。优先顺序：OSM 海岸线或 land polygons（精度最高）；Nominatim 对具体要素（半岛、岛、潟湖、海湾）返回的 polygon；Natural Earth 10m 只能做兜底，且要在报告里写明精度不足。
2. 输出 `research/geo/base-map.geojson`：FeatureCollection，WGS84，至少含 `land`（陆地多边形）和 `water_bodies`（潟湖、港湾）两个 layer 属性，每个 feature 带 `source` 和 `license`。
3. 用 matplotlib 画一张预览 `research/geo/base-map-preview.png`（陆地和水体不同色，标出经纬度刻度），把已有的 POI 点叠上去：读 `research/pois.json`（如果已存在），不存在就用 `research/transport.json` 里能解析出的坐标。**落在海里的陆上景点要列出来**，这是坐标错误的信号。
4. 写 `research/geo/geo-notes.md`：用了哪些来源、各自的精度和许可证（OSM 数据是 ODbL，需要署名）、试过但失败的来源和原因、数据中你最不放心的部分。
5. 文件大小：`base-map.geojson` 控制在 600KB 以内。需要简化时用 Douglas-Peucker，容差不大于 0.0003 度，并在 notes 里写明简化前后的点数。

## 范围限制
- 只允许写 `research/geo/` 下的文件。不要改其他目录，不要安装全局软件（项目内的 venv 可以）。
- 不要把任何 API Key 写进文件。

## 完成证据
- `base-map.geojson` 的 feature 数、总点数、文件大小。
- 预览图路径，以及你对预览图的一句话判断（黎安半岛和潟湖是否清晰可辨）。
- 落在海里的陆上 POI 列表（没有就写没有）。
