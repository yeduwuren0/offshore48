# 离岸48小时 · Offshore 48 Hours

**在线体验 / Live Demo:** https://yeduwuren0.github.io/offshore48/

> 「创见黎安 FC-OPC Next iCreate 内容创作大赛」赛道 A（《城市出圈局：带国际室友，解锁48小时陵水》）交互式双语海岸旅行地图作品。

## 核心亮点

- **全双语 48 小时陵水海岸线导航**：覆盖黎安试验区、黎安海归小镇、陵水非遗展览馆、黎安潟湖、滨河南夜市、胡仕光陵水酸粉、分界洲岛、海南疍家博物馆、疍家海上渔排、新村海鲜早市、南湾猴岛与 Vibes 餐吧，每笔花销与营业时段均标注核验置信度与真实来源。
- **渐进式瓦片金字塔 + 纯离线秒级兜底**：联网状态下按视口缩放加载高清卫星（Esri `World_Imagery`）、地形（`World_Topo_Map`）与街道/海岸线（`World_Street_Map`）瓦片；断网状态下自动回退内置 WebP 离线底图与矢量路网，直接打开 `app/dist/index.html` 亦可离线体验。
- **实时推演与跨文化工具台**：
  - 出发时刻 / 交通方式（网约车、自驾、公交、电驴）/ 同行人数（1/2/4人 AA）实时重算；
  - 48 小时巡航自动播放（支持 0.5×/1×/2× 倍速、2.5D 倾角视角、自由/锁定镜头跟随）；
  - 时空拉帘对比昼夜与室友汇率视角、12 月潮汐赶海窗、学生证窗口实测、双语司机/点餐闪卡与拍立得航海明信片 PNG 导出。

## 本地构建与校验

```powershell
# 重新构建单文件成品（生成 app/dist/index.html）
node app/build.js

# 校验 507 项路线时间、预算、坐标与来源规则
python data/validate_route.py
```

可直接双击打开 [app/dist/index.html](app/dist/index.html) 离线浏览，或访问上方 GitHub Pages 在线版本。
