"""Saturday evening merge (dessert), the two nights, and Sunday."""
from content import *  # noqa: F401,F403


def nights():
    a = COSTS["accommodation"]
    n1 = {"id": "N1", "start": T(0, "20:40"), "end": T(1, "08:10"), "name_zh": "宿 · 陵水县城", "name_en": "Night 1 · Lingshui county town",
          "coord": make_coord("county"), "tier": "budget",
          "tier_zh": "县城宾馆，两人合住一间", "tier_en": "County-town guesthouse, two sharing a room",
          "cost": {"min": 72, "max": 132, "confidence": "estimate",
                   "basis_user_zh": "县城宾馆的两个具名样本：雅致宾馆 72 元起，星久源旅租 132 元起，都是按人头计的起价，当天实际价格可能更高。资料里没有它们的地址，离夜市是否在步行范围内还没核实。",
                   "basis_user_en": "Two named county-town samples: Yazhi Guesthouse from ¥72 and Xingjiuyuan from ¥132, both starting prices per person, so the real price on the day may be higher. We have no addresses for them, so whether they are walkable from the market is unconfirmed.",
                   "basis_dev": "costs.json accommodation[0] budget examples 雅致宾馆72起 星久源旅租132起 (zhusuba); Qingshuiwan ¥45 hostel excluded (not in county town)"},
          "sources": [src("http://www.zhusuba.com/hotellist1103-0-0-0-7-0-0-1-0", "住宿吧：陵水县城宾馆报价"), src("https://www.zhinanlvyou.com/article.php?id=15296", "指南旅游：陵水住宿推荐")],
          "note_zh": "订房时选距离滨河南夜市步行 15 分钟内的宾馆，先问'能接待外宾、登记护照吗'。资料里没有哪一间的具体地址，所以这里不指定店名。",
          "note_en": "Book a guesthouse within a 15-minute walk of Binhe South market and ask first whether it can register a foreign passport. We have no verified address for any single place, so none is named here."}
    n2 = {"id": "N2", "start": T(1, "20:15"), "end": T(2, "06:50"), "name_zh": "宿 · 新村镇", "name_en": "Night 2 · Xincun town",
          "coord": make_coord("xincun_town"), "tier": "mid",
          "tier_zh": "新村合住民宿，两人一间", "tier_en": "Shared homestay in Xincun, two to a room",
          "cost": {"min": 110, "max": 175, "confidence": "estimate",
                   "basis_user_zh": "资料里只有一间新村的价格：新村海景民宿约 220 元一晚，两人分摊 110 元，不知道离早市多远。上限 175 元是黎安和清水湾一带民宿档的上沿，作舒适档。",
                   "basis_user_en": "Our only Xincun price is a seaview homestay at about ¥220 a night, ¥110 each for two; its distance to the dawn market is unknown. The ¥175 ceiling is the top of the Li'an / Qingshuiwan homestay tier, used for the comfort option.",
                   "basis_dev": "costs.json accommodation[1] mid examples: 新村海景民宿220元/晚 (Trip.com 2026-08); per_person_if_shared [75,175]"},
          "sources": [src("https://hk.trip.com/moments/detail/lingshui-1509-151275860/", "Trip.com 旅行笔记：陵水住宿实测（2026-08）"), src("https://www.zhinanlvyou.com/article.php?id=24027", "指南旅游：陵水民宿推荐")],
          "note_zh": "订一间距新村码头步行 10 分钟内的民宿，第二天 06:50 出门就能接上早市。先问清能不能登记外国护照。",
          "note_en": "Stay in Xincun within a 10-minute walk of the pier so you can reach the dawn market on foot at 06:50. Ask first whether the host can register a foreign passport."}
    for n in (n1, n2):
        n["start_label"], n["end_label"] = fmt(n["start"]), fmt(n["end"])
    return n1, n2


