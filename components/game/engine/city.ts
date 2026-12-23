import { Builder, GLASS, LIGHT, Lamps, NIGHT_LIGHT, WINDOWS, type Look } from "./builder";
import { Solids } from "./collide";
import {
  AVENUES, CANAL, CANAL_AXIS, EYE_H, EYE_W, IRIS, PUPIL, ROAD_CAR, ROAD_IN, ROAD_MID, ROAD_OUT, SHORE, SPOTS, WATER_Y,
  bridgeHeight, canalEdge, eyeZ, groundHeight, inEye, isRoad, polar,
} from "./layout";
import { DEG, TAU, fbm, noise, rng, type Rng } from "./math";

// Orașul: centrul din interiorul ochiului (blocuri și turnuri), cartierele de case din jur, canalul cu poduri,
// promenada cu pontoanele-gradații și copacii. Scenele de filmat sunt în scenes.ts.

export interface Tree {
  x: number;
  y: number;
  z: number;
  size: number;
  kind: "fir" | "leaf";
  tint: number;
}
export interface Footprint {
  x: number;
  z: number;
  w: number;
  d: number;
  turn: number;
}
export interface City {
  builder: Builder;
  lamps: Lamps;
  solids: Solids;
  trees: Tree[];
  footprints: Footprint[];
}

const PLASTER = ["#e6dbc9", "#dccfb8", "#efe6d6", "#d3c3aa", "#e2c6a2", "#cabca8", "#e8d8bc"];
const HOUSE = ["#efe4d0", "#e6cda4", "#dadccb", "#dcc9b4", "#e3b592", "#c7d2d0", "#f0e8d8", "#dfc297"];
const ROOF = ["#a85a3f", "#96503a", "#b56a4a", "#874d3d", "#ab6145", "#7a564a"];
const FLAT = ["#6a645e", "#5b5650", "#77716a", "#4f4b48"];
const STEEL = ["#4c5560", "#3f4852", "#5a6068", "#39424c"];

export function buildCity(): City {
  const b = new Builder();
  const lamps = new Lamps();
  const solids = new Solids();
  const trees: Tree[] = [];
  const footprints: Footprint[] = [];
  const r = rng(360);
  const taken: Array<[number, number, number]> = []; // locuri ocupate: x, z, rază

  // Locurile scenelor rămân libere
  const keep: Array<[number, number, number]> = [
    [SPOTS.rooftop.x, SPOTS.rooftop.z, 27],
    [SPOTS.waterfall.x - 9, SPOTS.waterfall.z + 13, 37],
    [SPOTS.ski.x, SPOTS.ski.z, 46],
    [SPOTS.canyon.x, SPOTS.canyon.z, 40],
    [SPOTS.track.x, SPOTS.track.z, 47],
    [SPOTS.club.x, SPOTS.club.z, 36],
    [SPOTS.truck.x, SPOTS.truck.z, 33],
    [SPOTS.garden.x, SPOTS.garden.z, 40],
  ];
  const free = (x: number, z: number, radius: number) =>
    keep.every(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) > kr + radius) && taken.every(([tx, tz, tr]) => Math.hypot(x - tx, z - tz) > tr + radius);

  embankment(b, lamps);
  bridges(b, lamps, solids);
  pupil(b, lamps, solids);
  church(b, lamps, solids, footprints);
  downtown(b, lamps, solids, footprints, r);
  bigLens(b, lamps, solids);
  houses(b, lamps, solids, footprints, r, free, taken);
  promenade(b, lamps);
  streetLamps(b, lamps);
  markings(b);
  scatterTrees(trees, r, free, solids);
  return { builder: b, lamps, solids, trees, footprints };
}

const STONE: Look = { c: "#a89c8a", top: "#c3b8a5" };

// Un mal de piatră de-a lungul unei linii (stânga = partea cu apa)
function kerb(b: Builder, line: Array<[number, number]>, width = 1.3) {
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, az] = line[i];
    const [bx, bz] = line[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 0.01) continue;
    const nx = -(bz - az) / len;
    const nz = (bx - ax) / len;
    const w = width / 2;
    const pts: Array<[number, number]> = [
      [ax + nx * w, az + nz * w],
      [bx + nx * w, bz + nz * w],
      [bx - nx * w, bz - nz * w],
      [ax - nx * w, az - nz * w],
    ];
    b.prism(pts, WATER_Y - 1, 0.42, STONE);
  }
}

