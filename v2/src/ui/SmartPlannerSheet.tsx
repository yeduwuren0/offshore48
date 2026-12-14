import { useState } from 'preact/hooks';
import { range, tx } from '../i18n/dict';
import { isNonZhLang } from '../i18n/multilingual';
import { formatBudgetDelta } from '../core/diff';
import {
  DUAL_PREF_OPTIONS,
  WHAT_IF_CARDS,
  matchDualRoommates,
  planFromNaturalLanguage,
  simulateWhatIf,
  type DualPrefKey,
  type WhatIfId,
} from '../core/smart';
import {
  PLANNER,
  activeChain,
  applyCustomDays,
  editableDays,
  lang,
  settings,
  sheet,
  smartTab,
} from '../application/state';
import { IconCheck, IconCompass, IconSparkles, IconUsers } from './Icons';

const NL_SAMPLES_ZH = [
  '我们三个人，人均预算八百以内，不想太赶，想吃海鲜、看日落，最好不用坐船。',
  '两个人预算600元以内，喜欢看海和咖啡拍照，不想坐船。',
  '四个人自驾，想上分界洲岛看玻璃海、吃渔排海鲜和坐跨海缆车。',
];

const NL_SAMPLES_EN = [
  '3 of us, budget under 800, relaxed pace, seafood and sunset, prefer no boats.',
  '2 people under 600, coastal cafes and lighthouse sunset, overland only.',
  '4 friends driving, island reef, seafood dinner and sea cableway.',
];

