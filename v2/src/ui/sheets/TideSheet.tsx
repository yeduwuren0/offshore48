import { useState } from 'preact/hooks';
import { tx, txBi } from '../../i18n/dict';
import { isNonZhLang } from '../../i18n/multilingual';
import { TIDE_DEC_2026, sunForDec } from '../../core/studio';
import { hhmm, hm } from '../../core/time';
import { lang } from '../../application/state';
import { StudentIdFlipCard } from './StudentIdFlipCard';

export function TideSheetContent() {
  const L = lang.value;
  const [dayKey, setDayKey] = useState('12-18');
  const info = TIDE_DEC_2026[dayKey] || TIDE_DEC_2026['12-18'];
  const [meters, setMeters] = useState<number>(info.range);
  const sun = sunForDec(dayKey);
  const lowM = hm(info.low);
  const winStr = `${hhmm(lowM - 120)}–${hhmm(lowM + 60)}`;
  const norm = Math.max(0, Math.min(1, (meters - 0.65) / 0.9));
  const waterY = Math.round(196 - norm * 88);
  const exposed = meters <= 1.05;
  const reefTipExposed = waterY > 158;
  const raftDeckY = waterY - 6;
  const boatY = waterY - 2;
  const ropeMidX = 376;
  const ropeMidY = Math.max(waterY + 4, raftDeckY + 12);

  return (
    <div class="tide-sheet">
      <h3 id="sheetTitle">{txBi(L, ['2026年12月 陵水潮汐与赶海水尺', 'Dec 2026 Tide Gauge'])}</h3>
      <p class="lead">
        {tx(L, [
          '黎安港/新村港半日潮平均潮差仅 0.36 m，仅大潮日（12/7–11、12/20–25）露出岭仔村海草礁石。',
          'Only spring-tide days (Dec 7–11, 20–25) fully expose Lingzai seagrass & coral reefs.',
        ])}
      </p>
      <div class="td-hero">
        <div>
          <small class="mono">
            {dayKey} · {isNonZhLang(L) ? info.typeEn : info.type}
            {info.noteZh ? ` · ${isNonZhLang(L) ? info.noteEn : info.noteZh}` : ''}
          </small>
          <b class="td-big mono">{info.range.toFixed(2)} m</b>
        </div>
        <div class="td-meta mono">
          <span>
            {tx(L, ['赶海窗口', 'Tidepool'])}: <b>{info.ok ? winStr : tx(L, ['小潮无窗口', 'None (Neap)'])}</b>
          </span>
          <span>
            {tx(L, ['日出 / 日落', 'Sunrise / Sunset'])}: <b>{sun.sunrise} / {sun.sunset}</b>
          </span>
        </div>
        <span class={`st-chip ${info.ok === true ? 'ok' : 'closed'}`}>
          {info.ok === true
            ? tx(L, ['✦ 大潮赶海成立', '✦ Spring Tide OK'])
            : info.ok === 'marginal'
              ? tx(L, ['临界过渡日', 'Marginal'])
              : tx(L, ['不建议赶海', 'Not Ideal'])}
        </span>
      </div>

      <div class="td-cal" role="grid" aria-label="2026-12">
        {Object.entries(TIDE_DEC_2026).map(([k, td]) => (
          <button
            key={k}
            type="button"
            class={`td-day ${td.ok === true ? 'spring' : td.ok === 'marginal' ? 'marg' : ''} ${k === dayKey ? 'on' : ''}`}
            onClick={() => {
              setDayKey(k);
              setMeters(td.range);
            }}
          >
            <b>{Number(k.slice(3))}</b>
            <small class="mono">{td.range.toFixed(2)}</small>
          </button>
        ))}
      </div>

      <div class="td-gauge">
        <div class="tdg-top">
          <b>{tx(L, ['拖动水尺 · 观察礁石露面与渔排水位', 'Drag Tide Gauge (0.65m – 1.55m)'])}</b>
          <span class="mono">{meters.toFixed(2)} m</span>
        </div>
        <svg class="td-svg" viewBox="0 0 640 250" role="img" aria-label="Lingshui tide cross-section diagram">
          <defs>
            <linearGradient id="tdSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#c9e6f0" />
              <stop offset="68%" stop-color="#eef7f6" />
              <stop offset="100%" stop-color="#fbf3df" />
            </linearGradient>
            <linearGradient id="tdSea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#1ca0a0" stop-opacity="0.62" />
              <stop offset="48%" stop-color="#0b6f7a" stop-opacity="0.78" />
              <stop offset="100%" stop-color="#063952" stop-opacity="0.90" />
            </linearGradient>
            <linearGradient id="tdSand" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#dfc394" />
              <stop offset="100%" stop-color="#b48f5a" />
            </linearGradient>
            <linearGradient id="tdRock" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#6c695f" />
              <stop offset="55%" stop-color="#4e524e" />
              <stop offset="100%" stop-color="#353b3b" />
            </linearGradient>
            <radialGradient id="tdSunGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="#fff8d6" stop-opacity="0.95" />
              <stop offset="55%" stop-color="#ffdd8c" stop-opacity="0.35" />
              <stop offset="100%" stop-color="#ffdd8c" stop-opacity="0" />
            </radialGradient>
            <radialGradient id="tdLanternGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="#ffcf62" stop-opacity="0.9" />
              <stop offset="100%" stop-color="#ff8c24" stop-opacity="0" />
            </radialGradient>
          </defs>

          <rect width="640" height="250" fill="url(#tdSky)" />
          <circle cx="520" cy="42" r="44" fill="url(#tdSunGlow)" />
          <circle cx="520" cy="42" r="14" fill="#fff9e2" opacity="0.92" />
          <path d="M90 48 Q112 36 136 46 Q152 38 172 48 Z" fill="#ffffff" opacity="0.62" />
          <path d="M260 36 Q278 27 298 35 Q312 29 326 36 Z" fill="#ffffff" opacity="0.52" />

          <path d="M0 128 Q68 88 148 106 Q220 92 295 126 L295 155 L0 155 Z" fill="#89b1a7" opacity="0.55" />
          <path d="M0 138 Q56 108 118 122 Q178 118 228 142 L228 170 L0 170 Z" fill="#6b968a" opacity="0.58" />
          <g transform="translate(64,104)" opacity="0.65">
            <path d="M0 24 Q-2 12 3 0" stroke="#4d6f61" stroke-width="2" fill="none" />
            <path d="M3 0 Q-7 -3 -12 4 M3 0 Q12 -4 16 3 M3 0 Q-3 -9 5 -11 M3 0 Q9 -9 14 -6" stroke="#4d6f61" stroke-width="1.6" fill="none" />
          </g>

          <path d="M0 178 Q58 164 110 158 Q158 148 196 164 Q236 178 276 162 Q314 156 346 188 Q418 216 510 222 Q582 224 640 218 L640 250 L0 250 Z" fill="url(#tdSand)" />
          <path d="M72 174 Q112 146 154 150 Q186 154 206 170 Q232 182 262 162 Q292 150 322 176 L310 198 L82 196 Z" fill="url(#tdRock)" />
          <path d="M98 160 Q126 149 152 154" stroke="#999688" stroke-width="2" fill="none" opacity="0.7" />
          <path d="M256 168 Q284 155 304 166" stroke="#999688" stroke-width="1.8" fill="none" opacity="0.65" />

          <g stroke="#2c7a5b" stroke-width="2" fill="none" stroke-linecap="round">
            <path d="M198 182 Q194 170 201 160 M205 184 Q208 172 203 162 M213 185 Q218 173 214 164" />
            <path d="M332 196 Q328 184 335 174 M340 198 Q344 186 339 177" />
            <path d="M54 178 Q50 167 56 158 M61 179 Q64 168 60 161" />
          </g>

          <g opacity={reefTipExposed ? 1 : 0.72}>
            <path d="M132 152 L134 146 L136 152 L142 152 L137 155 L139 161 L134 157 L129 161 L131 155 L126 152 Z" fill="#e05a33" stroke="#fff4e4" stroke-width="0.6" />
            <g transform="translate(166,156)">
              <ellipse cx="0" cy="0" rx="5.5" ry="3.8" fill="#c73e1d" />
              <path d="M-5 -2 L-9 -5 M5 -2 L9 -5 M-5 2 L-9 4 M5 2 L9 4" stroke="#c73e1d" stroke-width="1.2" />
              <circle cx="-2" cy="-2" r="0.8" fill="#fffaf0" />
              <circle cx="2" cy="-2" r="0.8" fill="#fffaf0" />
            </g>
            <circle cx="272" cy="161" r="4.2" fill="#231c2e" />
            <path d="M266 161 L278 161 M272 155 L272 167 M268 157 L276 165 M276 157 L268 165" stroke="#231c2e" stroke-width="1" />
            <circle cx="290" cy="165" r="3.4" fill="#d99b38" stroke="#6d4c1c" stroke-width="0.8" />
            <path d="M288 165 Q290 162 292 165" stroke="#fffaf0" stroke-width="0.8" fill="none" />
          </g>

          <g transform={`translate(0, ${raftDeckY - 120})`}>
            <rect x="436" y="136" width="136" height="58" rx="3" fill="#063042" fill-opacity="0.22" stroke="#467c8a" stroke-width="1.2" stroke-dasharray="4 3" />
            <path d="M464 136 V194 M492 136 V194 M520 136 V194 M548 136 V194 M436 155 H572 M436 174 H572" stroke="#5b95a3" stroke-width="0.7" opacity="0.55" />
            <g fill="#d8f3f8" opacity="0.85">
              <path d="M454 162 Q462 158 468 162 Q462 166 454 162 M454 162 L449 159 L449 165 Z" />
              <path d="M510 152 Q518 148 524 152 Q518 156 510 152 M510 152 L505 149 L505 155 Z" />
              <path d="M484 178 Q493 174 500 178 Q493 182 484 178 M484 178 L479 175 L479 181 Z" />
              <path d="M542 170 Q550 166 556 170 Q550 174 542 170 M542 170 L537 167 L537 173 Z" />
            </g>
            {[424, 456, 488, 520, 552, 580].map((bx) => (
              <rect key={bx} x={bx} y="124" width="16" height="12" rx="4" fill="#1e6c96" stroke="#0c3c57" stroke-width="1" />
            ))}
            <rect x="412" y="116" width="194" height="10" rx="2" fill="#8f5d38" stroke="#53331d" stroke-width="1.2" />
            <line x1="416" y1="120" x2="602" y2="120" stroke="#b68055" stroke-width="1" opacity="0.65" />
            <rect x="442" y="76" width="136" height="40" fill="#f2e6cf" stroke="#5a3b24" stroke-width="1.4" />
            <rect x="456" y="86" width="24" height="18" rx="1.5" fill="#ffdf8a" stroke="#5a3b24" stroke-width="1.2" />
            <line x1="468" y1="86" x2="468" y2="104" stroke="#5a3b24" stroke-width="1" />
            <rect x="496" y="84" width="22" height="32" fill="#6f4528" stroke="#422614" stroke-width="1.2" />
            <rect x="534" y="86" width="28" height="18" rx="1.5" fill="#ffdf8a" stroke="#5a3b24" stroke-width="1.2" />
            <line x1="548" y1="86" x2="548" y2="104" stroke="#5a3b24" stroke-width="1" />
            <path d="M430 78 L454 54 L568 54 L592 78 Z" fill="#a63c24" stroke="#662212" stroke-width="1.4" />
            <path d="M446 66 H576" stroke="#cc5e42" stroke-width="1.2" opacity="0.6" />
            {[442, 510, 578].map((lx) => (
              <g key={lx}>
                <circle cx={lx} cy="84" r="14" fill="url(#tdLanternGlow)" />
                <line x1={lx} y1="78" x2={lx} y2="81" stroke="#5a3b24" stroke-width="1" />
                <ellipse cx={lx} cy="85" rx="4.2" ry="5.5" fill="#e64928" stroke="#ffcf62" stroke-width="0.9" />
              </g>
            ))}
          </g>

          <path d={`M414 ${raftDeckY} Q${ropeMidX} ${ropeMidY} 348 ${boatY - 3}`} stroke="#6e4b2e" stroke-width="1.3" fill="none" />
          <g transform={`translate(300, ${boatY})`}>
            <path d="M-28 -4 Q0 10 48 -4 L42 6 Q0 14 -22 6 Z" fill="#8d552c" stroke="#4a2b14" stroke-width="1.2" />
            <path d="M-12 -4 Q4 -20 22 -4 Z" fill="#d9c6a3" stroke="#6b4e31" stroke-width="1.1" />
            <line x1="36" y1="-4" x2="36" y2="-16" stroke="#4a2b14" stroke-width="1.2" />
            <polygon points="36,-16 47,-13 36,-10" fill="#d94d2b" />
          </g>

          <path
            d={`M0 ${waterY} Q40 ${waterY - 4} 80 ${waterY} T160 ${waterY} T240 ${waterY} T320 ${waterY} T400 ${waterY} T480 ${waterY} T560 ${waterY} T640 ${waterY} L640 250 L0 250 Z`}
            fill="url(#tdSea)"
          />
          <path
            d={`M180 ${waterY + 4} L150 245 M240 ${waterY + 4} L215 245 M380 ${waterY + 4} L355 245 M510 ${waterY + 4} L485 245`}
            stroke="#c9f7ff"
            stroke-width="12"
            opacity="0.09"
          />
          <path
            d={`M0 ${waterY} Q40 ${waterY - 4} 80 ${waterY} T160 ${waterY} T240 ${waterY} T320 ${waterY} T400 ${waterY} T480 ${waterY} T560 ${waterY} T640 ${waterY}`}
            fill="none"
            stroke="#e8fcff"
            stroke-width="2"
            opacity="0.88"
          />
          <line x1="42" y1={waterY} x2="640" y2={waterY} stroke="#073958" stroke-width="1" stroke-dasharray="5 4" opacity="0.55" />

          <g>
            <rect x="14" y="92" width="12" height="128" rx="2" fill="#fffaf0" stroke="#073958" stroke-width="1.4" />
            {[
              { m: '1.6', y: 103 },
              { m: '1.4', y: 122 },
              { m: '1.2', y: 142 },
              { m: '1.0', y: 162 },
              { m: '0.8', y: 181 },
              { m: '0.6', y: 201 },
            ].map((tk, idx) => (
              <g key={tk.m}>
                <rect x="14" y={tk.y - 4} width="6" height="8" fill={idx % 2 === 0 ? '#d94d2b' : '#073958'} opacity="0.85" />
                <text x="30" y={tk.y + 3} font-size="9.5" font-family="monospace" fill="#073958" font-weight="600">
                  {tk.m}m
                </text>
              </g>
            ))}
            <polygon points={`10,${waterY - 5} 18,${waterY} 10,${waterY + 5}`} fill="#d94d2b" />
          </g>

          <g transform={`translate(66, ${Math.max(12, waterY - 30)})`}>
            <rect x="0" y="0" width="292" height="22" rx="11" fill="#073958" fill-opacity="0.88" />
            <circle cx="12" cy="11" r="4" fill={exposed ? '#ffcf62' : '#5ff0f0'} />
            <text x="22" y="14.5" font-size="10.5" font-family="monospace" fill="#fffaf0" font-weight="600">
              {meters.toFixed(2)}m · {exposed ? tx(L, ['滩涂礁石露出 · 赶海开放', 'Reefs exposed · Tidepool OK']) : tx(L, ['高潮水位 · 宜坐船登渔排', 'High water · Rafts & ferries'])}
            </text>
          </g>

          <text x="112" y="238" font-size="10" fill="#fffaf0" opacity="0.85" font-weight="600">
            {tx(L, ['岭仔海草礁石滩', 'Lingzai Coral & Seagrass Reef'])}
          </text>
          <text x="454" y="238" font-size="10" fill="#fffaf0" opacity="0.85" font-weight="600">
            {tx(L, ['新村港浮动渔排网箱', 'Xincun Floating Raft & Fish Pen'])}
          </text>
        </svg>
        <input
          type="range"
          min="0.65"
          max="1.55"
          step="0.05"
          value={meters.toFixed(2)}
          onInput={(e) => setMeters(Number((e.currentTarget as HTMLInputElement).value))}
        />
      </div>

      <StudentIdFlipCard />
    </div>
  );
}
