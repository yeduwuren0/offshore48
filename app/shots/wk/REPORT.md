# WebKit（Safari 引擎）离线审计报告

## 结论

**通过。** `app/dist/index.html` 在 headless WebKit 27.2 下以 `file://` 打开、`offline: true` 断网运行：**外部请求 0，控制台错误/警告 0，页面异常 0**，12 个场景 × 桌面/手机共 **24 张截图**全部生成。与同版本 Chrome 对照，除文字栅格化和下面列出的几处引擎差异外，布局与 SVG 结构一致。

## 被测版本

| 项 | 值 |
|---|---|
| 文件 | `app/dist/index.html` |
| 大小 | 974,969 字节 |
| SHA-256 | `EA8BEA3ADF230FF1414D8FDC9EBB979027367AAD15F84D2B54AB38245A2C18BF` |
| 构建时间 | 2026-12-06 14:22:12 |

> 审计期间该文件被并行构建更新过三次（956,929 → 966,555 → 974,969 字节）。下面所有数字、截图、Chrome 对照图均来自上表这最后一版并重新跑过，不是中途版本。

## 环境与方法

- Playwright 1.65.1 / `playwright-core`，WebKit **27.2**（Playwright build 2388，Windows x64），headless。
- 上下文 `offline: true`；地址 `file:///C:/Users/admin/offshore48/app/dist/index.html`。
- 脚本 `app/tools/shoot-wk.js`：由 `app/tools/shoot.js` 复制，只把 `chromium.launch({executablePath: CHROME})` 换成 `webkit.launch({headless:true})`，输出目录改为 `app/shots/wk/`，并把请求/错误记录写成 `report.json`；其余逻辑不变（同一组 hash、`document.fonts.ready` + 1700 ms、截图后关闭上下文）。
- 视口：桌面 1440×900（DPR 1）、手机 390×844（DPR 2）。
- Chrome 对照：`app/tools/shoot-cr.js`（同一脚本，仅输出目录改为 `app/shots/cr/`），Chrome 158.0.8127.108，同版本成品、同一时间窗。

## 审计结果

| 指标 | 数值 |
|---|---|
| 加载页面数 | 24（12 场景 × 2 视口） |
| 请求事件 | 24，全部是 `file:///…/dist/index.html` 本身 |
| 唯一请求 | 1（`dist/index.html`） |
| 外部请求（非 file/data/about/blob） | **0** |
| 控制台 error / warning | **0** |
| `pageerror`（未捕获异常） | **0** |
| 资源性能条目（`performance.getEntriesByType('resource')`） | **0** |
| `<link href>` / `<script src>` / `<img src>` / iframe 等外链 | **0** |
| CSP 违规事件（`securitypolicyviolation`） | **0** |
| 字体面 | 6 个全部 `loaded`（NR 正/斜、PM 400/500、SC Serif、SC Sans） |
| 横向滚动 | `scrollWidth = 390 = innerWidth`（无页面级横向滚动） |

离线证据链：24 次 `request` 全部指向同一个本地 HTML；页面内没有外链标签；6 个 `@font-face` 全是 data URI；CSP 为 `default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'none'`，`navigator.onLine === false`。抽屉里的高德 `<a href>` 只有点击才离开页面，不属于加载请求。

## 与 Chrome 的差异

### 1. 像素差异：只有文字栅格化

整页逐像素比较（同一成品、同一视口、Chrome 为基线）：

| 范围 | 平均绝对差 | 差值 >24/255 的像素 | 最差 32×32 块 |
|---|---|---|---|
| 桌面 12 页 | 0.79%–1.71% | 2.4%–5.3% | ≤ 39.4/255 |
| 手机 12 页 | 1.01%–3.06% | 2.2%–7.9% | ≤ 56.9/255 |

差异集中在文字笔画边缘（亚像素抗锯齿），不是布局或图形错位：`#top/#drawer/#tl/#launch` 等关键矩形与 Chrome 完全相同（`stats` x=522.41，`launch` y=536.11，`drawer` 1036×404），SVG 元素计数也完全相同。逐页数据见 `app/shots/pixel-diff.json`，六宫格对照图见 `app/shots/crops/`。

### 2. 字体

- 6 个内嵌字体在 WebKit 中全部加载成功，`document.fonts.check()` 全为 true。
- 同一字符串的 canvas 宽度与 Chrome 完全一致：`SC Serif` 22px「离岸48小时」113.43px；`SC Sans` 14px「黎安试验区 · 起点/终点」151.75px；`NR` 22px 174.33px；`PM` 15px 126px。
- 结论：没有回退到系统字体，中文/英文/等宽字形都来自内嵌子集。

### 3. SVG 渲染

- 计数与 Chrome 完全一致：606 个 `<path>`、40 个 `<circle>`、`#world` 5 个子元素、`#overlay` 7 个、时间轴 `#tlsvg` 113 个；无 `<image>`、无 `filter`、无 `foreignObject`。
- 84 个 `<text>` 节点的 `getBBox()` 全部非空（Chrome 同样 0 个空盒）。
- `paint-order: stroke`、`vector-effect: non-scaling-stroke`、`mix-blend-mode`、`dvh`、`:has()` 等特性均支持（`CSS.supports` 全 true），海图描边、光晕、地理标签的实际截图与 Chrome 无结构性差异。

