// Pictogramele jocului, desenate cu aceeași linie subțire ca restul site-ului

type Props = { className?: string };
const base = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

export const SunIcon = ({ className }: Props) => (
  <svg {...base} className={className}>
    <circle cx="12" cy="12" r="4.2" />
    <path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M5.6 18.4l1.6-1.6M16.8 7.2l1.6-1.6" />
  </svg>
);
export const MoonIcon = ({ className }: Props) => (
  <svg {...base} className={className}>
    <path d="M19.5 14.2A8 8 0 0 1 9.8 4.5a8 8 0 1 0 9.7 9.7Z" />
  </svg>
);
export const SoundIcon = ({ className, off }: Props & { off?: boolean }) => (
  <svg {...base} className={className}>
    <path d="M4 9.5v5h3.4L12 18.6V5.4L7.4 9.5H4Z" />
    {off ? <path d="m16 9.5 5 5M21 9.5l-5 5" /> : <path d="M15.6 9.2a4 4 0 0 1 0 5.6M18.3 6.6a7.6 7.6 0 0 1 0 10.8" />}
  </svg>
);
export const PauseIcon = ({ className }: Props) => (
  <svg {...base} className={className}>
    <path d="M9 6v12M15 6v12" />
  </svg>
);
export const CloseIcon = ({ className }: Props) => (
  <svg {...base} className={className}>
    <path d="m6.5 6.5 11 11M17.5 6.5l-11 11" />
  </svg>
);
export const ArrowIcon = ({ className }: Props) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden>
    <path d="M20 12 6 5l3.4 7L6 19Z" fill="currentColor" />
  </svg>
);
