import { GLASS, LIGHT, NIGHT_LIGHT, WINDOWS, type Builder, type Look } from "./builder";
import { BIG_LENS, FLAT, STEEL, forEachLot, hoop, roofDetails, type Lot, type Site } from "./city-kit";
import { CANAL, IRIS, canalEdge, eyeZ, isRoad, polar } from "./layout";
import { DEG, TAU, smooth } from "./math";

// Londra: Tamisa e canalul, roata e inelul de la capătul bulevardului, iar în spatele ei stă Tower Bridge

const STONE = ["#d9cfba", "#cfc3ab", "#e2d8c5", "#c8bda6"];
const BRICK = ["#9a5f47", "#87503d", "#a86b4f", "#b59a72", "#c2a67c", "#7d4a3a"];
const DOORS = ["#1b1b1f", "#8f2a22", "#26456b", "#2f5a41", "#d8a43a"];
const SLATE = ["#565c63", "#4b5158", "#62676c"];

export function buildLondon(site: Site) {
  parliament(site);
  centre(site);
  terraces(site);
  wheel(site);
  towerBridge(site);
}

// Big Ben și palatul de lângă el, pe locul bisericii din Cluj
function parliament({ builder: b, lamps, solids, footprints }: Site) {
  const x = 62;
  const z = -26;
  const stone: Look = { c: "#d3bd90" };
  const trim: Look = { c: "#e3d1a8" };
  b.at(x, 0, z, () => {
    b.box(0, 0, 0, 31, 13, 11, { c: "#cfb98c", kind: WINDOWS, seed: 0.3 });
    b.box(0, 13, 0, 31.6, 0.7, 11.6, trim);
    b.at(0, 13.6, 0, () => b.gable(10, 0.2, 30, 4.4, { c: "#cfb98c" }, { c: "#5c6468" }, 0.2), Math.PI / 2);
    for (let i = 0; i < 9; i++) for (const s of [1, -1]) {
      b.box(-15 + i * 3.75, 0, s * 5.7, 0.8, 15, 0.8, trim);
      b.box(-15 + i * 3.75, 15, s * 5.7, 0.7, 3, 0.7, trim, 0.05);
    }
    // turnul cu ceas
    b.at(-9, 0, -10, () => {
      b.box(0, 0, 0, 7, 33, 7, stone);
      for (const sx of [1, -1]) for (const sz of [1, -1]) b.box(sx * 3.4, 0, sz * 3.4, 1, 45, 1, trim);
      for (let y = 5; y < 32; y += 5) b.box(0, y, 0, 7.5, 0.5, 7.5, trim);
      b.box(0, 33, 0, 8.2, 9.2, 8.2, stone);
      for (let k = 0; k < 4; k++) {
        b.at(0, 37.6, 0, () => {
          b.rotate("x", Math.PI / 2, () => {
            b.cyl(0, 4.12, 0, 3.5, 0.14, { c: "#2f3b36" }, 24);
            b.cyl(0, 4.24, 0, 3.1, 0.1, { c: "#fff2d2", kind: LIGHT, power: 0.95 }, 24);
          });
          b.box(0, -0.2, 4.42, 0.24, 2.6, 0.06, { c: "#1b1b1f" });
          b.box(0.8, -0.1, 4.42, 1.8, 0.24, 0.06, { c: "#1b1b1f" });
        }, (k * Math.PI) / 2);
      }
      b.box(0, 42.2, 0, 9, 0.8, 9, trim);
      b.box(0, 43, 0, 7.6, 4.6, 7.6, { c: "#4e5a5c" }, 0.72);
      b.box(0, 47.6, 0, 5.6, 2.4, 5.6, { c: "#ffcf8a", kind: NIGHT_LIGHT, power: 1.4 });
      b.box(0, 50, 0, 6, 11, 6, { c: "#4e5a5c" }, 0.03);
      b.box(0, 60.6, 0, 0.2, 2.6, 0.2, { c: "#d9c27c" });
    });
  });
  solids.box(x, z, 32, 12, 18);
  solids.box(x - 9, z - 10, 9, 9, 56);
  footprints.push({ x, z, w: 31, d: 12, turn: 0 }, { x: x - 9, z: z - 10, w: 8, d: 8, turn: 0 });
  lamps.add(x - 9, 63.4, z - 10, "#ff4a2b", 1.6, 1.6, 2);
  for (const lx of [-14, -5, 5, 14]) lamps.add(x + lx, 1.4, z + 9, "#ffc681", 1.6, 1.1);
}

