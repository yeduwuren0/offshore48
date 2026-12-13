# Task PH1：找陵水黎安的实景照片（授权明确的）

背景：比赛评委明确说，作品要「增加实景照片或纪实感，减少明显的 AI 生成感」，同时评分里有一条「素材授权是否清楚」。所以这次要找的是**真实拍摄、授权允许使用、能说清来源**的照片。先读 `BRIEF.md` 的硬规则，全部适用。

## 要找哪些（每个地点最多 3 张候选，宁缺毋滥）
1. 黎安潟湖（黎安港）：日落、桨板、岸边
2. 黎安国际教育创新试验区（滨海校区、海归小镇）
3. 滨河南夜市（陵水县城）、陵水县城街景
4. 陵水酸粉（食物）、陵水老字号小吃店
5. 分界洲岛（岛景、码头、缆车）
6. 海南疍家博物馆（建筑外观是竹笠形）
7. 新村港疍家渔排（海上房屋、渔排、夜景）、新村港早市（海鲜）
8. 南湾猴岛（猕猴、缆车）
9. 黎锦织造、黎族文化体验（陵水或海南）

## 只允许这些来源和协议
- 来源：Wikimedia Commons、Flickr（限 Creative Commons 筛选）、Unsplash、Pexels、Pixabay。
- 协议：CC0、公有领域、CC BY、CC BY-SA、Unsplash License、Pexels License、Pixabay License。
- **不要**：CC BY-NC、CC BY-ND、版权所有的图；携程、小红书、大众点评、新闻网站、百度图片上的图（授权不明）；任何需要登录或绕过限制才能下载的图。
- 找不到合规的就如实写找不到，**不要降低标准**。零张也是可以接受的结果。

## 必须是真的那个地方
- 只用图片自带的元数据来判断：标题、描述、分类（Commons category）、地理标注（GPS 坐标）。坐标必须落在陵水县范围内（纬度 18.28–18.75，经度 109.70–110.35），或分类/描述明确写着是该地点。
- 不要用海南其他地方（三亚、海口、万宁）的图冒充陵水。想收「海南泛用」的图，放进单独的 `regional` 分类，并写明「不是陵水」。
- 你不一定能看图。看不了就不要凭想象描述内容，只写元数据里有的信息。

## 每张入选的图要做的事
1. 下载原图到 `research/photos/raw/`，文件名 `<地点id>-<序号>.<原扩展名>`。
2. 缩小并转成 WebP 放到 `research/photos/web/`：长边 1200 px，质量约 72，**单张不超过 160 KB**。先检查本机有没有 Pillow（`python -c "import PIL"`），没有就在 `research/photos/.venv` 里装，不要装全局。
3. 在 `research/photos/manifest.json` 里登记，字段：
   `id`、`place_id`（用 `research/pois.json` 的 id，或 `lagoon`、`campus`、`fjz`、`tanka-museum`、`xincun-rafts`、`xincun-market`、`monkey-island`、`suanfen`、`li-brocade`、`binhe-night-market`、`regional`）、`file_web`、`file_raw`、`title`、`author`、`license`（用协议的标准简称）、`license_url`、`source_url`（图片页面）、`original_url`、`taken_date`（有就写）、`gps`（有就写）、`why_this_place`（凭哪条元数据确认是这个地方）、`attribution_line_en`（可直接印在作品里的一行署名，例如 `Photo: <作者>, CC BY 4.0, via Wikimedia Commons`）、`share_alike`（是否 CC BY-SA）、`confidence`（verified 表示 GPS 或分类确凿，likely 表示描述确凿，unverified 表示不确定）。
4. 生成一张拼图 `research/photos/contact-sheet.jpg`：所有 web 图缩成 320 px 宽的缩略图，每张下面印 `id` 和协议简称。总宽不超过 1600 px。这张图我会直接看。

## 额外文件
`research/photos/README.md`：每个地点找到几张、没找到的写原因、试过哪些来源和搜索词、任何协议上的风险（尤其是 CC BY-SA 的传染条款）。

## 网络
这台机器访问外网要走本机代理 `http://127.0.0.1:7897`，不稳时可改用 `http://127.0.0.1:18791`。Wikimedia 要带自定义 User-Agent（例如 `offshore48-research/0.1`）。遇到 `ECONNRESET` 就等 20 秒再继续，不要放弃整个任务。不要运行或修改「代理开关」和 `D:\SakuraCat-Tools`，不要改系统代理。

## 范围
只允许写 `research/photos/` 下的文件。不要改 `app/`、`data/`、`research/` 其他文件。不要开子代理，不要把任何 API Key 写进文件。

## 完成证据（worker_done 汇报里写）
入选总数、每个地点的数量、总文件大小、`manifest.json` 能被 `python -c "import json;json.load(open(path,encoding='utf-8'))"` 解析的结果、各协议各几张，以及你对「陵水本地图是否足够」的判断。