// Marginea canalului: conturul ochiului, plus canalul care duce la lac prin colțuri
export function canalLines() {
  const outer: Array<[number, number]> = [];
  const inner: Array<[number, number]> = [];
  const N = 150;
  for (let i = 0; i <= N; i++) {
    const x = -EYE_W + (2 * EYE_W * i) / N;
    const slope = (-2 * EYE_H * x) / (EYE_W * EYE_W);
    const len = Math.hypot(1, slope);
    const nx = -slope / len;
    const nz = 1 / len;
    const z = eyeZ(x);
    const o: [number, number] = [x + nx * CANAL, z + nz * CANAL];
    const n: [number, number] = [x - nx * CANAL, z - nz * CANAL];
    if (o[1] > CANAL_AXIS) outer.push(o);
    if (n[1] > 0) inner.push(n);
  }
  const last = outer[outer.length - 1];
  const first = outer[0];
  const tail: Array<[number, number]> = [];
  for (let x = last[0] + 3; x <= SHORE; x += 6) tail.push([x, CANAL_AXIS]);
  tail.push([SHORE, CANAL_AXIS]);
  const head: Array<[number, number]> = [];
  for (let x = first[0] - 3; x >= -SHORE; x -= 6) head.unshift([x, CANAL_AXIS]);
  head.unshift([-SHORE, CANAL_AXIS]);
  return { outer: [...head, ...outer, ...tail], inner };
}

function embankment(b: Builder, lamps: Lamps) {
  const { outer, inner } = canalLines();
  for (const side of [1, -1]) {
    const flip = (line: Array<[number, number]>) => line.map(([x, z]): [number, number] => [x, z * side]);
    kerb(b, side > 0 ? flip(outer) : flip(outer).reverse());
    kerb(b, side > 0 ? flip(inner) : flip(inner).reverse());
    // Luminile roșii care desenează ochiul
    let walked = 0;
    for (const line of [outer, inner]) {
      for (let i = 1; i < line.length; i++) {
        const [x, z] = line[i];
        walked += Math.hypot(x - line[i - 1][0], z - line[i - 1][1]);
        if (walked < 6.4 || Math.abs(x) > EYE_W + 4) continue;
        walked = 0;
        lamps.add(x, 1.1, z * side, "#ff4a2b", 0.85, 1.15, 3);
      }
    }
  }
}

function bridges(b: Builder, lamps: Lamps, solids: Solids) {
  // drum circular peste canal: caut unde îl taie
  const cross = (radius: number, width: number) => {
    for (let deg = 0; deg < 360; deg += 0.25) {
      const p = polar(deg, radius);
      const q = polar(deg + 0.25, radius);
      const mid = polar(deg + 0.125, radius);
      const ax = Math.abs(mid.x);
      const f = (v: { x: number; z: number }) => (ax > EYE_W ? v.z : Math.abs(v.z) - eyeZ(v.x));
      if (Math.sign(f(p)) !== Math.sign(f(q))) span(b, lamps, mid.x, mid.z, -(deg + 0.125) * DEG + Math.PI / 2, width, ax > EYE_W ? 27 : 19, solids);
    }
  };
  cross(ROAD_IN, 8);
  cross(ROAD_MID, 8);
  cross(ROAD_CAR, 12);
  cross(ROAD_OUT, 4);
  // bulevardul nord-sud
  for (const s of [1, -1]) span(b, lamps, 0, s * EYE_H, Math.PI / 2, 8, 19, solids);
}

// Un pod cocoșat; `turn` = direcția drumului
function span(b: Builder, lamps: Lamps, x: number, z: number, turn: number, width: number, reach: number, solids: Solids) {
  const N = 14;
  b.at(x, 0, z, () => {
    const w = width / 2;
    for (let i = 0; i < N; i++) {
      const s0 = -reach + (2 * reach * i) / N;
      const s1 = -reach + (2 * reach * (i + 1)) / N;
      const y0 = bridgeHeight(s0, reach) + 0.12;
      const y1 = bridgeHeight(s1, reach) + 0.12;
      b.quad([s0, y0, w], [s1, y1, w], [s1, y1, -w], [s0, y0, -w], { c: "#5a585d" });
      b.quad([s0, y0 - 0.9, -w], [s1, y1 - 0.9, -w], [s1, y1 - 0.9, w], [s0, y0 - 0.9, w], { c: "#8f8474", dark: 0.5 });
      for (const side of [1, -1]) {
        const e = side * (w + 0.35);
        const f = side * (w - 0.15);
        const wall: Array<[number, number, number]> = side > 0
          ? [[s0, y0 - 0.9, e], [s1, y1 - 0.9, e], [s1, y1 + 1, e], [s0, y0 + 1, e]]
          : [[s1, y1 - 0.9, e], [s0, y0 - 0.9, e], [s0, y0 + 1, e], [s1, y1 + 1, e]];
        b.quad(wall[0], wall[1], wall[2], wall[3], { c: "#b5a893" });
        const top: Array<[number, number, number]> = side > 0
          ? [[s0, y0 + 1, e], [s1, y1 + 1, e], [s1, y1 + 1, f], [s0, y0 + 1, f]]
          : [[s0, y0 + 1, f], [s1, y1 + 1, f], [s1, y1 + 1, e], [s0, y0 + 1, e]];
        b.quad(top[0], top[1], top[2], top[3], { c: "#cfc4b0" });
        const inner: Array<[number, number, number]> = side > 0
          ? [[s1, y1, f], [s0, y0, f], [s0, y0 + 1, f], [s1, y1 + 1, f]]
          : [[s0, y0, f], [s1, y1, f], [s1, y1 + 1, f], [s0, y0 + 1, f]];
        b.quad(inner[0], inner[1], inner[2], inner[3], { c: "#a3967f", dark: 0.2 });
      }
    }
    // umerii podului, până la mal
    for (const s of [1, -1]) b.box(s * (reach - 5), -0.5, 0, 10, 0.62, width + 0.6, { c: "#a3967f", top: "#5a585d" });
  }, turn);
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  for (const s of [-0.62, 0, 0.62]) {
    for (const side of [1, -1]) {
      const lx = s * reach;
      const lz = side * (width / 2 + 0.2);
      const y = bridgeHeight(lx, reach) + 1.1;
      const px = x + lx * cos + lz * sin;
      const pz = z - lx * sin + lz * cos;
      b.box(px, y, pz, 0.22, 2.2, 0.22, { c: "#2b2b30" });
      lamps.add(px, y + 2.5, pz, "#ffb163", 1.3, 1.5);
    }
  }
  solids.box(x, z, reach * 0.9, width, 1.6, turn, 1.2);
}

