"use client";

import { useRef, type PointerEvent } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import type { Controls } from "./engine/drone";
import { LiftIcon } from "./icons";

// Comenzile de pe telefon: în stânga un joystick (zboară și întoarce), în dreapta doar două săgeți, sus și jos. Joystickul
// apare unde pui degetul, iar degetul mare poate aluneca de pe o săgeată pe cealaltă fără să fie ridicat.

const REACH = 58; // cât se mișcă degetul până la maximum, în pixeli
const curve = (v: number) => Math.sign(v) * Math.min(1, Math.abs(v)) ** 1.35;

export function TouchControls({ controls }: { controls: (change: Partial<Controls>) => void }) {
  return (
    <>
      <Joystick controls={controls} />
      <Lift controls={controls} />
    </>
  );
}

function Joystick({ controls }: { controls: (change: Partial<Controls>) => void }) {
  const pad = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLSpanElement>(null);
  const held = useRef<{ id: number; x: number; y: number } | null>(null);

  const down = (event: PointerEvent<HTMLDivElement>) => {
    if (held.current) return;
    const box = event.currentTarget.getBoundingClientRect();
    event.currentTarget.setPointerCapture(event.pointerId);
    held.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
    if (!pad.current) return;
    pad.current.style.left = `${event.clientX - box.left}px`;
    pad.current.style.top = `${event.clientY - box.top}px`;
    pad.current.style.bottom = "auto";
    pad.current.setAttribute("data-held", "");
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const h = held.current;
    if (!h || h.id !== event.pointerId) return;
    let dx = event.clientX - h.x;
    let dy = event.clientY - h.y;
    const length = Math.hypot(dx, dy);
    if (length > REACH) {
      dx *= REACH / length;
      dy *= REACH / length;
    }
    if (knob.current) knob.current.style.transform = `translate(${dx}px, ${dy}px)`;
    controls({ forward: curve(-dy / REACH), turn: curve(-dx / REACH) });
  };
  const up = (event: PointerEvent<HTMLDivElement>) => {
    if (held.current?.id !== event.pointerId) return;
    held.current = null;
    if (knob.current) knob.current.style.transform = "";
    if (pad.current) {
      pad.current.removeAttribute("style");
      pad.current.removeAttribute("data-held");
    }
    controls({ forward: 0, turn: 0 });
  };

  return (
    <div className="absolute inset-y-0 left-0 w-[58%] touch-none" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <div ref={pad} className="game-stick pointer-events-none absolute bottom-[calc(116px+env(safe-area-inset-bottom))] left-[calc(94px+env(safe-area-inset-left))] h-0 w-0 landscape:bottom-[calc(92px+env(safe-area-inset-bottom))] landscape:left-[calc(104px+env(safe-area-inset-left))]" aria-hidden>
        <span className="absolute h-[136px] w-[136px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-paper/45 bg-ink/20" />
        <span className="game-ring absolute h-[116px] w-[116px] -translate-x-1/2 -translate-y-1/2 rounded-full" />
        <span ref={knob} className="absolute block">
          <span className="absolute block h-[58px] w-[58px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-paper/70 bg-paper/25 backdrop-blur-sm" />
        </span>
      </div>
    </div>
  );
}

function Lift({ controls }: { controls: (change: Partial<Controls>) => void }) {
  const { t } = useLanguage();
  const box = useRef<HTMLDivElement>(null);
  const held = useRef<number | null>(null);

  const press = (lift: number) => {
    box.current?.querySelectorAll<HTMLElement>("[data-lift]").forEach((node) => node.toggleAttribute("data-on", Number(node.dataset.lift) === lift));
    controls({ lift });
  };
  const at = (event: PointerEvent<HTMLDivElement>) => {
    const r = event.currentTarget.getBoundingClientRect();
    press(event.clientY < r.top + r.height / 2 ? 1 : -1);
  };

  return (
    <div
      ref={box}
      className="absolute bottom-[calc(28px+env(safe-area-inset-bottom))] right-[calc(10px+env(safe-area-inset-right))] flex touch-none flex-col gap-3 p-3 landscape:bottom-[calc(10px+env(safe-area-inset-bottom))]"
      onPointerDown={(event) => {
        if (held.current !== null) return;
        held.current = event.pointerId;
        event.currentTarget.setPointerCapture(event.pointerId);
        at(event);
      }}
      onPointerMove={(event) => {
        if (held.current === event.pointerId) at(event);
      }}
      onPointerUp={(event) => {
        if (held.current !== event.pointerId) return;
        held.current = null;
        press(0);
      }}
      onPointerCancel={() => {
        held.current = null;
        press(0);
      }}
    >
      {[1, -1].map((lift) => (
        <button key={lift} type="button" tabIndex={-1} data-lift={lift} className="game-lift" aria-label={t(lift > 0 ? "game.up" : "game.down")}>
          <LiftIcon className="h-7 w-7" down={lift < 0} />
        </button>
      ))}
    </div>
  );
}
