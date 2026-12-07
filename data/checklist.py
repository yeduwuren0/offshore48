"""Pre-departure checklist, generated from the route's own uncertainty.

Every item points at a route object (`refs`) and, for transport items, at the leg to jump to (`leg`).
Items from research/verify-checklist.json are kept only when they still bear on the route as planned
(V02 is dropped: the plan does not rely on the night bus; V07/V09/V10 are about arrival and rentals, not this route).
"""
from bcommon import *  # noqa: F401,F403

IMPACT = {"high": 0, "medium": 1, "low": 2}


def item(id, impact, zh, en, est_zh, est_en, how_zh, how_en, channel_zh, channel_en, refs, leg=None, when_zh=None, when_en=None, dev=""):
    d = {"id": id, "impact": impact, "item_zh": zh, "item_en": en, "our_estimate_zh": est_zh, "our_estimate_en": est_en,
         "how_zh": how_zh, "how_en": how_en, "channel_zh": channel_zh, "channel_en": channel_en, "refs": refs, "dev": dev}
    if leg:
        d["leg"] = leg
    if when_zh:
        d["when_zh"], d["when_en"] = when_zh, when_en
    return d


def build(stops, legs, nights, alt_stops, vcheck):
    out = []
    v = {x["id"]: x for x in vcheck}
    out.append(item("C01", "high", "分界洲岛：外国护照能否在线购票、闸机入园", "Fenjiezhou: can a foreign passport buy online and pass the gate?",
                    "按窗口买票、护照登记、候船共留 45 分钟；渡船 08:00–17:30 约 10 分钟一班，末班离岛 18:00", "We allow 45 minutes for the ticket window, passport registration and waiting; boats run 08:00–17:30 about every 10 minutes and the last one off the island is 18:00",
                    "出发前一天电话问三件事：外国护照能不能线上购票并刷闸机、学生半价外国学生证认不认、门票实际多少钱（122–144 随渠道浮动）。能线上买票的话，滨河北二路 08:45 的免费班车就能坐，能省下打车去码头的钱——但要 08:35 前离开酸粉店，现在的时刻表赶不上。",
                    "Call the day before and ask three things: can a foreign passport buy online and pass the gate, is a foreign student card accepted for the half price, and what the ticket actually costs (¥122–144 depending on channel). If you can buy online, the free 08:45 shuttle from Binhe North 2nd Rd becomes usable and saves the taxi to the pier — but you would have to leave the suanfen shop by 08:35, which the current schedule does not allow.",
                    "分界洲岛旅游区 0898-31817777；免费班车预约 0898-31817733", "Fenjiezhou tourist office 0898-31817777; shuttle booking 0898-31817733", ["G1", "S05", "G2"], leg="L07", dev="V04 + V03 merged; R-ferry 2026-12-06"))
    out.append(item("C02", "high", "疍家渔排：回程船当天 17:00 前确认开不开", "Tanka rafts: confirm before 17:00 that the return boat runs tonight",
                    "订蓝湾碧波（13389888456），19:10 返程，末班约 21:15；接送含在餐费里，回程按 0 元计，兜底包船 40 元/人", "Book Lanwan Bibo (13389888456), return at 19:10, last boat about 21:15; the shuttle is included in the meal so the return is ¥0, with ¥40 each as the private-boat fallback",
                    "订位时把三件事说清：两个人、外国护照、19:10 返程。出发当天 17:00 前再打一次电话问'今晚船开不开'，大风预警时船会停。",
                    "When you book, say three things: two people, a foreign passport, and a 19:10 return. On the day, call again before 17:00 and ask whether the boats are running tonight; they stop in a wind warning.",
                    "蓝湾碧波 13389888456（联系人郭龙贵）", "Lanwan Bibo 13389888456 (ask for Guo Longgui)", ["S07", "L11"], leg="L11",
                    when_zh="店家说今晚没船，或者当天有大风预警，就改走岸上方案：新村码头看日落，再去新村夜市吃饭（路线里已排好，时刻与主方案一致）。",
                    when_en="If the restaurant says there is no boat tonight, or there is a wind warning that day, switch to the shore plan: sunset at Xincun pier, then dinner at the Xincun night market (already scheduled with the same end time).",
                    dev="R-rafts 2026-12-06"))
    out.append(item("C03", "high", "Binhe 夜市、县城宾馆能否登记外国护照", "Can the county-town guesthouse register a foreign passport?",
                    "县城宾馆 70–140 元/人（估计）；没有指定店名", "County guesthouse ¥70–140 each (estimate); no property is named",
                    "订房时先问'能接待外宾、登记护照吗'，再问离滨河南夜市步行多久。", "When booking ask whether they can host foreign guests and register a passport, then how far it is on foot from Binhe South market.",
                    "订房平台客服或宾馆电话", "Booking platform support or the guesthouse phone", ["N1"], dev="M5"))
    out.append(item("C04", "high", "新村民宿：能否登记外国护照，离码头多远", "Xincun homestay: can it register a foreign passport, and how far is the pier?",
                    "新村合住民宿 110–175 元/人（估计）；没有指定店名", "Xincun shared homestay ¥110–175 each (estimate); no property is named",
                    "订房前先问能不能登记护照，再问到新村码头步行是否在 10 分钟内，第二天 06:50 要出门。", "Before booking ask whether they can register a passport and whether Xincun pier is within a 10-minute walk; you leave at 06:50.",
                    "订房平台客服或民宿电话", "Booking platform support or the homestay phone", ["N2"], dev="M5"))
    out.append(item("C05", "medium", "陵水非遗展览馆：周五下午是否开放", "Is the heritage hall open on Friday afternoon?",
                    "约 09:00–17:00（估计）", "≈ 09:00–17:00 (estimate)",
                    "周五上午在高德或大众点评搜'陵水城乡规划展览馆'，看营业状态。闭馆就跳过这一站，直接去潟湖。", "On Friday morning search '陵水城乡规划展览馆' on Amap or Dianping for its status. If closed, skip it and go straight to the lagoon.",
                    "高德地图、大众点评（没有公开电话）", "Amap or Dianping (no public phone)", ["S01"]))
    out.append(item("C06", "medium", "疍家博物馆：实名预约和具体位置", "Tanka Museum: book your slot, and find the exact position",
                    "免费；位置只到'新村港边'，没有门牌", "Free; the position is only 'by Xincun Port' with no street number",
                    "出发前一天在博物馆公众号实名预约。导航用'海南疍家博物馆'，到了再确认入口。", "Book a real-name slot on the museum's WeChat account the day before. Navigate by 'Hainan Tanka Museum' and confirm the entrance when you arrive.",
                    "海南疍家博物馆 0898-83363118", "Hainan Tanka Museum 0898-83363118", ["S06"], dev="P12 tanka-museum wgs84"))
    out.append(item("C07", "medium", "黎安潟湖桨板：有资质的经营者、价格按人还是按次、开放时间", "Lagoon paddle boards: a qualified operator, price per person or per boat, and hours",
                    "50–200 元，单位不明；约 08:00–18:00（估计）", "¥50–200 with no stated unit; ≈ 08:00–18:00 (estimate)",
                    "到岸边找有资质的经营者，问清收费是一人还是一次、几点收船，并穿救生衣。不玩也可以，只看日落。", "On the shore, find a qualified operator and ask whether the price is per person or per boat and when boards are returned. Wear a life jacket. You can skip it and just watch the sunset.",
                    "现场问；资料里没有电话", "Ask on site; we have no phone number", ["S02"], dev="lian-kayak-donglong fields"))
    out.append(item("C08", "medium", "胡仕光酸粉：两个地址哪个在营业", "Hu Shiguang suanfen: which of two addresses is serving?",
                    "文化路 155 号（出现最多）；另有万总坡村 379 号", "155 Wenhua Rd (most often cited); another source says Wanzongpo Village 379",
                    "出发前一天打电话问在哪个地址卖早餐。", "Call the day before and ask which address is serving breakfast.", "+86 182 8952 7012", "+86 182 8952 7012", ["S05"], dev="P21"))
    out.append(item("C09", "medium", "南湾猴岛：外国护照购票、学生优惠、缆车班次", "Monkey Island: foreign passport tickets, student discount and cable-car timing",
                    "门市 154 元；学生 110 元；缆车间隔没有公示", "¥154 at the window; ¥110 student price; cable-car interval isn't published",
                    "电话问外国护照能不能线上买票、外国学生证能不能享受 110 元、缆车几分钟一班。", "Ask whether a foreign passport can buy online, whether a foreign student card gets the ¥110 price, and how often the cable car runs.",
                    "南湾猴岛 0898-83360902", "Nanwan Monkey Island 0898-83360902", ["G3", "S11"], leg="L16", dev="V04 second half"))
    out.append(item("C10", "medium", "新村夜市和清补凉店的营业时间", "Xincun night market and the qingbuliang shop: opening hours",
                    "约 18:00 开 / 约 12:00–23:00（估计）", "≈ 18:00 / ≈ 12:00–23:00 (estimates)",
                    "民宿老板最清楚：问一句'今晚夜市开吗、清补凉店几点关门'。", "Your host knows best: ask whether the night market is on tonight and when the dessert shop closes.", "民宿老板", "Your homestay host", ["S09", "S08b"], dev="P-xincun-night-market"))
    out.append(item("C11", "medium", "新村港早市：几点开始，哪里集中", "Xincun dawn market: when it starts and where", "按 06:00–18:00 读'清晨至傍晚'", "We read 'dawn to dusk' as 06:00–18:00",
                    "前一晚问民宿老板渔船几点归港。", "Ask your host the night before what time the boats come in.", "民宿老板", "Your homestay host", ["S10"]))
    out.append(item("C12", "medium", "打车：从黎安到县城、牛岭码头、猴岛的实际价格", "Cab fares: Li'an to the county town, Niuling pier and Monkey Island", "按每公里 2.0–3.2 元估", "Estimated at ¥2.0–3.2 per km",
                    "出发前用滴滴 App 的路线估价看一下这几段，比我们的区间高就以 App 为准。", "Check the Didi app's route estimate for these legs before you go; if it exceeds our range, trust the app.",
                    "滴滴出行 App（不用打电话）", "Didi app (no call needed)", ["L01", "L02", "L03", "L07", "L10", "L18"], leg="L07", dev="V05 V06 merged"))
    out.append(item("C13", "low", "Vibes 餐吧：营业时间和人均", "Vibes diner: hours and prices", "约 10:00–22:00；30–80 元（估计）", "≈ 10:00–22:00; ¥30–80 (estimates)",
                    "问在校的朋友，或到园区先看一眼。", "Ask a friend on campus, or look in when you pass.", "在校的朋友", "A friend on campus", ["S12"]))
    out.append(item("C14", "low", "分界洲岛岛上午饭价格", "Lunch prices on Fenjiezhou Island", "40–90 元（借用简餐档，可能偏低）", "¥40–90 (borrowed from the snack tier; may be low)",
                    "电话问游客中心，或干脆从县城带水和零食上岛。", "Ask the visitor centre, or pack water and snacks from town.", "分界洲岛 0898-31817777", "Fenjiezhou tourist office 0898-31817777", ["S05"]))
    out.append(item("C15", "low", "牛岭码头的准确位置", "Where exactly Niuling pier is", "图上的点是示意；资料里的坐标落在海面", "The dot is indicative; the published coordinates fall in open water",
                    "出发前在地图 App 里搜'牛岭码头'或'分界洲岛游客中心'，以 App 为准。", "Search 'Niuling pier' or 'Fenjiezhou visitor centre' in your map app and trust the app.", "高德或腾讯地图", "Amap or Tencent Maps", ["G1"], leg="L06"))
    out.sort(key=lambda x: (IMPACT[x["impact"]], x["id"]))
    return out
