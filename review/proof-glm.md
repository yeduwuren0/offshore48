# 逐字校对报告（GLM，只读）

输入：`review/proof-input.txt`（1097 行，route.json 路径 + 界面源码字符串）。每 150 行一段读完全文；关键疑似点已回查 `data/route.json` 与 `app/src/js/*.js` 原文核实（只读，未改任何文件）。

## 确定的错误

| # | 位置 | 原文片段 | 应改为 | 类型 |
|---|------|----------|--------|------|
| 1 | route.json/stops[14]/costs[0]/basis_user_zh | 「08:00–17:20（16:50 停入）；官方学生优惠仅写明…」 | 「16:50 停止入园」（同站 stops[13] 与 checklist[8] 均写全称「停止入园」） | 中文漏字 |
| 2 | app/src/js/4i-offshore-studio.js:326 zh | 「注意窗口硬红线：呆呆岛末班船 17:00 · 分界洲冬末班 18:30 · 猴岛 16:50 停入」 | 「分界洲**冬季**末班 18:30 · 猴岛 16:50 **停止入园**」（同文件 L410 的正确写法是「分界洲 · 冬季末班」） | 中文漏字 ×2 |
| 3 | route.json/verify_checklist[0]/our_estimate_zh ↔ app/src/js/4i-offshore-studio.js:419 zh | 分界洲末班离岛船同时存在三个值：checklist「已核实：2026-11-20 起营业 08:30–20:00，末班离岛船 20:00」；studio「分界洲 18:30 已收船…（冬季实测 18:30 已收船）」；stops[6] display 与 9-init.js:85「18:00 末班离岛船」 | 统一为一个口径：18:00 是文中自释的保守余量，但「18:30（11 月实测）」与「20:00（11-20 公告已核实）」互相矛盾，须二选一 | 事实性前后不一致（数字） |
| 4 | app/src/js/4i-offshore-studio.js:421 zh / 425 zh、en | 「改去清水湾自由灯塔看 18:02 日落」「VS 照我们走 · 18:02 日落 ✓」「the 18:02 sunset instead」 | 日落应为 18:07/18:08：route.json/meta/sun 自核数据三天为 18:07/18:08/18:08，studio 自带 12 月日历也是 12-17=18:06、12-21=18:08；「18:02」只与 12-01 的值吻合 | 事实性笔误（数字与自身数据矛盾） |
| 5 | route.json/verify_checklist[1]/our_estimate_en | 「boarding at No.1 Wanghai Ave (Xincun Dangjia Pier)」 | 「(Xincun **Danjia** Pier)」——「疍」拼音是 dàn；同一份文件 stops[10] 已用「(Danjia Bay)」，前后不一且 Dangjia 拼写错误 | 英文拼写 / 前后不一致 |
| 6 | route.json/stops[5]/hours/basis_user_zh ↔ hours/display_zh | basis「人民日报 2026-10-06 报道确认文化路 155 号门店早 07:00 已开火迎客」vs display/guide「08:30–23:00」「8:30 开门」 | 07:00 与 08:30 二者必有其一错（或注明 07:00 为备餐、08:30 为营业） | 数字前后不一致 |
| 7 | route.json/verify_checklist[2]/our_estimate_zh | 「滨河南夜市（海韵夜市街）位于滨河南路海韵广场，约 19:00 起开市至深夜」 | stops[4] 的口径是「滨河南**三横路**」「约 18:00 开，19:00 后全开」；路名与开市时间两处均不一致，应统一 | 事实性前后不一致 |
| 8 | route.json/verify_checklist[2]/our_estimate_en | 「Binhe South Night Market (Haiyun Square) opens ~19:00 until late」 | stops[4] en「opens about 18:00 and is fully open after 19:00」；同 #7 的英文侧 | 数字前后不一致（en） |
| 9 | route.json/meta/tiers/student_note_zh、en ↔ app/src/js/4i-offshore-studio.js:493 zh、en | 学生优惠可省额一处写「约 ¥100–125」，另一处写「可省约 ¥105–130」（同一概念=分界洲+猴岛两园） | 统一区间（按 122→61、154→110 精确计算为 ~¥105） | 数字前后不一致 |
| 10 | route.json/verify_checklist[5]/our_estimate_en | 「Confirmed: free entry Tue–Sun 09:00–17:00 (last entry 16:30), closed Mondays.」 | zh 有「周一闭馆**（法定节假日除外）**」及暑期延时说明，en 漏掉这一例外条件（会改变读者对节假日周一是否闭馆的判断） | 中英信息不对称 |
| 11 | route.json 多处 zh 字符串 | 「酸粉“料比粉多”」「四连体“疍家帽”圆顶主馆」「“海上街市”」用全角弯引号；其余 zh 文本（如「导航搜'海归小镇'」「问清'一人多少钱'」「'免费带路'」）用半角直引号 | 全文统一引号体系（约 26 处半角直引号 vs 3 处全角弯引号） | 标点全半角混用 |

