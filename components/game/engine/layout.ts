import { DEG, clamp, fbm, noise, smooth } from "./math";

// Planul insulei. De sus, orașul e obiectivul cu ochiul din logo (vezi components/site/LensBackdrop.tsx): pupila roșie în
// mijloc, irisul, conturul ochiului (canalul), inelele care se răresc spre margine și gradațiile inelului de zoom pe mal.
// Unitatea e metrul; x = est, z = sud, y = în sus. Unghiurile se măsoară de la est, invers acelor de ceasornic.

// 415.864 = raza inelului cu gradații din LensBackdrop; la noi e malul insulei
export const SHORE = 300;
const K = SHORE / 415.864;
export const RINGS = Array.from({ length: 12 }, (_, i) => 30 * 1.27 ** i * K);
export const PUPIL = RINGS[0]; // 21.6
export const IRIS = RINGS[3]; // 44.3
export const ROAD_IN = RINGS[6]; // 90.8, tăiat de canal
export const ROAD_MID = RINGS[8]; // 146
export const ROAD_CAR = RINGS[9]; // 186, drumul pe care merge SUV-ul
export const ROAD_OUT = RINGS[10]; // 236

export const EYE_W = 236 * K; // jumătate din lățimea ochiului
export const EYE_H = 99 * K; // jumătate din înălțimea lui
export const CANAL = 5.6; // jumătate din lățimea canalului
export const CANAL_AXIS = 8.5; // aceeași, pe canalul care leagă colțurile ochiului de lac
export const WATER_Y = -3.2;

export const polar = (deg: number, r: number) => ({ x: r * Math.cos(deg * DEG), z: -r * Math.sin(deg * DEG) });
export const angleOf = (x: number, z: number) => Math.atan2(-z, x) / DEG;

export const eyeZ = (x: number) => EYE_H * (1 - (x / EYE_W) ** 2);
export const inEye = (x: number, z: number, margin = 0) => Math.abs(x) < EYE_W && Math.abs(z) < eyeZ(x) - margin;

// Distanța până la marginea apei din canale (negativă = în apă)
export function canalEdge(x: number, z: number) {
  const ax = Math.abs(x);
  const az = Math.abs(z);
  let d = 1e9;
  if (ax < EYE_W + 8) {
    const slope = (2 * EYE_H * ax) / (EYE_W * EYE_W);
    d = Math.abs(az - eyeZ(ax)) / Math.sqrt(1 + slope * slope) - CANAL;
  }
  if (ax > EYE_W - 6) d = Math.min(d, az - axisHalf(x));
  return d;
}
// Canalul dintre ochi și lac; în America, spre apus, se deschide într-un golf (peste el e podul roșu)
export const BAY = 52;
export const axisHalf = (x: number) => CANAL_AXIS + (place === "west" && x < -192 ? BAY * smooth(192, 240, -x) : 0);

const bell = (u: number) => Math.exp(-u * u);

// Cascada: malul de stâncă privește spre sud-vest, ca să prindă soarele
export const FALL_FACE = 232; // direcția în care curge apa
const fallN = polar(FALL_FACE, 1);

// Relieful: muntele cu pârtia în nord, dealul cu cascada în nord-vest, dunele din canion în est; restul e plat
function heightCluj(x: number, z: number) {
  const r = Math.hypot(x, z);
  if (r < 190 || r > SHORE) return 0;
  const a = angleOf(x, z);
  const edge = 1 - smooth(280, 299.5, r);
  let h = 0;
  if (a > 38 && a < 126) {
    const tent = (c: number, w: number) => Math.max(0, 1 - Math.abs(a - c) / w) ** 0.92;
    const peaks = Math.max(tent(86, 27), 0.72 * tent(66, 20), 0.58 * tent(106, 17));
    const rise = Math.pow(smooth(196, 275, r), 1.18);
    const piste = bell((a - 73.5) / 4.6);
    const ridged = 1 - Math.abs(2 * fbm(x * 0.045 + 7, z * 0.045, 4) - 1);
    h = peaks * rise * (84 + (ridged - 0.78) * 40 * (1 - piste) * (0.35 + 0.65 * rise));
    const s = polar(83, 243);
    const d = Math.hypot(x - s.x, z - s.z);
    if (d < 24) h += (SKI_DECK - h) * (1 - smooth(11, 23, d));
  }
  if (a > 98 && a < 168) {
    const w = polar(128, 238);
    const dx = x - w.x;
    const dz = z - w.z;
    const front = dx * fallN.x + dz * fallN.z;
    const side = Math.abs(dx * fallN.z - dz * fallN.x);
    let f = 25 * bell((a - 129) / 19) * smooth(206, 246, r) * (0.8 + 0.4 * noise(x * 0.05, z * 0.05));
    const near = 1 - smooth(20, 40, side);
    const high = 25 + noise(x * 0.12, z * 0.12) * 3;
    f += ((front > 0 ? f * smooth(16, 40, front) * 0.6 + 1.2 : high) - f) * near * (1 - smooth(24, 46, Math.abs(front)));
    const cliff = smooth(2.2, -2.2, front) * near * (1 - smooth(14, 40, -front));
    f = Math.max(f, high * cliff);
    h = Math.max(h, f);
  }
  return Math.max(0, h * edge);
}
export const SKI_DECK = 45; // înălțimea terasei de pe pârtie

const bump = (x: number, z: number, cx: number, cz: number, radius: number) => 1 - smooth(0.25, 1, Math.hypot(x - cx, z - cz) / radius);