export function SmartPlannerContent({ onApplied }: { onApplied?: () => void }) {
  const L = lang.value;
  const active = smartTab.value;
  const ch = activeChain.value;
  const days = editableDays.value;
  const s = settings.value;

  // What-If state
  const [selectedWhatIf, setSelectedWhatIf] = useState<WhatIfId>('rainy');
  const whatIfProposal = simulateWhatIf(selectedWhatIf, PLANNER, ch, days, s, L);

  // Natural Language state
  const [nlText, setNlText] = useState(
    isNonZhLang(L) ? NL_SAMPLES_EN[0] : NL_SAMPLES_ZH[0]
  );
  const nlResult = nlText.trim().length >= 3 ? planFromNaturalLanguage(nlText, PLANNER, ch, s, L) : null;

  // Dual-Roommate state
  const [myPrefs, setMyPrefs] = useState<DualPrefKey[]>(['food', 'sunset']);
  const [matePrefs, setMatePrefs] = useState<DualPrefKey[]>(['culture', 'island']);
  const [myBudget, setMyBudget] = useState<number>(800);
  const [mateBudget, setMateBudget] = useState<number>(1000);

  const togglePref = (list: DualPrefKey[], setList: (v: DualPrefKey[]) => void, key: DualPrefKey) => {
    setList(list.includes(key) ? list.filter((k) => k !== key) : [...list, key]);
  };

  const dualResult = matchDualRoommates({
    myPrefs,
    roommatePrefs: matePrefs,
    myBudget,
    roommateBudget: mateBudget,
    planner: PLANNER,
    currentChain: ch,
    currentSettings: s,
    lang: L,
  });

  const applyAndClose = (
    nextDays: [string[], string[], string[]],
    nextSettings: typeof s,
    titleZh: string,
    titleEn: string,
    nextPreset?: 'classic' | 'lighthouse' | 'windy' | 'custom'
  ) => {
    const ok = applyCustomDays(nextDays, undefined, tx(L, [titleZh, titleEn]), {
      nextSettings,
      nextPreset: nextPreset ?? 'custom',
      titleZh,
      titleEn,
      showBanner: true,
    });
    if (ok) {
      sheet.value = null;
      onApplied?.();
    }
  };

  return (
    <div class="smart-sheet" data-smart-sheet>
      <div class="smart-head">
        <span class="ps-eyebrow mono">OFFSHORE 48H · OFFLINE INTELLIGENT PLANNER</span>
        <h3 id="sheetTitle">{tx(L, ['智能旅行规划工坊', 'Smart Trip Planner Studio'])}</h3>
        <p class="lead">
          {tx(L, [
            '完全离线运行：试算「如果…」备选方案、用自然语言说出想法，或与国际室友共同匹配双方都满意的路线。',
            '100% offline: simulate What-If contingencies, plan in plain language, or match both roommates’ preferences.',
          ])}
        </p>
      </div>

      <div class="smart-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          data-smart-tab="whatif"
          class={active === 'whatif' ? 'on' : ''}
          onClick={() => (smartTab.value = 'whatif')}
        >
          <IconCompass size={14} /> {tx(L, ['如果…模拟器', 'What-If Simulator'])}
        </button>
        <button
          type="button"
          role="tab"
          data-smart-tab="nl"
          class={active === 'nl' ? 'on' : ''}
          onClick={() => (smartTab.value = 'nl')}
        >
          <IconSparkles size={14} /> {tx(L, ['一句话规划', 'Ask in Plain Text'])}
        </button>
        <button
          type="button"
          role="tab"
          data-smart-tab="dual"
          class={active === 'dual' ? 'on' : ''}
          onClick={() => (smartTab.value = 'dual')}
        >
          <IconUsers size={14} /> {tx(L, ['双人旅行模式', 'Dual-Roommate Mode'])}
        </button>
      </div>

      {active === 'whatif' && (
        <div class="smart-body" data-whatif-panel>
          <div class="whatif-grid">
            {WHAT_IF_CARDS.map((c) => (
              <button
                key={c.id}
                type="button"
                data-whatif={c.id}
                class={`whatif-chip ${selectedWhatIf === c.id ? 'on' : ''}`}
                onClick={() => setSelectedWhatIf(c.id)}
              >
                <strong>{isNonZhLang(L) ? c.en : c.zh}</strong>
                <small>{isNonZhLang(L) ? c.subEn : c.subZh}</small>
              </button>
            ))}
          </div>

          {whatIfProposal && (
            <div class="smart-preview" data-whatif-preview>
              <div class="sp-top">
                <h4>{isNonZhLang(L) ? whatIfProposal.headlineEn : whatIfProposal.headlineZh}</h4>
                <span class="sp-delta mono">{formatBudgetDelta(whatIfProposal.diff, L)}</span>
              </div>
              <p class="sp-reason">{isNonZhLang(L) ? whatIfProposal.reasonEn : whatIfProposal.reasonZh}</p>

              <table class="diff-table mono">
                <thead>
                  <tr>
                    <th />
                    <th>{tx(L, ['调整前', 'Before'])}</th>
                    <th>{tx(L, ['调整后', 'After'])}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>{tx(L, ['游览站数', 'Stops'])}</td>
                    <td>{whatIfProposal.diff.beforeStopCount} {tx(L, ['站', 'stops'])}</td>
                    <td><b>{whatIfProposal.diff.afterStopCount} {tx(L, ['站', 'stops'])}</b></td>
                  </tr>
                  <tr>
                    <td>{tx(L, ['人均预算', 'Budget / pp'])}</td>
                    <td>{range(whatIfProposal.diff.beforeBudget[0], whatIfProposal.diff.beforeBudget[1])}</td>
                    <td><b>{range(whatIfProposal.diff.afterBudget[0], whatIfProposal.diff.afterBudget[1])}</b></td>
                  </tr>
                  <tr>
                    <td>{tx(L, ['船程 / 索道段', 'Ferry / Cable'])}</td>
                    <td>{whatIfProposal.diff.beforeWaterLegs} {tx(L, ['段', 'legs'])}</td>
                    <td><b>{whatIfProposal.diff.afterWaterLegs} {tx(L, ['段', 'legs'])}</b></td>
                  </tr>
                </tbody>
              </table>

              <div class="algo-strip mono" data-algo-stats>
                <span>{tx(L, [`匹配度 ${whatIfProposal.telemetry.matchScore}%`, `Match ${whatIfProposal.telemetry.matchScore}%`])}</span>
                <span>{tx(L, [`评估 ${whatIfProposal.telemetry.candidatesEvaluated} 候选解`, `${whatIfProposal.telemetry.candidatesEvaluated} candidates`])}</span>
                <span>{tx(L, [`总程 ${whatIfProposal.telemetry.totalKm} km`, `${whatIfProposal.telemetry.totalKm} km`])}</span>
                {whatIfProposal.telemetry.kmSaved > 0 && (
                  <span>2-Opt -{whatIfProposal.telemetry.kmSaved} km</span>
                )}
              </div>

              <ul class="sp-highlights">
                {(isNonZhLang(L) ? whatIfProposal.highlightsEn : whatIfProposal.highlightsZh).map((h, i) => (
                  <li key={i}><IconCheck size={13} /> {h}</li>
                ))}
              </ul>

              <div class="sp-actions">
                <button
                  type="button"
                  class="btn-primary"
                  data-apply-whatif
                  onClick={() =>
                    applyAndClose(
                      whatIfProposal.nextDays,
                      whatIfProposal.nextSettings,
                      whatIfProposal.headlineZh,
                      whatIfProposal.headlineEn,
                      whatIfProposal.nextPreset
                    )
                  }
                >
                  {tx(L, ['采用这个替代方案', 'Adopt This Plan'])}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {active === 'nl' && (
        <div class="smart-body" data-nl-panel>
          <label class="nl-label">
            <span>{tx(L, ['告诉地图你们想怎么玩（离线本地语义解析）', 'Describe your ideal weekend (100% offline parser)'])}</span>
            <textarea
              rows={3}
              data-nl-input
              value={nlText}
              placeholder={tx(L, [
                '例如：我们三个人，人均预算八百以内，不想太赶，想吃海鲜、看日落，最好不用坐船。',
                'e.g. 3 of us, under 800, relaxed pace, seafood and sunset, no boats.',
              ])}
              onInput={(e) => setNlText((e.currentTarget as HTMLTextAreaElement).value)}
            />
          </label>
          <div class="nl-samples">
            {(isNonZhLang(L) ? NL_SAMPLES_EN : NL_SAMPLES_ZH).map((sample, idx) => (
              <button key={idx} type="button" onClick={() => setNlText(sample)}>
                “{sample.slice(0, 22)}…”
              </button>
            ))}
          </div>

          {nlResult && (
            <div class="smart-preview" data-nl-preview>
              <div class="nl-tags mono">
                {(isNonZhLang(L) ? nlResult.tagsEn : nlResult.tagsZh).map((tag, i) => (
                  <span key={i}>{tag}</span>
                ))}
              </div>
              <p class="sp-reason">{isNonZhLang(L) ? nlResult.summaryEn : nlResult.summaryZh}</p>

              <div class="algo-strip mono" data-algo-stats>
                <span>{tx(L, [`特征匹配 ${nlResult.telemetry.matchScore}%`, `Match ${nlResult.telemetry.matchScore}%`])}</span>
                <span>{tx(L, [`多目标评估 ${nlResult.telemetry.candidatesEvaluated} 解`, `${nlResult.telemetry.candidatesEvaluated} evaluated`])}</span>
                <span>{tx(L, [`全程 ${nlResult.telemetry.totalKm} km`, `${nlResult.telemetry.totalKm} km`])}</span>
              </div>

              <div class="nl-days-preview">
                {nlResult.nextDays.map((dayIds, d) => (
                  <div key={d} class="nl-day-col">
                    <small class="mono">DAY {d + 1}</small>
                    <p>
                      {dayIds
                        .map((id) => {
                          const st = PLANNER.getStop(id);
                          return st ? (isNonZhLang(L) ? st.card_title_en : st.card_title_zh) : id;
                        })
                        .join(' → ')}
                    </p>
                  </div>
                ))}
              </div>

              <div class="sp-actions">
                <button
                  type="button"
                  class="btn-primary"
                  data-apply-nl
                  onClick={() =>
                    applyAndClose(
                      nlResult.nextDays,
                      nlResult.nextSettings,
                      '已按自然语言需求重排行程',
                      'Applied custom route from your prompt'
                    )
                  }
                >
                  {tx(L, ['应用这条定制路线', 'Apply Custom Route'])}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {active === 'dual' && (
        <div class="smart-body" data-dual-panel>
          <div class="dual-cols">
            <div class="dual-col">
              <h4>{tx(L, ['我的选择（我）', 'My Preferences (Me)'])}</h4>
              <div class="dual-chips">
                {DUAL_PREF_OPTIONS.map((o) => (
                  <button
                    key={o.key}
                    type="button"
                    data-dual-me={o.key}
                    class={myPrefs.includes(o.key) ? 'on' : ''}
                    onClick={() => togglePref(myPrefs, setMyPrefs, o.key)}
                  >
                    {isNonZhLang(L) ? o.en : o.zh}
                  </button>
                ))}
              </div>
              <div class="dual-budget">
                <span>{tx(L, ['我的预算', 'My budget'])}</span>
                <div class="dual-b-btns mono">
                  {[600, 800, 1000, 1500].map((v) => (
                    <button key={v} type="button" class={myBudget === v ? 'on' : ''} onClick={() => setMyBudget(v)}>
                      ¥{v}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div class="dual-col">
              <h4>{tx(L, ['室友的选择（Amara）', 'Roommate Preferences'])}</h4>
              <div class="dual-chips">
                {DUAL_PREF_OPTIONS.map((o) => (
                  <button
                    key={o.key}
                    type="button"
                    data-dual-mate={o.key}
                    class={matePrefs.includes(o.key) ? 'on' : ''}
                    onClick={() => togglePref(matePrefs, setMatePrefs, o.key)}
                  >
                    {isNonZhLang(L) ? o.en : o.zh}
                  </button>
                ))}
              </div>
              <div class="dual-budget">
                <span>{tx(L, ['室友预算', 'Roommate budget'])}</span>
                <div class="dual-b-btns mono">
                  {[600, 800, 1000, 1500].map((v) => (
                    <button key={v} type="button" class={mateBudget === v ? 'on' : ''} onClick={() => setMateBudget(v)}>
                      ¥{v}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {dualResult && (
            <div class="smart-preview" data-dual-preview>
              <div class="sp-top">
                <h4>{tx(L, ['双方都满意的折中方案', 'Balanced Dual-Roommate Plan'])}</h4>
                <span class="sp-delta mono">
                  {range(dualResult.diff.afterBudget[0], dualResult.diff.afterBudget[1])} / pp
                </span>
              </div>
              <p class="sp-reason">{isNonZhLang(L) ? dualResult.summaryEn : dualResult.summaryZh}</p>

              <div class="nash-bars mono" data-nash-bars>
                <div class="nb-item">
                  <span>{tx(L, ['我的匹配度', 'My match'])}</span>
                  <div class="nb-track"><i style={{ width: `${dualResult.telemetry.myScore ?? 90}%` }} /></div>
                  <b>{dualResult.telemetry.myScore ?? 90}%</b>
                </div>
                <div class="nb-item">
                  <span>{tx(L, ['室友匹配度', 'Roommate'])}</span>
                  <div class="nb-track"><i class="teal" style={{ width: `${dualResult.telemetry.roommateScore ?? 90}%` }} /></div>
                  <b>{dualResult.telemetry.roommateScore ?? 90}%</b>
                </div>
                <div class="nb-item">
                  <span>{tx(L, ['Nash 公平度', 'Nash fairness'])}</span>
                  <div class="nb-track"><i class="gold" style={{ width: `${dualResult.telemetry.fairnessScore ?? 95}%` }} /></div>
                  <b>{dualResult.telemetry.fairnessScore ?? 95}%</b>
                </div>
              </div>

              <div class="dual-reasons">
                {dualResult.reasons.map((r) => (
                  <div key={r.stopId} class="dual-reason-row">
                    <b>{isNonZhLang(L) ? r.stopEn : r.stopZh}</b>
                    <span>{isNonZhLang(L) ? r.forWhoEn : r.forWhoZh}</span>
                  </div>
                ))}
              </div>

              <div class="sp-actions">
                <button
                  type="button"
                  class="btn-primary"
                  data-apply-dual
                  onClick={() =>
                    applyAndClose(
                      dualResult.nextDays,
                      dualResult.nextSettings,
                      '已生成双人偏好匹配路线',
                      'Applied dual-roommate matched route'
                    )
                  }
                >
                  {tx(L, ['采用这份双人行程', 'Adopt Dual-Roommate Route'])}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
