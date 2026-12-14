import { useLayoutEffect, useRef } from 'preact/hooks';
import { paintFerry } from './ferry';

type Brush = CanvasRenderingContext2D;
const { sin, cos, PI } = Math;
const foam = '#fff8d9';

// Coordinates are in the poster's 1586 × 992 design space. The upper sky is
// still, so the transparent canvas only covers the lower 70% of the frame.
function beacon(c: Brush, t: number) {
  const angle = t * .98 - 1.65;
  const facing = Math.max(0, cos(angle));
  const glow = Math.pow(facing, 14);
  c.save();
  c.translate(292, 420);
  const beam = c.createLinearGradient(0, 0, 480, 0);
  beam.addColorStop(0, '#ffeb9fc9');
  beam.addColorStop(1, '#ffedb900');
  c.save();
  c.scale(sin(angle), 1);
  c.globalAlpha = .12 + .32 * facing;
  c.fillStyle = beam;
  c.beginPath();
  c.moveTo(0, -4);
  c.lineTo(480, -65 + 35 * facing);
  c.lineTo(480, 24 + 35 * facing);
  c.lineTo(0, 4);
  c.fill();
  c.restore();
  c.globalCompositeOperation = 'lighter';
  const r = 23 + 55 * glow;
  const light = c.createRadialGradient(0, 0, 1, 0, 0, r);
  light.addColorStop(0, '#ffedb4');
  light.addColorStop(.18, '#ffac3d90');
  light.addColorStop(1, '#ff9a2500');
  c.fillStyle = light;
  c.fillRect(-r, -r, 2 * r, 2 * r);
  c.globalAlpha = glow;
  c.fillStyle = foam;
  c.fillRect(-62, -.8, 124, 1.6);
  c.restore();
}

function gull(c: Brush, t: number, x: number, y: number, size: number) {
  // Short groups of wingbeats alternate with banking glides. The wrist
  // leads the wingtip and folds slightly on the upstroke.
  const beat = Math.max(0, sin(t * 1.64));
  const wrist = -6 + 9 * beat * sin(t * 16);
  const tip = -7 + 19 * beat * sin(t * 16 - .75);
  c.save();
  c.translate(x, y + 1.5 * beat * sin(t * 16 - 1));
  c.rotate(.16 * sin(t * 1.1) - .14);
  c.scale(size, size);
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    c.fillStyle = side === -1 ? '#fff6d9' : '#ffebb3';
    c.beginPath();
    c.moveTo(-1, 0);
    c.quadraticCurveTo(9, wrist - 4, 16, wrist);
    c.lineTo(33, tip);
    c.quadraticCurveTo(17, wrist + 2, 14, wrist + 3);
    c.lineTo(1, 4);
    c.fill();
    c.strokeStyle = '#234756';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(25, .55 * tip + .45 * wrist);
    c.lineTo(33, tip);
    c.stroke();
    c.restore();
  }
  c.fillStyle = foam;
  c.beginPath();
  c.ellipse(0, 1, 8, 2.7, .1, 0, 2 * PI);
  c.fill();
  c.fillStyle = '#ffb841';
  c.fillRect(-11, .6, 4, 1.5);
  c.restore();
}

function sky(c: Brush, t: number, belowTitle: number) {
  for (let flock = 0; flock < 2; flock++) {
    const distance = (t * 58 + 365 + 670 * flock) % 1340;
    for (let i = 0; i < 3; i++) {
      const x = 1110 - distance + i * 81;
      const phase = t + 1.7 * i + 3 * flock;
      const y = belowTitle + 45 + 15 * sin(x / 137) + 9 * sin(phase * .75) - 20 * i;
      gull(c, phase, x, y + flock * 44, (.98 - .12 * i) * (flock ? .53 : 1));
    }
  }
}

function ripples(c: Brush, t: number) {
  c.save();
  c.fillStyle = foam;
  for (let i = 1; i <= 240; i++) {
    const y = 627 + i * 137 % 365;
    const x = 367 + i * 467 % 1225;
    if (x < 555 && (y < 763 || y > 840) || x < 754 && (y < 669 || y > 947)) continue;
    const phase = t * (1.5 + i % 7 * .19) + i * 8.3 + sin(x * .015 - t);
    const shine = Math.max(0, sin(phase));
    if (shine < .18) continue;
    const depth = (y - 500) / 400;
    const w = (4 + i % 25) * depth * shine;
    const yy = y + 2 * sin(phase * .6);
    const xx = x + 7 * cos(phase * .5);
    c.globalAlpha = shine * shine * .75;
    c.fillRect(xx, yy, w, depth * 1.9);
    c.fillRect(xx - 3, yy + 3, w * .45, depth);
    if (i % 7 === 0 && shine > .9) {
      const r = (shine - .9) * 93 * depth;
      c.beginPath();
      c.moveTo(xx + 2, yy - r);
      c.lineTo(xx + 4, yy);
      c.lineTo(xx + r, yy + 1);
      c.lineTo(xx + 4, yy + 2);
      c.lineTo(xx + 2, yy + r);
      c.lineTo(xx, yy + 2);
      c.lineTo(xx - r, yy + 1);
      c.lineTo(xx, yy);
      c.fill();
    }
  }
  c.restore();
}

