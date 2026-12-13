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
                    "同程列日间08:00–17:30约10分钟一班，末班上岛17:30、离岛18:00且随天气变化；路线按18:00前离岛作保守计划，不将其当作每日固定班表。官方天气公告有特定日期佐证。窗口、护照登记和候船共留45分钟。", "Tongcheng lists daytime service 08:00–17:30 about every 10 minutes, last boat to the island 17:30 and off at 18:00 subject to weather. The route conservatively plans to leave by 18:00; this is not a fixed daily timetable. A date-specific official weather notice supports the times. Allow 45 minutes for the ticket window, passport and boarding.",
                    "出发前一天电话确认当天船班、外国护照能否线上购票/如何验票、外国学生证是否适用优惠及实际票价。若外籍票务仍不明确，按现场窗口办理并预留时间。景区免费专线巴士的详细班次及乘车条件另行确认，本路线不依赖该班车。",
                    "Call the day before to confirm that day's sailings, whether a foreign passport can be used online and how it is validated, whether a foreign student card qualifies for a discount, and the actual fare. If ticketing for foreign guests remains unclear, plan to use the staffed window and allow time. Confirm the free shuttle's schedule and eligibility separately; this route does not depend on it.",
                    "分界洲岛旅游区 0898-31817777", "Fenjiezhou Tourist Area +86 898 31817777", ["G1", "S05", "G2"], leg="L07", dev="official dated weather notice + Tongcheng timetable listing"))
    out.append(item("C02", "high", "疍家渔排：回程船当天 17:00 前确认开不开", "Tanka rafts: confirm before 17:00 that the return boat runs tonight",
                    "本路线计划 19:10 返程；没有公开末班接送时刻。预订时确认往返船、码头和费用，预算暂保留 0–40 元/人作为交通估值，不是商家报价。",
                    "The itinerary plans a 19:10 return; no public last-shuttle timetable was found. Confirm round-trip boat, pier and price when booking. The provisional ¥0–40 per-person transport estimate is not a vendor quote.",
                    "订位时确认能否接待持外国护照客人、接送码头、往返是否有船及费用，并约定 19:10 计划返程。当天至迟 17:00 前再次确认船和价格；不能确认就留岸走备选，不临时依赖未询价的包船。",
                    "When booking, confirm they can host guests with foreign passports, the pickup pier, round-trip availability and price, and agree on the planned 19:10 return. Reconfirm the boat and price by 17:00 on the day. If unconfirmed, stay ashore; do not rely on an unquoted charter.",
                    "蓝湾碧波 +86 133 8988 8456（Trip.com 当前公开商户信息）", "Lanwan Bibo +86 133 8988 8456 (current Trip.com listing)", ["S07", "L11"], leg="L11",
                    when_zh="店家未能确认接送、费用或 19:10 返程，就不要登排，改走岸上方案：新村码头看日落，再去新村夜市吃饭（路线已排好）。",
                    when_en="If the restaurant cannot confirm pickup, price or the planned 19:10 return, do not board; use the shore plan at Xincun pier and night market, already included in the route.",
                    dev="R-rafts 2026-12-06"))
    out.append(item("C03", "high", "县城住宿候选：陵水迎宾馆能否接待外宾并登记护照", "County-town stay candidate: can Lingshui Guesthouse host foreign guests and register passports?",
                    "候选 N1：陵水迎宾馆，滨河南路文化体育广场旁，0898-83383333。Trip.com 列出面向所有国家/地区住客；价格、房态、步行距离及境外人员住宿登记能力均未核实。住宿估值沿用原区间。", "Candidate N1: Guesthouse of Lingshui, beside the Culture and Sports Plaza on Binhe South Rd, +86 898 8338 3333. Trip.com lists guests from all countries/regions; price, availability, walkability and foreign-passport registration are unverified. The existing lodging estimate is unchanged.",
                    "订房前直接致电宾馆，逐项确认是否有房、当晚价格、能否办理境外人员住宿登记，以及到滨河南夜市步行距离。未确认前不要把候选视为可入住。", "Call the hotel before booking to confirm availability, that night's price, foreign-guest registration and walking distance to Binhe South market. Treat it as a lead, not a confirmed stay, until verified.",
                    "陵水迎宾馆 0898-83383333；Trip.com 页面", "Guesthouse of Lingshui +86 898 8338 3333; Trip.com listing", ["N1"], dev="M5 candidate supplied for phone verification"))
    out[-1]["source_title"] = "陵水迎宾馆 Trip.com 页面（所有国家/地区；登记能力未核实）"
    out[-1]["source_url"] = "https://www.trip.com/hotels/lingshui-hotel-detail-646778/guesthouse-of-lingshui/"
    out.append(item("C04", "high", "新村住宿候选：迎海酒店（新村夜市店）能否接待外宾并登记护照", "Xincun stay candidate: can Yinghai Hotel (Xincun Night Market) host foreign guests and register passports?",
                    "候选 N2：迎海酒店（新村夜市店），新村镇新建路99号，15045024217。Trip.com 页面提供住宿线索；价格、房态、到码头步行距离及境外人员住宿登记能力均未核实。住宿估值沿用原区间。", "Candidate N2: Yinghai Hotel (Xincun Night Market), No. 99 Xinjian Rd, Xincun Town, +86 150 4502 4217. The Trip.com page is a lead only; price, availability, walk to the pier and foreign-passport registration are unverified. The existing lodging estimate is unchanged.",
                    "订房前直接致电酒店，逐项确认是否有房、当晚价格、能否办理境外人员住宿登记，以及到新村码头实际步行距离。未确认前不要把候选视为可入住。", "Call the hotel before booking to confirm availability, that night's price, foreign-guest registration and actual walking distance to Xincun Pier. Treat it as a lead, not a confirmed stay, until verified.",
                    "迎海酒店（新村夜市店）15045024217；Trip.com 页面", "Yinghai Hotel (Xincun Night Market) +86 150 4502 4217; Trip.com listing", ["N2"], dev="M5 candidate supplied for phone verification"))
    out[-1]["source_title"] = "迎海酒店（新村夜市店）Trip.com 页面（登记能力未核实）"
    out[-1]["source_url"] = "https://sg.trip.com/hotels/lingshui-hotel-detail-112102856/yinghai-hotel/"
    out.append(item("C05", "medium", "陵水非遗展览馆：周五下午是否开放", "Is the heritage hall open this week, and which floor? (County Museum, 141 Zhongshan E Rd; closed Mondays)",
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
                    "成人参考价 ¥154；官网产品页列学生优惠价 ¥120（非窗口确认价）；缆车末班未公示", "¥154 adult reference; official product page lists ¥120 student fare (not a confirmed counter fare); last cable car not published",
                    "电话问外国护照能否购票入园、外国学生证是否适用及窗口价（官网产品页学生优惠价 ¥120，不代表窗口价）、缆车末班几点。", "Ask whether a foreign passport can buy tickets and enter, whether a foreign student card is eligible and the counter fare (the official product-page student fare is ¥120, not a confirmed counter price), and the last cable-car departure.",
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
    # Public sources and points to recheck before the final.
    updates = {
        "C05": {
            "item_zh": "陵水非遗展陈本周开放吗，在哪里看黎锦？",
            "item_en": "Is the Li brocade exhibition open this week, and where?",
            "our_estimate_zh": "县博物馆公开介绍以革命史为主，不能据此确认黎锦展。路线按城乡规划展览馆的旧展址定位。",
            "our_estimate_en": "The county museum focuses on revolutionary history. The itinerary uses an earlier exhibition location at the planning hall.",
            "how_zh": "周五先确认黎锦展的场馆、楼层与开馆时间。未确认就直接去潟湖。",
            "how_en": "Confirm the venue, floor and opening hours on Friday or go straight to the lagoon.",
            "channel_zh": "查陵水旅文展讯及城乡规划展览馆当周公告",
            "channel_en": "Check local cultural notices and the planning hall’s current programme.",
            "source_url": "https://news.hainan.net/hainan/hot/zx/2026/11/12/4808754.shtml",
            "source_title": "陵水旅文文博路线 · 县博物馆展览介绍",
            "checked_at": "2026-12-12"
        },
        "C08": {
            "channel_zh": "文化路 155 号。商户名单与门店记录所列电话不同，请认准门牌并核对当日营业。",
            "channel_en": "155 Wenhua Road. Phone listings differ. Check the storefront and current hours.",
            "how_zh": "在地图上核对文化路门店及早餐供应时间。",
            "how_en": "Check the Wenhua Road listing for breakfast hours.",
            "source_url": "https://m.hinews.cn/page?m=1&n=2840899&s=1044",
            "source_title": "南海网 · 文化路门店名单",
            "checked_at": "2026-12-12"
        },
        "C06": {
            "how_zh": "提前在馆方公众号查看参观预约，持外国护照请先咨询证件填写与验票方式。",
            "how_en": "See the museum’s WeChat booking instructions and check passport entry procedures with staff.",
            "source_url": "https://tankamuseum.com/",
            "source_title": "海南疍家博物馆 · 参观指南",
            "checked_at": "2026-12-12"
        },
        "C09": {
            "source_url": "https://monkeyisland.com.cn/cn/articles/detail/1",
            "source_title": "南湾猴岛官方指南",
            "checked_at": "2026-12-12"
        },
        "C10": {
            "source_url": "https://lsrm.hinews.cn/xinwen/show-42827.html",
            "source_title": "陵水融媒 · 新建路夜市",
            "checked_at": "2026-12-12"
        },
        "C12": {
            "source_url": "https://m.chinabuses.com/news/9/article_117947.html",
            "source_title": "客车网 · 88 线站序，非当日报价",
            "checked_at": "2026-12-12"
        },
        "C13": {
            "source_url": "https://res.hndaily.cn/file/news/20260625/cid_117_660734.html",
            "source_title": "海南日报 · Vibes 空间餐吧走访",
            "checked_at": "2026-12-12"
        },
        "C15": {
            "source_url": "https://www.hnfjz.com/lxwm",
            "source_title": "分界洲岛 · 交通指南",
            "checked_at": "2026-12-12"
        }
    }
    for row in out:
        row.update(updates.get(row["id"], {}))
    out.sort(key=lambda x: (IMPACT[x["impact"]], x["id"]))
    return out
