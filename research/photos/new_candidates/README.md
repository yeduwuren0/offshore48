# 陵水实景图候选

以下照片均已目检，链接指向原始文件页。拍摄地点依据文件页、拍摄坐标和地形交叉核对；原片与网页版本的许可保持一致。WebP 为等比缩放和转码，画面保持完整。单图的 WebP 尺寸、字节、原文件及署名见 [candidates.json](./candidates.json)。

| 文件 | 画面与位置 | 推荐落点 |
| --- | --- | --- |
| [nasa-lagoons.webp](../web/nasa-lagoons.webp) | ISS 第 65 远征组于 2021 年 5 月 9 日拍摄。正中偏下的完整水域是黎安潟湖，左上只见部分新村潟湖。对照项目内 `sat-lagoon-hi.webp` 及文献图 1，两张图都能辨认黎安潟湖的西岸林地凸角、狭窄入海口和岸线。 | **S02 黎安港潟湖，首选。** [NASA 原图及元数据](https://eol.jsc.nasa.gov/SearchPhotos/photo.pl?frame=31198&mission=ISS065&roll=E) · [NASA 图片使用说明](https://eol.jsc.nasa.gov/collections/earthfromspace/faq.htm) · [双潟湖定位参照](https://www.mdpi.com/2072-4292/14/10/2373) |
| [xincun-rafts-close-2013.webp](../web/xincun-rafts-close-2013.webp) | Tanya Dedyukhina 于 2013 年 2 月 1 日拍摄。近景可见渔船、渔排与岸边。位置 18.412747, 109.969121。 | **S08 渔排或 S08a 岸边**，标明历史实拍。和现有两张渔排照片分别表现近景、概貌和俯瞰。 [原图和 CC BY 3.0 许可](https://commons.wikimedia.org/wiki/File:Lingshui_Hainan_-_panoramio_(22).jpg) |
| [xincun-rafts-wide-2013.webp](./xincun-rafts-wide-2013.webp) | Tanya Dedyukhina 与上一张同日、相近位置的另一张照片。取景更广，呈现船屋密集的水面。位置 18.412946, 109.968982。 | S08/S08a 备选。与近景择一，以免同一次拍摄占据两个名额。 [原图和 CC BY 3.0 许可](https://commons.wikimedia.org/wiki/File:Lingshui_Hainan_-_panoramio_(23).jpg) |
| [xincun-fishing-boats-2004.webp](./xincun-fishing-boats-2004.webp) | Aaron Zhu 于 2004 年 1 月 23 日拍摄，画面为带原始日期标记的一组渔船近照。位置 18.411378, 109.969711。 | S08/S08a 历史档案备选。 [原图和 CC BY-SA 3.0 许可](https://commons.wikimedia.org/wiki/File:LingShui_Fishing_Boats_-_panoramio.jpg) |
| [daidai-south.webp](../web/daidai-south.webp) | Charlie fong 于 2021 年 10 月 24 日拍摄的呆呆岛景区南岸沙滩。位置 18.386583, 109.982561。 | 呆呆岛探索点或呆呆岛船班场景，适用于白天画面。 [原图和 CC BY-SA 4.0 许可](https://commons.wikimedia.org/wiki/File:South_beach_in_Daidai_island_Lingshui_Hainan.jpg) |
| [daidai-sunrise.webp](../web/daidai-sunrise.webp) | Charlie fong 于 2021 年 10 月 25 日拍摄的同一海岸日出。位置 18.386619, 109.980744。 | 呆呆岛探索点备选；图注须保留「日出」。 [原图和 CC BY-SA 4.0 许可](https://commons.wikimedia.org/wiki/File:Sunrise_above_the_Daidai_peninsula_Lingshui.jpg) |
| [lingshui-railway-2024.webp](../web/lingshui-railway-2024.webp) | Slzkud 于 2024 年 2 月 8 日拍摄的陵水站站房及站前广场。照片可见「陵水站」站名，拍摄坐标 18.537616, 110.029282。 | 陵水站探索点 `lingshui-railway-station` 或双语交通提示。 [原图和 CC BY-SA 4.0 许可](https://commons.wikimedia.org/wiki/File:Lingshui_Railway_Station_2024_02_08_001.jpg) |

## 合入建议

- S02 优先选 `nasa-lagoons`，新增许可显示为「NASA 公共领域 / NASA public domain」，署名采用 NASA 指定格式。现有 `app/build.js` 的来源与许可验证需明确允许此图的 NASA 页面及图片使用说明。网页图片来源面板及 README 应相应列出 NASA。
- S08/S08a 需要补充视角时优先选一张 2013 年图；如果添加到 S08a，请保持「新村港历史实拍 / Historic view of Xincun Harbour」的语境。S10 保留无照片占位。
- 呆呆岛与陵水站已有独立探索点。若探索点抽屉尚未支持照片，可留待探索点照片接入后再合入。
- 仅将确认采用的 WebP 元数据加入主清单，并在 `app/photo-captions.json` 按真实站点配置图注。增加的 HTML 体积约为图片原始字节的 4/3，另有少量元数据；合入后运行发布检查。

## 查找范围和缺图记录

黎安国际教育创新试验区、黎安海归小镇、海南疍家博物馆和新村港渔港海鲜市场，仍未找到地点可核查且明确允许重用的相应场所照片。发布机构展示的图可以帮助辨识地点，需另取授权才能入库。Commons 的 `Xincun Harbour` 分类候选坐标存在与新村镇不一致的问题，本批采用另有新村近岸坐标并能辨认渔排的照片。[海南日报博物馆报道](https://res.hndaily.cn/file/news/20231009/cid_92_426864.html) · [CGTN 试验区探访](https://www.youtube.com/watch?v=WHDWh5_WDZ0) · [新村海鲜市场探访](https://www.youtube.com/watch?v=VGpoLa7vakM) · [Commons 分类页](https://commons.wikimedia.org/wiki/Category:Xincun_Harbour)

NASA 授权原文指示使用以下署名。

> Image courtesy of the Earth Science and Remote Sensing Unit, NASA Johnson Space Center

推荐附影像编号 `ISS065-E-31198` 与 NASA 原文件页。[NASA FAQ](https://eol.jsc.nasa.gov/faq/)
