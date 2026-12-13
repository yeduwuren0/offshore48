# 陵水黎安 实景照片（授权明确的图库）

更新后的网页展示 17 张照片，其中 16 张来自 Wikimedia Commons，1 张是 NASA 公共领域宇航员实拍。新增的黎安潟湖、新村港历史照片、呆呆岛和陵水站实拍的来源及署名见 [增补记录](new_candidates/README.md)。`manifest.json` 保存两批资料，应用实际展示的图片由 `app/photo-captions.json` 指定。

## 第一批图库记录

本节以下记录第一批筛查，共 17 张 Wikimedia Commons 候选。部分照片原载 Flickr 或 Panoramio，Commons 文件页保留原始出处和许可。

- 入选总数：**17 张**
- 分辨率与体积：web 版长边 1200 px（个别为满足 160 KB 上限降到 1000 px），WebP 质量约 72，逐张压缩到 ≤160 KB。web 合计约 1.72 MB，raw 合计约 48.0 MB。
- 拼图：`contact-sheet.jpg`（320 px 缩略图，标注 id 与协议，总宽 1280 px）
- 登记：`manifest.json`（字段见任务要求，另加 `web_px / bytes_web / bytes_raw`）

## 每个地点拿到几张

| place_id | 张数 | 说明 |
|---|---|---|
| `fjz`（分界洲岛） | 3 | 海湾/沙滩、景区入口、夜间岛影。GPS 落在陵水范围内。 |
| `monkey-island`（南湾猴岛） | 3 | 猕猴、海上缆车、海湾码头。分类/GPS 确凿。 |
| `xincun-rafts`（新村港疍家渔排） | 2 | 航拍渔排群、近景渔排。 |
| `binhe-night-market`（滨河南/县城街景） | 3 | 滨河夜景、滨河南岸楼盘、县城街景。属「陵水县城街景」而非夜市摊位特写。 |
| `suanfen`（陵水酸粉） | 2 | 赤岭村疍家小馆的酸粉，10 元一碗。GPS 在陵水。 |
| `li-brocade`（黎族文化体验） | 2 | 椰田古寨（陵水英州）的黎锦/织物商铺、船形屋。 |
| `lagoon`（黎安潟湖） | 1 | 仅一张：黎安镇环岛旅游公路段（去潟湖的路），**不是潟湖水面的照片**。 |
| `regional`（海南泛用，非陵水） | 1 | 保亭黎族妇女织黎锦。**明确不是陵水**，只作海南范围的黎锦参考。 |
| `campus`（黎安试验区/海归小镇） | 0 | 见下。 |
| `tanka-museum`（海南疍家博物馆） | 0 | 见下。 |
| `xincun-market`（新村港早市海鲜） | 0 | 见下。 |

合计 17 张。8 个地点有图，3 个地点零张（如实报告，没有降标准凑数）。

## 没找到的地点和原因

- **`campus` 黎安国际教育创新试验区 / 海归小镇**：Commons 上没有任何以该园区为主题的图片，按坐标 geosearch 半径 12 km 命中 0 张；只有「海南环岛旅游公路·陵水县黎安镇段」这类过境公路图，不能当作校园实景。**0 张。**
- **`tanka-museum` 海南疍家博物馆（竹笠形建筑）**：搜索「疍家博物馆 / Tanka Museum / 疍家」仅命中珠海博物馆的疍家人展品，非本馆；该馆 2022 年开放，Commons 尚无其建筑外观照片。**0 张。**
- **`xincun-market` 新村港早市（海鲜）**：没有可确认地点的新村早市照片；新村相关的图都是渔排（已收入 `xincun-rafts`）。宁缺毋滥。**0 张。**
- **`lagoon` 黎安潟湖水面**：Commons 无潟湖水面/日落/桨板的照片。只找到并收录了一张黎安镇的沿海公路（通往潟湖），已在 `why_this_place` 写明「是路段不是水面」，`confidence: likely`。

## 试过的来源与搜索词

