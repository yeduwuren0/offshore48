# Task S1：只读审查 v1（GPT-6.2 Sol）

你是独立审查者，没有参与建造。**只读**：不要修改 `app/`、`data/`、`research/`、`design/` 里的任何文件。只允许写 `review/S1-sol.md`，临时脚本放 `review/tmp/`。

先读 `BRIEF.md`（硬规则）、`app/REPORT-B1.md`（建造者自评，不要当真，要验证）、`design/concepts-neon.md` 第三到七节。

## 审查对象
`data/route.json`、`data/validate_route.py`、`app/src/`、`app/dist/index.html`、`app/shots/`。

## 维度（按顺序，每条问题都要有证据：文件:行号、复现步骤或计算过程）
1. **正确性**：时间轴与时刻的映射（含被压缩的夜宿段）、营业状态判断、站点亮灭与上锁、拖动边界、切换语言后状态是否保持、键盘操作。找出评委会真实遇到的 bug。必要时用无头 Chrome 实际操作验证（本机 `C:\Program Files\Google\Chrome\Application\chrome.exe`，可复用 `app/tools/` 下的脚本）。
2. **数据诚实**：从 `route.json` 随机抽 12 个数字（价格、时长、营业时间），逐个追到 `research/` 下的来源条目核对。列出 UI 显示得比数据更确定的地方（例如 estimate 显示成 verified，近似坐标当精确点画）。核验率 51% 的分子分母怎么算的，是否前后一致。花费 679 到 1531 的加总是否正确，"两人均摊"的假设在 UI 上是否说清楚。
3. **路线物理可行性**：用 `data/` 里的交通数据和坐标，找不可能的段：打车时长与距离不符、末班公交或渡船之后还要乘坐、到站时已过营业时间或已错过日落。
4. **离线与隐私**：所有网络请求，localStorage、sessionStorage、cookie 的使用，字体，CSP。`file://` 下有没有功能会静默失败。
5. **双语文案**：翻译腔、中英不一致、禁用词（见 `concepts-neon.md` 第五节）、事实错误。每条给改写建议。
6. **触屏与无障碍**：pointer events、触摸拖动时页面滚动是否冲突、焦点顺序、夜航档文字对比度、`prefers-reduced-motion`。

## 输出
写 `review/S1-sol.md`：
- 开头不超过 5 行的总评。
- 按严重程度（blocker / major / minor）分组的问题列表。每条：位置、现象、证据、建议修复（尽量小的改动）。
- 最后单列"如果只能修 5 件事，修哪 5 件"。
- 不写表扬。不要重复建造者已承认的问题（弧线连线、新村拥挤、手机地图高度、未测 Safari 和 Firefox），除非你发现它们比自述更严重。

## 范围
- 需要联网时本机代理是 `http://127.0.0.1:7897`。不要运行或改动「代理开关」和 `D:\SakuraCat-Tools`，不要改系统代理。
- 不要把任何 API Key 写进文件。不要开子代理。

## 完成证据（worker_done 汇报里写）
问题数（blocker / major / minor 各几条），Top 5，以及你亲自在浏览器里复现过的问题有几条。