// Pupila: piața rotundă cu cupola roșie (punctul REC) și lamelele diafragmei desenate de alei
function pupil(b: Builder, lamps: Lamps, solids: Solids) {
  b.cyl(0, 0, 0, PUPIL - 1.5, 0.5, { c: "#5d2a22", top: "#7a2d20" }, 48);
  b.cyl(0, 0.5, 0, 14.5, 0.55, { c: "#3a1a17", top: "#53211a" }, 48);
  b.cyl(0, 1.05, 0, 10.6, 0.9, { c: "#c9bda9", top: "#d8ccb8" }, 40);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU - Math.PI / 2;
    b.at(Math.cos(a) * 17.8, 0.5, Math.sin(a) * 17.8, () => b.box(0, 0, 0, 0.7, 1.7, 0.7, { c: "#ff4a2b", kind: LIGHT, power: 1.6 }), -a);
  }
  for (let i = 0; i < 42; i++) {
    const a = (i / 42) * TAU;
    lamps.add(Math.cos(a) * (PUPIL - 1.8), 0.9, Math.sin(a) * (PUPIL - 1.8), "#ff4a2b", 0.8, 1.2, 3);
  }
  solids.cylinder(0, 0, 9.2, 10.4);
}

// Biserica Sf. Mihail, simplificată: nava cu acoperiș înalt și turnul din nord
function church(b: Builder, lamps: Lamps, solids: Solids, prints: Footprint[]) {
  const x = 61;
  const z = -25;
  const stone: Look = { c: "#b9ab95", kind: 0 };
  b.at(x, 0, z, () => {
    b.at(0, 0, 0, () => b.gable(11, 10.5, 25, 10.5, stone, { c: "#7b3f2e" }, 0.45), Math.PI / 2);
    // contraforturi și ferestre înalte
    for (let i = 0; i < 6; i++) {
      for (const s of [1, -1]) {
        b.box(-10.4 + i * 4.2, 0, s * 6, 0.9, 9, 1.2, { c: "#a59883" }, 0.75);
        if (i < 5) b.box(-8.3 + i * 4.2, 2.6, s * 5.52, 1.1, 5.6, 0.12, { c: "#ffb35c", kind: NIGHT_LIGHT, power: 0.9 });
      }
    }
    // absida
    b.cyl(12.5, 0, 0, 4.6, 9.4, stone, 8);
    b.at(0, 9.4, 0, () => b.cyl(12.5, 0, 0, 5, 6.5, { c: "#7b3f2e" }, 8, 0));
    // turnul
    b.at(-6, 0, -9.4, () => {
      b.box(0, 0, 0, 7.4, 30, 7.4, stone);
      b.box(0, 30, 0, 8.2, 0.9, 8.2, { c: "#cbbda6" });
      for (const s of [1, -1]) {
        b.box(0, 21.5, s * 3.72, 1.7, 5.4, 0.1, { c: "#1b1a1d" });
        b.box(s * 3.72, 21.5, 0, 0.1, 5.4, 1.7, { c: "#1b1a1d" });
        for (const q of [1, -1]) b.box(s * 3.5, 30.9, q * 3.5, 0.9, 4.6, 0.9, { c: "#cbbda6" }, 0.1);
      }
      b.cyl(0, 30.9, 0, 3.7, 20, { c: "#42564e" }, 8, 0, Math.PI / 8);
      b.box(0, 50.6, 0, 0.16, 2.6, 0.16, { c: "#d9c27c" });
      b.box(0, 51.8, 0, 1.1, 0.16, 0.16, { c: "#d9c27c" });
    });
  });
  solids.box(x, z, 30, 12, 16);
  solids.box(x - 6, z - 9.4, 8, 8, 46);
  prints.push({ x, z, w: 32, d: 13, turn: 0 }, { x: x - 6, z: z - 9.4, w: 8, d: 8, turn: 0 });
  lamps.add(x - 6, 53.6, z - 9.4, "#ff4a2b", 1.6, 1.6, 2);
  for (const [lx, lz] of [[-14, 9], [0, 9], [13, 9], [-14, -8]]) lamps.add(x + lx, 1.4, z + lz, "#ffc681", 1.6, 1.1);
}

