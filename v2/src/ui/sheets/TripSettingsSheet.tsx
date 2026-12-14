import { tx, txBi } from '../../i18n/dict';
import { isNonZhLang } from '../../i18n/multilingual';
import { STUDENT_SAVINGS } from '../../core/studio';
import { isValidDepDateTime } from '../../core/time';
import {
  lang,
  preset,
  selectPresetAction,
  settings,
  sheet,
  smartTab,
  studentDiscountPreview,
  updateSettings,
} from '../../application/state';
import type { TransportMode } from '../../core/types';
import { IconCap, IconCompass, IconUsers } from '../Icons';

export function TripSettingsContent() {
  const L = lang.value;
  const s = settings.value;
  const p = preset.value;
  return (
    <div class="settings-sheet">
      <h3 id="sheetTitle">{txBi(L, ['出发设置与室友偏好匹配', 'Trip Setup & Matcher'])}</h3>
      <p class="lead">
        {tx(L, [
          '修改出发日期、时间、人数或交通方式后，全行程时间轴、日落窗口与人均预算将实时重算。',
          'Adjust departure date, time, party size, or transport — schedule, sunsets, and budget recalculate live.',
        ])}
      </p>

      <div class="opt-grid">
        <label>
          <span>{tx(L, ['出发日期', 'Start date'])}</span>
          <input
            type="date"
            min="2020-01-01"
            max="2035-12-31"
            value={s.depDate}
            onChange={(e) => {
              const el = e.currentTarget as HTMLInputElement;
              if (isValidDepDateTime(el.value, s.depTime)) updateSettings({ depDate: el.value });
              else el.value = s.depDate;
            }}
          />
        </label>
        <label>
          <span>{tx(L, ['出发时间', 'Depart time'])}</span>
          <input
            type="time"
            value={s.depTime}
            onChange={(e) => {
              const el = e.currentTarget as HTMLInputElement;
              if (isValidDepDateTime(s.depDate, el.value)) updateSettings({ depTime: el.value });
              else el.value = s.depTime;
            }}
          />
        </label>
        <div class="opt-chips">
          <span>{tx(L, ['同行人数', 'Party'])}:</span>
          {[1, 2, 3, 4, 6].map((n) => (
            <button key={n} type="button" class={s.party === n ? 'on' : ''} onClick={() => updateSettings({ party: n })}>
              {n}p
            </button>
          ))}
        </div>
        <div class="opt-chips">
          <span>{tx(L, ['交通方式', 'Transport'])}:</span>
          {([
            ['taxi', ['打车', 'Taxi']],
            ['car', ['自驾', 'Car']],
            ['bus', ['公交', 'Bus']],
            ['ebike', ['小电驴', 'E-bike']],
          ] as [TransportMode, [string, string]][]).map(([mode, lbl]) => (
            <button
              key={mode}
              type="button"
              class={s.transport === mode ? 'on' : ''}
              onClick={() => updateSettings({ transport: mode, legTransports: undefined })}
            >
              {tx(L, lbl)}
            </button>
          ))}
        </div>
      </div>

      <div class="matcher-box">
        <div class="matcher-head">
          <h4><IconCompass size={15} /> {tx(L, ['室友偏好一键匹配路线', 'Roommate Style Matcher'])}</h4>
          <button
            type="button"
            class="matcher-dual-btn"
            onClick={() => {
              smartTab.value = 'dual';
              sheet.value = 'smart';
            }}
          >
            <IconUsers size={13} /> {tx(L, ['打开双人偏好对比', 'Open Dual-Roommate Mode'])}
          </button>
        </div>
        <div class="matcher-grid">
          <button type="button" class={p === 'classic' ? 'on' : ''} onClick={() => selectPresetAction('classic')}>
            <b>{tx(L, ['山海全景摄影派', 'Classic Island & Cableway'])}</b>
            <small>{tx(L, ['分界洲岛 + 疍家渔排 + 猴岛跨海索道', 'Fenjiezhou + Tanka Rafts + Sea Cableway'])}</small>
          </button>
          <button type="button" class={p === 'lighthouse' ? 'on' : ''} onClick={() => selectPresetAction('lighthouse')}>
            <b>{tx(L, ['慢节奏灯塔日落派', 'Slow Coast & Lighthouse'])}</b>
            <small>{tx(L, ['清水湾自由灯塔 + 海岸咖啡 + 不赶早', 'Freedom Lighthouse + seaside cafes + easy pace'])}</small>
          </button>
          <button type="button" class={p === 'windy' ? 'on' : ''} onClick={() => selectPresetAction('windy')}>
            <b>{tx(L, ['岸上吃货 / 防晕船派', 'Shoreline Foodie / No Boats'])}</b>
            <small>{tx(L, ['全陆路夜市酸粉 + 椰林美食，无离岛船风险', '100% overland markets & eats, zero ferry risk'])}</small>
          </button>
        </div>
      </div>

      <div class="stu-box">
        <label class="stu-toggle">
          <input
            type="checkbox"
            checked={studentDiscountPreview.value}
            onChange={(e) => (studentDiscountPreview.value = (e.currentTarget as HTMLInputElement).checked)}
          />
          <span>
            <IconCap size={14} /> {tx(L, ['顶栏预算试算学生证优惠（估省 ¥90–115）', 'Preview student-ID discount in header budget (est. -¥90–115)'])}
          </span>
        </label>
        <small>{isNonZhLang(L) ? STUDENT_SAVINGS.detailEn : STUDENT_SAVINGS.detailZh}</small>
      </div>
    </div>
  );
}