### 4. 触屏

测试方法：`hasTouch: true` + 390×844 上下文，用 `page.touchscreen.tap()` 点时间轴。

- 点中站点块中心（S08）：三个引擎都跳到 **SAT 16:35 / t=2435**，无报错。
- 点站点之间的空隙（30% 宽度）：三个引擎都设为 **SAT 05:40 / t=1780**。
- 唯一差异是**亚像素命中边界**：当触点 y=673.5、而站点条从 y=673.6 开始时，Chrome 把这一下算作点到站点块（跳到该站），WebKit 算作点空白（只设时间）。触点下移 6px（条中心）即完全一致。这是 0.1px 的边界判定，真实手指不会稳定落在该边界上。
- `(pointer: coarse)` 与 `(hover: none)` 在三个引擎中均为 true。注意 Playwright 的 `hasTouch` 不会设置 WebKit/Firefox 的 `navigator.maxTouchPoints`（读数 0，Chrome 1）；真实 iOS Safari 报告 5，这不是页面逻辑差异。

### 5. 手机端「下一站 →」被裁掉 9px（真实差异，建议修）

390px 宽、`dock=full` 时，`.tl-left` 的 `scrollWidth=399` 而 `clientWidth=390`：`.steps` 被压到 149.9px（内容需 169px），`#next` 右边缘到 399px，箭头和右边框被视口裁掉；Chrome 中 `#next` 右边缘为 380px，完整可见。

根因是 flex 分配差异，不是字体：同一个 `.now` 弹性项在 Chrome 分到 94.8px、WebKit 分到 113.8px，于是 WebKit 把 `.steps` 压到低于 min-content 并溢出。对照图 `app/shots/crops/next.png`（上排 Chrome/WebKit/差值）。Firefox 同样 399px；要修就在 CSS 侧，让 `.steps` 不参与收缩（本次按要求未改 `app/dist` 与 `app/src`）。

### 6. 原生控件由 UA 绘制，外观不同

- 复选框：`accent-color: var(--teal)` 在三个引擎都生效，但未选中态由 UA 画。Chrome 是直角、近黑边框；WebKit 是圆角、浅灰边框；Firefox 是圆角、中灰边框（`app/shots/crops/chk.png`）。
- 焦点环：打开清单页时焦点落在关闭按钮 `.x`（三者一致，`:focus-visible` 均为 true），但只有 Firefox 在截图里画出 2px 蓝色焦点环，Chrome/WebKit 不画（`app/shots/crops/close.png`）。属于 UA 焦点环绘制差异，不影响功能。

### 7. 换行

同一引用行 `… · 2026-11-30`：Chrome/WebKit 允许在连字符后断行，显示为 `2026-11-` / `30` 两行；Firefox 不拆日期，把整段 `2026-11-30` 推到下一行，导致该引用块整体多一行。正文长句也会因累计字宽差异在不同的字处换行（见 `app/shots/crops/cite.png`），均无裁切、无溢出。

## 截图（`app/shots/wk/`，24 张）

```
01-home        02-sunset      03-night       04-drawer
05-cost        06-check       07-en          08-fjz
09-xincun      10-pass        11-dock-half   12-dock-full
```
每个场景各 `-desk.png`（1440×900）与 `-mob.png`（390×844 @2x）。`report.json` 是逐页请求/错误原始记录，`audit-stdout.txt` 是脚本输出。

## 局限（请连同结论一起看）

1. **这是 WebKit 引擎，不是 macOS/iOS 的 Safari.app。** Windows 版 Playwright WebKit 与 Safari 共用渲染内核，但 UA 样式（复选框、焦点环）、`file://` 安全策略、系统字体回退、iOS 视口/安全区行为仍可能不同。真机 Safari 未测。
2. **触屏是模拟的**：只验证了 `touchscreen.tap` 与指针事件，没测双指缩放、惯性滚动、长按、真实手指的接触面积。
3. 只覆盖 12 个 URL 状态、2 个视口、加载后 1.7s 的静态画面；没有覆盖悬停、键盘 Tab、打印、自动巡航全程、连续拖动等交互。
4. 审计用的 `offline: true` 在 WebKit 中同时切断了网络栈；真实断网（飞行模式）下行为一致，但未单独复测。

## 复现

```text
npx playwright@1.65.1 install webkit firefox
node app/tools/shoot-wk.js          # 截图 + 请求/错误审计，输出 app/shots/wk/
node app/tools/shoot-cr.js          # Chrome 对照，输出 app/shots/cr/
node app/tools/audit-compare.js     # 字体/布局/SVG/触屏探针，输出 app/shots/compare.json
python app/tools/diff-shots.py      # 逐页像素差，输出 app/shots/pixel-diff.json
python app/tools/make-crops.py      # 关键差异对照图，输出 app/shots/crops/
```