- **Wikimedia Commons**（主要来源，全部入选图来自此）：
  - API：`list=search`（命名空间 File）、`list=geosearch`（按各 POI 的 WGS84 坐标半径 10–12 km）、`list=categorymembers`、`prop=imageinfo`（`extmetadata` 取 LicenseShortName / Artist / ImageDescription / Categories / GPS）。
  - 搜索词：`Lingshui`、`陵水`、`Li'an`、`黎安`、`黎安港`、`陵水 黎安`、`Fenjiezhou`、`分界洲岛`、`Nanwan Monkey`、`南湾猴岛 缆车`、`Tanka`、`疍家`、`疍家博物馆`、`Xincun`、`新村港`、`陵水 新村 渔排`、`Lingshui 酸粉`、`黎锦`、`黎族 织锦`、`椰田古寨`。
  - 目录：`Category:Lingshui Li Autonomous County` 及其子类 `Geography of…`、`Buildings in…`、`Category:Boundary Island`(+`Beaches of Boundary Island`)、`Category:Nanwan Monkey Island`(+`gondola lift`)、`Category:Tanka people`、`Category:Li people`。
- **Flickr / Unsplash / Pexels / Pixabay**：本次未产出可用图。原因：这些站点对陵水这种县级小众地点的覆盖比 Commons 还少，Flickr 需逐张核 CC 筛选且在无界面抓取下不易可靠判定协议；为避免误收版权图，最终只用 Commons 上已由社区审核、协议字段明确的图。**未降低标准。**
- 未对任何站点做登录、破解或绕过限制的抓取。

## 授权 / 协议风险（重要）

- 17 张全部为 **CC BY** 或 **CC BY-SA**，没有 CC BY-NC / CC BY-ND / 版权保留的图。协议分布：
  - **CC BY 3.0：6 张**
  - **CC BY-SA 4.0：6 张**
  - **CC BY-SA 3.0：4 张**
  - **CC BY-SA 2.0：1 张**
- **CC BY-SA 传染条款（share_alike = true，共 11 张）**：CC BY-SA 要求对图片的改编/衍生作品也以相同协议发布。如果作品里只是**原样引用**这些图、并在图旁给出署名与协议，一般只需署名 + 指明协议；但若对图做了裁切、调色、叠加文字等**改编**，则「改编后的那张图」需同样以 CC BY-SA 发布。含 SA 的图：`lagoon-1`、`fjz-3`、`xincun-rafts-1/2`、`suanfen-1/2`、`monkey-island-3`、`binhe-night-market-1/2/3`、`regional-1`。**非 SA（仅需署名，共 6 张）**：`fjz-1/2`、`li-brocade-1/2`、`monkey-island-1/2`（CC BY 3.0）。
- 每张可直接印在作品里的一行英文署名见 `manifest.json` 的 `attribution_line_en`，例如 `Photo: 江上清风1961, CC BY 3.0, via Wikimedia Commons`。CC BY-SA 作品建议再补一行 `License: CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/)`。
- **地名归属风险**：`li-brocade-1/2`（椰田古寨）的 Commons 分类被上传者误标到 "Sanya"，但标题「椰田古寨」是陵水英州镇的黎苗文化景区，且 GPS(18.439,109.847) 落在陵水范围内，故标 `confidence: likely` 并在 `why_this_place` 写明，使用时请知悉这一点。
- `regional-1` 明确是**保亭**、不是陵水，只可用于海南泛用语境，且同样为 CC BY-SA 4.0。

## 技术备注（原始文件）

- 9 张的 `raw/` 是**原始上传尺寸**（完整原图）。
- 8 张（`li-brocade-2`、`monkey-island-1/2/3`、`binhe-night-market-1/2/3`、`regional-1`）的 `raw/` 是 **Commons 1280 px 官方缩略图**，非全尺寸原图：直接抓原图时 Wikimedia 上传服务器持续返回 `HTTP 429 Too Many Requests`，按任务「遇 ECONNRESET 等 20 秒再继续」的精神做了长退避仍限流，为不拖垮任务改用官方 1280 px 缩略图（其长边已高于 web 目标 1200 px，不影响成品）。`original_url` 字段仍保留原图直链，需要全尺寸时可在不限流时重新下载。
- 环境：Windows + Python 3.12，Pillow 11.3.0（本机已装，未新建 venv、未装全局包）。外网走本机代理 `http://127.0.0.1:18791`（`7897` 端口在本机未监听，已改用备用端口），Wikimedia 请求带 `User-Agent: offshore48-research/0.1`。
- `manifest.json` 用 `python -c "import json;json.load(open(path,encoding='utf-8'))"` 可正常解析。
