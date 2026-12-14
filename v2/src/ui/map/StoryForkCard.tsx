import { range, tx, txBi } from '../../i18n/dict';
import { isNonZhLang } from '../../i18n/multilingual';
import {
  calendar,
  editableDays,
  lang,
  preset,
  seaBranchBudgets,
  selectPresetAction,
  settings,
  storyForkDismissed,
  switchSeaBranch,
  updateSettings,
} from '../../application/state';
import { IconCable, IconShip, IconSunset } from '../Icons';

const WD_ZH = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const WD_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function StoryForkCard({ curDay }: { curDay: 0 | 1 | 2 }) {
  const L = lang.value;
  const cal = calendar.value;
  const sb = seaBranchBudgets.value;
  const activeIds = new Set(editableDays.value.flat());
  const isCustom = preset.value === 'custom';
  const wdIdx = cal.weekdays[curDay] ?? (5 + curDay) % 7;
  const wdZh = WD_ZH[wdIdx % 7];
  const wdEn = WD_EN[wdIdx % 7];

  const isMainRaft = activeIds.has('S08');
  const isTonightShore = !activeIds.has('S08') && preset.value !== 'windy' && (activeIds.has('S08a') || activeIds.has('S08b'));
  const isNoBoat = preset.value === 'windy';
  const showSeaFork = curDay === 1 && (isMainRaft || isTonightShore || isNoBoat || preset.value === 'classic');

  return (
    <div class={`story-fork ${showSeaFork ? 'sf-raft-3way' : ''}`} data-story-fork>
      <div class="sf-head">
        <span>
          {curDay === 0 ? (
            <>
              <IconSunset size={13} /> {txBi(L, [`${wdZh} · 出发节奏`, `${wdEn} Timing`])}
            </>
          ) : showSeaFork ? (
            <>
              <IconShip size={13} /> {txBi(L, [`${wdZh} · 回程船没确认怎么办？`, `${wdEn} · Return Boat Unconfirmed?`])}
            </>
          ) : curDay === 1 ? (
            <>
              <IconSunset size={13} /> {txBi(L, [`${wdZh} · 岸上慢游（无渔排船程）`, `${wdEn} · All-Shore Day (No Rafts)`])}
            </>
          ) : (
            <>
              <IconCable size={13} /> {txBi(L, [`${wdZh} · 收官路线`, `${wdEn} Finale`])}
            </>
          )}
        </span>
        <button type="button" onClick={() => (storyForkDismissed.value = true)} aria-label="dismiss">
          ×
        </button>
      </div>

      {curDay === 0 ? (
        <div class="sf-btns">
          <button
            type="button"
            class={settings.value.depTime === '14:00' ? 'on' : ''}
            onClick={() => updateSettings({ depTime: '14:00' })}
          >
            {tx(L, ['准点 14:00', 'On time 14:00'])}
          </button>
          <button
            type="button"
            class={settings.value.depTime === '15:00' ? 'on' : ''}
            onClick={() => updateSettings({ depTime: '15:00' })}
          >
            {tx(L, ['晚出门 +60分', '+60m (15:00)'])}
          </button>
        </div>
      ) : showSeaFork ? (
        <div class="sf-btns sf-3way">
          <button
            type="button"
            data-fork-choice="main"
            class={isMainRaft ? 'on' : ''}
            onClick={() => switchSeaBranch('main')}
          >
            <span class="sf-row-txt">
              <b>{isCustom ? tx(L, ['保留当前路线', 'Keep Custom Plan']) : tx(L, ['保留原计划', 'Keep Plan'])}</b>
              <small>{sb.mainHasRafts ? tx(L, ['登渔排吃晚饭', 'Tanka rafts dinner']) : tx(L, ['保留手动添加的站点', 'Keep your stops'])}</small>
            </span>
            <em class="mono">{range(sb.main[0], sb.main[1])}</em>
          </button>
          <button
            type="button"
            data-fork-choice="tonight_shore"
            class={isTonightShore ? 'on' : ''}
            onClick={() => switchSeaBranch('tonight_shore')}
          >
            <span class="sf-row-txt">
              <b>{tx(L, ['今晚改在岸上吃', 'Ashore Tonight'])}</b>
              <small>
                {activeIds.has('S06')
                  ? tx(L, ['留分界洲 · 改看日落逛夜市', 'Keep islands · pier + market'])
                  : tx(L, ['保留其他已编行程 · 改岸上夜市', 'Keep edits · pier + night market'])}
              </small>
            </span>
            <em class="mono">{range(sb.tonight_shore[0], sb.tonight_shore[1])}</em>
          </button>
          <button
            type="button"
            data-fork-choice="alt"
            class={isNoBoat ? 'on' : ''}
            onClick={() => switchSeaBranch('alt')}
          >
            <span class="sf-row-txt">
              <b>{tx(L, ['全程不坐船', 'No Boats All Trip'])}</b>
              <small>{tx(L, ['切换岸上吃货路线', 'Switch to Shore Food'])}</small>
            </span>
            <em class="mono">{range(sb.alt[0], sb.alt[1])}</em>
          </button>
        </div>
      ) : curDay === 1 ? (
        <div class="sf-btns">
          <button type="button" onClick={() => selectPresetAction('classic')}>
            {isNonZhLang(L) ? 'Switch to Classic Coast' : '切回经典山海（含离岛）'}
          </button>
          <button type="button" onClick={() => selectPresetAction('windy')}>
            {isNonZhLang(L) ? 'Switch to Shore Food' : '切到岸上吃货线'}
          </button>
        </div>
      ) : (
        <div class="sf-btns">
          <button
            type="button"
            class={preset.value === 'classic' ? 'on' : ''}
            onClick={() => selectPresetAction('classic')}
          >
            {tx(L, ['经典 · 跨海缆车', 'Classic Cableway'])}
          </button>
          <button
            type="button"
            class={preset.value === 'lighthouse' ? 'on' : ''}
            onClick={() => selectPresetAction('lighthouse')}
          >
            {tx(L, ['慢游 · 自由灯塔', 'Slow Lighthouse'])}
          </button>
        </div>
      )}
    </div>
  );
}
