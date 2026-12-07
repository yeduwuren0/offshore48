网络已恢复（刚才是链路抖动，你被 ECONNRESET 打断，不是你的问题）。请继续，不要从头开始。

当前磁盘状态：research/pois.json 已有 44 条（verified 16、likely 25、unverified 3），来源都齐。但下面 22 条没有坐标，是你接下来的首要任务：
vibes-space-cafe, gangmenling-park, lian-kayak-donglong, longtouling, diaoluoshan, fengguo-waterfall, yetian-ancient-village, shuangfan-ocean-sports, awen-surf-club, tanka-museum, dan-art-museum, xincun-night-market, chengnan-startup-market, hu-shiguang-suanfen, anma-suanfen, zhengzong-suanfen-wang, lanwan-bibo-yupai, danjia-yuyue, laowen-goose, bifenggang-dessert, yunshang-niuling-coffee, dongdongyuan-studio

做法：
1. 经本机代理 http://127.0.0.1:7897 查 Nominatim 或 Overpass。结果的 display_name 必须含「陵水黎族自治县」才采用（之前出现过分界洲岛匹配到衡阳）。查不到就把 wgs84 写成 null、unverified_fields 加上 wgs84，不要用相近地点的坐标顶替。
2. 一个地点如果坐标和地址都确认不了，说明它很可能不够具体，考虑从 pois.json 删掉并在 pois-notes.md 写明原因。宁可少，不要凑数。
3. 按上一条规则变更补 basis 和 estimate 字段，产出 research/poi-verify-checklist.json 和 research/pois-notes.md。
4. 如果再遇到 ECONNRESET，等 20 秒再继续，不要放弃整个任务。
完成后照常 worker_done，汇报里给出最终条数、有坐标的条数、confidence 分布。
