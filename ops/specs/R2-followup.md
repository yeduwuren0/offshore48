R2 追加任务（同一份 BRIEF，请先重读 `C:\Users\admin\offshore48\BRIEF.md`，里面"已定决策"第 2 条是新规则）。

背景：用户没有办法实地核实任何信息，所以你之前标 unverified、写 null 的交通和花费数字，现在要改成"有依据的估计区间"，而不是留空。你的 transport-notes.md 里那 5 条最不可靠的信息最需要处理。

## 要做的事
1. 逐条处理 `research/transport.json` 和 `research/costs.json` 里 `confidence` 为 `unverified` 的条目，以及值为 null 的 `minutes` / `cost_cny_pp`：
   - 能用同类数据推算的，给出区间，新增字段 `basis`，写清推算过程。例如"黎安到猴岛打车：按陵水站到分界洲岛 50-60 元（来源 X，里程 A 公里）和黎安到猴岛里程 B 公里按单价折算，区间 35-55"。
   - 把 `confidence` 改成 `estimate`（有依据的估计）。仍然没有任何依据可推的，保持 `null` 和 `unverified`，并在 notes 里说明为什么推不出来。
   - 来源互相矛盾的（例如 91 路 2 元对 6 元），保留两个来源，`cost_cny_pp` 取包含两者的区间 {min:2, max:6}，`basis` 写明矛盾，`confidence` 为 `estimate`。
2. 新增 `research/verify-checklist.json`：每个 `estimate` 和 `unverified` 项一条，字段：`id`、`item_zh`、`item_en`、`our_estimate`（区间或文字）、`how_to_verify_zh`、`how_to_verify_en`、`phone_or_channel`（优先官方电话、官方小程序名、12306、景区公众号，来自你查到的真实来源，不要编电话）、`impact`（high/medium/low，按这条信息写错会不会让游客白跑一趟来判断）。按 impact 从高到低排序。
3. 更新 `research/transport-notes.md`：删掉已解决的，剩下的写原因。
4. 完成后在汇报里给出：转成 `estimate` 的条数、仍为 `unverified` 的条数、checklist 条数和其中 `impact: high` 的条数。

## 范围
只允许改 `research/` 下上面列出的文件。不要把 API Key 写进任何文件。需要联网时，本机代理是 http://127.0.0.1:7897，命令里显式走它；不要运行或改动「代理开关」和 D:\SakuraCat-Tools，不要改系统代理。
