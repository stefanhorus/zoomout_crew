import { GLASS, LIGHT, NIGHT_LIGHT, WINDOWS, type Builder, type Look } from "./builder";
import { BIG_LENS, FLAT, forEachLot, hoop, roofDetails, sign, type Site } from "./city-kit";
import { CANAL, DECK_Y, IRIS, LETTER_HILL, PUPIL, ROAD_CAR, WATER_Y, canalEdge, eyeZ, groundHeight, isRoad, polar } from "./layout";
import { DEG, TAU, fbm, noise } from "./math";

// America, pe urmele turului Wild West: bulevardul e Strip-ul din Las Vegas, inelul de la capăt o arcadă de stâncă, iar
// spre apus e golful cu podul roșu

const NEON = ["#ff3f8e", "#ffb02e", "#35d6ff", "#ff5a2b", "#a970ff", "#3fe08a"];
const STUCCO = ["#e9cfa9", "#dfb48c", "#f0dfc4", "#d99f7e", "#cfc0a4", "#e6b9a4"];
const WOOD = ["#a9714b", "#8f5e40", "#c08a5c", "#d8c4a2", "#7fa09a", "#c96f4e"];
const ROCK = ["#c26a42", "#d98d5c", "#a9573a", "#e3a56f", "#b8603c", "#8f4c34"];

export function buildWest(site: Site) {
  strip(site);
  ranches(site);
  rockArch(site);
  redBridge(site);
  letters(site);
  site.solids.cylinder(SPHERE.x, SPHERE.z, SPHERE.r + 0.4, SPHERE.y + SPHERE.r);
}

// Sfera uriașă de leduri de pe Strip: ochiul de pe ea e făcut în scenes-west.ts
export const SPHERE = { x: 63, z: -27, r: 13.6, y: 13 };

// Un fir de neon pe conturul acoperișului
function trim(b: Builder, x: number, y: number, z: number, w: number, d: number, look: Look) {
  for (const s of [1, -1]) {
    b.box(x, y, z + (s * d) / 2, w, 0.3, 0.26, look);
    b.box(x + (s * w) / 2, y, z, 0.26, 0.3, d, look);
  }
}

