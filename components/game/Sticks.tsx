"use client";

import { useRef, type PointerEvent } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import type { Controls } from "./engine/drone";

// Stick-urile de pe telefon: stânga zboară și întoarce, dreapta urcă și coboară. Apar unde pui degetul, ca la o
// telecomandă pe care o apuci cum îți vine.

const REACH = 58; // cât se mișcă degetul până la maximum, în pixeli
const curve = (v: number) => Math.sign(v) * Math.min(1, Math.abs(v)) ** 1.35;
type Side = "fly" | "height";

export function Sticks({ controls }: { controls: (change: Partial<Controls>) => void }) {
  const { t } = useLanguage();
  const pads = useRef<Record<Side, HTMLDivElement | null>>({ fly: null, height: null });
  const held = useRef(new Map<number, { side: Side; x: number; y: number }>());

  const knob = (side: Side, dx: number, dy: number) => {
    const node = pads.current[side]?.querySelector<HTMLElement>("[data-knob]");
    if (node) node.style.transform = `translate(${dx}px, ${dy}px)`;
  };
  const down = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const side: Side = event.clientX - box.left < box.width / 2 ? "fly" : "height";
    if ([...held.current.values()].some((h) => h.side === side)) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    held.current.set(event.pointerId, { side, x: event.clientX, y: event.clientY });
    const pad = pads.current[side];
    if (pad) {
      pad.style.left = `${event.clientX - box.left}px`;
      pad.style.top = `${event.clientY - box.top}px`;
      pad.style.bottom = "auto";
      pad.setAttribute("data-held", "");
    }
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const h = held.current.get(event.pointerId);
    if (!h) return;
    let dx = event.clientX - h.x;
    let dy = event.clientY - h.y;
    const length = Math.hypot(dx, dy);
    if (length > REACH) {
      dx *= REACH / length;
      dy *= REACH / length;
    }
    knob(h.side, dx, dy);
    if (h.side === "fly") controls({ forward: curve(-dy / REACH), turn: curve(-dx / REACH) });
    else controls({ lift: curve(-dy / REACH), strafe: curve(dx / REACH) * 0.8 });
  };
  const up = (event: PointerEvent<HTMLDivElement>) => {
    const h = held.current.get(event.pointerId);
    if (!h) return;
    held.current.delete(event.pointerId);
    knob(h.side, 0, 0);
    const pad = pads.current[h.side];
    if (pad) {
      pad.style.left = "";
      pad.style.top = "";
      pad.style.bottom = "";
      pad.removeAttribute("data-held");
    }
    controls(h.side === "fly" ? { forward: 0, turn: 0 } : { lift: 0, strafe: 0 });
  };

  return (
    <div className="absolute inset-0 touch-none" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {(["fly", "height"] as const).map((side) => (
        <div
          key={side}
          ref={(node) => {
            pads.current[side] = node;
          }}
          className={`game-stick pointer-events-none absolute h-0 w-0 ${side === "fly" ? "left-[27%] landscape:left-[15%]" : "left-[73%] landscape:left-[85%]"} bottom-[126px] landscape:bottom-[112px]`}
          aria-hidden
        >
          <span className="absolute left-0 top-0 h-[124px] w-[124px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-paper/45 bg-ink/15" />
          <span className="game-ring absolute left-0 top-0 h-[104px] w-[104px] -translate-x-1/2 -translate-y-1/2 rounded-full" />
          <span data-knob className="absolute left-0 top-0 block">
            <span className="absolute left-0 top-0 block h-[52px] w-[52px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-paper/70 bg-paper/25 backdrop-blur-sm" />
          </span>
          <span className="absolute left-0 top-[70px] -translate-x-1/2 whitespace-nowrap text-xs font-medium text-paper/80">{t(`game.stick.${side}`)}</span>
        </div>
      ))}
    </div>
  );
}
