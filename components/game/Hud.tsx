"use client";

import { AnimatePresence, motion } from "motion/react";
import { useImperativeHandle, useRef, type Ref } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { EASE } from "../motion/ease";
import { Rich } from "../motion/rich";
import type { Hud as HudState, ShotResult } from "./engine/game";
import type { PlaceId } from "./engine/layout";
import { shotInfo, shotsIn, type Move, type Order } from "./engine/shots";
import { ArrowIcon, CheckIcon, MoonIcon, MoveIcon, SunIcon } from "./icons";

// Vizorul din timpul zborului: REC și timecode, busola cu direcția scenelor, bateria, ora de aur, lista cu cadrele turei
// și chenarul care ține subiectul, cu mișcarea de cameră cerută sub el. Valorile se scriu direct în DOM la fiecare cadru,
// fără randări React.

export interface HudHandle {
  update: (hud: HudState) => void;
}

const pad = (value: number) => String(value).padStart(2, "0");
const wrap = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180;
const TAPE = 3; // pixeli pe grad, la busolă
const MOVES: Move[] = ["orbit", "push", "pull", "rise", "top", "follow"];
const CORNERS = [
  "left-0 top-0 border-l-2 border-t-2",
  "right-0 top-0 border-r-2 border-t-2",
  "bottom-0 left-0 border-b-2 border-l-2",
  "bottom-0 right-0 border-b-2 border-r-2",
];
const EDGES = [
  "left-0 top-0 border-l border-t",
  "right-0 top-0 border-r border-t",
  "bottom-0 left-0 border-b border-l",
  "bottom-0 right-0 border-b border-r",
];

interface HudProps {
  ref: Ref<HudHandle>;
  place: PlaceId;
  list: Order[]; // cadrele cerute în tura asta
  shots: ShotResult[];
  latest: ShotResult | null; // cadrul abia prins, arătat mare câteva secunde
  bonus: { id: number; text: string } | null;
  hint: { id: number; text: string } | null;
  touch: boolean;
}