function strip(site: Site) {
  const { builder: b, lamps, solids, footprints, r } = site;
  let big = 0;
  forEachLot(site, (l) => {
    if (Math.hypot(l.x - SPHERE.x, l.z - SPHERE.z) < SPHERE.r + 8.5 || (l.z < 0 && l.x > 0 && l.x < 92 && l.row < 2)) return; // piața sferei
    const { x, z, w, d } = l;
    const neon = r.pick(NEON);
    const other = r.pick(NEON);
    const seed = r.next();
    footprints.push({ x, z, w, d, turn: 0 });
    const front = -Math.sign(z); // fața dinspre bulevard
    if (l.row === 0 && l.core > 0.5 && big < 5 && r.chance(0.6)) {
      big++;
      if (big === 2) {
        // piramida neagră, cu raza din vârf
        b.box(x, 0, z, w + 1, 21, d + 1, { c: "#23262c", kind: GLASS, seed }, 0.02);
        b.box(x, 19.4, z, 1.6, 1.8, 1.6, { c: "#fff2d8", kind: NIGHT_LIGHT, power: 4 }, 0.1);
        for (const cx of [1, -1]) for (const cz of [1, -1]) b.bar([x + (cx * (w + 1)) / 2, 0.2, z + (cz * (d + 1)) / 2], [x, 20.8, z], 0.16, { c: neon, kind: NIGHT_LIGHT, power: 1.8 }, 4);
        solids.box(x, z, w, d, 9);
        solids.box(x, z, w * 0.5, d * 0.5, 17);
        return;
      }
    }
    const h = 12 + l.core * r.range(16, 38) + r.range(0, 7);
    const glass = r.pick(["#7a5a34", "#4b5f78", "#6b4a6e", "#8a6b3e", "#3f6a72"]);
    b.box(x, 0, z, w, 5, d, { c: "#3a2f36", kind: GLASS, seed: seed + 2 });
    b.box(x, 5, z, w - 0.6, h - 5, d - 0.6, { c: h > 24 ? glass : r.pick(STUCCO), top: r.pick(FLAT), kind: h > 24 ? GLASS : WINDOWS, seed });
    // neon pe muchii și pe cornișă
    for (const cx of [-1, 1]) b.box(x + cx * (w / 2 - 0.25), 5, z + front * (d / 2 - 0.25), 0.36, h - 4.4, 0.36, { c: neon, kind: NIGHT_LIGHT, power: 1.9 });
    trim(b, x, h, z, w - 0.2, d - 0.2, { c: other, kind: NIGHT_LIGHT, power: 1.6 });
    b.box(x, 5, z + front * (d / 2 + 0.1), w + 0.4, 0.5, 0.4, { c: other, kind: NIGHT_LIGHT, power: 1.8 });
    if (l.row === 0) {
      // copertina cu becuri și reclama verticală
      b.box(x, 3.4, z + front * (d / 2 + 1.1), w * 0.7, 0.5, 2.2, { c: "#f2e3c8" });
      b.box(x, 3.32, z + front * (d / 2 + 1.1), w * 0.66, 0.08, 2, { c: "#ffd48a", kind: LIGHT, power: 1.5 });
      const px = x + (seed - 0.5) * w * 0.7;
      b.box(px, 0, z + front * (d / 2 + 2.3), 0.5, 13, 0.5, { c: "#3a3a40" });
      b.box(px, 6.4, z + front * (d / 2 + 2.3), 3.2, 6.2, 0.6, { c: "#241c2a" });
      b.box(px, 6.8, z + front * (d / 2 + 2.3), 2.6, 1.5, 0.74, { c: neon, kind: LIGHT, power: 1.1 });
      b.box(px, 8.8, z + front * (d / 2 + 2.3), 2.6, 1.5, 0.74, { c: other, kind: LIGHT, power: 1 });
      b.cyl(px, 12.6, z + front * (d / 2 + 2.3), 1.1, 0.5, { c: "#ffd48a", kind: LIGHT, power: 1.6 }, 12);
      lamps.add(px, 7, z + front * (d / 2 + 3), neon, 3, 1.5);
    }
    solids.box(x, z, w, d, h);
    if (h > 24) roofDetails(b, x, z, w - 0.6, d - 0.6, h, r, lamps);
  });
  // turnul subțire cu nava în vârf
  const t = { x: 141, z: 13 };
  if (canalEdge(t.x, t.z) > 4) {
    b.cyl(t.x, 0, t.z, 2.6, 72, { c: "#e6ddd0" }, 14, 0.55);
    b.cyl(t.x, 70, t.z, 3, 3.4, { c: "#e6ddd0" }, 18, 2.3);
    b.cyl(t.x, 73.4, t.z, 6.9, 3, { c: "#33404c", kind: GLASS, seed: 0.4 }, 18, 0.92);
    b.cyl(t.x, 76.4, t.z, 6.4, 1, { c: "#ff3f8e", kind: NIGHT_LIGHT, power: 1.6 }, 18, 0.7);
    b.box(t.x, 77, t.z, 0.6, 15, 0.6, { c: "#e6ddd0" }, 0.2);
    lamps.add(t.x, 92.4, t.z, "#ff4a2b", 2, 2, 2);
    solids.cylinder(t.x, t.z, 2.7, 70);
    solids.cylinder(t.x, t.z, 7, 78);
  }
  // motelurile joase de lângă iris
  for (const sx of [1, -1]) {
    for (const sz of [1, -1]) {
      for (let ax = 14; ax < 50; ax += 14.5) {
        const x = ax * sx;
        const z = (eyeZ(ax) - CANAL - 6.4) * sz;
        if (Math.hypot(x, Math.abs(z) - 4) < IRIS + 6.4 || Math.hypot(x - SPHERE.x, z - SPHERE.z) < SPHERE.r + 9) continue;
        const c = r.pick(STUCCO);
        b.box(x, 0, z, 12.6, 6.2, 7.6, { c, top: "#b9a58c", kind: WINDOWS, seed: r.next() });
        b.box(x, 3.1, z - sz * 4.4, 12.8, 0.3, 1.6, { c: "#f0e2c8" });
        b.box(x, 6.2, z, 13, 0.4, 8, { c: "#e6d8c0", top: "#b9a58c" });
        trim(b, x, 6.6, z, 13.2, 8.2, { c: r.pick(NEON), kind: NIGHT_LIGHT, power: 1.6 });
        solids.box(x, z, 13, 8, 6.6);
        footprints.push({ x, z, w: 12.6, d: 7.6, turn: 0 });
      }
    }
  }
  for (const sx of [1, -1]) for (let ax = 50; ax < 146; ax += 7) for (const sz of [1, -1]) lamps.add(ax * sx, 3.8, 8.6 * sz, r.pick(NEON), 1.5, 0.6);
}