// Vestul e din piatră și cărămidă, ca să se vadă roata; în est stă City, cu turnurile lui cunoscute
function centre(site: Site) {
  const { builder: b, lamps, solids, footprints, r } = site;
  const icons = ["shard", "gherkin", "walkie", "cheese"];
  forEachLot(site, (l) => {
    if (l.x > 0 && l.z < 0 && l.x < 82) return;
    footprints.push({ x: l.x, z: l.z, w: l.w, d: l.d, turn: 0 });
    if (l.x > 0 && l.core > 0.55) {
      const icon = l.row < 2 ? icons.shift() : undefined;
      if (icon) return tower(site, l, icon);
      const h = r.range(30, 48);
      b.box(l.x, 0, l.z, l.w - 0.6, h, l.d - 0.6, { c: r.pick(STEEL), top: r.pick(FLAT), kind: GLASS, seed: r.next() });
      for (const cx of [-1, 1]) for (const cz of [-1, 1]) b.box(l.x + cx * (l.w / 2 - 0.35), 0, l.z + cz * (l.d / 2 - 0.35), 0.5, h + 0.8, 0.5, { c: "#c4c6c6" });
      solids.box(l.x, l.z, l.w, l.d, h);
      return roofDetails(b, l.x, l.z, l.w - 0.6, l.d - 0.6, h, r, lamps);
    }
    // clădiri de piatră sau de cărămidă, cu parter alb și mansardă de ardezie
    const h = 9.6 + l.core * 9 + r.range(0, 5);
    const c = r.chance(0.6) ? r.pick(STONE) : r.pick(BRICK);
    b.box(l.x, 0, l.z, l.w, h, l.d, { c, kind: WINDOWS, seed: r.next() });
    b.box(l.x, 0, l.z, l.w + 0.3, 3.1, l.d + 0.3, { c: "#e6dfd0", kind: GLASS, seed: r.next() });
    b.box(l.x, 3.1, l.z, l.w + 0.7, 0.4, l.d + 0.7, { c: "#ece5d6" });
    b.box(l.x, h, l.z, l.w + 0.6, 0.5, l.d + 0.6, { c: "#ece5d6" });
    b.box(l.x, h + 0.5, l.z, l.w - 0.4, 3, l.d - 0.4, { c: r.pick(SLATE), top: "#6b7076" }, 0.74);
    for (let i = 0; i < 2; i++) b.box(l.x + (i ? 1 : -1) * l.w * 0.3, h + 1, l.z, 1, 4, 1.6, { c: "#8d5c48", top: "#5a4a42" });
    solids.box(l.x, l.z, l.w + 0.4, l.d + 0.4, h + 3.4);
  });
  // casele vechi de pe malul Tamisei
  for (const sx of [1, -1]) {
    for (const sz of [1, -1]) {
      for (let ax = 12.5; ax < 50; ax += 7.2) {
        const x = ax * sx;
        const z = (eyeZ(ax) - CANAL - 6.6) * sz;
        if (Math.hypot(x, Math.abs(z) - 4.5) < IRIS + 6.4) continue;
        townhouse(b, x, z, sz > 0 ? -Math.PI / 2 : Math.PI / 2, 7.1, 8.4, 10.5 + r.range(0, 2.4), r.pick(BRICK), r.pick(DOORS), r.next());
        solids.box(x, z, 7.4, 9, 15);
        footprints.push({ x, z, w: 7.1, d: 8.4, turn: 0 });
      }
    }
  }
  for (const sx of [1, -1]) for (let ax = 50; ax < 146; ax += 8.4) for (const sz of [1, -1]) lamps.add(ax * sx, 4.6, 8 * sz, "#ffc88a", 1.1, 1.1);
}

