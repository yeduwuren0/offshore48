import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { launched } from '../../application/state';
import { playShipBell, playSoftTick } from '../../platform/sound';

export type Departure = 'sail' | 'browse';

export function PortStamp() {
  return (
    <svg class="coast-seal" aria-hidden="true" viewBox="0 0 152 152">
      <defs>
        <path id="stamp-top" d="M18 76a58 58 0 0 1 116 0" />
        <path id="stamp-bottom" d="M11 76a65 65 0 0 0 130 0" />
      </defs>
      <g fill="none" stroke="currentColor">
        <circle cx="76" cy="76" r="71" stroke-width="4" fill="#fff8e5" fill-opacity=".93" />
        <circle cx="76" cy="76" r="66.5" stroke-dasharray="2 2" />
        <circle cx="76" cy="76" r="50" stroke-width="2.5" />
        <path d="M39 54h74M39 98h74M54 109q5 5 11 0t11 0 11 0 11 0" stroke-width="3" />
        <path d="M65 46h22m-11-12v18m-8-4 8 4 8-4" stroke-width="3" stroke-linecap="round" />
      </g>
      <g fill="currentColor" text-anchor="middle">
        <text><textPath href="#stamp-top" startOffset="50%">LINGSHUI</textPath></text>
        <text><textPath href="#stamp-bottom" startOffset="50%">BON VOYAGE</textPath></text>
        <text x="76" y="88" class="coast-seal-title">启航</text>
        <circle cx="17" cy="76" r="4" /><circle cx="135" cy="76" r="4" />
      </g>
    </svg>
  );
}

export function Breaker() {
  return (
    <svg class="coast-breaker" aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 1440 1600">
      <path fill="#fff8d9" d="M0 150C495 262 933 -76 1440 46V1496C909 1331 606 1682 0 1544Z" />
      <path fill="#78e1ce" d="M0 163C517 284 942 -55 1440 105V1474C924 1361 560 1638 0 1529Z" />
      <path fill="#00a6ad" d="M0 241C496 330 906 -2 1440 123V1442C964 1332 386 1610 0 1513Z" />
      <path fill="#007898" d="M0 342C641 489 957 18 1440 182V1280C942 1111 669 1545 0 1440Z" />
      <path fill="#045882" d="M0 508C411 699 992 165 1440 361V1174C910 1038 514 1471 0 1231Z" />
      <path fill="none" stroke="#fff7d7" stroke-width="5" d="M-15 200Q234 255 599 144M1019 1442Q1241 1373 1470 1463" />
    </svg>
  );
}

function revealInterface(dialog: HTMLElement) {
  const app = dialog.ownerDocument.getElementById('app');
  const narrow = matchMedia('(max-width: 820px)').matches;
  const parts = [
    ['.timeline, .cruise-hud', '0 22px', 0],
    ['.drawer', narrow ? '0 48px' : '50px 0', 45],
    ['.topbar', '0 -21px', 95],
    ['.map-floating, .ferry-dock', '0 -15px', 140],
  ] as const;
  for (const [selector, translate, delay] of parts) {
    app?.querySelectorAll(selector).forEach(el => el.animate([
      { opacity: 0, translate }, { opacity: 1, translate: '0 0' },
    ], { duration: 370, delay, fill: 'backwards', easing: 'cubic-bezier(.17,.78,.25,1)' }));
  }
}

export function useDeparture(onSail: () => void, motion: boolean) {
  const modal = useRef<HTMLDialogElement>(null);
  const [departure, setDeparture] = useState<Departure | null>(null);
  const visible = !launched.value || departure !== null;
  const enter = (mode: Departure) => {
    if (mode === 'sail') onSail();
    else launched.value = true;
  };

  function depart(mode: Departure) {
    if (departure || launched.value) return;
    if (mode === 'sail') playShipBell();
    else playSoftTick();
    if (!motion || !modal.current?.animate) {
      enter(mode);
    } else {
      setDeparture(mode);
    }
  }

  useLayoutEffect(() => {
    if (!visible) return;
    const el = modal.current!;
    el.showModal();
    el.focus({ preventScroll: true });
    return () => el.close();
  }, [visible]);

  useLayoutEffect(() => {
    if (!departure) return;
    const el = modal.current!;
    const poster = el.querySelector<HTMLElement>('.coast-poster')!;
    poster.inert = true;
    el.focus({ preventScroll: true });
    const sail = departure === 'sail';
    const animations: Animation[] = [];
    let reveal = 0;
    // Start the route under the moving wave. The map has already mounted.
    const start = window.setTimeout(() => {
      enter(departure);
      reveal = requestAnimationFrame(() => revealInterface(el));
    }, sail ? 580 : 40);
    const finish = window.setTimeout(() => setDeparture(null), sail ? 1080 : 500);
    if (sail) {
      const wave = el.querySelector('.coast-breaker')!;
      const timing = { duration: 740, delay: 300, fill: 'both' as const, easing: 'cubic-bezier(.22, 1, .36, 1)' };
      animations.push(
        wave.animate([{ transform: 'translate3d(0, 64%, 0)' }, { transform: 'translate3d(0, -100%, 0)' }], timing),
        poster.animate([{ opacity: 1, offset: .45 }, { opacity: 0, offset: .54 }, { opacity: 0 }], timing),
      );
    } else {
      // Pure GPU-composited porthole expansion + smooth crossfade (eliminates CPU clip-path rasterization stutter!)
      const { width, height } = el.getBoundingClientRect();
      const art = el.querySelector('.coast-harbour')!.getBoundingClientRect();
      const x = art.left + art.width * .42;
      const y = art.top + art.height * .8;
      const radius = Math.hypot(Math.max(x, width - x), Math.max(y, height - y)) + 6;
      const timing = { duration: 430, delay: 50, fill: 'both' as const, easing: 'cubic-bezier(.22, 1, .36, 1)' };
      const ring = el.querySelector<HTMLElement>('.coast-porthole');
      if (ring) {
        ring.style.left = x + 'px';
        ring.style.top = y + 'px';
        ring.style.width = ring.style.height = 2 * radius + 'px';
        animations.push(
          ring.animate(
            [
              { transform: 'scale(0.02)', opacity: 0.92 },
              { transform: 'scale(1)', opacity: 0 },
            ],
            timing
          )
        );
      }
      animations.push(
        poster.animate(
          [
            { opacity: 1, transform: 'scale(1)' },
            { opacity: 0, transform: 'scale(1.035)' },
          ],
          timing
        )
      );
    }
    return () => {
      window.clearTimeout(start);
      window.clearTimeout(finish);
      cancelAnimationFrame(reveal);
      animations.forEach(a => a.cancel());
    };
  }, [departure]);

  return { modal, visible, departure, depart };
}
