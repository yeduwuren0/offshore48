import { useRef } from 'preact/hooks';

// Only claim clear single-finger horizontal gestures. Native vertical scroll
// and pinch zoom remain available via touch-action: pan-y pinch-zoom.
export function useHorizontalSwipe(step: (delta: number) => void) {
  const start = useRef<{ x: number; y: number } | null>(null);
  return {
    onTouchStart(e: TouchEvent) {
      const t = e.touches[0];
      start.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
    },
    onTouchCancel() { start.current = null; },
    onTouchEnd(e: TouchEvent) {
      const from = start.current;
      start.current = null;
      if (!from || !e.changedTouches.length) return;
      const dx = e.changedTouches[0].clientX - from.x;
      const dy = e.changedTouches[0].clientY - from.y;
      if (Math.abs(dx) > 54 && Math.abs(dx) > 1.6 * Math.abs(dy)) {
        if (e.cancelable) e.preventDefault();
        step(dx < 0 ? 1 : -1);
      }
    },
  };
}