function tower({ builder: b, lamps, solids, r }: Site, l: Lot, kind: string) {
  const { x, z } = l;
  const w = Math.min(l.w, l.d) - 0.4;
  const seed = r.next();
  let h = 62;
  if (kind === "shard") {
    h = 92;
    b.box(x, 0, z, w + 1, h, w + 1, { c: "#6f8799", kind: GLASS, seed }, 0.07);
    for (let k = 0; k < 4; k++) b.at(x, 0, z, () => b.quad([w / 2 - 0.6, 0, w / 2 + 0.62], [w / 2 + 0.3, 0, w / 2 + 0.62], [0.7, h + 3, 0.62], [0.35, h + 3, 0.62], { c: "#d7e2e8" }), (k * Math.PI) / 2);
    b.box(x, h * 0.93, z, 1.6, 6, 1.6, { c: "#ffd7a0", kind: NIGHT_LIGHT, power: 1.6 }, 0.2);
  } else if (kind === "gherkin") {
    h = 58;
    const n = 12;
    const rad = (k: number) => (w / 2) * (0.8 + 0.24 * Math.sin((k / n) * Math.PI * 0.86)) * Math.sqrt(Math.max(0.02, 1 - Math.pow(Math.max(0, k / n - 0.42) / 0.58, 2.3)));
    for (let k = 0; k < n; k++) {
      const a = rad(k);
      b.cyl(x, (h * k) / n, z, a, h / n + 0.02, { c: k % 2 ? "#4c6470" : "#5d7682", kind: GLASS, seed: seed + k, top: "#3a4a52" }, 18, rad(k + 1) / a, k * 0.17);
    }
  } else if (kind === "walkie") {
    h = 54;
    b.box(x, 0, z, w * 0.8, h, w * 0.8, { c: "#8496a0", kind: GLASS, seed, top: "#6d7a80" }, 1.3);
    b.cyl(x, h, z, w * 0.46, 3.4, { c: "#aebbc2", kind: GLASS, seed: seed + 2 }, 14, 0.7);
  } else {
    h = 66;
    const a = w / 2;
    const g: Look = { c: "#5c6f7c", kind: GLASS, seed };
    const top = -a + w * 0.18;
    b.at(x, 0, z, () => {
      b.quad([-a, 0, a], [a, 0, a], [a, h, top], [-a, h, top], g, w, h);
      b.quad([a, 0, -a], [-a, 0, -a], [-a, h, -a], [a, h, -a], g, w, h);
      b.quad([a, 0, a], [a, 0, -a], [a, h, -a], [a, h, top], g, w, h);
      b.quad([-a, 0, -a], [-a, 0, a], [-a, h, top], [-a, h, -a], g, w, h);
      b.quad([-a, h, top], [a, h, top], [a, h, -a], [-a, h, -a], { c: "#d8a43a" });
    });
  }
  solids.box(x, z, w, w, h * 0.96);
  lamps.add(x, h + 4, z, "#ff4a2b", 1.7, 1.8, 2);
}

// Casă la rând: cărămidă, parter alb, ușă colorată, coș cu trei ghivece. Fața e spre +X.
function townhouse(b: Builder, x: number, z: number, turn: number, width: number, depth: number, h: number, brick: string, door: string, seed: number) {
  b.at(x, 0, z, () => {
    b.gable(depth, h, width, 2.5, { c: brick, kind: WINDOWS, seed }, { c: SLATE[Math.floor(seed * 3)] }, 0.06);
    const f = depth / 2;
    b.box(f + 0.05, 0, 0, 0.24, 3, width - 0.1, { c: "#ece6d8" });
    b.box(f + 0.22, 0, width * 0.3, 0.12, 2.3, 1.1, { c: door });
    b.box(f + 0.5, 0, -width * 0.16, 1, 2.7, width * 0.42, { c: "#e6dfd0", kind: GLASS, seed: seed + 1 });
    b.box(f + 0.5, 2.7, -width * 0.16, 1.2, 0.2, width * 0.46, { c: "#ece6d8" });
    b.box(0.6, h + 0.6, width / 2 - 0.4, 2, 3, 0.8, { c: brick });
    for (let i = 0; i < 3; i++) b.cyl(0 + i * 0.6, h + 3.6, width / 2 - 0.4, 0.17, 0.7, { c: "#c07a55" }, 6);
  }, turn);
}

function terraces(site: Site) {
  const { builder: b, lamps, solids, footprints, r, free, taken } = site;
  const width = 5.7;
  for (const [radius, side] of [[102.5, 1], [133, -1], [158.5, 1], [172.6, -1]] as const) {
    const step = width / radius / DEG;
    let left = 0;
    let brick = BRICK[0];
    let h = 9;
    for (let deg = 0; deg < 360 - step; deg += step) {
      const p = polar(deg, radius);
      if (left <= 0) {
        // golul dintre două șiruri, apoi alt șir, cu altă cărămidă
        left = r.int(4, 8);
        brick = r.pick(BRICK);
        h = r.range(8.2, 10.4);
        deg += step * r.range(0.9, 1.7);
        continue;
      }
      left--;
      if (canalEdge(p.x, p.z) < 10 || Math.abs(p.z) < eyeZ(p.x) + 13 || isRoad(p.x, p.z, 4.2) || !free(p.x, p.z, 5)) continue;
      const turn = deg * DEG + (side > 0 ? Math.PI : 0);
      townhouse(b, p.x, p.z, turn, width, 9, h, brick, r.pick(DOORS), r.next());
      solids.box(p.x, p.z, 9.6, width + 0.1, h + 3.4, deg * DEG);
      footprints.push({ x: p.x, z: p.z, w: 9, d: width, turn: deg * DEG });
      if (left % 2) {
        const f = polar(deg, radius - side * 6);
        lamps.add(f.x, 2.4, f.z, "#ffc27a", 0.75, 0.9);
      }
    }
  }
  void taken;
}