// Case joase de lemn, rare, cu turnuri de apă și mori de vânt
function ranches({ builder: b, lamps, solids, footprints, r, free, taken }: Site) {
  for (const [radius, side] of [[103, 1], [132, -1], [159.5, 1], [172, -1]] as const) {
    const step = 17.5 / radius / DEG;
    for (let deg = 0; deg < 360; deg += step * r.range(0.95, 1.25)) {
      const p = polar(deg, radius);
      if (canalEdge(p.x, p.z) < 12 || Math.abs(p.z) < eyeZ(p.x) + 14 || isRoad(p.x, p.z, 5) || !free(p.x, p.z, 7) || r.chance(0.3)) continue;
      const turn = deg * DEG + (side > 0 ? Math.PI / 2 : -Math.PI / 2);
      const pick = r.next();
      const seed = r.next();
      if (pick < 0.12) {
        // turn de apă
        b.at(p.x, 0, p.z, () => {
          for (const sx of [1, -1]) for (const sz of [1, -1]) b.bar([sx * 2, 0, sz * 2], [sx * 1.3, 8.4, sz * 1.3], 0.16, { c: "#6d5644" }, 5);
          b.cyl(0, 8.3, 0, 2.5, 4, { c: "#c08a5c" }, 14);
          b.cyl(0, 12.3, 0, 2.8, 1.8, { c: "#8b8f8f" }, 14, 0);
        });
        solids.cylinder(p.x, p.z, 2.8, 14);
      } else if (pick < 0.24) {
        // moară de vânt
        b.at(p.x, 0, p.z, () => {
          for (const sx of [1, -1]) for (const sz of [1, -1]) b.bar([sx * 1.5, 0, sz * 1.5], [0, 10, 0], 0.1, { c: "#8b8f8f" }, 4);
          for (let i = 0; i < 10; i++) b.at(0, 10, 0.5, () => b.rotate("z", (i / 10) * TAU, () => b.box(0, 0.5, 0, 0.62, 2, 0.08, { c: "#dfe0da" })));
          b.box(0, 9.6, -1.4, 0.1, 1.2, 1.8, { c: "#c96f4e" });
        }, turn);
        solids.cylinder(p.x, p.z, 1.4, 12);
      } else {
        const w = r.range(8.4, 10);
        const d = r.range(10, 13.5);
        const c = r.pick(WOOD);
        b.at(p.x, 0, p.z, () => {
          b.gable(w, 3.7, d, r.range(2, 2.8), { c, kind: WINDOWS, seed }, { c: r.pick(["#7a4a38", "#8b8f8f", "#5e4a40"]) }, 0.7);
          // veranda
          b.box(0, 0, d / 2 + 1.3, w, 0.4, 2.6, { c: "#b98d63" });
          b.box(0, 3.2, d / 2 + 1.4, w + 0.4, 0.24, 2.9, { c: "#8f5e40" });
          for (const x of [-w / 2 + 0.3, w / 2 - 0.3]) b.box(x, 0.4, d / 2 + 2.4, 0.22, 2.9, 0.22, { c: "#f0e2c8" });
        }, turn);
        solids.box(p.x, p.z, w + 1, d + 1, 6.4, turn);
        footprints.push({ x: p.x, z: p.z, w, d, turn });
        const f = polar(deg, radius - side * (d / 2 + 2));
        lamps.add(f.x, 2.8, f.z, "#ffbe7c", 0.9, 1);
      }
      taken.push([p.x, p.z, 7]);
    }
  }
}