function roofDetails(b: Builder, x: number, z: number, w: number, d: number, h: number, r: Rng, lamps: Lamps) {
  // parapet și aparatele de pe acoperiș
  const rim: Look = { c: "#8c8479" };
  b.box(x, h, z + d / 2 - 0.18, w, 0.75, 0.36, rim);
  b.box(x, h, z - d / 2 + 0.18, w, 0.75, 0.36, rim);
  b.box(x + w / 2 - 0.18, h, z, 0.36, 0.75, d, rim);
  b.box(x - w / 2 + 0.18, h, z, 0.36, 0.75, d, rim);
  b.box(x + r.range(-w * 0.2, w * 0.2), h, z + r.range(-d * 0.2, d * 0.2), r.range(2.6, 4.6), r.range(1.8, 3), r.range(2.4, 4), { c: r.pick(FLAT), top: "#8d877e" });
  for (let i = r.int(1, 4); i > 0; i--) b.box(x + r.range(-w * 0.36, w * 0.36), h, z + r.range(-d * 0.36, d * 0.36), 1.3, r.range(0.7, 1.2), 1, { c: "#a39c92" });
  if (h > 38) {
    b.box(x, h, z, 0.24, 7.5, 0.24, { c: "#3a3a40" });
    lamps.add(x, h + 7.7, z, "#ff4a2b", 1.7, 1.8, 2);
  }
}

function downtown(b: Builder, lamps: Lamps, solids: Solids, prints: Footprint[], r: Rng) {
  const lot = 12.9;
  const rows = [15, 28.2, 41.4, 54.6];
  const clear = (x: number, z: number, w: number, d: number) => {
    for (const cx of [-w / 2, w / 2]) {
      for (const cz of [-d / 2, d / 2]) {
        if (canalEdge(x + cx, z + cz) < 2.4 || !inEye(x + cx, z + cz)) return false;
        if (Math.abs(Math.hypot(x + cx, z + cz) - ROAD_IN) < 6) return false;
      }
    }
    return true;
  };
  for (const sx of [1, -1]) {
    for (let col = 0; col < 9; col++) {
      const ax = 58 + col * lot + Math.floor(col / 3) * 5.4; // o stradă la fiecare trei clădiri
      if (ax > (sx < 0 ? 134 : EYE_W - 14)) break;
      for (const sz of [1, -1]) {
        rows.forEach((az, row) => {
          const x = ax * sx;
          const z = az * sz;
          if (sx > 0 && sz < 0 && ax < 82) return; // locul bisericii
          let w = lot - r.range(0.7, 2);
          let d = 13.2 - r.range(0.7, 2);
          if (!clear(x, z, w, d)) {
            w *= 0.72;
            d *= 0.72;
            if (!clear(x, z, w, d)) return;
          }
          const core = Math.exp(-(((ax - 108) / 27) ** 2)) * [1, 0.86, 0.6, 0.45][row];
          let h = 11 + core * r.range(16, 40) + r.range(0, 8);
          if (core > 0.62 && r.chance(0.3)) h += 16;
          building(b, lamps, solids, prints, r, x, z, w, d, h, sz);
        });
      }
    }
    // casele vechi dintre iris și canal
    for (const sz of [1, -1]) {
      for (let ax = 11.5; ax < 50; ax += 9.6) {
        const x = ax * sx;
        const z = (eyeZ(ax) - CANAL - 7.4) * sz;
        const d = r.range(8.6, 10);
        const w = r.range(7.8, 9);
        const h = r.range(7, 11.5);
        if (Math.hypot(x, Math.abs(z) - d / 2) < IRIS + 6.4) continue;
        const rise = r.range(3.8, 5.2);
        b.at(x, 0, z, () => b.gable(w, h, d, rise, { c: r.pick(HOUSE), kind: WINDOWS, seed: r.next() }, { c: r.pick(ROOF) }, 0.5));
        solids.box(x, z, w + 0.8, d + 0.8, h + rise);
        prints.push({ x, z, w, d, turn: 0 });
      }
    }
  }
  // vitrinele de pe bulevard
  for (const sx of [1, -1]) for (let ax = 50; ax < 146; ax += 8.4) for (const sz of [1, -1]) lamps.add(ax * sx, 4.6, 8 * sz, "#ffb163", 1.1, 1.1);
}

