# Task R1：陵水/黎安 地点研究（DeepSeek V4 Pro）

先读 `C:\Users\admin\offshore48\BRIEF.md`，里面的硬规则全部适用。

## 背景
我们要为一位刚到黎安的国际学生，设计"带国际室友，解锁48小时陵水"的路线。起点是黎安（海南陵水黎安国际教育创新试验区）。你负责找出**候选地点**，供后面挑选和串线。

## 要做的事
1. 用联网搜索和抓取，找出陵水县和黎安周边**适合国际学生体验**的地点，按类别各给候选，总数 30 到 45 个：
   - 黎安本地：校园周边、黎安港/潟湖、黎安海滩与冲浪点、夜市和小吃街、咖啡店和共享空间
   - 陵水县内：分界洲岛、南湾猴岛、清水湾、椰田古寨、本地早市、陵水酸粉老店、海鲜加工和渔港、非遗和黎族苗族文化体验
   - 周边可达（车程 1 小时内）：只收真正值得单独跑一趟的
   - 吃：陵水酸粉、椰子饭、海鲜、本地糕点，给具体店名和人均
2. 每个地点按下方 schema 填写，写进 `research/pois.json`（一个 JSON 数组，UTF-8，缩进 2 空格）。
3. 对"查不到"的字段填 `null`，并把该字段名写进 `unverified_fields`。**不允许猜测补全。**
4. 写一份 `research/pois-notes.md`：你对每个类别的选择理由；哪些信息互相矛盾；哪些地点你怀疑已停业或改名；哪些信息你最不确定。

## schema（每个地点）
```json
{
  "id": "kebab-case 英文 id",
  "name_zh": "", "name_en": "",
  "category": "campus|sight|activity|food|cafe|nature|culture|market|nightlife",
  "address_zh": "",
  "wgs84": {"lat": 0, "lng": 0, "source_system": "gcj02|bd09|wgs84", "raw": {"lat": 0, "lng": 0}},
  "opening_hours": "原文，如 08:00-18:00；不确定写 null",
  "closed_days": "",
  "visit_minutes": {"min": 0, "max": 0},
  "cost_cny_pp": {"min": 0, "max": 0, "note": "门票/人均/按次"},
  "best_time": "dawn|morning|noon|afternoon|sunset|evening|night",
  "rain_ok": true,
  "one_liner_zh": "一句话，具体，不要写'风景优美'这类空话",
  "one_liner_en": "",
  "intl_student_tip": "给外国同学的实用提示：语言、支付、预约、文化礼仪",
  "photo_worthy": "能拍出什么画面（给视觉设计用）",
  "sources": [{"title": "", "url": "", "accessed": "2026-11-30"}],
  "confidence": "verified|likely|unverified",
  "unverified_fields": []
}
```

## 坐标
- 高德、腾讯地图坐标是 GCJ-02，百度是 BD-09，OSM 和 Google 国际版是 WGS84。`raw` 存来源原始值，`wgs84.lat/lng` 存换算后的值。换算用 Python 写个小函数并在 `research/coord.py` 留档。
- 抽 5 个地点，用第二个来源交叉核对坐标，误差大于 300 米的要在 notes 里列出来。

## 范围
- 只允许写 `research/pois.json`、`research/pois-notes.md`、`research/coord.py`。
- 不要安装全局软件，不要改其他目录。

## 完成证据
- `python -c "import json;d=json.load(open('research/pois.json',encoding='utf-8'));print(len(d))"` 的输出，要求 30 以上。
- 汇报里给出：`verified` / `likely` / `unverified` 各有多少个，以及你认为最不可靠的 3 条信息。
