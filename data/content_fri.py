"""Friday: campus -> heritage hall -> lagoon (sunset) -> Binhe South night market -> night 1 (county town).
Stop numbers match v1: 01 heritage hall, 02 lagoon, 03 Binhe South."""
from content import *  # noqa: F401,F403


def friday():
    st, lg = [], []
    at(0, "14:00")
    st.append(stop("S00", "origin", "campus", "黎安国际教育创新试验区", "Li'an International Education Innovation Pilot Zone", "黎安试验区", "Li'an campus",
                   *adv(0), hours("园区公共区域", "Public campus areas", [[0, 1440]], "likely", "起点，不受营业时间约束。", "Start point; not tied to opening hours."), [],
                   "周五 14:00 从试验区出发。跨镇的公交白天只有 9 路（原 91 路，17:00 末班，约 57 分钟一班），夜里只有夜 11 路（原 92 路，18:00–23:00，约 100 分钟一班），所以跨镇的路段都打车，两个人拼一辆，车费按人头摊。",
                   "We leave the pilot zone at 14:00 on Friday. Cross-town buses are thin: route 9 (the old 91) ends at 17:00 and runs about every 57 minutes, and the night service is route 11 (the old 92, 18:00–23:00, about every 100 minutes), so every cross-town leg is a ride-hail car, one car for two, fare split.",
                   "Before we leave the dorm Wi-Fi: bind a card to Alipay, test a ¥1 payment, and pocket some small notes. Street stalls are QR-first.",
                   poi_id="lian-campus-binhai", one_zh="没有围墙的中外合办大学园区，国际学生日常生活的原点。",
                   one_en="A wall-less campus shared by Chinese and foreign universities, where international students live.", sources=poi_sources("lian-campus-binhai"),
                   address=("黎安国际教育创新试验区滨海校区", "Binhai campus, Li'an Pilot Zone")))
    lg.append(taxi("L01", "S00", "S14", "campus", "liantown", "目的地搜'海归小镇'或'黎安镇'。", "Navigate to '海归小镇' (Haigui Xiaozhen) or 'Li'an Town'."))
    st.append(stop("S14", "stop", "liantown", "黎安海归小镇", "Li'an Returnee Town", "黎安海归小镇", "Li'an Returnee Town", *adv(65),
                   hours("全天开放", "Open all day", [[0, 1440]], "likely", "多篇游记写全天开放，没有官方时间表。", "Several travel write-ups say it is open all day; there is no official timetable."),
                   [cost("tickets", "街区免费；园内电动车可选", "Streets free; in-park e-cart optional", 0, 30, "likely", "街区免费；园内电动车约 30 元/小时，不租也能逛完。",
                         "Free to walk around; in-park e-carts are about ¥30 an hour and you can skip them.", optional=True)],
                   "坐标只到黎安镇，导航搜'海归小镇'。下午两点太阳大、遮阴少，所以只留不到一小时，戴帽子。",
                   "Our dot is only the Li'an town centre; navigate to '海归小镇'. Two o'clock is bright with little shade, so we stay under an hour. Wear a hat.",
                   "Pastel walls, thatched huts and water the colour of mouthwash. A short first stop close to campus. Bring a hat; there is almost no shade.",
                   themes=["sea"], poi_id="lian-haigui-town", sources=poi_sources("lian-haigui-town"), address=("黎安镇黎安半岛（海归小镇）", "Li'an Peninsula, Li'an Town (Returnee Town)")))
    lg.append(taxi("L02", "S14", "S01", "liantown", "ich", "两人拼一辆，滴滴提前 10 分钟叫。", "One car for two. Book ten minutes ahead."))
    st.append(stop("S01", "stop", "ich", "陵水非遗展览馆", "Lingshui Intangible Heritage Hall", "非遗馆·黎锦", "Li brocade hall", *adv(60),
                   hours("约 09:00–17:00（未公示，估计）", "≈ 09:00–17:00 (not published, est.)", [[540, 1020]], "estimate",
                         "资料里没有开放时间，参照同县的海南疍家博物馆 09:00–17:00 估计。工作日白天最稳，所以排在周五下午。",
                         "No published hours; assumed to match the county's Tanka Museum (09:00–17:00). Weekday daytime is the safest bet, hence Friday afternoon.",
                         "pois.json lingshui-ich-hall opening_hours null; analogue tanka-museum 09:00-17:00"),
                   [cost("tickets", "门票", "Entry", 0, 0, "likely", "报道说免费开放（2018 年的信息），以当天为准。", "Reported free, from a 2018 article. Confirm on the day.")],
                   "展馆开放时间没公示，工作日下午最稳。黎锦那面墙多停十分钟。万一闭馆，楼下的规划展照常开，或者提前去潟湖。",
                   "The hall doesn't publish its hours; weekday afternoons are the safest bet. Give the Li brocade wall ten extra minutes. If it's shut, the planning exhibition downstairs may be open, or head to the lagoon early.",
                   "Li brocade lives on the third floor of a city-planning building, which is not where I'd have looked. Find the backstrap loom: the weaver's own body keeps the threads tight. Admission was reported free; check Friday's opening hours before you go.",
                   themes=["li"], poi_id="lingshui-ich-hall", sources=poi_sources("lingshui-ich-hall"), address=("陵水城乡规划展览馆 3 楼（椰林镇）", "3/F, Lingshui Planning Exhibition Hall (Yelin Town)"),
                   culture_tag=tag("黎锦", "Li brocade", "Hand-woven textile of the Li people, Hainan's oldest residents. Li textile techniques were listed by UNESCO in 2009 as heritage in need of urgent safeguarding.")))
    lg.append(taxi("L03", "S01", "S02", "ich", "kayak", "目的地搜'黎安港码头'或'岭仔村'。", "Tell the driver 'Lí'ān Gǎng mǎtóu' (Li'an harbour pier)."))
    st.append(stop("S02", "stop", "kayak", "黎安港潟湖", "Li'an Harbour Lagoon", "黎安潟湖·日落", "Li'an lagoon sunset", *adv(80),
                   hours("潟湖全天开放；桨板约 08:00–18:00（估计）", "Lagoon open all day; boards ≈ 08:00–18:00 (est.)", [[0, 1440]], "verified",
                         "潟湖本身全天开放。桨板没有公示时段，参照同县水上项目白天班次估计 08:00–18:00。",
                         "The lagoon itself is open all day. Board hire has no published hours; assumed 08:00–18:00 like other water activities in the county.",
                         "pois.json lian-lagoon 全天开放 verified; board hours est from shuangfan-ocean-sports",
                         sub={"label_zh": "桨板", "label_en": "Board hire", "intervals": [[480, 1080]], "confidence": "estimate"}),
                   [cost("tickets", "桨板或拉地笼体验（可选）", "Paddle board or trap-hauling (optional)", 0, 200, "estimate",
                         "按项目或船次收费 50–200 元，没有公示是按人还是按次，到岸边先问清'一人多少钱'。不玩就是 0 元。",
                         "Priced by activity or boat at ¥50–200, with no published unit; ask 'how much per person?' on the shore. Skip it and it costs nothing.",
                         "pois.json lian-kayak-donglong 50-200 per item/trip, estimate; min 0 because optional", optional=True, water=True)],
                   "潟湖里几乎没浪，但水上项目请找有资质的经营者，穿救生衣，只在获准的内湖水域活动，别往东边的出海口去。桨板请在 18:00 前还，日落 18:07 前后坐在岸边看。傍晚蚊子多，带驱蚊液。",
                   "There are almost no waves in the lagoon, but book water activities with a qualified operator, wear a life jacket and stay in the designated lagoon area, away from the channel to the open sea on the east side. Return boards before 18:00, then watch the sun go down from the bank around 18:07. Bring mosquito spray.",
                   "The lagoon is a bathtub with a 40-metre plughole. Ask the operator what the rental costs per person, put the life jacket on before the board touches water, and stay inside. Then we sit on the bank and watch the sun drop straight into the water.",
                   themes=["sea", "sunset"], poi_id="lian-lagoon", view_sunset=True, sources=poi_sources("lian-lagoon") + poi_sources("lian-kayak-donglong"),
                   address=("黎安镇岭仔村 / 黎安港码头", "Lingzai Village / Li'an Harbour Pier"),
                   one_zh="8.48 平方公里的半封闭潟湖，只有一条 40 米宽水道通向外海，湖内几乎无浪。",
                   one_en="An 8.48 sq km semi-enclosed lagoon linked to the sea by a 40 m channel: glassy inside, breaking waves outside."))
    lg.append(taxi("L04", "S02", "S03", "kayak", "binhe", "天黑后黎安叫车可能要等，日落前就下单。", "Cars get scarce after dark out here. Book before the sun is fully down."))
    st.append(stop("S03", "stop", "binhe", "滨河南夜市（海韵夜市街）", "Binhe South Night Market", "滨河南夜市", "Binhe South market", *adv(80),
                   hours("约 18:00–次日 02:00（19:00 后全开）", "≈ 18:00–02:00 (fully open after 19:00)", [[1080, 1560]], "likely",
                         "住哪去的实测口径：约 18:00 开，19:00 后全开。平台写的 06:00–18:00 不对。",
                         "A local food guide's on-site report: opens about 18:00 and is fully open after 19:00. Listings that say 06:00–18:00 are wrong."),
                   [cost("food", "夜市晚饭", "Night-market dinner", 40, 90, "likely", "滨河南夜市人均 40–90 元，生蚝约 35 元一打，炒冰约 10 元。",
                         "About ¥40–90 a head: oysters around ¥35 a dozen, shaved ice around ¥10.")],
                   "县城本地人吃饭的地方，比新村夜市便宜。19:00 以后摊位才全开，约 19:05 到刚好挑位置。海鲜按份卖的，先问一份多少钱。",
                   "Where county-town locals eat, cheaper than Xincun's night market. Stalls are fully open after 19:00, so arriving around 19:05 gets you first pick. If seafood is sold by the portion, ask the price per portion first.",
                   "This is where Lingshui actually eats. Point, scan, sit on a plastic stool. Oysters run about ¥35 a dozen. 'Bú yào là' gets you no chili; 'wēi là' gets you a little.",
                   themes=["food", "night_market"], poi_id="binhenan-night-market", sources=poi_sources("binhenan-night-market"),
                   address=("椰林镇滨河南三横路（红日烧烤旁）", "Binhe South 3rd Cross Rd, Yelin (next to Hongri BBQ)")))
    lg.append(walk("L05", "S03", "N1", "binhe", "county", 15, 25, 20))
    return st, lg