// Arcada de stâncă de la capătul Strip-ului: prin ea se vede apusul
function rockArch({ builder: b, lamps, solids }: Site) {
  const l = BIG_LENS;
  const seg = 34;
  const n = (i: number, k: number) => noise((i % seg) * 0.8 + k * 9, k * 3.7);
  // cinci felii, ca straturile stâncii să se vadă
  for (let s = 0; s < 5; s++) {
    const x0 = -4.4 + s * 1.76 + (s ? (n(s, 5) - 0.5) * 0.5 : 0);
    hoop(b, l, x0, x0 + 1.86, (i) => 12.6 + n(i, s) * 0.9, (i) => 15.2 + n(i, s + 11) * 3.4 - Math.abs(s - 2) * 0.5, seg, (i) => ({ c: ROCK[(Math.floor((Math.sin((i / seg) * TAU) + 1) * 4.4 + n(i, s) * 0.9) + 6) % ROCK.length] }));
  }
  for (const s of [1, -1]) for (let k = 0; k < 4; k++) b.cyl(l.x + (k - 1.5) * 2.2, WATER_Y - 1, s * (9.6 + (k % 2) * 1.6), 3.2 - (k % 2) * 0.6, 7 + (k % 3) * 1.6, { c: ROCK[k], top: ROCK[3] }, 7, 0.76, k);
  b.box(l.x, WATER_Y - 1, 0, 9, 6.4, 12, { c: ROCK[2], top: "#d9a06f" }, 0.94);
  for (const s of [1, -1]) lamps.add(l.x + 6, 1.6, s * 5.4, "#ff8a3a", 2.4, 1.4);
  solids.box(l.x, 0, 9, 12, 2.4);
  solids.hoops.push({ x: l.x, y: l.y, z: l.z, turn: 0, inner: l.inner, outer: l.outer + 0.6, depth: 8.6 });
}

// Podul roșu de peste golf (Golden Gate, din turul Wild West)
export const RED_BRIDGE = { x: -232, tower: 41, end: 100, top: 62 };
function redBridge({ builder: b, lamps, solids }: Site) {
  const { x, tower, end, top } = RED_BRIDGE;
  const red: Look = { c: "#c9482f" };
  const y = DECK_Y;
  b.at(x, 0, 0, () => {
    b.box(0, y - 1.7, 0, 8.4, 1.5, end * 2, { c: "#a93b27", top: "#56535a" });
    for (const s of [1, -1]) {
      b.box(s * 4.1, y - 0.2, 0, 0.3, 1.2, end * 2, red);
      // grinzile de sub tablier
      for (let z = -end; z < end; z += 5) {
        b.bar([s * 4, y - 1.6, z], [s * 4, y - 4, z + 2.5], 0.16, red, 4);
        b.bar([s * 4, y - 4, z + 2.5], [s * 4, y - 1.6, z + 5], 0.16, red, 4);
      }
      b.box(s * 4, y - 4.2, 0, 0.3, 0.3, end * 2, red);
    }
    for (const s of [1, -1]) {
      b.box(0, WATER_Y - 3, s * tower, 14, 7, 9, { c: "#b7a995", top: "#cdbfa9" });
      for (const cx of [1, -1]) {
        b.box(cx * 5.2, 3, s * tower, 2.7, 30, 3.8, red);
        b.box(cx * 5.2, 33, s * tower, 2.2, 16, 3.2, red);
        b.box(cx * 5.2, 49, s * tower, 1.8, top - 49, 2.7, red);
      }
      for (const [h, t] of [[25, 3], [36, 2.6], [47, 2.3], [58.4, 2.2]]) {
        b.box(0, h, s * tower, 8.8, t, 2.2, red);
        b.box(0, h - 0.7, s * tower, 8.8, 0.7, 1.4, { c: "#a93b27" });
      }
      lamps.add(x, top + 1.4, s * tower, "#ff4a2b", 1.9, 2, 2);
    }
    // cablurile mari și tiranții
    const cable = (z: number) => {
      const a = Math.abs(z);
      return a < tower ? y + 3 + (top - y - 4) * (a / tower) ** 2 : top - 1 - (top - y - 3) * ((a - tower) / (end - 4 - tower)) ** 0.82;
    };
    for (const cx of [5.2, -5.2]) {
      const n = 44;
      const at = (i: number) => -(end - 4) + ((end - 4) * 2 * i) / n;
      for (let i = 0; i < n; i++) b.bar([cx, cable(at(i)), at(i)], [cx, cable(at(i + 1)), at(i + 1)], 0.26, red, 5);
      for (let i = 1; i < n; i++) if (cable(at(i)) > y + 4) b.bar([cx, cable(at(i)), at(i)], [cx, y, at(i)], 0.065, { c: "#b94a35" }, 3);
      for (let i = 2; i < n; i += 3) lamps.add(x + cx, cable(at(i)) + 0.3, at(i), "#ffd9a0", 0.8, 1);
    }
  });
  solids.box(x, 0, 9.4, end * 2, y + 0.9, 0, y - 4.6);
  for (const s of [1, -1]) {
    for (const cx of [1, -1]) solids.box(x + cx * 5.2, s * tower, 3, 4.2, top);
    for (const [h, t] of [[25, 3], [36, 2.6], [47, 2.3], [58.4, 2.2]]) solids.box(x, s * tower, 9, 2.6, h + t, 0, h - 0.8);
  }
  for (let z = -end + 6; z < end; z += 16) for (const cx of [4.4, -4.4]) lamps.add(x + cx, y + 4.4, z, "#ffd9a0", 1.2, 1.3);
}

