import { useState } from 'preact/hooks';
import { tx } from '../../i18n/dict';
import { isNonZhLang } from '../../i18n/multilingual';
import { STUDENT_SAVINGS } from '../../core/studio';
import { lang, studentDiscountPreview } from '../../application/state';
import { IconCap } from '../Icons';

export function StudentIdFlipCard() {
  const L = lang.value;
  const [flipState, setFlipState] = useState<'front' | 'win' | 'refused'>('front');
  const [tries, setTries] = useState(0);
  const flipped = flipState !== 'front';

  const handleFlip = () => {
    const nextTries = tries + 1;
    setTries(nextTries);
    if (flipState === 'front') setFlipState(nextTries % 2 === 1 ? 'win' : 'refused');
    else setFlipState(flipState === 'win' ? 'refused' : 'win');
  };

  return (
    <div class="stu-wrap">
      <div class="stu-head">
        <b><IconCap size={15} /> {tx(L, ['国际学生证 · 窗口翻盖验票模拟', 'Intl Student ID · Ticket Counter Flip'])}</b>
        <span class="mono">{tx(L, ['不计入保底预算', 'Excluded from base'])}</span>
      </div>
      <button
        type="button"
        data-stu-flip
        class={`stu-card ${flipped ? 'flipped' : ''} ${flipState === 'win' ? 'win' : flipState === 'refused' ? 'ref' : ''}`}
        onClick={handleFlip}
        aria-pressed={flipped}
      >
        <div class="stu-face front">
          <div class="stu-top mono">
            <span>LI&apos;AN PILOT ZONE · STUDENT PASS</span>
            <span>PASSPORT + ENROLMENT</span>
          </div>
          <div class="stu-nm">{tx(L, ['Amara · 点击翻卡模拟景区窗口验票 ↗', 'Amara · Tap to simulate ticket-office check ↗'])}</div>
          <div class="stu-sub mono">{isNonZhLang(L) ? STUDENT_SAVINGS.detailEn : STUDENT_SAVINGS.detailZh}</div>
        </div>
        <div class="stu-face back">
          <div class={`stu-stamp mono ${flipState === 'win' ? 'ok' : 'no'}`}>
            {flipState === 'win' ? 'STUDENT ✓  -¥90–115' : 'UNVERIFIED / REFUSED'}
          </div>
          <div class="stu-res">
            {flipState === 'win'
              ? tx(L, [
                  '模拟通过：若分界洲与猴岛均适用学生价，估算可省 ¥90–115；请现场携带四件套向窗口确认。再次点击可切换结果。',
                  'Simulated pass: if eligible at both parks, est. ¥90–115 saved; confirm at the ticket window. Tap again to toggle.',
                ])
              : tx(L, [
                  '模拟未通过：两景区均未公开说明外国学生证与护照替代细则，出发前请致电或现场核验。再次点击可切换结果。',
                  'Simulated decline: neither park publishes foreign student-card rules; verify before purchase. Tap again to toggle.',
                ])}
          </div>
        </div>
      </button>
      <div class="stu-foot">
        <span class="mono">
          {tx(L, ['四件套：护照原件 + 校园卡 + 英文在读证明 + 公章 · 已试 ', 'Bring 4 items: Passport + Campus ID + Enrolment + Seal · flips '])}
          {tries}
        </span>
        <label class="stu-chk">
          <input
            type="checkbox"
            checked={studentDiscountPreview.value}
            onChange={(e) => (studentDiscountPreview.value = (e.currentTarget as HTMLInputElement).checked)}
          />
          <span>{tx(L, ['顶栏预算试算减免', 'Preview in header budget'])}</span>
        </label>
      </div>
    </div>
  );
}