function building(b: Builder, lamps: Lamps, solids: Solids, prints: Footprint[], r: Rng, x: number, z: number, w: number, d: number, h: number, sz: number) {
  const seed = r.next();
  prints.push({ x, z, w, d, turn: 0 });
  if (h < 18 && r.chance(0.7)) {
    const rise = r.range(3.4, 4.8);
    b.at(x, 0, z, () => b.gable(w, h * 0.78, d, rise, { c: r.pick(PLASTER), kind: WINDOWS, seed }, { c: r.pick(ROOF) }));
    solids.box(x, z, w, d, h * 0.78 + rise);
    return;
  }
  solids.box(x, z, w, d, h);
  const style = h > 34 ? r.pick(["glass", "glass", "round", "slab"]) : r.pick(["glass", "slab", "slab", "brick"]);
  if (style === "round") {
    const rad = Math.min(w, d) / 2;
    const c = r.pick(STEEL);
    b.cyl(x, 0, z, rad, 4, { c: "#2a2e34", kind: GLASS, seed: seed + 3 }, 20);
    b.cyl(x, 4, z, rad - 0.3, h - 4, { c, top: r.pick(FLAT), kind: GLASS, seed }, 20);
    for (let y = 11; y < h - 4; y += 10.5) b.cyl(x, y, z, rad + 0.15, 0.6, { c: "#cfc6b8" }, 20);
    b.cyl(x, h, z, rad * 0.72, 3.2, { c, top: r.pick(FLAT), kind: GLASS, seed: seed + 1 }, 16);
    b.box(x, h + 3.2, z, 0.26, 9, 0.26, { c: "#3a3a40" });
    lamps.add(x, h + 12.4, z, "#ff4a2b", 1.7, 1.8, 2);
    return;
  }
  if (style === "glass") {
    b.box(x, 0, z, w, 4.4, d, { c: "#2a2e34", kind: GLASS, seed: seed + 3 });
    b.box(x, 4.4, z, w - 0.8, h - 4.4, d - 0.8, { c: r.pick(STEEL), top: r.pick(FLAT), kind: GLASS, seed });
    // muchiile deschise la culoare dau linie turnului
    for (const cx of [-1, 1]) for (const cz of [-1, 1]) b.box(x + cx * (w / 2 - 0.45), 0, z + cz * (d / 2 - 0.45), 0.55, h + 0.8, 0.55, { c: "#cdc4b6" });
    if (h > 38 && r.chance(0.7)) {
      const hh = h * 0.17;
      b.box(x, h, z, w * 0.64, hh, d * 0.64, { c: r.pick(STEEL), top: r.pick(FLAT), kind: GLASS, seed: seed + 1 });
      solids.box(x, z, w * 0.64, d * 0.64, h + hh);
      roofDetails(b, x, z, w * 0.64, d * 0.64, h + hh, r, lamps);
    } else roofDetails(b, x, z, w - 0.8, d - 0.8, h, r, lamps);
    return;
  }
  const c = style === "brick" ? r.pick(["#a86f52", "#9a6650", "#b57d5c"]) : r.pick(PLASTER);
  b.box(x, 0, z, w, h, d, { c, top: r.pick(FLAT), kind: WINDOWS, seed });
  b.box(x, 3.4, z, w + 0.5, 0.35, d + 0.5, { c: "#cdc1ad" });
  if (h > 16 && r.chance(0.65)) {
    const at = r.pick([-w * 0.24, w * 0.24]);
    for (let y = 6.5; y < h - 3; y += 3.2) b.box(x + at, y, z - sz * (d / 2 + 0.5), w * 0.32, 1, 1.1, { c: "#d6cbb8", dark: 0.05 });
  }
  roofDetails(b, x, z, w, d, h, r, lamps);
}

