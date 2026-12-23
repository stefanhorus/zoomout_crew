"use client";

import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { withBasePath } from "@/lib/base-path";
import { useMediaQuery, usePrefersReducedMotion } from "@/lib/hooks";
import { EASE } from "../motion/ease";
import { useIntroDone } from "../motion/Preloader";
import { Rich } from "../motion/rich";
import { useScrollLock } from "../motion/SmoothScroll";
import type { Controls } from "./engine/drone";
import type { Game, Hint, Phase, RunResult, ShotResult } from "./engine/game";
import { readBest } from "./engine/shots";
import { Hud, type HudHandle } from "./Hud";
import { CloseIcon, PauseIcon, SoundIcon } from "./icons";
import { Results } from "./Results";
import { Sticks } from "./Sticks";

// Pagina jocului (/game): un ecran întreg, peste restul site-ului. Motorul 3D (components/game/engine) se descarcă abia
// aici, după intro; până pornește se vede coperta, care e chiar primul cadru al jocului.

const HINT_TIME: Partial<Record<Hint, number>> = { fly: 6500, turn: 5000, rec: 4600, light: 5200, low: 3000 };
let serial = 0;

export function GameScreen() {
  const { t } = useLanguage();
  const calm = usePrefersReducedMotion();
  const touch = useMediaQuery("(hover: none) and (pointer: coarse)");
  const introDone = useIntroDone();
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const game = useRef<Game | null>(null);
  const hud = useRef<HudHandle>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [failed, setFailed] = useState(false);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [best, setBest] = useState(0);
  const [shots, setShots] = useState<ShotResult[]>([]);
  const [latest, setLatest] = useState<ShotResult | null>(null);
  const [bonus, setBonus] = useState<{ id: number; text: string } | null>(null);
  const [hint, setHint] = useState<{ id: number; text: string } | null>(null);
  const [result, setResult] = useState<RunResult | null>(null);
  const touchRef = useRef(touch);
  useEffect(() => {
    touchRef.current = touch;
  }, [touch]);

  useScrollLock(true);

  // Cât e deschis jocul, restul paginii (meniul, subsolul, granulația) iese din joc și din ordinea tastei Tab
  useEffect(() => {
    const root = document.documentElement;
    const behind = document.querySelectorAll<HTMLElement>("body header, body footer");
    root.classList.add("game-on");
    behind.forEach((node) => (node.inert = true));
    return () => {
      root.classList.remove("game-on");
      behind.forEach((node) => (node.inert = false));
    };
  }, []);

  useEffect(() => {
    if (!introDone) return;
    const node = canvas.current;
    const frame = box.current;
    if (!node || !frame) return;
    let gone = false;
    const timers = new Set<number>();
    const later = (run: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        timers.delete(id);
        run();
      }, ms);
      timers.add(id);
    };
    const say = (key: string, ms: number) => {
      const id = ++serial;
      setHint({ id, text: t(key) });
      later(() => setHint((now) => (now?.id === id ? null : now)), ms);
    };
    let learning = false; // arătăm cum se zboară; dispare imediat ce drona pornește
    const flash = (text: string) => {
      const id = ++serial;
      setBonus({ id, text });
      later(() => setBonus((now) => (now?.id === id ? null : now)), 1100);
    };
    let cleanup = () => {};

    const boot = async () => {
      const { Game } = await import("./engine/game");
      // încă două cadre pentru pagină, apoi construirea orașului (câteva sute de milisecunde)
      await new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
      if (gone) return;
      const made = new Game(node, {
        mobile: touchRef.current || Math.min(window.innerWidth, window.innerHeight) < 600,
        calm,
        events: {
          phase: (next) => {
            setPhase(next);
            if (next === "play") {
              setShots([]);
              setLatest(null);
              setResult(null);
              setHint(null);
              setBonus(null);
            }
            if (next === "finale") setHint(null);
          },
          frame: (state) => {
            hud.current?.update(state);
            if (learning && state.speed > 9) {
              learning = false;
              setHint(null);
            }
          },
          shot: (shot) => {
            setHint(null);
            setShots((list) => [...list, shot]);
            setLatest(shot);
            later(() => setLatest((now) => (now?.id === shot.id ? null : now)), 2600);
          },
          gate: (_, big) => {
            if (big) flash(t("game.hint.lens"));
          },
          hit: () => {
            if (touchRef.current) navigator.vibrate?.(60);
          },
          hint: (kind) => {
            if (kind === "lens" || kind === "gate") return;
            const byTouch = touchRef.current && (kind === "fly" || kind === "turn");
            learning = kind === "fly";
            say(`game.hint.${kind}${byTouch ? ".touch" : ""}`, HINT_TIME[kind] ?? 4000);
          },
          end: (run) => {
            setResult(run);
            setBest(run.best);
          },
          pause: setPaused,
          muted: setMuted,
        },
      });
      game.current = made;
      // testele automate pilotează jocul prin fereastră (doar când o cer ele, înainte de încărcare)
      if ("__zcTest" in window) Object.assign(window, { __zcGame: made });
      setMuted(made.sound.muted);
      setBest(readBest());
      const resize = () => made.resize(frame.clientWidth, frame.clientHeight, window.devicePixelRatio || 1);
      const observer = new ResizeObserver(resize);
      const hide = () => {
        if (document.hidden) made.setPaused(true);
      };
      const blur = () => made.setPaused(true);
      const lost = (event: Event) => {
        event.preventDefault();
        setFailed(true);
      };
      resize();
      observer.observe(frame);
      document.addEventListener("visibilitychange", hide);
      window.addEventListener("blur", blur);
      node.addEventListener("webglcontextlost", lost);
      made.start();
      cleanup = () => {
        observer.disconnect();
        document.removeEventListener("visibilitychange", hide);
        window.removeEventListener("blur", blur);
        node.removeEventListener("webglcontextlost", lost);
        made.dispose();
        game.current = null;
      };
    };
    boot().catch(() => {
      if (!gone) setFailed(true);
    });
    return () => {
      gone = true;
      timers.forEach((id) => window.clearTimeout(id));
      cleanup();
    };
  }, [introDone, calm, t]);

  const launch = useCallback(() => {
    // butonul apăsat nu trebuie să rămână cu focus: tasta Space urcă drona
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    game.current?.launch();
  }, []);
  const controls = useCallback((change: Partial<Controls>) => {
    if (game.current) Object.assign(game.current.input.touch, change);
  }, []);
  const resume = () => game.current?.setPaused(false);
  const restart = () => {
    game.current?.setPaused(false);
    game.current?.restart();
  };

  const ready = phase !== "loading";
  const flying = phase === "play";
  const round = "grid h-10 w-10 place-items-center rounded-full border border-paper/30 bg-ink/35 text-paper backdrop-blur-sm transition-colors duration-300 hover:border-paper";

  return (
    <section
      ref={box}
      className="game-root fixed inset-0 z-[60] overflow-hidden bg-ink text-paper"
      data-lenis-prevent
      onPointerMove={(event) => {
        if (event.pointerType !== "mouse") return;
        game.current?.lookAt((event.clientX / window.innerWidth) * 2 - 1, (event.clientY / window.innerHeight) * 2 - 1);
      }}
    >
      {/* coperta: primul cadru al jocului, până pornește motorul */}
      <picture>
        <source media="(orientation: portrait)" srcSet={withBasePath("/assets/v2/game/poster-phone.jpg")} />
        <img src={withBasePath("/assets/v2/game/poster.jpg")} alt="" fetchPriority="high" className="absolute inset-0 h-full w-full object-cover" />
      </picture>
      <canvas ref={canvas} aria-hidden className={`absolute inset-0 h-full w-full transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`} />

      {flying && touch && !paused && <Sticks controls={controls} />}
      <AnimatePresence>
        {flying && (
          <motion.div key="hud" className="absolute inset-0 pointer-events-none" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.6, delay: 0.3 }}>
            <Hud ref={hud} shots={shots} latest={latest} bonus={bonus} hint={paused ? null : hint} touch={touch} />
          </motion.div>
        )}
      </AnimatePresence>
      <p className="sr-only" aria-live="polite">
        {latest ? `${t(`game.shot.${latest.id}`)}, ${latest.grade}, +${latest.points}` : ""}
      </p>

      {/* bara de sus: logo-ul la început și la final, apoi sunetul, pauza, ieșirea */}
      {phase === "results" && <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 z-10 h-24 bg-gradient-to-b from-ink via-ink/80 to-transparent landscape:hidden" />}
      <div className="game-safe pointer-events-none absolute inset-x-0 top-0 z-10">
        <div className="flex items-start justify-between md:px-1 md:pt-0">
          <Link
            href="/"
            aria-label={`Zoomout_crew, ${t("game.back").toLowerCase()}`}
            className={`group flex h-10 items-center gap-3 transition-opacity duration-500 md:mt-4 ${flying ? "opacity-0" : "pointer-events-auto"}`}
            tabIndex={flying ? -1 : undefined}
          >
            <Image src={withBasePath("/assets/logo.png")} alt="" width={36} height={36} priority className="rounded-full transition-transform duration-700 ease-[var(--ease-expo)] group-hover:rotate-[20deg]" />
            <span className="font-display text-[17px] font-semibold tracking-tight">Zoomout_crew</span>
          </Link>
          <div className="pointer-events-auto flex gap-2 md:mr-4 md:mt-4">
            {ready && !failed && (
              <button type="button" className={round} onClick={() => game.current?.setMuted(!muted)} aria-label={t("game.sound")} aria-pressed={!muted}>
                <SoundIcon className="h-5 w-5" off={muted} />
              </button>
            )}
            {flying ? (
              <button type="button" className={round} onClick={() => game.current?.setPaused(true)} aria-label={t("game.pause")}>
                <PauseIcon className="h-5 w-5" />
              </button>
            ) : (
              <Link href="/" className={round} aria-label={t("game.back")}>
                <CloseIcon className="h-5 w-5" />
              </Link>
            )}
          </div>
        </div>
      </div>

      <AnimatePresence>
        {(phase === "loading" || phase === "menu") && !failed && (
          <motion.div
            key="start"
            className="absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-ink/90 via-ink/20 to-ink/30"
            exit={{ opacity: 0, y: 40 }}
            transition={{ duration: 0.5, ease: EASE }}
          >
            <div className="game-safe game-start">
              <p className="flex items-center gap-2.5 text-[15px] font-medium">
                <span className="rec-dot" /> {t("game.kicker")}
              </p>
              <h1 className="mt-4 font-display text-[clamp(2.9rem,8.6vw,9.4rem)] font-semibold leading-[0.9] tracking-[-0.05em] md:mt-5">
                {t("game.line1")}
                <br />
                <Rich text={t("game.line2")} />
              </h1>
              <div className="mt-6 flex flex-col gap-6 md:mt-8 md:flex-row md:items-end md:justify-between">
                <div>
                  <p className="max-w-[31rem] text-[15px] leading-relaxed text-paper-dim md:text-lg">{t("game.intro")}</p>
                  <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
                    <button type="button" className="btn-primary min-w-[9.5rem] disabled:cursor-wait disabled:bg-paper/70" disabled={!ready} onClick={launch}>
                      {ready ? t("game.start") : `${t("game.loading")}…`}
                    </button>
                    {best > 0 && (
                      <span className="text-sm text-paper-dim">
                        {t("game.best")} <span className="font-semibold tabular-nums text-paper">{best.toLocaleString("en-US")}</span>
                      </span>
                    )}
                  </div>
                </div>
                <div className="game-legend">
                  <Keys touch={touch} />
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {paused && (
          <motion.div
            key="pause"
            role="dialog"
            aria-modal="true"
            aria-label={t("game.paused")}
            className="absolute inset-0 z-20 grid place-items-center bg-ink/75 backdrop-blur-md"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
          >
            <div className="flex w-[min(86vw,21rem)] flex-col items-stretch gap-3 text-center">
              <p className="display-md mb-5">{t("game.paused")}</p>
              <button type="button" className="btn-primary" onClick={resume} autoFocus>
                {t("game.resume")}
              </button>
              <button type="button" className="btn-ghost" onClick={restart}>
                {t("game.restart")}
              </button>
              <Link href="/" className="btn-ghost">
                {t("game.leave")}
              </Link>
              {!touch && (
                <div className="mt-6 flex justify-center">
                  <Keys touch={false} />
                </div>
              )}
            </div>
          </motion.div>
        )}

        {phase === "results" && result && <Results key="results" result={result} onAgain={launch} />}

        {failed && (
          <motion.div key="failed" className="absolute inset-0 z-20 grid place-items-center bg-ink/85 px-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <div className="max-w-lg text-center">
              <p className="display-sm">{t("game.unsupported.title")}</p>
              <p className="lead mt-5">{t("game.unsupported.text")}</p>
              <Link href="/portfolio" className="btn-primary mt-8">
                {t("game.work")}
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

const Key = ({ children, wide }: { children: string; wide?: boolean }) => (
  <kbd className={`grid h-8 place-items-center rounded-[7px] border border-paper/35 bg-ink/40 font-sans text-xs font-semibold text-paper ${wide ? "px-3" : "w-8"}`}>{children}</kbd>
);

// Legenda comenzilor
function Keys({ touch }: { touch: boolean }) {
  const { t } = useLanguage();
  if (touch) {
    return (
      <ul className="space-y-1 text-sm text-paper-dim">
        <li>{t("game.touch.left")}</li>
        <li>{t("game.touch.right")}</li>
      </ul>
    );
  }
  return (
    <div className="flex items-end gap-7 text-left text-[13px] text-paper-dim">
      <div>
        <div className="grid grid-cols-3 gap-1">
          <span />
          <Key>W</Key>
          <span />
          <Key>A</Key>
          <Key>S</Key>
          <Key>D</Key>
        </div>
        <p className="mt-2.5">{t("game.keys.fly")}</p>
      </div>
      <div>
        <div className="flex gap-1">
          <Key wide>Space</Key>
          <Key wide>Shift</Key>
        </div>
        <p className="mt-2.5">{t("game.keys.height")}</p>
      </div>
    </div>
  );
}
