# Firefox 离线审计报告

## 结论

**通过。** `app/dist/index.html` 在 headless Firefox 159.0 下以 `file://` 打开、`offline: true` 断网运行：**外部请求 0，控制台错误/警告 0，页面异常 0**，12 个场景 × 桌面/手机共 **24 张截图**全部生成。与同版本 Chrome 对照，结构性一致；差异集中在文字换行/栅格化和几处引擎行为，详见下文。

## 被测版本

| 项 | 值 |
|---|---|
| 文件 | `app/dist/index.html` |
| 大小 | 974,969 字节 |
| SHA-256 | `EA8BEA3ADF230FF1414D8FDC9EBB979027367AAD15F84D2B54AB38245A2C18BF` |
| 构建时间 | 2026-12-06 14:22:12 |

> 审计期间该文件被并行构建更新过三次（956,929 → 966,555 → 974,969 字节）。本报告所有数字与截图都来自上表这一版并重新跑过。

## 环境与方法

- Playwright 1.65.1 / `playwright-core`，Firefox **159.0**（Playwright build 1572，Windows x64），headless。
- 上下文 `offline: true`；地址 `file:///C:/Users/admin/offshore48/app/dist/index.html`。
- 脚本 `app/tools/shoot-ff.js`：由 `app/tools/shoot.js` 复制，只把 `chromium.launch({executablePath: CHROME})` 换成 `firefox.launch({headless:true})`，输出目录改为 `app/shots/ff/`，并把请求/错误记录写成 `report.json`；其余逻辑不变（同一组 hash、`document.fonts.ready` + 1700 ms、截图后关闭上下文）。
- 视口：桌面 1440×900（DPR 1）、手机 390×844（DPR 2）。
- Chrome 对照：`app/tools/shoot-cr.js`，Chrome 158.0.8127.108，同版本成品、同一时间窗。

## 审计结果

| 指标 | 数值 |
|---|---|
| 加载页面数 | 24（12 场景 × 2 视口） |
| 请求事件 | **0**（见下方说明，这是 Playwright Firefox 的采集限制，不等于没有请求） |
| 外部请求（非 file/data/about/blob） | **0** |
| 控制台 error / warning | **0** |
| `pageerror`（未捕获异常） | **0** |
| 资源性能条目（`performance.getEntriesByType('resource')`） | **0** |
| `<link href>` / `<script src>` / `<img src>` / iframe 等外链 | **0** |
| CSP 违规事件（`securitypolicyviolation`） | **0** |
| 字体面 | 6 个全部 `loaded`（NR 正/斜、PM 400/500、SC Serif、SC Sans） |
| 横向滚动 | `scrollWidth = 390 = innerWidth` |

**关于 Firefox 的 0 个请求事件**：Playwright 的 Firefox 不会为 `file://` 顶层文档派发 `page.on('request')`（同一脚本在 Chrome/WebKit 各收到 24 次，全部指向该 HTML）。所以这里的 0 不能当作「零请求」的证据，改用以下四项交叉验证：

1. 24 个页面都正常渲染，标题、字体、SVG 数据齐全，没有加载失败页；
2. `performance.getEntriesByType('resource')` 为 0——如果页面去取 CSS/JS/字体/图片，这里会留下条目；
3. DOM 里没有任何外链加载标签，6 个字体全是 data URI；
4. CSP `default-src 'none'` 且 `securitypolicyviolation` 为 0，`navigator.onLine === false`。

## 与 Chrome 的差异

### 1. 像素差异：换行 + 文字栅格化

| 范围 | 平均绝对差 | 差值 >24/255 的像素 | 最差 32×32 块 |
|---|---|---|---|
| 桌面 12 页 | 0.80%–1.89% | 2.2%–5.9% | ≤ 59.4/255 |
| 手机 12 页 | 1.08%–3.34% | 2.4%–8.4% | ≤ 116.5/255 |

最大的 116.5 块出现在 `07-en-mob` 顶部：EN 模式下语言分段与统计文字的笔画整体横移约 1px，是字形推进宽度差异，不是元素错位（该页关键元素矩形与 Chrome 相差约 2.2px）。逐页数据见 `app/shots/pixel-diff.json`。

### 2. 字体

- 6 个内嵌字体全部加载成功，`document.fonts.check()` 全为 true。
- canvas 宽度与 Chrome 几乎相同：`SC Serif` 113.43px；`SC Sans` 151.73px（Chrome 151.75，差 0.02px）；`NR` 174.33px；`PM` 126px。
- 结论：没有回退到系统字体；0.02px 的差异来自 Firefox 自己的浮点推进舍入，就是换行位置略不同的来源。

### 3. 布局

