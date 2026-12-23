import type { PlaceId } from "./layout";

// Scenele de filmat. Fiecare e făcută după un proiect real din portofoliu (`slug` din lib/projects.ts). Numele lor sunt în
// contexts/gameCopy.ts, la `game.shot.<id>`. Fișierul e separat ca interfața să nu încarce motorul 3D.

export type Light = "sun" | "night" | "any"; // când arată cel mai bine
// Mișcarea de cameră cerută de regizor: orbită, apropiere, depărtare, ridicare, de sus, urmărire
export type Move = "orbit" | "push" | "pull" | "rise" | "top" | "follow";

// `moves` = mișcările care se potrivesc scenei; prima e cea din tura întâi, apoi se schimbă de la o tură la alta
export const SHOTS = [
  // Cluj
  { id: "rooftop", place: "cluj", slug: "transylvania-sunset", light: "sun", moves: ["orbit", "pull"] },
  { id: "waterfall", place: "cluj", slug: "haide-hai", light: "sun", moves: ["rise", "orbit"] },
  { id: "ski", place: "cluj", slug: "panoramic-360", light: "any", moves: ["pull", "orbit"] },
  { id: "car", place: "cluj", slug: "lepas", light: "sun", moves: ["follow", "orbit"] },
  { id: "ducks", place: "cluj", slug: "rotaract", light: "sun", moves: ["top"] },
  { id: "interview", place: "cluj", slug: "bacademia", light: "sun", moves: ["push", "rise"] },
  { id: "hoodie", place: "cluj", slug: "cjs-efort", light: "sun", moves: ["orbit", "pull", "rise"] },
  { id: "terrace", place: "cluj", slug: "multiverse", light: "any", moves: ["top", "orbit"] },
  { id: "dinner", place: "cluj", slug: "casa-numaa", light: "night", moves: ["push"] },
  { id: "opening", place: "cluj", slug: "big-belly", light: "night", moves: ["rise", "push"] },
  { id: "club", place: "cluj", slug: "plan-b", light: "night", moves: ["top", "push"] },
  { id: "block", place: "cluj", slug: "on-the-block", light: "night", moves: ["rise", "top"] },
  { id: "fire", place: "cluj", slug: "utopic", light: "night", moves: ["orbit", "top"] },
  { id: "redroom", place: "cluj", slug: "geosanu-prrizzaa", light: "night", moves: ["push", "pull"] },
  { id: "chair", place: "cluj", slug: "rone-damasc-adevar", light: "night", moves: ["push", "pull"] },
  { id: "truck", place: "cluj", slug: "welovepng", light: "night", moves: ["push", "pull"] },
  // Londra
  { id: "bike", place: "london", slug: "one-society", light: "sun", moves: ["follow", "rise"] },
  { id: "bus", place: "london", slug: "one-society", light: "any", moves: ["follow", "rise"] },
  { id: "track", place: "london", slug: "one-society", light: "sun", moves: ["follow", "orbit"] },
  { id: "skates", place: "london", slug: "one-society", light: "night", moves: ["orbit", "top"] },
  { id: "train", place: "london", slug: "one-society", light: "night", moves: ["follow", "rise"] },
  { id: "arrival", place: "london", slug: "ministry-of-sound", light: "night", moves: ["push", "rise"] },
  { id: "ministry", place: "london", slug: "ministry-of-sound", light: "night", moves: ["top", "push"] },
  // America
  { id: "bridge", place: "west", slug: "wild-west-tour", light: "sun", moves: ["follow", "rise"] },
  { id: "canyon", place: "west", slug: "wild-west-tour", light: "sun", moves: ["pull", "orbit"] },
  { id: "route", place: "west", slug: "wild-west-tour", light: "sun", moves: ["push", "orbit"] },
  { id: "boat", place: "west", slug: "wild-west-tour", light: "sun", moves: ["follow", "top"] },
  { id: "jetski", place: "west", slug: "wild-west-tour", light: "any", moves: ["follow", "orbit"] },
  { id: "road", place: "west", slug: "wild-west-tour", light: "any", moves: ["follow", "rise"] },
  { id: "pool", place: "west", slug: "wild-west-tour", light: "night", moves: ["top", "orbit"] },
  { id: "vegas", place: "west", slug: "wild-west-tour", light: "night", moves: ["push", "pull"] },
] as const satisfies ReadonlyArray<{ id: string; place: PlaceId; slug: string; light: Light; moves: readonly Move[] }>;

export type ShotId = (typeof SHOTS)[number]["id"];
export const shotInfo = (id: ShotId) => SHOTS.find((s) => s.id === id)!;
export const shotsIn = (place: PlaceId) => SHOTS.filter((s) => s.place === place);
export const PLACES: PlaceId[] = ["cluj", "london", "west"];
export const LIST_SIZE = 8; // câte cadre are cel mult o tură

export interface Order {
  id: ShotId;
  move: Move;
}

// Prima tură la Cluj: opt scene care se leagă bine una de alta. Celelalte locuri au toate scenele pe listă.
const FIRST: ShotId[] = ["rooftop", "waterfall", "ski", "hoodie", "block", "club", "truck", "opening"];
// Scena din fața decolării
export const OPENING: Record<PlaceId, ShotId> = { cluj: "rooftop", london: "bike", west: "bridge" };

// Lista unei ture: scena din fața decolării, apoi cele pe care jucătorul nu le are încă în album, apoi restul, la
// întâmplare. Cadrele de zi și cele de noapte sunt amestecate, ca apusul să conteze.
export function shotList(place: PlaceId, owned: ReadonlySet<string>, random: () => number = Math.random): Order[] {
  const all = shotsIn(place);
  const fresh = !all.some((s) => owned.has(s.id));
  const move = (s: (typeof SHOTS)[number]): Move => s.moves[fresh ? 0 : Math.floor(random() * s.moves.length)];
  let ids: ShotId[];
  if (all.length <= LIST_SIZE) ids = all.map((s) => s.id);
  else if (fresh) ids = FIRST;
  else {
    const rest = all
      .filter((s) => s.id !== OPENING[place])
      .map((s) => ({ s, k: random() + (owned.has(s.id) ? 0.75 : 0) }))
      .sort((a, b) => a.k - b.k)
      .map(({ s }) => s);
    const night = rest.filter((s) => s.light === "night");
    const day = rest.filter((s) => s.light !== "night");
    ids = [OPENING[place]];
    while (ids.length < LIST_SIZE && (night.length || day.length)) {
      const [first, second] = ids.length % 2 ? [day, night] : [night, day];
      ids.push((first.length ? first : second).shift()!.id);
    }
  }
  // în ordinea din SHOTS: întâi cele de zi
  return all.filter((s) => ids.includes(s.id)).map((s) => ({ id: s.id, move: move(s) }));
}
