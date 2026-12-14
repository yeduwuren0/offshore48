import { COPY, biSub, money, range, tx, txBi } from '../../i18n/dict';
import { isNonZhLang } from '../../i18n/multilingual';
import { ROUTE_DATA, budget, lang, tier } from '../../application/state';
import { StudentIdFlipCard } from './StudentIdFlipCard';

export function CostSheetContent() {
  const L = lang.value;
  const b = budget.value;
  const selTier = tier.value;
  const cats = ROUTE_DATA.cost_summary.categories;
  const maxCat = Math.max(1, ...Object.values(b.comfort.by_cat));

  return (
    <div>
      <h3 id="sheetTitle">{txBi(L, ['花费清单', 'Cost Sheet'])}</h3>
      <p class="lead">{isNonZhLang(L) ? ROUTE_DATA.meta.tiers.formula_en : ROUTE_DATA.meta.tiers.formula_zh}</p>
      {biSub(L, ROUTE_DATA.meta.tiers.formula_en) && <p class="lead bi-en">{ROUTE_DATA.meta.tiers.formula_en}</p>}
      <div class="tier-row">
        <button type="button" class={selTier === 'lean' ? 'on' : ''} onClick={() => (tier.value = 'lean')}>
          <small>{tx(L, COPY.lean)}</small>
          <b class="mono">¥{money(b.lean.total)}</b>
        </button>
        <button type="button" class={selTier === 'comfort' ? 'on' : ''} onClick={() => (tier.value = 'comfort')}>
          <small>{tx(L, COPY.comfort)}</small>
          <b class="mono">¥{money(b.comfort.total)}</b>
        </button>
        <div class="tier-range">
          <small>{tx(L, ['全区间', 'Range'])}</small>
          <b class="mono">{range(b.lean.total, b.comfort.total)}</b>
        </div>
      </div>
      {(['transport', 'food', 'tickets', 'lodging'] as const).map((k) => {
        const lo = b.lean.by_cat[k];
        const hi = b.comfort.by_cat[k];
        return (
          <div key={k} class="cat-bar-row">
            <div class="cat-bar-top">
              <span>
                {isNonZhLang(L) ? cats[k].label_en : cats[k].label_zh}
                {biSub(L, cats[k].label_en) && <small class="bi-en"> · {cats[k].label_en}</small>}
              </span>
              <b class="mono">{range(lo, hi)}</b>
            </div>
            <div class="cat-track">
              <i style={{ left: '0%', width: `${(lo / maxCat) * 100}%` }} />
              <i class="span" style={{ left: `${(lo / maxCat) * 100}%`, width: `${((hi - lo) / maxCat) * 100}%` }} />
            </div>
          </div>
        );
      })}
      <StudentIdFlipCard />
    </div>
  );
}