// Obiectivul uriaș de la capătul bulevardului: prin el se vede apusul, iar drona poate zbura prin inel
export const BIG_LENS = { x: -161, y: 18.5, z: 0, inner: 12.4, outer: 16.6, depth: 8 };
function bigLens(b: Builder, lamps: Lamps, solids: Solids) {
  const l = BIG_LENS;
  const seg = 60;
  const at = (i: number, r: number, x: number): [number, number, number] => {
    const a = (i / seg) * TAU;
    return [l.x + x, l.y + Math.sin(a) * r, l.z + Math.cos(a) * r];
  };
  const band = (x0: number, x1: number, r: number, look: Look, inside = false, every = 1) => {
    for (let i = 0; i < seg; i++) {
      if (every > 1 && i % every) continue;
      const q = [at(i, r, x0), at(i, r, x1), at(i + 1, r, x1), at(i + 1, r, x0)] as const;
      if (inside) b.quad(q[0], q[3], q[2], q[1], look);
      else b.quad(q[0], q[1], q[2], q[3], look);
    }
  };
  const face = (x: number, r0: number, r1: number, look: Look, dir: number) => {
    for (let i = 0; i < seg; i++) {
      const q = [at(i, r0, x), at(i, r1, x), at(i + 1, r1, x), at(i + 1, r0, x)] as const;
      if (dir < 0) b.quad(q[0], q[3], q[2], q[1], look);
      else b.quad(q[0], q[1], q[2], q[3], look);
    }
  };
  const h = l.depth / 2;
  const ink: Look = { c: "#26262b" };
  band(-h, h, l.outer - 0.5, ink);
  // inelul cu striații
  for (const [x0, x1] of [[-h + 0.8, -h + 3], [h - 3, h - 0.8]]) {
    band(x0, x1, l.outer, { c: "#34343a" }, false, 2);
    face(x0, l.outer - 0.5, l.outer, { c: "#2c2c31" }, -1);
    face(x1, l.outer - 0.5, l.outer, { c: "#2c2c31" }, 1);
  }
  band(-h, h, l.inner, { c: "#1d1d21", dark: 0.2 }, true);
  for (const s of [1, -1]) {
    face(h * s, l.inner, l.outer - 0.5, ink, s);
    face((h + 0.05) * s, l.inner + 0.05, l.inner + 0.32, { c: "#ff4a2b", kind: LIGHT, power: 1.5 }, s);
    face((h + 0.05) * s, l.outer - 1.15, l.outer - 0.95, { c: "#f2eee6" }, s);
    for (let i = 0; i < seg; i += 3) {
      const long = i % 15 === 0;
      const a = ((i + 0.5) / seg) * TAU;
      const r0 = l.outer - (long ? 2.6 : 1.9);
      const mid = (r0 + l.outer - 1.25) / 2;
      b.at(l.x + (h + 0.06) * s, l.y + Math.sin(a) * mid, l.z + Math.cos(a) * mid, () => b.rotate("x", -a + Math.PI / 2, () => b.box(0, -(l.outer - 1.25 - r0) / 2, 0, 0.08, l.outer - 1.25 - r0, long ? 0.34 : 0.2, { c: long ? "#ff4a2b" : "#f2eee6" })));
    }
  }
  b.box(l.x, WATER_Y - 1, 0, 9, 6.6, 11, { c: "#8f8474", top: "#b8ac98" });
  b.box(l.x, WATER_Y - 1, 0, 11, 5, 13, { c: "#a3967f", top: "#c3b8a5" });
  for (const s of [1, -1]) lamps.add(l.x + 6, 1.2, 5.4 * s, "#ff6a3a", 2.2, 1.3);
  solids.box(l.x, 0, 9, 11, 2.4);
  solids.hoops.push({ x: l.x, y: l.y, z: l.z, turn: 0, inner: l.inner, outer: l.outer, depth: l.depth });
}

function houses(
  b: Builder, lamps: Lamps, solids: Solids, prints: Footprint[], r: Rng,
  free: (x: number, z: number, radius: number) => boolean, taken: Array<[number, number, number]>
) {
  const rows: Array<[number, number]> = [[102.5, 1], [133, -1], [158.5, 1], [172.6, -1]];
  for (const [radius, side] of rows) {
    const step = 13.4 / radius / DEG;
    for (let deg = 0; deg < 360; deg += step * r.range(0.96, 1.16)) {
      const p = polar(deg, radius + r.range(-1, 1));
      if (canalEdge(p.x, p.z) < 11 || Math.abs(p.z) < eyeZ(p.x) + 14 || isRoad(p.x, p.z, 4.5) || !free(p.x, p.z, 7)) continue;
      if (r.chance(0.13)) continue;
      const w = r.range(7.4, 9.6);
      const d = r.range(8.4, 11);
      const h = r.chance(0.3) ? 7.2 : r.range(4.2, 5.4);
      const rise = r.range(3.1, 4.4);
      const turn = deg * DEG + (side > 0 ? Math.PI / 2 : -Math.PI / 2) + r.range(-0.05, 0.05);
      const seed = r.next();
      const wall: Look = { c: r.pick(HOUSE), kind: WINDOWS, seed };
      const roof: Look = { c: r.pick(ROOF) };
      b.at(p.x, 0, p.z, () => {
        b.gable(w, h, d, rise, wall, roof, 0.55);
        b.box(w * 0.22, h + rise * 0.35, d * r.range(-0.25, 0.25), 0.9, rise * 0.9, 0.9, { c: "#8f6a57" });
        if (r.chance(0.35)) b.at(w * 0.5 + 1.6, 0, 0, () => b.gable(4, 3, 5.6, 1.8, { c: wall.c }, roof, 0.3));
      }, turn);
      solids.box(p.x, p.z, w + 0.6, d + 0.6, h + rise, turn);
      prints.push({ x: p.x, z: p.z, w, d, turn });
      taken.push([p.x, p.z, 6.5]);
      if (r.chance(0.5)) {
        const f = polar(deg, radius + (side > 0 ? -1 : 1) * (d / 2 + 1));
        lamps.add(f.x, 2.6, f.z, "#ffbe7c", 0.8, 0.9);
      }
    }
  }
}

