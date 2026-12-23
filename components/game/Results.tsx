"use client";

import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { getProjectBySlug, projectPath, splitTitle } from "@/lib/projects";
import { EASE } from "../motion/ease";
import { Rich } from "../motion/rich";
import { shotInfo } from "./engine/shots";
import type { Outcome } from "./GameScreen";
import { realFrame } from "./moments";
import { shareShots } from "./share";

// Rezultatul: scorul lângă orașul văzut de sus (ochiul din logo) și planșa cu cadrele. Comutatorul arată, în locul
// cadrelor din joc, coperțile filmărilor reale după care au fost făcute scenele.

export function Results({ result, onAgain, onKit, onMenu }: { result: Outcome; onAgain: () => void; onKit: () => void; onMenu: () => void }) {
  const { t } = useLanguage();
  const [real, setReal] = useState(false);
  const [saved, setSaved] = useState(false);
  const minutes = Math.floor(result.seconds / 60);
  const air = `${minutes}:${String(Math.floor(result.seconds % 60)).padStart(2, "0")}`;
  const crew = result.rank === "Zoomout_crew";
  // întâi lista turei, apoi cadrele prinse în plus
  const tiles = [...result.list.map((o) => o.id), ...result.shots.filter((s) => !s.listed).map((s) => s.id)];

  const share = async () => {
    const how = await shareShots(result, (id) => t(`game.shot.${id}`), t(`game.place.${result.place}`));
    if (how === "saved") {
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2600);
    }
  };

  return (
    <motion.div
      className="absolute inset-0 overflow-y-auto overscroll-contain"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.6 }}
    >
      {/* pe telefon, orașul văzut de sus stă deasupra, iar planșa derulează peste el */}
      <div aria-hidden className="h-[47svh] landscape:hidden" />
      <div className="game-safe bg-gradient-to-b from-transparent via-ink/90 via-[7rem] to-ink landscape:flex landscape:min-h-full landscape:w-[max(50%,30rem)] landscape:flex-col landscape:justify-center landscape:bg-none">
        <div aria-hidden className="hidden h-16 shrink-0 landscape:block" />
        <motion.div initial={{ y: 50 }} animate={{ y: 0 }} transition={{ duration: 1, ease: EASE }}>
          <p className="text-[15px] font-medium text-paper-dim">{result.wrap ? t("game.wrap") : t("game.empty")}</p>
          <h2 className="mt-2 font-display text-[clamp(2.5rem,4.1vw,5rem)] font-semibold leading-[0.94] tracking-[-0.045em]">
            <Rich text={t("game.bigPicture")} />
          </h2>

          <div className="mt-6 flex flex-wrap items-end gap-x-8 gap-y-3">
            <p className="font-display text-[clamp(3rem,4.9vw,5.4rem)] font-semibold leading-[0.85] tracking-[-0.045em] tabular-nums">
              {result.score.toLocaleString("en-US")}
              {result.record && <span className="ml-3 inline-block -translate-y-[0.35em] rounded-full bg-rec px-3 py-1 align-middle font-sans text-[13px] font-semibold tracking-normal text-ink">{t("game.newBest")}</span>}
            </p>
            <div className="pb-0.5 text-[15px] leading-snug">
              <p>
                {crew ? t("game.rank.crew") : t("game.rank")} {!crew && <span className="font-semibold">{result.rank.toLowerCase()}</span>}
              </p>
              <p className="tabular-nums text-paper-dim">
                {t(`game.place.${result.place}`)}: {result.taken}/{result.total} {t("game.shots")}, {result.directed > 0 && `${result.directed} ${t(result.directed === 1 ? "game.cut" : "game.cuts")}, `}
                {air} {t("game.air")}
              </p>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <p className="font-display text-xl font-medium tracking-tight">
              <Rich text={t("game.compare")} />
            </p>
            <div className="flex rounded-full border border-paper/25 p-1 text-[13px] font-semibold" role="group">
              {[false, true].map((mode) => (
                <button
                  key={String(mode)}
                  type="button"
                  aria-pressed={real === mode}
                  onClick={() => setReal(mode)}
                  className={`relative rounded-full px-3.5 py-1.5 transition-colors duration-300 ${real === mode ? "text-ink" : "text-paper-dim hover:text-paper"}`}
                >
                  {real === mode && <motion.span layoutId="game-mode" className="absolute inset-0 rounded-full bg-paper" transition={{ duration: 0.45, ease: EASE }} />}
                  <span className="relative">{mode ? t("game.real") : t("game.yours")}</span>
                </button>
              ))}
            </div>
          </div>

          <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {tiles.map((id, i) => {
              const project = getProjectBySlug(shotInfo(id).slug);
              const shot = result.shots.find((s) => s.id === id);
              const cover = realFrame(id); // același moment, din filmarea adevărată
              return (
                <motion.li key={id} initial={{ opacity: 0, y: 26 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: EASE, delay: 0.15 + i * 0.05 }}>
                  <Link href={project ? projectPath(project) : "/portfolio"} className="group relative block aspect-[3/2] overflow-hidden rounded-lg bg-ink-3">
                    {shot ? (
                      // eslint-disable-next-line @next/next/no-img-element -- poza e făcută în browser, nu e un fișier de optimizat
                      <img src={shot.still} alt="" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-[var(--ease-expo)] group-hover:scale-[1.04]" />
                    ) : (
                      <span className="absolute inset-0 grid place-items-center bg-ink-2 pb-5 text-sm text-mute">{t("game.missed")}</span>
                    )}
                    <AnimatePresence>
                      {real && cover && (
                        <motion.span
                          className="absolute inset-0"
                          initial={{ clipPath: "inset(0 100% 0 0)" }}
                          animate={{ clipPath: "inset(0 0% 0 0)" }}
                          exit={{ clipPath: "inset(0 0 0 100%)" }}
                          transition={{ duration: 0.65, ease: EASE, delay: i * 0.035 }}
                        >
                          <Image src={cover.src} alt="" fill sizes="(min-width: 640px) 16vw, 46vw" unoptimized={cover.src.startsWith("https://")} className="object-cover" style={{ objectPosition: `50% ${cover.y}%` }} />
                        </motion.span>
                      )}
                    </AnimatePresence>
                    <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-gradient-to-t from-ink/85 to-transparent px-2.5 pb-2 pt-8 text-xs md:text-[13px]">
                      <span className="min-w-0 truncate font-semibold">{real && project ? splitTitle(t(`${project.key}.title`)).name : t(`game.shot.${id}`)}</span>
                      {!real && shot && <span className={`tabular-nums ${shot.directed ? "text-[#ffb469]" : "text-paper-dim"}`}>{shot.points}</span>}
                    </span>
                  </Link>
                </motion.li>
              );
            })}
          </ul>

          <div className="mt-7 flex flex-wrap gap-2.5">
            <button type="button" className="btn-primary" onClick={onAgain}>
              {t("game.again")}
            </button>
            <button type="button" className="btn-ghost" onClick={onMenu}>
              {t("game.menu")}
            </button>
            <button type="button" className="btn-ghost" onClick={onKit}>
              {t("game.kit")} <span className="tabular-nums text-[#ffb469]">+{result.budget}</span>
            </button>
            {result.shots.length > 0 && (
              <button type="button" className="btn-ghost" onClick={share}>
                {saved ? t("game.shared") : t("game.share")}
              </button>
            )}
            <Link href="/portfolio" className="btn-ghost">
              {t("game.work")}
            </Link>
          </div>
        </motion.div>
      </div>
    </motion.div>
  );
}