// Roata de pe malul Tamisei: treci cu drona prin mijlocul ei
function wheel({ builder: b, lamps, solids }: Site) {
  const l = BIG_LENS;
  const white: Look = { c: "#eef0ee" };
  for (const [x0, x1] of [[-2.2, -1.7], [1.7, 2.2]]) hoop(b, l, x0, x1, () => 13.5, () => 14.1, 72, () => white);
  hoop(b, l, -0.25, 0.25, () => 14.3, () => 14.7, 72, () => ({ c: "#ff5a8a", kind: LIGHT, power: 0.9 }));
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * TAU;
    const c = ((i + 0.5) / 48) * TAU;
    const at = (k: number, r: number, x: number): [number, number, number] => [l.x + x, l.y + Math.sin(k) * r, l.z + Math.cos(k) * r];
    b.bar(at(a, 13.8, -1.95), at(c, 13.8, 1.95), 0.07, white, 4);
    b.bar(at(c, 13.8, 1.95), at(a, 14.5, 0), 0.06, white, 4);
  }
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) / 24) * TAU;
    b.at(l.x, l.y + Math.sin(a) * 15.7, l.z + Math.cos(a) * 15.7, () => {
      b.ball(0, 0, 0, 1.12, { c: "#9fb6c4" }, 9, 6, 0.86);
      b.box(0, -0.62, 0, 2.3, 0.16, 1.5, white);
      b.box(0, -0.35, 0, 1.4, 0.5, 0.9, { c: "#ffd9a0", kind: NIGHT_LIGHT, power: 1.3 });
    });
    lamps.add(l.x, l.y + Math.sin(a) * 14.6, l.z + Math.cos(a) * 14.6, "#ff5a8a", 1.4, 1.2);
  }
  // picioarele înclinate și platforma
  for (const s of [1, -1]) {
    b.bar([l.x + 9, 0, s * 9], [l.x + 1.9, l.y - 3, s * 13.6], 0.55, white, 8, 0.34);
    b.bar([l.x - 8, -1, s * 7.4], [l.x - 1.9, l.y - 3, s * 13.6], 0.55, white, 8, 0.34);
  }
  b.box(l.x, -4, 0, 9, 6.4, 11, { c: "#8d8a84", top: "#b5b2ab" });
  solids.box(l.x, 0, 9, 11, 2.4);
  solids.hoops.push({ x: l.x, y: l.y, z: l.z, turn: 0, inner: l.inner + 0.8, outer: l.outer, depth: 4.4 });
}

