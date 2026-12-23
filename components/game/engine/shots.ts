// Scenele de filmat: fiecare e făcută după un proiect real din portofoliu (slug-ul din lib/projects.ts).
// Numele lor sunt în contexts/gameCopy.ts, la `game.shot.<id>`. Fișierul e separat ca interfața să nu încarce motorul 3D.

export const SHOTS = [
  { id: "rooftop", slug: "transylvania-sunset", light: "sun" },
  { id: "waterfall", slug: "haide-hai", light: "sun" },
  { id: "ski", slug: "panoramic-360", light: "any" },
  { id: "canyon", slug: "wild-west-tour", light: "sun" },
  { id: "car", slug: "lepas", light: "sun" },
  { id: "track", slug: "one-society", light: "night" },
  { id: "club", slug: "plan-b", light: "night" },
  { id: "truck", slug: "welovepng", light: "night" },
] as const;

export type ShotId = (typeof SHOTS)[number]["id"];
export type Light = "sun" | "night" | "any"; // când arată cel mai bine
export const shotInfo = (id: ShotId) => SHOTS.find((s) => s.id === id)!;

export const BEST_KEY = "zc_golden_hour_best";
export function readBest() {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0; // fără localStorage (mod privat) recordul ține doar cât e pagina deschisă
  }
}
