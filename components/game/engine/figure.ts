import * as THREE from "three";
import { Builder, type Look } from "./builder";
import { DEG, TAU } from "./math";

// Personajele: corp din câteva piese prinse în articulații. O poză = unghiuri (în grade); aceeași păpușă poate fi „coaptă”
// în decor (cei care stau pe loc) sau animată. Privește spre +X, dreapta e +Z, înălțimea e ~1.85.

export interface Outfit {
  skin?: string;
  hair?: string;
  style?: "short" | "long" | "bun" | "none";
  cap?: string;
  hat?: string; // pălărie de cowboy
  top: string;
  sleeves?: string; // antebrațele; implicit pielea
  pants: string;
  calves?: string; // gambele (pantaloni scurți); implicit ca pantalonii
  shoes?: string;
  dress?: string;
  phones?: boolean; // căști
  shades?: boolean; // ochelari de soare
}
// [înainte/înapoi, în lateral, îndoire]
type Limb = [number, number, number];
export interface Pose {
  hip: number; // înălțimea bazinului
  lean: number; // trunchiul înclinat în față
  roll?: number;
  head?: [number, number]; // stânga-dreapta, jos-sus
  armR: Limb;
  armL: Limb;
  legR: Limb;
  legL: Limb;
}

const THIGH = 0.44;
const SHIN = 0.46;
const UPPER = 0.29;
const FORE = 0.29;
const SHOULDER = 0.47;

export const PARTS = ["torso", "upperR", "upperL", "foreR", "foreL", "thighR", "thighL", "shinR", "shinL"] as const;
export type Part = (typeof PARTS)[number];

function limb(b: Builder, length: number, r0: number, r1: number, look: Look) {
  b.rotate("x", Math.PI, () => b.cyl(0, -0.02, 0, r0, length + 0.02, look, 7, r1 / r0));
}

export function figureParts(o: Outfit): Record<Part, Builder> {
  const skin = o.skin ?? "#d9a27e";
  const make = (draw: (b: Builder) => void) => {
    const b = new Builder();
    draw(b);
    return b;
  };
  const torso = make((b) => {
    const top: Look = { c: o.top };
    b.box(0, -0.06, 0, 0.24, 0.2, 0.33, { c: o.dress ?? o.pants });
    // piept mai lat decât talia
    const ring = (y: number, d: number, w: number): Array<[number, number, number]> => {
      const n = 8;
      return Array.from({ length: n }, (_, i) => {
        const a = -(i / n) * TAU + Math.PI / 8;
        return [Math.cos(a) * d, y, Math.sin(a) * w];
      });
    };
    const rings = [ring(0.08, 0.125, 0.165), ring(0.3, 0.14, 0.195), ring(0.46, 0.13, 0.23), ring(0.53, 0.08, 0.15)];
    for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < 8; i++) b.quad(rings[k][i], rings[k][(i + 1) % 8], rings[k + 1][(i + 1) % 8], rings[k + 1][i], top);
    b.cyl(0, 0.52, 0, 0.055, 0.1, { c: skin }, 6);
    head(b, o, skin);
    if (o.dress) {
      // rochia: trei volane până la glezne
      const d: Look = { c: o.dress };
      const skirt = [[0.1, 0.17, 0.15], [-0.2, 0.25, 0.22], [-0.52, 0.32, 0.29], [-0.84, 0.4, 0.37]];
      const at = (k: number, i: number): [number, number, number] => {
        const a = -(i / 12) * TAU;
        const w = 1 + (k > 1 ? 0.1 * Math.cos(a * 4 + k) : 0);
        return [Math.cos(a) * skirt[k][2] * w, skirt[k][0], Math.sin(a) * skirt[k][1] * w];
      };
      for (let k = 0; k < 3; k++) for (let i = 0; i < 12; i++) b.quad(at(k + 1, i), at(k + 1, i + 1), at(k, i + 1), at(k, i), d);
    }
  });
  const upper = () => make((b) => limb(b, UPPER, 0.062, 0.05, { c: o.top }));
  const fore = () => make((b) => {
    limb(b, FORE - 0.06, 0.048, 0.036, { c: o.sleeves ?? skin });
    b.ball(0, -FORE + 0.02, 0, 0.05, { c: skin }, 6, 4);
  });
  const thigh = () => make((b) => limb(b, THIGH, 0.09, 0.065, { c: o.pants }));
  const shin = () => make((b) => {
    limb(b, SHIN - 0.06, 0.062, 0.042, { c: o.calves ?? o.pants });
    b.box(0.045, -SHIN, 0, 0.26, 0.09, 0.105, { c: o.shoes ?? "#ece7dd" }, 0.86);
  });
  return { torso, upperR: upper(), upperL: upper(), foreR: fore(), foreL: fore(), thighR: thigh(), thighL: thigh(), shinR: shin(), shinL: shin() };
}

