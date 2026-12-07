R1 补充：这台机器有本地代理 http://127.0.0.1:7897（mihomo），curl、Python 脚本访问外网（例如 nominatim.openstreetmap.org、overpass-api.de、各景区官网）出现 SSL 握手失败或超时时，在命令里显式走这个代理，例如 curl -x http://127.0.0.1:7897 ...。不要运行、修改或关闭「代理开关」和 D:\SakuraCat-Tools 下的任何东西，不要改系统代理设置。

另外两点提醒：
1. 坐标交叉核对时，Nominatim 对「黎安」「陵水」一带的名字可能匹配到外地同名点（之前出现过分界洲岛匹配到衡阳、新村港匹配到香港）。结果的 display_name 里必须含「陵水黎族自治县」才采用，否则作废并在 notes 里记录。
2. 总数以质量为先：核实不了的地点宁可删掉，也不要用 unverified 凑数。至少 20 个地点必须是 verified 或 likely，且营业时间、价格有来源。