export function Hud({ ref, place, list, shots, latest, bonus, hint, touch }: HudProps) {
  const { t } = useLanguage();
  const scenes = shotsIn(place);
  const root = useRef<HTMLDivElement>(null);
  const el = useRef<Record<string, HTMLElement | null>>({});
  const set = (name: string) => (node: HTMLElement | null) => {
    el.current[name] = node;
  };
  const frame = useRef({ x: 0, y: 0, w: 0, h: 0, on: false });

  useImperativeHandle(ref, () => ({
    update(hud) {
      const box = root.current;
      if (!box) return;
      const W = box.clientWidth;
      const H = box.clientHeight;
      const e = el.current;
      const text = (name: string, value: string) => {
        const node = e[name];
        if (node && node.textContent !== value) node.textContent = value;
      };
      const flag = (name: string, attribute: string, on: boolean) => e[name]?.toggleAttribute(attribute, on);

      const frames = Math.floor(hud.seconds * 25);
      text("time", `${pad(Math.floor(frames / 1500))}:${pad(Math.floor(frames / 25) % 60)}:${pad(frames % 25)}`);
      flag("status", "data-rec", hud.rec.rolling);
      text("statusText", hud.rec.rolling ? t("game.rec") : t("game.standby"));
      text("altitude", `${hud.altitude.toFixed(0)} m`);
      text("speed", `${hud.speed.toFixed(0)} m/s`);
      text("score", hud.score.toLocaleString("en-US"));
      text("streak", hud.streak > 1 ? `${hud.streak} ${t("game.streak")}` : "");

      text("left", String(Math.ceil(hud.left)));
      flag("battery", "data-low", hud.left < 14);
      if (e.charge) e.charge.style.transform = `scaleX(${hud.battery.toFixed(3)})`;
      const golden = hud.sun > 0;
      flag("light", "data-blue", !golden);
      text("lightText", golden ? t("game.golden") : t("game.blue"));
      if (e.sun) e.sun.style.transform = `scaleX(${hud.sun.toFixed(3)})`;
      if (e.signal) e.signal.style.opacity = hud.signal < 0.72 ? "1" : "0";

      // busola
      if (e.tape) e.tape.style.backgroundPositionX = `${(-hud.heading * TAPE).toFixed(1)}px`;
      ["N", "E", "S", "W"].forEach((name, i) => {
        const node = e[name];
        if (node) node.style.transform = `translateX(${(wrap(i * 90 - hud.heading) * TAPE).toFixed(1)}px) translateX(-50%)`;
      });

      // scenele rămase: semnul din peisaj și cel de pe busolă
      for (const { id } of scenes) {
        const m = hud.markers.find((x) => x.id === id);
        const pin = e[`pin-${id}`];
        const tick = e[`tick-${id}`];
        if (tick) {
          tick.style.opacity = m?.listed ? "1" : "0";
          if (m) tick.style.transform = `translateX(${(wrap(m.bearing - hud.heading) * TAPE).toFixed(1)}px) translateX(-50%)`;
          tick.toggleAttribute("data-main", Boolean(m?.main));
        }
        if (!pin) continue;
        const shown = Boolean(m?.visible) && !(hud.rec.on && hud.rec.id === id);
        pin.style.opacity = shown ? (m!.main ? "1" : !m!.listed ? "0.6" : m!.distance < 260 ? "0.7" : "0.35") : "0";
        if (m && shown) {
          pin.style.transform = `translate(${(m.x * W).toFixed(1)}px, ${(m.y * H).toFixed(1)}px)`;
          pin.toggleAttribute("data-main", m.main);
          pin.toggleAttribute("data-extra", !m.listed);
          text(`name-${id}`, m.listed ? t(`game.shot.${id}`) : t("game.broll"));
          text(`far-${id}`, `${Math.round(m.distance)} m`);
        }
      }

      // săgeata spre ținta următoare, când e în afara ecranului
      const main = hud.markers.find((m) => m.main);
      const arrow = e.arrow;
      if (arrow) {
        const show = Boolean(main && !main.visible && !hud.rec.on);
        arrow.style.opacity = show ? "1" : "0";
        if (main && show) {
          const rx = W * 0.5 - (W < 640 ? 52 : 96);
          const ry = H * 0.5 - (H < 560 ? 84 : 150);
          const x = W / 2 + Math.cos(main.angle) * rx;
          const y = H / 2 + Math.sin(main.angle) * ry;
          arrow.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
          if (e.arrowHead) e.arrowHead.style.transform = `rotate(${main.angle}rad)`;
          text("arrowText", `${t(`game.shot.${main.id}`)}`);
          text("arrowFar", `${Math.round(main.distance)} m`);
        }
      }

      // chenarul de filmare urmărește subiectul, cu puțină inerție
      const r = hud.rec;
      const f = frame.current;
      const target = { x: r.x * W, y: r.y * H, w: Math.max(96, r.w * W), h: Math.max(84, r.h * H) };
      const k = f.on ? 0.3 : 1;
      if (r.on) {
        const grow = f.on ? 1 : 1.5;
        f.x += (target.x - f.x) * k;
        f.y += (target.y - f.y) * k;
        f.w = f.on ? f.w + (target.w - f.w) * 0.18 : target.w * grow;
        f.h = f.on ? f.h + (target.h - f.h) * 0.18 : target.h * grow;
      }
      f.on = r.on;
      const node = e.frame;
      if (node) {
        node.style.opacity = r.on ? "1" : "0";
        if (r.on && r.id) {
          node.style.transform = `translate(${(f.x - f.w / 2).toFixed(1)}px, ${(f.y - f.h / 2).toFixed(1)}px)`;
          node.style.width = `${f.w.toFixed(1)}px`;
          node.style.height = `${f.h.toFixed(1)}px`;
          node.toggleAttribute("data-rolling", r.rolling);
          text("frameName", t(`game.shot.${r.id}`));
          if (e.perfect) e.perfect.style.display = r.perfect ? "" : "none";
          const done = r.moved >= 1;
          for (const side of ["a", "b"]) {
            text(`moveText-${side}`, !r.rolling ? t("game.closer") : done ? t("game.directed") : t(`game.move.${r.move}`));
            for (const move of MOVES) {
              const icon = e[`move-${move}-${side}`];
              if (icon) icon.style.display = r.rolling && !done && r.move === move ? "" : "none";
            }
            const check = e[`moveDone-${side}`];
            if (check) check.style.display = r.rolling && done ? "" : "none";
          }
          if (e.moved) e.moved.style.clipPath = `inset(0 ${((1 - (r.rolling ? r.moved : 0)) * 100).toFixed(1)}% 0 0 round 999px)`;
        }
        if (e.progress) e.progress.style.transform = `scaleX(${r.progress.toFixed(3)})`;
      }
    },
  }));

  return (
    <div ref={root} className="pointer-events-none absolute inset-0 select-none overflow-hidden text-paper [text-shadow:0_1px_10px_rgb(10_10_11/0.55)]">
      <div className="absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-ink/55 to-transparent" />
      <div className="game-safe absolute inset-0">
        <div className="relative h-full w-full">
          {EDGES.map((edge) => (
            <span key={edge} aria-hidden className={`absolute hidden h-7 w-7 border-paper/45 md:block ${edge}`} />
          ))}

          {/* stânga sus: starea camerei și telemetria */}
          <div className="absolute left-0 top-0 md:left-5 md:top-4">
            <p ref={set("status")} className="game-status flex items-center gap-2 text-[13px] font-semibold tracking-[0.12em] md:text-sm">
              <span className="game-dot" />
              <span ref={set("statusText")}>{t("game.standby")}</span>
              <span ref={set("time")} className="font-medium tabular-nums text-paper/80">
                00:00:00
              </span>
            </p>
            <p className="mt-1.5 flex gap-3 text-xs tabular-nums text-paper/75 md:mt-2 md:text-[13px]">
              <span>
                H <span ref={set("altitude")} />
              </span>
              <span ref={set("speed")} />
            </p>
          </div>

          {/* busola */}
          <div aria-hidden className={`game-tape absolute left-1/2 top-3 hidden h-9 w-[330px] -translate-x-1/2 overflow-hidden ${touch ? "" : "lg:block"}`}>
            <div ref={set("tape")} className="game-ticks absolute inset-x-0 top-0 h-2.5" />
            {["N", "E", "S", "W"].map((name) => (
              <span key={name} ref={set(name)} className="absolute left-1/2 top-3.5 text-[11px] font-semibold text-paper/80">
                {name}
              </span>
            ))}
            {scenes.map(({ id }) => (
              <span key={id} ref={set(`tick-${id}`)} className="game-tick absolute left-1/2 top-0 opacity-0" />
            ))}
            <span className="absolute left-1/2 top-0 h-3.5 w-px bg-paper" />
          </div>

          {/* dreapta sus: bateria și lumina (butoanele de sunet și pauză sunt în GameScreen) */}
          <div className="absolute right-[102px] top-0 text-right md:right-[120px] md:top-4">
            <div ref={set("battery")} className="game-battery flex items-center justify-end gap-2">
              <span className="font-display text-[19px] font-semibold leading-none tabular-nums md:text-2xl">
                <span ref={set("left")} />
                <span className="ml-0.5 text-[0.62em] font-medium text-paper/70">s</span>
              </span>
              <span className="relative block h-[15px] w-9 rounded-[4px] border border-current p-[2px] md:h-[17px] md:w-11">
                <span ref={set("charge")} className="block h-full w-full origin-left rounded-[1.5px] bg-current" />
                <span className="absolute -right-[4px] top-1/2 h-[6px] w-[2px] -translate-y-1/2 rounded-r bg-current" />
              </span>
            </div>
            <div ref={set("light")} className="game-light mt-2 flex items-center justify-end gap-1.5 text-xs text-paper/85 md:text-[13px]">
              <SunIcon className="game-sun h-3.5 w-3.5" />
              <MoonIcon className="game-moon h-3.5 w-3.5" />
              <span ref={set("lightText")}>{t("game.golden")}</span>
            </div>
            <span className="ml-auto mt-1.5 block h-px w-24 bg-paper/25">
              <span ref={set("sun")} className="block h-full w-full origin-right bg-[#ffb469]" />
            </span>
          </div>

          {/* lista turei: câte un cadru pentru fiecare scenă cerută */}
          <div
            className={`absolute flex gap-1 ${touch ? "inset-x-0 top-[62px] landscape:inset-x-[27%] landscape:top-1" : "bottom-2.5 left-2.5 gap-1.5"}`}
          >
            {list.map(({ id }) => {
              const shot = shots.find((s) => s.id === id);
              const { light } = shotInfo(id);
              return (
                <span key={id} className={`relative block aspect-[3/2] overflow-hidden rounded-[4px] border border-paper/35 bg-ink/35 ${touch ? "min-w-0 flex-1" : "w-[clamp(44px,4.4vw,66px)]"}`}>
                  {!shot && light !== "any" && (
                    <span className="absolute inset-0 grid place-items-center text-paper/55">
                      {light === "sun" ? <SunIcon className="h-3 w-3 md:h-3.5 md:w-3.5" /> : <MoonIcon className="h-3 w-3 md:h-3.5 md:w-3.5" />}
                    </span>
                  )}
                  {shot && (
                    <motion.img
                      src={shot.still}
                      alt=""
                      className="absolute inset-0 h-full w-full object-cover"
                      initial={{ opacity: 0, scale: 1.4 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.7, ease: EASE, delay: 1.5 }}
                    />
                  )}
                  {shot?.directed && <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-[#ffb469] md:right-1 md:top-1" />}
                </span>
              );
            })}
          </div>

          {/* scorul */}
          <div className={touch ? "absolute left-0 top-[106px] landscape:left-5 landscape:top-[74px]" : "absolute bottom-2.5 right-4 text-right"}>
            <p className="font-display text-2xl font-semibold leading-none tracking-tight tabular-nums md:text-[40px]">
              <span ref={set("score")}>0</span>
            </p>
            <p ref={set("streak")} className="mt-1 h-4 text-xs font-medium text-[#ffb469] md:text-[13px]" />
          </div>
        </div>
      </div>

      {/* semnele scenelor, în peisaj */}
      {scenes.map(({ id }) => (
        <div key={id} ref={set(`pin-${id}`)} className="game-pin absolute left-0 top-0 opacity-0 transition-opacity duration-300 will-change-transform">
          <span className="game-pin-mark" />
          <span className="absolute left-4 top-0 flex -translate-y-1/2 items-baseline gap-1.5 whitespace-nowrap text-[13px] font-semibold">
            <span ref={set(`name-${id}`)}>{t(`game.shot.${id}`)}</span>
            <span ref={set(`far-${id}`)} className="text-[11px] font-medium tabular-nums text-paper/70" />
          </span>
        </div>
      ))}
      <div ref={set("arrow")} className="absolute left-0 top-0 opacity-0 transition-opacity duration-300 will-change-transform">
        <div className="flex -translate-x-1/2 -translate-y-1/2 flex-col items-center text-center">
          <span ref={set("arrowHead")} className="block text-rec drop-shadow-[0_0_10px_rgb(255_74_43/0.55)]">
            <ArrowIcon className="h-7 w-7" />
          </span>
          <span ref={set("arrowText")} className="mt-0.5 whitespace-nowrap text-xs font-semibold md:text-[13px]" />
          <span ref={set("arrowFar")} className="text-[11px] tabular-nums text-paper/75" />
        </div>
      </div>

      {/* chenarul de filmare; dedesubt, mișcarea cerută, care se umple pe măsură ce o faci */}
      <div ref={set("frame")} className="game-frame absolute left-0 top-0 opacity-0 transition-opacity duration-200 will-change-transform">
        {CORNERS.map((corner) => (
          <span key={corner} className={`absolute h-5 w-5 border-current md:h-7 md:w-7 ${corner}`} />
        ))}
        <p className="absolute -top-7 left-0 flex items-center gap-2 whitespace-nowrap text-[13px] font-semibold text-paper md:text-sm">
          <span className="game-frame-dot" />
          <span ref={set("frameName")} />
          <span ref={set("perfect")} className="text-[#ffb469]">
            <SunIcon className="h-4 w-4" />
          </span>
        </p>
        <span className="absolute -bottom-4 left-0 h-[3px] w-full overflow-hidden rounded-full bg-paper/30">
          <span ref={set("progress")} className="block h-full w-full origin-left bg-rec" />
        </span>
        {/* același text de două ori: deschis pe negru și, peste el, negru pe galben, tăiat la cât s-a făcut din mișcare */}
        <p className="absolute -bottom-[60px] left-1/2 -translate-x-1/2 whitespace-nowrap text-[13px] font-semibold leading-none [text-shadow:none] md:-bottom-[68px] md:text-[15px]">
          <span className="game-move bg-ink/75 text-paper">
            <MoveLabel set={set} side="a" />
          </span>
          <span ref={set("moved")} aria-hidden className="game-move absolute inset-0 bg-[#ffb469] text-ink" style={{ clipPath: "inset(0 100% 0 0 round 999px)" }}>
            <MoveLabel set={set} side="b" />
          </span>
        </p>
      </div>

      <p ref={set("signal")} className="absolute left-1/2 top-[30%] -translate-x-1/2 whitespace-nowrap rounded-full bg-ink/70 px-4 py-2 text-sm font-semibold opacity-0 transition-opacity duration-200">
        {t("game.signal")}
      </p>

      {/* cadrul abia prins */}
      <AnimatePresence>
        {latest && (
          <motion.figure
            key={latest.id}
            className={`absolute origin-bottom-left rounded-lg bg-paper p-1.5 text-ink shadow-2xl [text-shadow:none] ${
              touch ? "right-4 top-[150px] w-[46vw] max-w-[210px] landscape:top-[88px] landscape:max-w-[180px]" : "right-10 top-[24%] w-[clamp(220px,21vw,320px)] md:p-2"
            }`}
            initial={{ opacity: 0, x: 60, rotate: 5 }}
            animate={{ opacity: 1, x: 0, rotate: 1.5 }}
            exit={{ opacity: 0, scale: 0.5, x: -30, y: 60, rotate: -3 }}
            transition={{ duration: 0.55, ease: EASE }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- poza e făcută în browser, nu e un fișier de optimizat */}
            <img src={latest.still} alt="" className="block aspect-[3/2] w-full rounded-[5px] object-cover" />
            <figcaption className="flex items-end justify-between gap-2 px-1 pb-0.5 pt-1.5 md:pt-2">
              <span className="min-w-0">
                <span className="block truncate font-display text-[13px] font-semibold leading-tight tracking-tight md:text-base">{t(`game.shot.${latest.id}`)}</span>
                <span className="block truncate text-[11px] leading-tight text-ink/65 md:text-[13px]">
                  {[latest.listed ? "" : t("game.broll"), latest.directed ? t("game.directed") : latest.grade].filter(Boolean).join(", ")}
                </span>
              </span>
              <span className="font-display text-base font-semibold leading-none tabular-nums md:text-xl">+{latest.points}</span>
            </figcaption>
          </motion.figure>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {bonus && (
          <motion.p
            key={bonus.id}
            className="absolute left-1/2 top-[38%] whitespace-nowrap font-display text-xl font-semibold tracking-tight md:text-3xl"
            initial={{ opacity: 0, x: "-50%", y: 14 }}
            animate={{ opacity: 1, x: "-50%", y: 0 }}
            exit={{ opacity: 0, x: "-50%", y: -26 }}
            transition={{ duration: 0.45, ease: EASE }}
          >
            {bonus.text}
          </motion.p>
        )}
      </AnimatePresence>

      <AnimatePresence mode="wait">
        {hint && (
          <motion.p
            key={hint.id}
            className={`absolute left-1/2 w-max max-w-[86vw] rounded-full bg-ink/75 px-5 py-2.5 text-center text-sm font-medium leading-snug backdrop-blur-md [text-shadow:none] md:text-base ${touch ? "top-[calc(168px+env(safe-area-inset-top))] landscape:top-[72px]" : "top-[5.5rem]"}`}
            initial={{ opacity: 0, x: "-50%", y: 16 }}
            animate={{ opacity: 1, x: "-50%", y: 0 }}
            exit={{ opacity: 0, x: "-50%", y: 10 }}
            transition={{ duration: 0.45, ease: EASE }}
          >
            <Rich text={hint.text} emClassName="mx-0.5 inline-block rounded-[5px] border border-paper/35 px-1.5 text-[0.86em] font-semibold" />
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

function MoveLabel({ set, side }: { set: (name: string) => (node: HTMLElement | null) => void; side: "a" | "b" }) {
  return (
    <>
      {MOVES.map((move) => (
        <span key={move} ref={set(`move-${move}-${side}`)} style={{ display: "none" }}>
          <MoveIcon move={move} className="h-4 w-4 md:h-[18px] md:w-[18px]" />
        </span>
      ))}
      <span ref={set(`moveDone-${side}`)} style={{ display: "none" }}>
        <CheckIcon className="h-4 w-4 md:h-[18px] md:w-[18px]" />
      </span>
      <span ref={set(`moveText-${side}`)} />
    </>
  );
}
