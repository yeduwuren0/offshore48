import { render } from 'preact';
import { memo } from 'preact/compat';
import type { CoastChart } from '../core/coastTrace';

const peaks=[[42,112,.87],[69,103,.95],[86,116,.81],[92,127,.95],[111,110,1.19],[136,116,.65],[116,129,.76],[200,69,.86],[224,68,1.25],[243,75,.73],[282,97,.8],[317,92,1],[342,104,.57],[34,279,.83],[61,270,1.02],[74,284,.62]];

// Keep the decorative engraving identical between the screen and saved print.
function wavePositions() {
  let seed = 48;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const transforms: string[] = [];
  for (let i = 0; i < 125; i++) {
    const x = Math.round(90 + 415 * rnd()), y = Math.round(76 + 435 * rnd());
    const scale = (.48 + .55 * rnd()).toFixed(2);
    if ((x > 295 && x < 470 && y > 235) || (x < 203 && y > 486)) continue;
    transforms.push(`translate(${x} ${y}) scale(${scale})`);
  }
  return transforms;
}
const waves = wavePositions();

const Landscape = memo(({ chart }: { chart: CoastChart }) => (
  <g>
    <defs>
      <linearGradient id="jf-sea" x2=".8" y2="1"><stop stop-color="#a2ddce"/><stop offset=".6" stop-color="#70bebb"/><stop offset="1" stop-color="#378e9e"/></linearGradient>
      <linearGradient id="jf-sands" x1="0" y1="0" x2=".5" y2=".92"><stop stop-color="#d6dfb8"/><stop offset=".55" stop-color="#f4eace"/><stop offset=".95" stop-color="#f9edce"/></linearGradient>
      <pattern id="jf-hatch" width="4" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(33)"><path d="M0 0V7" stroke="#5f886d" stroke-width="2"/></pattern>

      <path id="jf-mainland" d={chart.land}/>
      <g id="jf-wave" fill="none" stroke="#edffdf" stroke-width="1.35" stroke-linecap="round" opacity=".55"><path d="M-11 0q4 4 8 0q4 4 8 0m-6 6q4 3 8 0"/></g>
      <g id="jf-peak" stroke="#668866" stroke-linejoin="round" stroke-width="1.1"><path d="M-21 1L-12 -8L-9 -8L-1 -21L6 -15L8 -10L12 -9L22 2" fill="#e9e5bc"/><path d="M-1 -21L6 -15L8 -10L12 -9L22 2L3 -1L0 -7L0 -10L-4 -9Z" fill="url(#jf-hatch)" stroke="none"/><path d="M-12 -8L-7 -6L-6 -2M-1 -20L1 -12L3 -11L5 -6" fill="none"/></g>
      <g id="jf-bird" fill="none" stroke="#113d43" stroke-width="1.65" stroke-linecap="round"><path d="M-10 -4Q-4 -5 0 1Q1 -5 10 -6"/></g>
      <g id="jf-sail" stroke="#164455" stroke-linejoin="round">
      <path d="M-32 2Q-2 5 32 -2L21 9L-20 10L-28 7Z" fill="#173d4b" stroke-width="1.3"/>
      <path d="M-28 4Q-1 7 27 1L23 5Q-2 9 -24 7Z" fill="#f6ad51" stroke="none"/>
      <path d="M0 2V-56" stroke-width="2"/><path d="M-2 -49Q-21 -26 -25 -2L-2 -2Z" fill="#fffbdf" stroke-width="1.15"/>
      <path d="M3 -45Q10 -19 26 -6L3 -3Z" fill="#d9572e" stroke-width="1.15"/>
      <path d="M1 -55L-14 -51L1 -48Z" fill="#ce4b24" stroke-width="1"/>
      <path d="M-8 -37L-6 -6H-21" stroke="#d7cc9d" fill="none"/>
      <path d="M-39 11H20M-18 16H2M8 15H24M-61 14H-29M-24 20H-12" stroke="#f3f6da" stroke-width="1.6" fill="none" stroke-linecap="round"/></g>
      </defs>
      <rect width="520" height="520" fill="url(#jf-sea)"/>
      {waves.map((p, i) => <use href="#jf-wave" key={i} transform={p} />)}
      <g stroke-linejoin="round" fill="none">
      <use href="#jf-mainland" stroke="#83d2c0" stroke-width="95" opacity=".4"/><use href="#jf-mainland" stroke="#83d2c0" stroke-width="64" opacity=".55"/>
      <use href="#jf-mainland" stroke="#b0e4ce" stroke-width="32" opacity=".68"/><use href="#jf-mainland" stroke="#dff3ce" stroke-width="13" opacity=".68"/>
      <use href="#jf-mainland" stroke="#fff9da" stroke-width="7" />
      <use href="#jf-mainland" stroke="#678870" stroke-width="1.1" fill="url(#jf-sands)"/>
      </g>
      <path d={chart.greenery} fill="#a8c48e" opacity=".44"/>
      <path d={chart.urban} fill="#ddbd88" opacity=".29"/>
      <path d={chart.roads} fill="none" stroke="#b3986b" opacity=".34" stroke-width="1.2"/>
      <path d={chart.rivers} fill="none" stroke="#6eb8b2" stroke-width="1.6"/>
      <path d={chart.lakes} stroke="#729e91" stroke-width="1" fill="#99cebd"/>
    <clipPath id="coast-clip"><use href="#jf-mainland" /></clipPath>
    <g clip-path="url(#coast-clip)">
      {peaks.map(([x, y, k]) => <use key={x} href="#jf-peak" transform={`translate(${x} ${y}) scale(${k})`} />)}
    </g>
    <g transform="translate(51,48) scale(.78)" fill="#183f46" stroke="#183f46" stroke-width="1.3">
      <circle r="24" fill="none" stroke-dasharray="1 3.19" stroke-width="3"/>
      <circle r="20" fill="none" stroke-width=".8"/>
      {[0,90,180,270].map(angle => (
        <g key={angle} transform={`rotate(${angle})`}>
          <path d="M0 -31L-5 -5L0 0Z" fill={angle === 0 ? '#c9381a' : '#103f4f'}/>
          <path d="M0 -31L5 -5L0 0Z" fill="#fff3cb"/><path d="M5 -5L14 -14L5 0Z" stroke-width=".85"/>
        </g>
      ))}
      <circle r="3" fill="#fcf3d3"/><text text-anchor="middle" font-size="15" font-weight="700" y="-37" stroke="none">N</text>
    </g>
    <g transform={`translate(0 ${chart.seaY})`}>
      <g transform={chart.seaY > 32 ? 'translate(473,360) scale(.72) rotate(-5)' : 'translate(421,348) rotate(-5)'}>
        <use href="#jf-sail"/>
      </g>
      <use href="#jf-bird" transform="translate(371 256) rotate(8)"/><use href="#jf-bird" transform="translate(393 247) scale(.73) rotate(-9)"/>
      <use href="#jf-bird" transform="translate(359 241) scale(.58)"/>
      <g fill="#0c4755" text-anchor="middle" transform={chart.seaY > 32 ? 'translate(15,-14)' : undefined}>
        <text x="385" y="419" font-size="22" letter-spacing="8" font-weight="600">南 海</text>
        <text x="381" y="440" font-size="15" font-style="italic" font-family="Georgia,serif" letter-spacing="1.7">South China Sea</text>
      </g>
    </g>
    <text x="16" y="505" fill="#073b47" font-size="12" font-weight="500">© OpenStreetMap contributors</text>
  </g>
));