## 存疑

| 位置 | 原文片段 | 为什么存疑 |
|------|----------|------------|
| route.json/stops[2]/hours/basis_user_zh | 「官网参馆指南」 | 疑为「参观指南」漏「观」；不排除「参馆」是有意缩写 |
| route.json/verify_checklist[5]/our_estimate_zh | 「暑期延时已于 8 月 30 日恢复」 | 8 月底暑期将尽，「恢复」语义反了（应说「结束/恢复常规时间」？）；无法确认原意 |
| route.json/stops[7]/hours/basis_user_zh | 「按冬季保险预留仍建议 18:00 前离岛」 | 「保险预留」疑为「保险起见」之误或漏「起见」 |
| app/src/js/5c-pass-ui.js（对照 4c-state.js:398） | zh 内嵌「TEAR STUB TO SAIL」，en 行为「TEAR STUB TO DEPART · LA-01」 | 同一元素出现两种英文标语，可能是有意的双版本 |
| app/src/js/4i-offshore-studio.js:222 en | 「TRANSPORT & PARTY (LIVE AA)」 | 「AA」是中式口语（AA 制均摊），英语读者困惑；可能面向懂中文的用户群 |
| route.json/alt_stops[1]/coord/basis_user_en | 「along Xinjian Rd (No. 245 corridor)」 | zh 还有「解放路一带」，en 漏一条街名；但同站 hours display en 已含 Jiefang Rd，危害有限 |
| route.json/stops[16]/hours/basis_user_en | 「confirmed Vibes Space Cafe in Li'an Pilot Zone」 | zh 还有「由北体大国际学院学生团队创办并已营业一年」，en 全部漏掉 |
| app/src/js/4h-portal-stamp.js:61 zh ↔ en | zh「对比昼夜灯光」无时刻，en「compare Day vs 19:40 Night」 | 19:40 只出现在 en 侧；可能是有意设计 |
| route.json/legs[12]/cost/basis_user_zh | 「步行约 0.0 公里」 | 疑为占位值未填实数 |
| route.json 内部格式 | 「中山东路141号」(stops[2]) vs「中山东路 141 号」(checklist[4])；「12·18」(4i:234) vs「12-18」(meta) vs「12/7–11」(4i:535) | 数字前后空格、日期分隔符三套写法并存，属格式不统一而非错字 |
| app/src/js/4g-routes.js:453 zh ↔ en | 「清水湾**自由**灯塔」vs「Clearwater Lighthouse」 | 「自由」是灯塔专名，en 丢弃后导航名可能对不上 |
| review/proof-input.txt:901 | 「4h-portal-stamp.js:405 en  Li\」 | 非源码错误：抽取脚本在 `Li\'an` 转义处截断；已核实源码原文为「Li'an sunset is ~18:07. Test how +60 min delay ripples:」，无错 |

## 最严重的 3 条

1. **#3 分界洲末班船 18:00/18:30/20:00 三个口径并存**——同一份资料里两处都自称「已核实/实测」，直接互斥，评委一眼即见的硬伤。
2. **#4 「18:02 日落」**——与全文自带的逐秒复核日出落数据（18:07/18:08）直接矛盾，且该数字被当卖点反复使用。
3. **#1/#2 「16:50 停入」「冬末班」两处漏字**——出现在面向用户展示的 UI 文案里，正是评委说的「图文错别字」高危区。

---
统计：读取 1097/1097 行（1–150、151–300、301–450、451–600、601–750、751–900、901–1050、1051–1097 共八段）；确定错误 11 条（上表 #1–#11，其中 #2 含同段两处漏字）；存疑 12 条。未发现中文错别字形近字（己/已、做/作类）；"住哪去"经核实是资料来源账号名（《住哪去：陵水…攻略》），非笔误，未列入。