function head(b: Builder, o: Outfit, skin: string) {
  const y = 0.75;
  b.ball(0, y, 0, 0.135, { c: skin }, 9, 7, 1.12);
  b.box(0.13, y - 0.03, 0, 0.04, 0.045, 0.035, { c: skin });
  const hair: Look = { c: o.hair ?? "#2b211c" };
  const style = o.style ?? "short";
  if (style !== "none") {
    b.ball(-0.036, y + 0.052, 0, 0.14, hair, 9, 7, 0.98);
    if (style === "long") {
      b.box(-0.1, y - 0.34, 0, 0.1, 0.42, 0.24, hair, 1.05);
      b.box(-0.03, y - 0.2, 0.115, 0.12, 0.27, 0.05, hair);
      b.box(-0.03, y - 0.2, -0.115, 0.12, 0.27, 0.05, hair);
    }
    if (style === "bun") b.ball(-0.12, y + 0.17, 0, 0.07, hair, 7, 5);
  }
  if (o.cap) {
    b.cyl(-0.01, y + 0.06, 0, 0.148, 0.11, { c: o.cap }, 10, 0.86);
    b.box(0.17, y + 0.06, 0, 0.17, 0.02, 0.2, { c: o.cap });
  }
  if (o.hat) {
    b.cyl(-0.01, y + 0.075, 0, 0.27, 0.022, { c: o.hat }, 14, 0.94);
    b.cyl(-0.01, y + 0.09, 0, 0.142, 0.16, { c: o.hat }, 10, 0.74);
    b.cyl(-0.01, y + 0.095, 0, 0.147, 0.03, { c: "#2b211c" }, 10);
  }
  if (o.phones) {
    for (const s of [1, -1]) b.rotate("x", Math.PI / 2, () => b.cyl(-0.005, 0.12 * s - (s < 0 ? 0.05 : 0), -y, 0.062, 0.05, { c: "#17171a" }, 9));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI;
      const c = ((i + 1) / 6) * Math.PI;
      b.bar([-0.005, y + Math.sin(a) * 0.17, Math.cos(a) * 0.155], [-0.005, y + Math.sin(c) * 0.17, Math.cos(c) * 0.155], 0.018, { c: "#17171a" }, 4);
    }
  }
  if (o.shades) b.box(0.122, y + 0.005, 0, 0.035, 0.05, 0.225, { c: "#121214" });
}

// Matricile pieselor pentru o poză, în spațiul personajului
const M = () => new THREE.Matrix4();
const t = M();
export function poseMatrices(p: Pose, out: Record<Part, THREE.Matrix4>) {
  const root = M().makeTranslation(0, p.hip, 0);
  const torso = out.torso.copy(root).multiply(t.makeRotationZ(-p.lean * DEG));
  if (p.roll) torso.multiply(t.makeRotationX(p.roll * DEG));
  const arm = (limbPose: Limb, side: number, upper: THREE.Matrix4, fore: THREE.Matrix4) => {
    upper.copy(torso).multiply(t.makeTranslation(0, SHOULDER, 0.235 * side));
    // brațele rămân orientate față de lume, nu se înclină odată cu trunchiul
    upper.multiply(t.makeRotationZ(p.lean * DEG + limbPose[0] * DEG)).multiply(t.makeRotationX(-limbPose[1] * side * DEG));
    fore.copy(upper).multiply(t.makeTranslation(0, -UPPER, 0)).multiply(t.makeRotationZ(limbPose[2] * DEG));
  };
  arm(p.armR, 1, out.upperR, out.foreR);
  arm(p.armL, -1, out.upperL, out.foreL);
  const leg = (limbPose: Limb, side: number, thigh: THREE.Matrix4, shin: THREE.Matrix4) => {
    thigh.copy(root).multiply(t.makeTranslation(0, 0, 0.095 * side));
    thigh.multiply(t.makeRotationZ(limbPose[0] * DEG)).multiply(t.makeRotationX(-limbPose[1] * side * DEG));
    shin.copy(thigh).multiply(t.makeTranslation(0, -THIGH, 0)).multiply(t.makeRotationZ(-limbPose[2] * DEG));
  };
  leg(p.legR, 1, out.thighR, out.shinR);
  leg(p.legL, -1, out.thighL, out.shinL);
}
const blank = () => Object.fromEntries(PARTS.map((k) => [k, M()])) as Record<Part, THREE.Matrix4>;

