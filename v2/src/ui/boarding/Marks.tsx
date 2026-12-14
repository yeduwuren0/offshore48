export function CoastMark() {
  return (
    <svg viewBox="0 0 54 46" fill="none" aria-hidden="true">
      <circle cx="27" cy="17" r="12" fill="#ffce6a" />
      <g stroke="currentColor" stroke-width="2.8" stroke-linecap="round">
        <path d="M3 27q6 4 12 0t12 0 12 0 12 0M3 34q6 4 12 0t12 0 12 0 12 0M11 41q3 0 6-2 4-2 10 1t12 0 4-2" />
      </g>
    </svg>
  );
}

export function Ship() {
  return (
    <svg viewBox="0 0 36 36" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round">
      <path d="M9 26 5 17l13-4 13 4-4 9M9 15V8h18v7M15 8V4h6v4M18 14v11M3 30q4 2 8-1 7 4 14 0 4 3 8 1" />
    </svg>
  );
}

const paths = {
  play: 'M6 4v16l13-8z',
  pause: 'M8 5v14M16 5v14',
  tick: 'm5 12 5 5 10-11',
  map: 'm2 5 7-2 6 3 7-2v15l-7 2-6-3-7 2zM9 3v15m6-12v15',
  calendar: 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M3 10h18m-13 5h1m4 0h1',
  tune: 'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 0-4 0 2 2 0 0 0 4 0Zm6 10a2 2 0 1 0-4 0 2 2 0 0 0 4 0Z',
  arrow: 'M3 12h17m-7-7 7 7-7 7',
  globe: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM2 12h20m-10-10q-8 10 0 20 8-10 0-20',
  sound: 'M2 9h4l6-5v16l-6-5H2zm14-1q4 4 0 8m3-11q6 7 0 14',
  muted: 'M2 9h4l6-5v16l-6-5H2zm14 0 6 6m-6 0 6-6',
};

export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg width="20" height="20" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d={paths[name]} />
    </svg>
  );
}
