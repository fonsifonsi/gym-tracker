import type { JSX } from 'preact'

const P: Record<string, JSX.Element> = {
  today: <><rect x="3.5" y="3.5" width="7" height="7" rx="2" /><rect x="13.5" y="3.5" width="7" height="7" rx="2" /><rect x="3.5" y="13.5" width="7" height="7" rx="2" /><rect x="13.5" y="13.5" width="7" height="7" rx="2" /></>,
  plan: <><path d="M10 6h10.5M10 12h10.5M10 18h10.5" /><path d="M3.5 6l1.2 1.2L7 4.8M3.5 12l1.2 1.2L7 10.8" /><circle cx="5" cy="18" r="1" fill="currentColor" stroke="none" /></>,
  calendar: <><rect x="3.5" y="5" width="17" height="15.5" rx="4" /><path d="M3.5 10h17M8 2.8V6M16 2.8V6" /></>,
  body: <><circle cx="12" cy="4.8" r="2.3" /><path d="M5.5 9.2c4 1.5 9 1.5 13 0M9.2 10.3l.3 4.2-1.3 6.2M14.8 10.3l-.3 4.2 1.3 6.2M9.5 14.7c1.6.5 3.4.5 5 0" /></>,
  progress: <><path d="M4 4v13a3 3 0 0 0 3 3h13" /><path d="M8 14.5l3.6-4 3 2.6L20 7" /></>,
  gear: <><path d="M10.21 5.54L10.48 3.13L13.52 3.13L13.79 5.54L15.30 6.17L17.20 4.65L19.35 6.80L17.83 8.70L18.46 10.21L20.87 10.48L20.87 13.52L18.46 13.79L17.83 15.30L19.35 17.20L17.20 19.35L15.30 17.83L13.79 18.46L13.52 20.87L10.48 20.87L10.21 18.46L8.70 17.83L6.80 19.35L4.65 17.20L6.17 15.30L5.54 13.79L3.13 13.52L3.13 10.48L5.54 10.21L6.17 8.70L4.65 6.80L6.80 4.65L8.70 6.17z" /><circle cx="12" cy="12" r="2.8" /></>,
  more: <><circle cx="5" cy="12" r="1.7" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none" /><circle cx="19" cy="12" r="1.7" fill="currentColor" stroke="none" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  check: <path d="M5 12.6l4.6 4.6L19 7.4" />,
  right: <path d="M9.5 5.5L16 12l-6.5 6.5" />,
  left: <path d="M14.5 5.5L8 12l6.5 6.5" />,
  down: <path d="M5.5 9.5L12 16l6.5-6.5" />,
  go: <path d="M6 18L18 6M8.5 6H18v9.5" />,
  search: <><circle cx="10.8" cy="10.8" r="6.3" /><path d="M15.5 15.5L20.5 20.5" /></>,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  grip: <path d="M5 9h14M5 15h14" />,
  trash: <path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.8 12.5h9.4L17.5 7M10 11v5M14 11v5" />,
  edit: <path d="M4.5 19.5l.8-4L16 4.8a1.8 1.8 0 0 1 2.6 0l.6.6a1.8 1.8 0 0 1 0 2.6L8.5 18.7l-4 .8zM14 6.8l3.2 3.2" />,
  copy: <><rect x="8.5" y="8.5" width="12" height="12" rx="3" /><path d="M5.5 15.5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2" /></>,
  swap: <path d="M4 8.5h15M15 4.5l4 4-4 4M20 15.5H5M9 11.5l-4 4 4 4" />,
  up: <path d="M12 19V5M6 11l6-6 6 6" />,
  downArrow: <path d="M12 5v14M6 13l6 6 6-6" />,
  moon: <path d="M20 14.3A8.3 8.3 0 0 1 9.7 4 8.3 8.3 0 1 0 20 14.3z" />,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5.3l3.3 2" /></>,
  dumbbell: <path d="M8 12h8M5.5 7.5v9M8 6v12M16 6v12M18.5 7.5v9M3 10.5v3M21 10.5v3" />,
  repeat: <path d="M4 11.5V10a4 4 0 0 1 4-4h11.5M16 2.5L19.5 6 16 9.5M20 12.5V14a4 4 0 0 1-4 4H4.5M8 21.5L4.5 18 8 14.5" />,
  share: <path d="M12 14.5V3.5M8 7l4-4 4 4M7.5 10.5H6.5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-1" />,
  exportIcon: <path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M4.5 15.5v2a3 3 0 0 0 3 3h9a3 3 0 0 0 3-3v-2" />,
  importIcon: <path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M4.5 15.5v2a3 3 0 0 0 3 3h9a3 3 0 0 0 3-3v-2" />,
  bell: <path d="M6 10a6 6 0 0 1 12 0c0 5 2 6.5 2 6.5H4S6 15 6 10zM10 19.5a2.2 2.2 0 0 0 4 0" />,
  note: <path d="M5 4.5h14v10.5l-4.5 4.5H5zM14.5 19.5V15H19M8.5 9h7M8.5 12.5h4" />,
  cover: <><rect x="3.5" y="3.5" width="17" height="17" rx="4.5" /><path d="M4 16.5c4-6 7 1 10-3 2.2-3 4.5-3 6-1.5" /></>,
  next: <path d="M5 5.5l9 6.5-9 6.5zM18.5 5.5v13" />,
  sliders: <path d="M4 8h8M17 8h3M4 16h3M12 16h8M14.5 5.5v5M9.5 13.5v5" />,
  history: <path d="M4 12a8 8 0 1 0 2.6-5.9L4 8.5M4 4v4.5h4.5M12 8v4.5l3 1.8" />,
}
export type IconName = keyof typeof P
export function Icon({ n, s = 24, w = 2 }: { n: string; s?: number; w?: number }) {
  return <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width={w} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{P[n]}</svg>
}
export const Tri = ({ up }: { up: boolean }) => (
  <svg width="8" height="8" viewBox="0 0 8 8" aria-hidden="true"><path d={up ? 'M4 1l3.6 6H.4z' : 'M4 7L.4 1h7.2z'} fill="currentColor" /></svg>
)
/** App mark: a dumbbell. Also the source of the home-screen icon. */
export const Mark = ({ size = 72 }: { size?: number }) => (
  <svg class="pulse" width={size} height={size} viewBox="0 0 512 512" aria-hidden="true">
    <rect width="512" height="512" fill="#151518" /><g transform="rotate(-38 256 256)" fill="#f3f3f5"><rect x="150" y="232" width="212" height="48" rx="8" fill="#8fafff" />
      <rect x="62" y="222" width="60" height="68" rx="22" /><rect x="390" y="222" width="60" height="68" rx="22" /><rect x="90" y="176" width="46" height="160" rx="20" /><rect x="376" y="176" width="46" height="160" rx="20" /><rect x="124" y="142" width="54" height="228" rx="24" /><rect x="334" y="142" width="54" height="228" rx="24" /></g>
  </svg>
)