// Malul: zidul insulei și pontoanele care, de sus, sunt gradațiile inelului de zoom (una la 3 grade, lungă la fiecare 15)
function promenade(b: Builder, lamps: Lamps) {
  const seg = 240;
  const ring = (rad: number, y0: number, y1: number, width: number, look: Look) => {
    for (let i = 0; i < seg; i++) {
      const a = polar((i / seg) * 360, rad);
      const c = polar(((i + 1) / seg) * 360, rad);
      const a2 = polar((i / seg) * 360, rad - width);
      const c2 = polar(((i + 1) / seg) * 360, rad - width);
      if (Math.abs(a.z) < CANAL_AXIS - 0.5) continue;
      b.prism([[a2.x, a2.z], [a.x, a.z], [c.x, c.z], [c2.x, c2.z]], y0, y1, look);
    }
  };
  ring(SHORE + 0.6, WATER_Y - 1, 0.5, 1.8, { c: "#6f675c", top: "#cfc4b1" });
  for (let i = 0; i < 120; i++) {
    const deg = i * 3;
    const p = polar(deg, SHORE);
    if (Math.abs(p.z) < 13) continue;
    const long = i % 5 === 0;
    const len = long ? 17 : 8;
    const mid = polar(deg, SHORE + len / 2 + 0.4);
    b.at(mid.x, 0, mid.z, () => {
      b.box(0, -0.45, 0, len, 0.35, long ? 1.9 : 1.3, { c: "#8a7a66", top: "#d9cdb8" });
      for (let k = 0; k < (long ? 3 : 2); k++) b.box(-len / 2 + 2 + k * 5.5, WATER_Y - 1, 0, 0.4, 3.2, 0.4, { c: "#4e463d" });
    }, deg * DEG);
    const n = long ? 4 : 2;
    for (let k = 0; k < n; k++) {
      const q = polar(deg, SHORE + 1.5 + (len - 1.6) * (k / (n - 1)));
      lamps.add(q.x, 0.5, q.z, "#f2eee6", 0.8, long ? 1.25 : 0.95, 3);
    }
  }
}

function streetLamps(b: Builder, lamps: Lamps) {
  const post = (x: number, z: number, h: number, color: string, power: number) => {
    const y = groundHeight(x, z);
    b.box(x, y, z, 0.2, h, 0.2, { c: "#2b2b30" });
    lamps.add(x, y + h + 0.15, z, color, 1.35, power);
  };
  const circle = (radius: number, gap: number, h: number, color: string, power: number, shift = 0) => {
    const n = Math.round((TAU * radius) / gap);
    for (let i = 0; i < n; i++) {
      const p = polar(((i + shift) / n) * 360, radius);
      if (canalEdge(p.x, p.z) < 1.5) continue;
      post(p.x, p.z, h, color, power);
    }
  };
  circle(IRIS + 3.4, 9.5, 4, "#ffb163", 1.5);
  circle(ROAD_IN + 5, 13, 5, "#ffae5e", 1.45);
  circle(ROAD_MID + 5, 14, 5, "#ffae5e", 1.45, 0.5);
  circle(ROAD_CAR + 7, 14, 6, "#ffb163", 1.7);
  circle(ROAD_CAR - 7, 14, 6, "#ffb163", 1.7, 0.5);
  circle(ROAD_OUT + 2.6, 15, 3.4, "#ffae5e", 1.1);
  for (const deg of AVENUES) {
    for (let rad = EYE_H + 16; rad < 280; rad += 15) {
      const p = polar(deg, rad);
      const n = polar(deg + 90, 5);
      const x = p.x + n.x;
      const z = p.z + n.z;
      if (canalEdge(x, z) < 3 || groundHeight(x, z) > 3) continue;
      post(x, z, 5, "#ffae5e", 1.3);
    }
  }
  // lamelele diafragmei: șapte alei luminate, de la pupilă la iris
  for (let i = 0; i < 7; i++) {
    const [from, to] = blade(i);
    for (let k = 1; k <= 5; k++) lamps.add(from.x + ((to.x - from.x) * k) / 5, 0.7, from.z + ((to.z - from.z) * k) / 5, "#f2dcc0", 0.62, 0.85, 3);
  }
}

// O latură a diafragmei, prelungită până la iris (ca în ApertureMotif)
export function blade(i: number) {
  const v = (k: number) => {
    const a = -Math.PI / 2 + (k * TAU) / 7;
    return { x: Math.cos(a) * PUPIL, z: Math.sin(a) * PUPIL };
  };
  const a = v(i);
  const c = v(i + 1);
  const len = Math.hypot(c.x - a.x, c.z - a.z);
  const ux = (c.x - a.x) / len;
  const uz = (c.z - a.z) / len;
  const along = ux * a.x + uz * a.z;
  const reach = -along + Math.sqrt(along * along - PUPIL * PUPIL + (IRIS - 1) ** 2);
  return [a, { x: a.x + ux * reach, z: a.z + uz * reach }] as const;
}

