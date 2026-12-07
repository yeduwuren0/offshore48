"""Saturday: suanfen -> Niuling pier (gate) -> ferry -> Fenjiezhou -> ferry back -> pier pickup -> Tanka museum -> raft dinner (+ shore alternative)."""
from content import *  # noqa: F401,F403


def fjz_hours():
    # The park notice says 20:00, but the last ferry off the island is 18:00. A closing time you cannot leave by is not a closing time.
    return hours("08:30–18:00（末班离岛船 18:00），17:30 停止登岛", "08:30–18:00 (last boat off the island 18:00); last boat to the island 17:30", [[510, 1080]], "likely",
                 "景区公告写 08:30 开放、20:00 闭园、17:30 停止登岛；但渡船最晚 18:00 离岛，18:00 以后没有船回大陆，所以按 18:00 收。",
                 "The park notice says it opens 08:30, closes 20:00 and stops boarding at 17:30; but the last ferry leaves the island at 18:00 and there is no way back after that, so we close at 18:00.",
                 "R-ferry 2026-12-06 同程 最晚离岛18:00; 景区公告 20:00 闭园 冲突", last_entry=1050)


def fjz_sources():
    return poi_sources("fenjiezhou-island") + [src("https://www.hnfjz.com/", "分界洲岛旅游区官网：交通指南")]


