// Pictogramele jocului, desenate cu aceeași linie subțire ca restul site-ului

import type { Move } from "./engine/shots";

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

// Săgeata plină a comenzilor de pe telefon: sus, iar întoarsă, jos
export const LiftIcon = ({ className, down }: Props & { down?: boolean }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden>
    <path d={down ? "M12 18.5 4.5 7h15Z" : "M12 5.5 19.5 17h-15Z"} fill="currentColor" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" />
  </svg>
);
export const CheckIcon = ({ className }: Props) => (
  <svg {...base} strokeWidth={2.2} className={className}>
    <path d="m5.5 12.5 4.2 4.2L18.5 7.5" />
  </svg>
);
export const ShareIcon = ({ className }: Props) => (
  <svg {...base} className={className}>
    <path d="M12 14.5V3.5M8.2 7 12 3.3 15.8 7M8 10.5H6v10h12v-10h-2" />
  </svg>
);
export const AddIcon = ({ className }: Props) => (
  <svg {...base} className={className}>
    <rect x="4" y="4" width="16" height="16" rx="4" />
    <path d="M12 8.5v7M8.5 12h7" />
  </svg>
);

// Mișcările de cameră cerute de regizor
const MOVES: Record<Move, string> = {
  orbit: "M18.6 7.2A8 8 0 1 0 20 12.6M19.4 3.6v4.2h-4.2M12 11.2a.9.9 0 1 1 0 1.8.9.9 0 0 1 0-1.8",
  push: "M5 3.8h14v4.4H5ZM12 20.5v-8.2M8.4 15.6 12 12l3.6 3.6",
  pull: "M5 3.8h14v4.4H5ZM12 12v8.2M8.4 16.8l3.6 3.6 3.6-3.6",
  rise: "M12 15.4V4M7 8.8 12 3.8l5 5M5 20.2h14",
  top: "M12 3v9.2M8.4 8.8l3.6 3.6 3.6-3.6M5 16h14v4.4H5Z",
  follow: "M4.5 6.5 10 12l-5.5 5.5M11 6.5l5.5 5.5-5.5 5.5M20 11.2a.8.8 0 1 1 0 1.6.8.8 0 0 1 0-1.6",
};
export const MoveIcon = ({ move, className }: Props & { move: Move }) => (
  <svg {...base} strokeWidth={1.8} className={className}>
    <path d={MOVES[move]} />
  </svg>
);