// Marcajele de pe asfalt, ca geometrie: harta pictată e prea neclară când zbori jos
function markings(b: Builder) {
  const white: Look = { c: "#efe9dc" };
  const y = 0.05;
  const arc = (rad: number, w: number, on: number, off: number) => {
    const n = Math.round((TAU * rad) / (on + off));
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * 360;
      const a1 = a0 + (360 / n) * (on / (on + off));
      const mid = polar((a0 + a1) / 2, rad);
      if (canalEdge(mid.x, mid.z) < 1.2 || (Math.abs(mid.z) < 27 && Math.abs(rad - ROAD_CAR) < 9)) continue;
      const p = polar(a0, rad - w / 2);
      const q = polar(a0, rad + w / 2);
      const s = polar(a1, rad + w / 2);
      const t = polar(a1, rad - w / 2);
      b.quad([p.x, y, p.z], [q.x, y, q.z], [s.x, y, s.z], [t.x, y, t.z], white);
    }
  };
  for (const [rad, half] of [[ROAD_CAR, 5], [ROAD_MID, 3.2], [ROAD_IN, 3.2]]) {
    arc(rad, 0.26, 3, 4.5);
    arc(rad + half, 0.16, 4, 0);
    arc(rad - half, 0.16, 4, 0);
  }
  for (let x = 50; x < EYE_W - 22; x += 7.5) for (const s of [1, -1]) b.quad([x * s - 1.5, y, 0.14], [x * s + 1.5, y, 0.14], [x * s + 1.5, y, -0.14], [x * s - 1.5, y, -0.14], white);
}

function scatterTrees(trees: Tree[], r: Rng, free: (x: number, z: number, radius: number) => boolean, solids: Solids) {
  const put = (x: number, z: number, kind: Tree["kind"], size: number) => {
    if (canalEdge(x, z) < 2.4 || isRoad(x, z, 1.2) || solids.topAt(x, z, 1.6) > groundHeight(x, z) + 2) return;
    trees.push({ x, y: groundHeight(x, z), z, size, kind, tint: r.next() });
  };
  // parcul din iris
  for (let i = 0; i < 150; i++) {
    const p = polar(r.range(0, 360), r.range(PUPIL + 4, IRIS - 3));
    let clear = true;
    for (let k = 0; k < 7; k++) {
      const [a, c] = blade(k);
      const len = Math.hypot(c.x - a.x, c.z - a.z);
      const s = ((p.x - a.x) * (c.x - a.x) + (p.z - a.z) * (c.z - a.z)) / (len * len);
      const d = Math.hypot(p.x - a.x - (c.x - a.x) * s, p.z - a.z - (c.z - a.z) * s);
      if (s > -0.05 && s < 1.05 && d < 2.6) clear = false;
    }
    if (clear && Math.abs(p.z) > 8.5) put(p.x, p.z, "leaf", r.range(0.7, 1.15));
  }
  // malurile canalului și bulevardul
  for (let ax = 52; ax < 158; ax += 7) for (const sx of [1, -1]) for (const sz of [1, -1]) put(ax * sx, 6.4 * sz, "leaf", r.range(0.62, 0.8));
  // pădurea de brad din nord-vest, tot mai rară spre margini
  for (let i = 0; i < 1500; i++) {
    const deg = 129 + (r.next() + r.next() + r.next() - 1.5) * 42;
    const p = polar(deg, r.range(194, 282));
    if (!free(p.x, p.z, -2)) continue;
    if (noise(p.x * 0.06, p.z * 0.06) < 0.3) continue;
    put(p.x, p.z, "fir", r.range(0.75, 1.7));
  }
  // poalele muntelui
  for (let i = 0; i < 620; i++) {
    const p = polar(r.range(56, 112), r.range(193, 262));
    const h = groundHeight(p.x, p.z);
    if (h > 26 || r.next() < h / 30 || !free(p.x, p.z, -6)) continue;
    put(p.x, p.z, "fir", r.range(0.7, 1.3));
  }
  // grădini și parcuri printre case
  for (let i = 0; i < 1700; i++) {
    const p = polar(r.range(0, 360), Math.sqrt(r.range(94 * 94, 281 * 281)));
    const rad = Math.hypot(p.x, p.z);
    if (Math.abs(p.z) < eyeZ(p.x) + 9 || !free(p.x, p.z, 1)) continue;
    if (fbm(p.x * 0.02 + 5, p.z * 0.02, 3) < 0.47) continue;
    put(p.x, p.z, r.chance(0.16) ? "fir" : "leaf", r.range(0.65, rad > 190 ? 1.35 : 1));
  }
}