// Tower Bridge: peste gura Tamisei, cu drumul pe el (bicicleta trece pe aici)
export const TOWER_BRIDGE = { x: -226, deck: 6.2, half: 21, foot: 58 };
export const towerDeck = (z: number) => TOWER_BRIDGE.deck * (1 - smooth(TOWER_BRIDGE.half, TOWER_BRIDGE.foot, Math.abs(z)));
function towerBridge({ builder: b, lamps, solids, paints, footprints }: Site) {
  const { x, deck, half, foot } = TOWER_BRIDGE;
  const stone: Look = { c: "#a99c7f" };
  const pale: Look = { c: "#bdb092" };
  const blue: Look = { c: "#7db1cb" };
  const slate: Look = { c: "#59666c" };
  const road: Look = { c: "#55545a" };
  b.at(x, 0, 0, () => {
    for (const s of [1, -1]) {
      b.at(0, 0, s * 15.6, () => {
        b.box(0, -5, 0, 13, 7, 12.4, { c: "#8f8772", top: "#b5ab93" });
        // turnul stă pe patru picioare: drumul trece pe sub el
        for (const cx of [1, -1]) b.box(cx * 4.3, 2, 0, 2.6, 11.4, 10, stone);
        b.box(0, 13, 0, 11.2, 14.4, 10, { c: "#a99c7f", kind: WINDOWS, seed: 0.7 });
        for (const y of [13, 20, 27]) b.box(0, y, 0, 11.8, 0.6, 10.6, pale);
        for (const cx of [1, -1]) for (const cz of [1, -1]) {
          b.cyl(cx * 5.5, 2, cz * 4.9, 1.35, 28.5, pale, 8);
          b.cyl(cx * 5.5, 30.5, cz * 4.9, 1.5, 6, slate, 8, 0);
          b.box(cx * 5.5, 36.2, cz * 4.9, 0.12, 1.8, 0.12, { c: "#d9c27c" });
        }
        b.box(0, 27.6, 0, 9.4, 11.5, 8.4, slate, 0.12);
        b.box(0, 38.4, 0, 0.18, 3.6, 0.18, { c: "#d9c27c" });
      });
      lamps.add(x, 43, s * 15.6, "#ff4a2b", 1.5, 1.6, 2);
      // cablurile laterale, cu tiranți
      const at = (k: number): [number, number] => [s * (half + (foot - half - 4) * k), 21 - 13.5 * Math.pow(k, 0.62)];
      for (let i = 0; i < 9; i++) {
        const [z0, y0] = at(i / 9);
        const [z1, y1] = at((i + 1) / 9);
        for (const cx of [3.7, -3.7]) {
          b.bar([cx, y0, z0], [cx, y1, z1], 0.24, blue, 5);
          if (i) b.bar([cx, y0, z0], [cx, towerDeck(z0) + 0.4, z0], 0.09, { c: "#e8eef0" }, 4);
        }
      }
      for (const cx of [3.7, -3.7]) b.box(cx, 0, s * (foot - 4), 1.6, 9.4, 1.8, pale);
    }
    // pasarela de sus
    for (const cx of [2.8, -2.8]) {
      b.box(cx, 23.4, 0, 1.7, 2.9, 21.4, { c: "#8fbcd2", kind: GLASS, seed: 0.2 });
      b.box(cx, 26.3, 0, 2, 0.3, 21.4, pale);
      b.box(cx, 23.1, 0, 2, 0.3, 21.4, blue);
    }
    // tablierul și rampele
    const n = 26;
    for (let i = 0; i < n; i++) {
      const z0 = -foot + (2 * foot * i) / n;
      const z1 = -foot + (2 * foot * (i + 1)) / n;
      const y0 = towerDeck(z0) + 0.1;
      const y1 = towerDeck(z1) + 0.1;
      b.quad([-3.4, y0, z0], [-3.4, y1, z1], [3.4, y1, z1], [3.4, y0, z0], road);
      b.quad([3.4, y0 - 1, z0], [3.4, y1 - 1, z1], [-3.4, y1 - 1, z1], [-3.4, y0 - 1, z0], { c: "#8f8772", dark: 0.4 });
      for (const cx of [1, -1]) {
        const e = cx * 3.55;
        const q: Array<[number, number, number]> = [[e, y0 - 1, z0], [e, y1 - 1, z1], [e, y1 + 1, z1], [e, y0 + 1, z0]];
        b.quad(...((cx > 0 ? [q[1], q[0], q[3], q[2]] : q) as [[number, number, number], [number, number, number], [number, number, number], [number, number, number]]), blue);
        b.quad(...((cx > 0 ? q : [q[1], q[0], q[3], q[2]]) as [[number, number, number], [number, number, number], [number, number, number], [number, number, number]]), { c: "#b9c6cb" });
      }
    }
  });
  for (const s of [1, -1]) {
    solids.box(x, s * 15.6, 12.6, 11.6, 30, 0, 12.4); // golul de sub turn rămâne liber
    for (const cx of [1, -1]) solids.box(x + cx * 4.6, s * 15.6, 3.2, 11.4, 13);
    solids.box(x, s * 31, 7.4, 20, deck * 0.86);
    solids.box(x, s * 48, 7.4, 16, deck * 0.4);
    footprints.push({ x, z: s * 40, w: 7, d: 36, turn: 0 });
    for (let z = 24; z < foot; z += 11) for (const cx of [4.4, -4.4]) lamps.add(x + cx, towerDeck(z) + 3.2, s * z, "#ffd9a0", 1.2, 1.3);
  }
  solids.box(x, 0, 7.6, half * 2, deck + 0.9, 0, deck - 1.4);
  solids.box(x, 0, 7.8, 21.4, 26.8, 0, 23);
  for (let z = -9; z <= 9; z += 4.5) lamps.add(x, 22.8, z, "#7fd0ff", 1.5, 1.2);
  paints.push((p) => p.line([[x, -foot - 12], [x, foot + 12]], 7.4, "#a3a098"));
  paints.push((p) => p.line([[x, -foot - 12], [x, foot + 12]], 5.4, "#4e4e55"));
}
