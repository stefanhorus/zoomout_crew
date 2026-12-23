import { PLACES, SHOTS, type ShotId } from "./shots";
import type { PlaceId } from "./layout";

// Ce ține minte jocul între ture: recordurile, bugetul, echipamentul și albumul. Totul stă în telefonul / browserul
// jucătorului; nimic nu pleacă pe internet.

const KEY = "zc_game_v2";
const OLD_BEST = "zc_golden_hour_best"; // recordul din prima versiune (doar Cluj)

export const KIT = ["battery", "motors", "lens", "gimbal"] as const;
export type KitId = (typeof KIT)[number];
export const KIT_PRICE = [40, 90, 180]; // cât costă fiecare treaptă
export type Kit = Record<KitId, number>;

export interface Still {
  points: number;
  image: string; // poză mică, ca adresă de imagine
  directed: boolean; // cu mișcarea cerută de regizor
}
export interface Progress {
  best: Record<PlaceId, number>;
  budget: number;
  kit: Kit;
  album: Partial<Record<ShotId, Still>>;
  runs: number;
}

const blank = (): Progress => ({ best: { cluj: 0, london: 0, west: 0 }, budget: 0, kit: { battery: 0, motors: 0, lens: 0, gimbal: 0 }, album: {}, runs: 0 });
const whole = (v: unknown, max = 1e9) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0);

export function readProgress(): Progress {
  const p = blank();
  try {
    p.best.cluj = whole(Number(localStorage.getItem(OLD_BEST)));
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Progress> | null;
    if (!saved || typeof saved !== "object") return p;
    for (const place of PLACES) p.best[place] = Math.max(p.best[place], whole(saved.best?.[place]));
    for (const k of KIT) p.kit[k] = whole(saved.kit?.[k], KIT_PRICE.length);
    p.budget = whole(saved.budget);
    p.runs = whole(saved.runs);
    for (const { id } of SHOTS) {
      const s = saved.album?.[id];
      if (s && typeof s.image === "string" && s.image.startsWith("data:image/")) p.album[id] = { points: whole(s.points), image: s.image, directed: Boolean(s.directed) };
    }
  } catch {}
  return p;
}
export function writeProgress(p: Progress) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
    return true;
  } catch {
    return false; // memorie plină sau mod privat: jocul merge mai departe fără salvare
  }
}
export const nextPrice = (kit: Kit, id: KitId): number | null => KIT_PRICE[kit[id]] ?? null;
export function buy(p: Progress, id: KitId): Progress | null {
  const price = nextPrice(p.kit, id);
  if (price === null || price > p.budget) return null;
  return { ...p, budget: p.budget - price, kit: { ...p.kit, [id]: p.kit[id] + 1 } };
}
// Bugetul câștigat într-o tură
export const earned = (score: number) => Math.round(score / 100);
