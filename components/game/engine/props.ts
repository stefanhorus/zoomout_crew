import * as THREE from "three";
import { Builder, LIGHT, NIGHT_LIGHT, type Look } from "./builder";
import { bridgeHeight } from "./layout";
import { TAU } from "./math";
import type { V3 } from "./stage";

// Obiecte folosite în mai multe scene: mașini, rulota, bicicleta, semne de neon

// Înălțimea drumului inelar (urcă pe podurile de peste canal)
export function roadHeight(x: number, z: number) {
  return Math.abs(z) < 27 ? bridgeHeight(z, 27) + 0.12 : 0.05;
}

export function wheel(b: Builder, x: number, y: number, z: number, r: number, w: number, side: number) {
  b.at(x, y, z, () => b.rotate("x", (side * Math.PI) / 2, () => {
    b.cyl(0, -w / 2, 0, r, w, { c: "#1b1b1f" }, 14);
    b.cyl(0, w / 2, 0, r * 0.56, 0.03, { c: "#b9b4aa" }, 10);
  }));
}

// Mașină văzută din profil; botul spre +X. Lungimea e ~4.6 m înainte de scalare.
export function car(b: Builder, color: string, suv = false) {
  const h = suv ? 1.12 : 0.92;
  const roof = suv ? 1.74 : 1.42;
  const w = 0.94;
  const paint: Look = { c: color };
  const glass: Look = { c: "#10151b" };
  const side = (points: Array<[number, number]>, z0: number, z1: number, look: Look, inset = 0) => {
    // extrudare pe lățime; `inset` strânge partea de sus (geamurile sunt înclinate)
    const n = points.length;
    const top = Math.max(...points.map((q) => q[1]));
    const low = Math.min(...points.map((q) => q[1]));
    const zz = (y: number, s: number) => (s > 0 ? z1 : z0) - s * inset * ((y - low) / (top - low || 1));
    for (let i = 0; i < n; i++) {
      const [ax, ay] = points[i];
      const [bx, by] = points[(i + 1) % n];
      b.quad([ax, ay, zz(ay, 1)], [ax, ay, zz(ay, -1)], [bx, by, zz(by, -1)], [bx, by, zz(by, 1)], look);
    }
    for (let i = 1; i < n - 1; i++) {
      const f = (k: number, s: number): V3 => [points[k][0], points[k][1], zz(points[k][1], s)];
      b.tri(f(0, 1), f(i, 1), f(i + 1, 1), new THREE.Color(look.c), [0, 0, 0, 0, 0, 0, 0, 0]);
      b.tri(f(0, -1), f(i + 1, -1), f(i, -1), new THREE.Color(look.c), [0, 0, 0, 0, 0, 0, 0, 0]);
    }
  };
  b.shiny = true;
  side([[-2.2, 0.36], [2.16, 0.36], [2.3, 0.62], [2.22, h - 0.14], [0.98, h], [-2.18, h + 0.02], [-2.28, 0.7]], -w, w, paint);
  side([[-1.98, h], [0.92, h], [0.28, roof - 0.06], [-0.1, roof], [-1.7, roof - 0.02]], -w + 0.05, w - 0.05, glass, 0.17);
  side([[-1.72, roof - 0.05], [0.24, roof - 0.07], [-0.1, roof + 0.03], [-1.64, roof + 0.03]], -w + 0.21, w - 0.21, paint);
  b.shiny = false;
  for (const s of [1, -1]) {
    for (const x of [1.36, -1.38]) wheel(b, x, 0.36, s * 0.84, 0.36, 0.24, s);
    b.box(2.2, 0.72, s * 0.66, 0.12, 0.1, 0.42, { c: "#fff0d2", kind: LIGHT, power: 3.2 });
    b.box(-2.25, 0.82, s * 0.66, 0.08, 0.1, 0.44, { c: "#ff2414", kind: LIGHT, power: 2.2 });
    b.box(0.72, h + 0.02, s * 1.03, 0.16, 0.14, 0.18, paint);
  }
  b.box(2.24, 0.42, 0, 0.08, 0.26, 1.1, { c: "#121214" });
  b.box(-2.27, 0.56, 0, 0.04, 0.12, 0.5, { c: "#f4efe5" });
}

export function camper(b: Builder) {
  b.shiny = true;
  b.box(0, 0.8, 0, 9, 4.2, 4, { c: "#f0e8d8" });
  b.box(0, 2.1, 0, 9.05, 0.5, 4.05, { c: "#ff7a3d" });
  b.box(0, 2.6, 0, 9.05, 0.25, 4.05, { c: "#c94a2c" });
  b.box(5, 0.8, 0, 1.6, 2.5, 3.8, { c: "#f0e8d8" }, 0.9);
  b.box(3.9, 5, 0, 3, 0.5, 3.6, { c: "#f0e8d8" });
  for (const x of [-2.6, -0.2]) b.box(x, 3.1, 0, 1.6, 1.2, 4.1, { c: "#ffb163", kind: NIGHT_LIGHT, power: 1.1 });
  b.box(5.1, 2.3, 0, 1.3, 0.9, 3.86, { c: "#1b1f26" });
  b.quad([-3, 4.4, 2], [1.6, 4.4, 2], [1.6, 3.7, 4.6], [-3, 3.7, 4.6], { c: "#ff7a3d" });
  b.quad([1.6, 4.4, 2], [-3, 4.4, 2], [-3, 3.7, 4.6], [1.6, 3.7, 4.6], { c: "#ff7a3d" });
  b.shiny = false;
  for (const x of [3.4, -2.8]) for (const s of [1, -1]) wheel(b, x, 0.8, s * 1.7, 0.8, 0.55, s);
}

export function bike(b: Builder) {
  const green: Look = { c: "#33c24d" };
  const ring = (x: number) => {
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU;
      const c = ((i + 1) / 14) * TAU;
      b.bar([x + Math.cos(a) * 0.34, 0.36 + Math.sin(a) * 0.34, 0], [x + Math.cos(c) * 0.34, 0.36 + Math.sin(c) * 0.34, 0], 0.03, { c: "#1b1b1f" }, 4);
    }
  };
  ring(0.55);
  ring(-0.55);
  b.bar([-0.55, 0.36, 0], [-0.05, 0.34, 0], 0.035, green);
  b.bar([-0.05, 0.34, 0], [0.4, 0.72, 0], 0.06, green);
  b.bar([-0.05, 0.34, 0], [-0.22, 0.92, 0], 0.045, green);
  b.bar([0.55, 0.36, 0], [0.4, 1.02, 0], 0.045, green);
  b.box(-0.24, 0.92, 0, 0.28, 0.07, 0.16, { c: "#1b1b1f" });
  b.bar([0.38, 1.04, 0.28], [0.38, 1.04, -0.28], 0.025, { c: "#1b1b1f" });
  b.box(0.62, 0.8, 0, 0.3, 0.2, 0.34, green);
}
