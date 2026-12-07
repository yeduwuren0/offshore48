G2 更新：网络问题已解决，请按下面的新情况调整，其余要求不变。

1. 这台机器有本地代理 http://127.0.0.1:7897（mihomo）。下载时在命令里显式走它，例如 curl -x http://127.0.0.1:7897 ...，Python 用 urllib 的 ProxyHandler 或 requests 的 proxies 参数。不要运行、修改或关闭「代理开关」和 D:\SakuraCat-Tools 下的任何东西，不要改系统代理设置。
2. 我已经通过 overpass-api.de 下载了范围内的 OSM 海岸线原始数据：research/geo/coast-osm-raw.json（Overpass JSON，out geom）。内容是 53 条 way，共 3142 个点，其中 21 条是闭合环（岛屿），32 条是开放线（大陆海岸片段，需要你按端点拼接，并结合范围框边界闭合成陆地多边形）。数据时间戳 2026-11-30T13:46Z，许可证 ODbL，署名「© OpenStreetMap contributors」。
3. 所以你的重点改为：
   a. 拼接开放线并闭合成陆地多边形（注意方向：OSM 海岸线陆地在左侧）。拼接后检查多边形有效、无自交。
   b. 通过代理用 Overpass 再补两层：潟湖和港湾水体（natural=water 或 water=lagoon/bay，以及 natural=bay），范围同上；黎安潟湖、新村潟湖要单独成 feature 并带 name_zh。
   c. 补两层给设计用的细节：主要道路（highway=trunk/primary/secondary，只要范围内的，用于画极简路网）、高铁线（railway=rail，名称含环岛或陵水站附近）。这两层同样简化到总大小可控。
   d. 其余（预览图、落在海里的 POI 检查、geo-notes.md）按原规格做。
4. 文件大小限制调整：base-map.geojson 仍不超过 600KB；道路和铁路单独放 research/geo/roads.geojson，不超过 250KB。
5. 完成后在汇报里写明：拼接后陆地多边形个数、岛屿个数、新增图层的要素数和大小，以及你对黎安半岛轮廓是否清晰的判断。
