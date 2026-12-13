# 逐字校对报告（proof-input.txt）

## 确定的错误

| # | 位置 | 原文片段 | 应改为 | 类型 |
|---|------|----------|--------|------|
| 1 | route.json/alt_stops[1]/roommate_en | Plan B dinner: oysters, shrimp cakes and shaved ice. More tourist than Binhe South, but five minutes from your bed. | More touristy than Binhe South | 英文语法（tourist 应为形容词 touristy） |
| 2 | route.json/verify_checklist[1]/our_estimate_en | Public sources indicate boarding at No.1 Wanghai Ave (Xincun Dangjia Pier) | Xincun Tanka Pier | 英文专名不一致（全文其余均作 Tanka，中文为“疍家”，此处突然写成 Dangjia） |
| 3 | route.json/verify_checklist[2]/item_zh | Binhe 夜市、县城宾馆能否登记外国护照 | 滨河南夜市、县城宾馆能否登记外国护照 | 中英混用＋中英不一致（中文里混入英文“Binhe”；对应 item_en 只问宾馆，漏掉夜市） |
| 4 | route.json/verify_checklist[4]/item_en | Is the heritage hall open on Friday afternoon? | 需与中文一致：如 Is the heritage hall closed on Mondays, and which floor is open this week?（County Museum at 141 Zhongshan E Rd） | 中英不一致（item_zh 讲“周一闭馆＋当周开放楼层＋县博物馆在 141 号”，英文只剩一句“周五下午开吗”，整段信息对不上） |
| 5 | route.json/stops[14]/costs[0]/basis_user_zh | 2026-12 门船+索道 ¥154，08:00–17:20（16:50 停入） | 门票+索道 ¥154 | 用词错误/前后矛盾（同一费用的 label 是“门票（含往返缆车）”，猴岛没有“门船”，此处“门船”疑为“门票”之误） |

## 存疑

| 位置 | 原文片段 | 为什么存疑 |
|------|----------|-----------|
| route.json/legs[11]/cost/basis_user_zh | 资料里 80–120 元一船，两人均摊 40 元 | 80–120 均摊应是 40–60 元；写死 40 元像是只取了低端，不确定是否有意保守估算 |
| route.json/stops[10]/hours/display_zh | 蓝湾碧波 10:00–21:30；渔排本身全天在 | 与 verify_checklist[1] 的“10:30–14:30、16:30–21:30”对不上，可能是两个来源（Trip.com 与 2024 推广页）却未说明 |
| app/src/js/4i-offshore-studio.js:326 | 分界洲冬末班 18:30 | 与 9-init.js:85“分界洲 18:00 末班离岛船”、stops[7] 官方 20:00 三处口径不同，可能是“实测/官方/路线预留”混用但没写清 |
| route.json/stops[5]/hours/basis_user_zh | 人民日报 2026-10-06 报道确认文化路 155 号门店早 07:00 已开火迎客 | 与 display“08:30–23:00”、guide“8:30 开门”矛盾，可能是早年/早餐时段口径 |
| route.json/verify_checklist[2]/our_estimate_zh | 滨河南夜市（海韵夜市街）位于滨河南路海韵广场，约 19:00 起开市至深夜 | “滨河南路”与 stops[4] 的“滨河南三横路”不同；且“19:00 起开市”与 stops[4]“约 18:00 开”不一致 |
| route.json/verify_checklist[5]/our_estimate_zh | 暑期延时已于 8 月 30 日恢复 | “延时……恢复”语义别扭，疑漏“结束、恢复常规”之意，也可能是“恢复延时”的原意 |
| app/src/js/4c-state.js:377/378 | 从黎安半岛出发，带国际室友离岸过一个真实的周末 （en：From Li'an campus…） | 中文“半岛”英文写成“campus”，指称不同，但也可能是有意换成校园视角 |
| app/src/js/4i-offshore-studio.js:400 | 分界洲 （en：Boundary） | 其余英文一律用 Fenjiezhou，“Boundary”是直译，作为专名前后不统一 |
| route.json/stops[7]/guide_en | Bring water/snacks; last return boat is 18:00 (route leaves 13:15). | 中文同行有“观光车 40 元另收”，英文整句漏掉这笔费用 |
| app/src/js/4i-offshore-studio.js:419/441 | 18:02 日落 / 18:02 Raft Lights | “18:02”既是“渔排点灯”又被称作“日落”，而本机日出日落表周五日落为 18:07，可能只是氛围时点而非真实日落 |

读完 1097 行（第 1–1097 行），报 5 条确定错误、10 条存疑。
