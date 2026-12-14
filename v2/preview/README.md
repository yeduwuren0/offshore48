# 离岸 48 小时 · 登船票开场

v2 本地构建与独立预览共用[登船票封面](../src/ui/LaunchCard.tsx)，沿用 v2 的路线、预算、时间、音效、巡航与地图。公开站点和决赛包未更新。

## 设计

1. **先选玩法。** 原来的地图、工具栏、航程表和开场弹窗同时出现。海报把首屏留给地点和路线，进入地图后再显示工具。
2. **用三个场景分辨路线。** 海岛帆船、日落灯塔、陵水酸粉分别对应三条路线。每条都写出代表地点。出发设置变化时，票面会列出排不下的站点。
3. **把决定行程的数字放在票根。** 站数、返校时间和预计人均费用随选择变化。修改日期、人数或交通时，票根保持可见。

## 动画与操作

- [海湾动画](../src/ui/boarding/Harbour.tsx) 在[海岸背景](../src/ui/boarding/bay.webp)上绘制海鸥、海面反光、灯塔光束和航迹。[渡船](../src/ui/boarding/ferry.ts)按船身、桅杆和甲板分层绘制。页面隐藏或离开封面时停止绘制。
- 点击「启航看全程」会盖章、撕下票根，海浪退去后开始巡航。「自由看图」通过圆形舷窗揭开地图。两段[转场](../src/ui/boarding/Departure.tsx)共用当前设置。巡航信息移到地图下方，避开船班栏。
- 普通首页跟随系统的「减少动态效果」设置。演示链接 `?demo=1` 和直接打开的独立 HTML 默认播放。用 `?motion=1` 或 `?motion=0` 可明确指定播放或关闭。封面左下的动效按钮控制本次访问的动画和转场。
- 封面获得焦点时，按 P 可启航，按 Esc 可进入自由看图。声音默认关闭，开启「潮声」后，启航时可听到船铃。

## 本地运行

从仓库根目录进入 `v2`。已安装依赖并准备好数据时，直接执行最后一行即可。

```powershell
Set-Location v2
npm ci
npm run prepare:data
npx vite --config preview/vite.config.ts
```

用 `npx vite build --config preview/vite.config.ts` 可生成独立的静态网页目录 `ops/tmp/boarding-preview/`。它和常规的 `v2/dist/` 相互独立。

## 素材与数据

背景 [lingshui.webp](../src/ui/boarding/lingshui.webp) 使用内置 ImageGen 生成，转存为 WebP。画面是陵水海岸的想象插画，灯塔、渡船与岸线的相对位置仅作构图用。三幅路线小图见 [routes.svg](../src/ui/boarding/routes.svg)，标志与控件见 [Marks.tsx](../src/ui/boarding/Marks.tsx)。[headline.woff2](../src/ui/boarding/headline.woff2) 为 Noto Serif SC 标题字子集，详见[字体许可](../src/ui/boarding/OFL.txt)。其余素材沿用[项目署名](../../THIRD_PARTY_NOTICES.md)。

票根按当前 v2 规划器显示。仓库首页的费用表以此前的决赛版为准，灯塔慢游和岸上吃货的时间与金额与 v2 有差异。

## 动画背景生成提示词

使用内置 ImageGen，以[原插画](../src/ui/boarding/lingshui.webp)为参考，移除画中的船、尾浪和海鸥，保留岸线及灯塔位置。结果转存为 [bay.webp](../src/ui/boarding/bay.webp)。

Edit this exact vintage Lingshui coast travel poster into a clean background plate for use in a layered animation. Preserve the original landscape format (1586x992, 16:10), colors, beautiful authentic lithograph grain, camera position, scale and framing EXACTLY. Do not zoom, pan, crop, redraw or restyle the scene. Remove ONLY (1) the large white ferry, the foam under and behind it, the curved white wake and the boat reflection in the bottom middle. Replace them with a continuous field of sunlit turquoise unoccupied water with natural light dappling and fine painterly wave texture carefully matching the surrounding sea. (2) Remove all three seagulls from the open blue sky above the hills, leaving plain clear blue ink-textured sky with the same color. No boats or birds anywhere. Leave all other areas unaltered, in particular the vivid blue sky, soft fluffy cream clouds on right, striped red lighthouse at 18% width, coastline, mountains, houses and the palm leaves, flowers and road at the left. No typography, no white border, no new objects.

## 海岸插画生成提示词

Use case: illustration-story. Create a single full bleed 16:10 landscape illustration for the background of an elegant Chinese travel website about Lingshui, Hainan. Artwork only. No text or typography anywhere.
A breathtaking sunlit South China Sea cove seen from a high winding coastal road, a vintage 1950s color lithograph travel poster with an exquisite contemporary editorial eye. Dramatic graphic diagonals, bold flattened layers of gouache and fine dry-brush details, subtle screen-printed ink grain. Deep Mediterranean BLUE sky fades to clear cyan near the horizon. Stunning jewel turquoise shallows with graphic sun sparkles, deep petrol teal sea, aquamarine swash, a warm ivory crescent sand beach, jagged layered mountains draped with emerald tropical vegetation and little white red-roofed houses. In the lower-left foreground framing the view are graphic shadowy palm fronds and some scarlet tropical flowers. A crisp, charming WHITE passenger ferry with vermilion roof trim in three-quarter view sailing towards the lower left, trailing a sweeping curved ivory wake through the turquoise in the lower middle. A beautiful red and ivory striped lighthouse, sunlit and clearly recognizable, on a rocky green promontory to the LEFT. A handful of small ivory seagulls glide through the sky, towering creamy summer cumulus around the distant mountains on the horizon. Fresh, bold, happy, highly art-directed, cinematic sense of scale.
IMPORTANT COMPOSITION for web overlay: place ALL focal objects in the LEFT 58% of the landscape. Lighthouse centered around x=17%, y=60%. Ferry around x=40%, y=77%, width ~14% of the canvas. Horizon at 56%. Keep the upper-left (x=0-55%, y=0-42%) deliberately empty uninterrupted rich medium-dark azure blue sky with subtle fine ink texture for type to be overlaid later. No palm or clouds in this empty area. The RIGHT 40% will be mostly obscured by the web interface so continue a natural panorama of sea, sky, mountains and white clouds there all the way to the edges. No border, no map, no UI elements, no logo, no text, no letters, no signage, no watermarks, no mockup.
