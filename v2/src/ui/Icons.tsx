import type { JSX } from 'preact';

export interface IconProps {
  size?: number;
  class?: string;
}

const base = (size: number, cls?: string): JSX.IntrinsicElements['svg'] => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  'stroke-width': 1.75,
  'stroke-linecap': 'round',
  'stroke-linejoin': 'round',
  'aria-hidden': true,
  class: cls ? `ico ${cls}` : 'ico',
});

export const IconAnchor = ({ size = 15, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <circle cx="12" cy="5" r="2.2" />
    <path d="M12 7.2V21M6 12h12M5 13c0 4.4 3.1 8 7 8s7-3.6 7-8" />
  </svg>
);

export const IconCompass = ({ size = 15, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <circle cx="12" cy="12" r="9.2" />
    <polygon points="15.8 8.2 13.5 13.5 8.2 15.8 10.5 10.5" fill="currentColor" fill-opacity="0.16" />
  </svg>
);

export const IconFit = ({ size = 15, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <path d="M4 9V5h4M20 9V5h-4M4 15v4h4M20 15v4h-4" />
    <circle cx="12" cy="12" r="2.2" />
  </svg>
);

export const IconLocate = ({ size = 15, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <circle cx="12" cy="12" r="5" />
    <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
    <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
  </svg>
);

export const IconRuler = ({ size = 15, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <path d="M3 15.5 15.5 3l5.5 5.5L8.5 21 3 15.5Z" />
    <path d="m7.5 11 2 2M10.5 8l1.6 1.6M13.5 5l2 2" />
  </svg>
);

export const IconPin = ({ size = 15, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 1 1 13 0c0 5.4-6.5 11-6.5 11Z" />
    <circle cx="12" cy="10" r="2.2" />
  </svg>
);

export const IconFilm = ({ size = 15, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="M7 5v14M17 5v14M3 9.5h4M17 9.5h4M3 14.5h4M17 14.5h4" />
  </svg>
);

export const IconWave = ({ size = 15, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <path d="M2 10c2-2 4-2 6 0s4 2 6 0 4-2 6 0M2 15.5c2-2 4-2 6 0s4 2 6 0 4-2 6 0" />
  </svg>
);

export const IconVolume = ({ size = 15, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <path d="M4 9.5h4l5-4v13l-5-4H4z" />
    <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />
  </svg>
);

export const IconShare = ({ size = 15, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <path d="M12 15V4M8 8l4-4 4 4" />
    <path d="M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" />
  </svg>
);

export const IconPhoto = ({ size = 15, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <rect x="3" y="4.5" width="18" height="15" rx="2" />
    <circle cx="8.5" cy="9.5" r="1.5" />
    <path d="m21 15.5-5-4.5-4.5 4.5-2.5-2.2-6 5.2" />
  </svg>
);

export const IconTicket = ({ size = 15, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <path d="M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4V8Z" />
    <path d="M14 6v12" stroke-dasharray="2 2.5" />
  </svg>
);

export const IconShip = ({ size = 15, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <path d="M4 15.5 12 12l8 3.5-2 4H6l-2-4Z" />
    <path d="M7 13.5V8.5h10v5M12 4.5v4" />
    <path d="M2 20.5c2-1 4-1 6 0s4 1 6 0 4-1 6 0" />
  </svg>
);

export const IconCar = ({ size = 15, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <path d="M4 13.5 6.2 8h11.6L20 13.5v4.5h-2.2v-1.5H6.2V18H4v-4.5Z" />
    <circle cx="7.5" cy="14" r="1" fill="currentColor" stroke="none" />
    <circle cx="16.5" cy="14" r="1" fill="currentColor" stroke="none" />
  </svg>
);

export const IconCable = ({ size = 15, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <path d="M2 6 22 4M12 5v4.5" />
    <rect x="5.5" y="9.5" width="13" height="9.5" rx="2.5" />
    <path d="M5.5 14h13M10 9.5v4.5M14 9.5v4.5" />
  </svg>
);

export const IconWalk = ({ size = 15, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <circle cx="13" cy="4.5" r="1.8" />
    <path d="m9.5 20 2-6 3 2.5V20M12.5 9l-2.5 5M12.5 9l3.5 2.5M9.5 11.5 7 13.5" />
  </svg>
);

export const IconSun = ({ size = 15, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2.5v2.2M12 19.3v2.2M4.7 4.7l1.6 1.6M17.7 17.7l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.7 19.3l1.6-1.6M17.7 6.3l1.6-1.6" />
  </svg>
);

export const IconSunset = ({ size = 15, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <path d="M3 17h18M5 20h14" />
    <path d="M7.5 17a4.5 4.5 0 0 1 9 0" />
    <path d="M12 6v3M6.2 9.2l1.8 1.8M17.8 9.2 16 11" />
  </svg>
);

export const IconMoon = ({ size = 15, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <path d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10Z" />
  </svg>
);

export const IconLantern = ({ size = 15, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <path d="M9 4h6M12 2v2M9 19h6M12 19v3" />
    <rect x="7" y="6" width="10" height="11" rx="4.5" />
    <path d="M12 6v11" />
  </svg>
);

export const IconSparkles = ({ size = 15, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <path d="M12 3 13.8 8.2 19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" />
    <path d="M18.5 15.5 19.4 18l2.6.9-2.6.9-.9 2.5-.9-2.5-2.5-.9 2.5-.9.9-2.5Z" />
  </svg>
);

export const IconUsers = ({ size = 15, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <circle cx="9" cy="8.5" r="3" />
    <path d="M3.5 19a5.5 5.5 0 0 1 11 0" />
    <circle cx="16.5" cy="9.5" r="2.3" />
    <path d="M16.5 14.5a4.5 4.5 0 0 1 4.2 4.5" />
  </svg>
);

export const IconJournal = ({ size = 15, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <path d="M5 4.5h11a2.5 2.5 0 0 1 2.5 2.5v12.5H7.5A2.5 2.5 0 0 1 5 17V4.5Z" />
    <path d="M8.5 8.5h6M8.5 12h6M5 17a2.5 2.5 0 0 1 2.5-2.5h11" />
  </svg>
);

export const IconEdit = ({ size = 15, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <path d="M14.5 5.5 18.5 9.5 8.5 19.5H4.5v-4l10-10Z" />
  </svg>
);

export const IconUndo = ({ size = 15, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <path d="M7 7 3.5 10.5 7 14" />
    <path d="M4 10.5h9.5a5 5 0 1 1 0 10H11" />
  </svg>
);

export const IconPlay = ({ size = 14, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <polygon points="7 5 19 12 7 19" fill="currentColor" stroke="none" />
  </svg>
);

export const IconPause = ({ size = 14, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <rect x="6.5" y="5" width="3.5" height="14" rx="1" fill="currentColor" stroke="none" />
    <rect x="14" y="5" width="3.5" height="14" rx="1" fill="currentColor" stroke="none" />
  </svg>
);

export const IconChevronLeft = ({ size = 15, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <path d="m14.5 6-6 6 6 6" />
  </svg>
);

export const IconChevronRight = ({ size = 15, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <path d="m9.5 6 6 6-6 6" />
  </svg>
);

export const IconMap = ({ size = 16, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <path d="m3 6.5 6-2.5 6 2.5 6-2.5v13.5l-6 2.5-6-2.5-6 2.5V6.5Z" />
    <path d="M9 4v13.5M15 6.5V20" />
  </svg>
);

export const IconList = ({ size = 16, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <path d="M8 6.5h12M8 12h12M8 17.5h12" />
    <circle cx="4.2" cy="6.5" r="1" fill="currentColor" stroke="none" />
    <circle cx="4.2" cy="12" r="1" fill="currentColor" stroke="none" />
    <circle cx="4.2" cy="17.5" r="1" fill="currentColor" stroke="none" />
  </svg>
);

export const IconSearch = ({ size = 16, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m16 16 4.2 4.2" />
  </svg>
);

export const IconMore = ({ size = 16, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <circle cx="6" cy="12" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="18" cy="12" r="1.4" fill="currentColor" stroke="none" />
  </svg>
);

export const IconGlobe = ({ size = 15, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M3.5 12h17M12 3a13 13 0 0 1 0 18M12 3a13 13 0 0 0 0 18" />
  </svg>
);

export const IconLock = ({ size = 14, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <rect x="5" y="11" width="14" height="9.5" rx="2" />
    <path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3" />
  </svg>
);

export const IconCap = ({ size = 15, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <path d="M2.5 9.5 12 5l9.5 4.5L12 14 2.5 9.5Z" />
    <path d="M6.5 11.5v4.5c0 1.4 2.5 2.5 5.5 2.5s5.5-1.1 5.5-2.5v-4.5" />
  </svg>
);

export const IconPrint = ({ size = 14, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <path d="M7 8V4h10v4M6 17H4.5A1.5 1.5 0 0 1 3 15.5v-5A1.5 1.5 0 0 1 4.5 9h15a1.5 1.5 0 0 1 1.5 1.5v5a1.5 1.5 0 0 1-1.5 1.5H18" />
    <rect x="7" y="14" width="10" height="6" rx="1" />
  </svg>
);

export const IconDownload = ({ size = 14, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <path d="M12 4v11m0 0-4-4m4 4 4-4M4.5 19.5h15" />
  </svg>
);

export const IconMail = ({ size = 15, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <rect x="3" y="5.5" width="18" height="13" rx="2" />
    <path d="m4 7 8 6 8-6" />
  </svg>
);

export const IconSliders = ({ size = 15, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <path d="M4 7h16M4 17h16" />
    <circle cx="9" cy="7" r="2.2" fill="currentColor" />
    <circle cx="15" cy="17" r="2.2" fill="currentColor" />
  </svg>
);

export const IconCheck = ({ size = 14, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <path d="m5 12.5 4.5 4.5 9.5-9.5" />
  </svg>
);

export const IconPlus = ({ size = 14, class: c }: IconProps) => (
  <svg {...base(size, c)}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export function PoiCategoryIcon({ category, size = 12 }: { category: string; size?: number }) {
  switch (category) {
    case 'sight':
      return <IconCompass size={size} />;
    case 'nature':
      return <IconSun size={size} />;
    case 'food':
      return <IconLantern size={size} />;
    case 'cafe':
      return <IconSunset size={size} />;
    case 'market':
      return <IconLantern size={size} />;
    case 'nightlife':
      return <IconMoon size={size} />;
    case 'activity':
      return <IconWave size={size} />;
    case 'culture':
      return <IconJournal size={size} />;
    case 'transit':
      return <IconShip size={size} />;
    default:
      return <IconPin size={size} />;
  }
}