export const CoastMap = memo(({ chart, day = -1 }: { chart: CoastChart; day?: number }) => (
  <svg viewBox="0 0 520 520" width="1040" height="1040" class="jf-route-svg" aria-hidden="true"
    font-family="Microsoft YaHei, PingFang SC, sans-serif">
    <Landscape chart={chart} />
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">
      {chart.days.map(d => (
        <g key={d.day} data-chart-day={d.day} opacity={day === -1 || day === d.day ? 1 : .13}>
          <path d={d.road + d.wet} stroke="#fff8d7" stroke-width="6.8"/>
          <path d={d.road} stroke="#dc512d" stroke-width="3.5"/>
          <path d={d.wet} stroke="#075456" stroke-width="3.6" stroke-dasharray="3 6"/>
        </g>
      ))}
    </g>
    {chart.labels.map(({ anchor, x, y, title, members }) => (
      <g key={anchor.x.id} class="jf-place" opacity={day === -1 || members.some(s => s.day === day) ? 1 : .52}>
        <path d={`M${anchor.xPos} ${anchor.yPos} L${(anchor.xPos + x) / 2} ${y} H${x}`} fill="none" stroke="#344d48" stroke-width="1.35"/>
        <circle cx={anchor.xPos} cy={anchor.yPos} r="6.7" fill="#fff9e9" stroke="#173f49" stroke-width="2.2"/>
        <circle cx={anchor.xPos} cy={anchor.yPos} r="3.3" fill="#ce4a27"/>
        <text x={x} y={y+6} font-weight="700" font-size={chart.en ? 16 : 18} text-anchor="middle"
          paint-order="stroke fill" stroke="#fff6dd" stroke-width="5" stroke-linejoin="round" fill="#103e46">{title}</text>
      </g>
    ))}
  </svg>
));

// Render a fresh all-days chart even if a tab or a stop is selected in the journal.
export async function journalMapImage(chart: CoastChart): Promise<HTMLImageElement> {
  const holder = document.createElement('div');
  render(<CoastMap chart={chart} />, holder);
  const xml = new XMLSerializer().serializeToString(holder.firstElementChild!);
  render(null, holder);
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
  await img.decode();
  return img;
}
