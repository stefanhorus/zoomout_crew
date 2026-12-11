"use client";

import Link from "next/link";
import { Reveal } from "@/components/motion/Reveal";
import { SplitReveal } from "@/components/motion/SplitReveal";
import { CallToAction } from "@/components/site/CallToAction";
import { PageHeader } from "@/components/site/PageHeader";
import { useLanguage } from "@/contexts/LanguageContext";
import { withBasePath } from "@/lib/base-path";

const STATS = [1, 2, 3, 4];
const EXPERIENCE = [1, 2, 3, 4];
const SKILLS = [1, 2, 3];
const EDUCATION = [1, 2, 3, 4];

export default function Founder() {
  const { t } = useLanguage();

  return (
    <>
      <PageHeader kicker={t("me.kicker")} title={t("me.title")} intro={t("me.intro")}>
        <Reveal delay={0.45}>
          <div className="mt-10 flex flex-wrap gap-4">
            <a href={withBasePath("/cv/CV_Corcan_Stefan-Horus.pdf")} download className="btn-primary">
              {t("me.cv")} ↓
            </a>
            <a href="https://github.com/stefanhorus" target="_blank" rel="noopener noreferrer" className="btn-ghost">
              {t("me.github")} ↗
            </a>
          </div>
        </Reveal>
      </PageHeader>

      {/* Cifre */}
      <section className="container-site">
        <div className="grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
          {STATS.map((n, index) => (
            <Reveal key={n} delay={index * 0.08} className="h-full">
              <div className="flex h-full flex-col justify-between gap-6 bg-ink p-8">
                <span className="display-md tabular-nums">{t(`me.stat${n}.value`)}</span>
                <span className="text-mute">{t(`me.stat${n}.label`)}</span>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Povestea */}
      <section className="container-site py-28 md:py-40">
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <p className="kicker">{t("me.storyKicker")}</p>
            <h2 className="display-lg mt-5">
              <SplitReveal text={t("me.storyTitle")} />
            </h2>
          </div>
          <div className="space-y-8 lg:col-span-6 lg:col-start-7 lg:pt-4">
            <Reveal>
              <p className="font-display text-[clamp(1.35rem,2.1vw,2rem)] font-medium leading-[1.3] tracking-[-0.02em]">{t("me.story1")}</p>
            </Reveal>
            <Reveal delay={0.1}>
              <p className="lead">{t("me.story2")}</p>
            </Reveal>
            <Reveal delay={0.2}>
              <p className="lead">{t("me.story3")}</p>
            </Reveal>
          </div>
        </div>
      </section>

      {/* Experiență */}
      <section className="container-site pb-28 md:pb-40">
        <div className="mb-14 md:mb-20">
          <p className="kicker">{t("me.expKicker")}</p>
          <h2 className="display-lg mt-5">
            <SplitReveal text={t("me.expTitle")} />
          </h2>
        </div>
        <div className="divide-y divide-line border-y border-line">
          {EXPERIENCE.map((n) => (
            <Reveal key={n}>
              <div className="grid gap-4 py-10 md:grid-cols-12 md:gap-8">
                <p className="kicker tabular-nums md:col-span-3">{t(`me.exp${n}.date`)}</p>
                <div className="md:col-span-4">
                  <h3 className="display-sm">{t(`me.exp${n}.role`)}</h3>
                  <p className="mt-2 text-mute">{t(`me.exp${n}.org`)}</p>
                </div>
                <p className="lead md:col-span-5">{t(`me.exp${n}.desc`)}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Ce aduc */}
      <section className="container-site pb-28 md:pb-40">
        <div className="mb-14 md:mb-20">
          <p className="kicker">{t("me.skillsKicker")}</p>
          <h2 className="display-lg mt-5 max-w-[16ch]">
            <SplitReveal text={t("me.skillsTitle")} />
          </h2>
        </div>
        <div className="grid gap-px overflow-hidden rounded-2xl border border-line bg-line md:grid-cols-3">
          {SKILLS.map((n, index) => (
            <Reveal key={n} delay={index * 0.1} className="h-full">
              <div className="flex h-full flex-col gap-10 bg-ink p-8 md:p-12">
                <span className="font-display text-sm font-semibold tabular-nums text-rec">{String(n).padStart(2, "0")}</span>
                <div>
                  <h3 className="display-sm">{t(`me.skill${n}.title`)}</h3>
                  <p className="lead mt-4">{t(`me.skill${n}.desc`)}</p>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Studii */}
      <section className="container-site pb-16">
        <p className="kicker">{t("me.eduKicker")}</p>
        <ul className="mt-8 space-y-4">
          {EDUCATION.map((n, index) => (
            <Reveal key={n} delay={index * 0.06}>
              <li className="lead border-b border-line pb-4">{t(`me.edu${n}`)}</li>
            </Reveal>
          ))}
        </ul>
        <div className="mt-12">
          <Link href="/portfolio" className="link-line text-paper">
            {t("common.allProjects")} →
          </Link>
        </div>
      </section>

      <CallToAction />
    </>
  );
}