def sunday():
    st, lg = [], []
    at(2, "06:50")
    lg.append(walk("L14", "N2", "S10", "xincun_town", "xincun_pier", 5, 12, 10))
    st.append(stop("S10", "stop", "xincun_pier", "新村港渔港海鲜市场", "Xincun Port Fish Market", "新村港早市", "Xincun dawn market", *adv(50),
                   hours("清晨至傍晚（按约 06:00–18:00 读）", "Dawn to dusk (read as ≈ 06:00–18:00)", [[360, 1080]], "estimate", "资料只写'清晨至傍晚，渔船归港时最热闹'，没有具体时刻，这里按 06:00–18:00 读。",
                         "The source says 'dawn to dusk, busiest when boats come in' with no times; we read it as 06:00–18:00.", "pois.json xincun-fish-port"),
                   [cost("food", "码头早餐粉", "Noodle breakfast by the pier", 8, 15, "likely", "后安粉约 8 元一碗，酸粉 10–15 元。", "Hou'an noodles are about ¥8 a bowl, suanfen ¥10–15.")],
                   "渔船清晨回港，七点到正好。看人砍价比自己买有意思。真要买就盯着秤，别跟'免费带路'的人走。早饭就在码头边吃碗粉。",
                   "Boats come in at dawn, so 7:00 is right. Watching the bargaining beats buying. If you do buy, watch the scale and ignore anyone offering to 'guide you for free'. Breakfast is a bowl of noodles by the pier.",
                   "The boats come in at first light and the good stuff is gone by nine. You don't have to buy anything; the haggling is the show.",
                   themes=["food", "breakfast", "tanka"], poi_id="xincun-fish-port", sources=poi_sources("xincun-fish-port"), address=("新村镇新村港码头", "Xincun Port pier")))
    lg.append(walk("L15", "S10", "G3", "xincun_pier", "monkey_gate", 5, 12, 10))
    st.append(gate("G3", "南湾猴岛售票处与缆车站", "Monkey Island ticket hall and cable-car station", "monkey_gate", *adv(30), hours("08:00–17:20，16:50 停止入园", "08:00–17:20, last entry 16:50", [[480, 1040]], "verified", "官网购票须知。", "Park ticketing notice.", "pois.json nanwan-monkey-island", last_entry=1010),
                   "08:00 开门。买票与证件核验预留约 30 分钟；官方公开页面未说明外国护照及外国学生证流程，提前电话确认。",
                   "Opens 08:00. Allow about 30 minutes for tickets and ID checks; the official public page does not explain foreign-passport or foreign-student-card processing, so confirm by phone.",
                   "购票及证件核验", "Tickets and ID check", "猴岛售票处", "Monkey Isl. tickets"))
    lg.append(water("L16", "G3", "S11", "monkey_gate", "monkey", [10, 20], 15, mode="cable", cost={"min": 0, "max": 0}, conf="likely",
                    bz="门票已含往返缆车，全程约 2.1 公里。", be="The ticket includes the return cable car; the line is about 2.1 km long.",
                    sched={"status": "unverified", "zh": "景区 08:00–17:20 开放，缆车发车间隔没有公示。", "en": "The park is open 08:00–17:20; the cable car's departure interval isn't published."},
                    dev="pois.json nanwan-monkey-island 2138 m cable; costs 含往返缆车", mz="跨海缆车", me="Cable car", sources=[src("http://monkeyisland.com.cn/cn/bookingonline/detail/24", "南湾猴岛官网：购票须知")]))
    st.append(stop("S11", "stop", "monkey", "南湾猴岛", "Nanwan Monkey Island", "南湾猴岛", "Nanwan Monkey Island", *adv(165),
                   hours("08:00–17:20，16:50 停止入园", "08:00–17:20, last entry 16:50", [[480, 1040]], "verified", "南湾猴岛官网购票须知。", "Official ticketing notice on the park's site.", "pois.json nanwan-monkey-island", last_entry=1010),
                   [cost("tickets", "门票（含往返缆车）", "Entry incl. return cable car", 154, 154, "verified", "成人参考价 ¥154；景区官方猴岛公园产品页列学生优惠价 ¥120（该页面为在线产品价，不等于窗口最终价）。优惠票须携本人身份证及相关优惠证件检票；外国护照及外国学生证是否适用未说明。",
                         "Adult reference price ¥154; the park's official Monkey Island product page lists a ¥120 student fare (an online product price, not a confirmed counter price). Discount-ticket holders must show personal ID and the relevant certificate at inspection; foreign passport and foreign student-card eligibility are unspecified.", "官方猴岛公园产品页 detail/24：成人参考价154、学生优惠产品价120；成人预算仍按154",
                         student_save={"min": 34, "max": 34, "zh": "若适用官方页面所列学生优惠产品价，相对成人参考价可少 ¥34；不计入预算，外国学生证资格及窗口价待核", "en": "The listed student product fare is ¥34 below the adult reference price if eligible; not counted in either cost tier. Foreign student-card eligibility and counter fare are unverified."})],
                   "景区 08:00 开门，路线 08:00 到售票处，预留购票和候车时间后，约 08:45 登岛。缆车从昨晚的渔排上空经过。岛上约 2.5 小时，计划 11:30 前回到岛上缆车站。",
                   "The park opens at 08:00. The route reaches the ticket hall at 08:00 and gets onto the island around 08:45, allowing time for tickets and queues. The cable car passes right over last night's rafts. Spend about 2.5 hours on the island and aim to be back at the island cable-car station by 11:30.",
                   "The cable car runs straight over last night's rafts; it's the best view of the whole lagoon. Then, monkeys. Zip your bag, hide anything edible, and don't stare them down. They win every argument.",
                   themes=["sea", "tanka"], poi_id="nanwan-monkey-island", sources=poi_sources("nanwan-monkey-island"), address=("南湾猴岛景区（新村镇望海大道 1 号售票处）", "Nanwan Monkey Island (ticket hall: 1 Wanghai Ave, Xincun)")))
    lg.append(water("L17", "S11", "G4", "monkey", "monkey_gate", [10, 25], 20, mode="cable", cost={"min": 0, "max": 0}, conf="likely",
                    bz="返程缆车，含排队约 5 分钟。", be="Return cable car, including about 5 minutes in the queue.",
                    sched={"status": "unverified", "zh": "景区 08:00–17:20 开放，缆车发车间隔没有公示。", "en": "The park is open 08:00–17:20; the cable car's departure interval isn't published."}, dev="pois.json nanwan-monkey-island", mz="返程缆车", me="Return cable car", sources=[src("http://monkeyisland.com.cn/cn/bookingonline/detail/24", "南湾猴岛官网：购票须知")]))
    st.append(gate("G4", "猴岛售票处（候车）", "Monkey Island ticket hall (pickup)", "monkey_gate", *adv(10), hours("08:00–17:20", "08:00–17:20", [[480, 1040]], "verified", "官网。", "Official site.", "pois.json nanwan-monkey-island"),
                   "下缆车就叫车，留 10 分钟。", "Call the car as you step off the cable car; allow 10 minutes.", "下车就叫车", "Call a car as you step off", "猴岛候车", "Monkey Isl. pickup"))
    lg.append(taxi("L18", "G4", "S12", "monkey_gate", "vibes", "绕过两个潟湖，路程比直线远得多。", "The road goes around two lagoons, so it is much longer than the straight line."))
    st.append(stop("S12", "stop", "vibes", None, None, "Vibes 餐吧", "Vibes student diner", *adv(T(2, "13:45") - clock[0]),
                   hours("约 10:00–22:00（估计）", "≈ 10:00–22:00 (est.)", [[600, 1320]], "estimate", "资料里没有营业时间，按高校园区餐饮常规 10:00–22:00 估计。", "No published hours; assumed 10:00–22:00, typical for campus restaurants.", "pois.json vibes-space-cafe estimate"),
                   [cost("food", "午饭", "Lunch", 30, 80, "estimate", "西式简餐加咖啡，按菜单 30–80 元。", "A Western set meal plus coffee, ¥30–80 by menu.")],
                   "园区第一家西餐厅，在读学生开的，8 张桌。营业时间是估的，周末和考试周可能有变，去之前问问在校的朋友。",
                   "The zone's first Western restaurant, run by a current student, eight tables. Weekend and exam-week hours may vary. Ask someone on campus before going.",
                   "Eight tables, run by a student. Order the most Western thing on the menu, compare sunburns, and decide which stop you'd bring your parents to.",
                   themes=["food"], poi_id="vibes-space-cafe", sources=poi_sources("vibes-space-cafe"), address=("黎安国际教育创新试验区敬业路，生活一区食堂西侧约50米，篮球场旁白色玻璃房", "Jingye Road, 50 m west of the Area 1 canteen, by the courts")))
    lg.append(walk("L19", "S12", "S13", "vibes", "campus", 10, 15, 15))
    st.append(stop("S13", "end", "campus", "黎安国际教育创新试验区", "Li'an International Education Innovation Pilot Zone", "回到试验区", "Back on campus", *adv(0),
                   hours("园区公共区域", "Public campus areas", [[0, 1440]], "likely", "终点，不受营业时间约束。", "End point; not tied to opening hours."), [],
                   "收尾。花费按两人拼车、合住计算；一个人走，打车和住宿两项要翻倍。", "Done. Costs assume two people sharing cars and rooms; travelling solo, double the transport and lodging lines.",
                   "Back where we started, forty-eight hours later, slightly sunburnt and carrying a lot of opinions about noodles.", poi_id="lian-campus-binhai",
                   one_zh="", one_en="", sources=poi_sources("lian-campus-binhai"), address=("黎安国际教育创新试验区滨海校区", "Binhai campus, Li'an Pilot Zone")))
    return st, lg
