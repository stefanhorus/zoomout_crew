"use client";

import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { withBasePath } from "@/lib/base-path";
import { useMediaQuery, usePrefersReducedMotion } from "@/lib/hooks";
import { EASE } from "../motion/ease";
import { useIntroDone } from "../motion/Preloader";
import { Rich } from "../motion/rich";
import { useScrollLock } from "../motion/SmoothScroll";
import type { Controls } from "./engine/drone";
import { filesFor, grab, versioned } from "./engine/files";
import type { Game, Hint, Phase, RunResult, ShotResult } from "./engine/game";
import type { PlaceId } from "./engine/layout";
import { buy, readProgress, writeProgress, type KitId, type Progress } from "./engine/progress";
import { PLACES, shotsIn, type Order } from "./engine/shots";
import { Hud, type HudHandle } from "./Hud";
import { CloseIcon, LiftIcon, PauseIcon, SoundIcon } from "./icons";
import { useInstall } from "./install";
import { AlbumPanel, InstallPanel, KitPanel } from "./Panels";
import { Results } from "./Results";
import { TouchControls } from "./TouchControls";

// Pagina jocului (/game): un ecran întreg, peste restul site-ului. Motorul 3D (components/game/engine) se descarcă abia
// aici, după intro; până pornește se vede coperta, care e chiar primul cadru al jocului.

const ASSETS = withBasePath("/assets/v2/game/");
const PATIENCE = 7000; // cât așteaptă coperta fotografiile, pe internet slab; jocul pornește și fără ele
const isSmall = (touch: boolean) => touch || Math.min(window.innerWidth, window.innerHeight) < 600;
const HINT_TIME: Partial<Record<Hint, number>> = { fly: 6500, turn: 5000, rec: 5200, light: 5200, low: 3000 };
const PLACE_KEY = "zc_game_place";
let serial = 0;

const readPlace = (): PlaceId => {
  const wanted = new URLSearchParams(window.location.search).get("place");
  try {
    return PLACES.find((p) => p === wanted) ?? PLACES.find((p) => p === localStorage.getItem(PLACE_KEY)) ?? "cluj";
  } catch {
    return PLACES.find((p) => p === wanted) ?? "cluj";
  }
};

export type Outcome = RunResult & { best: number; record: boolean };
type Panel = "kit" | "album" | "install";