- `#top`、`#stage`、`#mapwrap`、`#drawer`、`#tl`、`#map` 与 Chrome 完全相同；`#launch` 相差 0.03px。
- 唯一可见的整块位移：`#stats`（顶栏统计）x=520.23，Chrome 522.41，**左移 2.18px**；高度/宽度不变。原因是其中若干段文字的推进宽度在 Firefox 略窄，属文本排版差异。
- 390px 手机端存在与 WebKit 相同的「下一站 →」裁切问题：`.tl-left` 的 `scrollWidth=399`、`clientWidth=390`，`#next` 右边缘 399px（Chrome 380px），箭头被视口裁掉 9px。根因是 `.now` 弹性项分到 113.8px（Chrome 94.8px），`.steps` 被压到 149.9px（内容需 169px）。对照图 `app/shots/crops/next.png`。

### 4. SVG

- 计数与 Chrome 完全一致：606 个 `<path>`、40 个 `<circle>`、`#world` 5 个、`#overlay` 7 个、`#tlsvg` 113 个；无 `<image>`、无 `filter`、无 `foreignObject`。
- 84 个 `<text>` 中 **82 个**有非空 `getBBox()`；剩 2 个是**未启用的备选支线站点标签**（父元素 `g.mk.approx.alt` 的 `display` 为 `none`）。这 2 个标签的文本在 Chrome/WebKit 中是空字符串，在 Firefox 中是 `8a`/`8b`，但都不绘制——**零像素差异**，只是 DOM 内部状态不同。

### 5. 换行（可见差异）

- 引用行 `… · 2026-11-30`：Chrome/WebKit 在连字符后断行，日期拆成 `2026-11-` 和 `30`；Firefox 不拆日期，把整个 `2026-11-30` 推到下一行，导致该引用块多一行（`app/shots/crops/cite.png`，上排 Chrome/WebKit，下排 Chrome/Firefox）。
- 正文长句也会在相差一两个字符的位置换行（累计字宽差异），清单页因此比 Chrome 多出若干行。没有裁切或溢出，只是行数/行尾不同。

### 6. 触屏

- 点中站点块中心（S08）：三引擎都跳到 **SAT 16:35 / t=2435**。
- 点站点间空隙：三引擎都设为 **SAT 05:40 / t=1780**。
- 与 Chrome 唯一的差异仍是**亚像素命中边界**：触点 y=673.5、站点条从 673.6 开始时，Chrome 算点到站点、Firefox 算点空白；下移 6px 后完全一致。
- `(pointer: coarse)`/`(hover: none)` 均为 true；Playwright 的 `hasTouch` 不会设置 Firefox 的 `navigator.maxTouchPoints`（读数 0），真实设备不是这个值，这不是页面逻辑差异。双指缩放/惯性滚动未测。

### 7. 原生控件与焦点环

- 复选框：`accent-color` 生效，但未选中态由 UA 画——Firefox 为圆角、中灰边框；Chrome 直角、近黑；WebKit 圆角、浅灰（`app/shots/crops/chk.png`）。
- 打开清单页时焦点落在关闭按钮 `.x`（三引擎一致，`:focus-visible` 均为 true），**只有 Firefox 画出 2px 蓝色焦点环**，Chrome/WebKit 不画（`app/shots/crops/close.png`）。属 UA 焦点环绘制差异，不影响功能。

## 截图（`app/shots/ff/`，24 张）

```
01-home        02-sunset      03-night       04-drawer
05-cost        06-check       07-en          08-fjz
09-xincun      10-pass        11-dock-half   12-dock-full
```
每个场景各 `-desk.png`（1440×900）与 `-mob.png`（390×844 @2x）。`report.json` 是逐页请求/错误原始记录，`audit-stdout.txt` 是脚本输出。

## 局限（请连同结论一起看）

1. **Playwright 的 Firefox build 不等于用户机器上的 Firefox**，但同为 159.0 内核，差异主要在发行版设置/扩展。`file://` 下 Firefox 的请求采集限制已在上面说明。
2. **触屏是模拟的**：只验证 tap 与指针事件，没测双指缩放、惯性滚动、长按、真实接触面积。
3. 只覆盖 12 个 URL 状态、2 个视口、加载后 1.7s 的静态画面；没有覆盖悬停、键盘 Tab、打印、自动巡航全程、连续拖动。
4. 真实断网（飞行模式）未单独复测；`offline: true` 已关闭网络栈。

## 复现

```text
npx playwright@1.65.1 install webkit firefox
node app/tools/shoot-ff.js          # 截图 + 请求/错误审计，输出 app/shots/ff/
node app/tools/shoot-cr.js          # Chrome 对照，输出 app/shots/cr/
node app/tools/audit-compare.js     # 字体/布局/SVG/触屏探针，输出 app/shots/compare.json
python app/tools/diff-shots.py      # 逐页像素差，输出 app/shots/pixel-diff.json
python app/tools/make-crops.py      # 关键差异对照图，输出 app/shots/crops/
```