// Literele albe de pe deal
function letters({ builder: b, lamps }: Site) {
  const l = LETTER_HILL;
  const toCentre = Math.atan2(l.z, -l.x); // literele privesc spre oraș
  const word = "ZOOMOUT";
  const pitch = 8.6;
  for (let i = 0; i < word.length; i++) {
    const side = ((word.length - 1) / 2 - i) * pitch;
    // pe coasta dinspre oraș, fiecare literă la înălțimea pământului de sub ea
    const x = l.x + Math.cos(toCentre) * 17 + Math.sin(toCentre) * side;
    const z = l.z - Math.sin(toCentre) * 17 + Math.cos(toCentre) * side;
    const base = groundHeight(x, z) + 0.6;
    b.at(x, base, z, () => {
      sign(b, word[i], [0, 0, 0], 1.5, { c: "#f6f2ea" }, 0.5);
      for (const s of [-2.2, 2.2]) b.box(-0.6, -3, s, 0.24, 9.6, 0.24, { c: "#6d5644" });
    }, toCentre);
    lamps.add(x + Math.cos(toCentre) * 3, base + 0.4, z - Math.sin(toCentre) * 3, "#fff2d8", 2, 1.3);
  }
}

// Palmieri pe Strip și pe inel, cactuși și tufe prin deșert
export function desertPlants({ trees, r, free, solids }: Site) {
  const put = (x: number, z: number, kind: "palm" | "cactus" | "leaf", size: number, gap = 1.4) => {
    if (canalEdge(x, z) < 2.2 || isRoad(x, z, 0.6) || solids.topAt(x, z, gap) > groundHeight(x, z) + 2) return;
    trees.push({ x, y: groundHeight(x, z), z, size, kind, tint: r.next() });
  };
  for (let ax = 50; ax < 158; ax += 7) for (const sx of [1, -1]) for (const sz of [1, -1]) if (free(ax * sx, 6.5 * sz, 0)) put(ax * sx, 6.5 * sz, "palm", r.range(0.85, 1.1), 0.4);
  for (let i = 0; i < 96; i++) {
    const p = polar((i / 96) * 360, ROAD_CAR + (i % 2 ? 9.6 : -9.6));
    if (free(p.x, p.z, 0)) put(p.x, p.z, "palm", r.range(0.8, 1.15));
  }
  for (let i = 0; i < 70; i++) {
    const p = polar(r.range(0, 360), r.range(PUPIL + 4, IRIS - 3));
    if (Math.abs(p.z) > 8.5) put(p.x, p.z, r.chance(0.5) ? "palm" : "cactus", r.range(0.6, 0.95));
  }
  for (let i = 0; i < 1500; i++) {
    const p = polar(r.range(0, 360), Math.sqrt(r.range(94 * 94, 281 * 281)));
    if (Math.abs(p.z) < eyeZ(p.x) + 9 || !free(p.x, p.z, 0) || fbm(p.x * 0.03 + 2, p.z * 0.03, 3) < 0.45) continue;
    if (r.chance(0.42)) put(p.x, p.z, "cactus", r.range(0.6, 1.25));
    else put(p.x, p.z, "leaf", r.range(0.24, 0.46));
  }
}