// Londra: câmpie, cu două coline verzi; prin cea din nord trece metroul
export const TUNNEL_HILL = { deg: 96 };
export const VIADUCT = 262; // raza viaductului
function heightLondon(x: number, z: number) {
  const r = Math.hypot(x, z);
  if (r < 194 || r > SHORE) return 0;
  const a = polar(TUNNEL_HILL.deg, 250);
  const b = polar(-136, 244);
  const h = 22 * bump(x, z, a.x, a.z, 56) + 8 * bump(x, z, b.x, b.z, 40);
  return h * (1 - smooth(280, 298, r));
}

// America: dune peste tot, capetele podului roșu și dealul cu literele
export const LETTER_HILL = { ...polar(-134, 250), h: 34 };
export const HEADLANDS = [{ x: -232, z: -112 }, { x: -232, z: 112 }];
export const DECK_Y = 17; // tablierul podului roșu
function heightWest(x: number, z: number) {
  const r = Math.hypot(x, z);
  if (r < 192 || r > SHORE) return 0;
  const edge = 1 - smooth(280, 299, r);
  let h = 4.6 * smooth(194, 216, r) * Math.pow(fbm(x * 0.02 + 9, z * 0.02, 3), 1.4) * edge;
  for (const c of [SPOTS.route, SPOTS.pool]) h += (1.2 - h) * (1 - smooth(27, 40, Math.hypot(x - c.x, z - c.z))); // loc drept pentru decoruri
  for (const c of HEADLANDS) h = Math.max(h, (DECK_Y - 0.4) * (1 - smooth(0.42, 1, Math.hypot(x - c.x, z - c.z) / 38)));
  const l = LETTER_HILL;
  h = Math.max(h, l.h * Math.pow(bump(x, z, l.x, l.z, 54), 0.9) * edge);
  return h;
}

// ---------------- locul în care se zboară acum
export type PlaceId = "cluj" | "london" | "west";
const HEIGHT: Record<PlaceId, (x: number, z: number) => number> = { cluj: heightCluj, london: heightLondon, west: heightWest };
export let place: PlaceId = "cluj";
export function setPlace(id: PlaceId) {
  place = id;
}
export const groundHeight = (x: number, z: number) => HEIGHT[place](x, z);

// Podurile: cocoașa drumului peste canal (s = distanța de-a lungul drumului față de mijlocul canalului)
export const BRIDGE_RISE = 3.4;
export const bridgeHeight = (s: number, reach: number) => BRIDGE_RISE * (1 - smooth(0, reach, Math.abs(s)));

// Harta desenată pe pământ acoperă un pătrat cu latura asta, centrat pe insulă
export const MAP_SIZE = 640;
export const toMap = (v: number, px: number) => (v / MAP_SIZE + 0.5) * px;

// Unde sunt scenele de pe marginea insulei (unghi, rază). Cele din oraș își au locul în fișierele lor.
export const SPOTS = {
  // Cluj
  rooftop: polar(174, 216), // aproape de capătul bulevardului, ca prima țintă să fie drept în față
  waterfall: polar(128, 238),
  ski: polar(83, 243),
  block: polar(38, 232),
  fire: polar(12, 238),
  redroom: polar(-13, 236),
  chair: polar(-38, 232),
  club: polar(-64, 226),
  truck: polar(-103, 222),
  garden: polar(-146, 214),
  // Londra
  track: polar(-27, 240),
  ministry: polar(-66, 228),
  arrival: polar(-101, 224),
  skates: polar(138, 226),
  // America
  canyon: polar(17, 246),
  route: polar(-38, 232),
  pool: polar(-92, 228),
} as const;

// Scenele din interiorul orașului (Cluj)
export const IN_TOWN = {
  interview: { x: 43, z: -43 }, // piața de lângă biserică
  dinner: { x: 116, z: 21 }, // grădina restaurantului, pe bulevardul de est
  opening: polar(-128, 118),
  terrace: polar(50, 122),
  hoodie: polar(152, 122),
} as const;

// Soarele apune la capătul bulevardului, spre vest
export const SUN_AZIMUTH = 180.0;
export const sunDirection = (elevationDeg: number) => {
  const e = elevationDeg * DEG;
  const a = SUN_AZIMUTH * DEG;
  return { x: Math.cos(e) * Math.cos(a), y: Math.sin(e), z: -Math.cos(e) * Math.sin(a) };
};

export const isRoad = (x: number, z: number, margin = 0) => {
  const r = Math.hypot(x, z);
  if (Math.abs(r - ROAD_CAR) < 6.5 + margin || Math.abs(r - ROAD_MID) < 4.5 + margin || Math.abs(r - ROAD_IN) < 4.5 + margin) return true;
  if (Math.abs(r - ROAD_OUT) < 1.6 + margin) return true;
  if (r > 283 - margin) return true;
  for (const deg of AVENUES[place]) {
    const p = polar(deg, 1);
    const along = x * p.x + z * p.z;
    if (along > EYE_H && Math.abs(x * p.z - z * p.x) < 4 + margin) return true;
  }
  return false;
};
// Străzile radiale din afara ochiului
export const AVENUES: Record<PlaceId, number[]> = {
  cluj: [90, 60, 25, -26, -52, -90, -122, 146, 110, -160, 52, 0],
  london: [90, 60, 30, -8, -50, -84, -120, 118, 154, -156],
  west: [90, 50, -20, -62, -116, 140, -154],
};
export const clampToIsland = (x: number, z: number, r: number) => {
  const d = Math.hypot(x, z);
  const k = d > r ? r / d : 1;
  return { x: x * k, z: z * k };
};
export { clamp };