function wake(c: Brush, t: number, bow: number, level: number, scale: number) {
  const stern = bow + scale * 210;
  const waterline = level - scale * 54;
  c.save();
  // A curved ribbon of churned water, with flecks flowing off both banks.
  for (let i = 0; i < 300; i++) {
    const k = (i / 300 + t * .13) % 1;
    const u = 1 - k;
    const x = stern * u * u + 2 * (stern + 350) * u * k + 770 * k * k;
    const y = waterline * u * u + 2 * (waterline - 87) * u * k + 666 * k * k;
    const spread = (9 + k * 14) * sin(i * 23.53);
    const w = (7 + i % 19) * (1 - .47 * k);
    c.globalAlpha = (.35 + .5 * sin(i * 7.5 + t) ** 2) * u;
    c.fillStyle = i % 4 === 0 ? '#74e6d1' : foam;
    c.fillRect(x + spread * 1.45, y + spread * cos(k * PI), w, 2.4 - k);
  }
  c.restore();
}

function vessel(c: Brush, hull: HTMLCanvasElement, t: number) {
  const distance = Math.exp(-t / 6.3);
  const x = 538 + 148 * distance;
  const y = 842 - 59 * distance;
  const scale = 1.04 - .21 * distance;
  const swell = sin(t * 2.05);
  wake(c, t, x, y, scale);
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  // Broken, swaying bands of hull shadow and reflected light.
  for (let i = 0; i < 95; i++) {
    const k = i * .618 % 1;
    const d = i * 31 % 76;
    c.fillStyle = i % 4 === 0 ? '#ffe6a2' : i % 7 === 0 ? '#f26525' : '#07384c';
    c.globalAlpha = .5 * (1 - d / 76);
    c.fillRect(202 * k + 10 * sin(i * 9 + t * 3), d - 43 * k, 8 + 22 * cos(i) ** 2, 2 + i % 4);
  }
  c.globalAlpha = 1;
  c.save();
  c.translate(0, 3.2 * swell);
  c.rotate(.018 * sin(t * 2.05 + 1.5) - .013 * distance);
  c.drawImage(hull, -26, -174, 256, 180);
  c.fillStyle = '#f74d25';
  c.beginPath();
  c.moveTo(86, -167);
  c.quadraticCurveTo(95, -171 + 3 * sin(t * 12), 110, -166 + 4 * cos(t * 12));
  c.lineTo(86, -156);
  c.fill();
  c.restore();
  // Spray accelerates off the bow and settles back against the hull.
  for (let i = 0; i < 120; i++) {
    const k = (i / 120 + t * .54) % 1;
    const rise = 4 * k * (1 - k);
    const aft = 220 * k;
    const spray = Math.max(0, 1 - k * 4);
    c.fillStyle = i % 6 ? foam : '#acecdf';
    c.globalAlpha = .9 - .35 * k;
    c.fillRect(aft - 19 * spray, 1 - 23 * k - 27 * k * k + 6 * sin(i * 9) + 2 * swell, 6 + i % 10, 2 + i % 3);
    if (i % 2) {
      c.fillRect(-19 * k + i % 29 - 6, 3 - rise * (i % 21) + 3 * swell, 2 + i % 4, 2);
    }
  }
  c.restore();
}

export function Harbour({ motion, paused = false }: { motion: boolean; paused?: boolean }) {
  const sea = useRef<HTMLCanvasElement>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  useLayoutEffect(() => {
    if (!motion) return;
    const canvas = sea.current!;
    const c = canvas.getContext('2d');
    if (!c) return;
    const hull = paintFerry();
    const title = canvas.closest('.coast-poster')!.querySelector('.coast-heading')!;
    let belowTitle = 447;
    const layout = new ResizeObserver(() => {
      const frame = canvas.getBoundingClientRect();
      if (frame.height) {
        belowTitle = Math.max(421, 292 + (title.getBoundingClientRect().bottom - frame.top) * 700 / frame.height + 39);
      }
    });
    layout.observe(canvas);
    layout.observe(title);
    let frame = 0;
    let time = 0;
    let last = 0;
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      if (pausedRef.current) return;
      if (now - last < 1000 / 28 - 1) return;
      time += Math.min(now - last, 80) / 1000;
      last = now;
      c.setTransform(1, 0, 0, 1, 0, -292);
      c.clearRect(0, 292, 1586, 700);
      ripples(c, time);
      beacon(c, time);
      sky(c, time, belowTitle);
      vessel(c, hull, time);
    };
    const sync = () => {
      cancelAnimationFrame(frame);
      if (!document.hidden) {
        last = performance.now() - 34;
        draw(performance.now());
      }
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => {
      cancelAnimationFrame(frame);
      layout.disconnect();
      document.removeEventListener('visibilitychange', sync);
    };
  }, [motion]);

  return (
    <div class="coast-scene" aria-hidden="true">
      <div class="coast-harbour"><canvas ref={sea} width="1586" height="700" /></div>
    </div>
  );
}