// Personaj nemișcat, adăugat direct în decor
export function bake(b: Builder, outfit: Outfit, pose: Pose) {
  const parts = figureParts(outfit);
  const m = blank();
  poseMatrices(pose, m);
  for (const k of PARTS) {
    if (outfit.dress && /thigh/.test(k)) continue;
    b.push();
    b.matrix.multiply(m[k]);
    b.add(parts[k].build(), { c: "#fff" }, true);
    b.pop();
  }
}

// Personaj animat
export class Puppet {
  readonly group = new THREE.Group();
  private meshes = {} as Record<Part, THREE.Mesh>;
  private m = blank();
  constructor(outfit: Outfit, material: THREE.Material, scale: number) {
    const parts = figureParts(outfit);
    for (const k of PARTS) {
      if (outfit.dress && /thigh/.test(k)) continue;
      const mesh = new THREE.Mesh(parts[k].build(), material);
      mesh.matrixAutoUpdate = false;
      this.meshes[k] = mesh;
      this.group.add(mesh);
    }
    this.group.scale.setScalar(scale);
  }
  pose(p: Pose) {
    poseMatrices(p, this.m);
    for (const k of PARTS) {
      const mesh = this.meshes[k];
      if (!mesh) continue;
      mesh.matrix.copy(this.m[k]);
      mesh.matrixWorldNeedsUpdate = true;
    }
  }
}

// Unghiurile unui braț sau picior care trebuie să ajungă într-un punct (dx, dy față de umăr / șold): pedale, ghidon, volan
export function limbTo(kind: "arm" | "leg", dx: number, dy: number, spread = 4): Limb {
  const [a, b] = kind === "arm" ? [UPPER, FORE] : [THIGH, SHIN];
  const d = Math.min(Math.hypot(dx, dy), (a + b) * 0.999);
  const inner = Math.acos((a * a + d * d - b * b) / (2 * a * d));
  const bend = Math.PI - Math.acos(Math.max(-1, Math.min(1, (a * a + b * b - d * d) / (2 * a * b))));
  const line = Math.atan2(dx, -dy);
  // genunchiul se îndoaie în față, cotul în spate
  return [(line + (kind === "leg" ? inner : -inner)) / DEG, spread, bend / DEG];
}
// Umărul unui personaj aplecat, față de bazin
export const shoulderAt = (lean: number): [number, number] => [Math.sin(lean * DEG) * SHOULDER, Math.cos(lean * DEG) * SHOULDER];

export const mixPose = (a: Pose, b: Pose, k: number): Pose => {
  const n = (x = 0, y = 0) => x + (y - x) * k;
  const l = (x: Limb, y: Limb): Limb => [n(x[0], y[0]), n(x[1], y[1]), n(x[2], y[2])];
  return {
    hip: n(a.hip, b.hip), lean: n(a.lean, b.lean), roll: n(a.roll, b.roll),
    head: [n(a.head?.[0], b.head?.[0]), n(a.head?.[1], b.head?.[1])],
    armR: l(a.armR, b.armR), armL: l(a.armL, b.armL), legR: l(a.legR, b.legR), legL: l(a.legL, b.legL),
  };
};

export const STAND: Pose = { hip: 0.92, lean: 0, armR: [4, 8, 12], armL: [-4, 8, 12], legR: [3, 3, 2], legL: [-3, 3, 2] };
