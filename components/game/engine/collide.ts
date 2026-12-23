import { groundHeight, canalEdge, SHORE, WATER_Y } from "./layout";

// Obstacolele: cutii rotite (clădiri) și cilindri (turnuri, stânci), căutate printr-o grilă ca să fie ieftin

export interface Solid {
  x: number;
  z: number;
  hw: number; // jumătate din lățime (sau raza, la cilindri)
  hd: number; // jumătate din adâncime (0 = cilindru)
  cos: number;
  sin: number;
  y0: number;
  y1: number;
}

// Inele prin care se poate zbura (obiectivul uriaș de la capătul bulevardului)
export interface Hoop {
  x: number;
  y: number;
  z: number;
  turn: number; // direcția axei
  inner: number;
  outer: number;
  depth: number;
}

const CELL = 24;
const key = (i: number, j: number) => i * 4096 + j;

export class Solids {
  readonly list: Solid[] = [];
  readonly hoops: Hoop[] = [];
  private grid = new Map<number, Solid[]>();

  box(x: number, z: number, w: number, d: number, y1: number, turn = 0, y0 = -10) {
    this.insert({ x, z, hw: w / 2, hd: d / 2, cos: Math.cos(turn), sin: Math.sin(turn), y0, y1 });
  }
  cylinder(x: number, z: number, r: number, y1: number, y0 = -10) {
    this.insert({ x, z, hw: r, hd: 0, cos: 1, sin: 0, y0, y1 });
  }
  private insert(s: Solid) {
    this.list.push(s);
    const reach = s.hd ? Math.hypot(s.hw, s.hd) : s.hw;
    for (let i = Math.floor((s.x - reach - 6) / CELL); i <= Math.floor((s.x + reach + 6) / CELL); i++) {
      for (let j = Math.floor((s.z - reach - 6) / CELL); j <= Math.floor((s.z + reach + 6) / CELL); j++) {
        const k = key(i + 64, j + 64);
        const cell = this.grid.get(k);
        if (cell) cell.push(s);
        else this.grid.set(k, [s]);
      }
    }
  }
  near(x: number, z: number): readonly Solid[] {
    return this.grid.get(key(Math.floor(x / CELL) + 64, Math.floor(z / CELL) + 64)) ?? NONE;
  }
  // Cât de sus e cel mai înalt lucru de sub / din dreptul unui punct (pentru evitarea obstacolelor)
  topAt(x: number, z: number, margin: number, belowY = 1e9) {
    let top = surface(x, z);
    for (const s of this.near(x, z)) {
      if (s.y0 > belowY) continue;
      const dx = x - s.x;
      const dz = z - s.z;
      if (s.hd) {
        const lx = Math.abs(dx * s.cos - dz * s.sin);
        const lz = Math.abs(dx * s.sin + dz * s.cos);
        if (lx < s.hw + margin && lz < s.hd + margin) top = Math.max(top, s.y1);
      } else if (dx * dx + dz * dz < (s.hw + margin) ** 2) top = Math.max(top, s.y1);
    }
    return top;
  }
  // Cel mai jos tavan de deasupra unui punct (poduri, pasarele), ca drona să nu urce în el
  roofAt(x: number, z: number, margin: number, aboveY: number) {
    let roof = 1e9;
    for (const s of this.near(x, z)) {
      if (s.y0 < aboveY || s.y0 > roof || !s.hd) continue;
      const dx = x - s.x;
      const dz = z - s.z;
      if (Math.abs(dx * s.cos - dz * s.sin) < s.hw + margin && Math.abs(dx * s.sin + dz * s.cos) < s.hd + margin) roof = s.y0;
    }
    return roof;
  }
  // E ceva între două puncte? (ca un subiect ascuns după o clădire să nu poată fi filmat)
  blocked(ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
    const length = Math.hypot(bx - ax, by - ay, bz - az);
    const steps = Math.ceil(length / 3);
    for (let i = 1; i < steps - 1; i++) {
      const t = i / steps;
      const x = ax + (bx - ax) * t;
      const y = ay + (by - ay) * t;
      const z = az + (bz - az) * t;
      if (length * (1 - t) < 9) break; // chiar lângă subiect nu mai contează
      if (y < this.topAt(x, z, -0.3, y) - 0.4) return true;
    }
    return false;
  }
}
const NONE: readonly Solid[] = [];

// Suprafața de sub dronă: pământul sau apa
export function surface(x: number, z: number) {
  if (Math.hypot(x, z) > SHORE || canalEdge(x, z) < 0) return WATER_Y;
  return groundHeight(x, z);
}
