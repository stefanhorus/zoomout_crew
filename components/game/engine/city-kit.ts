import { Builder, Lamps, type Look } from "./builder";
import { Solids } from "./collide";
import type { Painter } from "./ground";
import { EYE_W, ROAD_IN, canalEdge, inEye } from "./layout";
import type { Rng } from "./math";

// Piese comune celor trei orașe

export interface Tree {
  x: number;
  y: number;
  z: number;
  size: number;
  kind: "fir" | "leaf" | "palm" | "cactus";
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
  paints: Array<(p: Painter) => void>; // ce pictează scenele pe pământ
  glows: Array<{ x: number; z: number; r: number; color: string; inner: number }>; // lumina lor de seară
}


// Cu ce lucrează cei care ridică un oraș
export interface Site extends City {
  r: Rng;
  free: (x: number, z: number, radius: number) => boolean; // locurile scenelor rămân libere
  taken: Array<[number, number, number]>;
}

export const FLAT = ["#6a645e", "#5b5650", "#77716a", "#4f4b48"];
export const STEEL = ["#4c5560", "#3f4852", "#5a6068", "#39424c"];

// Inelul uriaș de la capătul bulevardului: prin el se vede apusul, iar drona poate zbura prin el. În Cluj e un obiectiv,
// la Londra roata, în America o arcadă de stâncă.
export const BIG_LENS = { x: -161, y: 18.5, z: 0, inner: 12.4, outer: 16.6, depth: 8 };

export function roofDetails(b: Builder, x: number, z: number, w: number, d: number, h: number, r: Rng, lamps: Lamps) {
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


// Parcelele din centru, de o parte și de alta a bulevardului: `core` = cât de aproape e de mijlocul cartierului de afaceri
export interface Lot {
  x: number;
  z: number;
  w: number;
  d: number;
  core: number;
  row: number;
  col: number;
}
export function forEachLot({ r, free }: Site, build: (lot: Lot) => void) {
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
          if (!free(x, z, 4)) return;
          let w = lot - r.range(0.7, 2);
          let d = 13.2 - r.range(0.7, 2);
          if (!clear(x, z, w, d)) {
            w *= 0.72;
            d *= 0.72;
            if (!clear(x, z, w, d)) return;
          }
          build({ x, z, w, d, row, col, core: Math.exp(-(((ax - 108) / 27) ** 2)) * [1, 0.86, 0.6, 0.45][row] });
        });
      }
    }
  }
}

// Un inel în plan vertical, cu axa pe X (fețele, interiorul, exteriorul), din `seg` bucăți; `radius` poate varia pe tur
export function hoop(b: Builder, c: { x: number; y: number; z: number }, x0: number, x1: number, inner: (i: number) => number, outer: (i: number) => number, seg: number, look: (i: number) => Look, dy = 0) {
  const at = (i: number, r: number, x: number): [number, number, number] => {
    const a = ((i % seg) / seg) * Math.PI * 2;
    return [c.x + x, c.y + dy + Math.sin(a) * r, c.z + Math.cos(a) * r];
  };
  for (let i = 0; i < seg; i++) {
    const j = (i + 1) % seg;
    const l = look(i);
    const [ri, rj, si, sj] = [inner(i), inner(j), outer(i), outer(j)];
    b.quad(at(i, si, x0), at(i, si, x1), at(j, sj, x1), at(j, sj, x0), l);
    b.quad(at(i, ri, x0), at(j, rj, x0), at(j, rj, x1), at(i, ri, x1), l);
    b.quad(at(i, ri, x1), at(i, si, x1), at(j, sj, x1), at(j, rj, x1), l);
    b.quad(at(i, ri, x0), at(j, rj, x0), at(j, sj, x0), at(i, si, x0), l);
  }
}

// Litere din cuburi, pentru firme și reclame. Fața e spre +X și textul se citește din față, de la stânga la dreapta.
const FONT: Record<string, string> = {
  A: "01110 10001 11111 10001 10001", B: "11110 10001 11110 10001 11110", C: "01111 10000 10000 10000 01111", D: "11110 10001 10001 10001 11110",
  E: "11111 10000 11110 10000 11111", F: "11111 10000 11110 10000 10000", G: "01111 10000 10011 10001 01111", H: "10001 10001 11111 10001 10001",
  I: "01110 00100 00100 00100 01110", K: "10010 10100 11000 10100 10010", L: "10000 10000 10000 10000 11111", M: "10001 11011 10101 10001 10001",
  N: "10001 11001 10101 10011 10001", O: "01110 10001 10001 10001 01110", P: "11110 10001 11110 10000 10000", R: "11110 10001 11110 10010 10001",
  S: "01111 10000 01110 00001 11110", T: "11111 00100 00100 00100 00100", U: "10001 10001 10001 10001 01110", V: "10001 10001 10001 01010 00100",
  W: "10001 10001 10101 11011 10001", Y: "10001 01010 00100 00100 00100", Z: "11111 00010 00100 01000 11111",
  "0": "01110 10001 10001 10001 01110", "1": "00100 01100 00100 00100 01110", "2": "11110 00001 01110 10000 11111", "3": "11110 00001 00110 00001 11110", "6": "01110 10000 11110 10001 01110",
  "9": "01110 10001 01111 00001 01110",
};
export function sign(b: Builder, text: string, at: [number, number, number], cell: number, look: Look, depth = cell * 0.5) {
  const pitch = cell * 6;
  const [x, y, z] = at;
  [...text].forEach((ch, i) => {
    const left = z + ((text.length - 1) / 2 - i) * pitch + cell * 2;
    (FONT[ch] ?? "").split(" ").forEach((row, j) => {
      // pătratele alăturate dintr-un rând devin o singură bară
      for (const run of row.matchAll(/1+/g)) {
        const n = run[0].length;
        b.box(x, y + (4 - j) * cell, left - (run.index + (n - 1) / 2) * cell, depth, cell * 1.02, cell * (n - 0.06), look);
      }
    });
  });
}