def saturday():
    st, lg = [], []
    at(1, "08:10")
    lg.append(walk("L06", "N1", "S05", "county", "wenhua", 15, 25, 20))
    st.append(stop("S05", "stop", "wenhua", "胡仕光陵水酸粉", "Hu Shiguang Lingshui Suanfen", "胡仕光酸粉", "Hu Shiguang suanfen", *adv(35),
                   hours("08:30–23:00", "08:30–23:00", [[510, 1380]], "verified", "两篇报道一致：08:30–23:00。", "Two write-ups agree: 08:30–23:00.", "pois.json hu-shiguang-suanfen"),
                   [cost("food", "酸粉早餐", "Suanfen breakfast", 16, 24, "verified", "小份约 16 元，加沙虫约 30 元。", "About ¥16 for a small bowl, about ¥30 with sand worm.")],
                   "8:30 开门。酸粉是凉的、偏酸辣，怕辣就别加黄灯笼辣椒。地址有两种说法（文化路 155 号、万总坡村 379 号），出门前打电话问一句。",
                   "Opens 8:30. Suanfen is served cool and sour-spicy; skip the yellow lantern chili if you're unsure. Two addresses circulate (155 Wenhua Rd and Wanzongpo Village 379), so call before you walk over.",
                   "Suanfen means 'sour noodles': thick rice noodles, barely warm, in a tangy gravy with peanuts, dried beef and crispy fish. The yellow chili sauce is not a garnish. Get the small bowl, add sand worm if you're brave.",
                   themes=["food", "breakfast"], poi_id="hu-shiguang-suanfen", sources=poi_sources("hu-shiguang-suanfen"), address=("椰林镇文化路 155 号", "155 Wenhua Rd, Yelin"),
                   culture_tag=tag("酸粉", "Suanfen", "Lingshui's signature breakfast. The sour note comes from a fermented rice-noodle gravy, not from vinegar.")))
    lg.append(taxi("L07", "S05", "G1", "wenhua", "fjz_pier", "直接打车到牛岭码头。景区有免费班车（滨河北二路 08:45、陵水站 09:00 发车，预约 0898-31817733），但要凭门票或酒店凭证乘车——在窗口买票的话大概率用不上。",
                   "Take a car straight to Niuling pier. The park runs a free shuttle (08:45 from Binhe North 2nd Rd, 09:00 from the station; book on 0898-31817733), but you need a ticket or a hotel booking to board, so it is unlikely to help if you buy at the window."))
    st.append(gate("G1", "牛岭码头（购票与候船）", "Niuling pier (tickets and boarding)", "fjz_pier", *adv(45), fjz_hours(),
                   "买票约 15 分钟，外国护照到窗口办再留 15 分钟，候船约 15 分钟。线上票要刷身份证，外国护照能不能刷闸机没确认，直接去窗口最稳。",
                   "About 15 minutes to buy tickets, another 15 at the window with a foreign passport, then about 15 minutes waiting to board. Online tickets scan a Chinese ID card, and whether a foreign passport works at the gate is unconfirmed, so go to the window.",
                   "窗口买票，外国同学带护照", "Ticket window, bring your passport", "牛岭码头", "Niuling pier"))
    lg.append(water("L08", "G1", "S06", "fjz_pier", "fjz_dock", [12, 20], 15, cost={"min": 0, "max": 0}, conf="likely",
                    bz="门票已含往返船票，船程约 15 分钟。", be="The ticket includes the return ferry; the crossing takes about 15 minutes.",
                    sched=dict(SCHED_UNK, status="likely", zh="08:00–17:30 滚动发船，约 10 分钟一班；最晚上岛 17:30。", en="Boats run 08:00–17:30, roughly every 10 minutes; the last boat to the island is 17:30."),
                    dev="R-ferry 2026-12-06 同程 08:00-17:30 约10分钟一班; costs.json 含往返轮渡", mz="渡船登岛", me="Ferry to the island",
                    sources=[src("https://www.hnfjz.com/", "分界洲岛旅游区官网：交通指南"), src("https://m.ly.com/scenery/scenerybddetail-8142.html", "同程旅行：分界洲岛（轮渡班次、最晚离岛 18:00）")]))
    st.append(stop("S06", "stop", "fjz_island", "分界洲岛", "Fenjiezhou Island", "分界洲岛", "Fenjiezhou Island", *adv(150), fjz_hours(),
                   [cost("tickets", "门船票（含往返船）", "Entry incl. return ferry", 122, 144, "likely",
                         "成人公开价：线上约 122 元起，旺季门市 132 元，另有渠道卖到 144 元。一票制含往返船票，不单卖门票。学生半价约 63–66 元，只能到窗口凭证件办。",
                         "Adult public price: about ¥122 online, ¥132 at the window in peak season, and up to ¥144 on some channels. One ticket covers the return ferry; the ferry is not sold separately. Student half-price is about ¥63–66, window only, with ID.",
                         "R-ferry 2026-12-06 122-144 渠道/淡旺季浮动; costs.json adult 122-132 student 63-66",
                         student_save={"min": 56, "max": 81, "zh": "若学生优惠适用，可再省约 ¥56–81（按成人 122–144、学生 63–66 估算；外国学生证能否享受未核实）", "en": "If the student discount applies you'd save about ¥56–81 (estimated from ¥122–144 adult and ¥63–66 student; not confirmed for foreign student cards)"}),
                    cost("food", "岛上午饭", "Lunch on the island", 40, 90, "estimate", "岛上餐饮没有公开价，借用简餐档 40–90 元，实际可能更高；从县城带水和零食更稳。",
                         "No published island menu prices. We borrowed the snack tier (¥40–90); it may run higher. Packing water and snacks from town is safer.", "no source; borrowed costs.json food 40-90")],
                   "岛上约 2.5 小时：浮潜、魔鬼鱼和环岛观光车（观光车 40 元另收）。岛上吃饭贵，水和零食从县城带。末班离岛船 18:00，随天气和海况调整，错过只能住岛；路线 13:15 就回码头，余量很大。",
                   "About 2.5 hours on the island: snorkelling, rays and the loop bus (¥40 extra). Food on the island is expensive; bring water and snacks from town. The last boat off the island is 18:00 and moves with the weather; miss it and you sleep there. The route is back at the dock by 13:15, so there is plenty of room.",
                   "Fifteen minutes by boat to the island that splits Hainan's weather, north from south. Bring your passport and your student card to the ticket window: the half-price ticket is window-only, never online.",
                   themes=["sea"], poi_id="fenjiezhou-island", sources=fjz_sources(), address=("分界洲岛（牛岭码头乘船）", "Fenjiezhou Island (boat from Niuling pier)")))
    lg.append(water("L09", "S06", "G2", "fjz_dock", "fjz_pier", [20, 35], 30, cost={"min": 0, "max": 0}, conf="likely",
                    bz="返程船，含候船约 15 分钟。船票已含在门船票里。", be="Return ferry, including about 15 minutes at the dock. The fare is in the entry ticket.",
                    sched=dict(SCHED_UNK, status="likely", zh="最晚离岛船 18:00，随天气和海况调整；错过只能住岛。路线 13:15 离岛，余量很大。",
                               en="The last boat off the island is 18:00 and moves with the weather and sea state; miss it and you sleep there. The route leaves at 13:15."),
                    dev="R-ferry 2026-12-06 同程 最晚离岛18:00; costs.json 含往返轮渡", mz="返程渡船", me="Return ferry",
                    sources=[src("https://www.hnfjz.com/", "分界洲岛旅游区官网：交通指南"), src("https://m.ly.com/scenery/scenerybddetail-8142.html", "同程旅行：分界洲岛（最晚离岛 18:00）")]))
    st.append(gate("G2", "牛岭码头（候车）", "Niuling pier (pickup)", "fjz_pier", *adv(20), fjz_hours(),
                   "码头偏僻，下船就开始叫车，留 20 分钟等车。", "The pier is remote. Start calling a car as you step off the boat, and allow 20 minutes.",
                   "下船就叫车，留 20 分钟", "Call a car as you land", "牛岭码头（候车）", "Niuling pier (pickup)"))
    lg.append(taxi("L10", "G2", "S07", "fjz_pier", "museum", "这是全程最长的一段车程。", "The longest ride of the weekend."))
    st.append(stop("S07", "stop", "museum", "海南疍家博物馆", "Hainan Tanka Museum", "疍家博物馆", "Tanka Museum", *adv(60),
                   hours("09:00–17:00，16:30 停止入馆，周一闭馆", "09:00–17:00, last entry 16:30, closed Mon", [[540, 1020]], "verified",
                         "官网参馆指南：09:00 开馆，16:30 停止入馆，周一闭馆。", "The museum's visitor guide: opens 09:00, last entry 16:30, closed Mondays.", "pois.json tanka-museum", closed=[1], last_entry=990),
                   [cost("tickets", "门票（需实名预约）", "Entry (book with your real name)", 0, 0, "verified", "免费，需在公众号实名预约。", "Free; book a real-name slot on the museum's WeChat account.")],
                   "免费，但要提前在公众号实名预约，16:30 停止入馆。先看博物馆再上渔排，才明白那些房子为什么浮在水上。",
                   "Free, but book a real-name slot on the museum's WeChat account the day before; last entry 16:30. See the museum first and the rafts make sense.",
                   "The building is shaped like a Tanka bamboo hat. The Tanka are 'boat people' who lived on the water for generations. You'll see the rafts up close after the museum.",
                   themes=["tanka"], poi_id="tanka-museum", sources=poi_sources("tanka-museum"), address=("新村镇疏港大道", "Shugang Avenue, Xincun"),
                   culture_tag=tag("疍家", "Tanka", "A seafaring community of south China's coast who historically lived on boats and, in Xincun, on floating rafts. Tanka salt-water songs are listed as national intangible heritage.")))
    split = clock[0]
    # ---------------- main plan: dinner on the rafts, home by the restaurant's shuttle boat
    lg.append(water("L11", "S07", "S08", "museum", "rafts", [15, 30], 25, cost={"min": 0, "max": 2}, conf="likely",
                    bz="坐 2 元的公交船上排，船程不到 10 分钟。订了蓝湾碧波的话，餐厅的渔船会到码头免费接，这 2 元就省了；上船点按店家电话里说的（望海大道 1 号或新村旅游码头）。",
                    be="Take the ¥2 water bus out to the rafts, under 10 minutes. If you book Lanwan Bibo, their own boat picks you up at the pier at no charge, so the ¥2 disappears; the boarding point is whichever pier they name on the phone (1 Wanghai Ave or Xincun tourist pier).",
                    sched=dict(SCHED_UNK, zh="公交船白天常开，晚上末班没有公示；订了餐厅就用他们的船。", en="The water bus runs through the day and its evening last run isn't published; with a booking you use the restaurant's own boat."),
                    dev="pois.json tanka-floating-village 公交船2元; R-rafts 2026-12-06 蓝湾碧波 码头渔船往返接驳含在餐费内", mz="公交船", me="Water bus",
                    sources=[src("https://www.daoyouzaixian.com/scenic/hainan/lingshui/danjia-yupai/", "山海志：陵水疍家渔排（公交船 2 元）"),
                             src("https://www.b2b168.com/news/c0-i42978845.html", "八方资源网：新村镇特色菜餐厅推荐（码头渔船往返接驳）")]))
    lg[-1]["branch"] = {"id": "raft-return", "role": "main"}
    st.append(stop("S08", "stop", "rafts", "新村港疍家渔排", "Xincun Port Tanka Rafts", "疍家渔排·晚饭", "Tanka rafts dinner", *adv(160),
                   hours("蓝湾碧波 10:00–21:30；渔排本身全天在", "Lanwan Bibo 10:00–21:30; the rafts themselves are always there", [[600, 1290]], "likely",
                         "蓝湾碧波在 Trip.com 登记的营业时间是 10:00–21:30。", "Lanwan Bibo lists 10:00–21:30 on Trip.com.",
                         "R-rafts 2026-12-06 Trip.com rest-20761934 10:00-21:30"),
                   [cost("food", "渔排海鲜晚饭", "Seafood dinner on the rafts", 80, 312, "estimate", "按时价，先问斤价、加工费和人均。资料里同片区渔排餐厅的公开人均是 221–312 元（疍家湾），也有攻略写 80–150 元；蓝湾碧波没有公开人均，订位时问清。",
                         "Market price: ask the per-jin price, the cooking fee and the per-head price first. Published per-head figures for a raft restaurant nearby run ¥221–312 (Danjia Bay) while some guides say ¥80–150; Lanwan Bibo publishes none, so ask when you book.",
                         "R-rafts 2026-12-06 携程 疍家湾 人均约312 / 去哪儿 约221; 既有 80-150 口径")],
                   "订蓝湾碧波（电话 13389888456，联系人郭龙贵），落座前把三件事说清：两个人、外国护照、19:10 返程，让他们把返程船一起排好。营业到 21:30，末班返程船约 21:15，接送含在餐费里不另收费。上排先问斤价、加工费和人均。风浪是唯一硬风险：当天下午看陵水气象预警，17:00 前再打一次电话确认今晚船开不开。确认不了就改走新村岸上的备选。",
                   "Book Lanwan Bibo (13389888456, ask for Guo Longgui) and say three things before you sit down: two people, a foreign passport, and a 19:10 return, so they schedule the boat home with you. It is open until 21:30, the last boat back is about 21:15, and the shuttle is included in the meal. On the raft ask the per-jin price, the cooking fee and the per-head price first. Weather is the one hard risk: check the Lingshui forecast that afternoon and call again before 17:00 to confirm the boats are running. If you can't confirm, use the shore alternative.",
                   "A floating neighbourhood: houses, dogs, karaoke and fish pens, all on rafts. Book the boat home before you order, and ask the price per jin (500 g) before anything goes on the scale.",
                   themes=["tanka", "sea", "sunset", "food"], poi_id="tanka-floating-village", view_sunset=True,
                   sources=poi_sources("tanka-floating-village") + [
                       src("https://www.amap.com/place/B0IA3ZREE0", "高德地图：蓝湾碧波·疍家渔排海上餐厅（地址、电话）"),
                       src("https://tw.trip.com/restaurant/china/lingshui/detail/rest-20761934/", "Trip.com：蓝湾碧波（营业时间 10:00–21:30）"),
                       src("https://www.b2b168.com/news/c0-i42978845.html", "八方资源网：码头渔船往返接驳、联系人")],
                   address=("新村镇望海大道 1 号新村疍家渔排码头（乘船登排）", "Tanka raft pier, 1 Wanghai Ave, Xincun (boat out to the rafts)"),
                   culture_tag=tag("斤", "Jin", "500 grams. Seafood is priced per jin, alive, before cooking. Watch the scale."), extra={"branch": {"id": "raft-return", "role": "main"}}))
    lg.append(water("L12", "S08", "S09", "rafts", "xincun_town", [15, 30], 20, cost={"min": 0, "max": 40}, conf="likely",
                    bz="订了蓝湾碧波，餐厅的船免费送回码头（含在餐费里）。上限是万一大风停航要自己包船：资料里 80–120 元一船，两人均摊 40 元。",
                    be="With a Lanwan Bibo booking the restaurant's boat takes you back to the pier at no charge (included in the meal). The upper figure is a private boat if the wind stops the shuttle: ¥80–120 a boat, ¥40 split by two.",
                    sched=dict(SCHED_UNK, status="likely", zh="蓝湾碧波营业至 21:30，末班返程船约 21:15；落座时与船家约定返程时间。大风预警时可能停航，17:00 前电话确认。",
                               en="Lanwan Bibo is open until 21:30 and the last boat back is about 21:15; agree the return time with the boatman when you sit down. Boats may stop in a wind warning, so call before 17:00."),
                    dev="R-rafts 2026-12-06 蓝湾碧波 末班约21:15 接送含餐费; 包船80-120元/船 兜底", sources=[src("https://tw.trip.com/restaurant/china/lingshui/detail/rest-20761934/", "Trip.com：蓝湾碧波（营业至 21:30）"),
                             src("https://www.b2b168.com/news/c0-i42978845.html", "八方资源网：码头渔船往返接驳"),
                             src("https://www.daoyouzaixian.com/scenic/hainan/lingshui/danjia-yupai/", "山海志：陵水疍家渔排（包船价）")],
                    nz="大风停航或店家说今晚没船，就改走新村夜市的岸上方案。", ne="If the wind stops the boats, or the restaurant says there is none tonight, use the shore plan at Xincun night market.", mz="餐厅接送艇", me="Restaurant shuttle boat"))
    lg[-1]["branch"] = {"id": "raft-return", "role": "main"}
    main_end = clock[0]
    # ---------------- alternate: shore sunset + Xincun night market, same start and end time
    clock[0] = split
    alt_st, alt_lg = [], []
    alt_lg.append(walk("A01", "S07", "S08a", "museum", "xincun_shore", 5, 15, 15))
    alt_st.append(stop("S08a", "stop", "xincun_shore", "新村港岸边", "Xincun Port waterfront", "新村港·日落", "Xincun sunset shore", *adv(120),
                       hours("岸线全天可达", "Shoreline open at all hours", [[0, 1440]], "estimate", "公共岸线没有开放时间限制；12-19 日落 18:08。", "A public shoreline with no opening hours; sunset on 19 Dec is 18:08."),
                       [cost("food", "岸边饮品（可选）", "A drink by the water (optional)", 0, 20, "estimate", "岸边买一杯饮料或椰子水，约 10–20 元。", "A drink or coconut water on the shore, about ¥10–20.", optional=True)],
                       "没确认渔排接送，就在新村码头边的岸线看日落，天黑再去夜市吃饭，不依赖任何船班。",
                       "If the raft shuttle isn't confirmed, watch the sunset from the shoreline by Xincun pier and walk to the night market after dark. No boat timetable needed.",
                       "Plan B costs nothing and depends on nobody's boat. Sit on the pier steps with a coconut and let the sun do the work.",
                       themes=["sea", "sunset"], view_sunset=True, address=("新村镇新村港码头岸线", "Waterfront by Xincun Port pier"), extra={"branch": {"id": "raft-return", "role": "alternate"}}))
    alt_lg.append(walk("A02", "S08a", "S08b", "xincun_shore", "xincun_market", 5, 15, 10))
    alt_st.append(stop("S08b", "stop", "xincun_market", "新村夜市", "Xincun Night Market", "新村夜市", "Xincun night market", *adv(45),
                       hours("约 18:00–次日 02:00（估计）", "≈ 18:00–02:00 (est.)", [[1080, 1560]], "estimate", "摊位营业时间没有公示，参照滨河南夜市 18:00–次日 02:00 估计。",
                             "Stall hours aren't published; assumed 18:00–02:00 like the Binhe South market.", "pois.json xincun-night-market estimate"),
                       [cost("food", "夜市晚饭", "Night-market dinner", 30, 80, "estimate", "夜市人均 30–80 元，生蚝约 50 元一打，虾饼 10 元 3 个。", "About ¥30–80 a head; oysters ¥50 a dozen, shrimp cakes ¥10 for three.", "pois.json xincun-night-market 30-80")],
                       "热门摊位排队久，生蚝先比价。中段现炸虾饼值得找。现金少用，扫码为主。",
                       "Popular stalls queue; compare oyster prices first. The fried shrimp cakes along the street are worth finding. Mostly QR payment.",
                       "Plan B dinner: oysters, shrimp cakes and shaved ice. More tourist than Binhe South, but five minutes from your bed.",
                       themes=["food", "night_market"], poi_id="xincun-night-market", sources=poi_sources("xincun-night-market"), address=("新村镇新建路 245 号", "245 Xinjian Rd, Xincun"),
                       extra={"branch": {"id": "raft-return", "role": "alternate"}}))
    alt_lg.append(walk("A03", "S08b", "S09", "xincun_market", "xincun_town", 5, 15, main_end - clock[0]))
    assert clock[0] == main_end, (fmt(clock[0]), fmt(main_end))
    # ---------------- both branches meet at the dessert shop
    dessert = stop("S09", "stop", "xincun_town", "避风港甜品店", "Bifenggang Dessert Shop", "清补凉", "Qingbuliang dessert", *adv(40),
                   hours("约 12:00–23:00（估计）", "≈ 12:00–23:00 (est.)", [[720, 1380]], "estimate", "没有公示的营业时间，按糖水铺常见的 12:00–23:00 估计。",
                         "No published hours; assumed 12:00–23:00, typical for a dessert shop.", "pois.json bifenggang-dessert estimate"),
                   [cost("food", "清补凉", "Qingbuliang", 10, 20, "estimate", "滨河南夜市清补凉 10 元一份，糖水铺按 10–20 元估计。", "Qingbuliang is ¥10 a bowl at Binhe South market; a dessert shop is assumed ¥10–20.", "pois.json bifenggang-dessert")],
                   "清补凉 10 到 20 块，晚饭吃撑了也还塞得下。营业时间是估的，到了要是关门，同一条新建路上的新村夜市也有。",
                   "Qingbuliang runs ¥10–20 and still fits after a big dinner. The hours are an estimate; if it's closed, the Xincun night market on the same road sells it too.",
                   "Qingbuliang: coconut milk poured over beans, taro, sago and jelly. A dessert that is somehow also a salad bar. Ask for less ice if the boat ride left you cold.",
                   themes=["food", "night"], poi_id="bifenggang-dessert", sources=poi_sources("bifenggang-dessert"), address=("新村镇新建路 180 号", "180 Xinjian Rd, Xincun"),
                   culture_tag=tag("清补凉", "Qingbuliang", "Literally 'clear, nourishing, cool'. Hainan's coconut-milk dessert soup."))
    return st, lg, alt_st, alt_lg, dessert
