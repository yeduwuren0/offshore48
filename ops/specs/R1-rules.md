R1 规则变更（重读 `C:\Users\admin\offshore48\BRIEF.md`，"已定决策"第 2 条是新规则）。

用户无法实地核实，所以查不到的数字不要只写 null：
1. 价格、营业时间、停留时长这类字段，能从同类数据推算的就给估计区间，新增字段 `basis` 写清推算依据（例如"同类景区门票 X 元 ±20%"），`confidence` 标 `estimate`。完全没有依据的写 null 并标 `unverified`。
2. 景点是否仍在营业、是否已改名这类事实，只能 verified、likely 或 unverified，不要估计。怀疑已停业的地点不要放进 pois.json，写进 pois-notes.md。
3. 额外产出 `research/poi-verify-checklist.json`：每个 `estimate` 或 `unverified` 的重要字段一条，字段：`poi_id`、`field`、`our_estimate`、`how_to_verify_zh`、`how_to_verify_en`、`phone_or_channel`（只用你从来源里查到的真实电话或官方渠道，不要编造）、`impact`（high/medium/low）。
4. 之前的要求（不凑数、至少 20 个 verified 或 likely、代理用法、Nominatim 结果必须含"陵水黎族自治县"）全部继续有效。