export function GameScreen() {
  const { t } = useLanguage();
  const calm = usePrefersReducedMotion();
  const touch = useMediaQuery("(hover: none) and (pointer: coarse)");
  const introDone = useIntroDone();
  const install = useInstall();
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const game = useRef<Game | null>(null);
  const hud = useRef<HudHandle>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [failed, setFailed] = useState(false);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [place, setPlace] = useState<PlaceId>("cluj");
  const [travelling, setTravelling] = useState(false);
  const [dressed, setDressed] = useState(false); // au venit și fotografiile (cer, materiale, lumină)
  const [progress, setProgress] = useState<Progress | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [list, setList] = useState<Order[]>([]);
  const [shots, setShots] = useState<ShotResult[]>([]);
  const [latest, setLatest] = useState<ShotResult | null>(null);
  const [bonus, setBonus] = useState<{ id: number; text: string } | null>(null);
  const [hint, setHint] = useState<{ id: number; text: string } | null>(null);
  const [result, setResult] = useState<Outcome | null>(null);
  const saved = useRef<Progress | null>(null); // ultima stare, pentru evenimentele venite din motor
  const touchRef = useRef(touch);
  useEffect(() => {
    touchRef.current = touch;
  }, [touch]);

  const keep = useCallback((next: Progress) => {
    saved.current = next;
    setProgress(next);
    writeProgress(next);
    game.current?.equip(next.kit, new Set(Object.keys(next.album)));
  }, []);

  useScrollLock(true);

  // Fotografiile jocului pornesc spre pagină din prima clipă, cât încă rulează intro-ul și vine codul
  useEffect(() => {
    for (const file of filesFor(readPlace(), isSmall(touchRef.current))) void grab(ASSETS + file).catch(() => {});
  }, []);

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
    let learning = false; // arătăm cum se zboară; dispare imediat ce drona pornește înainte (urcatul pe loc nu se pune)
    const flash = (text: string) => {
      const id = ++serial;
      setBonus({ id, text });
      later(() => setBonus((now) => (now?.id === id ? null : now)), 1100);
    };
    let cleanup = () => {};

    const boot = async () => {
      const { Game } = await import("./engine/game");
      const start = readPlace();
      const known = readProgress();
      saved.current = known;
      setProgress(known);
      setPlace(start);
      // încă două cadre pentru pagină, apoi construirea orașului (câteva sute de milisecunde)
      await new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
      if (gone) return;
      const made = new Game(node, {
        mobile: isSmall(touchRef.current),
        assets: ASSETS,
        place: start,
        kit: known.kit,
        owned: new Set(Object.keys(known.album)),
        calm,
        events: {
          list: setList,
          phase: (next) => {
            setPhase(next);
            if (next === "play" || next === "menu") {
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
            if (learning && state.speed > 9 && game.current?.input.used.forward) {
              learning = false;
              setHint(null);
            }
          },
          shot: (shot) => {
            setHint(null);
            setShots((all) => [...all, shot]);
            setLatest(shot);
            later(() => setLatest((now) => (now?.id === shot.id ? null : now)), 2600);
            // în album rămâne cea mai bună poză a fiecărei scene
            const now = saved.current ?? known;
            const old = now.album[shot.id];
            if (old && old.points >= shot.points) return;
            saved.current = { ...now, album: { ...now.album, [shot.id]: { points: shot.points, image: shot.thumb, directed: shot.directed } } };
            writeProgress(saved.current);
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
            const now = saved.current ?? known;
            const before = now.best[run.place];
            keep({ ...now, best: { ...now.best, [run.place]: Math.max(before, run.score) }, budget: now.budget + run.budget, runs: now.runs + 1 });
            setResult({ ...run, best: Math.max(before, run.score), record: run.score > before });
          },
          pause: setPaused,
          muted: setMuted,
        },
      });
      game.current = made;
      // testele automate pilotează jocul prin fereastră (doar când o cer ele, înainte de încărcare)
      if ("__zcTest" in window) Object.assign(window, { __zcGame: made });
      setMuted(made.sound.muted);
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
      void Promise.race([made.loaded, new Promise((done) => later(() => done(null), PATIENCE))]).then(() => {
        if (gone) return;
        setDressed(true);
        later(() => made.warm(), 5000); // apoi și celelalte orașe, ca jocul să meargă întreg fără internet
      });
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
  }, [introDone, calm, t, keep]);

  const launch = useCallback(() => {
    // butonul apăsat nu trebuie să rămână cu focus: tasta Space urcă drona
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    setPanel(null);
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
  const toMenu = () => game.current?.quit();

  // Alt oraș: întâi se stinge imaginea, apoi se construiește (motorul ține ocupată pagina câteva sute de milisecunde)
  const travel = (next: PlaceId) => {
    if (!game.current || travelling || next === place) return;
    setPlace(next);
    setTravelling(true);
    try {
      localStorage.setItem(PLACE_KEY, next);
    } catch {}
    window.setTimeout(() => {
      try {
        game.current?.travel(next);
      } catch {
        setFailed(true);
      }
      void Promise.race([game.current?.loaded, new Promise((done) => window.setTimeout(done, PATIENCE))]).then(() => setTravelling(false));
    }, 320);
  };

  const ready = phase !== "loading" && dressed;
  const flying = phase === "play";
  const best = progress?.best[place] ?? 0;
  const album = progress?.album ?? {};
  const here = shotsIn(place);
  const caught = here.filter((s) => album[s.id]).length;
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
        <source media="(orientation: portrait)" srcSet={ASSETS + versioned("poster-phone.jpg")} />
        <img src={ASSETS + versioned("poster.jpg")} alt="" fetchPriority="high" className="absolute inset-0 h-full w-full object-cover" />
      </picture>
      <canvas ref={canvas} aria-hidden className={`absolute inset-0 h-full w-full transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`} />
      <div aria-hidden className={`pointer-events-none absolute inset-0 bg-ink transition-opacity ${travelling ? "opacity-100 duration-300" : "opacity-0 duration-700"}`} />

      {flying && touch && !paused && <TouchControls controls={controls} />}
      <AnimatePresence>
        {flying && (
          <motion.div key="hud" className="pointer-events-none absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.6, delay: 0.3 }}>
            <Hud ref={hud} place={place} list={list} shots={shots} latest={latest} bonus={bonus} hint={paused ? null : hint} touch={touch} />
          </motion.div>
        )}
      </AnimatePresence>
      <p className="sr-only" aria-live="polite">
        {latest ? `${t(`game.shot.${latest.id}`)}, ${latest.directed ? t("game.directed") : latest.grade}, +${latest.points}` : ""}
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
            ) : phase === "results" ? (
              <button type="button" className={round} onClick={toMenu} aria-label={t("game.menu")}>
                <CloseIcon className="h-5 w-5" />
              </button>
            ) : (
              !install.standalone && (
                <Link href="/" className={round} aria-label={t("game.back")}>
                  <CloseIcon className="h-5 w-5" />
                </Link>
              )
            )}
          </div>
        </div>
      </div>

      <AnimatePresence>
        {(phase === "loading" || phase === "menu") && !failed && (
          <motion.div
            key="start"
            className="absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-ink/90 via-ink/25 to-ink/30"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, y: 40 }}
            transition={{ duration: 0.5, ease: EASE }}
          >
            <div className="game-safe game-start">
              <p className="game-kicker flex items-center gap-2.5 text-[15px] font-medium">
                <span className="rec-dot" /> {t("game.kicker")}
              </p>
              <h1 className="mt-3 font-display text-[clamp(2.7rem,7.2vw,7.8rem)] font-semibold leading-[0.9] tracking-[-0.05em] md:mt-4">
                {t("game.line1")}
                <br />
                <Rich text={t("game.line2")} />
              </h1>

              <div className="game-start-row mt-5 flex flex-col gap-5 md:mt-8 md:flex-row md:items-end md:justify-between">
                <div className="min-w-0">
                  <div role="radiogroup" aria-label={t("game.place")} className="flex flex-wrap items-baseline gap-x-5 md:gap-x-8">
                    {PLACES.map((id) => (
                      <button
                        key={id}
                        type="button"
                        role="radio"
                        aria-checked={place === id}
                        disabled={!ready || travelling}
                        onClick={() => travel(id)}
                        className={`relative py-1 font-display text-[1.65rem] font-medium leading-tight tracking-[-0.03em] transition-colors duration-300 md:text-[2.3rem] ${place === id ? "text-paper" : "text-paper/45 hover:text-paper"}`}
                      >
                        {t(`game.place.${id}`)}
                        {place === id && <motion.span layoutId="game-place" className="absolute inset-x-0 -bottom-0.5 h-[3px] rounded-full bg-rec" transition={{ duration: 0.5, ease: EASE }} />}
                      </button>
                    ))}
                  </div>
                  <p className="mt-3 max-w-[33rem] text-[15px] leading-relaxed text-paper-dim md:text-lg">{t(`game.place.${place}.text`)}</p>
                  {progress && (caught > 0 || best > 0) && (
                    <p className="mt-1.5 flex gap-4 text-sm tabular-nums text-paper-dim">
                      <span>
                        {t("game.album")} <span className="font-semibold text-paper">{caught}/{here.length}</span>
                      </span>
                      {best > 0 && (
                        <span>
                          {t("game.best")} <span className="font-semibold text-paper">{best.toLocaleString("en-US")}</span>
                        </span>
                      )}
                    </p>
                  )}
                  <div className="game-actions mt-5 flex flex-wrap items-center gap-2.5 md:mt-6">
                    <button type="button" className="btn-primary min-w-[9.5rem] disabled:cursor-wait disabled:bg-paper/70" disabled={!ready || travelling} onClick={launch}>
                      {!ready ? `${t("game.loading")}…` : travelling ? `${t("game.travelling")} ${t(`game.place.${place}`)}…` : t("game.start")}
                    </button>
                    {ready && progress && (
                      <>
                        <button type="button" className="btn-ghost bg-ink/25" onClick={() => setPanel("kit")}>
                          {t("game.kit")}
                          {progress.budget > 0 && <span className="tabular-nums text-[#ffb469]">{progress.budget}</span>}
                        </button>
                        <button type="button" className="btn-ghost bg-ink/25" onClick={() => setPanel("album")}>
                          {t("game.album")}
                        </button>
                      </>
                    )}
                    {touch && install.possible && (
                      <button type="button" className="px-1 py-2 text-sm font-medium text-paper underline decoration-paper/40 underline-offset-4" onClick={() => (install.prompt ? install.prompt() : setPanel("install"))}>
                        {t("game.install")}
                      </button>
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
            className="absolute inset-0 z-20 grid place-items-center overflow-y-auto bg-ink/75 py-6 backdrop-blur-md"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
          >
            <div className="flex w-[min(86vw,21rem)] flex-col items-stretch gap-3 text-center">
              <p className="display-md mb-3 md:mb-5">{t("game.paused")}</p>
              <button type="button" className="btn-primary" onClick={resume} autoFocus>
                {t("game.resume")}
              </button>
              <button type="button" className="btn-ghost" onClick={restart}>
                {t("game.restart")}
              </button>
              <button type="button" className="btn-ghost" onClick={toMenu}>
                {t("game.menu")}
              </button>
              {!install.standalone && (
                <Link href="/" className="btn-ghost">
                  {t("game.leave")}
                </Link>
              )}
              {!touch && (
                <div className="mt-6 flex justify-center">
                  <Keys touch={false} />
                </div>
              )}
            </div>
          </motion.div>
        )}

        {phase === "results" && result && <Results key="results" result={result} onAgain={launch} onKit={() => setPanel("kit")} onMenu={toMenu} />}

        {panel === "kit" && progress && (
          <KitPanel
            key="kit"
            progress={progress}
            onBuy={(id: KitId) => {
              const next = buy(saved.current ?? progress, id);
              if (next) keep(next);
            }}
            onClose={() => setPanel(null)}
          />
        )}
        {panel === "album" && progress && <AlbumPanel key="album" album={saved.current?.album ?? progress.album} first={place} onClose={() => setPanel(null)} />}
        {panel === "install" && <InstallPanel key="install" onClose={() => setPanel(null)} />}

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

const Key = ({ children }: { children: ReactNode }) => (
  <kbd className="grid h-8 w-8 place-items-center rounded-[7px] border border-paper/35 bg-ink/40 font-sans text-xs font-semibold text-paper">{children}</kbd>
);

// Legenda comenzilor: și pe calculator, stânga zboară și întoarce, iar în dreapta sunt doar săgețile sus și jos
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
        <div className="grid w-8 gap-1">
          {[1, -1].map((lift) => (
            <Key key={lift}>
              <LiftIcon className="h-3 w-3" down={lift < 0} />
              <span className="sr-only">{t(lift > 0 ? "game.keys.up" : "game.keys.down")}</span>
            </Key>
          ))}
        </div>
        <p className="mt-2.5">{t("game.keys.height")}</p>
      </div>
    </div>
  );
}
