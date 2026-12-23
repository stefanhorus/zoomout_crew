"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { useEffect, type ReactNode } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { getProjectBySlug, projectPath } from "@/lib/projects";
import { EASE } from "../motion/ease";
import { Rich } from "../motion/rich";
import type { PlaceId } from "./engine/layout";
import { KIT, KIT_PRICE, nextPrice, type KitId, type Progress } from "./engine/progress";
import { PLACES, shotsIn } from "./engine/shots";
import { AddIcon, CloseIcon, MoonIcon, ShareIcon, SunIcon } from "./icons";

// Ferestrele de pe ecranul de start: echipamentul, albumul, instalarea pe telefon

function Panel({ title, text, aside, wide, onClose, children }: { title: string; text: string; aside?: ReactNode; wide?: boolean; onClose: () => void; children: ReactNode }) {
  const { t } = useLanguage();
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={title.replaceAll("*", "")}
      className="absolute inset-0 z-30 overflow-y-auto overscroll-contain bg-ink/85 backdrop-blur-xl"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <motion.div className={`game-safe mx-auto ${wide ? "max-w-[78rem]" : "max-w-[40rem]"}`} initial={{ y: 30 }} animate={{ y: 0 }} transition={{ duration: 0.6, ease: EASE }}>
        <div className="flex items-start justify-between gap-6">
          <h2 className="display-md">
            <Rich text={title} />
          </h2>
          <button type="button" autoFocus onClick={onClose} aria-label={t("game.close")} className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-paper/30 transition-colors duration-300 hover:border-paper">
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>
        <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2">
          <p className="max-w-[34rem] text-[15px] leading-relaxed text-paper-dim md:text-lg">{text}</p>
          {aside}
        </div>
        {children}
      </motion.div>
    </motion.div>
  );
}

export function KitPanel({ progress, onBuy, onClose }: { progress: Progress; onBuy: (id: KitId) => void; onClose: () => void }) {
  const { t } = useLanguage();
  return (
    <Panel
      title={t("game.kit.title")}
      text={t("game.kit.text")}
      onClose={onClose}
      aside={
        <p className="text-[15px] text-paper-dim">
          {t("game.kit.budget")} <span className="ml-1.5 font-display text-3xl font-semibold tabular-nums tracking-tight text-[#ffb469]">{progress.budget}</span>
        </p>
      }
    >
      <ul className="mt-7 border-t border-paper/15">
        {KIT.map((id) => {
          const price = nextPrice(progress.kit, id);
          const enough = price !== null && price <= progress.budget;
          return (
            <li key={id} className="flex items-center justify-between gap-5 border-b border-paper/15 py-4 md:py-5">
              <div className="min-w-0">
                <p className="flex items-center gap-3 font-display text-xl font-semibold tracking-tight md:text-2xl">
                  {t(`game.kit.${id}`)}
                  <span className="flex gap-1" role="img" aria-label={`${progress.kit[id]}/${KIT_PRICE.length}`}>
                    {KIT_PRICE.map((_, i) => (
                      <span key={i} className={`h-1.5 w-5 rounded-full transition-colors duration-500 ${i < progress.kit[id] ? "bg-[#ffb469]" : "bg-paper/20"}`} />
                    ))}
                  </span>
                </p>
                <p className="mt-1 text-[15px] text-paper-dim">{t(`game.kit.${id}.text`)}</p>
              </div>
              {price === null ? (
                <span className="shrink-0 px-4 text-[15px] font-medium text-[#ffb469]">{t("game.kit.max")}</span>
              ) : (
                <button type="button" className={`${enough ? "btn-primary" : "btn-ghost"} btn-sm shrink-0 tabular-nums disabled:opacity-45`} disabled={!enough} onClick={() => onBuy(id)}>
                  {t("game.kit.buy")} {price}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

export function AlbumPanel({ album, first, onClose }: { album: Progress["album"]; first: PlaceId; onClose: () => void }) {
  const { t } = useLanguage();
  // orașul ales stă primul
  const places = [first, ...PLACES.filter((p) => p !== first)];
  return (
    <Panel title={t("game.album.title")} text={t("game.album.text")} wide onClose={onClose}>
      {places.map((place) => {
        const scenes = shotsIn(place);
        return (
          <section key={place} className="mt-9">
            <h3 className="flex items-baseline gap-3 font-display text-2xl font-semibold tracking-tight md:text-3xl">
              {t(`game.place.${place}`)}
              <span className="font-sans text-[15px] font-medium tabular-nums tracking-normal text-paper-dim">
                {scenes.filter((s) => album[s.id]).length}/{scenes.length}
              </span>
            </h3>
            <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6 md:gap-3">
              {scenes.map(({ id, slug, light }) => {
                const still = album[id];
                const project = getProjectBySlug(slug);
                if (!still) {
                  return (
                    <li key={id} className="flex aspect-[3/2] flex-col justify-between rounded-lg border border-paper/15 p-2.5 text-xs text-mute md:text-[13px]">
                      {light === "night" ? <MoonIcon className="h-4 w-4" /> : <SunIcon className="h-4 w-4" />}
                      {t(`game.shot.${id}`)}
                    </li>
                  );
                }
                return (
                  <li key={id}>
                    <Link href={project ? projectPath(project) : "/portfolio"} className="group relative block aspect-[3/2] overflow-hidden rounded-lg bg-ink-3">
                      {/* eslint-disable-next-line @next/next/no-img-element -- poza e făcută în browser, nu e un fișier de optimizat */}
                      <img src={still.image} alt="" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-[var(--ease-expo)] group-hover:scale-[1.04]" />
                      <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-gradient-to-t from-ink/85 to-transparent px-2.5 pb-2 pt-8 text-xs md:text-[13px]">
                        <span className="min-w-0 truncate font-semibold">{t(`game.shot.${id}`)}</span>
                        <span className={`tabular-nums ${still.directed ? "text-[#ffb469]" : "text-paper-dim"}`}>{still.points}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </Panel>
  );
}

export function InstallPanel({ onClose }: { onClose: () => void }) {
  const { t } = useLanguage();
  return (
    <Panel title={t("game.install.title")} text={t("game.install.text")} onClose={onClose}>
      <ol className="mt-8 space-y-6 text-lg">
        {[ShareIcon, AddIcon].map((Icon, i) => (
          <li key={i} className="flex items-center gap-5">
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-paper text-ink">
              <Icon className="h-7 w-7" />
            </span>
            <span className="leading-snug">
              <Rich text={t(`game.install.${i + 1}`)} emClassName="font-semibold" />
            </span>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
